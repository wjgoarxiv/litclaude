// Claude Code's own `spinnerVerbs` setting: an install fills it with fire words, a list the user set is never
// touched, and `config spinner off` or uninstall takes LitClaude's list out again.
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdirSync, mkdtempSync, readFileSync, realpathSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, it } from "node:test";
import { fileURLToPath } from "node:url";

import { applySpinnerVerbs, cardVerb, FIRE_VERBS, removeSpinnerVerbs } from "../plugins/litclaude/lib/spinner-verbs.mjs";

const binPath = join(fileURLToPath(new URL("..", import.meta.url)), "bin", "litclaude-ai.js");
const FIRE = { mode: "replace", verbs: [...FIRE_VERBS] };

describe("spinner verbs on settings.json data", () => {
  it("ships a varied list of short, unique words, each with a flame, that replaces the built-in ones", () => {
    assert.ok(FIRE_VERBS.length >= 24);
    assert.equal(new Set(FIRE_VERBS).size, FIRE_VERBS.length);
    for (const verb of FIRE_VERBS) assert.match(verb, /^🔥 [A-Z]+ING(?: [A-Z]+){0,3}$/u);
  });

  it("fills an empty setting, refreshes its own older list and takes it out again", () => {
    const settings = { theme: "dark" };
    const record = {};
    assert.equal(applySpinnerVerbs(settings, record), "on");
    assert.deepEqual(settings.spinnerVerbs, FIRE);
    const old = { mode: "replace", verbs: ["Burning"] };
    settings.spinnerVerbs = old;
    record.spinnerVerbs = structuredClone(old);
    assert.equal(applySpinnerVerbs(settings, record), "on");
    assert.deepEqual(settings.spinnerVerbs, FIRE);
    removeSpinnerVerbs(settings, record);
    assert.deepEqual([settings, record], [{ theme: "dark" }, {}]);
  });

  it("leaves a list the user set alone, before or after LitClaude's", () => {
    const own = { mode: "append", verbs: ["Pondering"] };
    const settings = { spinnerVerbs: structuredClone(own) };
    const record = {};
    assert.equal(applySpinnerVerbs(settings, record), "user");
    removeSpinnerVerbs(settings, record);
    assert.deepEqual([settings.spinnerVerbs, record], [own, {}]);
    const later = {};
    applySpinnerVerbs(later, record);
    later.spinnerVerbs = structuredClone(own);
    assert.equal(applySpinnerVerbs(later, record), "user");
    removeSpinnerVerbs(later, record);
    assert.deepEqual([later.spinnerVerbs, record], [own, {}]);
  });

  it("gives the card in Tern a short one of these words, only while the list is LitClaude's", () => {
    const settings = { litclaude: {} };
    applySpinnerVerbs(settings, settings.litclaude);
    const words = new Set(Array.from({ length: 60 }, (_, turn) => cardVerb(settings, turn, 4)));
    assert.equal(words.size, 13);
    for (const word of words) assert.ok(FIRE_VERBS.includes(`🔥 ${word}`) && word.length <= "thinking".length, word);
    assert.notEqual(cardVerb(settings, 7, 4), cardVerb(settings, 7, 6), "two chats that start together");
    for (const other of [null, {}, { ...settings, spinnerVerbs: undefined }, { ...settings, spinnerVerbs: { mode: "append", verbs: ["Pondering"] } }, { spinnerVerbs: settings.spinnerVerbs }]) assert.equal(cardVerb(other, 7, 4), null);
  });
});

describe("spinner verbs through the CLI", () => {
  const run = (before, steps) => {
    const dir = realpathSync(mkdtempSync(join(tmpdir(), "litclaude-spinner-")));
    try {
      const claudeHome = join(dir, "claude");
      const env = { ...process.env, LITCLAUDE_HOME: join(dir, "lit"), CLAUDE_HOME: claudeHome };
      delete env.CLAUDE_CONFIG_DIR;
      mkdirSync(claudeHome, { recursive: true });
      const path = join(claudeHome, "settings.json");
      writeFileSync(path, `${JSON.stringify(before)}\n`);
      steps((...args) => spawnSync(process.execPath, [binPath, "--no-auto-update", ...args], { encoding: "utf8", env }), () => JSON.parse(readFileSync(path, "utf8")));
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  };

  it("install turns it on, off survives the next install, on and uninstall work", { timeout: 300_000 }, () => run({ theme: "dark" }, (cli, settings) => {
    const install = cli("install", "--yes");
    assert.equal(install.status, 0, install.stderr);
    assert.match(install.stdout, /^SPINNER: on/mu);
    assert.deepEqual(settings().spinnerVerbs, FIRE);
    assert.match(cli("doctor").stdout, /^SPINNER: on/mu);
    assert.match(cli("config", "spinner", "off").stdout, /^SPINNER: off/mu);
    assert.equal(settings().spinnerVerbs, undefined);
    assert.match(cli("install", "--yes").stdout, /^SPINNER: off/mu);
    assert.equal(settings().spinnerVerbs, undefined);
    assert.equal(cli("config", "spinner", "on").status, 0);
    assert.equal(cli("install", "--yes").status, 0);
    assert.deepEqual(settings().spinnerVerbs, FIRE);
    assert.equal(cli("config", "spinner", "maybe").status, 64);
    assert.match(cli("config").stdout, /^spinner +on /mu);
    assert.equal(cli("uninstall").status, 0);
    assert.equal(settings().spinnerVerbs, undefined);
  }));

  it("keeps the user's own words through install and uninstall, and says so", { timeout: 300_000 }, () => run({ spinnerVerbs: { mode: "append", verbs: ["Pondering"] } }, (cli, settings) => {
    assert.match(cli("install", "--yes").stdout, /^SPINNER: your own/mu);
    assert.equal(cli("uninstall").status, 0);
    assert.deepEqual(settings().spinnerVerbs, { mode: "append", verbs: ["Pondering"] });
  }));
});
