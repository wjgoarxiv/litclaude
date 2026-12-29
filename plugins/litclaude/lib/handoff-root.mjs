// Which project the automatic handoff belongs to. Claude Code moves a session's working folder with every `cd`, so the
// folder the session started in decides (CLAUDE_PROJECT_DIR for a hook, `workspace.project_dir` for the status line).
// The mod only sees the working folder: while the session is outside its project the hooks keep the start folder in
// `<litHome>/session-start/<session>.json`. That is the user's own folder on purpose; in a shared temp folder another
// user could plant a path there.

import { closeSync, constants, lstatSync, mkdirSync, openSync, readFileSync, realpathSync, renameSync, rmSync, statSync, writeFileSync } from "node:fs";
import { dirname, isAbsolute, join } from "node:path";

import { markLitHome } from "./mark.mjs";
import { SESSION_START_DIR, safeId } from "./mod/compact.mjs";
import { resolveProjectStateRoot } from "./project-state-root.mjs";

const real = (path) => {
  try {
    return realpathSync(path);
  } catch {
    return path;
  }
};

const isFolder = (path) => {
  try {
    return typeof path === "string" && isAbsolute(path) && statSync(path).isDirectory();
  } catch {
    return false;
  }
};

/**
 * `{ stateRoot, cwd, outside }`: the root that holds the handoff's state and the folder its file is looked for from.
 * Outside means that the working folder belongs to another state root than the start folder, a repository nested in a
 * start folder that is none included. Without a usable start folder the working folder decides.
 */
export const handoffPlace = ({ cwd, startDir }) => {
  const own = resolveProjectStateRoot(cwd);
  if (!isFolder(startDir)) return { stateRoot: own, cwd, outside: false };
  const stateRoot = resolveProjectStateRoot(startDir);
  return real(stateRoot) === real(own) ? { stateRoot: own, cwd, outside: false } : { stateRoot, cwd: startDir, outside: true };
};

const recordPath = (sessionId, env) => {
  const id = safeId(sessionId);
  return id === null ? null : join(markLitHome(env), SESSION_START_DIR, `${id}.json`);
};

/** The start folder the hooks noted for this session, or null. */
export const readSessionStart = (sessionId, env = process.env) => {
  try {
    const path = recordPath(sessionId, env);
    if (path === null || !lstatSync(path).isFile()) return null;
    const { start } = JSON.parse(readFileSync(path, "utf8"));
    return isFolder(start) ? start : null;
  } catch {
    return null;
  }
};

/** Keeps the note right: written while the session is outside its project, gone otherwise. Never throws. */
export const noteSessionStart = ({ sessionId, place, env = process.env }) => {
  try {
    const path = recordPath(sessionId, env);
    if (path === null) return;
    if (!place?.outside) {
      rmSync(path, { force: true });
      return;
    }
    if (readSessionStart(sessionId, env) === place.cwd) return;
    mkdirSync(dirname(path), { recursive: true, mode: 0o700 });
    const staging = `${path}.${process.pid}.tmp`;
    const fd = openSync(staging, constants.O_WRONLY | constants.O_CREAT | constants.O_TRUNC | (constants.O_NOFOLLOW ?? 0), 0o600);
    try {
      writeFileSync(fd, JSON.stringify({ start: place.cwd }));
    } finally {
      closeSync(fd);
    }
    renameSync(staging, path);
  } catch {
    // Only the mod's compaction depends on the note; the hooks know the start folder themselves.
  }
};
