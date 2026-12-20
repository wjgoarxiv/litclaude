// Plan 2B group 8 (D-OC5, backlog 9.87, 2026-12-01): in a project with no detectable test command the model asks the
// goal question itself, after the RED step. In a one-shot run nobody answers, so the question must come with the
// work or after it and never end the turn before the work is done.
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdirSync, mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { after, describe, it } from "node:test";
import { fileURLToPath } from "node:url";

const root = fileURLToPath(new URL("..", import.meta.url));
const plugin = join(root, "plugins", "litclaude");
const temp = mkdtempSync(join(tmpdir(), "litclaude-goal-order-"));
after(() => rmSync(temp, { recursive: true, force: true }));

const loopContext = (name, prompt) => {
  const cwd = join(temp, name);
  mkdirSync(cwd, { recursive: true });
  const home = join(temp, `${name}-home`);
  const run = spawnSync(process.execPath, [join(plugin, "bin", "litclaude-hook.js"), "user-prompt-submit"], {
    cwd, encoding: "utf8", input: JSON.stringify({ hook_event_name: "UserPromptSubmit", session_id: `s-${name}-${process.pid}-${Date.now()}`, prompt, cwd }),
    env: Object.fromEntries(Object.entries({ ...process.env, HOME: home, CLAUDE_CONFIG_DIR: join(home, ".claude") }).filter(([key]) => key !== "CLAUDE_PROJECT_DIR")),
  });
  assert.equal(run.status, 0, run.stderr);
  return JSON.parse(run.stdout).hookSpecificOutput.additionalContext;
};

describe("the goal question never replaces the work of a one-shot run", () => {
  it("with no test command the hook tells the model to finish the work before it ends the reply on the question", () => {
    const context = loopContext("no-check", "lit loop add a divide function to calc.js");
    assert.match(context, /goal-propose\.mjs" --loop --check/u, "the model is the one to ask here");
    assert.match(context, /a check the project already has proves the objective, run/u, "no check is invented to set a goal");
    assert.match(context, /once the work is done \(the question never replaces it\), end your reply once with what it prints: the question, then its answer guide/u);
    assert.doesNotMatch(context, /\(after the RED test\), run [^;]*? and end your reply once/u, "no instruction ends the turn at the RED step");
  });

  it("the lit-loop skill says the same", () => {
    const skill = readFileSync(join(plugin, "skills", "lit-loop", "SKILL.md"), "utf8").replace(/\s+/gu, " ");
    assert.match(skill, /The script only prints, so keep going after it\. The question comes with the work or after it, never in place of it/u);
    assert.match(skill, /run your own RED check as ordinary work; once it has failed and a check the project already has proves the objective/u);
    assert.match(skill, /The script runs no check itself/u);
    assert.match(skill, /The Bash tool leaves it unset, so when this file came from Read instead of the Skill tool, write that folder's absolute path in its place/u);
    assert.match(skill, /If the call fails to run, carry on with the work/u);
    assert.match(skill, /finish the work in the same turn, then end the reply with the line it prints/u);
    assert.doesNotMatch(skill, /<objective>` and end the reply with the line it prints/u);
  });
});
