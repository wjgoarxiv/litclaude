// Durable iteration counter for the litgoal Stop-hook autoloop (the /goal-equivalent
// completion loop). The counter is the PRIMARY safety brake: the Stop hook blocks
// stopping only while it can durably increment this counter under the cap. If the
// counter cannot be read or written, the hook fails SAFE (allows stopping) rather
// than risk a runaway loop. State lives at `.litclaude/litgoal/autoloop.json`.
import { existsSync, readFileSync, renameSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { requireStateDir, STATE_WRITE_FLAG } from "../project-state-root.mjs";
import { appendLitgoalLedger } from "./ledger.mjs";
import { litgoalGoalsPath, litgoalLedgerPath, litgoalLockDir, litgoalStateDir } from "./paths.mjs";
import { reopenStaleCriteria } from "./freshness.mjs";
import { readLitgoalState, withLitgoalLock, writeLitgoalState } from "./state.mjs";
import { openCriticalUnknowns } from "./unknowns.mjs";

// The plugin's own bin by path: a bare `litclaude-ai` on PATH can be an older global copy.
const OWN_CLI = fileURLToPath(new URL("../../bin/litclaude-ai", import.meta.url));

export const litgoalAutoloopPath = (cwd = process.cwd()) => join(litgoalStateDir(cwd), "autoloop.json");

// Default safety caps for the autoloop. Exposed for tests and the hook.
export const AUTOLOOP_MAX_BLOCKS = 8;
export const AUTOLOOP_MAX_MS = 30 * 60 * 1000;

export const readAutoloopState = (cwd = process.cwd()) => {
  const path = litgoalAutoloopPath(cwd);
  if (!existsSync(path)) return null;
  let parsed;
  try {
    parsed = JSON.parse(readFileSync(path, "utf8"));
  } catch {
    throw new Error("corrupt autoloop state");
  }
  if (
    !parsed
    || typeof parsed !== "object"
    || !Number.isInteger(parsed.blockCount)
    || parsed.blockCount < 0
    || !Number.isFinite(parsed.firstBlockAt)
    || parsed.firstBlockAt < 0
  ) {
    throw new Error("invalid autoloop state");
  }
  return parsed;
};

export const writeAutoloopState = (cwd, state) => {
  const dir = litgoalStateDir(cwd);
  requireStateDir(dir);
  const target = litgoalAutoloopPath(cwd);
  const tmp = `${target}.tmp`;
  writeFileSync(tmp, JSON.stringify(state), { flag: STATE_WRITE_FLAG });
  renameSync(tmp, target);
  return state;
};

// Reset the counter when a fresh autoloop goal is bound.
export const resetAutoloopState = (cwd, now = Date.now()) =>
  writeAutoloopState(cwd, { blockCount: 0, firstBlockAt: now });

/** The user typed a pause word: the turn of that prompt may end. The next block drops the mark. */
export const pauseAutoloopForPrompt = (cwd, promptId) => {
  if (typeof promptId !== "string" || !promptId) return;
  const state = readAutoloopState(cwd);
  const goal = readLitgoalState(litgoalGoalsPath(cwd), null);
  if (goal?.status !== "active" || goal.autoloop !== true) return;
  writeAutoloopState(cwd, { ...(state ?? { blockCount: 0, firstBlockAt: Date.now() }), pausedPromptId: promptId });
};

export const completeAutoloopGoal = (cwd = process.cwd()) =>
  withLitgoalLock(litgoalLockDir(cwd), () => {
    const state = readLitgoalState(litgoalGoalsPath(cwd), null);
    if (!state) return { completed: false };

    let checkpoint = state.checkpoints?.find(({ generatedBy }) => generatedBy === "stop-hook-autoloop");
    const criteria = Array.isArray(state.criteria) ? state.criteria : [];
    const canComplete = state.status === "active"
      && state.autoloop === true
      && criteria.length > 0
      && criteria.every((criterion) => criterion?.status === "pass")
      && openCriticalUnknowns(state).length === 0;
    if (!checkpoint && !canComplete) return { completed: false };

    if (!checkpoint) {
      const createdAt = new Date().toISOString();
      checkpoint = {
        status: "complete",
        note: "Autoloop completed after all success criteria passed.",
        createdAt,
        generatedBy: "stop-hook-autoloop",
        completionId: `stop-hook-autoloop:${state.createdAt ?? createdAt}`,
      };
      state.status = "complete";
      state.autoloop = false;
      state.checkpoints = [...(state.checkpoints ?? []), checkpoint];
      state.updatedAt = createdAt;
      writeLitgoalState(litgoalGoalsPath(cwd), state);
    }

    const ledgerPath = litgoalLedgerPath(cwd);
    const entries = existsSync(ledgerPath)
      ? readFileSync(ledgerPath, "utf8").trim().split("\n").filter(Boolean).map((line) => JSON.parse(line))
      : [];
    if (!entries.some((entry) => entry.event === "goal.completed" && entry.completionId === checkpoint.completionId)) {
      appendLitgoalLedger(ledgerPath, {
        event: "goal.completed",
        status: "complete",
        generatedBy: checkpoint.generatedBy,
        completionId: checkpoint.completionId,
      });
    }
    return { completed: true, checkpoint };
  });

// Before the Stop hook decides, reopen any pass whose recorded inputs changed or vanished, so a stale pass is
// never completed. Returns the (possibly updated) state.
export const refreshAutoloopState = (cwd = process.cwd()) =>
  withLitgoalLock(litgoalLockDir(cwd), () => {
    const state = readLitgoalState(litgoalGoalsPath(cwd), null);
    if (!state) return state;
    const reopened = reopenStaleCriteria(state);
    if (reopened.length) {
      state.updatedAt = new Date().toISOString();
      writeLitgoalState(litgoalGoalsPath(cwd), state);
      for (const entry of reopened) appendLitgoalLedger(litgoalLedgerPath(cwd), entry);
    }
    return state;
  });

// When only questions the user can answer remain, looping cannot help: the goal moves to needs_user_decision
// and the session stops with the questions, instead of completing.
export const handAutoloopToUser = (cwd, stopReason) =>
  withLitgoalLock(litgoalLockDir(cwd), () => {
    const state = readLitgoalState(litgoalGoalsPath(cwd), null);
    if (!state || state.status !== "active") return { handedOff: false };
    const checkpoint = { status: "needs_user_decision", note: stopReason, createdAt: new Date().toISOString(), generatedBy: "stop-hook-autoloop-handoff" };
    state.status = "needs_user_decision";
    state.checkpoints = [...(state.checkpoints ?? []), checkpoint];
    state.updatedAt = checkpoint.createdAt;
    writeLitgoalState(litgoalGoalsPath(cwd), state);
    appendLitgoalLedger(litgoalLedgerPath(cwd), { event: "checkpoint.recorded", ...checkpoint });
    return { handedOff: true, checkpoint };
  });

// Pure decision function for the Stop hook — kept side-effect-free so it is unit
// testable without touching the filesystem or the process. Returns one of:
//   { action: "allow" }                          -> let the session stop
//   { action: "cap",   stopReason }              -> hard stop (continue:false)
//   { action: "block", reason, nextCount }       -> block stopping; caller persists nextCount
//   { action: "handoff", stopReason }            -> stop and hand the open UK questions to the user
export const evaluateAutoloop = ({ env = {}, state, autoloopState, promptId = null, now = Date.now() } = {}) => {
  if (env.LITCLAUDE_GOAL_OFF === "1") return { action: "allow", why: "kill-switch" };
  if (!state || state.status !== "active" || state.autoloop !== true) {
    return { action: "allow", why: "no-active-autoloop-goal" };
  }
  const criteria = Array.isArray(state.criteria) ? state.criteria : [];
  const remaining = criteria.length === 0
    ? [{ id: "criteria-required", status: "missing", description: "no success criteria are defined" }]
    : criteria.filter((c) => !c || c.status !== "pass");
  const critical = openCriticalUnknowns(state);
  if (criteria.length > 0 && remaining.length === 0) {
    if (critical.length === 0) return { action: "allow", why: "all-criteria-pass" };
    if (critical.every(({ kind }) => kind === "UK")) {
      return {
        action: "handoff",
        stopReason:
          `LitClaude litgoal "${state.objective}" needs your answer before it can finish:\n` +
          `${critical.map(({ id, text }) => `  - ${id}: ${text}`).join("\n")}\n` +
          `Answer in chat; the goal waits as needs_user_decision.`,
      };
    }
  }

  if (promptId && autoloopState?.pausedPromptId === promptId) return { action: "allow", why: "paused-by-user" };

  const auto = autoloopState && typeof autoloopState === "object"
    ? autoloopState
    : { blockCount: 0, firstBlockAt: now };
  const blockCount = Number.isFinite(auto.blockCount) ? auto.blockCount : 0;
  const firstBlockAt = Number.isFinite(auto.firstBlockAt) ? auto.firstBlockAt : now;
  const elapsedMs = now - firstBlockAt;
  if (blockCount >= AUTOLOOP_MAX_BLOCKS || elapsedMs > AUTOLOOP_MAX_MS) {
    return {
      action: "cap",
      stopReason:
        `LitClaude autoloop safety cap reached (${blockCount} blocks / ${Math.round(elapsedMs / 1000)}s); ` +
        `goal left active. Escape: set LITCLAUDE_GOAL_OFF=1, or run ` +
        `'litclaude-ai litgoal checkpoint --status blocked'.`,
    };
  }

  const nextCount = blockCount + 1;
  const list = [
    ...remaining.map((c) => c
      ? `  - ${c.id} [${c.status}]: ${c.description ?? c.scenario ?? ""}`
      : "  - criterion-invalid [missing]: invalid criterion"),
    ...critical.map(({ id, kind, text, probe }) => `  - ${id} [open ${kind}, critical]: ${text} (probe: ${probe ?? "none"})`),
  ].join("\n");
  const reason =
    `LitClaude litgoal still active: "${state.objective}". ${remaining.length} criterion(s) not yet pass, ` +
    `${critical.length} critical unknown(s) open:\n${list}\n` +
    `Advance each: "${OWN_CLI}" litgoal record-evidence --criterion <id> --status pass --json '{"artifact":"..."}', ` +
    `or close an unknown with "${OWN_CLI}" litgoal unknown resolve --id <id> --evidence "...". ` +
    `Autoloop block ${nextCount}/${AUTOLOOP_MAX_BLOCKS}. Escape: "${OWN_CLI}" litgoal checkpoint --status blocked, or LITCLAUDE_GOAL_OFF=1.`;
  return { action: "block", reason, nextCount, firstBlockAt };
};
