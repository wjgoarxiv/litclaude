// The zero-touch start-work snapshot: at run start the project's files are recorded in a private bare git
// store, `.litclaude/snapshots.git`, as the commit `refs/runs/<work-id>`, through a private index, so the
// project's own git (its index, refs and hooks) is never touched. `add -A --force` takes ignored files too
// (plans, handoffs, evidence). Left out: `.git`, the state folder, `node_modules`, `.env*`, `*.pem`, `*.key`,
// `id_*` and any file over 5 MB. In a project over 500 MB or 50,000 files the largest folders are left out until
// the rest fits; their names go into the commit message and the run record, and the ref is `refs/partial/<work-id>`, so a
// LitClaude that does not know left-out folders finds no snapshot instead of removing them. The last five run refs are
// kept. A folder holding its own `.git` is not saved, not counted and never touched by a restore.
//
// A restore deletes nothing: what it writes over, and with `--exact` what it takes away, is first moved to
// `.litclaude/restored-over/<work-id>-<time>/`, under the same names.
import { execFileSync } from "node:child_process";
import { existsSync, lstatSync, mkdirSync, readFileSync, readdirSync, renameSync, rmSync, rmdirSync, writeFileSync } from "node:fs";
import { join, posix, relative, resolve, sep } from "node:path";

import { prepareStateDir } from "./project-state-root.mjs";

export const SNAPSHOT_STORE = join(".litclaude", "snapshots.git");
export const SNAPSHOT_LIMITS = Object.freeze({ fileBytes: 5 * 1024 * 1024, totalBytes: 500 * 1024 * 1024, files: 50_000, keep: 5, timeoutMs: 60_000 });
const RESTORE_MS = 10 * SNAPSHOT_LIMITS.timeoutMs;
const SKIPPED_DIRS = new Set([".git", ".litclaude", "node_modules"]);
const SECRET_NAME = /^\.env|\.pem$|\.key$|^id_/u;
const EXCLUDES = [":(exclude,glob).litclaude/**", ":(exclude,glob)**/node_modules/**", ":(exclude,glob)**/.env*", ":(exclude,glob)**/*.pem", ":(exclude,glob)**/*.key", ":(exclude,glob)**/id_*"];
const WORK_ID = /^[A-Za-z0-9._-]{1,80}$/u;

export class SnapshotError extends Error {}

// A folder git itself takes for a repository. One whose `.git` leads nowhere (a copied submodule) is an ordinary folder.
const isRepository = (path) => {
  const dot = lstatSync(join(path, ".git"), { throwIfNoEntry: false });
  if (!dot) return false;
  let store = join(path, ".git");
  if (dot.isFile()) {
    const [, to] = /^gitdir:\s*(.+?)\s*$/mu.exec(readFileSync(store, "utf8")) ?? [];
    if (!to) return false;
    store = resolve(path, to);
  }
  return existsSync(join(store, "HEAD")) && ["objects", "commondir"].some((name) => existsSync(join(store, name)));
};
// One folder: its own files, the ones over the size limit apart (they are never saved, so they are not counted), its
// subfolders, and the count and bytes of all of it. Links are not followed; the folders in `skip` are not entered.
const readTree = (root, dir, { fileBytes, deadline = Number.POSITIVE_INFINITY, skip = new Set(), repos = [] }) => {
  if (Date.now() > deadline) throw new SnapshotError("the snapshot took longer than 60 s");
  const relOf = (path) => relative(root, path).split(sep).join("/");
  const node = { rel: relOf(dir), files: [], large: [], dirs: [], count: 0, bytes: 0 };
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const path = join(dir, entry.name);
    if (entry.isDirectory()) {
      if (SKIPPED_DIRS.has(entry.name) || skip.has(relOf(path))) continue;
      if (isRepository(path)) repos.push(relOf(path));
      else node.dirs.push(readTree(root, path, { fileBytes, deadline, skip, repos }));
      continue;
    }
    // `.git` is a file in a git worktree.
    if (entry.name === ".git" || SECRET_NAME.test(entry.name)) continue;
    const size = entry.isFile() ? lstatSync(path).size : 0;
    (size > fileBytes ? node.large : node.files).push({ rel: relOf(path), size });
  }
  const saved = [...node.files, ...node.dirs.map(({ count, bytes }) => ({ count, size: bytes }))];
  node.count = saved.reduce((sum, { count = 1 }) => sum + count, 0);
  node.bytes = saved.reduce((sum, { size }) => sum + size, 0);
  return node;
};
// More left-out folders than this are named by the folders that hold them: git takes each as an argument.
const MAX_LEFT_OUT = 1000;
const gathered = (dirs) => {
  let list = dirs;
  while (list.length > MAX_LEFT_OUT) {
    const up = [...new Set(list.map((dir) => (dir.includes("/") ? posix.dirname(dir) : dir)))];
    if (up.length === list.length && up.every((dir) => !dir.includes("/"))) throw new SnapshotError(`more than ${MAX_LEFT_OUT} folders would have to be left out`);
    const named = new Set(up);
    list = up.filter((dir) => !isUnder(dir, named));
  }
  return list.sort();
};
// Whether `rel` lies inside one of the folders of the set.
const isUnder = (rel, dirs) => {
  for (let at = rel.lastIndexOf("/"); at > 0; at = rel.lastIndexOf("/", at - 1)) if (dirs.has(rel.slice(0, at))) return true;
  return false;
};
const filesIn = (node, kind = "files") => [...node[kind], ...node.dirs.flatMap((dir) => filesIn(dir, kind))];

// The folders to leave out so that the rest fits: a folder that fits what is left is kept whole; else its own files are
// kept, then its subfolders from the smallest up, and only the first one that does not fit is opened further.
const foldersLeftOut = (node, left, limits) => {
  const fits = ({ count, bytes }) => count <= left.files && bytes <= left.bytes;
  const take = ({ count, bytes }) => { left.files -= count; left.bytes -= bytes; };
  if (fits(node)) {
    take(node);
    return [];
  }
  const own = { count: node.files.length, bytes: node.files.reduce((sum, { size }) => sum + size, 0) };
  if (!fits(own)) return [node.rel];
  take(own);
  const weight = ({ count, bytes }) => Math.max(count / limits.files, bytes / limits.totalBytes);
  let opened = false;
  return [...node.dirs].sort((a, b) => weight(a) - weight(b)).flatMap((dir) => {
    if (opened && !fits(dir)) return [dir.rel];
    opened ||= !fits(dir);
    return foldersLeftOut(dir, left, limits);
  });
};

// `init` takes the store as its argument; every other call names the store and the project as work tree.
const gitRunner = (root, store, index, deadline) => (args, input) => {
  const left = deadline - Date.now();
  if (left <= 0) throw new SnapshotError("the snapshot took longer than 60 s");
  const env = Object.fromEntries(Object.entries(process.env).filter(([key]) => !key.startsWith("GIT_")));
  const scope = args[0] === "init" ? [] : ["--git-dir", store, "--work-tree", root];
  return execFileSync("git", [...scope, "-c", "core.autocrlf=false", "-c", "core.fsmonitor=false", "-c", "core.hooksPath=/dev/null", ...args], {
    cwd: root,
    encoding: "utf8",
    input,
    timeout: left,
    maxBuffer: 64 * 1024 * 1024,
    stdio: ["pipe", "pipe", "pipe"],
    env: { ...env, GIT_INDEX_FILE: index, GIT_AUTHOR_NAME: "LitClaude", GIT_AUTHOR_EMAIL: "snapshot@litclaude.invalid", GIT_COMMITTER_NAME: "LitClaude", GIT_COMMITTER_EMAIL: "snapshot@litclaude.invalid" },
  }).replace(/\n+$/u, "");
};
// Files are saved and written back byte for byte: this file wins over the project's own `.gitattributes`.
const RAW_BYTES = "* -text -filter -ident -working-tree-encoding\n";
const storesRawBytes = (store, raw = true) => {
  const file = join(store, "info", "attributes");
  if (!raw) return rmSync(file, { force: true });
  mkdirSync(join(store, "info"), { recursive: true });
  writeFileSync(file, RAW_BYTES);
};
// A git that was stopped leaves its lock behind; past the time any call here may take, nobody holds it.
const dropStaleLock = (index) => {
  const lock = lstatSync(`${index}.lock`, { throwIfNoEntry: false });
  if (lock && Date.now() - lock.mtimeMs > RESTORE_MS) rmSync(`${index}.lock`, { force: true });
};

const failure = (error) => {
  if (error?.code === "ENOENT") return "git is not installed";
  if (error?.code === "ETIMEDOUT" || error?.signal === "SIGTERM") return "the snapshot took longer than 60 s";
  return error instanceof SnapshotError ? error.message : `git failed: ${String(error?.stderr || error?.message || error).trim().split("\n")[0].slice(0, 160)}`;
};

// Keeps the newest `keep` run refs (by the time in their message) and drops the rest.
// A ref dated after `now`, the snapshot just taken, came from a clock that ran ahead: those are counted apart, so they
// never push out that snapshot or the ones after it.
const pruneRuns = (git, keep, now) => {
  const listed = git(["for-each-ref", "--format=%(refname) %(contents:subject)", "refs/runs/", "refs/partial/"]).split("\n").filter(Boolean);
  const runs = listed.map((line) => {
    const [ref, ...subject] = line.split(" ");
    return { ref, at: Number(/at (\d+)/u.exec(subject.join(" "))?.[1] ?? 0) };
  }).sort((a, b) => b.at - a.at);
  const extra = [...runs.filter(({ at }) => at > now).slice(keep), ...runs.filter(({ at }) => at <= now).slice(keep)];
  for (const { ref } of extra) git(["update-ref", "-d", ref]);
};

const sizeOf = (files) => files.reduce((sum, { size }) => sum + size, 0);
// ASCII only: git gives a message back in another Unicode form or encoding than the names on disk.
const asciiJson = (value) => JSON.stringify(value).replace(/[^\x20-\x7e]/gu, (ch) => ch.split("").map((unit) => `\\u${unit.charCodeAt(0).toString(16).padStart(4, "0")}`).join(""));
// What a snapshot says about itself: the folders and large files it left out, and that it holds raw bytes. One from
// before that was recorded left no folder out and went through the project's own filters.
const recorded = (git, ref) => {
  const body = git(["show", "-s", "--format=%b", ref]);
  return { left_out: [], large: [], raw: false, ...(body ? JSON.parse(body) : {}) };
};

/** Records `root` as `refs/runs/<workId>`. Returns `{ ok, ref, files, bytes, left_out, large_in }` or `{ ok: false, reason }`; never throws. */
export const takeSnapshot = (root, workId, limits = SNAPSHOT_LIMITS) => {
  if (!WORK_ID.test(String(workId))) return { ok: false, reason: "invalid work id" };
  const deadline = Date.now() + limits.timeoutMs;
  const store = join(root, SNAPSHOT_STORE);
  const index = join(store, `index-${workId}`);
  try {
    const repos = [];
    const project = readTree(root, root, { fileBytes: limits.fileBytes, deadline, repos });
    const leftOut = gathered(foldersLeftOut(project, { files: limits.files, bytes: limits.totalBytes }, limits));
    if (leftOut.includes("")) return { ok: false, reason: `the files directly in the project folder are over ${limits.totalBytes / 1024 / 1024} MB or ${limits.files} files` };
    const leftOutSet = new Set(leftOut);
    const outside = ({ rel }) => !isUnder(rel, leftOutSet);
    if (!prepareStateDir(store)) return { ok: false, reason: "the state folder is a symlink or not a folder" };
    const git = gitRunner(root, store, index, deadline);
    if (!existsSync(join(store, "HEAD"))) git(["init", "--bare", "-q", store]);
    storesRawBytes(store);
    dropStaleLock(index);
    const large = filesIn(project, "large").filter(outside);
    const excluded = [...leftOut, ...repos, ...large.map(({ rel }) => rel)].map((rel) => `:(exclude,literal)${rel}`);
    // On stdin: thousands of names do not fit a command line.
    git(["add", "-A", "--force", "--pathspec-from-file=-", "--pathspec-file-nul"], [".", ...EXCLUDES, ...excluded].join("\0"));
    const tree = git(["write-tree"]);
    const at = Date.now();
    const about = asciiJson({ left_out: leftOut, large: large.map(({ rel }) => rel), raw: true });
    const commit = git(["commit-tree", tree, "-F", "-"], `litclaude snapshot ${workId} at ${at}\n\n${about}\n`);
    const [kind, other] = leftOut.length ? ["partial", "runs"] : ["runs", "partial"];
    const ref = `refs/${kind}/${workId}`;
    git(["update-ref", ref, commit]);
    git(["update-ref", "-d", `refs/${other}/${workId}`]);
    pruneRuns(git, limits.keep, at);
    const kept = filesIn(project).filter(outside);
    const bytes = sizeOf(kept);
    // Large files are named when the project is over the limit only because of them.
    const largeIn = bytes + sizeOf(large) > limits.totalBytes ? [...new Set(large.map(({ rel }) => (rel.includes("/") ? posix.dirname(rel) : "")))].sort().slice(0, MAX_LEFT_OUT) : [];
    return { ok: true, ref, commit, files: kept.length, bytes, left_out: leftOut, large_in: largeIn, taken_at: new Date(at).toISOString() };
  } catch (error) {
    return { ok: false, reason: failure(error) };
  } finally {
    rmSync(index, { force: true });
  }
};

/**
 * Writes the files of `refs/runs/<workId>` back into `root` where they differ; `exact` also takes away files made since
 * that the snapshot does not have (outside its own exclusions and what it left out). Both go to the folder named in
 * `saved_in` first: `overwritten` lists what was written over, `removed` what was taken away. A file older than the
 * snapshot was never saved or was moved, so it stays and is named in `kept_older`. Throws SnapshotError.
 */
export const restoreSnapshot = (root, workId, { exact = false } = {}) => {
  if (!WORK_ID.test(String(workId))) throw new SnapshotError("invalid work id");
  const store = join(root, SNAPSHOT_STORE);
  if (!existsSync(join(store, "HEAD"))) throw new SnapshotError(`no snapshot store in ${root}`);
  const index = join(store, `index-restore-${workId}`);
  const git = gitRunner(root, store, index, Date.now() + RESTORE_MS);
  const holds = (name) => {
    try {
      return Boolean(git(["rev-parse", "--verify", "-q", `${name}^{commit}`]));
    } catch {
      return false;
    }
  };
  const at = (rel) => join(root, ...rel.split("/"));
  const statOf = (rel) => lstatSync(at(rel), { throwIfNoEntry: false });
  const savedIn = `.litclaude/restored-over/${workId}-${Date.now()}`;
  let moved = 0;
  // A rename: the bytes, the mode and the dates stay as they are.
  const setAside = (rel) => {
    const to = join(at(savedIn), ...rel.split("/"));
    if (!prepareStateDir(at(savedIn))) throw new SnapshotError("the state folder is a symlink or not a folder");
    mkdirSync(join(to, ".."), { recursive: true });
    renameSync(at(rel), to);
    moved += 1;
  };
  // What stands where a saved file goes: the file itself, or the first thing on the way there that is no folder.
  const inTheWay = (rel) => {
    const parts = rel.split("/");
    for (let depth = 1; depth <= parts.length; depth += 1) {
      const here = parts.slice(0, depth).join("/");
      const stats = statOf(here);
      if (!stats) return null;
      if (depth === parts.length || !stats.isDirectory()) return here;
    }
    return null;
  };
  try {
    const ref = [`refs/runs/${workId}`, `refs/partial/${workId}`].find(holds);
    if (!ref) throw new SnapshotError(`no snapshot for ${workId}; the last ${SNAPSHOT_LIMITS.keep} runs are kept`);
    const about = recorded(git, ref);
    storesRawBytes(store, about.raw);
    dropStaleLock(index);
    git(["read-tree", ref]);
    // A repository inside the project (mode 160000, in snapshots before 2026-12-24) stays as it is, whatever stands there.
    const entries = git(["ls-files", "-s", "-z"]).split("\0").filter(Boolean).map((line) => ({ nested: line.startsWith("160000 "), name: line.slice(line.indexOf("\t") + 1) }));
    const nested = entries.filter((entry) => entry.nested);
    if (nested.length) git(["update-index", "-z", "--index-info"], nested.map(({ name }) => `0 ${"0".repeat(40)}\t${name}\0`).join(""));
    // A file that did not change is not written again, so it keeps its mode and dates. Exit 1: some files differ.
    try { git(["update-index", "-q", "--refresh"]); } catch (error) { if (error?.status !== 1) throw error; }
    const names = entries.filter((entry) => !entry.nested).map(({ name }) => name);
    const saved = new Set(names);
    const overwritten = [];
    for (const rel of git(["diff-files", "--name-only", "-z"]).split("\0")) {
      const there = saved.has(rel) ? inTheWay(rel) : null;
      if (!there) continue;
      setAside(there);
      overwritten.push(there);
    }
    // Without `-f`: a file that appeared since then is somebody's new work, so it stays and the restore says so.
    git(["checkout-index", "-a"]);
    const removed = [];
    const older = [];
    if (exact) {
      const kept = new Set(names.map((rel) => rel.normalize("NFC")));
      // A folder renamed only in case holds the saved files under another spelling.
      const idOf = (rel) => { const stats = statOf(rel); return stats && `${stats.dev}:${stats.ino}`; };
      const keptIds = new Set(names.map(idOf));
      const large = new Set(about.large);
      const takenAt = Number(/ at (\d+)$/u.exec(git(["show", "-s", "--format=%s", ref]))?.[1] ?? 0);
      for (const { rel } of filesIn(readTree(root, root, { fileBytes: SNAPSHOT_LIMITS.fileBytes, skip: new Set(about.left_out) }))) {
        if (kept.has(rel.normalize("NFC")) || keptIds.has(idOf(rel))) continue;
        if (large.has(rel) || statOf(rel).birthtimeMs < takenAt) {
          older.push(rel);
          continue;
        }
        setAside(rel);
        removed.push(rel);
      }
      for (const rel of removed) {
        const parts = rel.split("/");
        for (let depth = parts.length - 1; depth > 0; depth -= 1) {
          try { rmdirSync(join(root, ...parts.slice(0, depth))); } catch { break; }
        }
      }
    }
    return {
      ok: true, work_id: workId, restored: names.length, removed,
      ...(overwritten.length ? { overwritten } : {}), ...(moved ? { saved_in: savedIn } : {}),
      ...(older.length ? { kept_older: older } : {}), ...(about.left_out.length ? { left_out: about.left_out } : {}),
    };
  } catch (error) {
    const reason = error instanceof SnapshotError ? error.message : failure(error);
    throw new SnapshotError(moved ? `${reason}; the files moved so far are in ${savedIn}` : reason);
  } finally {
    rmSync(index, { force: true });
  }
};
