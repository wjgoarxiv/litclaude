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
import { explainRoute } from "../plugins/litclaude/lib/route-match.mjs";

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
  // [prompt, the skill the card and the picture name, the route text the model gets: null when Claude Code loads the skill].
  const agree = (t, rows) => {
    const seen = rows.map(([prompt]) => {
      const { context, marks, record } = submit(t, prompt);
      const route = /\*\*LIT IGNITED · ([\w-]+)\*\*/u.exec(context)?.[1] ?? (context === "" ? null : context);
      return [prompt, record.discipline, marks, route];
    });
    assert.deepEqual(seen, rows.map(([prompt, skill, route]) => [prompt, skill, [`LIT IGNITED · ${skill}`], route]));
  };

  it("lights the card and prints the picture once, and the model gets no text for it", (t) => {
    agree(t, [
      ["/litclaude:lit-team fix it", "lit-team", null],
      ["/litclaude:lit-team fix it lit", "lit-team", null],
      ["/lit-team fix it", "lit-team", null],
      ["/litclaude:review-work", "review-work", null],
      ["/litclaude-app:lit-team fix it", "lit-team", null],
      ["/litclaude-app:lit-team fix it lit", "lit-team", null],
      ["/litclaude-app:wikify build a wiki of these notes", "wikify", null],
      ["/rules fix it lit", "rules", null],
      ["/lit-handoff fix it lit", "lit-handoff", null],
      ["/figures:lit-schematic draw it lit", "lit-schematic", null],
      ["fix it with /lit-team lit", "lit-team", null],
      ["fix the /refactor endpoint lit", "refactor", null],
      ["조사하자 /litclaude:litresearch 하고 lit", "litresearch", null],
      ["lit\n/litresearch READMEs", "litresearch", null],
    ]);
  });

  it("names what the text runs where a name in the sentence starts no skill", (t) => {
    agree(t, ["/rules", "/lsp", "/comment-checker", "/lit-handoff", "/lit-scientific-visualization", "/figures:lit-schematic"]
      .map((name) => [`fix the ${name} endpoint lit`, "lit-loop", "lit-loop"]));
  });

  it("keeps the route of a leading `lit <word>`, whatever name comes after it", (t) => {
    agree(t, [
      ["lit plan how /lit-team should split this", "lit-plan", "lit-plan"],
      ["lit plan how /litclaude-app:lit-team should split this", "lit-plan", "lit-plan"],
      ["lit plan how /litresearch works", "lit-plan", "lit-plan"],
      ["lit plan then run /start-work after approval", "lit-plan", "lit-plan"],
      ["lit goal finish the /lit-plan page", "litgoal", "litgoal"],
      ["lit fix the /refactor endpoint", "lit-loop", "lit-loop"],
      ["lit fix the /lit-init endpoint", "lit-loop", "lit-loop"],
      ["lit fix the /rules endpoint", "lit-loop", "lit-loop"],
      ["lit fix the help text of /lit plan", "lit-loop", "lit-loop"],
      ["litwork fix the /refactor endpoint", "litwork", "litwork"],
    ]);
    for (const prompt of ["lit fix the /refactor endpoint", "lit fix the /figures:lit-schematic page"]) assert.deepEqual(submit(t, prompt).record.plan ?? [], submit(t, "lit fix the endpoint").record.plan ?? [], prompt);
    assert.equal(explainRoute("lit fix the /refactor endpoint").ruleId, "natural:lit-loop");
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
      ["lit plan how /lit-team should split this", null],
      ["fix the /rules endpoint lit", null],
      ["lit fix it", null],
      [undefined, null],
    ]) assert.equal(calledSkill(prompt), skill, String(prompt));
  });
});
