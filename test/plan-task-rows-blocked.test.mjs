// 1.1.1 hotfix (backlog 9.191 c): a row whose note says "Committed abc. BLOCKED: …" waits on the user, so the Stop
// continuation stops naming it as the next task. A BLOCKED: word inside a sentence or in backticks is no marker.
import assert from "node:assert/strict";
import { describe, it } from "node:test";

import { parsePlanTaskRows } from "../plugins/litclaude/lib/plan-task-rows.mjs";

const rows = (body) => Object.fromEntries(parsePlanTaskRows(`# P\n\n## TODOs\n\n${body}\n`).map(({ text, blocked }) => [text, Boolean(blocked)]));

describe("BLOCKED: markers under a plan row", () => {
  it("a body line that starts with BLOCKED: marks the row", () => {
    assert.equal(rows("- [ ] 1. A\n  BLOCKED: waiting on the user")["1. A"], true);
  });

  it("a BLOCKED: after a finished sentence in a body line marks the row", () => {
    const parsed = rows("- [ ] 1. A\n  Committed 4e2775b. BLOCKED: the guard holds the test run.\n- [ ] 2. B\n  Docs written (README). BLOCKED: after row 3.");
    assert.equal(parsed["1. A"], true);
    assert.equal(parsed["2. B"], true);
  });

  it("a BLOCKED: inside a sentence or in backticks does not", () => {
    const parsed = rows("- [ ] 1. A\n  If it fails, write BLOCKED: and the reason.\n- [ ] 2. B\n  Failure branch: BLOCKED: never here.\n- [ ] 3. C\n  Done. Add a `BLOCKED: <reason>` line when stuck.\n- [ ] 4. D\n  Run it, e.g. BLOCKED: if stuck.\n- [ ] 5. E\n  See (notes) IMPOSSIBLE: x");
    assert.equal(parsed["1. A"], false);
    assert.equal(parsed["2. B"], false);
    assert.equal(parsed["3. C"], false);
    assert.equal(parsed["4. D"], false, "an abbreviation is not a sentence end");
    assert.equal(parsed["5. E"], false, "a closing bracket is not a sentence end");
  });
});
