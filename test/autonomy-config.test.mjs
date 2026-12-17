// `autonomy` is reachable from the settings command, not only from --help: `litclaude-ai config` lists it with
// its choices, and `config autonomy <zero-touch|ask>` stores it.
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { it } from "node:test";

import { receiptHarness, repoRoot } from "./helpers/receipt-harness.mjs";

it("`litclaude-ai config` lists autonomy and `config autonomy ask|zero-touch` stores it", () => {
  const h = receiptHarness();
  const cli = (...args) => spawnSync(process.execPath, [join(repoRoot, "bin", "litclaude-ai.js"), ...args], { env: h.env, encoding: "utf8" });
  assert.match(cli("config").stdout, /autonomy zero-touch +\(zero-touch, ask\)/u);
  const set = cli("config", "autonomy", "ask");
  assert.equal(set.status, 0, set.stderr);
  assert.equal(JSON.parse(readFileSync(join(h.env.LITCLAUDE_HOME, "config.json"), "utf8")).autonomy, "ask");
  assert.match(cli("config").stdout, /autonomy ask/u);
  assert.notEqual(cli("config", "autonomy", "maybe").status, 0);
  const unknown = cli("config", "nosuch", "x");
  assert.notEqual(unknown.status, 0);
  assert.match(unknown.stderr + unknown.stdout, /Options: [^\n]*\bautonomy\b/u, "the unknown-option error names autonomy");
});
