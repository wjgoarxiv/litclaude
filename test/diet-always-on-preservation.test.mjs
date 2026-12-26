// The lean diet rewrote LitClaude's always-on texts dense; it may shorten a sentence but not drop its meaning.
// The fixture holds every sentence of those texts as released at the baseline commit (fixture `baseline`, the last
// release before the lean diet), with the clauses of the current hook output that carry each one. A text that also
// moved whole into a references file names it in `fullText`, and the fixture pins that file's sha256, so the move
// cannot change silently. No release version is spelled here, so the version-lockstep registry stays exact.
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { createHash } from "node:crypto";
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { after, before, describe, it } from "node:test";
import { fileURLToPath } from "node:url";

const root = fileURLToPath(new URL("..", import.meta.url));
const plugin = join(root, "plugins", "litclaude");
const hookPath = join(plugin, "bin", "litclaude-hook.js");
const fixture = JSON.parse(readFileSync(new URL("./fixtures/diet-baseline-always-on.json", import.meta.url), "utf8"));
const flat = (text) => text.replace(/\s+/gu, " ").trim();

let temp;
let env;
let counter = 0;
const surfaces = {};

const cwdWith = (pkg, { rule = false } = {}) => {
  const cwd = join(temp, `cwd-${counter++}`);
  mkdirSync(cwd, { recursive: true });
  writeFileSync(join(cwd, "package.json"), JSON.stringify(pkg));
  if (rule) {
    mkdirSync(join(cwd, ".claude", "rules"), { recursive: true });
    writeFileSync(join(cwd, ".claude", "rules", "style.md"), "---\nalwaysApply: true\n---\n\nUse two-space indentation.\n");
  }
  return cwd;
};

const runHook = (eventName, input) => {
  const result = spawnSync(process.execPath, [hookPath, eventName], { cwd: input.cwd, encoding: "utf8", env, input: JSON.stringify(input) });
  assert.equal(result.status, 0, result.stderr);
  return result.stdout.trim() ? JSON.parse(result.stdout).hookSpecificOutput?.additionalContext ?? "" : "";
};

const startSession = (cwd, sessionId) => runHook("session-start", { hook_event_name: "SessionStart", cwd, session_id: sessionId, source: "startup" });

// The same placeholders the fixture uses: the installed plugin folder, the session folder and the goal tag.
const normalized = (text, cwd) =>
  text.split(plugin).join("{plugin}").split(cwd).join("{cwd}").split(temp).join("{tmp}").replace(/\[lit:[0-9a-f]{8}\]/gu, "[lit:{hash}]");

const routeContext = (prompt, pkg = {}, extra = {}) => {
  const cwd = cwdWith(pkg);
  const sessionId = `preservation-${counter++}`;
  startSession(cwd, sessionId);
  return normalized(runHook("user-prompt-submit", { hook_event_name: "UserPromptSubmit", cwd, session_id: sessionId, prompt, prompt_id: "p1", ...extra }), cwd);
};

before(() => {
  temp = mkdtempSync(join(tmpdir(), "litclaude-always-on-preservation-"));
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
  const sessionCwd = cwdWith({}, { rule: true });
  surfaces["session-start"] = normalized(startSession(sessionCwd, "preservation-start"), sessionCwd);
  surfaces["lit-loop-route"] = routeContext("lit fix the typo in README.md");
  // A project with a test command gets the goal question shown by the hook instead of the goal-propose line.
  surfaces["lit-loop-goal-question-route"] = routeContext("lit fix the typo in README.md", { scripts: { test: "node --test" } });
  surfaces["lit-plan-route"] = routeContext("lit-plan fix the typo in README.md");
  surfaces["lit-adhd-route"] = routeContext("lit adhd", {}, { transcript_path: join(temp, "fresh-session.jsonl") });
  surfaces["lit-comprehend-route"] = routeContext("comprehend this repo");
});

after(() => rmSync(temp, { recursive: true, force: true }));

describe("always-on paragraph preservation since the last release before the lean diet", () => {
  it("holds every baseline sentence of the rewritten texts, unedited", () => {
    assert.equal(fixture.baseline.commit, "4974fba");
    assert.deepEqual(Object.keys(fixture.texts).sort(), [
      "humanizer-rule",
      "lit-adhd-route",
      "lit-comprehend-route",
      "lit-loop-goal-question",
      "lit-loop-route",
      "lit-plan-route",
      "rule-safety-line",
      "session-contract",
      "session-start-header",
    ]);
    for (const [name, entry] of Object.entries(fixture.texts)) {
      const baseline = entry.paragraphs.map((sentences) => sentences.map((sentence) => sentence.was).join(" ")).join("\n");
      assert.equal(createHash("sha256").update(baseline).digest("hex"), entry.sha256, `${name}: the baseline sentences were edited or dropped`);
    }
  });

  it("pins the references files the full texts moved to", () => {
    const moved = Object.values(fixture.texts).flatMap((entry) => entry.paragraphs.flat().map((sentence) => sentence.moved));
    const named = [...new Set([...Object.values(fixture.texts).map((entry) => entry.fullText), ...moved].filter(Boolean))].sort();
    assert.deepEqual(Object.keys(fixture.references).sort(), named);
    for (const [path, sha256] of Object.entries(fixture.references)) {
      assert.equal(createHash("sha256").update(readFileSync(join(root, path))).digest("hex"), sha256, `${path} changed: re-check that it still holds every baseline sentence, then re-pin it`);
    }
  });

  it("points the always-on short forms at their references files", () => {
    assert.ok(surfaces["session-start"].includes("references/reader-contract.md"));
    assert.ok(surfaces["lit-loop-route"].includes("references/lit-humanizer-rule.md"));
  });

  it("QUIET-NO-LIT S3: the humanizer rule waits for the first lit prompt instead of riding on every session start", () => {
    assert.ok(!surfaces["session-start"].includes("references/lit-humanizer-rule.md"));
    assert.ok(surfaces["session-start"].includes("Use two-space indentation."), "the project's own rules still arrive at session start");
  });

  for (const [name, entry] of Object.entries(fixture.texts)) {
    it(`${name}: every baseline sentence is still carried`, () => {
      const now = flat(surfaces[entry.surface] ?? "");
      assert.ok(now.length > 0, `${name}: no current text from ${entry.surface}`);
      const full = entry.fullText ? flat(readFileSync(join(root, entry.fullText), "utf8")) : null;
      const lost = [];
      for (const sentence of entry.paragraphs.flat()) {
        // A baseline sentence that stopped being true names why, and must be gone from the surface and its references file.
        if (sentence.retired !== undefined) {
          assert.ok(sentence.retired.trim().length > 0, `${name}: empty retirement reason for "${sentence.was}"`);
          assert.ok(!`${now}\n${full ?? ""}`.includes(flat(sentence.was)), `${name}: "${sentence.was}" is retired and still sent`);
          continue;
        }
        // Thin-shell row 9a: a sentence moved out of the hook text is whole in the references file it names, and the
        // surface names that file by its installed path, so the model can read it when the route needs it.
        if (sentence.moved !== undefined) {
          assert.equal(sentence.now, undefined, `${name}: "${sentence.was}" is both moved and carried`);
          const target = flat(readFileSync(join(root, sentence.moved), "utf8"));
          if (!target.includes(flat(sentence.was))) lost.push(`"${sentence.was}" is not whole in ${sentence.moved}`);
          if (!now.includes(`{plugin}/${sentence.moved.replace("plugins/litclaude/", "")}`)) lost.push(`the surface does not name ${sentence.moved}`);
          continue;
        }
        // A sentence cut on purpose names why instead of a carrying clause, and must still be whole in the references file.
        if (sentence.cut !== undefined) {
          assert.ok(typeof sentence.cut === "string" && sentence.cut.trim().length > 0, `${name}: empty cut reason for "${sentence.was}"`);
          assert.equal(sentence.now, undefined, `${name}: "${sentence.was}" is both cut and carried`);
          assert.ok(full !== null, `${name}: "${sentence.was}" was cut from a text with no references file`);
          if (!full.includes(flat(sentence.was))) lost.push(`"${sentence.was}" was cut and is not whole in ${entry.fullText}`);
          continue;
        }
        assert.ok(Array.isArray(sentence.now) && sentence.now.length > 0, `${name}: no carrying clause for "${sentence.was}"`);
        for (const clause of sentence.now) {
          assert.ok(clause.trim().length > 0, `${name}: empty clause for "${sentence.was}"`);
          if (!now.includes(flat(clause))) lost.push(`"${sentence.was}" lost its clause "${clause}"`);
        }
        if (full !== null && !full.includes(flat(sentence.was))) lost.push(`"${sentence.was}" is not whole in ${entry.fullText}`);
      }
      assert.deepEqual(lost, [], `${name}: ${lost.length} baseline clause(s) dropped`);
    });
  }
});
