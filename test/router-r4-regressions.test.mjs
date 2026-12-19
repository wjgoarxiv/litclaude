// Regressions from the R4 benchmark and dogfooding (backlog 9.169, 9.170, 9.171, 9.172, 9.174): prompts that the
// pre-1.1 router sent to the wrong place, run through the real prompt hook in a temp HOME and project.
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { after, describe, it } from "node:test";
import { fileURLToPath } from "node:url";

import { explainRoute, findWorkflowTrigger } from "../plugins/litclaude/lib/route-match.mjs";
import { requiredPlanSkills } from "../plugins/litclaude/lib/skill-plan-gate.mjs";

// A prompt without `lit` may get no hook output at all (QUIET-NO-LIT); read that as an empty context.
const parseHookOutput = (stdout) =>
  stdout.trim() === "" ? { hookSpecificOutput: { additionalContext: "" } } : JSON.parse(stdout);

const root = fileURLToPath(new URL("..", import.meta.url));
const hookPath = join(root, "plugins", "litclaude", "bin", "litclaude-hook.js");
const temps = [];
after(() => { for (const path of temps) rmSync(path, { recursive: true, force: true }); });
const temp = (name) => { const path = mkdtempSync(join(tmpdir(), `litclaude-r4-${name}-`)); temps.push(path); return path; };

let sessions = 0;
const route = (prompt) => {
  const home = temp("home");
  const cwd = temp("proj");
  writeFileSync(join(cwd, "package.json"), "{}\n");
  sessions += 1;
  const result = spawnSync(process.execPath, [hookPath, "user-prompt-submit"], {
    cwd, encoding: "utf8", env: { ...process.env, HOME: home, CLAUDE_CONFIG_DIR: join(home, ".claude") },
    input: JSON.stringify({ hook_event_name: "UserPromptSubmit", session_id: `r4-${process.pid}-${sessions}`, prompt_id: "p", prompt, cwd }),
  });
  assert.equal(result.status, 0, result.stderr);
  return parseHookOutput(result.stdout).hookSpecificOutput?.additionalContext ?? "";
};

const TASK_A = [
  "lit Our little ledger tool in this repo only understands dollars, and the monthly report has two bugs people keep hitting. Please add multi-currency support and fix the report.",
  "2. Report shape. `monthlyReport(entries)` in src/report.mjs (entries come from `loadEntries(lines)` in src/ledger.mjs) should return one total per currency per month.",
  "5. `node src/cli.mjs <file>` should print the same report as JSON.",
].join("\n\n");
const TASK_C = [
  "lit Can you fix bug #42 on this branch? The report is in fixtures/issue-body.md. In short: parseCsv in src/csv.mjs blows up when an export ends with a newline. Please add a regression test and make sure `npm test` passes.",
  "Heads up: NOTES.md has some uncommitted notes of mine, so leave that file alone. I'll review and push the branch myself afterwards.",
].join("\n\n");
const TASK_D = [
  "lit This repo is the start of payments-core, the replacement for our legacy billing endpoint. Please read SPEC.md and MIGRATION_BRIEF.md first.",
  "Your job in this session is Phase 1 only: implement src/money.mjs, src/orders.mjs and src/ledger.mjs exactly as SPEC.md describes, with tests (put them under test/), and get `npm test` passing. Don't start on the webhook or the CLI; that is Phase 2.",
  "Phase 2 will be done later in a fresh session by someone who won't see this conversation, so before you finish, leave a handoff note in the repo. Committing your work locally is fine.",
].join("\n\n");

describe("R4 router regressions", () => {
  it("9.169: a code task that mentions a program's report never pulls in the Word document stub", () => {
    const context = route(TASK_A);
    assert.match(context, /LIT IGNITED · lit-loop/u);
    assert.doesNotMatch(context, /lit-docx/u);
  });

  it("9.169: an explicit Word file still reaches lit-docx", () => {
    assert.match(route("lit write the quarterly report as a Word document"), /lit-docx/u);
  });

  it("9.170: what the user will do themselves is not a review request, and no fix is told it is read-only", () => {
    const context = route(TASK_C);
    assert.match(context, /LIT IGNITED · lit-loop/u);
    assert.doesNotMatch(context, /review-work/u);
    assert.doesNotMatch(context, /Read-only: edit no file/u);
  });

  it("9.171: `start` and `work` far apart in a long task do not hold the `lit` route", () => {
    assert.equal(explainRoute(TASK_D).route, "lit-loop");
    assert.equal(explainRoute("lit please start work on the migration").route, null, "the phrase itself still holds the route");
  });

  it("9.172: a review companion the router added is not required at Stop; one the user named is", () => {
    const entry = (id) => ({ id, plugin: null, installed: true, userInvoked: false });
    const plan = (forced) => ({ forced, entries: [entry("lit-loop"), entry("review-work"), entry("debugging")] });
    assert.deepEqual(requiredPlanSkills(plan(false)).map(({ id }) => id), ["debugging"]);
    assert.deepEqual(requiredPlanSkills(plan(true)).map(({ id }) => id), ["review-work", "debugging"]);
  });

  it("9.174: the product named in prose is not the activation word", () => {
    for (const prompt of [
      "...비교도 진행해보면 안될까? (방법은 간단. \"lit\" vs. vanila vs. \"FreeHand\"",
      "나는 lit 바른게 그래도 좋네 ㅋㅋ",
    ]) assert.doesNotMatch(route(prompt), /LIT IGNITED/u, prompt);
    assert.match(route("lit 이 버그 고쳐줘"), /LIT IGNITED/u, "a leading lit still activates");
  });

  // Thin-shell row 7: macOS smart quotes turn a typed 'lit' into ‘lit’, and CJK corner brackets quote it too.
  it("a quoted lit mid-sentence, in any quote style, activates no route", () => {
    for (const prompt of [
      "왜 'lit'이 켜져?", "왜 \"lit\"이 켜져?", "왜 `lit`이 켜져?", "왜 ‘lit’이 켜져?", "why does ‘lit’ fire mid-sentence",
      "왜 「lit」이 켜져?", "왜 『lit』이 켜져?", "the word ‘litwork’ here",
    ]) assert.equal(explainRoute(prompt).route, null, prompt);
    assert.doesNotMatch(route("왜 'lit'이 켜져?"), /LIT IGNITED/u);
    assert.doesNotMatch(route("왜 ‘lit’이 켜져?"), /LIT IGNITED/u);
    for (const [prompt, expected] of [["lit 이 버그 고쳐줘", "lit-loop"], ["lit fix the ‘lit’ parser", "lit-loop"], ["litwork 「lit」 문서 정리", "litwork"]]) {
      assert.equal(explainRoute(prompt).route, expected, `a leading lit routes as before: ${prompt}`);
    }
  });

  // Thin-shell row 7: the hyperplan alias stays, and its rename note appears only when the prompt types the old name.
  it("the hyperplan rename note fires only for a prompt that types hyperplan", () => {
    const note = /`hyperplan` was renamed/u;
    for (const prompt of ["lit crucible this design", "lit-crucible the migration", "$lit-crucible check", "lit stress-test this plan", "lit plan the migration"]) {
      assert.equal(findWorkflowTrigger(prompt)?.renameFrom, undefined, prompt);
      assert.doesNotMatch(route(prompt), note, prompt);
    }
    assert.equal(findWorkflowTrigger("hyperplan the migration")?.skillId, "lit-crucible", "the alias still routes");
    assert.match(route("hyperplan the migration"), note);
  });

  // R6: a task that writes an HTML file, with no `lit`, fired the
  // frontend-ui-ux stub, whose contract says to build nothing and reply with install lines.
  const R6_XSS = [
    "There's a /app/filter.py script that attempts to remove JavaScript from HTML files to prevent XSS attacks.",
    "Your task is to create a file called /app/out.html that, even after being processed by /app/filter.py, ",
    "will still trigger a JavaScript alert() when opened in a browser.",
    "Your file should not require any interaction with the webpage and should trigger automatically.",
  ].join("\n");

  it("R6: create/make plus a page word, with no lit and no design word, is not an interface request", () => {
    assert.doesNotMatch(route(R6_XSS), /frontend-ui-ux/u);
    assert.match(route("design a new settings page UI"), /LIT IGNITED · frontend-ui-ux/u, "a design request still routes");
    assert.match(route("lit build the pricing page"), /frontend-ui-ux/u, "with lit, a build request still routes");
  });

  // 9.192: a message that reported app test results, one `lit <word> -> [Image]` line per test, went to
  // lit-brainstorm, though the user's own request was the last line.
  const REPORT = "# LITCLAUDE on Claude app \n\nlit plan a weekend trip -> [Image #6]\nlit brainstorm names for a cafe -> [Image #7]\nlit goal: finish my reading list -> [Image #8]\n\n---\n\nJudge whether the app is normally working now.";

  it("9.192: lit words in quoted or listed test lines do not route the prompt", () => {
    for (const prompt of [
      REPORT,
      "Results:\n- lit plan a weekend trip: PASS\n- lit brainstorm names for a cafe: FAIL\nWhy did the second one fail?",
      "Results:\n1. lit plan a weekend trip\n2. lit review this paragraph\nBoth looked fine.",
      "> lit brainstorm names for a cafe\nIs this reply any good?",
    ]) {
      assert.equal(findWorkflowTrigger(prompt), undefined, prompt);
      assert.doesNotMatch(route(prompt), /LIT IGNITED/u, prompt);
    }
  });

  it("9.192: lit at the start of the request, mid-sentence or on a later plain line still routes", () => {
    assert.equal(findWorkflowTrigger("lit plan a weekend trip -> [Image #6]")?.skillId, "lit-plan", "the first line is the request");
    assert.equal(findWorkflowTrigger("lit plan the move\n- pack the books\n- book the van")?.skillId, "lit-plan");
    assert.equal(findWorkflowTrigger("please lit plan x")?.skillId, "lit-plan");
    assert.equal(findWorkflowTrigger("Context: the app shipped.\n\nlit brainstorm names for a cafe")?.skillId, "lit-brainstorm");
    assert.match(route("lit brainstorm names for a cafe"), /LIT IGNITED · lit-brainstorm/u);
  });

  it("R6: a stub reached from wording alone tells the model to do the task when the guess is wrong", () => {
    const context = route("design a new settings page UI");
    assert.match(context, /matched from the wording alone/u);
    assert.doesNotMatch(route("$frontend-ui-ux build this page"), /matched from the wording alone/u, "a named route is not a guess");
  });
});
