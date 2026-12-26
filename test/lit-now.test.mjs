// `lit now` and the plain questions behind it ("현재 상황은?", "What should I do now?"): what fires, what stays
// silent, and that a question changes no run, no waiting question and no neighbouring route. Every phrase goes
// through the real hook process, because a matcher that is right on its own can still be shadowed there.
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, realpathSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, relative } from "node:path";
import { after, describe, it } from "node:test";
import { fileURLToPath } from "node:url";

import { sessionHasWork } from "../plugins/litclaude/lib/session-work.mjs";
import { isStatusQuestion, isStatusRoute } from "../plugins/litclaude/lib/now-question.mjs";
import { explainRoute } from "../plugins/litclaude/lib/route-match.mjs";
import { evaluateSkillPlanStop, recordSkillPlanTurn } from "../plugins/litclaude/lib/skill-plan-gate.mjs";
import { proposeGoal, proposeLoopGoal } from "../plugins/litclaude/scripts/goal-propose.mjs";
import { assertNoWorkflowActivationContext } from "./helpers/hook-context.mjs";

const root = fileURLToPath(new URL("..", import.meta.url));
const plugin = join(root, "plugins", "litclaude");
const hookPath = join(plugin, "bin", "litclaude-hook.js");
const answerPath = join(plugin, "references", "lit-now.md");
const phrases = JSON.parse(readFileSync(new URL("./fixtures/now-phrases.json", import.meta.url), "utf8"));
const temp = realpathSync(mkdtempSync(join(tmpdir(), "litclaude-now-")));
after(() => rmSync(temp, { recursive: true, force: true }));

const PLAN = "# P\ngoal: native\n\n## Todos\n\n- [ ] 1. Make the test pass\n\n## Done when\n\ncheck: `npm test`\n";
let count = 0;
const project = () => {
  const cwd = join(temp, `project-${count++}`);
  mkdirSync(join(cwd, "plans"), { recursive: true });
  writeFileSync(join(cwd, "package.json"), JSON.stringify({ name: "p", scripts: { test: "node -e \"process.exit(1)\"" } }));
  writeFileSync(join(cwd, "plans", "p.md"), PLAN);
  return cwd;
};
const hook = (cwd, prompt, event = "user-prompt-submit", extra = {}) => {
  const result = spawnSync(process.execPath, [hookPath, event], {
    cwd,
    encoding: "utf8",
    env: { PATH: process.env.PATH, HOME: join(temp, "home"), LITCLAUDE_HUD_STATE_ROOT: join(temp, "hud"), LITCLAUDE_NO_UPDATE_CHECK: "1", NO_COLOR: "1" },
    input: JSON.stringify({ hook_event_name: event === "stop" ? "Stop" : "UserPromptSubmit", prompt, cwd, session_id: "s-now", prompt_id: `p-${count++}`, ...extra }),
  });
  assert.equal(result.status, 0, result.stderr);
  const output = result.stdout.trim() === "" ? {} : JSON.parse(result.stdout);
  return { ...output, context: output.hookSpecificOutput?.additionalContext ?? "", banner: output.systemMessage ?? "" };
};
const walk = (dir) => (existsSync(dir) ? readdirSync(dir, { withFileTypes: true }) : []).flatMap((entry) => (entry.isDirectory() ? walk(join(dir, entry.name)) : [join(dir, entry.name)]));
const state = (cwd) => Object.fromEntries(walk(join(cwd, ".litclaude")).sort().map((path) => [relative(cwd, path), readFileSync(path, "utf8")]));
const NOTE = /The user asks where this session stands or what to do now/u;

describe("plain questions, no lit", () => {
  const cwd = project();
  for (const prompt of phrases.plain_fires) {
    it(`fires: ${prompt}`, () => {
      const { context, banner } = hook(cwd, prompt);
      assert.match(context, NOTE);
      assert.equal(banner, "", "a plain question shows no banner");
      assert.doesNotMatch(context, /LIT IGNITED|Skill\(/u);
      assert.ok(context.includes(JSON.stringify(answerPath)), "names the answer file by its installed path");
      const typical = context.replace(plugin, "/Users/someone/.claude/plugins/cache/litclaude-ai/litclaude/99.99.99");
      assert.ok(Buffer.byteLength(typical) < 700, `${Buffer.byteLength(typical)} bytes`);
    });
  }
  for (const prompt of phrases.plain_stays_silent) {
    it(`stays silent: ${prompt}`, () => {
      assert.doesNotMatch(hook(cwd, prompt).context, NOTE);
    });
  }

  it("reads the whole prompt: anything left over, quoted, fenced or written by the host is silent", () => {
    for (const prompt of [
      "\"현재 상황은?\"", "> 현재 상황은?", "```\n현재 상황은?\n```", "내가 뭐하면 돼? `npm test`",
      "<task-notification>현재 상황은?</task-notification>", "<system-reminder>ETA?</system-reminder>",
      "[SYSTEM NOTIFICATION - NOT USER INPUT] 현재 상황은?",
      // Statements and commands that share the words.
      "기다려", "기다려.", "기다리면 돼", "지금은", "내가 해야하는 것은", "wait", "알려줘", "한글로", "ELI5", "", "???",
      "현재 상황은? 그리고 README 고쳐줘", "etage", "status codes", "progress bar", "다시 알려줘", "어디까지 했지", "다음 단계는 배포야",
      `${"현재 상황 ".repeat(60)}`,
    ]) assert.equal(isStatusQuestion(prompt), false, JSON.stringify(prompt));
    assert.equal(isStatusQuestion(undefined), false);
  });

  it("covers close variants the list does not name, so it is a grammar and not the list", () => {
    for (const prompt of ["지금 상황이 어때?", "이제 내가 뭘 해야 돼?", "제가 뭘 하면 될까요?", "언제쯤 끝나요?", "얼마나 더 걸려?", "남은 일은 뭐야?", "진행률은?", "얼마나 더 걸릴까?", "이제 뭐해야 하는 지 알려줄래?", "기다리면 되는거니?", "Current status with progress bar expression", "what do I need to do now?", "how much longer?", "Where are we now?", "What’s left?", "should I wait?"]) {
      assert.equal(isStatusQuestion(prompt), true, prompt);
    }
  });

  it("answers a long repetitive prompt without backtracking", () => {
    const started = performance.now();
    isStatusQuestion(`${"지금 내가 ".repeat(5000)}x`);
    isStatusQuestion(`${"지금 내가 ".repeat(25)}x`);
    assert.ok(performance.now() - started < 200);
  });
});

describe("lit now", () => {
  const cwd = project();
  for (const prompt of phrases.route_fires) {
    it(`fires: ${prompt}`, () => {
      const { context, banner } = hook(cwd, prompt);
      assert.equal(banner.match(/LIT IGNITED/gu)?.length, 1, "the usual banner, once");
      assert.ok(context.includes(readFileSync(answerPath, "utf8").trim()), "carries the answer text, so no file has to be opened");
      assert.doesNotMatch(context, /rewind\.mjs|<litclaude-skill-body|LITWORK MODE/u, "neither the collector nor the long lit-adhd body");
      assert.ok(Buffer.byteLength(context) < 9_500);
      assert.equal(explainRoute(prompt).ruleId, "phrase:lit-now");
    });
  }
  for (const prompt of phrases.route_does_not_fire) {
    it(`does not fire: ${prompt}`, () => {
      assert.equal(isStatusRoute(prompt), false);
      const { context } = hook(cwd, prompt);
      assert.doesNotMatch(context, NOTE);
      assert.match(context, /lit-loop|LITWORK MODE/u, "still an ordinary lit task");
    });
  }
  it("keeps `lit status` and near words where they were", () => {
    for (const prompt of ["lit status", "lit nowhere", "lit 지금 고쳐줘", "lit now `x`"]) assert.equal(isStatusRoute(prompt), false, prompt);
  });
});

// The range picks itself: this session's state once it has work, the cross-session card while it is fresh. The
// session's own transcript decides, because compaction and resume keep it (or copy it) and /clear starts another.
describe("fresh session or a session with work", () => {
  const typed = (content, extra = {}) => ({ type: "user", isSidechain: false, message: { role: "user", content }, ...extra });
  const reply = (text, model = "claude-x") => ({ type: "assistant", isSidechain: false, message: { role: "assistant", model, content: [{ type: "text", text }] } });
  const command = (name, args = "") => typed(`<command-message>${name.slice(1)}</command-message>\n<command-name>${name}</command-name>\n<command-args>${args}</command-args>`);
  const start = [{ type: "mode" }, { type: "attachment", attachment: { type: "hook_success" } }, typed("<local-command-caveat>x</local-command-caveat>", { isMeta: true })];
  const FRESH = {
    "no transcript yet": null,
    "an empty transcript": [],
    "only what the host wrote at the start": start,
    "only this question": [...start, typed("내가 뭐하면 돼?")],
    "after /clear, /model and a shell line": [...start, command("/clear"), typed("<local-command-stdout></local-command-stdout>"), command("/model"), typed("<bash-input>ls</bash-input>")],
    "asked twice in a row": [...start, typed("lit now"), reply("card"), typed([{ type: "tool_result", content: "x" }]), reply("card"), typed("What's next?")],
    "after the card's own words": [...start, typed("lit adhd"), reply("card"), command("/litclaude:lit-now"), reply("card")],
  };
  const WORK = {
    "a task and its answer": [...start, typed("fix the login"), reply("fixed")],
    "a task that was cut off before any answer": [...start, typed("fix the login"), typed("[Request interrupted by user]")],
    "a task typed as blocks, with a picture": [...start, typed([{ type: "image" }, { type: "text", text: "fix this" }])],
    "a command that did work": [...start, command("/litclaude:start-work", "plans/p.md"), reply("started")],
    "work first, then the question": [...start, typed("fix the login"), reply("fixed"), typed("lit now"), reply("state"), typed("ETA?")],
    "`go` after the card": [...start, typed("lit now"), reply("card"), typed("go"), reply("started")],
    "right after a compaction": [{ type: "system", subtype: "compact_boundary" }, typed("This session is being continued", { isCompactSummary: true })],
    "a resumed session": [{ type: "custom-title" }, typed("old task"), reply("old answer"), { type: "attachment", attachment: { type: "hook_success" } }],
  };
  const save = (records, tail = "") => {
    const path = join(temp, `t-${count++}.jsonl`);
    if (records) writeFileSync(path, records.map((record) => `${JSON.stringify(record)}\n`).join("") + tail);
    return path;
  };
  const cwd = project();
  const ASKS = ["lit now", "내가 뭐하면 돼?", "/litclaude:lit-now"];
  for (const [name, records] of Object.entries(FRESH)) {
    it(`fresh: ${name}`, () => {
      for (const ask of ASKS) {
        const { context, banner } = hook(cwd, ask, "user-prompt-submit", { transcript_path: save(records) });
        assert.match(context, ask === ASKS[1] ? /rewind\.mjs" --verdict --lang ko/u : /rewind\.mjs" --verdict --lang <ko if/u, ask);
        assert.doesNotMatch(context, NOTE);
        assert.doesNotMatch(context, /Skill\(lit-adhd\)|<litclaude-skill-body|lit-adhd\/SKILL\.md/u, "not the long body");
        assert.equal(/LIT IGNITED/u.test(banner), ask === "lit now", ask);
        if (ask === ASKS[1]) assert.ok(Buffer.byteLength(context.replace(plugin, "/Users/someone/.claude/plugins/cache/litclaude-ai/litclaude/99.99.99")) < 700);
      }
    });
  }
  for (const [name, records] of Object.entries(WORK)) {
    it(`has work: ${name}`, () => {
      for (const ask of ASKS) {
        const { context } = hook(cwd, ask, "user-prompt-submit", { transcript_path: save(records) });
        assert.match(context, NOTE, ask);
        assert.doesNotMatch(context, /rewind\.mjs/u, ask);
      }
    });
  }
  it("draws the card in the asker's language", () => {
    const card = (ask) => hook(cwd, ask, "user-prompt-submit", { transcript_path: save([]) }).context;
    for (const ask of ["What should I do now?", "lit now in English", "ETA? 영어로"]) assert.match(card(ask), /--lang en/u, ask);
    for (const ask of ["lit 지금", "Current status? ko-KR", "what's next in korean"]) assert.match(card(ask), /--lang ko/u, ask);
    assert.match(card("lit now"), /--lang <ko if you answer this user in Korean, else en>/u);
  });
  it("answers from the conversation when the transcript cannot settle it", () => {
    const has = (path) => sessionHasWork(path, () => false);
    assert.equal(has(undefined), true, "no path from the host");
    assert.equal(has(temp), true, "not a file");
    assert.equal(has(save([], `${"x".repeat(5 * 1024 * 1024)}`)), true, "past the read budget");
    assert.equal(has(save([], "{broken\n")), false, "a broken line is skipped");
    assert.equal(has(save([typed("고쳐줘 ".repeat(40_000))])), true, "a prompt longer than one read");
  });
  // One status skill: every word gets the same bytes, in a fresh session and in a session with work.
  const context = (ask, records) => hook(cwd, ask, "user-prompt-submit", { transcript_path: save(records) }).context;
  const banner = (ask) => hook(cwd, ask, "user-prompt-submit", { transcript_path: save([]) }).banner;
  const SESSIONS = { fresh: [], working: WORK["a task and its answer"] };
  const WORDS = ["lit now", "lit 지금", "lit 현황", "lit adhd", "lit rewind", "lit 어디까지", "lit 어디까지 했지?", "lit-now", "lit-adhd", "lit-rewind", "$lit-now", "$lit-adhd", "$lit-rewind", "litwork adhd"];
  const COMMANDS = ["/litclaude:lit-now", "/litclaude:lit-adhd", "/litclaude:lit-rewind", "/lit-adhd"];
  // The Hangul in a word settles the card's language; everything else must be byte for byte the same.
  const sameLang = (text) => text.replace(/--lang (?:ko|<ko if[^>]*>)/gu, "--lang X");
  for (const [name, records] of Object.entries(SESSIONS)) {
    it(`every status word gives the same answer in a ${name} session`, () => {
      const expected = sameLang(context("lit now", records));
      assert.match(expected, name === "fresh" ? /rewind\.mjs" --verdict/u : NOTE);
      for (const ask of [...WORDS, ...COMMANDS]) assert.equal(sameLang(context(ask, records)), expected, ask);
    });
    it(`a detail word opens the board in a ${name} session`, () => {
      const expected = sameLang(context("lit now 자세히", records));
      assert.match(expected, /rewind\.mjs" --brief --detail --lang X`/u);
      assert.doesNotMatch(expected, /Skill\(lit-adhd\)|<litclaude-skill-body/u);
      for (const word of [...WORDS.filter((ask) => !ask.includes("했지")), ...COMMANDS]) {
        for (const detail of ["자세히", "detail", "in detail", "per session", "자세히 보여줘"]) assert.equal(sameLang(context(`${word} ${detail}`, records)), expected, `${word} ${detail}`);
      }
    });
    it(`the collector's options reach it after any word in a ${name} session`, () => {
      for (const word of [...WORDS, ...COMMANDS]) {
        assert.match(context(`${word} --here --since 2d --max 5 --en`, records), /rewind\.mjs" --verdict --lang en --here --since 2d --max 5`/u, word);
        assert.match(context(`${word} detail --here`, records), /--brief --detail --lang .* --here`/u, word);
      }
    });
  }
  it("a language word alone does not change the range, and says which language", () => {
    for (const word of WORDS) {
      assert.match(context(`${word} --en`, SESSIONS.fresh), /--verdict --lang en`/u, word);
      assert.match(context(`${word} --en`, SESSIONS.working), NOTE, word);
      assert.match(context(`${word} 한국어로`, SESSIONS.fresh), /--verdict --lang ko`/u, word);
    }
  });
  it("banner and probe line say lit-now for every word", () => {
    for (const ask of WORDS) {
      assert.match(banner(ask), /LIT IGNITED · lit-now/u, ask);
      assert.match(context(ask, SESSIONS.fresh), /LIT IGNITED · lit-now/u, ask);
    }
  });
  it("a word with a task after it is an ordinary lit task, the same for each", () => {
    for (const word of ["now", "adhd", "rewind", "지금", "어디까지"]) {
      const text = context(`lit ${word} fix the login bug`, SESSIONS.fresh);
      assert.match(text, /lit-loop/u, word);
      assert.doesNotMatch(text, NOTE, word);
      assert.doesNotMatch(text, /rewind\.mjs/u, word);
    }
  });
  it("lit recap is nothing special any more", () => {
    for (const ask of ["lit recap", "lit adhd recap", "lit now recap", "lit 리캡"]) {
      const { context: text, banner: shown } = hook(cwd, ask, "user-prompt-submit", { transcript_path: save([]) });
      assert.match(shown, /LIT IGNITED · lit-loop/u, ask);
      assert.doesNotMatch(text, /rewind\.mjs|--recap|Skill\(lit-adhd\)/u, ask);
    }
    for (const ask of ["recap", "리캡", "litrecap", "$lit-recap", "/litclaude:lit-recap"]) {
      const { context: text, banner: shown } = hook(cwd, ask, "user-prompt-submit", { transcript_path: save([]) });
      assert.equal(shown, "", ask);
      assertNoWorkflowActivationContext(text, ask);
    }
    assert.equal(existsSync(join(plugin, "commands", "lit-recap.md")), false);
  });
});

describe("a question changes nothing", () => {
  const QUESTIONS = ["내가 뭐하면 돼?", "기다려?", "What's next?", "lit now"];
  // The rules-shown record and the probe-turn sweep belong to every prompt; a run, a question or a stack does not.
  const keep = (snapshot) => Object.fromEntries(Object.entries(snapshot).filter(([path]) => /boulder|start-work|workflow-stack|goal|adhd/u.test(path)));

  it("leaves a waiting plan question open, and yes still answers it", () => {
    for (const question of QUESTIONS) {
      const cwd = project();
      proposeGoal({ cwd, planArg: "plans/p.md" });
      const before = keep(state(cwd));
      const { context } = hook(cwd, question);
      assert.match(context, NOTE, question);
      assert.doesNotMatch(context, /LitClaude started start-work|LitClaude go:/u);
      assert.deepEqual(keep(state(cwd)), before, question);
      assert.match(hook(cwd, "yes").context, /LitClaude started start-work/u, question);
    }
  });

  it("leaves a waiting lit-loop goal question open", () => {
    for (const question of QUESTIONS) {
      const cwd = project();
      const offer = proposeLoopGoal({ cwd, check: "npm test", objective: "make the test pass", sessionId: "s-now" });
      assert.ok(offer.consent, offer.line);
      const before = keep(state(cwd));
      hook(cwd, question);
      assert.deepEqual(keep(state(cwd)), before, question);
      assert.match(hook(cwd, "yes").context, /approved the lit-loop goal/u, question);
    }
  });

  it("leaves a running start-work running, and the turn's end still drives it", () => {
    for (const question of QUESTIONS) {
      const cwd = project();
      assert.match(hook(cwd, "/litclaude:start-work plans/p.md").context, /LitClaude started start-work/u);
      const before = keep(state(cwd));
      const { context } = hook(cwd, question);
      assert.match(context, NOTE, question);
      assert.match(context, /go on/u, "tells the model to carry on in the same turn");
      assert.deepEqual(keep(state(cwd)), before, question);
      const stopped = hook(cwd, undefined, "stop", { stop_hook_active: false });
      assert.match(JSON.stringify(stopped), /Make the test pass/u, question);
    }
  });

  it("leaves a lit-loop on the workflow stack, so lit continue finds it", () => {
    const cwd = project();
    hook(cwd, "lit-loop fix the typo in README.md");
    const before = keep(state(cwd));
    for (const question of QUESTIONS) hook(cwd, question);
    assert.deepEqual(keep(state(cwd)), before);
    assert.match(hook(cwd, "lit continue").context, /lit-loop/u);
  });

  it("does not spend the skill plan's waiting question", () => {
    const cwd = project();
    const transcriptPath = join(cwd, "t.jsonl");
    const say = (text) => writeFileSync(transcriptPath, `${JSON.stringify({ type: "assistant", timestamp: new Date().toISOString(), message: { content: [{ type: "text", text }] } })}\n`);
    const stop = () => evaluateSkillPlanStop({ cwd, sessionId: "s-now", transcriptPath });
    recordSkillPlanTurn(cwd, { sessionId: "s-now", plan: { entries: [{ id: "lit-loop", plugin: null, primary: true }, { id: "debugging", plugin: null, installed: true }] } });
    say("Which file?");
    assert.equal(stop().why, "asked");
    for (const question of ["내가 뭐하면 돼?", "lit now"]) {
      hook(cwd, question);
      say("Pick a file.");
      assert.equal(stop().action, "allow", `${question}: the answer to it is not held for the plan's skills`);
    }
    hook(cwd, "src/a.js");
    say("Done.");
    assert.equal(stop().action, "block", "the real answer brings the plan back");
  });

  it("neighbouring words keep their routes", () => {
    const cwd = project();
    assert.match(hook(cwd, "handoff").context, /HANDOFF MODE ENABLED/u);
    assert.match(hook(cwd, "go").context, /LitClaude go:/u);
    assertNoWorkflowActivationContext(hook(cwd, "계속").context, "계속");
    assert.match(hook(cwd, "lit approve").context, /nothing|Nothing/u);
  });
});

describe("the answer text", () => {
  const text = readFileSync(answerPath, "utf8");
  it("is short and stands alone", () => {
    assert.ok(Buffer.byteLength(text) < 5_000, `${Buffer.byteLength(text)} bytes`);
    assert.doesNotMatch(text, /rewind|collector|SKILL\.md/u);
  });
  it("holds the parts, both examples and the traps", () => {
    for (const part of [/ten cells/u, /<<</u, /What you do now/u, /지금 할 일/u, /nothing, you can wait/u, /never (?:estimate|guess|invent)/iu, /read-only/iu, /commit ids/u, /go on/u, /`lit now detail`/u]) assert.match(text, part);
    for (const bar of text.match(/[█░]+/gu)) assert.equal([...bar].length, 10, bar);
  });
});
