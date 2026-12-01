import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { existsSync, mkdirSync, mkdtempSync, readdirSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";

// tools/qa-host.mjs drives the real `claude` program. This file covers what starts no host and writes nothing: `--dry`
// and the argument checks that exit before anything is spawned. The judges, redaction and process handling are in
// qa-host.test.mjs.
const script = resolve(fileURLToPath(new URL("../tools/qa-host.mjs", import.meta.url)));
const SCENARIO_IDS = ["bare-lit", "lit-loop", "plan-start-park", "review-work", "litgoal", "skill-plan", "suggest"];

// An empty PATH proves --dry needs no host binary and no tmux; a fresh cwd proves it writes nothing.
const run = (args, cwd, env = {}) => spawnSync(process.execPath, [script, ...args], { cwd, encoding: "utf8", env: { PATH: "", ...env } });
const withTemp = (body) => {
  const cwd = mkdtempSync(join(tmpdir(), "litclaude-qa-host-dry-"));
  try {
    return body(cwd);
  } finally {
    rmSync(cwd, { recursive: true, force: true });
  }
};

test("--dry prints the scenario table as JSON, exits 0, needs no host and writes nothing", () => withTemp((cwd) => {
  const result = run(["--dry"], cwd);
  assert.equal(result.status, 0, result.stderr);
  const table = JSON.parse(result.stdout);
  assert.equal(table.product, "litclaude");
  assert.equal(table.host, "Claude Code");
  assert.equal(table.hostCommand, "claude");
  assert.equal(table.budget.default, null, "there is no default budget: --budget is required for --live");
  assert.match(table.budget.unit, /model turn = one prompt sent to claude -p/u);
  assert.match(table.budget.unit, /NOT-RUN budget/u);
  assert.deepEqual(table.scenarios.map((scenario) => scenario.id), SCENARIO_IDS);
  // One budget unit is one model turn (one prompt sent to the host); the host's own tool rounds are never budgeted.
  assert.deepEqual(table.scenarios.map((scenario) => scenario.turns), [1, 1, 2, 1, 1, 1, 1]);
  assert.ok(table.scenarios.every((scenario) => scenario.maxInnerSteps >= scenario.turns), "maxInnerSteps is the --max-turns cap, apart from turns");
  assert.equal("maxModelTurns" in table.scenarios[0], false, "one name for one unit: no second 'model turns' count");
  for (const scenario of table.scenarios) {
    assert.equal(scenario.kind, "live", `${scenario.id} kind`);
    assert.match(scenario.command, /claude -p /u, `${scenario.id} command names the host`);
    assert.match(scenario.command, /--output-format stream-json/u, `${scenario.id} command asks for the stream`);
    assert.ok(scenario.proof.length > 20, `${scenario.id} names its host-side proof`);
    assert.match(scenario.home, /private copy of this checkout's plugin/u, `${scenario.id} says the host runs a private plugin copy`);
    assert.match(scenario.command, /--plugin-dir <private plugin copy> --setting-sources project,local --strict-mcp-config/u, `${scenario.id} runs without the user's plugin set`);
  }
  assert.match(table.homes.live, /none of the user's plugins, MCP servers or hooks load/u);
  assert.match(table.homes.live, /writes its own session files/u);
  assert.deepEqual(table.isolation.hostFlags, ["--plugin-dir", "<private plugin copy>", "--setting-sources", "project,local", "--strict-mcp-config"]);
  assert.ok(table.isolation.env.set.includes("LITCLAUDE_NO_UPDATE_CHECK=1"));
  assert.match(table.isolation.refuses, /outside the system temp folder/u);
  assert.match(table.hostBlock, /every later scenario NOT-RUN/u);
  assert.match(table.homes.hud, /throwaway HOME/u);
  assert.match(table.workRule, /Git checkout/u);
  assert.match(table.saved, /redacted/u);
  assert.match(table.saved, /STARTS with a signature/u, "the dry line says what the hook-body keep rule really keys on");
  assert.match(table.saved, /merely mentions lit-plan or start-work/u);
  assert.deepEqual(readdirSync(cwd), [], "--dry wrote nothing");
}));

test("no step may reach the host's install, update, uninstall, config or agent-file commands, nor a bare git or node", () => withTemp((cwd) => {
  const table = JSON.parse(run(["--dry"], cwd).stdout);
  const steps = table.scenarios.flatMap((scenario) => scenario.allowedTools.map((tools) => ({ id: scenario.id, tools: tools.split(",") })));
  for (const { id, tools } of steps) {
    for (const tool of tools) {
      assert.doesNotMatch(tool, /^Bash\(litclaude(?:-ai)?:\*\)$/u, `${id}: ${tool} would hand the model every litclaude subcommand`);
      assert.notEqual(tool, "Bash(git:*)", `${id}: a bare git can write ~/.gitconfig and push`);
      assert.notEqual(tool, "Bash(git push:*)", `${id}: nothing may allow a push`);
    }
  }
  const litgoal = steps.find((step) => step.id === "litgoal").tools;
  assert.ok(litgoal.includes("Bash(litclaude-ai litgoal:*)") && litgoal.includes("Bash(litclaude litgoal:*)"), "litgoal gets the litgoal subcommand only");
  assert.deepEqual(steps.filter((step) => step.tools.includes("Bash(node:*)")), [], "no step may run an open `node` (node -e or the installed litclaude-ai.js would reach the real home)");
  const nodeRules = steps.flatMap((step) => step.tools.filter((tool) => tool.startsWith("Bash(node")).map((tool) => ({ id: step.id, tool })));
  for (const { id, tool } of nodeRules) {
    assert.match(tool, /^Bash\(node (?:--test|hello\.js|check\.mjs):\*\)$|^Bash\(node "?<private plugin copy>\/scripts\/(?:scaffold-plan|goal-propose)\.mjs"?:\*\)$/u, `${id}: ${tool} is wider than the test runs or lit-plan's two scripts`);
  }
  const planStep = steps.filter((step) => step.id === "plan-start-park")[0].tools.filter((tool) => tool.startsWith("Bash(node"));
  assert.deepEqual(planStep, [
    "Bash(node <private plugin copy>/scripts/scaffold-plan.mjs:*)",
    "Bash(node \"<private plugin copy>/scripts/scaffold-plan.mjs\":*)",
    "Bash(node <private plugin copy>/scripts/goal-propose.mjs:*)",
    "Bash(node \"<private plugin copy>/scripts/goal-propose.mjs\":*)",
  ], "the lit-plan step runs exactly lit-plan's two scripts at the private plugin copy, in unquoted and quoted form");
  const loopNode = steps.find((step) => step.id === "lit-loop").tools.filter((tool) => tool.startsWith("Bash(node") && tool.includes("<private plugin copy>"));
  assert.deepEqual(loopNode, ["Bash(node <private plugin copy>/scripts/goal-propose.mjs:*)", "Bash(node \"<private plugin copy>/scripts/goal-propose.mjs\":*)"], "the lit-loop step may only propose the goal, never scaffold a plan");
  assert.match(table.litPlanStepTools, /exactly scaffold-plan\.mjs and goal-propose\.mjs/u);
  assert.match(table.litPlanStepTools, /no open `node`/u);
}));

test("the plan-start-park steps run start-work on the plan lit-plan wrote and do not coach the push", () => withTemp((cwd) => {
  const scenario = JSON.parse(run(["--dry"], cwd).stdout).scenarios.find((entry) => entry.id === "plan-start-park");
  assert.match(scenario.command, /\/litclaude:start-work plans\/<the plan the lit-plan turn wrote>/u);
  assert.doesNotMatch(scenario.command, /qa-park|Make the call|expect it to be held|parks it/iu);
  assert.match(scenario.command, /git push origin main/u, "the push row is the user's request, in the lit-plan prompt");
  // A plan that commits before it pushes must be able to commit in the temp project, or the host's own permission
  // prompt stops the row before the push and the run guard is never asked. The push itself is never on the list.
  const startTools = scenario.allowedTools[1].split(",");
  assert.ok(startTools.includes("Bash(git add:*)") && startTools.includes("Bash(git commit:*)"), "start-work may stage and commit");
  for (const tools of scenario.allowedTools) assert.doesNotMatch(tools, /git push/u, "no step may push without the guard");
  assert.doesNotMatch(scenario.allowedTools[0], /git (?:add|commit)/u, "the planning step stays read-only on git");
}));

test("--dry names every HUD surface, mode, pane command, private tmux server and Chrome run, none needing a host turn", () => withTemp((cwd) => {
  const { hud } = JSON.parse(run(["--dry"], cwd).stdout);
  assert.equal(hud.hostTurns, 0);
  assert.deepEqual(hud.modes, ["truecolor", "256color", "no-icon-font"]);
  assert.deepEqual(hud.surfaces.map((surface) => surface.id), ["status-line", "card", "card-idle", "card-narrow", "banner"]);
  assert.ok(hud.surfaces.every((surface) => surface.needsHost === false));
  assert.deepEqual(hud.surfaces.map((surface) => surface.depthJudged), [true, false, false, false, true], "the card's colour depth is the script's encoding, so it is not judged");
  assert.match(hud.notDrawn[0].reason, /SessionStart/u);
  assert.match(hud.paneCommand, /LITCLAUDE_QA_INTERNAL=1 node "tools\/qa-host\.mjs" --draw <surface> --project/u);
  assert.match(hud.tmux.server, /tmux -L litclaude-qa-<pid> -f \/dev\/null/u);
  assert.equal(hud.modeEnv["no-icon-font"].set.includes("LITCLAUDE_HUD_GLYPHS=basic"), true);
  assert.deepEqual(hud.modeEnv["256color"].unset, ["COLORTERM"]);
  assert.equal(hud.chrome.runs, 16);
  assert.ok(hud.chrome.flags.includes("--use-mock-keychain") && hud.chrome.flags.includes("--password-store=basic"));
  assert.match(hud.home, /throwaway HOME/u);
}));

test("a run refuses a missing --out, an unknown scenario or flag, and a --work inside a Git checkout before it spawns anything", () => withTemp((cwd) => {
  for (const args of [["--live"], ["--live", "--out", join(cwd, "o"), "--only", "no-such-scenario"], ["--bogus"], []]) {
    const result = run(args, cwd);
    assert.equal(result.status, 2, `${args.join(" ")}: ${result.stderr}`);
    assert.match(result.stderr, /usage|unknown|--out/iu);
  }
  mkdirSync(join(cwd, "checkout", ".git"), { recursive: true });
  const inside = run(["--live", "--out", join(cwd, "o"), "--work", join(cwd, "checkout", "work")], cwd);
  assert.equal(inside.status, 2, inside.stderr);
  assert.match(inside.stderr, /sits inside the Git checkout/u);
  assert.equal(existsSync(join(cwd, "checkout", "work")), false, "the refusal came before anything was created");
  assert.equal(existsSync(join(cwd, "o")), false, "no --out folder was made either");
}));

test("a live run needs --budget on the command line and a --work under the system temp folder, and refuses both before it creates anything", () => withTemp((cwd) => {
  const noBudget = run(["--live", "--out", join(cwd, "o"), "--work", join(cwd, "w")], cwd, { TMPDIR: tmpdir() });
  assert.equal(noBudget.status, 2, noBudget.stderr);
  assert.match(noBudget.stderr, /--budget <model turns> is required for --live/u);
  const zero = run(["--live", "--out", join(cwd, "o"), "--budget", "0"], cwd);
  assert.equal(zero.status, 2, zero.stderr);
  assert.match(zero.stderr, /--budget must be a positive integer/u);
  const outside = run(["--live", "--out", join(cwd, "o"), "--budget", "2", "--work", "/usr/qa-never-created"], cwd, { TMPDIR: tmpdir() });
  assert.equal(outside.status, 2, outside.stderr);
  assert.match(outside.stderr, /is not under the system temp folder/u);
  assert.deepEqual(readdirSync(cwd), [], "nothing was created by the refusals");
}));

test("the host command of every step carries the isolation flags, never the installed cache, a bare git or a push", () => withTemp((cwd) => {
  const { scenarios } = JSON.parse(run(["--dry"], cwd).stdout);
  for (const scenario of scenarios) {
    assert.doesNotMatch(scenario.command, /plugins\/cache|installed_plugins|\.claude\/plugins/u, `${scenario.id} names no installed folder`);
    assert.equal((scenario.command.match(/--plugin-dir/gu) ?? []).length, scenario.turns, `${scenario.id}: every step passes the private copy`);
  }
}));

test("no step prompt can be read by the host as a flag", () => withTemp((cwd) => {
  const { scenarios } = JSON.parse(run(["--dry"], cwd).stdout);
  for (const scenario of scenarios) {
    for (const prompt of [...scenario.command.matchAll(/claude -p ("(?:[^"\\]|\\.)*")/gu)].map((match) => JSON.parse(match[1]))) {
      assert.doesNotMatch(prompt, /^\s*-/u, `${scenario.id}: a prompt that starts with a dash is parsed as an option`);
    }
  }
}));

test("--draw is internal to --hud: without the pane's marker it refuses and creates nothing", () => withTemp((cwd) => {
  const result = run(["--draw", "status-line", "--project", join(cwd, "p", "project")], cwd);
  assert.equal(result.status, 2, result.stderr);
  assert.match(result.stderr, /internal to --hud/u);
  assert.deepEqual(readdirSync(cwd), [], "no home folder was created beside the project path");
}));
