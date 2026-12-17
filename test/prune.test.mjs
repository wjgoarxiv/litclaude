// `lit prune`: a read-only, ablation-style report of the agent-facing text a session loads (CLAUDE.md,
// AGENTS.md, rules files). It counts tokens per file, flags lines that restate the code or could become
// a test or lint, and suggests an A/B/C check for the rest. It never writes a file.
import assert from "node:assert/strict";
import { execFileSync, spawnSync } from "node:child_process";
import { createHash } from "node:crypto";
import { mkdirSync, mkdtempSync, readFileSync, realpathSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { after, describe, it } from "node:test";
import { fileURLToPath } from "node:url";

import { estimateTokens, formatPruneReport, isPrunePrompt, pruneReport } from "../plugins/litclaude/lib/prune.mjs";

const repoRoot = fileURLToPath(new URL("..", import.meta.url));
const hookPath = join(repoRoot, "plugins", "litclaude", "bin", "litclaude-hook.js");
const binPath = join(repoRoot, "bin", "litclaude-ai.js");
const temp = realpathSync(mkdtempSync(join(tmpdir(), "litclaude-prune-")));
after(() => rmSync(temp, { recursive: true, force: true }));

const SAMPLE = [
  "# Project rules",
  "",
  "## Layout",
  "",
  "├── src/",
  "│   └── app.js",
  "- `src/app.js` holds the server entry point.",
  "- Run `npm test` before you hand work back.",
  "",
  "## Style",
  "",
  "- Always use 2-space indentation.",
  "- Never leave console.log calls in committed code.",
  "",
  "## Working",
  "",
  "- Explain the tradeoff before a large refactor.",
  "- Ask before deleting user data.",
  "",
].join("\n");

let made = 0;
const project = ({ git = false } = {}) => {
  made += 1;
  const root = join(temp, `p${made}`);
  mkdirSync(join(root, "src"), { recursive: true });
  mkdirSync(join(root, ".claude", "rules"), { recursive: true });
  writeFileSync(join(root, "package.json"), JSON.stringify({ name: `p${made}`, scripts: { test: "node --test" } }));
  writeFileSync(join(root, "src", "app.js"), "export {};\n");
  writeFileSync(join(root, "CLAUDE.md"), SAMPLE);
  writeFileSync(join(root, ".claude", "rules", "tone.md"), "Reply in the user's language.\n");
  if (git) {
    execFileSync("git", ["init", "-q"], { cwd: root });
    execFileSync("git", ["add", "-A"], { cwd: root });
    execFileSync("git", ["-c", "user.name=t", "-c", "user.email=t@example.invalid", "commit", "-q", "-m", "init"], { cwd: root });
  }
  return root;
};
const env = () => ({
  PATH: process.env.PATH,
  HOME: join(temp, "home"),
  CLAUDE_CONFIG_DIR: join(temp, "home", ".claude"),
  LITCLAUDE_HOME: join(temp, "home", ".litclaude"),
  LITCLAUDE_HUD_STATE_ROOT: join(temp, "hud"),
  LITCLAUDE_NO_UPDATE_CHECK: "1",
  NO_COLOR: "1",
});
const sha = (path) => createHash("sha256").update(readFileSync(path)).digest("hex");
const gitStatus = (root) => execFileSync("git", ["status", "--porcelain", "--ignored", "--untracked-files=all"], { cwd: root, encoding: "utf8" });

describe("lit prune — the prompt", () => {
  it("is the whole prompt `lit prune`, any case and spacing", () => {
    assert.equal(isPrunePrompt("lit prune"), true);
    assert.equal(isPrunePrompt("  LIT   Prune \n"), true);
    assert.equal(isPrunePrompt("lit prune my CLAUDE.md please"), false);
    assert.equal(isPrunePrompt("can you lit prune"), false);
    assert.equal(isPrunePrompt(undefined), false);
  });
});

describe("lit prune — the report", () => {
  it("counts tokens per file and in total", () => {
    const report = pruneReport({ cwd: project(), env: env() });
    const paths = report.files.map(({ path }) => path);
    assert.deepEqual(paths, ["CLAUDE.md", ".claude/rules/tone.md"]);
    const claude = report.files[0];
    assert.equal(claude.tokens, estimateTokens(SAMPLE));
    assert.equal(report.totalTokens, report.files.reduce((sum, { tokens }) => sum + tokens, 0));
    assert.ok(estimateTokens("한국어") === 3 && estimateTokens("abcdefgh") === 2, "4 characters per token, one per CJK character");
  });

  it("flags lines that restate the code", () => {
    const [claude] = pruneReport({ cwd: project(), env: env() }).files;
    const lines = claude.restates.map(({ line }) => line);
    assert.deepEqual(lines, [5, 6, 7, 8], "the folder tree, a file the repo has, a package.json script");
  });

  it("flags lines a test or lint could hold", () => {
    const [claude] = pruneReport({ cwd: project(), env: env() }).files;
    assert.deepEqual(claude.lintable.map(({ line }) => line), [12, 13]);
  });

  it("leaves the rest for an ablation-style A/B/C check, by section", () => {
    const [claude] = pruneReport({ cwd: project(), env: env() }).files;
    assert.equal(claude.rest, 2);
    assert.deepEqual(claude.sections.map(({ heading }) => heading).sort(), ["## Layout", "## Style", "## Working"]);
    const text = formatPruneReport(pruneReport({ cwd: project(), env: env() }));
    assert.match(text, /ablation-style/u);
    assert.match(text, /A:.*B:.*C:/su);
    assert.match(text, /CLAUDE\.md ≈ \d+ tokens/u);
    assert.match(text, /nothing was changed/u);
  });

  it("includes the user's own CLAUDE.md and says when there is nothing to read", () => {
    const root = join(temp, "empty");
    mkdirSync(root, { recursive: true });
    writeFileSync(join(root, "package.json"), "{}");
    const home = join(temp, "home-user");
    mkdirSync(join(home, ".claude"), { recursive: true });
    writeFileSync(join(home, ".claude", "CLAUDE.md"), "- Never add AI attribution to commits.\n");
    const report = pruneReport({ cwd: root, env: { ...env(), HOME: home, CLAUDE_CONFIG_DIR: join(home, ".claude") } });
    assert.deepEqual(report.files.map(({ path }) => path), ["~/.claude/CLAUDE.md"]);
    assert.match(formatPruneReport(pruneReport({ cwd: root, env: env() })), /No agent-facing text found/u);
  });
});

describe("lit prune — read-only on every surface", () => {
  it("the hook answers `lit prune` with a short route context and the report, and changes no file", () => {
    const root = project({ git: true });
    const before = sha(join(root, "CLAUDE.md"));
    const result = spawnSync(process.execPath, [hookPath, "user-prompt-submit"], {
      cwd: root,
      encoding: "utf8",
      env: env(),
      input: JSON.stringify({ hook_event_name: "UserPromptSubmit", prompt: "lit prune", cwd: root, session_id: "s-prune", prompt_id: "p-1" }),
    });
    assert.equal(result.status, 0, result.stderr);
    const context = JSON.parse(result.stdout).hookSpecificOutput.additionalContext;
    const [route, report] = context.split("<litclaude-prune-report>");
    assert.ok(report, "the report rides in its own data block");
    assert.ok(route.length < 600, `route context stays short (${route.length} chars)`);
    assert.match(route, /do not (?:edit|create)/iu);
    assert.match(report, /CLAUDE\.md ≈ \d+ tokens/u);
    assert.equal(sha(join(root, "CLAUDE.md")), before);
    assert.equal(gitStatus(root), "", "no file created, changed or removed");
  });

  it("`litclaude-ai prune` prints the same report from a terminal, and --json the data", () => {
    const root = project({ git: true });
    const before = sha(join(root, "CLAUDE.md"));
    const text = spawnSync(process.execPath, [binPath, "prune"], { cwd: root, encoding: "utf8", env: env() });
    assert.equal(text.status, 0, text.stderr);
    assert.match(text.stdout, /CLAUDE\.md ≈ \d+ tokens/u);
    const json = spawnSync(process.execPath, [binPath, "prune", "--json", "--root", root], { cwd: temp, encoding: "utf8", env: env() });
    assert.equal(json.status, 0, json.stderr);
    assert.equal(JSON.parse(json.stdout).files[0].path, "CLAUDE.md");
    assert.equal(sha(join(root, "CLAUDE.md")), before);
    assert.equal(gitStatus(root), "");
  });

  it("a large file keeps the whole context under the host's inline limit", () => {
    const root = project();
    writeFileSync(join(root, "AGENTS.md"), Array.from({ length: 2000 }, (_, i) => `- Always use tabs in file${i}.js, never spaces.`).join("\n"));
    const text = formatPruneReport(pruneReport({ cwd: root, env: env() }));
    assert.ok(text.length < 8000, `${text.length} chars`);
  });

  it("the prune code imports no write call", () => {
    const source = readFileSync(join(repoRoot, "plugins", "litclaude", "lib", "prune.mjs"), "utf8");
    assert.doesNotMatch(source, /\b(?:writeFile|appendFile|rmSync|unlink|rename|mkdir|copyFile|truncate|createWriteStream)\w*\b/u);
  });
});
