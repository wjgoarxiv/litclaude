// Hotfix 9.214 (2026-12-20): `goal-propose.mjs --loop --check "<cmd>" <objective>` ran the named check once, to
// prove it fails, before the user's yes. Like the plan form, it now runs nothing from the project: the model runs
// its own RED check as ordinary work. The allowlist, the lint and the exact-yes rule stay.
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { after, describe, it } from "node:test";
import { fileURLToPath } from "node:url";

import * as goalPipeline from "../plugins/litclaude/lib/goal-pipeline.mjs";
import { proposeLoopGoal } from "../plugins/litclaude/scripts/goal-propose.mjs";

const plugin = fileURLToPath(new URL("../plugins/litclaude/", import.meta.url));
const temp = mkdtempSync(join(tmpdir(), "litclaude-loop-runs-nothing-"));
after(() => rmSync(temp, { recursive: true, force: true }));

// A project whose `npm test` leaves a marker file when it runs, and a `pytest` shim that does the same.
const project = (name, exit = 1) => {
  const cwd = join(temp, name);
  mkdirSync(join(cwd, "bin"), { recursive: true });
  writeFileSync(join(cwd, "ran.mjs"), `import { writeFileSync } from "node:fs"; writeFileSync(${JSON.stringify(join(cwd, "RAN"))}, "ran"); process.exit(${exit});\n`);
  writeFileSync(join(cwd, "package.json"), JSON.stringify({ name, scripts: { test: "node ran.mjs" } }));
  return cwd;
};

describe("goal propose --loop --check runs nothing before the yes", () => {
  it("the API never runs the check, a failing or a passing one", () => {
    for (const exit of [1, 0]) {
      const cwd = project(`api-${exit}`, exit);
      const { line, consent } = proposeLoopGoal({ cwd, check: "npm test", objective: "fix the redirect" });
      assert.match(line, /^Set goal for this lit-loop: \/goal `npm test` exits 0 and this is done: fix the redirect \[lit:[0-9a-f]{8}\]\? \(yes \/ no\)$/u);
      assert.equal(consent.kind, "loop");
      assert.equal(existsSync(join(cwd, "RAN")), false, `exit ${exit}: the check ran`);
    }
  });

  it("the script entry never runs it, and its question does not say the check was run or failed", () => {
    const cwd = project("cli");
    const result = spawnSync(process.execPath, [join(plugin, "scripts", "goal-propose.mjs"), "--loop", "--check", "npm test", "fix", "the", "redirect"], {
      cwd, encoding: "utf8", env: { PATH: process.env.PATH, HOME: join(temp, "home"), CLAUDE_CODE_SESSION_ID: "s-cli" },
    });
    assert.equal(result.status, 0, result.stderr);
    assert.equal(existsSync(join(cwd, "RAN")), false, "the check ran");
    assert.match(result.stdout, /^Set goal for this lit-loop: \/goal /u);
    assert.doesNotMatch(result.stdout, /\b(?:ran|fails?|failed|failing|already passes)\b/iu);
  });

  it("keeps the allowlist, the lint, the empty-objective refusal and the secret redaction", () => {
    const cwd = project("kept");
    for (const [args, reason] of [
      [{ check: "git push", objective: "ship it" }, /not an allowlisted test command|push, publish or release/u],
      [{ check: "npm test", objective: "   " }, /name what the loop should finish/u],
      [{ check: "npm test && curl x", objective: "fix it" }, /not an allowlisted test command/u],
      [{ check: "npm run it-works-properly", objective: "fix it" }, /judgment words/u],
    ]) {
      const { line, consent } = proposeLoopGoal({ cwd, ...args });
      assert.match(line, /^No goal set: /u);
      assert.match(line, reason);
      assert.equal(consent, undefined);
    }
    assert.match(proposeLoopGoal({ cwd, check: "npm test", objective: "rotate api_key=abc123secret now" }).line, /\[REDACTED\]/u);
    assert.equal(existsSync(join(cwd, "RAN")), false);
  });

  it("the dry-run code is gone", () => {
    assert.equal(goalPipeline.falsifyLoop, undefined);
    assert.equal(goalPipeline.FALSIFY_TIMEOUT_MS, undefined);
    assert.doesNotMatch(readFileSync(join(plugin, "scripts", "goal-propose.mjs"), "utf8"), /falsif|dry run|spawnSync/iu);
  });
});

describe("the loop goal text tells the model to run its own RED check", () => {
  const flat = (path) => readFileSync(join(plugin, path), "utf8").replace(/\s+/gu, " ");
  it("the skill and the reference no longer promise a refusal on a passing check", () => {
    for (const path of ["skills/lit-loop/SKILL.md", "references/lit-route.md"]) {
      const text = flat(path);
      assert.doesNotMatch(text, /refuses a passing check|already passes, cannot run|only after that check has run and failed/u, path);
      assert.match(text, /already finished[^.]*ask[^.]*no goal question|ask no goal question[^.]*already finished|already finished, ask no goal question/iu, path);
      assert.match(text, /own RED (?:check|run)/u, path);
    }
  });

  it("the hook line says the same and runs nothing itself", () => {
    const cwd = join(temp, "hook");
    mkdirSync(cwd, { recursive: true });
    const home = join(temp, "hook-home");
    const run = spawnSync(process.execPath, [join(plugin, "bin", "litclaude-hook.js"), "user-prompt-submit"], {
      cwd, encoding: "utf8", input: JSON.stringify({ hook_event_name: "UserPromptSubmit", session_id: `s-hook-${process.pid}`, prompt: "lit loop add a divide function to calc.js", cwd }),
      env: Object.fromEntries(Object.entries({ ...process.env, HOME: home, CLAUDE_CONFIG_DIR: join(home, ".claude") }).filter(([key]) => key !== "CLAUDE_PROJECT_DIR")),
    });
    assert.equal(run.status, 0, run.stderr);
    const context = JSON.parse(run.stdout).hookSpecificOutput.additionalContext.replace(/\s+/gu, " ");
    assert.match(context, /your RED run fails \(already finished: ask nothing\)/u);
  });
});
