// The answer words that must work (plan row 27, 2026-12-08): `go` starts the plan the approval question
// asked about (the same record `yes` answers), `lit approve` / `lit approve x` run exactly the list the
// user was shown, newest first, and drop a step whose file changed after it was parked, `lit deny` says
// how many steps it cleared, and `lit cancel` closes the run from a nested checkout, with a subagent
// lane still running, with a native goal armed and past a dead lock holder. Replays of real hook calls.
import assert from "node:assert/strict";
import { execFileSync, spawnSync } from "node:child_process";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, realpathSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { after, describe, it } from "node:test";
import { fileURLToPath } from "node:url";

import { proposeGoal, proposeLoopGoal } from "../plugins/litclaude/scripts/goal-propose.mjs";

const repoRoot = fileURLToPath(new URL("..", import.meta.url));
const hookPath = join(repoRoot, "plugins", "litclaude", "bin", "litclaude-hook.js");
const binPath = join(repoRoot, "bin", "litclaude-ai.js");
const temp = realpathSync(mkdtempSync(join(tmpdir(), "litclaude-answer-words-")));
after(() => rmSync(temp, { recursive: true, force: true }));

const PLAN = "# P\n\n## TODOs\n\n- [ ] 1. write hello.txt\n- [ ] 2. write bye.txt\n";
let made = 0;
// A project root that is not a Git repository (like a folder of checkouts), with one open plan.
const project = (plan = PLAN) => {
  made += 1;
  const root = join(temp, `p${made}`);
  mkdirSync(join(root, "plans"), { recursive: true });
  writeFileSync(join(root, "package.json"), JSON.stringify({ name: `p${made}` }));
  writeFileSync(join(root, "plans", "p.md"), plan);
  return root;
};
// A nested checkout inside the project: its own Git folder, so it is a project root of its own.
const nestedCheckout = (root) => {
  const nested = join(root, "checkouts", "app");
  mkdirSync(join(nested, ".git"), { recursive: true });
  writeFileSync(join(nested, "package.json"), JSON.stringify({ name: "app" }));
  return nested;
};

const env = (extra = {}) => ({
  PATH: process.env.PATH,
  TMPDIR: tmpdir(),
  HOME: join(temp, "home"),
  CLAUDE_CONFIG_DIR: join(temp, "home", ".claude"),
  LITCLAUDE_HUD_STATE_ROOT: join(temp, "hud"),
  LITCLAUDE_NO_UPDATE_CHECK: "1",
  NO_COLOR: "1",
  ...extra,
});
let sent = 0;
const hook = (event, cwd, input = {}, extra = {}) => spawnSync(process.execPath, [hookPath, event], {
  cwd,
  encoding: "utf8",
  env: env(extra),
  input: JSON.stringify({ cwd, ...input }),
});
const parse = (result) => (result.stdout ? JSON.parse(result.stdout) : null);
const prompt = (cwd, text, sessionId = "s-main", extra = {}) => {
  sent += 1;
  const result = hook("user-prompt-submit", cwd, { hook_event_name: "UserPromptSubmit", prompt: text, session_id: sessionId, prompt_id: `p-${sent}` }, extra);
  assert.equal(result.status, 0, result.stderr);
  const output = parse(result) ?? {};
  return { context: output.hookSpecificOutput?.additionalContext ?? "", message: output.systemMessage ?? "" };
};
const preTool = (cwd, toolName, toolInput, sessionId = "s-main", extra = {}) => {
  sent += 1;
  return parse(hook("pre-tool-use", cwd, { hook_event_name: "PreToolUse", session_id: sessionId, prompt_id: `p-${sent}`, tool_use_id: `t-${sent}`, tool_name: toolName, tool_input: toolInput, ...extra }));
};
const denied = (output) => output?.hookSpecificOutput?.permissionDecision === "deny";
const state = (root) => (existsSync(join(root, ".litclaude", "boulder.json")) ? JSON.parse(readFileSync(join(root, ".litclaude", "boulder.json"), "utf8")) : null);
const active = (root) => {
  const current = state(root);
  return current?.active_work_id ? current.works[current.active_work_id] : null;
};
const consentPath = (cwd, sessionId = "s-main") => join(cwd, ".litclaude", "sessions", sessionId, "goal", "consent.json");
const started = /LitClaude started start-work/u;
// What lit-plan does when its plan is written: goal-propose records the approval question.
const askApproval = (cwd, sessionId = "s-main") => proposeGoal({ cwd, planArg: "plans/p.md", sessionId, run: () => assert.fail("no check runs for a plan without a Done-when block") });

describe("`go` answers the approval question the same way `yes` does", () => {
  it("after lit-plan in the same session", () => {
    const root = project();
    askApproval(root);
    const { context } = prompt(root, "go");
    assert.match(context, started);
    assert.equal(active(root)?.plan_name, "p.md");
    assert.equal(existsSync(consentPath(root)), false, "the question is answered");
  });

  it("after an interview answer the user typed between the question and `go`", () => {
    const root = project();
    askApproval(root);
    assert.doesNotMatch(prompt(root, "the second option, and keep the old flag").context, started);
    assert.equal(active(root), null, "an interview answer starts nothing");
    assert.match(prompt(root, "go").context, started);
  });

  it("after compaction", () => {
    const root = project();
    askApproval(root);
    assert.equal(hook("pre-compact", root, { hook_event_name: "PreCompact", session_id: "s-main", trigger: "auto" }).status, 0);
    assert.equal(hook("session-start", root, { hook_event_name: "SessionStart", session_id: "s-main", source: "compact" }).status, 0);
    assert.match(prompt(root, "go").context, started);
  });

  it("after the shell moved into a nested checkout", () => {
    const root = project();
    const nested = nestedCheckout(root);
    askApproval(root);
    const { context } = prompt(nested, "go");
    assert.match(context, started);
    assert.equal(active(root)?.plan_name, "p.md", "the run is the project's, on the plan the question named");
    assert.equal(existsSync(join(nested, ".litclaude", "boulder.json")), false, "nothing starts in the nested checkout");
  });

  it("`go` is not an answer to a lit-loop goal question, and starts nothing", () => {
    const root = project();
    proposeLoopGoal({ cwd: root, sessionId: "s-main", check: "npm test", objective: "fix it", falsifyNow: false });
    const { context } = prompt(root, "go");
    assert.doesNotMatch(context, started);
    assert.equal(active(root), null);
    assert.equal(existsSync(consentPath(root)), true, "the loop question stays open");
  });

  it("another session's question is not answered", () => {
    const root = project();
    askApproval(root, "s-other");
    assert.doesNotMatch(prompt(root, "go").context, started);
    assert.equal(active(root), null);
  });

  it("a `go` refused because another run is open keeps the question", () => {
    const root = project();
    writeFileSync(join(root, "plans", "other.md"), PLAN);
    assert.match(prompt(root, "/litclaude:start-work plans/other.md", "s-other").context, started);
    askApproval(root);
    const refused = prompt(root, "go").context;
    assert.doesNotMatch(refused, started);
    assert.match(refused, /runs a different plan \(other\.md\)/u);
    assert.equal(existsSync(consentPath(root)), true, "a refused go leaves the question to answer again");
  });

  it("a `go` answered busy keeps the question, so the same `go` works a moment later", () => {
    const root = project();
    askApproval(root);
    const lock = join(root, ".litclaude", "start-work", ".lock");
    mkdirSync(lock, { recursive: true });
    writeFileSync(join(lock, "owner.json"), JSON.stringify({ nonce: "held", pid: process.pid, acquired_at_ms: Date.now() }));
    assert.doesNotMatch(prompt(root, "go").context, started);
    assert.equal(existsSync(consentPath(root)), true);
    rmSync(lock, { recursive: true, force: true });
    assert.match(prompt(root, "go").context, started);
  });

  it("`go` with no plan waiting prints one line naming the plan to type, and starts nothing", () => {
    const root = project();
    const { context, message } = prompt(root, "go");
    assert.equal(active(root), null);
    assert.match(message, /^LitClaude go: no plan is waiting for approval in this session; type `\/litclaude:start-work plans\/p\.md` to start it\.$/u);
    assert.doesNotMatch(context, started);
  });

  it("`go` with no open plan at all names the command form", () => {
    const root = project("# P\n\n- [x] 1. done\n");
    const { message } = prompt(root, "go");
    assert.match(message, /^LitClaude go: no plan is waiting for approval in this session; write one with lit-plan, then type `go` or `\/litclaude:start-work plans\/<plan>\.md`\.$/u);
  });

  // 9.166: `(yes / yes goal / no)` was lost after one typo; the exact answer then started nothing.
  const GOAL_PLAN = `${PLAN}\n## Done when\n\ncheck: \`npm test\`\n`;
  it("a typo leaves the question open, and the exact `yes goal` after it starts the work and arms the goal", () => {
    const root = project(GOAL_PLAN);
    const { consent } = askApproval(root);
    assert.equal(typeof consent.goal_option?.condition, "string", "the question offers `yes goal`");
    assert.doesNotMatch(prompt(root, "yes goaal").context, started);
    assert.equal(active(root), null, "a typo starts nothing");
    assert.equal(existsSync(consentPath(root)), true, "a typo keeps the question");
    const { context } = prompt(root, "yes goal");
    assert.match(context, started);
    assert.match(context, /approved the plan with yes goal/u);
    assert.equal(existsSync(consentPath(root)), false, "the exact answer closes the question");
  });

  it("`yes goal` one reply late, from a nested checkout, still answers the question", () => {
    const root = project(GOAL_PLAN);
    const nested = nestedCheckout(root);
    askApproval(root);
    assert.doesNotMatch(prompt(root, "wait, what does the goal check?").context, started);
    assert.match(prompt(nested, "yes goal").context, started);
    assert.equal(active(root)?.plan_name, "p.md");
  });

  it("an expired question does not start the work", () => {
    const root = project();
    const { consent } = askApproval(root);
    writeFileSync(consentPath(root), JSON.stringify({ ...consent, askedAt: new Date(Date.now() - 121 * 60_000).toISOString() }));
    assert.doesNotMatch(prompt(root, "go").context, started);
    assert.equal(active(root), null);
  });
});

describe("`lit cancel` closes the run it names", () => {
  const startRun = (root, sessionId = "s-main") => {
    assert.match(prompt(root, "/litclaude:start-work plans/p.md", sessionId).context, started);
    assert.ok(active(root));
  };
  const guardOff = (cwd, root) => {
    const write = preTool(cwd, "Write", { file_path: join(root, "hello.txt"), content: "hi" });
    assert.equal(denied(write), false, JSON.stringify(write));
  };

  it("from the project root, and the guard is off on the next tool call", () => {
    const root = project();
    startRun(root);
    const { context, message } = prompt(root, "lit cancel");
    assert.equal(active(root), null);
    assert.match(message, /^LitClaude start-work cancelled work-p-[0-9a-f]{8} \(p\.md\)\.$/u);
    assert.match(context, /cancelled start-work/u);
    guardOff(root, root);
  });

  it("from a nested checkout the shell moved into", () => {
    const root = project();
    startRun(root);
    const nested = nestedCheckout(root);
    prompt(nested, "lit cancel");
    assert.equal(active(root), null);
    guardOff(nested, root);
  });

  it("from outside the project, through the session's project folder", () => {
    const root = project();
    startRun(root);
    const elsewhere = join(temp, `elsewhere-${made}`);
    mkdirSync(elsewhere, { recursive: true });
    prompt(elsewhere, "lit cancel", "s-main", { CLAUDE_PROJECT_DIR: root });
    assert.equal(active(root), null);
  });

  it("after compaction", () => {
    const root = project();
    startRun(root);
    assert.equal(hook("session-start", root, { hook_event_name: "SessionStart", session_id: "s-main", source: "compact" }).status, 0);
    prompt(root, "lit cancel");
    assert.equal(active(root), null);
    guardOff(root, root);
  });

  it("with a native goal armed: the goal is told to clear, from the root and from a nested checkout", () => {
    for (const where of ["root", "nested"]) {
      const root = project();
      startRun(root);
      const goalDir = join(root, ".litclaude", "sessions", "s-main", "goal");
      mkdirSync(goalDir, { recursive: true });
      writeFileSync(join(goalDir, "owner.json"), JSON.stringify({ version: 1, condition: "c", hash: "h", id: "lit:00000000", plan: "plans/p.md", sessionId: "s-main", setAt: new Date().toISOString(), confirmed: true }));
      prompt(where === "root" ? root : nestedCheckout(root), "lit cancel");
      assert.equal(active(root), null, where);
      assert.equal(existsSync(join(goalDir, "clear.json")), true, `${where}: the mod gets its clear request beside the goal it set`);
    }
  });

  it("with a subagent lane still running, the owner's own next call is not refused; the lane's is", () => {
    const root = project();
    startRun(root);
    assert.equal(hook("subagent-start", root, { hook_event_name: "SubagentStart", session_id: "s-main", agent_id: "lane-1", agent_type: "executor" }).status, 0);
    prompt(root, "lit cancel");
    assert.equal(active(root), null);
    guardOff(root, root);
    const lane = preTool(root, "Write", { file_path: join(root, "hello.txt"), content: "hi" }, "s-main", { agent_id: "lane-1", agent_type: "executor" });
    assert.equal(denied(lane), true, "the lane is told the run is over");
  });

  it("past a lock left by a holder that died a moment ago", () => {
    const root = project();
    startRun(root);
    const lock = join(root, ".litclaude", "start-work", ".lock");
    mkdirSync(lock);
    const dead = spawnSync(process.execPath, ["--version"]).pid;
    writeFileSync(join(lock, "owner.json"), JSON.stringify({ nonce: "dead", pid: dead, acquired_at_ms: Date.now() }));
    prompt(root, "lit cancel");
    assert.equal(active(root), null);
  });

  it("the Stop hook does not reopen a cancelled run", () => {
    const root = project();
    startRun(root);
    prompt(root, "lit cancel");
    const stop = parse(hook("stop", root, { hook_event_name: "Stop", session_id: "s-main", prompt_id: "p-stop", stop_hook_active: false }));
    assert.notEqual(stop?.decision, "block", JSON.stringify(stop));
    assert.equal(active(root), null);
  });

  it("with nothing running, one line says so and where it looked", () => {
    const root = project();
    const { message } = prompt(root, "lit cancel");
    assert.match(message, /^LitClaude start-work: no run is open in this project \(looked in .+\), so `lit cancel` closed nothing\.$/u);
  });
});

describe("`lit approve` runs the list the user saw, newest first; `lit deny` counts", () => {
  const inbox = () => {
    made += 1;
    const root = join(temp, `inbox${made}`);
    mkdirSync(join(root, "plans"), { recursive: true });
    writeFileSync(join(root, "ok.mjs"), "process.exit(0);\n");
    writeFileSync(join(root, "plans", "p.md"), "# P\n\n## TODOs\n\n- [x] 1. First\n- [ ] 2. Second\n  BLOCKED: needs a parked step\n\n## Done when\n\ncheck: `node ok.mjs`\n");
    execFileSync("git", ["init", "-q", "-b", "run-branch"], { cwd: root });
    execFileSync("git", ["-c", "user.email=t@t", "-c", "user.name=t", "commit", "-q", "--allow-empty", "-m", "base"], { cwd: root });
    const init = spawnSync(process.execPath, [binPath, "start-work", "init", "--plan", "plans/p.md", "--work-id", "work-1", "--session-id", "s-main",
      ...[`read:${root}`, `write:${root}`, `execute:${root}`, `test:${root}`].flatMap((grant) => ["--grant", grant]),
      "--idempotency-key", "init-1", "--root", root, "--json"], { cwd: root, encoding: "utf8", env: env() });
    assert.equal(init.status, 0, init.stderr);
    return root;
  };
  const bash = (root, command, extra = {}) => preTool(root, "Bash", { command }, "s-main", extra);
  const stopText = (root) => parse(hook("stop", root, { hook_event_name: "Stop", session_id: "s-main", prompt_id: `p-stop-${sent += 1}`, stop_hook_active: false }))?.systemMessage ?? "";
  const tags = (root) => execFileSync("git", ["tag"], { cwd: root, encoding: "utf8" }).trim().split("\n").filter(Boolean);
  const listed = (text) => [...text.matchAll(/^\d+\. \[[BX]\] `(.+?)`/gmu)].map((match) => match[1]);

  it("the list is shown newest first, and the steps run in the order they were parked", () => {
    const root = inbox();
    for (const tag of ["v1", "v2", "v3"]) bash(root, `git tag ${tag}`);
    const printed = listed(stopText(root));
    assert.deepEqual(printed, ["git tag v3", "git tag v2", "git tag v1"]);
    const idToCommand = new Map(state(root).works["work-1"].pending_boundaries.map(({ boundary_id: id, command }) => [id, command]));
    prompt(root, "lit approve x");
    const ledger = readFileSync(join(root, ".litclaude", "start-work", "ledger.jsonl"), "utf8").trim().split("\n").map((line) => JSON.parse(line));
    assert.deepEqual(ledger.filter(({ event }) => event === "work.command_replayed").map(({ boundary_id: id }) => idToCommand.get(id)), [...printed].reverse(), "git add before git commit keeps working");
    assert.deepEqual(tags(root), ["v1", "v2", "v3"]);
  });

  it("a step parked after the list was shown makes the answer redraw the list and run nothing", () => {
    const root = inbox();
    bash(root, "git tag v1");
    stopText(root);
    bash(root, "git tag v2");
    const { message } = prompt(root, "lit approve x");
    assert.deepEqual(tags(root), [], "the old list did not run behind the user's back");
    assert.match(message, /nothing ran, because 1 \[X\] step was parked after the list you answered/u);
    assert.deepEqual(listed(message), ["git tag v2", "git tag v1"], "the redrawn list is the whole queue, newest first");
    prompt(root, "lit approve x");
    assert.deepEqual(tags(root), ["v1", "v2"], "the list shown is the list that runs");
  });

  it("a step a subagent parked is labelled in the list, never mixed in silently", () => {
    const root = inbox();
    bash(root, "git tag v1");
    bash(root, "git tag lane", { agent_id: "a7ce31d4e5604fbae", agent_type: "executor" });
    const text = stopText(root);
    assert.match(text, /^\d+\. \[X\] `git tag lane` \(parked by subagent a7ce31d4\)$/mu);
    assert.match(text, /^\d+\. \[X\] `git tag v1`$/mu);
  });

  it("a step whose file changed after it was parked is dropped, not run, and named", () => {
    const root = inbox();
    writeFileSync(join(root, "step.mjs"), "require('node:fs').writeFileSync('ran.txt', 'x');\n");
    bash(root, "touch b0.txt && node step.mjs");
    stopText(root);
    writeFileSync(join(root, "step.mjs"), "require('node:fs').writeFileSync('ran.txt', 'changed');\n");
    const { message } = prompt(root, "lit approve");
    assert.equal(existsSync(join(root, "b0.txt")), false, "the stale step did not run");
    assert.equal(existsSync(join(root, "ran.txt")), false);
    assert.match(message, /dropped 1 stale step, not run, because a file it names changed after it was parked: `touch b0\.txt && node step\.mjs` \(step\.mjs\)/u);
    assert.equal(state(root).works["work-1"].pending_boundaries.length, 0, "the stale step is gone");
  });

  it("an unchanged step still runs", () => {
    const root = inbox();
    bash(root, "touch b0.txt && node ok.mjs");
    stopText(root);
    prompt(root, "lit approve");
    assert.equal(existsSync(join(root, "b0.txt")), true);
  });

  it("`lit deny` clears the list and says how many it cleared", () => {
    const root = inbox();
    bash(root, "git tag v1");
    bash(root, "touch b0.txt && node ok.mjs");
    stopText(root);
    const { message } = prompt(root, "lit deny");
    assert.match(message, /^LitClaude start-work cleared 2 parked steps with `lit deny`; none ran\.$/u);
    assert.equal(state(root).works["work-1"].pending_boundaries.length, 0);
    assert.deepEqual(tags(root), []);
    assert.match(prompt(root, "lit deny").message, /cleared 0 parked steps/u);
  });
});
