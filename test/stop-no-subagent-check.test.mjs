// Thin shell (2026-12-14): Stop never sends a finished session back for a subagent check. Benches showed the
// check doubled cost and time without raising the score; start-work keeps only its own `## Done when` command.
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { describe, it } from "node:test";

import { startWorkflowStage } from "../plugins/litclaude/lib/workflow-stage.mjs";
import { editPayload, receiptHarness, repoRoot, SID } from "./helpers/receipt-harness.mjs";

const stopOf = (h, extra = {}) => {
  const result = h.run("stop", { hook_event_name: "Stop", stop_hook_active: false, ...extra });
  assert.equal(result.status, 0, result.stderr);
  return result.stdout.trim() ? JSON.parse(result.stdout.trim()) : null;
};

describe("Stop sends no subagent check", () => {
  it("a lit-loop session that edited code ends without a block", () => {
    const h = receiptHarness();
    startWorkflowStage(h.project, { sessionId: SID, skill: "lit-loop" });
    const transcript = join(h.temp, "transcript.jsonl");
    writeFileSync(transcript, `${JSON.stringify({ type: "user", message: { role: "user", content: "lit build shelf.py" } })}\n`);
    h.run("post-tool-use", editPayload(join(h.project, "src", "a.js")));
    const out = stopOf(h, { transcript_path: transcript });
    assert.notEqual(out?.decision, "block", JSON.stringify(out));
  });

  it("a start-work run with every row ticked and a passing check closes on its first stop", () => {
    const h = receiptHarness();
    mkdirSync(join(h.project, "plans"), { recursive: true });
    writeFileSync(join(h.project, "ok.mjs"), "process.exit(0);\n");
    writeFileSync(join(h.project, "plans", "p.md"), "# P\n\n## TODOs\n\n- [x] 1. First\n\n## Done when\n\ncheck: `node ok.mjs`\n");
    const init = spawnSync(process.execPath, [join(repoRoot, "bin", "litclaude-ai.js"), "start-work", "init", "--plan", "plans/p.md",
      "--work-id", "work-1", "--session-id", SID, "--root", h.project, "--json", "--idempotency-key", "init-1",
      ...[`read:${h.project}`, `write:${h.project}`, `execute:${h.project}`, `test:${h.project}`].flatMap((grant) => ["--grant", grant])],
    { cwd: h.project, env: h.env, encoding: "utf8" });
    assert.equal(init.status, 0, init.stderr);
    h.run("post-tool-use", editPayload(join(h.project, "src", "a.js")));
    const out = stopOf(h);
    assert.match(out?.systemMessage ?? "", /is complete/u, JSON.stringify(out));
  });
});
