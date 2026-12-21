import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { existsSync, mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { test } from "node:test";

import { contextFigure, contextWindowOf } from "../plugins/litclaude/lib/mod/context-window.mjs";
import { buildBandModel } from "../plugins/litclaude/lib/mod/view.mjs";
import { parseHudContext } from "../plugins/litclaude/lib/mod/state.mjs";

const hudPath = fileURLToPath(new URL("../plugins/litclaude/bin/litclaude-hud.js", import.meta.url));

// One session's status line calls share a record folder, as they do on a real machine.
const session = (t) => {
  const root = mkdtempSync(join(tmpdir(), "lit-hud-window-"));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  const env = { ...process.env, NO_COLOR: "1", LITCLAUDE_HUD_STATE_ROOT: root, LITCLAUDE_VERSION: "9.9.9" };
  for (const name of Object.keys(env)) if (/^(?:LITCLAUDE_HUD_TEST_USAGE|CLAUDE_HUD_TEST_USAGE|LITCLAUDE_AUTO_HANDOFF)/u.test(name)) delete env[name];
  const line = (status) => {
    const result = spawnSync(process.execPath, [hudPath], {
      cwd: root,
      encoding: "utf8",
      input: `${JSON.stringify({ model: { display_name: "Opus 5.5" }, session_id: "s1", version: "2.1.337", ...status })}\n`,
      env,
      timeout: 20000,
    });
    assert.equal(result.status, 0, result.stderr);
    return result.stdout.split("\n")[0];
  };
  return { root, line };
};

const context = (total_input_tokens, used_percentage, context_window_size = 1_000_000) => ({ context_window: { context_window_size, total_input_tokens, used_percentage } });

test("the window beside the percent is the auto-compact window the host measured against", (t) => {
  const { line } = session(t);
  assert.match(line(context(289_000, 72)), /72%\/400k/u, "the maintainer's 400k setting");
  assert.match(line(context(289_000, 58)), /58%\/500k/u, "/autocompact 500k in the same session");
  assert.match(line(context(289_000, 29)), /29%\/1m/u, "auto-compact off, or a window of 1M");
  assert.match(line(context(100_000, 50, 200_000)), /50%\/200k/u);
});

test("a host that measures against the model's window keeps that label", (t) => {
  const { line } = session(t);
  assert.match(line({ version: "2.1.300", ...context(289_000, 29) }), /29%\/1m/u);
  assert.match(line({ version: "2.1.300", context_window: { context_window_size: 1_000_000, used_percentage: 0 } }), /0%\/1m/u);
});

test("before the first answer no window is claimed, and after a compaction the session's own is kept", (t) => {
  const { line } = session(t);
  assert.match(line(context(0, 0)), /ctx \S+ 0% │/u, "a new session has nothing to measure by");
  assert.match(line(context(289_000, 72)), /72%\/400k/u);
  assert.match(line(context(0, 0)), /0%\/400k/u);
});

test("a null percent is unknown, never zero", (t) => {
  const { line } = session(t);
  assert.match(line(context(0, null)), /ctx \? │/u);
  assert.match(line({ ...context(289_000, 72), rate_limits: { five_hour: { used_percentage: null }, seven_day: { used_percentage: 86 } } }), /5h \S* --% │ 1w \S+ 86%/u);
});

test("contextWindowOf lands on the round window inside the percent's rounding", () => {
  const at = (window, tokens, size = 1_000_000) => contextWindowOf({ size, percent: Math.round((tokens * 100) / window), tokens, version: "2.1.337" });
  for (const window of [200_000, 250_000, 300_000, 400_000, 500_000, 750_000, 1_000_000]) {
    for (const share of [0.2, 0.37, 0.5, 0.72, 0.9]) assert.equal(at(window, Math.round(window * share)), window, `${window} at ${share}`);
  }
  assert.equal(contextWindowOf({ size: 1_000_000, percent: 100, tokens: 410_000, version: "2.1.337" }), null, "a capped percent says nothing");
  assert.equal(contextWindowOf({ size: 1_000_000, percent: 100, tokens: 410_000, version: "2.1.337", known: 400_000 }), 400_000);
});

test("a window that runs out early keeps its reset and says about when, in a figure that does not tick up", (t) => {
  const { line } = session(t);
  const week = (hoursLeft) => line({ ...context(289_000, 72), rate_limits: { seven_day: { used_percentage: 86, resets_at: Math.floor(Date.now() / 1000) + Math.round(hoursLeft * 3600) + 30 } } });
  // The maintainer's two screenshots, four minutes apart: 11h53m became 11h54m, and the reset was hidden.
  assert.match(week(95), /1w \S+ 86% ↻ 3d23h ! out ~12h/u);
  assert.match(week(95 - 4 / 60), /1w \S+ 86% ↻ 3d22h ! out ~12h/u);
});

test("the card shows the status line's percent", (t) => {
  const { root, line } = session(t);
  line(context(289_000, 72));
  const record = JSON.parse(readFileSync(join(root, "context-s1.json"), "utf8"));
  const hudContext = parseHudContext(record, "s1");
  assert.deepEqual(hudContext, { percent: 72, window: 400_000, size: 1_000_000 });
  assert.equal(parseHudContext(record, "s2"), null, "another session's record is not read");
  assert.equal(parseHudContext({ sessionId: "s1", percent: "72", window: 0, size: null }, "s1"), null);
  const snapshot = { ignition: null, work: null, completedWorkIds: [], goal: null, litPlan: null, probe: null, handoff: { percent: 75, firedAt: null }, workflow: null, hudContext };
  const model = buildBandModel({ snapshot, usage: { context: { percent: 29 }, rateLimits: [] }, now: 1 });
  assert.equal(model.figures.context, 72);
  assert.deepEqual(model.ctxWarning, { percent: 72, threshold: 75 }, "the handoff warning counts on the same base as the handoff");
});

test("contextFigure follows the host when the status line's record is behind", () => {
  const record = { percent: 72, window: 400_000, size: 1_000_000 };
  assert.equal(contextFigure(29, record), 72);
  assert.equal(contextFigure(10, record), 25, "after a compaction the card knows first");
  assert.equal(contextFigure(72, record), 72, "a host that already measures against the auto-compact window");
  assert.equal(contextFigure(29, null), 29);
  assert.equal(contextFigure(null, record), null);
});

test("no record is written before there is a window", (t) => {
  const { root, line } = session(t);
  line(context(0, 0));
  assert.equal(existsSync(join(root, "context-s1.json")), false);
});
