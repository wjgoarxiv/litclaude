// Hotfix 9.200 / 9.202 (2026-12-20): a route word picks a route only as a word of its own. Inside a path, a file
// name, a URL or a hyphen, underscore or dot joined name it never does.
import assert from "node:assert/strict";
import { describe, it } from "node:test";

import { explainRoute, findWorkflowTrigger } from "../plugins/litclaude/lib/route-match.mjs";

const disciplineOf = (prompt) => findWorkflowTrigger(prompt)?.discipline ?? null;

describe("a route word inside a name picks no route", () => {
  it("keeps lit continue with a path or file as lit-loop, not a named route", () => {
    assert.equal(disciplineOf("lit continue /x/2026-12-19-recap-readme/RESUME.md"), "lit-loop");
    assert.equal(disciplineOf("lit continue HANDOFF.md"), "lit-loop");
  });

  it("does not read review, plan or debug inside a path or file name", () => {
    assert.equal(disciplineOf("lit fix docs/review-notes.md"), "lit-loop");
    assert.equal(disciplineOf("lit fix src/review_work.mjs"), "lit-loop");
    assert.equal(disciplineOf("lit fix docs/plan.md"), "lit-loop");
    assert.equal(disciplineOf("lit fix tools/debug-helper.mjs"), "lit-loop");
  });

  it("still routes the words that stand alone", () => {
    assert.equal(disciplineOf("lit review the parser"), "review-work");
    assert.equal(disciplineOf("lit review-work the parser"), "review-work");
    assert.equal(disciplineOf("lit plan the migration"), "lit-plan");
    assert.equal(disciplineOf("lit debug the hang"), "debugging");
  });

  it("explains the same route for a name-shaped word", () => {
    assert.equal(explainRoute("lit fix docs/review-notes.md").route, "lit-loop");
  });
});

// The first fix blanked ordinary compounds and slash alternatives too. Each of these keeps the route it had at the
// release before the fix (HEAD e83a7e0, probed with that tree); only names lose theirs.
describe("ordinary compounds and slash alternatives keep their route", () => {
  it("keeps the route a compound word or a list of alternatives had", () => {
    for (const [prompt, route] of [
      ["lit code-review this PR", "review-work"],
      ["lit self-review my diff", "review-work"],
      ["lit re-plan this", "lit-plan"],
      ["lit 코드-리뷰 해줘", "review-work"],
      ["lit plan/review this", "review-work"],
      ["lit 리뷰/수정해줘", "lit-loop"],
      ["lit 계획/리뷰 해줘", "review-work"],
      ["lit review/plan this", "review-work"],
      ["lit 리뷰/계획 해줘", "lit-loop"],
    ]) assert.equal(disciplineOf(prompt), route, prompt);
  });

  // One slash rule: in the token right after `lit`, a first part that is a route word keeps the route the token had at
  // HEAD, whatever the other parts are; an extension, `://`, a backslash or an empty part makes it a path.
  it("keeps the route of a slash token right after lit that starts with a route word", () => {
    for (const [prompt, route] of [
      ["lit review/tidy this", "review-work"],
      ["lit review/fix this", "review-work"],
      ["lit plan/design this", "lit-plan"],
      ["lit debug/tidy the hang", "debugging"],
      ["lit plan/review this", "review-work"],
    ]) assert.equal(disciplineOf(prompt), route, prompt);
    for (const prompt of ["lit review/notes.md", "lit plan/x.md", "lit review//tidy this", "lit review/tidy\\x this"]) {
      assert.equal(disciplineOf(prompt), "lit-loop", prompt);
    }
    assert.equal(disciplineOf("lit fix docs/review"), "lit-loop", "elsewhere in the prompt the earlier rule stays");
    assert.equal(disciplineOf("lit fix review/tidy"), "lit-loop");
  });

  it("still sets a name aside", () => {
    for (const prompt of [
      "lit fix docs/review", "lit fix src/plan/index.ts", "lit fix plan-b.md", "lit fix my_review_notes", "lit fix https://x.y/review",
      "lit fix docs/plan/review", "lit fix docs/review-notes.md",
    ]) assert.equal(disciplineOf(prompt), "lit-loop", prompt);
  });
});

// Review of the first hotfix (L2-L4): each prompt keeps the route it had at HEAD e83a7e0 unless it is a name.
describe("hyphen compounds, bracket and colon forms, Hangul attached to a name, marked lit", () => {
  it("keeps the HEAD route of a hyphen compound", () => {
    for (const [prompt, route] of [
      ["lit review-and-fix this", "review-work"],
      ["lit post-merge-review this", "review-work"],
      ["lit plan-and-build this", "lit-plan"],
      ["lit step-by-step-plan for x", "lit-plan"],
      ["lit q3-plan for the launch", "lit-plan"],
      ["lit plan-b", "lit-plan"],
      ["lit plan-only", "lit-plan"],
      ["lit PR-12리뷰해줘", "review-work"],
      ["lit 1주차-계획 세워줘", "lit-plan"],
    ]) assert.equal(disciplineOf(prompt), route, prompt);
  });

  it("reads a route word before a bracket or a colon", () => {
    for (const prompt of ["lit review(src/a.ts)", "lit review:src/a.ts"]) assert.equal(disciplineOf(prompt), "review-work", prompt);
  });

  it("reads a Hangul route word attached to the end of a name", () => {
    for (const [prompt, route] of [
      ["lit src/a.ts리뷰해줘", "review-work"],
      ["lit a.ts리뷰해줘", "review-work"],
      ["lit 4.5.6리뷰해줘", "review-work"],
      ["lit API/DB계획 세워줘", "lit-plan"],
      ["lit v1.2계획 세워줘", "lit-plan"],
    ]) assert.equal(disciplineOf(prompt), route, prompt);
  });

  it("applies the one slash rule to a marked lit", () => {
    for (const prompt of ["$lit review/tidy this", "/lit review/tidy this", "lit: review/tidy this", "lit, review/tidy this"]) {
      assert.equal(disciplineOf(prompt), "review-work", prompt);
    }
  });
});

// The dot rule: a dot joins a name only when an ASCII letter, digit, `_` or `-` follows it.
describe("the dot rule", () => {
  it("keeps the HEAD route of a sentence dot", () => {
    assert.equal(disciplineOf("lit review.고쳐줘"), "review-work");
    assert.equal(disciplineOf("lit... fix this"), "lit-loop");
    assert.equal(disciplineOf("lit.고쳐줘"), "lit-loop");
  });

  it("sets a Hangul or ASCII file name aside for the bare route words", () => {
    assert.equal(disciplineOf("lit 코드리뷰.md 고쳐줘"), "lit-loop");
  });

  it("never routes a name with an extension, for every route word", () => {
    for (const prompt of [
      "lit research/notes.md", "lit comprehend.md", "lit crucible/notes.md", "lit brainstorm/notes.md", "lit hijack.md",
      "lit interview.md", "lit team.md", "lit adhd.md", "lit start-work.md", "lit workflow.md", "lit ultra-brainstorm.md",
      "lit review-work.md", "lit lit-crucible.md",
    ]) assert.equal(disciplineOf(prompt), "lit-loop", prompt);
    assert.equal(explainRoute("lit comprehend.md").route, "lit-loop");
    assert.equal(explainRoute("lit hijack.md").route, "lit-loop");
  });

  it("keeps the route words without an extension", () => {
    for (const [prompt, route] of [
      ["lit research the notes", "litresearch"],
      ["lit team up on this", "agent-team"],
      ["lit hijack this skill", "lit-hijack"],
      ["lit comprehend this diff", "lit-comprehend"],
      ["lit adhd", "lit-adhd"],
      ["lit research/notes", "litresearch"],
    ]) assert.equal(disciplineOf(prompt), route, prompt);
  });
});

// Second review (Z2-Z5).
describe("route words next to a comma or a Markdown link, and a very long token", () => {
  it("keeps the HEAD route of a word before a comma or a link", () => {
    for (const prompt of ["lit review,src/a.ts", "lit fix a.ts,review b.ts", "lit [review](src/a.ts)"]) assert.equal(disciplineOf(prompt), "review-work", prompt);
    assert.equal(disciplineOf("lit fix a.ts,b.ts"), "lit-loop");
    assert.equal(disciplineOf("lit fix review,docs/review-notes.md"), "review-work", "the word before the comma is read, the name after it is not");
  });

  it("does the work per token in linear time", () => {
    const longest = (make) => {
      const started = process.hrtime.bigint();
      disciplineOf(make());
      return Number(process.hrtime.bigint() - started) / 1e6;
    };
    // The limit is generous: the pattern that restarted at every character took 34 s for 100,000 dots.
    for (const [label, make] of [
      ["dots", () => `lit fix ${".".repeat(100000)}x`],
      ["parentheses", () => `lit fix ${")".repeat(100000)}x`],
      ["marks", () => `lit fix ${"!".repeat(100000)}x`],
      ["braces", () => `lit fix ${"}".repeat(100000)}x`],
      ["commas", () => `lit fix ${"a.ts,".repeat(20000)}x`],
      ["many tokens", () => `lit ${"review/tidy ".repeat(20000)}`],
    ]) assert.ok(longest(make) < 3000, `${label} must stay fast`);
  });
});

// Third review (M2-M4).
describe("links and other separators", () => {
  it("gives a link no route it did not have at HEAD", () => {
    assert.equal(disciplineOf("lit [research](src/a.ts)"), "lit-loop");
    assert.equal(disciplineOf("lit [team](src/a.ts)"), "lit-loop");
    for (const prompt of ["[start-work](src/a.ts)", "[review-work](src/a.ts)", "[lit-plan](src/a.ts)"]) assert.equal(disciplineOf(prompt), null, prompt);
    assert.equal(disciplineOf("lit [review](src/a.ts)"), "review-work");
  });

  it("keeps the HEAD route of a word before =, ; or [", () => {
    for (const [prompt, route] of [
      ["lit review=src/a.ts", "review-work"], ["lit review;src/a.ts", "review-work"], ["lit review[src/a.ts](#)", "review-work"],
      ["lit plan=src/a.ts", "lit-plan"], ["lit debug;src/a.ts", "debugging"], ["lit goal[src/a.ts](#)", "litgoal"],
    ]) assert.equal(disciplineOf(prompt), route, prompt);
    assert.equal(disciplineOf("lit fix https://x.y/p?q=review"), "lit-loop", "a URL stays one name");
  });
});
