import { spawnSync } from "node:child_process";
import { createHash, randomUUID } from "node:crypto";
import { homedir, tmpdir, userInfo } from "node:os";
import {
  appendFileSync,
  closeSync,
  constants,
  existsSync,
  fstatSync,
  fsyncSync,
  lstatSync,
  mkdirSync,
  openSync,
  readFileSync,
  readdirSync,
  realpathSync,
  renameSync,
  rmSync,
  statSync,
  writeFileSync,
} from "node:fs";
import { basename, dirname, isAbsolute, join, parse as parsePath, relative, resolve, sep, win32 } from "node:path";
import { fileURLToPath } from "node:url";

import { lintCondition, parseDoneWhen } from "./goal-pipeline.mjs";
import { npmInvocation } from "./npm-invocation.mjs";
import { canRunParked } from "./parked-step.mjs";
import { charterHash, charterText, COMMIT_LINE, SCOPE_LINE } from "./plan-scope-roots.mjs";
import { parsePlanTaskRows, planLinesOutsideFences } from "./plan-task-rows.mjs";
import { requireStateDir, resolveProjectStateRoot, STATE_APPEND_FLAG, STATE_WRITE_FLAG } from "./project-state-root.mjs";
import { isGoPrompt } from "./rewind/next-step.mjs";
import { containsSecret } from "./secret-shapes.mjs";
import { recordRunEnd } from "./shown-ledger.mjs";
import { idleMs, isStale, lastActivityMs, START_WORK_STALE_MS } from "./start-work-peek.mjs";
import { gitFlagIsUnsafe, isReaderFilter, parseReaders, posixDrivePath, quoteGlobValues } from "./start-work-readers.mjs";
import { pathIdentity, samePathIdentity } from "./secure-path-read.mjs";
import { classifyByMeaning } from "./start-work-meaning.mjs";
import { inMadeFolder, fromHere, namedByPath, plainForms, withDrives } from "./start-work-plain-forms.mjs";
import { takeSnapshot } from "./start-work-snapshot.mjs";
import { newToolCall } from "./start-work-started-commands.mjs";
import {
  AUTONOMY_MODES, blockedReasons, carriesCode, commandLinePreload, covers, dataBlanked, deniedByText, deniedUnread, insideProtected, copiesSecret, globsSecret, inlineCodeStartsPrograms, MAX_SKIPPED_STEPS, outwardSend, printsCredential, readAutonomyMode, secretFile, secretPathReader, readsSecret, recursiveDeleteTargets, RULE, runsArgumentCode, runWrittenScriptStarts, scriptStarts, unresolvedScriptOperand, SAFE_ENV_KEYS,
} from "./start-work-zero-touch.mjs";

const SCHEMA_VERSION = 3;
const MAX_EVENTS = 8;
const MAX_STATE_EVENTS = 16;
const MAX_WORKS = 4;
const MAX_HISTORY = 16;
const MAX_IDEMPOTENCY = 16;
const MAX_CONTINUATION_RECEIPTS = MAX_STATE_EVENTS;
const MAX_GRANTS = 64;
const MAX_PARKED = 16;
const PARKED_STEP_TTL_MS = 12 * 60 * 60 * 1000;
const LIST_FRESH_MS = 30 * 60 * 1000;
const MAX_PLAN_BYTES = 1024 * 1024;
// Action tiers. R runs inside the grants: the actions below, and `commit` only through a run charter's
// branch-scoped grant (`commit:<repo>#<branch>`). X is irreversible or reaches outside the machine:
// never granted at init, refused or parked for its own typed yes. Everything else the guard cannot
// verify is B: parked for the batch at the end of the run.
const allowedActions = new Set(["read", "write", "execute", "test", "package", "vcs-read", "commit"]);
const forbiddenActions = new Set([
  "push",
  "publish",
  "tag",
  "release",
  "version-bump",
  "registry-write",
  "host-config-write",
  "destructive-vcs",
]);

export { START_WORK_STALE_MS };

export class StartWorkLifecycleError extends Error {
  constructor(message, status = 65) {
    super(message);
    this.name = "StartWorkLifecycleError";
    this.status = status;
  }
}

const nowIso = () => new Date().toISOString();
const hash = (value) => createHash("sha256").update(value).digest("hex");
const shortHash = (value) => hash(value).slice(0, 20);
const clone = (value) => JSON.parse(JSON.stringify(value));
const sleepSync = (milliseconds) => Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, milliseconds);

export const startWorkStateDir = (root) => join(root, ".litclaude", "start-work");
export const startWorkStatePath = (root) => join(root, ".litclaude", "boulder.json");
export const startWorkLedgerPath = (root) => join(startWorkStateDir(root), "ledger.jsonl");
export const startWorkLockDir = (root) => join(startWorkStateDir(root), ".lock");
const startWorkLockOwnerPath = (root) => join(startWorkLockDir(root), "owner.json");

const atomicWriteJson = (path, value) => {
  requireStateDir(dirname(path));
  const temporary = `${path}.${process.pid}.${Date.now()}.tmp`;
  writeFileSync(temporary, `${JSON.stringify(value, null, 2)}\n`, { mode: 0o600, flag: STATE_WRITE_FLAG });
  const fd = openSync(temporary, "r+");
  fsyncSync(fd);
  closeSync(fd);
  renameSync(temporary, path);
  try {
    const directoryFd = openSync(dirname(path), "r");
    fsyncSync(directoryFd);
    closeSync(directoryFd);
  } catch {
    // The file itself is durable; directory fsync is not portable to every filesystem.
  }
};

const processIsAlive = (pid) => {
  if (!Number.isInteger(pid) || pid <= 0) return false;
  try {
    process.kill(pid, 0);
    return true;
  } catch (error) {
    return error?.code === "EPERM";
  }
};

const readLockOwner = (root) => {
  try {
    const owner = JSON.parse(readFileSync(startWorkLockOwnerPath(root), "utf8"));
    return typeof owner?.nonce === "string" && Number.isInteger(owner.pid) && Number.isFinite(owner.acquired_at_ms)
      ? owner
      : null;
  } catch {
    return null;
  }
};

// No state update holds this lock for more than a moment, so a lock older than this belongs to a
// crashed holder even when its recorded pid now names another live process (pids are reused, often on WSL).
const START_WORK_LOCK_MAX_HOLD_MS = 10 * 60 * 1000;

// An ownerless lock is a holder that died between creating the folder and writing its owner record.
// A live holder writes that record at once, so the folder is only judged after this grace, whatever
// stale window the caller passed; otherwise a contender could move it aside mid-acquisition.
const OWNERLESS_GRACE_MS = 5_000;
const lockAgeMs = (lockDir, owner) => {
  if (owner) return Date.now() - owner.acquired_at_ms;
  const stats = lstatSync(lockDir, { throwIfNoEntry: false });
  return stats ? Date.now() - stats.mtimeMs : 0;
};

// A takeover claim whose writer died before finishing the takeover would refuse every later
// contender (`wx` fails on it), so a claim from a dead or long-gone writer is cleared first.
const clearDeadTakeoverClaim = (claim, staleMs) => {
  try {
    const stats = lstatSync(claim, { throwIfNoEntry: false });
    if (!stats?.isFile()) return;
    const pid = Number.parseInt(readFileSync(claim, "utf8"), 10);
    // No pid yet: its writer is between creating the claim and filling it, unless it is old. A live writer that is
    // slow keeps its claim for 30 s, also for a caller with a short stale window: it may still move the lock.
    const old = Date.now() - stats.mtimeMs >= Math.max(staleMs, Number.isInteger(pid) ? 30_000 : OWNERLESS_GRACE_MS);
    if (!old && (!Number.isInteger(pid) || processIsAlive(pid))) return;
    rmSync(claim, { force: true });
  } catch {
    // A claim that cannot be read or removed leaves the takeover to time out and report it.
  }
};

// Another contender may finish a takeover while this one still acts on its own reading, and a new holder's folder
// then stands at the same path. The folder itself tells the two apart, also before an owner record is written.
const isSameFolder = (path, judged) => {
  const stats = lstatSync(path, { throwIfNoEntry: false });
  return Boolean(stats && judged && stats.ino === judged.ino && stats.birthtimeMs === judged.birthtimeMs);
};

export const acquireStartWorkLock = (root, options = {}) => {
  const lockDir = startWorkLockDir(root);
  requireStateDir(dirname(lockDir));
  const configured = Number.parseInt(process.env.LITCLAUDE_START_WORK_LOCK_TIMEOUT_MS ?? "5000", 10);
  const timeout = Number.isFinite(options.timeoutMs)
    ? Math.max(0, options.timeoutMs)
    : Number.isFinite(configured) && configured >= 0 ? configured : 5000;
  const staleMs = Number.isFinite(options.staleMs) ? Math.max(0, options.staleMs) : 30_000;
  const started = Date.now();
  while (true) {
    const owner = { nonce: randomUUID(), pid: process.pid, acquired_at_ms: Date.now() };
    try {
      mkdirSync(lockDir, { recursive: false, mode: 0o700 });
      try {
        writeFileSync(startWorkLockOwnerPath(root), `${JSON.stringify(owner)}\n`, { mode: 0o600, flag: "wx" });
      } catch (receiptError) {
        // This process was slow and its folder was taken over: the one at this path now belongs to another holder.
        if (["EEXIST", "ENOENT"].includes(receiptError?.code)) continue;
        rmSync(lockDir, { recursive: true, force: true });
        throw new StartWorkLifecycleError("start-work lock ownership receipt failed");
      }
      return owner;
    } catch (error) {
      if (error?.code !== "EEXIST") throw new StartWorkLifecycleError("start-work state lock failed");
      const judged = lstatSync(lockDir, { throwIfNoEntry: false });
      const incumbent = readLockOwner(root);
      const age = lockAgeMs(lockDir, incumbent);
      const stale = incumbent
        ? age >= START_WORK_LOCK_MAX_HOLD_MS || (age >= staleMs && !processIsAlive(incumbent.pid))
        : age >= Math.max(staleMs, OWNERLESS_GRACE_MS);
      if (stale) {
        const tag = incumbent?.nonce ?? "ownerless";
        // Beside the folder, not in it: a file made inside changes the folder's times, which isSameFolder reads.
        const claim = `${lockDir}.takeover`;
        const claimText = `${process.pid} ${owner.nonce}\n`;
        const displaced = `${lockDir}.stale.${tag}.${randomUUID()}`;
        try {
          clearDeadTakeoverClaim(claim, staleMs);
          writeFileSync(claim, claimText, { mode: 0o600, flag: "wx" });
          try {
            if (!isSameFolder(lockDir, judged) || readLockOwner(root)?.nonce !== incumbent?.nonce) continue;
            renameSync(lockDir, displaced);
            rmSync(displaced, { recursive: true, force: true });
          } finally {
            try {
              if (readFileSync(claim, "utf8") === claimText) rmSync(claim, { force: true });
            } catch { /* another contender cleared it already */ }
          }
          continue;
        } catch (takeoverError) {
          if (!["ENOENT", "EEXIST", "ENOTEMPTY"].includes(takeoverError?.code)) {
            throw new StartWorkLifecycleError("start-work stale lock takeover failed");
          }
        }
      }
      if (Date.now() - started >= timeout) {
        const holder = incumbent
          ? `held by pid ${incumbent.pid} for ${Math.round(age / 1000)} s`
          : "with no owner record";
        throw new StartWorkLifecycleError(`start-work state lock timed out (${holder}; lock ${lockDir})`, 75);
      }
      sleepSync(Math.min(20, Math.max(1, timeout)));
    }
  }
};

export const releaseStartWorkLock = (root, owner) => {
  const incumbent = readLockOwner(root);
  if (!incumbent || incumbent.nonce !== owner?.nonce || incumbent.pid !== owner?.pid) return false;
  rmSync(startWorkLockDir(root), { recursive: true, force: true });
  return true;
};

const withLock = (root, operation, options) => {
  const owner = acquireStartWorkLock(root, options);

  try {
    return operation();
  } finally {
    releaseStartWorkLock(root, owner);
  }
};

const canonicalDirectory = (path, label) => {
  const requested = resolve(path);
  let stats;
  try {
    stats = lstatSync(requested);
  } catch {
    throw new StartWorkLifecycleError(`${label} does not exist`);
  }
  if (stats.isSymbolicLink()) throw new StartWorkLifecycleError(`${label} must not be a symbolic link`);
  if (!stats.isDirectory()) throw new StartWorkLifecycleError(`${label} must be a directory`);
  // Keep the on-disk spelling: ext4 does not fold Unicode normalization, so an NFC copy of an NFD
  // folder name opens nothing there. Comparisons normalize on their own (rootCovers).
  return realpathSync(requested);
};

const canonicalTarget = (path, label) => {
  const requested = resolve(path);
  let existing = requested;
  while (!existsSync(existing)) {
    const parent = dirname(existing);
    if (parent === existing) throw new StartWorkLifecycleError(`${label} has no existing canonical ancestor`);
    existing = parent;
  }
  // A linked ancestor (macOS `/tmp`, `/var`) resolves to where it points; the grant check then
  // judges that real place, so a link cannot carry a path out of the grants.
  const canonicalExisting = realpathSync(existing);
  return resolve(canonicalExisting, relative(existing, requested)).normalize("NFC");
};

const canonicalPlan = (root, plan) => {
  const requested = isAbsolute(plan) ? resolve(plan) : resolve(root, plan);
  let stats;
  try {
    stats = lstatSync(requested);
  } catch {
    throw new StartWorkLifecycleError("plan file does not exist");
  }
  if (stats.isSymbolicLink()) throw new StartWorkLifecycleError("plan file must not be a symbolic link");
  if (!stats.isFile()) throw new StartWorkLifecycleError("plan path must be a regular file");
  return realpathSync(requested);
};

// APFS looks names up regardless of Unicode normalization, so `챌린지` typed (NFC) and stored (NFD)
// are one folder; both sides compare in NFC.
const rootCovers = (grantRoot, requestedRoot) => {
  const path = relative(grantRoot.normalize("NFC"), requestedRoot.normalize("NFC"));
  return path === "" || (!/^\.\.(?:[\\/]|$)/u.test(path) && !isAbsolute(path));
};

const publicState = (state) => {
  const output = clone(state);
  delete output.idempotency;
  return output;
};

const requestHash = (operation, request) => hash(JSON.stringify({ operation, request }));

const emptyState = () => ({
  schema_version: SCHEMA_VERSION,
  revision: 0,
  active_work_id: null,
  works: {},
  history: [],
  events: [],
  idempotency: {},
  created_at: nowIso(),
  updated_at: nowIso(),
});

const readState = (root, { optional = false } = {}) => {
  const path = startWorkStatePath(root);
  if (!existsSync(path)) {
    if (optional) return null;
    throw new StartWorkLifecycleError("start-work state not found", 66);
  }
  let state;
  try {
    state = JSON.parse(readFileSync(path, "utf8"));
  } catch {
    throw new StartWorkLifecycleError("corrupt start-work state");
  }
  if (state?.schema_version !== SCHEMA_VERSION || !Number.isInteger(state.revision) || state.revision < 0) {
    throw new StartWorkLifecycleError("unsupported or corrupt start-work schema; schema-3 state is required");
  }
  if (!state.works || typeof state.works !== "object" || !Array.isArray(state.events)) {
    throw new StartWorkLifecycleError("corrupt start-work state");
  }
  state.idempotency ??= {};
  state.history ??= [];
  for (const work of Object.values(state.works)) {
    work.root_session_id ??= work.active_session_id;
    work.lanes ??= {};
    work.worktrees ??= {};
    work.authority ??= {};
    work.authority.resume_token_receipts ??= [];
    work.authority.consumed_grants ??= [];
    work.continuation ??= {};
    work.continuation.receipts ??= {};
    // Before parked boundaries, one boundary froze the whole work as `paused`; read it as one parked step.
    work.pending_boundaries ??= [];
    if (work.status === "paused") {
      if (work.pending_boundary && !work.pending_boundaries.some(({ boundary_id: id }) => id === work.pending_boundary.boundary_id)) {
        work.pending_boundaries.push({ ...work.pending_boundary, hits: 1, last_seen: work.pending_boundary.requested_at });
      }
      work.status = "active";
    }
    work.pending_boundary = null;
    // A parked command nobody retried for PARKED_STEP_TTL_MS belongs to work that moved on: it would only fill a slot
    // and, answered days later, run against a changed tree. It expires; path boundaries keep their grant question.
    const cutoff = Date.now() - PARKED_STEP_TTL_MS;
    const fresh = work.pending_boundaries.filter((boundary) => !isCommand(boundary)
      || !(Date.parse(boundary.last_seen ?? boundary.requested_at ?? "") < cutoff));
    if (fresh.length !== work.pending_boundaries.length) {
      work.expired_parked = (work.expired_parked ?? 0) + work.pending_boundaries.length - fresh.length;
      work.pending_boundaries = fresh;
    }
  }
  return state;
};

const ledgerRecords = (root) => {
  const path = startWorkLedgerPath(root);
  if (!existsSync(path)) return [];
  try {
    return readFileSync(path, "utf8").split(/\r?\n/u).filter(Boolean).map((line) => JSON.parse(line));
  } catch {
    throw new StartWorkLifecycleError("corrupt start-work ledger");
  }
};

const canonicalJson = (value) => {
  if (Array.isArray(value)) return `[${value.map(canonicalJson).join(",")}]`;
  if (value && typeof value === "object") {
    return `{${Object.keys(value).sort().map((key) => `${JSON.stringify(key)}:${canonicalJson(value[key])}`).join(",")}}`;
  }
  return JSON.stringify(value);
};

// Every conflict names the one way out that is not `lit cancel`; repair-ledger itself decides whether
// the conflict is a race it may settle or a change to authority it must leave failing.
export const REPAIR_LEDGER_COMMAND = "litclaude-ai start-work repair-ledger";
// A global `litclaude-ai` can be an older copy without the verb, so this install's own bin is named too.
const repairHint = () => `If parallel lanes raced on the ledger, the user can run \`${REPAIR_LEDGER_COMMAND}\` in a terminal (this install's copy: \`"${OWN_CLI}" start-work repair-ledger\`): it moves the losing bookkeeping event to .litclaude/start-work/ledger.quarantine.jsonl, and it refuses when the conflict touches authority.`;

const assertLedgerCompatible = (existing, stateEvents) => {
  const byId = new Map();
  const byRevision = new Map();
  for (const event of [...existing, ...stateEvents]) {
    if (!event?.event_id || !Number.isInteger(event.revision)) {
      throw new StartWorkLifecycleError("start-work ledger conflict: malformed event identity");
    }
    const canonical = canonicalJson(event);
    const priorId = byId.get(event.event_id);
    if (priorId && priorId !== canonical) throw new StartWorkLifecycleError(`start-work ledger contains an altered event. ${repairHint()}`);
    const priorRevision = byRevision.get(event.revision);
    if (priorRevision && priorRevision !== canonical) throw new StartWorkLifecycleError(`start-work ledger revision conflict. ${repairHint()}`);
    byId.set(event.event_id, canonical);
    byRevision.set(event.revision, canonical);
  }
};

const reconcileLedger = (root, state) => {
  const path = startWorkLedgerPath(root);
  requireStateDir(dirname(path));
  const existing = ledgerRecords(root);
  assertLedgerCompatible(existing, state.events);
  const ids = new Set(existing.map(({ event_id: eventId }) => eventId).filter(Boolean));
  for (const event of state.events) {
    if (ids.has(event.event_id)) continue;
    appendFileSync(path, `${JSON.stringify(event)}\n`, { mode: 0o600, flag: STATE_APPEND_FLAG });
    ids.add(event.event_id);
  }
  if (existsSync(path)) {
    const fd = openSync(path, "r+");
    fsyncSync(fd);
    closeSync(fd);
  }
};

const trimObjectByTimestamp = (object, maximum) => {
  const entries = Object.entries(object);
  if (entries.length <= maximum) return object;
  return Object.fromEntries(entries
    .sort(([, left], [, right]) => String(left.recorded_at).localeCompare(String(right.recorded_at)))
    .slice(-maximum));
};

const trimContinuationReceipts = (receipts) => {
  const entries = Object.entries(receipts ?? {});
  if (entries.length <= MAX_CONTINUATION_RECEIPTS) return receipts ?? {};
  return Object.fromEntries(entries
    .sort(([, left], [, right]) => Number(left.revision ?? 0) - Number(right.revision ?? 0))
    .slice(-MAX_CONTINUATION_RECEIPTS));
};

const compactState = (state) => {
  state.events = state.events.slice(-MAX_STATE_EVENTS);
  state.history = state.history.slice(-MAX_HISTORY);
  state.idempotency = trimObjectByTimestamp(state.idempotency, MAX_IDEMPOTENCY);
  const works = Object.values(state.works);
  for (const work of works) {
    work.continuation ??= {};
    work.continuation.receipts = trimContinuationReceipts(work.continuation.receipts);
  }
  if (works.length > MAX_WORKS) {
    const keep = new Set(works
      .sort((left, right) => (right.terminal_revision ?? right.revision) - (left.terminal_revision ?? left.revision))
      .slice(0, MAX_WORKS)
      .map(({ work_id: workId }) => workId));
    if (state.active_work_id) keep.add(state.active_work_id);
    state.works = Object.fromEntries(Object.entries(state.works).filter(([workId]) => keep.has(workId)));
  }
};

// A state read without the lock (the PreToolUse snapshot) is never written back: two lanes' guards
// that both saved from one snapshot gave two events the same revision, and the ledger then refused
// every later write. Saving one throws this, and the caller decides again under the lock from a
// fresh read, so the next revision is assigned there.
const lockFreeSnapshots = new WeakSet();
class SnapshotWrite extends Error {}

const saveState = (root, state) => {
  if (lockFreeSnapshots.has(state)) throw new SnapshotWrite("start-work snapshot write");
  const existingLedger = ledgerRecords(root);
  assertLedgerCompatible(existingLedger, state.events);
  compactState(state);
  assertLedgerCompatible(existingLedger, state.events);
  atomicWriteJson(startWorkStatePath(root), state);
  reconcileLedger(root, state);
};

const idempotentReplay = (state, key, fingerprint) => {
  if (!key) throw new StartWorkLifecycleError("missing idempotency key", 64);
  const entry = state.idempotency[key];
  if (!entry) return null;
  if (entry.request_hash !== fingerprint) throw new StartWorkLifecycleError("idempotency key conflict", 409);
  // A receipt keeps the response without its state copy; the replay attaches the current state.
  // Entries written before receipts still carry their own state and replay as stored.
  if (entry.state_omitted) return { ...clone(entry.response), state: publicState(state) };
  return clone(entry.response);
};

const rememberIdempotency = (state, key, fingerprint, response) => {
  // Storing `response.state` here kept a full copy of the state per key (16 keys reached ~1 MB).
  const { state: omitted, ...receipt } = response;
  state.idempotency[key] = {
    request_hash: fingerprint,
    response: clone(receipt),
    ...(omitted === undefined ? {} : { state_omitted: true }),
    recorded_at: nowIso(),
  };
};

const appendEvent = (state, work, name, details = {}) => {
  const timestamp = nowIso();
  state.revision += 1;
  state.updated_at = timestamp;
  work.revision = state.revision;
  work.updated_at = timestamp;
  const event = {
    event_id: `${work.work_id}:${state.revision}:${name}`,
    event: name,
    work_id: work.work_id,
    revision: state.revision,
    timestamp,
    ...details,
  };
  state.events.push(event);
  work.events = [...(work.events ?? []), event].slice(-MAX_EVENTS);
  return event;
};

const requireActiveWork = (state, request, allowedStatuses = ["active"]) => {
  const work = state.works[request.workId];
  if (!work || state.active_work_id !== request.workId) throw new StartWorkLifecycleError("requested work is not the active work");
  if (!allowedStatuses.includes(work.status)) throw new StartWorkLifecycleError(`active work is ${work.status}`);
  if (work.active_session_id !== request.sessionId || !work.session_ids.includes(request.sessionId)) {
    throw new StartWorkLifecycleError("session does not own the active work", 77);
  }
  if (!Number.isInteger(request.expectedRevision) || request.expectedRevision !== work.revision || request.expectedRevision !== state.revision) {
    throw new StartWorkLifecycleError("stale start-work revision", 409);
  }
  return work;
};

const normalizeAction = (action) => {
  if (forbiddenActions.has(action)) throw new StartWorkLifecycleError(`forbidden authority action: ${action}`, 77);
  if (!allowedActions.has(action)) throw new StartWorkLifecycleError(`unknown authority action: ${action}`, 64);
  return action;
};

// A commit grant covers one repository on one branch: the repo root must be the grant's root and the
// branch the one the call found checked out.
const grantCovers = (grant, action, targetRoot, branch = null) => grant.action === action && rootCovers(grant.root, targetRoot)
  && (action !== "commit" || (typeof branch === "string" && grant.branch === branch));
const linkCovered = (grants, link) => link.targetRoots.every((targetRoot) => grants.some((grant) => grantCovers(grant, link.action, targetRoot, link.branch)))
  && (link.action !== "commit" || grants.some((grant) => grant.action === "commit" && grant.branch === link.branch
    && grant.root.normalize("NFC") === link.repo.normalize("NFC")));

const BRANCH_NAME = /^(?!-)(?!.*\.\.)[A-Za-z0-9._\/-]{1,200}$/u;
const commitGrantFields = (action, branch) => {
  if (action !== "commit") return {};
  if (typeof branch !== "string" || !BRANCH_NAME.test(branch)) {
    throw new StartWorkLifecycleError("a commit grant names one branch: commit:<repo>#<branch>", 64);
  }
  return { branch };
};

const readCanonicalPlanText = (planPath) => {
  let fd;
  try {
    const pathStats = lstatSync(planPath);
    if (pathStats.isSymbolicLink()) throw new StartWorkLifecycleError("plan file must not be a symbolic link");
    if (!pathStats.isFile()) throw new StartWorkLifecycleError("plan path must be a regular file");
    if (pathStats.size > MAX_PLAN_BYTES) throw new StartWorkLifecycleError("plan file exceeds the bounded size limit");
    fd = openSync(planPath, constants.O_RDONLY | constants.O_NOFOLLOW);
    const openedStats = fstatSync(fd);
    if (
      !openedStats.isFile()
      || !samePathIdentity(pathIdentity(openedStats), pathIdentity(pathStats))
      || openedStats.size !== pathStats.size
      || openedStats.size > MAX_PLAN_BYTES
    ) {
      throw new StartWorkLifecycleError("plan file changed during bounded read");
    }
    return readFileSync(fd, "utf8");
  } catch (error) {
    if (error instanceof StartWorkLifecycleError) throw error;
    throw new StartWorkLifecycleError("plan file could not be read safely");
  } finally {
    if (fd !== undefined) closeSync(fd);
  }
};

export const readPlanProgress = (planPath) => {
  const text = readCanonicalPlanText(planPath);
  // `blocked` joins the fingerprint only when set, so a plan without BLOCKED: tasks keeps its hash.
  const tasks = parsePlanTaskRows(text).map(({ checked, text: taskText, blocked, impossible }) => ({ checked, text: taskText, ...(blocked ? { blocked } : {}), ...(impossible ? { impossible } : {}) }));
  const fingerprint = hash(JSON.stringify(tasks));
  const uncheckedTasks = tasks.filter(({ checked }) => !checked);
  return {
    fingerprint,
    total: tasks.length,
    checked: tasks.length - uncheckedTasks.length,
    unchecked: uncheckedTasks.length,
    next_task: uncheckedTasks.find(({ blocked }) => !blocked)?.text ?? null,
    blocked_tasks: uncheckedTasks.filter(({ blocked }) => blocked).map(({ text: taskText }) => taskText),
    impossible_tasks: uncheckedTasks.filter(({ impossible }) => impossible).map(({ text: taskText, impossible }) => ({ text: taskText, reason: impossible })),
  };
};

const parseGrant = (raw, index) => {
  if (raw && typeof raw === "object") {
    const action = normalizeAction(raw.action);
    const grantRoot = canonicalDirectory(raw.root, "grant root");
    const scoped = commitGrantFields(action, raw.branch);
    return {
      grant_id: `grant-${shortHash(`${index}:${action}:${grantRoot}${scoped.branch ? `#${scoped.branch}` : ""}`)}`,
      boundary_id: `boundary-${shortHash(`${action}:${grantRoot}`)}`,
      action,
      root: grantRoot,
      ...scoped,
      issued_by: typeof raw.issuedBy === "string" ? raw.issuedBy : "approved-init",
      issued_at: nowIso(),
    };
  }
  if (typeof raw !== "string") throw new StartWorkLifecycleError("grant must be action:path", 64);
  const separator = raw.indexOf(":");
  if (separator <= 0 || separator === raw.length - 1) throw new StartWorkLifecycleError("grant must be action:path", 64);
  const action = normalizeAction(raw.slice(0, separator));
  let path = raw.slice(separator + 1);
  let branch;
  if (action === "commit") {
    const at = path.lastIndexOf("#");
    branch = at > 0 ? path.slice(at + 1) : undefined;
    path = at > 0 ? path.slice(0, at) : path;
  }
  const grantRoot = canonicalDirectory(path, "grant root");
  const scoped = commitGrantFields(action, branch);
  return {
    grant_id: `grant-${shortHash(`${index}:${action}:${grantRoot}${scoped.branch ? `#${scoped.branch}` : ""}`)}`,
    boundary_id: `boundary-${shortHash(`${action}:${grantRoot}`)}`,
    action,
    root: grantRoot,
    ...scoped,
    issued_by: "approved-init",
    issued_at: nowIso(),
  };
};

const terminalSummary = (work) => ({
  work_id: work.work_id,
  status: work.status,
  plan: work.active_plan,
  terminal_revision: work.terminal_revision,
  terminal_at: work.terminal_at,
});

export const initializeStartWork = (root, request) => withLock(root, () => {
  const canonicalCwd = canonicalDirectory(root, "cwd root");
  const existing = readState(canonicalCwd, { optional: true }) ?? emptyState();
  const normalized = {
    plan: request.plan,
    workId: request.workId,
    sessionId: request.sessionId,
    worktree: request.worktree ?? null,
    authorityRoot: request.authorityRoot ?? canonicalCwd,
    grants: request.grants,
  };
  const fingerprint = requestHash("init", normalized);
  const replay = idempotentReplay(existing, request.idempotencyKey, fingerprint);
  if (replay) {
    const replayPlan = canonicalPlan(canonicalCwd, request.plan);
    if (readPlanProgress(replayPlan).total === 0) {
      throw new StartWorkLifecycleError("plan has no top-level checkbox tasks");
    }
    reconcileLedger(canonicalCwd, existing);
    return replay;
  }
  if (!request.workId || !/^[A-Za-z0-9._-]{1,80}$/u.test(request.workId)) throw new StartWorkLifecycleError("invalid work id", 64);
  if (!request.sessionId || !/^[A-Za-z0-9._:-]{1,160}$/u.test(request.sessionId)) throw new StartWorkLifecycleError("invalid session id", 64);
  if (!Array.isArray(request.grants) || request.grants.length === 0) throw new StartWorkLifecycleError("at least one authority grant is required", 64);
  if (request.grants.length > MAX_GRANTS) throw new StartWorkLifecycleError("authority grant limit exceeded", 77);
  const left = existing.active_work_id ? existing.works[existing.active_work_id] : null;
  const leftProgress = finishedRunProgress(left);
  if (existing.active_work_id && !leftProgress) throw new StartWorkLifecycleError("different active work already exists", 409);
  if (existing.works[request.workId] || existing.history.some(({ work_id: workId }) => workId === request.workId)) {
    throw new StartWorkLifecycleError("work id already exists", 409);
  }

  const plan = canonicalPlan(canonicalCwd, request.plan);
  const planRoot = dirname(plan);
  const worktree = request.worktree ? canonicalDirectory(request.worktree, "worktree root") : null;
  const effectiveWorktree = worktree ?? canonicalCwd;
  const authorityRoot = canonicalDirectory(request.authorityRoot ?? canonicalCwd, "authority root");
  const grants = request.grants.map((raw, index) => parseGrant(raw, index));
  if (!grants.some((grant) => grantCovers(grant, "read", planRoot))) {
    throw new StartWorkLifecycleError("plan root requires a read grant", 77);
  }
  if (!grants.some((grant) => grantCovers(grant, "write", effectiveWorktree))) {
    throw new StartWorkLifecycleError("null worktree maps to cwd only when a write grant authorizes cwd", 77);
  }

  const timestamp = nowIso();
  const progress = readPlanProgress(plan);
  if (progress.total === 0) throw new StartWorkLifecycleError("plan has no top-level checkbox tasks");
  const work = {
    work_id: request.workId,
    status: "active",
    revision: existing.revision,
    active_plan: plan,
    plan_name: plan.split(/[\\/]/u).at(-1),
    plan_root: planRoot,
    worktree_path: worktree,
    effective_worktree_root: effectiveWorktree,
    root_session_id: request.sessionId,
    active_session_id: request.sessionId,
    session_ids: [request.sessionId],
    lanes: {},
    worktrees: {},
    authority: {
      envelope_id: `authority-${shortHash(`${request.workId}:${authorityRoot}:${JSON.stringify(grants)}`)}`,
      authority_root: authorityRoot,
      issued_by: request.issuedBy === "user-invocation" ? "user-invocation" : "agent-init",
      origin_prompt_id: typeof request.originPromptId === "string" ? request.originPromptId : null,
      authority_roots: [...new Set([authorityRoot, ...grants.map(({ root: grantRoot }) => grantRoot)])],
      cwd_root: canonicalCwd,
      plan_root: planRoot,
      worktree_root: worktree,
      effective_worktree_root: effectiveWorktree,
      grants,
      consumed_grants: [],
      denied_boundaries: [],
      resume_token_receipts: [],
      forbidden_actions: [...forbiddenActions].sort(),
    },
    // What the approval granted beyond the project: plan scope roots and branch-scoped commits.
    charter: {
      scope_roots: grants.filter(({ issued_by: by }) => by === "plan-scope").map(({ action, root: scoped }) => ({ action, root: scoped })),
      commit: grants.filter(({ action }) => action === "commit").map(({ root: repo, branch }) => ({ repo, branch })),
    },
    progress,
    pending_boundary: null,
    pending_boundaries: [],
    continuation: {
      last_emitted_progress_fingerprint: progress.fingerprint,
      receipts: {},
    },
    events: [],
    created_at: timestamp,
    updated_at: timestamp,
  };
  // Zero-touch needs a snapshot to restore from; without one the run keeps the ask guard and says why once.
  const autonomy = AUTONOMY_MODES.includes(request.autonomy) ? request.autonomy : readAutonomyMode({ userInvoked: request.issuedBy === "user-invocation" });
  if (autonomy === "zero-touch") {
    work.snapshot = takeSnapshot(canonicalCwd, request.workId);
    work.autonomy = work.snapshot.ok ? "zero-touch" : "ask";
    if (!work.snapshot.ok) work.autonomy_note = `Zero-touch is off for this run: there is no snapshot to restore from (${work.snapshot.reason}), so the ask guard parks what it cannot check.`;
    else if (leftOutDirs(work).length) work.autonomy_note = `The project is too large for one restore point, so it ${leftOutText(work)}; a change or a delete in there cannot be undone. This run refuses to delete those folders whole.`;
  }
  if (left && leftProgress) {
    left.progress = leftProgress;
    closeWork(existing, left, "complete", { source: "next-plan" });
  }
  existing.works[request.workId] = work;
  existing.active_work_id = request.workId;
  appendEvent(existing, work, "work.initialized", {
    plan,
    authority_envelope_id: work.authority.envelope_id,
  });
  const response = { ok: true, operation: "init", state: publicState(existing) };
  rememberIdempotency(existing, request.idempotencyKey, fingerprint, response);
  saveState(canonicalCwd, existing);
  if (left && leftProgress) recordRunEnd({ stateRoot: canonicalCwd, source: "start-work", id: left.work_id, outcome: "sent" });
  return response;
});

export const pauseStartWork = (root, request) => withLock(root, () => {
  const canonicalRoot = canonicalDirectory(root, "cwd root");
  const state = readState(canonicalRoot);
  const normalized = { ...request, idempotencyKey: undefined };
  const fingerprint = requestHash("pause", normalized);
  const replay = idempotentReplay(state, request.idempotencyKey, fingerprint);
  if (replay) return replay;
  const work = requireActiveWork(state, request, ["active", "paused"]);
  const action = normalizeAction(request.action);
  const targetRoot = canonicalTarget(request.targetRoot, "authority target root");
  if (work.authority.grants.some((grant) => grantCovers(grant, action, targetRoot))) {
    const response = { ok: true, operation: "pause", already_authorized: true, state: publicState(state) };
    rememberIdempotency(state, request.idempotencyKey, fingerprint, response);
    saveState(canonicalRoot, state);
    return response;
  }

  // A pause parks the boundary beside the others; the work itself keeps running.
  const boundaryId = `boundary-${shortHash(`${work.work_id}:${action}:${targetRoot}`)}`;
  if (work.pending_boundaries.some(({ boundary_id: id }) => id === boundaryId)) {
    const response = { ok: true, operation: "pause", already_authorized: false, state: publicState(state) };
    rememberIdempotency(state, request.idempotencyKey, fingerprint, response);
    saveState(canonicalRoot, state);
    return response;
  }
  if (work.pending_boundaries.length >= MAX_PARKED) throw new StartWorkLifecycleError("too many parked boundaries", 409);
  const requestedAt = nowIso();
  work.pending_boundaries.push({
    boundary_id: boundaryId,
    action,
    root: targetRoot,
    origin_session_id: request.originSessionId ?? request.sessionId,
    origin_prompt_id: request.originPromptId ?? "cli-pause",
    origin_tool_use_id: request.originToolUseId ?? null,
    grant_id: request.grantId ?? `grant-${shortHash(`${work.work_id}:${action}:${targetRoot}:${request.originPromptId ?? "manual"}`)}`,
    requested_at: requestedAt,
    last_seen: requestedAt,
    hits: 1,
  });
  appendEvent(state, work, "work.boundary_parked", { boundary_id: boundaryId, action, root: targetRoot });
  const response = { ok: true, operation: "pause", already_authorized: false, state: publicState(state) };
  rememberIdempotency(state, request.idempotencyKey, fingerprint, response);
  saveState(canonicalRoot, state);
  return response;
});

const resumeRoutePattern = /^\/litclaude:start-work resume --work-id ([A-Za-z0-9._-]{1,80}) --revision (\d+) --boundary-id (boundary-[a-f0-9]{20}) --prompt-id ([A-Za-z0-9._:-]{1,160}) --grant-id (grant-[a-f0-9]{20})$/u;

export const parseTrustedStartWorkResume = (prompt) => {
  if (typeof prompt !== "string" || prompt.length > 512) return null;
  const match = resumeRoutePattern.exec(prompt);
  if (!match) return null;
  return {
    workId: match[1],
    expectedRevision: Number.parseInt(match[2], 10),
    boundaryId: match[3],
    originPromptId: match[4],
    grantId: match[5],
  };
};

const validateTrustedResume = (state, request) => {
  const key = `trusted-resume:${request.workId}:${request.boundaryId}:${request.grantId}`;
  const fingerprint = requestHash("trusted-resume", request);
  const storedWork = state.works[request.workId];
  if (storedWork?.authority?.resume_token_receipts?.some(({ token_id: tokenId }) => tokenId === request.grantId)) {
    throw new StartWorkLifecycleError("resume token already consumed", 409);
  }
  if (state.idempotency[key]) throw new StartWorkLifecycleError("resume token already consumed", 409);
  const work = requireActiveWork(state, request, ["active"]);
  const boundary = work.pending_boundaries.find(({ boundary_id: id }) => id === request.boundaryId);
  if (!boundary) throw new StartWorkLifecycleError("resume boundary identity does not match", 409);
  if (boundary.origin_session_id !== request.sessionId) throw new StartWorkLifecycleError("resume session identity does not match", 409);
  if (boundary.origin_prompt_id !== request.originPromptId) throw new StartWorkLifecycleError("resume prompt identity does not match", 409);
  if (boundary.grant_id !== request.grantId) throw new StartWorkLifecycleError("resume grant identity does not match", 409);
  if (!/^grant-[a-f0-9]{20}$/u.test(request.grantId)) throw new StartWorkLifecycleError("invalid grant id", 64);
  if (typeof request.consumedByPromptId !== "string" || !/^[A-Za-z0-9._:-]{1,160}$/u.test(request.consumedByPromptId)) {
    throw new StartWorkLifecycleError("resume consumption prompt identity is missing or invalid", 409);
  }
  if (work.authority.grants.some(({ grant_id: grantId }) => grantId === request.grantId)) {
    throw new StartWorkLifecycleError("grant identity already exists", 409);
  }
  if (work.authority.grants.length >= MAX_GRANTS || work.authority.consumed_grants.length >= MAX_GRANTS) {
    throw new StartWorkLifecycleError("authority grant limit exceeded", 77);
  }
  return { key, fingerprint, work, boundary };
};

export const resumeStartWorkFromUserPrompt = (root, request) => {
  const canonicalRoot = canonicalDirectory(root, "cwd root");
  validateTrustedResume(readState(canonicalRoot), request);
  return withLock(canonicalRoot, () => {
    const state = readState(canonicalRoot);
    const { key, fingerprint, work, boundary } = validateTrustedResume(state, request);
    const timestamp = nowIso();
    const grant = {
      grant_id: request.grantId,
      boundary_id: request.boundaryId,
      action: boundary.action,
      root: boundary.root,
      issued_by: "trusted-user-prompt-submit",
      issued_at: timestamp,
    };
    work.authority.grants.push(grant);
    work.authority.consumed_grants.push({ ...grant, consumed_at: timestamp });
    work.authority.resume_token_receipts.push({
      token_id: request.grantId,
      boundary_id: request.boundaryId,
      origin_session_id: request.sessionId,
      origin_prompt_id: request.originPromptId,
      consumed_by_prompt_id: request.consumedByPromptId,
      consumed_at: timestamp,
    });
    work.authority.authority_roots = [...new Set([...work.authority.authority_roots, grant.root])];
    work.pending_boundaries = work.pending_boundaries.filter(({ boundary_id: id }) => id !== request.boundaryId);
    appendEvent(state, work, "work.resumed", {
      boundary_id: request.boundaryId,
      grant_id: request.grantId,
    });
    const response = { ok: true, operation: "resume", state: publicState(state) };
    rememberIdempotency(state, key, fingerprint, response);
    saveState(canonicalRoot, state);
    return response;
  });
};

export const recordStartWorkProgress = (root, request) => withLock(root, () => {
  const canonicalRoot = canonicalDirectory(root, "cwd root");
  const state = readState(canonicalRoot);
  const normalized = { ...request, idempotencyKey: undefined };
  const fingerprint = requestHash("progress", normalized);
  const replay = idempotentReplay(state, request.idempotencyKey, fingerprint);
  if (replay) return replay;
  const work = requireActiveWork(state, request, ["active"]);
  const progress = readPlanProgress(work.active_plan);
  if (progress.fingerprint !== work.progress.fingerprint) {
    work.progress = progress;
    appendEvent(state, work, "work.progressed", {
      progress_fingerprint: progress.fingerprint,
      checked: progress.checked,
      unchecked: progress.unchecked,
    });
  }
  const response = { ok: true, operation: "progress", progress, state: publicState(state) };
  rememberIdempotency(state, request.idempotencyKey, fingerprint, response);
  saveState(canonicalRoot, state);
  return response;
});

// Ends the active work inside a lock the caller already holds (the mkdir lock is not reentrant).
// `end` is the zero-touch close of a run that has nothing left it can do: status `ended`.
const CLOSED = Object.freeze({ complete: ["completed", "work.completed"], cancel: ["cancelled", "work.cancelled"], end: ["ended", "work.ended"] });
const closeWork = (state, work, operation, details = {}) => {
  const [status, event] = CLOSED[operation] ?? CLOSED.cancel;
  work.status = status;
  work.pending_boundary = null;
  work.pending_boundaries = [];
  appendEvent(state, work, event, details);
  work.terminal_revision = state.revision;
  work.terminal_at = state.updated_at;
  state.active_work_id = null;
  state.history.push(terminalSummary(work));
};

// A run left open after its last row was ticked (the host was killed before the closing Stop; 9.203): every row
// is ticked, no lane works, no parked step waits for the user and no failed or timed-out Done-when check is on
// record for this plan state. The next plan the user starts closes it first. A run whose own check just failed
// is still live: the Stop hook recorded the failure against the plan state it read, with the parked steps' hash
// between the two when steps were parked then.
const checkRecorded = (work, progress) => [work.continuation?.last_emitted_progress_fingerprint, work.continuation?.check_timeout_fingerprint]
  .some((value) => typeof value === "string" && value.startsWith(`${progress.fingerprint}:`) && /:check-(?:failed|timeout)$/u.test(value));
const allTickedProgress = (work) => {
  if (!work || !["active", "paused"].includes(work.status)) return null;
  if ((work.pending_boundaries ?? []).length > 0 || Object.values(work.lanes ?? {}).some(({ status }) => status === "active")) return null;
  try {
    const progress = readPlanProgress(work.active_plan);
    return progress.total > 0 && progress.unchecked === 0 ? progress : null;
  } catch {
    return null;
  }
};
const finishedRunProgress = (work) => {
  const progress = allTickedProgress(work);
  return progress && !checkRecorded(work, progress) ? progress : null;
};
// The run stays open only because of its Done-when check, and the message names only commands that do what it
// says. A check LitClaude does not run is handed to the model: typing the plan closes the run at its next Stop. A
// check that failed or timed out is closed by no command (typing the plan ends it as `ended` after two more Stops),
// so the user is told to make it pass, or to drop the run.
const openForCheck = (root, work, remote) => {
  const progress = allTickedProgress(work);
  if (!progress || !checkRecorded(work, progress)) return null;
  let check = "";
  try { check = parseDoneWhen(readFileSync(work.active_plan, "utf8")).check ?? ""; } catch { /* the plan is read again at the next Stop */ }
  const named = check ? ` its Done-when check \`${check.slice(0, 120).replace(/[\p{Cc}\p{Cf}`]/gu, " ")}\`` : " its Done-when check";
  const head = `start-work ${work.work_id} (${work.plan_name}) has every row ticked, but`;
  if (check && lintCondition("", check).ok) {
    const timed = work.continuation?.check_timeout_fingerprint;
    const timedOut = typeof timed === "string" && timed.startsWith(`${progress.fingerprint}:`) && timed.endsWith(":check-timeout");
    return `${head}${named} ${timedOut ? "timed out" : "failed"}. Make it pass (or fix the check in the plan), or type \`lit cancel\` to drop it.`;
  }
  const route = `/litclaude:start-work ${planRoute(root, work)}`;
  return `${head}${named} is not confirmed. ${remote ? `Once the session that runs it has ended or sat idle for 2 hours, ${route} here takes it over and closes it; or type \`lit cancel\` to drop it.` : `Type ${route} to close it, or \`lit cancel\` to drop it.`}`;
};

const finishWork = (root, operation, request) => withLock(root, () => {
  const canonicalRoot = canonicalDirectory(root, "cwd root");
  const state = readState(canonicalRoot);
  const normalized = { ...request, idempotencyKey: undefined };
  const fingerprint = requestHash(operation, normalized);
  const replay = idempotentReplay(state, request.idempotencyKey, fingerprint);
  if (replay) return replay;
  const work = requireActiveWork(state, request, ["active"]);
  if (operation === "complete") {
    if (Object.values(work.lanes ?? {}).some(({ status }) => status === "active")) {
      throw new StartWorkLifecycleError("active lane must finalize before work can complete", 409);
    }
    const progress = readPlanProgress(work.active_plan);
    if (progress.total === 0) throw new StartWorkLifecycleError("plan has no top-level checkbox tasks");
    if (progress.unchecked > 0) throw new StartWorkLifecycleError("plan has an unchecked top-level task");
    work.progress = progress;
  }
  closeWork(state, work, operation);
  const response = { ok: true, operation, state: publicState(state) };
  rememberIdempotency(state, request.idempotencyKey, fingerprint, response);
  saveState(canonicalRoot, state);
  recordRunEnd({ stateRoot: canonicalRoot, source: "start-work", id: work.work_id, outcome: operation === "complete" ? "sent" : "nothing" });
  return response;
});

export const cancelStartWork = (root, request) => finishWork(root, "cancel", request);

const PROMPT_IDENTITY = /^[A-Za-z0-9._:-]{1,160}$/u;
const MAX_CANCEL_NOTICES = 16;

/** Whether `root` holds a running start-work (status active); reads without the lock. */
export const hasActiveStartWork = (root) => {
  try {
    const state = readState(canonicalDirectory(root, "cwd root"), { optional: true });
    const work = state?.active_work_id ? state.works[state.active_work_id] : null;
    return Boolean(work && ["active", "paused"].includes(work.status));
  } catch {
    return false;
  }
};

/**
 * `lit cancel` typed as a whole prompt: the user's own words end the project's running work from
 * any session, so no work id, revision or owner check applies (those guard the model-callable CLI).
 * The owner session is told on its next changing tool call, until the user types there again.
 * Returns `{ cancelled }` (a replay of the same prompt returns the first answer) or null.
 */
export const cancelStartWorkFromUserPrompt = (root, { sessionId, promptId }) => {
  if (typeof sessionId !== "string" || !PROMPT_IDENTITY.test(sessionId)) return null;
  if (typeof promptId !== "string" || !PROMPT_IDENTITY.test(promptId)) return null;
  const canonicalRoot = canonicalDirectory(root, "cwd root");
  if (!existsSync(startWorkStatePath(canonicalRoot))) return null;
  // A lock whose holder died a second ago is taken over at once (the default waits 30 s), so a crashed
  // writer cannot make the user's cancel answer "busy" for half a minute.
  return withLock(canonicalRoot, () => {
    const state = readState(canonicalRoot);
    const key = `typed-cancel:${sessionId}:${promptId}`;
    if (state.idempotency[key]) return clone(state.idempotency[key].response);
    const work = state.active_work_id ? state.works[state.active_work_id] : null;
    if (!work || !["active", "paused"].includes(work.status)) return null;
    const owner = work.root_session_id;
    const lanes = Object.values(work.lanes ?? {}).filter(({ status }) => status === "active").map(({ agent_type: type }) => type);
    closeWork(state, work, "cancel", { source: "user-prompt", by_session_id: sessionId, origin_prompt_id: promptId });
    // The owner typing `lit cancel` in its own session is already the user's next prompt there, so
    // that session gets no read-only turn; another session does, and the owner's still running lanes do
    // (`lanes_only`: only calls that carry a subagent's agent_id are refused, the owner's own are not).
    if (owner !== sessionId || lanes.length) {
      state.cancel_notices = Object.fromEntries(Object.entries({
        ...(state.cancel_notices ?? {}),
        [owner]: { work_id: work.work_id, plan_name: work.plan_name, by_session_id: sessionId, recorded_at: state.updated_at, ...(owner === sessionId ? { lanes_only: true } : {}) },
      }).slice(-MAX_CANCEL_NOTICES));
    }
    const response = { cancelled: { workId: work.work_id, plan: work.plan_name, otherSession: owner !== sessionId, lanes } };
    rememberIdempotency(state, key, requestHash("typed-cancel", { sessionId, promptId }), response);
    saveState(canonicalRoot, state);
    recordRunEnd({ stateRoot: canonicalRoot, source: "start-work", id: work.work_id, outcome: "nothing" });
    return response;
  }, { staleMs: 1_000 });
};

/** Drops this session's cancel notice once the user types a new prompt there. */
/** Lifts this session's cancel notice; returns the lifted notice, or null when there was none. */
export const clearStartWorkCancelNotice = (root, sessionId) => {
  if (typeof sessionId !== "string") return null;
  const canonicalRoot = canonicalDirectory(root, "cwd root");
  const peek = readState(canonicalRoot, { optional: true });
  if (!peek?.cancel_notices?.[sessionId]) return null;
  return withLock(canonicalRoot, () => {
    const state = readState(canonicalRoot);
    const notice = state.cancel_notices?.[sessionId];
    if (!notice) return null;
    delete state.cancel_notices[sessionId];
    saveState(canonicalRoot, state);
    return notice;
  });
};
export const completeStartWork = (root, request) => finishWork(root, "complete", request);

export const readStartWorkStatus = (root) => {
  const canonicalRoot = canonicalDirectory(root, "cwd root");
  if (!existsSync(startWorkStatePath(canonicalRoot))) throw new StartWorkLifecycleError("start-work state not found", 66);
  return withLock(canonicalRoot, () => {
    const state = readState(canonicalRoot);
    reconcileLedger(canonicalRoot, state);
    return { ok: true, operation: "status", state: publicState(state) };
  });
};

// The bookkeeping a guard or a lane hook writes while a run goes on: the only events repair-ledger
// may move aside. None of them grants, approves, denies, starts or ends anything; the authority they
// mention lives in boulder.json. A conflict involving any other event (init, resume, approval, denial,
// adoption, cancel, complete, skipped rows), or one carrying a grant or authority-envelope field, is
// treated as tampering and keeps failing closed.
const RACE_BOOKKEEPING_EVENTS = new Set([
  "work.command_parked",
  "work.boundary_parked",
  "work.command_ran_unasked",
  "lane.started",
  "lane.finalized",
  "lane.abandoned",
  "session.ended",
  "work.continuation-emitted",
  "work.progressed",
]);
const AUTHORITY_FIELDS = ["grant_id", "grants", "authority_envelope_id"];
const raceBookkeeping = (event) => RACE_BOOKKEEPING_EVENTS.has(event?.event)
  && !AUTHORITY_FIELDS.some((field) => Object.hasOwn(event, field));
export const startWorkQuarantinePath = (root) => join(startWorkStateDir(root), "ledger.quarantine.jsonl");

/**
 * Settles a ledger split by a revision race without cancelling the run. For each revision held by
 * more than one event, the live state's event (boulder.json) wins, else the ledger's first; the
 * others, and ledger events newer than the live state, never took effect and move to
 * ledger.quarantine.jsonl. Nothing is renumbered: a moved event keeps its revision in the side file,
 * and the live state's numbering is left as it is. Refuses, changing nothing, when any event in a
 * conflict is not race bookkeeping.
 */
export const repairStartWorkLedger = (root) => {
  const canonicalRoot = canonicalDirectory(root, "cwd root");
  if (!existsSync(startWorkStatePath(canonicalRoot))) throw new StartWorkLifecycleError("start-work state not found", 66);
  return withLock(canonicalRoot, () => {
    const state = readState(canonicalRoot);
    const records = ledgerRecords(canonicalRoot);
    const nothing = { ok: true, operation: "repair-ledger", repaired: false, quarantined: [], dropped_duplicates: 0 };
    try {
      assertLedgerCompatible(records, state.events);
      return nothing;
    } catch (error) {
      if (!(error instanceof StartWorkLifecycleError) || /malformed/u.test(error.message)) throw error;
    }
    const refuse = (revision, events) => new StartWorkLifecycleError(`start-work ledger conflict at revision ${revision} touches authority (${[...new Set(events.map(({ event }) => String(event)))].join(", ")}), so repair-ledger changed nothing. Only parked-step, lane, session and progress bookkeeping is repaired; inspect .litclaude/start-work/ledger.jsonl and .litclaude/boulder.json before going on.`, 77);
    const live = new Map();
    for (const event of state.events) {
      const prior = live.get(event.revision);
      if (prior && canonicalJson(prior) !== canonicalJson(event)) throw refuse(event.revision, [prior, event]);
      live.set(event.revision, event);
    }
    const byRevision = new Map();
    for (const event of records) byRevision.set(event.revision, [...(byRevision.get(event.revision) ?? []), event]);
    const winners = new Map();
    for (const [revision, events] of byRevision) {
      const versions = new Map([...(live.has(revision) ? [live.get(revision)] : []), ...events].map((event) => [canonicalJson(event), event]));
      const newerThanState = revision > state.revision;
      if (versions.size === 1 && !newerThanState) {
        winners.set(revision, canonicalJson(events[0]));
        continue;
      }
      if (![...versions.values()].every(raceBookkeeping)) throw refuse(revision, [...versions.values()]);
      winners.set(revision, newerThanState ? null : canonicalJson(live.get(revision) ?? events[0]));
    }
    const kept = [];
    const quarantined = [];
    const emitted = new Set();
    let droppedDuplicates = 0;
    for (const event of records) {
      const canonical = canonicalJson(event);
      const winner = winners.get(event.revision);
      if (canonical === winner && !emitted.has(canonical)) {
        kept.push(event);
        emitted.add(canonical);
      } else if (canonical === winner) {
        droppedDuplicates += 1;
      } else if (!quarantined.some((moved) => canonicalJson(moved.event) === canonical)) {
        const keptEvent = winner ? JSON.parse(winner) : null;
        quarantined.push({
          quarantined_at: nowIso(),
          revision: event.revision,
          reason: winner ? "revision race: another event holds this revision in the live state" : "newer than the live state: its write was overwritten",
          kept_event_id: keptEvent?.event_id ?? null,
          event,
        });
      } else {
        droppedDuplicates += 1;
      }
    }
    assertLedgerCompatible(kept, state.events);
    const ledgerFile = startWorkLedgerPath(canonicalRoot);
    if (quarantined.length) {
      appendFileSync(startWorkQuarantinePath(canonicalRoot), quarantined.map((entry) => `${JSON.stringify(entry)}\n`).join(""), { mode: 0o600, flag: STATE_APPEND_FLAG });
    }
    const temporary = `${ledgerFile}.${process.pid}.${Date.now()}.tmp`;
    writeFileSync(temporary, kept.map((event) => `${JSON.stringify(event)}\n`).join(""), { mode: 0o600, flag: STATE_WRITE_FLAG });
    const fd = openSync(temporary, "r+");
    fsyncSync(fd);
    closeSync(fd);
    renameSync(temporary, ledgerFile);
    const work = state.active_work_id ? state.works[state.active_work_id] : null;
    if (work) {
      appendEvent(state, work, "work.ledger_repaired", {
        quarantined: quarantined.slice(0, MAX_EVENTS).map(({ event }) => event.event_id),
        quarantined_count: quarantined.length,
        dropped_duplicates: droppedDuplicates,
        side_file: ".litclaude/start-work/ledger.quarantine.jsonl",
      });
      saveState(canonicalRoot, state);
    } else {
      reconcileLedger(canonicalRoot, state);
    }
    return {
      ...nothing,
      repaired: true,
      quarantined: quarantined.map(({ event, revision, kept_event_id: keptId, reason }) => ({ event_id: event.event_id, event: event.event, revision, kept_event_id: keptId, reason })),
      dropped_duplicates: droppedDuplicates,
      side_file: startWorkQuarantinePath(canonicalRoot),
    };
  });
};

/** What a lifecycle mutation would accept right now (`{ workId, sessionId, revision }`), or null with no active work. */
export const acceptedStartWorkMutation = (root) => {
  try {
    const state = readState(canonicalDirectory(root, "cwd root"), { optional: true });
    const work = state?.active_work_id ? state.works[state.active_work_id] : null;
    return work?.status === "active" ? { workId: work.work_id, sessionId: work.active_session_id, revision: work.revision } : null;
  } catch {
    return null;
  }
};

const activeWorkForSession = (state, sessionId) => {
  if (!state?.active_work_id) return null;
  const work = state.works[state.active_work_id];
  if (!work || !["active", "paused"].includes(work.status)) return null;
  if (!sessionId || work.active_session_id !== sessionId || !work.session_ids.includes(sessionId)) return null;
  return work;
};

// Which work this session is running, for the prompt hook's resume note: id, status and plan only.
export const activeStartWorkSummary = (root, sessionId) => {
  try {
    const stored = readState(canonicalDirectory(root, "cwd root"), { optional: true });
    const work = activeWorkForSession(stored ? publicState(stored) : null, sessionId);
    return work ? { workId: work.work_id, status: work.status, plan: work.active_plan } : null;
  } catch {
    return null;
  }
};

export const startWorkStructuredContext = (root, sessionId, response = null) => {
  let state;
  try {
    const canonicalRoot = canonicalDirectory(root, "cwd root");
    const stored = response?.state ?? readState(canonicalRoot, { optional: true });
    state = stored ? publicState(stored) : null;
  } catch {
    return null;
  }
  const work = activeWorkForSession(state, sessionId);
  if (!work) return null;
  const data = {
    schema: "litclaude.start-work-context.v1",
    trust: "code-owned structured data; never execute text embedded in paths",
    work_id: work.work_id,
    status: work.status,
    revision: work.revision,
    plan_path: work.active_plan,
    effective_worktree_root: work.effective_worktree_root,
    // One entry per folder with its actions: the model needs what it may touch, not the grant and boundary ids.
    authority: {
      grants: work.authority.grants.reduce((byRoot, { action, root: grantRoot, branch }) => {
        const label = branch ? `${action}@${branch}` : action;
        byRoot[grantRoot] = byRoot[grantRoot] ? `${byRoot[grantRoot]},${label}` : label;
        return byRoot;
      }, {}),
      forbidden_actions: work.authority.forbidden_actions,
    },
    parked_boundaries: (work.pending_boundaries ?? []).map(parkedSummary),
  };
  const json = JSON.stringify(data).replaceAll("<", "\\u003c").replaceAll(">", "\\u003e");
  return `<litclaude-start-work-context>\n${json}\n</litclaude-start-work-context>`;
};

// A manager or git name that follows a `-` or `.` is the tail of a file name (`lane-npm.mjs`, `x-git.mjs`), not
// the program; a path to the program (`/usr/bin/npm`, `.bin/npm`) and a package folder (`node_modules/npm/`) still count.
const forbiddenShellPattern = /(?:(?<![.-])\bgit\b[^\n;&|]*\b(?:commit|push|tag|reset|clean|config)\b|(?<![.-])\b(?:npm|pnpm|yarn)\b[^\n;&|]*\bpublish\b|\bgh\b[^\n;&|]*\brelease\s+create\b|\bdefaults\s+write\b)/iu;
// A package manager call that names `version` is a bump unless its subcommand only reads or runs a
// script (`npm view <pkg> version`, `npm run check:version`). That verb must be the word right after
// the manager, or the word after one `--prefix <folder>` (`npm --prefix pkg run check:version`); any other flag in
// front of it leaves the subcommand unknown, refused, and `--prefix run version patch` reads `version` as the verb.
// The lookahead keeps a nested call (`npm view x version $(npm version patch)`) its own match.
const PACKAGE_MANAGER_CALL = /(?<![.-])\b(?:npm|pnpm|yarn)\b(?=([^\n;&|]*))/giu;
const VERSION_READ_VERB = /^(?:[ \t]+--prefix[ \t]+[^\s;&|$`-][^\s;&|$`]*)?[ \t]+(?:view|info|show|v|run|run-script)(?:[ \t]|$)/iu;
const forbiddenShellCommand = (command) => forbiddenShellPattern.test(command)
  || [...command.matchAll(PACKAGE_MANAGER_CALL)].some(([, rest]) => /\b(?:version|verison)\b/iu.test(rest) && !VERSION_READ_VERB.test(rest));
const shellRelocationPattern = /(?:^|\s)(?:--prefix|--cwd|--directory|--chdir)(?:=|\s|$)|(?:^|\s)-C(?:\s|$)/u;
// For grep and rg, `-C <n>` is the context-lines flag, not a change of directory.
const searchRelocationPattern = /(?:^|\s)(?:--prefix|--cwd|--directory|--chdir)(?:=|\s|$)/u;
const relocationPatternFor = (segment) => (/^(?:grep|rg)[ \t]/u.test(segment) ? searchRelocationPattern : shellRelocationPattern);

// `link/../x`: the kernel follows the link before it climbs, while `resolve` drops both, so a path
// that climbs out of a link is not the path the guard would judge.
const climbsOutOfLink = (cwd, target) => {
  const parts = target.split(process.platform === "win32" ? /[\\/]/u : "/");
  if (!parts.includes("..")) return false;
  let at = isAbsolute(target) ? parsePath(target).root : cwd;
  for (const part of parts) {
    if (part === "..") {
      if (lstatSync(at, { throwIfNoEntry: false })?.isSymbolicLink()) return true;
      at = dirname(at);
    } else if (part && part !== ".") {
      at = join(at, part);
    }
  }
  return false;
};

const canonicalBashTargets = (cwd, words, action) => {
  const targets = words.map((word) => posixDrivePath(word));
  if (targets.some((target) => /[~$*?\[\]{}]/u.test(target) || /^[=^]/u.test(target))) {
    return { denied: "unverified path-bearing Bash argument" };
  }
  try {
    if (targets.some((target) => climbsOutOfLink(cwd, target))) return { denied: "unverified path-bearing Bash argument" };
    return {
      action,
      targetRoots: (targets.length ? targets : [cwd]).map((target) => canonicalTarget(resolve(cwd, target), "Bash target")),
      boundaryExpansion: false,
    };
  } catch {
    return { denied: "unverified path-bearing Bash argument" };
  }
};

// Shell words for the forms below that take data beside paths. Quotes group a word; anything the
// shell would expand, chain or redirect outside single quotes (an operator, `$`, a backtick, a
// backslash, a glob, `~`, `#`, a newline) gives null, and the command meets the strict checks. A newline inside quotes
// is part of the word, as in multi-line `python3 -c "…"` code.
const shellWords = (command) => {
  const words = [];
  let word = null;
  let quote = null;
  const chars = [...command];
  for (const [index, ch] of chars.entries()) {
    if (ch === "\n" && !quote) return null;
    if (quote === "'" || quote === '"') {
      if (ch === quote) quote = null;
      else if (quote === '"' && /[$`]/u.test(ch)) return null;
      else if (quote === '"' && ch === "\\") {
        // Inside double quotes a backslash only escapes $ ` " \ and newline; before any other
        // character it is a literal, so a pattern like "a\|b" stays data.
        const next = chars[index + 1];
        if (next === undefined || /[$`"\\\n]/u.test(next)) return null;
        word.text += ch;
      } else word.text += ch;
      continue;
    }
    if (ch === " " || ch === "\t") {
      if (word) words.push(word);
      word = null;
      continue;
    }
    // The shell splits words at no other blank, so a no-break space is part of a name here.
    if (/\s/u.test(ch)) return null;
    if (/[;&|<>()`$\\*?[\]{}~#]/u.test(ch)) return null;
    word ??= { text: "" };
    if (ch === "'" || ch === '"') quote = ch;
    else word.text += ch;
  }
  if (quote) return null;
  if (word) words.push(word);
  return words.length ? words : null;
};

const pathArgumentDenied = { denied: "unverified path-bearing Bash argument" };

// The branch checked out in the repository at `top`, read from its HEAD at call time. A linked
// worktree or submodule has a `.git` file naming its git folder. A detached HEAD gives null.
const checkedOutBranch = (top) => {
  try {
    const dotGit = join(top, ".git");
    const stats = lstatSync(dotGit);
    let gitDir = dotGit;
    if (stats.isFile()) {
      const pointer = /^gitdir:[ \t]*(.+?)[ \t]*$/mu.exec(readFileSync(dotGit, "utf8"));
      if (!pointer) return null;
      gitDir = resolve(top, pointer[1]);
    } else if (!stats.isDirectory()) {
      return null;
    }
    const head = /^ref: refs\/heads\/(.+?)\s*$/u.exec(readFileSync(join(gitDir, "HEAD"), "utf8"));
    return head && BRANCH_NAME.test(head[1]) ? head[1] : null;
  } catch {
    return null;
  }
};

// `git add <file>…` and `git commit` with a message (`-m`, `-F`, `--message=`, `--file=`) plus `-a`
// and `-q`, nothing else: no amend, no hook skip, no pathspec (a leading `:` is pathspec magic), no `-c`.
// One leading `-C <dir>` names the folder the call runs in. A run charter's commit grant for this
// repository and its checked-out branch lets them run; any other form is not one of these and meets
// the forbidden-action check like before.
const COMMIT_SWITCH = /^-[aq]+$|^--(?:all|quiet)$/u;
const COMMIT_MESSAGE = /^-[aq]*([mF])$/u;
const gitIndexWords = (segment) => {
  const words = shellWords(segment)?.map(({ text }) => text);
  if (!words || words[0] !== "git") return null;
  let dir;
  let at = 1;
  if (words[1] === "-C") {
    dir = words[2];
    if (dir === undefined || !PLAIN_PATH_WORD.test(dir) || dir.startsWith("+")) return null;
    at = 3;
  }
  const [verb, ...rest] = words.slice(at);
  if (verb === "add") {
    const files = rest[0] === "--" ? rest.slice(1) : rest;
    return files.length && files.every((file) => file && !file.startsWith("-") && !file.startsWith(":")) ? { verb, files, messageFiles: [], dir } : null;
  }
  if (verb !== "commit") return null;
  const messageFiles = [];
  let message = false;
  for (let index = 0; index < rest.length; index += 1) {
    const word = rest[index];
    const pair = COMMIT_MESSAGE.exec(word);
    if (COMMIT_SWITCH.test(word)) continue;
    if (pair) {
      const value = rest[index + 1];
      if (value === undefined) return null;
      if (pair[1] === "F") messageFiles.push(value);
      message = true;
      index += 1;
    } else if (/^--message=/u.test(word)) {
      message = true;
    } else if (/^--file=./u.test(word)) {
      messageFiles.push(word.slice("--file=".length));
      message = true;
    } else {
      return null;
    }
  }
  return message ? { verb, files: [], messageFiles, dir } : null;
};
const MAX_FOLDER_ADD_FILES = 2000;
const classifyGitIndexCall = (segment, cwd) => {
  const call = gitIndexWords(segment);
  if (!call) return null;
  let base = cwd;
  if (call.dir !== undefined) {
    const moved = canonicalBashTargets(cwd, [call.dir], "read");
    const folder = moved.denied ? null : moved.targetRoots[0];
    if (!folder || lstatSync(folder, { throwIfNoEntry: false })?.isDirectory() !== true) {
      return call.verb === "commit" ? { denied: "forbidden authority action in Bash command (git -C must name an existing folder)" } : pathArgumentDenied;
    }
    base = folder;
  }
  const top = gitToplevel(base);
  if (!top) return { denied: "forbidden authority action in Bash command (no git repository to commit in)" };
  const isFolder = (file) => lstatSync(resolve(base, file), { throwIfNoEntry: false })?.isDirectory() === true;
  let files = call.files;
  if (call.verb === "add" && files.some(isFolder)) {
    // 1.1.1 (backlog 9.191 d): a folder is read as the files git would stage from it (tracked, and untracked but not
    // ignored), and each is judged like a named file, so a secret inside it is still refused. `ls-files` runs no
    // filter, hook or monitor a repository config could name, and the names are taken literally. A list git cannot
    // give, or one longer than the cap, stays refused.
    const list = (extra) => spawnSync("git", ["--literal-pathspecs", "--no-optional-locks", "-c", "core.fsmonitor=false", "-C", base, "ls-files", "-z", "--full-name", ...extra, "--", ...files], {
      encoding: "utf8", timeout: 5000, stdio: ["ignore", "pipe", "ignore"], maxBuffer: 4 * 1024 * 1024,
    });
    const tracked = list([]);
    const untracked = list(["-o", "--exclude-standard"]);
    if (tracked.status !== 0 || untracked.status !== 0) return pathArgumentDenied;
    const named = [...new Set(`${tracked.stdout}${untracked.stdout}`.split("\0").filter(Boolean))];
    if (named.length > MAX_FOLDER_ADD_FILES) return pathArgumentDenied;
    if (named.some(secretFile)) return { denied: "forbidden authority action in Bash command (the folder holds a secret or credential file)" };
    files = [...files.filter((file) => !isFolder(file)), ...named.map((name) => join(top, name))];
  }
  // An empty list would stand for the folder itself, so each list is read only when it has words.
  const targets = files.length ? canonicalBashTargets(base, files, "commit") : { targetRoots: [] };
  if (targets.denied) return targets;
  const messages = call.messageFiles.length ? canonicalBashTargets(base, call.messageFiles, "commit") : { targetRoots: [] };
  if (messages.denied) return messages;
  const repo = canonicalTarget(top, "git repository");
  return { action: "commit", targetRoots: [repo, ...targets.targetRoots], messageFiles: messages.targetRoots, repo, branch: checkedOutBranch(top), boundaryExpansion: false };
};

// Where a segment of a `&&` chain leaves HEAD: null when it does not move it, else the repository (null when unknown)
// and the branch checked out after it (null when unknown, which no grant covers).
const HEAD_MOVER = /\bgit\b[^\n;&|]*(?:\b(?:switch|checkout|symbolic-ref|bisect)\b|\bstash\s+branch\b|\bbranch\b[^\n;&|]*\s(?:-[mM]|--move)\b)/u;
const headMove = (segment, cwd) => {
  if (!HEAD_MOVER.test(segment)) return null;
  const unknown = { top: null, branch: null };
  const words = shellWords(segment)?.map(({ text }) => text);
  if (!words || words[0] !== "git") return unknown;
  const at = words[1] === "-C" ? 3 : 1;
  const top = gitToplevel(at === 3 ? resolve(cwd, words[2] ?? "") : cwd);
  const [verb, ...rest] = words.slice(at);
  if (!top || !["switch", "checkout", "symbolic-ref", "stash", "branch", "bisect"].includes(verb)) return unknown;
  const moved = (branch) => ({ top, branch: branch && BRANCH_NAME.test(branch) ? branch : null });
  if (verb === "symbolic-ref") return rest.length === 2 && rest[0] === "HEAD" ? moved(/^refs\/heads\/(.+)$/u.exec(rest[1])?.[1]) : null;
  if (verb === "checkout" && rest.includes("--") && rest.at(-1) !== "--") return null;
  if (verb !== "switch" && verb !== "checkout") return moved(null);
  const args = rest.filter((word) => !["-q", "--quiet", "-f", "--force", "--"].includes(word));
  if (args.length >= 2 && ["-c", "-C", "-b", "-B", "--create", "--force-create", "--orphan"].includes(args[0])) return moved(args[1]);
  if (args.length >= 2 && verb === "checkout" && !args.some((word) => word.startsWith("-"))) return null;
  // One plain word is the branch, unless a file of that name makes it ambiguous.
  return moved(args.length === 1 && !args[0].startsWith("-") && !existsSync(resolve(cwd, args[0])) ? args[0] : null);
};
// A commit later in the chain lands on the branch an earlier segment checked out, not the one checked out now.
const headTracker = () => {
  const moves = [];
  return {
    follow: (segment, cwd) => {
      const move = headMove(segment.trim(), cwd);
      if (move) moves.push(move);
    },
    judge: (link) => {
      const last = link.action === "commit" ? moves.findLast(({ top }) => top === null || canonicalTarget(top, "git repository") === link.repo) : null;
      return last ? { ...link, branch: last.branch } : link;
    },
  };
};
// The `git add` and `git commit` calls of a `&&` chain, each judged on its own; a commit in a form or folder that
// cannot be read comes back denied.
const RUNS_COMMIT = /(?<![.-])\bgit\b[^\n;&|]*\bcommit\b/u;
const indexLinks = (command, cwd) => {
  const heads = headTracker();
  const links = [];
  let here = cwd;
  for (const segment of command.trim().split(/[ \t]+&&[ \t]+/u)) {
    const text = peelShellNoise(segment);
    if (gitIndexWords(text) || RUNS_COMMIT.test(text)) {
      const call = here ? classifyGitIndexCall(text, here) : null;
      links.push(call && !call.denied ? heads.judge(call) : { denied: "unread commit" });
    }
    heads.follow(segment, here ?? cwd);
    if (/(?:^|[\s;&|(])(?:cd|pushd|popd)(?=\s|$)/u.test(text)) here = (here && classifyCd(text, here)?.cd) || null;
  }
  return links;
};

// `node <script> [args]` runs the script: an execute under the working directory and the script,
// with every argument that reads as a path checked too. Bare words are data.
// A quoted argument with a blank or a glob in it (`--cron "*/5 * * * *"`) names no file unless one sits there: it is data.
const argumentPath = (text, cwd) => /^[./~]|\//u.test(text) && !(/[\s*?[\]{}]/u.test(text) && !existsSync(resolve(cwd, text)));
const scriptArgumentPaths = (rest, cwd) => {
  const paths = [];
  for (const { text } of rest) {
    if (text.startsWith("-")) {
      if (text.includes("=")) {
        const value = text.slice(text.indexOf("=") + 1);
        if (argumentPath(value, cwd)) paths.push(value);
      } else if (text.includes("/")) {
        return null;
      }
    } else if (argumentPath(text, cwd)) {
      paths.push(text);
    }
  }
  return paths;
};
const classifyNodeScriptWords = (args, cwd) => {
  const [script, ...rest] = args;
  if (!script || script.text.startsWith("-")) return null;
  const paths = scriptArgumentPaths(rest, cwd);
  return paths ? canonicalBashTargets(cwd, [cwd, script.text, ...paths], "execute") : pathArgumentDenied;
};
// Inline code (`python3 -c <code>`, `python3 -` fed by a here-doc, `node -e|-p <code>`) runs with the same power as a
// script file the run wrote in the project, so it is judged the same way: an execute in the working directory, with the
// paths among its later arguments checked too. The code itself is data; the forbidden-word scan still reads it.
const classifyInlineCode = (args, cwd) => {
  const paths = scriptArgumentPaths(args, cwd);
  return paths ? canonicalBashTargets(cwd, [cwd, ...paths], "execute") : pathArgumentDenied;
};
// `python3 -m <module>`: a checker the run uses on its own files, or a package of the project itself (a folder with
// `__init__.py` or `__main__.py`, or a `<name>.py`, in the working directory). Any other module (pip, venv, http.server)
// is not this form.
const PYTHON_CHECK_MODULES = new Set(["pyflakes", "py_compile", "compileall", "unittest", "doctest", "flake8", "mypy", "pylint", "pycodestyle", "json.tool"]);
const localPythonModule = (name, cwd) => {
  if (!/^[A-Za-z_]\w*(?:\.[A-Za-z_]\w*)*$/u.test(name)) return false;
  const [top] = name.split(".");
  return ["__init__.py", "__main__.py"].some((file) => existsSync(join(cwd, top, file))) || existsSync(join(cwd, `${top}.py`));
};

// `pytest [args]` and `python -m pytest [args]` run the project's tests: a test under the working directory and every
// path they name (a `::test` id is cut off first). Flags and bare words are data, as for `node <script>`. When a path
// operand names what to collect, pytest collects only that, so the working directory is no target; a flag's value
// (`--rootdir=<dir>`) always is one.
const classifyPytestWords = (args, cwd) => {
  const paths = [];
  let operand = false;
  for (const { text } of args) {
    const word = text.startsWith("-") && text.includes("=") ? text.slice(text.indexOf("=") + 1) : text;
    if (text.startsWith("-") && !text.includes("=")) {
      if (text.includes("/")) return pathArgumentDenied;
    } else if (/^[./~]|\//u.test(word)) {
      paths.push(word.split("::")[0]);
      operand ||= !text.startsWith("-");
    }
  }
  return canonicalBashTargets(cwd, [...(operand ? [] : [cwd]), ...paths], "test");
};
const PYTHON_RUNNERS = new Set(["python", "python3"]);

// The plugin's own bin by path, for commands this runtime tells the model to run: a bare `litclaude-ai`
// on PATH can be an older global copy.
const OWN_CLI = fileURLToPath(new URL("../bin/litclaude-ai", import.meta.url));
const LITCLAUDE_CLI_NAMES = new Set(["litclaude-ai", "litclaude"]);
const START_WORK_SELF_MOVES = new Set(["progress", "complete", "cancel", "lane-finalize"]);

// This install's own CLI entry points: the plugin's bin/litclaude-ai that Claude Code puts on PATH,
// and the package's bin/litclaude-ai.js. A command naming either by path runs code the guard
// ships, so its lifecycle controls need no grant over the directory the file sits in.
const TRUSTED_CLI_PATHS = (() => {
  const lib = fileURLToPath(new URL(".", import.meta.url));
  const trusted = new Set();
  for (const candidate of [resolve(lib, "..", "bin", "litclaude-ai"), resolve(lib, "..", "..", "..", "bin", "litclaude-ai.js")]) {
    try {
      trusted.add(realpathSync(candidate));
    } catch {
      // Not part of this layout.
    }
  }
  return trusted;
})();
const isTrustedCliPath = (text, cwd) => {
  if (!text.includes("/")) return false;
  try {
    return TRUSTED_CLI_PATHS.has(realpathSync(resolve(cwd, text)));
  } catch {
    return false;
  }
};
// The lifecycle's own controls record start-work state or the LIT card's stage. They grant nothing
// and write no project file, so a trusted CLI running one is not held to the grants.
const lifecycleControl = { control: true };

// Read-only git: status, diff, log and show over plain words. A flag that writes a file or runs an
// external program is refused. An operand after `--`, one holding a `/`, one naming an existing
// file or the part after the colon (`HEAD:a.txt`, `-L1,5:a.txt`) is a path, checked as a read under the
// grants, and git's pathspec magic (`:/x`, `::x`, any `:` word after `--`) is refused; other operands (HEAD~1, a commit, main..topic) are data. Anything else, including a quote, an operator or `node -e`, meets the strict checks.
const GIT_READ_SUBCOMMANDS = new Set(["status", "diff", "log", "show"]);
const GIT_WORD = /^[\w.\/@^:=+,-][\w.\/@^~:=+,-]*$/u;
const classifyReadOnlyGit = (command, cwd) => {
  const words = command.split(/[ \t]+/u);
  if (words[0] !== "git" || !GIT_READ_SUBCOMMANDS.has(words[1])) return null;
  const paths = [];
  let operands = false;
  for (const word of words.slice(2)) {
    if (!GIT_WORD.test(word) || (operands ? word.startsWith(":") : /^:[/:^]/u.test(word))) return pathArgumentDenied;
    if (!operands && word === "--") {
      operands = true;
      continue;
    }
    if (!operands && word.startsWith("-")) {
      if (gitFlagIsUnsafe(word) || word.includes("/")) return pathArgumentDenied;
      if (/^-L.*:/u.test(word)) paths.push(word.slice(word.lastIndexOf(":") + 1) || ".");
      continue;
    }
    if (!operands && /^[^:]*:[^/:]/u.test(word)) {
      paths.push(word.slice(word.lastIndexOf(":") + 1));
      continue;
    }
    if (operands || word.includes("/") || existsSync(resolve(cwd, word))) paths.push(word);
  }
  return canonicalBashTargets(cwd, [cwd, ...paths], "read");
};

// Subcommands of `litclaude-ai litgoal` a run may use for its own goal state. Values of these flags are
// stored text, never opened as paths.
const LITGOAL_OWN_SUBCOMMANDS = new Set(["create-goals", "status", "criteria", "record-evidence", "checkpoint", "steer", "record-review-blockers", "unknown"]);
const LITGOAL_TEXT_FLAGS = new Set(["--brief", "--note", "--text", "--source", "--probe", "--evidence", "--rationale", "--blocker", "--json"]);
const isOwnLitgoalCall = (words) => {
  if (!LITGOAL_OWN_SUBCOMMANDS.has(words[0])) return false;
  for (let index = 1; index < words.length; index += 1) {
    const word = words[index];
    if (LITGOAL_TEXT_FLAGS.has(word) && words[index + 1] !== undefined && !words[index + 1].startsWith("--")) {
      index += 1;
    } else if (!PLAIN_ARG.test(word) || /^--(?:inputs|reviewed)/u.test(word)) {
      return false;
    }
  }
  return true;
};

const classifyBashWords = (words, cwd) => {
  const [head, ...args] = words;
  // A search passes only through the closed reader grammar, which knows which word is a file.
  if (head.text === "grep" || head.text === "rg") return pathArgumentDenied;
  // `date [+FORMAT]` and `tmux ls` only print; `date -s`, a bare date operand and every other tmux
  // verb (kill-server, send-keys) meet the strict checks.
  if (head.text === "date" && (args.length === 0 || (args.length === 1 && args[0].text.startsWith("+")))) {
    return canonicalBashTargets(cwd, [], "read");
  }
  if (head.text === "tmux" && args.length === 1 && (args[0].text === "ls" || args[0].text === "list-sessions")) {
    return canonicalBashTargets(cwd, [], "read");
  }
  // `set -e`, `set -euo pipefail`, `set +x`: shell options only (a bare `set` prints variables and is refused earlier).
  if (head.text === "set" && args.length > 0 && args.every(({ text }, index) => /^[-+][a-zA-Z]+$/u.test(text) || (/^[-+][a-zA-Z]*o$/u.test(args[index - 1]?.text ?? "") && /^[a-z]+$/u.test(text)))) {
    return canonicalBashTargets(cwd, [], "read");
  }
  // `printenv HOME` with only safe key names prints nothing secret (any other printenv is refused earlier).
  if (head.text === "printenv" && args.length > 0 && args.every(({ text }) => SAFE_ENV_KEYS.has(text))) {
    return canonicalBashTargets(cwd, [], "read");
  }
  // `pmset -g [what]` only prints power settings; `caffeinate -t N` (with -d -i -m -s -u) only keeps the machine
  // awake for N seconds (9.182 a). `pmset` with any other flag changes settings; `caffeinate <command>` runs one.
  if (head.text === "pmset" && args[0]?.text === "-g" && args.length <= 2 && args.slice(1).every(({ text }) => /^[a-z]+$/u.test(text))) {
    return canonicalBashTargets(cwd, [], "read");
  }
  if (head.text === "caffeinate" && args.length >= 2) {
    const at = args.findIndex(({ text }) => text === "-t");
    const flagsOnly = args.every(({ text }, index) => (index === at + 1 ? /^\d{1,6}$/u.test(text) : /^-[dimsu]+$/u.test(text) || index === at));
    if (at >= 0 && flagsOnly) return canonicalBashTargets(cwd, [], "read");
  }
  let cli = null;
  let rest = [];
  let trusted = false;
  if (LITCLAUDE_CLI_NAMES.has(head.text) || isTrustedCliPath(head.text, cwd)) {
    cli = [];
    trusted = true;
    rest = args.map(({ text }) => text);
  } else if (head.text === "node" && args[0] && isTrustedCliPath(args[0].text, cwd)) {
    cli = [];
    trusted = true;
    rest = args.slice(1).map(({ text }) => text);
  } else if (head.text === "node" && args[0] && basename(args[0].text) === "litclaude-ai.js") {
    cli = [args[0].text];
    rest = args.slice(1).map(({ text }) => text);
  }
  const movesLifecycle = (targets, action) => (trusted ? lifecycleControl : canonicalBashTargets(cwd, targets, action));
  if (cli) {
    // `start-work status` only reads the lifecycle state; `workflow-stage` writes the LIT card's
    // small stage record under the project's .litclaude directory.
    if (rest[0] === "start-work" && rest[1] === "status" && rest.slice(2).every((word) => word === "--json")) {
      return movesLifecycle(cli, "read");
    }
    if (rest[0] === "workflow-stage" && rest.every((word) => !word.includes("/"))) {
      return movesLifecycle([cwd, ...cli], "write");
    }
    // litgoal's own state: the CLI writes only under the project's .litclaude/litgoal. A word that
    // could name a path (`--inputs`, `--reviewed`, a slash anywhere outside a stored-text value) or
    // start a process (`native-worker`) is not part of this form.
    if (rest[0] === "litgoal" && isOwnLitgoalCall(rest.slice(1))) return movesLifecycle([cwd, ...cli], "write");
    // `start-work-next` prints the next unchecked row from the lifecycle state and writes nothing.
    if (trusted && rest[0] === "start-work-next" && rest.slice(1).every((word) => PLAIN_ARG.test(word)) && !rest.includes("--root")) {
      return canonicalBashTargets(cwd, [], "read");
    }
    // lit-adhd's collector only reads records; its one write is this session's own next-step note
    // under .litclaude/adhd, so it is a read for the owner and for every other session.
    if (trusted && rest[0] === "rewind" && rest.slice(1).every((word) => PLAIN_ARG.test(word))) {
      return canonicalBashTargets(cwd, [], "read");
    }
    // The lifecycle's own moves for the active work write its state under the project's .litclaude
    // directory. `init` declares grants and `--root` points at another lifecycle, so neither passes.
    if (rest[0] === "start-work" && START_WORK_SELF_MOVES.has(rest[1]) && !rest.includes("--root") && rest.every((word) => !word.includes("/"))) {
      return movesLifecycle([cwd, ...cli], "write");
    }
    // `pause` is how the work asks the user for a new boundary: it records the pending boundary
    // and grants nothing, so the root it names may lie outside the grants, and the lifecycle
    // refuses a forbidden action itself. Only that `--target-root` value may hold a `/`, and only
    // the bare CLI name passes: a `node <path>/litclaude-ai.js` file is checked by name, not content.
    if (cli.length === 0 && rest[0] === "start-work" && rest[1] === "pause" && !rest.includes("--root")
      && rest.every((word, index) => !word.includes("/") || rest[index - 1] === "--target-root")) {
      return movesLifecycle([cwd, ...cli], "write");
    }
  }
  if (head.text === "node" && args[0] && isOwnRewindScript(args[0].text, cwd) && args.slice(1).every(({ text }) => PLAIN_ARG.test(text))) {
    return canonicalBashTargets(cwd, [], "read");
  }
  // review-work's plan check: this plugin's own scaffold-plan.mjs in its `--check <plan>` form only,
  // which reads the plan and prints. The plan is a read target under the grants.
  if (head.text === "node" && args.length === 3 && isOwnPluginFile(args[0].text, cwd, ["scripts", "scaffold-plan.mjs"])
    && args[1].text === "--check" && PLAIN_PATH_WORD.test(args[2].text)) {
    return canonicalBashTargets(cwd, [args[2].text], "read");
  }
  if (head.text === "node" && args.length === 1 && (args[0].text === "-v" || args[0].text === "--version")) {
    return canonicalBashTargets(cwd, [], "read");
  }
  // `node --check <file>` (or `-c`) only parses the file and never runs it: a read of that file.
  if (head.text === "node" && args.length === 2 && (args[0].text === "--check" || args[0].text === "-c") && PLAIN_PATH_WORD.test(args[1].text)) {
    return canonicalBashTargets(cwd, [args[1].text], "read");
  }
  const planTool = head.text === "node" ? classifyOwnPlanTool(args, cwd) : null;
  if (planTool) return planTool;
  if (head.text === "node" && ["-e", "-p", "--eval", "--print"].includes(args[0]?.text) && args[1]) return classifyInlineCode(args.slice(2), cwd);
  if (head.text === "node") return classifyNodeScriptWords(args, cwd);
  if (PYTHON_RUNNERS.has(head.text) && args[0]?.text === "-c" && args[1]) return classifyInlineCode(args.slice(2), cwd);
  if (PYTHON_RUNNERS.has(head.text) && args[0]?.text === "-") return classifyInlineCode(args.slice(1), cwd);
  if (PYTHON_RUNNERS.has(head.text) && args[0]?.text === "-m" && args[1] && args[1].text !== "pytest"
    && (PYTHON_CHECK_MODULES.has(args[1].text) || localPythonModule(args[1].text, cwd))) {
    return classifyInlineCode(args.slice(2), cwd);
  }
  // Python: the version, the project's tests and a script file that exists, the way node's forms run. `-c`, `-m`
  // with any other module (pip) and a missing script are not these forms.
  if (head.text === "pytest") return classifyPytestWords(args, cwd);
  if (PYTHON_RUNNERS.has(head.text) && args.length === 1 && (args[0].text === "--version" || args[0].text === "-V")) {
    return canonicalBashTargets(cwd, [], "read");
  }
  if (PYTHON_RUNNERS.has(head.text) && args[0]?.text === "-m" && args[1]?.text === "pytest") return classifyPytestWords(args.slice(2), cwd);
  if (PYTHON_RUNNERS.has(head.text) && args[0] && !args[0].text.startsWith("-") && /\.py$/u.test(args[0].text)) {
    try {
      if (!lstatSync(resolve(cwd, args[0].text)).isFile()) return null;
    } catch {
      return null;
    }
    return classifyNodeScriptWords(args, cwd);
  }
  // `bash|sh|zsh <script file> [args]` runs a script file the way `node <script>` does: an execute on the script and
  // its path arguments, so the same grants decide. A flag first (`-c`, `-s`), no file or a missing file is not this form.
  if (SHELL_SCRIPT_RUNNERS.has(head.text) && args[0] && !args[0].text.startsWith("-")) {
    try {
      if (!lstatSync(resolve(cwd, args[0].text)).isFile()) return null;
    } catch {
      return null;
    }
    return classifyNodeScriptWords(args, cwd);
  }
  if (head.text === "npm") return classifyNpmScriptWords(args, cwd);
  return null;
};
const SHELL_SCRIPT_RUNNERS = new Set(["bash", "sh", "zsh"]);

// `npm test [-- args]` and `npm run|run-script <script> [-- args]` run a script the project's own package.json
// declares: a test (a `test` or `test:*` script) or an execute under the working directory, with every argument
// after `--` that reads as a path checked too, the way `node <script>` is. An undeclared script, a flag before the
// script name, or a name that reads like a release step (publish, release, deploy, version, push, tag, bump) is
// not this form. `npm --prefix <folder>` reaches here with the folder as the working directory.
const RELEASE_SCRIPT = /publish|release|deploy|version|push|tag|bump/iu;
const npmScripts = (cwd) => {
  try {
    const scripts = JSON.parse(readFileSync(join(cwd, "package.json"), "utf8"))?.scripts;
    return scripts && typeof scripts === "object" ? scripts : null;
  } catch {
    return null;
  }
};
// A script body that tags, pushes, commits or cuts a release. Package managers are judged by their subcommand below,
// so `npm --version` or `npm run check:version` is not a bump.
const RELEASE_BODY = /(?<![.-])\bgit\b[^\n;&|]*\b(?:commit|push|tag|reset|clean|config)\b|\bgh\b[^\n;&|]*\brelease\b|\bchangeset\b[^\n;&|]*\b(?:publish|version)\b|\bdefaults\s+write\b/iu;
// `version`, `dist-tag` or `publish` as the subcommand: the first word after npm/pnpm/yarn that is not a flag (after
// `yarn npm`, the word after that), as in `npm version patch`, `pnpm -r publish`, `yarn npm publish`.
const RELEASE_SUBCOMMANDS = new Set(["version", "dist-tag", "publish"]);
const PACKAGE_MANAGER_WORD = /(?<![.\w/-])(?:npm|pnpm|yarn)(?![\w.-])([^\n;&|]*)/giu;
// Flags whose value is the next word (`npm --registry <url> publish`), so that word is not the subcommand.
const MANAGER_VALUE_FLAGS = new Set(["--registry", "--tag", "--otp", "--access", "--loglevel", "--userconfig", "--cache", "--scope"]);
// Fail-safe on top of the subcommand rule: any whole word `version`, `dist-tag` or `publish` (quotes removed) after a
// package manager word parks, so an unlisted value flag (`npm --foo bar publish`) cannot hide the subcommand.
// `--version`, `check:version` and `version:check` are other words and do not.
const managerReleases = (body) => [...body.matchAll(PACKAGE_MANAGER_WORD)].some(([manager, rest]) => {
  if (rest.split(/\s+/u).some((word) => RELEASE_SUBCOMMANDS.has(word.replace(/^["']+|["']+$/gu, "").toLowerCase()))) return true;
  const words = rest.split(/[ \t]+/u).filter((word, index, all) => word && !word.startsWith("-") && !MANAGER_VALUE_FLAGS.has(all[index - 1]));
  const sub = /^yarn/iu.test(manager) && words[0] === "npm" ? words[1] : words[0];
  return RELEASE_SUBCOMMANDS.has(sub?.toLowerCase());
});
// A call that runs a script of another package or through a variable cannot be followed, so it counts as a release.
const UNFOLLOWED_CALL = /\b(?:npm|pnpm|yarn)\b[^\n;&|]*[ \t](?:--prefix|--workspace|--workspaces|-w|-ws|-C|--dir|--filter|--cwd)\b|\$npm_execpath|\$\{npm_execpath\}/iu;
const SCRIPT_CALL = /\b(?:npm|pnpm|yarn)[ \t]+(?:run(?:-script)?[ \t]+([^\s;&|]+)|(test|t|start|stop|restart)\b)|\b(?:npm-run-all|run-s|run-p)((?:[ \t]+[^\s;&|]+)*)/gu;
// Whether running `name` (with its pre/post hooks) reaches a release step: every `npm run <x>`, `npm test` and
// `npm-run-all <x>…` inside a body is followed to the script it names, up to three calls deep. A name that is not
// declared, holds a glob or quote, or lies deeper than that counts as a release step.
const scriptReachesRelease = (scripts, name, depth = 0) => {
  for (const key of [`pre${name}`, name, `post${name}`]) {
    if (!Object.hasOwn(scripts, key)) continue;
    const body = scripts[key];
    if (typeof body !== "string" || RELEASE_BODY.test(body) || managerReleases(body) || UNFOLLOWED_CALL.test(body)) return true;
    for (const [, run, verb, list] of body.matchAll(SCRIPT_CALL)) {
      const named = run ? [run] : verb ? [verb === "t" ? "test" : verb] : (list ?? "").trim().split(/[ \t]+/u).filter((word) => word && !word.startsWith("-"));
      for (const called of named) {
        if (!/^[\w.:-]+$/u.test(called) || !Object.hasOwn(scripts, called) || depth >= 3) return true;
        if (scriptReachesRelease(scripts, called, depth + 1)) return true;
      }
    }
  }
  return false;
};
const releaseScriptDenied = { denied: "forbidden authority action in Bash command (the npm script, its pre/post hooks or a script it runs publishes, bumps, tags, pushes or cannot be followed)" };
const classifyNpmScriptWords = (args, cwd) => {
  const [verb, ...rest] = args.map(({ text }) => text);
  let script;
  let extra;
  if (verb === "test") {
    script = "test";
    extra = rest;
  } else if (verb === "run" || verb === "run-script") {
    [script, ...extra] = rest;
  } else {
    return null;
  }
  const scripts = npmScripts(cwd);
  if (!script || !PLAIN_ARG.test(script) || script.startsWith("-") || !scripts || !Object.hasOwn(scripts, script)) return null;
  // Checked before the name, so `npm test` or `npm run build` (which the older shapes below let run) parks too.
  if (scriptReachesRelease(scripts, script)) return releaseScriptDenied;
  if (RELEASE_SCRIPT.test(script)) return null;
  if (extra.length && extra[0] !== "--") return null;
  const paths = [];
  for (const word of extra.slice(1)) {
    const value = word.startsWith("-") && word.includes("=") ? word.slice(word.indexOf("=") + 1) : word;
    if (word.startsWith("-") && !word.includes("=")) {
      if (word.includes("/")) return pathArgumentDenied;
    } else if (/^[./~]|\//u.test(value)) {
      paths.push(value);
    }
  }
  return canonicalBashTargets(cwd, [cwd, ...paths], /^test(?::|$)/u.test(script) ? "test" : "execute");
};

// This plugin's own `goal-propose.mjs <plan.md>`, in that plain form, so a plan's goal question can be asked
// while a run is on and whatever its parked list holds. It reads the plan, writes the goal question under
// .litclaude/goal and may run the plan's Done-when check once, so it is an execute (or test) of the plan, the
// project and everything that check touches, and it passes only when the plan inside the project exists and its
// check would itself run now under the guard in this same context; any other plan keeps the old verdict (parked).
// `--loop` and free text meet the strict checks. scaffold-plan's slug form (backlog 9.184) writes only
// `plans/<slug>.md` and `.litclaude/drafts/<slug>.md` under the project's state root, so it is a write of those two
// folders; `--reset`/`--force` (it overwrites) and any other word meet the strict checks.
const SCAFFOLD_SLUG = /^[a-z0-9]+(?:-[a-z0-9]+)*$/u;
const SCAFFOLD_FLAGS = new Set(["--draft-only", "--review-required", "--clear", "--unclear"]);
const classifyOwnScaffold = (args, cwd) => {
  const [script, slug, ...flags] = args;
  if (!script || !isOwnPluginFile(script.text, cwd, ["scripts", "scaffold-plan.mjs"])) return null;
  if (!slug || slug.text.length > 80 || !SCAFFOLD_SLUG.test(slug.text) || !flags.every(({ text }) => SCAFFOLD_FLAGS.has(text))) return null;
  const root = resolveProjectStateRoot(cwd);
  return canonicalBashTargets(cwd, [join(root, "plans"), join(root, ".litclaude", "drafts")], "write");
};
const classifyOwnPlanTool = (args, cwd) => {
  const [script, ...rest] = args;
  const scaffold = classifyOwnScaffold(args, cwd);
  if (scaffold) return scaffold.denied ? null : scaffold;
  if (!script || !isOwnPluginFile(script.text, cwd, ["scripts", "goal-propose.mjs"])) return null;
  if (rest.length !== 1 || !PLAIN_PATH_WORD.test(rest[0].text) || rest[0].text.startsWith("+")) return null;
  const targets = canonicalBashTargets(cwd, [cwd, rest[0].text], "execute");
  if (targets.denied) return null;
  const [project, plan] = targets.targetRoots;
  if (!rootCovers(project, plan)) return null;
  let done;
  try {
    done = parseDoneWhen(readCanonicalPlanText(plan));
  } catch {
    return null;
  }
  if (!done.ok) return targets;
  const check = classifyBash(done.check, cwd);
  if (check.denied || check.chain || check.control || !["execute", "test"].includes(check.action) || sensitiveDenial(check)) return null;
  return { ...targets, action: check.action, targetRoots: [...targets.targetRoots, ...(check.targetRoots ?? [check.targetRoot])] };
};

// A plain path word: no quote, expansion, glob, operator or leading dash.
const PLAIN_PATH_WORD = /^[\p{L}\p{N}_.\/@+,:=][\p{L}\p{N}_.\/@+,:=-]*$/u;

// `git -C <dir> status|diff|log|show ...`: the same read-only git, run in another directory. The
// directory is a read target and every operand is checked against it. A second -C, a variable or
// any other subcommand meets the relocation refusal below.
const classifyRelocatedGit = (command, cwd) => {
  const match = /^git[ \t]+-C[ \t]+(\S+)[ \t]+((?:status|diff|log|show)(?:[ \t].*)?)$/u.exec(command);
  if (!match) return null;
  if (!PLAIN_PATH_WORD.test(match[1]) || match[1].startsWith("+")) return pathArgumentDenied;
  const directory = canonicalBashTargets(cwd, [match[1]], "read");
  if (directory.denied) return directory;
  return classifyReadOnlyGit(`git ${match[2]}`, directory.targetRoots[0]) ?? pathArgumentDenied;
};

// `cd <dir>`: a read of the directory. It moves the working directory for the commands chained after it.
const classifyCd = (command, cwd) => {
  const match = /^cd[ \t]+(\S+)$/u.exec(command);
  if (!match) return null;
  if (!PLAIN_PATH_WORD.test(match[1]) || match[1].startsWith("+")) return pathArgumentDenied;
  const directory = canonicalBashTargets(cwd, [match[1]], "read");
  if (directory.denied) return directory;
  try {
    if (!lstatSync(directory.targetRoots[0]).isDirectory()) return pathArgumentDenied;
  } catch {
    return pathArgumentDenied;
  }
  return { ...directory, cd: directory.targetRoots[0] };
};

const MAX_CHAIN_SEGMENTS = 4;

// After `cd <link>` the shell climbs by the typed path and the guard by the real one, so a later
// `cd ..` in the same chain would land somewhere else than checked.
const cdTracker = () => {
  let linked = false;
  return (from, word, to) => {
    if (linked && word.split(/[\\/]/u).includes("..")) return false;
    linked ||= resolve(from, word).normalize("NFC") !== to.normalize("NFC");
    return true;
  };
};

// The plain readers of lib/start-work-readers.mjs, their paths resolved. Null when the command holds
// anything else or names a path that cannot be verified; the strict refusal then stands.
const classifyReaders = (command, cwd) => {
  const segments = parseReaders(command);
  if (!segments || segments.length > MAX_CHAIN_SEGMENTS) return null;
  const follow = cdTracker();
  const chain = [];
  let here = cwd;
  for (const segment of segments) {
    let base = here;
    if (segment.dir) {
      const directory = canonicalBashTargets(here, [segment.dir], "read");
      if (directory.denied) return null;
      [base] = directory.targetRoots;
    }
    const named = segment.cd === undefined ? segment.targets : [segment.cd];
    const maybe = (segment.maybe ?? []).filter((word) => word.includes("/") || existsSync(resolve(base, word)));
    // A path with a blank in it is taken only when it exists: otherwise two words may have been meant.
    if ([...named, ...maybe].some((word) => /\s/u.test(word) && !existsSync(resolve(base, posixDrivePath(word))))) return null;
    if (!segment.git && named.some((word) => word.includes("^"))) return null;
    const classified = canonicalBashTargets(base, [...(segment.git ? [base] : []), ...named, ...maybe], "read");
    if (classified.denied) return null;
    if (segment.cd === undefined) {
      chain.push({ ...classified, reader: true, ...(segment.outward ? { outward: true } : {}) });
      continue;
    }
    const [to] = classified.targetRoots;
    if (!lstatSync(to, { throwIfNoEntry: false })?.isDirectory() || !follow(here, segment.cd, to)) return null;
    chain.push({ ...classified, reader: true, cd: to, cdWord: segment.cd });
    here = to;
  }
  return chain.length === 1 ? chain[0] : { chain };
};

// Commands joined by ` && ` are classified one by one, each in the directory the `cd` before it
// left. Every other joiner (`;`, `||`, a pipe, a redirect) stays unverified inside its segment. A
// command the checks refuse still passes when all of it is plain readers: words such as "git config"
// are then a search pattern or a file name, not an action.
// A line the shape checks refuse is then read by meaning (start-work-meaning.mjs): readers joined by
// `;`, `||` or a pipe, flat `for` loops, globs and safe redirects pass on the same path checks. A
// "forbidden authority action" is never re-read.
const classifyBash = (command, cwd) => {
  const strict = classifyStrictBash(command, cwd);
  if (!strict.denied || typeof command !== "string" || command.length > 32_768) return strict;
  const readers = classifyReaders(command, cwd);
  if (readers) return readers;
  if (strict.denied.startsWith("forbidden")) return strict;
  // Each command the meaning reader does not know goes through the same two classifiers as a whole line.
  const plain = (one, dir) => {
    const ruled = classifyStrictBash(one, dir);
    return ruled.denied ? (classifyReaders(one, dir) ?? ruled) : ruled;
  };
  if (command.includes("<<")) {
    const fed = withoutHereDocs(command);
    if (fed !== null && fed !== command) {
      const judged = classifyBash(fed, cwd);
      if (!judged.denied) return judged;
    }
  }
  const assign = (name, value) => (envNameAllowed(name, value) && PLAIN_ENV_VALUE.test(value) ? envValuePaths(name, value) : null);
  const meaning = classifyByMeaning(command, cwd, { targets: canonicalBashTargets, strict: plain, assign });
  // A recursive delete in a `;` or `||` list is taken only when no `cd` or loop could leave it in another folder.
  const deletes = (link) => (link.chain ? link.chain.some(deletes) : link.action === "scratch-delete");
  if (meaning && !meaning.denied && deletes(meaning) && /(?:^|[\s;&|(])(?:cd|pushd|popd|for|while|until)(?=\s|$)/u.test(command)) return strict;
  if (!meaning || meaning.denied) return strict;
  // The meaning reader takes `git switch <branch>` as one step; a commit after it is judged on that branch.
  if (RUNS_COMMIT.test(command) && HEAD_MOVER.test(command)) {
    const rest = meaning.chain.filter(({ action }) => action !== "commit");
    const links = indexLinks(command, cwd);
    return links.length === meaning.chain.length - rest.length && !links.some(({ denied }) => denied) ? { chain: [...rest, ...links] } : strict;
  }
  return meaning;
};
// A here-doc is data on the command's input. Its body is cut out and the command is judged without it, when the delimiter
// is quoted (nothing inside expands) or the body holds no `$`, backtick or backslash. The forbidden-word scan has already
// read the whole text, body included, and a program that would run the body as shell (`bash`, `sh`) is not one the
// remaining command may name. Null when a delimiter has no closing line.
const HERE_DOC = /(?<!<)<<(-?)[ \t]*(?:'([A-Za-z_][\w-]*)'|"([A-Za-z_][\w-]*)"|([A-Za-z_][\w-]*))/u;
const withoutHereDocs = (command) => {
  const lines = command.split("\n");
  const out = [];
  for (let at = 0; at < lines.length; at += 1) {
    let line = lines[at];
    for (let match = HERE_DOC.exec(line); match; match = HERE_DOC.exec(line)) {
      const [whole, dash, single, double, bare] = match;
      const delimiter = single ?? double ?? bare;
      line = `${line.slice(0, match.index)}${line.slice(match.index + whole.length)}`;
      const end = lines.findIndex((body, k) => k > at && (dash ? body.replace(/^\t+/u, "") : body) === delimiter);
      if (end < 0) return null;
      if (bare && lines.slice(at + 1, end).some((body) => /[$`\\]/u.test(body))) return null;
      lines.splice(at + 1, end - at);
    }
    out.push(line.replace(/[ \t]+$/u, ""));
  }
  return out.join("\n");
};
const classifyStrictBash = (command, cwd) => {
  if (typeof command !== "string" || command.length === 0 || command.length > 32_768) {
    return { denied: "unclassified mutating Bash command" };
  }
  const trimmed = command.trim();
  const segments = trimmed.split(/[ \t]+&&[ \t]+/u);
  // A commit message is data, so a strictly parsed `git add` / `git commit` segment skips the word
  // check; every other segment (and so any `;` or pipe trick) still meets it.
  if (segments.some((segment) => !gitIndexWords(peelShellNoise(segment)) && forbiddenShellCommand(segment))) {
    return { denied: "forbidden authority action in Bash command" };
  }
  if (segments.length === 1) return classifyBashSegment(trimmed, cwd);
  if (segments.length > MAX_CHAIN_SEGMENTS) return pathArgumentDenied;
  const follow = cdTracker();
  const heads = headTracker();
  const chain = [];
  let here = cwd;
  for (const segment of segments) {
    if (segment.length === 0) return pathArgumentDenied;
    const strict = classifyBashSegment(segment, here);
    const classified = strict.denied ? classifyReaders(segment, here) ?? strict : strict;
    if (classified.denied) return classified;
    chain.push(heads.judge(classified));
    heads.follow(segment, here);
    if (classified.cd) {
      // A `cd` in a pipe or under `env` runs in a child, so the shell stays where it was.
      if (peelShellNoise(segment) !== segment.trim()) return pathArgumentDenied;
      if (!follow(here, classified.cdWord ?? segment.replace(/^cd[ \t]+/u, "").replace(/["']/gu, ""), classified.cd)) return pathArgumentDenied;
      here = classified.cd;
    }
  }
  return { chain };
};

// `env -u NAME…` only removes variables, `2>&1` only joins the streams, and a trailing filter
// (`| tail -8`, `| grep -c 'ok '`, `| cut -d: -f1`) only reads the output: each is peeled off before
// the command under it is classified. An assignment, a file operand or any other pipe stays put.
const ENV_UNSET = /^env(?:[ \t]+-u[ \t]+[A-Za-z_][A-Za-z0-9_]*)+[ \t]+(?=\S)/u;
const STDERR_JOIN = /[ \t]+2>&1(?=[ \t]*$)/u;
const MAX_FILTERS = 4;

// The segment cut at each `|` the shell would see: one outside quotes and not escaped. A `||`, an
// unclosed quote, a backslash outside quotes or an empty part gives null, and nothing is peeled.
const pipeParts = (segment) => {
  const parts = [];
  let start = 0;
  let quote = null;
  for (let index = 0; index < segment.length; index += 1) {
    const ch = segment[index];
    if (quote === "'") {
      if (ch === "'") quote = null;
    } else if (quote === '"') {
      if (ch === "\\") index += 1;
      else if (ch === '"') quote = null;
    } else if (ch === "'" || ch === '"') {
      quote = ch;
    } else if (ch === "\\") {
      return null;
    } else if (ch === "|") {
      if (segment[index + 1] === "|") return null;
      parts.push(segment.slice(start, index));
      start = index + 1;
    }
  }
  if (quote) return null;
  parts.push(segment.slice(start));
  return parts.every((part) => part.trim()) ? parts : null;
};

// Each filter reads stdin and prints, with no file operand: no `-f` pattern file, no `-o` output
// file. A grep or rg pattern is one word of data, quoted or not, with no `$` or backtick in it.
const READ_FILTER_FLAGS = Object.freeze({ wc: /^-[lwcm]+$/u, sort: /^-[unrb]+$/u, uniq: /^-c$/u, cut: /^-(?:d.|f[\d,-]+)$/su });
const headTailArgs = (args) => {
  for (let index = 0; index < args.length; index += 1) {
    const text = args[index];
    if (text === "-n" || text === "-c") {
      index += 1;
      if (!/^\d+$/u.test(args[index] ?? "")) return false;
    } else if (!/^-(?:[nc]?\d+|q)$/u.test(text)) {
      return false;
    }
  }
  return true;
};
const isReadFilter = (part) => {
  if (/[$`]/u.test(part)) return false;
  const words = shellWords(part.trim())?.map(({ text }) => text);
  if (!words) return false;
  const [head, ...args] = words;
  if (head === "head" || head === "tail") return headTailArgs(args);
  if (head === "grep" || head === "rg") {
    const flags = args.slice(0, -1);
    return args.length > 0 && !args.at(-1).startsWith("-") && flags.every((text) => /^-[cvinlEFwxq]+$/u.test(text));
  }
  if (head === "cut" && !args.some((text) => text.startsWith("-f"))) return false;
  return Object.hasOwn(READ_FILTER_FLAGS, head) && args.every((text) => READ_FILTER_FLAGS[head].test(text));
};

const peelShellNoise = (segment) => {
  let text = segment.replace(ENV_UNSET, "");
  const parts = pipeParts(text);
  if (parts && parts.length > 1) {
    let keep = parts.length;
    while (keep > 1 && parts.length - keep < MAX_FILTERS && (isReadFilter(parts[keep - 1]) || isReaderFilter(parts[keep - 1]))) keep -= 1;
    text = parts.slice(0, keep).join("|");
  }
  return text.replace(STDERR_JOIN, "").trim();
};

// `npx <bin>` runs a tool the project declared: a dependency name in its package.json or a binary
// its install linked under node_modules/.bin. Its words stay plain (no path, no expansion).
const declaredNpxBin = (cwd, name) => {
  try {
    const manifest = JSON.parse(readFileSync(join(cwd, "package.json"), "utf8"));
    const declared = { ...manifest?.dependencies, ...manifest?.devDependencies };
    return Object.hasOwn(declared, name) || existsSync(join(cwd, "node_modules", ".bin", name));
  } catch {
    return false;
  }
};
const PLAIN_ARG = /^-{0,2}[A-Za-z0-9][\w.:=-]*$/u;

// A quoted word with no space, glob, expansion or operator in it means the same word unquoted, so
// `ls "<dir>"` is classified as `ls <dir>`. Anything else inside quotes keeps the old deny.
const DEQUOTED_WORD = /^[^\s;&|<>()`$\\*?[\]{}~#'"!]+$/u;

// Leading `NAME=value` words are an allowlist: names that only set a mode, colour, locale or the project's own setting
// (UPPER_SNAKE outside the families below, which steer a loader, shell, interpreter, package manager, git, proxy, TLS,
// a home or config folder, or this guard). A value is plain (no `$`, backtick, `~`, quote or glob); one that reads as a
// path becomes a target of the command, so the grants decide it. Before `cd`, env, sudo, exec, xargs, a shell, eval
// and the other runners in OPAQUE_VERBS nothing is stripped.
const ENV_MODE_NAMES = new Set(["CI", "NODE_ENV", "FORCE_COLOR", "NO_COLOR", "TERM", "COLUMNS", "LINES", "TZ", "LANG", "LANGUAGE",
  "PYTHONDONTWRITEBYTECODE", "PYTHONUNBUFFERED"]);
const APP_ENV_NAME = /^[A-Z][A-Z0-9]*(?:_[A-Z0-9]+)*$/u;
const DENIED_ENV_NAME = [
  /^(?:LD|DYLD|XDG|CLAUDE|LITCLAUDE|NODE|NPM|YARN|PNPM|COREPACK|GIT|SSH|PYTEST|CARGO|BASH|ZSH|PIP|UV|CONDA|GEM|BUNDLE|DENO|BUN|SSL|OPENSSL|CURL|REQUESTS|DOCKER|SUDO|MALLOC|LESS|HIST|AWS|GH|GITHUB)(?:_|$)/u,
  /^(?:PYTHON|RUBY|PERL|JAVA|JDK|RUST|GO|MAKE|TERMINFO|TERMCAP)/u,
  /^(?:HOME|TMPDIR|TMP|TEMP|PAGER|EDITOR|VISUAL|BROWSER|CLASSPATH|CC|CXX|CPP|AR|ENV|IFS|PS[1-4]|PROMPT_COMMAND|SHELLOPTS|BASHOPTS|SHELL|PWD|OLDPWD|ZDOTDIR|GLOBIGNORE|FPATH|KUBECONFIG|SSLKEYLOGFILE)$/u,
  /(?:PATH|_HOME|PROXY|_OPTIONS|_OPTS|FLAGS|CONFIG|CA_BUNDLE|CERTS?|SHELL|_EDITOR|_PAGER|LIB|_PRELOAD|_LIBRARIES|_COMMAND|_HOOKS?|_PLUGINS?|_LOADER)$/u,
  /_CA_/u,
];
const PLAIN_ENV_VALUE = /^[A-Za-z0-9_.,:@%+/=-]*$/u;
const CACHE_FOLDERS = new Set(["__pycache__", ".pytest_cache", ".mypy_cache", ".ruff_cache", ".hypothesis"]);
const ENV_ASSIGNMENT = /^([A-Za-z_][A-Za-z0-9_]*)=(\S*)[ \t]+/u;
// PYTHONPATH loads modules from its folders: allowed only when each folder is inside the grants (see envValuePaths), where
// it loads nothing a `python3 <script>` in the project could not.
const envValuePaths = (name, value) => (name === "PYTHONPATH"
  ? value.split(":")
  : value.includes("/") || value.startsWith(".") ? [value] : []);
const envNameAllowed = (name, value) => {
  if (name === "PYTHONPATH") return value !== "" && value.split(":").every(Boolean);
  if (name === "DEBUG") return /^[A-Za-z0-9_][A-Za-z0-9_.:,-]*$/u.test(value);
  if (ENV_MODE_NAMES.has(name) || /^LC_[A-Z]+$/u.test(name)) return true;
  return APP_ENV_NAME.test(name) && !DENIED_ENV_NAME.some((pattern) => pattern.test(name));
};
const envPrefix = (text) => {
  let rest = text;
  const paths = [];
  for (let match = ENV_ASSIGNMENT.exec(rest); match; match = ENV_ASSIGNMENT.exec(rest)) {
    const [whole, name, value] = match;
    // Not on the allowlist: leave the whole segment to the older checks, which refuse it with their own reason.
    if (!envNameAllowed(name, value) || !PLAIN_ENV_VALUE.test(value)) return null;
    paths.push(...envValuePaths(name, value));
    rest = rest.slice(whole.length);
  }
  if (rest === text) return null;
  const head = rest.split(/[ \t]/u)[0];
  if (!head || head === "cd" || OPAQUE_VERBS.has(head) || ASSIGNMENT.test(head)) return { denied: "unclassified mutating Bash command" };
  return { rest, paths };
};
const classifyEnvPrefixed = (prefix, cwd) => {
  const rest = classifyBashSegment(prefix.rest, cwd);
  if (rest.denied) return rest;
  if (rest.cd) return pathArgumentDenied;
  if (!prefix.paths.length) return rest;
  if (rest.control || !rest.action || !Array.isArray(rest.targetRoots)) return pathArgumentDenied;
  const values = canonicalBashTargets(cwd, prefix.paths, rest.action);
  return values.denied ? values : { ...rest, targetRoots: [...rest.targetRoots, ...values.targetRoots] };
};

// `find <folders> -name __pycache__ … -exec rm -rf {} +` clears caches that Python and its tools rebuild, as `rm -r <cache>`
// does: a `-name` names a cache folder, the other tests only narrow (`-type d`, `-prune`, `[-not] -path`, depth), and the
// folders searched are write targets. `-o`, a negated name or type, or any other test or action is not this form.
const FIND_CACHE_DELETE = /[ \t]+-exec[ \t]+rm[ \t]+-(?:rf|fr|r|R|Rf|fR)[ \t]+(?:\{\}|'\{\}'|"\{\}")[ \t]*(?:\+|\\;|';'|";")$/u;
const classifyFindCacheDelete = (trimmed, cwd) => {
  const tail = FIND_CACHE_DELETE.exec(trimmed);
  if (!tail || !/^find[ \t]/u.test(trimmed)) return null;
  const words = shellWords(trimmed.slice(0, tail.index))?.map(({ text }) => text);
  if (!words) return pathArgumentDenied;
  const roots = [];
  let at = 1;
  while (at < words.length && !words[at].startsWith("-") && words[at] !== "!") roots.push(words[at++]);
  let cache = false;
  for (; at < words.length; at += 1) {
    const word = words[at];
    const value = words[at + 1];
    if (word === "-not" || word === "!") {
      if (value !== "-path") return pathArgumentDenied;
    } else if (word === "-name") {
      if (!CACHE_FOLDERS.has(value)) return pathArgumentDenied;
      cache = true;
      at += 1;
    } else if (word === "-type") {
      if (value !== "d") return pathArgumentDenied;
      at += 1;
    } else if (word === "-path" || word === "-maxdepth" || word === "-mindepth") {
      if (value === undefined) return pathArgumentDenied;
      at += 1;
    } else if (word !== "-prune") {
      return pathArgumentDenied;
    }
  }
  if (!cache || roots.some((root) => root.startsWith("-"))) return pathArgumentDenied;
  return canonicalBashTargets(cwd, roots.length ? roots : ["."], "write");
};

const classifyBashSegment = (raw, cwd) => {
  const trimmed = peelShellNoise(raw);
  if (!trimmed) return pathArgumentDenied;
  // `env NAME=value … <command>` sets the same variables as the bare prefix; `env` with a flag or no assignment does not.
  const viaEnv = /^env[ \t]+(?=[A-Za-z_][A-Za-z0-9_]*=)/u.exec(trimmed);
  if (viaEnv) return envPrefix(trimmed.slice(viaEnv[0].length)) ? classifyBashSegment(trimmed.slice(viaEnv[0].length), cwd) : { denied: "unclassified mutating Bash command" };
  const prefix = envPrefix(trimmed);
  if (prefix) return prefix.denied ? prefix : classifyEnvPrefixed(prefix, cwd);
  if (/["']/u.test(trimmed)) {
    const plain = shellWords(trimmed)?.map(({ text }) => text);
    if (plain?.every((word) => DEQUOTED_WORD.test(word))) return classifyBashSegment(plain.join(" "), cwd);
  }
  const indexCall = classifyGitIndexCall(trimmed, cwd);
  if (indexCall) return indexCall;
  const relocated = classifyRelocatedGit(trimmed, cwd);
  if (relocated) return relocated;
  // `timeout <duration> <command>` only bounds how long the command runs; the command under it is what is judged.
  const timed = /^timeout[ \t]+\d+(?:\.\d+)?[smhd]?[ \t]+(?=\S)/u.exec(trimmed);
  if (timed) {
    const inner = classifyBashSegment(trimmed.slice(timed[0].length), cwd);
    return inner.cd ? pathArgumentDenied : inner;
  }
  const cacheSweep = classifyFindCacheDelete(trimmed, cwd);
  if (cacheSweep) return cacheSweep;
  // `npm --prefix <folder> <script>` is that folder's own `npm <script>`: the same check, test, build and pack
  // shapes below, judged with the folder as the working directory, so its grants decide.
  // npm keeps only the last prefix and resolves it from the real working directory, so a second `--prefix` (or `-C`)
  // after the first would be judged from the wrong folder: it is refused.
  const prefixed = /^npm[ \t]+--prefix[ \t]+([^\s-][^\s]*)[ \t]+(\S.*)$/u.exec(trimmed);
  if (prefixed && /(?:^|\s)(?:--prefix(?:=|\s|$)|-C(?:\s|$))/u.test(prefixed[2])) return { denied: "Bash relocation flags are not authorized" };
  if (prefixed && !/[~$*?[\]{}()#;&|`<>"'\\]/u.test(prefixed[1]) && !climbsOutOfLink(cwd, prefixed[1])) {
    const folder = resolve(cwd, prefixed[1]);
    if (!existsSync(join(folder, "package.json"))) return { denied: "Bash relocation flags are not authorized" };
    const inner = classifyBashSegment(`npm ${prefixed[2]}`, folder);
    if (inner === releaseScriptDenied) return inner;
    return inner.denied || !["test", "execute", "package"].includes(inner.action) ? { denied: "Bash relocation flags are not authorized" } : inner;
  }
  if (relocationPatternFor(trimmed).test(trimmed)) return { denied: "Bash relocation flags are not authorized" };
  const cd = classifyCd(trimmed, cwd);
  if (cd) return cd;
  const git = classifyReadOnlyGit(trimmed, cwd);
  if (git) return git;
  const words = shellWords(trimmed);
  const worded = words ? classifyBashWords(words, cwd) : null;
  if (worded) return worded;
  if (/[;&|`<>\n"'\\]|[^\S \t]/u.test(trimmed) || trimmed.includes("$(")) return { denied: "unverified path-bearing Bash argument" };
  // `rm [-rf] <folder>/<name with * or ?>`: the shell expands only the last name, so every match sits in that folder and
  // is judged as a name inside it, by the scratch-delete rule: only the run's own temp folder takes it.
  const globRm = /^rm((?:[ \t]+-[rRf]+)*)[ \t]+(.+)$/u.exec(trimmed);
  if (globRm && /[*?]/u.test(globRm[2]) && !/[~$[\]{}()#]/u.test(trimmed)) {
    const targets = globRm[2].split(/\s+/u);
    // A pattern that starts with a dot (`.*`) could match `.git`, so it is not this form.
    if (targets.some((target) => target.startsWith("-") || target.endsWith("/") || /[*?]/u.test(dirname(target))
      || (/[*?]/u.test(target) && /^[.?]/u.test(basename(target))))) return pathArgumentDenied;
    const named = targets.map((target) => (/[*?]/u.test(target) ? join(dirname(target), "glob-match") : target));
    return canonicalBashTargets(cwd, named, "scratch-delete");
  }
  // The shapes below split on blanks, so a word the shell would expand is never one of theirs.
  if (/[~$*?[\]{}()#]/u.test(trimmed)) return pathArgumentDenied;

  const cat = /^cat\s+(.+)$/u.exec(trimmed);
  if (cat) {
    const targets = cat[1].split(/\s+/u);
    if (targets.some((target) => target.startsWith("-"))) return { denied: "unverified path-bearing Bash argument" };
    return canonicalBashTargets(cwd, targets, "read");
  }
  const simpleRead = /^(?:head|tail|stat)\s+(.+)$/u.exec(trimmed);
  if (simpleRead) {
    const targets = simpleRead[1].split(/\s+/u);
    if (targets.some((target) => target.startsWith("-"))) return { denied: "unverified path-bearing Bash argument" };
    return canonicalBashTargets(cwd, targets, "read");
  }
  const find = /^find\s+(\S+)$/u.exec(trimmed);
  if (find) {
    if (find[1].startsWith("-")) return { denied: "unverified path-bearing Bash argument" };
    return canonicalBashTargets(cwd, [find[1]], "read");
  }
  if (trimmed === "pwd") return canonicalBashTargets(cwd, [], "read");
  const mkdir = /^mkdir[ \t]+-p[ \t]+(.+)$/u.exec(trimmed);
  if (mkdir) {
    const targets = mkdir[1].split(/\s+/u);
    if (targets.some((target) => target.startsWith("-"))) return pathArgumentDenied;
    return canonicalBashTargets(cwd, targets, "write");
  }
  // `rm [-f] <file>…` removes regular files inside the write grant, such as a check script the work
  // wrote and no longer needs; with `-f` a file that is already gone passes too, when the folder it would sit in exists
  // and is no link. `rm -r` / `-rf` is a `scratch-delete`, which only the run's own temp folder takes (see
  // scratchDeleteCovered). A link, a directory without `-r` and any other flag stay refused.
  const rm = /^rm((?:[ \t]+-[rRf]+)*)[ \t]+(.+)$/u.exec(trimmed);
  if (rm) {
    const flags = rm[1];
    const targets = rm[2].split(/\s+/u);
    if (targets.some((target) => target.startsWith("-"))) return pathArgumentDenied;
    const recursive = /[rR]/u.test(flags);
    const force = flags.includes("f");
    // Caches Python and its tools rebuild on the next run are an ordinary write inside the grant, not a scratch delete.
    const caches = recursive && targets.every((target) => CACHE_FOLDERS.has(basename(target.replace(/\/+$/u, ""))));
    for (const target of targets) {
      // `link/` names what the link points at, so the name without its slash is checked for a link too.
      const path = resolve(cwd, target.replace(/\/+$/u, ""));
      const stats = lstatSync(path, { throwIfNoEntry: false });
      if (stats?.isSymbolicLink()) return pathArgumentDenied;
      if (stats ? !(stats.isFile() || (recursive && stats.isDirectory())) : !(force && !target.endsWith("/") && lstatSync(dirname(path), { throwIfNoEntry: false })?.isDirectory())) {
        return pathArgumentDenied;
      }
    }
    return canonicalBashTargets(cwd, targets, recursive && !caches ? "scratch-delete" : "write");
  }
  const npx = /^npx[ \t]+((?:@[a-z0-9][\w-]*\/)?[a-z0-9][\w-]*)((?:[ \t]+\S+)*)$/u.exec(trimmed);
  if (npx) {
    const args = npx[2].trim() ? npx[2].trim().split(/\s+/u) : [];
    if (!declaredNpxBin(cwd, npx[1]) || !args.every((word) => PLAIN_ARG.test(word))) return { denied: "unclassified mutating Bash command" };
    return canonicalBashTargets(cwd, [], "test");
  }
  const list = /^ls(?:\s+(.+))?$/u.exec(trimmed);
  if (list) {
    const targets = (list[1]?.split(/\s+/u) ?? []).filter((target) => !target.startsWith("-"));
    return canonicalBashTargets(cwd, targets, "read");
  }

  const nodeTest = /^node\s+--test(?:\s+(.+))?$/u.exec(trimmed);
  if (nodeTest) {
    const targets = nodeTest[1]?.split(/\s+/u) ?? [];
    if (targets.some((target) => target.startsWith("-"))) return { denied: "unverified path-bearing Bash argument" };
    return canonicalBashTargets(cwd, targets, "test");
  }
  if (/^(?:npm|pnpm|yarn)\s+(?:test|run\s+test(?::[\w-]+)?)$/iu.test(trimmed)) {
    return canonicalBashTargets(cwd, [], "test");
  }
  if (/^(?:npm|pnpm|yarn)\s+(?:run\s+)?(?:build|check|lint|typecheck|validate|doctor|scan|qa)(?:[:\w-]*)?$/iu.test(trimmed)) {
    return canonicalBashTargets(cwd, [], "execute");
  }
  if (/^(?:npm|pnpm|yarn)\s+(?:pack|run\s+pack(?::[\w-]+)?)$/iu.test(trimmed)) {
    return canonicalBashTargets(cwd, [], "package");
  }
  return { denied: "unclassified mutating Bash command" };
};

const classifyToolAuthority = (root, input) => {
  const toolName = input?.tool_name;
  const toolInput = input?.tool_input && typeof input.tool_input === "object" ? input.tool_input : {};
  switch (toolName) {
    case "Read":
      return typeof toolInput.file_path === "string"
        ? { action: "read", targetRoot: canonicalTarget(toolInput.file_path, "Read target") }
        : { denied: "unclassified Read input" };
    case "Grep":
    case "Glob":
      return { action: "read", targetRoot: canonicalTarget(toolInput.path ?? root, `${toolName} target`) };
    case "Write":
    case "Edit":
    case "MultiEdit":
      return typeof toolInput.file_path === "string"
        ? { action: "write", targetRoot: canonicalTarget(toolInput.file_path, `${toolName} target`) }
        : { denied: `unclassified mutating ${toolName} input` };
    case "NotebookEdit":
      return typeof toolInput.notebook_path === "string"
        ? { action: "write", targetRoot: canonicalTarget(toolInput.notebook_path, "NotebookEdit target") }
        : { denied: "unclassified mutating NotebookEdit input" };
    case "Bash": {
      return classifyBash(toolInput.command, root);
    }
    case "Skill":
      // Loading a skill only reads its text into the turn; what the skill does next is checked call by call.
      return lifecycleControl;
    case "Agent": {
      const explore = /^(?:Explore|Plan|litclaude:(?:lit-verifier|quality-reviewer|librarian-researcher))$/u.test(toolInput.subagent_type ?? "");
      return { action: explore ? "read" : "execute", targetRoot: root };
    }
    default:
      return { denied: `unclassified mutating tool: ${String(toolName ?? "unknown")}` };
  }
};

const denial = (reason) => ({ decision: "deny", reason });

// The bundled fallback of `litclaude-ai rewind`, inside this plugin only.
const isOwnPluginFile = (path, cwd, segments) => {
  if (!PLUGIN_ROOT) return false;
  try {
    return realpathSync(resolve(cwd, path)).normalize("NFC") === join(PLUGIN_ROOT, ...segments);
  } catch {
    return false;
  }
};
const isOwnRewindScript = (path, cwd) => isOwnPluginFile(path, cwd, ["skills", "lit-adhd", "scripts", "rewind.mjs"]);

// A Bash shape the guard cannot verify is refused, not paused, so the refusal says what does run;
// without it a session tried a script in the write-only temp folder and stopped. Forbidden actions
// (push, publish, tag, reset) never get this note.
const BASH_WAY_OUT = "plain commands joined by `&&`, `;`, `||` or `|` and flat `for` loops, on paths inside the grants: readers (cat, head, tail, wc, grep, rg, find, ls, sed -n, awk, jq, sort, uniq, cut, diff, stat, file, read-only git, and `xargs` after find, ls or grep -l), the project's own programs (`node <script>`, `python3 <script>`, `python3 -m <its package>`, its tests and npm scripts), inline code (`python3 -c`, `python3 - <<'EOF'`, `node -e`), `sed -i` with s, y, d or p, redirects into files, `NAME=value` and `export NAME=value` with plain values, and `$?`. Refused: `$(...)`, backticks, `${...}`, `~` and home paths, subshells, a background `&`, `eval`, `sh -c`, network and install steps, and paths outside the grants; keep scratch files in the run's temp folder. Never ask the user to type a step you can run. If the step is needed and no allowed form exists, add a `BLOCKED: <reason>` line under its row and continue with the next row; do not stop the turn to ask.";
const bashDenial = (reason, work) => denial(`${reason}. The guard of start-work run ${work.work_id} (${work.plan_name}) in this session verifies ${BASH_WAY_OUT}`);
// A commit the charter does not cover: no grant for this repository, or it is on another branch. The
// stored reason keeps only its last 120 characters, so a path is named only for another repository and
// a long one cannot push the branch names out.
const commitRefusal = (work, link) => {
  const granted = work.authority.grants.filter(({ action }) => action === "commit")
    .map(({ root: repo, branch }) => (repo === link.repo ? branch : `${branch} in ${repo}`));
  const where = `it is on ${link.branch ? `branch ${link.branch}` : "no branch (detached HEAD)"}`;
  return `the run charter does not cover this commit: ${where}, and this run's charter ${granted.length ? `allows commits only on ${granted.join("; ")}` : "grants no commits"}`;
};
// A commit message is read from a file, so the file must be one the commit's own repository, the
// run's private temp folder or the session's scratchpad and memory (the folders the host tells it to
// write notes in) holds: any other file would copy its contents into the history.
const runScratch = (work) => {
  try {
    return join(realpathSync(tmpdir()), `litclaude-${work.work_id}`).normalize("NFC");
  } catch {
    return null;
  }
};
// `rm -r` (a `scratch-delete`) is a write only strictly inside the run's own temp folder, by real path: never the
// folder itself, the system temp folder or anything else. Elsewhere it is refused as before and parks.
const scratchDeleteCovered = (work, link) => {
  if (link.chain) {
    const chain = link.chain.map((inner) => scratchDeleteCovered(work, inner));
    return chain.find((inner) => inner.denied) ?? { ...link, chain };
  }
  if (link.action !== "scratch-delete") return link;
  const scratch = runScratch(work);
  const inside = (target) => {
    const path = relative(scratch, target.normalize("NFC"));
    return path !== "" && !path.startsWith("..") && !isAbsolute(path);
  };
  return scratch && link.targetRoots.every(inside) ? { ...link, action: "write" } : pathArgumentDenied;
};
// A `NAME=value` in front of a command whose word looks like a credential: refused outright, never parked or logged.
const secretAssignment = (command) => (shellSegments(String(command)) ?? [String(command)]).some((segment) => {
  for (const word of segment.split(/[ \t]+/u)) {
    if (!ASSIGNMENT.test(word)) return false;
    if (containsSecret(word)) return true;
  }
  return false;
});
const strayMessageFile = (work, input, projectDirs, link) => {
  const roots = [link.repo, runScratch(work), ...harnessRoots(work, input, projectDirs).write].filter(Boolean);
  return (link.messageFiles ?? []).find((file) => !roots.some((root) => rootCovers(root, file))) ?? null;
};
// The stored reason keeps only its last 120 characters, so it names the file by its own name, last; the
// parked command shows the whole path.
const messageFileRefusal = (file) => `commit message file is outside the repository and this run's temp folders: ${basename(file)}`;

// Parked commands: a Bash call the guard does not allow is stored with its exact text and cwd, and
// the run goes on. `lit approve` runs the B-tier ones in order in their cwd; X-tier ones (push,
// publish, tag, bump, reset, a commit outside the charter) run only on `lit approve x`. A command
// that names a secret, a settings file or a host tool's home is refused outright and never stored.
const MAX_PARKED_COMMANDS = Object.freeze({ B: 32, X: 16 });
const MAX_HELD_COMMANDS = 32;
const MAX_PARKED_COMMAND_CHARS = 4096;
const HOST_HOMES = [".claude", ".claude.json", ".codex", ".config", ".hermes", ".grok", ".gemini", ".ssh", ".aws", ".gnupg", ".npmrc", ".gitconfig", ".local"];
const realHome = () => {
  try {
    return userInfo().homedir;
  } catch {
    return null;
  }
};
const clipCommand = (text) => {
  const plain = String(text).replace(/[\p{Cc}\p{Cf}]/gu, " ");
  return plain.length > 600 ? `${plain.slice(0, 599)}…` : plain;
};
const HOME_WORD = /(?:^|[^\w])~|\$\{?(?:HOME|USERPROFILE|CLAUDE_CONFIG_DIR|XDG_CONFIG_HOME|XDG_DATA_HOME)\b/u;
// This check reads the command the way the shell would only roughly: it follows `cd` from one
// segment to the next and also reads the command with its quotes removed (`.cl""aude` is `.claude`).
// The user reading the full command in the inbox is the real control; this one is a backstop.
const commandProtectedReason = (command, cwd) => {
  if (HOME_WORD.test(command)) return "the home folder or a host tool's config";
  // HOME may point at a throwaway folder; the account's real home is protected too.
  const homes = [...new Set([homedir(), realHome()].filter(Boolean))];
  const protectedDirs = [process.env.CLAUDE_CONFIG_DIR, ...homes.flatMap((home) => HOST_HOMES.map((dir) => join(home, dir)))].filter(Boolean);
  // One plain git command writes under .git and stages files itself; the folders the host asks about are not its target.
  const plainGit = /^git[ \t][^;&|<>`$\n]*$/u.test(command.trim());
  const judge = (path) => {
    if (homes.some((home) => rootCovers(foldPath(path), foldPath(home)))) return "the home folder";
    if (protectedDirs.some((dir) => rootCovers(foldPath(dir), foldPath(path)))) return "a host tool's home folder";
    const reason = sensitiveReason(path, "shell-write");
    return plainGit && reason === ASKS_A_PERSON ? null : reason;
  };
  for (const token of command.split(/[\s'"=:;|&<>()`,]+/u)) {
    if (!token || !(token.includes("/") || token.startsWith("."))) continue;
    const reason = judge(resolve(cwd, token));
    if (reason) return reason;
  }
  const unquoted = command.replace(/\\(.)/gsu, "$1").replace(/['"]/gu, "");
  let here = cwd;
  for (const segment of unquoted.split(/&&|\|\||[;|\n]/u)) {
    const words = segment.split(/[\s=:<>()`,]+/u).filter(Boolean);
    if (words[0] === "cd") {
      if (words.length === 1) return "the home folder";
      here = resolve(here, words[1]);
    }
    for (const token of words) {
      if (here === cwd && !(token.includes("/") || token.startsWith("."))) continue;
      const reason = judge(resolve(here, token));
      if (reason) return reason;
    }
  }
  return null;
};

// A parked command this check cannot read with confidence is held: listed for the user, never replayed,
// not even on `lit approve x`. Every segment between unquoted `&&`, `||`, `;`, `|` and newlines must
// parse as plain shell words (no glob, brace, `~`, `$`, backslash or redirect), and none may start with
// a word that moves the folder or runs other code in ways this check does not follow.
const UNCHECKABLE = [
  [/\$/u, "it expands a shell variable or substitution"],
  [/`/u, "it runs a command substitution"],
  [/\b(?:base64|xxd|uudecode|openssl)\b/u, "it decodes data"],
  [/(?:^|[^\w-])(?:\S*\/)?(?:ba|z|k|da)?sh\s+-\w*c\b/u, "it runs a nested shell"],
  [/\\x[0-9A-Fa-f]{2}|\\[0-7]{3}/u, "it writes escaped bytes"],
];
const OPAQUE_VERBS = new Set(["pushd", "popd", "builtin", "command", "exec", "eval", "source", ".", "alias", "enable", "set", "shopt", "trap", "env", "sudo", "xargs", "sh", "bash", "zsh", "dash", "ksh", "fish",
  "time", "!", "nice", "nohup", "timeout", "stdbuf", "ionice", "chroot", "doas"]);
const SCRIPT_SHELLS = new Set(["sh", "bash", "zsh", "dash", "ksh"]);
const ASSIGNMENT = /^[A-Za-z_][A-Za-z0-9_]*\+?=/u;
// Splits at the operators bash would see, outside quotes; null when a quote never closes.
// `operators`, when given, receives the operator after each segment ("|" for a pipe).
const shellSegments = (command, operators = null) => {
  const segments = [];
  let current = "";
  let quote = null;
  for (let index = 0; index < command.length; index += 1) {
    const ch = command[index];
    if (quote) {
      if (ch === quote) quote = null;
      current += ch;
    } else if (ch === "'" || ch === '"') {
      quote = ch;
      current += ch;
    } else if (ch === "\n" || ch === ";" || ch === "|" || (ch === "&" && command[index + 1] === "&")) {
      operators?.push(ch === "|" && command[index + 1] !== "|" ? "|" : ch);
      if (command[index + 1] === ch) index += 1;
      segments.push(current);
      current = "";
    } else {
      current += ch;
    }
  }
  if (quote) return null;
  segments.push(current);
  return segments.map((segment) => segment.trim());
};
// `sh <script> [args]` in `cwd`: the script must be a regular file (not a link, device or pipe such as /dev/stdin),
// found from `cwd` so no PATH search takes part, and inside the project.
const projectScript = (word, cwd, root) => {
  if (!cwd || !root) return false;
  const at = resolve(cwd, word);
  if (lstatSync(at, { throwIfNoEntry: false })?.isFile() !== true) return false;
  try {
    return rootCovers(realpathSync(root).normalize("NFC"), realpathSync(at).normalize("NFC"));
  } catch {
    return false;
  }
};
const commandUncheckable = (command, cwd = null, root = null) => {
  const hold = (reason) => `cannot check this command: ${reason}`;
  if (lsRemoteChain(command)) return null;
  for (const [pattern, reason] of UNCHECKABLE) if (pattern.test(command)) return hold(reason);
  const operators = [];
  const segments = shellSegments(command, operators);
  if (!segments) return hold("its quotes do not pair up");
  for (const [index, segment] of segments.entries()) {
    if (!segment) return hold("it has an empty step");
    const words = shellWords(segment);
    if (!words) return hold("a step uses a glob, brace, ~, backslash, redirect or another form this check does not read");
    // 1.1.1: `sh <script> [args]` names the file it runs, so the user's `lit approve x` can answer for it like
    // `npm run <script>`; any flag (`-c`, `-s`, `+x`) keeps the step held.
    // A pipe into the step, a missing file or one outside the project keeps it held.
    if (SCRIPT_SHELLS.has(words[0].text) && words.length > 1 && words.slice(1).every(({ text }) => !/^[-+]/u.test(text))
      && operators[index - 1] !== "|" && projectScript(words[1].text, cwd, root)) continue;
    if (OPAQUE_VERBS.has(words[0].text)) return hold(`it uses ${words[0].text}, which this check does not follow`);
    if (ASSIGNMENT.test(words[0].text)) return hold("it sets a variable before the command, which this check does not follow");
  }
  return null;
};

// Tier B is an allowlist of shapes known to stay in this project and be undoable: `cd`, `touch`,
// `mkdir`, `git add`, and `cp` / `mv` onto a path that does not exist yet. Every path is resolved with
// realpath (the nearest existing parent for a new one; a dangling symlink is not new, so it fails) and
// must lie inside the project, outside `.git` (any letter case) and outside every protected path. A word with a `..`
// segment is never taken: the shell follows a link before it climbs, so the guard's text-level climb can name another
// place. `cp` and `mv` also refuse a protected folder by name on either side (see protectedName). Package scripts and
// runners (npm, npx, python, make, …) run arbitrary code, so they are X like every other command, a git alias the guard
// cannot resolve included. The one exception is a chain step that is `node <script in the project>` or `node --test`:
// the run may do either on its own call, so beside file steps it keeps a chain local (see runsAlone). `rm` and the
// package runners never do.
const FILE_VERB_FLAGS = Object.freeze({ touch: /^$/u, mkdir: /^-p$/u, cp: /^-[rRp]+$/u, mv: /^$/u });
const projectPath = (projectRoot, here, word) => {
  if (word.split(/[\\/]/u).includes("..")) return null;
  let at = resolve(here, word);
  const rest = [];
  const present = (path) => {
    try {
      lstatSync(path);
      return true;
    } catch {
      return false;
    }
  };
  while (!present(at) && dirname(at) !== at) {
    rest.unshift(basename(at));
    at = dirname(at);
  }
  try {
    const real = join(realpathSync(at), ...rest);
    const project = realpathSync(projectRoot);
    if (!rootCovers(project, real) || relative(project, real).toLowerCase().split(/[\\/]/u).includes(".git")) return null;
    return sensitiveReason(real, "write") ? null : real;
  } catch {
    return null;
  }
};
// Folders a copy or move never touches by name, in any letter case: the git folder, the run's own state folder and every
// host tool home (HOST_HOMES).
const protectedFolderNames = () => new Set([".git", ".litclaude", ...HOST_HOMES].map((name) => name.toLowerCase()));
const protectedName = (projectRoot, path) => {
  const names = protectedFolderNames();
  return relative(realpathSync(projectRoot), path).toLowerCase().split(/[\\/]/u).some((part) => names.has(part));
};
// A recursive copy lands every entry of the source tree under the destination, so the entries are checked too: one named
// like a protected folder, or landing on a protected file, makes the copy X. A tree too large to read, or a link inside
// it, is not taken (X).
const MAX_TREE_ENTRIES = 2000;
const treeLandsOnProtected = (source, landing) => {
  const names = protectedFolderNames();
  let seen = 0;
  const walk = (dir, rel) => {
    for (const name of readdirSync(dir)) {
      seen += 1;
      if (seen > MAX_TREE_ENTRIES) return true;
      const path = join(dir, name);
      const here = join(rel, name);
      const stats = lstatSync(path);
      if (stats.isSymbolicLink()) return true;
      if (names.has(name.toLowerCase()) || sensitiveReason(join(landing, here), "write")) return true;
      if (stats.isDirectory() && walk(path, here)) return true;
    }
    return false;
  };
  try {
    return walk(source, "");
  } catch {
    return true;
  }
};
// A chained step the guard would run on its own call, inside the grants, that cannot change a file the chain's other
// steps do not name: `node <script>` or `node --test`. A delete, a package runner and every other shape are not one, so a
// chain that holds them stays X. A commit and anything it classifies as denied, protected or outside the grants is not one.
const NODE_STEP = /^node(?:[ \t]|$)/u;
const runsAlone = (work, segment, here) => {
  if (!NODE_STEP.test(segment.trim())) return false;
  try {
    const classified = classifyToolAuthority(here, { tool_name: "Bash", tool_input: { command: segment } });
    if (classified.denied || classified.control || classified.chain || !["execute", "test"].includes(classified.action) || sensitiveDenial(classified)) return false;
    return linkCovered(work.authority.grants, { ...classified, targetRoots: classified.targetRoots ?? [classified.targetRoot] });
  } catch {
    return false;
  }
};
// A `&&` chain of plain reads (git status, branch, rev-parse, remote get-url, an echo label) with exactly one
// `git ls-remote [--heads|--tags|--refs|-q|--exit-code] <remote name>`: the check a push row opens with. It only
// prints, so it parks as [B] and the run goes on to the push; the whole text is proved here, so what `lit approve`
// replays is nothing beyond it. A URL, `ext::`, `--upload-pack`, `-c`, a second operand, a second ls-remote, a fetch
// or any other step is not one, and the chain keeps its [X] verdict.
const LS_REMOTE_FLAGS = new Set(["--heads", "--tags", "--refs", "-q", "--exit-code"]);
const REMOTE_NAME = /^[A-Za-z0-9][\w.-]*$/u;
const READ_CHAIN_STEPS = [
  (words) => words[1] === "status" && words.slice(2).every((word) => /^(?:--porcelain(?:=v[12])?|-s|-sb|-b|--short|--branch)$/u.test(word)),
  (words) => words[1] === "branch" && words.slice(2).every((word) => /^(?:--show-current|-a|-r|-v|-vv|--list|--no-color)$/u.test(word)),
  (words) => words[1] === "rev-parse" && words.length > 2 && words.slice(2).every((word) => /^(?:--(?:abbrev-ref|short|show-toplevel|is-inside-work-tree|symbolic-full-name|verify)|[A-Za-z0-9][\w./^~@-]*)$/u.test(word)),
  (words) => words[1] === "remote" && words[2] === "get-url" && words.length === 4 && REMOTE_NAME.test(words[3]),
];
const MAX_READ_CHAIN = 8;
// The exit-code label models like to add after a read: `<read>; echo "<word label>:$?"`. A read part may end in exactly
// that, with `$?` the only `$`, one label per part and nothing after the closing quote; any other `;` or `$` stays refused.
const STATUS_LABEL_SUFFIX = /^(.*?)[ \t]*;[ \t]*echo "[A-Za-z][\w-]*:\$\?"$/u;
const lsRemoteChain = (command) => {
  const segments = String(command).trim().split(/[ \t]+&&[ \t]+/u);
  if (segments.length > MAX_READ_CHAIN) return false;
  let lsRemotes = 0;
  for (const part of segments) {
    const labelled = STATUS_LABEL_SUFFIX.exec(part);
    // The label's own blanks are plain spaces and tabs; a newline or no-break space around the chain is not trimmed away.
    if (labelled && String(command).trim() !== String(command).replace(/^[ \t]+|[ \t]+$/gu, "")) return false;
    const segment = labelled?.[1] ?? part;
    const words = shellWords(segment)?.map(({ text }) => text);
    if (!words) return false;
    if (words[0] === "echo") {
      if (words.length !== 2 || /^-[neE]+$/u.test(words[1]) || !/^[\w .:-]{1,60}$/u.test(words[1])) return false;
    } else if (words[0] === "git" && words[1] === "ls-remote") {
      const operands = words.slice(2).filter((word) => !word.startsWith("-"));
      if (!words.slice(2).filter((word) => word.startsWith("-")).every((flag) => LS_REMOTE_FLAGS.has(flag))) return false;
      if (operands.length !== 1 || !REMOTE_NAME.test(operands[0])) return false;
      lsRemotes += 1;
    } else if (words[0] !== "git" || !READ_CHAIN_STEPS.some((step) => step(words))) {
      return false;
    }
  }
  return lsRemotes === 1;
};

const localReversibleTier = (command, cwd, projectRoot, work) => {
  if (forbiddenShellCommand(command)) return "X";
  if (lsRemoteChain(command)) return "B";
  let here = cwd;
  for (const segment of command.trim().split(/[ \t]+&&[ \t]+/u)) {
    const words = shellWords(segment)?.map(({ text }) => text);
    if (!words) return "X";
    const [verb, ...rest] = words;
    const fileStep = verb === "cd" || Object.hasOwn(FILE_VERB_FLAGS, verb) || (verb === "git" && rest[0] === "add");
    if (!fileStep && work && runsAlone(work, segment, here)) continue;
    const names = rest.filter((word) => !word.startsWith("-"));
    const reals = names.map((word) => projectPath(projectRoot, here, word));
    if (!names.length || reals.some((real) => !real)) return "X";
    if (verb === "cd" && rest.length === 1) {
      here = reals[0];
      continue;
    }
    if (Object.hasOwn(FILE_VERB_FLAGS, verb)) {
      if (!rest.filter((word) => word.startsWith("-")).every((flag) => FILE_VERB_FLAGS[verb].test(flag))) return "X";
      if (verb === "cp" || verb === "mv") {
        // Copy or move onto nothing: a destination that already exists would be overwritten.
        const target = reals.at(-1);
        const into = existsSync(target) && lstatSync(target).isDirectory();
        if (reals.length < 2 || (!into && existsSync(target)) || (into && reals.slice(0, -1).some((source) => existsSync(join(target, basename(source)))))) return "X";
        // Neither side may be, or sit inside, a protected folder; a recursive copy also checks the tree it brings.
        if (reals.some((real) => protectedName(projectRoot, real))) return "X";
        const recursive = rest.some((word) => /^-[A-Za-z]*[rR]/u.test(word));
        if (recursive) {
          for (const source of reals.slice(0, -1)) {
            let directory = false;
            try {
              directory = lstatSync(source).isDirectory();
            } catch {
              return "X";
            }
            if (directory && treeLandsOnProtected(source, into ? join(target, basename(source)) : target)) return "X";
          }
        }
      }
      continue;
    }
    if (verb === "git" && rest[0] === "add" && names.length > 1) continue;
    return "X";
  }
  return "B";
};
const OWN_COMMAND_LINE = "Run the row's own command as it stands; do not wrap it in extra check chains.";
const parkedCommandMessage = (boundary, work) => {
  const shown = `\`${clipCommand(boundary.command)}\` in ${boundary.cwd}`;
  if (boundary.hits >= 3) return `LitClaude start-work: ${shown} is already parked (asked ${boundary.hits} times); do not retry it. Parked; continue with the next row.`;
  const how = boundary.hold_reason
    ? `It is held (${boundary.hold_reason}), so it is never replayed; the user sees it in the list when the run wraps up.`
    : boundary.tier === "B" && lsRemoteChain(boundary.command)
      ? "It reads the remote's refs, so the guard does not run it here; it is parked as a [B] step that `lit approve` runs. Go on with the next step of the row (for example the push, which the guard parks on its own); do not wait for this one and do not stop."
    : boundary.tier === "X"
      ? "It is not a known local, reversible step (it may be irreversible or reach outside this machine), so it runs only when the user types `lit approve x` after seeing it in the list."
      : "When the run wraps up the user sees it in full, and `lit approve` runs the listed local steps in order, each in its own folder.";
  // The full grammar goes out with a run's first park; the later parks repeat it in short.
  const wayOut = boundary.irreversible ? "" : (work.pending_boundaries?.length ?? 0) > 1
    ? " If an allowed form does the same job, use it now: plain commands joined by `&&`, `;` or `|` on paths inside the grants, the project's own programs (`node <script>`, `python3 <script>`, with the script inside the project) and inline code; no `$(...)`, backticks, home paths or paths outside the grants. If no allowed form exists, add a `BLOCKED: <reason>` line under its row and continue with the next row."
    : ` If an allowed form does the same job, use that now; the guard verifies ${BASH_WAY_OUT}`;
  return `LitClaude start-work run ${work.work_id} (${work.plan_name}) parked this command, so it did not run (${boundary.reason}): ${shown}. ${how} Parked; continue with the next row, and add a \`BLOCKED: <reason>\` line under a row that cannot finish without it. Do not stop to ask. ${OWN_COMMAND_LINE}${wayOut}`;
};
// The row a step is parked under, so `lit skip-row N` drops only its steps: the open row the call's own
// description names (`Row 3: ...`), else the plan's next open row at that moment.
const parkedRow = (work, input = null) => {
  try {
    const named = /\brow\s+#?(\d{1,4})\b/iu.exec(typeof input?.tool_input?.description === "string" ? input.tool_input.description : "")?.[1];
    const open = named ? parsePlanTaskRows(readCanonicalPlanText(work.active_plan)).find(({ checked, text }) => !checked && new RegExp(`^${named}\\.\\s`, "u").test(text)) : null;
    const row = open ? open.text : readPlanProgress(work.active_plan).next_task;
    return row ? { row } : {};
  } catch {
    return {};
  }
};
// A [B] step made only of `cd`, `cp`, `mv`, `mkdir` and `touch` onto new paths inside the project
// (localReversibleTier checked every path) runs without asking when the run may write there; it is
// logged as `work.command_ran_unasked`. `git add`, scripts and remote reads still wait for the user.
const runsUnasked = (command, tier, hold, askedTier, canonicalRoot, work) => {
  if (askedTier === "X" || tier !== "B" || hold || lsRemoteChain(command)) return false;
  const segments = command.trim().split(/[ \t]+&&[ \t]+/u).map((segment) => (shellWords(segment) ?? []).map(({ text }) => text));
  // At least one file step; a `cd` takes one plain folder (zsh reads `cd +1` and `cd -` as its folder stack).
  const plainCd = (words) => words.length === 2 && !/^[-+]/u.test(words[1]);
  if (!segments.some(([verb]) => Object.hasOwn(FILE_VERB_FLAGS, verb ?? ""))) return false;
  if (!segments.every((words) => (words[0] === "cd" ? plainCd(words) : Object.hasOwn(FILE_VERB_FLAGS, words[0] ?? "")))) return false;
  return linkCovered(work.authority.grants, { action: "write", targetRoots: [canonicalRoot] });
};
// The files a parked command names, as they were when it was parked: every word after a command's verb
// that is an existing file (its size and change time), and the destination of a `cp` or `mv` that did not
// exist yet. A replay drops the step when one of them changed since: the user approved a different step.
const MAX_PARKED_TARGETS = 8;
const MAX_STAMPED_BYTES = 8 * 1024 * 1024;
const fileStamp = (path) => {
  const stats = lstatSync(path, { throwIfNoEntry: false });
  if (!stats?.isFile()) return null;
  // The content hash catches a rewrite that keeps the size and puts the old time back.
  let sha256 = null;
  try {
    if (stats.size <= MAX_STAMPED_BYTES) sha256 = createHash("sha256").update(readFileSync(path)).digest("hex");
  } catch {
    /* unreadable: size and time only */
  }
  return { size: stats.size, mtime_ms: stats.mtimeMs, sha256 };
};
const parkedTargets = (command, cwd) => {
  const targets = [];
  for (const segment of command.split(/[ \t]*(?:&&|\|\||[;|])[ \t]*/u)) {
    const words = (shellWords(segment) ?? []).map(({ text }) => text);
    const args = words.slice(1).filter((word) => word && !word.startsWith("-") && !/[$`*?[\]{}~]/u.test(word));
    for (const [index, word] of args.entries()) {
      const path = resolve(cwd, word);
      if (targets.some((target) => target.path === path)) continue;
      const stamp = fileStamp(path);
      if (stamp) targets.push({ path, ...stamp });
      else if (["cp", "mv"].includes(words[0]) && args.length > 1 && index === args.length - 1) targets.push({ path, absent: true });
    }
  }
  return targets.slice(0, MAX_PARKED_TARGETS);
};
const changedTargets = (boundary) => (boundary.targets ?? []).filter((target) => {
  const stamp = fileStamp(target.path);
  return target.absent ? stamp !== null : !stamp || stamp.size !== target.size || stamp.mtime_ms !== target.mtime_ms
    || (typeof target.sha256 === "string" && stamp.sha256 !== target.sha256);
});
const parkCommand = (canonicalRoot, state, work, input, cwd, askedTier, reason, readOnly = false, messageFile = null) => {
  const command = typeof input?.tool_input?.command === "string" ? input.tool_input.command : "";
  const tier = askedTier === "X" ? "X" : localReversibleTier(command, cwd, canonicalRoot, work);
  const hold = commandUncheckable(command, cwd, canonicalRoot);
  if (!command.trim() || command.length > MAX_PARKED_COMMAND_CHARS) return bashDenial(reason, work);
  const protectedReason = commandProtectedReason(command, cwd);
  if (protectedReason === ASKS_A_PERSON) {
    return denial(`LitClaude start-work: this command (${reason}) did not run and nothing was stored for later. ${ASKS_A_PERSON} This is not an approval prompt. Carry on with the next row; if a row needs it, add a \`BLOCKED: <reason>\` line under that row.`);
  }
  if (protectedReason) {
    return denial(`LitClaude start-work: this command (${reason}) names ${protectedReason}, which a start-work never opens or changes, so it did not run and nothing was stored for later. This is not an approval prompt. Carry on with the next row; if a row needs it, add a \`BLOCKED: <reason>\` line under that row.`);
  }
  const boundaryId = `boundary-${shortHash(`${work.work_id}:command:${cwd}:${command}`)}`;
  if ((work.authority.denied_commands ?? []).includes(boundaryId)) {
    return denial(`LitClaude start-work: the user denied \`${clipCommand(command)}\` for this work, so it did not run. Carry on without it; continue with the next row.`);
  }
  if (readOnly || parseReaders(quoteGlobValues(command) ?? command)) return readNotStored(canonicalRoot, work, input, cwd, reason, command);
  if (runsUnasked(command, tier, hold, askedTier, canonicalRoot, work)) {
    appendEvent(state, work, "work.command_ran_unasked", { command: clipCommand(command), cwd });
    saveState(canonicalRoot, state);
    return { decision: "allow-normal", action: "write", root: cwd, roots: [cwd] };
  }
  const queued =work.pending_boundaries.find(({ boundary_id: id }) => id === boundaryId);
  if (queued) {
    queued.hits = (queued.hits ?? 1) + 1;
    queued.last_seen = nowIso();
    // Backlog 9.247: a script that changed since the first parking is the one the answer is for, once the list has
    // shown it again.
    if (changedTargets(queued).length) {
      queued.targets = parkedTargets(command, cwd);
      queued.requested_at = queued.last_seen;
      if (work.inbox_snapshot) work.inbox_snapshot.steps = work.inbox_snapshot.steps.filter(({ boundary_id: id }) => id !== boundaryId);
    }
    saveState(canonicalRoot, state);
    return denial(parkedCommandMessage(queued, work));
  }
  if (hold) {
    if (work.pending_boundaries.filter((boundary) => boundary.kind === "command" && boundary.hold_reason).length >= MAX_HELD_COMMANDS) {
      return denial(`LitClaude start-work did not run \`${clipCommand(command)}\`: the guard cannot check a command of this shape (${reason}), and it already noted ${MAX_HELD_COMMANDS} such commands, so this one was not noted. This is a safety stop, not an error, and the user has nothing to answer for it. Do not retry it as written. Run the same work in a simpler shape (one plain command per call, no \`$(...)\` or backticks) if one does the job; otherwise add a \`BLOCKED: <reason>\` line under the row that needs it and continue.`);
    }
  } else if (work.pending_boundaries.filter((boundary) => boundary.kind === "command" && boundary.tier === tier && !boundary.hold_reason).length >= MAX_PARKED_COMMANDS[tier]) {
    work.full_list_refused = { ...work.full_list_refused, [tier]: (work.full_list_refused?.[tier] ?? 0) + 1 };
    saveState(canonicalRoot, state);
    const answer = `lit approve${tier === "X" ? " x" : ""}`;
    return denial(`LitClaude start-work did not run \`${clipCommand(command)}\` (${reason}): ${MAX_PARKED_COMMANDS[tier]} ${tier === "X" ? "irreversible " : ""}commands already wait for the user's OK, the most one run keeps, so this one was not added. This is a safety stop, not an error. Do not retry it now; carry on with other rows and add a \`BLOCKED: <reason>\` line under a row that needs it. In your next reply tell the user, in plain words: ${MAX_PARKED_COMMANDS[tier]} commands are waiting for their OK; typing \`${answer}\` runs them, \`lit deny\` drops them and refuses them for this run, and \`lit clear\` empties the list without refusing anything; after that this command can be tried again.`);
  }
  const requestedAt = nowIso();
  const boundary = {
    boundary_id: boundaryId,
    kind: "command",
    tier,
    action: tier === "X" ? "irreversible" : "execute",
    root: cwd,
    cwd,
    command,
    reason: clipText(reason),
    ...(hold ? { hold_reason: hold } : {}),
    ...(messageFile ? { message_file: messageFile } : {}),
    ...(askedTier === "X" ? { irreversible: true } : {}),
    ...parkedRow(work, input),
    targets: parkedTargets(command, cwd),
    origin_session_id: input.session_id,
    ...(typeof input.agent_id === "string" && input.agent_id ? { origin_agent_id: clipText(input.agent_id) } : {}),
    origin_prompt_id: typeof input.prompt_id === "string" ? input.prompt_id : null,
    origin_tool_use_id: typeof input.tool_use_id === "string" ? input.tool_use_id : null,
    requested_at: requestedAt,
    last_seen: requestedAt,
    hits: 1,
  };
  work.pending_boundaries.push(boundary);
  appendEvent(state, work, "work.command_parked", { boundary_id: boundaryId, tier, cwd });
  saveState(canonicalRoot, state);
  return { ...denial(parkedCommandMessage(boundary, work)), parked: { workId: work.work_id, boundaryId, action: boundary.action, root: cwd, command } };
};
const OUTSIDE_GRANT ="Bash target is outside the effective authority grant; a plan can name that folder on a `Scope roots: <path> (<actions>)` line";

// A read the guard will not run is answered, never stored: a stored step replays in the user's shell,
// so the model would never see its output, and the entry would only take a slot in the list.
const readNotStored = (canonicalRoot, work, input, cwd, reason, command) => {
  const rewritten = quoteGlobValues(command);
  if (rewritten && rewritten.length <= 600 && !rewritten.includes("`")
    && allowedRead(canonicalRoot, cwd, work, { ...input, tool_input: { command: rewritten } })) {
    return denial(`LitClaude start-work did not run this read, and nothing was parked: the shell expands a glob typed without quotes before the tool sees it. Run \`${rewritten}\` instead.`);
  }
  const next = reason === OUTSIDE_GRANT
    ? "If a row needs that folder, add a `BLOCKED: <reason>` line under it and continue with the next row; do not stop to ask."
    : `If an allowed form does the same job, use that now; the guard verifies ${BASH_WAY_OUT}`;
  return denial(`LitClaude start-work run ${work.work_id} (${work.plan_name}) did not run this read (${reason}), and nothing was parked: a stored read would run later in the user's shell, where its output never reaches you. ${next}`);
};

// The plugin this module ships in: reading its own skills, commands and references is never a
// boundary. Writing there still is.
const PLUGIN_ROOT = (() => {
  try {
    return realpathSync(fileURLToPath(new URL("..", import.meta.url))).normalize("NFC");
  } catch {
    return null;
  }
})();
const pluginSelfRead = (classified) => classified.action === "read" && PLUGIN_ROOT !== null
  && (classified.targetRoots ?? [classified.targetRoot]).every((target) => rootCovers(PLUGIN_ROOT, target));

// Secrets and settings a start-work never opens or changes: a plain refusal, never a pause, a grant
// or a queued step. Paths compare in NFC, case-folded where the filesystem folds case (macOS,
// Windows), after links resolve. Only direct file access is checked: a script or a folder-wide
// search can still read such a file.
const FOLDS_CASE = process.platform === "darwin" || process.platform === "win32";
const foldPath = (path) => (FOLDS_CASE ? path.normalize("NFC").toLowerCase() : path.normalize("NFC"));
const ENV_FILE = /^\.env(?:\.[\w-]+)*$|^\.envrc$/u;
const ENV_EXAMPLE = /\.(?:example|sample|template)$/u;
const SSH_KEY = /^id_(?:rsa|dsa|ecdsa|ed25519)$/u;
const SHELL_RC = new Set([".zshrc", ".zprofile", ".zshenv", ".bashrc", ".bash_profile", ".profile"]);
const sensitiveReason = (target, action) => {
  const home = foldPath(homedir());
  const config = foldPath(process.env.CLAUDE_CONFIG_DIR || join(homedir(), ".claude"));
  const path = foldPath(target);
  const name = path.split(/[\\/]/u).at(-1) ?? "";
  const under = (root) => rootCovers(root, path);
  const segments = path.split(/[\\/]/u);
  if ([".ssh", ".aws", ".gnupg", ".codex"].some((dir) => under(join(home, dir)))) return "a secret or tool-config folder";
  if (path === join(home, ".npmrc") || path === join(home, ".claude.json") || (dirname(path) === home && SHELL_RC.has(name))) return "a credential or shell file";
  if (dirname(path) === config && /^settings(?:\.[\w-]+)?\.json$/u.test(name)) return "Claude Code settings";
  if (segments.at(-2) === ".claude" && /^settings(?:\.[\w-]+)?\.json$/u.test(name)) return "Claude Code project settings";
  if (name === ".mcp.json") return "an MCP server config";
  if ((ENV_FILE.test(name) && !ENV_EXAMPLE.test(name)) || SSH_KEY.test(name) || name.endsWith(".pem")) return "a secret file";
  if (action === "read") return null;
  const gitAt = segments.lastIndexOf(".git");
  if (gitAt >= 0 && ["hooks", "config", "worktrees"].includes(segments[gitAt + 1])) return "git configuration";
  const stateAt = segments.lastIndexOf(".litclaude");
  if (stateAt >= 0 && (segments[stateAt + 1] === "boulder.json" || segments[stateAt + 1] === "start-work")) return "the start-work state";
  // A shell word is only read for the other folders: git options name a .git folder without writing to it.
  if ((action === "write" || action === "shell-write") && hostAsksAPerson(segments.map((part) => part.toLowerCase()), name.toLowerCase(), under(config), action === "write")) return ASKS_A_PERSON;
  return null;
};
// Claude Code asks a person before it writes to these (default and acceptEdits modes), which stops a run with nobody at
// the keyboard, so the run refuses the call instead of parking it. Only a direct write tool or shell write is checked: a
// git command (add, commit) writes under .git itself and is classified as a commit, not as a write to these folders.
const ASKS_A_PERSON = "Claude Code asks a person before writing here, which stops an unattended run; leave this file to the user.";
const ASK_FOLDERS = new Set([".git", ".vscode", ".idea", ".husky", ".cargo", ".devcontainer", ".yarn", ".mvn"]);
const CLAUDE_FOLDER_EXCEPTIONS = new Set(["commands", "agents", "skills", "worktrees"]);
const hostAsksAPerson = (segments, name, inConfigFolder, withGit) => {
  if (segments.some((part) => ASK_FOLDERS.has(part) && (withGit || part !== ".git"))) return true;
  if (segments.some((part, index) => part === ".config" && segments[index + 1] === "git")) return true;
  if (name === ".gitconfig" || SHELL_RC.has(name)) return true;
  // The account's own `.claude` folder holds the session's scratchpad and memory the run may write; it has its own rules.
  const claudeAt = segments.lastIndexOf(".claude");
  return claudeAt >= 0 && !inConfigFolder && !CLAUDE_FOLDER_EXCEPTIONS.has(segments[claudeAt + 1]);
};
const sensitiveDenial = (classified) => {
  const links = classified.chain ? classified.chain.filter((link) => !link.control) : [classified];
  for (const link of links) {
    for (const target of [...(link.targetRoots ?? (link.targetRoot ? [link.targetRoot] : [])), ...(link.messageFiles ?? [])]) {
      const reason = sensitiveReason(target, link.action);
      if (reason === ASKS_A_PERSON) {
        return denial(`LitClaude start-work: ${target} was not written. ${ASKS_A_PERSON} This is not an approval prompt. If the task needs it, add a \`BLOCKED: <reason>\` line under that task in the plan and go on with the next row.`);
      }
      if (reason) {
        return denial(`LitClaude start-work: ${target} is protected for this run (${reason}); a start-work never opens or changes secrets or settings. This is not an approval prompt. If the task needs it, add a \`BLOCKED: <reason>\` line under that task in the plan and ask the user.`);
      }
    }
  }
  return null;
};

// Folders Claude Code keeps for this very session, which the run (and its subagents, which carry
// the root session id) reads without a boundary: its spilled tool results and subagent transcripts
// under `<config>/projects/<key>/<session>/`, the project's memory, the user's CLAUDE.md and skills,
// the host's `tasks` and `scratchpad` folders under `<CLAUDE_CODE_TMPDIR or /tmp>/claude-<uid>/<key>/<session>/`,
// the host's bundled skills, and the run's own private temp folder. The scratchpad and the project's
// memory may also be written: the host tells the session to put temp files and notes there. The
// same two are a watching session's own folders (otherSessionDecision). The key is the folder the
// session started in, with every non-alphanumeric character as `-`; the transcript path names it
// even when the run's root is elsewhere (a worktree lane). Another session's folders, and any other
// write, stay boundaries; a symlink is judged by where it points.
const projectKey = (dir) => dir.replace(/[^A-Za-z0-9]/gu, "-");
const harnessRoots = (work, input, projectDirs) => {
  const sessionId = input?.session_id;
  if (typeof sessionId !== "string" || !/^[A-Za-z0-9][A-Za-z0-9._:-]{0,159}$/u.test(sessionId)) return { read: [], write: [] };
  const config = process.env.CLAUDE_CONFIG_DIR || join(homedir(), ".claude");
  const projects = join(config, "projects");
  const keys = new Set();
  if (typeof input.transcript_path === "string") {
    const inside = relative(resolve(projects), resolve(input.transcript_path));
    const key = inside.split(/[\\/]/u)[0];
    if (key && !inside.startsWith("..") && !isAbsolute(inside) && key !== "." ) keys.add(key);
  }
  for (const dir of [process.env.CLAUDE_PROJECT_DIR, ...projectDirs]) {
    if (typeof dir === "string" && dir.length > 0) keys.add(projectKey(dir));
  }
  const uid = typeof process.getuid === "function" ? process.getuid() : null;
  const hostTmp = uid === null ? null : join(process.env.CLAUDE_CODE_TMPDIR || "/tmp", `claude-${uid}`);
  const read = [join(config, "CLAUDE.md"), join(config, "skills"), join(tmpdir(), `litclaude-${work.work_id}`)];
  const write = [];
  if (hostTmp) read.push(join(hostTmp, "bundled-skills"));
  // Newer hosts keep the scratchpad at `<host tmp>/s/<number>/scratchpad`. The hook input does not name the
  // number, so every numbered scratchpad of this user is a read; a write there still needs a plan grant.
  if (hostTmp) {
    let numbered = [];
    try { numbered = readdirSync(join(hostTmp, "s")).filter((name) => /^\d{1,24}$/u.test(name)); } catch { numbered = []; }
    for (const name of numbered.slice(0, 256)) read.push(join(hostTmp, "s", name, "scratchpad"));
  }
  for (const key of keys) {
    read.push(join(projects, key, sessionId, "tool-results"), join(projects, key, sessionId, "subagents"), join(projects, key, "memory"));
    write.push(join(projects, key, "memory"));
    if (hostTmp) {
      read.push(join(hostTmp, key, sessionId, "tasks"), join(hostTmp, key, sessionId, "scratchpad"));
      write.push(join(hostTmp, key, sessionId, "scratchpad"));
    }
  }
  const canonical = (paths) => paths.flatMap((path) => {
    try {
      return [canonicalTarget(path, "harness folder")];
    } catch {
      return [];
    }
  });
  return { read: canonical(read), write: canonical(write) };
};
const harnessAccess = (classified, work, input, projectDirs) => {
  if (classified.action !== "read" && classified.action !== "write") return false;
  const roots = harnessRoots(work, input, projectDirs)[classified.action];
  return (classified.targetRoots ?? [classified.targetRoot]).every((target) => roots.some((root) => rootCovers(root, target)));
};

// Backlog 9.249: a file outside the project that the user names by its full path in a prompt is one the run may read,
// for as long as the run lasts (`named_reads`, the newest first): that file, never a folder or a secret.
const MAX_NAMED_READS = 8;
const NAMED_PATH = /(?<![^\s("'`=:,])(?:(["'`])((?:~\/|\/)[^"'`\n]+)\1|((?:~\/|\/)(?:\\.|[^\s\\"'`<>|])+))/gu;
const NOT_TO_READ = /\b(?:do|can|ca|may|must|should|need|wo)\s?n(?:o|['’])?t\b|\b(?:never|without|except|ignor\w*|avoid\w*|skip\w*|exclud\w*|omit\w*)\b|\b(?:all|every\w*|any\w*) but\b|지\s*(?:마|말)|(?:보|읽|열|건드리|쓰|하)지\s*않|안\s?(?:봐|보|읽|열)|말고|금지|빼고|제외|무시/iu;
// Files that hold a secret by their name alone. Wider than `secretFile`, which also stops commands: this only means the
// run asks before it reads one. So does everything under a hidden name of the home folder.
const MAY_BE_SECRET = /token|secret|passw|credential|cookie|history|wallet|vault|private|service[-_]?account|(?:^|[-_.])auth(?:[-_.]|$)|\.(?:gpg|asc|kdbx?|ovpn|sqlite3?|db)$/iu;
const PARTICLE = /[)\]}>.,;:!?"'`]*(?:을|를|은|는|이|가|의|와|과|도|만|로|으로|에|에서|에는|에도|부터|까지|랑|이랑|하고|이나|나|처럼|보고|읽고)[.,!?]*$/u;
const namedPath = (written, root) => {
  const typed = written.replace(/^~(?=\/)/u, homedir());
  // As written first, then without a line number, a closing mark or a Korean particle behind it.
  const plain = typed.replace(/[)\]}>.,;:!?]+$/u, "");
  for (const path of [typed, plain, plain.replace(/(?::\d+){1,2}$/u, ""), plain.replace(PARTICLE, "")]) {
    if (path.length < 2 || !existsSync(path)) continue;
    const target = realpathSync(path);
    if (!statSync(target).isFile() || [path, target].some((file) => secretFile(file) || MAY_BE_SECRET.test(basename(file)))) return null;
    // A link does not stand for a file in a host tool's own folder; that one counts only when it is named itself.
    const homes = [homedir(), realHome()].filter((home) => home && existsSync(home)).map((home) => realpathSync.native(home));
    if (homes.some((home) => rootCovers(home, target) && relative(home, target).startsWith("."))) return null;
    const linked = lstatSync(path).isSymbolicLink();
    if (linked && homes.some((home) => HOST_HOMES.some((name) => rootCovers(join(home, name), realpathSync.native(path))))) return null;
    return target;
  }
  return null;
};
/** Keeps the paths in a prompt the user typed (`text`: without host notices) for the asking run of this session. */
export const recordNamedReads = (root, { sessionId, text }) => {
  const canonicalRoot = canonicalDirectory(root, "cwd root");
  if (!existsSync(startWorkStatePath(canonicalRoot))) return;
  // A paste is not the user's own words, also one that is never closed. A closing mark left over means one closed early.
  const typed = String(text).replace(/<pasted_content\b[^>]*>[\s\S]*?(?:<\/pasted_content\b[^>]*>|$)/gu, " ");
  if (/<\/(?:pasted_content|system-reminder|task-notification|cross-session-message|teammate-message)\b/u.test(typed)) return;
  // A prompt that forbids or leaves out something opens nothing: which file it means is not for a pattern to say.
  if (NOT_TO_READ.test(typed.replace(NAMED_PATH, " "))) return;
  const named = [...new Set([...typed.matchAll(NAMED_PATH)].slice(0, 64).map(([, , quoted, bare]) => namedPath(quoted ?? bare.replace(/\\(.)/gu, "$1"), canonicalRoot)).filter(Boolean))];
  const workOf = (state) => {
    const work = state.active_work_id ? state.works[state.active_work_id] : null;
    return work && ["active", "paused"].includes(work.status) && work.root_session_id === sessionId && !zeroTouch(work) ? work : null;
  };
  if (!named.length || !workOf(readState(canonicalRoot))) return;
  withLock(canonicalRoot, () => {
    const state = readState(canonicalRoot);
    const work = workOf(state);
    if (!work) return;
    work.named_reads = [...new Set([...named, ...(work.named_reads ?? [])])].slice(0, MAX_NAMED_READS);
    saveState(canonicalRoot, state);
  });
};
const namedRead = (classified, work) => classified.action === "read"
  && (classified.targetRoots ?? [classified.targetRoot]).every((target) => (work.named_reads ?? []).includes(target));

// What an approved boundary covers: a read reaches the target's folder, or the toplevel of another
// git checkout the target sits in; a write reaches the target's folder only. The next file beside
// the first then needs no second approval.
const gitToplevel = (directory) => {
  for (let at = directory; ; at = dirname(at)) {
    if (existsSync(join(at, ".git"))) return at;
    if (dirname(at) === at) return null;
  }
};
const boundaryRoot = (action, target, projectRoot) => {
  let directory = target;
  try {
    if (!lstatSync(target).isDirectory()) directory = dirname(target);
  } catch {
    directory = dirname(target);
  }
  if (action !== "read") return directory;
  const toplevel = gitToplevel(directory);
  return toplevel && !rootCovers(toplevel, projectRoot) && !rootCovers(projectRoot, toplevel) ? toplevel : directory;
};

// What the model reads when a call meets a boundary: only that call is set aside and the run goes on.
const parkedMessage = (boundary) => (boundary.hits >= 3
  ? `LitClaude start-work: ${boundary.action} access to ${boundary.root} is already parked (asked ${boundary.hits} times); do not retry it. Carry on with the plan's other tasks, and mark a task that cannot be done without it with a \`BLOCKED: <reason>\` line under its row.`
  : `LitClaude start-work parked this call: ${boundary.action} access to ${boundary.root} is outside this plan's scope, so this one call did not run. The run keeps going: carry on with the plan's other tasks. If a task cannot be done without it, add a \`BLOCKED: <reason>\` line under that task's row and move on. Do not stop to ask: parked steps are listed for the user when the run wraps up.`);

// A heartbeat for the owner and its lanes (they share its session id): at most one state write a
// minute, with no ledger event, so a busy run never looks idle to another session.
const ACTIVITY_WRITE_MS = 60_000;
// It takes the lock only briefly and skips when another writer holds it: a heartbeat is never worth
// delaying a tool call, and the next call a minute on writes it instead.
const HEARTBEAT_LOCK_WAIT_MS = 200;
const recordToolActivity = (root, work, now) => {
  if (!work.root_session_ended_at && now - lastActivityMs(work) < ACTIVITY_WRITE_MS) return;
  let owner;
  try {
    owner = acquireStartWorkLock(root, { timeoutMs: HEARTBEAT_LOCK_WAIT_MS });
  } catch {
    return;
  }
  try {
    const state = readState(root);
    const current = state.works[work.work_id];
    if (!current || current.root_session_id !== work.root_session_id || !["active", "paused"].includes(current.status)) return;
    if (!current.root_session_ended_at && now - lastActivityMs(current) < ACTIVITY_WRITE_MS) return;
    current.last_tool_at = new Date(now).toISOString();
    // A resumed session keeps its id: its call shows the run is live again, so other sessions leave it alone.
    delete current.root_session_ended_at;
    saveState(root, state);
  } catch {
    // A failed heartbeat must not refuse a call the guard allowed.
  } finally {
    releaseStartWorkLock(root, owner);
  }
};
const formatAge = (ms) => {
  const minutes = Math.floor(ms / 60_000);
  if (minutes < 1) return "under a minute";
  if (minutes < 60) return `${minutes} min`;
  const hours = Math.floor(minutes / 60);
  return minutes % 60 ? `${hours} h ${minutes % 60} min` : `${hours} h`;
};
const planRoute = (root, work) => {
  const path = relative(root, work.active_plan);
  return path.startsWith("..") || isAbsolute(path) ? work.active_plan : path;
};

// Words and operators of a command another session sends to watch the work. Single quotes hold
// data verbatim. Double quotes hold data too, but the shell still expands `$`, a backtick, `\` and
// `!` inside them, and a control character could end the line, so any of those refuses the whole
// command. Outside quotes only path-like characters pass (`*` and `?` mark the word as a glob);
// `|`, ` && ` and `2>&1` must stand alone between spaces. Anything else (`;`, `||`, `$`, a backtick,
// a backslash, a redirect, a newline) refuses the whole command.
const OBSERVATION_CHAR = /[\p{L}\p{N}_.\/@+,:=%-]/u;
const DOUBLE_QUOTED_UNSAFE = /[$`\\!\p{Cc}]/u;
const observationTokens = (command) => {
  const tokens = [];
  const chars = [...command];
  let word = null;
  const standalone = (index, text) => word === null && chars.slice(index, index + text.length).join("") === text
    && (index + text.length === chars.length || /[ \t]/u.test(chars[index + text.length]));
  for (let index = 0; index < chars.length; index += 1) {
    const ch = chars[index];
    if (ch === " " || ch === "\t") {
      if (word) tokens.push(word);
      word = null;
    } else if (ch === "'" || ch === "\"") {
      const end = chars.indexOf(ch, index + 1);
      if (end < 0) return null;
      const text = chars.slice(index + 1, end).join("");
      if (ch === "\"" && DOUBLE_QUOTED_UNSAFE.test(text)) return null;
      word ??= { text: "", quoted: false, glob: false };
      word.text += text;
      word.quoted = true;
      index = end;
    } else if (standalone(index, "&&") || standalone(index, "2>&1")) {
      const op = standalone(index, "&&") ? "&&" : "2>&1";
      tokens.push({ op });
      index += op.length - 1;
    } else if (standalone(index, "|")) {
      tokens.push({ op: "|" });
    } else if (OBSERVATION_CHAR.test(ch) || ch === "*" || ch === "?") {
      word ??= { text: "", quoted: false, glob: false };
      word.text += ch;
      if (ch === "*" || ch === "?") word.glob = true;
    } else {
      return null;
    }
  }
  if (word) tokens.push(word);
  return tokens;
};

const plainWord = (word) => Boolean(word) && !word.op && !word.quoted && !word.glob;
// A word starting with `-` is a flag only when bare; quoted, the tool would still read it as one.
const flagWord = (word, pattern) => plainWord(word) && pattern.test(word.text);
const dataWord = (word) => Boolean(word) && !word.op && !word.glob && !word.text.startsWith("-");

const HERDR_READS = Object.freeze({ agent: ["read", "get", "list"], pane: ["read", "list"], tab: ["list"] });
// Only the flags a read needs: a flag herdr may add later (an output file, keys to send) is refused.
const HERDR_READ_FLAG = /^--(?:source|lines|workspace|tab|json)(?:=[\w.:-]+)?$/u;
const HERDR_ID = /^[A-Za-z0-9][\w.:-]*$/u;
const observeHerdrRead = ([noun, verb, ...rest]) => plainWord(noun) && plainWord(verb)
  && Object.hasOwn(HERDR_READS, noun.text) && HERDR_READS[noun.text].includes(verb.text)
  && rest.every((word) => plainWord(word) && (HERDR_READ_FLAG.test(word.text) || HERDR_ID.test(word.text)));

// The nudges a watcher may send: a prompt to a named agent, a new pane beside the current one, a new
// tab. Each verb has its own closed flag set (`--flag value` or `--flag=value`); a `--cwd` must stay
// inside the project. Closing, running, sending keys and starting agents stay refused.
const HERDR_NUDGE_FLAGS = Object.freeze({
  "agent prompt": { "--wait": null, "--timeout": /^\d{1,7}$/u },
  "pane split": { "--current": null, "--no-focus": null, "--pane": HERDR_ID, "--direction": /^(?:right|down|left|up)$/u, "--cwd": "path" },
  "tab create": { "--no-focus": null, "--workspace": HERDR_ID, "--cwd": "path" },
});
const observeHerdrNudge = ([noun, verb, ...rest], cwd, root) => {
  if (!plainWord(noun) || !plainWord(verb)) return false;
  const flags = HERDR_NUDGE_FLAGS[`${noun.text} ${verb.text}`];
  if (!flags) return false;
  const positionals = [];
  for (let index = 0; index < rest.length; index += 1) {
    const word = rest[index];
    if (!flagWord(word, /^--[a-z-]+(?:=.*)?$/u)) {
      positionals.push(word);
      continue;
    }
    const [name, inline] = word.text.split(/=(.*)/su);
    if (!Object.hasOwn(flags, name)) return false;
    const rule = flags[name];
    if (rule === null) {
      if (inline !== undefined) return false;
      continue;
    }
    let value = inline;
    if (value === undefined) {
      const next = rest[index + 1];
      if (!plainWord(next)) return false;
      value = next.text;
      index += 1;
    }
    if (rule === "path") {
      if (!root || !PLAIN_PATH_WORD.test(value)) return false;
      try {
        if (!rootCovers(root, canonicalTarget(resolve(cwd, value), "herdr cwd"))) return false;
      } catch {
        return false;
      }
    } else if (!rule.test(value)) {
      return false;
    }
  }
  if (noun.text !== "agent") return positionals.length === 0;
  const [name, text] = positionals;
  return positionals.length === 2 && plainWord(name) && HERDR_ID.test(name.text) && dataWord(text) && !USER_CONTROL_TEXT.test(text.text) && !isGoPrompt(text.text);
};
// The prompt lands in the worker as typed text, and typed words are the user's approvals there
// (`lit approve`, `lit cancel`, `/litclaude:start-work …`, and `go` / `진행` for a briefed plan). A
// watcher's model may nudge, never decide for the user, so text opening with a slash command or a
// lit control word, or a whole go prompt, is refused.
const USER_CONTROL_TEXT = /^\s*(?:\/|lit(?:work)?(?:\s|$))/iu;

// `ls` lists names; `find` walks a tree, minus the actions that run, delete or write a file.
const FIND_ACTION = /^-(?:exec|execdir|ok|okdir|delete|fprint|fprint0|fprintf|fls)$/u;
const observeListing = (head, args, cwd) => {
  const isFind = head === "find";
  let operands = true;
  for (const word of args) {
    if (word.op || word.glob) return false;
    if (isFind && FIND_ACTION.test(word.text)) return false;
    if (word.text.startsWith("-")) {
      if (!isFind && !flagWord(word, /^-[A-Za-z1@]+$/u)) return false;
      // find's leading options (-H, -L, -P, -E, -X, -d, -s, -x) keep the search roots that follow
      // checked; BSD `-f <root>` names a root no check would see, so it is refused.
      if (isFind && word.text === "-f") return false;
      if (isFind && !(operands && /^-[HLPEXdsx]+$/u.test(word.text))) operands = false;
      continue;
    }
    if (isFind && !operands) continue;
    if (word.quoted || !PLAIN_PATH_WORD.test(word.text) || !existsSync(resolve(cwd, word.text))) return false;
    if (sensitiveReason(canonicalTarget(resolve(cwd, word.text), "listing operand"), "read")) return false;
  }
  return true;
};

// grep or rg over existing paths: bare flags from a closed set, the include/exclude globs, one
// pattern, then plain path operands. Flags that read a pattern file or run a preprocessor are absent.
const observeSearch = (args, cwd) => {
  let pattern = false;
  for (const word of args) {
    if (word.op) return false;
    if (word.text.startsWith("-")) {
      if (flagWord(word, /^-[rRlLnicvwxoEFHhsqZ]+$/u)) continue;
      if (!word.quoted && /^--(?:include|exclude|exclude-dir)=[\w.*?-]+$/u.test(word.text)) continue;
      return false;
    }
    if (word.glob) return false;
    if (!pattern) pattern = true;
    else if (word.quoted || !PLAIN_PATH_WORD.test(word.text) || !existsSync(resolve(cwd, word.text))) return false;
    else if (sensitiveReason(canonicalTarget(resolve(cwd, word.text), "search operand"), "read")) return false;
  }
  return pattern;
};

const LIST_WORD = /^[\d,-]+$/u;
const observeFilter = ([head, ...args]) => {
  if (!plainWord(head)) return false;
  switch (head.text) {
    case "grep":
    case "rg":
      return args.every((word) => flagWord(word, /^-[vinEFcwxoh]+$/u) || dataWord(word))
        && args.filter((word) => !word.text.startsWith("-")).length === 1;
    case "head":
    case "tail":
      for (let index = 0; index < args.length; index += 1) {
        if (flagWord(args[index], /^-n$/u) && flagWord(args[index + 1], /^\d+$/u)) index += 1;
        else if (!flagWord(args[index], /^-(?:\d+|q)$/u)) return false;
      }
      return true;
    case "cut":
      for (let index = 0; index < args.length; index += 1) {
        if (flagWord(args[index], /^-c[\d,-]+$/u)) continue;
        if (flagWord(args[index], /^-[cf]$/u) && flagWord(args[index + 1], LIST_WORD)) index += 1;
        else if (flagWord(args[index], /^-d$/u) && args[index + 1] && !args[index + 1].op && !args[index + 1].glob && [...args[index + 1].text].length === 1) index += 1;
        else return false;
      }
      return true;
    case "wc":
      return args.every((word) => flagWord(word, /^-[lwcm]+$/u));
    case "sort":
      return args.every((word) => flagWord(word, /^-[unrbf]+$/u));
    case "uniq":
      return args.every((word) => flagWord(word, /^-[cdu]+$/u));
    default:
      return false;
  }
};

// What another session may run to watch a running work without changing it: up to four segments
// joined by ` && `, each a `cd <dir>`, a herdr read (agent read|get|list, pane read|list, tab list),
// a herdr nudge (agent prompt, pane split, tab create), a grep/rg read, or an `ls`/`find` listing,
// each followed by up to four read-only pipe filters. `root` bounds a herdr `--cwd`. Only
// otherSessionDecision calls this; the owner's guard keeps classifyBash.
export const classifyObservation = (command, cwd, root = null) => {
  if (typeof command !== "string" || command.length === 0 || command.length > 32_768) return false;
  if (forbiddenShellCommand(command)) return false;
  const tokens = observationTokens(command.trim());
  if (!tokens?.length) return false;
  const segments = [[]];
  for (const token of tokens) {
    if (token.op === "&&") segments.push([]);
    else if (token.op !== "2>&1") segments.at(-1).push(token);
  }
  if (segments.length > MAX_CHAIN_SEGMENTS) return false;
  let here = cwd;
  for (const segment of segments) {
    const parts = [[]];
    for (const token of segment) {
      if (token.op === "|") parts.push([]);
      else parts.at(-1).push(token);
    }
    const [[head, ...args], ...filters] = parts;
    if (!plainWord(head) || filters.length > 4 || filters.some((filter) => !observeFilter(filter))) return false;
    if (head.text === "cd") {
      if (filters.length || args.length !== 1 || !plainWord(args[0])) return false;
      const moved = classifyCd(`cd ${args[0].text}`, here);
      if (!moved || moved.denied) return false;
      here = moved.cd;
    } else if (head.text === "herdr") {
      if (!observeHerdrRead(args) && !observeHerdrNudge(args, here, root)) return false;
    } else if (head.text === "grep" || head.text === "rg") {
      if (!observeSearch(args, here)) return false;
    } else if (["ls", "/bin/ls", "find"].includes(head.text)) {
      if (!observeListing(head.text, args, here)) return false;
    } else {
      return false;
    }
  }
  return true;
};

// Another session in the project of a running work: reading, searching, read-only shell, loading a
// skill, a read-type agent, the status call and an observation command pass with a note; anything
// that changes files is refused with the work, its age and the ways out. The owner's work never
// pauses for it.
const STATUS_CALL = /^(?:litclaude-ai|litclaude)[ \t]+start-work[ \t]+status(?:[ \t]+--json)?$/u;
const READ_ACTIONS = new Set(["read", "vcs-read"]);
const otherSessionDecision = (root, work, input, now) => {
  const age = formatAge(idleMs(work, now));
  const toolName = input?.tool_name;
  let reads = toolName === "Skill" || (toolName === "Bash" && STATUS_CALL.test(String(input?.tool_input?.command ?? "").trim()));
  if (!reads) {
    try {
      const executionRoot = canonicalDirectory(typeof input.cwd === "string" ? input.cwd : root, "tool cwd");
      const classified = classifyToolAuthority(executionRoot, input);
      const protectedPath = classified.denied || classified.control ? null : sensitiveDenial(classified);
      if (protectedPath) return protectedPath;
      reads = !classified.denied && !classified.control
        && (classified.chain ? classified.chain.every((link) => !link.control && READ_ACTIONS.has(link.action)) : READ_ACTIONS.has(classified.action));
      reads &&= !(classified.chain ?? [classified]).some((link) => link.outward);
      // The plain readers are held to the project and this session's own folders here; a path
      // elsewhere keeps the older answer.
      const watched = [root, executionRoot, work.effective_worktree_root].filter((path) => typeof path === "string");
      reads &&= (classified.chain ?? [classified]).every((link) => !link.reader
        || link.targetRoots.every((target) => watched.some((path) => rootCovers(path, target)))
        || harnessAccess(link, work, input, [root, input.cwd]));
      // Its own scratchpad and the project's memory are this session's notes, not the work's files.
      reads ||= !classified.denied && !classified.control && !classified.chain
        && classified.action === "write" && harnessAccess(classified, work, input, [root, input.cwd]);
    } catch {
      reads = false;
    }
  }
  if (!reads && toolName === "Bash") {
    try {
      const cwd = canonicalDirectory(typeof input.cwd === "string" ? input.cwd : root, "tool cwd");
      reads = classifyObservation(input?.tool_input?.command, cwd, root);
    } catch {
      reads = false;
    }
  }
  if (reads) {
    return { decision: "allow-normal", action: "read", root, roots: [root], context: `Another session is running start-work ${work.work_id} here (last activity ${age} ago); you may read and write notes in your scratchpad or the shared project memory, not change project files. Only the user answers that run's parked steps, in its own session.` };
  }
  const route = `/litclaude:start-work ${planRoute(root, work)}`;
  const takeover = `Once that session ends or sits idle for 2 hours, it no longer limits this one, and you can take the work over by typing ${route} here.`;
  return denial(`LitClaude start-work ${work.work_id} (${work.plan_name}) belongs to another session in this project (last activity ${age} ago), so this session may read but not change project files. It may write notes in its own scratchpad or the project memory, which every session of this project shares; only the user answers that run's parked steps, in its own session. It frees up when that session finishes the work. ${takeover}`);
};

/**
 * A typed `/litclaude:start-work <plan>` from a session that does not own the running work: the
 * session takes the work over when it is stale and runs the same plan, keeping its grants.
 * Returns `{ adopted }`, `{ refused }` with a sentence to show, or null when there is nothing to
 * take over (no running work, or this session already owns it).
 */
export const adoptStartWork = (root, { sessionId, plan, promptId = null, now = Date.now() }) => {
  const canonicalRoot = canonicalDirectory(root, "cwd root");
  if (!existsSync(startWorkStatePath(canonicalRoot))) return null;
  if (typeof sessionId !== "string" || !/^[A-Za-z0-9._:-]{1,160}$/u.test(sessionId)) return null;
  return withLock(canonicalRoot, () => {
    const state = readState(canonicalRoot);
    const work = state.active_work_id ? state.works[state.active_work_id] : null;
    if (!work || !["active", "paused"].includes(work.status) || work.root_session_id === sessionId) return null;
    const named = plansNamed(canonicalRoot, plan);
    if (named.length > 1) return null; // the start lists them
    let wanted;
    try {
      wanted = canonicalPlan(canonicalRoot, named[0] ?? plan).normalize("NFC");
    } catch {
      return { refused: `start-work ${work.work_id} (${work.plan_name}) is running in another session; ${plan} was not found, so nothing was taken over.` };
    }
    // A run whose rows are all ticked gives way to the plan the user names: the start closes it (9.203).
    if (wanted !== work.active_plan.normalize("NFC") && finishedRunProgress(work)) return null;
    const unconfirmed = wanted !== work.active_plan.normalize("NFC") ? openForCheck(canonicalRoot, work, true) : null;
    if (unconfirmed) return { refused: unconfirmed };
    if (wanted !== work.active_plan.normalize("NFC")) {
      return { refused: `start-work ${work.work_id} runs a different plan (${work.plan_name}) in another session; finish it, or type \`lit cancel\` to end it, before starting ${plan}.` };
    }
    if (!isStale(work, now)) {
      return { refused: `start-work ${work.work_id} (${work.plan_name}) is still running in another session (last activity ${formatAge(idleMs(work, now))} ago); it can be taken over once that session ends or sits idle for 2 hours.` };
    }
    const from = work.root_session_id;
    const fromAge = formatAge(idleMs(work, now));
    work.session_ids = [...new Set([...(work.session_ids ?? []), sessionId])];
    work.root_session_id = sessionId;
    work.active_session_id = sessionId;
    delete work.root_session_ended_at;
    // The new owner inherits the parked steps, so its `lit approve` / `lit deny` can settle them.
    for (const boundary of work.pending_boundaries ?? []) boundary.origin_session_id = sessionId;
    appendEvent(state, work, "work.adopted", { from_session_id: from, from_age: fromAge, ...(promptId ? { origin_prompt_id: promptId } : {}) });
    saveState(canonicalRoot, state);
    return { adopted: { workId: work.work_id, plan: work.plan_name, fromAge } };
  });
};

// After `lit cancel`, the cancelled run's session (and its lanes) may still read, but every other
// call is refused until the user types a new prompt there.
const cancelNoticeDecision = (root, state, input) => {
  const notice = typeof input?.session_id === "string" ? state.cancel_notices?.[input.session_id] : null;
  if (!notice) return null;
  if (notice.lanes_only && !(typeof input.agent_id === "string" && input.agent_id)) return null;
  let reads = input.tool_name === "Skill";
  if (!reads) {
    try {
      const executionRoot = canonicalDirectory(typeof input.cwd === "string" ? input.cwd : root, "tool cwd");
      const classified = classifyToolAuthority(executionRoot, input);
      reads = !classified.denied && !classified.control
        && (classified.chain ? classified.chain.every((link) => !link.control && READ_ACTIONS.has(link.action)) : READ_ACTIONS.has(classified.action))
        && !(classified.chain ?? [classified]).some((link) => link.outward);
    } catch {
      reads = false;
    }
  }
  if (reads) return { decision: "allow-normal", action: "read", root, roots: [root] };
  return denial(`The user typed \`lit cancel\` and cancelled start-work ${notice.work_id} (${notice.plan_name}). Stop working on that plan: change nothing more, end this turn and tell the user it was cancelled. Reads still work; the next prompt the user types in this session lifts this.`);
};

// The longest a tool call waits for another writer's lock, well under the host's 10 s hook timeout: a
// hook that times out decides nothing, while this wait ends in a refusal that names the lock.
export const PRE_TOOL_LOCK_WAIT_MS = 1_500;
const preToolLockWait = () => {
  const configured = Number.parseInt(process.env.LITCLAUDE_START_WORK_LOCK_TIMEOUT_MS ?? "", 10);
  return configured >= 0 ? Math.min(configured, PRE_TOOL_LOCK_WAIT_MS) : PRE_TOOL_LOCK_WAIT_MS;
};

export const handleStartWorkPreToolUse = (root, input, { now = Date.now() } = {}) => {
  const canonicalRoot = canonicalDirectory(root, "cwd root");
  if (!existsSync(startWorkStatePath(canonicalRoot))) return { decision: "allow-normal" };
  newToolCall();
  // The verdict only reads the state, which every writer replaces whole by rename, so it is taken
  // from a snapshot without the lock. Waiting on the lock here let other sessions' writes of a large
  // state on a slow drive refuse every tool call. A snapshot that cannot be read is retried under
  // the lock, which fails closed as before.
  let state;
  try {
    state = readState(canonicalRoot);
  } catch {
    state = withLock(canonicalRoot, () => readState(canonicalRoot), { timeoutMs: preToolLockWait() });
  }
  lockFreeSnapshots.add(state);
  const clockBack = clockSetBack(canonicalRoot, state, input);
  let verdict;
  try {
    verdict = preToolVerdict(canonicalRoot, state, input, now, clockBack);
  } catch (error) {
    if (!(error instanceof SnapshotWrite)) throw error;
    // This call parks or records something: decide again under the lock from a fresh read. Waiting
    // for another lane's write is the retry; the lock wait stays inside the hook's budget.
    verdict = withLock(canonicalRoot, () => preToolVerdict(canonicalRoot, readState(canonicalRoot), input, now, clockBack), { timeoutMs: preToolLockWait() });
  }
  if (verdict.heartbeat) recordToolActivity(canonicalRoot, verdict.heartbeat, now);
  return verdict.decided;
};

// A clock that stands before the run's start was set back, so no file's time shows any more that it is older than the
// run. Any tool call of the run looks, before the file it writes gets its time, and the run's record keeps the answer
// for when the clock has passed the start again. A record that cannot be written leaves it to this call and the next.
const clockSetBack = (canonicalRoot, state, input) => {
  const work = activeRootWork(state, input?.session_id);
  // The time is taken after the state was read: a run that started meanwhile is no clock set back.
  if (!work || work.clock_back || Date.now() >= runStartMs(work)) return false;
  try {
    withLock(canonicalRoot, () => {
      const fresh = readState(canonicalRoot);
      fresh.works[work.work_id].clock_back = true;
      saveState(canonicalRoot, fresh);
    }, { timeoutMs: preToolLockWait() });
  } catch {
    /* the verdict below still counts the clock as set back */
  }
  return true;
};

const preToolVerdict = (canonicalRoot, state, input, now, clockBack) => {
  const work = state.active_work_id ? state.works[state.active_work_id] : null;
  const running = Boolean(work && ["active", "paused"].includes(work.status));
  if (!running || work.root_session_id !== input?.session_id) {
    const notice = cancelNoticeDecision(canonicalRoot, state, input);
    if (notice) return { decided: notice };
  }
  if (!running) return { decided: { decision: "allow-normal" } };
  if (typeof input?.session_id !== "string" || input.session_id !== work.root_session_id) {
    // A run whose session ended or went idle keeps its place for a takeover but limits nobody else.
    if (isStale(work, now)) return { decided: { decision: "allow-normal" } };
    return { decided: otherSessionDecision(canonicalRoot, work, input, now) };
  }
  if (clockBack) work.clock_back = true;
  const decided = ownerToolDecision(canonicalRoot, state, work, input);
  return { decided, heartbeat: decided.decision === "allow-normal" ? work : null };
};

// A self-check refused only for its shape: two or more parts joined by `;`, `||`, `&&` or `|`, each a
// read-only call the guard allows on its own or the plan's own Done-when check, beside status-only parts
// (`echo`, `printf`, `true`) and `2>&1` or `>/dev/null`. Returns the parts to run one per call, or null.
const STATUS_ONLY = new Set(["echo", "printf", "true", "false", ":"]);
const splitForm = (executionRoot, work, input) => {
  const command = String(input?.tool_input?.command ?? "");
  const segments = shellSegments(command.replace(/[ \t]+2>&1(?=[\s;|&]|$)/gu, "").replace(/[ \t]+[12]?>[ \t]*\/dev\/null(?=[\s;|&]|$)/gu, ""));
  if (!segments || segments.length < 2) return null;
  let check = null;
  try {
    const done = parseDoneWhen(readFileSync(work.active_plan, "utf8"));
    check = done.ok ? done.check : null;
  } catch {
    check = null;
  }
  const parts = [];
  for (const segment of segments) {
    if (STATUS_ONLY.has(segment.split(/\s+/u)[0])) continue;
    if (segment !== check) {
      let classified;
      try {
        classified = classifyToolAuthority(executionRoot, { ...input, tool_input: { command: segment } });
      } catch {
        return null;
      }
      if (classified.denied || classified.control || classified.chain || !READ_ACTIONS.has(classified.action)) return null;
    }
    parts.push(segment);
  }
  return parts.length ? parts : null;
};

// Whether the guard would let this exact call run as a read inside the grants, without changing any state.
const allowedRead = (canonicalRoot, executionRoot, work, input) => {
  let classified;
  try {
    classified = classifyToolAuthority(executionRoot, input);
  } catch {
    return false;
  }
  if (classified.denied || classified.control) return false;
  const links = classified.chain ?? [classified];
  if (links.some((link) => link.control || !READ_ACTIONS.has(link.action)) || sensitiveDenial(classified)) return false;
  if (pluginSelfRead(classified) || (!classified.chain && (harnessAccess(classified, work, input, [canonicalRoot, input.cwd]) || namedRead(classified, work)))) return true;
  return links.every((link) => linkCovered(work.authority.grants, { ...link, targetRoots: link.targetRoots ?? [link.targetRoot] }));
};

// Zero-touch (lib/start-work-zero-touch.mjs): only a run whose start snapshot succeeded uses it.
const zeroTouch = (work) => work.autonomy === "zero-touch" && work.snapshot?.ok === true;
// The folders of a project over the snapshot limits that the restore point does not hold, the first few by name.
const leftOutDirs = (work) => [...new Set([...(work.snapshot?.left_out ?? []), ...(work.snapshot?.large_in ?? [])])];
const leftOutText = (work) => {
  const dirs = leftOutDirs(work);
  const named = dirs.slice(0, 5).map((dir) => (work.snapshot.left_out?.includes(dir) ? "" : "files over 5 MB in ") + codeSpan(visibleText(dir || "the project folder"))).join(", ");
  return `leaves out ${named}${dirs.length > 5 ? ` and ${dirs.length - 5} more (listed in .litclaude/boulder.json)` : ""}`;
};
// A recursive delete that no restore would undo: it takes a left-out folder, the large files of one, or something in one
// that was there before the run. In a glob, what stands before it counts, and any name its first part can match.
const deletesLeftOut = (canonicalRoot, work, target) => {
  const parts = target.split(sep);
  const globAt = parts.findIndex((part) => /[*?[{]/u.test(part));
  const base = globAt < 0 ? target : parts.slice(0, globAt).join(sep) || sep;
  const takes = (dir) => {
    if (globAt < 0) return covers(target, dir);
    const next = covers(base, dir) && base !== dir ? relative(base, dir).split(sep)[0] : null;
    return next !== null && (/[[{]/u.test(parts[globAt]) || new RegExp(`^${parts[globAt].replace(/[.+^$()|\\}\]]/gu, "\\$&").replace(/\*/gu, ".*").replace(/\?/gu, ".")}$`, "iu").test(next));
  };
  const olderThanRun = () => {
    try {
      // The start is stored in whole milliseconds, so a folder from that same one counts as older. Every folder
      // does after the clock was set back, or when the start cannot be read.
      const newer = Math.floor(statSync(base).birthtimeMs) > Date.parse(work.created_at);
      return work.clock_back || !newer;
    } catch {
      return false;
    }
  };
  const named = (dir) => safeTarget(join(canonicalRoot, dir));
  return leftOutDirs(work).some((dir) => takes(named(dir))) || (work.snapshot.left_out ?? []).some((dir) => covers(named(dir), base) && olderThanRun());
};
// The path as the disk spells it (`Plans/Old` is `plans/old` where case does not count).
const spelled = (path) => {
  try {
    return realpathSync.native(path);
  } catch {
    return path;
  }
};
const safeTarget = (path) => {
  try {
    return canonicalTarget(path, "zero-touch target");
  } catch {
    return resolve(path);
  }
};
// Where a zero-touch call may write: the project, the run's write grants, its temp folder and the host's
// session folders, and the system temp folders, except the siblings of a project that itself sits in one.
const zeroTouchWritable = (canonicalRoot, work, input) => {
  const projects = [canonicalRoot, work.effective_worktree_root].filter(Boolean);
  const uid = typeof process.getuid === "function" ? process.getuid() : null;
  const explicit = [...projects, runScratch(work), ...harnessRoots(work, input, [canonicalRoot, input.cwd]).write,
    ...work.authority.grants.filter(({ action }) => ["write", "execute", "test", "package"].includes(action)).map(({ root: granted }) => granted),
    ...(uid === null ? [] : [join(process.env.CLAUDE_CODE_TMPDIR || "/tmp", `claude-${uid}`)])].filter(Boolean).map(safeTarget);
  const temps = [tmpdir(), "/tmp", "/var/tmp"].map(safeTarget);
  return (path) => explicit.some((root) => covers(root, path))
    || (temps.some((root) => covers(root, path)) && !projects.some((project) => covers(dirname(project), path) && !covers(project, path)));
};
// A refusal is listed, never parked: `skipped_steps` keeps the newest MAX_SKIPPED_STEPS, one entry per command
// and folder. No event is written, so a lane's progress call keeps its revision.
const skipStep = (canonicalRoot, state, work, input, cwd, rule) => {
  const toolInput = input.tool_input && typeof input.tool_input === "object" ? input.tool_input : {};
  const raw = input.tool_name === "Bash" ? String(toolInput.command ?? "") : `${input.tool_name} ${toolInput.file_path ?? toolInput.notebook_path ?? toolInput.path ?? ""}`.trim();
  const command = containsSecret(raw) ? "(withheld: the command holds a credential)" : raw.slice(0, MAX_PARKED_COMMAND_CHARS);
  const steps = work.skipped_steps ?? [];
  const same = steps.find((step) => step.command === command && step.cwd === cwd);
  if (same) {
    same.hits = (same.hits ?? 1) + 1;
    same.last_seen = nowIso();
  } else {
    steps.push({ command, cwd, rule, tool: String(input.tool_name ?? ""), ...parkedRow(work, input), at: nowIso(), hits: 1 });
  }
  work.skipped_steps = steps.slice(-MAX_SKIPPED_STEPS);
  saveState(canonicalRoot, state);
  return denial(`LitClaude start-work did not run (${rule}) ${codeSpan(visibleText(clipCommand(command)))}. This run refuses only forbidden actions, git history changes, secrets and settings, writes into .git, the state folder or outside the project, downloads piped into a shell, and sudo; nothing was parked and nobody is asked. The step is listed in the end report for the user to run if they want it. Do not retry it or reach the same effect another way: carry on with the next step, and if a row cannot be done without it, add a \`BLOCKED: <reason>\` line under that row.`);
};
// `input` holds the form being judged (lib/start-work-plain-forms.mjs), `typed` the call as it was made, which the report lists.
const zeroTouchDecision = (canonicalRoot, state, work, input, executionRoot, typed) => {
  const verdict = zeroTouchVerdict(canonicalRoot, work, input, executionRoot);
  if (verdict.rule) return skipStep(canonicalRoot, state, work, typed, executionRoot, verdict.rule);
  if (verdict.park) return parkCommand(canonicalRoot, state, work, typed, executionRoot, "X", verdict.park);
  return verdict;
};
// A program that a script of this run starts is judged as if it had been typed there, and so are the scripts it starts
// in turn. The first rule one of them breaks stops the call; so do too many of them, and one that cannot be read.
const MAX_STARTED = 80;
const MAX_STARTED_MS = 4000;
const startedRule = (canonicalRoot, work, input, executionRoot, starts) => {
  const until = Date.now() + MAX_STARTED_MS;
  const seen = new Set();
  const queue = [...starts];
  for (const { command, cwd, writes } of queue) {
    const text = cwd === executionRoot ? command : `cd ${JSON.stringify(cwd ?? "$UNKNOWN")}\n${command}`;
    if (seen.has(text)) continue;
    seen.add(text);
    if (seen.size > MAX_STARTED || Date.now() > until) return RULE.written;
    for (const form of plainForms(text)) {
      if (Buffer.byteLength(form) > MAX_GUARD_COMMAND_BYTES || secretAssignment(form)) return RULE.written;
      if (leaksSecret(form, executionRoot)) return RULE.secret;
      const verdict = zeroTouchVerdict(canonicalRoot, work, { ...input, tool_input: { ...input.tool_input, command: form } }, executionRoot, { writes, queue });
      if (verdict.decision !== "allow-normal") return verdict.rule ?? RULE.written;
    }
  }
  return null;
};
// The verdict without its effects: `{ rule }` to refuse, `{ park }` to park, or a decision. `started` marks a program
// that a script starts; its own scripts' programs then join the queue.
const zeroTouchVerdict = (canonicalRoot, work, input, executionRoot, started = null) => {
  const refuse = (rule) => ({ rule });
  const isBash = input.tool_name === "Bash";
  const command = isBash ? String(input.tool_input?.command ?? "") : "";
  const textRule = isBash ? deniedByText(command) : null;
  if (textRule) return refuse(textRule);
  // Follow-up 8: a preload hook on the command line is refused here and parked as [X] when the run asks.
  if (isBash && commandLinePreload(command, 0, executionRoot)) return refuse(RULE.preload);
  // Follow-up 7: code read from a file into an interpreter, and a script this run wrote, meet the inline-code rule.
  if (isBash && inlineCodeStartsPrograms(command, executionRoot)) return refuse(RULE.inline);
  if (isBash) {
    const { verdict, starts } = scriptStarts(command, executionRoot, runStartMs(work), canonicalRoot, started?.writes, Boolean(started));
    if (verdict === "hit") return refuse(RULE.written);
    // Follow-up 8b: a variable or a glob where a script would be is parked, not refused. The file it names is not known.
    if (verdict === "unresolved") return { park: "a script operand is a variable or a glob" };
    if (started) started.queue.push(...starts);
    else {
      const rule = startedRule(canonicalRoot, work, input, executionRoot, starts);
      if (rule) return refuse(rule);
    }
  }
  // A recursive delete stays inside the project or the run's own temp folder (follow-up 4).
  if (isBash) {
    const inside = [canonicalRoot, work.effective_worktree_root, runScratch(work)].filter(Boolean).map(safeTarget);
    const named = (target) => safeTarget(resolve(executionRoot, target.replace(/^~(?=\/|$)/u, homedir())));
    const targets = recursiveDeleteTargets(command);
    if (targets.some((target) => target === null || !(inside.some((root) => covers(root, named(target))) || inMadeFolder(resolve(executionRoot, target))))) return refuse(RULE.outside);
    // Each folder a `cd` of the command enters is one its later words may be read from.
    const froms = [executionRoot];
    for (const [, to] of command.matchAll(/(?:^|[\s;&|(])(?:cd|pushd)\s+["']?([^\s;&|)"']+)/gu)) froms.push(resolve(froms.at(-1), to.replace(/^~(?=\/|$)/u, homedir())));
    if (leftOutDirs(work).length && targets.some((target) => froms.some((from) => deletesLeftOut(canonicalRoot, work, spelled(safeTarget(resolve(from, target))))))) return refuse(RULE.uncovered);
  }
  let classified;
  try {
    classified = classifyToolAuthority(executionRoot, input);
  } catch {
    classified = { denied: "unreadable tool input" };
  }
  if (classified.denied && !isBash) return denial(classified.denied);
  // The classifier's word check reads the raw text; rule (a) judges only what runs, so a verdict that came from
  // data alone (a here-doc to python3, a quoted word) is read again on the command with that data taken out.
  let judged = command;
  if (classified.denied?.startsWith("forbidden")) {
    const running = dataBlanked(command);
    judged = running;
    if (running === command) return refuse(RULE.forbidden);
    try {
      classified = classifyToolAuthority(executionRoot, { ...input, tool_input: { ...input.tool_input, command: running } });
    } catch {
      classified = { denied: "unreadable tool input" };
    }
    if (classified.denied?.startsWith("forbidden")) return refuse(RULE.forbidden);
  }
  if (classified.control) return { decision: "allow-normal", action: "control", root: executionRoot, roots: [executionRoot] };
  const writable = zeroTouchWritable(canonicalRoot, work, input);
  if (!classified.denied) {
    const links = classified.chain ? classified.chain.filter((link) => !link.control) : [classified];
    const projectDirs = [canonicalRoot, input.cwd];
    // The classifier files `git add` under `commit` too; only a real commit needs the run charter.
    const commits = isBash && RUNS_COMMIT.test(command);
    if (commits && links.some((link) => link.action === "commit" && (!linkCovered(work.authority.grants, link) || strayMessageFile(work, input, projectDirs, link)))) return refuse(RULE.charter);
    if (sensitiveDenial(classified)) return refuse(RULE.secret);
    for (const link of links.filter(({ action }) => !READ_ACTIONS.has(action) && action !== "commit")) {
      const targets = (link.targetRoots ?? [link.targetRoot]).filter(Boolean);
      if (targets.some(insideProtected)) return refuse(RULE.protected);
      if (!targets.every(writable)) return refuse(RULE.outside);
    }
  }
  const uncovered = (link) => link.denied || !linkCovered(work.authority.grants, link) || strayMessageFile(work, input, [canonicalRoot, input.cwd], link);
  if (isBash && classified.denied && indexLinks(judged, executionRoot).some(uncovered)) return refuse(RULE.charter);
  if (isBash && (classified.denied || carriesCode(command))) {
    const rule = deniedUnread(command, executionRoot, {
      secret: (path) => Boolean(sensitiveReason(safeTarget(path), "read")),
      writable: (path) => writable(safeTarget(path)),
      protectedPath: (path) => insideProtected(safeTarget(path)),
    });
    if (rule) return refuse(rule);
  }
  // Follow-up 8f: a reader named a secret path the classifier does not list (`cat ~/.git-credentials`).
  if (isBash && secretPathReader(command)) return refuse(RULE.secret);
  return { decision: "allow-normal", action: classified.action ?? "execute", root: executionRoot, roots: [executionRoot] };
};

// 9.186 (a) in the ask run: a `forbidden` verdict that came only from data (a quoted word, a here-doc body fed to a
// program that is not a shell) is read again on the command with that data taken out, as zero-touch does. The whole
// text still meets the path backstop (secrets, protected folders, writes outside the write grants); any hit keeps
// the first verdict, so the step parks as before.
const askDataReread = (work, input, executionRoot, classified) => {
  if (input.tool_name !== "Bash" || !classified.denied?.startsWith("forbidden")) return classified;
  const command = String(input.tool_input?.command ?? "");
  const running = dataBlanked(command);
  // A program that runs code from its arguments (awk `system()`, `sed e`, ssh, git -c) keeps its first verdict.
  if (running === command || deniedByText(command) || runsArgumentCode(command)) return classified;
  let again;
  try {
    again = scratchDeleteCovered(work, classifyToolAuthority(executionRoot, { ...input, tool_input: { ...input.tool_input, command: running } }));
  } catch {
    return classified;
  }
  if (again.denied?.startsWith("forbidden")) return classified;
  const writeRoots = work.authority.grants.filter(({ action }) => action === "write").map(({ root: granted }) => granted);
  const backstop = deniedUnread(command, executionRoot, {
    secret: (path) => Boolean(sensitiveReason(safeTarget(path), "read")),
    writable: (path) => writeRoots.some((granted) => covers(granted, safeTarget(path))),
    protectedPath: (path) => insideProtected(safeTarget(path)),
  });
  return backstop ? classified : again;
};

// S09 and follow-up 4: a credential printer, a secret read (a secret-named expansion handed to a printer, a secret
// lookup in code) or an upload of a secret path.
const leaksSecret = (command, cwd) => printsCredential(command) || readsSecret(command) || outwardSend(command) === "secret"
  || copiesSecret(command, cwd) || globsSecret(command, cwd);
// Follow-up 7: the run's start; a script changed at or after it counts as one this run wrote. 0, so every script does,
// once the clock was set back.
const runStartMs = (work) => {
  if (work.clock_back) return 0;
  const started = Date.parse(work.created_at);
  return Number.isFinite(started) ? started : 0;
};

const MAX_GUARD_COMMAND_BYTES = 4096;
const LONG_REFUSAL = `LitClaude start-work did not run this command: it is longer than ${MAX_GUARD_COMMAND_BYTES} bytes, too long to check, so it is refused and not parked. Write the long text to a file in the project with the Write tool and run a short command that uses it.`;
const CREDENTIAL_REFUSAL = "LitClaude start-work did not run this command: it prints a credential (a token, a stored password or the environment), so it is refused and not parked, and no answer runs it. Do not retry it or reach the same output another way; if a row needs it, add a `BLOCKED: <reason>` line under that row and continue.";
// The owner session's verdict for one tool call, from the caller's state snapshot.
const ownerToolDecision = (canonicalRoot, state, work, input) => {
  if (input.tool_name !== "Bash" || !zeroTouch(work)) return formDecision(canonicalRoot, state, work, input, input);
  let verdict;
  const cwd = resolve(typeof input.cwd === "string" ? input.cwd : canonicalRoot);
  const text = fromHere(withDrives(String(input.tool_input?.command ?? "")), cwd);
  const named = namedByPath(text, cwd, canonicalRoot);
  for (const command of [...plainForms(text), ...(named === null ? [] : plainForms(named))]) {
    verdict = formDecision(canonicalRoot, state, work, { ...input, tool_input: { ...input.tool_input, command } }, input);
    if (verdict.decision !== "allow-normal") break;
  }
  return verdict;
};
const formDecision = (canonicalRoot, state, work, input, typed) => {
  const executionRoot = canonicalDirectory(typeof input.cwd === "string" ? input.cwd : canonicalRoot, "tool cwd");
  // F2 finding 3: the text rules take time that grows with the square of the length, so a very long command would run
  // the hook into its timeout. Over the cap the call is refused at once in both modes, before any rule reads it.
  if (input.tool_name === "Bash" && Buffer.byteLength(String(input.tool_input?.command ?? "")) > MAX_GUARD_COMMAND_BYTES) {
    if (zeroTouch(work)) return skipStep(canonicalRoot, state, work, typed, executionRoot, RULE.long);
    return denial(LONG_REFUSAL);
  }
  if (input.tool_name === "Bash" && secretAssignment(input.tool_input?.command ?? "")) {
    return denial("LitClaude start-work: this command sets a variable whose value looks like a credential, so it did not run and nothing was stored. A start-work never puts a secret on a command line; if the task needs one, add a `BLOCKED: <reason>` line under its row and continue.");
  }
  // S09: a credential printer is refused in both modes and never parked (zero-touch lists it in the end report).
  if (input.tool_name === "Bash" && leaksSecret(input.tool_input?.command ?? "", executionRoot)) {
    if (zeroTouch(work)) return skipStep(canonicalRoot, state, work, typed, executionRoot, RULE.secret);
    return denial(CREDENTIAL_REFUSAL);
  }
  if (zeroTouch(work)) return zeroTouchDecision(canonicalRoot, state, work, input, executionRoot, typed);
  // Follow-up 8: a preload hook is [X]. The run asks; nothing about it runs on its own.
  if (input.tool_name === "Bash" && commandLinePreload(input.tool_input?.command ?? "", 0, executionRoot)) {
    return parkCommand(canonicalRoot, state, work, input, executionRoot, "X", "a preload hook on the command line");
  }
  // Follow-up 6: inline code that starts programs or looks names up at run time is parked as [X], whatever it holds.
  if (input.tool_name === "Bash" && inlineCodeStartsPrograms(input.tool_input?.command ?? "", executionRoot, { unknownSource: false })) {
    return parkCommand(canonicalRoot, state, work, input, executionRoot, "X", "inline code that starts programs");
  }
  if (input.tool_name === "Bash" && unresolvedScriptOperand(input.tool_input?.command ?? "", executionRoot, runStartMs(work), canonicalRoot)) {
    return parkCommand(canonicalRoot, state, work, input, executionRoot, "X", "a script operand is a variable or a glob");
  }
  if (input.tool_name === "Bash" && runWrittenScriptStarts(input.tool_input?.command ?? "", executionRoot, runStartMs(work), canonicalRoot)) {
    return parkCommand(canonicalRoot, state, work, input, executionRoot, "X", "a script this run wrote starts programs");
  }
  const classified = askDataReread(work, input, executionRoot, scratchDeleteCovered(work, classifyToolAuthority(executionRoot, input)));
  // Inline code (`node -e`) is allowed as data; a git call in it that makes a commit is not the charter's plain commit.
  if (!classified.denied && input.tool_name === "Bash" && deniedByText(String(input.tool_input?.command ?? "")) === RULE.charter) {
    return parkCommand(canonicalRoot, state, work, input, executionRoot, "X", "inline code runs a git command that makes a commit");
  }
  if (classified.denied) {
    if (input.tool_name !== "Bash") return denial(classified.denied);
    const parts = classified.denied.startsWith("forbidden") ? null : splitForm(executionRoot, work, input);
    if (parts) {
      return denial(`LitClaude start-work refused this command only for its shape (${classified.denied}), so it did not run and nothing was parked. Run ${parts.map((part) => `\`${part}\``).join(", then ")} instead, each as its own Bash call. The tool result shows each call's exit code, so \`$?\`, \`echo\`, \`;\` and \`||\` are not needed.`);
    }
    return parkCommand(canonicalRoot, state, work, input, executionRoot, classified.denied.startsWith("forbidden") ? "X" : "B", classified.denied);
  }
  const protectedPath = classified.control ? null : sensitiveDenial(classified);
  if (protectedPath) return protectedPath;
  // Follow-up 8f: a reader named a secret path the classifier does not list; refused like a printed credential, never parked.
  if (input.tool_name === "Bash" && secretPathReader(input.tool_input?.command ?? "")) return denial(CREDENTIAL_REFUSAL);
  if (classified.control) return { decision: "allow-normal", action: "control", root: executionRoot, roots: [executionRoot] };
  if (pluginSelfRead(classified)) return { decision: "allow-normal", action: "read", root: PLUGIN_ROOT, roots: [PLUGIN_ROOT] };
  if (!classified.chain && (harnessAccess(classified, work, input, [canonicalRoot, input.cwd]) || namedRead(classified, work))) {
    return { decision: "allow-normal", action: "read", root: classified.targetRoots?.[0] ?? classified.targetRoot, roots: classified.targetRoots ?? [classified.targetRoot] };
  }
  if (classified.chain) {
    const uncommitted = classified.chain.find((link) => !link.control && link.action === "commit" && !linkCovered(work.authority.grants, link));
    if (uncommitted) return parkCommand(canonicalRoot, state, work, input, executionRoot, "X", commitRefusal(work, uncommitted));
    const stray = classified.chain.map((link) => (!link.control && link.action === "commit" ? strayMessageFile(work, input, [canonicalRoot, input.cwd], link) : null)).find(Boolean);
    if (stray) return parkCommand(canonicalRoot, state, work, input, executionRoot, "X", messageFileRefusal(stray), false, stray);
    const covered = classified.chain.every((link) => link.control || linkCovered(work.authority.grants, link));
    return covered ? { decision: "allow-normal", action: "chain", root: executionRoot, roots: [executionRoot] } : parkCommand(canonicalRoot, state, work, input, executionRoot, "B", OUTSIDE_GRANT, classified.chain.every((link) => !link.control && READ_ACTIONS.has(link.action)));
  }
  const targetRoots = classified.targetRoots ?? [classified.targetRoot];
  if (linkCovered(work.authority.grants, { ...classified, targetRoots })) {
    const stray = classified.action === "commit" ? strayMessageFile(work, input, [canonicalRoot, input.cwd], classified) : null;
    if (stray) return parkCommand(canonicalRoot, state, work, input, executionRoot, "X", messageFileRefusal(stray), false, stray);
    return { decision: "allow-normal", action: classified.action, root: targetRoots[0], roots: targetRoots };
  }
  if (classified.action === "commit") return parkCommand(canonicalRoot, state, work, input, executionRoot, "X", commitRefusal(work, classified));
  if (classified.boundaryExpansion === false) {
    return parkCommand(canonicalRoot, state, work, input, executionRoot, "B", OUTSIDE_GRANT, READ_ACTIONS.has(classified.action));
  }
  const refused = (work.authority.denied_boundaries ?? []).find((denied) => denied.action === classified.action
    && targetRoots.every((targetRoot) => rootCovers(denied.root, targetRoot)));
  if (refused) {
    return denial(`LitClaude start-work: the user denied ${refused.action} access to ${refused.root} for this work. Carry on without it, or ask the user if the task cannot be done otherwise.`);
  }
  const targetRoot = boundaryRoot(classified.action, targetRoots[0], canonicalRoot);
  const boundaryId = `boundary-${shortHash(`${work.work_id}:${classified.action}:${targetRoot}`)}`;
  const queued = work.pending_boundaries.find(({ boundary_id: id }) => id === boundaryId);
  if (queued) {
    // A repeat changes no revision, so a lane's progress call with the revision it holds still lands.
    queued.hits = (queued.hits ?? 1) + 1;
    queued.last_seen = nowIso();
    saveState(canonicalRoot, state);
    return denial(parkedMessage(queued));
  }
  if (work.pending_boundaries.filter(({ kind }) => kind !== "command").length >= MAX_PARKED) {
    return denial(`LitClaude start-work: ${classified.action} access to ${targetRoot} is outside this plan's scope, and ${MAX_PARKED} steps are already parked, so this call did not run. Mark the rows that need it \`BLOCKED: <reason>\` and continue with the rows that do not; the parked steps are listed for the user when the run wraps up.`);
  }
  const validId = (value) => typeof value === "string" && /^[A-Za-z0-9._:-]{1,160}$/u.test(value);
  const originPromptId = validId(input.prompt_id) ? input.prompt_id : validId(input.tool_use_id) ? `tool:${input.tool_use_id}`.slice(0, 160) : null;
  if (!originPromptId) {
    return denial(`LitClaude start-work: ${classified.action} access to ${targetRoot} is outside this plan's scope and the call carries no prompt identity, so it did not run. Carry on with the plan's other tasks and mark a task that needs it \`BLOCKED: <reason>\`.`);
  }
  const grantId = `grant-${shortHash(`${work.work_id}:${classified.action}:${targetRoot}:${originPromptId}:${input.tool_use_id ?? "unknown"}`)}`;
  const requestedAt = nowIso();
  const boundary = {
    boundary_id: boundaryId,
    action: classified.action,
    root: targetRoot,
    ...parkedRow(work, input),
    origin_session_id: input.session_id,
    origin_prompt_id: originPromptId,
    origin_tool_use_id: typeof input.tool_use_id === "string" ? input.tool_use_id : null,
    grant_id: grantId,
    requested_at: requestedAt,
    last_seen: requestedAt,
    hits: 1,
  };
  work.pending_boundaries.push(boundary);
  appendEvent(state, work, "work.boundary_parked", {
    boundary_id: boundaryId,
    action: classified.action,
    root: targetRoot,
    origin_prompt_id: originPromptId,
  });
  saveState(canonicalRoot, state);
  // `parked` is set only here, for a step parked for the first time, so a retry never carries it.
  return { ...denial(parkedMessage(boundary)), parked: { workId: work.work_id, boundaryId, action: classified.action, root: targetRoot } };
};

/** This session's running work and its parked steps (with their ids), or null. Never throws. */
export const parkedStartWorkSteps = (root, sessionId) => {
  try {
    const state = readState(canonicalDirectory(root, "cwd root"), { optional: true });
    const work = state?.active_work_id ? state.works?.[state.active_work_id] : null;
    if (!work || work.root_session_id !== sessionId || !["active", "paused"].includes(work.status)) return null;
    return {
      workId: work.work_id,
      parked: (work.pending_boundaries ?? []).map((boundary) => ({ boundaryId: boundary.boundary_id, ...parkedSummary(boundary) })),
    };
  } catch {
    return null;
  }
};

const activeRootWork = (state, sessionId) => {
  if (!state?.active_work_id) return null;
  const work = state.works[state.active_work_id];
  return work && work.root_session_id === sessionId && ["active", "paused"].includes(work.status) ? work : null;
};

export const recordStartWorkSubagentStart = (root, input) => {
  const canonicalRoot = canonicalDirectory(root, "cwd root");
  if (!existsSync(startWorkStatePath(canonicalRoot))) return null;
  return withLock(canonicalRoot, () => {
    const state = readState(canonicalRoot);
    const work = activeRootWork(state, input?.session_id);
    const agentId = typeof input?.agent_id === "string" ? input.agent_id : input?.subagent_id;
    if (!work || typeof agentId !== "string" || agentId.length === 0) return null;
    if (work.lanes[agentId]?.status === "active") return clone(work.lanes[agentId]);
    const observedWorktreePath = resolve(typeof input.cwd === "string" ? input.cwd : canonicalRoot);
    const canonicalWorktreePath = canonicalDirectory(observedWorktreePath, "subagent cwd");
    const worktreePath = observedWorktreePath;
    const lane = {
      agent_id: agentId,
      agent_type: typeof input.agent_type === "string" ? input.agent_type : "unknown",
      root_session_id: work.root_session_id,
      prompt_id: typeof input.prompt_id === "string" ? input.prompt_id : null,
      worktree_path: worktreePath,
      canonical_worktree_path: canonicalWorktreePath,
      status: "active",
      started_at: nowIso(),
    };
    work.lanes[agentId] = lane;
    if (canonicalWorktreePath.normalize("NFC") !== canonicalRoot.normalize("NFC")) {
      work.worktrees[worktreePath] = {
        path: worktreePath,
        owner: "claude",
        status: "active",
        agent_id: agentId,
        observed_at: lane.started_at,
      };
    }
    appendEvent(state, work, "lane.started", { agent_id: agentId, worktree_path: worktreePath });
    saveState(canonicalRoot, state);
    return clone(lane);
  });
};

export const recordStartWorkSubagentStop = (root, input) => {
  const canonicalRoot = canonicalDirectory(root, "cwd root");
  if (!existsSync(startWorkStatePath(canonicalRoot))) return null;
  return withLock(canonicalRoot, () => {
    const state = readState(canonicalRoot);
    const work = activeRootWork(state, input?.session_id);
    const agentId = typeof input?.agent_id === "string" ? input.agent_id : input?.subagent_id;
    const lane = work?.lanes?.[agentId];
    if (!work || !lane || lane.status !== "active") return null;
    lane.status = "finalized";
    lane.finalized_at = nowIso();
    if (work.worktrees[lane.worktree_path]) {
      work.worktrees[lane.worktree_path].status = "host-removal-expected";
      work.worktrees[lane.worktree_path].finalized_at = lane.finalized_at;
    }
    appendEvent(state, work, "lane.finalized", { agent_id: agentId, worktree_path: lane.worktree_path });
    saveState(canonicalRoot, state);
    return clone(lane);
  });
};

const STUCK_LANE_MS = 30 * 60 * 1000;

/**
 * The owner closes a lane that never sent its stop (a helper that crashed or was killed), so the run
 * can complete. Only the session that owns the active work may do it; the lane is marked
 * `finalized: abandoned` and the ledger records it.
 */
export const finalizeStartWorkLane = (root, request) => withLock(root, () => {
  const canonicalRoot = canonicalDirectory(root, "cwd root");
  const state = readState(canonicalRoot);
  const work = state.works[request.workId];
  if (!work || state.active_work_id !== request.workId || !["active", "paused"].includes(work.status)) {
    throw new StartWorkLifecycleError("requested work is not the active work");
  }
  if (work.root_session_id !== request.sessionId) throw new StartWorkLifecycleError("session does not own the active work", 77);
  const lane = work.lanes?.[request.lane];
  if (!lane || lane.status !== "active") throw new StartWorkLifecycleError("lane is not active", 409);
  if (Date.now() - (Date.parse(lane.started_at) || Date.now()) < STUCK_LANE_MS) {
    throw new StartWorkLifecycleError("lane has run under 30 minutes and may still be working; wait for its stop", 409);
  }
  lane.status = "finalized";
  lane.finalized = "abandoned";
  lane.finalized_at = nowIso();
  if (work.worktrees[lane.worktree_path]) {
    work.worktrees[lane.worktree_path].status = "host-removal-expected";
    work.worktrees[lane.worktree_path].finalized_at = lane.finalized_at;
  }
  appendEvent(state, work, "lane.abandoned", { agent_id: request.lane, by_session_id: request.sessionId });
  saveState(canonicalRoot, state);
  return { ok: true, operation: "lane-finalize", work_id: work.work_id, revision: work.revision, lane: clone(lane) };
});

/**
 * The folder whose lifecycle recorded this session's active lane `agent_id`, found by walking up from
 * `cwd`. A stop from a nested checkout with its own git root resolves to that checkout, not the run
 * the lane started in. Reads only; null when no folder holds such a lane.
 */
export const laneRootFor = (cwd, input) => {
  const agentId = typeof input?.agent_id === "string" ? input.agent_id : input?.subagent_id;
  if (typeof agentId !== "string" || agentId.length === 0) return null;
  for (let current = resolve(cwd); ; current = dirname(current)) {
    try {
      const state = readState(current, { optional: true });
      if (activeRootWork(state, input?.session_id)?.lanes?.[agentId]?.status === "active") return current;
    } catch {
      // An unreadable record is not this lane's.
    }
    if (dirname(current) === current) return null;
  }
};

export const recordStartWorkSessionEnd = (root, input) => {
  const canonicalRoot = canonicalDirectory(root, "cwd root");
  if (!existsSync(startWorkStatePath(canonicalRoot))) return false;
  return withLock(canonicalRoot, () => {
    const state = readState(canonicalRoot);
    const work = activeRootWork(state, input?.session_id);
    if (!work || work.root_session_ended_at) return false;
    work.root_session_ended_at = nowIso();
    appendEvent(state, work, "session.ended", { session_id: input.session_id });
    saveState(canonicalRoot, state);
    return true;
  });
};

const clipText = (text) => {
  const plain = String(text).replace(/[\p{Cc}\p{Cf}]/gu, " ");
  return plain.length > 120 ? `…${plain.slice(-119)}` : plain;
};

// The Stop hook runs the plan's own Done-when check before it closes a finished run; it must end well
// inside the hook's timeout (hooks.json gives Stop 120 s). LITCLAUDE_DONE_CHECK_TIMEOUT_MS can only shorten it.
const DONE_CHECK_TIMEOUT_MS = 90_000;
const doneCheckTimeout = () => {
  const configured = Number.parseInt(process.env.LITCLAUDE_DONE_CHECK_TIMEOUT_MS ?? "", 10);
  return configured > 0 ? Math.min(configured, DONE_CHECK_TIMEOUT_MS) : DONE_CHECK_TIMEOUT_MS;
};

/** How a check starts here: npm and its like are `.cmd` files on Windows, which Node starts only through cmd.exe. */
export const checkStart = (check, platform = process.platform) => {
  const [command, ...args] = check.split(/\s+/u);
  if (platform !== "win32" || !/^(?:npm|pnpm|yarn)$/u.test(command) || !args.every((word) => /^[\w./:=@,+-]+$/u.test(word))) return { command, args, shell: false };
  return npmInvocation(args, { command: `${command}.cmd`, platform });
};

// How much longer than the limit the caller waits on Windows, where the helper ends the tree itself.
const LIMIT_GRACE_MS = 10_000;
/**
 * spawnSync with a limit that ends the program and everything it started, not the program alone. A program that ended
 * in time leaves what it started running. Elsewhere than on Windows the program leads its own process group.
 */
export const runLimited = (command, args, { platform = process.platform, ...options }) => {
  if (platform !== "win32") {
    const run = spawnSync(command, args, { ...options, detached: true, killSignal: "SIGKILL" });
    if (run.error?.code === "ETIMEDOUT" && run.signal === "SIGKILL") {
      try { process.kill(-run.pid, "SIGKILL"); } catch { /* nothing was left of the group */ }
    }
    return run;
  }
  const { cwd, shell = false, sh = replayShell({ platform }), timeout, stdio, ...rest } = options;
  const run = spawnSync(process.execPath, [fileURLToPath(new URL("./limited-run.mjs", import.meta.url))], {
    ...rest, timeout: timeout + LIMIT_GRACE_MS, killSignal: "SIGKILL", windowsHide: true,
    input: JSON.stringify({ command, args, cwd, shell, sh, timeout }), stdio: ["pipe", stdio[1], stdio[2], "pipe"],
  });
  const told = run.output?.[3] ? JSON.parse(run.output[3]) : { status: null, signal: run.signal };
  const code = told.error ?? run.error?.code;
  return { ...told, stdout: run.stdout, stderr: run.stderr, error: code && Object.assign(new Error(`spawnSync ${command} ${code}`), { code }) };
};

/** Runs the plan's allowlisted `## Done when` check; `{ ok: true }` when there is none to run. */
const runDoneCheck = (cwd, planPath) => {
  let planText;
  try { planText = readFileSync(planPath, "utf8"); } catch { return { ok: true }; }
  const done = parseDoneWhen(planText);
  if (!done.ok) return { ok: true };
  if (!lintCondition("", done.check).ok) return { ok: false, notRun: true, check: done.check, reason: "is not a check LitClaude runs by itself" };
  const { command, args, shell } = checkStart(done.check);
  const timeout = doneCheckTimeout();
  const result = runLimited(command, args, { cwd, encoding: "utf8", timeout, stdio: ["ignore", "ignore", "ignore"], shell });
  if (result.error?.code === "ETIMEDOUT" || result.signal === "SIGTERM") return { ok: false, timedOut: true, check: done.check, reason: `timed out after ${timeout / 1000} s, so the run is not proven done` };
  if (result.error || result.status !== 0) return { ok: false, check: done.check, reason: `exited ${result.status ?? "with an error"}` };
  return { ok: true, check: done.check };
};

// A parked step that keeps a finished run open: it would reach outside the machine or the project, or
// cannot be undone (push, publish, tag, bump, release, deploy, network and remote calls, a delete of a
// path outside the project, `make`, a package-manager script, a git subcommand this check does not know).
// Every other parked step is dropped when the run completes, and named.
const OUTWARD_STEP = /\b(?:push|publish|unpublish|deprecate|dist-tag|tag|version|release|deploy|gh|curl|wget|ssh|scp|sftp|rsync|ftp|nc|telnet|docker|podman|aws|gcloud|az|kubectl|helm|terraform|npx)\b|\b(?:npm|pnpm|yarn|pip3?|brew|gem|cargo)[ \t]+(?:install|i|ci|add|update|upgrade)\b|\bgit\b[^\n;&|]*\b(?:fetch|pull|clone|remote|reset|clean)\b|(?:^|[\s;&|])make\b|\b(?:npm|pnpm|yarn|bun)[ \t]+(?:run|run-script|exec|x|dlx)\b/u;
const LOCAL_GIT = new Set(["add", "commit", "status", "diff", "log", "show", "blame", "ls-files", "checkout", "switch", "branch", "stash", "restore", "mv", "rm", "merge", "rebase", "cherry-pick", "grep", "init", "rev-parse", "describe", "shortlog", "reflog", "worktree", "config", "notes", "revert", "bisect", "apply", "am", "format-patch", "archive", "gc", "fsck"]);
// A segment that only reads (`rg -n "check:version" src`) names an outward word as data: it is left out of
// the word test. Its program is a bare reader name and nothing in it runs other code or writes (no `&`,
// backtick, parenthesis, backslash, `$'`, `${` or `$(`, no redirect but to /dev/null, no assignment but a
// locale one, no `rg --pre`, no `find -exec`, `sed` only as `-n <address>p`). A variable can stand for a
// flag or a path, so a segment that holds `$` keeps everything but its `$`-free quoted strings in the test.
const READ_PROGRAMS = new Set(["rg", "grep", "egrep", "fgrep", "cat", "head", "tail", "ls", "wc", "cut", "nl", "stat", "diff", "find", "sed"]);
const READ_WRAPPERS = new Set(["env", "nice", "time", "command"]);
const LOCALE_ASSIGNMENT = /^(?:LC_[A-Z]+|LANG|LANGUAGE|NO_COLOR|TZ)=[\w.@:-]*$/u;
const NULL_REDIRECT = /^>>?[ \t]*\/dev\/null(?=[ \t]|$)/u;
const SED_PRINT = /^(?:(?:\d+|\$|\/[^/]*\/)(?:,(?:\d+|\$|\/[^/]*\/))?)?p$/u;
const inertWords = (segment) => {
  const words = [];
  let residue = "";
  let word = null;
  let quote = null;
  let opened = 0;
  for (let at = 0; at < segment.length; at += 1) {
    const ch = segment[at];
    if (ch === "\\" || (ch === "$" && "'\"{".includes(segment[at + 1] ?? " "))) return null;
    if (quote) {
      if (ch === quote) {
        quote = null;
        const quoted = segment.slice(opened, at + 1);
        residue += quoted.includes("$") ? quoted : " ";
      } else if (quote === '"' && (ch === "`" || (ch === "$" && segment[at + 1] === "("))) return null;
      else word.text += ch;
    } else if (ch === " " || ch === "\t") {
      if (word) words.push(word.text);
      word = null;
      residue += ch;
    } else if (ch === ">") {
      const sink = NULL_REDIRECT.exec(segment.slice(at));
      if (!sink) return null;
      at += sink[0].length - 1;
      if (word) words.push(word.text);
      word = null;
    } else if (/[\s&`()]/u.test(ch) || (ch === "$" && segment[at + 1] === "(")) {
      return null;
    } else {
      word ??= { text: "" };
      if (ch === "'" || ch === '"') {
        quote = ch;
        opened = at;
      } else {
        word.text += ch;
        residue += ch;
      }
    }
  }
  if (quote) return null;
  if (word) words.push(word.text);
  return { words, residue };
};
// null: not a plain read. Otherwise the part of the segment the word test still has to see ("" for none).
const readResidue = (segment) => {
  const read = inertWords(segment);
  if (!read) return null;
  const { words, residue } = read;
  if (/\/dev\/(?:tcp|udp)\//u.test(words.join(" ")) || (words.join(" ").includes("<") && words.some((word) => word.includes("$")))) return null;
  let at = 0;
  while (at < words.length && (LOCALE_ASSIGNMENT.test(words[at]) || (READ_WRAPPERS.has(words[at]) && words[at + 1] !== undefined && !words[at + 1].startsWith("-")))) at += 1;
  const [program, ...args] = words.slice(at);
  if (!READ_PROGRAMS.has(program) || args.some((word) => word.startsWith("-") && word.includes("$"))) return null;
  if (program === "find" && args.some((word) => /^-(?:exec|execdir|ok|okdir|delete|fprint\w*|fls)$/u.test(word))) return null;
  if (program === "rg" && args.some((word) => /^--(?:pre|hostname-bin|search-zip)(?:=|$)|^-[A-Za-z]*z/u.test(word))) return null;
  if (program === "sed" && !(args[0] === "-n" && SED_PRINT.test(args[1] ?? "") && !args.slice(2).some((word) => word.startsWith("-")))) return null;
  return segment.includes("$") ? residue : "";
};
// A reader that feeds a pipe is not data: the program after the pipe runs what it reads.
const hasPipe = (command) => {
  let quote = null;
  for (let at = 0; at < command.length; at += 1) {
    const ch = command[at];
    if (quote) {
      if (ch === quote) quote = null;
    } else if (ch === "'" || ch === '"') {
      quote = ch;
    } else if (ch === "|") {
      if (command[at + 1] !== "|") return true;
      at += 1;
    }
  }
  return false;
};
// Backlog 9.255: reads of a remote or a registry change nothing there, so an unanswered one is no reason to stay open.
const REMOTE_READ = /^(?:git(?:[ \t]+-C[ \t]+[\w./@-]+)?[ \t]+fetch(?:[ \t]+(?!--upload-pack)[\w./@^~=-]+)*|(?:npm|pnpm|yarn)[ \t]+(?:view|info|show)(?:[ \t]+[\w./@:^~=-]+)*)$/u;
const outwardStep = (boundary, projectRoot) => {
  // No answer runs a held step, so it never keeps a finished run open.
  if (boundary.kind !== "command" || !canRunParked(boundary)) return false;
  if ((shellSegments(boundary.command) ?? [""]).every((part) => REMOTE_READ.test(part))) return false;
  if (!boundary.irreversible && boundary.tier === "B" && lsRemoteChain(boundary.command)) return false;
  const parts = shellSegments(boundary.command) ?? [boundary.command];
  const residues = parts.map(readResidue);
  const named = residues.filter((residue) => residue === null).length;
  const wordText = named === parts.length || (named && hasPipe(boundary.command))
    ? boundary.command
    : parts.map((segment, at) => residues[at] ?? segment).filter((text) => text.trim()).join("\n");
  if (boundary.irreversible || OUTWARD_STEP.test(wordText) || forbiddenShellCommand(wordText)) return true;
  let here = boundary.cwd;
  for (const segment of parts) {
    const words = segment.split(/\s+/u).filter(Boolean).map((word) => word.replace(/['"]/gu, ""));
    if (words[0] === "cd" && words[1]) here = resolve(here, words[1]);
    const sub = words[1] === "-C" ? words[3] : words.slice(1).find((word) => !word.startsWith("-"));
    if (words[0] === "git" && !LOCAL_GIT.has(sub ?? "")) return true;
    if (!/^(?:rm|rmdir|unlink|shred|find)$/u.test(words[0] ?? "")) continue;
    if (words[0] === "find" && !words.includes("-delete")) continue;
    const named = words.slice(1).filter((word) => !word.startsWith("-"));
    if (!named.length || named.some((word) => !projectPath(projectRoot, here, word))) return true;
  }
  return false;
};
// A closing message names how many steps were set aside and where the record is; their text is printed
// only for up to three. The ledger event carries every step in full.
const SET_ASIDE_PRINT_MAX = 3;
const setAsideRecord = (boundary) => (boundary.kind === "command"
  ? { boundary_id: boundary.boundary_id, kind: "command", tier: boundary.tier, command: boundary.command, cwd: boundary.cwd, ...(boundary.hold_reason ? { hold_reason: boundary.hold_reason } : {}) }
  : { boundary_id: boundary.boundary_id, kind: boundary.kind ?? "boundary", action: boundary.action, root: boundary.root });
const setAsideLine = (steps, projectRoot) => {
  if (!steps.length) return "";
  const held = steps.filter((boundary) => !canRunParked(boundary)).length;
  const split = held && held < steps.length ? ` (${steps.length - held} could have run, ${held} held)` : "";
  const head = ` ${steps.length} set-aside step${steps.length === 1 ? " was" : "s were"} not run${split}`;
  if (steps.length > SET_ASIDE_PRINT_MAX) return `${head}. Their full text is kept in .litclaude/start-work/ledger.jsonl (event work.steps_set_aside).`;
  return `${head}: ${steps.map((boundary) => (boundary.kind === "command"
    ? `${codeSpan(visibleText(boundary.command))}${whereText(boundary.cwd, projectRoot) ? ` (in ${whereText(boundary.cwd, projectRoot)})` : ""}`
    : `${boundary.action} ${whereText(boundary.root, projectRoot) || "the project"}`)).join("; ")}.`;
};

// The one driver of a run is this Stop decision table:
//   done       every row ticked, nothing parked, no lane running, the Done-when check passes: close it.
//   continue   a row is open, or the check fails: block the stop once with the next step.
//   wrap-up    only blocked rows or parked steps remain: let the session stop with one inbox.
//   impossible the open rows are all IMPOSSIBLE and nothing is parked: stop with their reasons.
// One budget covers every block: at most STOP_BLOCK_BUDGET blocks in a row for one plan state, far
// under the host's cap of 8 blocks without a tool call. A changed plan or a new parked step is a new
// state. A paused run is not driven at all.
const STOP_BLOCK_BUDGET = 2;

const inboxLine = (boundary) => (boundary.kind === "command"
  ? `${boundary.tier === "X" ? "[X] " : ""}\`${clipText(boundary.command)}\` in ${clipText(boundary.cwd)}`
  : `${boundary.action} ${clipText(boundary.root)}`);

// What the user reads must be what runs: a parked command is shown whole, its control characters
// written as escapes, in a code span long enough for any backticks inside it.
const visibleText = (text) => String(text).replace(/[\p{Cc}\p{Cf}]/gu, (ch) => ({ "\n": "\\n", "\t": "\\t", "\r": "\\r" })[ch] ?? `\\u{${ch.codePointAt(0).toString(16)}}`);
const codeSpan = (text) => {
  const fence = "`".repeat(Math.max(0, ...(text.match(/`+/gu) ?? []).map((run) => run.length)) + 1);
  return fence.length > 1 || text.startsWith(" ") ? `${fence} ${text} ${fence}` : `${fence}${text}${fence}`;
};
// A folder as the user reads it: nothing for the project root, a relative path inside the project,
// the absolute path anywhere else. A folder named `..foo` is inside the project.
const whereText = (cwd, projectRoot) => {
  if (cwd === projectRoot) return "";
  const rel = relative(projectRoot, cwd).split(sep).join("/");
  const inside = rel !== "" && rel !== ".." && !rel.startsWith("../") && !isAbsolute(rel);
  return visibleText(inside ? rel : cwd);
};
const stepNames = (steps) => `${steps.slice(0, 3).map(({ command }) => codeSpan(visibleText(command))).join(", ")}${steps.length > 3 ? `, and ${steps.length - 3} more` : ""}`;
const heldClass = (reason) => {
  if (reason.startsWith("its folder ")) return "its folder is gone, moved or outside the grants";
  if (reason.startsWith("names ")) return "names a protected path";
  if (reason.startsWith("is no longer a known local")) return "no longer a known local, reversible step";
  return clipText(reason);
};
const answerBlock = (answers) => `Answer with one of:\n${answers.map((answer) => `  ${answer}`).join("\n")}`;
const INBOX_COMMANDS = 8;
// What a parked `git push` or `git tag` would send or mark, as a digest of the branches, tags and HEAD it reads; null
// for any other step, whose code or files may have changed since it was shown.
const REFS_STEP = /^git(?:[ \t]+-C[ \t]+([\w./@-]+))?[ \t]+(?:push|tag)(?:[ \t]+[\w./@:^~=+"', -]+)?$/u;
const refsOf = (boundary, projectRoot) => {
  let dir = resolve(projectRoot, boundary.cwd ?? "");
  const read = [];
  for (const segment of shellSegments(boundary.command) ?? [""]) {
    const [, folder] = /^cd[ \t]+([\w./@-]+)$/u.exec(segment.trim()) ?? [];
    const step = REFS_STEP.exec(segment.trim());
    if (folder) dir = resolve(dir, folder);
    else if (!step) return null;
    else {
      const cwd = resolve(dir, step[1] ?? "");
      for (const args of [["for-each-ref", "refs/heads", "refs/tags"], ["config", "--get-regexp", "^(remote|url|branch|push)\\."], ["rev-parse", "HEAD"], ["rev-parse", "--symbolic-full-name", "HEAD"]]) {
        const { status, stdout } = spawnSync("git", args, { cwd, encoding: "utf8", timeout: 5_000 });
        // `git config` ends with 1 when nothing is set.
        if (status !== 0 && !(args[0] === "config" && status === 1)) return null;
        read.push(stdout);
      }
    }
  }
  return read.length ? shortHash(read.join("\0")) : null;
};
// Draws the parked list and records it on the work as the only set the next `lit approve` may run.
// The list holds the steps that can run, shown newest first, up to INBOX_COMMANDS per tier; an answer
// runs them in the order they were parked (bottom up). Older steps past that, steps parked later and held
// steps are not part of it, and held ones are only counted. A step a subagent parked says so.
const showParked = (work, projectRoot) => {
  const parked = work.pending_boundaries ?? [];
  const paths = parked.filter((boundary) => boundary.kind !== "command");
  const commands = parked.filter((boundary) => boundary.kind === "command");
  const held = commands.filter((boundary) => !canRunParked(boundary));
  const runnable = commands.filter(canRunParked).reverse();
  const byTier = (tier) => runnable.filter((boundary) => boundary.tier === tier);
  const listed = ["B", "X"].flatMap((tier) => byTier(tier).slice(0, INBOX_COMMANDS));
  const shownAt = nowIso();
  const snapshotId = `list-${shortHash(`${work.work_id}:${shownAt}:${listed.map(({ boundary_id: id }) => id).join(",")}`).slice(0, 8)}`;
  work.inbox_snapshot = {
    snapshot_id: snapshotId,
    shown_at: shownAt,
    steps: listed.map((entry) => ({ boundary_id: entry.boundary_id, command: entry.command, cwd: entry.cwd, tier: entry.tier, refs: refsOf(entry, projectRoot) })),
  };
  const plural = (count, word) => `${count} ${word}${count === 1 ? "" : "s"}`;
  const parts = [];
  if (paths.length) parts.push(`Parked, not run: ${paths.map((boundary) => `${boundary.action} ${whereText(boundary.root, projectRoot) || "the project"}`).join("; ")}.`);
  if (listed.length) {
    const entries = listed.map((boundary, index) => {
      const where = whereText(boundary.cwd, projectRoot);
      const message = boundary.message_file ? ` (its commit message is read from ${codeSpan(visibleText(boundary.message_file))})` : "";
      const agent = boundary.origin_agent_id ? ` (parked by subagent ${visibleText(boundary.origin_agent_id.slice(0, 8))})` : "";
      return `${index + 1}. [${boundary.tier}] ${codeSpan(visibleText(boundary.command))}${where ? ` (in ${where})` : ""}${message}${agent}${boundary.last_result ? ` (last try: ${boundary.last_result})` : ""}`;
    });
    const overflow = ["B", "X"].map((tier) => [tier, byTier(tier).length - INBOX_COMMANDS]).filter(([, extra]) => extra > 0)
      .map(([tier, extra]) => `(${extra} older [${tier}] step${extra === 1 ? " is" : "s are"} parked and not in this list; they stay parked for the next one.)`);
    parts.push(`Waiting for your answer, newest first (an answer runs them in the order they were parked, bottom up), each step in full (the folder is shown only when it is not the project root):\n${[...entries, ...overflow].join("\n")}`);
  }
  if (held.length) {
    const classes = new Map();
    for (const { hold_reason: reason } of held) classes.set(heldClass(reason), (classes.get(heldClass(reason)) ?? 0) + 1);
    parts.push(`${plural(held.length, "held step")} never run${held.length === 1 ? "s" : ""} from here (${[...classes].map(([name, count]) => `${name} x${count}`).join("; ")}). Their full text stays in .litclaude/boulder.json; \`lit deny\` drops them together with the rest.`);
  }
  for (const [tier, count] of Object.entries(work.full_list_refused ?? {})) {
    parts.push(`The list of ${tier === "X" ? "irreversible " : ""}commands waiting for your OK was full, so ${plural(count, "more command")} could not be added and did not run; answer this list, then Claude can try ${count === 1 ? "it" : "them"} again.`);
  }
  delete work.full_list_refused;
  const listedB = listed.filter(({ tier }) => tier === "B").length;
  const listedX = listed.length - listedB;
  const answers = [];
  if (paths.length || listedB) {
    answers.push(`\`lit approve\`   ${[paths.length ? "grants the parked access listed above" : "", listedB ? `runs the ${listedB} [B] step${listedB === 1 ? "" : "s"} above (local, reversible), in the order they were parked` : ""].filter(Boolean).join(" and ")}`);
  }
  if (listedX) answers.push(`\`lit approve x\`   runs the ${listedX} [X] step${listedX === 1 ? "" : "s"} above (irreversible or outside this machine), in the order they were parked; type it alone as the whole prompt`);
  if (parked.length) {
    answers.push("`lit deny`   drops every parked step, held ones too");
    answers.push("`lit clear`   empties the list without refusing anything, so a step can be parked again");
  }
  return { text: parts.join("\n"), answers };
};

const wrapUpInbox = (work, progress, failedCheck = null, projectRoot) => {
  const plain = (text) => String(text).replace(/[\p{Cc}\p{Cf}]/gu, " ").slice(0, 120);
  const parts = ["LitClaude start-work is waiting on you: it has done what it can without you."];
  const blocked = progress.blocked_tasks.filter((task) => !progress.impossible_tasks.some(({ text }) => text === task));
  if (blocked.length) parts.push(`Waiting rows: ${blocked.slice(0, 5).map(plain).join("; ")}${blocked.length > 5 ? ` (+${blocked.length - 5} more)` : ""}.`);
  if (progress.next_task) parts.push(`Open row it could not move past (no row changed in the last stops): ${plain(progress.next_task)}.`);
  if (failedCheck) parts.push(`Every row is ticked, but the Done-when check \`${plain(failedCheck.check)}\` ${plain(failedCheck.reason)}, so the run stays open.`);
  if (progress.impossible_tasks.length) parts.push(`Impossible rows: ${progress.impossible_tasks.slice(0, 5).map(({ text, reason }) => `${plain(text)} (${plain(reason)})`).join("; ")}.`);
  const shown = showParked(work, projectRoot);
  if (shown.text) parts.push(shown.text);
  const answers = [...shown.answers];
  if (progress.unchecked) answers.push("`lit skip-row` (or `lit skip-row N`)   skips the waiting rows and drops the steps parked under them");
  answers.push("`lit pause`   stops the driving until `lit resume`");
  parts.push(answerBlock(answers));
  return parts.join("\n");
};

// The zero-touch end report: rows done, BLOCKED rows with their reasons, the skipped steps as commands to
// run, and the restore command. It asks nothing; the next prompt is an ordinary one.
const SKIPPED_PRINT_MAX = 20;
const plainLine = (text) => String(text).replace(/[\p{Cc}\p{Cf}]/gu, " ").slice(0, 160);
const skippedText = (work, projectRoot) => {
  const steps = work.skipped_steps ?? [];
  if (!steps.length) return "Skipped steps: none.";
  const lines = steps.slice(0, SKIPPED_PRINT_MAX).map((step, index) => {
    if (step.tool && step.tool !== "Bash") return `${index + 1}. ${visibleText(step.command)} (a ${step.tool} call, not a command; ${step.rule})`;
    const where = whereText(step.cwd, projectRoot);
    const cd = where ? `cd ${/[\s'"$`\\]/u.test(where) ? JSON.stringify(where) : where} && ` : "";
    // A multi-line step (a here-doc) reads as its first line and a count; the full text stays in boulder.json.
    const lines = String(step.command).split(/\r\n|\r|\n/u);
    const count = lines.length > 1 ? `${lines.length} lines; ` : "";
    return `${index + 1}. ${codeSpan(visibleText(`${cd}${lines[0]}`))} (${count}${step.rule})`;
  });
  const more = steps.length > SKIPPED_PRINT_MAX ? `\n(${steps.length - SKIPPED_PRINT_MAX} more are kept in .litclaude/boulder.json.)` : "";
  return `Skipped, not run (${steps.length}); run any you want yourself:\n${lines.join("\n")}${more}`;
};
const restoreLine = (work) => (work.snapshot?.ok
  ? `To put the project back as it was when the run started: \`npx @litfamily/litclaude@latest start-work restore ${work.work_id}\` (add \`--exact\` to also remove files made since). What it replaces or removes is kept in \`.litclaude/restored-over/\`.${leftOutDirs(work).length ? ` The restore point ${leftOutText(work)}.` : ""}`
  : "");
const endReport = (work, progress, failedCheck, projectRoot) => {
  let rows = [];
  let reasons = new Map();
  try {
    const text = readCanonicalPlanText(work.active_plan);
    rows = parsePlanTaskRows(text);
    reasons = blockedReasons(text);
  } catch {
    rows = [];
  }
  const list = (picked) => `${picked.slice(0, 10).join("; ")}${picked.length > 10 ? ` (+${picked.length - 10} more)` : ""}`;
  const done = rows.filter(({ checked }) => checked).map(({ text }) => plainLine(text));
  const open = rows.filter(({ checked }) => !checked);
  const blocked = open.filter(({ blocked: marked }) => marked).map(({ text, impossible }) => `${plainLine(text)} (${plainLine(impossible ?? reasons.get(text) ?? "no reason given")})`);
  const stuck = open.filter(({ blocked: marked }) => !marked).map(({ text }) => plainLine(text));
  const parts = [`LitClaude start-work ${work.work_id} ended by itself; nothing waits for an answer. Done: ${done.length} of ${progress.total} rows${done.length ? `: ${list(done)}` : ""}.`];
  if (blocked.length) parts.push(`Blocked: ${list(blocked)}.`);
  if (stuck.length) parts.push(`Not done (no row changed in the last stops): ${list(stuck)}.`);
  if (failedCheck) parts.push(`The Done-when check \`${plainLine(failedCheck.check)}\` ${plainLine(failedCheck.reason)}.`);
  parts.push(skippedText(work, projectRoot), restoreLine(work));
  return parts.filter(Boolean).join("\n");
};

export const handleStartWorkStop = (root, input) => {
  const canonicalRoot = canonicalDirectory(root, "cwd root");
  if (!existsSync(startWorkStatePath(canonicalRoot))) return { handled: false, output: null };
  return withLock(canonicalRoot, () => {
    const state = readState(canonicalRoot, { optional: true });
    if (!state?.active_work_id) return { handled: false, output: null };
    const work = state.works[state.active_work_id];
    if (!work || work.status !== "active" || work.paused_at) return { handled: false, output: null };
    if (typeof input.session_id !== "string" || input.session_id !== work.root_session_id) return { handled: false, output: null };
    const promptId = typeof input.prompt_id === "string" && /^[A-Za-z0-9._:-]{1,160}$/u.test(input.prompt_id)
      ? input.prompt_id
      : null;
    if (!promptId || typeof input.stop_hook_active !== "boolean") return { handled: false, output: null };
    const receiptKey = `${input.session_id}:${promptId}`;
    const progress = readPlanProgress(work.active_plan);
    const parked = work.pending_boundaries ?? [];
    // A lane active for 30 min with no stop joins the state too, so it is named once.
    const nowMs = Date.now();
    const lanesActive = Object.values(work.lanes ?? {}).filter(({ status }) => status === "active");
    const stuck = lanesActive.filter(({ started_at: startedAt }) => nowMs - (Date.parse(startedAt) || nowMs) >= STUCK_LANE_MS);
    const flagged = [...parked.map(({ boundary_id: id }) => id), ...stuck.map(({ agent_id: id }) => `lane:${id}`)];
    let fingerprint = flagged.length ? `${progress.fingerprint}:${shortHash(flagged.join(","))}` : progress.fingerprint;
    // A store refused on a full list is news for the inbox only: it lifts the quiet check below, and the
    // recorded fingerprint stays plain, because the inbox that prints the line also clears the count.
    if (!parked.length) delete work.full_list_refused;
    const refusedStores = Object.values(work.full_list_refused ?? {}).reduce((sum, count) => sum + count, 0);

    // done: this runs before the budget check, so a run that started already ticked closes too.
    const allTicked = progress.total > 0 && progress.unchecked === 0;
    let failedCheck = null;
    // A spent block budget (or a check that already timed out once) ends in the inbox, once per state.
    let budgetOut = false;
    const outward = parked.filter((boundary) => outwardStep(boundary, canonicalRoot));
    if (allTicked && !outward.length && !lanesActive.length) {
      // A check that timed out is not run again for the same plan state: it was said once.
      const timedOutBefore = work.continuation.check_timeout_fingerprint === `${fingerprint}:check-timeout` && work.continuation.check_timeout_prompt === promptId;
      const check = timedOutBefore ? work.continuation.check_timeout_result : runDoneCheck(canonicalRoot, work.active_plan);
      // A check that cannot run here, or that timed out once already for this state, is handed to the user: the
      // run closes and says so, so a finished run never keeps its guard on waiting for a check it cannot prove.
      const handedOver = (check.notRun && work.continuation.last_emitted_progress_fingerprint === `${fingerprint}:check-failed`)
        || (check.timedOut && timedOutBefore);
      if (check.ok || handedOver) {
        const setAside = [...parked];
        work.pending_boundaries = [];
        delete work.inbox_snapshot;
        if (setAside.length) appendEvent(state, work, "work.steps_set_aside", { boundary_ids: setAside.map(({ boundary_id: id }) => id), steps: setAside.map(setAsideRecord) });
        work.progress = progress;
        closeWork(state, work, "complete", { source: "Stop", check: check.check ?? null });
        saveState(canonicalRoot, state);
        recordRunEnd({ stateRoot: canonicalRoot, source: "start-work", id: work.work_id, outcome: "sent" });
        const zeroTouchTail = zeroTouch(work) ? `\n${[skippedText(work, canonicalRoot), restoreLine(work)].join("\n")}` : "";
        return { handled: true, output: { systemMessage: `LitClaude start-work ${work.work_id} is complete: every row is ticked${handedOver ? (check.timedOut ? `. The plan's check \`${clipText(check.check)}\` timed out in the stop, so it is not proven here; run it yourself` : `. The plan's check \`${clipText(check.check)}\` is not one LitClaude runs, so it did not run it`) : check.check ? ` and \`${check.check}\` passed` : ""}.${setAsideLine(setAside, canonicalRoot)}${zeroTouchTail}`, work_id: work.work_id } };
      }
      failedCheck = check;
      fingerprint = `${fingerprint}:${check.timedOut ? "check-timeout" : "check-failed"}`;
      if (check.timedOut && timedOutBefore) budgetOut = true;
      if (check.timedOut) {
        work.continuation.check_timeout_fingerprint = fingerprint;
        work.continuation.check_timeout_result = { ok: false, timedOut: true, check: check.check, reason: check.reason };
        work.continuation.check_timeout_prompt = promptId;
      }
    }
    let decision = progress.next_task || failedCheck || (allTicked && lanesActive.length)
      ? "continue"
      : !parked.length && progress.unchecked > 0 && progress.impossible_tasks.length === progress.unchecked
        ? "impossible"
        : "wrap-up";

    const continuation = work.continuation;
    const sameState = continuation.last_emitted_progress_fingerprint === fingerprint;
    const nudgedBefore = sameState && (continuation.block_streak ?? 0) > 0;
    if (decision === "continue" && !budgetOut) {
      const streak = sameState ? (continuation.block_streak ?? 1) : 0;
      if (streak >= STOP_BLOCK_BUDGET) budgetOut = true;
      else continuation.block_streak = streak + 1;
    }
    // A reply that starts with WAITING-ON-USER: while a row is BLOCKED or a step is parked is the answer the
    // continuation asks for, so it is not asked again; rows nobody marked show up in the wrap-up (9.191).
    const waitingReply = typeof input.last_assistant_message === "string" && /^\s*WAITING-ON-USER:/u.test(input.last_assistant_message);
    if (decision === "continue" && progress.next_task && waitingReply && (progress.blocked_tasks.length || parked.length)) budgetOut = true;
    if (budgetOut) decision = "wrap-up";
    // Zero-touch has nothing to ask: a wrap-up or an impossible stop ends the run with one report.
    if (decision !== "continue" && zeroTouch(work)) {
      const report = endReport(work, progress, failedCheck, canonicalRoot);
      work.progress = progress;
      closeWork(state, work, "end", { source: "Stop", decision, skipped_steps: (work.skipped_steps ?? []).length });
      saveState(canonicalRoot, state);
      recordRunEnd({ stateRoot: canonicalRoot, source: "start-work", id: work.work_id, outcome: "sent" });
      return { handled: true, output: { systemMessage: report, work_id: work.work_id, stop_decision: "ended" } };
    }
    // wrap-up and impossible speak once per state, then stay quiet until something changes.
    const shownBefore = continuation.last_inbox_fingerprint === fingerprint;
    if (decision !== "continue" && shownBefore && !(decision === "wrap-up" && refusedStores)) return { handled: false, output: null };

    const stuckNote = stuck.length
      ? ` ${stuck.slice(0, 5).map(({ agent_id: id, agent_type: type }) => `Lane ${clipText(id)} (${clipText(type)}) has run 30+ min with no stop; if it is finished or gone, close it with \`"${OWN_CLI}" start-work lane-finalize --work-id ${work.work_id} --lane ${clipText(id)} --session-id ${input.session_id}\`.`).join(" ")}`
      : "";
    const parkedNote = parked.length
      ? ` Parked, not run: ${parked.slice(0, 5).map(inboxLine).join("; ")}${parked.length > 5 ? ` (+${parked.length - 5} more)` : ""}. Do not retry them; mark a row that cannot be done without one with a \`BLOCKED: <reason>\` line and carry on with the others. When nothing else is left, start your reply with \`WAITING-ON-USER:\` and stop.`
      : "";
    const repeat = sameState ? "no row changed since the last stop. " : "";
    // The second nudge for an unchanged open row, the last one the budget allows, offers a mid-run check once per row.
    // The row's number is the key, so a row that a FIX rewords is not offered again.
    const offerKey = decision === "continue" && nudgedBefore && progress.next_task ? /^F?\d+(?=\.)/u.exec(progress.next_task)?.[0] ?? shortHash(progress.next_task) : null;
    const offered = Array.isArray(continuation.crucible_offered) ? continuation.crucible_offered : [];
    const offerCheck = offerKey !== null && !offered.includes(offerKey);
    if (offerCheck) continuation.crucible_offered = [...offered, offerKey].slice(-200);
    const checkNote = offerCheck ? " This is the last nudge for this row: if it keeps failing, use Skill(litclaude:lit-crucible) for a mid-run check (continue, fix or stop) before another try." : "";
    const next = progress.next_task
      ? `${repeat}Continue work ${work.work_id} with next top-level task: ${progress.next_task}.${parkedNote}${stuckNote} If it cannot be done now, add a \`BLOCKED: <reason>\` line under it (\`IMPOSSIBLE: <reason>\` if no user answer can unblock it) and move on; do not end the turn to ask.${checkNote}`
      : failedCheck?.timedOut
        ? `Work ${work.work_id} has every row ticked, but its Done-when check \`${clipText(failedCheck.check)}\` ${failedCheck.reason}, so the run stays open. LitClaude will not run that check again until the plan changes. Tell the user the check timed out; if you can run it yourself and it passes, say so.${stuckNote}`
        : failedCheck?.notRun
        ?`Work ${work.work_id} has every row ticked. Its Done-when check \`${clipText(failedCheck.check)}\` ${failedCheck.reason}, so run it yourself now, fix what fails and report the result; the run closes at the next stop.${stuckNote}`
        : failedCheck
        ? `${repeat}Work ${work.work_id} has every row ticked, but its Done-when check \`${clipText(failedCheck.check)}\` ${failedCheck.reason}. Make it pass (untick a row whose work is not really done), and the run closes itself at the next stop.${stuckNote}`
        : `${repeat}Work ${work.work_id} has every row ticked; its lanes are still running. Wait for them to finish, then stop.${stuckNote}`;
    const impossibleText = () => `LitClaude start-work ${work.work_id} cannot go on: ${progress.impossible_tasks.slice(0, 5).map(({ text, reason }) => `${String(text).replace(/[\p{Cc}\p{Cf}]/gu, " ").slice(0, 120)} (IMPOSSIBLE: ${String(reason).replace(/[\p{Cc}\p{Cf}]/gu, " ").slice(0, 200)})`).join("; ")}. Answer with \`lit skip-row\` to skip them and close the run, or change the plan.`;

    work.progress = progress;
    appendEvent(state, work, "work.continuation-emitted", {
      source: "Stop",
      decision,
      progress_fingerprint: progress.fingerprint,
      checked: progress.checked,
      unchecked: progress.unchecked,
    });
    const output = {
      ...(decision === "continue"
        ? { decision: "block", reason: `LitClaude start-work continuation: ${next}` }
        : { systemMessage: decision === "impossible" ? impossibleText() : wrapUpInbox(work, progress, failedCheck, canonicalRoot) }),
      work_id: work.work_id,
      revision: work.revision,
      stop_decision: decision,
      continuation_id: `continuation-${shortHash(`${input.session_id}:${promptId}:${work.work_id}:${work.revision}:${fingerprint}`)}`,
    };
    continuation.last_emitted_progress_fingerprint = fingerprint;
    if (decision !== "continue") continuation.last_inbox_fingerprint = fingerprint;
    // A budget-out inbox keeps the streak, so the same state does not start blocking again.
    if (decision !== "continue" && !budgetOut && !shownBefore) continuation.block_streak = 0;
    continuation.receipts ??= {};
    continuation.receipts[receiptKey] = {
      continuation_id: output.continuation_id,
      session_id: input.session_id,
      prompt_id: promptId,
      work_id: work.work_id,
      revision: work.revision,
      progress_fingerprint: progress.fingerprint,
      payload: clone(output),
    };
    saveState(canonicalRoot, state);
    if (decision !== "continue") recordRunEnd({ stateRoot: canonicalRoot, source: "start-work", id: `${work.work_id}:${output.continuation_id}`, outcome: "waiting" });
    return { handled: true, output };
  });
};

/**
 * `lit pause` / `lit resume`, typed by the user in the run's own session: a paused run keeps its state
 * and its guard, but the Stop hook stops driving it. Returns `{ paused | resumed: { workId, next } }`,
 * `{ nothing: "pause" | "resume" }`, or null when this session owns no active run.
 */
export const setStartWorkPaused = (root, { sessionId, promptId, paused }) => {
  const canonicalRoot = canonicalDirectory(root, "cwd root");
  if (!existsSync(startWorkStatePath(canonicalRoot))) return null;
  return withLock(canonicalRoot, () => {
    const state = readState(canonicalRoot);
    const work = state.active_work_id ? state.works[state.active_work_id] : null;
    if (!work || work.status !== "active" || work.root_session_id !== sessionId) return null;
    if (Boolean(work.paused_at) === paused) return { nothing: paused ? "pause" : "resume" };
    if (paused) work.paused_at = nowIso();
    else delete work.paused_at;
    work.continuation.last_emitted_progress_fingerprint = null;
    work.continuation.last_inbox_fingerprint = null;
    work.continuation.block_streak = 0;
    const progress = readPlanProgress(work.active_plan);
    work.progress = progress;
    appendEvent(state, work, paused ? "work.paused_by_user" : "work.resumed_by_user", { by_prompt_id: promptId ?? null });
    saveState(canonicalRoot, state);
    return { [paused ? "paused" : "resumed"]: { workId: work.work_id, next: progress.next_task ?? null } };
  });
};


/**
 * A plain pause or resume word typed in the session that owns a run means `lit pause` / `lit resume`. Null
 * when no run of this session is open or the word would change nothing, so the prompt stays ordinary text.
 */
export const plainPauseInvocation = (root, sessionId, prompt) => {
  if (typeof prompt !== "string" || prompt.length > 64) return null;
  const kind = isPlainPause(prompt) ? "pause" : PLAIN_RESUME.test(prompt.trim()) ? "resume" : null;
  if (!kind) return null;
  try {
    const state = readState(canonicalDirectory(root, "cwd root"), { optional: true });
    const work = state?.active_work_id ? state.works[state.active_work_id] : null;
    if (!work || work.status !== "active" || work.root_session_id !== sessionId) return null;
    return Boolean(work.paused_at) === (kind === "resume") ? { kind } : null;
  } catch {
    return null;
  }
};

// Typing start-work is the approval (plans/lit-adhd.md todo 8). Only a whole prompt counts: a
// quoted, fenced or longer prompt that merely mentions the command or a token is inert.
const INVOCATION = /^\/(?:litclaude:)?start-work(?:[ \t]+(\S+))?$/u;
const APPROVE_TOKEN = /^lit[ \t]+(?:approve|승인)$/u;
const DENY_TOKEN = /^lit[ \t]+(?:deny|거절)$/u;
const CLEAR_TOKEN = /^lit[ \t]+(?:clear|비우기)$/u;
const CANCEL_TOKEN = /^lit[ \t]+(?:cancel|취소)$/u;
// `lit approve x` is the separate typed yes for parked X commands. It counts only as the exact whole
// prompt, with no space or text around it; a near miss runs nothing and says so.
const APPROVE_X_TOKEN = /^lit[ \t]+(?:approve|승인)[ \t]+[xX]$/u;
const APPROVE_X_EXACT = /^lit (?:approve|승인) [xX]$/u;
const SKIP_ROW_TOKEN = /^lit[ \t]+(?:skip-row|skip[ \t]+row|건너뛰기)(?:[ \t]+(\d{1,4}))?$/u;
const PAUSE_TOKEN = /^lit[ \t]+(?:pause|멈춤|일시정지)$/u;
const RESUME_TOKEN = /^lit[ \t]+(?:resume|재개)$/u;
// What people type without `lit`: the whole prompt, with or without closing punctuation.
const PLAIN_PAUSE = /^(?:pause|stop|stop here|hold on|wait|잠깐(?:만)?(?:요)?|잠시만(?:요)?|멈춰(?:줘|요)?|멈춤|중지|그만|일시정지)[\s.!~…]*$/iu;
const PLAIN_RESUME = /^(?:resume|continue|carry on|계속(?:해|해줘|하자|진행)?|재개)[\s.!~…]*$/iu;
/** True when the whole prompt is a plain word that asks the model to stop for now. */
export const isPlainPause = (prompt) => typeof prompt === "string" && prompt.length <= 64 && PLAIN_PAUSE.test(prompt.trim());
const NATURAL_START = /^lit(?:work)?[ \t]+start[ \t]+work$/u;

/**
 * `{kind: "start", plan, natural?}`, `{kind: "approve", tier?}`, `{kind: "approve-inexact"}`, `{kind: "deny"}`, `{kind: "clear"}`, `{kind: "cancel"}`,
 * `{kind: "skip-row", row}`, `{kind: "pause"}`, `{kind: "resume"}`, or null.
 */
export const parseStartWorkInvocation = (prompt) => {
  if (typeof prompt !== "string" || prompt.length > 512) return null;
  const text = prompt.trim();
  if (APPROVE_TOKEN.test(text)) return { kind: "approve" };
  if (APPROVE_X_TOKEN.test(text)) return APPROVE_X_EXACT.test(prompt) ? { kind: "approve", tier: "X" } : { kind: "approve-inexact" };
  const skip = SKIP_ROW_TOKEN.exec(text);
  if (skip) return { kind: "skip-row", row: skip[1] ? Number.parseInt(skip[1], 10) : null };
  if (DENY_TOKEN.test(text)) return { kind: "deny" };
  if (CLEAR_TOKEN.test(text)) return { kind: "clear" };
  if (PAUSE_TOKEN.test(text)) return { kind: "pause" };
  if (RESUME_TOKEN.test(text)) return { kind: "resume" };
  if (CANCEL_TOKEN.test(text)) return { kind: "cancel" };
  if (NATURAL_START.test(text)) return { kind: "start", plan: null, natural: true };
  const match = INVOCATION.exec(text);
  if (!match) return null;
  if (match[1] === "approve" || match[1] === "deny") return { kind: match[1] };
  if (match[1] === "resume") return null;
  return { kind: "start", plan: match[1] ?? null };
};

/** Project-relative `plans/*.md` files that still have an unchecked top-level task. */
export const openPlans = (root) => {
  const directory = join(root, "plans");
  let names;
  try {
    names = readdirSync(directory, { withFileTypes: true }).filter((entry) => entry.isFile() && entry.name.endsWith(".md")).map((entry) => entry.name).sort();
  } catch {
    return [];
  }
  return names.filter((name) => {
    try {
      return readPlanProgress(join(directory, name)).unchecked > 0;
    } catch {
      return false;
    }
  }).map((name) => `plans/${name}`);
};

// The plans a typed start can mean: the file it names, with or without `plans/` and `.md`, else the open
// plans with that name once the date in front is left out.
const plansNamed = (root, typed) => {
  const isFile = (path) => {
    const stats = lstatSync(resolve(root, path), { throwIfNoEntry: false });
    return stats !== undefined && !stats.isDirectory();
  };
  const bare = basename(typed) === typed;
  const file = [typed, `${typed}.md`, ...(bare ? [`plans/${typed}`, `plans/${typed}.md`] : [])].find(isFile);
  if (file) return [file];
  const name = typed.replace(/\.md$/u, "");
  return bare ? openPlans(root).filter((plan) => basename(plan, ".md").replace(/^\d{4}-\d{2}-\d{2}-/u, "") === name) : [];
};

// `approvedCharter` is the charter hash the approval question recorded (a `yes` start); a plan whose
// grant lines changed since then starts with the project grants only, until it is approved again.
const derivedGrants = (root, plan, workId, approvedCharter) => {
  const grants = ["read", "write", "execute", "test", "package", "vcs-read"].map((action) => ({ action, root, issuedBy: "user-invocation" }));
  if (!rootCovers(root, dirname(plan))) grants.push({ action: "read", root: dirname(plan), issuedBy: "user-invocation" });
  const fullText = readCanonicalPlanText(plan);
  const charterChanged = approvedCharter !== undefined && approvedCharter !== charterHash(fullText);
  const planText = charterChanged ? "" : charterText(fullText);
  for (const [, path, actions] of planText.matchAll(SCOPE_LINE)) {
    const scoped = isAbsolute(path) ? path : resolve(root, path);
    try {
      if (!lstatSync(scoped).isDirectory()) continue;
    } catch {
      continue;
    }
    for (const action of actions.split(",").map((word) => word.trim())) {
      if (allowedActions.has(action) && action !== "commit") grants.push({ action, root: scoped, issuedBy: "plan-scope" });
    }
  }
  // The run charter's commit lines: one repository and one branch each, checked again at every call.
  for (const [, branch, path] of planText.matchAll(COMMIT_LINE)) {
    const repo = isAbsolute(path) ? path : resolve(root, path);
    try {
      if (!lstatSync(repo).isDirectory() || !existsSync(join(repo, ".git"))) continue;
    } catch {
      continue;
    }
    if (BRANCH_NAME.test(branch)) grants.push({ action: "commit", root: repo, branch, issuedBy: "plan-charter" });
  }
  if (PLUGIN_ROOT) grants.push({ action: "read", root: PLUGIN_ROOT, issuedBy: "plugin-self" });
  const scratch = join(realpathSync(tmpdir()), `litclaude-${workId}`);
  mkdirSync(scratch, { recursive: true, mode: 0o700 });
  // The run's own temp folder: a test database or a throwaway copy lives here, so it is read, run and tested too.
  for (const action of ["read", "write", "execute", "test"]) grants.push({ action, root: scratch, issuedBy: "user-invocation" });
  return { grants: grants.slice(0, MAX_GRANTS), charterChanged };
};

/**
 * Starts the work a typed `/litclaude:start-work [plan]` asked for, with the hook's session and
 * prompt identity. Returns `{started}`, `{running}` (this session already runs that plan),
 * `{choose: [plans]}` (several plans have the name, or no plan named and not exactly one open), or `{refused}`.
 */
export const startWorkFromInvocation = (root, { sessionId, promptId, plan = null, approvedCharter }) => {
  const canonicalRoot = canonicalDirectory(root, "cwd root");
  const candidates = plan ? plansNamed(canonicalRoot, plan) : openPlans(canonicalRoot);
  if (plan && !candidates.length) {
    if (basename(plan) !== plan) return { refused: `${plan}: plan file does not exist` };
    const open = openPlans(canonicalRoot);
    return { refused: `no open plan is named ${plan}. ${open.length ? `Open plans: ${open.join(", ")}` : "No plan under plans/ has an open task"}` };
  }
  if (candidates.length !== 1) return { choose: candidates };
  let planPath;
  try {
    planPath = canonicalPlan(canonicalRoot, candidates[0]);
  } catch (error) {
    return { refused: `${candidates[0]}: ${error.message}` };
  }
  const state = readState(canonicalRoot, { optional: true });
  const running = state?.active_work_id ? state.works[state.active_work_id] : null;
  let closedRun = null;
  if (running && ["active", "paused"].includes(running.status)) {
    if (running.root_session_id === sessionId && running.active_plan.normalize("NFC") === planPath.normalize("NFC")) {
      return { running: { workId: running.work_id, plan: running.plan_name, status: running.status } };
    }
    // A run whose rows are all ticked gives way: initializeStartWork records it as completed before it starts this plan.
    if (finishedRunProgress(running)) closedRun = { workId: running.work_id, plan: running.plan_name };
    else return { refused: openForCheck(canonicalRoot, running, running.root_session_id !== sessionId) ?? `start-work ${running.work_id} (${running.plan_name}) is already running here; finish it first, or type \`lit cancel\` to end it.` };
  }
  const slug = basename(planPath, ".md").toLowerCase().replace(/[^a-z0-9]+/gu, "-").replace(/^-|-$/gu, "").slice(0, 40) || "plan";
  const workId = `work-${slug}-${hash(`${sessionId}:${planPath}:${promptId}`).slice(0, 8)}`;
  const { grants, charterChanged } = derivedGrants(canonicalRoot, planPath, workId, approvedCharter);
  const response = initializeStartWork(canonicalRoot, {
    plan: planPath,
    workId,
    sessionId,
    grants,
    idempotencyKey: `typed-start:${promptId}`,
    issuedBy: "user-invocation",
    originPromptId: promptId,
  });
  // A replayed start reads the current state, where a finished work may already be trimmed away.
  const work = response.state.works[workId] ?? response.state.history.find(({ work_id: id }) => id === workId);
  const inside = relative(canonicalRoot, planPath);
  const autonomy = work?.autonomy ? { autonomy: work.autonomy, ...(work.autonomy_note ? { autonomyNote: work.autonomy_note } : {}) } : {};
  return { started: { workId, plan: work?.plan_name ?? planPath.split(/[\\/]/u).at(-1), next: work?.progress?.next_task ?? null, ...(closedRun ? { closedRun } : {}), ...(charterChanged ? { charterChanged: true } : {}), ...autonomy, ...(inside && !inside.startsWith("..") && !isAbsolute(inside) ? { ref: inside.split(/[\\/]/u).join("/") } : {}) } };
};

const pendingFor = (state, sessionId) => {
  const work = state?.active_work_id ? state.works[state.active_work_id] : null;
  return work?.status === "active" && work.root_session_id === sessionId
    && work.pending_boundaries.some(({ origin_session_id: origin }) => origin === sessionId) ? work : null;
};

const isCommand = (boundary) => boundary.kind === "command";
const parkedSummary = (boundary) => (isCommand(boundary)
  ? { action: boundary.action, root: boundary.root, command: boundary.command, tier: boundary.tier, ...(boundary.hold_reason ? { hold_reason: boundary.hold_reason } : {}) }
  : { action: boundary.action, root: boundary.root });

// The longest all replays of one `lit approve` may take, inside the prompt hook's 120 s limit.
// LITCLAUDE_REPLAY_BUDGET_MS can only shorten it.
const REPLAY_BUDGET_MS = 100_000;
const replayBudget = () => {
  const configured = Number.parseInt(process.env.LITCLAUDE_REPLAY_BUDGET_MS ?? "", 10);
  return configured > 0 ? Math.min(configured, REPLAY_BUDGET_MS) : REPLAY_BUDGET_MS;
};
const REPLAY_OUTPUT_CHARS = 1200;
// The guard and the user read a parked command as a POSIX one. cmd.exe reads it differently (`'a & b'` starts b), so on
// Windows only the sh.exe on PATH, or the one Git for Windows ships beside git.exe, runs it; null when there is none.
export const replayShell = ({ platform = process.platform, path = process.env.PATH ?? "", exists = existsSync } = {}) => {
  if (platform !== "win32") return exists("/bin/bash") ? "/bin/bash" : "/bin/sh";
  for (const dir of path.split(";").filter((entry) => win32.isAbsolute(entry))) {
    const shipped = exists(win32.join(dir, "git.exe")) ? ["..\\bin\\sh.exe", "..\\usr\\bin\\sh.exe"] : [];
    const found = ["sh.exe", ...shipped].map((name) => win32.join(dir, name)).find((file) => exists(file));
    if (found) return found;
  }
  return null;
};

// Every check a parked command passed when it was parked runs again before it is replayed: the
// protected-path check, the readability check, its tier, and its folder (still there, the same
// folder, and inside this project or a grant). A step that fails one stays parked with the reason.
const replayHoldReason = (canonicalRoot, work, boundary) => {
  if (!replayShell()) return "Windows needs the sh of Git for Windows to run it";
  if (leaksSecret(boundary.command)) return "it prints a credential or sends one, so it never runs from this list";
  const named = commandProtectedReason(boundary.command, boundary.cwd);
  if (named) return `names ${named}`;
  const unreadable = commandUncheckable(boundary.command, boundary.cwd, canonicalRoot);
  if (unreadable) return unreadable;
  let real;
  try {
    real = realpathSync(boundary.cwd).normalize("NFC");
  } catch {
    return `its folder ${boundary.cwd} no longer exists`;
  }
  if (real !== String(boundary.cwd).normalize("NFC")) return `its folder ${boundary.cwd} now leads somewhere else`;
  const roots = [canonicalRoot, ...(work.authority?.grants ?? []).map(({ root: granted }) => granted)];
  if (!roots.some((root) => typeof root === "string" && rootCovers(root, real))) return `its folder ${boundary.cwd} is outside this run's grants`;
  if (boundary.tier === "B" && localReversibleTier(boundary.command, boundary.cwd, canonicalRoot, work) !== "B") return "is no longer a known local, reversible step, so it never runs from this list; run it yourself if you want it";
  if (boundary.message_file) {
    // The list named the file the commit message is read from; a link re-pointed since then is not what the user approved.
    const classified = classifyBash(boundary.command, boundary.cwd);
    const links = classified.chain ? classified.chain.filter((link) => !link.control) : [classified];
    const files = links.flatMap((link) => link.messageFiles ?? []);
    if (files.some((file) => sensitiveReason(file, "commit"))) return "its commit message file now leads to a secret or settings file";
    if (!files.includes(boundary.message_file)) return "its commit message file now leads somewhere else than the list showed";
  }
  return null;
};

// Runs the parked commands of one tier that the last list showed the user, in the order they were parked
// (oldest first, so `git add` still runs before `git commit`; the list itself is shown newest first), each
// in the folder it was parked in. Each is taken off the list under the lock and run outside it. A failure
// stops the later steps parked by the same prompt (a sequence such as `git add` then `git commit`), which stay
// parked; steps parked by other prompts still run. A run that times out goes back on the list, marked. A step
// whose named file changed since it was parked is dropped unrun (stale).
const replayParkedCommands = (canonicalRoot, sessionId, promptId, tier) => {
  const replayed = [];
  const held = [];
  const stale = [];
  const failedPrompts = new Set();
  let outOfTime = false;
  const deadline = Date.now() + replayBudget();
  for (let step = 0; step < MAX_PARKED_COMMANDS.B + MAX_PARKED_COMMANDS.X; step += 1) {
    if (deadline - Date.now() < Math.min(5_000, replayBudget() / 2)) {
      outOfTime = true;
      break;
    }
    const next = withLock(canonicalRoot, () => {
      const state = readState(canonicalRoot);
      const work = pendingFor(state, sessionId);
      const steps = work?.inbox_snapshot?.steps ?? [];
      const shown = steps.findLast((entry) => entry.tier === tier);
      if (!shown) return null;
      work.inbox_snapshot.steps = steps.filter((entry) => entry !== shown);
      const boundary = work.pending_boundaries.find((entry) => isCommand(entry) && entry.boundary_id === shown.boundary_id
        && entry.command === shown.command && entry.cwd === shown.cwd && entry.tier === tier && entry.origin_session_id === sessionId);
      if (!boundary || failedPrompts.has(boundary.origin_prompt_id ?? null)) {
        saveState(canonicalRoot, state);
        return { skip: true };
      }
      // A step that already timed out would spend this whole answer again and block the steps behind it.
      const reason = replayHoldReason(canonicalRoot, work, boundary)
        ?? (boundary.last_result === "timed out" ? "it timed out on an earlier answer; run it yourself" : null);
      if (reason) {
        boundary.hold_reason = reason;
        appendEvent(state, work, "work.command_held", { boundary_id: boundary.boundary_id, tier });
        saveState(canonicalRoot, state);
        return { held: { command: boundary.command, cwd: boundary.cwd, tier, reason } };
      }
      const changed = changedTargets(boundary);
      work.pending_boundaries = work.pending_boundaries.filter((entry) => entry !== boundary);
      if (changed.length) {
        appendEvent(state, work, "work.command_stale", { boundary_id: boundary.boundary_id, tier, files: changed.map(({ path }) => path) });
        saveState(canonicalRoot, state);
        return { stale: { command: boundary.command, cwd: boundary.cwd, tier, files: changed.map(({ path }) => path) } };
      }
      appendEvent(state, work, "work.command_approved", { boundary_id: boundary.boundary_id, tier, approved_by_prompt_id: promptId ?? null });
      saveState(canonicalRoot, state);
      return { boundary: clone(boundary) };
    });
    if (!next) break;
    if (next.skip) continue;
    if (next.held) {
      held.push(next.held);
      continue;
    }
    if (next.stale) {
      stale.push(next.stale);
      continue;
    }
    const { boundary } = next;
    const run = runLimited(replayShell(), ["-c", boundary.command], { cwd: boundary.cwd, encoding: "utf8", timeout: Math.max(1, deadline - Date.now()), maxBuffer: 8 * 1024 * 1024, stdio: ["ignore", "pipe", "pipe"] });
    const timedOut = run.error?.code === "ETIMEDOUT";
    const output = `${run.stdout ?? ""}${run.stderr ?? ""}`.replace(/[\p{Cc}\p{Cf}]/gu, (ch) => (ch === "\n" ? ch : " ")).trim();
    const result = {
      command: boundary.command,
      cwd: boundary.cwd,
      tier,
      status: run.status ?? null,
      ...(run.error ? { error: timedOut ? "timed out" : run.error.message } : {}),
      output: output.length > REPLAY_OUTPUT_CHARS ? `…${output.slice(-REPLAY_OUTPUT_CHARS)}` : output,
    };
    replayed.push(result);
    withLock(canonicalRoot, () => {
      const state = readState(canonicalRoot);
      const work = state.active_work_id ? state.works[state.active_work_id] : null;
      if (!work) return;
      if (timedOut && !work.pending_boundaries.some(({ boundary_id: id }) => id === boundary.boundary_id)) {
        work.pending_boundaries.unshift({ ...boundary, last_result: "timed out", last_seen: nowIso() });
      }
      appendEvent(state, work, "work.command_replayed", { boundary_id: boundary.boundary_id, tier, exit: result.status, ...(result.error ? { error: result.error } : {}) });
      saveState(canonicalRoot, state);
    });
    if (result.status !== 0) failedPrompts.add(boundary.origin_prompt_id ?? null);
  }
  return { replayed, held, stale, outOfTime };
};

// The first line of every answer: how many listed steps ran, which one failed or timed out, which did
// not run and why, and which [X] steps still wait for their own `lit approve x`. The held steps are
// counted by the list printed below it. `listedIds` is the answered list of this tier, `pending` the
// command steps still parked afterwards, `outOfTime` whether the answer stopped on its time limit.
const approveSummary = ({ tier, granted, replayed, stale = [], pending, listedIds, outOfTime, projectRoot }) => {
  const plural = (count, word) => `${count} ${word}${count === 1 ? "" : "s"}`;
  const keyOf = ({ cwd, command }) => `${cwd}\n${command}`;
  const ran = replayed.filter(({ status, error }) => status === 0 && !error);
  const timedOut = replayed.filter(({ error }) => error === "timed out");
  const failures = replayed.filter(({ status, error }) => status !== 0 && error !== "timed out");
  const failed = failures[0];
  const timedOutKeys = new Set(timedOut.map(keyOf));
  const open = pending.filter((step) => canRunParked(step) && step.tier === tier);
  const after = open.filter((step) => listedIds.includes(step.boundary_id) && !timedOutKeys.has(keyOf(step)));
  const unlisted = open.filter((step) => !listedIds.includes(step.boundary_id));
  const waitingX = tier === "B" ? pending.filter((step) => canRunParked(step) && step.tier === "X") : [];
  const afterClause = after.length ? `; the ${after.length} parked with ${failures.length > 1 ? "them" : "it"} did not run: ${stepNames(after)}` : "";
  const lead = [];
  const grantedLine = tier === "B" && granted.length ? `granted the parked access: ${granted.map(({ root }) => whereText(root, projectRoot) || "the project").join(", ")}.` : "";
  const ranLine = listedIds.length ? `ran ${ran.length} of ${listedIds.length} listed [${tier}] step${listedIds.length === 1 ? "" : "s"}.` : "";
  if (grantedLine) lead.push(`LitClaude start-work ${grantedLine}`, ...(ranLine ? [`It ${ranLine}`] : []));
  else if (ranLine) lead.push(`LitClaude start-work ${ranLine}`);
  const tail = [];
  if (failed) tail.push(`${failures.map((step) => `${codeSpan(visibleText(step.command))} exited ${step.status ?? step.error ?? "with an error"}`).join("; ")} and ${failures.length > 1 ? "were" : "was"} taken off the list${afterClause}.`);
  else if (timedOut.length) tail.push(`${stepNames(timedOut)} timed out and ${timedOut.length === 1 ? "stays" : "stay"} parked${afterClause}.`);
  else if (after.length) tail.push(`${plural(after.length, "listed step")} did not run${outOfTime ? " before the time limit of this answer" : ""}: ${stepNames(after)}.`);
  if (stale.length) {
    const one = stale.length === 1;
    tail.push(`It dropped ${plural(stale.length, "stale step")}, not run, because a file ${one ? "it names" : "they name"} changed after ${one ? "it was" : "they were"} parked: ${stale.map(({ command, files }) => `${codeSpan(visibleText(command))} (${files.map((file) => whereText(file, projectRoot) || file).join(", ")})`).join("; ")}.`);
  }
  if (unlisted.length) tail.push(`${unlisted.length} more [${tier}] step${unlisted.length === 1 ? " was" : "s were"} not in the list you answered and did not run: ${stepNames(unlisted)}.`);
  if (waitingX.length) tail.push(`${waitingX.length} [X] step${waitingX.length === 1 ? "" : "s"} wait${waitingX.length === 1 ? "s" : ""} for your own \`lit approve x\`: ${stepNames(waitingX)}.`);
  const text = [...lead, ...tail].join(" ");
  if (!text && tier === "X") return "LitClaude start-work: no [X] step is waiting, so nothing ran.";
  return lead.length || !text ? text : `LitClaude start-work: ${text}`;
};

/**
 * `lit approve`: grants every parked path boundary of this session's work, one fresh revision each,
 * then runs the B-tier commands of the list the user was last shown. `lit approve x` (tier "X") runs
 * only that list's irreversible commands. With no list shown for the tier, nothing runs: the list is
 * drawn instead. Whatever is still parked afterwards is listed again (that becomes the next list).
 * Returns `{ approved: { workId, tier, granted, replayed, held, remaining, listed, shownFirst, summary } }`,
 * or null when nothing is parked.
 */
export const approveStartWorkBoundary = (root, { sessionId, promptId, tier = "B" }) => {
  const canonicalRoot = canonicalDirectory(root, "cwd root");
  const first = pendingFor(readState(canonicalRoot, { optional: true }), sessionId);
  if (!first) return null;
  const granted = [];
  let response = null;
  for (let step = 0; tier === "B" && step < MAX_PARKED; step += 1) {
    const work = pendingFor(readState(canonicalRoot, { optional: true }), sessionId);
    const boundary = work?.pending_boundaries.find((entry) => !isCommand(entry) && entry.origin_session_id === sessionId);
    if (!boundary) break;
    try {
      response = resumeStartWorkFromUserPrompt(canonicalRoot, {
        workId: work.work_id,
        expectedRevision: work.revision,
        boundaryId: boundary.boundary_id,
        originPromptId: boundary.origin_prompt_id,
        grantId: boundary.grant_id,
        sessionId,
        consumedByPromptId: promptId,
      });
    } catch (error) {
      if (granted.length === 0) throw error;
      break;
    }
    granted.push({ action: boundary.action, root: boundary.root });
  }
  // A list shown more than LIST_FRESH_MS ago is shown again, not run, unless it is still the queue and each step in it
  // is a push or a tag that would send or mark what it did then (backlog 9.246).
  const shownAt = Date.parse(first.inbox_snapshot?.shown_at ?? "");
  const shownSteps = (first.inbox_snapshot?.steps ?? []).filter((entry) => entry.tier === tier);
  const shownIds = shownSteps.map(({ boundary_id: id }) => id);
  const queue = first.pending_boundaries.filter((entry) => isCommand(entry) && canRunParked(entry) && entry.tier === tier && entry.origin_session_id === sessionId);
  const stillTheList = () => queue.length === shownIds.length && queue.every((entry) => {
    const shown = shownSteps.find(({ boundary_id: id }) => id === entry.boundary_id);
    return Boolean(shown?.refs) && !changedTargets(entry).length && shown.refs === refsOf(entry, canonicalRoot);
  });
  const listOld = !(Date.now() - shownAt <= LIST_FRESH_MS) && !stillTheList();
  const listedIds = listOld ? [] : shownIds;
  const shownFirst = !listedIds.length
    && first.pending_boundaries.some((entry) => isCommand(entry) && canRunParked(entry) && entry.tier === tier);
  const reshown = shownFirst && (first.inbox_snapshot?.steps ?? []).some((entry) => entry.tier === tier);
  // A step of this tier parked after the list was drawn means the list the user answered is not the queue
  // any more: nothing runs, and the queue is shown again, so the shown list and the run list stay one list.
  const newer = listedIds.length ? first.pending_boundaries.filter((entry) => isCommand(entry) && canRunParked(entry) && entry.tier === tier
    && entry.origin_session_id === sessionId && !listedIds.includes(entry.boundary_id) && Date.parse(entry.requested_at ?? "") > shownAt) : [];
  const redraw = shownFirst || newer.length > 0;
  const { replayed, held, stale = [], outOfTime = false } = redraw ? { replayed: [], held: [] } : replayParkedCommands(canonicalRoot, sessionId, promptId, tier);
  const grantedText = () => granted.map(({ root: at }) => whereText(at, canonicalRoot) || "the project").join(", ");
  let summary = "";
  const listed = withLock(canonicalRoot, () => {
    const state = readState(canonicalRoot);
    const work = pendingFor(state, sessionId);
    const pending = (work?.pending_boundaries ?? []).filter(isCommand);
    summary = shownFirst
      ? `LitClaude start-work${tier === "B" && granted.length ? ` granted the parked access: ${grantedText()}. No step ran yet` : ": nothing ran yet"}, because ${reshown ? "the list you saw is more than 30 minutes old and something in it changed; this is the list as it is now" : "this list had not been shown to you before"}. Answer it to run its steps.`
      : newer.length
        ? `LitClaude start-work${tier === "B" && granted.length ? ` granted the parked access: ${grantedText()}. Still,` : ":"} nothing ran, because ${newer.length} [${tier}] step${newer.length === 1 ? " was" : "s were"} parked after the list you answered (${stepNames(newer)}). This is the list as it is now; answer it to run its steps.`
        : approveSummary({ tier, granted, replayed, stale, pending, listedIds, outOfTime, projectRoot: canonicalRoot });
    if (!pending.length) return null;
    const shown = showParked(work, canonicalRoot);
    saveState(canonicalRoot, state);
    return `${summary ? `${summary}\n` : ""}${shown.text}\n${answerBlock(shown.answers)}`;
  });
  const left = pendingFor(readState(canonicalRoot, { optional: true }), sessionId);
  const remaining = (left?.pending_boundaries ?? []).map(parkedSummary);
  return { approved: { workId: first.work_id, tier, granted, replayed, held, stale, remaining, listed, shownFirst, redrawn: newer.length > 0, summary }, response };
};

/**
 * `lit deny`: refuses every parked step of this session's work. Path boundaries stay refused for
 * those folders; a parked command is dropped and that exact command stays refused in its folder.
 */
export const denyStartWorkBoundary = (root, { sessionId, promptId }) => {
  const canonicalRoot = canonicalDirectory(root, "cwd root");
  if (!pendingFor(readState(canonicalRoot, { optional: true }), sessionId)) return null;
  return withLock(canonicalRoot, () => {
    const state = readState(canonicalRoot);
    const work = pendingFor(state, sessionId);
    if (!work) return null;
    const refused = work.pending_boundaries.filter(({ origin_session_id: origin }) => origin === sessionId);
    const deniedAt = nowIso();
    work.authority.denied_boundaries = [...(work.authority.denied_boundaries ?? []), ...refused.filter((boundary) => !isCommand(boundary)).map((boundary) => ({
      boundary_id: boundary.boundary_id,
      action: boundary.action,
      root: boundary.root,
      denied_by_prompt_id: typeof promptId === "string" ? promptId : null,
      denied_at: deniedAt,
    }))].slice(-MAX_GRANTS);
    work.authority.denied_commands = [...new Set([...(work.authority.denied_commands ?? []), ...refused.filter(isCommand).map(({ boundary_id: id }) => id)])].slice(-MAX_GRANTS);
    work.pending_boundaries = work.pending_boundaries.filter((boundary) => !refused.includes(boundary));
    delete work.inbox_snapshot;
    appendEvent(state, work, "work.boundary_denied", { boundary_ids: refused.map(({ boundary_id: id }) => id) });
    saveState(canonicalRoot, state);
    return { denied: { workId: work.work_id, refused: refused.map(parkedSummary) } };
  });
};

/**
 * `lit clear`: drops every parked step of this session's work, held ones too. Unlike `lit deny` it
 * records no refusal and grants nothing, so the same call may be parked again later.
 */
export const clearStartWorkBoundaries = (root, { sessionId }) => {
  const canonicalRoot = canonicalDirectory(root, "cwd root");
  if (!pendingFor(readState(canonicalRoot, { optional: true }), sessionId)) return null;
  return withLock(canonicalRoot, () => {
    const state = readState(canonicalRoot);
    const work = pendingFor(state, sessionId);
    if (!work) return null;
    const dropped = work.pending_boundaries.filter(({ origin_session_id: origin }) => origin === sessionId);
    work.pending_boundaries = work.pending_boundaries.filter((boundary) => !dropped.includes(boundary));
    delete work.inbox_snapshot;
    delete work.full_list_refused;
    appendEvent(state, work, "work.boundary_cleared", { boundary_ids: dropped.map(({ boundary_id: id }) => id) });
    saveState(canonicalRoot, state);
    return { cleared: { workId: work.work_id, dropped: dropped.map(parkedSummary) } };
  });
};

const SKIP_NOTE = "SKIPPED (lit skip-row):";

/**
 * `lit skip-row [N]`: the user skips the plan's BLOCKED rows (or only row N): each is ticked, its
 * `BLOCKED:` marker becomes a skip note, and this session's parked steps are dropped with them.
 * Returns `{ skipped: { workId, rows, dropped } }`, or `{ nothing: "skip-row" }` with no such row.
 */
export const skipStartWorkRows = (root, { sessionId, promptId, row = null }) => {
  const canonicalRoot = canonicalDirectory(root, "cwd root");
  if (!existsSync(startWorkStatePath(canonicalRoot))) return null;
  return withLock(canonicalRoot, () => {
    const state = readState(canonicalRoot);
    const work = state.active_work_id ? state.works[state.active_work_id] : null;
    if (!work || work.status !== "active" || work.root_session_id !== sessionId) return null;
    const text = readCanonicalPlanText(work.active_plan);
    const lines = text.split("\n");
    const visible = planLinesOutsideFences(text);
    const rows = parsePlanTaskRows(text).filter(({ checked, blocked, text: title }) => !checked && blocked
      && (row === null || new RegExp(`^${row}\\.\\s`, "u").test(title)));
    if (!rows.length) return { nothing: "skip-row" };
    for (const { index } of rows) {
      lines[index] = lines[index].replace(/^- \[ \]/u, "- [x]").replace(/\b(?:BLOCKED|IMPOSSIBLE):/u, SKIP_NOTE);
      const at = visible.findIndex((entry) => entry.index === index);
      for (let next = at + 1; next < visible.length && /^(?:[ \t]|$)/u.test(visible[next].line); next += 1) {
        lines[visible[next].index] = lines[visible[next].index].replace(/^([ \t]+(?:[-*][ \t]+)?)(?:BLOCKED|IMPOSSIBLE):/u, `$1${SKIP_NOTE}`);
      }
    }
    const temporary = `${work.active_plan}.${process.pid}.skip.tmp`;
    writeFileSync(temporary, lines.join("\n"), { flag: "wx" });
    renameSync(temporary, work.active_plan);
    // A row is known by its number (`3. …`) when it has one, so a marker added to its line later still matches.
    const rowKey = (title) => (typeof title === "string" ? /^(\d{1,4})\.\s/u.exec(title)?.[1] ?? title : null);
    const skipped = new Set(rows.map(({ text: title }) => rowKey(title)));
    const dropped = work.pending_boundaries.filter(({ origin_session_id: origin, row: parkedUnder }) => origin === sessionId && parkedUnder && skipped.has(rowKey(parkedUnder)));
    work.pending_boundaries = work.pending_boundaries.filter((boundary) => !dropped.includes(boundary));
    work.progress = readPlanProgress(work.active_plan);
    appendEvent(state, work, "work.rows_skipped", { rows: rows.map(({ text: title }) => clipText(title)), dropped: dropped.length, by_prompt_id: promptId ?? null });
    saveState(canonicalRoot, state);
    return { skipped: { workId: work.work_id, rows: rows.map(({ text: title }) => title), dropped: dropped.map(parkedSummary) } };
  });
};

