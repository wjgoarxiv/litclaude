// GitHub issue 9 (2026-12-28): Claude Code moves the working folder of a session with a shell `cd`, and the automatic
// handoff kept its state under the folder it was in at that moment. The request came twice, the note was not found after
// the compaction, and another project's folder got the records. The real hook and status line programs run here with the
// folder the session started in (CLAUDE_PROJECT_DIR, `workspace.project_dir`) in A and the working folder elsewhere.
import assert from "node:assert/strict";
import { execFileSync, spawnSync } from "node:child_process";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, realpathSync, rmSync, statSync, utimesSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, relative } from "node:path";
import { describe, it } from "node:test";
import { fileURLToPath } from "node:url";

const repoRoot = fileURLToPath(new URL("..", import.meta.url));
const plugin = join(repoRoot, "plugins", "litclaude");
const hookPath = join(plugin, "bin", "litclaude-hook.js");
const hudPath = join(plugin, "bin", "litclaude-hud.js");
const cliPath = join(repoRoot, "bin", "litclaude-ai.js");
const SID = "moved-1";
const FOREIGN = "# Handoff of project B\n\nIts own work.\n";

const world = (t, { nested = false } = {}) => {
  const base = realpathSync(mkdtempSync(join(tmpdir(), "litclaude-moved-")));
  t.after(() => rmSync(base, { recursive: true, force: true }));
  const home = join(base, "home");
  const a = join(base, "a");
  const b = nested ? join(a, "products", "b") : join(base, "b");
  const outside = join(base, "outside");
  for (const folder of [home, a, b, outside]) mkdirSync(folder, { recursive: true });
  // A start folder that is no repository but holds some: its own marker is a package.json.
  if (nested) writeFileSync(join(a, "package.json"), "{}\n");
  else execFileSync("git", ["init", "-q", a]);
  execFileSync("git", ["init", "-q", b]);
  const transcript = join(base, "transcript.jsonl");
  writeFileSync(transcript, `${JSON.stringify({ type: "assistant", message: { role: "assistant", usage: { input_tokens: 1000, output_tokens: 1 } } })}\n`);
  return { base, home, a, b, outside, transcript };
};

const environment = (w, extra = {}) => {
  const env = {
    ...process.env, HOME: w.home, USERPROFILE: w.home, CLAUDE_CONFIG_DIR: join(w.home, ".claude"), LITCLAUDE_HOME: join(w.home, ".litclaude"),
    TMPDIR: w.home, LITCLAUDE_NO_AUTO_UPDATE: "1", LITCLAUDE_NO_UPDATE_CHECK: "1", NO_COLOR: "1",
  };
  for (const name of Object.keys(env)) if (/^LITCLAUDE_(?:AUTO_HANDOFF|PRECOMPACT|HUD_STATE_ROOT)/u.test(name)) delete env[name];
  env.CLAUDE_PROJECT_DIR = w.a;
  for (const [name, value] of Object.entries(extra)) {
    if (value === undefined) delete env[name];
    else env[name] = value;
  }
  return env;
};

let turn = 0;
const hook = (w, event, cwd, input = {}, env = {}) => {
  turn += 1;
  const result = spawnSync(process.execPath, [hookPath, event], {
    cwd, encoding: "utf8", timeout: 30_000, env: environment(w, env),
    input: JSON.stringify({ cwd, session_id: SID, prompt_id: `p-${turn}`, transcript_path: w.transcript, ...input }),
  });
  assert.equal(result.status, 0, result.stderr);
  return result.stdout.trim();
};
const stop = (w, cwd, env) => {
  const out = hook(w, "stop", cwd, { hook_event_name: "Stop", stop_hook_active: false }, env);
  const reason = out ? JSON.parse(out.split("\n").at(-1)).reason ?? "" : "";
  return /LitClaude automatic handoff/u.test(reason) ? reason : null;
};
const compacted = (w, cwd, env) =>
  JSON.parse(hook(w, "session-start", cwd, { hook_event_name: "SessionStart", source: "compact" }, env)).hookSpecificOutput.additionalContext;
const status = (w, cwd, percent) => {
  const result = spawnSync(process.execPath, [hudPath], {
    cwd, encoding: "utf8", timeout: 30_000, env: environment(w, { CLAUDE_PROJECT_DIR: undefined }),
    input: JSON.stringify({
      session_id: SID, cwd, workspace: { current_dir: cwd, project_dir: w.a }, model: { id: "claude-opus-5-6", display_name: "Opus" },
      context_window: { context_window_size: 200000, used_percentage: percent, current_usage: { input_tokens: percent * 2000, output_tokens: 1, cache_creation_input_tokens: 0, cache_read_input_tokens: 0 } },
    }),
  });
  assert.equal(result.status, 0, result.stderr);
  return result.stdout;
};

const records = (folder) => join(folder, ".litclaude", "auto-handoff");
const record = (folder, name) => JSON.parse(readFileSync(join(records(folder), `${name}-${SID}.json`), "utf8"));
const turnOn = (folder, percent = 40, extra = {}) => {
  mkdirSync(records(folder), { recursive: true });
  writeFileSync(join(records(folder), "settings.json"), JSON.stringify({ enabled: true, percent, ...extra }));
};
const atPercent = (folder, percent) => {
  mkdirSync(records(folder), { recursive: true });
  writeFileSync(join(records(folder), `context-${SID}.json`), JSON.stringify({ session_id: SID, percent, window: 200000, updated_at: Date.now() }));
};
const nonceOf = (reason) => /Auto-handoff id: (\w+)/u.exec(reason)[1];
// Every file of a project with its bytes and time, without the state other LitClaude parts keep by working folder.
const picture = (folder) => {
  const files = {};
  const walk = (current) => {
    for (const entry of readdirSync(current, { withFileTypes: true })) {
      const path = join(current, entry.name);
      const name = relative(folder, path).replaceAll("\\", "/");
      if (name === ".git" || (name.startsWith(".litclaude/") && !name.startsWith(".litclaude/auto-handoff"))) continue;
      if (entry.isDirectory()) walk(path);
      else if (name !== ".litclaude/.gitignore") files[name] = `${statSync(path).mtimeMs} ${readFileSync(path, "utf8")}`;
    }
  };
  walk(folder);
  return files;
};
const ownProjectB = (w, { settings = { enabled: true, percent: 40 } } = {}) => {
  writeFileSync(join(w.b, "HANDOFF.md"), FOREIGN);
  mkdirSync(records(w.b), { recursive: true });
  writeFileSync(join(records(w.b), "settings.json"), JSON.stringify(settings));
  return picture(w.b);
};

describe("the automatic handoff after the shell left the project", () => {
  it("asks once: a crossing answered outside is spent for the project too", (t) => {
    const w = world(t);
    turnOn(w.a);
    atPercent(w.a, 55);
    const reason = stop(w, w.outside);
    assert.ok(reason, "the crossing is seen from outside");
    assert.equal(stop(w, w.a), null, "no second request back in the project");
    assert.equal(stop(w, w.outside), null);
    assert.equal(existsSync(join(w.outside, ".litclaude", "auto-handoff")), false, "nothing is written outside");
  });

  it("names the project's folder as the place for the file, and says nothing new inside the project", (t) => {
    const w = world(t);
    turnOn(w.a);
    atPercent(w.a, 55);
    assert.ok(stop(w, w.outside).includes(w.a));
    const plain = world(t);
    turnOn(plain.a);
    atPercent(plain.a, 55);
    assert.equal(stop(plain, plain.a).includes(plain.a), false);
  });

  it("names the project root when the session started in a folder below it", (t) => {
    const w = world(t);
    const app = join(w.a, "app");
    mkdirSync(app);
    turnOn(w.a);
    atPercent(w.a, 55);
    assert.ok(stop(w, w.outside, { CLAUDE_PROJECT_DIR: app }).includes(`project is ${w.a}: `));
  });

  it("keeps the note for the card right on the stop that follows its own request", (t) => {
    const w = world(t);
    const note = join(w.home, ".litclaude", "session-start", `${SID}.json`);
    turnOn(w.a);
    atPercent(w.a, 55);
    assert.ok(stop(w, w.a));
    assert.equal(existsSync(note), false);
    // Claude moved while it wrote the file: this stop asks nothing, and the card compacts right after it.
    assert.equal(hook(w, "stop", w.b, { hook_event_name: "Stop", stop_hook_active: true }), "");
    assert.deepEqual(JSON.parse(readFileSync(note, "utf8")), { start: w.a });
    hook(w, "stop", w.a, { hook_event_name: "Stop", stop_hook_active: true });
    assert.equal(existsSync(note), false);
  });

  it("reloads the project's handoff after a compaction that happens outside", (t) => {
    const w = world(t);
    turnOn(w.a);
    atPercent(w.a, 55);
    const nonce = nonceOf(stop(w, w.outside));
    writeFileSync(join(w.a, "HANDOFF.md"), `# Handoff\n\nAuto-handoff id: ${nonce}\n\nparser half done\n`);
    const context = compacted(w, w.outside);
    assert.match(context, /Automatic handoff reload/u);
    assert.match(context, /parser half done/u);
    assert.doesNotMatch(compacted(w, w.a), /Automatic handoff reload/u, "once per crossing");
  });

  for (const nested of [false, true]) {
    it(`leaves a second project with its own handoff exactly as it was${nested ? ", also one inside a start folder that is no repository" : ""}`, (t) => {
      const w = world(t, { nested });
      turnOn(w.a);
      atPercent(w.a, 55);
      const before = ownProjectB(w);
      status(w, w.b, 56);
      const reason = stop(w, w.b);
      assert.ok(reason?.includes(w.a));
      assert.equal(reason.includes(w.b), false);
      hook(w, "pre-compact", w.b, { hook_event_name: "PreCompact", trigger: "auto", custom_instructions: "" });
      const context = compacted(w, w.b);
      assert.doesNotMatch(context, /Its own work/u);
      assert.equal(context.includes(join(w.b, "HANDOFF.md")), false, "B's handoff is not offered as the one to read");
      assert.deepEqual(picture(w.b), before);
      assert.equal(stop(w, w.a), null);
    });
  }

  it("follows the project's switch, not the one of the folder it is in", (t) => {
    const w = world(t);
    turnOn(w.a);
    atPercent(w.a, 55);
    ownProjectB(w, { settings: { enabled: false, percent: 40 } });
    assert.ok(stop(w, w.b), "B's off does not silence A");
    const quiet = world(t);
    ownProjectB(quiet);
    atPercent(quiet.b, 55);
    assert.equal(stop(quiet, quiet.b), null, "B's on does not ask in a session of A");
  });

  it("`lit-handoff auto` typed elsewhere changes the project's switch", (t) => {
    const w = world(t);
    turnOn(w.a);
    const before = ownProjectB(w);
    hook(w, "user-prompt-submit", w.b, { hook_event_name: "UserPromptSubmit", prompt: "lit-handoff auto off" });
    assert.equal(JSON.parse(readFileSync(join(records(w.a), "settings.json"), "utf8")).enabled, false);
    assert.deepEqual(picture(w.b), before);
  });

  it("arms again when the status line saw the usage drop from another folder", (t) => {
    const w = world(t);
    turnOn(w.a);
    status(w, w.b, 55);
    assert.equal(record(w.a, "context").percent, 55);
    assert.ok(stop(w, w.b));
    status(w, w.b, 10);
    assert.equal(stop(w, w.b), null);
    status(w, w.b, 60);
    assert.ok(stop(w, w.a), "the next crossing counts again");
    assert.equal(existsSync(records(w.b)), false);
  });

  it("the pre-compaction note keeps the project's plan and comes back from another folder", (t) => {
    const w = world(t);
    const sections = ["TL;DR (For humans)", "Scope", "Verification strategy", "Execution strategy"].map((name) => `## ${name}\nText.\n\n`).join("");
    const row = (title) => `# p — Work Plan\n\n${sections}## Todos\n- [ ] 1. ${title}\n  What to do / Must NOT do: x.\n  References: none.\n  Acceptance criteria: y.\n  QA scenarios: z.\n  Commit: N\n\n## Final verification wave\n- [ ] F1. Plan compliance audit\n- [ ] F2. Code quality review\n- [ ] F3. Real Manual-QA\n- [ ] F4. Scope fidelity\n\n## Commit strategy\nNone.\n\n## Success criteria\nDone.\n`;
    for (const [folder, title] of [[w.a, "Row of A"], [w.b, "Row of B"]]) {
      mkdirSync(join(folder, "plans"));
      writeFileSync(join(folder, "plans", "p.md"), row(title));
    }
    const told = hook(w, "pre-compact", w.b, { hook_event_name: "PreCompact", trigger: "auto", custom_instructions: "" });
    const file = join(records(w.a), `precompact-${SID}.md`);
    assert.ok(told.includes(file), "the summary names the file by its whole path");
    const note = readFileSync(file, "utf8");
    assert.match(note, /Row of A/u);
    assert.doesNotMatch(note, /Row of B/u);
    assert.ok(note.includes(`Project: ${w.a}`));
    assert.equal(existsSync(records(w.b)), false);
    assert.match(compacted(w, w.outside), /Row of A/u);
  });

  it("asks once during a start-work run, and the one free stop after it finds the crossing", (t) => {
    const w = world(t);
    mkdirSync(join(w.a, "plans"));
    writeFileSync(join(w.a, "plans", "p.md"), "# P\n\nOrchestration: single lane\n\n## TODOs\n\n- [ ] 1. First\n- [ ] 2. Second\n\n## Done when\n\ncheck: `node ok.mjs`\n");
    writeFileSync(join(w.a, "ok.mjs"), "process.exit(1);\n");
    execFileSync("git", ["-C", w.a, "-c", "user.email=t@t", "-c", "user.name=t", "commit", "-q", "--allow-empty", "-m", "base"]);
    const init = spawnSync(process.execPath, [cliPath, "start-work", "init", "--plan", "plans/p.md", "--work-id", "work-1", "--session-id", SID,
      ...["read", "write", "execute", "test"].flatMap((name) => ["--grant", `${name}:${w.a}`]), "--idempotency-key", "init-1", "--root", w.a, "--json"],
    { cwd: w.a, encoding: "utf8", env: environment(w) });
    assert.equal(init.status, 0, init.stderr);
    turnOn(w.a, 10, { compact: true });
    atPercent(w.a, 55);
    // The run governs a folder that holds the project; a folder it was not granted is not its business.
    assert.ok(stop(w, w.base)?.includes(w.a));
    assert.equal(hook(w, "stop", w.base, { hook_event_name: "Stop", stop_hook_active: true }), "", "the stop after the handoff goes through");
    assert.equal(record(w.a, "session").yielded, true);
  });
});

describe("what stays as it was", () => {
  it("without a start folder, or with one that is gone, the working folder decides", (t) => {
    for (const startDir of [undefined, "", "/nowhere/at-all"]) {
      const w = world(t);
      turnOn(w.b);
      atPercent(w.b, 55);
      assert.ok(stop(w, w.b, { CLAUDE_PROJECT_DIR: startDir }), String(startDir));
      assert.equal(record(w.b, "session").armed, false);
    }
  });

  it("a folder and a linked worktree inside the project use the project's state and their own handoff file", (t) => {
    const w = world(t);
    execFileSync("git", ["-C", w.a, "-c", "user.email=t@t", "-c", "user.name=t", "commit", "-q", "--allow-empty", "-m", "base"]);
    execFileSync("git", ["-C", w.a, "worktree", "add", "-q", join(w.a, ".claude", "worktrees", "x")]);
    for (const folder of [join(w.a, "src", "deep"), join(w.a, ".claude", "worktrees", "x")]) {
      mkdirSync(folder, { recursive: true });
      rmSync(records(w.a), { recursive: true, force: true });
      turnOn(w.a);
      atPercent(w.a, 55);
      const reason = stop(w, folder);
      assert.ok(reason, folder);
      const file = join(folder, "HANDOFF.md");
      writeFileSync(file, `Auto-handoff id: ${nonceOf(reason)}\n\nnested note\n`);
      assert.match(compacted(w, folder), /nested note/u);
    }
  });

  it("a session resumed from the second project belongs to that project", (t) => {
    const w = world(t);
    turnOn(w.a);
    atPercent(w.a, 55);
    assert.ok(stop(w, w.b));
    hook(w, "session-start", w.b, { hook_event_name: "SessionStart", source: "resume" }, { CLAUDE_PROJECT_DIR: w.b });
    assert.equal(existsSync(join(w.home, ".litclaude", "session-start", `${SID}.json`)), false, "the old start folder is forgotten");
  });

  it("the note of the start folder is one small private file that ends with the session", (t) => {
    const w = world(t);
    turnOn(w.a);
    atPercent(w.a, 55);
    const file = join(w.home, ".litclaude", "session-start", `${SID}.json`);
    stop(w, w.a);
    assert.equal(existsSync(file), false, "nothing is written while the session is in its project");
    stop(w, w.b);
    assert.deepEqual(JSON.parse(readFileSync(file, "utf8")), { start: w.a });
    if (process.platform !== "win32") assert.equal(statSync(file).mode & 0o077, 0);
    const old = new Date(1_700_000_000_000);
    utimesSync(file, old, old);
    stop(w, w.b);
    assert.equal(statSync(file).mtimeMs, old.getTime(), "the same folder is not written again");
    hook(w, "session-end", w.b, { hook_event_name: "SessionEnd", reason: "exit" });
    assert.equal(existsSync(file), false);
  });
});
