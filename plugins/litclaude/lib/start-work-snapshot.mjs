// The zero-touch start-work snapshot: at run start the project's files are recorded in a private bare git
// store, `.litclaude/snapshots.git`, as the commit `refs/runs/<work-id>`, through a private index, so the
// project's own git (its index, refs and hooks) is never touched. `add -A --force` takes ignored files too
// (plans, handoffs, evidence). Left out: `.git`, the state folder, `node_modules`, `.env*`, `*.pem`, `*.key`,
// `id_*` and any file over 5 MB. A project over 500 MB or 50,000 files gets no snapshot. The last five run
// refs are kept. A folder holding its own `.git` is recorded by git as a link, not its files, so it is not
// counted here and `--exact` never removes anything inside it.
import { execFileSync } from "node:child_process";
import { existsSync, lstatSync, readdirSync, rmSync, rmdirSync } from "node:fs";
import { join, relative, sep } from "node:path";

import { prepareStateDir } from "./project-state-root.mjs";

export const SNAPSHOT_STORE = join(".litclaude", "snapshots.git");
export const SNAPSHOT_LIMITS = Object.freeze({ fileBytes: 5 * 1024 * 1024, totalBytes: 500 * 1024 * 1024, files: 50_000, keep: 5, timeoutMs: 20_000 });
const SKIPPED_DIRS = new Set([".git", ".litclaude", "node_modules"]);
const SECRET_NAME = /^\.env|\.pem$|\.key$|^id_/u;
const EXCLUDES = [":(exclude,glob).litclaude/**", ":(exclude,glob)**/node_modules/**", ":(exclude,glob)**/.env*", ":(exclude,glob)**/*.pem", ":(exclude,glob)**/*.key", ":(exclude,glob)**/id_*"];
const WORK_ID = /^[A-Za-z0-9._-]{1,80}$/u;

export class SnapshotError extends Error {}

// The files the snapshot policy covers, with sizes; null once a limit is passed. Links are not followed.
const projectFiles = (root, limits) => {
  const files = [];
  let bytes = 0;
  const walk = (dir) => {
    for (const entry of readdirSync(dir, { withFileTypes: true })) {
      const path = join(dir, entry.name);
      if (entry.isDirectory()) {
        if (SKIPPED_DIRS.has(entry.name) || existsSync(join(path, ".git"))) continue;
        if (walk(path) === null) return null;
        continue;
      }
      if (SECRET_NAME.test(entry.name)) continue;
      const size = entry.isFile() ? lstatSync(path).size : 0;
      files.push({ rel: relative(root, path).split(sep).join("/"), size });
      bytes += size;
      if (files.length > limits.files || bytes > limits.totalBytes) return null;
    }
    return true;
  };
  return walk(root) === null ? null : { files, bytes };
};

// `init` takes the store as its argument; every other call names the store and the project as work tree.
const gitRunner = (root, store, index, deadline) => (args, input) => {
  const left = deadline - Date.now();
  if (left <= 0) throw new SnapshotError("the snapshot took longer than 20 s");
  const env = Object.fromEntries(Object.entries(process.env).filter(([key]) => !key.startsWith("GIT_")));
  const scope = args[0] === "init" ? [] : ["--git-dir", store, "--work-tree", root];
  return execFileSync("git", [...scope, "-c", "core.autocrlf=false", "-c", "core.fsmonitor=false", ...args], {
    cwd: root,
    encoding: "utf8",
    input,
    timeout: left,
    maxBuffer: 64 * 1024 * 1024,
    stdio: ["pipe", "pipe", "pipe"],
    env: { ...env, GIT_INDEX_FILE: index, GIT_AUTHOR_NAME: "LitClaude", GIT_AUTHOR_EMAIL: "snapshot@litclaude.invalid", GIT_COMMITTER_NAME: "LitClaude", GIT_COMMITTER_EMAIL: "snapshot@litclaude.invalid" },
  }).trim();
};

const failure = (error) => {
  if (error?.code === "ENOENT") return "git is not installed";
  if (error?.code === "ETIMEDOUT" || error?.signal === "SIGTERM") return "the snapshot took longer than 20 s";
  return error instanceof SnapshotError ? error.message : `git failed: ${String(error?.stderr || error?.message || error).trim().split("\n")[0].slice(0, 160)}`;
};

// Keeps the newest `keep` run refs (by the time in their message) and drops the rest.
const pruneRuns = (git, keep) => {
  const listed = git(["for-each-ref", "--format=%(refname) %(contents:subject)", "refs/runs/"]).split("\n").filter(Boolean);
  const runs = listed.map((line) => {
    const [ref, ...subject] = line.split(" ");
    return { ref, at: Number(/at (\d+)/u.exec(subject.join(" "))?.[1] ?? 0) };
  }).sort((a, b) => b.at - a.at);
  for (const { ref } of runs.slice(keep)) git(["update-ref", "-d", ref]);
};

/** Records `root` as `refs/runs/<workId>`. Returns `{ ok, ref, files, bytes }` or `{ ok: false, reason }`; never throws. */
export const takeSnapshot = (root, workId, limits = SNAPSHOT_LIMITS) => {
  if (!WORK_ID.test(String(workId))) return { ok: false, reason: "invalid work id" };
  const deadline = Date.now() + limits.timeoutMs;
  const store = join(root, SNAPSHOT_STORE);
  const index = join(store, `index-${workId}`);
  try {
    const listed = projectFiles(root, limits);
    if (!listed) return { ok: false, reason: `the project is over ${limits.totalBytes / 1024 / 1024} MB or ${limits.files} files` };
    if (!prepareStateDir(store)) return { ok: false, reason: "the state folder is a symlink or not a folder" };
    const git = gitRunner(root, store, index, deadline);
    if (!existsSync(join(store, "HEAD"))) git(["init", "--bare", "-q", store]);
    const large = listed.files.filter(({ size }) => size > limits.fileBytes).map(({ rel }) => `:(exclude,literal)${rel}`);
    git(["add", "-A", "--force", "--", ".", ...EXCLUDES, ...large]);
    const tree = git(["write-tree"]);
    const at = Date.now();
    const commit = git(["commit-tree", tree, "-m", `litclaude snapshot ${workId} at ${at}`]);
    const ref = `refs/runs/${workId}`;
    git(["update-ref", ref, commit]);
    pruneRuns(git, limits.keep);
    const kept = listed.files.filter(({ size }) => size <= limits.fileBytes);
    return { ok: true, ref, commit, files: kept.length, bytes: kept.reduce((sum, { size }) => sum + size, 0), taken_at: new Date(at).toISOString() };
  } catch (error) {
    return { ok: false, reason: failure(error) };
  } finally {
    rmSync(index, { force: true });
  }
};

/**
 * Writes the files of `refs/runs/<workId>` back into `root`, leaving newer files alone; `exact` also
 * removes files the snapshot did not have (outside the snapshot's own exclusions). Throws SnapshotError.
 */
export const restoreSnapshot = (root, workId, { exact = false } = {}) => {
  if (!WORK_ID.test(String(workId))) throw new SnapshotError("invalid work id");
  const store = join(root, SNAPSHOT_STORE);
  if (!existsSync(join(store, "HEAD"))) throw new SnapshotError(`no snapshot store in ${root}`);
  const index = join(store, `index-restore-${workId}`);
  const git = gitRunner(root, store, index, Date.now() + 10 * SNAPSHOT_LIMITS.timeoutMs);
  const ref = `refs/runs/${workId}`;
  try {
    try {
      git(["rev-parse", "--verify", "-q", `${ref}^{commit}`]);
    } catch {
      throw new SnapshotError(`no snapshot for ${workId}; the last ${SNAPSHOT_LIMITS.keep} runs are kept`);
    }
    git(["read-tree", ref]);
    git(["checkout-index", "-a", "-f"]);
    const kept = new Set(git(["ls-files", "-z"]).split("\0").filter(Boolean));
    const removed = [];
    if (exact) {
      const listed = projectFiles(root, { ...SNAPSHOT_LIMITS, files: Number.POSITIVE_INFINITY, totalBytes: Number.POSITIVE_INFINITY });
      for (const { rel, size } of listed.files) {
        if (kept.has(rel) || size > SNAPSHOT_LIMITS.fileBytes) continue;
        rmSync(join(root, ...rel.split("/")), { force: true });
        removed.push(rel);
      }
      for (const rel of removed) {
        const parts = rel.split("/");
        for (let depth = parts.length - 1; depth > 0; depth -= 1) {
          try { rmdirSync(join(root, ...parts.slice(0, depth))); } catch { break; }
        }
      }
    }
    return { ok: true, work_id: workId, restored: kept.size, removed };
  } catch (error) {
    if (error instanceof SnapshotError) throw error;
    throw new SnapshotError(failure(error));
  } finally {
    rmSync(index, { force: true });
  }
};
