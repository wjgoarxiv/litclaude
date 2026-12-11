// The LitClaude App edition is the plugin a person uploads to the Claude app (chat), Cowork and Duet.
// Those surfaces load skills, commands and agents only: a top-level bin/ makes them refuse the whole plugin,
// and hooks, MCP, LSP, output styles and settings never run there. The edition is generated from
// plugins/litclaude by tools/build-app-edition.mjs; these checks hold the generated folder to those limits.
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { existsSync, mkdtempSync, readdirSync, readFileSync, rmSync, statSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, relative, resolve } from "node:path";
import { after, before, describe, it } from "node:test";
import { fileURLToPath } from "node:url";

const root = fileURLToPath(new URL("..", import.meta.url));
const buildScript = join(root, "tools", "build-app-edition.mjs");
const allowlistPath = join(root, "tools", "app-edition.json");
const committed = join(root, "plugins", "litclaude-app");
const temp = mkdtempSync(join(tmpdir(), "litclaude-app-edition-"));
after(() => rmSync(temp, { recursive: true, force: true }));

const MAX_FILE_BYTES = 262144;
const MAX_FILES = 400;
const IMAGE = /\.(png|jpe?g|gif|webp|svg)$/i;
const FORBIDDEN_ROOT = ["bin", "hooks", ".mcp.json", ".lsp.json", "output-styles", "settings.json", "lib", "vendor", "scripts"];
// LitClaude's own runtime: its hooks, guards, card, CLI and plugin scripts. Advice about hooks in the user's own code
// (React hooks, git pre-commit hooks) is fine; a line that says LitClaude will do something there is not.
const FALSE_PROMISE = new RegExp(
  [
    String.raw`\$\{CLAUDE_PLUGIN_ROOT\}`,
    String.raw`\blitclaude-(ai|hook|lsp)\b`,
    String.raw`\b(prompt|stop|pre-?write|PreToolUse|PostToolUse|UserPromptSubmit|SessionStart|route|plugin|LitClaude) hooks?\b`,
    String.raw`\bhook-(injected|assisted|added)\b`,
    String.raw`\bthe hook (injects|starts|adds|routes|holds|checks|blocks|shows|answers)\b`,
    String.raw`\b(start-work|pre-write) guard\b`,
    String.raw`\bHUD\b|\bLIT card\b`,
    String.raw`\b(boulder\.json|workflow-stage|scaffold-plan|goal-propose)\b`,
    String.raw`\bpublic[-_]source[-_]read\b|\bpublic-read\b|\bEnterWorktree\b|claude --worktree`,
    String.raw`\blit (approve|deny|cancel|skip-row|pause|resume)\b|\bthe (hook|guard) allows\b`,
  ].join("|"),
  "i",
);

const build = (out) => spawnSync(process.execPath, [buildScript, "--out", out], { cwd: root, encoding: "utf8" });
const walk = (dir) =>
  readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const path = join(dir, entry.name);
    return entry.isDirectory() ? walk(path) : [path];
  });
const snapshot = (dir) => new Map(walk(dir).map((path) => [relative(dir, path), readFileSync(path)]));
const readJson = (path) => JSON.parse(readFileSync(path, "utf8"));

describe("LitClaude App edition", () => {
  const out = join(temp, "first");
  let result;
  before(() => {
    result = build(out);
  });

  it("builds without error", () => {
    assert.equal(existsSync(buildScript), true, "tools/build-app-edition.mjs exists");
    assert.equal(result.status, 0, result.stderr);
  });

  it("has nothing at its root that the Claude app refuses or never runs", () => {
    for (const name of FORBIDDEN_ROOT) assert.equal(existsSync(join(out, name)), false, `${name} must not ship`);
    for (const name of ["skills", "agents"]) assert.equal(existsSync(join(out, name)), true, `${name}/ ships`);
  });

  it("carries a plugin.json whose name and listing fields follow the directory rules", () => {
    const manifest = readJson(join(out, ".claude-plugin", "plugin.json"));
    const core = readJson(join(root, "plugins", "litclaude", ".claude-plugin", "plugin.json"));
    assert.equal(manifest.name, "litclaude-app");
    assert.equal(manifest.displayName, "LitClaude App");
    assert.equal(manifest.version, core.version);
    assert.equal(manifest.license, "MIT");
    for (const key of ["description", "author", "homepage", "repository"]) assert.ok(manifest[key], `${key} is set`);
    for (const key of ["hooks", "mcpServers", "lspServers", "outputStyles", "userConfig"]) {
      assert.equal(key in manifest, false, `${key} is not declared`);
    }
    for (const text of [manifest.name, manifest.displayName]) {
      assert.doesNotMatch(text, /^claude-|official|duet/i, text);
    }
  });

  it("ships a README of at least 40 words in English and Korean, a LICENSE and a privacy note", () => {
    for (const name of ["README.md", "README_ko-KR.md", "LICENSE", "PRIVACY.md"]) {
      assert.equal(existsSync(join(out, name)), true, `${name} ships`);
    }
    const words = readFileSync(join(out, "README.md"), "utf8").split(/\s+/u).filter(Boolean);
    assert.ok(words.length >= 40, `README has ${words.length} words`);
  });

  it("keeps every non-image file within 256 KiB and the file count within budget", () => {
    const files = walk(out);
    assert.ok(files.length <= MAX_FILES, `${files.length} files`);
    for (const file of files.filter((path) => !IMAGE.test(path))) {
      assert.ok(statSync(file).size <= MAX_FILE_BYTES, `${relative(out, file)} is ${statSync(file).size} bytes`);
    }
  });

  it("ships exactly the allowlisted skills, commands and agents", () => {
    const allow = readJson(allowlistPath);
    const names = (dir, strip) =>
      existsSync(join(out, dir)) ? readdirSync(join(out, dir)).map((name) => name.replace(strip, "")).sort() : [];
    assert.deepEqual(names("skills", /$/u), [...allow.skills].sort());
    assert.deepEqual(names("commands", /\.md$/u), [...allow.commands].sort());
    assert.deepEqual(names("agents", /\.md$/u), [...allow.agents].sort());
    const listed = spawnSync(process.execPath, [buildScript, "--list"], { cwd: root, encoding: "utf8" });
    assert.equal(listed.status, 0, listed.stderr);
    assert.deepEqual(JSON.parse(listed.stdout).skills.sort(), [...allow.skills].sort());
  });

  it("resolves every relative link and bundled path a shipped markdown file names", () => {
    const missing = [];
    for (const file of walk(out).filter((path) => path.endsWith(".md"))) {
      const text = readFileSync(file, "utf8");
      for (const [, target] of text.matchAll(/\]\(([^)\s#]+)(?:#[^)]*)?\)/gu)) {
        if (/^[a-z]+:/iu.test(target) || !/\/|\.[a-z0-9]+$/iu.test(target)) continue;
        if (!existsSync(resolve(dirname(file), target))) missing.push(`${relative(out, file)} -> ${target}`);
      }
      if (/\/skills\/[^/]+\/SKILL\.md$/u.test(file)) {
        for (const [path] of text.matchAll(/(?<![\w./-])(?:references|scripts|assets|templates)\/[\w./-]*\w/gu)) {
          if (!existsSync(join(dirname(file), path))) missing.push(`${relative(out, file)} -> ${path}`);
        }
      }
    }
    assert.deepEqual(missing, []);
  });

  it("addresses only skills, commands and agents the edition ships", () => {
    const shipped = new Set(["skills", "commands", "agents"].filter((dir) => existsSync(join(out, dir))).flatMap((dir) =>
      readdirSync(join(out, dir)).map((name) => name.replace(/\.md$/u, ""))));
    const dangling = [];
    for (const file of walk(out).filter((path) => path.endsWith(".md"))) {
      const text = readFileSync(file, "utf8");
      assert.doesNotMatch(text, /\blitclaude:[a-z]/u, `${relative(out, file)} still names the Claude Code plugin`);
      for (const [, name] of text.matchAll(/\blitclaude-app:([a-z][\w-]*)/gu)) {
        if (!shipped.has(name)) dangling.push(`${relative(out, file)} -> litclaude-app:${name}`);
      }
    }
    assert.deepEqual([...new Set(dangling)], []);
  });

  it("promises no hook, HUD, guard, status line or CLI behaviour in a shipped skill, command or agent", () => {
    const offenders = [];
    for (const dir of ["skills", "commands", "agents"].filter((name) => existsSync(join(out, name)))) {
      for (const file of walk(join(out, dir)).filter((path) => path.endsWith(".md"))) {
        readFileSync(file, "utf8").split("\n").forEach((line, index) => {
          if (FALSE_PROMISE.test(line)) offenders.push(`${relative(out, file)}:${index + 1}: ${line.trim().slice(0, 120)}`);
        });
      }
    }
    assert.deepEqual(offenders, []);
  });

  it("keeps angle brackets out of every frontmatter description (the app upload refuses XML tags)", () => {
    const offenders = [];
    for (const dir of ["skills", "commands", "agents"].filter((name) => existsSync(join(out, name)))) {
      for (const file of walk(join(out, dir)).filter((path) => path.endsWith(".md"))) {
        const front = readFileSync(file, "utf8").match(/^---\n([\s\S]*?)\n---/);
        const description = front?.[1].match(/^description:([\s\S]*?)(?=^\S[^:\n]*:|$(?![\s\S]))/m)?.[1] ?? "";
        if (/[<>]/.test(description)) offenders.push(relative(out, file));
      }
    }
    assert.deepEqual(offenders, []);
  });

  it("builds the same bytes twice, and the committed copy is that build", () => {
    const second = join(temp, "second");
    assert.equal(build(second).status, 0);
    const a = snapshot(out);
    const b = snapshot(second);
    assert.deepEqual([...b.keys()].sort(), [...a.keys()].sort());
    for (const [path, bytes] of a) assert.ok(bytes.equals(b.get(path)), `${path} differs between builds`);
    const c = snapshot(committed);
    assert.deepEqual([...c.keys()].sort(), [...a.keys()].sort(), "plugins/litclaude-app is stale: run npm run build:app-edition");
    for (const [path, bytes] of a) assert.ok(bytes.equals(c.get(path)), `plugins/litclaude-app/${path} is stale`);
  });

  // The npm package carries the Claude Code marketplace, and the installer registers it on the user's machine. The app
  // edition is not packed, so a marketplace entry for it would point at a missing folder there; it ships as a zip.
  it("stays out of the npm package and out of the Claude Code marketplace", () => {
    const pkg = readJson(join(root, "package.json"));
    assert.ok(pkg.files.includes("!plugins/litclaude-app/**"), "the npm files list excludes the app edition");
    assert.equal(pkg.scripts["build:app-edition"], "node tools/build-app-edition.mjs");
    const market = readJson(join(root, ".claude-plugin", "marketplace.json"));
    assert.equal(market.plugins.some((plugin) => plugin.name === "litclaude-app"), false);
  });
});
