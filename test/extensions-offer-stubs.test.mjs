import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";
import { agentFileBody } from "../plugins/litclaude/lib/agent-file/apply.mjs";
import { EXTENSION_SKILLS } from "../plugins/litclaude/lib/extensions-notice.mjs";
import { buildSkillPlan, skillPlanContext } from "../plugins/litclaude/lib/skill-plan.mjs";

// Extensions install from one y/N answer, in the session. Every same-name stub, its prompt-hook mode contract and
// the skill plan offer a missing extension with one question (default No). On an explicit yes the agent runs
// LitClaude's own `extensions install <plugin> --yes`, reads the installed SKILL.md from Claude Code's plugin
// cache and carries on; on no it installs and makes nothing and does not ask again. The user types no command.
const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const hookPath = join(root, "plugins", "litclaude", "bin", "litclaude-hook.js");
const hookSource = readFileSync(hookPath, "utf8");
const stub = (id) => readFileSync(join(root, "plugins", "litclaude", "skills", id, "SKILL.md"), "utf8");

test("every moved-skill stub offers its plugin with one y/N question and installs it itself on a yes", () => {
  assert.equal(Object.keys(EXTENSION_SKILLS).length, 10);
  for (const [id, plugin] of Object.entries(EXTENSION_SKILLS)) {
    const text = stub(id);
    const flat = text.replace(/\s+/gu, " ");
    assert.match(flat, /ask the user one y\/N question in their language \(AskUserQuestion when this session has it, else plain text; the default is No\)/u, `${id} asks`);
    assert.ok(flat.includes(`\`npx @litfamily/litclaude extensions install ${plugin} --yes\` yourself`), `${id} runs the install itself`);
    assert.ok(flat.includes(`~/.claude/plugins/cache/wjgoarxiv-skills/${plugin}/<version>/skills/${id}/SKILL.md`), `${id} names the installed path`);
    assert.ok(flat.includes("plugin-root variable (CLAUDE_PLUGIN_ROOT)") && !flat.includes("${CLAUDE_PLUGIN_ROOT}"), `${id} substitutes the plugin root, without a placeholder the host would expand`);
    assert.ok(flat.includes("carry on with the original request"), `${id} continues`);
    assert.ok(flat.includes("Claude Code's own permission prompt still applies"), `${id} keeps the host prompt`);
    assert.ok(flat.includes("No, or no clear answer: install nothing, make nothing in its place, and do not ask again this session."), `${id} no`);
    assert.ok(flat.includes("never call it installed"), `${id} failed install`);
    assert.ok(flat.includes("one question and one command for all of them"), `${id} several`);
    assert.ok(flat.includes("never deleting it"), `${id} same-name skill is never deleted`);
    assert.ok(!/Never run the install lines yourself/u.test(text), `${id} no longer hands the lines over`);
    assert.ok(!/the two install lines from "[^"]+" below, in a code block/u.test(text), `${id} no code block to copy`);
    assert.ok(flat.includes(`claude plugin install ${plugin}@wjgoarxiv-skills`), `${id} keeps the manual lines as the fallback`);
  }
});

test("every prompt-hook stub contract asks y/N and installs on a yes instead of giving the lines", () => {
  for (const [id, plugin] of Object.entries(EXTENSION_SKILLS)) {
    const contract = hookSource.split("\n").find((line) => line.startsWith(`  "${id}": "Mode contract:`)) ?? "";
    assert.ok(contract.includes("one y/N question in their language (default No)"), `${id} asks`);
    assert.ok(contract.includes(`On an explicit yes run \`npx @litfamily/litclaude extensions install ${plugin} --yes\` yourself`), `${id} installs`);
    assert.ok(contract.includes("read the SKILL.md path it prints"), `${id} reads the installed skill`);
    assert.ok(contract.includes("on no or no clear answer install nothing and do not ask again this session"), `${id} no`);
    assert.ok(!contract.includes("Never run the install lines yourself"), `${id} old hand-over`);
    assert.ok(!contract.includes(`then \`claude plugin install ${plugin}@wjgoarxiv-skills\`, then /reload-plugins`), `${id} no lines to copy`);
  }
});

test("a deck request with the decks plugin missing carries the offer in the hook context, within budget", () => {
  for (const prompt of ["lit 발표자료 만들어줘", "lit-pptx make a deck about our Q3 results"]) {
    const result = spawnSync(process.execPath, [hookPath, "user-prompt-submit"], {
      cwd: root, encoding: "utf8", input: JSON.stringify({ hook_event_name: "UserPromptSubmit", prompt, cwd: root }),
    });
    assert.equal(result.status, 0, result.stderr);
    const context = JSON.parse(result.stdout).hookSpecificOutput.additionalContext;
    assert.ok(context.includes("npx @litfamily/litclaude extensions install decks --yes"), prompt);
    assert.ok(Buffer.byteLength(context, "utf8") <= 4096, `${Buffer.byteLength(context, "utf8")} bytes`);
  }
});

test("a skill plan with missing extensions asks once for all of them, with one command", () => {
  const plan = buildSkillPlan({ primary: "lit-loop", companions: ["frontend-ui-ux", "lit-scientific-visualization", "lit-diagram-drawer"], installed: new Set() });
  const context = skillPlanContext(plan, new Set());
  assert.ok(context.includes("npx @litfamily/litclaude extensions install design figures --yes"), context);
  assert.equal(context.match(/extensions install/gu).length, 1, "one command for all");
  assert.match(context, /Ask the user once, y\/N \(default No\)/u);
  assert.doesNotMatch(context, /give its install line once/u);
});

test("the LitFamily block in CLAUDE.md carries the one-answer rule", () => {
  const body = agentFileBody("global");
  assert.match(body, /ask the user one y\/N question/u);
  assert.match(body, /extensions install <plugin> --yes/u);
});
