// The small file behind the LIT card in Tern, one per pane: `<litHome>/tern/<pane>.json`. The hooks of a Claude chat
// write it and the Tern plugin in ../tern draws it. It holds names, counts, times and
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

const read = (path) => {
  try {
    return lstatSync(path).isFile() ? JSON.parse(readFileSync(path, "utf8")) : null;
  } catch {
    return null;
  }
};

const withLock = (path, work) => {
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

/** Replaces the record by `change(record of this session, or null)`; a null answer leaves the file alone. */
export const changeRecord = (path, sessionId, change) => {
  if (!isRealFolder(dirname(path))) return;
  withLock(path, () => {
    const found = read(path);
    const next = change(found?.session === sessionId ? found : null);
    if (!next) return;
    const staging = `${path}.${process.pid}.tmp`;
    const fd = openSync(staging, constants.O_WRONLY | constants.O_CREAT | constants.O_TRUNC | NO_FOLLOW, 0o600);
    try {
      writeFileSync(fd, `${JSON.stringify(next)}\n`);
    } finally {
      closeSync(fd);
    }
    renameSync(staging, path);
  });
};

export const makeFolder = (path) => mkdirSync(dirname(path), { recursive: true, mode: 0o700 });

export const removeRecord = (path, sessionId) => {
  if (isRealFolder(dirname(path)) && read(path)?.session === sessionId) rmSync(path, { force: true });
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

/** PreToolUse: the tool the main conversation runs now, and a LIT skill it loads. */
export const noteTool = (input, { env = process.env, now = Date.now() } = {}) => {
  const path = ternPanePath(env);
  const name = toolName(input.tool_name);
  if (path === null || name === null || (typeof input.agent_id === "string" && input.agent_id)) return;
  const at = seconds(now);
  const skill = input.tool_name === "Skill" ? litSkillId(input.tool_input?.skill) : null;
  changeRecord(path, input.session_id, (record) => record && {
    ...record,
    at,
    tool: { name, at, ...(HEARD_TO_END.has(input.tool_name) ? {} : { until: at + UNHEARD_SECONDS }) },
    ...(skill ? { skills: withSkills(record.skills, [skill]) } : {}),
  });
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
    if (event === "subagent-stop") return known ? { ...record, at, helpers: record.helpers.map((helper) => (helper === known ? { ...helper, state: "back" } : helper)) } : null;
    const name = plain(input.agent_type?.replace(/^litclaude:/u, ""), 40) ?? "helper";
    return { ...record, at, helpers: [...record.helpers.filter((helper) => helper !== known), { id, name, state: "running", at }].slice(-12) };
  });
};
