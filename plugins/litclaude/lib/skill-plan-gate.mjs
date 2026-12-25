// Skill-plan turn-end check. A bare-lit prompt whose plan is led by lit-loop and names companions arms the
// record at UserPromptSubmit with the ids the model must load; the Stop hook reads the transcript from that
// prompt on and, when a planned skill was neither loaded with the Skill tool nor skipped with a
// `SKIP <id>: <reason>` line, blocks the stop once with the missing names. It never blocks twice for one
// record, so it cannot loop. A turn that ends on a question to the user passes, and the record then survives
// the next plain prompt without a route (the answer to that question), up to SKILL_PLAN_MAX_AGE_MS; a prompt
// with a route re-arms or clears it, and any other prompt clears it. Anything unreadable allows the stop.
import { closeSync, fstatSync, openSync, readFileSync, readSync, renameSync, writeFileSync } from "node:fs";
import { join } from "node:path";

import { STATE_WRITE_FLAG } from "./project-state-root.mjs";
import { SKILL_CORES } from "./skill-cores.mjs";
import { clearSessionRecord, sessionStateDir, sessionStatePath } from "./session-state.mjs";

export const SKILL_PLAN_MAX_BLOCKS = 1;
export const SKILL_PLAN_MAX_AGE_MS = 2 * 60 * 60 * 1000;
// Only the transcript's tail is read; a turn longer than this reads as "nothing loaded" for the skills whose
// calls fell outside it, which at worst costs one extra reminder.
export const TRANSCRIPT_TAIL_BYTES = 4 * 1024 * 1024;
const TURN_FILE = "skill-plan-turn.json";
const SKILL_ID = /^[a-z][a-z0-9-]{0,63}$/u;

export const skillPlanTurnPath = (cwd, sessionId) => {
  const dir = sessionStatePath(cwd, sessionId);
  return dir === null ? null : join(dir, TURN_FILE);
};

/**
 * The plan entries the model has to load: every companion it can load itself (installed, not user-typed), and
 * only under a lit-loop plan; a workflow lead such as lit-plan decides for itself when a part starts. A review
 * companion the router added on its own is left to the loop, whose VERIFY step already checks the work: holding
 * a finished fix for it cost extra turns (backlog 9.172, R4 tasks C, D, E). Named with `lit +review-work`, it stays.
 */
export const requiredPlanSkills = (plan) => (plan?.entries?.[0]?.id === "lit-loop" ? plan.entries : []).slice(1)
  .filter((entry) => entry.installed && !entry.userInvoked && SKILL_ID.test(entry.id))
  .filter((entry) => plan.forced || entry.id !== "review-work")
  .map(({ id, plugin }) => ({ id, plugin: plugin ?? null }));

export const recordSkillPlanTurn = (cwd, { sessionId, plan, now = Date.now() }) => {
  const path = skillPlanTurnPath(cwd, sessionId);
  if (path === null) return null;
  const required = requiredPlanSkills(plan);
  if (required.length === 0) {
    clearSessionRecord(path, null, sessionId);
    return null;
  }
  return writeTurn(cwd, { sessionId, promptAt: now, required, blockCount: 0, asked: false });
};

const writeTurn = (cwd, state) => {
  const dir = sessionStateDir(cwd, state.sessionId);
  const tmp = join(dir, `${TURN_FILE}.tmp`);
  writeFileSync(tmp, JSON.stringify(state), { flag: STATE_WRITE_FLAG });
  renameSync(tmp, join(dir, TURN_FILE));
  return state;
};

const readTurn = (cwd, sessionId) => {
  const path = skillPlanTurnPath(cwd, sessionId);
  if (path === null) return null;
  let text;
  try {
    text = readFileSync(path, "utf8");
  } catch (error) {
    if (error?.code === "ENOENT") return null;
    throw error;
  }
  const turn = JSON.parse(text);
  if (!turn || turn.sessionId !== sessionId || !Number.isFinite(turn.promptAt) || !Number.isInteger(turn.blockCount) || !Array.isArray(turn.required)) {
    throw new Error("invalid skill-plan turn state");
  }
  return turn;
};

const readTail = (path) => {
  const fd = openSync(path, "r");
  try {
    const size = fstatSync(fd).size;
    const length = Math.min(size, TRANSCRIPT_TAIL_BYTES);
    const buffer = Buffer.alloc(length);
    readSync(fd, buffer, 0, length, size - length);
    const text = buffer.toString("utf8");
    return length < size ? text.slice(text.indexOf("\n") + 1) : text;
  } finally {
    closeSync(fd);
  }
};

// A skip line: optional list marker, bold or code marks around SKIP and the id, an optional plugin prefix, then
// a colon or dash and a reason.
const SKIP_LINE = /(?:^|\n)[ \t]*(?:(?:[-*+]|\d{1,3}[.)])[ \t]+)?[`*_]{0,3}SKIP[`*_]{0,3}[ \t]+[`*_]{0,3}(?:[a-z][a-z0-9-]{0,40}:)?([a-z][a-z0-9-]{0,63})[`*_]{0,3}[ \t]*(?::|：|—|–|-)[ \t]*\S/gu;
const endsWithQuestion = (text) => /[?？]\s*(?:[`*_)\]]\s*)*$/u.test(text);
// The decision line: `Skills: debugging use | refactor skip: <reason>`, one entry per planned companion.
const DECISION_LINE = /(?:^|\n)[ \t]*[`*_]{0,3}Skills:[`*_]{0,3}[ \t]*([^\n]+)/gu;
const DECISION_ENTRY = /^[`*_]{0,3}(?:[a-z][a-z0-9-]{0,40}:)?([a-z][a-z0-9-]{0,63})[`*_]{0,3}[ \t]+(use|skip)\b/u;

/**
 * Skill names loaded and skill ids skipped in the assistant messages from `promptAt` on, and whether the
 * last assistant text ends on a question to the user.
 */
export const turnSkillActivity = (transcriptText, promptAt) => {
  const loaded = new Set();
  const skipped = new Set();
  const decided = new Set();
  let lastText = "";
  for (const line of transcriptText.split("\n")) {
    if (!line.includes("\"assistant\"")) continue;
    let record;
    try {
      record = JSON.parse(line);
    } catch {
      continue;
    }
    if (record?.type !== "assistant") continue;
    const at = Date.parse(record.timestamp);
    if (Number.isFinite(at) && at < promptAt) continue;
    const content = Array.isArray(record.message?.content) ? record.message.content : [];
    for (const part of content) {
      if (part?.type === "tool_use" && part.name === "Skill" && typeof part.input?.skill === "string") loaded.add(part.input.skill.trim().replace(/^\//u, ""));
      if (part?.type === "text" && typeof part.text === "string") {
        for (const match of part.text.matchAll(SKIP_LINE)) skipped.add(match[1]);
        for (const line of part.text.matchAll(DECISION_LINE)) {
          for (const entry of line[1].split("|")) {
            const found = DECISION_ENTRY.exec(entry.trim());
            if (!found) continue;
            decided.add(found[1]);
            if (found[2] === "skip") skipped.add(found[1]);
          }
        }
        if (part.text.trim()) lastText = part.text;
      }
    }
  }
  return { loaded, skipped, decided, asked: endsWithQuestion(lastText) };
};

const isLoaded = ({ id, plugin }, loaded) => (plugin !== null ? loaded.has(`${plugin}:${id}`) : loaded.has(id) || loaded.has(`litclaude:${id}`));
// `Skills: <id> use` means following the core inlined in the plan block, so it settles only a skill that has one;
// a coreless companion still needs a Skill load or a skip.
const hasCore = ({ id, plugin }) => plugin === null && id !== "review-work" && Object.hasOwn(SKILL_CORES, id);
const isSettled = (entry, { loaded, skipped, decided }) => isLoaded(entry, loaded) || skipped.has(entry.id) || (decided.has(entry.id) && hasCore(entry));

export const evaluateSkillPlanStop = ({ cwd, sessionId, transcriptPath, now = Date.now() }) => {
  const turn = readTurn(cwd, sessionId);
  if (!turn) return { action: "allow", why: "no-plan" };
  if (turn.held === true) return { action: "allow", why: "held" };
  if (turn.blockCount >= SKILL_PLAN_MAX_BLOCKS) return { action: "allow", why: "reminded" };
  if (now - turn.promptAt > SKILL_PLAN_MAX_AGE_MS) return { action: "allow", why: "expired" };
  if (typeof transcriptPath !== "string" || !transcriptPath) return { action: "allow", why: "no-transcript" };
  const activity = turnSkillActivity(readTail(transcriptPath), turn.promptAt);
  const { asked } = activity;
  // A cored skill the first-write reminder named is not asked for again: the plan block carried its core, and loading
  // the whole skill after the work is done only costs a turn (release check, 2026-12-16).
  const missing = turn.required.filter((entry) => !isSettled(entry, activity) && !(turn.writeReminded === true && hasCore(entry)));
  if (missing.length === 0) return { action: "allow", why: "settled" };
  if (asked) {
    writeTurn(cwd, { ...turn, asked: true });
    return { action: "allow", why: "asked" };
  }
  writeTurn(cwd, { ...turn, blockCount: turn.blockCount + 1, asked: false });
  const names = missing.map(({ id, plugin }) => (plugin ? `${plugin}:${id}` : id));
  return {
    action: "block",
    missing: names,
    reason: `LitClaude skill plan: ${names.join(", ")} ${names.length === 1 ? "was" : "were"} planned for this request but neither loaded nor skipped. Load ${names.length === 1 ? "it" : "each one"} with the Skill tool and finish ${names.length === 1 ? "its" : "their"} part, or write one line \`SKIP <skill-id>: <reason>\` for a skill that does not fit. This reminder comes once per turn.`,
  };
};

// The first-write reminder. The Stop check above fires only after the work is done, so a skill it names
// arrives too late to shape the work. At the first file change of a planned turn whose companions are still
// undecided (no Skill call, `Skills: <id> use|skip` line or SKIP line), the change goes through and the model
// is reminded once, beside it, to write the line. It never blocks: a denied edit read as a stall to the user
// (probe runs, 2026-12-15), and the line still lands before the rest of the work.
const WRITE_TOOLS = new Set(["Write", "Edit", "MultiEdit", "NotebookEdit"]);
const EDITING_BASH = /(?:^|[\s;&|])(?:sed\s+-i|perl\s+-[a-z]*i|tee\b|mv\b|cp\b|rm\b|patch\b|git\s+(?:apply|checkout\s+--|restore)\b)|>{1,2}\s*[^\s&>]/u;

const writesFiles = (toolName, toolInput) => {
  if (WRITE_TOOLS.has(toolName)) return true;
  if (toolName !== "Bash" || typeof toolInput?.command !== "string") return false;
  // Quoted text is data: `grep "=>"` or `--format="%h -> %s"` writes nothing.
  const command = toolInput.command.replace(/'[^']*'|"(?:\\.|[^"\\])*"/gu, "''").replace(/[12]?>\s*\/dev\/null|2>&1/gu, "");
  return EDITING_BASH.test(command);
};

export const evaluateSkillPlanWrite = ({ cwd, sessionId, transcriptPath, tool_name: toolName, tool_input: toolInput, now = Date.now() }) => {
  if (!writesFiles(toolName, toolInput)) return { action: "allow", why: "not-a-write" };
  const turn = readTurn(cwd, sessionId);
  if (!turn) return { action: "allow", why: "no-plan" };
  if (turn.writeReminded === true) return { action: "allow", why: "reminded" };
  if (now - turn.promptAt > SKILL_PLAN_MAX_AGE_MS) return { action: "allow", why: "expired" };
  if (typeof transcriptPath !== "string" || !transcriptPath) return { action: "allow", why: "no-transcript" };
  const activity = turnSkillActivity(readTail(transcriptPath), turn.promptAt);
  // Only a cored skill can be settled by the one line the reminder asks for.
  const open = turn.required.filter((entry) => hasCore(entry) && !isSettled(entry, activity));
  if (open.length === 0) return { action: "allow", why: "decided" };
  writeTurn(cwd, { ...turn, writeReminded: true });
  const ids = open.map(({ id }) => id);
  return {
    action: "remind",
    open: ids,
    reason: `LitClaude skill plan: this first file change went through, but ${ids.join(", ")} ${ids.length === 1 ? "is" : "are"} not decided yet. Before the next change, write one line \`Skills: ${ids.map((id) => `${id} use`).join(" | ")}\` (or \`<id> skip: <reason>\`) and follow the core in the plan block; load the full skill with the Skill tool when its part needs more.`,
  };
};

/**
 * A plain prompt with no route: the record stays only when the last turn ended on a question (this prompt is
 * its answer), and that pass is spent; otherwise the plan belonged to a finished turn and is cleared.
 */
export const carrySkillPlanTurn = (cwd, sessionId) => {
  let turn;
  try {
    turn = readTurn(cwd, sessionId);
  } catch {
    turn = null;
  }
  if (turn?.asked === true) return writeTurn(cwd, { ...turn, asked: false, held: false });
  clearSkillPlanTurn(cwd, sessionId);
  return null;
};

/** `lit now` or a plain status question while the plan waits for an answer: this turn is not held for its skills. */
export const holdSkillPlanTurn = (cwd, sessionId) => {
  const turn = readTurn(cwd, sessionId);
  return turn?.asked === true ? writeTurn(cwd, { ...turn, held: true }) : null;
};

export const clearSkillPlanTurn = (cwd, sessionId) => {
  const path = skillPlanTurnPath(cwd, sessionId);
  if (path !== null) clearSessionRecord(path, null, sessionId);
};
