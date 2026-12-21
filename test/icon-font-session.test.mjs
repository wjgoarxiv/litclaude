// The session-start step of the icon font: with no icon font here, at most one detached install try a day,
// never waited on. The child is started with a seam in the unit tests, and for real (against a missing local
// archive, so nothing is downloaded) where the timing and the throttle file are the point.
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, realpathSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";
import { SESSION_FONT_INTERVAL_MS, SESSION_FONT_TIMEOUT_MS, scheduleSessionIconFont, sessionFontThrottlePath } from "../plugins/litclaude/lib/icon-font-session.mjs";
import { nerdFontInstalled } from "../plugins/litclaude/lib/round-caps.mjs";

const root = fileURLToPath(new URL("..", import.meta.url));
const hook = join(root, "plugins/litclaude/bin/litclaude-hook.js");
const skip = process.platform === "win32";
const systemFont = await nerdFontInstalled({ HOME: "/nonexistent", XDG_DATA_HOME: "/nonexistent" });

const scratch = async (work) => {
  const dir = realpathSync(mkdtempSync(join(tmpdir(), "litclaude-font-session-")));
  try {
    const home = join(dir, "home");
    mkdirSync(join(home, "tmp"), { recursive: true });
    return await work({ dir, home, litHome: join(home, ".litclaude") });
  } finally {
    rmSync(dir, { recursive: true, force: true, maxRetries: 10, retryDelay: 100 });
  }
};

test("(g) with no font, a session start schedules one try, and the next ones that day schedule none", () => scratch(async ({ home, litHome }) => {
  const spawned = [];
  const spawnChild = (call) => { spawned.push(call); return true; };
  const run = (now, extra = {}) => scheduleSessionIconFont({ env: { HOME: home }, platform: "darwin", home, litHome, now, hasFont: () => false, spawnChild, ...extra });
  const t0 = Date.UTC(2026, 11, 21, 8);
  assert.equal(await run(t0), "scheduled");
  assert.equal(spawned.length, 1);
  assert.equal(spawned[0].litHome, litHome);
  assert.deepEqual(JSON.parse(readFileSync(sessionFontThrottlePath(litHome), "utf8")), { attemptedAt: t0 });
  for (const later of [1, 60_000, 6 * 3_600_000, SESSION_FONT_INTERVAL_MS - 1]) assert.equal(await run(t0 + later), "throttled", String(later));
  assert.equal(spawned.length, 1, "no second child inside the day");
  assert.equal(await run(t0 + SESSION_FONT_INTERVAL_MS), "scheduled", "a day later it tries again");
  assert.equal(spawned.length, 2);
  assert.equal(SESSION_FONT_TIMEOUT_MS, 60_000);
}));

test("a font that is here, Windows, and a child that cannot start schedule and write nothing wrong", () => scratch(async ({ home, litHome }) => {
  let spawned = 0;
  const spawnChild = () => { spawned += 1; return true; };
  const base = { env: { HOME: home }, home, litHome, now: 1_000_000, spawnChild };
  assert.equal(await scheduleSessionIconFont({ ...base, platform: "darwin", hasFont: () => true }), "present");
  assert.equal(existsSync(sessionFontThrottlePath(litHome)), false, "a font that is here costs no throttle file");
  assert.equal(await scheduleSessionIconFont({ ...base, platform: "win32", hasFont: () => false }), "unsupported");
  assert.equal(await scheduleSessionIconFont({ ...base, platform: "linux", hasFont: () => false, spawnChild: () => false }), "spawn-error");
  assert.equal(await scheduleSessionIconFont({ ...base, platform: "linux", hasFont: () => { throw new Error("no"); } }), "spawn-error", "a failure never reaches the session start");
  assert.equal(spawned, 0);
}));

test("(g) the real detached child starts in under 200 ms", { skip }, () => scratch(async ({ dir, home, litHome }) => {
  const missing = join(dir, "missing.zip");
  const env = { PATH: process.env.PATH, HOME: home, TMPDIR: join(home, "tmp"), LITCLAUDE_HOME: litHome, LITCLAUDE_ICON_FONT_SOURCE: missing };
  const started = process.hrtime.bigint();
  const result = await scheduleSessionIconFont({ env, platform: process.platform, home, litHome, hasFont: () => false });
  const elapsed = Number(process.hrtime.bigint() - started) / 1e6;
  assert.equal(result, "scheduled");
  assert.ok(elapsed < 200, `the step took ${elapsed.toFixed(1)} ms`);
  assert.equal(existsSync(sessionFontThrottlePath(litHome)), true);
  assert.equal(await scheduleSessionIconFont({ env, platform: process.platform, home, litHome, hasFont: () => false }), "throttled");
}));

test("the hook's session start writes one throttle file, adds no output, and leaves the next start of the day alone", { skip: skip || systemFont }, () => scratch(({ dir, home, litHome }) => {
  const input = JSON.stringify({ cwd: dir, session_id: "font-session-1", source: "startup", hook_event_name: "SessionStart" });
  // The suite's opt-outs stay on, so the update check does not run; the local archive named here is what lets the
  // font step go ahead, and it does not exist, so the child downloads nothing and installs nothing.
  const env = {
    PATH: process.env.PATH, HOME: home, TMPDIR: join(home, "tmp"), CLAUDE_CONFIG_DIR: join(home, ".claude"), LITCLAUDE_HOME: litHome,
    LITCLAUDE_HUD_STATE_ROOT: join(home, "hud"), LITCLAUDE_NO_UPDATE_CHECK: "1", LITCLAUDE_NO_AUTO_UPDATE: "1", CI: "1", LITCLAUDE_ICON_FONT_SOURCE: join(dir, "missing.zip"),
  };
  const start = () => spawnSync(process.execPath, [hook, "session-start"], { cwd: dir, encoding: "utf8", input, env });
  const first = start();
  assert.equal(first.status, 0, first.stderr);
  assert.equal(first.stderr, "");
  assert.doesNotMatch(first.stdout, /icon font|ICON_FONT/iu, "the session start says nothing about the font");
  const path = sessionFontThrottlePath(litHome);
  assert.equal(existsSync(path), true);
  const attempt = readFileSync(path, "utf8");
  const second = start();
  assert.equal(second.status, 0, second.stderr);
  assert.equal(readFileSync(path, "utf8"), attempt, "the second start of the day tries nothing");
  const quiet = spawnSync(process.execPath, [hook, "session-start"], { cwd: dir, encoding: "utf8", input, env: { ...env, LITCLAUDE_ICON_FONT_SOURCE: undefined, LITCLAUDE_HOME: join(dir, "other") } });
  assert.equal(existsSync(sessionFontThrottlePath(join(dir, "other"))), false, "an update-check opt-out keeps the background download off");
  assert.equal(quiet.status, 0, quiet.stderr);
}));

test("the child, run as a script, ends quietly on a missing archive and on one that is not the pinned one", { skip }, () => scratch(({ dir, home, litHome }) => {
  const child = join(root, "plugins/litclaude/lib/icon-font-session.mjs");
  const refused = spawnSync(process.execPath, [child, litHome], { cwd: dir, encoding: "utf8", timeout: 30_000, env: { PATH: process.env.PATH, HOME: home, LITCLAUDE_HOME: litHome, LITCLAUDE_ICON_FONT_SOURCE: join(dir, "missing.zip") } });
  assert.equal(refused.status, 0, "a failed download ends quietly");
  assert.equal(refused.stdout + refused.stderr, "");
  writeFileSync(join(dir, "bad.zip"), "not the archive");
  const bad = spawnSync(process.execPath, [child, litHome], { cwd: dir, encoding: "utf8", timeout: 30_000, env: { PATH: process.env.PATH, HOME: home, LITCLAUDE_HOME: litHome, LITCLAUDE_ICON_FONT_SOURCE: join(dir, "bad.zip") } });
  assert.equal(bad.status, 0);
  assert.equal(bad.stdout + bad.stderr, "");
  assert.equal(existsSync(join(home, process.platform === "darwin" ? "Library/Fonts" : ".local/share/fonts")), false, "an archive that is not the pinned one writes no font");
}));
