import assert from "node:assert/strict";
import { spawn, spawnSync } from "node:child_process";
import { chmodSync, existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, statSync, symlinkSync, utimesSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, it } from "node:test";
import { fileURLToPath } from "node:url";

import { applySpinnerVerbs, cardVerb, removeSpinnerVerbs } from "../plugins/litclaude/lib/spinner-verbs.mjs";
import { writeStack } from "../plugins/litclaude/lib/workflow-stack.mjs";

const hookPath = fileURLToPath(new URL("../plugins/litclaude/bin/litclaude-hook.js", import.meta.url));

const guardPath = fileURLToPath(new URL("../plugins/litclaude/bin/litclaude-guard.js", import.meta.url));

const world = (t) => {
  const dir = mkdtempSync(join(tmpdir(), "litclaude-tern-pane-"));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const project = join(dir, "project");
  mkdirSync(join(project, ".git"), { recursive: true });
  const folder = join(dir, "home", ".litclaude", "tern");
  const env = { ...process.env, HOME: join(dir, "home"), TMPDIR: join(dir, "tmp"), LITCLAUDE_NO_AUTO_UPDATE: "1", LITCLAUDE_NO_UPDATE_CHECK: "1", CLAUDE_CODE_ENTRYPOINT: "sdk-ts", TERN_PANE: "7" };
  mkdirSync(env.TMPDIR);
  for (const name of ["LITCLAUDE_HOME", "LITCLAUDE_HUD_STATE_ROOT", "LITCLAUDE_ACTIVATION_STATE_ROOT", "CLAUDE_CONFIG_DIR", "CLAUDE_HOME", "CLAUDE_PROJECT_DIR", "CLAUDE_PLUGIN_ROOT"]) delete env[name];
  const hook = (event, input = {}, extra = {}) => {
    const result = spawnSync(process.execPath, [hookPath, event], { cwd: project, encoding: "utf8", input: JSON.stringify({ cwd: project, session_id: "a", ...input }), env: { ...env, ...extra } });
    assert.equal(result.status, 0, result.stderr);
    return result.stdout;
  };
  const guard = (input) => {
    const result = spawnSync(process.execPath, [guardPath, "pre-tool-use"], { cwd: project, encoding: "utf8", input: JSON.stringify({ cwd: project, session_id: "a", ...input }), env });
    assert.equal(result.status, 0, result.stderr);
  };
  const later = (event, input) => new Promise((done, fail) => {
    const child = spawn(process.execPath, [hookPath, event], { cwd: project, env, stdio: ["pipe", "ignore", "inherit"] });
    child.on("error", fail).on("close", done);
    child.stdin.end(JSON.stringify({ cwd: project, session_id: "a", ...input }));
  });
  const file = (pane) => join(folder, `${pane}.json`);
  return { dir, project, folder, hook, guard, later, file, read: (pane) => JSON.parse(readFileSync(file(pane), "utf8")) };
};

const start = (w, extra) => w.hook("session-start", { source: "startup" }, extra);

describe("the pane file behind the LIT card in Tern", () => {
  it("follows a session from its start to its end", (t) => {
    const w = world(t);
    start(w);
    const fresh = w.read(7);
    assert.deepEqual([fresh.version, fresh.session, fresh.look, fresh.title, fresh.turn, fresh.tool], [1, "a", "idle", "ready", null, null]);
    assert.match(fresh.note, /`lit <task>`/u);
    if (process.platform !== "win32") assert.equal(statSync(w.file(7)).mode & 0o777, 0o600);
    w.hook("user-prompt-submit", { prompt: "lit plan the secret merger" });
    assert.deepEqual([w.read(7).look, w.read(7).state], ["work", "PLAN"]);
    assert.deepEqual(w.read(7).lit, { name: "lit-plan", at: w.read(7).at }, "the workflow the prompt started");
    assert.deepEqual(w.read(7).skills, [{ id: "lit-plan", now: true }]);
    assert.deepEqual(w.read(7).stages.slice(0, 2), [{ name: "interview", state: "done" }, { name: "plan", state: "now" }]);
    assert.ok(w.read(7).turn > 0, "the turn has a clock");
    const raw = readFileSync(w.file(7), "utf8");
    assert.equal(w.read(7).last, "lit plan the secret merger");
    assert.ok(!raw.includes(w.project), "no path is kept");
    w.hook("stop", { last_assistant_message: "The plan is in my answer." });
    assert.equal(w.read(7).state, "PLAN", "a stop the plan gate sends back is not the end of the turn");
    mkdirSync(join(w.project, "plans"));
    writeFileSync(join(w.project, "plans", "merger.md"), "- [ ] 1. a\n");
    w.hook("stop", { last_assistant_message: "Two ways are open.\n\nShall I take the first?" });
    assert.deepEqual([w.read(7).look, w.read(7).state, w.read(7).turn], ["turn", "YOUR TURN", null]);
    assert.equal(w.read(7).waiting, "answer its question");
    assert.equal(w.read(7).last, "lit plan the secret merger", "the status line keeps the last request");
    w.hook("user-prompt-submit", { prompt: `yes,\n\`the\` first ${"x".repeat(200)}` });
    assert.match(w.read(7).last, /^yes, the first x+$/u);
    assert.equal(w.read(7).lit, null, "a plain prompt starts none");
    assert.equal(w.read(7).last.length, 120);
    w.hook("user-prompt-submit", { prompt: "use API_TOKEN=abcdef123456 for it" });
    assert.equal(w.read(7).last, "use [redacted] for it");
    w.hook("user-prompt-submit", { prompt: "<task-notification>\n<task-id>b1</task-id>\n</task-notification>" });
    assert.equal(w.read(7).last, "use [redacted] for it", "the news of a background task is no request");
    assert.notEqual(w.read(7).state, "YOUR TURN");
    w.hook("session-end");
    assert.deepEqual(readdirSync(w.folder), []);
  });

  it("keeps the run it shows when the news of a background task starts a turn", (t) => {
    const w = world(t);
    const news = "<task-notification>\n<task-id>b1</task-id>\n<status>completed</status>\n</task-notification>";
    start(w);
    w.hook("user-prompt-submit", { prompt: news });
    assert.deepEqual([w.read(7).look, w.read(7).title], ["idle", "ready"], "news alone starts no run");
    w.hook("user-prompt-submit", { prompt: "lit fix the bug" });
    const before = w.read(7);
    assert.equal(before.look, "work");
    w.hook("stop", { last_assistant_message: "The tests run in the background." });
    const elsewhere = join(w.dir, "elsewhere");
    mkdirSync(join(elsewhere, ".git"), { recursive: true });
    for (const cwd of [w.project, elsewhere]) {
      w.hook("user-prompt-submit", { cwd, prompt: news });
      const { look, state, title, lit, skills } = w.read(7);
      assert.deepEqual({ look, state, title, lit, skills }, { look: before.look, state: before.state, title: before.title, lit: before.lit, skills: before.skills }, cwd);
    }
    w.hook("user-prompt-submit", { prompt: `${news}\nthanks, what is the time?` });
    assert.equal(w.read(7).look, "idle", "the user's own words beside the news are a new request");
  });

  it("tells the percent of the automatic handoff while it is on", (t) => {
    const w = world(t);
    start(w);
    assert.equal(w.read(7).handoff, null);
    mkdirSync(join(w.dir, "home", ".litclaude"), { recursive: true });
    writeFileSync(join(w.dir, "home", ".litclaude", "config.json"), JSON.stringify({ autoHandoff: 35 }));
    w.hook("user-prompt-submit", { prompt: "hello" });
    assert.equal(w.read(7).handoff, 35);
  });

  it("names the running plan with its count", (t) => {
    const w = world(t);
    mkdirSync(join(w.project, ".litclaude"));
    writeFileSync(join(w.project, ".litclaude", "boulder.json"), JSON.stringify({
      active_work_id: "w1",
      works: { w1: { work_id: "w1", status: "active", plan_name: "tern-hud", active_plan: "plans/tern-hud.md", session_ids: ["a"], root_session_id: "a", progress: { total: 5, checked: 2, unchecked: 3, next_task: "3. bar" } } },
    }));
    w.hook("post-tool-use", { tool_name: "Bash", tool_input: { command: "true" }, tool_response: {} });
    const { state, title, done, total, next } = w.read(7);
    assert.deepEqual({ state, title, done, total, next }, { state: "WORK", title: "tern-hud", done: 2, total: 5, next: "3. bar" });
    assert.equal(w.read(7).blocked, null);
  });

  it("tells how many rows of the plan are blocked, also under another skill", (t) => {
    const w = world(t);
    mkdirSync(join(w.project, ".litclaude"));
    writeFileSync(join(w.project, ".litclaude", "boulder.json"), JSON.stringify({
      active_work_id: "w1",
      works: { w1: { work_id: "w1", status: "active", plan_name: "tern-hud", active_plan: "plans/tern-hud.md", session_ids: ["a"], root_session_id: "a", progress: { total: 5, checked: 2, unchecked: 3, next_task: "3. bar", blocked_tasks: ["4. x", "5. y"] } } },
    }));
    const facts = () => {
      const { done, total, blocked, next, note } = w.read(7);
      return { done, total, blocked, next, note };
    };
    const used = () => w.hook("post-tool-use", { tool_name: "Bash", tool_input: { command: "true" }, tool_response: {} });
    used();
    assert.deepEqual(facts(), { done: 2, total: 5, blocked: 2, next: "3. bar", note: null });
    const frame = { family: "main", verdicts: {}, at: new Date().toISOString() };
    writeStack(w.project, "a", { version: 1, sessionId: "a", history: [], frames: [{ ...frame, skill: "start-work", stage: "work", role: "spine", status: "paused" }, { ...frame, skill: "lit-brainstorm", stage: "interview", role: "side", status: "active" }] });
    used();
    assert.deepEqual(facts(), { done: 2, total: 5, blocked: 2, next: "3. bar", note: "↳ lit-brainstorm · back: lit continue" });
  });

  it("keeps a parked step beside the question of the last answer, until Claude works again", (t) => {
    const w = world(t);
    mkdirSync(join(w.project, ".litclaude"));
    writeFileSync(join(w.project, ".litclaude", "boulder.json"), JSON.stringify({
      active_work_id: "w1",
      works: { w1: { work_id: "w1", status: "paused", plan_name: "tern-hud", active_plan: "plans/tern-hud.md", session_ids: ["a"], root_session_id: "a", active_session_id: "a", pending_boundary: { boundary_id: "b0", action: "read", root: "/x", origin_session_id: "a" }, progress: { total: 2, checked: 1, unchecked: 1, next_task: "2. bar" } } },
    }));
    w.hook("stop", { last_assistant_message: "Shall I go on with the rest?" });
    assert.deepEqual([w.read(7).waiting, w.read(7).parked], ["answer its question", "`lit approve` runs 1 step · `lit deny` drops it"]);
    w.hook("post-tool-use", { tool_name: "Bash", tool_input: { command: "true" }, tool_response: {} });
    assert.equal(w.read(7).parked, null);
  });

  it("has one fire word for a turn while Claude Code's spinner has LitClaude's words", (t) => {
    const w = world(t);
    const claude = join(w.dir, "home", ".claude");
    mkdirSync(claude, { recursive: true });
    const ask = (settings) => {
      if (settings) writeFileSync(join(claude, "settings.json"), typeof settings === "string" ? settings : JSON.stringify(settings));
      w.hook("user-prompt-submit", { prompt: "hello" });
      return w.read(7).word;
    };
    assert.equal(ask(null), null, "no settings");
    const ours = { model: "secret-model", litclaude: {} };
    applySpinnerVerbs(ours, ours.litclaude);
    const word = ask(ours);
    assert.equal(word, cardVerb(ours, w.read(7).turn, 7));
    assert.ok(word);
    assert.ok(!readFileSync(w.file(7), "utf8").includes("secret-model"), "nothing else of the settings is kept");
    const own = { ...ours, spinnerVerbs: { mode: "append", verbs: ["Pondering"] } };
    writeFileSync(join(claude, "settings.json"), JSON.stringify(own));
    w.guard({ tool_name: "Bash", tool_input: { command: "true" } });
    w.hook("post-tool-use", { tool_name: "Bash", tool_input: { command: "true" }, tool_response: {} });
    assert.equal(w.read(7).word, word, "the same word until the turn ends");
    assert.equal(ask(own), null, "a list of the user's own");
    assert.ok(ask(ours));
    const off = structuredClone(ours);
    removeSpinnerVerbs(off, off.litclaude);
    assert.equal(ask(off), null, "`config spinner off` or an uninstall");
    assert.equal(ask("{"), null, "a file that cannot be read");
  });

  it("shows the tool while it runs, and a skill the session loads", (t) => {
    const w = world(t);
    w.guard({ tool_name: "Bash", tool_input: { command: "true" } });
    assert.equal(existsSync(w.folder), false, "a tool alone starts no file");
    w.hook("user-prompt-submit", { prompt: "lit fix the bug" });
    const { turn } = w.read(7);
    w.guard({ tool_name: "Bash", tool_input: { command: "echo secret-word" } });
    assert.equal(w.read(7).tool.name, "Bash");
    assert.equal(w.read(7).turn, turn);
    assert.ok(!readFileSync(w.file(7), "utf8").includes("secret-word"));
    w.guard({ tool_name: "Read", tool_input: { file_path: "/etc/hosts" }, agent_id: "helper" });
    assert.equal(w.read(7).tool.name, "Bash", "a helper's tool is not the main one");
    w.hook("post-tool-use", { tool_name: "Bash", tool_input: { command: "true" }, tool_response: {} });
    assert.equal(w.read(7).tool, null);
    w.guard({ tool_name: "Skill", tool_input: { skill: "litclaude:debugging" } });
    assert.ok(w.read(7).tool.until > 0, "no hook hears a skill load end, so it shows for a moment only");
    assert.deepEqual(w.read(7).skills[0], { id: "debugging", now: true });
  });

  it("goes to work with a skill the model loads by itself, and rests after the turn", (t) => {
    const w = world(t);
    w.guard({ tool_name: "Skill", tool_input: { skill: "litclaude:lit-team" } });
    assert.equal(existsSync(w.folder), false, "a skill alone starts no file");
    start(w);
    const card = () => {
      const { look, state, title, skills } = w.read(7);
      return { look, state, title, skills };
    };
    w.hook("user-prompt-submit", { prompt: "fix it together" });
    assert.equal(w.read(7).look, "idle");
    const { turn, handoff, foot } = w.read(7);
    w.guard({ tool_name: "Skill", tool_input: { skill: "litclaude-app:lit-team" } });
    const lit = { look: "work", state: "WORK", title: "lit-team", skills: [{ id: "lit-team", now: true }] };
    assert.deepEqual(card(), lit);
    assert.deepEqual([w.read(7).tool.name, w.read(7).turn, w.read(7).handoff, w.read(7).foot], ["Skill", turn, handoff, foot]);
    assert.equal(w.read(7).lit, null, "the picture is for a prompt");
    w.hook("post-tool-use", { tool_name: "Bash", tool_input: { command: "true" }, tool_response: {} });
    assert.deepEqual(card(), lit, "still the current work after another tool");
    w.guard({ tool_name: "Skill", tool_input: { skill: "superpowers:brainstorming" } });
    assert.deepEqual(card(), lit);
    w.hook("stop", { last_assistant_message: "Done." });
    assert.deepEqual([w.read(7).look, w.read(7).skills], ["idle", [{ id: "lit-team", now: false }]]);
    w.hook("user-prompt-submit", { prompt: "thanks" });
    assert.equal(w.read(7).look, "idle");
    w.guard({ tool_name: "Skill", tool_input: { skill: "litclaude-app:litresearch" } });
    assert.deepEqual([w.read(7).title, w.read(7).state, w.read(7).stages?.length > 0], ["litresearch", "DECOMPOSE", true], "with its map at once");
  });

  it("shows the picture for a skill called by name", (t) => {
    const w = world(t);
    start(w);
    for (const [prompt, id] of [["/litclaude:lit-team fix it", "lit-team"], ["fix it with /lit-humanizer lit", "lit-humanizer"]]) {
      w.hook("user-prompt-submit", { prompt });
      const { look, title, lit, skills } = w.read(7);
      assert.deepEqual([look, title, lit.name, skills[0]], ["work", id, id, { id, now: true }], prompt);
    }
    w.hook("user-prompt-submit", { prompt: "fix it with /lit-team" });
    assert.deepEqual([w.read(7).look, w.read(7).lit], ["idle", null]);
  });

  it("lists helpers that start at the same moment, and marks the one that came back", async (t) => {
    const w = world(t);
    w.hook("user-prompt-submit", { prompt: "lit fix the bug" });
    const ids = ["h1", "h2", "h3", "h4", "h5"];
    await Promise.all(ids.map((id) => w.later("subagent-start", { agent_id: id, agent_type: "litclaude:qa-runner" })));
    assert.deepEqual(w.read(7).helpers.map(({ id }) => id).sort(), ids);
    w.hook("subagent-stop", { agent_id: "h2", agent_type: "litclaude:qa-runner" });
    assert.deepEqual(w.read(7).helpers.filter(({ state }) => state === "back").map(({ id, name }) => [id, name]), [["h2", "qa-runner"]]);
    w.hook("user-prompt-submit", { prompt: "go on" });
    assert.deepEqual(w.read(7).helpers.map(({ id }) => id).sort(), ["h1", "h3", "h4", "h5"], "who came back leaves with the next prompt");
    assert.deepEqual(readdirSync(w.folder), ["7.json"], "no lock or half-written file stays");
  });

  it("tells a helper's task and the tool it runs", (t) => {
    const w = world(t);
    w.hook("user-prompt-submit", { prompt: "lit fix the bug" });
    const transcript_path = join(w.dir, "chat.jsonl");
    const notes = join(w.dir, "chat", "subagents");
    const helper = () => w.read(7).helpers.map(({ name, task, tool }) => ({ name, task, tool }));
    w.hook("subagent-start", { agent_id: "h1", agent_type: "litclaude:qa-runner", transcript_path });
    assert.deepEqual(helper(), [{ name: "qa-runner", task: null, tool: null }], "its note may come a moment later");
    mkdirSync(notes, { recursive: true });
    writeFileSync(join(notes, "agent-h1.meta.json"), JSON.stringify({ agentType: "qa-runner", description: "Check the form\non a phone", prompt: "secret-word" }));
    w.guard({ tool_name: "Read", tool_input: { file_path: "/etc/hosts" }, agent_id: "h1", transcript_path });
    assert.deepEqual(helper(), [{ name: "qa-runner", task: "Check the form on a phone", tool: "Read" }]);
    assert.equal(w.read(7).tool, null);
    assert.ok(!/secret-word|hosts/u.test(readFileSync(w.file(7), "utf8")));
    w.guard({ tool_name: "Read", tool_input: {}, agent_id: "../h1", transcript_path });
    w.hook("subagent-stop", { agent_id: "h1" });
    assert.deepEqual(w.read(7).helpers.map(({ state, tool }) => [state, tool]), [["back", null]]);
  });

  it("tells what still runs after a turn, as Claude Code lists it", (t) => {
    const w = world(t);
    const stop = (extra) => {
      w.hook("stop", { last_assistant_message: "Done.", ...extra });
      const { runs, wakes } = w.read(7);
      return { runs, wakes };
    };
    w.hook("user-prompt-submit", { prompt: "lit fix the bug" });
    w.hook("subagent-start", { agent_id: "h1", agent_type: "qa-runner" });
    assert.deepEqual(stop({}), { runs: null, wakes: false }, "an older Claude Code tells nothing");
    const background_tasks = [
      { id: "b1", type: "shell", status: "running", description: "Run the release gate", command: "secret-command" },
      { id: "h1", type: "subagent", status: "running", description: "Check the form", agent_type: "qa-runner" },
      { id: "m1", type: "monitor", status: "running", description: "x".repeat(300) },
    ];
    assert.deepEqual(stop({ background_tasks, session_crons: [{ id: "c", schedule: "0 9 * * 1", recurring: true, prompt: "secret-prompt" }] }), { runs: ["Run the release gate", "x".repeat(60)], wakes: true });
    assert.equal(w.read(7).helpers[0].state, "running");
    assert.ok(!/secret/u.test(readFileSync(w.file(7), "utf8")));
    assert.deepEqual(stop({ background_tasks: [], session_crons: [] }), { runs: [], wakes: false });
    assert.equal(w.read(7).helpers[0].state, "back", "its end was never heard");
  });

  it("learns how long a workflow usually takes, and tells it from the fifth time on", (t) => {
    const w = world(t);
    const times = join(w.folder, "times.json");
    const ask = (prompt, seconds, extra = {}) => {
      w.hook("user-prompt-submit", { prompt });
      const { usual } = w.read(7);
      const record = w.read(7);
      writeFileSync(w.file(7), JSON.stringify({ ...record, asked: { ...record.asked, at: record.asked.at - seconds } }));
      w.hook("stop", { last_assistant_message: "Done.", background_tasks: [], session_crons: [], ...extra });
      return usual;
    };
    assert.equal(ask("lit fix the bug", 3), null);
    assert.equal(existsSync(times), false, "a turn of a few seconds teaches nothing");
    ask("lit fix the bug", 500, { background_tasks: [{ id: "b1", type: "shell", status: "running", description: "gate" }] });
    assert.equal(existsSync(times), false, "it goes on in the background");
    for (const minutes of [2, 4, 6, 8, 30]) assert.equal(ask("lit fix the bug", minutes * 60), null);
    assert.deepEqual(ask("lit fix the bug", 60).map((seconds) => Math.round(seconds / 60)), [4, 8], "the middle half");
    assert.equal(ask("litresearch the market", 60), null, "each workflow has its own");
    const told = readFileSync(times, "utf8");
    assert.deepEqual(Object.keys(JSON.parse(told).kinds), ["lit-loop", "litresearch"]);
    writeFileSync(times, "{ broken");
    assert.equal(ask("lit fix the bug", 60), null, "a broken file is an empty one");
  });

  it("tells how long the rest of a plan may take", (t) => {
    const w = world(t);
    mkdirSync(join(w.project, ".litclaude"));
    const plan = (checked, blocked = []) => writeFileSync(join(w.project, ".litclaude", "boulder.json"), JSON.stringify({
      active_work_id: "w1",
      works: { w1: { work_id: "w1", status: "active", plan_name: "tern-hud", active_plan: "plans/tern-hud.md", session_ids: ["a"], root_session_id: "a", progress: { total: 9, checked, unchecked: 9 - checked, next_task: "bar", blocked_tasks: blocked } } },
    }));
    const row = (seconds) => {
      const record = w.read(7);
      writeFileSync(w.file(7), JSON.stringify({ ...record, row: { ...record.row, at: record.row.at - seconds } }));
      w.hook("post-tool-use", { tool_name: "Bash", tool_input: { command: "true" }, tool_response: {} });
    };
    plan(0);
    w.hook("user-prompt-submit", { prompt: "lit start work" });
    for (let done = 1; done <= 5; done += 1) {
      plan(done);
      assert.equal(w.read(7).left, null);
      row(done * 60);
    }
    const { left, usual } = w.read(7);
    assert.equal(usual, null, "the rest of the plan says more than the workflow");
    assert.deepEqual(left.map((seconds) => Math.round(seconds / 60)), [8, 16], "four rows of 2 to 4 minutes");
    plan(5, ["6. x", "7. y"]);
    w.hook("post-tool-use", { tool_name: "Bash", tool_input: { command: "true" }, tool_response: {} });
    assert.deepEqual(w.read(7).left.map((seconds) => Math.round(seconds / 60)), [4, 8], "a blocked row takes no time");
  });

  it("keeps what the last stop said about context and model", (t) => {
    const w = world(t);
    start(w);
    const transcript = join(w.dir, "t.jsonl");
    writeFileSync(transcript, `${JSON.stringify({ type: "assistant", message: { usage: { input_tokens: 90000 } } })}\n`);
    writeFileSync(join(w.project, ".git", "HEAD"), "ref: refs/heads/feat/card\n");
    w.hook("stop", { transcript_path: transcript, model: "claude-opus-5-6", effort: { level: "medium" }, context_window: { context_window_size: 1000000 }, last_assistant_message: "Done." });
    const foot = () => w.read(7).foot.filter(({ kind }) => kind !== "version");
    const facts = [{ kind: "ctx", percent: 9, size: "1m" }, { kind: "git", text: "feat/card" }, { kind: "model", text: "O5.6 [medium]" }];
    assert.deepEqual(foot(), facts);
    w.hook("user-prompt-submit", { prompt: "go on" });
    assert.deepEqual(foot(), facts);
    w.hook("session-start", { source: "compact" });
    assert.deepEqual(foot(), facts.slice(1), "after a compaction the old percent is wrong");
  });

  it("a prompt answered without a turn starts no clock", (t) => {
    const w = world(t);
    start(w);
    w.hook("user-prompt-submit", { prompt: "lit invite" });
    assert.equal(w.read(7).turn, null);
  });

  it("keeps two panes of one folder apart, and a closing session leaves the other's file", (t) => {
    const w = world(t);
    w.hook("user-prompt-submit", { prompt: "lit plan the update" });
    w.hook("user-prompt-submit", { prompt: "litresearch the market", session_id: "b" }, { TERN_PANE: "8" });
    assert.deepEqual([w.read(7).session, w.read(7).title], ["a", "lit-plan"]);
    assert.deepEqual([w.read(8).session, w.read(8).title], ["b", "litresearch"]);
    w.hook("session-end", {}, { TERN_PANE: "8" });
    assert.ok(existsSync(w.file(8)), "pane 8 belongs to session b");
  });

  it("writes only on a change", (t) => {
    const w = world(t);
    start(w);
    const before = readFileSync(w.file(7), "utf8");
    w.hook("session-start", { source: "resume" });
    assert.equal(readFileSync(w.file(7), "utf8"), before);
  });

  it("writes nothing in a terminal, without a pane, for a pane id that is no number, or for a helper", (t) => {
    const w = world(t);
    start(w, { CLAUDE_CODE_ENTRYPOINT: "cli" });
    for (const pane of ["", "../x", "7/../../x", "-1", "1e3"]) start(w, { TERN_PANE: pane });
    w.hook("post-tool-use", { tool_name: "Bash", tool_input: { command: "true" }, tool_response: {}, agent_id: "helper" });
    assert.equal(existsSync(w.folder), false);
    assert.equal(existsSync(join(w.dir, "home", ".litclaude", "x.json")), false);
  });

  it("follows no link, and a file that cannot be written leaves the hook's answer as it is", { skip: process.platform === "win32" }, (t) => {
    const answer = (prepare) => {
      const w = world(t);
      mkdirSync(join(w.dir, "home", ".litclaude"), { recursive: true });
      prepare(w);
      return w.hook("user-prompt-submit", { prompt: "lit plan the update" });
    };
    const plain = answer(() => {});
    let elsewhere;
    assert.equal(answer((w) => {
      elsewhere = join(w.dir, "elsewhere");
      mkdirSync(elsewhere);
      symlinkSync(elsewhere, w.folder);
    }), plain);
    assert.deepEqual(readdirSync(elsewhere), []);
    assert.equal(answer((w) => {
      mkdirSync(w.folder);
      chmodSync(w.folder, 0o500);
    }), plain);
  });

  it("a session start clears files left for more than a day", (t) => {
    const w = world(t);
    mkdirSync(w.folder, { recursive: true });
    const old = new Date(Date.now() - 25 * 60 * 60 * 1000);
    for (const name of ["3.json", "4.json", "notes.txt"]) writeFileSync(join(w.folder, name), "{}");
    for (const name of ["3.json", "notes.txt"]) utimesSync(join(w.folder, name), old, old);
    start(w);
    assert.deepEqual(readdirSync(w.folder).sort(), ["4.json", "7.json", "notes.txt"]);
  });
});
