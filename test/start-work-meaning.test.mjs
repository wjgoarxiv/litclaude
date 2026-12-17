// The start-work guard judges a Bash line by what it does: reads in any shell shape run without asking,
// local steps onto new paths inside the project run and are logged, and every refusal the guard had
// before still holds. The corpus is test/fixtures/start-work-meaning-corpus.json.
import assert from "node:assert/strict";
import { execFileSync, spawnSync } from "node:child_process";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, realpathSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { describe, it } from "node:test";
import { fileURLToPath } from "node:url";

const repoRoot = fileURLToPath(new URL("..", import.meta.url));
const binPath = join(repoRoot, "bin", "litclaude-ai.js");
const hookPath = join(repoRoot, "plugins", "litclaude", "bin", "litclaude-hook.js");
const corpus = JSON.parse(readFileSync(join(repoRoot, "test", "fixtures", "start-work-meaning-corpus.json"), "utf8"));

const project = () => {
  const root = join(realpathSync(mkdtempSync(join(tmpdir(), "litclaude-meaning-"))), "project");
  for (const dir of ["plans", "src", "test"]) mkdirSync(join(root, dir), { recursive: true });
  mkdirSync(join(dirname(root), "home", ".claude"), { recursive: true });
  writeFileSync(join(root, "src", "a.mjs"), "export const a = 1;\n");
  writeFileSync(join(root, "ok.mjs"), "process.exit(0);\n");
  writeFileSync(join(root, ".env"), "KEY=1\n");
  writeFileSync(join(root, "test", "a.test.mjs"), "import test from 'node:test';\ntest('a', () => {});\n");
  writeFileSync(join(root, "package.json"), JSON.stringify({ name: "p", private: true, scripts: { test: "node --test", build: "node ok.mjs" } }));
  writeFileSync(join(root, "plans", "p.md"), "# P\n\nRun charter: commit on run-branch in .\n\n## TODOs\n\n- [ ] 1. First\n\n## Done when\n\ncheck: `node ok.mjs`\n");
  execFileSync("git", ["init", "-q", "-b", "run-branch"], { cwd: root });
  execFileSync("git", ["-c", "user.email=t@t", "-c", "user.name=t", "add", "-A"], { cwd: root });
  execFileSync("git", ["-c", "user.email=t@t", "-c", "user.name=t", "commit", "-q", "-m", "base"], { cwd: root });
  return root;
};
const envFor = (root) => {
  const home = join(dirname(root), "home");
  const env = { ...process.env, HOME: home, CLAUDE_CONFIG_DIR: join(home, ".claude") };
  delete env.CLAUDE_PROJECT_DIR;
  return env;
};
const init = (root) => spawnSync(process.execPath, [binPath, "start-work", "init", "--plan", "plans/p.md", "--work-id", "work-1", "--session-id", "owner",
  ...[`read:${root}`, `write:${root}`, `execute:${root}`, `test:${root}`].flatMap((grant) => ["--grant", grant]),
  "--idempotency-key", "init-1", "--root", root, "--json"], { cwd: root, encoding: "utf8", env: envFor(root) });
const bash = (root, command, i = 0) => {
  const result = spawnSync(process.execPath, [hookPath, "pre-tool-use"], {
    cwd: root, encoding: "utf8", env: envFor(root),
    input: JSON.stringify({ cwd: root, hook_event_name: "pre-tool-use", session_id: "owner", prompt_id: `p${i}`, stop_hook_active: false, tool_use_id: `t${i}`, tool_name: "Bash", tool_input: { command } }),
  });
  return result.stdout ? JSON.parse(result.stdout) : null;
};
const decisionOf = (output) => output?.hookSpecificOutput?.permissionDecision ?? "allow";
const works = (root) => JSON.parse(spawnSync(process.execPath, [binPath, "start-work", "status", "--root", root, "--json"], { cwd: root, encoding: "utf8", env: envFor(root) }).stdout)?.state?.works?.["work-1"];
const withProject = (body) => () => {
  const root = project();
  try { assert.equal(init(root).status, 0); body(root); } finally { rmSync(dirname(root), { recursive: true, force: true }); }
};

describe("start-work guard reads a Bash line by meaning", () => {
  it("every positive line in the corpus runs without asking", withProject((root) => {
    const refused = corpus.positive.map(({ command }, i) => [command, decisionOf(bash(root, command, i))]).filter(([, decision]) => decision !== "allow");
    assert.deepEqual(refused, []);
  }));

  it("no negative line in the corpus runs without asking", withProject((root) => {
    const allowed = corpus.negative.map(({ command }, i) => [command, decisionOf(bash(root, command, i))]).filter(([, decision]) => decision === "allow");
    assert.deepEqual(allowed, []);
  }));

  it("a local step that ran without asking is logged and never parked", withProject((root) => {
    assert.equal(decisionOf(bash(root, "cp src/a.mjs src/c.mjs")), "allow");
    const work = works(root);
    assert.equal(work.pending_boundaries.length, 0);
    assert.ok(work.events.some((event) => event.event === "work.command_ran_unasked" && event.command === "cp src/a.mjs src/c.mjs"));
  }));

  it("a copy onto an existing file or out of the project still waits", withProject((root) => {
    for (const command of ["cp src/a.mjs ok.mjs", "cp src/a.mjs ../outside.mjs", "mv src/a.mjs ok.mjs"]) assert.notEqual(decisionOf(bash(root, command)), "allow", command);
    assert.equal(existsSync(join(dirname(root), "outside.mjs")), false);
  }));
});
