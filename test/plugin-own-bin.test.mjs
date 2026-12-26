import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { chmodSync, existsSync, mkdirSync, mkdtempSync, readFileSync, realpathSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { delimiter, join } from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";

import { evaluateAutoloop } from "../plugins/litclaude/lib/litgoal/autoloop.mjs";

// Backlog 9.133: a `litclaude-ai` earlier on PATH than the plugin's bin/ (a global npm copy) answers
// instead of the plugin's own entry, and an older one rejects newer flags. Every call the model runs
// from a skill, a command or a hook message therefore names the plugin's own bin by path.

const repoRoot = fileURLToPath(new URL("..", import.meta.url));
const pluginRoot = join(repoRoot, "plugins", "litclaude");
const ownBin = join(pluginRoot, "bin", "litclaude-ai");
const hookPath = join(pluginRoot, "bin", "litclaude-hook.js");
const rootCli = join(repoRoot, "bin", "litclaude-ai.js");

const SERVED = "litgoal|start-work-next|start-work|workflow-stage|agent-file|rewind";
const FILES = [
  ...["litgoal", "start-work", "lit-loop", "lit-crucible", "review-work", "lit-init", "lit-adhd"].map((id) => join(pluginRoot, "skills", id, "SKILL.md")),
  ...["litgoal", "start-work", "lit-adhd", "lit-now", "lit-rewind"].map((id) => join(pluginRoot, "commands", `${id}.md`)),
];
const OWN_FORM = '"${CLAUDE_PLUGIN_ROOT}/bin/litclaude-ai"';

test("9.133: no skill or command runs a served subcommand through a bare litclaude-ai on PATH", () => {
  const bare = new RegExp(`(?<![\\w/"-])litclaude-ai (?:${SERVED})\\b`, "gu");
  for (const file of FILES) {
    const text = readFileSync(file, "utf8");
    assert.deepEqual(text.match(bare) ?? [], [], file);
    assert.ok(text.includes(OWN_FORM), `${file} names the plugin's own bin`);
  }
});

test("9.133: the documented path-form commands run the plugin's own entry with an older litclaude-ai first on PATH", () => {
  const fake = realpathSync(mkdtempSync(join(tmpdir(), "litclaude-old-global-")));
  const project = realpathSync(mkdtempSync(join(tmpdir(), "litclaude-own-bin-")));
  try {
    writeFileSync(join(fake, "litclaude-ai"), "#!/bin/sh\necho OLD-GLOBAL\nexit 9\n");
    chmodSync(join(fake, "litclaude-ai"), 0o755);
    mkdirSync(join(project, ".git"));
    const env = { ...process.env, PATH: [fake, join(process.execPath, "..")].join(delimiter), LITCLAUDE_DISABLE_UPDATE_CHECK: "1" };
    const subcommands = new Set();
    for (const file of FILES) {
      for (const [, sub] of readFileSync(file, "utf8").matchAll(new RegExp(`${OWN_FORM.replace(/[$.{}]/gu, "\\$&")} (${SERVED})\\b`, "gu"))) subcommands.add(sub);
    }
    assert.ok(subcommands.has("litgoal") && subcommands.has("start-work") && subcommands.has("workflow-stage") && subcommands.has("rewind"), [...subcommands].join(","));
    assert.equal(spawnSync("litclaude-ai", ["litgoal", "--help"], { cwd: project, encoding: "utf8", env }).stdout.trim(), "OLD-GLOBAL", "the bare name does reach the older copy here");
    for (const sub of subcommands) {
      const result = spawnSync(ownBin, [sub, "--help"], { cwd: project, encoding: "utf8", env });
      assert.equal(result.status, 0, `${sub}: ${result.stderr}`);
      assert.doesNotMatch(result.stdout, /OLD-GLOBAL/u, sub);
    }
  } finally {
    rmSync(fake, { recursive: true, force: true });
    rmSync(project, { recursive: true, force: true });
  }
});

test("9.133: the start-work guard lets the quoted path form of the plugin's own bin through", () => {
  const root = realpathSync(mkdtempSync(join(tmpdir(), "litclaude-own-bin-gate-")));
  try {
    mkdirSync(join(root, "plans"));
    writeFileSync(join(root, "plans", "approved.md"), "# Approved\n\n## TODOs\n\n- [ ] Ship safely\n");
    const init = spawnSync(process.execPath, [rootCli, "start-work", "init", "--plan", "plans/approved.md", "--work-id", "work-1", "--session-id", "session-root",
      "--grant", `read:${root}`, "--grant", `write:${root}`, "--grant", `execute:${root}`, "--idempotency-key", "init-1", "--root", root, "--json"], { cwd: root, encoding: "utf8" });
    assert.equal(init.status, 0, init.stderr);
    let n = 0;
    for (const tail of [
      "workflow-stage main plan --verdict crucible=pass",
      "start-work status --json",
      "litgoal status --json",
      "rewind --verdict --lang en",
      "start-work progress --work-id work-1 --session-id session-root --expected-revision 1 --idempotency-key p-1 --json",
    ]) {
      n += 1;
      const command = `"${ownBin}" ${tail}`;
      const result = spawnSync(process.execPath, [hookPath, "pre-tool-use"], {
        cwd: root,
        encoding: "utf8",
        input: JSON.stringify({ cwd: root, hook_event_name: "pre-tool-use", session_id: "session-root", prompt_id: `p-${n}`, tool_use_id: `t-${n}`, tool_name: "Bash", tool_input: { command } }),
      });
      assert.equal(result.status, 0, result.stderr);
      assert.equal(result.stdout, "", `allowed: ${command}`);
    }
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});

test("9.133: the litgoal autoloop block reason names the plugin's own bin, not a bare litclaude-ai", () => {
  const state = { status: "active", autoloop: true, objective: "ship it", criteria: [{ id: "criterion-1", status: "pending", description: "check" }] };
  const { action, reason } = evaluateAutoloop({ env: {}, state, autoloopState: null });
  assert.equal(action, "block");
  assert.ok(existsSync(ownBin));
  assert.match(reason, new RegExp(`"${ownBin.replace(/[.*+?^${}()|[\]\\]/gu, "\\$&")}" litgoal record-evidence`, "u"));
  assert.doesNotMatch(reason, /(?<![\w/"-])litclaude-ai litgoal/u);
});

test("9.133: the status note does not send the model to a bare litclaude-ai rewind", () => {
  const cwd = realpathSync(mkdtempSync(join(tmpdir(), "litclaude-own-bin-adhd-")));
  try {
    const result = spawnSync(process.execPath, [hookPath, "user-prompt-submit"], {
      cwd,
      encoding: "utf8",
      env: { ...process.env, HOME: join(cwd, "home"), CLAUDE_CONFIG_DIR: join(cwd, "home", ".claude"), LITCLAUDE_DISABLE_UPDATE_CHECK: "1" },
      input: JSON.stringify({ cwd, hook_event_name: "UserPromptSubmit", session_id: "own-bin-adhd", prompt: "lit adhd", transcript_path: join(cwd, "fresh-session.jsonl") }),
    });
    assert.equal(result.status, 0, result.stderr);
    const context = JSON.parse(result.stdout).hookSpecificOutput.additionalContext;
    assert.match(context, /rewind\.mjs/u);
    assert.doesNotMatch(context, /Run `litclaude-ai rewind`/u);
  } finally {
    rmSync(cwd, { recursive: true, force: true });
  }
});
