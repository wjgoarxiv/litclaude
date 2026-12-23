import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { chmodSync, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { delimiter, dirname, join, resolve } from "node:path";
import { describe, it } from "node:test";
import { fileURLToPath } from "node:url";

// Extensions install from one y/N answer. In a terminal, `extensions install|update|remove` without --yes shows its
// plan and asks once; at the end of `install`/`update` the skill pack is offered with one y/N. The default is No, and
// --yes, --dry-run, --json, CI and non-TTY runs never wait. A stand-in `claude` keeps the host's records in a
// throwaway HOME. LITCLAUDE_EXTENSIONS_PROMPT=1 stands in for a terminal, as the installer's other *_PROMPT switches do.
const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const FAKE = join(root, "test", "helpers", "fake-claude-plugins.mjs");
const CLI = join(root, "bin", "litclaude-ai.js");
const FAMILIES = { decks: ["lit-pptx"], documents: ["lit-docx"], sheets: ["lit-xlsx"], figures: ["lit-diagram-drawer", "lit-schematic", "lit-scientific-visualization"], design: ["frontend-ui-ux", "visual-qa"], "video-covers": ["lit-typographic-motion", "readme-studio"], "3dscenes": ["3d-director", "3d-build", "3d-lookdev", "3d-assets", "3d-web", "3d-review", "3d-plant"] };
const TEN = ["decks", "documents", "sheets", "figures", "design", "video-covers"];

const writeShelf = (dir, { broken = [] } = {}) => {
  mkdirSync(join(dir, ".claude-plugin"), { recursive: true });
  writeFileSync(join(dir, ".claude-plugin", "marketplace.json"), JSON.stringify({
    name: "wjgoarxiv-skills",
    plugins: Object.keys(FAMILIES).filter((name) => !broken.includes(name)).map((name) => ({ name, source: `./plugins/${name}` })),
  }));
  for (const [family, ids] of Object.entries(FAMILIES)) {
    const plugin = join(dir, "plugins", family);
    mkdirSync(join(plugin, ".claude-plugin"), { recursive: true });
    writeFileSync(join(plugin, ".claude-plugin", "plugin.json"), JSON.stringify({ name: family, version: "0.1.0" }));
    for (const id of ids) {
      mkdirSync(join(plugin, "skills", id), { recursive: true });
      writeFileSync(join(plugin, "skills", id, "SKILL.md"), `---\nname: ${id}\n---\n`);
    }
  }
};

const sandbox = (t, shelfOptions) => {
  const path = mkdtempSync(join(tmpdir(), "litclaude-yesno-"));
  t.after(() => rmSync(path, { recursive: true, force: true, maxRetries: 10, retryDelay: 100 }));
  const bin = join(path, "bin");
  mkdirSync(bin);
  writeFileSync(join(bin, "claude"), `#!/bin/sh\nexec '${process.execPath}' '${FAKE}' "$@"\n`);
  chmodSync(join(bin, "claude"), 0o755);
  const project = join(path, "project");
  mkdirSync(project);
  const shelf = join(path, "shelf");
  writeShelf(shelf, shelfOptions);
  const claude = join(path, "claude");
  const lit = join(path, "lit");
  const log = join(path, "host.log");
  const env = { ...process.env };
  for (const key of Object.keys(env)) if (/^(LITCLAUDE_|CLAUDE_)/u.test(key) || key === "CI") delete env[key];
  Object.assign(env, {
    PATH: `${bin}${delimiter}${process.env.PATH}`,
    HOME: path,
    CLAUDE_CONFIG_DIR: claude,
    CLAUDE_HOME: claude,
    LITCLAUDE_HOME: lit,
    XDG_CACHE_HOME: join(path, "cache"),
    FAKE_CLAUDE_LOG: log,
    NO_COLOR: "1",
    LITCLAUDE_NO_UPDATE_CHECK: "1",
    LITCLAUDE_NO_AUTO_UPDATE: "1",
  });
  const run = (args, { input, extra = {} } = {}) => spawnSync(process.execPath, [CLI, "--no-auto-update", ...args], {
    cwd: project, encoding: "utf8", timeout: 240000, env: { ...env, ...extra }, input,
  });
  const ext = (args, options) => run(["extensions", ...args], options);
  const hostCalls = () => (existsSync(log) ? readFileSync(log, "utf8").trim().split("\n").filter((line) => line && line !== "--version") : []);
  const registry = () => {
    const file = join(claude, "plugins", "installed_plugins.json");
    return existsSync(file) ? JSON.parse(readFileSync(file, "utf8")).plugins : {};
  };
  // The shelf already added, as after an earlier extension install, so the offer runs only `plugin install`.
  const addShelf = () => {
    mkdirSync(join(claude, "plugins"), { recursive: true });
    writeFileSync(join(claude, "plugins", "known_marketplaces.json"), JSON.stringify({ "wjgoarxiv-skills": { source: { source: "directory", path: shelf } } }));
  };
  return { path, project, shelf, claude, lit, env, run, ext, hostCalls, registry, addShelf };
};

const ASK = { LITCLAUDE_EXTENSIONS_PROMPT: "1" };

describe("extensions install|update|remove ask once in a terminal", () => {
  it("a single y installs from the plan with no second command, and names the installed SKILL.md", (t) => {
    const box = sandbox(t);
    const result = box.ext(["install", "decks", "--from", box.shelf], { input: "y\n", extra: ASK });
    assert.equal(result.status, 0, `${result.stdout}\n${result.stderr}`);
    assert.ok(result.stdout.includes("claude plugin install decks@wjgoarxiv-skills"), "the plan is shown first");
    assert.ok(result.stdout.includes("Install now? [y/N]"), result.stdout);
    assert.ok(result.stdout.indexOf("Would run") < result.stdout.indexOf("Install now? [y/N]"), "plan, then question");
    assert.deepEqual(box.hostCalls(), [`plugin marketplace add ${box.shelf}`, "plugin install decks@wjgoarxiv-skills"]);
    assert.equal(box.registry()["decks@wjgoarxiv-skills"][0].version, "0.1.0");
    assert.match(result.stdout, /installed decks@wjgoarxiv-skills 0\.1\.0/u);
    const skill = join(box.claude, "plugins", "cache", "wjgoarxiv-skills", "decks", "0.1.0", "skills", "lit-pptx", "SKILL.md");
    assert.ok(result.stdout.includes(`lit-pptx: ${skill}`), result.stdout);
  });

  for (const [label, input] of [["n", "n\n"], ["Enter", "\n"], ["no answer at all", ""], ["an unclear answer", "maybe\n"]]) {
    it(`${label} installs nothing and says so`, (t) => {
      const box = sandbox(t);
      const result = box.ext(["install", "decks", "--from", box.shelf], { input, extra: ASK });
      assert.equal(result.status, 0, result.stderr);
      assert.ok(result.stdout.includes("Install now? [y/N]"), result.stdout);
      assert.match(result.stdout, /Nothing changed\./u);
      assert.deepEqual(box.hostCalls(), []);
      assert.deepEqual(box.registry(), {});
    });
  }

  it("a non-TTY run never waits: it prints the plan and the --yes hint, and asks nothing", (t) => {
    const box = sandbox(t);
    const result = box.ext(["install", "decks", "--from", box.shelf], { input: "y\n" });
    assert.equal(result.status, 0, result.stderr);
    assert.doesNotMatch(result.stdout, /\[y\/N\]/u);
    assert.match(result.stdout, /Nothing changed\. Add --yes to run these\./u);
    assert.deepEqual(box.hostCalls(), []);
  });

  it("CI never waits, even when the prompt is not switched off", (t) => {
    const box = sandbox(t);
    const result = box.ext(["install", "decks", "--from", box.shelf], { input: "y\n", extra: { CI: "1" } });
    assert.doesNotMatch(result.stdout, /\[y\/N\]/u);
    assert.deepEqual(box.hostCalls(), []);
  });

  for (const flag of ["--dry-run", "--json"]) {
    it(`${flag} never waits and runs nothing, even in a terminal`, (t) => {
      const box = sandbox(t);
      const result = box.ext(["install", "decks", "--from", box.shelf, flag], { input: "y\n", extra: ASK });
      assert.equal(result.status, 0, result.stderr);
      assert.doesNotMatch(result.stdout, /\[y\/N\]/u);
      assert.deepEqual(box.hostCalls(), []);
    });
  }

  it("--yes runs without a question", (t) => {
    const box = sandbox(t);
    const result = box.ext(["install", "decks", "--from", box.shelf, "--yes"], { extra: ASK });
    assert.equal(result.status, 0, result.stderr);
    assert.doesNotMatch(result.stdout, /\[y\/N\]/u);
    assert.ok(box.registry()["decks@wjgoarxiv-skills"]);
  });

  it("a failed install shows the host's error and is never reported as installed", (t) => {
    const box = sandbox(t, { broken: ["decks"] });
    const result = box.ext(["install", "decks", "--from", box.shelf], { input: "y\n", extra: ASK });
    assert.equal(result.status, 1, result.stdout);
    assert.match(`${result.stdout}${result.stderr}`, /Plugin "decks" not found in marketplace "wjgoarxiv-skills"/u, "the real error");
    assert.match(result.stderr, /Stopped: `claude plugin install decks@wjgoarxiv-skills` failed/u);
    assert.doesNotMatch(result.stdout, /installed decks@wjgoarxiv-skills/u);
    assert.deepEqual(box.registry(), {});
  });

  it("update asks Update now? and remove asks Remove now?", (t) => {
    const box = sandbox(t);
    assert.equal(box.ext(["install", "decks", "--from", box.shelf, "--yes"]).status, 0);
    const update = box.ext(["update", "decks"], { input: "n\n", extra: ASK });
    assert.ok(update.stdout.includes("Update now? [y/N]"), update.stdout);
    const remove = box.ext(["remove", "decks"], { input: "y\n", extra: ASK });
    assert.ok(remove.stdout.includes("Remove now? [y/N]"), remove.stdout);
    assert.match(remove.stdout, /removed decks@wjgoarxiv-skills/u);
    assert.deepEqual(box.registry(), {});
  });
});

describe("the skill pack is offered once at the end of install and update", () => {
  const install = (box, args = [], options = {}) => box.run(["install", ...args], {
    ...options,
    extra: { LITCLAUDE_ATTRIBUTION_PROMPT: "0", LITCLAUDE_AGENT_FILE_PROMPT: "0", LITCLAUDE_HUD_ACCENT_PROMPT: "0", LITCLAUDE_OUTPUT_STYLE_PROMPT: "0", LITCLAUDE_AGENT_FILE: "off", ...options.extra },
  });
  const QUESTION = /Install the LitFamily skill pack now\?[^\n]*\[y\/N\]/u;

  it("y installs every missing extension plugin from one answer", { timeout: 300_000 }, (t) => {
    const box = sandbox(t);
    box.addShelf();
    const result = install(box, [], { input: "y\n", extra: ASK });
    assert.equal(result.status, 0, `${result.stdout}\n${result.stderr}`);
    assert.match(result.stdout, QUESTION);
    assert.deepEqual(Object.keys(box.registry()).filter((key) => key.endsWith("@wjgoarxiv-skills")).sort(), Object.keys(FAMILIES).map((name) => `${name}@wjgoarxiv-skills`).sort());
    assert.doesNotMatch(result.stdout, /claude plugin install decks@wjgoarxiv-skills\s+# or/u, "no command list in place of the offer");
  });

  it("the question says what it adds: 17 skills, 3D scenes among them, from the shelf, and that Blender is not installed", { timeout: 300_000 }, (t) => {
    const box = sandbox(t);
    box.addShelf();
    const result = install(box, [], { input: "\n", extra: ASK });
    const question = result.stdout.match(/Install the LitFamily skill pack now\?[^\n]*\[y\/N\]/u)[0];
    assert.ok(question.includes("It adds 17 skills (decks, documents, sheets, figures, design, video covers and 3D scenes) to Claude Code from github.com/wjgoarxiv/wjgoarxiv-skills"), question);
    assert.ok(question.includes("Rendering 3D needs Blender, which it does not install."), question);
    assert.ok(question.endsWith("[y/N]"), question);
  });

  it("a person who has the ten is offered only the missing seven, and Enter installs nothing", { timeout: 300_000 }, (t) => {
    const box = sandbox(t);
    box.addShelf();
    mkdirSync(join(box.claude, "plugins"), { recursive: true });
    writeFileSync(join(box.claude, "plugins", "installed_plugins.json"), JSON.stringify({ version: 2, plugins: Object.fromEntries(TEN.map((name) => [`${name}@wjgoarxiv-skills`, [{ scope: "user", version: "0.1.0", installPath: join(box.claude, "plugins", "cache", name) }]])) }));
    const no = install(box, [], { input: "\n", extra: ASK });
    const question = no.stdout.match(/Install the LitFamily skill pack now\?[^\n]*\[y\/N\]/u)[0];
    assert.ok(question.includes("It adds 7 skills (3D scenes)"), question);
    assert.doesNotMatch(question, /decks|documents/u);
    assert.deepEqual(box.hostCalls(), []);
    assert.equal(box.registry()["3dscenes@wjgoarxiv-skills"], undefined);
    rmSync(join(box.lit, "extensions-offer.json"), { force: true });
    const yes = install(box, [], { input: "y\n", extra: ASK });
    assert.equal(yes.status, 0, yes.stderr);
    assert.deepEqual(box.hostCalls(), ["plugin install 3dscenes@wjgoarxiv-skills"], "only the missing family");
    assert.match(yes.stdout, /EXTENSIONS: installed 3dscenes;/u);
  });

  it("a person who has the ten and said No before is not asked about the 3D family", { timeout: 300_000 }, (t) => {
    const box = sandbox(t);
    box.addShelf();
    mkdirSync(join(box.claude, "plugins"), { recursive: true });
    writeFileSync(join(box.claude, "plugins", "installed_plugins.json"), JSON.stringify({ version: 2, plugins: Object.fromEntries(TEN.map((name) => [`${name}@wjgoarxiv-skills`, [{ scope: "user", version: "0.1.0", installPath: join(box.claude, "plugins", "cache", name) }]])) }));
    mkdirSync(box.lit, { recursive: true });
    writeFileSync(join(box.lit, "extensions-offer.json"), `${JSON.stringify({ answer: "no", version: "earlier" })}\n`);
    const result = install(box, [], { input: "y\n", extra: ASK });
    assert.doesNotMatch(result.stdout, QUESTION);
    assert.match(result.stdout, /EXTENSIONS: not installed \(you said no before/u);
    assert.deepEqual(box.hostCalls(), []);
  });

  it("Enter is No: nothing installed, one line on how to add it later, and the No is remembered", { timeout: 300_000 }, (t) => {
    const box = sandbox(t);
    box.addShelf();
    const first = install(box, [], { input: "\n", extra: ASK });
    assert.equal(first.status, 0, first.stderr);
    assert.match(first.stdout, QUESTION);
    assert.match(first.stdout, /EXTENSIONS: skipped; add them later: litclaude-ai extensions install --all/u);
    assert.deepEqual(box.hostCalls(), []);
    const again = install(box, [], { input: "y\n", extra: ASK });
    assert.doesNotMatch(again.stdout, QUESTION, "a remembered No is not asked again");
    assert.match(again.stdout, /EXTENSIONS: not installed \(you said no before; add them any time: litclaude-ai extensions install --all\)/u);
    assert.deepEqual(box.hostCalls(), []);
  });

  it("the product's --yes is not consent, and a non-interactive install prints one line and asks nothing", { timeout: 300_000 }, (t) => {
    const box = sandbox(t);
    box.addShelf();
    const yes = install(box, ["--yes"], { input: "y\n", extra: ASK });
    assert.equal(yes.status, 0, yes.stderr);
    assert.doesNotMatch(yes.stdout, QUESTION);
    assert.match(yes.stdout, /EXTENSIONS: not installed; add the skill pack with: litclaude-ai extensions install --all/u);
    const quiet = install(box, [], { input: "y\n" });
    assert.doesNotMatch(quiet.stdout, QUESTION);
    assert.deepEqual(box.hostCalls(), []);
  });

  it("a failed pack install shows the error and is not reported as installed", { timeout: 300_000 }, (t) => {
    const box = sandbox(t, { broken: ["decks"] });
    box.addShelf();
    const result = install(box, [], { input: "y\n", extra: ASK });
    assert.equal(result.status, 0, "LitClaude itself installed");
    assert.match(result.stderr, /Stopped: `claude plugin install decks@wjgoarxiv-skills` failed/u);
    assert.match(result.stdout, /EXTENSIONS_FAILED: the skill pack was not installed/u);
    assert.equal(box.registry()["decks@wjgoarxiv-skills"], undefined);
  });
});
