// A skill called by name (`/lit-team fix it`, or `/lit-team` in a sentence with a typed `lit`) lights the LIT card and
// prints the picture. Claude Code loads the skill itself, so the hook adds no text of its own.
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, it } from "node:test";
import { fileURLToPath } from "node:url";

import { calledSkill } from "../plugins/litclaude/lib/called-skill.mjs";

const stripAnsi = (value) => value.replace(/\x1b\[[0-9;]*m/gu, "");
const plugin = fileURLToPath(new URL("../plugins/litclaude/", import.meta.url));

const submit = (t, prompt) => {
  const dir = mkdtempSync(join(tmpdir(), "litclaude-called-skill-"));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const cwd = join(dir, "project");
  mkdirSync(join(cwd, ".git"), { recursive: true });
  const env = { ...process.env, HOME: join(dir, "home"), LITCLAUDE_HUD_STATE_ROOT: join(dir, "hud"), LITCLAUDE_NO_AUTO_UPDATE: "1", LITCLAUDE_NO_UPDATE_CHECK: "1" };
  for (const name of ["LITCLAUDE_HOME", "LITCLAUDE_ACTIVATION_STATE_ROOT", "CLAUDE_CONFIG_DIR", "CLAUDE_PROJECT_DIR", "CLAUDE_PLUGIN_ROOT", "TERN_PANE"]) delete env[name];
  const run = spawnSync(process.execPath, [join(plugin, "bin", "litclaude-hook.js"), "user-prompt-submit"], { cwd, env, encoding: "utf8", input: JSON.stringify({ hook_event_name: "UserPromptSubmit", session_id: "s", cwd, prompt }) });
  assert.equal(run.status, 0, run.stderr);
  const answer = run.stdout.trim() ? JSON.parse(run.stdout) : {};
  const marks = stripAnsi(answer.systemMessage ?? "").match(/LIT IGNITED · [\w-]+/gu) ?? [];
  // The prose rule rides on a session's first `lit` prompt, whatever the prompt asks for.
  const context = (answer.hookSpecificOutput?.additionalContext ?? "").split("## Project Instructions", 1)[0];
  return { context, marks, record: JSON.parse(readFileSync(join(dir, "hud", "s.json"), "utf8")) };
};

describe("a skill called by name", () => {
  it("lights the card and prints the picture once, and the model gets no text for it", (t) => {
    for (const [prompt, skill] of [
      ["/litclaude:lit-team fix it", "lit-team"],
      ["/litclaude:lit-team fix it lit", "lit-team"],
      ["/lit-team fix it", "lit-team"],
      ["/litclaude:review-work", "review-work"],
      ["fix it with /lit-team lit", "lit-team"],
      ["조사하자 /litclaude:litresearch 하고 lit", "litresearch"],
      ["lit\n/litresearch READMEs", "litresearch"],
      ["/litclaude-app:lit-team fix it", "lit-team"],
    ]) {
      const { context, marks, record } = submit(t, prompt);
      assert.equal(record.discipline, skill, prompt);
      assert.deepEqual(marks, [`LIT IGNITED · ${skill}`], prompt);
      assert.equal(context, "", prompt);
    }
  });

  it("names the app plugin's skill also where the words of the prompt pick a route", (t) => {
    const { marks, record } = submit(t, "/litclaude-app:lit-team fix it lit");
    assert.equal(record.discipline, "lit-team");
    assert.deepEqual(marks, ["LIT IGNITED · lit-team"]);
  });

  it("stays dark for a quoted name, a name without a typed lit, and Claude Code's own commands", (t) => {
    for (const prompt of [
      "fix it with /lit-team",
      "what does /lit-team do?",
      "fix it with `/lit-team` lit",
      "/goal finish the login page",
    ]) {
      const { marks, record } = submit(t, prompt);
      assert.notEqual(record.discipline, "lit-team", prompt);
      assert.ok(!marks.includes("LIT IGNITED · lit-team"), prompt);
    }
    for (const prompt of ["what does /lit-team do?", "/goal finish the login page"]) assert.deepEqual(submit(t, prompt).marks, [], prompt);
  });
});

describe("calledSkill", () => {
  it("knows every slash command LitClaude ships, but start-work, which says itself whether a run started", () => {
    for (const name of readdirSync(join(plugin, "commands")).map((file) => file.replace(/\.md$/u, ""))) {
      const found = name !== "start-work";
      for (const prefix of ["", "litclaude:", "litclaude-app:"]) assert.equal(calledSkill(`/${prefix}${name} it`) !== null, found, `/${prefix}${name}`);
    }
  });

  it("reads a name only where it is a call", () => {
    for (const [prompt, skill] of [
      ["  /lit-team fix it", "lit-team"],
      ["/lit-now", "lit-now"],
      ["/litclaude:review-plan plans/a.md", "review-work"],
      ["/figures:lit-schematic draw it", "lit-schematic"],
      ["/3dscenes:3d-director a pump", "3d-director"],
      ["don't touch the tests, use /lit-team, it's quicker lit", "lit-team"],
      ["/tmp/a.log shows the error, use /lit-team lit", "lit-team"],
      ["first /litresearch, then /lit-team lit", "litresearch"],
      ['fix it with "/lit-team" lit', null],
      ["fix it with '/lit-team' lit", null],
      ["fix it with “/lit-team” lit", null],
      ["fix it with 「/lit-team」 lit", null],
      ["```\n/lit-team\n```\nfix it lit", null],
      ["> use /lit-team\nfix it lit", null],
      ["`/lit-team` fix it", null],
      ['fix it with /lit-team, not "lit"', null],
      ["see src/lit/index.js and /lit-team", null],
      ["/lit-team-ish fix it lit", null],
      ["/litclaude:unknown fix it lit", null],
      ["/superpowers:brainstorming a name lit", null],
      ["/goal fix it with /lit-team lit", null],
      ["lit plan then run /start-work after approval", null],
      ["lit fix it", null],
      [undefined, null],
    ]) assert.equal(calledSkill(prompt), skill, String(prompt));
  });
});
