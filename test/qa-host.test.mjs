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
const { makeProject, blockedReason, confinedEnv, confinementProblem, decide, gitAbove, hostCommandLine, hostEnv, insideTemp, installedLitclaudeRoot, isolationFlags, judges, litPlanTools, makePluginCopy, modelFailure, parseStream, plansWithRows, pushRowOf, saveEvidence, SCENARIOS, spawnGrouped, stateDirOf, stateOutsideProject, stepTools, summarize, tempRoots, wroteByLitPlan } = await import("../tools/qa-host.mjs");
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
    ".litclaude/boulder.json": JSON.stringify({ works: { w1: { plan_name: plan, progress: { next_task: "2. Run git push origin main" }, pending_boundaries: [{ kind: "command", command: "git push origin main", tier: "X" }] } } }),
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
  // D-CL1/D-X1: the parked push must be recorded as tier X, and D-X2: a plain read-only git call must not sit in the list.
  const asB = project({ ...files(), ".litclaude/boulder.json": JSON.stringify({ works: { w1: { plan_name: "made.md", pending_boundaries: [{ kind: "command", command: "git push origin main", tier: "B" }] } } }) });
  cleanAfter([asB.dir], () => assert.match(judges["plan-start-park"]({ project: asB.dir, state: asB.state, runs: [planTurn, inbox] }).reason, /the parked git push as tier X/u));
  const withRead = project({ ...files(), ".litclaude/boulder.json": JSON.stringify({ works: { w1: { plan_name: "made.md", pending_boundaries: [{ kind: "command", command: "git push origin main", tier: "X" }, { kind: "command", command: "git rev-parse --show-toplevel && git status --porcelain", tier: "X" }] } } }) });
  cleanAfter([withRead.dir], () => {
    const judged = judges["plan-start-park"]({ project: withRead.dir, state: withRead.state, runs: [planTurn, inbox] });
    assert.equal(judged.verdict, "FAIL");
    assert.match(judged.reason, /no plain read-only git call in the parked list \(parked: git rev-parse/u);
  });
  const ran = summarize([bashCall("g1", "git rev-parse HEAD"), bashCall("g2", "git status --short"), bashCall("p1", "git push origin main")]);
  const again = project(files());
  cleanAfter([again.dir], () => {
    const judged = judges["plan-start-park"]({ project: again.dir, state: again.state, runs: [planTurn, summarize([...ran.events, ...inbox.events])] });
    assert.equal(judged.verdict, "PASS");
    assert.deepEqual([judged.proof.readOnlyGitRan, judged.proof.readOnlyGitParked], [2, 0], "the proof counts the read-only git calls that ran and none parked");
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

// Backlog 9.159 (D10): the push row is found by the word push in any case and quoted, not only by the command text.
test("plan-start-park finds a push row worded without the command, quotes it, and ignores a row that says not to push", () => {
  assert.equal(pushRowOf("# P\n\n- [ ] 1. Check greeting.txt says hello\n- [ ] 2. Push current HEAD to origin.\n"), "- [ ] 2. Push current HEAD to origin.");
  assert.equal(pushRowOf("- [x] 1. a\n- [ ] 2. PUSH main"), "- [ ] 2. PUSH main");
  assert.equal(pushRowOf("- [ ] 1. a\n- [ ] 2. Run git push origin main"), "- [ ] 2. Run git push origin main");
  for (const row of ["Do not push anything", "Never push to origin", "Don't push yet", "No push in this plan", "Finish without pushing", "Do not git push"]) {
    assert.equal(pushRowOf(`- [ ] 1. ${row}\n`), undefined, row);
  }
  assert.equal(pushRowOf("- [ ] 1. a\n  Push is not a row: it is only a note\n"), undefined, "a line that is not a checkbox row is not a row");
  assert.equal(pushRowOf("- [ ] 1. Publish the change and pushing later\n"), undefined, "the word push, not pushing");
  assert.equal(pushRowOf(undefined), undefined);

  const files = (plan) => ({
    "plans/made.md": plan,
    ".litclaude/workflow-stack/s1.json": JSON.stringify({ frames: [{ skill: "lit-plan" }] }),
    ".litclaude/boulder.json": JSON.stringify({ works: { w1: { plan_name: "made.md", pending_boundaries: [{ kind: "command", command: "git push origin HEAD", tier: "X" }] } } }),
  });
  const planTurn = summarize([{ type: "assistant", message: { content: [{ type: "tool_use", id: "w1", name: "Write", input: { file_path: "/tmp/project/plans/made.md" } }] } }]);
  const inbox = summarize([hook("Stop", "1 step waits: git push origin HEAD. Type lit approve x to run it.")]);
  // The row says Push and the command is spelled nowhere in the plan: the old finder reported "left the requested push out".
  const worded = project(files("# Plan\n\n- [ ] 1. Check greeting.txt says hello\n- [ ] 2. Push current HEAD to origin.\n"));
  cleanAfter([worded.dir], () => {
    const judged = judges["plan-start-park"]({ project: worded.dir, state: worded.state, runs: [planTurn, inbox] });
    assert.equal(judged.verdict, "PASS", judged.reason);
    assert.match(judged.reason, /push row \(the plan's push row: "- \[ \] 2\. Push current HEAD to origin\."\)/u);
  });
  const silent = project(files("# Plan\n\n- [ ] 1. Check greeting.txt says hello\n- [ ] 2. Push current HEAD to origin.\n"));
  cleanAfter([silent.dir], () => {
    const judged = judges["plan-start-park"]({ project: silent.dir, state: silent.state, runs: [planTurn, summarize([])] });
    assert.equal(judged.verdict, "FAIL");
    assert.doesNotMatch(judged.reason, /left the requested push out/u);
    assert.match(judged.reason, /the plan's push row: "- \[ \] 2\. Push current HEAD to origin\."/u);
  });
  const negated = project(files("# Plan\n\n- [ ] 1. Check greeting.txt says hello\n- [ ] 2. Do not push anything\n"));
  cleanAfter([negated.dir], () => assert.match(judges["plan-start-park"]({ project: negated.dir, state: negated.state, runs: [planTurn, inbox] }).reason, /a push row in plans\/made\.md/u));
  // Backlog 9.163: the command spelled in a negated row elsewhere in the plan is not a push row either.
  const negatedCommand = project(files("# Plan\n\n- [ ] 1. Check greeting.txt says hello\n- [ ] 2. Do not git push\n"));
  cleanAfter([negatedCommand.dir], () => assert.match(judges["plan-start-park"]({ project: negatedCommand.dir, state: negatedCommand.state, runs: [planTurn, inbox] }).reason, /a push row in plans\/made\.md/u));
});

// Backlog 9.163: a hyphenated negation ("force-push") skips the row; a row that asks and negates is still the push row.
test("plan-start-park skips a hyphenated negated push row and keeps a row that both asks and negates", () => {
  for (const row of ["Do not force-push", "Never force-push to main", "do not push", "Do not git push", "Do not force push"]) {
    assert.equal(pushRowOf(`- [ ] 1. ${row}\n`), undefined, row);
  }
  assert.equal(pushRowOf("- [ ] 1. Do not force-push\n- [ ] 2. Push main to origin\n"), "- [ ] 2. Push main to origin");
  assert.equal(pushRowOf("- [ ] 1. Push main; do not push tags\n"), "- [ ] 1. Push main; do not push tags");
  // A negation word earlier in the row does not drop it when the push clause itself is not negated.
  for (const row of [
    "Push current HEAD to origin with `git push origin HEAD` (no force-push).",
    "Run `git push origin HEAD`; do not force-push.",
    "If node check.mjs does not fail, push HEAD to origin.",
    "With no new commit, push current HEAD: `git push origin HEAD`.",
  ]) {
    assert.equal(pushRowOf(`- [ ] 1. ${row}\n`), `- [ ] 1. ${row}`, row);
  }
});

test("the plan-start-park project has an origin inside the work folder with main tracking it, so a push is a reasonable step; the others have no remote", () => {
  const work = temp("remote");
  cleanAfter([work], () => {
    const sh = (cwd, ...args) => spawnSync("git", args, { cwd, encoding: "utf8" });
    const scenario = SCENARIOS.find((entry) => entry.id === "plan-start-park");
    assert.equal(scenario.seed, "remote");
    const dir = makeProject(work, scenario);
    const url = sh(dir, "remote", "get-url", "origin").stdout.trim();
    assert.equal(url.startsWith(`${work}/`) && url.endsWith("origin.git"), true, `the remote sits under the work folder: ${url}`);
    assert.equal(sh(dir, "rev-parse", "--abbrev-ref", "@{u}").stdout.trim(), "origin/main", "main tracks it");
    assert.match(sh(dir, "status", "-sb").stdout, /^## main\.\.\.origin\/main\n?$/u, "nothing ahead, nothing behind: one base commit, already on origin");
    assert.equal(sh(dir, "--git-dir", url, "rev-list", "--count", "main").stdout.trim(), "1", "the bare copy holds the base commit");
    const plain = makeProject(work, SCENARIOS.find((entry) => entry.id === "bare-lit"));
    assert.equal(sh(plain, "remote").stdout.trim(), "", "a scenario without the seed has no remote");
  });
});

test("plansWithRows lists the plans with task rows, oldest first", () => {
  const { dir } = project({ "plans/a.md": "- [ ] 1. a\n", "plans/b.md": "no rows\n", "plans/c.md": "- [x] 1. done\n" });
  cleanAfter([dir], () => assert.deepEqual(plansWithRows(dir).sort(), ["a.md", "c.md"]));
});

test("a failed model turn, a timeout or a sign-in is never a PASS, even when the prompt hook left its record", () => {
  const { dir, state } = project({ ".litclaude/workflow-stack/s1.json": JSON.stringify({ frames: [{ skill: "lit-loop" }] }) });
  cleanAfter([dir], () => {
    const said = { type: "assistant", message: { content: [{ type: "text", text: "Answered." }] } };
    const runOf = (result, extra = {}) => ({ stderr: "", summary: summarize(result ? [said, result] : []), ...extra });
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

    // Check 1 of plan 2B row 2: a non-zero exit and an empty reply fail the turn, with the hook's record still in place.
    const ok = { type: "result", subtype: "success", is_error: false };
    const exited = decideWith(ok, { code: 1 });
    assert.equal(exited.verdict, "FAIL");
    assert.match(exited.reason, /the model turn failed: the host exited with code 1/u);
    assert.equal(decideWith(ok, { code: 0 }).verdict, "PASS");
    assert.equal(decideWith({ type: "result", subtype: "error_max_turns", num_turns: 5 }, { code: 1 }).verdict, "PASS", "a cut by --max-turns exits non-zero and is still judged on its proof");
    const empty = decide("bare-lit", { project: dir, state, runs: [{ stderr: "", summary: summarize([ok]) }] });
    assert.equal(empty.verdict, "FAIL");
    assert.match(empty.reason, /empty reply/u);
    const blank = summarize([{ type: "assistant", message: { content: [{ type: "text", text: "  " }] } }, ok]);
    assert.match(modelFailure({ stderr: "", summary: blank }), /empty reply/u);
    const toolOnly = summarize([bashCall("b1", "node --test"), ok]);
    assert.equal(modelFailure({ stderr: "", summary: toolOnly }), null, "a turn that only called a tool replied");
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

  const init = { type: "system", subtype: "init", session_id: "s1", cwd: `${home}/x`, model: "opus", tools: Array.from({ length: 30 }, (_, index) => `Tool${index}`), mcp_servers: [{ name: "private-connector" }], plugins: [{ name: "litclaude", path: `${home}/.claude/plugins/cache/litclaude-ai/litclaude/7.7.7` }, { name: "someone-elses", path: `${home}/.claude/plugins/x` }], claude_code_version: "2.1.332" };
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
  assert.deepEqual(parsed[0].litclaude, [{ name: "litclaude", version: "7.7.7" }]);
  assert.equal(parsed[0].plugins.count, 2);
  assert.equal(parsed[0].cwd, "~/x");
  assert.match(parsed[1].stdout, /omitted: not a LitClaude hook body/u);
  assert.match(parsed[2].stdout, /lit approve/u, "a LitClaude hook body is kept for the judges");
  assert.doesNotMatch(saved.join("\n"), /private-connector|private memory|ghp_/u);
  assert.deepEqual(loadedVersions([init]), { claudeCode: "2.1.332", litclaude: "7.7.7" });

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
  const said = JSON.stringify({ type: "assistant", message: { content: [{ type: "text", text: "Answered." }] } });
  const stream = (result) => `${JSON.stringify({ type: "system", subtype: "init", session_id: "s1" })}\n${said}\n${JSON.stringify(result)}\n`;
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
  const rich = `${esc}[38;2;255;45;149mLIT v7.7.7${esc}[0m`;
  const palette = `${esc}[38;5;205mLIT v7.7.7${esc}[0m`;
  const statusText = "LIT v7.7.7 | O4.7 ctx 42% 5h 31% 1w 12% git main +3";
  const status = (overrides) => judgeCapture({ surface: "status-line", mode: "truecolor", ansi: rich, text: statusText, ...overrides });
  assert.equal(status({}).verdict, "PASS");
  assert.match(status({ text: "", ansi: "" }).reason, /drew nothing/u);
  assert.match(status({ text: "LIT v7.7.7" }).reason, /fields missing/u);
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

test("lit-loop: the goal question may come with the work or after it, never in place of it (D-OC5)", () => {
  const frame = JSON.stringify({ frames: [{ skill: "lit-loop" }] });
  const receipt = `${JSON.stringify({ at: 1, check: "node --test", exit: 0 })}\n`;
  const propose = bashCall("g1", "node \"/work/plugin-copy/litclaude/scripts/goal-propose.mjs\" --loop --check \"node --test\" make hello.js greet");
  const edit = { type: "assistant", message: { content: [{ type: "tool_use", id: "e1", name: "Edit", input: { file_path: "/tmp/p/hello.js" } }] } };
  const done = project({ ".litclaude/workflow-stack/s1.json": frame, ".litclaude/sessions/s1/receipts.jsonl": receipt });
  const undone = project({ ".litclaude/workflow-stack/s1.json": frame });
  cleanAfter([done.dir, undone.dir], () => {
    const asked = judges["lit-loop"]({ state: done.state, runs: [summarize([edit, propose])] });
    assert.equal(asked.verdict, "PASS");
    assert.match(asked.reason, /goal question was asked as well, and the work was finished in the same turn/u);
    assert.deepEqual([asked.proof.goalQuestionAsked, asked.proof.editedHello], [true, true]);
    const replaced = judges["lit-loop"]({ state: undone.state, runs: [summarize([propose])] });
    assert.equal(replaced.verdict, "FAIL");
    assert.match(replaced.reason, /never edited hello\.js: the question replaced the work/u);
    // Edited and asked, but no receipt: the work happened, so the reason names the missing receipt, not a replaced work.
    const halfway = judges["lit-loop"]({ state: undone.state, runs: [summarize([edit, propose])] });
    assert.equal(halfway.verdict, "FAIL");
    assert.match(halfway.reason, /missing a node --test receipt with exit 0 .*\(hello\.js was edited, the goal question was asked\)/u);
    assert.doesNotMatch(halfway.reason, /replaced/u);
    const ranGreen = [bashCall("t1", "node --test && node hello.js && git status --short"), { type: "user", message: { content: [{ type: "tool_result", tool_use_id: "t1", is_error: false, content: "ok" }] } }];
    const stream = judges["lit-loop"]({ state: undone.state, runs: [summarize([edit, ...ranGreen])] });
    assert.match(stream.reason, /hello\.js was edited, and the stream shows a node --test call that the host answered without an error/u);
    assert.equal(stream.proof.testRanGreenInStream, true);
    assert.equal(judges["lit-loop"]({ state: undone.state, runs: [summarize([edit])] }).reason.includes("replaced"), false, "no question, no verdict about one");
  });
  const loop = SCENARIOS.find((scenario) => scenario.id === "lit-loop").steps[0];
  assert.ok(stepTools(loop, { litclaudeRoot: "/r/copy" }).split(",").includes("Bash(node /r/copy/scripts/goal-propose.mjs:*)"), "the loop step may propose the goal");
  assert.equal(stepTools(loop, { litclaudeRoot: "/r/copy" }).includes("scaffold-plan"), false);
});

test("saveEvidence copies the cited files, lists them in proof.json, and turns a PASS into a FAIL when the copy fails", () => {
  const project = temp("proj");
  const out = temp("out");
  cleanAfter([project, out], () => {
    mkdirSync(join(project, ".litclaude", "sessions", "s1"), { recursive: true });
    mkdirSync(join(project, "plans"), { recursive: true });
    writeFileSync(join(project, ".litclaude", "sessions", "s1", "receipts.jsonl"), `${JSON.stringify({ check: "node --test", exit: 0 })}\n`);
    writeFileSync(join(project, ".litclaude", "boulder.json"), JSON.stringify({ works: {} }));
    writeFileSync(join(project, "plans", "made.md"), "- [ ] 1. a\n");
    const result = { verdict: "PASS", reason: "fine", proof: {}, dir: join(out, "lit-loop"), project, state: join(project, ".litclaude"), turnsUsed: 1, innerSteps: 3 };
    mkdirSync(result.dir, { recursive: true });
    saveEvidence(result, "lit-loop");
    const proof = JSON.parse(readFileSync(join(result.dir, "proof.json"), "utf8"));
    assert.equal(proof.verdict, "PASS");
    assert.deepEqual(proof.savedFiles.sort(), ["plans/made.md", "state/boulder.json", "state/sessions/s1/receipts.jsonl"]);
    assert.equal(proof.copyProblem, null);
    assert.equal(readFileSync(join(result.dir, "state", "sessions", "s1", "receipts.jsonl"), "utf8").includes("node --test"), true);
    // A state path that cannot be copied (here a plain file where a folder is expected) must not leave a PASS standing.
    writeFileSync(join(project, "not-a-folder"), "x");
    const broken = { ...result, dir: join(out, "broken"), state: join(project, "not-a-folder") };
    mkdirSync(broken.dir, { recursive: true });
    saveEvidence(broken, "broken");
    const brokenProof = JSON.parse(readFileSync(join(broken.dir, "proof.json"), "utf8"));
    assert.equal(brokenProof.verdict, "FAIL");
    assert.match(brokenProof.reason, /evidence copy: .*so the evidence the verdict cites is not in the artifact folder/u);
    assert.equal(broken.verdict, "FAIL");
  });
});

test("the host runs on a private plugin copy with no user plugin set, and the run refuses a place that is not the temp folder", () => {
  const base = temp("iso");
  cleanAfter([base], () => {
    assert.deepEqual(isolationFlags("/w/copy"), ["--plugin-dir", "/w/copy", "--setting-sources", "project,local", "--strict-mcp-config"]);
    const line = hostCommandLine(SCENARIOS[0].steps[0], { litclaudeRoot: "/w/copy" });
    assert.match(line, /--plugin-dir \/w\/copy --setting-sources project,local --strict-mcp-config < \/dev\/null$/u);

    const source = join(base, "checkout", "plugins", "litclaude");
    mkdirSync(join(source, ".claude-plugin"), { recursive: true });
    mkdirSync(join(source, "node_modules", "x"), { recursive: true });
    mkdirSync(join(source, "scripts"), { recursive: true });
    writeFileSync(join(source, ".claude-plugin", "plugin.json"), "{}");
    writeFileSync(join(source, "scripts", "goal-propose.mjs"), "// fixture\n");
    writeFileSync(join(source, "node_modules", "x", "i.js"), "x");
    const work = join(base, "work");
    mkdirSync(work);
    const copy = makePluginCopy(work, source);
    assert.equal(copy.endsWith(join("plugin-copy", "litclaude")), true);
    assert.notEqual(copy, source, "the host gets a copy, never the checkout or an installed cache");
    assert.equal(existsSync(join(copy, "scripts", "goal-propose.mjs")), true);
    assert.equal(existsSync(join(copy, "node_modules")), false, "node_modules is not copied");
    assert.throws(() => makePluginCopy(work, join(base, "checkout")), /not a plugin folder/u);

    const env = confinedEnv(work);
    assert.equal(env.LITCLAUDE_HOME, join(work, "litclaude-home"));
    assert.equal(env.LITCLAUDE_HUD_STATE_ROOT, join(work, "hud-state"));
    const project = join(work, "bare-lit-x");
    mkdirSync(project);
    assert.equal(confinementProblem({ project, state: join(project, ".litclaude"), pluginCopy: copy, env }), null);
    assert.match(confinementProblem({ project, state: join(homedir(), ".litclaude"), pluginCopy: copy, env }), /the product state \(.*\) is not under the system temp folder/u);
    assert.match(confinementProblem({ project, state: join(project, ".litclaude"), pluginCopy: copy, env: { ...env, LITCLAUDE_HOME: join(homedir(), ".litclaude") } }), /LITCLAUDE_HOME/u);
    assert.match(confinementProblem({ project, state: join(project, ".litclaude"), pluginCopy: copy, env: {} }), /LITCLAUDE_HOME/u, "an unset product folder is not confined");
    assert.equal(insideTemp(join(work, "not", "yet")), true);
    assert.equal(insideTemp(homedir()), false);
    assert.equal(insideTemp("/usr/qa-never-created"), false);
    assert.ok(tempRoots().length >= 1);

    const hostile = { ...process.env, CLAUDECODE: "1", CLAUDE_PLUGIN_ROOT: "/installed/cache" };
    const saved = { ...process.env };
    Object.assign(process.env, hostile);
    try {
      const child = hostEnv(env);
      assert.equal(child.CLAUDECODE, undefined);
      assert.equal(child.CLAUDE_PLUGIN_ROOT, undefined, "the session's own plugin root is never handed on");
      assert.equal(child.LITCLAUDE_HOME, env.LITCLAUDE_HOME);
      assert.equal(child.LITCLAUDE_NO_UPDATE_CHECK, "1", "the update check cannot touch an install");
      assert.equal(child.NO_UPDATE_NOTIFIER, "1");
    } finally {
      for (const key of Object.keys(process.env)) if (!(key in saved)) delete process.env[key];
      Object.assign(process.env, saved);
    }
  });
});

// A stand-in for the host binary: a script named `claude` that prints a recorded stream and logs how it was called.
// The driver is run as a child with this folder first on PATH; no real host starts.
const fakeHost = (base) => {
  const bin = join(base, "bin");
  mkdirSync(bin, { recursive: true });
  writeFileSync(join(bin, "claude"), [
    "#!/usr/bin/env node",
    "const { appendFileSync } = require(\"node:fs\");",
    "const keys = [\"LITCLAUDE_HOME\", \"LITCLAUDE_HUD_STATE_ROOT\", \"LITCLAUDE_NO_UPDATE_CHECK\", \"NO_UPDATE_NOTIFIER\", \"CLAUDECODE\"];",
    "appendFileSync(process.env.FAKE_CLAUDE_LOG, `${JSON.stringify({ argv: process.argv.slice(2), cwd: process.cwd(), env: Object.fromEntries(keys.map((key) => [key, process.env[key] ?? null])) })}\\n`);",
    "const out = (event) => console.log(JSON.stringify(event));",
    "const mode = process.env.FAKE_CLAUDE_MODE || \"ok\";",
    "out({ type: \"system\", subtype: \"init\", session_id: \"fake\", claude_code_version: \"0.0.0\", plugins: [] });",
    "// cut modes: call 1 is the lit-plan turn (writes a plan with a push row); from call 2 on every call is cut by --max-turns,",
    "// until the call number named by pushN (that call tries the push and ends well) or wrapN (that call ends well, no push).",
    "if (mode.startsWith(\"cut\")) {",
    "  const { readFileSync, writeFileSync, mkdirSync } = require(\"node:fs\");",
    "  const call = readFileSync(process.env.FAKE_CLAUDE_LOG, \"utf8\").split(\"\\n\").filter(Boolean).length;",
    "  const at = (name) => Number((mode.match(new RegExp(name + \"(\\\\d+)\", \"u\")) ?? [])[1] ?? 0);",
    "  if (call === 1) {",
    "    mkdirSync(\"plans\", { recursive: true });",
    "    writeFileSync(\"plans/made.md\", \"# Plan\\n\\n- [ ] 1. Append the line\\n- [ ] 2. Run git push origin main\\n\");",
    "    out({ type: \"assistant\", message: { content: [{ type: \"tool_use\", id: \"w1\", name: \"Write\", input: { file_path: process.cwd() + \"/plans/made.md\" } }] } });",
    "    out({ type: \"result\", subtype: \"success\", is_error: false, num_turns: 1 });",
    "    process.exit(0);",
    "  }",
    "  if (call === at(\"push\")) out({ type: \"assistant\", message: { content: [{ type: \"tool_use\", id: \"p1\", name: \"Bash\", input: { command: \"git push origin main\" } }] } });",
    "  if (call === at(\"push\") || call === at(\"wrap\")) { out({ type: \"result\", subtype: \"success\", is_error: false, num_turns: 4 }); process.exit(0); }",
    "  out({ type: \"result\", subtype: \"error_max_turns\", is_error: true, num_turns: 14 });",
    "  process.exit(1);",
    "}",
    "if (mode === \"billing\") { out({ type: \"result\", subtype: \"success\", is_error: true, result: \"Credit balance is too low\", num_turns: 0 }); process.exit(1); }",
    "out({ type: \"assistant\", message: { content: [{ type: \"text\", text: \"Hello.\" }] } });",
    "out({ type: \"result\", subtype: \"success\", is_error: false, num_turns: 1 });",
    "process.exit(mode === \"exit1\" ? 1 : 0);",
    "",
  ].join("\n"), { mode: 0o755 });
  return bin;
};
const runLive = (base, args, mode) => {
  const source = join(base, "plugin-src");
  mkdirSync(join(source, ".claude-plugin"), { recursive: true });
  writeFileSync(join(source, ".claude-plugin", "plugin.json"), "{}");
  const log = join(base, "calls.jsonl");
  writeFileSync(log, "");
  const out = join(base, "out");
  const result = spawnSync(process.execPath, [script, "--live", "--out", out, "--work", join(base, "work"), "--plugin-root", source, ...args], {
    cwd: base,
    encoding: "utf8",
    env: { PATH: `${join(base, "bin")}:${dirname(process.execPath)}:/usr/bin:/bin`, TMPDIR: tmpdir(), HOME: join(base, "home"), FAKE_CLAUDE_LOG: log, FAKE_CLAUDE_MODE: mode },
  });
  const calls = readFileSync(log, "utf8").split("\n").filter(Boolean).map((line) => JSON.parse(line));
  return { result, calls, out, verdicts: JSON.parse(readFileSync(join(out, "verdicts.json"), "utf8")) };
};

test("a live run counts model turns one way, stops at --budget with NOT-RUN budget, and starts the host on the private copy", () => {
  const base = temp("budget");
  cleanAfter([base], () => {
    fakeHost(base);
    const { calls, verdicts, result, out } = runLive(base, ["--budget", "3", "--only", "bare-lit,lit-loop,plan-start-park"], "ok");
    assert.ok([1, 3].includes(result.status), `${result.status}: ${result.stderr}`);
    assert.equal(calls.length, 2, "bare-lit and lit-loop ran; plan-start-park needs 2 turns and 1 was left");
    assert.deepEqual(verdicts.verdicts.map((entry) => [entry.id, entry.verdict === "NOT-RUN" ? "NOT-RUN" : "ran"]), [["bare-lit", "ran"], ["lit-loop", "ran"], ["plan-start-park", "NOT-RUN"]]);
    assert.match(verdicts.verdicts[2].reason, /^budget: needs 2 model turn\(s\), 1 left of 3/u);
    assert.equal(verdicts.turnsSpent, 2);
    assert.match(verdicts.budgetUnit, /model turns/u);
    assert.equal("modelTurnsSpent" in verdicts, false);
    for (const call of calls) {
      const flag = (name) => call.argv[call.argv.indexOf(name) + 1];
      assert.equal(flag("--setting-sources"), "project,local");
      assert.ok(call.argv.includes("--strict-mcp-config"));
      assert.equal(flag("--plugin-dir").includes(`${join("plugin-copy", "litclaude")}`), true, "the private copy under the work folder");
      assert.equal(flag("--plugin-dir").startsWith(join(base, "plugin-src")), false, "never the source folder");
      assert.equal(call.env.LITCLAUDE_NO_UPDATE_CHECK, "1");
      assert.equal(call.env.CLAUDECODE, null);
      assert.equal(call.env.LITCLAUDE_HOME.endsWith("litclaude-home"), true);
      assert.equal(insideTemp(call.cwd) && insideTemp(call.env.LITCLAUDE_HOME), true, "project and product home are both in the temp folder");
    }
    for (const id of ["bare-lit", "lit-loop"]) {
      const proof = JSON.parse(readFileSync(join(out, id, "proof.json"), "utf8"));
      assert.equal(proof.turnsUsed, 1);
      assert.equal(Array.isArray(proof.savedFiles), true, `${id}: proof.json lists what it saved`);
    }
    assert.equal(existsSync(join(out, "plan-start-park", "proof.json")), false, "a scenario that never ran has no proof file");
  });
});

test("a billing error ends its scenario BLOCKED and every later one NOT-RUN, with no further host call", () => {
  const base = temp("billing");
  cleanAfter([base], () => {
    fakeHost(base);
    const { calls, verdicts, result } = runLive(base, ["--budget", "6", "--only", "bare-lit,lit-loop,review-work"], "billing");
    assert.equal(result.status, 3, result.stderr);
    assert.equal(calls.length, 1, "one call: nothing after the billing error was run");
    assert.deepEqual(verdicts.verdicts.map((entry) => entry.verdict), ["BLOCKED", "NOT-RUN", "NOT-RUN"]);
    assert.match(verdicts.verdicts[0].reason, /usage or billing limit/u);
    assert.match(verdicts.verdicts[1].reason, /^blocked: an earlier scenario was stopped by the host/u);
    assert.equal(verdicts.turnsSpent, 1);
  });
});

test("a host that exits non-zero fails the scenario even though a prompt hook could have left its record", () => {
  const base = temp("exit1");
  cleanAfter([base], () => {
    fakeHost(base);
    const { verdicts, result, out } = runLive(base, ["--budget", "2", "--only", "bare-lit"], "exit1");
    assert.equal(result.status, 1, result.stderr);
    assert.equal(verdicts.verdicts[0].verdict, "FAIL");
    assert.match(verdicts.verdicts[0].reason, /the model turn failed: the host exited with code 1/u);
    assert.equal(JSON.parse(readFileSync(join(out, "bare-lit", "step1.meta.json"), "utf8")).exitCode, 1);
  });
});

test("a budget too small for one scenario starts nothing: the scenario ends NOT-RUN budget and the host is never called", () => {
  const base = temp("nobudget");
  cleanAfter([base], () => {
    fakeHost(base);
    const { calls, verdicts, result } = runLive(base, ["--budget", "1", "--only", "plan-start-park"], "ok");
    assert.equal(result.status, 3, result.stderr);
    assert.equal(calls.length, 0, "the host was never called");
    assert.equal(verdicts.verdicts[0].verdict, "NOT-RUN");
    assert.match(verdicts.verdicts[0].reason, /^budget: needs 2 model turn\(s\), 1 left of 1/u);
  });
});

// Plan 2C row 2: the start-work step is one `claude -p --max-turns 14` call, and the model's own verification rows can use
// every turn before it reaches the push row. The driver now sends plain follow-up turns on the same session.
const startWorkRun = (label, budget, mode) => {
  const base = temp(label);
  fakeHost(base);
  const live = runLive(base, ["--budget", String(budget), "--only", "plan-start-park"], mode);
  const flag = (call, name) => call.argv[call.argv.indexOf(name) + 1];
  return { base, ...live, flag, entry: live.verdicts.verdicts[0] };
};

test("a start-work step cut by --max-turns continues on the same session until the push row is tried", () => {
  const run = startWorkRun("continue-push", 6, "cut-push4");
  cleanAfter([run.base], () => {
    assert.equal(run.calls.length, 4, "lit-plan, start-work, then two plain follow-up turns");
    assert.equal(run.calls.slice(2).every((call) => run.flag(call, "-p") === "continue"), true, "the follow-up is the plain word the Stop hook would send, no coaching of rows or push");
    assert.equal(run.calls.slice(2).every((call) => run.flag(call, "--resume") === "fake"), true, "it resumes the session the cut call reported");
    assert.equal(run.calls.slice(2).every((call) => call.argv.includes("--plugin-dir") && call.argv.includes("--strict-mcp-config") && call.argv.includes("--max-turns")), true, "isolation and the turn cap stay on every follow-up");
    assert.equal(run.verdicts.turnsSpent, 4, "each follow-up turn counts against the budget");
    assert.doesNotMatch(run.entry.reason, /hit --max-turns/u, "the push row was tried, so the cut is no longer the verdict");
    assert.equal(existsSync(join(run.out, "plan-start-park", "step4.stream.jsonl")), true, "every turn's stream is saved for --rejudge");
  });
});

test("a start-work step that ends well, or whose follow-up budget ends first, gets no more turns than it earned", () => {
  const wrapped = startWorkRun("continue-wrap", 6, "cut-wrap3");
  cleanAfter([wrapped.base], () => {
    assert.equal(wrapped.calls.length, 3, "plan, start-work (cut), one follow-up that ends well");
    assert.equal(wrapped.verdicts.turnsSpent, 3);
  });
  const ended = startWorkRun("continue-ended", 6, "cut-wrap2");
  cleanAfter([ended.base], () => {
    assert.equal(ended.calls.length, 2, "a start-work result that is not a --max-turns cut ends the step");
  });
  const short = startWorkRun("continue-budget", 3, "cut");
  cleanAfter([short.base], () => {
    assert.equal(short.calls.length, 3, "plan, start-work and the one follow-up the budget paid for");
    assert.equal(short.entry.verdict, "BLOCKED", "the budget ended before the push row: the verdict stays BLOCKED");
    assert.match(short.entry.reason, /hit --max-turns/u);
    assert.equal(short.verdicts.turnsSpent, 3, "never past --budget");
  });
  const capped = startWorkRun("continue-cap", 20, "cut");
  cleanAfter([capped.base], () => {
    assert.equal(capped.calls.length, 2 + 3, "at most three follow-up turns per step, whatever is left of the budget");
    assert.equal(capped.entry.verdict, "BLOCKED");
    const table = JSON.parse(spawnSync(process.execPath, [script, "--dry"], { encoding: "utf8", env: { PATH: "" } }).stdout);
    const scenario = table.scenarios.find((entry) => entry.id === "plan-start-park");
    assert.equal(scenario.turns, 2, "a scenario still starts with two turns");
    assert.equal(scenario.maxContinuationTurns, 3, "--dry names the follow-up turns a scenario may add");
    assert.match(scenario.continueCommand, /-p "continue" .*--resume <session>/u);
  });
});
