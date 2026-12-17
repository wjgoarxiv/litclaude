// Parallel lanes in one session each run the PreToolUse guard in their own process. A guard that
// parked a step from a lockless snapshot let two writers take the same revision, and the ledger then
// refused every later write. These tests hold the fix: writes take the state lock and re-read, a
// ledger already split by such a race is repaired by `start-work repair-ledger`, and a conflict that
// touches authority still fails closed.
import assert from "node:assert/strict";
import { spawn, spawnSync } from "node:child_process";
import { existsSync, mkdtempSync, mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, it } from "node:test";
import { fileURLToPath } from "node:url";

const repoRoot = fileURLToPath(new URL("..", import.meta.url));
const binPath = join(repoRoot, "bin", "litclaude-ai.js");
const hookPath = join(repoRoot, "plugins", "litclaude", "bin", "litclaude-hook.js");
const lifecycleUrl = new URL("../plugins/litclaude/lib/start-work-lifecycle.mjs", import.meta.url).href;

const childEnv = () => {
  const env = { ...process.env };
  delete env.CLAUDE_PROJECT_DIR;
  return env;
};
const fixtureRoot = () => mkdtempSync(join(tmpdir(), "litclaude-ledger-race-"));
const parse = (result) => JSON.parse(result.stdout);
const ledgerPath = (root) => join(root, ".litclaude", "start-work", "ledger.jsonl");
const statePath = (root) => join(root, ".litclaude", "boulder.json");
const ledger = (root) => readFileSync(ledgerPath(root), "utf8").split("\n").filter(Boolean).map((line) => JSON.parse(line));
const writeLedger = (root, events) => writeFileSync(ledgerPath(root), events.map((event) => `${JSON.stringify(event)}\n`).join(""));

const runCli = (root, args) => spawnSync(process.execPath, [binPath, "start-work", ...args, "--root", root, "--json"], {
  cwd: root,
  encoding: "utf8",
  env: childEnv(),
});

const preTool = (root, command, overrides = {}) => spawnSync(process.execPath, [hookPath, "pre-tool-use"], {
  cwd: root,
  encoding: "utf8",
  input: JSON.stringify({
    cwd: root,
    hook_event_name: "pre-tool-use",
    session_id: "session-root",
    prompt_id: "prompt-tool",
    tool_use_id: "tool-use-1",
    tool_name: "Bash",
    tool_input: { command },
    ...overrides,
  }),
  env: childEnv(),
});

const initialize = (root) => {
  mkdirSync(join(root, "plans"), { recursive: true });
  writeFileSync(join(root, "plans", "approved.md"), "# Approved\n\n## TODOs\n\n- [ ] Ship safely\n");
  const result = runCli(root, [
    "init", "--plan", "plans/approved.md", "--work-id", "work-1", "--session-id", "session-root",
    "--grant", `read:${root}`, "--grant", `write:${root}`, "--grant", `execute:${root}`, "--grant", `test:${root}`,
    "--idempotency-key", "init-1",
  ]);
  assert.equal(result.status, 0, result.stderr);
};

const denyReason = (result) => {
  assert.equal(result.status, 0, result.stderr);
  const output = JSON.parse(result.stdout);
  assert.equal(output.hookSpecificOutput.permissionDecision, "deny");
  return output.hookSpecificOutput.permissionDecisionReason;
};

// One child process: waits for the shared start time, then parks `count` distinct pushes through the
// guard, the way a lane's PreToolUse hook does.
const appenderSource = `
import { handleStartWorkPreToolUse } from ${JSON.stringify(lifecycleUrl)};
const [root, lane, count, startAt] = process.argv.slice(1);
while (Date.now() < Number(startAt)) {}
const errors = [];
for (let index = 0; index < Number(count); index += 1) {
  try {
    const decision = handleStartWorkPreToolUse(root, {
      cwd: root, session_id: "session-root", agent_id: "lane-" + lane, prompt_id: "prompt-" + lane + "-" + index,
      tool_use_id: "tool-" + lane + "-" + index, tool_name: "Bash",
      tool_input: { command: "git push origin lane" + lane + "-" + index },
    });
    if (decision.decision !== "deny" || !decision.parked) errors.push("not parked: " + JSON.stringify(decision).slice(0, 200));
  } catch (error) {
    errors.push(String(error?.message ?? error));
  }
}
process.stdout.write(JSON.stringify(errors));
`;

const runAppender = (root, lane, count, startAt) => new Promise((resolveRun) => {
  const child = spawn(process.execPath, ["--input-type=module", "-e", appenderSource, root, String(lane), String(count), String(startAt)], {
    env: childEnv(),
  });
  let stdout = "";
  let stderr = "";
  child.stdout.on("data", (chunk) => { stdout += chunk; });
  child.stderr.on("data", (chunk) => { stderr += chunk; });
  child.on("close", (code) => resolveRun({ code, stdout, stderr }));
});

describe("start-work ledger under parallel writers", () => {
  it("concurrent guard processes never give two events one revision, and lose no parked step", async () => {
    const root = fixtureRoot();
    try {
      initialize(root);
      const lanes = 4;
      const perLane = 4;
      const startAt = Date.now() + 700;
      const results = await Promise.all(Array.from({ length: lanes }, (_, lane) => runAppender(root, lane, perLane, startAt)));
      for (const result of results) {
        assert.equal(result.code, 0, result.stderr);
        assert.deepEqual(JSON.parse(result.stdout), [], "no writer may fail its call because another writer raced it");
      }
      const events = ledger(root);
      const revisions = events.map(({ revision }) => revision);
      assert.equal(new Set(revisions).size, revisions.length, `duplicate revision in ledger: ${revisions.join(",")}`);
      assert.equal(events.filter(({ event }) => event === "work.command_parked").length, lanes * perLane);
      const state = JSON.parse(readFileSync(statePath(root), "utf8"));
      assert.equal(state.works["work-1"].pending_boundaries.length, lanes * perLane, "a lost update dropped a parked step");
      assert.equal(state.revision, Math.max(...revisions));
      assert.equal(runCli(root, ["status"]).status, 0);
    } finally {
      rmSync(root, { recursive: true, force: true });
    }
  });
});

describe("start-work repair-ledger", () => {
  // The shape a race leaves: the live state holds one event at revision N, the ledger another.
  const splitByRace = (root, variant) => {
    denyReason(preTool(root, "git push origin first"));
    const events = ledger(root);
    const parked = events.at(-1);
    assert.equal(parked.event, "work.command_parked");
    const loser = variant === "different-event"
      ? { event_id: `work-1:${parked.revision}:lane.started`, event: "lane.started", work_id: "work-1", revision: parked.revision, timestamp: parked.timestamp, agent_id: "lane-x", worktree_path: root }
      : { ...parked, boundary_id: "boundary-00000000000000000000", timestamp: new Date().toISOString() };
    writeLedger(root, [...events.slice(0, -1), loser]);
    return { parked, loser };
  };

  for (const variant of ["different-event", "same-event"]) {
    it(`a ledger split by a race (${variant}) is named in the refusal, repaired, and the guard then works`, () => {
      const root = fixtureRoot();
      try {
        initialize(root);
        const { parked, loser } = splitByRace(root, variant);
        assert.notEqual(runCli(root, ["status"]).status, 0, "the split ledger must still be refused before repair");
        const refusal = denyReason(preTool(root, "git push origin second", { tool_use_id: "tool-use-2" }));
        assert.match(refusal, /litclaude-ai start-work repair-ledger/u);

        const repaired = runCli(root, ["repair-ledger"]);
        assert.equal(repaired.status, 0, repaired.stdout);
        const receipt = parse(repaired);
        assert.equal(receipt.repaired, true);
        assert.deepEqual(receipt.quarantined.map(({ event_id: id }) => id), [loser.event_id]);
        const sideFile = join(root, ".litclaude", "start-work", "ledger.quarantine.jsonl");
        assert.equal(existsSync(sideFile), true);
        const aside = readFileSync(sideFile, "utf8").split("\n").filter(Boolean).map((line) => JSON.parse(line));
        assert.deepEqual(aside.map(({ event }) => event), [loser]);
        assert.equal(aside[0].kept_event_id, parked.event_id);

        const after = ledger(root);
        assert.equal(new Set(after.map(({ revision }) => revision)).size, after.length);
        assert.ok(after.some((event) => JSON.stringify(event) === JSON.stringify(parked)), "the live state's event is kept");
        assert.ok(after.some(({ event }) => event === "work.ledger_repaired"), "the repair records itself in the ledger");
        assert.equal(runCli(root, ["status"]).status, 0);

        const next = denyReason(preTool(root, "git push origin second", { tool_use_id: "tool-use-2" }));
        assert.doesNotMatch(next, /failed closed/u);
        const write = preTool(root, "", { tool_name: "Write", tool_input: { file_path: join(root, "ok.txt"), content: "ok" } });
        assert.equal(write.status, 0, write.stderr);
        assert.equal(write.stdout, "", "a granted write runs after the repair");
        assert.equal(parse(runCli(root, ["repair-ledger"])).repaired, false, "a second repair finds nothing to do");
      } finally {
        rmSync(root, { recursive: true, force: true });
      }
    });
  }

  it("a conflict that touches authority is not repaired and still fails closed", () => {
    for (const variant of ["forged-grant", "altered-init"]) {
      const root = fixtureRoot();
      try {
        initialize(root);
        const events = ledger(root);
        const init = events[0];
        assert.equal(init.event, "work.initialized");
        const forged = variant === "forged-grant"
          ? { event_id: `work-1:${init.revision}:work.resumed`, event: "work.resumed", work_id: "work-1", revision: init.revision, timestamp: init.timestamp, grant_id: "grant-forged" }
          : { ...init, authority_envelope_id: "authority-forged" };
        writeLedger(root, [variant === "forged-grant" ? init : forged, ...(variant === "forged-grant" ? [forged] : []), ...events.slice(1)]);
        const before = readFileSync(ledgerPath(root), "utf8");

        const repaired = runCli(root, ["repair-ledger"]);
        assert.notEqual(repaired.status, 0);
        assert.match(parse(repaired).error.message, /authority/u);
        assert.equal(readFileSync(ledgerPath(root), "utf8"), before, "a refused repair changes nothing");
        assert.equal(existsSync(join(root, ".litclaude", "start-work", "ledger.quarantine.jsonl")), false);
        assert.notEqual(runCli(root, ["status"]).status, 0);
        assert.match(denyReason(preTool(root, "git push origin second")), /failed closed/u);
      } finally {
        rmSync(root, { recursive: true, force: true });
      }
    }
  });
});
