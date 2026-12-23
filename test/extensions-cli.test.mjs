import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { chmodSync, existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, symlinkSync, utimesSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { delimiter, dirname, join, resolve } from "node:path";
import { describe, it } from "node:test";
import { fileURLToPath } from "node:url";

// `litclaude-ai extensions` runs Claude Code's own plugin commands. Here a stand-in `claude` keeps the host's two
// records in a throwaway HOME, so each verb is checked against the same files the real host writes.
const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const FAKE = join(root, "test", "helpers", "fake-claude-plugins.mjs");
const FAMILIES = {
  decks: ["lit-pptx"],
  documents: ["lit-docx"],
  sheets: ["lit-xlsx"],
  figures: ["lit-diagram-drawer", "lit-schematic", "lit-scientific-visualization"],
  design: ["frontend-ui-ux", "visual-qa"],
  "video-covers": ["lit-typographic-motion", "readme-studio"],
  "3dscenes": ["3d-director", "3d-build", "3d-lookdev", "3d-assets", "3d-web", "3d-review", "3d-plant"],
};
const THREE_D = FAMILIES["3dscenes"];

const writeShelf = (dir, versions = {}) => {
  mkdirSync(join(dir, ".claude-plugin"), { recursive: true });
  writeFileSync(join(dir, ".claude-plugin", "marketplace.json"), JSON.stringify({
    name: "wjgoarxiv-skills",
    plugins: Object.keys(FAMILIES).map((name) => ({ name, source: `./plugins/${name}` })),
  }));
  for (const [family, ids] of Object.entries(FAMILIES)) {
    const plugin = join(dir, "plugins", family);
    mkdirSync(join(plugin, ".claude-plugin"), { recursive: true });
    writeFileSync(join(plugin, ".claude-plugin", "plugin.json"), JSON.stringify({ name: family, version: versions[family] ?? "0.1.0" }));
    for (const id of ids) {
      mkdirSync(join(plugin, "skills", id), { recursive: true });
      writeFileSync(join(plugin, "skills", id, "SKILL.md"), `---\nname: ${id}\n---\n${versions[family] ?? "0.1.0"}\n`);
    }
  }
};

const sandbox = (t) => {
  const path = mkdtempSync(join(tmpdir(), "litclaude-ext-cli-"));
  t.after(() => rmSync(path, { recursive: true, force: true, maxRetries: 10, retryDelay: 100 }));
  const bin = join(path, "bin");
  mkdirSync(bin);
  writeFileSync(join(bin, "claude"), `#!/bin/sh\nexec '${process.execPath}' '${FAKE}' "$@"\n`);
  chmodSync(join(bin, "claude"), 0o755);
  const project = join(path, "project");
  mkdirSync(project);
  const shelf = join(path, "shelf");
  writeShelf(shelf);
  const claude = join(path, "claude");
  const log = join(path, "host.log");
  const env = {
    ...process.env,
    PATH: `${bin}${delimiter}${process.env.PATH}`,
    HOME: path,
    CLAUDE_CONFIG_DIR: claude,
    CLAUDE_HOME: claude,
    LITCLAUDE_HOME: join(path, "lit"),
    XDG_CACHE_HOME: join(path, "cache"),
    FAKE_CLAUDE_LOG: log,
    CI: "1",
    NO_COLOR: "1",
    LITCLAUDE_NO_UPDATE_CHECK: "1",
    LITCLAUDE_NO_AUTO_UPDATE: "1",
  };
  const run = (...args) => spawnSync(process.execPath, [join(root, "bin", "litclaude-ai.js"), "--no-auto-update", "extensions", ...args], {
    cwd: project, encoding: "utf8", timeout: 60000, env,
  });
  const hostCalls = () => (existsSync(log) ? readFileSync(log, "utf8").trim().split("\n").filter((line) => line && line !== "--version") : []);
  const registry = () => {
    const file = join(claude, "plugins", "installed_plugins.json");
    return existsSync(file) ? JSON.parse(readFileSync(file, "utf8")).plugins : {};
  };
  const ownSkill = (base, id) => {
    const dir = join(base, "skills", id);
    mkdirSync(dir, { recursive: true });
    writeFileSync(join(dir, "SKILL.md"), `---\nname: ${id}\n---\nmy own\n`);
    writeFileSync(join(dir, "notes.txt"), "keep me\n");
    return dir;
  };
  return { path, project, shelf, claude, env, run, hostCalls, registry, ownSkill };
};

const ok = (result) => {
  assert.equal(result.status, 0, `${result.stdout}\n${result.stderr}`);
  return result.stdout;
};

describe("litclaude-ai extensions", () => {
  it("lists the extensions as not installed on a fresh machine, also as JSON", (t) => {
    const box = sandbox(t);
    const text = ok(box.run("list"));
    for (const ids of Object.values(FAMILIES)) for (const id of ids) assert.match(text, new RegExp(`${id}\\s+\\S+\\s+not installed`, "u"));
    assert.match(text, /Marketplace: not added/u);
    const json = JSON.parse(ok(box.run("list", "--json")));
    assert.equal(json.extensions.length, 17);
    assert.deepEqual(json.extensions.slice(10).map((row) => [row.id, row.plugin]), THREE_D.map((id) => [id, "3dscenes"]));
    assert.ok(json.extensions.every((row) => row.state === "not installed"));
    assert.deepEqual(box.hostCalls(), []);
  });

  it("one 3D skill installs its plugin, lists as installed, updates to current and is removed; no stub is needed", (t) => {
    const box = sandbox(t);
    const done = ok(box.run("install", "3d-build", "--from", box.shelf, "--yes"));
    assert.match(done, /installed 3dscenes@wjgoarxiv-skills 0\.1\.0/u);
    for (const id of THREE_D) assert.ok(done.includes(`${id}: ${join(box.claude, "plugins", "cache", "wjgoarxiv-skills", "3dscenes", "0.1.0", "skills", id, "SKILL.md")}`), id);
    assert.deepEqual(box.hostCalls(), [`plugin marketplace add ${box.shelf}`, "plugin install 3dscenes@wjgoarxiv-skills"]);
    const list = ok(box.run("list"));
    for (const id of THREE_D) assert.match(list, new RegExp(`${id}\\s+3dscenes\\s+installed 0\\.1\\.0 \\(user`, "u"));
    assert.match(list, /lit-pptx\s+decks\s+not installed/u);
    assert.match(ok(box.run("update", "--yes")), /current 3dscenes@wjgoarxiv-skills 0\.1\.0/u);
    assert.equal(box.run("check").status, 0);
    const plan = ok(box.run("remove", "3d-web"));
    assert.match(plan, /3dscenes@wjgoarxiv-skills carries 3d-director, 3d-build, 3d-lookdev, 3d-assets, 3d-web, 3d-review, 3d-plant; removing it removes all of them/u);
    assert.match(ok(box.run("remove", "3d-web", "--yes")), /removed 3dscenes@wjgoarxiv-skills/u);
    assert.equal(box.registry()["3dscenes@wjgoarxiv-skills"], undefined);
    assert.match(ok(box.run("list")), /3d-plant\s+3dscenes\s+not installed/u);
  });

  it("--family 3dscenes and --all name the 3D plugin; --all installs every family from one run", (t) => {
    const box = sandbox(t);
    assert.match(ok(box.run("install", "--family", "3dscenes", "--from", box.shelf)), /claude plugin install 3dscenes@wjgoarxiv-skills/u);
    assert.deepEqual(box.hostCalls(), []);
    ok(box.run("install", "--all", "--from", box.shelf, "--yes"));
    assert.deepEqual(Object.keys(box.registry()).sort(), Object.keys(FAMILIES).map((name) => `${name}@wjgoarxiv-skills`).sort());
    assert.match(ok(box.run("help")), /3dscenes/u);
  });

  it("a skill of the user's own named like a 3D skill stops the install of that plugin and is never touched", (t) => {
    const box = sandbox(t);
    const own = box.ownSkill(box.claude, "3d-build");
    const stopped = box.run("install", "3dscenes", "--from", box.shelf, "--yes");
    assert.equal(stopped.status, 1, stopped.stdout);
    assert.ok(stopped.stderr.includes("~/claude/skills/3d-build would compete with 3dscenes:3d-build"), stopped.stderr);
    assert.deepEqual(box.hostCalls(), []);
    assert.ok(existsSync(join(own, "notes.txt")));
    assert.match(ok(box.run("list")), /3d-build\s+3dscenes\s+not installed; a skill of your own has this name/u);
  });

  it("a real install fetches the shelf first when the cached copy is older than the plugin asked for, and not otherwise", (t) => {
    const box = sandbox(t);
    ok(box.run("install", "decks", "--from", box.shelf, "--yes"));
    const known = join(box.claude, "plugins", "known_marketplaces.json");
    // The host's own clone, left from before the 3D editions: same source, an older catalogue in its install location.
    const stale = join(box.path, "stale-clone");
    writeShelf(stale);
    const catalog = join(stale, ".claude-plugin", "marketplace.json");
    const older = JSON.parse(readFileSync(catalog, "utf8"));
    older.plugins = older.plugins.filter((plugin) => plugin.name !== "3dscenes");
    writeFileSync(catalog, JSON.stringify(older));
    const record = JSON.parse(readFileSync(known, "utf8"));
    record["wjgoarxiv-skills"].installLocation = stale;
    writeFileSync(known, JSON.stringify(record));
    const before = box.hostCalls().length;

    const plan = ok(box.run("install", "3dscenes"));
    assert.ok(plan.includes("claude plugin marketplace update wjgoarxiv-skills"), plan);
    assert.equal(box.hostCalls().length, before, "a dry run calls no host command");
    ok(box.run("install", "3dscenes", "--yes"));
    assert.deepEqual(box.hostCalls().slice(before), ["plugin marketplace update wjgoarxiv-skills", "plugin install 3dscenes@wjgoarxiv-skills"]);

    // A cached copy that already lists the plugin needs no fetch.
    const fresh = sandbox(t);
    ok(fresh.run("install", "decks", "--from", fresh.shelf, "--yes"));
    const mark = fresh.hostCalls().length;
    ok(fresh.run("install", "3dscenes", "--yes"));
    assert.deepEqual(fresh.hostCalls().slice(mark), ["plugin install 3dscenes@wjgoarxiv-skills"]);
  });

  it("install only prints its plan without --yes, then runs the host lines with --yes", (t) => {
    const box = sandbox(t);
    const plan = ok(box.run("install", "decks", "--from", box.shelf));
    assert.ok(plan.includes(`claude plugin marketplace add ${box.shelf}`), plan);
    assert.ok(plan.includes("claude plugin install decks@wjgoarxiv-skills"), plan);
    assert.match(plan, /Nothing changed\. Add --yes/u);
    assert.deepEqual(box.hostCalls(), [], "a dry run calls no host command");
    assert.deepEqual(box.registry(), {});

    const done = ok(box.run("install", "lit-pptx", "--from", box.shelf, "--yes"));
    assert.match(done, /installed decks@wjgoarxiv-skills 0\.1\.0/u);
    assert.deepEqual(box.hostCalls(), [`plugin marketplace add ${box.shelf}`, "plugin install decks@wjgoarxiv-skills"]);
    assert.equal(box.registry()["decks@wjgoarxiv-skills"][0].version, "0.1.0");
    const list = ok(box.run("list"));
    assert.match(list, /lit-pptx\s+decks\s+installed 0\.1\.0 \(user, \d{4}-\d\d-\d\d\)/u);
    assert.ok(list.includes(`Marketplace: wjgoarxiv-skills from ${box.shelf}`), list);
    assert.match(ok(box.run("install", "decks", "--yes")), /already installed \(0\.1\.0\)/u);
  });

  it("stops at a same-name skill of the user's own, names it, and installs once it is moved aside", (t) => {
    const box = sandbox(t);
    const personal = box.ownSkill(box.claude, "lit-pptx");
    const project = box.ownSkill(join(box.project, ".claude"), "lit-pptx");
    const stopped = box.run("install", "decks", "--from", box.shelf, "--yes");
    assert.equal(stopped.status, 1, stopped.stdout);
    assert.match(stopped.stderr, /Stopped: a skill of your own has the name of an extension/u);
    assert.ok(stopped.stderr.includes("~/claude/skills/lit-pptx would compete with decks:lit-pptx"), stopped.stderr);
    assert.ok(stopped.stderr.includes("~/project/.claude/skills/lit-pptx would compete with decks:lit-pptx"), stopped.stderr);
    assert.deepEqual(box.hostCalls(), [], "nothing ran");
    assert.ok(existsSync(join(personal, "notes.txt")) && existsSync(join(project, "notes.txt")), "never touched");

    const moves = stopped.stderr.split("\n").filter((line) => line.trim().startsWith("d=")).map((line) => line.trim());
    assert.equal(moves.length, 2);
    for (const line of moves) {
      const moved = spawnSync("bash", ["-c", line], { cwd: box.project, env: box.env, encoding: "utf8" });
      assert.equal(moved.status, 0, moved.stderr);
    }
    assert.ok(!existsSync(personal) && !existsSync(project));
    const [stamp] = readdirSync(join(box.claude, "extension-backups"));
    assert.equal(readFileSync(join(box.claude, "extension-backups", stamp, "lit-pptx", "notes.txt"), "utf8"), "keep me\n");

    ok(box.run("install", "decks", "--from", box.shelf, "--yes"));
    const check = box.run("check");
    assert.equal(check.status, 0, check.stdout);
    assert.match(check.stdout, /Nothing needs action/u);
    assert.match(check.stdout, /note: 2 backup folder\(s\) in extension-backups/u);
  });

  it("--allow-shadow installs beside a same-name skill with a warning, and check then reports it", (t) => {
    const box = sandbox(t);
    const personal = box.ownSkill(box.claude, "visual-qa");
    const result = box.run("install", "design", "--from", box.shelf, "--yes", "--allow-shadow");
    assert.equal(result.status, 0, result.stderr);
    assert.match(result.stderr, /Warning: these skills of your own will load beside the extension/u);
    assert.ok(existsSync(join(personal, "notes.txt")));
    const check = box.run("check");
    assert.equal(check.status, 1);
    assert.match(check.stdout, /NEEDS ACTION: ~\/claude\/skills\/visual-qa competes with design:visual-qa/u);
    assert.match(check.stdout, /fix: d="\$HOME\/claude\/extension-backups\/\$\(date \+%Y%m%d-%H%M%S\)"; mkdir -p "\$d" && mv "\$HOME\/claude\/skills\/visual-qa" "\$d"\//u);
    assert.match(ok(box.run("list")), /visual-qa\s+design\s+installed 0\.1\.0[^\n]*\n\s+competes with ~\/claude\/skills\/visual-qa \(personal\)/u);
  });

  it("update refreshes the shelf first, installs a changed version, and reports current otherwise", (t) => {
    const box = sandbox(t);
    ok(box.run("install", "decks", "figures", "--from", box.shelf, "--yes"));
    writeShelf(box.shelf, { decks: "0.1.1" });
    const plan = ok(box.run("update"));
    assert.match(plan, /claude plugin marketplace update wjgoarxiv-skills\n\s+claude plugin update decks@wjgoarxiv-skills\n\s+claude plugin update figures@wjgoarxiv-skills/u);
    const before = box.hostCalls().length;
    const done = ok(box.run("update", "--yes"));
    assert.deepEqual(box.hostCalls().slice(before), [
      "plugin marketplace update wjgoarxiv-skills",
      "plugin update decks@wjgoarxiv-skills",
      "plugin update figures@wjgoarxiv-skills",
    ]);
    assert.match(done, /updated decks@wjgoarxiv-skills 0\.1\.0 -> 0\.1\.1/u);
    assert.match(done, /current figures@wjgoarxiv-skills 0\.1\.0/u);
    assert.match(ok(box.run("update", "decks", "--yes")), /current decks@wjgoarxiv-skills 0\.1\.1/u);
  });

  it("remove uninstalls through the host and refuses a skill folder of the user's own", (t) => {
    const box = sandbox(t);
    ok(box.run("install", "decks", "--from", box.shelf, "--yes"));
    const own = box.ownSkill(box.claude, "lit-docx");
    const refused = box.run("remove", "lit-docx", "--yes");
    assert.equal(refused.status, 1);
    assert.match(refused.stderr, /Refused: ~\/claude\/skills\/lit-docx is a skill of your own/u);
    assert.ok(existsSync(join(own, "notes.txt")));
    assert.ok(!box.hostCalls().some((line) => line.includes("uninstall")));

    const plan = ok(box.run("remove", "decks"));
    assert.match(plan, /claude plugin uninstall decks@wjgoarxiv-skills/u);
    assert.ok(box.registry()["decks@wjgoarxiv-skills"], "the dry run keeps it");
    assert.match(ok(box.run("remove", "decks", "--yes")), /removed decks@wjgoarxiv-skills/u);
    assert.equal(box.registry()["decks@wjgoarxiv-skills"], undefined);
    assert.match(ok(box.run("remove", "lit-schematic", "--yes")), /figures@wjgoarxiv-skills is not installed/u);
  });

  it("prune-backups lists dated backups with sizes and deletes them only with --yes", (t) => {
    const box = sandbox(t);
    const backups = join(box.claude, "extension-backups");
    const stamp = (date) => `${date.getFullYear()}${String(date.getMonth() + 1).padStart(2, "0")}${String(date.getDate()).padStart(2, "0")}-120000`;
    const oldOne = join(backups, stamp(new Date(Date.now() - 40.5 * 24 * 60 * 60 * 1000)));
    const newOne = join(backups, stamp(new Date(Date.now() - 1.5 * 24 * 60 * 60 * 1000)));
    for (const dir of [oldOne, newOne]) {
      mkdirSync(join(dir, "lit-pptx"), { recursive: true });
      writeFileSync(join(dir, "lit-pptx", "SKILL.md"), "x".repeat(2048));
    }
    mkdirSync(join(box.path, "elsewhere"));
    symlinkSync(join(box.path, "elsewhere"), join(backups, "20260101-000000"));

    const dry = ok(box.run("prune-backups"));
    assert.ok(dry.includes(`${oldOne}  2.0 KiB, `), dry);
    assert.match(dry, /2\.0 KiB, 4[01] day\(s\) old, holds lit-pptx/u);
    assert.ok(dry.includes(`left alone (not a dated backup folder): ${join(backups, "20260101-000000")}`), dry);
    assert.match(dry, /Would delete 2 folder\(s\), 4\.0 KiB\. Nothing changed/u);
    assert.ok(existsSync(oldOne) && existsSync(newOne));

    const older = ok(box.run("prune-backups", "--older-than", "30", "--yes"));
    assert.ok(older.includes(`deleted ${oldOne}`), older);
    assert.ok(older.includes(`kept (newer): ${newOne}`), older);
    assert.ok(!existsSync(oldOne) && existsSync(newOne));
    assert.ok(existsSync(join(box.path, "elsewhere")), "a symlink target is never followed");
  });

  it("prune-versions deletes old LitClaude version folders only with --yes and keeps the current one and the runtimes", (t) => {
    const box = sandbox(t);
    const current = JSON.parse(readFileSync(join(root, "package.json"), "utf8")).version;
    const parents = [join(box.claude, "plugins", "cache", "litclaude-ai", "litclaude"), join(box.path, "lit", "litclaude-ai")];
    for (const parent of parents) {
      for (const name of ["1.0.1", current]) {
        mkdirSync(join(parent, name), { recursive: true });
        writeFileSync(join(parent, name, "plugin.txt"), "x".repeat(1024));
      }
    }
    mkdirSync(join(box.path, "elsewhere"));
    symlinkSync(join(box.path, "elsewhere"), join(parents[0], "1.0.2"));
    const runtime = join(box.path, "cache", "litclaude", "office-runtime");
    mkdirSync(runtime, { recursive: true });

    const dry = ok(box.run("prune-versions"));
    for (const parent of parents) assert.ok(dry.includes(`${join(parent, "1.0.1")}  1.0 KiB`), dry);
    assert.match(dry, /Would delete 2 folder\(s\), 2\.0 KiB\. Nothing changed/u);
    assert.match(dry, /close older Claude Code sessions first/u);
    for (const parent of parents) assert.ok(existsSync(join(parent, "1.0.1")));

    const done = ok(box.run("prune-versions", "--yes"));
    for (const parent of parents) {
      assert.ok(done.includes(`deleted ${join(parent, "1.0.1")}`), done);
      assert.ok(!existsSync(join(parent, "1.0.1")));
      assert.ok(existsSync(join(parent, current)), "the current version stays");
    }
    assert.ok(existsSync(join(box.path, "elsewhere")) && existsSync(join(parents[0], "1.0.2")), "a symlinked version folder is left alone");
    assert.ok(existsSync(runtime), "the runtime caches stay; the extensions reuse them");
    assert.match(ok(box.run("prune-versions")), /No old LitClaude version folders/u);
  });

  it("stops before any change when the shelf cannot be fetched or --from is not a clone", (t) => {
    const box = sandbox(t);
    const offline = box.run("install", "decks", "--yes");
    assert.equal(offline.status, 1);
    assert.match(offline.stderr, /Stopped: `claude plugin marketplace add wjgoarxiv\/wjgoarxiv-skills` failed, so no plugin was installed or updated/u);
    assert.match(offline.stderr, /--from <path to a wjgoarxiv-skills clone>/u);
    assert.deepEqual(box.hostCalls(), ["plugin marketplace add wjgoarxiv/wjgoarxiv-skills"], "no install after a failed shelf");
    assert.deepEqual(box.registry(), {});

    const wrong = box.run("install", "decks", "--from", join(box.path, "missing"), "--yes");
    assert.equal(wrong.status, 1);
    assert.match(wrong.stderr, /is not a wjgoarxiv-skills clone/u);

    ok(box.run("install", "decks", "--from", box.shelf, "--yes"));
    rmSync(box.shelf, { recursive: true });
    const gone = box.run("update", "--yes");
    assert.equal(gone.status, 1);
    assert.match(gone.stderr, /points at .*which no longer exists/u);
    const check = box.run("check");
    assert.equal(check.status, 1);
    assert.match(check.stdout, /fix: claude plugin marketplace add wjgoarxiv\/wjgoarxiv-skills/u);
  });

  it("prune-backups never deletes through a project .claude that is a symlink", (t) => {
    const box = sandbox(t);
    const other = join(box.path, "other");
    const keep = join(other, "extension-backups", "20240101-000000", "keepme");
    mkdirSync(keep, { recursive: true });
    symlinkSync(other, join(box.project, ".claude"));
    const result = ok(box.run("prune-backups", "--yes"));
    assert.ok(existsSync(keep), result);
    assert.ok(!result.includes("deleted"), result);
    assert.match(result, /left alone \(reached through a symlink\)/u);
  });

  it("a --dry-run anywhere keeps a write verb a dry run, even before --yes", (t) => {
    const box = sandbox(t);
    const plan = ok(box.run("install", "decks", "--from", box.shelf, "--dry-run", "--yes"));
    assert.match(plan, /Nothing changed\. Add --yes/u);
    assert.deepEqual(box.hostCalls(), []);
    assert.deepEqual(box.registry(), {});
  });

  it("check, list, doctor and prune-backups survive an unreadable folder inside a backup", (t) => {
    if (process.getuid?.() === 0) return t.skip("root reads every folder");
    const box = sandbox(t);
    const locked = join(box.claude, "extension-backups", "20260101-120000", "lit-pptx");
    mkdirSync(join(locked, "inner"), { recursive: true });
    chmodSync(locked, 0o000);
    try {
      const check = box.run("check");
      assert.equal(check.status, 0, check.stderr);
      assert.match(check.stdout, /note: 1 backup folder\(s\) in extension-backups, size unknown/u);
      ok(box.run("list"));
      const doctor = spawnSync(process.execPath, [join(root, "bin", "litclaude-ai.js"), "--no-auto-update", "doctor", "--dry-run"], { cwd: box.project, encoding: "utf8", env: box.env });
      assert.match(doctor.stdout, /EXTENSIONS: none installed; nothing needs action/u);
      assert.match(doctor.stdout, /ICON_FONT|AUTO_HANDOFF|Would/u);
      const prune = box.run("prune-backups", "--yes");
      assert.equal(prune.status, 1, prune.stdout);
      assert.match(prune.stdout, /size unknown/u);
      assert.match(prune.stderr, /could not delete/u);
    } finally {
      chmodSync(locked, 0o755);
    }
  });

  it("a project-scope install of another folder is left to that folder, and other plugins still run", (t) => {
    const box = sandbox(t);
    ok(box.run("install", "figures", "--from", box.shelf, "--yes"));
    const registryFile = join(box.claude, "plugins", "installed_plugins.json");
    const data = JSON.parse(readFileSync(registryFile, "utf8"));
    const elsewhere = join(box.path, "elsewhere-repo");
    mkdirSync(elsewhere);
    data.plugins["decks@wjgoarxiv-skills"] = [{ scope: "project", projectPath: elsewhere, installPath: join(box.claude, "plugins", "cache", "x"), version: "0.1.0" }];
    writeFileSync(registryFile, JSON.stringify(data));
    const install = ok(box.run("install", "decks"));
    assert.match(install, /claude plugin install decks@wjgoarxiv-skills/u);
    assert.ok(install.includes(elsewhere), install);
    const before = box.hostCalls().length;
    const removed = ok(box.run("remove", "decks", "figures", "--yes"));
    assert.deepEqual(box.hostCalls().slice(before), ["plugin uninstall figures@wjgoarxiv-skills"]);
    assert.ok(removed.includes(elsewhere), removed);
    assert.ok(box.registry()["decks@wjgoarxiv-skills"], "the other folder's install stays");
  });

  it("remove of a plugin succeeds beside a same-name skill of the user's own, which stays", (t) => {
    const box = sandbox(t);
    ok(box.run("install", "decks", "--from", box.shelf, "--yes"));
    const own = box.ownSkill(box.claude, "lit-pptx");
    const removed = box.run("remove", "decks", "--yes");
    assert.equal(removed.status, 0, removed.stderr);
    assert.match(removed.stdout, /removed decks@wjgoarxiv-skills/u);
    assert.match(`${removed.stdout}${removed.stderr}`, /~\/claude\/skills\/lit-pptx is a skill of your own[^\n]*stays/u);
    assert.ok(existsSync(join(own, "notes.txt")));
  });

  it("--older-than reads the date in the backup folder's name, not its mtime", (t) => {
    const box = sandbox(t);
    const stamp = (date) => `${date.getFullYear()}${String(date.getMonth() + 1).padStart(2, "0")}${String(date.getDate()).padStart(2, "0")}-120000`;
    const backups = join(box.claude, "extension-backups");
    const old = join(backups, stamp(new Date(Date.now() - 40 * 24 * 60 * 60 * 1000)));
    const fresh = join(backups, stamp(new Date(Date.now() - 2 * 24 * 60 * 60 * 1000)));
    mkdirSync(old, { recursive: true });
    mkdirSync(fresh, { recursive: true });
    const past = new Date(Date.now() - 90 * 24 * 60 * 60 * 1000);
    utimesSync(fresh, past, past);
    const result = ok(box.run("prune-backups", "--older-than", "30", "--yes"));
    assert.ok(!existsSync(old), result);
    assert.ok(existsSync(fresh), result);
  });

  it("help names the extensions verbs, and an unknown verb or option is refused", (t) => {
    const box = sandbox(t);
    const help = spawnSync(process.execPath, [join(root, "bin", "litclaude-ai.js"), "--help"], { encoding: "utf8", env: box.env });
    assert.match(help.stdout, /extensions <list\|check\|install\|update\|remove\|prune-backups\|prune-versions>/u);
    assert.match(ok(box.run("--help")), /prune-backups \[--older-than <days>\]/u);
    assert.equal(box.run("frobnicate").status, 64);
    assert.equal(box.run("install", "decks", "--force").status, 64);
    assert.equal(box.run("install", "slides").status, 64);
  });
});
