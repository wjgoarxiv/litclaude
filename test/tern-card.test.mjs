// `litclaude-ai tern install|remove|status`, the one question after an install or update, and what uninstall takes back.
// LITCLAUDE_TERN_PROMPT=1 stands in for a terminal, as the installer's other *_PROMPT switches do.
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { appendFileSync, chmodSync, existsSync, lstatSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, readlinkSync, rmSync, symlinkSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { delimiter, join } from "node:path";
import { describe, it } from "node:test";
import { fileURLToPath } from "node:url";
import { folderHash, runTernCli, ternCardStep, ternEnvironment, ternOnDisk, ternPlaces, uninstallTernCard } from "../bin/tern-card.mjs";
import { windowsTern } from "../bin/tern-windows.mjs";
import { shellFreeCommand } from "../plugins/litclaude/lib/npm-invocation.mjs";

const root = fileURLToPath(new URL("..", import.meta.url));
const CLI = join(root, "bin", "litclaude-ai.js");
const { version } = JSON.parse(readFileSync(join(root, "package.json"), "utf8"));
const FAKE = join(root, "test", "helpers", "fake-tern.mjs");
const APP = "/Applications/Tern.app/Contents/MacOS/tern";
const skip = process.platform === "win32" ? "the stand-in tern is a shell script" : false;
const ASK = { LITCLAUDE_TERN_PROMPT: "1" };

const box = (t) => {
  const dir = mkdtempSync(join(tmpdir(), "litclaude-tern-card-"));
  t.after(() => rmSync(dir, { recursive: true, force: true, maxRetries: 10, retryDelay: 100 }));
  const log = join(dir, "tern.log");
  mkdirSync(join(dir, "bin"));
  writeFileSync(join(dir, "bin", "tern"), `#!/bin/sh\nexec '${process.execPath}' '${FAKE}' "$@"\n`);
  chmodSync(join(dir, "bin", "tern"), 0o755);
  const env = { ...process.env };
  for (const key of Object.keys(env)) if (/^(?:LITCLAUDE_|CLAUDE_|TERN_)/u.test(key) || key === "CI") delete env[key];
  Object.assign(env, {
    PATH: `${join(dir, "bin")}${delimiter}${process.env.PATH}`, HOME: dir, CLAUDE_CONFIG_DIR: join(dir, "claude"), LITCLAUDE_HOME: join(dir, "lit"), XDG_CACHE_HOME: join(dir, "cache"),
    TERN_CONFIG_DIR: join(dir, "tern"), FAKE_TERN_LOG: log, NO_COLOR: "1",
  });
  for (const name of ["HUD_ACCENT", "OUTPUT_STYLE", "ATTRIBUTION", "AGENT_FILE", "EXTENSIONS", "AUTO_HANDOFF"]) env[`LITCLAUDE_${name}_PROMPT`] = "0";
  const run = (args, { input = "", ...extra } = {}) => spawnSync(process.execPath, [CLI, ...args], { cwd: dir, encoding: "utf8", input, env: { ...env, LITCLAUDE_NO_UPDATE_CHECK: "1", LITCLAUDE_NO_AUTO_UPDATE: "1", ...extra }, timeout: 120_000 });
  const plugin = join(dir, "tern", "plugins", "litclaude");
  const phone = join(dir, "tern", "plugins", "litclaude-phone");
  return {
    dir, plugin, phone, sheet: join(dir, "lit", "tern", "phone.css"), run, env,
    tern: (args, options) => run(["tern", ...args], options),
    changes: () => (existsSync(log) ? readFileSync(log, "utf8").trim().split("\n").filter((line) => line !== "plugin dir --json") : []),
  };
};
const ours = (b) => JSON.parse(readFileSync(join(b.plugin, "config.json"), "utf8"));

describe("litclaude-ai tern", { skip }, () => {
  it("asks first: only a yes adds the card, and the copy knows where the pane files are", (t) => {
    const b = box(t);
    for (const input of ["n\n", "\n", ""]) {
      const no = b.tern(["install"], { ...ASK, input });
      assert.equal(no.status, 0, no.stderr);
      assert.match(no.stdout, /Install now\? \[y\/N\]/u);
      assert.match(no.stdout, /Nothing changed/u);
    }
    assert.deepEqual(b.changes(), []);
    const yes = b.tern(["install"], { ...ASK, input: "y\n" });
    assert.equal(yes.status, 0, yes.stderr);
    assert.deepEqual(b.changes(), ["plugin install <dir>", "plugin install <dir>"]);
    assert.deepEqual(ours(b), { folder: join(b.dir, "lit", "tern"), version: `v${version}`, phone: b.sheet, tern: "tern" });
    assert.match(b.tern(["status"]).stdout, /The LIT card is in Tern/u);
  });

  it("without a terminal it only shows the plan; --yes runs it; --dry-run never does", (t) => {
    const b = box(t);
    const plan = b.tern(["install"]);
    assert.equal(plan.status, 0, plan.stderr);
    assert.match(plan.stdout, /--yes/u);
    assert.equal(b.run(["--dry-run", "tern", "install", "--yes"]).status, 0);
    assert.equal(b.tern(["install", "--yes", "--dry-run"]).status, 0);
    assert.deepEqual(b.changes(), []);
    assert.equal(b.tern(["install", "--yes"]).status, 0);
    assert.ok(existsSync(b.plugin));
    assert.equal(b.tern(["install", "--yes"]).status, 0);
    assert.equal(b.changes().length, 2, "the same version is not installed twice");
    assert.equal(b.tern(["remove", "--yes"]).status, 0);
    assert.deepEqual(b.changes(), ["plugin install <dir>", "plugin install <dir>", "plugin remove litclaude-phone", "plugin remove litclaude"]);
    assert.match(b.tern(["status"]).stdout, /not in Tern/u);
  });

  it("never replaces or removes a plugin of the same name that is not ours, a link, or a copy the user changed", (t) => {
    const cases = {
      foreign: (b) => {
        mkdirSync(b.plugin, { recursive: true });
        writeFileSync(join(b.plugin, "plugin.toml"), 'schema = 1\nid = "litclaude"\n');
        return b.plugin;
      },
      "foreign in another folder": (b) => {
        const other = join(b.dir, "tern", "plugins", "mine");
        mkdirSync(other, { recursive: true });
        writeFileSync(join(other, "plugin.toml"), 'schema = 1\nid = "litclaude"\n');
        return other;
      },
      linked: (b) => {
        mkdirSync(join(b.dir, "tern", "plugins"), { recursive: true });
        writeFileSync(join(b.dir, "tern", "plugins", "litclaude.path"), `${join(b.dir, "work")}\n`);
        return join(b.dir, "work");
      },
      "linked folder": (b) => {
        mkdirSync(join(b.dir, "work"));
        mkdirSync(join(b.dir, "tern", "plugins"), { recursive: true });
        symlinkSync(join(b.dir, "work"), b.plugin);
        return b.plugin;
      },
      edited: (b) => {
        assert.equal(b.tern(["install", "--yes"]).status, 0);
        appendFileSync(join(b.plugin, "card.luau"), "-- mine\n");
        return b.plugin;
      },
    };
    for (const [name, prepare] of Object.entries(cases)) {
      const b = box(t);
      const place = prepare(b);
      const before = b.changes().length;
      for (const verb of ["install", "remove"]) {
        const result = b.tern([verb, "--yes"]);
        assert.equal(result.status, 1, `${name}: ${verb}`);
        assert.ok(result.stderr.includes(place), `${name}: ${verb} says where it is: ${result.stderr}`);
      }
      assert.ok(b.tern(["status"]).stdout.includes(place), name);
      assert.equal(b.changes().length, before, `${name}: tern was not asked to change anything`);
    }
  });

  it("a tern that fails leaves nothing recorded and says why", (t) => {
    const b = box(t);
    const failed = b.tern(["install", "--yes"], { FAKE_TERN_FAIL: "1" });
    assert.equal(failed.status, 1);
    assert.match(failed.stderr, /the disk is full/u);
    assert.ok(!existsSync(join(b.dir, "lit", "tern-card.json")));
    assert.equal(b.tern(["install", "--yes"]).status, 0);
    assert.equal(b.tern(["remove", "--yes"], { FAKE_TERN_FAIL: "1" }).status, 1);
    assert.equal(b.tern(["remove", "--yes"]).status, 0, "still known as ours");
  });

  it("the phone's plugin reads its sheet through a link, so a new card starts no other plugin again; one of the user's stays", (t) => {
    const b = box(t);
    assert.doesNotMatch(b.tern(["install", "--yes"]).stdout, /on this computer only/u);
    assert.equal(readlinkSync(join(b.phone, "phone.css")), b.sheet);
    writeFileSync(b.sheet, ".card {}");
    assert.match(b.tern(["install", "--yes"]).stdout, /up to date/u, "a card that was drawn is no change");
    rmSync(b.phone, { recursive: true });
    assert.equal(b.tern(["install", "--yes"]).status, 0);
    assert.ok(lstatSync(join(b.phone, "phone.css")).isSymbolicLink(), "a lost one comes back");

    const other = box(t);
    mkdirSync(other.phone, { recursive: true });
    writeFileSync(join(other.phone, "plugin.toml"), 'schema = 1\nid = "litclaude-phone"\n');
    assert.match(other.tern(["install", "--yes"]).stdout, /on this computer only/u, "and that is said");
    assert.deepEqual(ours(other), { folder: join(other.dir, "lit", "tern"), version: `v${version}` }, "then the cards are not drawn for phones");
    assert.equal(other.tern(["remove", "--yes"]).status, 0);
    assert.ok(existsSync(other.phone) && !existsSync(other.plugin));
  });

  it("refuses an unknown word", (t) => {
    const b = box(t);
    assert.equal(b.tern(["instal"]).status, 64);
    assert.equal(b.tern(["install", "--force"]).status, 64);
  });
});

describe("the LIT card with the product's own install, update and uninstall", { skip }, () => {
  it("asks once, remembers a No, and the install's --yes is no answer to it", { timeout: 240_000 }, (t) => {
    const b = box(t);
    const quiet = b.run(["install", "--yes"], ASK);
    assert.equal(quiet.status, 0, quiet.stderr);
    assert.doesNotMatch(quiet.stdout, /\[y\/N\]/u);
    assert.match(quiet.stdout, /litclaude-ai tern install/u);
    const no = b.run(["update"], { ...ASK, input: "n\n" });
    assert.match(no.stdout, /LIT card.*\[y\/N\]/u);
    assert.doesNotMatch(b.run(["update"], { ...ASK, input: "y\n" }).stdout, /LIT card.*\[y\/N\]/u);
    assert.deepEqual(b.changes(), []);
  });

  it("a yes adds it, an update brings the new version in place of ours, and uninstall takes only ours back", { timeout: 240_000 }, (t) => {
    const b = box(t);
    assert.equal(b.run(["install"], { ...ASK, input: "y\n" }).status, 0);
    assert.ok(existsSync(b.plugin));
    // As an older LitClaude left it: other files, recorded with their own hash.
    const record = join(b.dir, "lit", "tern-card.json");
    writeFileSync(join(b.plugin, "config.json"), JSON.stringify({ folder: "/old" }));
    const changed = b.run(["update", "--yes"]);
    assert.deepEqual(ours(b), { folder: "/old" }, "a copy the user changed stays as it is");
    assert.ok(changed.stdout.includes(b.plugin), "and the update says where");
    writeFileSync(record, JSON.stringify({ path: b.plugin, sha256: folderHash(b.plugin) }));
    rmSync(b.phone, { recursive: true });
    const update = b.run(["update", "--yes"]);
    assert.equal(update.status, 0, update.stderr);
    assert.equal(ours(b).folder, join(b.dir, "lit", "tern"));
    assert.equal(b.changes().at(-1), "plugin install <dir> --force");
    assert.ok(existsSync(b.phone), "with the piece for phones an older one had not");
    assert.match(b.run(["--dry-run", "uninstall"]).stdout, /Would remove the LIT card/u);
    assert.ok(existsSync(b.plugin));
    const gone = b.run(["uninstall"]);
    assert.equal(gone.status, 0, gone.stderr);
    assert.ok(!existsSync(b.plugin) && !existsSync(b.phone));
    assert.ok(!existsSync(record));
    assert.ok(!existsSync(join(b.dir, "lit", "tern")));
  });
});

describe("where Tern is looked for", () => {
  it("knows where Tern installs itself on every system", () => {
    const at = (platform, home, env = {}) => ternPlaces({ platform, home, env });
    assert.deepEqual(at("win32", "C:\\Users\\me", { LOCALAPPDATA: "D:\\Local" }), ["D:\\Local\\Programs\\Tern\\tern.exe"]);
    assert.deepEqual(at("win32", "C:\\Users\\me"), ["C:\\Users\\me\\AppData\\Local\\Programs\\Tern\\tern.exe"]);
    assert.deepEqual(at("freebsd", "/home/me"), []);
    if (skip) return;
    assert.deepEqual(at("darwin", "/Users/me"), [APP, `/Users/me${APP}`]);
    assert.deepEqual(at("linux", "/home/me"), ["/home/me/.local/bin/tern", "/home/me/.local/share/tern/build/tern"]);
  });

  it("a Windows PATH leads to tern.exe or to the console launcher tern.com", () => {
    const folder = "C:\\Users\\me\\AppData\\Local\\Programs\\Tern";
    for (const files of [["tern.exe"], ["tern.com"], ["tern.com", "tern.exe"]]) {
      const exists = (path) => files.some((name) => path.toLowerCase() === `${folder}\\${name}`.toLowerCase());
      const { command, args } = shellFreeCommand("tern", ["plugin", "dir", "--json"], { platform: "win32", env: { Path: `C:\\Windows;${folder}` }, exists });
      assert.equal(command.toLowerCase(), `${folder}\\${files[0]}`.toLowerCase());
      assert.deepEqual(args, ["plugin", "dir", "--json"]);
    }
  });

  it("the file check goes by the names of the system", (t) => {
    const dir = mkdtempSync(join(tmpdir(), "litclaude-tern-disk-"));
    t.after(() => rmSync(dir, { recursive: true, force: true }));
    const there = (platform, env = { PATH: dir }) => ternOnDisk({ platform, home: join(dir, "home"), env });
    assert.equal(there("win32"), false);
    writeFileSync(join(dir, "tern.exe"), "");
    assert.equal(there("win32"), true);
    if (skip) return;
    assert.equal(there("linux"), false, "a Tern for Windows on the PATH of WSL is not the Linux one");
    writeFileSync(join(dir, "tern"), "");
    assert.equal(there("linux"), true);
    assert.equal(there("linux", { PATH: dir, LITCLAUDE_TERN_APP: join(dir, "gone") }), false);
  });

  it("uses a Tern that is not on PATH, and names the places when there is none", { skip }, async (t) => {
    const b = box(t);
    const env = { ...b.env, PATH: "/usr/bin:/bin" };
    const status = async () => {
      let out = "";
      const code = await runTernCli(["status"], { env, litHome: join(b.dir, "lit"), platform: "linux", home: b.dir, stdout: { write: (text) => (out += text) } });
      return [code, out];
    };
    const place = join(b.dir, ".local", "share", "tern", "build", "tern");
    const [code, none] = await status();
    assert.equal(code, 0);
    assert.match(none, /^Tern was not found\./u);
    assert.ok(none.includes("tern on PATH") && none.includes(place) && !none.includes("/Applications"), none);
    mkdirSync(join(place, ".."), { recursive: true });
    symlinkSync(join(b.dir, "bin", "tern"), place);
    assert.match((await status())[1], /not in Tern\. Add it with/u);
  });
});

describe("a computer without Tern", { skip }, () => {
  const NONE = { LITCLAUDE_TERN_APP: "/nonexistent/tern" };

  it("the general help names tern only where a file check finds one, and starts no program for it", (t) => {
    const b = box(t);
    const helps = (extra) => [b.run(["--help"], extra).stdout, b.run([], extra).stderr];
    for (const help of helps({})) {
      assert.match(help, /\|extensions\|tern\|agent-file\|/u);
      assert.match(help, /^  tern <install\|remove\|status>$/mu);
    }
    for (const help of helps(NONE)) {
      assert.match(help, /\|extensions\|agent-file\|/u);
      assert.match(help, /shows every option\.\n\nPublic read options:/u);
      assert.doesNotMatch(help, /\btern\b/iu);
    }
    assert.ok(!existsSync(join(b.dir, "tern.log")), "tern was not started");
    assert.match(b.tern(["--help"], NONE).stdout, /^Usage: litclaude-ai tern <install\|remove\|status>/mu);
    const install = b.tern(["install", "--yes"], NONE);
    assert.equal(install.status, 1);
    assert.match(install.stdout, /^Tern was not found\. .*\/nonexistent\/tern/mu);
  });

  it("install, update and doctor say nothing about it, and a Tern that comes later is offered", { timeout: 240_000 }, (t) => {
    const b = box(t);
    for (const args of [["install"], ["update"], ["doctor"]]) {
      const { stdout, stderr } = b.run(args, { ...ASK, ...NONE, input: "y\n" });
      assert.doesNotMatch(`${stdout}${stderr}`.replaceAll(b.dir, ""), /\btern\b/iu, args[0]);
    }
    assert.match(b.run(["update"], { ...ASK, input: "n\n" }).stdout, /LIT card.*\[y\/N\]/u);
  });
});

it("the real tern takes the card in and out of a folder of its own", { skip: skip || (existsSync(APP) ? false : "Tern is not installed") }, (t) => {
  const b = box(t);
  const short = mkdtempSync("/tmp/lc-tern-");
  t.after(() => rmSync(short, { recursive: true, force: true }));
  rmSync(join(b.dir, "bin", "tern"));
  symlinkSync(APP, join(b.dir, "bin", "tern"));
  const real = { TERN_DAEMON_SOCKET: join(short, "d.sock") };
  const added = b.tern(["install", "--yes"], real);
  assert.equal(added.status, 0, added.stderr);
  assert.ok(readdirSync(b.plugin).includes("plugin.toml"));
  assert.equal(readlinkSync(join(b.phone, "phone.css")), b.sheet);
  const removed = b.tern(["remove", "--yes"], real);
  assert.equal(removed.status, 0, removed.stderr);
  assert.ok(!existsSync(b.plugin) && !existsSync(b.phone));
});

it("gives Tern the folders of Windows that an unattended update leaves out", () => {
  const home = "C:\\Users\\me";
  const given = { PATH: "p", USERPROFILE: home };
  assert.deepEqual(ternEnvironment(given, { platform: "win32", home }), { ...given, APPDATA: `${home}\\AppData\\Roaming`, LOCALAPPDATA: `${home}\\AppData\\Local` });
  assert.equal(ternEnvironment({ ...given, APPDATA: "D:\\roam" }, { platform: "win32", home }).APPDATA, "D:\\roam");
  assert.equal(ternEnvironment(given, { platform: "darwin", home }), given);
});

// WSL: the window is Tern for Windows, which reads its own plugins only. `tern.exe` and `wslpath` are stand-ins that take
// and give Windows paths as the real ones do.
describe("the LIT card from WSL in Tern for Windows", { skip }, () => {
  const wslBox = (t) => {
    const b = box(t);
    const win = join(b.dir, "win");
    const script = (name, body) => {
      writeFileSync(join(b.dir, "bin", name), `#!/bin/sh\n${body}\n`);
      chmodSync(join(b.dir, "bin", name), 0o755);
    };
    script("wslpath", `echo "$1" >> '${b.dir}/wslpath.log'
case "$1" in -w) printf '%s\\n' "//wsl.localhost/Test$2" | tr / '\\\\' ;; -u) printf '%s\\n' "$2" | sed 's/^C://' ;; esac`);
    script("tern.exe", `for x in "$@"; do case "$x" in //wsl.localhost/Test/*) x="\${x#//wsl.localhost/Test}" ;; /*) echo 'no such folder in Windows' >&2; exit 1 ;; esac; set -- "$@" "$x"; shift; done
FAKE_TERN_LOG='${b.dir}/win.log' TERN_CONFIG_DIR='${win}' exec '${process.execPath}' '${FAKE}' "$@"`);
    const out = [];
    const io = { write: (text) => out.push(text) };
    const given = { env: { ...b.env, FAKE_TERN_FAIL: "" }, litHome: join(b.dir, "lit"), windows: { wsl: true }, stdin: {}, stdout: io, stderr: io };
    return {
      ...b, given, there: join(win, "plugins", "litclaude"),
      cli: async (args, extra = {}) => { out.length = 0; const status = await runTernCli(args, { ...given, ...extra }); return { status, text: out.join("") }; },
      update: (extra = {}) => ternCardStep({ ...given, assumeYes: true, ...extra }).finish(false),
      asked: () => ["wslpath.log", "win.log"].some((name) => existsSync(join(b.dir, name))),
    };
  };
  const config = (folder) => JSON.parse(readFileSync(join(folder, "config.json"), "utf8"));

  it("goes into both, and the Windows copy reads the same folder over the network path", async (t) => {
    const b = wslBox(t);
    assert.match((await b.cli(["install"])).text, /and in Tern for Windows, into /u);
    assert.ok(!existsSync(b.there));
    const { status, text } = await b.cli(["install", "--yes"]);
    assert.equal(status, 0, text);
    assert.match(text, /in Tern for Windows too/u);
    assert.deepEqual(config(b.there), { folder: `//wsl.localhost/Test${join(b.dir, "lit", "tern")}`, version: `v${version}`, wsl: true });
    assert.equal(config(b.plugin).wsl, undefined);
    assert.match((await b.cli(["status"])).text, /is in Tern: .*\n.*is in Tern for Windows: /u);
    assert.equal(b.update(), null, "nothing to say when both are current");
    assert.match((await b.cli(["remove", "--yes"])).text, /out of Tern for Windows too/u);
    assert.ok(!existsSync(b.there) && !existsSync(b.plugin));
  });

  it("an update brings it to those who said yes before, and only to them", async (t) => {
    const b = wslBox(t);
    b.update();
    assert.ok(!existsSync(b.there), "no yes yet");
    await b.cli(["install", "--yes"], { windows: { wsl: false } });
    assert.ok(existsSync(b.plugin) && !existsSync(b.there));
    assert.match(b.update(), /in Tern for Windows too/u);
    assert.ok(existsSync(b.there));
    rmSync(b.there, { recursive: true });
    assert.equal(b.update(), null, "taken out in Tern: it stays out");
    assert.ok(!existsSync(b.there));
    await b.cli(["install", "--yes"]);
    assert.ok(existsSync(b.there), "until it is asked for again");
    assert.ok(uninstallTernCard(b.given).some((line) => /Tern for Windows/u.test(line)));
    assert.ok(!existsSync(b.there) && !existsSync(b.plugin));
  });

  it("leaves a plugin alone that it did not add there, and a refusal does not harm the install", async (t) => {
    const b = wslBox(t);
    mkdirSync(b.there, { recursive: true });
    writeFileSync(join(b.there, "plugin.toml"), 'id = "litclaude"\n');
    const { status, text } = await b.cli(["install", "--yes"]);
    assert.equal(status, 0, text);
    assert.match(text, /In Tern for Windows, .* did not add, so it stays/u);
    assert.deepEqual(readdirSync(b.there), ["plugin.toml"]);
  });

  it("outside WSL it starts nothing, says nothing and writes the same record as before", async (t) => {
    const b = wslBox(t);
    const windows = { wsl: false };
    const { text } = await b.cli(["install", "--yes"], { windows });
    assert.doesNotMatch(text + (await b.cli(["status"], { windows })).text, /Windows, |for Windows/u);
    assert.equal(b.update({ windows }), null);
    assert.deepEqual(Object.keys(JSON.parse(readFileSync(join(b.dir, "lit", "tern-card.json"), "utf8"))), ["path", "sha256", "phone"]);
    for (const platform of ["darwin", "win32"]) assert.equal(windowsTern({ env: b.env, platform }), null);
    assert.ok(!b.asked());
  });
});
