// 1.1.0 row 6: the verify-before-done nudge. With `verifyNudge` on, a Stop after a code edit with no check run
// since blocks once, in any session (lit or not), with a short reason. It never blocks twice for the same edit,
// never on a host re-entry, and stays silent for doc-only edits or when the setting is off (the default).
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { describe, it } from "node:test";

import { VERIFY_NUDGE_REASON } from "../plugins/litclaude/lib/receipt-gate.mjs";
import { editPayload, failingBash, passingBash, receiptHarness, repoRoot } from "./helpers/receipt-harness.mjs";

const nudgeHarness = ({ nudge } = {}) => {
  const h = receiptHarness();
  if (nudge !== undefined) {
    mkdirSync(h.env.LITCLAUDE_HOME, { recursive: true });
    writeFileSync(join(h.env.LITCLAUDE_HOME, "config.json"), `${JSON.stringify({ verifyNudge: nudge })}\n`);
  }
  const stop = (extra = {}) => {
    const result = h.run("stop", { hook_event_name: "Stop", stop_hook_active: false, ...extra });
    assert.equal(result.status, 0, result.stderr);
    return result.stdout.trim() ? JSON.parse(result.stdout.trim()) : null;
  };
  return { ...h, stop, edit: (path = join(h.project, "src", "a.js")) => h.run("post-tool-use", editPayload(path)) };
};

describe("verify-before-done nudge", () => {
  it("the reason is at most 160 bytes", () => {
    assert.ok(Buffer.byteLength(VERIFY_NUDGE_REASON) <= 160, VERIFY_NUDGE_REASON);
  });

  it("is off by default: an edit with no check stops quietly outside a lit session", () => {
    const h = nudgeHarness();
    h.edit();
    assert.equal(h.stop(), null);
  });

  it("when on, blocks once after a code edit with no check, without a lit session", () => {
    const h = nudgeHarness({ nudge: "on" });
    h.edit();
    assert.deepEqual(h.stop(), { decision: "block", reason: VERIFY_NUDGE_REASON });
    assert.equal(h.stop(), null, "the same edit is never nudged twice");
  });

  it("never blocks a Stop the host re-entered", () => {
    const h = nudgeHarness({ nudge: "on" });
    h.edit();
    assert.equal(h.stop({ stop_hook_active: true }), null);
  });

  it("a check run after the edit, passing or failing, is enough", () => {
    for (const run of [passingBash, failingBash]) {
      const h = nudgeHarness({ nudge: "on" });
      h.edit();
      h.run(run === failingBash ? "post-tool-use-failure" : "post-tool-use", run("npm test"));
      assert.equal(h.stop(), null, run.name);
    }
  });

  it("a new edit after the nudge earns one more nudge", () => {
    const h = nudgeHarness({ nudge: "on" });
    h.edit();
    assert.equal(h.stop()?.decision, "block");
    h.edit(join(h.project, "src", "b.js"));
    assert.equal(h.stop()?.decision, "block");
  });

  it("stays silent for doc-only edits", () => {
    const h = nudgeHarness({ nudge: "on" });
    h.edit(join(h.project, "README.md"));
    assert.equal(h.stop(), null);
  });

  it("`litclaude-ai config verifyNudge on|off` stores the setting", () => {
    const h = nudgeHarness();
    const cli = (...args) => spawnSync(process.execPath, [join(repoRoot, "bin", "litclaude-ai.js"), ...args], { env: h.env, encoding: "utf8" });
    const set = cli("config", "verifyNudge", "on");
    assert.equal(set.status, 0, set.stderr);
    assert.match(set.stdout, /VERIFY_NUDGE: on/u);
    assert.equal(JSON.parse(readFileSync(join(h.env.LITCLAUDE_HOME, "config.json"), "utf8")).verifyNudge, "on");
    assert.match(cli("config").stdout, /verifyNudge on/u);
    assert.notEqual(cli("config", "verifyNudge", "maybe").status, 0);
    assert.ok(existsSync(join(h.env.LITCLAUDE_HOME, "config.json")));
  });
});
