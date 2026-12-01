import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { closeSync, existsSync, mkdirSync, openSync, readFileSync, renameSync, rmSync, statSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { ignitionStateRoot } from "./hud-ignition.mjs";

// The status line's Git text. The host redraws the status line many times a minute and starts a
// new process each time, so this must stay cheap on a slow file system (a Windows drive read from
// WSL, a network mount, a very large repository), where one `git status` can take half a minute:
//   - the last text is cached per folder, outside the repository, and most redraws only read it;
//   - one process collects at a time; the others return the last text;
//   - every git call has a time limit and the whole collection has one budget; a repository that
//     runs out of time shows what was learned (the branch alone) and is asked again later, after
//     one minute at first and up to five when it keeps running out;
//   - untracked folders are counted as one entry, never walked file by file.

const MIN_TTL_MS = 5_000;
const MAX_TTL_MS = 5 * 60_000;
const SLOW_TTL_MS = 60_000;
const STALE_LOCK_MS = 60_000;
const DEFAULT_TIMEOUT_MS = 1_500;
const DEFAULT_STATUS_TIMEOUT_MS = 4_000;
const DEFAULT_BUDGET_MS = 5_000;

// The state folder sits in the temp folder, which other accounts on a shared machine can write.
// A folder owned by someone else is not used, and a cached text with a control character is not
// shown: a Git ref name cannot hold one, so a real record never does.
const ownFolder = (root) => {
  try {
    mkdirSync(root, { recursive: true, mode: 0o700 });
    const uid = process.getuid?.();
    return uid === undefined || statSync(root).uid === uid;
  } catch {
    return false;
  }
};
const CONTROL = /[\u0000-\u001f\u007f]/u;

const keyFor = (cwd) => createHash("sha256").update(cwd).digest("hex").slice(0, 24);
const cachePath = (cwd, env) => join(ignitionStateRoot(env), `git-${keyFor(cwd)}.json`);
export const hudGitLockPath = (cwd, env = process.env) => join(ignitionStateRoot(env), `git-${keyFor(cwd)}.lock`);

const realGit = (cwd) => (args, timeoutMs) =>
  execFileSync("git", ["-C", cwd, ...args], {
    encoding: "utf8",
    stdio: ["ignore", "pipe", "ignore"],
    timeout: timeoutMs,
    killSignal: "SIGKILL",
    windowsHide: true,
  });

const readCache = (file, cwd) => {
  try {
    const record = JSON.parse(readFileSync(file, "utf8"));
    if (record?.cwd !== cwd || typeof record.text !== "string" || CONTROL.test(record.text)) return null;
    if (!Number.isFinite(record.at) || !Number.isFinite(record.ttlMs)) return null;
    return record;
  } catch {
    return null;
  }
};

const writeCache = (file, record) => {
  const tmp = `${file}.${process.pid}.tmp`;
  try {
    writeFileSync(tmp, JSON.stringify(record));
    renameSync(tmp, file);
  } catch {
    rmSync(tmp, { force: true });
  }
};

const takeLock = (lock) => {
  for (let attempt = 0; attempt < 2; attempt += 1) {
    try {
      closeSync(openSync(lock, "wx"));
      return true;
    } catch {
      try {
        if (Date.now() - statSync(lock).mtimeMs < STALE_LOCK_MS) return false;
        rmSync(lock, { force: true });
      } catch {
        return false;
      }
    }
  }
  return false;
};

const collect = (run, { timeoutMs, statusTimeoutMs, budgetMs }) => {
  const end = Date.now() + budgetMs;
  const left = (limit) => Math.max(1, Math.min(limit, end - Date.now()));
  const branch = run(["branch", "--show-current"], left(timeoutMs)).trim();
  if (!branch) return { text: "", slow: false };
  let status;
  try {
    status = run(["--no-optional-locks", "status", "--porcelain", "--untracked-files=normal"], left(statusTimeoutMs)).trim();
  } catch (error) {
    if (error?.code === "ETIMEDOUT") return { text: branch, slow: true };
    throw error;
  }
  const count = status ? status.split(/\r?\n/u).length : 0;
  const head = `${branch}${count > 0 ? ` +${count}` : ""}`;
  try {
    run(["rev-parse", "--abbrev-ref", "@{upstream}"], left(timeoutMs));
    const [ahead, behind] = run(["rev-list", "--left-right", "--count", "HEAD...@{upstream}"], left(timeoutMs)).trim().split(/\s+/u).map(Number);
    return { text: `${head} ${`${ahead > 0 ? `↑${ahead}` : ""}${behind > 0 ? `↓${behind}` : ""}` || "✓"}`, slow: false };
  } catch (error) {
    // Out of time is not "in sync": the mark is left out. No upstream keeps the plain mark.
    if (error?.code === "ETIMEDOUT") return { text: head, slow: true };
    return { text: `${head} ✓`, slow: false };
  }
};

export function hudGitStatus(
  cwd,
  { env = process.env, now = Date.now, run, timeoutMs = DEFAULT_TIMEOUT_MS, statusTimeoutMs = DEFAULT_STATUS_TIMEOUT_MS, budgetMs = DEFAULT_BUDGET_MS } = {},
) {
  if (!cwd || !existsSync(cwd)) return "";
  if (!ownFolder(ignitionStateRoot(env))) return "";
  const file = cachePath(cwd, env);
  const cached = readCache(file, cwd);
  const startedAt = now();
  if (cached && startedAt - cached.at >= 0 && startedAt - cached.at < cached.ttlMs) return cached.text;
  const lock = hudGitLockPath(cwd, env);
  if (!takeLock(lock)) return cached?.text ?? "";
  try {
    const wallStart = Date.now();
    let result;
    try {
      result = collect(run ?? realGit(cwd), { timeoutMs, statusTimeoutMs, budgetMs });
    } catch (error) {
      result = { text: "", slow: error?.code === "ETIMEDOUT" };
    }
    // A repository that answers slowly is asked less often: ten times its own cost, within limits.
    const cost = Date.now() - wallStart;
    const slowRuns = result.slow ? (Number.isInteger(cached?.slowRuns) ? cached.slowRuns : 0) + 1 : 0;
    const ttlMs = result.slow
      ? Math.min(MAX_TTL_MS, SLOW_TTL_MS * 2 ** Math.min(slowRuns - 1, 8))
      : Math.min(MAX_TTL_MS, Math.max(MIN_TTL_MS, cost * 10));
    writeCache(file, { cwd, text: result.text, at: startedAt, ttlMs, slowRuns });
    return result.text;
  } finally {
    rmSync(lock, { force: true });
  }
}
