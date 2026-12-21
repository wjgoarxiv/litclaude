// The session-start step of the icon font: when no icon font is here, a detached child installs the pinned
// one, at most once a day. SessionStart never waits on it: this file only reads one small throttle file,
// asks the cached font look, writes the throttle and starts the child. The child has a 60 second clock and
// says nothing; a failed or offline download leaves the next day's session to try again. Run as a script
// (`node icon-font-session.mjs <product home>`) it is that child.

import { spawn } from "node:child_process";
import { mkdirSync, readFileSync, renameSync, rmSync, writeFileSync } from "node:fs";
import { homedir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { iconFontDir, installIconFont, loadIconFontArchive } from "./icon-font.mjs";
import { forgetNerdFont, nerdFontInstalledCached } from "./round-caps.mjs";

export const SESSION_FONT_INTERVAL_MS = 24 * 60 * 60 * 1000;
export const SESSION_FONT_TIMEOUT_MS = 60_000;

export const sessionFontThrottlePath = (litHome) => join(litHome, "icon-font", "session-attempt.json");

// What the child needs and nothing else: it downloads one archive and writes one folder.
const CHILD_ENV = ["PATH", "HOME", "USERPROFILE", "XDG_DATA_HOME", "LITCLAUDE_HOME", "LITCLAUDE_ICON_FONT_SOURCE", "LITCLAUDE_HUD_STATE_ROOT", "TMPDIR", "SystemRoot"];

const startChild = ({ env, litHome }) => {
  const child = spawn(process.execPath, [fileURLToPath(import.meta.url), litHome], {
    detached: true,
    stdio: "ignore",
    windowsHide: true,
    env: Object.fromEntries(CHILD_ENV.filter((name) => env[name] !== undefined).map((name) => [name, env[name]])),
  });
  child.once("error", () => {});
  child.unref();
  return true;
};

const lastAttempt = (path) => {
  try {
    const at = JSON.parse(readFileSync(path, "utf8")).attemptedAt;
    return Number.isFinite(at) ? at : null;
  } catch {
    return null;
  }
};

/**
 * "unsupported" (Windows), "throttled" (an attempt in the last day), "present" (an icon font is here),
 * "scheduled" or "spawn-error". The caller has already checked the background-network opt-outs.
 */
export const scheduleSessionIconFont = async ({
  env = process.env,
  platform = process.platform,
  home = env.HOME?.trim() || homedir(),
  litHome = env.LITCLAUDE_HOME?.trim() || join(home, ".litclaude"),
  now = Date.now(),
  hasFont = () => nerdFontInstalledCached({ ...env, HOME: home }, now),
  spawnChild = startChild,
} = {}) => {
  try {
    if (!iconFontDir({ platform, env, home })) return "unsupported";
    const path = sessionFontThrottlePath(litHome);
    const before = lastAttempt(path);
    if (before !== null && before <= now && now - before < SESSION_FONT_INTERVAL_MS) return "throttled";
    if (await hasFont()) return "present";
    mkdirSync(dirname(path), { recursive: true });
    const staging = `${path}.${process.pid}.tmp`;
    writeFileSync(staging, `${JSON.stringify({ attemptedAt: now })}\n`);
    renameSync(staging, path);
    if (spawnChild({ env, litHome }) !== false) return "scheduled";
    // A child that never started tried nothing, so the next session may try again.
    rmSync(path, { force: true });
    return "spawn-error";
  } catch {
    return "spawn-error";
  }
};

const runChild = async () => {
  const litHome = process.argv[2];
  const env = process.env;
  const home = env.HOME?.trim() || homedir();
  setTimeout(() => process.exit(0), SESSION_FONT_TIMEOUT_MS);
  try {
    const archive = await loadIconFontArchive({ env });
    installIconFont({ archive, env, home, litHome });
    forgetNerdFont({ ...env, HOME: home });
  } catch {
    // Offline or refused: the throttle file keeps this to one try a day.
  }
  process.exit(0);
};

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1] && process.argv[2]) await runChild();
