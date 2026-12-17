import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, symlinkSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { after, describe, it } from "node:test";
import { fileURLToPath } from "node:url";

import { GOAL_STATUS, STALL_CHECKS, compileCondition, conditionHash, consentAnswer, falsify, goalStateFromTranscript, goalStep, lintCondition, parseDoneWhen } from "../plugins/litclaude/lib/goal-pipeline.mjs";
import { proposeGoal, proposeLoopGoal } from "../plugins/litclaude/scripts/goal-propose.mjs";

const root = fileURLToPath(new URL("..", import.meta.url));
const plugin = join(root, "plugins", "litclaude");
const hookPath = join(plugin, "bin", "litclaude-hook.js");
const temp = mkdtempSync(join(tmpdir(), "litclaude-goal-"));
after(() => rmSync(temp, { recursive: true, force: true }));

const PLAN = "# P\ngoal: native\n\n## Todos\n\n- [ ] 1. Make the test pass\n\n## Done when\n\ncheck: `npm test`\n";
const project = (name, { plan = PLAN, testExit = 1 } = {}) => {
  const cwd = join(temp, name);
  mkdirSync(join(cwd, "plans"), { recursive: true });
  writeFileSync(join(cwd, "package.json"), JSON.stringify({ name, scripts: { test: `node -e "process.exit(${testExit})"` } }));
  writeFileSync(join(cwd, "plans", "p.md"), plan);
  return cwd;
};
const hook = (cwd, prompt, sessionId = "s-goal") => {
  const result = spawnSync(process.execPath, [hookPath, "user-prompt-submit"], {
    cwd,
    encoding: "utf8",
    env: { PATH: process.env.PATH, HOME: join(temp, "home"), LITCLAUDE_HUD_STATE_ROOT: join(temp, "hud"), LITCLAUDE_NO_UPDATE_CHECK: "1", NO_COLOR: "1" },
    input: JSON.stringify({ hook_event_name: "UserPromptSubmit", prompt, cwd, session_id: sessionId, prompt_id: `p-${prompt.length}-${Math.floor(performance.now())}` }),
  });
  assert.equal(result.status, 0, result.stderr);
  // A prompt without `lit` may get no output at all (QUIET-NO-LIT).
  if (result.stdout.trim() === "") return "";
  return JSON.parse(result.stdout).hookSpecificOutput.additionalContext;
};
// Goal records sit in each session's .litclaude/sessions/<id>/goal; the legacy shared .litclaude/goal
// is still read. The listing covers both.
const listDir = (dir) => (existsSync(dir) ? readdirSync(dir) : []);
const goalFiles = (cwd) => [
  ...listDir(join(cwd, ".litclaude", "goal")),
  ...listDir(join(cwd, ".litclaude", "sessions")).flatMap((sid) => listDir(join(cwd, ".litclaude", "sessions", sid, "goal"))),
].sort();
const intentPath = (cwd, sessionId = "s-goal") => join(cwd, ".litclaude", "sessions", sessionId, "goal", "intent.json");
const status = (condition, met, extra = {}) => JSON.stringify({ type: "attachment", attachment: { type: "goal_status", met, condition, ...extra } });

describe("goal compiler and lint", () => {
  it("builds the fixed condition from the Done when block", () => {
    const done = parseDoneWhen(PLAN);
    assert.deepEqual(done, { ok: true, check: "npm test" });
    const built = compileCondition({ plan: "plans/p.md", check: done.check });
    assert.match(built.condition, /^Every row in plans\/p\.md is ticked and `npm test` exits 0, or the latest reply starts with WAITING-ON-USER:, or after 30 turns \[lit:[0-9a-f]{8}\]$/u);
    assert.equal(parseDoneWhen("# P\n").ok, false);
    assert.equal(parseDoneWhen("## Done when\n\nwhen it works\n").ok, false);
  });

  it("rejects judgment words, push or publish as success, unknown commands and over 500 characters", () => {
    for (const check of ["npm test && it works", "node --test looks good", "잘 동작하면", "git push origin main", "npm publish", "curl http://x", "rm -rf build"]) {
      assert.equal(lintCondition(`x ${check}`, check).ok, false, check);
    }
    assert.equal(lintCondition("x", "npm test").ok, true);
    assert.match(lintCondition("x", "curl https://example.com").reasons.join(), /npm test.*go on without a goal\)/u);
    assert.equal(lintCondition("x", "node --test test/a.test.mjs").ok, true);
    assert.equal(compileCondition({ plan: "plans/p.md", check: `node ${"a".repeat(480)}.mjs` }).ok, false);
  });

  it("the falsifier refuses a goal that is already true, hangs or cannot run", () => {
    const ticked = PLAN.replace("- [ ]", "- [x]");
    const run = (status, extra = {}) => () => ({ status, ...extra });
    assert.equal(falsify({ cwd: temp, plan: "plans/p.md", planText: ticked, check: "npm test", run: run(0) }).ok, false);
    assert.match(falsify({ cwd: temp, plan: "plans/p.md", planText: ticked, check: "npm test", run: run(0) }).reason, /already true/u);
    assert.match(falsify({ cwd: temp, plan: "plans/p.md", planText: PLAN, check: "npm test", run: run(null, { error: { code: "ETIMEDOUT" } }) }).reason, /did not finish/u);
    assert.match(falsify({ cwd: temp, plan: "plans/p.md", planText: PLAN, check: "npm test", run: run(null, { error: { code: "ENOENT" } }) }).reason, /cannot run/u);
    assert.equal(falsify({ cwd: temp, plan: "plans/p.md", planText: PLAN, check: "npm test", run: run(1) }).ok, true);
    assert.equal(falsify({ cwd: temp, plan: "plans/p.md", planText: PLAN, check: "npm test", run: run(0) }).ok, true, "open rows keep it false");
    // A check script the plan creates is missing until the work runs (host run 2026-11-18).
    const planned = `${PLAN}\n- [ ] 2. Add scripts/check-bye.sh\n`;
    assert.equal(falsify({ cwd: temp, plan: "plans/p.md", planText: planned, check: "bash scripts/check-bye.sh", run: run(127) }).ok, true);
    assert.match(falsify({ cwd: temp, plan: "plans/p.md", planText: PLAN, check: "bash scripts/typo.sh", run: run(127) }).reason, /cannot run/u, "a script the plan never names is a typo");
  });
});

describe("goal-propose CLI", () => {
  it("prints the consent question and records it, running the real check once", () => {
    const cwd = project("propose");
    const { line, consent } = proposeGoal({ cwd, planArg: "plans/p.md" });
    assert.equal(line, GOAL_STATUS.asked(consent.condition));
    assert.match(line, /^Approve plan, start work and set goal: \/goal Every row in plans\/p\.md is ticked and `npm test` exits 0, or the latest reply starts with WAITING-ON-USER:, or after 30 turns \[lit:[0-9a-f]{8}\]\? \(yes \/ edit \/ no\)$/u);
    assert.equal(consent.hash, conditionHash(consent.condition));
    assert.deepEqual(goalFiles(cwd), ["consent.json"]);
  });

  it("without a goal it still asks to start the work, naming why no goal was set (R1)", () => {
    for (const [name, opts, reason] of [
      ["no-block", { plan: "# P\ngoal: native\n\n- [ ] 1. a\n" }, /no `## Done when` block/u],
      ["not opted in, no check", { plan: "# P\n\n- [ ] 1. a\n" }, /no `## Done when` block/u],
      ["true", { plan: PLAN.replace("- [ ]", "- [x]"), testExit: 0 }, /already true/u],
      ["never", { plan: `goal: never\n${PLAN}` }, /goal: never/u],
    ]) {
      const cwd = project(name, opts);
      const { line, consent } = proposeGoal({ cwd, planArg: "plans/p.md" });
      const [ask, why] = line.split("\n");
      assert.equal(ask, GOAL_STATUS.startOnly, name);
      assert.match(why, /^No goal set: /u, name);
      assert.match(why, reason, name);
      assert.equal(consent.condition, null, name);
      assert.deepEqual(goalFiles(cwd), ["consent.json"], name);
    }
    assert.match(proposeGoal({ cwd: temp, planArg: "../etc/passwd" }).line, /^No goal set: give the plan/u);
  });
});

describe("consent: only an exact yes arms the goal", () => {
  it("yes writes the intent bound to the condition hash; the reply is the armed line", () => {
    const cwd = project("yes");
    const { consent } = proposeGoal({ cwd, planArg: "plans/p.md" });
    const context = hook(cwd, "yes");
    assert.ok(context.includes(GOAL_STATUS.armed(consent.id)));
    assert.match(context, /Do not run \/goal yourself/u);
    assert.match(context, /LitClaude started start-work work-p-[0-9a-f]{8} on p\.md/u, "yes also starts the work (R1)");
    const intent = JSON.parse(readFileSync(intentPath(cwd), "utf8"));
    assert.equal(intent.hash, consent.hash);
    assert.equal(intent.condition, consent.condition);
    assert.equal(intent.sessionId, "s-goal");
    assert.deepEqual(goalFiles(cwd), ["intent.json"]);
  });

  it("no, edit, silence (any other prompt) and a stale or tampered question arm nothing", () => {
    // `go` answers the question as `yes` does (plan row 27); test/answer-words.test.mjs covers it.
    for (const answer of ["no", "edit", "yes please", "y", "go on"]) {
      const cwd = project(`a-${answer.replace(/\W/gu, "")}`);
      proposeGoal({ cwd, planArg: "plans/p.md" });
      hook(cwd, answer);
      assert.equal(existsSync(intentPath(cwd)), false, answer);
      // `no` and `edit` answer the question; any other prompt leaves it open until it expires.
      const answered = ["no", "edit"].includes(answer);
      assert.equal(existsSync(join(cwd, ".litclaude", "goal", "consent.json")), !answered, `${answer} ${answered ? "ends" : "keeps"} the question`);
    }
    const stale = project("stale");
    proposeGoal({ cwd: stale, planArg: "plans/p.md", now: Date.now() - 121 * 60 * 1000 });
    hook(stale, "yes");
    assert.equal(existsSync(intentPath(stale)), false, "older than 2 hours");
    const tampered = project("tampered");
    const { consent } = proposeGoal({ cwd: tampered, planArg: "plans/p.md" });
    writeFileSync(join(tampered, ".litclaude", "goal", "consent.json"), JSON.stringify({ ...consent, condition: `${consent.condition} and push` }));
    hook(tampered, "yes");
    assert.equal(existsSync(intentPath(tampered)), false, "hash no longer matches");
    assert.equal(consentAnswer(" YES "), "yes");
    assert.equal(consentAnswer("네"), "yes");
    assert.equal(consentAnswer("yes."), null);
  });

  it("a yes to some other question starts nothing and leaves the plan question open", () => {
    const stopWith = (cwd, message) => {
      const result = spawnSync(process.execPath, [hookPath, "stop"], {
        cwd,
        encoding: "utf8",
        env: { PATH: process.env.PATH, HOME: join(temp, "home"), LITCLAUDE_HUD_STATE_ROOT: join(temp, "hud"), LITCLAUDE_NO_UPDATE_CHECK: "1", NO_COLOR: "1" },
        input: JSON.stringify({ hook_event_name: "Stop", cwd, session_id: "s-goal", prompt_id: "p-stop", stop_hook_active: false, last_assistant_message: message }),
      });
      assert.equal(result.status, 0, result.stderr);
    };
    const cwd = project("other-question");
    const { line } = proposeGoal({ cwd, planArg: "plans/p.md", sessionId: "s-goal" });
    stopWith(cwd, "One thing first. Should the export keep the old column names?");
    assert.doesNotMatch(hook(cwd, "yes"), /LitClaude started start-work/u, "recorded, never shown");
    assert.equal(existsSync(intentPath(cwd)), false);
    stopWith(cwd, `The plan is ready.\n\n${line}`);
    stopWith(cwd, "The old names stay. Shall I also rename the tab?");
    assert.doesNotMatch(hook(cwd, "yes"), /LitClaude started start-work/u, "shown, then followed by another question");
    stopWith(cwd, "Renamed.");
    assert.match(hook(cwd, "yes"), /LitClaude started start-work/u, "the question is still open and is the last one asked");
    assert.ok(existsSync(intentPath(cwd)));

    const translated = project("translated-question");
    proposeGoal({ cwd: translated, planArg: "plans/p.md", sessionId: "s-goal" });
    stopWith(translated, "계획을 저장했습니다. 계획을 승인하고 시작할까요?");
    assert.match(hook(translated, "네"), /LitClaude started start-work/u, "the question asked in the user's language counts as shown");
  });

  it("lit cancel asks the mod to clear only when LitClaude owns a goal", () => {
    const cwd = project("cancel");
    hook(cwd, "lit cancel");
    assert.equal(existsSync(join(cwd, ".litclaude", "goal", "clear.json")), false, "no owner, nothing to clear");
    mkdirSync(join(cwd, ".litclaude", "goal"), { recursive: true });
    writeFileSync(join(cwd, ".litclaude", "goal", "owner.json"), JSON.stringify({ condition: "c [lit:00000000]", sessionId: "s-goal" }));
    const context = hook(cwd, "lit cancel");
    assert.match(context, /LitClaude also clears the goal it set/u);
    assert.equal(JSON.parse(readFileSync(join(cwd, ".litclaude", "goal", "clear.json"), "utf8")).why, "lit cancel");
  });
});

describe("R1: yes approves the plan, starts the work and arms the goal in one step", () => {
  const started = /LitClaude started start-work/u;
  it("yes starts the same start-work a typed /litclaude:start-work starts, with the same grants", () => {
    const viaYes = project("r1-yes");
    proposeGoal({ cwd: viaYes, planArg: "plans/p.md" });
    const yes = hook(viaYes, "yes");
    const typed = hook(project("r1-typed"), "/litclaude:start-work plans/p.md");
    const grants = (text) => /Its grants cover ([^.]+)\./u.exec(text)?.[1];
    assert.match(yes, started);
    assert.ok(grants(yes) && grants(yes) === grants(typed), "the grant line matches the typed start");
    assert.ok(existsSync(intentPath(viaYes)));
  });

  it("edit asks again and no, silence, a stale question or a read-only route start nothing", () => {
    for (const [name, answer, opts] of [["r1-edit", "edit"], ["r1-no", "no"], ["r1-silence", "thanks"], ["r1-adhd", "lit adhd"], ["r1-stale", "yes", { now: Date.now() - 121 * 60 * 1000 }]]) {
      const cwd = project(name);
      proposeGoal({ cwd, planArg: "plans/p.md", ...opts });
      const context = hook(cwd, answer);
      assert.doesNotMatch(context ?? "", started, name);
      assert.equal(existsSync(intentPath(cwd)), false, name);
      assert.equal(existsSync(join(cwd, ".litclaude", "boulder.json")), false, `${name} leaves no start-work state`);
      if (answer === "edit") assert.match(context, /goal-propose\.mjs/u, "edit re-asks");
    }
  });

  it("a refused start arms no goal and says why in one fixed line", () => {
    const gone = project("r1-gone");
    proposeGoal({ cwd: gone, planArg: "plans/p.md" });
    rmSync(join(gone, "plans", "p.md"));
    const context = hook(gone, "yes");
    assert.doesNotMatch(context, started);
    assert.match(context, /No goal set: start-work did not start \(/u);
    assert.equal(existsSync(intentPath(gone)), false);

    const busy = project("r1-busy");
    writeFileSync(join(busy, "plans", "q.md"), "# Q\n\n- [ ] 1. other\n");
    assert.match(hook(busy, "/litclaude:start-work plans/q.md", "s-other"), started);
    proposeGoal({ cwd: busy, planArg: "plans/p.md" });
    const refused = hook(busy, "yes");
    assert.doesNotMatch(refused, started);
    assert.match(refused, /`No goal set: start-work did not start \([^`]*(?:already running|different plan)[^`]*\)`/u);
    assert.equal(existsSync(intentPath(busy)), false);
  });

  it("every start path records the exact plan on the session's frame (R4)", () => {
    const frameOf = (cwd, sessionId) => readFileSync(join(cwd, ".litclaude", "workflow-stack", `${sessionId}.json`), "utf8");
    const viaYes = project("r4-yes");
    proposeGoal({ cwd: viaYes, planArg: "plans/p.md" });
    hook(viaYes, "yes", "s-r4a");
    assert.match(frameOf(viaYes, "s-r4a"), /"plan":"plans\/p\.md"/u, "yes");
    const natural = project("r4-natural");
    assert.match(hook(natural, "lit start work", "s-r4b"), started);
    assert.match(frameOf(natural, "s-r4b"), /"plan":"plans\/p\.md"/u, "lit start work with one open plan");
  });

  it("with no goal possible, yes still starts the work and arms nothing", () => {
    const cwd = project("r1-start-only", { plan: "# P\n\n- [ ] 1. a\n" });
    proposeGoal({ cwd, planArg: "plans/p.md" });
    const context = hook(cwd, "yes");
    assert.match(context, started);
    assert.equal(existsSync(intentPath(cwd)), false);
    assert.deepEqual(goalFiles(cwd), []);
  });
});

describe("lit-loop: one yes lets the mod set /goal without a plan", () => {
  const loopProject = (name, testExit = 1) => {
    const cwd = join(temp, name);
    mkdirSync(cwd, { recursive: true });
    writeFileSync(join(cwd, "package.json"), JSON.stringify({ name, scripts: { test: `node -e "process.exit(${testExit})"` } }));
    return cwd;
  };

  it("asks once with a condition built from the check and the objective, and records the question", () => {
    const cwd = loopProject("loop-ask");
    const { line, consent } = proposeLoopGoal({ cwd, check: "npm test", objective: "fix the login redirect" });
    assert.match(line, /^Set goal for this lit-loop: \/goal `npm test` exits 0 and this is done: fix the login redirect \[lit:[0-9a-f]{8}\]\? \(yes \/ no\)$/u);
    assert.equal(consent.kind, "loop");
    assert.equal(consent.plan, null);
    assert.equal(consent.hash, conditionHash(consent.condition));
    assert.deepEqual(goalFiles(cwd), ["consent.json"]);
    const secret = proposeLoopGoal({ cwd: loopProject("loop-secret"), check: "npm test", objective: "rotate api_key=abc123secret now" });
    assert.match(secret.line, /\[REDACTED\]/u);
    assert.doesNotMatch(JSON.stringify(secret.consent), /abc123secret/u);
  });

  it("asks nothing when the check already passes, is not allowlisted, or the objective is empty", () => {
    for (const [name, args, exit, reason] of [
      ["loop-green", { check: "npm test", objective: "add a flag" }, 0, /already passes/u],
      ["loop-push", { check: "git push", objective: "ship it" }, 1, /not an allowlisted test command|push, publish or release/u],
      ["loop-empty", { check: "npm test", objective: "   " }, 1, /name what the loop should finish/u],
    ]) {
      const cwd = loopProject(name, exit);
      const { line, consent } = proposeLoopGoal({ cwd, ...args });
      assert.match(line, /^No goal set: /u, name);
      assert.match(line, reason, name);
      assert.equal(consent, undefined, name);
      assert.deepEqual(goalFiles(cwd), [], name);
    }
  });

  it("a finished goal does not stop the next lit-loop from asking", () => {
    const cwd = loopProject("loop-after-met");
    mkdirSync(join(cwd, ".litclaude", "goal"), { recursive: true });
    writeFileSync(join(cwd, ".litclaude", "goal", "owner.json"), JSON.stringify({ version: 1, id: "0badc0de", condition: "old [lit:0badc0de]", sessionId: "s-old", closed: "met" }));
    const result = spawnSync(process.execPath, [hookPath, "user-prompt-submit"], {
      cwd,
      encoding: "utf8",
      env: { PATH: process.env.PATH, HOME: join(temp, "home"), LITCLAUDE_HUD_STATE_ROOT: join(temp, "hud"), LITCLAUDE_NO_UPDATE_CHECK: "1", NO_COLOR: "1" },
      input: JSON.stringify({ hook_event_name: "UserPromptSubmit", prompt: "lit loop fix the next bug", cwd, session_id: "s-new", prompt_id: "p-after-met" }),
    });
    assert.equal(result.status, 0, result.stderr);
    assert.match(JSON.parse(result.stdout).systemMessage, /Set goal for this lit-loop: .*fix the next bug/u);
  });

  it("a second lit-loop objective in the same session asks again; continue and bare lit do not", () => {
    const cwd = loopProject("loop-same-session");
    const sessionId = "s-same-session";
    const prompt = (text) => {
      const result = spawnSync(process.execPath, [hookPath, "user-prompt-submit"], {
        cwd,
        encoding: "utf8",
        env: { PATH: process.env.PATH, HOME: join(temp, "home"), LITCLAUDE_HUD_STATE_ROOT: join(temp, "hud"), LITCLAUDE_NO_UPDATE_CHECK: "1", NO_COLOR: "1" },
        input: JSON.stringify({ hook_event_name: "UserPromptSubmit", prompt: text, cwd, session_id: sessionId, prompt_id: `p-${text.length}-${Math.floor(performance.now())}` }),
      });
      assert.equal(result.status, 0, result.stderr);
      return JSON.parse(result.stdout);
    };
    const goalDir = join(cwd, ".litclaude", "sessions", sessionId, "goal");
    assert.match(prompt("lit loop fix bug A").systemMessage, /Set goal for this lit-loop: .*fix bug A/u);
    // The first goal ran its course: the question was answered and the owner closed it as met.
    rmSync(join(goalDir, "consent.json"), { force: true });
    writeFileSync(join(goalDir, "owner.json"), JSON.stringify({ version: 1, id: "0badc0de", condition: "old [lit:0badc0de]", sessionId, closed: "met" }));

    for (const text of ["lit continue", "lit"]) {
      const out = prompt(text);
      assert.doesNotMatch(out.systemMessage ?? "", /Set goal for this lit-loop:/u, text);
      assert.deepEqual(goalFiles(cwd), ["owner.json"], text);
    }
    const second = prompt("lit loop fix bug B");
    assert.match(second.systemMessage, /Set goal for this lit-loop: .*fix bug B/u);
    assert.match(second.hookSpecificOutput.additionalContext, /already active in this session/u);
    assert.match(second.hookSpecificOutput.additionalContext, /LitClaude has shown the user this goal question/u);
  });

  describe("a question shown once in a session is not asked again until a goal closes", () => {
    const session = (name) => {
      const cwd = loopProject(name);
      const sessionId = `s-${name}`;
      let turn = 0;
      const prompt = (text) => {
        turn += 1;
        const result = spawnSync(process.execPath, [hookPath, "user-prompt-submit"], {
          cwd,
          encoding: "utf8",
          env: { PATH: process.env.PATH, HOME: join(temp, "home"), LITCLAUDE_HUD_STATE_ROOT: join(temp, "hud"), LITCLAUDE_NO_UPDATE_CHECK: "1", NO_COLOR: "1" },
          input: JSON.stringify({ hook_event_name: "UserPromptSubmit", prompt: text, cwd, session_id: sessionId, prompt_id: `p-${name}-${turn}` }),
        });
        assert.equal(result.status, 0, result.stderr);
        return result.stdout.trim() ? JSON.parse(result.stdout) : {};
      };
      return { cwd, sessionId, prompt, asks: (text) => /Set goal for this lit-loop:/u.test(prompt(text).systemMessage ?? "") };
    };

    it("no, then a lit re-entry: no question", () => {
      const s = session("asked-no");
      assert.equal(s.asks("lit loop fix bug A"), true);
      s.prompt("no");
      assert.equal(s.asks("lit also handle the empty list"), false);
    });

    it("ignored, then lit loop with a new objective: no question", () => {
      const s = session("asked-ignored");
      assert.equal(s.asks("lit loop fix bug A"), true);
      assert.equal(s.asks("lit loop fix bug Y"), false);
    });

    it("a goal closed after the question, then lit loop: the question again", () => {
      const s = session("asked-closed");
      assert.equal(s.asks("lit loop fix bug A"), true);
      s.prompt("yes");
      const goalDir = join(s.cwd, ".litclaude", "sessions", s.sessionId, "goal");
      writeFileSync(join(goalDir, "owner.json"), JSON.stringify({ version: 1, id: "0badc0de", condition: "old [lit:0badc0de]", sessionId: s.sessionId, closed: "met", closedAt: new Date(Date.now() + 1000).toISOString() }));
      assert.equal(s.asks("lit loop fix bug Z"), true);
    });
  });

  it("a symlinked sessions folder: nothing is written through it and the hook asks nothing", () => {
    const cwd = loopProject("loop-symlink");
    const outside = mkdtempSync(join(tmpdir(), "litclaude-goal-outside-"));
    try {
      mkdirSync(join(cwd, ".litclaude"), { recursive: true });
      symlinkSync(outside, join(cwd, ".litclaude", "sessions"));
      assert.throws(() => proposeLoopGoal({ cwd, check: "npm test", objective: "fix it", sessionId: "s-link", falsifyNow: false }), /symlink/u);
      const planned = project("plan-symlink", { plan: "# P\n\n- [ ] 1. a\n" });
      mkdirSync(join(planned, ".litclaude"), { recursive: true });
      symlinkSync(outside, join(planned, ".litclaude", "sessions"));
      assert.throws(() => proposeGoal({ cwd: planned, planArg: "plans/p.md", sessionId: "s-link" }), /symlink/u);
      const result = spawnSync(process.execPath, [hookPath, "user-prompt-submit"], {
        cwd,
        encoding: "utf8",
        env: { PATH: process.env.PATH, HOME: join(temp, "home"), LITCLAUDE_HUD_STATE_ROOT: join(temp, "hud"), LITCLAUDE_NO_UPDATE_CHECK: "1", NO_COLOR: "1" },
        input: JSON.stringify({ hook_event_name: "UserPromptSubmit", prompt: "lit loop fix the login redirect", cwd, session_id: "s-link", prompt_id: "p-link" }),
      });
      assert.equal(result.status, 0, result.stderr);
      assert.doesNotMatch(JSON.parse(result.stdout).systemMessage ?? "", /Set goal for this lit-loop:/u);
      assert.deepEqual(readdirSync(outside), [], "nothing written through the link");
    } finally {
      rmSync(outside, { recursive: true, force: true });
    }
  });

  it("the CLI takes --loop --check <cmd> and the rest as the objective", () => {
    const cwd = loopProject("loop-cli");
    const result = spawnSync(process.execPath, [join(plugin, "scripts", "goal-propose.mjs"), "--loop", "--check", "npm test", "fix", "the", "redirect"], { cwd, encoding: "utf8" });
    assert.equal(result.status, 0, result.stderr);
    assert.match(result.stdout, /\/goal `npm test` exits 0 and this is done: fix the redirect \[lit:/u);
  });

  it("a lit-loop prompt shows the question itself when the project has a test command", () => {
    const cwd = loopProject("loop-hook");
    const result = spawnSync(process.execPath, [hookPath, "user-prompt-submit"], {
      cwd,
      encoding: "utf8",
      env: { PATH: process.env.PATH, HOME: join(temp, "home"), LITCLAUDE_HUD_STATE_ROOT: join(temp, "hud"), LITCLAUDE_NO_UPDATE_CHECK: "1", NO_COLOR: "1" },
      input: JSON.stringify({ hook_event_name: "UserPromptSubmit", prompt: "lit loop fix the login redirect", cwd, session_id: "s-loop-hook", prompt_id: "p-loop-hook" }),
    });
    assert.equal(result.status, 0, result.stderr);
    const out = JSON.parse(result.stdout);
    assert.match(out.systemMessage, /Set goal for this lit-loop: \/goal `npm test` exits 0 and this is done: fix the login redirect \[lit:[0-9a-f]{8}\]\? \(yes \/ no\)/u);
    assert.match(out.hookSpecificOutput.additionalContext, /LitClaude has shown the user this goal question/u);
    assert.deepEqual(goalFiles(cwd), ["consent.json"]);
    assert.ok(hook(cwd, "yes", "s-loop-hook").includes("LitClaude goal armed"));
    assert.deepEqual(goalFiles(cwd), ["intent.json"]);

    const bare = join(temp, "loop-no-check");
    mkdirSync(bare, { recursive: true });
    const context = hook(bare, "lit loop fix the login redirect", "s-loop-bare");
    assert.match(context, /Native goal: LitClaude can set \/goal for this run/u);
    assert.deepEqual(goalFiles(bare), [], "no test command, no question");
  });

  it("a request that ends with lit, lit-loop or litwork asks the goal question with the words before it", () => {
    for (const [i, [prompt, objective]] of [
      ["fix the login redirect lit", "fix the login redirect"],
      ["로그인 리다이렉트 고쳐줘. 부탁해 lit", "로그인 리다이렉트 고쳐줘. 부탁해"],
      ["로그인 버튼 고쳐줘 lit-loop", "로그인 버튼 고쳐줘"],
      ["fix the login button litwork", "fix the login button"],
    ].entries()) {
      const cwd = loopProject(`loop-trailing-${i}`);
      const result = spawnSync(process.execPath, [hookPath, "user-prompt-submit"], {
        cwd,
        encoding: "utf8",
        env: { PATH: process.env.PATH, HOME: join(temp, "home"), LITCLAUDE_HUD_STATE_ROOT: join(temp, "hud"), LITCLAUDE_NO_UPDATE_CHECK: "1", NO_COLOR: "1" },
        input: JSON.stringify({ hook_event_name: "UserPromptSubmit", prompt, cwd, session_id: `s-trailing-${i}`, prompt_id: `p-trailing-${i}` }),
      });
      assert.equal(result.status, 0, result.stderr);
      const message = JSON.parse(result.stdout).systemMessage ?? "";
      assert.ok(message.includes(`this is done: ${objective} [lit:`), `${prompt} -> ${message}`);
    }
  });

  it("a resume word in a fresh session carries on and asks no goal question", () => {
    for (const [i, prompt] of ["lit continue", "litwork resume", "lit 계속", "lit-loop continue", "continue lit", "lit continue."].entries()) {
      const cwd = loopProject(`loop-resume-${i}`);
      const result = spawnSync(process.execPath, [hookPath, "user-prompt-submit"], {
        cwd,
        encoding: "utf8",
        env: { PATH: process.env.PATH, HOME: join(temp, "home"), LITCLAUDE_HUD_STATE_ROOT: join(temp, "hud"), LITCLAUDE_NO_UPDATE_CHECK: "1", NO_COLOR: "1" },
        input: JSON.stringify({ hook_event_name: "UserPromptSubmit", prompt, cwd, session_id: `s-resume-${i}`, prompt_id: `p-resume-${i}` }),
      });
      assert.equal(result.status, 0, result.stderr);
      const out = JSON.parse(result.stdout);
      assert.doesNotMatch(out.systemMessage ?? "", /this is done:/u, prompt);
      assert.deepEqual(goalFiles(cwd), [], prompt);
    }
  });

  it("a leading lit-loop, litwork or lit-hijack asks the goal question with the task after it", () => {
    for (const [i, [prompt, objective]] of [
      ["lit-loop fix the login button", "fix the login button"],
      ["litwork fix the login button", "fix the login button"],
      ["lit-hijack the retry technique from this paper", "the retry technique from this paper"],
      ["port this paper's retry technique lit-hijack", "port this paper's retry technique"],
    ].entries()) {
      const cwd = loopProject(`loop-leading-${i}`);
      const result = spawnSync(process.execPath, [hookPath, "user-prompt-submit"], {
        cwd,
        encoding: "utf8",
        env: { PATH: process.env.PATH, HOME: join(temp, "home"), LITCLAUDE_HUD_STATE_ROOT: join(temp, "hud"), LITCLAUDE_NO_UPDATE_CHECK: "1", NO_COLOR: "1" },
        input: JSON.stringify({ hook_event_name: "UserPromptSubmit", prompt, cwd, session_id: `s-leading-${i}`, prompt_id: `p-leading-${i}` }),
      });
      assert.equal(result.status, 0, result.stderr);
      const message = JSON.parse(result.stdout).systemMessage ?? "";
      assert.ok(message.includes(`this is done: ${objective} [lit:`), `${prompt} -> ${message}`);
    }
  });

  it("a read-only request (explain, review, research, plan) gets no goal question; lit fix the bug still does", () => {
    const ask = (prompt, i) => {
      const cwd = loopProject(`loop-readonly-${i}`);
      const result = spawnSync(process.execPath, [hookPath, "user-prompt-submit"], {
        cwd,
        encoding: "utf8",
        env: { PATH: process.env.PATH, HOME: join(temp, "home"), LITCLAUDE_HUD_STATE_ROOT: join(temp, "hud"), LITCLAUDE_NO_UPDATE_CHECK: "1", NO_COLOR: "1" },
        input: JSON.stringify({ hook_event_name: "UserPromptSubmit", prompt, cwd, session_id: `s-readonly-${i}`, prompt_id: `p-readonly-${i}` }),
      });
      assert.equal(result.status, 0, result.stderr);
      const out = result.stdout.trim() ? JSON.parse(result.stdout) : {};
      return { asked: /Set goal for this lit-loop:/u.test(out.systemMessage ?? ""), files: goalFiles(cwd) };
    };
    for (const [i, prompt] of ["lit explain this repo", "lit review the auth module", "lit research retry strategies", "lit plan the migration", "lit 이 저장소 설명해줘", "lit-loop explain how the cache works"].entries()) {
      const { asked, files } = ask(prompt, i);
      assert.equal(asked, false, prompt);
      assert.deepEqual(files, [], prompt);
    }
    assert.equal(ask("lit fix the bug", "fix").asked, true, "a change request still gets the question");
  });

  it("yes arms the goal for the mod and starts no start-work; no arms nothing", () => {
    const cwd = loopProject("loop-yes");
    const { consent } = proposeLoopGoal({ cwd, check: "npm test", objective: "fix the login redirect" });
    const context = hook(cwd, "yes");
    assert.ok(context.includes(GOAL_STATUS.armed(consent.id)), context);
    assert.match(context, /Do not run \/goal yourself/u);
    assert.doesNotMatch(context, /started start-work/u);
    assert.equal(existsSync(join(cwd, ".litclaude", "boulder.json")), false, "no start-work run");
    const intent = JSON.parse(readFileSync(intentPath(cwd), "utf8"));
    assert.equal(intent.condition, consent.condition);
    assert.equal(intent.plan, null);
    assert.deepEqual(goalFiles(cwd), ["intent.json"]);

    const other = loopProject("loop-no");
    proposeLoopGoal({ cwd: other, check: "npm test", objective: "fix it" });
    const no = hook(other, "no");
    assert.match(no, /No goal set: you said no/u);
    assert.deepEqual(goalFiles(other), []);
  });
});

describe("the mod's goal step", () => {
  const cond = "Every row in plans/p.md is ticked and `npm test` exits 0 [lit:1234abcd]";
  const intent = { condition: cond, id: "1234abcd", sessionId: "s1" };
  const owner = { condition: cond, id: "1234abcd", sessionId: "s1", confirmed: true };

  it("sets an armed goal once, and never over a goal the user set by hand", () => {
    assert.deepEqual(goalStep({ intent, transcript: "", sessionId: "s1" }), { do: "set", condition: cond, status: GOAL_STATUS.set("1234abcd") });
    assert.equal(goalStep({ intent: { ...intent, consumedAt: "x" }, transcript: "", sessionId: "s1" }).do, "none");
    assert.equal(goalStep({ intent, transcript: "", sessionId: "other" }).do, "none", "another session's intent");
    const yours = status("ship the docs", false, { sentinel: true });
    assert.deepEqual(goalStep({ intent, transcript: yours, sessionId: "s1" }), { do: "skip-yours", status: GOAL_STATUS.yours });
  });

  it("confirms from the transcript, or says how to paste it", () => {
    assert.equal(goalStep({ owner: { ...owner, confirmed: false }, transcript: status(cond, false, { sentinel: true }), sessionId: "s1" }).do, "confirm");
    assert.deepEqual(goalStep({ owner: { ...owner, confirmed: false }, transcript: "", sessionId: "s1" }), { do: "close", why: "not confirmed", status: `Goal not confirmed. Paste: /goal ${cond}` });
  });

  it("met closes it; cancel, BLOCKED and a stall clear only lit's own goal", () => {
    const running = status(cond, false);
    assert.deepEqual(goalStep({ owner, transcript: `${running}\n${status(cond, true)}`, sessionId: "s1" }), { do: "close", why: "met", status: GOAL_STATUS.met("1234abcd") });
    assert.deepEqual(goalStep({ owner, clear: { why: "lit cancel" }, transcript: running, sessionId: "s1" }).do, "clear");
    const blocked = JSON.stringify({ type: "assistant", message: { content: [{ type: "text", text: "BLOCKED: the test server is down" }] } });
    assert.equal(goalStep({ owner, transcript: `${running}\n${blocked}`, sessionId: "s1" }).why, "BLOCKED");
    assert.equal(goalStep({ owner, transcript: Array.from({ length: STALL_CHECKS }, () => running).join("\n"), sessionId: "s1" }).why, "stalled");
    assert.equal(goalStep({ owner, transcript: running, sessionId: "s1" }).do, "none");
    assert.equal(goalStep({ owner, clear: { why: "lit cancel" }, transcript: status("my own goal", false), sessionId: "s1" }).do, "close", "the user replaced it: lit closes its record and clears nothing");
    assert.equal(goalStep({ owner: { ...owner, closed: "met" }, clear: { why: "x" }, transcript: running, sessionId: "s1" }).do, "none");
  });

  it("reads goal_status records only, and the newest wins", () => {
    const state = goalStateFromTranscript([status("a", false), "not json", status("a", true), status("b", false)].join("\n"));
    assert.equal(state.active, "b");
    assert.ok(state.met.has("a"));
  });
});

describe("goal surfaces", () => {
  it("read-only skills carry goal: never in their frontmatter", () => {
    for (const id of ["lit-adhd", "review-work", "litresearch", "lit-brainstorm", "ultra-brainstorm", "lit-comprehend", "lit-handoff"]) {
      const head = readFileSync(join(plugin, "skills", id, "SKILL.md"), "utf8").split("\n---\n")[0];
      assert.match(head, /^goal: never$/mu, id);
    }
  });

  it("no shipped prompt tells the model to call get_goal or create_goal when available", () => {
    for (const dir of ["skills", "commands"]) {
      for (const entry of readdirSync(join(plugin, dir), { recursive: true }).filter((name) => String(name).endsWith(".md"))) {
        assert.doesNotMatch(readFileSync(join(plugin, dir, entry), "utf8"), /get_goal|create_goal|update_goal/u, `${dir}/${entry}`);
      }
    }
  });

  it("lit-plan asks the consent line and new plans carry a Done when block", () => {
    const skill = readFileSync(join(plugin, "skills", "lit-plan", "SKILL.md"), "utf8");
    assert.match(skill, /scripts\/goal-propose\.mjs/u);
    assert.match(skill, /ProposeGoal[^\n]*\n?[^\n]*ask_user=true/u);
    assert.match(readFileSync(join(plugin, "scripts", "scaffold-plan.mjs"), "utf8"), /## Done when\n\ncheck: \\`npm test\\`/u);
  });
});
