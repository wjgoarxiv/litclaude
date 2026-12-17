// lit-plan persistence gate. UserPromptSubmit records a lit-plan turn at
// `.litclaude/sessions/<session>/lit-plan-turn.json` (the shared `.litclaude/lit-plan/turn.json` is
// still read when the session has none); the Stop hook then refuses to end the turn until a
// `plans/*.md` newer than the prompt carries at least one `- [ ] N.` task row, or the reply
// asks the user an interview question, which the skill says to wait on. The
// block counter is the loop brake: at most LIT_PLAN_MAX_BLOCKS blocks per session,
// after which the stop passes with a warning. Any unreadable state fails SAFE (allow).
import { readdirSync, readFileSync, renameSync, statSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";

import { describeScopePath, uncoveredScopePaths } from "./plan-scope-roots.mjs";
import { requireStateDir, resolveProjectStateRoot, STATE_WRITE_FLAG } from "./project-state-root.mjs";
import { findProjectRoot } from "./rules/discovery.mjs";
import { clearSessionRecord, readWithLegacyFallback, sessionStateDir, sessionStatePath } from "./session-state.mjs";

export const LIT_PLAN_MAX_BLOCKS = 2;
export const LIT_PLAN_BLOCK_REASON = "lit-plan must persist plans/<slug>.md (run scaffold-plan.mjs) before finishing";
export const LIT_PLAN_SCOPE_REASON = "lit-plan must grant the outside folders its todos name with Scope roots lines before finishing";

// Filesystem mtime granularity can lag the wall clock the hook sampled.
const MTIME_TOLERANCE_MS = 1000;
const TASK_ROW = /^- \[ \] \d+\./mu;

const TURN_FILE = "lit-plan-turn.json";
const legacyTurnPath = (cwd) => join(resolveProjectStateRoot(cwd), ".litclaude", "lit-plan", "turn.json");

/** The session's turn record; the legacy shared path when the session id is missing or unsafe. */
export const litPlanTurnPath = (cwd = resolveProjectStateRoot(), sessionId = null) => {
  const dir = sessionStatePath(cwd, sessionId);
  return dir === null ? legacyTurnPath(cwd) : join(dir, TURN_FILE);
};

const readTurn = (cwd, sessionId) => {
  const found = readWithLegacyFallback(litPlanTurnPath(cwd, sessionId), legacyTurnPath(cwd));
  if (!found) return null;
  const parsed = JSON.parse(found.text);
  if (
    !parsed
    || typeof parsed !== "object"
    || typeof parsed.sessionId !== "string"
    || !Number.isFinite(parsed.promptAt)
    || !Number.isInteger(parsed.blockCount)
    || parsed.blockCount < 0
  ) {
    throw new Error("invalid lit-plan turn state");
  }
  return parsed;
};

const writeTurn = (cwd, state) => {
  const dir = sessionStateDir(cwd, state.sessionId);
  const target = dir === null ? legacyTurnPath(cwd) : join(dir, TURN_FILE);
  if (dir === null) requireStateDir(join(target, ".."));
  const tmp = `${target}.tmp`;
  writeFileSync(tmp, JSON.stringify(state), { flag: STATE_WRITE_FLAG });
  renameSync(tmp, target);
  return state;
};

export const recordLitPlanTurn = (cwd, { sessionId, now = Date.now() }) => {
  let previous = null;
  try {
    previous = readTurn(cwd, sessionId);
  } catch {
    previous = null;
  }
  const sameSession = previous?.sessionId === sessionId;
  return writeTurn(cwd, {
    sessionId: typeof sessionId === "string" ? sessionId : "",
    promptAt: now,
    blockCount: sameSession ? previous.blockCount : 0,
    warned: false,
  });
};

export const clearLitPlanTurn = (cwd, sessionId = null) => {
  clearSessionRecord(litPlanTurnPath(cwd, sessionId), legacyTurnPath(cwd), sessionId);
};

const newestPlanAfter = (directory, promptAt) => {
  let entries;
  try {
    entries = readdirSync(directory, { withFileTypes: true });
  } catch {
    return null;
  }
  let newest = null;
  for (const entry of entries) {
    if (!entry.isFile() || !entry.name.endsWith(".md")) continue;
    const absolutePath = join(directory, entry.name);
    let stat;
    try {
      stat = statSync(absolutePath);
    } catch {
      continue;
    }
    if (stat.mtimeMs < promptAt - MTIME_TOLERANCE_MS) continue;
    if (!newest || stat.mtimeMs > newest.mtimeMs) newest = { absolutePath, name: entry.name, mtimeMs: stat.mtimeMs };
  }
  return newest;
};

const planDirectories = (cwd) => {
  const start = resolve(cwd);
  const projectRoot = findProjectRoot(start) ?? start;
  const directories = [join(start, "plans")];
  if (projectRoot !== start) directories.push(join(projectRoot, "plans"));
  return directories;
};

// The skill's numbered interview questions (`Q1. …?`), or a reply that ends on a question. Asking for
// approval of a plan, or for leave to write it, is not an interview: that plan has to be on disk first.
const PLAN_PERMISSION = /\b(?:approve|proceed|go ahead|start work)\b|\b(?:write|save|create|persist|finali[sz]e|generate)\b[^?？]*\bplan\b|승인|진행|계획[^?？]*(?:저장|작성|쓸|만들)/iu;
const asksUser = (message) => {
  if (typeof message !== "string" || /\bapprove plan\b/iu.test(message)) return false;
  const lines = message.split("\n").map((line) => line.trim()).filter(Boolean);
  if (lines.some((line) => /^[*_>#\s-]*Q\d+[.):][^?？]*[?？]/u.test(line))) return true;
  const last = lines.at(-1) ?? "";
  return /[?？][\s*_`"')\]]*$/u.test(last) && !PLAN_PERMISSION.test(last);
};

export const evaluateLitPlanStop = ({ cwd, sessionId, lastMessage, now = Date.now() }) => {
  const turn = readTurn(cwd, sessionId);
  if (!turn || turn.sessionId !== sessionId) return { action: "allow", why: "no-lit-plan-turn" };

  let newest = null;
  for (const directory of planDirectories(cwd)) {
    const candidate = newestPlanAfter(directory, turn.promptAt);
    if (candidate && (!newest || candidate.mtimeMs > newest.mtimeMs)) newest = candidate;
  }

  if (!newest && asksUser(lastMessage)) return { action: "allow", why: "asked-user" };

  let detail;
  let scope = null;
  if (!newest) {
    detail = "no file under plans/ was written this turn";
  } else {
    let text = "";
    try {
      text = readFileSync(newest.absolutePath, "utf8");
    } catch {
      text = "";
    }
    if (TASK_ROW.test(text)) {
      // A todo naming a folder outside the project needs its Scope roots line before the work starts.
      const uncovered = uncoveredScopePaths(text, cwd);
      if (uncovered.length === 0) return { action: "allow", why: "plan-persisted", planPath: newest.absolutePath };
      scope = `plans/${newest.name}: ${uncovered.map(describeScopePath).join("; ")}`;
    } else {
      detail = `plans/${newest.name} has no checkbox task rows (\`- [ ] N.\`)`;
    }
  }

  if (turn.blockCount >= LIT_PLAN_MAX_BLOCKS) {
    if (turn.warned) return { action: "allow", why: "capped" };
    writeTurn(cwd, { ...turn, warned: true });
    return {
      action: "warn",
      why: "capped",
      systemMessage: scope
        ? `LitClaude lit-plan: Scope roots lines still missing after ${LIT_PLAN_MAX_BLOCKS} blocks (${scope}); allowing the stop.`
        : `LitClaude lit-plan: no persisted plans/<slug>.md with task rows after ${LIT_PLAN_MAX_BLOCKS} blocks (${detail}); allowing the stop. Run scaffold-plan.mjs before /start-work.`,
    };
  }

  writeTurn(cwd, { ...turn, blockCount: turn.blockCount + 1, lastBlockAt: now });
  return { action: "block", reason: scope ? `${LIT_PLAN_SCOPE_REASON}: ${scope}` : `${LIT_PLAN_BLOCK_REASON}: ${detail}` };
};
