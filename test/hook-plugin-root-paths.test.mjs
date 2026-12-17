// 9.139: Claude Code expands `${CLAUDE_PLUGIN_ROOT}` in skill, command and agent Markdown and in hooks.json
// commands, never in hook additionalContext. A hook line that carries it makes the model run
// `node "/scripts/..."` and retry, so every hook text names the installed plugin folder itself.
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdirSync, mkdtempSync, readdirSync, readFileSync, realpathSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { after, describe, it } from "node:test";
import { fileURLToPath } from "node:url";

import { proposeGoal } from "../plugins/litclaude/scripts/goal-propose.mjs";

const repoRoot = fileURLToPath(new URL("..", import.meta.url));
const pluginRoot = join(repoRoot, "plugins", "litclaude");
const hookPath = join(pluginRoot, "bin", "litclaude-hook.js");
const temp = realpathSync(mkdtempSync(join(tmpdir(), "litclaude-plugin-root-")));
after(() => rmSync(temp, { recursive: true, force: true }));

const PLACEHOLDER = "${CLAUDE_PLUGIN_ROOT}";
let made = 0;
const project = (plan) => {
  made += 1;
  const root = join(temp, `p${made}`);
  mkdirSync(join(root, "plans"), { recursive: true });
  if (plan) writeFileSync(join(root, "plans", "p.md"), plan);
  return root;
};
const contextOf = (cwd, prompt) => {
  const result = spawnSync(process.execPath, [hookPath, "user-prompt-submit"], {
    cwd,
    encoding: "utf8",
    env: { PATH: process.env.PATH, HOME: join(temp, "home"), CLAUDE_CONFIG_DIR: join(temp, "home", ".claude"), LITCLAUDE_HUD_STATE_ROOT: join(temp, "hud"), LITCLAUDE_NO_UPDATE_CHECK: "1", NO_COLOR: "1" },
    input: JSON.stringify({ hook_event_name: "UserPromptSubmit", prompt, cwd, session_id: "s-root", prompt_id: `p-${made}` }),
  });
  assert.equal(result.status, 0, result.stderr);
  return JSON.parse(result.stdout).hookSpecificOutput?.additionalContext ?? "";
};
const script = (name) => join(pluginRoot, "scripts", name);

describe("hook context names the installed plugin folder, never the unexpanded placeholder", () => {
  it("lit-plan mode contract and review gate", () => {
    const context = contextOf(project(), "lit plan the migration with high accuracy");
    assert.match(context, /Review gate ARMED/u);
    assert.equal(context.includes(PLACEHOLDER), false);
    assert.ok(context.includes(`node "${script("scaffold-plan.mjs")}" <slug>`), "the lit-plan contract names the real scaffold-plan path");
    assert.ok(context.includes(`node "${script("scaffold-plan.mjs")}" <slug> --review-required`), "the review gate names the real path");
  });

  it("lit-loop goal line", () => {
    const context = contextOf(project(), "lit loop fix the parser bug");
    assert.match(context, /Native goal: LitClaude can set \/goal/u);
    assert.equal(context.includes(PLACEHOLDER), false);
    assert.ok(context.includes(`node "${script("goal-propose.mjs")}" --loop`));
  });

  it("goal edit answer", () => {
    const root = project("# P\ngoal: native\n\n## TODOs\n\n- [ ] 1. a\n\n## Done when\n\ncheck: `npm test`\n");
    const { consent } = proposeGoal({ cwd: root, planArg: "plans/p.md", sessionId: "s-root", run: () => ({ status: 1 }) });
    assert.equal(typeof consent?.condition, "string", "the question carries a goal, so `edit` is an answer");
    const context = contextOf(root, "edit");
    assert.match(context, /The user wants to edit the goal/u);
    assert.equal(context.includes(PLACEHOLDER), false);
    assert.ok(context.includes(`node "${script("goal-propose.mjs")}" plans/p.md`));
  });

  it("no hook-side source writes the placeholder into model-facing text", () => {
    const offenders = [];
    for (const dir of ["bin", "lib", "hooks"]) {
      for (const name of readdirSync(join(pluginRoot, dir), { recursive: true })) {
        if (!/\.(?:m?js)$/u.test(name)) continue;
        readFileSync(join(pluginRoot, dir, name), "utf8").split("\n").forEach((line, index) => {
          if (line.includes(PLACEHOLDER) && !/^\s*\/\//u.test(line)) offenders.push(`${dir}/${name}:${index + 1}`);
        });
      }
    }
    assert.deepEqual(offenders, []);
  });
});
