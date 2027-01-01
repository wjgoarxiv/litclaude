// What the LIT card and the status line in a Tern chat say after a hook of its chat: the terminal card's own snapshot and model, put into the facts
// ../tern/card.luau draws. The live tool and the helpers come from tern-pane-file.mjs, which needs no snapshot.
import { lstatSync, readFileSync, readdirSync, realpathSync } from "node:fs";
import { basename, join } from "node:path";

import { resolveAutoHandoff } from "./auto-handoff.mjs";
import { latestUsageTokens } from "./cache-measurement.mjs";
import { LOOKS } from "./mod/looks.mjs";
import { readGitBranch, readLitSnapshot } from "./mod/state.mjs";
import { buildBandModel, formatDuration, waitingReason } from "./mod/view.mjs";
import { isHostNews } from "./route-match.mjs";
import { makeRedactor } from "./rewind/redact.mjs";
import { readSettings } from "./round-caps.mjs";
import { cardVerb } from "./spinner-verbs.mjs";
import { changeRecord, clearStale, makeFolder, plain, removeRecord, seconds, ternPanePath, withSkills } from "./tern-pane-file.mjs";
import { noteTime, usualTime } from "./tern-times.mjs";

// `pre-tool-use` only for a LIT skill the conversation loads (bin/litclaude-guard.js).
const EVENTS = new Set(["session-start", "user-prompt-submit", "pre-tool-use", "post-tool-use", "post-tool-use-failure", "stop"]);
const WORKING = new Set(["user-prompt-submit", "pre-tool-use", "post-tool-use", "post-tool-use-failure"]);
// The card drops a file after a day, so an unchanged one is stamped again well before that.
const RESTAMP_SECONDS = 60 * 60;
// A helper whose end was never heard leaves with the next prompt after this long.
const HELPER_SECONDS = 2 * 60 * 60;

const io = {
  stat: async (path) => {
    const link = lstatSync(path, { throwIfNoEntry: false });
    if (!link) return null;
    const realPath = realpathSync(path);
    const target = link.isSymbolicLink() ? lstatSync(realPath) : link;
    return { kind: target.isFile() ? "file" : target.isDirectory() ? "dir" : "other", size: target.size, mtimeMs: link.mtimeMs, isLink: link.isSymbolicLink(), realPath };
  },
  read: async (path) => readFileSync(path, "utf8"),
  list: async (path) => readdirSync(path, { withFileTypes: true }).map((entry) => ({
    name: entry.name,
    kind: entry.isFile() ? "file" : entry.isDirectory() ? "dir" : "other",
    isLink: entry.isSymbolicLink(),
    mtimeMs: lstatSync(join(path, entry.name)).mtimeMs,
  })),
};

const RESUME = "`lit resume` goes on";

// The start-work step nobody has answered yet.
const parkedOf = (work) => {
  if (!work?.awaiting) return null;
  return work.runnable > 0 ? `\`lit approve\` runs ${work.runnable} ${work.runnable === 1 ? "step" : "steps"} · \`lit deny\` drops ${work.runnable === 1 ? "it" : "them"}` : "start-work needs an answer · `lit now` shows it";
};

// As on the terminal card: the last answer's question or BLOCKED line, else a parked step.
const waitOf = ({ event, input, work }) => {
  if (WORKING.has(event)) return null;
  const reason = event === "stop" ? waitingReason(input.last_assistant_message) : null;
  if (reason === "question") return { reason, text: "answer its question" };
  if (reason === "blocked") return { reason, text: "it is blocked · its last answer says why" };
  const parked = parkedOf(work);
  return parked && { reason: "boundary", text: parked };
};

const lookOf = ({ model, paused, isWorking }) => {
  if (model.waiting) return "turn";
  if (paused) return "paused";
  if (model.workflow?.current === -1 && !isWorking) return "done";
  if (["review", "rewind"].includes(model.look) && isWorking) return model.look;
  return model.idle ? "idle" : "work";
};

const stateOf = (look, { workflow }) => {
  if (look === "idle") return "idle";
  if (look === "paused") return "PAUSED";
  if (look === "review") return `${LOOKS.review.label} ${workflow.verdicts.filter(({ state }) => state === "pass" || state === "fail").length}/${workflow.verdicts.length}`;
  if (look !== "work") return LOOKS[look].label;
  const stage = workflow?.current >= 0 ? workflow.stages[workflow.current].id.toUpperCase() : "WORK";
  return workflow?.paused ? `${stage} ||` : stage;
};

const VERDICT = { pass: "✓", fail: "✗", running: "●", pending: "·" };

// The quiet words of the terminal card's rows: a warning first, then what the stage knows.
const noteOf = (look, { ctxWarning, warnings, workflow, autoloop, skills }) => {
  const parts = [
    ...(ctxWarning ? [`context ${ctxWarning.percent}% · handoff at ${ctxWarning.threshold}%`] : []),
    ...warnings.map(({ subject, text }) => `${subject}: ${plain(text)}`),
    ...(workflow?.verdicts?.length && look !== "done" ? [workflow.verdicts.map(({ name, state }) => `${name} ${VERDICT[state]}`).join("  ")] : []),
    ...(workflow?.items ?? []).filter((item) => item !== "complete").map((item) => plain(item)),
    ...(autoloop ? [`loop ${autoloop.n}/${autoloop.max} · ${formatDuration(autoloop.leftMs)} left`] : []),
  ];
  if (parts.length) return parts.join(" · ");
  if (look === "done") return skills.some(({ id }) => id === "review-work") ? "all done" : "all done · `lit review` looks it over";
  return look === "idle" && skills.length === 0 ? "no skill yet · type `lit <task>` to start one" : null;
};

const windowLabel = (size) => (size >= 1_000_000 ? `${Math.round(size / 100_000) / 10}m` : `${Math.round(size / 1000)}k`);
// `claude-opus-5-6` reads O5.6, as on the status line; a name without such a number stays as it is.
const modelLabel = (id, effort) => {
  const known = /(opus|sonnet|haiku)-(\d+)(?:-(\d{1,2})(?!\d))?/u.exec(id);
  const name = known ? `${known[1][0].toUpperCase()}${known[2]}${known[3] ? `.${known[3]}` : ""}` : plain(id.replace(/^claude-/u, ""), 16);
  return typeof effort === "string" && /^[a-z]{1,8}$/u.test(effort) ? `${name} [${effort}]` : name;
};

const contextOf = (input) => {
  const size = input.context_window?.context_window_size;
  const tokens = Number.isFinite(size) && size > 0 ? latestUsageTokens(input.transcript_path) : 0;
  return tokens > 0 ? { kind: "ctx", percent: Math.min(100, Math.floor((tokens * 100) / size)), size: windowLabel(size) } : null;
};

// Only a stop names the model and the size of the context, so the others keep what the last one said.
const footOf = ({ event, input, previous, branch, version, context }) => {
  const kept = (kind) => previous?.foot.find((fact) => fact.kind === kind) ?? null;
  const compacted = event === "session-start" && input.source !== "resume";
  return [
    context ?? (compacted ? null : kept("ctx")),
    branch ? { kind: "git", text: plain(branch, 60) } : null,
    typeof input.model === "string" && input.model ? { kind: "model", text: modelLabel(input.model, input.effort?.level) } : kept("model"),
    version ? { kind: "version", text: `v${version}` } : kept("version"),
  ].filter(Boolean);
};

const handoffOf = (env, stateRoot) => {
  try {
    const setting = resolveAutoHandoff({ env, stateRoot });
    return setting.enabled ? setting.percent : null;
  } catch {
    return null;
  }
};

// A stop lists what goes on without the chat; before that, and with an older Claude Code, nobody knows (null). Helpers
// have their own list.
const OWN_LIST = new Set(["subagent", "teammate"]);
const runsOf = ({ background_tasks: tasks }) => (Array.isArray(tasks) ? tasks.filter((task) => task && !OWN_LIST.has(task.type)).map((task) => plain(task.description, 60) ?? plain(task.type, 20) ?? "task").slice(0, 6) : null);

// The row of the plan the chat is at and since when. A row that is done teaches how long one takes.
const rowOf = ({ path, work, previous, isNew, at }) => {
  if (!work?.total) return null;
  const known = previous?.row?.id === work.id ? previous.row : null;
  if (known && work.checked > known.done) noteTime(path, "row", (at - known.at) / (work.checked - known.done));
  return known && known.done === work.checked && !isNew ? known : { id: work.id, done: work.checked, at };
};

const sameFacts = (a, b) => JSON.stringify({ ...a, at: 0 }) === JSON.stringify({ ...b, at: 0 });

/** Brings the pane's file up to date after a hook of its chat. Throws when it cannot; the hook ignores that. */
export const updateTernPane = async ({ event, input, stateRoot, version = null, env = process.env, now = Date.now() }) => {
  const path = ternPanePath(env);
  const session = input.session_id;
  if (path === null || typeof session !== "string" || !session) return;
  if (event === "session-end") removeRecord(path, session);
  if (!EVENTS.has(event)) return;
  makeFolder(path);
  if (event === "session-start") clearStale(path, now);

  const cwd = typeof input.cwd === "string" ? input.cwd : process.cwd();
  const [snapshot, branch] = await Promise.all([readLitSnapshot(io, { cwd, sessionId: session, env }), readGitBranch(io, cwd)]);
  const isWorking = WORKING.has(event);
  // The end of a background task arrives as a prompt too; the card keeps the run it shows then.
  const news = event === "user-prompt-submit" && typeof input.prompt === "string" && isHostNews(input.prompt);
  const { work, ignition } = snapshot;
  const { stack } = snapshot.workflow;
  const waiting = waitOf({ event, input, work });
  const context = event === "stop" ? contextOf(input) : null;
  const at = seconds(now);
  const loading = event === "pre-tool-use";
  const handoff = loading ? null : handoffOf(env, stateRoot);

  changeRecord(path, session, (previous) => {
    if (loading && !previous) return null;
    let helpers = (previous?.helpers ?? []).filter((helper) => event !== "user-prompt-submit" || (helper.state === "running" && at - helper.at < HELPER_SECONDS));
    const runs = event === "stop" ? runsOf(input) : null;
    const wakes = event === "stop" && Array.isArray(input.session_crons) && input.session_crons.length > 0;
    if (runs && !input.background_tasks.some((task) => OWN_LIST.has(task?.type))) helpers = helpers.map((helper) => (helper.state === "running" ? { ...helper, state: "back", tool: null } : helper));
    let skills = previous?.skills ?? (stack?.frames ?? []).filter(({ skill }) => skill).map(({ skill }) => ({ id: skill, now: false })).reverse();
    if (event === "user-prompt-submit" && !news) skills = skills.map(({ id }) => ({ id, now: false }));
    if (event === "user-prompt-submit" && ignition) skills = withSkills(skills, [...new Set([ignition.base ?? ignition.discipline, ignition.discipline])]);
    const turn = event === "user-prompt-submit" ? at : previous?.turn ?? at;
    // As on the terminal card, a skill of this request is the work at hand until the turn ends, however it was loaded.
    const chips = skills.map(({ id, now: isNow }) => (isNow && isWorking ? { id, at: turn * 1000, state: "current" } : { id, at: turn * 1000 - 1, state: "recent" }));
    const model = buildBandModel({
      snapshot, now, isWorking, waiting, turnStartedAt: turn * 1000, usage: context ? { context: { percent: context.percent } } : null,
      agents: helpers.filter(({ state }) => state === "running").map(({ id, name }) => ({ id, name, status: "running" })),
      skills: chips,
    });
    const { workflow } = model;
    const look = lookOf({ model, isWorking, paused: work?.lastEvent === "work.paused_by_user" });
    if (look === "idle") skills = skills.map(({ id }) => ({ id, now: false }));
    const count = workflow?.count ?? workflow?.paused?.count ?? model.progress;
    const planRef = stack?.frames[stack.owner].planRef;
    // From the request until nothing runs any more, however many turns that takes.
    const asked = event === "user-prompt-submit" && !news ? { kind: plain(ignition?.discipline, 40) ?? "chat", at } : previous?.asked ?? null;
    if (runs?.length === 0 && !wakes && asked && !helpers.some(({ state }) => state === "running")) noteTime(path, asked.kind, at - asked.at);
    const row = rowOf({ path, work, previous, isNew: event === "user-prompt-submit", at });
    const each = isWorking && row ? usualTime(path, "row") : null;
    // Claude does not work on a blocked row, so it takes no time.
    const rest = row ? work.total - work.checked - (work.blocked ?? 0) : 0;
    const record = {
      version: 1,
      session,
      at,
      look,
      state: stateOf(look, model),
      title: plain(work?.planName ? basename(work.planName) : planRef ? basename(planRef, ".md") : model.title) ?? "ready",
      stages: workflow?.stages.map(({ label, state }) => ({ name: plain(label, 24), state })) ?? null,
      done: count?.done ?? null,
      total: count?.total ?? null,
      blocked: count?.blocked ?? null,
      unit: plain(count?.unit, 12),
      next: plain(workflow?.next ?? model.next, 160),
      waiting: look === "paused" ? RESUME : waiting?.text ?? null,
      // What the user has to type; the list in the sidebar shows it before a question.
      parked: isWorking ? null : look === "paused" ? RESUME : parkedOf(work),
      note: noteOf(look, { ...model, skills }),
      turn: isWorking ? turn : null,
      // What the card says while no tool runs, in place of `thinking`.
      word: event === "user-prompt-submit" ? cardVerb(readSettings(env), turn, Number(env.TERN_PANE)) : previous?.word ?? null,
      asked: event === "stop" && !(runs?.length || wakes || helpers.some(({ state }) => state === "running")) ? null : asked,
      row,
      left: each && rest > 0 ? each.map((one) => one * rest) : null,
      usual: isWorking && asked && !(each && rest > 0) ? usualTime(path, asked.kind) : null,
      runs,
      wakes,
      tool: loading ? previous.tool : null,
      helpers,
      skills,
      lanes: look === "review" ? workflow.verdicts.map(({ state }) => (state === "pending" ? "todo" : state)) : null,
      handoff: loading ? previous.handoff : handoff,
      // The status line repeats the last request, as on the terminal; the first words of it are enough, without its secrets.
      last: event === "user-prompt-submit" && !news ? plain(makeRedactor({ env })(input.prompt)?.replace(/[\s`]+/gu, " "), 120) : previous?.last ?? null,
      foot: footOf({ event, input, previous, branch, version, context }),
      // The workflow a prompt just started: the LIT picture shows it for a moment.
      lit: event === "user-prompt-submit" && !news ? (ignition ? { name: plain(ignition.discipline, 40), at } : null) : previous?.lit ?? null,
    };
    return previous && sameFacts(previous, record) && at - previous.at < RESTAMP_SECONDS ? null : record;
  });
};
