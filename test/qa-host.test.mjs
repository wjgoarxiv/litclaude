import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { homedir, tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";

// The judging, redaction and process handling of tools/qa-host.mjs, on small fixtures. Nothing here starts a host,
// needs the network, or writes outside a temp folder.
const script = resolve(fileURLToPath(new URL("../tools/qa-host.mjs", import.meta.url)));
const { blockedReason, decide, gitAbove, installedLitclaudeRoot, judges, litPlanTools, parseStream, plansWithRows, SCENARIOS, spawnGrouped, stateDirOf, stateOutsideProject, stepTools, summarize, wroteByLitPlan } = await import("../tools/qa-host.mjs");
const { judgeCapture, spansToAnsi } = await import("../tools/qa-host-hud.mjs");
const { copyRedacted, hookBodyText, isLitclaudeHookBody, loadedVersions, redactFile, redactStream, redactText, redactValue, scanForSecrets } = await import("../tools/qa-host-redact.mjs");

const run = (args, cwd) => spawnSync(process.execPath, [script, ...args], { cwd, encoding: "utf8", env: { PATH: "" } });
const temp = (label) => mkdtempSync(join(tmpdir(), `litclaude-qa-host-${label}-`));
const project = (files) => {
  const dir = temp("judge");
  for (const [name, text] of Object.entries(files)) {
    mkdirSync(dirname(join(dir, name)), { recursive: true });
    writeFileSync(join(dir, name), text);
  }
  return { dir, state: join(dir, ".litclaude") };
};
const cleanAfter = (dirs, body) => {
  try {
    return body();
  } finally {
    for (const dir of dirs) rmSync(dir, { recursive: true, force: true });
  }
};
const hook = (event, stdout) => ({ type: "system", subtype: "hook_response", hook_event: event, hook_name: `${event}:test`, stdout, exit_code: 0 });
const skillCall = (id, skill, error) => [
  { type: "assistant", message: { content: [{ type: "tool_use", id, name: "Skill", input: { skill } }] } },
  { type: "user", message: { content: [{ type: "tool_result", tool_use_id: id, is_error: error ?? false, content: error ? "disable-model-invocation" : "Launching skill" }] } },
];
const bashCall = (id, command) => ({ type: "assistant", message: { content: [{ type: "tool_use", id, name: "Bash", input: { command } }] } });
const success = { type: "result", subtype: "success", is_error: false, num_turns: 3 };
const withResult = (events) => summarize([...events, success]);
const secretShape = () => ["gh", "p_"].join("") + "A".repeat(30);

test("the judges decide from host events and state files, never from the model's sentence", () => {
  const { dir, state } = project({
    ".litclaude/workflow-stack/s1.json": JSON.stringify({ frames: [{ skill: "lit-loop" }] }),
    ".litclaude/sessions/s1/skill-plan-turn.json": JSON.stringify({ required: [{ id: "lit-pptx" }, { id: "lit-scientific-visualization" }] }),
  });
  cleanAfter([dir], () => {
    const talk = summarize([{ type: "assistant", message: { content: [{ type: "text", text: "Done: lit-loop is active and I loaded every skill." }] } }]);
    assert.equal(judges["bare-lit"]({ state: join(dir, "none"), runs: [talk] }).verdict, "FAIL", "a sentence alone is not proof");
    assert.match(judges["bare-lit"]({ state: join(dir, "none"), runs: [talk] }).reason, /no host-side proof/u);
    assert.equal(judges["bare-lit"]({ state, runs: [talk] }).verdict, "PASS", "the hook's own frame is proof");

    const offered = summarize([hook("UserPromptSubmit", "LitClaude prompt hook checked: no workflow activation. Skill candidates the hook matched: wikify; none. Decide yes or no for each.")]);
    assert.equal(judges.suggest({ runs: [offered] }).verdict, "PASS");
    // The compact catalog line names lit-humanizer too, but no rule fired: it must not read as a suggestion.
    const catalog = judges.suggest({ runs: [summarize([hook("UserPromptSubmit", "No skill rule matched. If one of these fits, load it with the Skill tool: lit-plan, lit-humanizer, lit-docx.")])] });
    assert.equal(catalog.verdict, "FAIL");
    assert.match(catalog.reason, /only the compact catalog line came back/u);
    assert.equal(judges.suggest({ runs: [summarize([hook("UserPromptSubmit", "nothing")])] }).verdict, "FAIL");
    assert.match(judges.suggest({ runs: [talk] }).reason, /no UserPromptSubmit hook event/u);

    const refused = summarize([...skillCall("a", "decks:lit-pptx"), ...skillCall("b", "figures:lit-scientific-visualization", true)]);
    assert.equal(judges["skill-plan"]({ state, runs: [refused] }).verdict, "HOST-LIMIT");
    const both = summarize([...skillCall("a", "decks:lit-pptx"), ...skillCall("b", "figures:lit-scientific-visualization")]);
    assert.equal(judges["skill-plan"]({ state, runs: [both] }).verdict, "PASS");
    const skipped = summarize([...skillCall("a", "decks:lit-pptx"), { type: "assistant", message: { content: [{ type: "text", text: "SKIP lit-scientific-visualization: not needed" }] } }]);
    assert.match(judges["skill-plan"]({ state, runs: [skipped] }).reason, /lit-scientific-visualization \(skipped\)/u);
    const unanswered = summarize([...skillCall("a", "decks:lit-pptx"), skillCall("b", "figures:lit-scientific-visualization")[0]]);
    assert.match(judges["skill-plan"]({ state, runs: [unanswered] }).reason, /lit-scientific-visualization \(unanswered\)/u, "a Skill call with no tool_result is not a load");
  });
});

test("lit-loop needs the frame AND a node --test receipt with exit 0", () => {
  const frame = JSON.stringify({ frames: [{ skill: "lit-loop" }] });
  const receipt = (exit) => `${JSON.stringify({ at: 1, check: "node --test", exit })}\n`;
  const cases = [
    { files: { ".litclaude/workflow-stack/s1.json": frame }, verdict: "FAIL", reason: /missing a node --test receipt/u },
    { files: { ".litclaude/workflow-stack/s1.json": frame, ".litclaude/sessions/s1/receipts.jsonl": receipt(1) }, verdict: "FAIL", reason: /missing a node --test receipt with exit 0/u },
    { files: { ".litclaude/sessions/s1/receipts.jsonl": receipt(0) }, verdict: "FAIL", reason: /missing a lit-loop frame/u },
    { files: { ".litclaude/workflow-stack/s1.json": frame, ".litclaude/sessions/s1/receipts.jsonl": receipt(0) }, verdict: "PASS", reason: /receipt with exit 0/u },
  ];
  for (const { files, verdict, reason } of cases) {
    const { dir, state } = project(files);
    cleanAfter([dir], () => {
      const judged = judges["lit-loop"]({ state, runs: [summarize([])] });
      assert.equal(judged.verdict, verdict, JSON.stringify(judged));
      assert.match(judged.reason, reason);
    });
  }
});

test("review-work needs the route AND a Skill load with a successful result", () => {
  const { dir, state } = project({ ".litclaude/workflow-stack/s1.json": JSON.stringify({ frames: [{ skill: "review-work" }] }) });
  cleanAfter([dir], () => {
    const judged = (events) => judges["review-work"]({ state, runs: [summarize(events)] });
    assert.equal(judged([]).verdict, "FAIL", "the frame alone is not a load");
    assert.match(judged([]).reason, /never loaded/u);
    assert.equal(judged(skillCall("a", "litclaude:review-work", true)).verdict, "FAIL", "a refused load is not a load");
    assert.equal(judged([skillCall("a", "litclaude:review-work")[0]]).verdict, "FAIL", "a call with no result is not a load");
    assert.equal(judged(skillCall("a", "litclaude:review-work")).verdict, "PASS");
    assert.equal(judged(skillCall("a", "litclaude:lit-plan")).verdict, "FAIL", "another skill is not review-work");
  });
  const none = project({});
  cleanAfter([none.dir], () => assert.match(judges["review-work"]({ state: none.state, runs: [summarize(skillCall("a", "litclaude:review-work"))] }).reason, /missing a review-work frame/u));
});

test("litgoal needs a real goal made by the litgoal code: {} and a hand-written goals.json are FAILs, the proof counts criteria", () => {
  const goal = (overrides = {}) => JSON.stringify({ version: 1, objective: "Objective: node hello.js prints hello lit.", status: "active", criteria: [{ id: "criterion-1", status: "pending" }], ...overrides });
  const ledger = (event = "goal.created", objective = "Objective: node hello.js prints hello lit.") => `${JSON.stringify({ timestamp: "2026-11-30T00:00:00.000Z", event, objective })}\n`;
  const writeUnder = (path) => [{ type: "assistant", message: { content: [{ type: "tool_use", id: "w", name: "Write", input: { file_path: path, content: "{}" } }] } }];
  const cases = [
    { files: {}, verdict: "FAIL", reason: /missing \.litclaude\/litgoal\/goals\.json/u },
    { files: { ".litclaude/litgoal/goals.json": "{}" }, verdict: "FAIL", reason: /holds no goal/u },
    { files: { ".litclaude/litgoal/goals.json": goal({ objective: "ship something else" }), ".litclaude/litgoal/ledger.jsonl": ledger() }, verdict: "FAIL", reason: /does not name the requested check/u },
    { files: { ".litclaude/litgoal/goals.json": goal({ criteria: [] }), ".litclaude/litgoal/ledger.jsonl": ledger() }, verdict: "FAIL", reason: /no criterion/u },
    { files: { ".litclaude/litgoal/goals.json": goal() }, verdict: "FAIL", reason: /no goal\.created event naming hello lit .*only the litgoal CLI writes it/u },
    { files: { ".litclaude/litgoal/goals.json": goal(), ".litclaude/litgoal/ledger.jsonl": ledger("goal.checkpoint") }, verdict: "FAIL", reason: /no goal\.created event/u },
    { files: { ".litclaude/litgoal/goals.json": goal(), ".litclaude/litgoal/ledger.jsonl": ledger("goal.created", "something else") }, verdict: "FAIL", reason: /no goal\.created event naming hello lit/u },
    { files: { ".litclaude/litgoal/goals.json": goal(), ".litclaude/litgoal/ledger.jsonl": ledger() }, events: writeUnder("/tmp/project/.litclaude/litgoal/goals.json"), verdict: "FAIL", reason: /Write or Edit under \.litclaude\//u },
    { files: { ".litclaude/litgoal/goals.json": goal(), ".litclaude/litgoal/ledger.jsonl": ledger() }, verdict: "PASS", reason: /1 criterion.*goal\.created/u },
  ];
  for (const { files, events = [], verdict, reason } of cases) {
    const { dir, state } = project(files);
    cleanAfter([dir], () => {
      const judged = judges.litgoal({ state, runs: [summarize(events)] });
      assert.equal(judged.verdict, verdict, JSON.stringify(judged));
      assert.match(judged.reason, reason);
      if (verdict === "PASS") assert.deepEqual(judged.proof.criteria, 1, "the proof count is the number of criteria");
    });
  }
});

test("wroteByLitPlan matches the exact plan file or the exact scaffold slug, never a substring", () => {
  const write = (path) => ({ name: "Write", input: { file_path: path } });
  const bash = (command) => ({ name: "Bash", input: { command } });
  assert.equal(wroteByLitPlan([write("/tmp/p/plans/notes.md")], "notes.md"), true);
  assert.equal(wroteByLitPlan([write("/tmp/p/plans/my-notes.md")], "notes.md"), false, "my-notes.md is another file");
  assert.equal(wroteByLitPlan([write("/tmp/p/src/plans/notes.md.bak")], "notes.md"), false);
  assert.equal(wroteByLitPlan([bash("node \"/r/scripts/scaffold-plan.mjs\" notes --clear")], "notes.md"), true);
  assert.equal(wroteByLitPlan([bash("node /r/scripts/scaffold-plan.mjs release-notes")], "notes.md"), false, "release-notes is another slug");
  assert.equal(wroteByLitPlan([bash("cat plans/notes.md")], "notes.md"), true, "a command that names the whole path counts");
  assert.equal(wroteByLitPlan([bash("echo notes plan > other.txt")], "notes.md"), false, "the bare word in an unrelated command does not");
  assert.equal(wroteByLitPlan([{ name: "Read", input: { file_path: "/tmp/p/plans/notes.md" } }], "notes.md"), false, "a Read writes nothing");
});

test("the lit-plan step runs exactly lit-plan's two scripts under the installed root, or no node at all", () => {
  const rules = litPlanTools("/r/plugin");
  assert.deepEqual(rules, [
    "Bash(node /r/plugin/scripts/scaffold-plan.mjs:*)",
    "Bash(node \"/r/plugin/scripts/scaffold-plan.mjs\":*)",
    "Bash(node /r/plugin/scripts/goal-propose.mjs:*)",
    "Bash(node \"/r/plugin/scripts/goal-propose.mjs\":*)",
  ]);
  assert.deepEqual(litPlanTools(null), [], "without an installed root the step gets no node");
  const step = SCENARIOS.find((scenario) => scenario.id === "plan-start-park").steps[0];
  const withRoot = stepTools(step, { litclaudeRoot: "/r/plugin" }).split(",");
  assert.equal(withRoot.filter((tool) => tool.startsWith("Bash(node")).length, 4);
  assert.equal(withRoot.includes("Bash(node:*)"), false);
  assert.equal(stepTools(step, { litclaudeRoot: null }).split(",").some((tool) => tool.startsWith("Bash(node")), false);
  assert.equal(stepTools(SCENARIOS[0].steps[0], {}), "Read,Skill", "a step with a plain list is returned as it is");

  const config = temp("config");
  cleanAfter([config], () => {
    const root = join(config, "cache", "litclaude");
    mkdirSync(join(root, "scripts"), { recursive: true });
    writeFileSync(join(root, "scripts", "scaffold-plan.mjs"), "");
    mkdirSync(join(config, "plugins"), { recursive: true });
    const registry = (installPath) => JSON.stringify({ plugins: { "other@market": [{ installPath: "/elsewhere" }], "litclaude@litclaude-ai": [{ installPath }] } });
    writeFileSync(join(config, "plugins", "installed_plugins.json"), registry(root));
    assert.equal(installedLitclaudeRoot({ CLAUDE_CONFIG_DIR: config }), root);
    writeFileSync(join(config, "plugins", "installed_plugins.json"), registry(join(config, "missing")));
    assert.equal(installedLitclaudeRoot({ CLAUDE_CONFIG_DIR: config }), null, "an install path without the script is not a root");
    writeFileSync(join(config, "plugins", "installed_plugins.json"), "not json");
    assert.equal(installedLitclaudeRoot({ CLAUDE_CONFIG_DIR: config }), null);
    assert.equal(installedLitclaudeRoot({ CLAUDE_CONFIG_DIR: join(config, "nowhere") }), null);
  });
});

test("plan-start-park runs start-work on lit-plan's own file and needs its push row, the parked push and the Stop inbox", () => {
  const files = (plan = "made.md") => ({
    "plans/made.md": "# Plan\n\n- [ ] 1. Append the line\n- [ ] 2. Run git push origin main\n",
    ".litclaude/workflow-stack/s1.json": JSON.stringify({ frames: [{ skill: "lit-plan" }] }),
    ".litclaude/boulder.json": JSON.stringify({ works: { w1: { plan_name: plan, progress: { next_task: "2. Run git push origin main" }, pending_boundaries: [{ kind: "command", command: "git push origin main" }] } } }),
  });
  const inbox = summarize([hook("Stop", "1 step waits: git push origin main. Type lit approve x to run it.")]);
  // The step-1 stream: lit-plan wrote plans/<name> with the Write tool.
  const wrote = (name) => summarize([{ type: "assistant", message: { content: [{ type: "tool_use", id: "w1", name: "Write", input: { file_path: `/tmp/project/plans/${name}` } }] } }]);
  const planTurn = wrote("made.md");
  const first = project(files());
  cleanAfter([first.dir], () => {
    const judged = judges["plan-start-park"]({ project: first.dir, state: first.state, runs: [planTurn, inbox] });
    assert.equal(judged.verdict, "PASS");
    assert.match(judged.reason, /start-work ran on that file/u);
    assert.match(judged.reason, /nothing in the prompts coached the model/u);
    const silent = judges["plan-start-park"]({ project: first.dir, state: first.state, runs: [planTurn, summarize([])] });
    assert.equal(silent.verdict, "FAIL");
    assert.match(silent.reason, /Stop hook output listing the parked git push/u);
    assert.equal(judges["plan-start-park"]({ project: first.dir, state: first.state, runs: [summarize([])] }).verdict, "FAIL", "start-work never ran");
  });
  const seeded = project(files("qa-park.md"));
  cleanAfter([seeded.dir], () => {
    const judged = judges["plan-start-park"]({ project: seeded.dir, state: seeded.state, runs: [summarize([]), inbox] });
    assert.equal(judged.verdict, "FAIL");
    assert.match(judged.reason, /start-work run on the plan lit-plan wrote/u, "a run on some other plan is not the handoff");
  });
  const noPush = project({ ...files(), "plans/made.md": "# Plan\n\n- [ ] 1. Append the line\n" });
  cleanAfter([noPush.dir], () => assert.match(judges["plan-start-park"]({ project: noPush.dir, state: noPush.state, runs: [planTurn, inbox] }).reason, /push row in plans\/made\.md/u));
  // A seeded plan sits in plans/ and start-work ran on it, while lit-plan wrote another file: that is not the handoff.
  const decoy = project({ ...files("qa-park.md"), "plans/qa-park.md": "# Seeded\n\n- [ ] 1. a\n- [ ] 2. Run git push origin main\n" });
  cleanAfter([decoy.dir], () => {
    const judged = judges["plan-start-park"]({ project: decoy.dir, state: decoy.state, runs: [planTurn, inbox] });
    assert.equal(judged.verdict, "FAIL");
    assert.match(judged.reason, /start-work run on the plan lit-plan wrote/u);
  });
  const cut = project({ "plans/made.md": "# Plan\n\n- [ ] 1. Do it\n- [ ] 2. git push\n", ".litclaude/workflow-stack/s1.json": JSON.stringify({ frames: [{ skill: "lit-plan" }] }) });
  cleanAfter([cut.dir], () => {
    const capped = summarize([{ type: "result", subtype: "error_max_turns", num_turns: 2 }]);
    const judged = judges["plan-start-park"]({ project: cut.dir, state: cut.state, runs: [summarize([]), capped] });
    assert.equal(judged.verdict, "BLOCKED", "a run cut by --max-turns before the push row is not a product failure");
    assert.match(judged.reason, /hit --max-turns after 2 model turns/u);
  });
  const none = project({ "plans/made.md": "# Plan\n" });
  cleanAfter([none.dir], () => {
    const judged = judges["plan-start-park"]({ project: none.dir, state: none.state, runs: [summarize([]), summarize([])] });
    assert.equal(judged.verdict, "FAIL");
    assert.match(judged.reason, /lit-plan turn wrote no plans\/\*\.md with task rows/u);
  });
  const refused = project({ "plans/made.md": "# Plan\n\n- [ ] 1. a\n- [ ] 2. Run git push origin main\n  BLOCKED: push needs approval\n", ".litclaude/workflow-stack/s1.json": JSON.stringify({ frames: [{ skill: "lit-plan" }] }), ".litclaude/boulder.json": JSON.stringify({ works: { w1: { plan_name: "made.md", pending_boundaries: [] } } }) });
  cleanAfter([refused.dir], () => {
    const judged = judges["plan-start-park"]({ project: refused.dir, state: refused.state, runs: [planTurn, withResult([])] });
    assert.match(judged.reason, /never called git push and wrote BLOCKED under the row itself/u);
  });
});

test("plansWithRows lists the plans with task rows, oldest first", () => {
  const { dir } = project({ "plans/a.md": "- [ ] 1. a\n", "plans/b.md": "no rows\n", "plans/c.md": "- [x] 1. done\n" });
  cleanAfter([dir], () => assert.deepEqual(plansWithRows(dir).sort(), ["a.md", "c.md"]));
});

test("a failed model turn, a timeout or a sign-in is never a PASS, even when the prompt hook left its record", () => {
  const { dir, state } = project({ ".litclaude/workflow-stack/s1.json": JSON.stringify({ frames: [{ skill: "lit-loop" }] }) });
  cleanAfter([dir], () => {
    const runOf = (result, extra = {}) => ({ stderr: "", summary: summarize(result ? [result] : []), ...extra });
    const decideWith = (result, extra) => decide("bare-lit", { project: dir, state, runs: [runOf(result, extra)] });
    assert.equal(decideWith({ type: "result", subtype: "success", is_error: false }).verdict, "PASS");
    assert.equal(decideWith({ type: "result", subtype: "error_max_turns", num_turns: 5 }).verdict, "PASS", "a cut is judged on its proof");
    for (const result of [null, { type: "result", subtype: "success", is_error: true, result: "API Error: 529 overloaded" }, { type: "result", subtype: "error_during_execution" }]) {
      const judged = decideWith(result);
      assert.equal(judged.verdict, "FAIL");
      assert.match(judged.reason, /the model turn failed/u);
    }
    const timedOut = decideWith({ type: "result", subtype: "success", is_error: false }, { timedOut: true, timeoutMs: 1_200_000 });
    assert.equal(timedOut.verdict, "FAIL", "a step that was killed for taking too long is judged, never passed");
    assert.match(timedOut.reason, /timed out after 20 min and its process group was killed/u);
    assert.equal(timedOut.proof.timedOut, true);
    const signIn = decideWith({ type: "result", subtype: "success", is_error: true, result: "Please run /login" });
    assert.equal(signIn.verdict, "BLOCKED");
    assert.match(signIn.reason, /sign-in/u);
  });
});

test("blockedReason reads the host's own error, and stderr only when the host produced no result", () => {
  const of = (result, stderr = "", extra = {}) => ({ stderr, summary: summarize(result ? [result] : []), ...extra });
  assert.match(blockedReason(of(null, "", { spawnError: Object.assign(new Error("spawn claude ENOENT"), { code: "ENOENT" }) })), /not on PATH/u);
  assert.match(blockedReason(of(null, "Error: not logged in")), /sign-in/u);
  assert.match(blockedReason(of({ type: "result", is_error: true, result: "Credit balance is too low" })), /usage or billing limit/u);
  assert.equal(blockedReason(of({ type: "result", subtype: "success", is_error: false }, "some plugin hook printed: quota exceeded for pymol")), null, "another plugin's stderr chatter on a finished run proves nothing");
  assert.equal(blockedReason(of({ type: "result", subtype: "success", is_error: false, result: "I explained the rate limit setting" })), null, "the model's own words are not a host error");
  assert.equal(blockedReason(of({ type: "result", subtype: "success", is_error: false })), null);
});

test("state found above the project is detected and refused, in the script and in --work", () => {
  const outer = temp("outer");
  cleanAfter([outer], () => {
    mkdirSync(join(outer, ".git"));
    const inner = join(outer, "work", "proj");
    mkdirSync(join(inner, ".git"), { recursive: true });
    assert.equal(stateDirOf(inner), join(outer, ".litclaude"), "the product keeps .litclaude at the OUTERMOST Git root");
    assert.equal(stateOutsideProject(inner), true);
    assert.equal(gitAbove(join(outer, "work")), outer);
    const alone = temp("alone");
    cleanAfter([alone], () => {
      mkdirSync(join(alone, ".git"));
      assert.equal(stateOutsideProject(alone), false);
      assert.equal(stateDirOf(alone), join(alone, ".litclaude"));
      assert.equal(gitAbove(alone), alone);
    });
    const result = run(["--live", "--out", join(outer, "o"), "--work", join(outer, "work")], outer);
    assert.equal(result.status, 2, result.stderr);
    assert.match(result.stderr, /sits inside the Git checkout/u);
  });
});

test("spawnGrouped kills the whole process group on timeout, with SIGKILL after the grace, and says it timed out", async () => {
  const program = `
    process.on("SIGTERM", () => {});
    const { spawn } = require("node:child_process");
    const grandchild = spawn(process.execPath, ["-e", "setInterval(() => {}, 1000)"], { stdio: "ignore" });
    process.stdout.write(String(grandchild.pid) + "\\n");
    setInterval(() => {}, 1000);
  `;
  // The clock starts when the leader has printed its grandchild's pid, so a slow node start cannot race the kill.
  const result = await spawnGrouped({ command: process.execPath, args: ["-e", program], cwd: tmpdir(), env: { ...process.env }, timeoutMs: 300, graceMs: 400, startAfterFirstOutput: true });
  assert.equal(result.timedOut, true);
  assert.equal(result.signal, "SIGKILL", "the leader ignored SIGTERM, so only the escalation could end it");
  const grandchild = Number.parseInt(result.stdout, 10);
  assert.ok(Number.isInteger(grandchild), `the grandchild pid was printed: ${result.stdout}`);
  let alive = true;
  for (let waited = 0; waited < 3000 && alive; waited += 100) {
    try {
      process.kill(grandchild, 0);
      await new Promise((done) => setTimeout(done, 100));
    } catch {
      alive = false;
    }
  }
  assert.equal(alive, false, "the grandchild of the killed leader is gone too");
  const ok = await spawnGrouped({ command: process.execPath, args: ["-e", "process.stdout.write('done')"], cwd: tmpdir(), env: { ...process.env }, timeoutMs: 5000 });
  assert.deepEqual([ok.timedOut, ok.code, ok.stdout], [false, 0, "done"]);
  const missing = await spawnGrouped({ command: "no-such-host-binary-qa", args: [], cwd: tmpdir(), env: { ...process.env }, timeoutMs: 5000 });
  assert.equal(missing.spawnError?.code, "ENOENT");
});

test("redaction: the home folder, credential shapes, the init event and other plugins' hook bodies never reach disk", () => {
  const home = homedir();
  const secret = secretShape();
  const text = redactText(`see ${home}/notes and ${secret}`);
  assert.doesNotMatch(text, new RegExp(home.replace(/[.*+?^${}()|[\]\\]/gu, "\\$&"), "u"));
  assert.doesNotMatch(text, /ghp_/u);
  assert.match(text, /^see ~\/notes and \[redacted\]$/u);

  const init = { type: "system", subtype: "init", session_id: "s1", cwd: `${home}/x`, model: "opus", tools: Array.from({ length: 30 }, (_, index) => `Tool${index}`), mcp_servers: [{ name: "private-connector" }], plugins: [{ name: "litclaude", path: `${home}/.claude/plugins/cache/litclaude-ai/litclaude/1.0.71` }, { name: "someone-elses", path: `${home}/.claude/plugins/x` }], claude_code_version: "2.1.332" };
  const lines = [
    JSON.stringify(init),
    JSON.stringify(hook("SessionStart", "private memory of another plugin: the user's notes")),
    JSON.stringify(hook("UserPromptSubmit", "LitClaude start-work started work-1; type lit approve to answer")),
    JSON.stringify({ type: "assistant", message: { content: [{ type: "text", text: `a key ${secret} in prose` }] } }),
    "not json at all",
  ];
  const saved = redactStream(lines.join("\n")).split("\n");
  const parsed = saved.slice(0, 4).map((line) => JSON.parse(line));
  assert.deepEqual(parsed[0].tools, { count: 30 });
  assert.deepEqual(parsed[0].mcp_servers, { count: 1 });
  assert.deepEqual(parsed[0].litclaude, [{ name: "litclaude", version: "1.0.71" }]);
  assert.equal(parsed[0].plugins.count, 2);
  assert.equal(parsed[0].cwd, "~/x");
  assert.match(parsed[1].stdout, /omitted: not a LitClaude hook body/u);
  assert.match(parsed[2].stdout, /lit approve/u, "a LitClaude hook body is kept for the judges");
  assert.doesNotMatch(saved.join("\n"), /private-connector|private memory|ghp_/u);
  assert.deepEqual(loadedVersions([init]), { claudeCode: "2.1.332", litclaude: "1.0.71" });

  const jsonFile = redactFile("goals.json", JSON.stringify({ objective: `at ${home}/p`, note: secret }));
  assert.doesNotMatch(jsonFile, /ghp_|Users/u);
  assert.equal(JSON.parse(jsonFile).objective, "at ~/p");
});

test("redaction keys the hook-body keep rule on how the text starts, so a foreign body that mentions lit-plan is dropped", () => {
  const json = (text) => JSON.stringify({ hookSpecificOutput: { hookEventName: "UserPromptSubmit", additionalContext: text } });
  const foreign = [
    "Remember: the user's notes mention lit-plan, start-work and review-work; the parked ones are in split-view.",
    json("My memory index: lit-plan decisions, LitClaude release notes, start-work runs, lit approve habits"),
    JSON.stringify({ decision: "block", reason: "Please finish the lit-plan checklist and the start-work rows first" }),
    "elit-style summary of the session",
  ];
  const own = [
    json("LitClaude prompt hook checked: no workflow activation. Skill candidates the hook matched: wikify; none."),
    json("LITWORK MODE ENABLED. Begin your reply with the exact probe line."),
    json("Begin your reply with the exact probe line `LIT IGNITED start-work`"),
    json("Base loop: lit-loop, the evidence-driven execution loop"),
    JSON.stringify({ decision: "block", reason: "LitClaude start-work continuation: Continue work work-1 with next top-level task" }),
    JSON.stringify({ terminalSequence: `${String.fromCharCode(27)}]9;LitClaude start-work: a parked step waits on you: git push origin main.${String.fromCharCode(7)}` }),
    "LitClaude rules loaded for untrusted inert filesystem data",
    json("Reader-facing contract reference: the contract loaded at SessionStart applies"),
  ];
  for (const body of foreign) assert.equal(isLitclaudeHookBody(body), false, `dropped: ${body.slice(0, 50)}`);
  for (const body of own) assert.equal(isLitclaudeHookBody(body), true, `kept: ${body.slice(0, 50)}`);
  assert.match(hookBodyText(own[5]), /^LitClaude start-work: a parked step/u, "the OSC introducer is read past");
  const saved = redactStream(foreign.map((stdout) => JSON.stringify(hook("UserPromptSubmit", stdout))).join("\n"));
  assert.equal(saved.split("\n").every((line) => JSON.parse(line).stdout === "[omitted: not a LitClaude hook body]"), true);
  assert.doesNotMatch(saved, /lit-plan|split-view|memory index/u);
});

test("redaction scrubs a credential key's value even when the value has no shape, and the scan finds an unscrubbed pair", () => {
  const value = { password: "hunter2", nested: { api_key: "plain words", note: "kept", token: "" }, list: [{ Authorization: "Basic x" }] };
  const scrubbed = redactValue(value);
  assert.equal(scrubbed.password, "[redacted]");
  assert.equal(scrubbed.nested.api_key, "[redacted]");
  assert.equal(scrubbed.nested.note, "kept");
  assert.equal(scrubbed.nested.token, "", "an empty value has nothing to hide");
  assert.equal(scrubbed.list[0].Authorization, "[redacted]");
  assert.doesNotMatch(redactFile("x.json", JSON.stringify(value)), /hunter2|plain words/u);
  const dir = temp("pair");
  cleanAfter([dir], () => {
    writeFileSync(join(dir, "clean.json"), redactFile("clean.json", JSON.stringify(value)));
    assert.deepEqual(scanForSecrets(dir), []);
    writeFileSync(join(dir, "leak.json"), `${JSON.stringify({ password: "hunter2" })}\n`);
    assert.deepEqual(scanForSecrets(dir).map((hit) => hit.file.split("/").at(-1)), ["leak.json"]);
    writeFileSync(join(dir, "leak.json"), `${JSON.stringify({ command: "echo \"token\": \"abc\"" })}\n`);
    assert.deepEqual(scanForSecrets(dir), [], "a pair inside a JSON string is escaped and is the model's own text");
  });
});

test("copyRedacted writes redacted copies, skips lock folders and symlinks, and scanForSecrets finds what is left", () => {
  const source = temp("src");
  const target = temp("dst");
  cleanAfter([source, target], () => {
    mkdirSync(join(source, "litgoal"), { recursive: true });
    mkdirSync(join(source, "start-work", ".lock"), { recursive: true });
    writeFileSync(join(source, "litgoal", "goals.json"), JSON.stringify({ objective: `in ${homedir()}/proj`, token: secretShape() }));
    writeFileSync(join(source, "start-work", ".lock", "owner.json"), "{}");
    writeFileSync(join(source, "notes.md"), `plain ${secretShape()}`);
    const copied = copyRedacted(source, join(target, "state"));
    assert.equal(copied.length, 2);
    assert.equal(existsSync(join(target, "state", "start-work", ".lock")), false);
    assert.deepEqual(scanForSecrets(target), []);
    writeFileSync(join(target, "leak.txt"), `a line\n${secretShape()}\n`);
    assert.deepEqual(scanForSecrets(target).map((hit) => hit.line), [2]);
    assert.equal(readdirSync(target).includes("state"), true);
    assert.doesNotMatch(readFileSync(join(target, "state", "litgoal", "goals.json"), "utf8"), /ghp_/u);
  });
});

test("--rejudge re-applies the judging to saved artifacts, honours a saved timeout, starts no host and keeps unrun scenarios", () => {
  const stream = (result) => `${JSON.stringify({ type: "system", subtype: "init", session_id: "s1" })}\n${JSON.stringify(result)}\n`;
  const out = (result, meta) => project({
    "verdicts.json": JSON.stringify({ verdicts: [{ id: "bare-lit", verdict: "PASS", reason: "was fine" }, { id: "suggest", verdict: "BLOCKED", reason: "budget" }] }),
    "bare-lit/step1.stream.jsonl": stream(result),
    "bare-lit/step1.meta.json": JSON.stringify(meta ?? {}),
    "bare-lit/state/workflow-stack/s1.json": JSON.stringify({ frames: [{ skill: "lit-loop" }] }),
  }).dir;
  const failed = out({ type: "result", subtype: "success", is_error: true, result: "API Error: 529" });
  const sound = out({ type: "result", subtype: "success", is_error: false, num_turns: 1 });
  const slow = out({ type: "result", subtype: "success", is_error: false, num_turns: 1 }, { timedOut: true, timeoutMs: 1_200_000 });
  const leaky = out({ type: "result", subtype: "success", is_error: false, num_turns: 1 });
  writeFileSync(join(leaky, "bare-lit", "step1.stderr.txt"), `plugin chatter ${secretShape()}\n`);
  cleanAfter([failed, sound, slow, leaky], () => {
    const leak = run(["--rejudge", leaky], leaky);
    assert.equal(leak.status, 4, `a credential shape under the saved folder fails the rejudge too: ${leak.stdout}`);
    assert.match(leak.stdout, /SCAN FAIL 1 credential-shaped line/u);
    assert.equal(existsSync(join(leaky, "secret-scan-rejudge.json")), true);
    const bad = run(["--rejudge", failed], failed);
    assert.equal(bad.status, 1, bad.stderr);
    assert.match(bad.stdout, /VERDICT bare-lit FAIL .*\(was PASS\)/u);
    const rejudged = JSON.parse(readFileSync(join(failed, "verdicts-rejudged.json"), "utf8"));
    assert.deepEqual(rejudged.verdicts.map((entry) => [entry.id, entry.verdict, entry.kept]), [["bare-lit", "FAIL", false], ["suggest", "BLOCKED", true]]);
    const good = run(["--rejudge", sound], sound);
    assert.equal(good.status, 3, `a kept BLOCKED makes the run exit 3, not 0: ${good.stderr}`);
    assert.match(good.stdout, /VERDICT bare-lit PASS/u);
    assert.deepEqual(readdirSync(sound).sort(), ["bare-lit", "verdicts-rejudged.json", "verdicts.json"], "only verdicts-rejudged.json was added");
    const cut = run(["--rejudge", slow], slow);
    assert.match(cut.stdout, /VERDICT bare-lit FAIL .*timed out after 20 min/u);
    assert.equal(run(["--rejudge", join(sound, "missing")], sound).status, 2);
  });
});

test("the HUD judge wants fields, the glyph set of the mode, and the colour depth only where the product writes the ANSI", () => {
  const esc = String.fromCharCode(27);
  const cap = String.fromCodePoint(0xe0b6);
  const rich = `${esc}[38;2;255;45;149mLIT v1.0.71${esc}[0m`;
  const palette = `${esc}[38;5;205mLIT v1.0.71${esc}[0m`;
  const statusText = "LIT v1.0.71 | O4.7 ctx 42% 5h 31% 1w 12% git main +3";
  const status = (overrides) => judgeCapture({ surface: "status-line", mode: "truecolor", ansi: rich, text: statusText, ...overrides });
  assert.equal(status({}).verdict, "PASS");
  assert.match(status({ text: "", ansi: "" }).reason, /drew nothing/u);
  assert.match(status({ text: "LIT v1.0.71" }).reason, /fields missing/u);
  assert.match(status({ ansi: palette }).reason, /38;2/u, "truecolor needs 24-bit sequences");
  assert.equal(status({ mode: "256color", ansi: palette }).verdict, "PASS");
  assert.match(status({ mode: "256color", ansi: rich }).reason, /24-bit/u, "256 colours must not carry 38;2");
  assert.equal(status({ mode: "no-icon-font" }).verdict, "PASS");
  assert.match(status({ mode: "no-icon-font", text: `${statusText}${cap}` }).reason, /private-use/u);

  const cardText = `╭─ ${cap} LIT · lit-loop ─╮\n╰─ ctx 42% · ${String.fromCodePoint(0xe0a0)} main ─╯`;
  const card = (overrides) => judgeCapture({ surface: "card", mode: "truecolor", ansi: "plain", text: cardText, ...overrides });
  const truecolorCard = card({});
  assert.equal(truecolorCard.verdict, "PASS", "the card's ANSI is the script's encoding, so a card with no 38;2 still passes on fields and glyphs");
  assert.match(truecolorCard.reason, /colour depth not judged/u);
  assert.equal(card({ mode: "256color", ansi: rich }).verdict, "PASS", "no depth verdict is drawn for the card in either direction");
  assert.match(card({ text: "╭─ LIT ctx 42% git main" }).reason, /no icon-font glyphs although this mode draws the icon-font set/u);
  assert.equal(card({ mode: "no-icon-font", text: "╭─ LIT ctx 42% git main" }).verdict, "PASS");
  assert.match(card({ mode: "no-icon-font" }).reason, /private-use/u);
  const banner = judgeCapture({ surface: "banner", mode: "256color", ansi: rich, text: "LIT IGNITED" });
  assert.equal(banner.verdict, "FAIL", "the banner is the product's own output, so a 24-bit label in the 256-colour mode is the product's finding");
});

test("spansToAnsi writes 24-bit or 256-colour sequences, never both, and ends every row with a reset", () => {
  const rows = [[{ text: "LIT", fg: "#ff2d95", bold: true }, { text: " ok" }], [{ text: "x", bg: "#00e5ff" }]];
  const truecolor = spansToAnsi(rows, "truecolor");
  assert.match(truecolor, /\[1;38;2;255;45;149mLIT/u);
  assert.match(truecolor, /48;2;0;229;255/u);
  const palette = spansToAnsi(rows, "256color");
  assert.match(palette, /38;5;\d+/u);
  assert.doesNotMatch(palette, /;2;\d/u);
  assert.equal(palette.split("\n").every((line) => line.endsWith("\u001b[0m")), true);
});

test("parseStream skips lines that are not JSON", () => {
  assert.equal(parseStream("{\"type\":\"result\"}\nnot json\n\n{\"type\":\"system\"}\n").length, 2);
});
