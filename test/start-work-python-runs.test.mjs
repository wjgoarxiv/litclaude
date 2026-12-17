// B-PYTEST (2026-12-13): the guard parked a Python project's own test run (`python -m pytest -q /app/tests`, `pytest -q
// tests`) and its own script (`python app.py config`) as unclassified mutating commands, so a run could never run its
// plan's Done-when check. They now run the
// way `node --test` and `node <script>` do: a test or an execute on the paths they name, judged by the same grants.
import assert from "node:assert/strict";
import { execFileSync, spawnSync } from "node:child_process";
import { mkdirSync, mkdtempSync, realpathSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { describe, it } from "node:test";
import { fileURLToPath } from "node:url";

const repoRoot = fileURLToPath(new URL("..", import.meta.url));
const binPath = join(repoRoot, "bin", "litclaude-ai.js");
const hookPath = join(repoRoot, "plugins", "litclaude", "bin", "litclaude-hook.js");

const project = () => {
  const root = join(realpathSync(mkdtempSync(join(tmpdir(), "litclaude-python-"))), "project");
  for (const dir of ["plans", "tests"]) mkdirSync(join(root, dir), { recursive: true });
  writeFileSync(join(root, "app.py"), "print('ok')\n");
  writeFileSync(join(root, "tests", "test_a.py"), "def test_one():\n    assert True\n");
  writeFileSync(join(root, "plans", "p.md"), "# P\n\n## TODOs\n\n- [ ] 1. First\n\n## Done when\n\ncheck: `python -m pytest -q tests`\n");
  execFileSync("git", ["init", "-q", "-b", "run-branch"], { cwd: root });
  execFileSync("git", ["-c", "user.email=t@t", "-c", "user.name=t", "commit", "-q", "--allow-empty", "-m", "base"], { cwd: root });
  const home = join(dirname(root), "home");
  mkdirSync(home, { recursive: true });
  const init = spawnSync(process.execPath, [binPath, "start-work",
    "init", "--plan", "plans/p.md", "--work-id", "work-1", "--session-id", "owner",
    ...[`read:${root}`, `write:${root}`, `execute:${root}`, `test:${root}`].flatMap((grant) => ["--grant", grant]),
    "--idempotency-key", "init-1", "--root", root, "--json"], { cwd: root, encoding: "utf8" });
  assert.equal(init.status, 0, init.stderr);
  return root;
};
const decision = (root, command) => {
  const home = join(dirname(root), "home");
  const result = spawnSync(process.execPath, [hookPath, "pre-tool-use"], {
    cwd: root, encoding: "utf8",
    input: JSON.stringify({ cwd: root, hook_event_name: "PreToolUse", session_id: "owner", prompt_id: "p", tool_use_id: "t", tool_name: "Bash", tool_input: { command } }),
    env: Object.fromEntries(Object.entries({ ...process.env, HOME: home, CLAUDE_CONFIG_DIR: join(home, ".claude") }).filter(([key]) => key !== "CLAUDE_PROJECT_DIR")),
  });
  assert.equal(result.status, 0, result.stderr);
  const output = result.stdout.trim() ? JSON.parse(result.stdout) : null;
  return output?.hookSpecificOutput?.permissionDecision ?? "allow";
};
const withProject = (body) => () => {
  const root = project();
  try { body(root); } finally { rmSync(dirname(root), { recursive: true, force: true }); }
};

describe("B-PYTEST: a Python project's own test runs and scripts run inside the grants", () => {
  it("runs pytest with flags, a value flag, folders, files and test ids, by relative or absolute path", withProject((root) => {
    const allowed = [
      "python -m pytest -q tests",
      `python -m pytest -q ${root}/tests`,
      "python3 -m pytest -q -p no:cacheprovider tests",
      "python -m pytest -q tests/test_a.py::test_one -x",
      `pytest -q ${root}/tests`,
      "pytest",
      "python -m pytest -q",
      "python --version",
      "python app.py config",
      `python3 ${root}/app.py --verbose`,
    ];
    const wrong = allowed.filter((command) => decision(root, command) !== "allow");
    assert.deepEqual(wrong, [], "each of these must run");
  }));

  it("keeps inline code that names an outside path, a path outside the grants and a missing script refused", withProject((root) => {
    const refused = [
      "python -c \"import os\" /etc/hosts",
      "pytest -q /etc",
      `python -m pytest -q --rootdir=${dirname(dirname(root))}`,
      "python missing.py",
      "python -m pip install requests",
    ];
    const wrong = refused.filter((command) => decision(root, command) === "allow");
    assert.deepEqual(wrong, [], "none of these may run");
  }));
});
