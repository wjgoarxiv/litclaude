import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, utimesSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, it } from "node:test";
import { fileURLToPath } from "node:url";

// The percent saved for every project lives in the product home; a developer's own must not reach these cases.
const EMPTY_HOME = mkdtempSync(join(tmpdir(), "litclaude-empty-home-"));
process.on("exit", () => rmSync(EMPTY_HOME, { recursive: true, force: true }));
process.env.LITCLAUDE_HOME = EMPTY_HOME;

const root = fileURLToPath(new URL("..", import.meta.url));
const pluginRoot = join(root, "plugins/litclaude");
const hookPath = join(pluginRoot, "bin/litclaude-hook.js");
const hudPath = join(pluginRoot, "bin/litclaude-hud.js");
const cliPath = join(root, "bin/litclaude-ai.js");

const scrubbedEnv = (extra = {}) => {
  const env = { ...process.env, LITCLAUDE_NO_AUTO_UPDATE: "1", LITCLAUDE_NO_UPDATE_CHECK: "1", NO_COLOR: "1" };
  for (const name of Object.keys(env)) {
    if (name.startsWith("LITCLAUDE_AUTO_HANDOFF")) delete env[name];
    if (name === "CLAUDE_AUTOCOMPACT_PCT_OVERRIDE" || name === "CLAUDE_CODE_AUTO_COMPACT_WINDOW" || name === "CLAUDE_CODE_ENTRYPOINT") delete env[name];
  }
  return { ...env, ...extra };
};

const project = (t) => {
  const dir = mkdtempSync(join(tmpdir(), "litclaude-auto-handoff-"));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  return dir;
};

const runHook = (event, dir, input, env = {}) => {
  const result = spawnSync(process.execPath, [hookPath, event], {
    cwd: dir,
    encoding: "utf8",
    input: JSON.stringify({ cwd: dir, session_id: "s1", ...input }),
    env: scrubbedEnv(env),
    timeout: 20000,
  });
  assert.equal(result.status, 0, result.stderr);
  const text = result.stdout.trim();
  return text ? JSON.parse(text) : null;
};

const route = (dir, prompt, env) => runHook("user-prompt-submit", dir, { prompt }, env);
const stop = (dir, input = {}, env) => runHook("stop", dir, input, env);
const compactStart = (dir, input = {}, env) => runHook("session-start", dir, { source: "compact", ...input }, env);

const statePath = (dir, name) => join(dir, ".litclaude", "auto-handoff", name);

// What the status line leaves for the Stop hook to read.
const writeContext = (dir, percent, { sessionId = "s1", window = 1000000 } = {}) => {
  mkdirSync(join(dir, ".litclaude", "auto-handoff"), { recursive: true });
  writeFileSync(statePath(dir, `context-${sessionId}.json`), JSON.stringify({ session_id: sessionId, percent, window, updated_at: Date.now() }));
};

const setOn = (dir, percent) => route(dir, `lit-handoff auto on ${percent}`);

const routeLine = (payload) => payload.hookSpecificOutput.additionalContext;
const nonceOf = (reason) => /Auto-handoff id: ([0-9a-f]{8,})/u.exec(reason)?.[1];

const writeHandoff = (dir, nonce, { where = ".handoff/HANDOFF.md", body = "## What Was Done\n- finished the parser\n", ageMs = 0, marker = `Auto-handoff id: ${nonce}` } = {}) => {
  const target = join(dir, where);
  mkdirSync(join(target, ".."), { recursive: true });
  writeFileSync(target, `# Handoff\n\n${marker}\n\n${body}`);
  if (ageMs) {
    const when = new Date(Date.now() - ageMs);
    utimesSync(target, when, when);
  }
  return target;
};

describe("automatic handoff: settings", () => {
  it("is off by default and does nothing at any percent", (t) => {
    const dir = project(t);
    writeContext(dir, 97);
    assert.equal(stop(dir), null);
    const status = route(dir, "lit-handoff auto status");
    assert.match(routeLine(status), /Automatic handoff is off\./u);
  });

  it("the route turns it on with the percent the user gives and off again", (t) => {
    const dir = project(t);
    assert.match(routeLine(setOn(dir, 60)), /Automatic handoff is on at 60%\./u);
    assert.match(routeLine(route(dir, "lit-handoff auto status")), /on at 60%/u);
    assert.match(routeLine(route(dir, "lit-handoff auto off")), /Automatic handoff is off\./u);
    assert.match(routeLine(route(dir, "lit-handoff auto status")), /is off/u);
    writeContext(dir, 90);
    assert.equal(stop(dir), null);
  });

  it("on without a number reuses the last value and asks when there is none", (t) => {
    const dir = project(t);
    const asked = route(dir, "lit-handoff auto on");
    assert.match(routeLine(asked), /Tell me the percent/u);
    assert.match(routeLine(route(dir, "lit-handoff auto status")), /is off/u);
    setOn(dir, 55);
    route(dir, "lit-handoff auto off");
    assert.match(routeLine(route(dir, "lit-handoff auto on")), /on at 55%/u);
    setOn(dir, 70);
    route(dir, "lit-handoff auto off");
    assert.match(routeLine(route(dir, "lit-handoff auto on")), /on at 70%/u);
  });

  it("the route refuses a percent outside 1 to 99 and keeps the current setting", (t) => {
    const dir = project(t);
    for (const bad of ["0", "100", "150", "abc", "5.5", "-3"]) {
      const reply = routeLine(route(dir, `lit-handoff auto on ${bad}`));
      assert.match(reply, /whole number from 1 to 99/u, bad);
      assert.doesNotMatch(reply, /Automatic handoff is on/u, bad);
    }
    assert.match(routeLine(route(dir, "lit-handoff auto status")), /is off/u);
    setOn(dir, 60);
    route(dir, "lit-handoff auto on 400");
    assert.match(routeLine(route(dir, "lit-handoff auto status")), /on at 60%/u);
  });

  it("the environment variables turn it on and override the saved percent", (t) => {
    const dir = project(t);
    setOn(dir, 90);
    writeContext(dir, 75);
    assert.equal(stop(dir), null);
    const blocked = stop(dir, {}, { LITCLAUDE_AUTO_HANDOFF_PERCENT: "70" });
    assert.equal(blocked.decision, "block");
  });

  it("the environment flag alone turns it on when a percent was saved, and 0 turns it off", (t) => {
    const dir = project(t);
    setOn(dir, 60);
    route(dir, "lit-handoff auto off");
    writeContext(dir, 80);
    assert.equal(stop(dir), null);
    assert.equal(stop(dir, {}, { LITCLAUDE_AUTO_HANDOFF: "1" }).decision, "block");
    setOn(dir, 60);
    writeContext(dir, 80, { sessionId: "s2" });
    assert.equal(stop(dir, { session_id: "s2" }, { LITCLAUDE_AUTO_HANDOFF: "0" }), null);
  });

  it("the flag on without any percent stays off and says what is missing", (t) => {
    const dir = project(t);
    writeContext(dir, 95);
    assert.equal(stop(dir, {}, { LITCLAUDE_AUTO_HANDOFF: "1" }), null);
    const status = routeLine(route(dir, "lit-handoff auto status", { LITCLAUDE_AUTO_HANDOFF: "1" }));
    assert.match(status, /no percent/iu);
  });

  it("an invalid percent in the environment or the saved file means off with a warning", (t) => {
    const dir = project(t);
    writeContext(dir, 98);
    for (const bad of ["0", "100", "abc", "5.5", "", "-1"]) {
      assert.equal(stop(dir, {}, { LITCLAUDE_AUTO_HANDOFF: "1", LITCLAUDE_AUTO_HANDOFF_PERCENT: bad }), null, bad);
    }
    const status = routeLine(route(dir, "lit-handoff auto status", { LITCLAUDE_AUTO_HANDOFF: "1", LITCLAUDE_AUTO_HANDOFF_PERCENT: "abc" }));
    assert.match(status, /is off/u);
    assert.match(status, /whole number from 1 to 99/u);

    mkdirSync(join(dir, ".litclaude", "auto-handoff"), { recursive: true });
    writeFileSync(statePath(dir, "settings.json"), JSON.stringify({ enabled: true, percent: 150 }));
    assert.equal(stop(dir), null);
    assert.match(routeLine(route(dir, "lit-handoff auto status")), /whole number from 1 to 99/u);
  });

  it("other prompts that mention the route stay ordinary prompts", (t) => {
    const dir = project(t);
    const payload = route(dir, "please explain what lit-handoff auto on 60 would do");
    // Without `lit` the hook may stay silent (QUIET-NO-LIT); either way it must not change the setting.
    assert.doesNotMatch(payload ? routeLine(payload) : "", /Automatic handoff is/u);
    assert.equal(existsSync(statePath(dir, "settings.json")), false);
  });
});

describe("automatic handoff: Stop hook", () => {
  it("does not block below the percent", (t) => {
    const dir = project(t);
    setOn(dir, 60);
    writeContext(dir, 59);
    assert.equal(stop(dir), null);
  });

  it("blocks once when the percent is crossed, telling the model how to write the handoff", (t) => {
    const dir = project(t);
    setOn(dir, 60);
    writeContext(dir, 61);
    const first = stop(dir);
    assert.equal(first.decision, "block");
    assert.match(first.reason, /61%/u);
    assert.match(first.reason, /vendor[\\/]handoff[\\/]SKILL\.md/u);
    assert.match(first.reason, /Do not call the Skill tool/u);
    assert.match(first.reason, /credentials, tokens, cookies, private URLs and secret-bearing command output/u);
    assert.doesNotMatch(first.reason, /destination, redaction and verification/u, "the vendored file carries no redaction rule, so the directive states it itself");
    assert.match(first.reason, /Handoff saved\. Run \/compact now\./u);
    assert.ok(nonceOf(first.reason));
    assert.equal(stop(dir), null, "a second Stop at the same crossing stays quiet");
    assert.equal(stop(dir), null);
  });

  it("fires again only after the usage dropped below the percent and crossed it anew", (t) => {
    const dir = project(t);
    setOn(dir, 60);
    writeContext(dir, 70);
    const first = stop(dir);
    assert.equal(first.decision, "block");
    writeContext(dir, 20);
    assert.equal(stop(dir), null);
    writeContext(dir, 65);
    const second = stop(dir);
    assert.equal(second.decision, "block");
    assert.notEqual(nonceOf(second.reason), nonceOf(first.reason));
  });

  it("never blocks while the host reports a continuation after an earlier block", (t) => {
    const dir = project(t);
    setOn(dir, 60);
    writeContext(dir, 80);
    assert.equal(stop(dir, { stop_hook_active: true }), null);
    assert.equal(existsSync(statePath(dir, "session-s1.json")), false, "the crossing is not spent by a continuation");
    assert.equal(stop(dir).decision, "block");
    assert.equal(stop(dir, { stop_hook_active: true }), null);
  });

  it("keeps each session's crossing separate", (t) => {
    const dir = project(t);
    setOn(dir, 60);
    writeContext(dir, 80, { sessionId: "a" });
    writeContext(dir, 80, { sessionId: "b" });
    assert.equal(stop(dir, { session_id: "a" }).decision, "block");
    assert.equal(stop(dir, { session_id: "b" }).decision, "block");
    assert.equal(stop(dir, { session_id: "a" }), null);
  });

  it("does nothing when no percent is available", (t) => {
    const dir = project(t);
    setOn(dir, 60);
    assert.equal(stop(dir), null);
    assert.equal(stop(dir, { transcript_path: join(dir, "missing.jsonl") }), null);
  });

  it("reads the last assistant usage from the transcript when a window is known", (t) => {
    const dir = project(t);
    setOn(dir, 60);
    const transcript = join(dir, "transcript.jsonl");
    writeFileSync(transcript, `${JSON.stringify({ type: "assistant", message: { usage: { input_tokens: 10, cache_read_input_tokens: 690000, cache_creation_input_tokens: 10000, output_tokens: 500 } } })}\n`);
    assert.equal(stop(dir, { transcript_path: transcript }), null, "without a window the percent stays unknown");
    const blocked = stop(dir, { transcript_path: transcript }, { LITCLAUDE_AUTO_HANDOFF_WINDOW: "1000000" });
    assert.equal(blocked.decision, "block");
    assert.match(blocked.reason, /70%/u);
  });

  it("reads the last assistant usage from a transcript larger than the bounded-read limit", (t) => {
    const dir = project(t);
    setOn(dir, 60);
    const transcript = join(dir, "transcript.jsonl");
    const filler = `${JSON.stringify({ type: "user", message: { content: "x".repeat(64 * 1024) } })}\n`;
    writeFileSync(transcript, `${filler.repeat(12 * 16)}${JSON.stringify({ type: "assistant", message: { usage: { input_tokens: 10, cache_read_input_tokens: 690000, cache_creation_input_tokens: 10000, output_tokens: 500 } } })}\n`);
    const blocked = stop(dir, { transcript_path: transcript }, { LITCLAUDE_AUTO_HANDOFF_WINDOW: "1000000" });
    assert.equal(blocked?.decision, "block");
    assert.match(blocked.reason, /70%/u);
  });

  it("while a lit-loop goal of this session is active, the directive never says to stop the work", (t) => {
    const dir = project(t);
    setOn(dir, 60);
    writeContext(dir, 70);
    mkdirSync(join(dir, ".litclaude", "litgoal"), { recursive: true });
    const goal = { status: "active", objective: "finish the parser", sessionId: "s1", autoloop: false, criteria: [{ id: "c1", description: "tests pass", status: "pending", evidence: [] }], checkpoints: [] };
    writeFileSync(join(dir, ".litclaude", "litgoal", "goals.json"), JSON.stringify(goal));
    const blocked = stop(dir);
    assert.equal(blocked?.decision, "block");
    assert.doesNotMatch(blocked.reason, /Do not start any other work/u);
    assert.match(blocked.reason, /Then continue the current row of the active run\./u);
    const other = project(t);
    setOn(other, 60);
    writeContext(other, 70);
    mkdirSync(join(other, ".litclaude", "litgoal"), { recursive: true });
    writeFileSync(join(other, ".litclaude", "litgoal", "goals.json"), JSON.stringify({ ...goal, sessionId: "someone-else" }));
    assert.match(stop(other).reason, /Do not start any other work\./u, "another session's goal does not count");
  });
});

describe("automatic handoff: reload after compaction", () => {
  const fire = (dir, percent = 60) => {
    setOn(dir, percent);
    writeContext(dir, percent + 10);
    return nonceOf(stop(dir).reason);
  };

  it("injects a bounded digest of the fresh handoff once", (t) => {
    const dir = project(t);
    const nonce = fire(dir);
    const file = writeHandoff(dir, nonce, { body: `## What Was Done\n- finished the parser\n${"x".repeat(9000)}\n` });
    const first = compactStart(dir);
    const context = first.hookSpecificOutput.additionalContext;
    assert.match(context, /Automatic handoff reload/u);
    assert.ok(context.includes(file));
    assert.match(context, /finished the parser/u);
    assert.ok(context.length < 20000, `digest is bounded (${context.length})`);
    assert.doesNotMatch(context, new RegExp("x{5000}", "u"));
    const second = compactStart(dir);
    assert.doesNotMatch(second.hookSpecificOutput.additionalContext, /Automatic handoff reload/u);
  });

  it("finds a root HANDOFF.md as well as the .handoff folder", (t) => {
    const dir = project(t);
    const nonce = fire(dir);
    writeHandoff(dir, nonce, { where: "HANDOFF.md" });
    assert.match(compactStart(dir).hookSpecificOutput.additionalContext, /Automatic handoff reload/u);
  });

  it("refuses a handoff that is older than the trigger", (t) => {
    const dir = project(t);
    const nonce = fire(dir);
    writeHandoff(dir, nonce, { ageMs: 3600000 });
    const context = compactStart(dir).hookSpecificOutput.additionalContext;
    assert.doesNotMatch(context, /finished the parser/u);
    assert.match(context, /no fresh handoff/u);
  });

  it("refuses a reload that comes many hours after the trigger", (t) => {
    const dir = project(t);
    const nonce = fire(dir);
    writeHandoff(dir, nonce);
    const file = statePath(dir, "session-s1.json");
    const session = JSON.parse(readFileSync(file, "utf8"));
    writeFileSync(file, JSON.stringify({ ...session, firedAt: Date.now() - 7 * 3600000 }));
    const context = compactStart(dir).hookSpecificOutput.additionalContext;
    assert.doesNotMatch(context, /finished the parser/u);
    assert.match(context, /no fresh handoff/u);
  });

  it("refuses a handoff that does not carry this trigger's id", (t) => {
    const dir = project(t);
    fire(dir);
    writeHandoff(dir, "deadbeefdeadbeef");
    const context = compactStart(dir).hookSpecificOutput.additionalContext;
    assert.doesNotMatch(context, /finished the parser/u);
    assert.match(context, /no fresh handoff/u);
  });

  it("injects nothing into another session", (t) => {
    const dir = project(t);
    const nonce = fire(dir);
    writeHandoff(dir, nonce);
    const other = compactStart(dir, { session_id: "someone-else" });
    assert.doesNotMatch(other.hookSpecificOutput.additionalContext, /Automatic handoff reload|no fresh handoff/u);
    assert.match(compactStart(dir).hookSpecificOutput.additionalContext, /Automatic handoff reload/u, "the owning session still gets it");
  });

  it("injects nothing when automatic handoff is off", (t) => {
    const dir = project(t);
    const nonce = fire(dir);
    writeHandoff(dir, nonce);
    route(dir, "lit-handoff auto off");
    assert.doesNotMatch(compactStart(dir).hookSpecificOutput.additionalContext, /Automatic handoff reload/u);
  });

  it("injects nothing on an ordinary session start", (t) => {
    const dir = project(t);
    const nonce = fire(dir);
    writeHandoff(dir, nonce);
    const start = runHook("session-start", dir, { source: "startup" });
    assert.doesNotMatch(start.hookSpecificOutput.additionalContext, /Automatic handoff reload/u);
  });

  it("lets the next crossing fire after the reload", (t) => {
    const dir = project(t);
    const nonce = fire(dir);
    writeHandoff(dir, nonce);
    compactStart(dir);
    writeContext(dir, 15);
    assert.equal(stop(dir), null);
    writeContext(dir, 75);
    assert.equal(stop(dir).decision, "block");
  });
});

describe("automatic handoff: decorated marker line", () => {
  const fire = (dir) => {
    setOn(dir, 60);
    writeContext(dir, 70);
    return nonceOf(stop(dir).reason);
  };
  const reloaded = (context) => /Automatic handoff reload/u.test(context);

  // The live failure shape: the model dressed the marker up as a bullet with a label and backticks.
  const accepted = {
    "bare line": (n) => `Auto-handoff id: ${n}`,
    "dash bullet": (n) => `- Auto-handoff id: ${n}`,
    "star bullet": (n) => `* Auto-handoff id: ${n}`,
    "plus bullet": (n) => `+ Auto-handoff id: ${n}`,
    "numbered bullet": (n) => `1. Auto-handoff id: ${n}`,
    "numbered paren bullet": (n) => `2) Auto-handoff id: ${n}`,
    "blockquote": (n) => `> Auto-handoff id: ${n}`,
    "nested blockquote bullet": (n) => `> - Auto-handoff id: ${n}`,
    "bold label": (n) => `**Auto-handoff id:** ${n}`,
    "bold label colon outside": (n) => `**Auto-handoff id**: ${n}`,
    "bold value": (n) => `Auto-handoff id: **${n}**`,
    "italic label": (n) => `*Auto-handoff id:* ${n}`,
    "underscore bold label": (n) => `__Auto-handoff id:__ ${n}`,
    "italic value": (n) => `Auto-handoff id: _${n}_`,
    "backticked label": (n) => `\`Auto-handoff id:\` ${n}`,
    "backticked value": (n) => `Auto-handoff id: \`${n}\``,
    "backticked whole marker": (n) => `\`Auto-handoff id: ${n}\``,
    "extra spaces": (n) => `Auto-handoff id:    ${n}`,
    "leading label": (n) => `Auto-handoff marker: Auto-handoff id: ${n}`,
    "bullet, label and backticks (live failure)": (n) => `- Auto-handoff marker: \`Auto-handoff id: ${n}\``,
    "html comment": (n) => `<!-- Auto-handoff id: ${n} -->`,
    "trailing text after a boundary": (n) => `Auto-handoff id: ${n}.`,
  };
  for (const [name, make] of Object.entries(accepted)) {
    it(`reloads when the marker is a ${name}`, (t) => {
      const dir = project(t);
      const nonce = fire(dir);
      writeHandoff(dir, nonce, { marker: make(nonce) });
      assert.ok(reloaded(compactStart(dir).hookSpecificOutput.additionalContext), `marker shape: ${make(nonce)}`);
    });
  }

  it("reloads a handoff shaped like the one the live test produced", (t) => {
    const dir = project(t);
    const nonce = fire(dir);
    // The live handoff listed the marker as a bullet inside "What Was Done", with a label and backticks.
    const live = [
      "# HANDOFF: Finish full-content display",
      "",
      "## What Was Done",
      "",
      "### Successful Approaches",
      "",
      "- Created [notes.md](../notes.md) with 5 bullets for each source, then read it back.",
      `- Auto-handoff marker: \`Auto-handoff id: ${nonce}\``,
      "",
      "## Next Steps",
      "",
      "1. Resume the outstanding request.",
      "",
    ].join("\n");
    mkdirSync(join(dir, ".handoff"), { recursive: true });
    writeFileSync(join(dir, ".handoff", "HANDOFF.md"), live);
    const context = compactStart(dir).hookSpecificOutput.additionalContext;
    assert.ok(reloaded(context));
    assert.match(context, /Resume the outstanding request/u);
  });

  it("refuses a decorated marker that carries another id", (t) => {
    const dir = project(t);
    fire(dir);
    writeHandoff(dir, "unused", { marker: "- **Auto-handoff id:** `deadbeef`" });
    const context = compactStart(dir).hookSpecificOutput.additionalContext;
    assert.ok(!reloaded(context));
    assert.match(context, /no fresh handoff/u);
  });

  it("refuses a decorated marker that carries only a prefix of the id", (t) => {
    const dir = project(t);
    const nonce = fire(dir);
    writeHandoff(dir, nonce, { marker: `- Auto-handoff id: \`${nonce.slice(0, 6)}\`` });
    assert.ok(!reloaded(compactStart(dir).hookSpecificOutput.additionalContext));
  });

  it("refuses a decorated marker whose id continues past this id", (t) => {
    const dir = project(t);
    const nonce = fire(dir);
    writeHandoff(dir, nonce, { marker: `- **Auto-handoff id:** \`${nonce}ab\`` });
    assert.ok(!reloaded(compactStart(dir).hookSpecificOutput.additionalContext));
  });

  it("refuses a decorated marker that is older than the trigger", (t) => {
    const dir = project(t);
    const nonce = fire(dir);
    writeHandoff(dir, nonce, { marker: `- Auto-handoff id: \`${nonce}\``, ageMs: 3600000 });
    const context = compactStart(dir).hookSpecificOutput.additionalContext;
    assert.ok(!reloaded(context));
    assert.match(context, /no fresh handoff/u);
  });

  it("refuses a decorated marker in another session's reload", (t) => {
    const dir = project(t);
    const nonce = fire(dir);
    writeHandoff(dir, nonce, { marker: `- Auto-handoff id: \`${nonce}\`` });
    assert.doesNotMatch(compactStart(dir, { session_id: "someone-else" }).hookSpecificOutput.additionalContext, /Automatic handoff reload/u);
  });

  it("refuses a marker whose label and id are on different lines", (t) => {
    const dir = project(t);
    const nonce = fire(dir);
    writeHandoff(dir, nonce, { marker: `Auto-handoff id:\n${nonce}` });
    assert.ok(!reloaded(compactStart(dir).hookSpecificOutput.additionalContext));
  });
});

describe("automatic handoff: status line and doctor", () => {
  const hud = (dir, status, env = {}) => {
    const result = spawnSync(process.execPath, [hudPath], {
      cwd: dir,
      encoding: "utf8",
      input: `${JSON.stringify({ model: { display_name: "Opus 4.8" }, cwd: dir, session_id: "s1", ...status })}\n`,
      env: scrubbedEnv(env),
      timeout: 20000,
    });
    assert.equal(result.status, 0, result.stderr);
    return result.stdout;
  };

  it("writes the percent for the Stop hook only while automatic handoff is on", (t) => {
    const dir = project(t);
    hud(dir, { context_window: { context_window_size: 1000000, used_percentage: 42 } });
    assert.equal(existsSync(statePath(dir, "context-s1.json")), false);
    setOn(dir, 60);
    const line = hud(dir, { context_window: { context_window_size: 1000000, used_percentage: 42 } });
    const written = JSON.parse(readFileSync(statePath(dir, "context-s1.json"), "utf8"));
    assert.equal(written.percent, 42);
    assert.equal(written.window, 1000000);
    assert.equal(written.session_id, "s1");
    assert.match(line, /handoff@60%/u);
  });

  it("leaves the line alone while it is off and marks a bad setting", (t) => {
    const dir = project(t);
    assert.doesNotMatch(hud(dir, {}), /handoff/u);
    assert.match(hud(dir, {}, { LITCLAUDE_AUTO_HANDOFF: "1", LITCLAUDE_AUTO_HANDOFF_PERCENT: "abc" }), /handoff ⚠/u);
  });

  it("records no percent when neither the host nor the transcript has one, but keeps the window", (t) => {
    const dir = project(t);
    setOn(dir, 60);
    hud(dir, { context_window: { context_window_size: 1000000 } });
    const written = JSON.parse(readFileSync(statePath(dir, "context-s1.json"), "utf8"));
    assert.equal(written.percent, null);
    assert.equal(written.window, 1000000);
  });

  const doctorLines = (dir, env = {}) => {
    const result = spawnSync(process.execPath, [cliPath, "--dry-run", "doctor"], { cwd: dir, encoding: "utf8", env: scrubbedEnv(env), timeout: 30000 });
    assert.equal(result.status, 0, result.stderr);
    return result.stdout.split("\n").filter((line) => line.startsWith("Auto-handoff"));
  };

  it("doctor shows the state", (t) => {
    const dir = project(t);
    assert.deepEqual(doctorLines(dir), ["Auto-handoff: off"]);
    setOn(dir, 60);
    assert.deepEqual(doctorLines(dir), ["Auto-handoff: on at 60%"]);
    assert.match(doctorLines(dir, { LITCLAUDE_AUTO_HANDOFF_PERCENT: "abc" }).join("\n"), /whole number from 1 to 99/u);
  });

  it("doctor warns when Claude Code compacts at or before the chosen percent", (t) => {
    const dir = project(t);
    setOn(dir, 60);
    const warned = doctorLines(dir, { CLAUDE_AUTOCOMPACT_PCT_OVERRIDE: "50" }).join("\n");
    assert.match(warned, /compacts at 50%/u);
    assert.match(warned, /below/u);
    const fine = doctorLines(dir, { CLAUDE_AUTOCOMPACT_PCT_OVERRIDE: "80" });
    assert.deepEqual(fine, ["Auto-handoff: on at 60%"]);
    assert.deepEqual(doctorLines(dir, { CLAUDE_CODE_AUTO_COMPACT_WINDOW: "500000" }), fine, "the percent already counts against that window");
  });

  it("parsePercent accepts 100 only when the caller allows it", async () => {
    const { parsePercent } = await import("../plugins/litclaude/lib/auto-handoff.mjs");
    assert.equal(parsePercent("100"), null);
    assert.equal(parsePercent("100", { max: 100 }), 100);
    assert.equal(parsePercent("99", { max: 100 }), 99);
    assert.equal(parsePercent("101", { max: 100 }), null);
    assert.equal(parsePercent("0", { max: 100 }), null);
  });
});

describe("automatic handoff: documentation", () => {
  const read = (path) => readFileSync(join(root, path), "utf8");

  it("the guide pages explain which steps are automatic and which are reminders", () => {
    for (const [file, heading, labels] of [
      ["docs/guide.md", "## Automatic handoff", ["Automatic:", "Reminder:"]],
      ["docs/guide_ko-KR.md", "## 자동 핸드오프", ["자동:", "알림:"]],
    ]) {
      const text = read(file);
      assert.ok(text.includes(heading), `${file} has ${heading}`);
      const section = text.slice(text.indexOf(heading), text.indexOf("\n## ", text.indexOf(heading) + 5));
      for (const label of labels) assert.ok(section.includes(label), `${file} labels ${label}`);
      for (const token of ["lit-handoff auto on", "LITCLAUDE_AUTO_HANDOFF", "LITCLAUDE_AUTO_HANDOFF_PERCENT", "/compact", "CLAUDE_AUTOCOMPACT_PCT_OVERRIDE"]) {
        assert.ok(section.includes(token), `${file} mentions ${token}`);
      }
    }
  });

  it("hooks.md and privacy.md describe the hook behaviour and the state it writes", () => {
    const hooks = read("docs/hooks.md");
    assert.match(hooks, /## Automatic handoff/u);
    for (const token of ["stop_hook_active", "SessionStart", "source: compact", ".litclaude/auto-handoff/", "Auto-handoff id"]) {
      assert.ok(hooks.includes(token), `hooks.md mentions ${token}`);
    }
    const privacy = read("docs/privacy.md");
    assert.match(privacy, /\.litclaude\/auto-handoff\//u);
  });
});

// Tern's chat runs Claude Code through its SDK: no status line leaves a percent there, but the Stop input names the size.
describe("automatic handoff: a chat without a status line", () => {
  const CHAT = { CLAUDE_CODE_ENTRYPOINT: "sdk-ts" };
  const transcript = (dir, tokens) => {
    const path = join(dir, "transcript.jsonl");
    writeFileSync(path, `${JSON.stringify({ type: "assistant", message: { usage: { input_tokens: tokens, output_tokens: 10 } } })}\n`);
    return path;
  };
  const chatStop = (dir, tokens, { size = 200000, env = CHAT } = {}) => stop(dir, {
    transcript_path: transcript(dir, tokens),
    ...(size === undefined ? {} : { context_window: { context_window_size: size } }),
  }, env);

  it("asks once above the chosen percent, from the size in the Stop input and the last usage", (t) => {
    const dir = project(t);
    setOn(dir, 40);
    assert.equal(chatStop(dir, 70000), null, "35% is below");
    const asked = chatStop(dir, 90000);
    assert.match(asked?.reason ?? "", /context is at 45%, which reached the 40%/u);
    assert.equal(chatStop(dir, 92000), null, "one ask per crossing");
  });

  it("stays quiet when the size is missing or makes no sense", (t) => {
    const dir = project(t);
    setOn(dir, 40);
    for (const size of [null, 0, -1, "200000", {}]) assert.equal(chatStop(dir, 190000, { size }), null, String(size));
    assert.equal(stop(dir, { transcript_path: transcript(dir, 190000) }, CHAT), null);
  });

  it("does not trust a percent the terminal left behind", (t) => {
    const dir = project(t);
    setOn(dir, 40);
    writeContext(dir, 95, { window: 200000 });
    assert.equal(chatStop(dir, 20000), null);
    assert.equal(chatStop(dir, 20000, { env: { CLAUDE_CODE_ENTRYPOINT: "cli" } }).decision, "block", "a terminal still reads its status line");
  });

  it("a terminal without a status line reading does not start asking", (t) => {
    const dir = project(t);
    setOn(dir, 40);
    assert.equal(chatStop(dir, 190000, { env: { CLAUDE_CODE_ENTRYPOINT: "cli" } }), null);
    assert.equal(chatStop(dir, 190000, { env: {} }), null);
  });

  it("asks for /compact by hand although automatic compaction is on, since nothing compacts by itself there", (t) => {
    const dir = project(t);
    route(dir, "lit-handoff auto on 40 compact");
    const { reason } = chatStop(dir, 90000);
    assert.match(reason, /Handoff saved\. Run \/compact now\./u);
    assert.doesNotMatch(reason, /by itself/u);
    const status = routeLine(route(dir, "lit-handoff auto status", CHAT));
    assert.match(status, /on at 40%/u);
    assert.doesNotMatch(status, /starts by itself/u);
    assert.match(status, /type \/compact/u);
  });
});
