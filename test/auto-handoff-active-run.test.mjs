// B-STALL-2 (2026-12-13): during an active start-work run the automatic handoff never fired, because the start-work
// driver answered every Stop first and the handoff check sat below it. Seen twice in a live session: the host's own
// autocompact came instead. The handoff is now checked before the driver while a run of this session is active, and
// with compaction on, the one stop after the handoff turn is let through so the session goes idle and the mod compacts.
import assert from "node:assert/strict";
import { execFileSync, spawnSync } from "node:child_process";
import { mkdirSync, mkdtempSync, readFileSync, realpathSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { describe, it } from "node:test";
import { fileURLToPath } from "node:url";

const repoRoot = fileURLToPath(new URL("..", import.meta.url));
const binPath = join(repoRoot, "bin", "litclaude-ai.js");
const hookPath = join(repoRoot, "plugins", "litclaude", "bin", "litclaude-hook.js");
const hookHome = join(tmpdir(), "litclaude-handoff-run-home");
const SID = "owner";

const runCli = (root, args) => spawnSync(process.execPath, [binPath, "start-work", ...args, "--root", root, "--json"], {
  cwd: root, encoding: "utf8", maxBuffer: 10 * 1024 * 1024,
});
let stops = 0;
const stop = (root, active = false) => {
  stops += 1;
  const result = spawnSync(process.execPath, [hookPath, "stop"], {
    cwd: root, encoding: "utf8",
    input: JSON.stringify({ cwd: root, hook_event_name: "Stop", session_id: SID, prompt_id: `stop-${stops}`, stop_hook_active: active }),
    env: Object.fromEntries(Object.entries({ ...process.env, HOME: hookHome, CLAUDE_CONFIG_DIR: join(hookHome, ".claude") })
      .filter(([key]) => key !== "CLAUDE_PROJECT_DIR" && !key.startsWith("LITCLAUDE_AUTO_HANDOFF"))),
  });
  assert.equal(result.status, 0, result.stderr);
  return result.stdout.trim() ? JSON.parse(result.stdout.trim().split("\n").at(-1)) : null;
};
const isHandoff = (output) => output?.decision === "block" && /LitClaude automatic handoff/u.test(output.reason);

const project = ({ compact }) => {
  const root = join(realpathSync(mkdtempSync(join(tmpdir(), "litclaude-handoff-run-"))), "project");
  mkdirSync(join(root, "plans"), { recursive: true });
  writeFileSync(join(root, "ok.mjs"), "process.exit(1);\n");
  writeFileSync(join(root, "plans", "p.md"), "# P\n\nOrchestration: single lane\n\n## TODOs\n\n- [ ] 1. First\n- [ ] 2. Second\n\n## Done when\n\ncheck: `node ok.mjs`\n");
  execFileSync("git", ["init", "-q", "-b", "run-branch"], { cwd: root });
  execFileSync("git", ["-c", "user.email=t@t", "-c", "user.name=t", "commit", "-q", "--allow-empty", "-m", "base"], { cwd: root });
  const init = runCli(root, [
    "init", "--plan", "plans/p.md", "--work-id", "work-1", "--session-id", SID,
    ...[`read:${root}`, `write:${root}`, `execute:${root}`, `test:${root}`].flatMap((grant) => ["--grant", grant]),
    "--idempotency-key", "init-1",
  ]);
  assert.equal(init.status, 0, init.stderr);
  const dir = join(root, ".litclaude", "auto-handoff");
  mkdirSync(dir, { recursive: true });
  writeFileSync(join(dir, "settings.json"), JSON.stringify({ enabled: true, percent: 10, compact }));
  writeFileSync(join(dir, `context-${SID}.json`), JSON.stringify({ session_id: SID, percent: 55, window: 200000, updated_at: Date.now() }));
  return root;
};
const withProject = (options, body) => () => {
  const root = project(options);
  try { body(root); } finally { rmSync(dirname(root), { recursive: true, force: true }); }
};
const session = (root) => JSON.parse(readFileSync(join(root, ".litclaude", "auto-handoff", `session-${SID}.json`), "utf8"));

describe("B-STALL-2: the automatic handoff fires during an active start-work run", () => {
  it("with compaction on: the handoff blocks first, the next stop is let through once, then the run continues", withProject({ compact: true }, (root) => {
    const first = stop(root);
    assert.ok(isHandoff(first), `the crossing must ask for the handoff, got ${JSON.stringify(first)}`);
    assert.match(first.reason, /compacts at the idle/u, "the active-run directive with compaction");
    assert.equal(session(root).pending, true);
    assert.equal(stop(root, true), null, "the stop after the handoff turn is let through so the session goes idle");
    const third = stop(root, true);
    assert.equal(third?.decision, "block", "after that one stop the run's continuation is back");
    assert.ok(!isHandoff(third), "the handoff fires once per crossing");
  }));

  it("with compaction off: the handoff blocks first, then the run continues at once", withProject({ compact: false }, (root) => {
    const first = stop(root);
    assert.ok(isHandoff(first), `the crossing must ask for the handoff, got ${JSON.stringify(first)}`);
    assert.match(first.reason, /continue the current row/u);
    const second = stop(root, true);
    assert.equal(second?.decision, "block", "nothing compacts, so the run continues on the next stop");
    assert.ok(!isHandoff(second));
  }));

  it("below the chosen percent the run's continuation is unchanged", withProject({ compact: true }, (root) => {
    writeFileSync(join(root, ".litclaude", "auto-handoff", `context-${SID}.json`), JSON.stringify({ session_id: SID, percent: 5, window: 200000, updated_at: Date.now() }));
    const output = stop(root);
    assert.equal(output?.decision, "block");
    assert.ok(!isHandoff(output));
  }));
});
