// Lost user data: planning asks for it, plan review sends a plan back without it, and no review, loop or security
// audit lowers or drops it on its own word. The same sentences must reach the app edition.
import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { describe, it } from "node:test";

const root = fileURLToPath(new URL("..", import.meta.url));
const flat = (path) => readFileSync(`${root}${path}`, "utf8").replace(/\s+/gu, " ");

for (const edition of ["plugins/litclaude", "plugins/litclaude-app"]) {
  const skill = (id) => flat(`${edition}/skills/${id}/SKILL.md`);
  describe(`data-loss wording in ${edition}`, () => {
    it("a plan names the data a new write can destroy, what happens then, and tries it", () => {
      const plan = skill("lit-plan");
      const rule = /7\. \*\*Data at risk\*\*:.*?not planned\./u.exec(plan)?.[0] ?? "";
      for (const part of ["write, replace or delete", "own data file", "another path or a link", "what happens then", "Verification try", "offered in the reply"]) assert.ok(rule.includes(part), part);
      assert.match(plan, /when in doubt, approve\. A todo that [^.]*\*\*Data at risk\*\*[^.]* is not a doubt: return ITERATE\./u);
    });

    it("plan review asks for it, and work review keeps a known problem at its severity", () => {
      const review = skill("review-work");
      assert.match(review, /names the user data it could destroy and what happens then, and its check tries it; a plan that leaves this out gets `ITERATE`/u);
      assert.match(review, /Lost user data is P0\. A finding keeps its severity when [^:]*: list it, marked `known`, until the code prevents it or the user said to leave it\. Naming a problem is not leaving it/u);
      assert.match(review, /Severity: P0 \([^)]*user data lost[^)]*CRITICAL[^)]*\), P1 \([^)]*MAJOR[^)]*\), or P2/u);
    });

    it("litwork cannot decline lost data or a security hole for citing no criterion", () => {
      assert.match(skill("litwork"), /Lost user data or a security hole always blocks, criterion or not, until it is fixed or the user says to leave it\./u);
      assert.doesNotMatch(skill("litwork"), /criterion-cited blocker/u);
    });

    it("only the user accepts a risk in a security audit", () => {
      assert.match(skill("autoresearch"), /Only the user can accept a risk/u);
    });
  });
}

it("the autoresearch adapter overrules the pinned source's coverage count", () => {
  assert.ok(existsSync(`${root}plugins/litclaude/vendor/autoresearch/skills/security/SKILL.md`));
  assert.match(flat("plugins/litclaude/skills/autoresearch/SKILL.md"), /`accepted-risk` or `wont-fix` without the user's word stays unaddressed/u);
});
