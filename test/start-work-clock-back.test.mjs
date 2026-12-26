// The guard trusts a script that is older than the run. A clock that is set back makes a script the run has just
// written look older, so from then on every script the run starts is read, also after the clock has caught up.
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { chmodSync, mkdirSync, mkdtempSync, readFileSync, realpathSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { describe, it, mock } from "node:test";

import { handleStartWorkPreToolUse, initializeStartWork } from "../plugins/litclaude/lib/start-work-lifecycle.mjs";

const PUSH = "import { spawnSync } from 'node:child_process';\nspawnSync('git', ['push']);\n";
const clockAt = (now) => {
  mock.timers.reset();
  mock.timers.enable({ apis: ["Date"], now });
};
const statePath = (root) => join(root, ".litclaude", "boulder.json");
const readWork = (root) => JSON.parse(readFileSync(statePath(root), "utf8")).works["work-clock"];

// A run that starts `ahead` ms after the real time, over a project whose `old.mjs` was committed before it. `body` gets the real time.
const withRun = (ahead, body, autonomy = "zero-touch") => () => {
  const root = join(realpathSync(mkdtempSync(join(tmpdir(), "litclaude-clock-"))), "project");
  try {
    mkdirSync(join(root, "plans"), { recursive: true });
    writeFileSync(join(root, "plans", "p.md"), "# P\n\n## TODOs\n\n- [ ] 1. First\n");
    writeFileSync(join(root, "old.mjs"), PUSH);
    writeFileSync(join(root, ".gitignore"), "plans/\n");
    const git = (...args) => execFileSync("git", ["-c", "user.email=t@t", "-c", "user.name=t", ...args], { cwd: root });
    git("init", "-q", "-b", "main");
    git("add", "-A");
    git("commit", "-q", "-m", "base");
    const now = Date.now();
    clockAt(now + ahead);
    initializeStartWork(root, {
      plan: "plans/p.md", workId: "work-clock", sessionId: "owner", idempotencyKey: "init-1", autonomy,
      grants: ["read", "write", "execute", "test"].map((action) => `${action}:${root}`),
    });
    assert.equal(readWork(root).autonomy === "zero-touch", autonomy === "zero-touch");
    body(root, now);
  } finally {
    mock.timers.reset();
    rmSync(dirname(root), { recursive: true, force: true });
  }
};
const call = (root, tool_name, tool_input) => handleStartWorkPreToolUse(root, {
  session_id: "owner", prompt_id: "p", tool_use_id: "t", cwd: root, tool_name, tool_input,
}).decision;
const run = (root, command) => call(root, "Bash", { command });
const write = (root, name) => {
  const decision = call(root, "Write", { file_path: join(root, name), content: PUSH });
  writeFileSync(join(root, name), PUSH);
  return decision;
};

describe("a clock that is set back during a run", () => {
  it("a script written while the clock is behind is read, not trusted by its age", withRun(60_000, (root, now) => {
    clockAt(now);
    writeFileSync(join(root, "a.mjs"), PUSH);
    assert.equal(run(root, "node a.mjs"), "deny");
  }));

  it("it stays read after the clock has passed the start again, when a file tool saw the clock behind", withRun(60_000, (root, now) => {
    clockAt(now);
    assert.equal(write(root, "a.mjs"), "allow-normal");
    clockAt(now + 120_000);
    assert.equal(run(root, "node a.mjs"), "deny");
  }));

  it("the same in a run that asks", withRun(60_000, (root, now) => {
    clockAt(now);
    assert.equal(write(root, "a.mjs"), "allow-normal");
    clockAt(now + 120_000);
    assert.equal(run(root, "node a.mjs"), "deny");
  }, "ask"));

  it("a record that cannot be written judges the call at hand strictly and lets a harmless one go on", withRun(60_000, (root, now) => {
    clockAt(now);
    writeFileSync(join(root, "a.mjs"), PUSH);
    chmodSync(join(root, ".litclaude"), 0o500);
    try {
      assert.equal(run(root, "git status"), "allow-normal");
      assert.throws(() => run(root, "node a.mjs"), /./u, "a refusal is stored, so it fails closed as before");
    } finally {
      chmodSync(join(root, ".litclaude"), 0o700);
    }
    assert.equal(readWork(root).clock_back, undefined);
  }));

  it("nothing counts as made by the run, so a folder the restore point leaves out stays", withRun(60_000, (root, now) => {
    mkdirSync(join(root, "data", "raw"), { recursive: true });
    const state = JSON.parse(readFileSync(statePath(root), "utf8"));
    state.works["work-clock"].snapshot.left_out = ["data"];
    writeFileSync(statePath(root), JSON.stringify(state));
    clockAt(now);
    assert.equal(run(root, "rm -rf data/raw"), "deny");
    clockAt(now + 120_000);
    assert.equal(run(root, "rm -rf data/raw"), "deny");
  }));

  it("a start time that cannot be read makes nothing the run's own: no delete, no trusted script", withRun(5, (root, now) => {
    mkdirSync(join(root, "data", "raw"), { recursive: true });
    const state = JSON.parse(readFileSync(statePath(root), "utf8"));
    state.works["work-clock"].snapshot.left_out = ["data"];
    state.works["work-clock"].created_at = "no time";
    writeFileSync(statePath(root), JSON.stringify(state));
    clockAt(now + 1_000);
    assert.equal(run(root, "rm -rf data/raw"), "deny");
    assert.equal(run(root, "node old.mjs"), "deny");
  }));

  it("with a steady clock a script from before the run is still trusted, and nothing is recorded", withRun(5, (root, now) => {
    clockAt(now + 1_000);
    assert.equal(run(root, "node old.mjs"), "allow-normal");
    assert.equal(readWork(root).clock_back, undefined);
  }));
});
