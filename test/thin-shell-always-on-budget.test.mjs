// Thin-shell row 9a: the text LitClaude adds to every session and every first `lit` prompt, plus the skill, agent and
// command listings the host shows, stays under one byte budget. The detail that left those texts lives in references
// files the short forms name by their installed path; each must ship in the package. Paths are replaced by
// placeholders before counting, so the budget does not depend on where the checkout or the install sits.
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, realpathSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, relative } from "node:path";
import { after, before, describe, it } from "node:test";
import { fileURLToPath } from "node:url";

const root = fileURLToPath(new URL("..", import.meta.url));
const plugin = join(root, "plugins", "litclaude");
const hookPath = join(plugin, "bin", "litclaude-hook.js");

// Before row 9a the same count was 16,775 bytes (SessionStart 3,117, first `lit` prompt 4,946, skills 3,589, agents
// 944, commands 4,179, paths included). The listing names alone are about 2,240 bytes and cannot shrink, and the
// autoresearch, autoconference and wikify descriptions stay as they are: canonical-runtime-commitments.mjs pins them.
// The goal line keeps "once the work is done in this turn (the question never replaces it)" always on, because
// lit-loop-goal-order.test.mjs guards that order.
const ALWAYS_ON_BUDGET = 7_800;
const SESSION_START_BUDGET = 700;
const LIT_PROMPT_BUDGET = 2_350;

const bytes = (text) => Buffer.byteLength(text, "utf8");
let temp;
const surfaces = {};

const runHook = (event, input, env) => {
  const result = spawnSync(process.execPath, [hookPath, event], { cwd: input.cwd, encoding: "utf8", env, input: JSON.stringify(input) });
  assert.equal(result.status, 0, result.stderr);
  return result.stdout.trim() ? JSON.parse(result.stdout).hookSpecificOutput?.additionalContext ?? "" : "";
};

const listing = (dir, file) => readdirSync(dir, { withFileTypes: true })
  .filter((entry) => (file ? entry.isDirectory() && existsSync(join(dir, entry.name, file)) : entry.isFile() && entry.name.endsWith(".md")))
  .map((entry) => {
    const text = readFileSync(file ? join(dir, entry.name, file) : join(dir, entry.name), "utf8");
    const description = /^---\n[\s\S]*?^description:\s*(.*)$/mu.exec(text)?.[1] ?? "";
    return bytes(entry.name) + bytes(description);
  })
  .reduce((sum, n) => sum + n, 0);

before(() => {
  temp = realpathSync(mkdtempSync(join(tmpdir(), "litclaude-thin-budget-")));
  const cwd = join(temp, "project");
  mkdirSync(cwd, { recursive: true });
  writeFileSync(join(cwd, "package.json"), "{}\n");
  const env = {
    PATH: process.env.PATH,
    HOME: join(temp, "home"),
    LITCLAUDE_HOME: join(temp, "lit-home"),
    CLAUDE_HOME: join(temp, "claude-home"),
    CLAUDE_CONFIG_DIR: join(temp, "claude-config"),
    LITCLAUDE_HUD_STATE_ROOT: join(temp, "hud-state"),
    LITCLAUDE_ACTIVATION_STATE_ROOT: join(temp, "activation"),
    LITCLAUDE_NO_UPDATE_CHECK: "1",
    LITCLAUDE_NO_AUTO_UPDATE: "1",
    NO_UPDATE_NOTIFIER: "1",
    NO_COLOR: "1",
  };
  mkdirSync(env.HOME, { recursive: true });
  const placeholders = (text) => text.split(plugin).join("{plugin}").split(cwd).join("{cwd}");
  const session = { cwd, session_id: "thin-budget" };
  surfaces.raw = {
    sessionStart: runHook("session-start", { ...session, hook_event_name: "SessionStart", source: "startup" }, env),
    litPrompt: runHook("user-prompt-submit", { ...session, hook_event_name: "UserPromptSubmit", prompt: "lit The repo has a failing build. Fix it so all tests pass.", prompt_id: "p1" }, env),
  };
  surfaces.sessionStart = placeholders(surfaces.raw.sessionStart);
  surfaces.litPrompt = placeholders(surfaces.raw.litPrompt);
});

after(() => rmSync(temp, { recursive: true, force: true }));

describe("thin-shell row 9a: always-on bytes", () => {
  it(`SessionStart, the first lit prompt and the listings stay within ${ALWAYS_ON_BUDGET} bytes`, () => {
    const counts = {
      sessionStart: bytes(surfaces.sessionStart),
      litPrompt: bytes(surfaces.litPrompt),
      skills: listing(join(plugin, "skills"), "SKILL.md"),
      agents: listing(join(plugin, "agents")),
      commands: listing(join(plugin, "commands")),
    };
    const total = Object.values(counts).reduce((sum, n) => sum + n, 0);
    assert.ok(counts.sessionStart <= SESSION_START_BUDGET, `SessionStart ${counts.sessionStart} > ${SESSION_START_BUDGET}`);
    assert.ok(counts.litPrompt <= LIT_PROMPT_BUDGET, `first lit prompt ${counts.litPrompt} > ${LIT_PROMPT_BUDGET}`);
    assert.ok(total <= ALWAYS_ON_BUDGET, `always-on ${total} > ${ALWAYS_ON_BUDGET}: ${JSON.stringify(counts)}`);
  });

  it("keeps the probe line, the activation word, the reply language and the safety lines in the first lit prompt", () => {
    const context = surfaces.litPrompt;
    assert.ok(context.includes("Begin your reply with the exact probe line `🔥 **LIT IGNITED · lit-loop** 🔥`"));
    assert.match(context, /`lit` in the prompt is the LitClaude activation word, not the Lit library/u);
    assert.match(context, /reply in the language the user wrote the prompt in/u);
    assert.match(context, /Never commit, push, publish or tag unasked\./u);
    assert.match(context, /Secret-bearing prompt material is never persisted raw/u);
  });
});

describe("thin-shell row 9a: each moved block is reachable", () => {
  let packed;
  before(() => {
    const result = spawnSync("npm", ["pack", "--dry-run", "--json", "--ignore-scripts"], { cwd: root, encoding: "utf8" });
    assert.equal(result.status, 0, result.stderr);
    packed = new Set(JSON.parse(result.stdout)[0].files.map((file) => file.path));
  });

  for (const [block, surface, file, pointer, holds] of [
    ["reader-facing contract", "sessionStart", "reader-contract.md", "absolute", /Mode authority belongs to the current authoritative user request/u],
    ["goal, Dynamic workflow and subagent delegation rules", "litPrompt", "lit-route.md", "absolute", /Start each child assignment with TASK: plus DELIVERABLE, SCOPE and VERIFY/u],
    ["lit-humanizer rule", "litPrompt", "lit-humanizer-rule.md", "relative", /Positive-first: say what a figure is, then caveat once/u],
  ]) {
    it(`${block}: the short form names references/${file}, which holds the detail and ships in the package`, () => {
      const path = join(plugin, "references", file);
      const named = pointer === "absolute" ? surfaces.raw[surface].includes(JSON.stringify(path)) : surfaces.raw[surface].includes(`references/${file}`);
      assert.ok(named, `${surface} does not name references/${file}`);
      assert.ok(existsSync(path), path);
      assert.match(readFileSync(path, "utf8"), holds);
      assert.ok(packed.has(relative(root, path)), `${relative(root, path)} must be in the pack listing`);
    });
  }
});
