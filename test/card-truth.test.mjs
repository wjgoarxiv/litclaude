// Hotfix 9.207-9.209 (2026-12-20), checked in LitClaude: (1) one file edit counts as one tool; (2) after the last
// criterion passes and before the goal is closed, the map stays on its last reached step; (3) after a finished run
// the Stop line and the card tell the same story and nothing says running. LitClaude held all three; these pin it.
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdirSync, mkdtempSync, realpathSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";

import { noteLoopCall } from "../plugins/litclaude/lib/mod/view.mjs";
import { diskHost, runHook } from "./helpers/disk-host.mjs";

const SESSION = "card-truth-session";
const cliPath = fileURLToPath(new URL("../bin/litclaude-ai.js", import.meta.url));

test("one file edit is one step, and a todo write is one more", () => {
  const once = noteLoopCall({}, "main", { tool: "Edit", file_path: "/p/README.md" }, {});
  assert.equal(once.main.steps, 1);
  assert.equal(once.main.last, "Edit README.md");
  const twice = noteLoopCall(once, "main", { tool: "TodoWrite", todos: [{ status: "completed" }] }, {});
  assert.equal(twice.main.steps, 2);
});

const goalFile = (status, criteria) => JSON.stringify({
  version: 1, objective: "fix it", status, autoloop: false,
  criteria: criteria.map((state, index) => ({ id: `c${index + 1}`, description: `criterion ${index + 1}`, status: state, evidence: [] })),
  blockers: [], steering: [], checkpoints: [], createdAt: new Date().toISOString(), updatedAt: new Date().toISOString(),
});

test("the last criterion passing before the goal closes leaves the map on VERIFY, and the closed goal finishes it", async () => {
  const project = realpathSync(mkdtempSync(join(tmpdir(), "litclaude-card-truth-loop-")));
  const env = { ...process.env, LITCLAUDE_HUD_STATE_ROOT: join(project, ".hud"), LITCLAUDE_DISABLE_UPDATE_CHECK: "1" };
  try {
    for (const dir of [".git", "test", "src", join(".litclaude", "litgoal")]) mkdirSync(join(project, dir), { recursive: true });
    const goals = join(project, ".litclaude", "litgoal", "goals.json");
    const host = await diskHost(project, SESSION);
    await host.fire("session.start", {});
    await host.fire("turn.start", {});
    await host.tool(env, "Skill", { skill: "lit-loop" }, { skill: "litclaude:lit-loop" });
    writeFileSync(goals, goalFile("active", ["pending"]));
    await host.tool(env, "Write", { file_path: join(project, "test", "a.test.mjs"), content: "x" });
    await host.tool(env, "Edit", { file_path: join(project, "src", "a.mjs"), old_string: "a", new_string: "b" });
    await host.tool(env, "Bash", { command: "npm test" }, { response: { stdout: "# pass 1\n# fail 0" } });
    assert.match((await host.rows()).top, /VERIFY ● ─╮$/u);

    writeFileSync(goals, goalFile("active", ["pass"]));
    const passed = await host.rows();
    assert.match(passed.top, /VERIFY ● ─╮$/u, "the map is not set back to PIN");
    assert.match(passed.map, /^PIN ✓ ━━ RED ✓ ━━ GREEN ✓ ━━ VERIFY ━━ REVIEW · ── RECORD ·$/u);
    assert.match(passed.detail, /^└ criterion 1\/1/u);

    writeFileSync(goals, goalFile("complete", ["pass"]));
    await host.fire("turn.complete", {});
    const done = await host.rows();
    assert.match(done.map, /^PIN ✓ ━━ RED ✓ ━━ GREEN ✓ ━━ VERIFY ✓ ━━ REVIEW ✓ ━━ RECORD ✓$/u);
    assert.doesNotMatch(done.all.join("\n"), /running|thinking/u, "nothing says running once the goal is closed and the turn is over");
  } finally {
    rmSync(project, { recursive: true, force: true });
  }
});

test("a finished start-work run: the Stop line says complete and the card says no running", async () => {
  const project = realpathSync(mkdtempSync(join(tmpdir(), "litclaude-card-truth-run-")));
  const env = { ...process.env, LITCLAUDE_HUD_STATE_ROOT: join(project, ".hud"), LITCLAUDE_DISABLE_UPDATE_CHECK: "1" };
  try {
    mkdirSync(join(project, ".git"));
    mkdirSync(join(project, "plans"));
    writeFileSync(join(project, "ok.mjs"), "process.exit(0);\n");
    const plan = (checked) => `# Demo\n\n## TODOs\n\n- [${checked ? "x" : " "}] 1. A\n- [${checked ? "x" : " "}] 2. B\n\n## Done when\n\ncheck: \`node ok.mjs\`\n`;
    writeFileSync(join(project, "plans", "demo.md"), plan(false));
    const host = await diskHost(project, SESSION);
    await host.fire("session.start", {});
    await host.fire("turn.start", {});
    await host.tool(env, "Skill", { skill: "litclaude:start-work" }, { skill: "litclaude:start-work" });
    const init = spawnSync(process.execPath, [cliPath, "start-work", "init", "--plan", "plans/demo.md", "--work-id", "w1", "--session-id", SESSION,
      ...["read", "write", "execute", "test"].flatMap((action) => ["--grant", `${action}:${project}`]), "--idempotency-key", "i1", "--root", project, "--json"], { cwd: project, encoding: "utf8", env });
    assert.equal(init.status, 0, init.stderr);
    writeFileSync(join(project, "plans", "demo.md"), plan(true));
    await host.tool(env, "Edit", { file_path: join(project, "plans", "demo.md"), old_string: "- [ ]", new_string: "- [x]" });
    const stop = JSON.parse(runHook(project, "stop", { stop_hook_active: false, prompt_id: "p-stop" }, env, SESSION).stdout);
    assert.match(stop.systemMessage, /start-work w1 is complete: every row is ticked/u);
    await host.fire("turn.complete", {});
    const card = await host.rows();
    assert.match(card.map, /work ✓/u, "the card agrees that the work is finished");
    assert.doesNotMatch(card.all.join("\n"), /running|thinking/u);
  } finally {
    rmSync(project, { recursive: true, force: true });
  }
});
