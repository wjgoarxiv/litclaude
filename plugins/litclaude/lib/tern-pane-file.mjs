// The small file behind the LIT card in Tern, one per pane: `<litHome>/tern/<pane>.json`. The hooks of a Claude chat
// write it and the Tern plugin in ../tern draws it. It holds names, counts, times, the short names of helpers' tasks and
// the first words of the last request; never an answer or a full path, and only its owner can read it. Hooks of one chat can run at the same moment, so every change is made under a lock.
import { closeSync, constants, lstatSync, mkdirSync, openSync, readFileSync, readdirSync, renameSync, rmSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";

import { inChatHost } from "./chat-host.mjs";
import { markLitHome } from "./mark.mjs";
import { litSkillId } from "./mod/skills.mjs";

const PANE = /^(?:0|[1-9]\d{0,14})$/u;
const DAY_MS = 24 * 60 * 60 * 1000;
const NO_FOLLOW = constants.O_NOFOLLOW ?? 0;
const LOCK_WAIT_MS = 300;
const LOCK_STALE_MS = 2000;
const SKILLS = 4;
// Only these tools have a hook at their end (hooks.json); any other one is shown for a moment, then the card says
// "thinking" again.
const HEARD_TO_END = new Set(["Write", "Edit", "MultiEdit", "NotebookEdit", "Bash", "Agent"]);
const UNHEARD_SECONDS = 5;

export const seconds = (ms) => Math.floor(ms / 1000);
export const plain = (text, max = 80) => (typeof text === "string" ? text.replace(/[\u0000-\u001f\u007f`]+/gu, " ").trim().slice(0, max) || null : null);

/** The file of the pane this hook runs in, or null outside a Tern chat. */
export const ternPanePath = (env = process.env) => (inChatHost(env) && PANE.test(env.TERN_PANE ?? "") ? join(markLitHome(env), "tern", `${env.TERN_PANE}.json`) : null);

const isRealFolder = (path) => lstatSync(path, { throwIfNoEntry: false })?.isDirectory() === true;

export const readJson = (path) => {
  try {
    return lstatSync(path).isFile() ? JSON.parse(readFileSync(path, "utf8")) : null;
  } catch {
    return null;
  }
};

export const withLock = (path, work) => {
  const lock = `${path}.lock`;
  const until = Date.now() + LOCK_WAIT_MS;
  let fd;
  while (fd === undefined) {
    try {
      fd = openSync(lock, constants.O_WRONLY | constants.O_CREAT | constants.O_EXCL | NO_FOLLOW, 0o600);
    } catch (error) {
      if (error?.code !== "EEXIST" || Date.now() > until) throw error;
      const held = lstatSync(lock, { throwIfNoEntry: false });
      if (held && Date.now() - held.mtimeMs > LOCK_STALE_MS) rmSync(lock, { force: true });
      else Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, 5);
    }
  }
  try {
    return work();
  } finally {
    closeSync(fd);
    rmSync(lock, { force: true });
  }
};

export const writeJson = (path, value) => {
  const staging = `${path}.${process.pid}.tmp`;
  const fd = openSync(staging, constants.O_WRONLY | constants.O_CREAT | constants.O_TRUNC | NO_FOLLOW, 0o600);
  try {
    writeFileSync(fd, `${JSON.stringify(value)}\n`);
  } finally {
    closeSync(fd);
  }
  renameSync(staging, path);
};

/** Replaces the record by `change(record of this session, or null)`; a null answer leaves the file alone. */
export const changeRecord = (path, sessionId, change) => {
  if (!isRealFolder(dirname(path))) return;
  withLock(path, () => {
    const found = readJson(path);
    const next = change(found?.session === sessionId ? found : null);
    if (next) writeJson(path, next);
  });
};

export const makeFolder = (path) => mkdirSync(dirname(path), { recursive: true, mode: 0o700 });

export const removeRecord = (path, sessionId) => {
  if (isRealFolder(dirname(path)) && readJson(path)?.session === sessionId) rmSync(path, { force: true });
};

export const clearStale = (path, now) => {
  const folder = dirname(path);
  if (!isRealFolder(folder)) return;
  for (const name of readdirSync(folder)) {
    if (!/^\d+\.json(?:\.lock|\.\d+\.tmp)?$/u.test(name)) continue;
    if (now - lstatSync(join(folder, name)).mtimeMs > DAY_MS) rmSync(join(folder, name), { force: true });
  }
};

/** The skills with `ids` as the newest ones of this request. */
export const withSkills = (skills, ids) => [...ids.map((id) => ({ id, now: true })), ...skills.filter(({ id }) => !ids.includes(id))].slice(0, SKILLS);

const toolName = (tool) => plain(/^mcp__.+__([^_].*)$/u.exec(tool ?? "")?.[1] ?? tool, 32);

// Claude Code keeps a note of each helper beside the chat's transcript; `description` is the task's name of a few words.
const taskOf = (input) => {
  if (!/^[\w-]{1,64}$/u.test(input.agent_id) || typeof input.transcript_path !== "string") return null;
  return plain(readJson(join(input.transcript_path.replace(/\.jsonl$/u, ""), "subagents", `agent-${input.agent_id}.meta.json`))?.description, 60);
};

/** PreToolUse: the tool the main conversation or one of its helpers runs now. True when it loads a LIT skill in a chat with a card. */
export const noteTool = (input, { env = process.env, now = Date.now() } = {}) => {
  const path = ternPanePath(env);
  const name = toolName(input.tool_name);
  if (path === null || name === null) return;
  const at = seconds(now);
  if (typeof input.agent_id === "string" && input.agent_id) {
    changeRecord(path, input.session_id, (record) => {
      const known = record?.helpers.find(({ id }) => id === input.agent_id);
      if (!known || (known.tool === name && known.task)) return null;
      return { ...record, at, helpers: record.helpers.map((helper) => (helper === known ? { ...helper, task: helper.task ?? taskOf(input), tool: name } : helper)) };
    });
    return;
  }
  const skill = input.tool_name === "Skill" ? litSkillId(input.tool_input?.skill) : null;
  let lit = false;
  changeRecord(path, input.session_id, (record) => {
    lit = Boolean(record && skill);
    return record && {
      ...record,
      at,
      tool: { name, at, ...(HEARD_TO_END.has(input.tool_name) ? {} : { until: at + UNHEARD_SECONDS }) },
      ...(skill ? { skills: withSkills(record.skills, [skill]) } : {}),
    };
  });
  return lit;
};

/** SubagentStart and SubagentStop: a helper of this chat went to work or came back. */
export const noteHelper = (event, input, { env = process.env, now = Date.now() } = {}) => {
  const path = ternPanePath(env);
  const id = plain(input.agent_id, 64);
  if (path === null || id === null) return;
  const at = seconds(now);
  changeRecord(path, input.session_id, (record) => {
    if (!record) return null;
    const known = record.helpers.find((helper) => helper.id === id);
    if (event === "subagent-stop") return known ? { ...record, at, helpers: record.helpers.map((helper) => (helper === known ? { ...helper, state: "back", tool: null } : helper)) } : null;
    const name = plain(input.agent_type?.replace(/^litclaude:/u, ""), 40) ?? "helper";
    return { ...record, at, helpers: [...record.helpers.filter((helper) => helper !== known), { id, name, task: taskOf(input) ?? known?.task ?? null, state: "running", at, tool: null }].slice(-12) };
  });
};
