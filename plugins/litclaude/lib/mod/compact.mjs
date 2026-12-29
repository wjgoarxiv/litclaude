// The pure half of the opt-in compaction that follows an automatic handoff: the switch, the one decision the mod takes
// at an idle, the words it uses and the marker/candidate rules shared with lib/auto-handoff.mjs. No Node built-ins, so
// the mods loader can import it; lib/auto-handoff.mjs imports it for the Stop hook and the prompt route.
export const COMPACT_FLAG = "LITCLAUDE_AUTO_HANDOFF_COMPACT";
export const COMPACT_REMINDER = "Handoff saved. Run /compact now.";
export const COMPACT_SELF_NOTE = "Handoff saved. Compaction starts by itself once this session is idle and no subagent is running; /compact still works by hand.";
// The closing line while a start-work run or lit-loop goal is active and the switch is on: the mod compacts at the idle
// and then starts one turn that reads the handoff (resumePrompt), so the run goes on with no keystroke.
export const COMPACT_RESUME_NOTE = "Handoff saved. Compaction starts by itself once this session is idle and no subagent is running, then the run resumes from the handoff; /compact still works by hand.";
// The closing line while a run or goal is active and the switch is off: nothing here compacts, so the run carries on.
export const COMPACT_CONTINUE_NOTE = "Handoff saved; carrying on with the run. /compact works by hand, and the handoff is reloaded after any compaction.";
export const MAX_HANDOFF_BYTES = 256 * 1024;
// Under the LitClaude home: the start folder of each session that works outside its project (lib/handoff-root.mjs).
export const SESSION_START_DIR = "session-start";
// A crossing older than this is stale: the session has moved on, so nothing compacts for it.
export const COMPACT_WINDOW_MS = 6 * 60 * 60 * 1000;

export const safeId = (sessionId) => {
  if (typeof sessionId !== "string") return null;
  const cleaned = sessionId.replace(/[^A-Za-z0-9_-]/gu, "").slice(0, 64);
  return cleaned || null;
};

/** The environment wins over the saved choice; anything but 1 or 0 is off, with a warning. */
export const resolveCompactSwitch = ({ fileValue, envValue }) => {
  if (envValue === undefined || envValue === null) return { on: fileValue === true, warnings: [] };
  if (envValue === "1") return { on: true, warnings: [] };
  if (envValue === "0") return { on: false, warnings: fileValue === true ? [`${COMPACT_FLAG}=0 keeps compaction off even though the saved setting is on.`] : [] };
  return { on: false, warnings: [`${COMPACT_FLAG} must be 1 or 0, so it is treated as off.`] };
};

// The install default for the automatic handoff: `autoHandoff` in `<litHome>/config.json`, a whole percent from 1 to
// 99 or "off". Absent means the user never chose; anything else is ignored.
export const USER_DEFAULT_KEY = "autoHandoff";

export const parseUserDefault = (raw) => {
  if (raw === undefined) return { state: "none", percent: null };
  if (raw === "off") return { state: "off", percent: null };
  const text = typeof raw === "number" ? String(raw) : raw;
  return typeof text === "string" && /^[1-9]\d?$/u.test(text.trim())
    ? { state: "on", percent: Number(text.trim()) }
    : { state: "invalid", percent: null };
};

/**
 * Who decides whether the handoff is on, and the raw percent that goes with it. The environment wins, then a choice typed
 * in this project (`enabled` true or false in its settings file: an explicit off is a choice, a missing file is not),
 * then the install default. `settings` is the parsed project file or null.
 */
export const pickAutoHandoff = ({ flag, envPercent, settings, user = { state: "none", percent: null } }) => {
  const project = settings?.enabled === true ? "on" : settings?.enabled === false ? "off" : null;
  let requested = false;
  let source = "none";
  if (flag !== undefined) {
    requested = flag === "1";
    source = "env";
  } else if (project !== null) {
    requested = project === "on";
    source = "project";
  } else if (user.state === "on" || user.state === "off") {
    requested = user.state === "on";
    source = "user";
  }
  const percent = envPercent !== undefined ? envPercent : settings?.percent ?? user.percent ?? null;
  return { requested, source, percent };
};

// A model often dresses the marker up (bullet, bold label, backticks, an HTML comment). Each line is read
// with that Markdown decoration removed, then must hold the label and this exact id with a boundary after it.
const markerOnLine = (line, nonce) => {
  const plain = line.replace(/<!--|-->|[*_`]/gu, "").replace(/\s+/gu, " ");
  const label = "Auto-handoff id: ";
  for (let at = plain.indexOf(label); at !== -1; at = plain.indexOf(label, at + 1)) {
    const start = at + label.length;
    if (plain.startsWith(nonce, start) && !/^[0-9a-f]/iu.test(plain.slice(start + nonce.length, start + nonce.length + 1))) return true;
  }
  return false;
};

export const hasMarker = (text, nonce) => text.split(/\r?\n/u).some((line) => markerOnLine(line, nonce));

const slashes = (path) => {
  const text = String(path).replaceAll("\\", "/");
  return text.length > 1 ? text.replace(/\/+$/u, "") : text;
};

const parentOf = (path) => {
  const cut = path.lastIndexOf("/");
  return cut <= 0 ? path.slice(0, cut + 1) || path : path.slice(0, cut);
};

/** Where the model may have written the handoff: each folder from the working one up to the project's state root. */
export const handoffCandidates = (cwd, stateRoot) => {
  const top = slashes(stateRoot);
  const files = [];
  let current = slashes(typeof cwd === "string" && cwd ? cwd : stateRoot);
  for (;;) {
    files.push(`${current}/.handoff/HANDOFF.md`, `${current}/HANDOFF.md`);
    if (current === top || parentOf(current) === current) break;
    current = parentOf(current);
  }
  return files;
};

/**
 * The mod's decision at an idle: "fire", "hold:<reason>" (look again at the next idle) or "spent" (this crossing was
 * dealt with, whatever came of it). Pure: the mod reads the records and carries it out.
 *   settings  the resolved automatic-handoff setting with `compact`, or null when automatic handoff is off
 *   session   `{ pending, nonce, firedAt }` of this session's crossing
 *   record    the compaction record this mod kept for a crossing, or null
 *   handoff   `{ mtimeMs }` of a file that carries the crossing's id, or null
 */
export const compactStep = ({ settings, session, record, handoff, idle, lanesActive, now }) => {
  if (!settings || settings.compact !== true) return "hold:off";
  if (session?.pending !== true || typeof session.nonce !== "string" || !Number.isFinite(session.firedAt)) return "hold:no-crossing";
  if (record?.nonce === session.nonce) return "spent";
  if (Number.isFinite(now) && now - session.firedAt > COMPACT_WINDOW_MS) return "hold:expired";
  if (!handoff) return "hold:no-handoff";
  if (!Number.isFinite(handoff.mtimeMs) || handoff.mtimeMs < session.firedAt) return "hold:stale-handoff";
  if (idle !== true) return "hold:busy";
  if (lanesActive === true) return "hold:lanes";
  return "fire";
};

/** One short sentence for the summary; the path is shown as plain text, cut and stripped of control characters. */
export const compactInstructions = (path) => {
  const shown = String(path).replace(/[\u0000-\u001f\u007f-\u009f]/gu, " ").trim().slice(0, 300);
  return `Keep the goal, the open rows and the next step, and say that the handoff is at ${shown}.`;
};

/**
 * Whether the mod should start a turn after its compaction: a start-work run of this session that is not waiting on the
 * user, or an active lit-loop (litgoal) goal. `snapshot` is the mod's reading of the state files.
 */
export const shouldResume = (snapshot) => snapshot?.work?.status === "active" || snapshot?.goal?.status === "active";

/** The one prompt of the resume turn: read the handoff, then go on with the current row. One line, path cleaned. */
export const resumePrompt = (path) => {
  const shown = String(path).replace(/[\u0000-\u001f\u007f-\u009f]/gu, " ").trim().slice(0, 300);
  return `LitClaude automatic handoff resume: the conversation was compacted. Read ${shown} and continue the current row of the active run; where it disagrees with live git or file state, trust the live state.`;
};

/** The one line said when compaction waits on running subagents. */
export const heldForLanesNote = (count) => `Handoff saved. Compaction waits until the ${count} running subagent${count === 1 ? "" : "s"} finish${count === 1 ? "es" : ""}; /compact works by hand.`;

/** The first line of an error message, short enough for a record and a toast. */
export const firstLine = (message) => String(message ?? "").split(/\r?\n/u)[0].trim().slice(0, 160);

export const compactRecordPath = (stateRoot, sessionId) => `${slashes(stateRoot)}/.litclaude/auto-handoff/compact-${safeId(sessionId)}.json`;
