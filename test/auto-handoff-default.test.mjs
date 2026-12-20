// The automatic handoff install default: a percent (or off) saved once in LitClaude's own config.json, the dial that
// asks it, the flag and config key that set it, and every reader that has to agree about what is in force.
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { existsSync, lstatSync, mkdirSync, mkdtempSync, readFileSync, realpathSync, rmSync, symlinkSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, it } from "node:test";
import { fileURLToPath } from "node:url";

import { parseUserDefault, pickAutoHandoff } from "../plugins/litclaude/lib/mod/compact.mjs";
import { parseAutoHandoff, readInstallDefault, readLitSnapshot } from "../plugins/litclaude/lib/mod/state.mjs";
import { INSTALL_QUESTIONS } from "../bin/agent-guide.mjs";
import { cliEnv } from "./helpers/cli-env.mjs";

const root = fileURLToPath(new URL("..", import.meta.url));
const pluginRoot = join(root, "plugins/litclaude");
const hookPath = join(pluginRoot, "bin/litclaude-hook.js");
const hudPath = join(pluginRoot, "bin/litclaude-hud.js");
const cliPath = join(root, "bin/litclaude-ai.js");
const version = JSON.parse(readFileSync(join(root, "package.json"), "utf8")).version;
const skip = process.platform === "win32";
const strip = (text) => text.replace(/\x1b\[[0-9;?]*[A-Za-z]/gu, "");
// A card wraps its prose at the border; this reads it as one line.
const flat = (text) => text.replace(/\s*│\s*/gu, " ").replace(/\s+/gu, " ");

const scratch = (t) => {
  const dir = realpathSync(mkdtempSync(join(tmpdir(), "litclaude-handoff-default-")));
  t.after(() => rmSync(dir, { recursive: true, force: true, maxRetries: 10, retryDelay: 100 }));
  return dir;
};

// A LitClaude home with an optional config.json, and a project folder beside it.
const world = (t, config) => {
  const dir = scratch(t);
  const home = join(dir, "lit-home");
  const project = join(dir, "project");
  mkdirSync(home, { recursive: true });
  mkdirSync(project, { recursive: true });
  if (config !== undefined) writeFileSync(join(home, "config.json"), typeof config === "string" ? config : JSON.stringify(config));
  return { dir, home, project };
};

const baseEnv = (home, extra = {}) => {
  const env = { ...process.env, LITCLAUDE_NO_AUTO_UPDATE: "1", LITCLAUDE_NO_UPDATE_CHECK: "1", NO_COLOR: "1", LITCLAUDE_HOME: home };
  for (const name of Object.keys(env)) {
    if (name.startsWith("LITCLAUDE_AUTO_HANDOFF") || name === "CLAUDE_AUTOCOMPACT_PCT_OVERRIDE" || name === "CLAUDE_CODE_AUTO_COMPACT_WINDOW") delete env[name];
  }
  return { ...env, ...extra };
};

const hook = (event, w, input, env = {}) => {
  const result = spawnSync(process.execPath, [hookPath, event], {
    cwd: w.project, encoding: "utf8", input: JSON.stringify({ cwd: w.project, session_id: "s1", ...input }), env: baseEnv(w.home, env), timeout: 20000,
  });
  assert.equal(result.status, 0, result.stderr);
  const text = result.stdout.trim();
  return text ? JSON.parse(text) : null;
};
const route = (w, prompt, env) => hook("user-prompt-submit", w, { prompt }, env)?.hookSpecificOutput?.additionalContext ?? "";
const stop = (w, env) => hook("stop", w, {}, env);
const context = (w, percent) => {
  mkdirSync(join(w.project, ".litclaude", "auto-handoff"), { recursive: true });
  writeFileSync(join(w.project, ".litclaude", "auto-handoff", "context-s1.json"), JSON.stringify({ session_id: "s1", percent, window: 1000000, updated_at: Date.now() }));
};
const projectSettings = (w) => JSON.parse(readFileSync(join(w.project, ".litclaude", "auto-handoff", "settings.json"), "utf8"));
const hud = (w, status = {}, env = {}) => {
  const result = spawnSync(process.execPath, [hudPath], {
    cwd: w.project, encoding: "utf8", env: baseEnv(w.home, env), timeout: 20000,
    input: `${JSON.stringify({ model: { display_name: "Opus 4.8" }, cwd: w.project, session_id: "s1", context_window: { context_window_size: 1000000, used_percentage: 42 }, ...status })}\n`,
  });
  assert.equal(result.status, 0, result.stderr);
  return result.stdout;
};
const cli = (w, args, { env = {}, input, cwd } = {}) => spawnSync(process.execPath, [cliPath, ...args], {
  cwd: cwd ?? w.project, encoding: "utf8", input, timeout: 60_000, env: cliEnv({ ...baseEnv(w.home), HOME: w.dir, USERPROFILE: w.dir, CLAUDE_CONFIG_DIR: join(w.dir, ".claude"), ...env }),
});
const config = (w) => (existsSync(join(w.home, "config.json")) ? JSON.parse(readFileSync(join(w.home, "config.json"), "utf8")) : null);

describe("the saved default and who decides", () => {
  it("reads only a percent from 1 to 99 or off", () => {
    assert.deepEqual(parseUserDefault(undefined), { state: "none", percent: null });
    assert.deepEqual(parseUserDefault("off"), { state: "off", percent: null });
    assert.deepEqual(parseUserDefault(80), { state: "on", percent: 80 });
    assert.deepEqual(parseUserDefault("5"), { state: "on", percent: 5 });
    for (const bad of [0, 100, 120, -5, 80.5, "OFF", "abc", "", null, true, [80], { percent: 80 }]) assert.equal(parseUserDefault(bad).state, "invalid", JSON.stringify(bad));
  });

  it("takes the environment, then a choice typed in the project, then the saved default", () => {
    const on80 = { state: "on", percent: 80 };
    const off = { state: "off", percent: null };
    const table = [
      [{ user: on80 }, { requested: true, source: "user", percent: 80 }],
      [{ user: off }, { requested: false, source: "user", percent: null }],
      [{}, { requested: false, source: "none", percent: null }],
      [{ user: on80, settings: { enabled: false, percent: 60 } }, { requested: false, source: "project", percent: 60 }],
      [{ user: on80, settings: { enabled: true, percent: 60 } }, { requested: true, source: "project", percent: 60 }],
      [{ user: off, settings: { enabled: true, percent: 60 } }, { requested: true, source: "project", percent: 60 }],
      [{ user: on80, settings: { percent: 60, compact: true } }, { requested: true, source: "user", percent: 60 }],
      [{ user: on80, settings: { compact: false } }, { requested: true, source: "user", percent: 80 }],
      [{ user: on80, flag: "0" }, { requested: false, source: "env", percent: 80 }],
      [{ user: off, flag: "1", envPercent: "70" }, { requested: true, source: "env", percent: "70" }],
      [{ user: on80, envPercent: "70" }, { requested: true, source: "user", percent: "70" }],
      [{ user: on80, flag: "1", settings: { enabled: false, percent: 60 } }, { requested: true, source: "env", percent: 60 }],
    ];
    for (const [input, expected] of table) assert.deepEqual(pickAutoHandoff(input), expected, JSON.stringify(input));
  });
});

describe("the hook, the status line and doctor agree", () => {
  it("fires the Stop hook at the saved default in a project that chose nothing", (t) => {
    const w = world(t, { autoHandoff: 80 });
    context(w, 70);
    assert.equal(stop(w), null, "below the percent nothing happens");
    context(w, 85);
    const out = stop(w);
    assert.equal(out.decision, "block");
    assert.match(out.reason, /context is at 85%, which reached the 80% the user chose/u);
  });

  it("does nothing when the default is off or was never saved", (t) => {
    for (const config of [{ autoHandoff: "off" }, {}, undefined]) {
      const w = world(t, config);
      context(w, 97);
      assert.equal(stop(w), null, JSON.stringify(config));
      assert.doesNotMatch(hud(w), /handoff/u);
    }
  });

  it("lets a typed `lit-handoff auto off` in a project win over the default, and a typed percent too", (t) => {
    const w = world(t, { autoHandoff: 80 });
    assert.match(route(w, "lit-handoff auto status"), /Automatic handoff is on at 80%\. It comes from your install default\./u);
    assert.match(route(w, "lit-handoff auto off"), /Automatic handoff is off\. It overrides your install default \(80%\)\./u);
    assert.deepEqual(projectSettings(w).enabled, false);
    context(w, 97);
    assert.equal(stop(w), null, "an explicit off is a choice");
    assert.doesNotMatch(hud(w), /handoff@/u);
    assert.match(route(w, "lit-handoff auto on 60"), /on at 60%\. It overrides your install default \(80%\)\./u);
    context(w, 65);
    assert.match(stop(w).reason, /reached the 60%/u);
    assert.deepEqual(config(w), { autoHandoff: 80 }, "the project never touches the saved default");
  });

  it("uses the saved percent for `lit-handoff auto on` with no number, and keeps it on when compaction is switched off", (t) => {
    const w = world(t, { autoHandoff: 75 });
    assert.match(route(w, "lit-handoff auto compact off"), /on at 75%\. It comes from your install default\./u);
    assert.equal("enabled" in projectSettings(w), false, "switching compaction off is not a choice about the handoff");
    context(w, 80);
    assert.equal(stop(w).decision, "block");
    const second = world(t, { autoHandoff: 75 });
    assert.match(route(second, "lit-handoff auto on"), /on at 75%/u);
    assert.deepEqual(projectSettings(second), { enabled: true, percent: 75, compact: false });
  });

  it("lets the environment win over both", (t) => {
    const w = world(t, { autoHandoff: 80 });
    context(w, 85);
    assert.equal(stop(w, { LITCLAUDE_AUTO_HANDOFF: "0" }), null);
    assert.match(route(w, "lit-handoff auto status", { LITCLAUDE_AUTO_HANDOFF: "0" }), /off\..*overrides your install default \(80%\)\..*keeps it off even though the saved setting is on/u);
    context(w, 55);
    assert.match(stop(w, { LITCLAUDE_AUTO_HANDOFF_PERCENT: "50" }).reason, /reached the 50%/u);
    const off = world(t, { autoHandoff: "off" });
    context(off, 85);
    assert.match(stop(off, { LITCLAUDE_AUTO_HANDOFF: "1", LITCLAUDE_AUTO_HANDOFF_PERCENT: "70" }).reason, /reached the 70%/u);
  });

  it("draws the saved percent on the status line and keeps the Stop hook's reading", (t) => {
    const w = world(t, { autoHandoff: 60 });
    assert.match(hud(w), /handoff@60%/u);
    assert.equal(JSON.parse(readFileSync(join(w.project, ".litclaude", "auto-handoff", "context-s1.json"), "utf8")).percent, 42);
    route(w, "lit-handoff auto off");
    assert.doesNotMatch(hud(w), /handoff@/u);
  });

  it("says where the value comes from in `doctor`", (t) => {
    const lines = (w, env) => cli(w, ["--dry-run", "doctor"], { env }).stdout.split("\n").filter((line) => line.startsWith("Auto-handoff"));
    const w = world(t, { autoHandoff: 80 });
    assert.deepEqual(lines(w), ["Auto-handoff: on at 80% (install default)"]);
    route(w, "lit-handoff auto off");
    assert.deepEqual(lines(w), ["Auto-handoff: off (this project; install default is 80%)"]);
    assert.deepEqual(lines(w, { LITCLAUDE_AUTO_HANDOFF: "1", LITCLAUDE_AUTO_HANDOFF_PERCENT: "55" }), ["Auto-handoff: on at 55% (environment; install default is 80%)"]);
    assert.deepEqual(lines(world(t, { autoHandoff: "off" })), ["Auto-handoff: off (install default)"]);
    assert.deepEqual(lines(world(t)), ["Auto-handoff: off"], "no default, no note");
  });

  it("warns when the default is at or above Claude Code's own compaction percent", (t) => {
    const w = world(t, { autoHandoff: 80 });
    const out = cli(w, ["--dry-run", "doctor"], { env: { CLAUDE_AUTOCOMPACT_PCT_OVERRIDE: "75" } }).stdout;
    assert.match(out, /Auto-handoff warning: Claude Code compacts at 75%/u);
  });
});

describe("a saved default that does not add up is ignored", () => {
  const ignored = (w) => {
    context(w, 97);
    assert.equal(stop(w), null, "nothing fires");
    assert.doesNotMatch(hud(w), /handoff@/u);
  };

  it("ignores a value that is not a percent or off, and says so", (t) => {
    for (const autoHandoff of [120, 0, "banana", [80], 80.5, "OFF"]) {
      const w = world(t, { autoHandoff });
      ignored(w);
      assert.match(route(w, "lit-handoff auto status"), /Automatic handoff is off\. The saved install default \(autoHandoff in config\.json\) is not a percent from 1 to 99 or off, so it is ignored\./u, JSON.stringify(autoHandoff));
    }
  });

  it("ignores a config.json that is not JSON, too large, a list, or a link", (t) => {
    ignored(world(t, "{ not json"));
    ignored(world(t, JSON.stringify({ autoHandoff: 80, pad: "x".repeat(70 * 1024) })));
    ignored(world(t, "[80]"));
    const w = world(t);
    const elsewhere = join(w.dir, "elsewhere.json");
    writeFileSync(elsewhere, JSON.stringify({ autoHandoff: 80 }));
    symlinkSync(elsewhere, join(w.home, "config.json"));
    ignored(w);
  });

  it("never writes through a symlinked home", (t) => {
    const w = world(t, { autoHandoff: 80 });
    const link = join(w.dir, "lit-link");
    symlinkSync(w.home, link);
    const write = cli(w, ["config", "autoHandoff", "70"], { env: { LITCLAUDE_HOME: link } });
    assert.notEqual(write.status, 0);
    assert.match(write.stderr, /symlink/u);
    assert.deepEqual(config(w), { autoHandoff: 80 });
  });
});

describe("the LitClaude mod reads the same default", () => {
  const io = () => ({
    stat: async (path) => {
      let link;
      try {
        link = lstatSync(path);
      } catch {
        return null;
      }
      let realPath;
      let kind = "other";
      let size = link.size;
      try {
        realPath = realpathSync(path);
        const target = lstatSync(realPath);
        kind = target.isFile() ? "file" : target.isDirectory() ? "dir" : "other";
        size = target.size;
      } catch {
        realPath = undefined;
      }
      return { kind, size, mtimeMs: link.mtimeMs, isLink: link.isSymbolicLink(), realPath };
    },
    read: async (path) => readFileSync(path, "utf8"),
  });

  it("parses with the saved default last", () => {
    const user = { state: "on", percent: 80 };
    assert.equal(parseAutoHandoff(null, null, {}, user).percent, 80);
    assert.equal(parseAutoHandoff({ enabled: false, percent: 60 }, null, {}, user), null, "an explicit project off");
    assert.equal(parseAutoHandoff({ enabled: true, percent: 60 }, null, {}, user).percent, 60);
    assert.equal(parseAutoHandoff(null, null, { LITCLAUDE_AUTO_HANDOFF: "0" }, user), null);
    assert.equal(parseAutoHandoff(null, null, { LITCLAUDE_AUTO_HANDOFF_PERCENT: "70" }, user).percent, 70);
    assert.equal(parseAutoHandoff(null, null, {}, { state: "off", percent: null }), null);
    assert.equal(parseAutoHandoff(null, null, {}, undefined), null);
    assert.equal(parseAutoHandoff({ compact: true }, { pending: true, nonce: "ab", firedAt: 5 }, {}, user).compact, true);
  });

  it("reads config.json through the guarded reader and the snapshot carries it", async (t) => {
    const w = world(t, { autoHandoff: 85 });
    assert.deepEqual(await readInstallDefault(io(), { LITCLAUDE_HOME: w.home }), { state: "on", percent: 85 });
    assert.deepEqual(await readInstallDefault(io(), { HOME: w.dir }), { state: "none", percent: null }, "no .litclaude folder under that HOME");
    mkdirSync(join(w.dir, ".litclaude"));
    writeFileSync(join(w.dir, ".litclaude", "config.json"), JSON.stringify({ autoHandoff: "off" }));
    assert.deepEqual(await readInstallDefault(io(), { HOME: w.dir }), { state: "off", percent: null });
    mkdirSync(join(w.project, ".git"));
    const snapshot = await readLitSnapshot(io(), { cwd: w.project, sessionId: "s1", env: { LITCLAUDE_HOME: w.home, LITCLAUDE_HUD_STATE_ROOT: join(w.dir, "hud") } });
    assert.equal(snapshot.handoff.percent, 85);
    mkdirSync(join(w.project, ".litclaude", "auto-handoff"), { recursive: true });
    writeFileSync(join(w.project, ".litclaude", "auto-handoff", "settings.json"), JSON.stringify({ enabled: false, percent: 85 }));
    const off = await readLitSnapshot(io(), { cwd: w.project, sessionId: "s1", env: { LITCLAUDE_HOME: w.home, LITCLAUDE_HUD_STATE_ROOT: join(w.dir, "hud") } });
    assert.equal(off.handoff, null, "a typed off in the project holds in the band too");
    // A link and a too-large file are refused like every other guarded read.
    const link = world(t);
    writeFileSync(join(link.dir, "real.json"), JSON.stringify({ autoHandoff: 85 }));
    symlinkSync(join(link.dir, "real.json"), join(link.home, "config.json"));
    assert.deepEqual(await readInstallDefault(io(), { LITCLAUDE_HOME: link.home }), { state: "none", percent: null });
    const big = world(t, JSON.stringify({ autoHandoff: 85, pad: "x".repeat(70 * 1024) }));
    assert.deepEqual(await readInstallDefault(io(), { LITCLAUDE_HOME: big.home }), { state: "none", percent: null });
  });
});

describe("the install flag, the config key and the plain question", () => {
  const install = (w, args, options) => cli(w, ["install", ...args], options);

  it("saves a percent or off with --auto-handoff, on install and update, and never on a dry run", (t) => {
    const w = world(t);
    const dry = install(w, ["--dry-run", "--auto-handoff", "70"]);
    assert.equal(dry.status, 0, dry.stderr);
    assert.match(dry.stdout, /Would save the automatic handoff default: 70% \(.*config\.json\)/u);
    assert.equal(config(w), null);
    const done = install(w, ["--yes", "--auto-handoff", "70"]);
    assert.equal(done.status, 0, done.stderr);
    assert.deepEqual(config(w), { autoHandoff: 70 });
    assert.match(done.stdout, /AUTO_HANDOFF: 70% for every project \(change: litclaude-ai config autoHandoff <percent\|off>\)/u);
    const off = cli(w, ["update", "--yes", "--auto-handoff", "off"]);
    assert.equal(off.status, 0, off.stderr);
    assert.equal(config(w).autoHandoff, "off");
  });

  it("refuses a bad value before any change", (t) => {
    for (const args of [["--auto-handoff", "120"], ["--auto-handoff", "0"], ["--auto-handoff", "abc"], ["--auto-handoff", "80.5"], ["--auto-handoff"], ["--auto-handoff", "--yes"], ["--yes", "--auto-handoff", "-5"]]) {
      const w = world(t);
      const result = install(w, args);
      assert.equal(result.status, 64, args.join(" "));
      assert.match(result.stderr, /--auto-handoff must be a whole number from 1 to 99, or off/u);
      assert.equal(existsSync(join(w.dir, ".claude")), false, "nothing was installed");
      assert.equal(config(w), null);
    }
    const w = world(t);
    assert.equal(cli(w, ["update", "--auto-handoff", "abc"]).status, 64);
  });

  it("never asks and never changes the setting under --yes, a pipe or CI", (t) => {
    const w = world(t, { autoHandoff: 60 });
    for (const [args, env] of [[["--yes"], {}], [[], {}], [[], { CI: "1" }]]) {
      const run = install(w, args, { env: { ...env, LITCLAUDE_HUD_ACCENT_PROMPT: "0", LITCLAUDE_OUTPUT_STYLE_PROMPT: "0", LITCLAUDE_ICON_FONT_PROMPT: "0", LITCLAUDE_ATTRIBUTION_PROMPT: "0", LITCLAUDE_AGENT_FILE_PROMPT: "0", LITCLAUDE_EXTENSIONS_PROMPT: "0" }, input: "" });
      assert.equal(run.status, 0, run.stderr);
      assert.doesNotMatch(run.stdout, /Auto handoff:/u);
      assert.equal(config(w).autoHandoff, 60);
    }
    const none = world(t);
    assert.equal(install(none, ["--yes"]).status, 0);
    assert.equal(config(none)?.autoHandoff, undefined, "--yes saves no default");
  });

  it("asks one plain question with the saved value in brackets, and takes a number, off or Enter", (t) => {
    const plain = { LITCLAUDE_HUD_ACCENT_PROMPT: "0", LITCLAUDE_OUTPUT_STYLE_PROMPT: "0", LITCLAUDE_ICON_FONT_PROMPT: "0", LITCLAUDE_ATTRIBUTION_PROMPT: "0", LITCLAUDE_AGENT_FILE_PROMPT: "0", LITCLAUDE_EXTENSIONS_PROMPT: "0", LITCLAUDE_AUTO_HANDOFF_PROMPT: "1" };
    const ask = (w, input) => install(w, [], { env: plain, input });
    const w = world(t);
    const first = ask(w, "70\n");
    assert.equal(first.status, 0, first.stderr);
    assert.match(first.stdout, /Auto handoff: at what context percent should LIT write a handoff note\? A number from 1 to 99, or off \[off\]: /u);
    assert.equal(config(w).autoHandoff, 70);
    assert.match(ask(w, "\n").stdout, /or off \[70\]: /u);
    assert.equal(config(w).autoHandoff, 70, "Enter keeps it");
    assert.equal(ask(w, "55%\n").status, 0);
    assert.equal(config(w).autoHandoff, 55);
    const bad = ask(w, "banana\n");
    assert.match(bad.stdout, /AUTO_HANDOFF_WARNING: banana is not a number from 1 to 99 or off; keeping 55%/u);
    assert.equal(config(w).autoHandoff, 55);
    assert.equal(ask(w, "off\n").status, 0);
    assert.equal(config(w).autoHandoff, "off");
    const none = world(t);
    assert.equal(ask(none, "\n").status, 0);
    assert.equal(config(none)?.autoHandoff, undefined, "Enter on off with nothing saved writes nothing");
    const flagged = install(world(t), ["--auto-handoff", "40"], { env: plain, input: "70\n" });
    assert.doesNotMatch(flagged.stdout, /Auto handoff: at what/u, "the flag answers it");
  });

  it("sets, shows and refuses the default with `config autoHandoff`", (t) => {
    const w = world(t);
    assert.match(cli(w, ["config"]).stdout, /^autoHandoff unset +\(1-99, off\)$/mu);
    assert.match(cli(w, ["config", "autoHandoff", "65"]).stdout, /AUTO_HANDOFF: 65% for every project/u);
    assert.match(cli(w, ["config"]).stdout, /^autoHandoff 65 +\(1-99, off\)$/mu);
    assert.equal(config(w).autoHandoff, 65);
    assert.match(cli(w, ["config", "autoHandoff", "off"]).stdout, /AUTO_HANDOFF: off/u);
    assert.equal(config(w).autoHandoff, "off");
    for (const args of [["config", "autoHandoff", "100"], ["config", "autoHandoff"], ["config", "autoHandoff", "70", "extra"], ["config", "autoHandoff", "x"]]) {
      const run = cli(w, args);
      assert.equal(run.status, 64, args.join(" "));
      assert.match(run.stderr, /autoHandoff takes a whole number from 1 to 99, or off/u);
    }
    assert.equal(config(w).autoHandoff, "off");
    const other = world(t, { mark: "meta", autoHandoff: 50 });
    cli(other, ["config", "autoHandoff", "60"]);
    assert.deepEqual(config(other), { mark: "meta", autoHandoff: 60 }, "the other keys stay");
    const broken = world(t, "{ not json");
    assert.notEqual(cli(broken, ["config", "autoHandoff", "60"]).status, 0, "a config.json it cannot read is never overwritten");
    assert.equal(readFileSync(join(broken.home, "config.json"), "utf8"), "{ not json");
  });

  it("keeps the saved default through uninstall, like every other setting in config.json", (t) => {
    const w = world(t);
    assert.equal(install(w, ["--yes", "--auto-handoff", "70"]).status, 0);
    const gone = cli(w, ["uninstall"]);
    assert.equal(gone.status, 0, gone.stderr);
    assert.equal(config(w).autoHandoff, 70);
  });
});

describe("the dial in the real installer", { skip }, () => {
  const AUTO = "Auto handoff";
  const COLOUR = "Status-line colour";
  const STYLE = "Output style";
  const FONT = "Icon font [y/N]";
  const CREDIT = "Co-Authored-By line [Y/n]";
  const BLOCK = "LitFamily block [Y/n]";
  const PACK = "Skill pack [y/N]";

  // The environment a person's terminal has. A CI machine sets CI, which turns the cards off, and a developer
  // shell may set colour or prompt variables, so the test sets all of it itself.
  const terminalEnv = (w, env = {}) => {
    const childEnv = cliEnv({ ...baseEnv(w.home), HOME: w.dir, USERPROFILE: w.dir, CLAUDE_CONFIG_DIR: join(w.dir, ".claude"), LC_ALL: "C.UTF-8", TERM: "xterm-256color", COLORTERM: "truecolor", LITCLAUDE_HUD_GLYPHS: "basic" });
    for (const name of Object.keys(childEnv)) {
      if (["NO_COLOR", "FORCE_COLOR", "CI", "NODE_OPTIONS"].includes(name) || /^LITCLAUDE_.*_PROMPT$/u.test(name)) delete childEnv[name];
    }
    return Object.assign(childEnv, env);
  };
  const session = (t, steps, { stored, size = [90, 40], env = {} } = {}) => {
    const w = world(t, stored);
    const childEnv = terminalEnv(w, env);
    const result = spawnSync("python3", [join(root, "test/helpers/installer-keys.py"), process.execPath, cliPath, "install"], {
      cwd: w.dir, env: childEnv, encoding: "utf8", timeout: 60_000, input: JSON.stringify({ size, steps: steps.map(([text, keys, pause = 0.1]) => [text, keys, pause]) }),
    });
    assert.equal(result.status, 0, result.stderr || String(result.error));
    const run = JSON.parse(result.stdout);
    assert.equal(run.timedOut, false, strip(run.output));
    assert.equal(run.steps, steps.length, strip(run.output));
    assert.equal(run.cooked, true);
    return { ...run, w, text: strip(run.output).replaceAll("\r", ""), config: config(w), installed: existsSync(join(w.dir, ".claude/plugins/cache/litclaude-ai/litclaude", version)) };
  };
  const rest = [[CREDIT, "\r"], [BLOCK, "\r"], [PACK, "\r"]];
  const lead = [[COLOUR, "\r"], [STYLE, "\r"], [FONT, "\r"]];

  it("is the fourth of seven questions and Enter on it changes nothing", (t) => {
    const run = session(t, [...lead, [AUTO, "\r"], ...rest]);
    assert.equal(run.exit, 0, run.text);
    for (const step of [1, 2, 3, 4, 5, 6, 7]) assert.ok(run.text.includes(`LIT ${step}/7`), `LIT ${step}/7`);
    assert.match(run.text, /LIT 4\/7 +· Auto handoff/u);
    assert.match(run.text, /Off for now\. 40 is a good start\./u);
    assert.match(run.text, /✓ Auto handoff +off/u, "the card folds to one line");
    assert.equal(run.config.autoHandoff, undefined, "an untouched off with nothing saved writes nothing");
    assert.match(run.text, /Auto handoff +off for every project/u, "the closing summary says it too");
  });

  it("moves with the keys and saves what it shows", (t) => {
    const right = session(t, [...lead, [AUTO, "\x1b[C".repeat(13)], ["70%", "\r"], ...rest]);
    assert.equal(right.exit, 0, right.text);
    assert.equal(right.config.autoHandoff, 70, "off, 10, then twelve steps of 5 more");
    assert.match(right.text, /✓ Auto handoff +70%/u);
    assert.match(right.text, /Auto handoff +70% for every project/u);
    const typed = session(t, [...lead, [AUTO, "75"], ["75%", "\r"], ...rest]);
    assert.equal(typed.config.autoHandoff, 75);
    const clamp = session(t, [...lead, [AUTO, "\x1b[C".repeat(30)], ["95%", "\x1b[A"], ["96%", "\r"], ...rest]);
    assert.equal(clamp.config.autoHandoff, 96, "right stops at 95, up goes on to 96");
    const wrap = session(t, [...lead, [AUTO, "\x1b[D\x1b[D"], ["off", "\x1b[B"], ["off", "\r"], ...rest]);
    assert.equal(wrap.config.autoHandoff, undefined, "left stops at off, down does not wrap");
  });

  it("starts on the saved value, and o turns it off", (t) => {
    const keep = session(t, [...lead, [AUTO, "\r"], ...rest], { stored: { autoHandoff: 60 } });
    assert.match(keep.text, /✓ Auto handoff +60%/u);
    assert.equal(keep.config.autoHandoff, 60);
    assert.doesNotMatch(keep.text, /good start/u);
    const off = session(t, [...lead, [AUTO, "o"], ["off", "\r"], ...rest], { stored: { autoHandoff: 60 } });
    assert.equal(off.config.autoHandoff, "off");
    const same = session(t, [...lead, [AUTO, "\r"], ...rest], { stored: { autoHandoff: "off" } });
    assert.equal(same.config.autoHandoff, "off");
  });

  it("warns when the dial is at or above Claude Code's own compaction percent", (t) => {
    const run = session(t, [...lead, [AUTO, "90"], ["90%", "\r"], ...rest], { env: { CLAUDE_AUTOCOMPACT_PCT_OVERRIDE: "85" }, size: [100, 40] });
    assert.match(flat(run.text), /Claude Code compacts at 85% here \(CLAUDE_AUTOCOMPACT_PCT_OVERRIDE\)/u);
    const quiet = session(t, [...lead, [AUTO, "5"], ["5%", "\r"], ...rest], { env: { CLAUDE_AUTOCOMPACT_PCT_OVERRIDE: "85" } });
    assert.doesNotMatch(flat(quiet.text), /Claude Code compacts at/u);
  });

  it("says what the host does at that point", (t) => {
    const run = session(t, [...lead, [AUTO, "8"], ["8%", "0"], ["80%", "\r"], ...rest], { size: [110, 40] });
    assert.match(flat(run.text), /LIT writes the note and asks you to run \/compact\. A project can let LIT compact too: lit-handoff auto on 8 compact\./u);
    assert.match(flat(run.text), /auto on 80 compact\./u, "and the sentence follows the dial");
  });

  it("stops cleanly on Ctrl+C and leaves nothing behind", (t) => {
    const run = session(t, [...lead, [AUTO, "\x03"]], { stored: { autoHandoff: 60 } });
    assert.equal(run.exit, 1);
    assert.equal(run.installed, false);
    assert.deepEqual(run.config, { autoHandoff: 60 });
    assert.match(run.text, /Aborted with Ctrl\+C\n$/u);
  });

  it("is not asked when --auto-handoff already answers it, and the count says so", (t) => {
    const w = world(t);
    const result = spawnSync("python3", [join(root, "test/helpers/installer-keys.py"), process.execPath, cliPath, "install", "--auto-handoff", "65"], {
      cwd: w.dir, encoding: "utf8", timeout: 60_000, input: JSON.stringify({ size: [90, 40], steps: [[COLOUR, "\r", 0.1], [STYLE, "\r", 0.1], [FONT, "\r", 0.1], [CREDIT, "\r", 0.1], [BLOCK, "\r", 0.1], [PACK, "\r", 0.1]] }),
      env: terminalEnv(w),
    });
    const run = JSON.parse(result.stdout);
    const text = strip(run.output).replaceAll("\r", "");
    assert.equal(run.exit, 0, text);
    assert.ok(text.includes("LIT 6/6") && !text.includes("LIT 7/7"));
    assert.doesNotMatch(text, /LIT \d\/6 +· Auto handoff/u);
    assert.equal(config(w).autoHandoff, 65);
    assert.match(text, /Auto handoff +65% for every project/u);
  });

  it("is one of the questions the agent guide names, in the place the card appears", () => {
    const titles = INSTALL_QUESTIONS.map(({ title }) => title);
    assert.deepEqual(titles.slice(0, 4), ["Status-line colour", "Output style", "Icon font", "Auto handoff"]);
  });
});
