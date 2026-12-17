// Thin-shell row 6: per-call and per-turn text cut where it buys no safety. Each test pins what the cut must keep.
// The lit-loop route no longer asks for a Skill load before every task: a small task goes by the mode contract, which
// now carries the skill's one boundary line.
// The Stop continuation drops a sentence that told the model nothing it could act on.
import assert from "node:assert/strict";
import { execFileSync, spawnSync } from "node:child_process";
import { mkdirSync, mkdtempSync, readFileSync, realpathSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { after, before, describe, it } from "node:test";
import { fileURLToPath } from "node:url";

import { handleStartWorkStop, initializeStartWork } from "../plugins/litclaude/lib/start-work-lifecycle.mjs";

const repoRoot = fileURLToPath(new URL("..", import.meta.url));
const hookPath = join(repoRoot, "plugins", "litclaude", "bin", "litclaude-hook.js");

let temp;
let env;
let counter = 0;
before(() => {
  temp = realpathSync(mkdtempSync(join(tmpdir(), "litclaude-row6-")));
  env = {
    PATH: process.env.PATH,
    HOME: join(temp, "home"),
    LITCLAUDE_HOME: join(temp, "lit-home"),
    CLAUDE_HOME: join(temp, "claude-home"),
    CLAUDE_CONFIG_DIR: join(temp, "claude-config"),
    LITCLAUDE_HUD_STATE_ROOT: join(temp, "hud-state"),
    LITCLAUDE_NO_UPDATE_CHECK: "1",
    LITCLAUDE_NO_AUTO_UPDATE: "1",
    NO_UPDATE_NOTIFIER: "1",
    NO_COLOR: "1",
  };
  mkdirSync(env.HOME, { recursive: true });
});
after(() => rmSync(temp, { recursive: true, force: true }));

const routeContext = (prompt) => {
  const cwd = join(temp, `proj-${counter++}`);
  mkdirSync(cwd, { recursive: true });
  writeFileSync(join(cwd, "package.json"), "{}\n");
  const input = { hook_event_name: "UserPromptSubmit", cwd, session_id: `row6-${counter++}`, prompt, prompt_id: `p${counter++}` };
  const result = spawnSync(process.execPath, [hookPath, "user-prompt-submit"], { cwd, env, encoding: "utf8", input: JSON.stringify(input) });
  assert.equal(result.status, 0, result.stderr);
  return JSON.parse(result.stdout).hookSpecificOutput.additionalContext;
};

describe("row 6: the lit-loop route asks for its Skill load only when the work needs it", () => {
  it("names the installed lit-loop entrypoint for multi-step, risky or long work, not before every task", () => {
    const context = routeContext("lit fix the typo in README.md");
    assert.match(context, /Load this exact installed entrypoint "[^"]+\/skills\/lit-loop\/SKILL\.md" as Skill\(litclaude:lit-loop\) for multi-step, risky or long work/u);
    assert.match(context, /a small task needs only the mode contract above/u);
    assert.doesNotMatch(context, /lit-loop\/SKILL\.md" before acting/u);
    assert.match(context, /Never load another cached version\./u);
  });

  it("keeps the loop discipline and the skill's boundary line in the always-on mode contract", () => {
    const context = routeContext("lit fix the typo in README.md");
    assert.match(context, /Stop only when verified done or BLOCKED/u);
    assert.match(context, /Never commit, push, publish or tag unasked\./u);
  });

  // A one-file fix does not need Skill(debugging) and its full procedure.
  it("lets a small task skip the test-first procedure and other skill loads", () => {
    const context = routeContext("lit fix the typo in README.md");
    assert.match(context, /A small task: do it directly, run its own check once, and load no other skill\./u);
    assert.doesNotMatch(context, /Define checkable success criteria before coding/u);
    assert.match(context, /Before multi-step work, a goal, Dynamic workflow or subagent lane, read "[^"]+\/references\/lit-route\.md"/u);
    const route = readFileSync(new URL("../plugins/litclaude/references/lit-route.md", import.meta.url), "utf8");
    assert.match(route, /Define checkable success criteria before coding, use RED->GREEN tests/u);
  });

  it("leaves the other routes' load-first pointer alone", () => {
    assert.match(routeContext("lit-plan fix the typo in README.md"), /lit-plan\/SKILL\.md" before acting, as Skill\(litclaude:lit-plan\)/u);
  });
});

describe("row 6: the start-work Stop continuation is short and keeps what the run needs", () => {
  it("names the next row, the BLOCKED and IMPOSSIBLE way out and the no-asking rule, and nothing else fixed", () => {
    const root = join(realpathSync(mkdtempSync(join(tmpdir(), "litclaude-row6-stop-"))), "project");
    try {
      mkdirSync(join(root, "plans"), { recursive: true });
      writeFileSync(join(root, "plans", "p.md"), "# P\n\n## TODOs\n\n- [ ] 1. First\n- [ ] 2. Second\n");
      execFileSync("git", ["init", "-q"], { cwd: root });
      initializeStartWork(root, { plan: "plans/p.md", workId: "work-6", sessionId: "owner", idempotencyKey: "i", grants: [`read:${root}`, `write:${root}`] });
      const { output } = handleStartWorkStop(root, { session_id: "owner", prompt_id: "p1", stop_hook_active: false, cwd: root });
      assert.equal(output.decision, "block");
      const reason = output.reason;
      assert.match(reason, /Continue work work-6 with next top-level task: 1\. First\./u);
      assert.match(reason, /`BLOCKED: <reason>`/u);
      assert.match(reason, /`IMPOSSIBLE: <reason>`/u);
      assert.match(reason, /do not end the turn to ask/u);
      assert.doesNotMatch(reason, /comes back here/u);
      // The fixed text, without the work id, the row and the same-state prefix: 335 bytes before row 6.
      const fixed = reason.replace("no row changed since the last stop. ", "").replace("work-6", "").replace("1. First", "");
      assert.ok(Buffer.byteLength(fixed) <= 250, `${Buffer.byteLength(fixed)} fixed bytes: ${fixed}`);
    } finally {
      rmSync(dirname(root), { recursive: true, force: true });
    }
  });
});
