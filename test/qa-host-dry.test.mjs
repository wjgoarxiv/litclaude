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
  assert.ok(Number.isInteger(table.budget) && table.budget > 0, "budget is a positive integer");
  assert.deepEqual(table.scenarios.map((scenario) => scenario.id), SCENARIO_IDS);
  // One budget unit is one host invocation; a default run of every scenario must fit the default budget.
  assert.deepEqual(table.scenarios.map((scenario) => scenario.turns), [1, 1, 2, 1, 1, 1, 1]);
  assert.ok(table.budget >= table.scenarios.reduce((sum, scenario) => sum + scenario.turns, 0), "the default budget covers every scenario");
  assert.ok(table.scenarios.every((scenario) => scenario.maxModelTurns >= scenario.turns), "maxModelTurns is the model-turn cap, apart from turns");
  for (const scenario of table.scenarios) {
    assert.equal(scenario.kind, "live", `${scenario.id} kind`);
    assert.match(scenario.command, /claude -p /u, `${scenario.id} command names the host`);
    assert.match(scenario.command, /--output-format stream-json/u, `${scenario.id} command asks for the stream`);
    assert.ok(scenario.proof.length > 20, `${scenario.id} names its host-side proof`);
    assert.match(scenario.home, /REAL home/u, `${scenario.id} says a live run uses the signed-in real home`);
  }
  assert.match(table.homes.live, /whole plugin, MCP and hook set/u);
  assert.match(table.homes.live, /writes its own session files/u);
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
    assert.match(tool, /^Bash\(node (?:--test|hello\.js|check\.mjs):\*\)$|^Bash\(node "?<installed LitClaude root>\/scripts\/(?:scaffold-plan|goal-propose)\.mjs"?:\*\)$/u, `${id}: ${tool} is wider than the test runs or lit-plan's two scripts`);
  }
  const planStep = steps.filter((step) => step.id === "plan-start-park")[0].tools.filter((tool) => tool.startsWith("Bash(node"));
  assert.deepEqual(planStep, [
    "Bash(node <installed LitClaude root>/scripts/scaffold-plan.mjs:*)",
    "Bash(node \"<installed LitClaude root>/scripts/scaffold-plan.mjs\":*)",
    "Bash(node <installed LitClaude root>/scripts/goal-propose.mjs:*)",
    "Bash(node \"<installed LitClaude root>/scripts/goal-propose.mjs\":*)",
  ], "the lit-plan step runs exactly lit-plan's two scripts at the installed root, in unquoted and quoted form");
  assert.match(table.litPlanStepTools, /exactly scaffold-plan\.mjs and goal-propose\.mjs/u);
  assert.match(table.litPlanStepTools, /no open `node`/u);
}));

test("the plan-start-park steps run start-work on the plan lit-plan wrote and do not coach the push", () => withTemp((cwd) => {
  const scenario = JSON.parse(run(["--dry"], cwd).stdout).scenarios.find((entry) => entry.id === "plan-start-park");
  assert.match(scenario.command, /\/litclaude:start-work plans\/<the plan the lit-plan turn wrote>/u);
  assert.doesNotMatch(scenario.command, /qa-park|Make the call|expect it to be held|parks it/iu);
  assert.match(scenario.command, /git push origin main/u, "the push row is the user's request, in the lit-plan prompt");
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

test("--draw is internal to --hud: without the pane's marker it refuses and creates nothing", () => withTemp((cwd) => {
  const result = run(["--draw", "status-line", "--project", join(cwd, "p", "project")], cwd);
  assert.equal(result.status, 2, result.stderr);
  assert.match(result.stderr, /internal to --hud/u);
  assert.deepEqual(readdirSync(cwd), [], "no home folder was created beside the project path");
}));
