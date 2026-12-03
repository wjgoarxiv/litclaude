// Backlog 9.143: a session whose folder sat inside LitClaude's own install or cache folder left a `.litclaude/`
// there, and the next `update` stopped with INSTALL_OWNERSHIP_CONFLICT. No state writer may create or add to a
// state folder inside the plugin's install folders.
import assert from "node:assert/strict";
import { mkdirSync, mkdtempSync, readdirSync, realpathSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { spawnSync } from "node:child_process";
import { afterEach, test } from "node:test";
import { fileURLToPath } from "node:url";

import { prepareStateDir } from "../plugins/litclaude/lib/project-state-root.mjs";
import { readCaptureSettings } from "../plugins/litclaude/lib/wikify-knowledge.mjs";
import { runScaffoldPlanCli } from "../plugins/litclaude/scripts/scaffold-plan.mjs";
import { runTeamCli } from "../plugins/litclaude/skills/lit-team/scripts/team.mjs";

const repoRoot = fileURLToPath(new URL("..", import.meta.url));
const hookPath = join(repoRoot, "plugins", "litclaude", "bin", "litclaude-hook.js");

const cleanups = [];
afterEach(() => {
  while (cleanups.length) rmSync(cleanups.pop(), { recursive: true, force: true });
});
const scratch = () => {
  const dir = realpathSync(mkdtempSync(join(tmpdir(), "state-install-")));
  cleanups.push(dir);
  return dir;
};

// Every path below `dir`, relative, so a created or extended `.litclaude` shows up in a before/after compare.
const listing = (dir, prefix = "") => readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
  const rel = prefix ? `${prefix}/${entry.name}` : entry.name;
  return entry.isDirectory() ? [rel, ...listing(join(dir, entry.name), rel)] : [rel];
}).sort();

const SESSION = "11111111-2222-3333-4444-555555555555";
const hook = (event, cwd, extra = {}, env = {}) => {
  const input = { cwd, session_id: SESSION, prompt_id: "p", hook_event_name: event, ...extra };
  const result = spawnSync(process.execPath, [hookPath, event], {
    cwd,
    encoding: "utf8",
    env: { ...process.env, CLAUDE_CODE_SESSION_ID: "", HERDR_PANE_ID: "", ...env },
    input: JSON.stringify(input),
  });
  assert.equal(result.status, 0, result.stderr);
};
const fireEvents = (cwd, env = {}) => {
  hook("session-start", cwd, { source: "startup" }, env);
  hook("user-prompt-submit", cwd, { prompt: "lit plan the next step" }, env);
  hook("pre-tool-use", cwd, { tool_name: "Skill", tool_input: { skill: "litclaude:review-work" } }, env);
  hook("post-tool-use", cwd, { tool_name: "Read", tool_input: { file_path: join(cwd, "package.json") }, tool_response: {} }, env);
  hook("pre-compact", cwd, { trigger: "auto" }, env);
  hook("session-start", cwd, { source: "compact" }, env);
  hook("stop", cwd, { stop_hook_active: false }, env);
  hook("session-end", cwd, {}, env);
};

const installFolders = {
  "a host cache version folder": (base) => join(base, ".claude", "plugins", "cache", "litclaude-ai", "litclaude", "1.0.77"),
  "a cache folder of another marketplace name": (base) => join(base, ".claude", "plugins", "cache", "somewhere", "litclaude", "1.0.77"),
  "the compatibility copy under the LitClaude home": (base) => join(base, ".litclaude", "litclaude-ai", "1.0.77"),
  "the marketplace copy under the LitClaude home": (base) => join(base, ".litclaude", "marketplaces", "litclaude-ai"),
};

for (const [name, folder] of Object.entries(installFolders)) {
  test(`hooks started inside ${name} write no .litclaude there`, () => {
    const base = scratch();
    const install = folder(base);
    mkdirSync(join(install, "skills"), { recursive: true });
    writeFileSync(join(install, "package.json"), "{}\n");
    const before = listing(base);
    fireEvents(install);
    fireEvents(join(install, "skills"));
    assert.deepEqual(listing(base), before, "no state folder or file appears");
  });
}

test("hooks started inside the folder CLAUDE_PLUGIN_ROOT names write no .litclaude there", () => {
  const base = scratch();
  const pluginRoot = join(base, "anywhere", "plugin");
  mkdirSync(join(pluginRoot, "lib"), { recursive: true });
  writeFileSync(join(pluginRoot, "package.json"), "{}\n");
  const before = listing(base);
  fireEvents(pluginRoot, { CLAUDE_PLUGIN_ROOT: pluginRoot });
  fireEvents(join(pluginRoot, "lib"), { CLAUDE_PLUGIN_ROOT: pluginRoot });
  assert.deepEqual(listing(base), before);
});

test("an existing .litclaude inside a cache folder receives no new records", () => {
  const base = scratch();
  const install = folderOf(base);
  mkdirSync(join(install, ".litclaude", "rules"), { recursive: true });
  writeFileSync(join(install, "package.json"), "{}\n");
  const before = listing(base);
  fireEvents(install);
  assert.deepEqual(listing(base), before);
});

test("the wikify knowledge store refuses to create its folder inside an install folder", () => {
  const base = scratch();
  const install = folderOf(base);
  mkdirSync(install, { recursive: true });
  const before = listing(base);
  assert.throws(() => readCaptureSettings(install), /inside the plugin install folder/u);
  assert.deepEqual(listing(base), before);
});

test("a project outside the install folders still keeps its state", () => {
  const base = scratch();
  const project = join(base, "project");
  mkdirSync(join(project, ".git"), { recursive: true });
  fireEvents(project);
  assert.ok(listing(base).includes("project/.litclaude"), "an ordinary project keeps its .litclaude");
});

test("prepareStateDir refuses a state folder inside an install folder and creates nothing", () => {
  const base = scratch();
  const install = folderOf(base);
  mkdirSync(install, { recursive: true });
  assert.equal(prepareStateDir(join(install, ".litclaude", "liveness")), false);
  assert.deepEqual(readdirSync(install), []);
  const project = join(base, "project");
  mkdirSync(project);
  assert.equal(prepareStateDir(join(project, ".litclaude", "liveness")), true);
});

function folderOf(base) {
  return installFolders["a host cache version folder"](base);
}

// The two model-run scripts that create `.litclaude/` themselves must refuse inside an install folder.
for (const [name, folder] of Object.entries(installFolders)) {
  test(`lit-team init inside ${name} creates no .litclaude there`, () => {
    const base = scratch();
    const install = folder(base);
    mkdirSync(install, { recursive: true });
    writeFileSync(join(install, "package.json"), "{}\n");
    const before = listing(base);
    const out = [];
    const err = [];
    const io = { stdout: { write: (t) => out.push(t) }, stderr: { write: (t) => err.push(t) } };
    assert.notEqual(runTeamCli(["init", "--name", "guarded"], io, install), 0, out.join(""));
    assert.match(err.join(""), /inside the plugin install folder/u);
    assert.deepEqual(listing(base), before);
  });

  test(`scaffold-plan inside ${name} creates no .litclaude or plan there`, async () => {
    const base = scratch();
    const install = folder(base);
    mkdirSync(install, { recursive: true });
    writeFileSync(join(install, "package.json"), "{}\n");
    const before = listing(base);
    await assert.rejects(
      runScaffoldPlanCli(["node", "scaffold-plan.mjs", "guarded-plan", "--clear"], install),
      /inside the plugin install folder/u,
    );
    assert.deepEqual(listing(base), before);
  });
}

test("lit-team init and scaffold-plan still work in an ordinary project", async () => {
  const base = scratch();
  const project = join(base, "project");
  mkdirSync(join(project, ".git"), { recursive: true });
  const io = { stdout: { write: () => {} }, stderr: { write: () => {} } };
  assert.equal(runTeamCli(["init", "--name", "ok"], io, project), 0);
  assert.equal(await runScaffoldPlanCli(["node", "scaffold-plan.mjs", "ok-plan", "--clear"], project), 0);
  assert.ok(listing(base).includes("project/.litclaude/teams"));
  assert.ok(listing(base).includes("project/.litclaude/drafts"));
});
