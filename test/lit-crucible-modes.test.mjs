// lit-crucible's three jobs: the packet before a plan, a premortem of a plan, a check of a run under way.
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, realpathSync, rmSync, symlinkSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { after, before, describe, it } from "node:test";
import { fileURLToPath } from "node:url";

import { crucibleMode, pointsAtPlan } from "../plugins/litclaude/lib/crucible-mode.mjs";
import { buildPlanSkeleton } from "../scripts/scaffold-plan.mjs";
import { stripAnsi } from "../scripts/strip-ansi.mjs";

const root = fileURLToPath(new URL("..", import.meta.url));
const hookPath = join(root, "plugins", "litclaude", "bin", "litclaude-hook.js");
const skill = (path) => readFileSync(join(root, "plugins", "litclaude", "skills", path), "utf8");

let temp;
let env;
let counter = 0;

before(() => {
  temp = realpathSync(mkdtempSync(join(tmpdir(), "litclaude-crucible-")));
  env = {
    PATH: process.env.PATH,
    HOME: join(temp, "home"),
    LITCLAUDE_HOME: join(temp, "lit-home"),
    CLAUDE_CONFIG_DIR: join(temp, "claude-config"),
    LITCLAUDE_HUD_STATE_ROOT: join(temp, "hud-state"),
    LITCLAUDE_NO_UPDATE_CHECK: "1",
    LITCLAUDE_NO_AUTO_UPDATE: "1",
    NO_COLOR: "1",
  };
  mkdirSync(env.HOME, { recursive: true });
});

after(() => rmSync(temp, { recursive: true, force: true }));

const project = (plans = {}) => {
  const cwd = join(temp, `proj-${counter++}`);
  mkdirSync(join(cwd, "plans"), { recursive: true });
  writeFileSync(join(cwd, "package.json"), "{}\n");
  for (const [name, ticked] of Object.entries(plans)) {
    const text = buildPlanSkeleton(name, "clear").replaceAll(/<fill[^>]*>/gu, "done").replace("- [ ] 1. <title>", `- [${ticked ? "x" : " "}] 1. first task`);
    writeFileSync(join(cwd, "plans", `${name}.md`), text);
  }
  return cwd;
};

const hook = (event, cwd, input) => {
  const result = spawnSync(process.execPath, [hookPath, event], { cwd, encoding: "utf8", env, input: JSON.stringify({ cwd, session_id: "s1", ...input }) });
  assert.equal(result.status, 0, result.stderr);
  return result.stdout.trim() === "" ? {} : JSON.parse(result.stdout);
};
let prompts = 0;
const type = (cwd, prompt) => {
  const out = hook("user-prompt-submit", cwd, { hook_event_name: "UserPromptSubmit", prompt, prompt_id: `p${prompts++}` });
  return { context: out.hookSpecificOutput?.additionalContext ?? "", message: stripAnsi(out.systemMessage ?? "") };
};
const stop = (cwd) => hook("stop", cwd, { hook_event_name: "Stop", prompt_id: `p${prompts++}`, stop_hook_active: false });
const modeOf = (context) => /Crucible mode: ([^.]*\.[^)]*\)\.|[^.]+\.)/u.exec(context)?.[0] ?? null;

describe("lit-crucible modes", () => {
  it("keeps today's pre-planning turn when there is no plan", () => {
    const cwd = project();
    const { context, message } = type(cwd, "lit crucible");
    assert.equal(modeOf(context), null);
    assert.match(message, /LIT IGNITED · lit-plan/u);
    assert.equal(stop(cwd).decision, "block", "the packet turn keeps the plan gate");
  });

  it("gives a brief of its own the packet, even when an open plan is there", () => {
    for (const prompt of ["lit crucible a new billing export for the admin page", "lit stress-test this plan: move sessions to redis", "lit crucible 결제 내보내기 기능 새로 만들기"]) {
      assert.equal(modeOf(type(project({ old: false }), prompt).context), null, prompt);
    }
  });

  it("runs a premortem on the only open plan when no row is ticked, and the Stop gate lets it end", () => {
    for (const prompt of ["lit crucible", "lit-crucible", "$lit-crucible", "lit crucible the plan", "lit crucible 이 계획 점검해줘", "lit 압박 테스트"]) {
      const cwd = project({ demo: false });
      const { context, message } = type(cwd, prompt);
      assert.match(context, /Crucible mode: plan premortem \(plans\/demo\.md, 0 ticked and \d+ open task row\(s\)\)\./u, prompt);
      assert.doesNotMatch(context, /Persistence is mandatory|lit-plan discipline/u, prompt);
      assert.match(context, /Skill\(litclaude:lit-crucible\)/u, prompt);
      assert.match(message, /LIT IGNITED · lit-crucible/u, prompt);
      assert.notEqual(stop(cwd).decision, "block", prompt);
    }
  });

  it("takes a question or a check about the plan or the run as pointing at it", () => {
    for (const prompt of ["문제없어?", "진행 상황이 어때요?", "이 계획 괜찮을까요?", "check the plan for risks", "is this plan any good?", "how is the run going?", "review the plan", "is it ok to continue?", "이 계획 괜찮아?", "진행 상황 점검해줘", "현재 계획 검토해줘", "이 계획 문제점 있는지 봐줘", "이대로 시작해도 돼?"]) {
      assert.equal(pointsAtPlan(`lit crucible ${prompt}`), true, prompt);
    }
    for (const prompt of ["상태관리 위험 점검", "문제은행 리스크 검토해줘", "도서 리뷰 문제점 찾아줘", "a theme", "plan a wedding", "a daily check-in feature for the mobile app", "premortem for a new billing export", "this release", "should we split billing", "mid-run retries for the importer", "결제 내보내기 기능 새로 만들기", "hotel check-in flow redesign", "review workflow for new hires", "a risk dashboard"]) {
      assert.equal(pointsAtPlan(`lit crucible ${prompt}`), false, prompt);
    }
  });

  it("says a named plan is missing however it is written, and finds one behind a label", () => {
    for (const prompt of ["`plans/no.md`", "`plans/no.md`를 점검해줘", "\"plans/no.md\"", "'plans/no.md'", "<plans/no.md>", "**plans/no.md**", "check plans/no.md for risks", "premortem of plans/no.md"]) {
      assert.match(type(project({ demo: false }), `lit crucible ${prompt}`).context, /Crucible mode: undecided\. .*plans\/no\.md.* is not a plan/u, prompt);
    }
    assert.match(type(project({ demo: false }), "lit crucible plan:plans/demo.md").context, /plan premortem \(plans\/demo\.md/u);
  });

  it("drops the hold of an unfinished lit-plan turn when it judges", () => {
    for (const prompt of ["lit crucible plans/alpha.md", "lit crucible", "lit crucible plans/zz.md"]) {
      const cwd = project({ alpha: false, beta: false });
      type(cwd, "lit plan a search page");
      type(cwd, prompt);
      assert.notEqual(stop(cwd).decision, "block", prompt);
    }
  });

  it("reads a long prompt without spaces quickly", () => {
    const started = performance.now();
    pointsAtPlan(`lit crucible ${"QUJD".repeat(50_000)}`);
    crucibleMode({ prompt: `lit crucible ${"QUJD".repeat(50_000)}`, cwd: temp, openPlans: () => [] });
    assert.ok(performance.now() - started < 500);
  });

  it("finds a short hand-written plan, as start-work does", () => {
    const cwd = project();
    writeFileSync(join(cwd, "plans", "short.md"), "# Short\n\n- [ ] 1. First\n- [ ] 2. Second\n");
    assert.match(type(cwd, "lit crucible").context, /plan premortem \(plans\/short\.md, 0 ticked and 2 open/u);
    assert.notEqual(stop(cwd).decision, "block");
    writeFileSync(join(cwd, "plans", "short.md"), "# Short\n\n- [x] 1. First\n- [x] 2. Second\n");
    assert.equal(modeOf(type(cwd, "lit crucible").context), null, "a finished plan is not open");
  });

  it("runs a mid-run check on a plan with ticked rows", () => {
    const cwd = project({ demo: true });
    assert.match(type(cwd, "lit crucible").context, /Crucible mode: mid-run check \(plans\/demo\.md, 1 ticked and \d+ open task row\(s\)\)\./u);
    assert.notEqual(stop(cwd).decision, "block");
  });

  it("asks one question when several plans are open, and a path in the prompt wins", () => {
    const cwd = project({ alpha: false, beta: true });
    assert.match(type(cwd, "lit crucible").context, /Crucible mode: undecided\. Several plans are open \((?=.*plans\/alpha\.md)(?=.*plans\/beta\.md)[^)]*\); ask which one in one question and stop\./u);
    assert.notEqual(stop(cwd).decision, "block");
    assert.match(type(cwd, "lit crucible plans/alpha.md").context, /plan premortem \(plans\/alpha\.md/u);
    assert.match(type(cwd, "lit crucible plans/beta.md before we go on").context, /mid-run check \(plans\/beta\.md/u);
    assert.match(type(cwd, "lit crucible plans/gone.md").context, /undecided\. plans\/gone\.md is not a plan with task rows in this project/u);
    assert.notEqual(stop(cwd).decision, "block", "a plan that is not there never asks for a new one");
    assert.equal(modeOf(type(cwd, "lit crucible a billing export, to be saved as plans/billing.md").context), null, "a brief that names its future plan");
    mkdirSync(join(cwd, "src"));
    assert.match(type(join(cwd, "src"), "lit crucible plans/alpha.md").context, /plan premortem \(\.\.\/plans\/alpha\.md/u, "from a subfolder");
  });

  it("reads a plan path however it is typed, and never one outside the project", () => {
    const cwd = project({ alpha: false, beta: true });
    for (const typed of ["`plans/alpha.md`", "@plans/alpha.md", "[plans/alpha.md]", "**plans/alpha.md**", "plans/alpha.md를 점검해줘", `${cwd}/plans/alpha.md`, "./plans/alpha.md"]) {
      assert.match(type(cwd, `lit crucible ${typed}`).context, /plan premortem \(plans\/alpha\.md/u, typed);
    }
    mkdirSync(join(cwd, "src"));
    assert.match(type(join(cwd, "src"), "lit crucible ../plans/alpha.md").context, /plan premortem \(\.\.\/plans\/alpha\.md/u);
    const other = project({ theirs: false });
    symlinkSync(join(other, "plans", "theirs.md"), join(cwd, "plans", "link.md"));
    for (const typed of [`${other}/plans/theirs.md`, "plans/link.md"]) assert.match(type(cwd, `lit crucible ${typed}`).context, /Crucible mode: undecided/u, typed);
    assert.equal(modeOf(type(cwd, "lit crucible a feed like https://example.com/plans/alpha.md").context), null, "a web address is no plan path");
  });

  it("opens no workflow frame, so a later lit plan is what lit continue finds", () => {
    const cwd = project({ demo: false });
    type(cwd, "lit crucible");
    assert.equal(existsSync(join(cwd, ".litclaude", "workflow-stack", "s1.json")), false);
    type(cwd, "lit plan a search page");
    const frames = JSON.parse(readFileSync(join(cwd, ".litclaude", "workflow-stack", "s1.json"), "utf8")).frames;
    assert.deepEqual(frames.map(({ skill: id, status }) => `${id}:${status}`), ["lit-plan:active"]);
  });

  it("names the plan again on a second use, and leaves the next lit plan its full contract", () => {
    const cwd = project({ demo: false });
    type(cwd, "lit crucible");
    assert.match(type(cwd, "lit crucible").context, /plan premortem/u);
    const again = hook("user-prompt-submit", cwd, { hook_event_name: "UserPromptSubmit", prompt: "lit plan a search page", prompt_id: "n", session_id: "fresh" });
    assert.match(again.hookSpecificOutput.additionalContext, /Persistence is mandatory/u);
  });

  it("judges this session's active run, keeps it on the workflow stack, and offers the check once per stalled row", () => {
    const cwd = project();
    const write = (one, two) => writeFileSync(join(cwd, "plans", "run.md"), `# Run\n\n## TODOs\n\n- [${one}] 1. First\n- [${two}] 2. Second\n- [ ] 3. Third\n`);
    write(" ", " ");
    const started = type(cwd, "/litclaude:start-work plans/run.md");
    assert.match(started.context, /start-work/u);
    const stackOf = () => JSON.parse(readFileSync(join(cwd, ".litclaude", "workflow-stack", "s1.json"), "utf8")).frames.map(({ skill: id, status }) => `${id}:${status}`);
    assert.deepEqual(stackOf(), ["start-work:active"]);
    const offer = /last nudge for this row.*Skill\(litclaude:lit-crucible\)/u;

    // A new run's first nudge stays short.
    assert.doesNotMatch(stop(cwd).reason, offer, "not at a new run's first nudge");

    write("x", " ");
    const first = stop(cwd);
    assert.match(first.reason, /2\. Second/u);
    assert.doesNotMatch(first.reason, offer, "not at the first continuation on a row");
    assert.match(stop(cwd).reason, offer, "at the second");
    write("x", "x");
    assert.doesNotMatch(stop(cwd).reason, offer, "silent while rows are being ticked");

    assert.match(type(cwd, "lit crucible").context, /mid-run check \(plans\/run\.md, 2 ticked and 1 open task row\(s\), run active in this session\)/u);
    assert.deepEqual(stackOf(), ["start-work:active"], "the run stays on top");

    assert.match(stop(cwd).reason, offer, "the third row");
    // A change elsewhere in the plan is a new state with a fresh budget, on a row that had its offer.
    writeFileSync(join(cwd, "plans", "run.md"), "# Run\n\n## TODOs\n\n- [x] 1. First\n- [x] 2. Second\n- [ ] 3. Third, reworded\n- [ ] 4. Fourth\n");
    assert.equal(stop(cwd).decision, "block");
    const again = stop(cwd);
    assert.match(again.reason, /3\. Third/u);
    assert.doesNotMatch(again.reason, offer, "never twice for one row");
    assert.notEqual(stop(cwd).decision, "block", "and a third unchanged stop wraps up as before");
  });

  it("leaves a run where it was after a check, so lit continue comes back to it", () => {
    for (const prompt of ["lit crucible", "/litclaude:lit-crucible", "lit crucible plans/demo.md"]) {
      const cwd = project({ demo: false });
      writeFileSync(join(cwd, "plans", "run.md"), "# Run\n\n## TODOs\n\n- [ ] 1. First\n- [ ] 2. Second\n");
      type(cwd, "/litclaude:start-work plans/run.md");
      type(cwd, prompt);
      type(cwd, "lit continue");
      const frames = JSON.parse(readFileSync(join(cwd, ".litclaude", "workflow-stack", "s1.json"), "utf8")).frames;
      assert.deepEqual(frames.filter(({ status }) => status === "active").map(({ skill: id }) => id), ["start-work"], prompt);
      assert.match(stop(cwd).reason ?? "", /1\. First/u, `${prompt}: the run is still driven`);
    }
  });

  it("tells a pointer from a brief", () => {
    for (const prompt of ["lit crucible", "lit crucible this run", "lit crucible the approved plan please", "lit crucible premortem", "lit crucible 지금 작업 점검", "/litclaude:lit-crucible"]) assert.equal(pointsAtPlan(prompt), true, prompt);
    for (const prompt of ["lit crucible plan a wedding", "lit crucible run the tests nightly on a new server", "lit crucible 작업 관리 앱 만들기", "lit crucible a daily check-in feature for the mobile app", "lit crucible premortem for a new billing export", "lit crucible 프리모템 기능 만들기"]) assert.equal(pointsAtPlan(prompt), false, prompt);
  });
});

describe("lit-crucible text", () => {
  it("holds the mode table, the three answers and the rules that keep the judge fair", () => {
    const body = skill("lit-crucible/SKILL.md");
    for (const text of [/No plan, or the prompt brings a new brief/u, /A plan with no ticked row/u, /An active run, or a plan with ticked rows/u, /references\/premortem\.md/u]) assert.match(body, text);
    const reference = skill("lit-crucible/references/premortem.md");
    for (const text of [/at most 25 lines/u, /Nothing\s+serious found/u, /Drop every cause that cites no plan row, file or command/u, /fresh read-only helper/u, /Leave out your own summary/u, /`CONTINUE`/u, /`FIX`/u, /`STOP`/u, /BLOCKED: <the decision>/u, /`yes`\s+starts the plan as it is now/u, /start nothing/u]) assert.match(reference, text);
  });

  it("is offered by lit-plan for long or hard-to-undo plans and by start-work for two moments a hook cannot see", () => {
    assert.match(skill("lit-plan/SKILL.md"), /eight or more rows, or a push, publish, migration or delete row[\s\S]{0,80}`lit crucible plans\/<slug>\.md`/u);
    assert.match(skill("start-work/SKILL.md"), /Skill\(litclaude:lit-crucible\)[\s\S]{0,160}hard to undo[\s\S]{0,60}fact the plan relied on proves wrong/u);
  });
});
