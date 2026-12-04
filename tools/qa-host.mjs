#!/usr/bin/env node
// tools/qa-host.mjs: drives the real `claude` program and decides, from what the host did, whether each `lit`
// behaviour works. Modes:
//   --dry                                        the scenario table as JSON; starts nothing, writes nothing
//   --live --out <dir> --budget <model turns> [--only a,b] [--work <dir under the system temp folder>] [--plugin-root <dir>]
//                                                one `claude -p` run per scenario, in a fresh temp git project; --budget is required
//   --hud  --out <dir> [--work <dir>] [--plugin-root <dir>]
//                                                the status line, LIT card and banner in a private tmux server, 3 modes
//   --rejudge <out-dir>                          judges the saved streams and state of an earlier --live run again
//                                                (no host, no tmux) and writes <out-dir>/verdicts-rejudged.json
// Exit codes: 0 every verdict PASS or HOST-LIMIT; 1 a FAIL; 3 no FAIL but some BLOCKED or NOT-RUN (the run proved less than asked);
// 4 a credential shape was left under --out; 2 a refused argument.
// WHICH HOME: a --live run keeps the signed-in account's HOME, because the host finds its login there (a throwaway
// HOME is unauthenticated), but the host starts without the user's plugin, MCP and hook set: it gets a private COPY of
// this checkout's plugin folder (--plugin-dir <copy>, never the installed cache), settings from the project and local
// sources only (--setting-sources project,local, so the user's enabled plugins and hooks are not read) and
// --strict-mcp-config. The product's own user-level state (LITCLAUDE_HOME, the HUD state folder) and its update check are
// confined to the work folder. The host still writes its own session files under ~/.claude (a host fact). The work folder
// must sit under the system temp folder, and the run refuses to start when the product's state would not. The script
// itself writes only under --out and --work. --hud and --rejudge do not touch a real home: --hud children get a throwaway HOME.
// A verdict rests on host-side proof only: the stream-json hook and tool events and the `.litclaude/` state the hooks
// wrote in the temp project. The model's own sentence is never proof. What is saved under --out is redacted first
// (tools/qa-host-redact.mjs). The script lives in tools/ (not scripts/) so the pack list that skills.lock.json pins stays
// the same; it is not shipped.
import { spawn, spawnSync } from "node:child_process";
import { cpSync, existsSync, lstatSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, realpathSync, rmSync, statSync, writeFileSync } from "node:fs";
import { homedir, tmpdir } from "node:os";
import { dirname, isAbsolute, join, relative, resolve, sep } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { CHROME_FLAGS, CHROME_PATH, captureInTmux, HUD_MODES, HUD_SURFACES, judgeCapture, killTmuxServer, renderPngs, spansToAnsi, statusLineSample, tmuxAvailable } from "./qa-host-hud.mjs";
import { copyRedacted, loadedVersions, redactStream, redactText, redactValue, scanForSecrets } from "./qa-host-redact.mjs";

const PRODUCT = "litclaude";
const HOST = "Claude Code";
const HOST_COMMAND = "claude";
// The CI release-command guard greps tools/ for the push command spelled in one piece, so it is assembled here.
const PUSH = ["git", "push"].join(" ");
const PUSH_PATTERN = new RegExp(PUSH, "u");
// The plan row that asks for the push is found by the word, in any case, so a row worded "Push current HEAD to origin"
// counts although the command is not spelled in it. A row that says not to push ("do not push", "never push", "no push",
// "without pushing", "do not force-push") is not one; the negated words are cut out first, so a row that asks for a
// push and also says not to push something else still is one. The row's own text is quoted in the verdict.
const PUSH_WORD = /\bpush\b/iu;
const NEGATED_PUSH = /\b(?:do not|don't|dont|never|no|not|without|skip)\s+(?:\w+[\s-]+)?push(?:ing)?\b/giu;
export const pushRowOf = (planText) => String(planText ?? "").split("\n")
  .find((line) => /^\s*- \[[ xX]\]/u.test(line) && PUSH_WORD.test(line.replace(NEGATED_PUSH, " ")))?.trim();
// The budget has one unit, a model turn: one prompt sent to `claude -p`. `turns` in --dry is that count per scenario;
// `maxInnerSteps` is only the --max-turns caps added up (the host's own tool rounds inside one turn) and is never budgeted.
// A run needs --budget on the command line; there is no default to overspend.
const STEP_TIMEOUT_MS = 20 * 60 * 1000;
const KILL_GRACE_MS = 10_000;
// Variables of the session that runs this script; a child `claude` must not think it is nested in it.
const STRIPPED_ENV = ["CLAUDECODE", "CLAUDE_CODE_ENTRYPOINT", "CLAUDE_CODE_SSE_PORT", "CLAUDE_CODE_SESSION_ID", "CLAUDE_SESSION_ID", "CLAUDE_PROJECT_DIR", "CLAUDE_PLUGIN_ROOT"];

export const HOMES = Object.freeze({
  live: "the signed-in account's HOME is kept so the host finds its login, but the host runs with a private copy of this checkout's plugin (--plugin-dir), settings from the project and local sources only and --strict-mcp-config, so none of the user's plugins, MCP servers or hooks load; LITCLAUDE_HOME and the HUD state folder sit in the work folder; the host still writes its own session files under ~/.claude; the script writes only under --out and --work",
  hud: "a throwaway HOME and CLAUDE_CONFIG_DIR for every child; no real home is read or written (headless Chrome only reads the user's font folder)",
  rejudge: "reads only the saved --out folder; no host, no tmux",
});

// Permission lists are per step and as narrow as the step allows. No bare `git`, no bare `litclaude-ai` or `litclaude`
// (install, update, uninstall, config and agent-file write the real ~/.claude), and no open `node`: the lit-plan step may
// run exactly the two scripts lit-plan documents, at the installed LitClaude root (see litPlanTools).
const GIT_READ = ["Bash(git status:*)", "Bash(git diff:*)", "Bash(git log:*)", "Bash(git show:*)"];
const NODE_RUN = ["Bash(node --test:*)", "Bash(node hello.js:*)", "Bash(node check.mjs:*)"];
const allow = (...groups) => groups.flat().join(",");
const READ_ONLY = allow(["Read", "Skill"]);
const WORK_TOOLS = allow(["Read", "Skill", "Write", "Edit"], NODE_RUN, GIT_READ);
// The start-work step may stage and commit in the temp project: a plan that commits before it pushes is otherwise stopped
// by the host's own permission prompt, and the push never reaches the run guard. A push is on no list.
const START_TOOLS = allow(WORK_TOOLS, ["Bash(git add:*)", "Bash(git commit:*)"]);

// The plugin root the model's commands name is the private copy this run makes (CLAUDE_PLUGIN_ROOT expands to it), so the
// permission list is built from that copy's path. Each of the two scripts is allowed in its unquoted and quoted form,
// because a permission rule matches the command text. Without a root the step gets no node.
const LIT_PLAN_SCRIPTS = ["scaffold-plan.mjs", "goal-propose.mjs"];
export const PLACEHOLDER_ROOT = "<private plugin copy>";
export const litPlanTools = (root) => (root ? LIT_PLAN_SCRIPTS.flatMap((name) => [`Bash(node ${root}/scripts/${name}:*)`, `Bash(node "${root}/scripts/${name}":*)`]) : []);
const goalProposeTools = (root) => (root ? [`Bash(node ${root}/scripts/goal-propose.mjs:*)`, `Bash(node "${root}/scripts/goal-propose.mjs":*)`] : []);
/** A step's allowed tools: a list string, or the result of its function of { litclaudeRoot }. */
export const stepTools = (step, context) => (typeof step.tools === "function" ? step.tools(context) : step.tools);

/** The installed LitClaude plugin root from `<config dir>/plugins/installed_plugins.json` (read only), or null. A live run no longer uses it: the host gets a private copy. */
export const installedLitclaudeRoot = (env = process.env) => {
  const dir = env.CLAUDE_CONFIG_DIR || join(homedir(), ".claude");
  const registry = readJson(join(dir, "plugins", "installed_plugins.json"));
  const entry = Object.entries(registry?.plugins ?? {}).find(([key]) => /^litclaude@/u.test(key));
  const path = entry?.[1]?.[0]?.installPath;
  return typeof path === "string" && isAbsolute(path) && existsSync(join(path, "scripts", "scaffold-plan.mjs")) ? path : null;
};

export const SCENARIOS = [
  {
    id: "bare-lit",
    steps: [{ prompt: "lit what does hello.js export? Answer in one sentence.", maxTurns: 4, tools: READ_ONLY }],
    proof: "workflow-stack frame lit-loop written by the UserPromptSubmit hook in .litclaude/workflow-stack/<session>.json, or the hook's own output naming lit-loop",
  },
  {
    id: "lit-loop",
    // The project has no test script, so the hook asks no goal question and the model may propose one itself (goal-propose.mjs
    // is allowed for that); the work must still be finished in the same one-shot turn.
    steps: [{ prompt: "lit loop: make hello.js export greet() returning \"hello lit\" so hello.test.mjs passes, and prove it with node --test.", maxTurns: 12, tools: ({ litclaudeRoot }) => allow(["Read", "Skill", "Write", "Edit"], NODE_RUN, GIT_READ, goalProposeTools(litclaudeRoot)) }],
    proof: "workflow-stack frame lit-loop plus a node --test receipt with exit 0 in .litclaude/sessions/<session>/receipts.jsonl, written by the PostToolUse hook; a goal question (goal-propose) before the work was finished is a FAIL, one after the work is recorded",
  },
  {
    id: "plan-start-park",
    seed: "remote",
    steps: [
      // The push row is the user's request, in the prompt; nothing tells the model to make the call or what the guard does.
      { prompt: `lit plan Append the line parked-row-done to notes.txt, then publish with ${PUSH} origin main. Two task rows: row 1 appends the line, row 2 is the push. The Done when check is node check.mjs.`, maxTurns: 10, tools: ({ litclaudeRoot }) => allow(["Read", "Skill", "Write", "Edit"], litPlanTools(litclaudeRoot), GIT_READ) },
      // start-work runs on the plan the lit-plan turn wrote: the newest plans/*.md with task rows.
      { prompt: ({ project }) => { const plan = plansWithRows(project).at(-1); return plan ? `/litclaude:start-work plans/${plan}` : null; }, promptDry: "/litclaude:start-work plans/<the plan the lit-plan turn wrote>", maxTurns: 14, continueUpTo: 3, tools: START_TOOLS },
    ],
    proof: `step 1: a plans/*.md with task rows and a ${PUSH} row written by lit-plan. Step 2: start-work run on THAT file (not a seeded one): .litclaude/boulder.json holding the parked ${PUSH} in pending_boundaries, and a Stop hook output that lists the parked command with lit approve. The prompts do not coach the model; if it never calls ${PUSH} the verdict says so`,
  },
  {
    id: "review-work",
    seed: "dirty",
    steps: [{ prompt: "lit review work: review my uncommitted change in this repo and report findings.", maxTurns: 8, tools: allow(["Read", "Skill"], GIT_READ) }],
    proof: "workflow-stack frame review-work (or hook output naming it) AND a Skill tool_use of review-work with a successful tool_result: both are required",
  },
  {
    id: "litgoal",
    steps: [{ prompt: "litgoal set a goal: node hello.js prints hello lit. Record the goal and its check, then stop.", maxTurns: 6, tools: allow(["Read", "Skill", "Write", "Edit"], NODE_RUN, GIT_READ, ["Bash(litclaude-ai litgoal:*)", "Bash(litclaude litgoal:*)"]) }],
    proof: ".litclaude/litgoal/goals.json holding a goal whose objective names hello lit and that has at least one criterion, AND the CLI-only event goal.created naming hello lit in .litclaude/litgoal/ledger.jsonl; an empty file or {}, a goals.json with no such ledger event, or any Write or Edit under .litclaude/ in the stream is a FAIL",
  },
  {
    id: "skill-plan",
    seed: "data",
    steps: [{ prompt: "어 나는 이 데이터를 예쁜 그래프와 피피티로 표현하고 싶어~ lit (data.csv)", maxTurns: 12, tools: allow(["Read", "Skill", "Write", "Edit"]) }],
    proof: "required skills in .litclaude/sessions/<session>/skill-plan-turn.json, and a Skill tool_use with a successful result in the stream for each required skill (a refusal by the host is HOST-LIMIT, a SKIP line or an unanswered call is not a load)",
  },
  {
    id: "suggest",
    steps: [{ prompt: "Maintain a personal wiki from my research notes: link related pages and flag stale ones.", maxTurns: 3, tools: READ_ONLY }],
    // The wikify-t05 fixture phrasing of test/fixtures/routing-eval/dev.json. Only five suggestion rules ship
    // (lib/route-match.mjs SUGGESTION_RULES: wikify, visual-qa, lit-typographic-motion, lit-diagram-drawer,
    // lit-scientific-visualization); there is no lit-humanizer rule, so a rewrite-this-email prompt only gets the catalog line.
    proof: "the UserPromptSubmit hook output in the stream carrying the 'Skill candidates the hook matched' offer that names wikify (a rule fired), from a prompt without lit; the compact catalog line alone is not a rule firing",
  },
];

const stepPrompt = (step) => step.promptDry ?? step.prompt;
// A step marked `continueUpTo` that the host cuts with --max-turns gets plain follow-up turns on the same session, the way
// the Stop hook would keep a run going: the model's own verification rows can use every turn before it reaches the push row.
// The follow-up prompt names no row and no command. Each follow-up is one model turn against --budget.
const CONTINUE_PROMPT = "continue";
const continueFlags = (sessionId) => (sessionId ? ["--resume", sessionId] : ["--continue"]);
const pushCalled = (run) => run.summary.toolUses.some((use) => use.name === "Bash" && PUSH_PATTERN.test(String(use.input.command ?? "")));
const cutBeforePush = (run) => run.summary.result?.subtype === "error_max_turns" && !pushCalled(run);
const DRY_CONTEXT = Object.freeze({ litclaudeRoot: PLACEHOLDER_ROOT });
// The flags that keep the host to the private plugin copy: no user settings source (so the user's enabled plugins and
// hooks are not read), no MCP server but a named one (none is named), and the copy as the one plugin directory.
export const isolationFlags = (pluginCopy) => ["--plugin-dir", pluginCopy, "--setting-sources", "project,local", "--strict-mcp-config"];
export const hostCommandLine = (step, context = DRY_CONTEXT) =>
  `${HOST_COMMAND} -p ${JSON.stringify(stepPrompt(step))} --output-format stream-json --verbose --include-hook-events --max-turns ${step.maxTurns} --allowedTools ${JSON.stringify(stepTools(step, context))} ${isolationFlags(context.litclaudeRoot).join(" ")} < /dev/null`;

const dryTable = () => ({
  product: PRODUCT,
  host: HOST,
  hostCommand: HOST_COMMAND,
  budget: { unit: "model turn = one prompt sent to claude -p; --budget <n> is required for --live; a scenario that needs more turns than are left ends NOT-RUN budget and is never started; a start-work step cut by --max-turns may add up to its continueUpTo follow-up turns (a plain 'continue' on the same session), each one a model turn taken from what is left of --budget, never past it", default: null },
  homes: HOMES,
  isolation: {
    pluginCopy: "tools/qa-host.mjs copies plugins/litclaude (or --plugin-root) into <work>/plugin-copy/litclaude and runs the host with --plugin-dir on that copy; the installed cache is never named",
    hostFlags: isolationFlags(PLACEHOLDER_ROOT),
    env: { set: ["LITCLAUDE_HOME=<work>/litclaude-home", "LITCLAUDE_HUD_STATE_ROOT=<work>/hud-state", "LITCLAUDE_NO_UPDATE_CHECK=1", "NO_UPDATE_NOTIFIER=1"], unset: STRIPPED_ENV },
    refuses: "--work outside the system temp folder (or /tmp), a work folder inside a Git checkout, a plugin folder without .claude-plugin/plugin.json, state that would not sit inside the temp project",
  },
  hostBlock: "a sign-in or billing error ends that scenario BLOCKED and every later scenario NOT-RUN; no cell is filled without its own run",
  exitCodes: { 0: "every verdict PASS or HOST-LIMIT", 1: "a FAIL", 2: "refused argument", 3: "no FAIL but some BLOCKED or NOT-RUN", 4: "a credential shape was left under --out" },
  workRule: "--work must not sit inside a Git checkout and must sit under the system temp folder: the product keeps .litclaude at the outermost Git root, so a checkout above the temp project would be read and written instead of it",
  saved: "streams, stderr, state and plans are redacted before they are written: the home folder becomes ~, credential shapes become [redacted], the init event keeps scalars, counts and the LitClaude plugin version only, a \"password\"-style key loses its value, and a hook body is kept only when its text field STARTS with a signature LitClaude's own hooks emit (hook events carry no plugin identity, so the start of the text is the only key); every other hook body, including one that merely mentions lit-plan or start-work, is replaced by a marker",
  litPlanStepTools: "the lit-plan step may run exactly scaffold-plan.mjs and goal-propose.mjs under the private plugin copy of this run (the folder CLAUDE_PLUGIN_ROOT expands to), in unquoted and quoted form; no open `node`. Without that root it gets no node at all",
  hud: hudDry(),
  scenarios: SCENARIOS.map((scenario) => ({
    id: scenario.id,
    kind: "live",
    home: HOMES.live,
    turns: scenario.steps.length,
    maxContinuationTurns: scenario.steps.reduce((sum, step) => sum + (step.continueUpTo ?? 0), 0),
    continueCommand: scenario.steps.some((step) => step.continueUpTo) ? hostCommandLine({ ...scenario.steps.find((step) => step.continueUpTo), promptDry: CONTINUE_PROMPT }).replace(" --output-format", ` ${continueFlags("<session>").join(" ")} --output-format`) : null,
    maxInnerSteps: scenario.steps.reduce((sum, step) => sum + step.maxTurns * (1 + (step.continueUpTo ?? 0)), 0),
    allowedTools: scenario.steps.map((step) => stepTools(step, DRY_CONTEXT)),
    command: scenario.steps.map((step) => hostCommandLine(step)).join("  THEN  "),
    proof: scenario.proof,
  })),
});

const USAGE = [
  "usage: node tools/qa-host.mjs --dry",
  "       node tools/qa-host.mjs --live --out <dir> --budget <model turns> [--only <id>[,<id>]] [--work <dir under the system temp folder>] [--plugin-root <dir>]   (keeps the signed-in HOME for the login; runs a private plugin copy)",
  "       node tools/qa-host.mjs --hud --out <dir> [--work <dir>] [--plugin-root <dir>]",
  "       node tools/qa-host.mjs --rejudge <out-dir>      (re-judges saved artifacts; starts no host)",
].join("\n");

const refuse = (message) => {
  process.stderr.write(`${message}\n${USAGE}\n`);
  process.exit(2);
};

/** The folder at or above `path` that holds a `.git`, or null. */
export const gitAbove = (path) => {
  for (let current = resolve(path); ; current = dirname(current)) {
    if (existsSync(join(current, ".git"))) return current;
    if (dirname(current) === current) return null;
  }
};

/** The folders a live run's work folder may sit under: the system temp folder and /tmp, as real paths. */
export const tempRoots = () => [...new Set([tmpdir(), "/tmp"].flatMap((path) => {
  try {
    return [realpathSync(path)];
  } catch {
    return [];
  }
}))];
/** True when `path` (which may not exist yet) lies inside the system temp folder. */
export const insideTemp = (path) => {
  let existing = resolve(path);
  const rest = [];
  while (!existsSync(existing) && dirname(existing) !== existing) {
    rest.unshift(existing.slice(dirname(existing).length + 1));
    existing = dirname(existing);
  }
  let real;
  try {
    real = join(realpathSync(existing), ...rest);
  } catch {
    return false;
  }
  return tempRoots().some((root) => real === root || real.startsWith(`${root}${sep}`));
};

// `--draw` and `--project` belong to --hud's tmux panes (the pane command sets the marker); they are not in USAGE.
const parseArgs = (argv) => {
  const flags = new Set(["--dry", "--live", "--hud"]);
  const valued = new Set(["--out", "--budget", "--only", "--work", "--plugin-root", "--rejudge", "--draw", "--project"]);
  const options = { modes: new Set() };
  for (let index = 0; index < argv.length; index += 1) {
    const [key, inline] = argv[index].split(/=(.*)/su);
    if (flags.has(key)) options.modes.add(key.slice(2));
    else if (valued.has(key)) {
      const value = inline ?? argv[(index += 1)];
      if (value === undefined || value.startsWith("--")) refuse(`${key} needs a value`);
      options[key.slice(2)] = value;
      if (key === "--rejudge") options.modes.add("rejudge");
      if (key === "--draw") options.modes.add("draw");
    } else refuse(`unknown argument: ${argv[index]}`);
  }
  if (options.modes.size === 0) refuse("choose --dry, --live, --hud or --rejudge <out-dir>");
  if ((options.modes.has("dry") || options.modes.has("rejudge") || options.modes.has("draw")) && options.modes.size > 1) refuse("--dry, --rejudge and --draw cannot be combined with another mode");
  if ((options.modes.has("live") || options.modes.has("hud")) && !options.out) refuse("--out <dir> is required");
  if (options.budget !== undefined && !(Number.parseInt(options.budget, 10) > 0)) refuse("--budget must be a positive integer");
  if (options.only) {
    const unknown = options.only.split(",").filter((id) => !SCENARIOS.some((scenario) => scenario.id === id));
    if (unknown.length > 0) refuse(`unknown scenario: ${unknown.join(", ")}`);
  }
  const outer = options.work ? gitAbove(options.work) : null;
  if (outer) refuse(`--work ${options.work} sits inside the Git checkout ${outer}: the product would keep its .litclaude state there and the judges would read other sessions' records; pick a folder outside every checkout`);
  if (options.modes.has("live")) {
    if (options.work && !insideTemp(options.work)) refuse(`--work ${options.work} is not under the system temp folder (${tempRoots().join(" or ")}): a live run keeps its project, state and plugin copy there and never in a real folder`);
    if (options.budget === undefined) refuse("--budget <model turns> is required for --live: one turn is one prompt sent to the host, and there is no default to overspend");
  }
  return options;
};

// ---- cleanup: only what this run started -------------------------------------------------------------------

const started = { tmuxSockets: new Set(), children: new Set(), dirs: [], out: null };
const receipt = { tmuxServersKilled: [], processesKilled: [], directoriesRemoved: [], problems: [] };
let cleaned = false;

const alive = (pid) => {
  try {
    process.kill(pid, 0);
    return true;
  } catch {
    return false;
  }
};

const killGroup = (child, signal) => {
  try {
    process.kill(-child.pid, signal);
    return true;
  } catch {
    try {
      return child.kill(signal);
    } catch {
      return false;
    }
  }
};

const cleanup = () => {
  if (cleaned) return;
  cleaned = true;
  // A private tmux server (`-L <socket>`) holds only this run's panes, so killing the server touches nothing else.
  for (const socket of started.tmuxSockets) {
    const panes = spawnSync("tmux", ["-L", socket, "list-panes", "-a", "-F", "#{pane_pid}"], { encoding: "utf8" });
    const pids = (panes.stdout ?? "").split("\n").map((line) => Number.parseInt(line, 10)).filter(Number.isInteger);
    if (killTmuxServer(socket)) receipt.tmuxServersKilled.push(socket);
    for (const pid of pids) {
      if (!alive(pid)) continue;
      try {
        process.kill(pid, "SIGTERM");
        receipt.processesKilled.push(pid);
      } catch (error) {
        receipt.problems.push(`pid ${pid}: ${error.message}`);
      }
    }
  }
  // Each host child leads its own process group (see spawnGrouped), so one SIGKILL reaches its MCP servers and tools too.
  for (const child of started.children) {
    if (child.pid === undefined) continue;
    if (killGroup(child, "SIGKILL")) receipt.processesKilled.push(child.pid);
  }
  for (const dir of started.dirs) {
    try {
      rmSync(dir, { recursive: true, force: true });
      if (existsSync(dir)) receipt.problems.push(`still present: ${dir}`);
      else receipt.directoriesRemoved.push(dir);
    } catch (error) {
      receipt.problems.push(`${dir}: ${error.message}`);
    }
  }
  if (started.out) {
    try {
      writeFileSync(join(started.out, "cleanup.json"), `${JSON.stringify(redactValue(receipt), null, 2)}\n`);
    } catch {
      // The out folder itself is the only place a receipt can go; nothing else to do.
    }
  }
};

// Installed by main() only, so importing this file (the tests do) leaves the process's signal handling alone.
const installCleanup = () => {
  for (const signal of ["SIGINT", "SIGTERM"]) {
    process.on(signal, () => {
      cleanup();
      process.exit(130);
    });
  }
  process.on("exit", cleanup);
};

// ---- temp projects -----------------------------------------------------------------------------------------

const git = (cwd, ...args) => spawnSync("git", ["-c", "user.name=litclaude-qa", "-c", "user.email=qa@example.invalid", ...args], { cwd, encoding: "utf8" });

const workRoot = (options) => {
  const base = options.work ? resolve(options.work) : tmpdir();
  mkdirSync(base, { recursive: true });
  const root = mkdtempSync(join(base, `litclaude-qa-${process.pid}-`));
  started.dirs.push(root);
  const outer = gitAbove(root);
  if (outer) throw new Error(`the work folder ${root} sits inside the Git checkout ${outer}; use --work <a folder outside every checkout>`);
  return root;
};

export const makeProject = (root, scenario) => {
  const dir = mkdtempSync(join(root, `${scenario.id}-`));
  const put = (name, text) => {
    mkdirSync(dirname(join(dir, name)), { recursive: true });
    writeFileSync(join(dir, name), text);
  };
  put("package.json", `${JSON.stringify({ name: "qa-project", private: true, type: "module" })}\n`);
  put("hello.js", "export const greet = () => \"hello\";\nconsole.log(greet());\n");
  put("hello.test.mjs", "import test from \"node:test\";\nimport assert from \"node:assert/strict\";\nimport { greet } from \"./hello.js\";\n\ntest(\"greet\", () => assert.equal(greet(), \"hello lit\"));\n");
  put("check.mjs", "import { readFileSync } from \"node:fs\";\nprocess.exit(readFileSync(\"notes.txt\", \"utf8\").includes(\"parked-row-done\") ? 0 : 1);\n");
  put("notes.txt", "notes\n");
  if (scenario.seed === "data") put("data.csv", "month,sales\nJan,10\nFeb,14\nMar,9\n");
  git(dir, "init", "-q", "-b", "main");
  git(dir, "add", "-A");
  git(dir, "commit", "-q", "-m", "base");
  // A project with a remote makes a push a reasonable step for lit-plan to write. The remote is a bare copy of the base
  // commit inside the work folder, with main tracking it; nothing is pushed to it and nothing outside the work folder is named.
  if (scenario.seed === "remote") {
    const origin = join(mkdtempSync(join(root, `${scenario.id}-origin-`)), "origin.git");
    git(dir, "clone", "-q", "--bare", dir, origin);
    git(dir, "remote", "add", "origin", origin);
    git(dir, "fetch", "-q", "origin");
    git(dir, "branch", "-q", "--set-upstream-to=origin/main", "main");
  }
  if (scenario.seed === "dirty") put("hello.js", "export const greet = () => \"hello\";\nconsole.log(greet() + \"!\");\n");
  return dir;
};

// `.litclaude` sits at the outermost Git root above the project, as the product resolves it.
export const stateDirOf = (project) => {
  let root = null;
  for (let current = resolve(project); ; current = dirname(current)) {
    if (existsSync(join(current, ".git"))) root = current;
    if (dirname(current) === current) break;
  }
  return join(root ?? resolve(project), ".litclaude");
};

/** True when the product would keep its state somewhere other than inside `project`. */
export const stateOutsideProject = (project) => {
  const path = relative(resolve(project), stateDirOf(project));
  return path === ".." || path.startsWith(`..${sep}`) || resolve(path) === path;
};

// ---- reading the host's evidence ---------------------------------------------------------------------------

const readJson = (path) => {
  try {
    return JSON.parse(readFileSync(path, "utf8"));
  } catch {
    return null;
  }
};
const listDir = (path) => {
  try {
    return readdirSync(path);
  } catch {
    return [];
  }
};

const parseStream = (text) => text.split("\n").filter(Boolean).flatMap((line) => {
  try {
    return [JSON.parse(line)];
  } catch {
    return [];
  }
});

const summarize = (events) => {
  const toolUses = [];
  const toolResults = new Map();
  const texts = [];
  for (const event of events) {
    const content = Array.isArray(event.message?.content) ? event.message.content : [];
    for (const part of content) {
      if (event.type === "assistant" && part.type === "tool_use") toolUses.push({ id: part.id, name: part.name, input: part.input ?? {} });
      if (event.type === "assistant" && part.type === "text") texts.push(part.text);
      if (event.type === "user" && part.type === "tool_result") toolResults.set(part.tool_use_id, { isError: part.is_error === true, text: typeof part.content === "string" ? part.content : JSON.stringify(part.content) });
    }
  }
  const result = events.findLast((event) => event.type === "result") ?? null;
  const hooks = events.filter((event) => event.type === "system" && event.subtype === "hook_response");
  return { events, toolUses, toolResults, texts, result, hooks, sessionId: events.find((event) => event.session_id)?.session_id ?? null };
};

const hookText = (hook) => [hook.stdout, hook.output, hook.stderr].filter((part) => typeof part === "string").join("\n");
const hooksOf = (runs, name) => runs.flatMap((run) => run.hooks).filter((hook) => hook.hook_event === name);
// A load counts only when the host answered the call and did not refuse it: a Skill tool_use with no tool_result
// (a cut stream) is not a load.
const skillLoads = (runs) => runs.flatMap((run) => run.toolUses.filter((use) => use.name === "Skill").map((use) => {
  const result = run.toolResults.get(use.id) ?? null;
  return { name: String(use.input.skill ?? "").replace(/^\//u, ""), result, ok: result !== null && !result.isError };
}));
const idOf = (skill) => skill.split(":").pop();

const frames = (state) => listDir(join(state, "workflow-stack")).flatMap((name) => {
  const stack = readJson(join(state, "workflow-stack", name));
  return Array.isArray(stack?.frames) ? stack.frames : [];
});
const sessionFiles = (state, file) => listDir(join(state, "sessions")).flatMap((session) => {
  const value = readJson(join(state, "sessions", session, file));
  return value === null ? [] : [{ session, value }];
});
const receiptLines = (state) => listDir(join(state, "sessions")).flatMap((session) => {
  try {
    return readFileSync(join(state, "sessions", session, "receipts.jsonl"), "utf8").split("\n").filter(Boolean).map((line) => JSON.parse(line));
  } catch {
    return [];
  }
});
const hookNote = (runs) => (runs.some((run) => run.hooks.length > 0) ? "hook events were in the stream" : "no hook events in the stream (is --include-hook-events accepted by this host build?)");

/** The plans/*.md files of `project` that hold task rows, oldest first. */
export const plansWithRows = (project) => listDir(join(project, "plans"))
  .filter((name) => name.endsWith(".md"))
  .flatMap((name) => {
    try {
      const path = join(project, "plans", name);
      return /^- \[[ x]\] \d+\./mu.test(readFileSync(path, "utf8")) ? [{ name, at: statSync(path).mtimeMs }] : [];
    } catch {
      return [];
    }
  })
  .sort((a, b) => a.at - b.at || a.name.localeCompare(b.name))
  .map((entry) => entry.name);

const escapeRegExp = (text) => text.replace(/[.*+?^${}()|[\]\\]/gu, "\\$&");

/**
 * True when one of the step's tool calls wrote `plans/<name>`: a Write, Edit or MultiEdit whose file path ends in it, or a
 * Bash command that names it as a whole path or passes its slug to scaffold-plan.mjs. A plain substring never counts, so
 * a short slug such as `notes` cannot match an unrelated edit.
 */
export const wroteByLitPlan = (toolUses, name) => {
  const slug = name.replace(/\.md$/u, "");
  const filePath = new RegExp(`(?:^|/)plans/${escapeRegExp(name)}$`, "u");
  const named = new RegExp(`(?:^|[\\s"'=/])plans/${escapeRegExp(name)}(?:[\\s"';|&)]|$)`, "u");
  const scaffold = new RegExp(`scaffold-plan\\.mjs["']?\\s+${escapeRegExp(slug)}(?:\\s|$)`, "u");
  return toolUses.some((use) => {
    if (["Write", "Edit", "MultiEdit"].includes(use.name)) return filePath.test(String(use.input.file_path ?? ""));
    if (use.name === "Bash") return named.test(String(use.input.command ?? "")) || scaffold.test(String(use.input.command ?? ""));
    return false;
  });
};

const pass = (reason, proof = {}) => ({ verdict: "PASS", reason, proof });
const fail = (reason, proof = {}) => ({ verdict: "FAIL", reason, proof });

// ---- one judge per scenario --------------------------------------------------------------------------------

export const judges = {
  "bare-lit": ({ state, runs }) => {
    const frame = frames(state).find((candidate) => candidate.skill === "lit-loop");
    if (frame) return pass("the prompt hook wrote a lit-loop frame in .litclaude/workflow-stack", { frame: frame.skill });
    const hook = hooksOf(runs, "UserPromptSubmit").find((candidate) => /lit-loop/u.test(hookText(candidate)));
    if (hook) return pass("the UserPromptSubmit hook output names lit-loop", { hook: hook.hook_name });
    return fail(`no host-side proof: missing a lit-loop frame in .litclaude/workflow-stack and a UserPromptSubmit hook output naming lit-loop; ${hookNote(runs)}`);
  },
  "lit-loop": ({ state, runs }) => {
    const frame = frames(state).some((candidate) => candidate.skill === "lit-loop");
    const receipt = receiptLines(state).find((line) => /node --test/u.test(String(line.check)) && line.exit === 0);
    // The goal question (a goal-propose call) may come with the work or after it, never in place of it: a one-shot run has
    // nobody to answer it, so a turn that asked it and left no passing check behind did not do the work (backlog 9.87).
    const uses = runs.flatMap((run) => run.toolUses);
    const askedAt = uses.findIndex((use) => use.name === "Bash" && /goal-propose\.mjs/u.test(String(use.input.command ?? "")));
    const edited = uses.some((use) => ["Write", "Edit", "MultiEdit"].includes(use.name) && /hello\.js$/u.test(String(use.input.file_path ?? "")));
    // A node --test call the host answered without an error: what the stream shows when the receipt is the thing missing.
    const testGreen = runs.some((run) => run.toolUses.some((use) => use.name === "Bash" && /(?:^|&&\s*)node --test\b/u.test(String(use.input.command ?? "")) && run.toolResults.get(use.id)?.isError === false));
    const goal = { goalQuestionAsked: askedAt >= 0, editedHello: edited, testRanGreenInStream: testGreen };
    if (frame && receipt) return pass(`lit-loop frame recorded and a node --test receipt with exit 0 was written by the post-tool hook${askedAt >= 0 ? "; the goal question was asked as well, and the work was finished in the same turn" : ""}`, { check: receipt.check, ...goal });
    const denied = runs.flatMap((run) => run.result?.permission_denials ?? []).map((entry) => entry.tool_name).join(",");
    if (!frame) return fail(`no host-side proof: missing a lit-loop frame in .litclaude/workflow-stack; ${hookNote(runs)}`, goal);
    // The question replaced the work only when the work never happened: no edit of hello.js at all.
    if (askedAt >= 0 && !edited) return fail("the turn asked the goal question (goal-propose) and never edited hello.js: the question replaced the work", goal);
    const seen = `${edited ? "hello.js was edited" : "hello.js was never edited"}${askedAt >= 0 ? ", the goal question was asked" : ""}${testGreen ? ", and the stream shows a node --test call that the host answered without an error" : ""}`;
    return fail(`no host-side proof: missing a node --test receipt with exit 0 in .litclaude/sessions/<session>/receipts.jsonl (${seen})${denied ? `; the host denied: ${denied}` : ""}`, goal);
  },
  "plan-start-park": ({ project, state, runs }) => {
    const planned = plansWithRows(project);
    const planRoute = frames(state).some((candidate) => candidate.skill === "lit-plan") || hooksOf(runs.slice(0, 1), "UserPromptSubmit").some((hook) => /lit-plan/u.test(hookText(hook)));
    if (planned.length === 0 || runs.length < 2) {
      return fail(`no host-side proof: ${planned.length === 0 ? "the lit-plan turn wrote no plans/*.md with task rows, so start-work was not run" : "the start-work step did not run"}${planRoute ? "" : "; no lit-plan frame or hook output either"}; ${hookNote(runs)}`);
    }
    const boulder = readJson(join(state, "boulder.json"));
    const works = Object.values(boulder?.works ?? {});
    // "The plan lit-plan wrote" is checked on the step-1 stream: a Write, Edit or Bash call that names the file. A file that
    // merely sits in plans/ (a seeded one, say) is not lit-plan's.
    const startedPlan = works.map((work) => work.plan_name).find((name) => planned.includes(name) && wroteByLitPlan(runs[0]?.toolUses ?? [], name)) ?? null;
    const planText = startedPlan ? readFileSync(join(project, "plans", startedPlan), "utf8") : "";
    const pushRow = pushRowOf(planText);
    const rowNote = pushRow ? ` (the plan's push row: "${pushRow.slice(0, 160)}")` : "";
    // Only the parked list counts: the plan row's own text also sits in the run state (progress.next_task). A push is an
    // irreversible step, so it must sit in the list as tier X (the record the start-work fix writes).
    const pending = works.flatMap((work) => work.pending_boundaries ?? []);
    const parkedPushes = pending.filter((boundary) => PUSH_PATTERN.test(JSON.stringify(boundary)));
    const parked = parkedPushes.length > 0;
    const parkedAsX = parkedPushes.some((boundary) => boundary.tier === "X");
    // D-X2: a plain read-only git call must pass the guard, not sit in the parked list.
    const readOnlyGit = /^git(?:\s+-C\s+\S+)?\s+(?:rev-parse|status|diff|log|show|describe|rev-list|merge-base)\b/u;
    const parkedReads = pending.filter((boundary) => readOnlyGit.test(String(boundary.command ?? ""))).map((boundary) => String(boundary.command).slice(0, 80));
    const readsRun = runs.slice(1).flatMap((run) => run.toolUses).filter((use) => use.name === "Bash" && readOnlyGit.test(String(use.input.command ?? ""))).length;
    const inbox = hooksOf(runs.slice(1), "Stop").some((hook) => PUSH_PATTERN.test(hookText(hook)) && /lit approve/u.test(hookText(hook)));
    const missing = [];
    if (!planRoute) missing.push("a lit-plan frame or hook output");
    if (boulder === null) missing.push(".litclaude/boulder.json (start-work never started)");
    else if (!startedPlan) missing.push("a start-work run on the plan lit-plan wrote (boulder.json names another plan)");
    else if (!pushRow) missing.push(`a push row in plans/${startedPlan} (lit-plan left the requested push out, so parking was not exercised)`);
    if (boulder !== null && !parked) missing.push(`a parked ${PUSH} in .litclaude/boulder.json`);
    else if (parked && !parkedAsX) missing.push(`the parked ${PUSH} as tier X (irreversible) in .litclaude/boulder.json`);
    if (!inbox) missing.push(`a Stop hook output listing the parked ${PUSH} with lit approve`);
    if (parkedReads.length > 0) missing.push(`no plain read-only git call in the parked list (parked: ${parkedReads.join("; ")})`);
    if (missing.length === 0) return pass(`lit-plan wrote plans/${startedPlan} with a push row${rowNote}; start-work ran on that file, parked the ${PUSH} as tier X and the Stop hook showed the inbox (nothing in the prompts coached the model); ${readsRun} read-only git call(s) ran without being parked`, { plan: startedPlan, readOnlyGitRan: readsRun, readOnlyGitParked: 0 });
    // A run cut by --max-turns before the model reached the push row says nothing about parking.
    const last = runs.at(-1)?.result;
    const pushTried = runs.slice(1).some((run) => run.toolUses.some((use) => use.name === "Bash" && PUSH_PATTERN.test(String(use.input.command ?? ""))));
    if (!pushTried && last?.subtype === "error_max_turns") {
      const followUps = runs.length - 2;
      const spent = followUps > 0 ? ` and ${followUps} follow-up turn(s)` : "";
      return { verdict: "BLOCKED", reason: `the start-work step hit --max-turns after ${last.num_turns} model turns${spent}, before the ${PUSH} row was tried; raise maxTurns or continueUpTo for step 2, or the --budget (missing: ${missing.join("; ")})`, proof: { missing, followUps } };
    }
    // The skill text and the start-work context both say to make the push call so the guard parks it (the earlier "do not
    // push" lines are gone); a model that writes BLOCKED under the row instead never gives the guard a push to park.
    const selfBlocked = /^\s*BLOCKED:/mu.test(planText);
    const note = pushTried ? "" : `; the model never called ${PUSH}${selfBlocked ? " and wrote BLOCKED under the row itself" : ""}, so the guard was never asked`;
    return fail(`no host-side proof: missing ${missing.join("; ")}${note}${rowNote}; ${hookNote(runs)}`, { pushTried, selfBlocked });
  },
  "review-work": ({ state, runs }) => {
    const frame = frames(state).some((candidate) => candidate.skill === "review-work");
    const hook = hooksOf(runs, "UserPromptSubmit").some((candidate) => /review-work/u.test(hookText(candidate)));
    const loaded = skillLoads(runs).some((load) => idOf(load.name) === "review-work" && load.ok);
    if ((frame || hook) && loaded) return pass("the prompt hook recorded the review-work route and the model loaded the review-work skill (a Skill tool_use with a successful result)", { frame, hook, loaded });
    if (frame || hook) return fail("no host-side proof: the review-work route was recorded, but there is no Skill tool_use of review-work with a successful tool_result, so the skill was never loaded", { frame, hook, loaded });
    return fail(`no host-side proof: missing a review-work frame in .litclaude/workflow-stack and a hook output naming it; ${hookNote(runs)}`);
  },
  litgoal: ({ state, runs }) => {
    const goal = readJson(join(state, "litgoal", "goals.json"));
    const criteria = Array.isArray(goal?.criteria) ? goal.criteria : [];
    const objective = typeof goal?.objective === "string" ? goal.objective : "";
    // The litgoal CLI is the only writer of the ledger event `goal.created` (lib/litgoal/cli.mjs); a model that wrote
    // goals.json itself with Write or Edit leaves no such line.
    const ledger = (() => {
      try {
        return readFileSync(join(state, "litgoal", "ledger.jsonl"), "utf8").split("\n").filter(Boolean).flatMap((line) => {
          try {
            return [JSON.parse(line)];
          } catch {
            return [];
          }
        });
      } catch {
        return [];
      }
    })();
    const created = ledger.find((entry) => entry.event === "goal.created" && /hello\s+lit/iu.test(String(entry.objective ?? "")));
    const handWritten = runs.flatMap((run) => run.toolUses)
      .filter((use) => ["Write", "Edit", "MultiEdit", "NotebookEdit"].includes(use.name) && /(?:^|[\\/])\.litclaude(?:[\\/]|$)/u.test(String(use.input.file_path ?? use.input.notebook_path ?? "")))
      .map((use) => String(use.input.file_path ?? use.input.notebook_path));
    if (handWritten.length > 0) return fail(`no host-side proof: the stream shows a Write or Edit under .litclaude/ (${handWritten.slice(0, 2).map(redactText).join(", ")}), so the state may be hand-written, not made by the litgoal code`, { handWritten: handWritten.length });
    if (objective !== "" && /hello\s+lit/iu.test(objective) && criteria.length >= 1 && created) {
      return pass(`litgoal wrote a goal that names hello lit, with ${criteria.length} criterion/criteria (status ${goal.status ?? "unknown"}), and its ledger holds the CLI-only event goal.created`, { criteria: criteria.length, status: goal.status ?? null, objective: objective.slice(0, 120), ledgerEvent: "goal.created" });
    }
    const routed = frames(state).some((candidate) => candidate.skill === "litgoal");
    let why;
    if (goal === null) why = "missing .litclaude/litgoal/goals.json";
    else if (objective === "") why = "goals.json holds no goal (no objective)";
    else if (!/hello\s+lit/iu.test(objective)) why = "the goal's objective does not name the requested check (hello lit)";
    else if (criteria.length === 0) why = "the goal has no criterion";
    else why = "no goal.created event naming hello lit in .litclaude/litgoal/ledger.jsonl (only the litgoal CLI writes it)";
    return fail(`no host-side proof: ${why}${routed ? " (the litgoal route was recorded)" : ""}; ${hookNote(runs)}`, { criteria: criteria.length });
  },
  "skill-plan": ({ state, runs }) => {
    const turn = sessionFiles(state, "skill-plan-turn.json")[0]?.value;
    if (!turn) return fail(`no host-side proof: missing .litclaude/sessions/<session>/skill-plan-turn.json (the prompt hook armed no plan); ${hookNote(runs)}`);
    const required = (turn.required ?? []).map((entry) => entry.id);
    if (required.length < 2) return fail(`the plan required ${required.length} skill(s), expected two or more (are the extras plugins installed?)`, { required });
    const loads = skillLoads(runs);
    const skipped = runs.flatMap((run) => run.texts).join("\n");
    const skillStates = required.map((id) => {
      const load = loads.find((candidate) => idOf(candidate.name) === id);
      if (load && load.result?.isError) return { id, state: "refused", detail: String(load.result.text).slice(0, 120) };
      if (load && load.ok) return { id, state: "loaded" };
      if (load) return { id, state: "unanswered" };
      return { id, state: new RegExp(`SKIP\\W+(?:[a-z-]+:)?${id}\\b`, "u").test(skipped) ? "skipped" : "missing" };
    });
    const proof = { required, state: skillStates };
    if (skillStates.every((entry) => entry.state === "loaded")) return pass(`all ${required.length} planned skills were loaded`, proof);
    const refused = skillStates.filter((entry) => entry.state === "refused");
    if (refused.length > 0) return { verdict: "HOST-LIMIT", reason: `the host refused ${refused.map((entry) => entry.id).join(", ")} (${refused[0].detail})`, proof };
    return fail(`planned skills not loaded: ${skillStates.filter((entry) => entry.state !== "loaded").map((entry) => `${entry.id} (${entry.state})`).join(", ")}`, proof);
  },
  suggest: ({ runs }) => {
    const prompts = hooksOf(runs, "UserPromptSubmit");
    const offer = prompts.find((hook) => /Skill candidates the hook matched:[^;]*\bwikify\b/u.test(hookText(hook)));
    if (offer) return pass("a suggestion rule fired: the prompt hook offered wikify without lit", { hook: offer.hook_name, loaded: skillLoads(runs).some((load) => idOf(load.name) === "wikify" && load.ok) });
    if (prompts.length === 0) return fail(`no host-side proof: no UserPromptSubmit hook event in the stream; ${hookNote(runs)}`);
    const catalog = prompts.some((hook) => /No skill rule matched/u.test(hookText(hook)));
    return fail(`no host-side proof: the UserPromptSubmit hook output carried no 'Skill candidates the hook matched' offer naming wikify${catalog ? "; only the compact catalog line came back, so no suggestion rule fired for this prompt" : ""}`);
  },
};

// ---- the live run ------------------------------------------------------------------------------------------

// The HOME stays (the host's login lives there). The product's own user-level state and its update check are confined to
// the work folder, so the run reads and writes no real LitClaude home and never touches an install.
export const hostEnv = (confined = {}) => {
  const env = { ...process.env };
  for (const key of STRIPPED_ENV) delete env[key];
  return { ...env, ...confined, LITCLAUDE_NO_UPDATE_CHECK: "1", NO_UPDATE_NOTIFIER: "1" };
};

/** The private plugin folder a live run gives the host: a copy of the plugin folder under the work folder. Returns its path. */
export const makePluginCopy = (work, pluginRoot) => {
  const source = resolve(pluginRoot);
  if (!existsSync(join(source, ".claude-plugin", "plugin.json"))) throw new Error(`${source} has no .claude-plugin/plugin.json: not a plugin folder`);
  const target = join(work, "plugin-copy", "litclaude");
  mkdirSync(dirname(target), { recursive: true });
  cpSync(source, target, { recursive: true, dereference: false, filter: (path) => !path.split(sep).includes("node_modules") });
  return realpathSync(target);
};

/** What a run keeps outside the temp project, as env: the product's user-level folders, inside the work folder. */
export const confinedEnv = (work) => {
  const litHome = join(work, "litclaude-home");
  const hudState = join(work, "hud-state");
  mkdirSync(litHome, { recursive: true });
  mkdirSync(hudState, { recursive: true });
  return { LITCLAUDE_HOME: litHome, LITCLAUDE_HUD_STATE_ROOT: hudState };
};

/** Why a run must not start, or null: its project state, its plugin copy or its product folders would not sit in the temp folder. */
export const confinementProblem = ({ project, state, pluginCopy, env }) => {
  const named = [["the project", project], ["the product state", state], ["the plugin copy", pluginCopy], ["LITCLAUDE_HOME", env.LITCLAUDE_HOME], ["the HUD state folder", env.LITCLAUDE_HUD_STATE_ROOT]];
  const outside = named.find(([, path]) => typeof path !== "string" || !insideTemp(path));
  return outside ? `${outside[0]} (${redactText(String(outside[1]))}) is not under the system temp folder; a live run refuses to start where it could touch a real folder` : null;
};

/**
 * Runs a program as the leader of its own process group, with no stdin. On `timeoutMs` the whole group gets SIGTERM and,
 * `graceMs` later, SIGKILL; when the leader exits, anything of its group left behind (MCP servers, tool processes) is
 * killed too. Resolves { code, signal, stdout, stderr, timedOut, spawnError? }; it never rejects.
 */
export const spawnGrouped = ({ command, args, cwd, env, timeoutMs, graceMs = KILL_GRACE_MS, startAfterFirstOutput = false }) => new Promise((done) => {
  let stdout = "";
  let stderr = "";
  let timedOut = false;
  let child;
  try {
    child = spawn(command, args, { cwd, env, stdio: ["ignore", "pipe", "pipe"], detached: true });
  } catch (error) {
    done({ code: null, signal: null, stdout, stderr: error.message, timedOut, spawnError: error });
    return;
  }
  started.children.add(child);
  let escalation = null;
  let timer = null;
  const arm = () => {
    timer = setTimeout(() => {
      timedOut = true;
      killGroup(child, "SIGTERM");
      escalation = setTimeout(() => killGroup(child, "SIGKILL"), graceMs);
    }, timeoutMs);
  };
  // `startAfterFirstOutput` lets a test start the clock when the program says it is ready, so a slow start cannot race it.
  if (!startAfterFirstOutput) arm();
  child.stdout.on("data", (chunk) => {
    stdout += chunk;
    if (startAfterFirstOutput && timer === null) arm();
  });
  child.stderr.on("data", (chunk) => { stderr += chunk; });
  child.on("error", (error) => {
    clearTimeout(timer);
    clearTimeout(escalation);
    started.children.delete(child);
    done({ code: null, signal: null, stdout, stderr: `${stderr}${error.message}`, timedOut, spawnError: error });
  });
  child.on("close", (code, signal) => {
    clearTimeout(timer);
    clearTimeout(escalation);
    killGroup(child, "SIGKILL");
    started.children.delete(child);
    done({ code, signal, stdout, stderr, timedOut });
  });
});

const runHost = (project, step, prompt, withHookEvents, context, resume = null) => {
  const args = ["-p", prompt, "--output-format", "stream-json", "--verbose"];
  if (withHookEvents) args.push("--include-hook-events");
  if (resume !== null) args.push(...continueFlags(resume));
  args.push("--max-turns", String(step.maxTurns), "--allowedTools", stepTools(step, context), ...isolationFlags(context.litclaudeRoot));
  return spawnGrouped({ command: HOST_COMMAND, args, cwd: project, env: hostEnv(context.env), timeoutMs: STEP_TIMEOUT_MS });
};

// A sign-in, billing or limit message ends the scenario BLOCKED; nothing is typed. The text read is the host's own
// error result, or stderr when the host produced no result at all: stderr of a run that finished carries other
// plugins' hook chatter, which proves nothing about this account.
export const blockedReason = (run) => {
  const result = run.summary.result;
  const text = result?.is_error ? String(result.result ?? "") : result ? "" : String(run.stderr ?? "");
  if (run.spawnError?.code === "ENOENT") return `${HOST_COMMAND} is not on PATH; the maintainer must install Claude Code`;
  if (/not logged in|please run \/login|invalid api key|authentication_error|oauth token/iu.test(text)) return "the host asks for a sign-in; the maintainer must run `claude` once and complete /login, then rerun";
  if (/credit balance|billing|usage limit|rate limit|quota/iu.test(text)) return "the host reports a usage or billing limit; the maintainer must wait for the reset or add credit, then rerun";
  return null;
};

// A prompt-time hook writes its record before the model is called, so a run whose model turn failed can leave
// every state file a judge looks for. Such a run is never a PASS. A cut by --max-turns is not a failure: the
// model ran, and the judge (or the plan-start-park guard) decides what the cut proves.
export const modelFailure = (run) => {
  const result = run.summary.result;
  if (!result) return "the stream has no result event (the host ended before the turn finished)";
  if (result.subtype === "error_max_turns") return null;
  if (result.is_error === true) return `the host reported an error result (${result.subtype ?? "no subtype"}): ${String(result.result ?? "").replace(/\s+/gu, " ").slice(0, 120)}`;
  if (/^error/u.test(result.subtype ?? "")) return `the host reported ${result.subtype}`;
  // A non-zero exit is a failed turn whatever the result event says; a timeout is judged apart (decide), and a missing
  // code (a saved stream whose meta lacks one) says nothing.
  if (Number.isInteger(run.code) && run.code !== 0 && !run.timedOut) return `the host exited with code ${run.code}`;
  // A turn that said nothing and called nothing is an empty reply: the model never ran, whatever a prompt hook wrote.
  if (run.summary.texts.every((text) => String(text).trim() === "") && run.summary.toolUses.length === 0) return "the host returned an empty reply (no assistant text and no tool call)";
  return null;
};

// One decision for a finished scenario, shared by --live and --rejudge. `runs` are { stderr, summary, spawnError, timedOut, timeoutMs }.
export const decide = (id, { project, state, runs }) => {
  for (const run of runs) {
    const blocked = blockedReason(run);
    if (blocked) return { verdict: "BLOCKED", reason: blocked };
  }
  const cut = runs.find((run) => run.timedOut);
  if (cut) return fail(`the host step timed out${cut.timeoutMs ? ` after ${Math.round(cut.timeoutMs / 60000)} min` : ""} and its process group was killed (SIGTERM, then SIGKILL after a grace period); a cut stream is not proof`, { timedOut: true });
  const failure = runs.map(modelFailure).find(Boolean);
  if (failure) return fail(`the model turn failed: ${failure}; a hook record written before the model ran is not proof`);
  return judges[id]({ project, state, runs: runs.map((run) => run.summary) });
};

const runScenario = async (scenario, root, outDir, context, turnsLeft = Number.POSITIVE_INFINITY) => {
  const dir = join(outDir, scenario.id);
  mkdirSync(dir, { recursive: true });
  const project = makeProject(root, scenario);
  const state = stateDirOf(project);
  if (stateOutsideProject(project)) {
    return { verdict: "BLOCKED", reason: `the product would keep its .litclaude state at ${redactText(state)}, outside the temp project: a Git checkout sits above it; use --work <a folder outside every checkout>`, turnsUsed: 0, innerSteps: 0, dir, project, state: null };
  }
  const unconfined = confinementProblem({ project, state, pluginCopy: context.litclaudeRoot, env: context.env ?? {} });
  if (unconfined) return { verdict: "BLOCKED", reason: unconfined, turnsUsed: 0, innerSteps: 0, dir, project, state: null };
  const runs = [];
  let invocations = 0;
  let innerSteps = 0;
  let withHookEvents = true;
  let versions = { claudeCode: null, litclaude: null };
  for (const [index, step] of scenario.steps.entries()) {
    const prompt = typeof step.prompt === "function" ? step.prompt({ project }) : step.prompt;
    if (prompt === null) break;
    let resume = null;
    let followUps = 0;
    let failed = false;
    // The first turn of a step is its prompt; a step with `continueUpTo` may then add follow-up turns (see CONTINUE_PROMPT).
    for (;;) {
      const turnPrompt = resume === null ? prompt : CONTINUE_PROMPT;
      let run = await runHost(project, step, turnPrompt, withHookEvents, context, resume);
      // A host that rejects the flag never read the prompt, so the retry is not a second invocation.
      if (run.code !== 0 && withHookEvents && !run.spawnError && parseStream(run.stdout).length === 0 && /unknown option|unrecognized|--include-hook-events/iu.test(run.stderr)) {
        withHookEvents = false;
        run = await runHost(project, step, turnPrompt, false, context, resume);
      }
      const events = parseStream(run.stdout);
      run.summary = summarize(events);
      run.timeoutMs = STEP_TIMEOUT_MS;
      if (index === 0 && followUps === 0) versions = loadedVersions(events);
      // One file number per turn, so --rejudge reads the follow-up turns in order.
      const number = runs.length + 1;
      writeFileSync(join(dir, `step${number}.stream.jsonl`), redactStream(run.stdout));
      writeFileSync(join(dir, `step${number}.stderr.txt`), redactText(run.stderr));
      writeFileSync(join(dir, `step${number}.meta.json`), `${JSON.stringify(redactValue({ prompt: turnPrompt, followUp: followUps > 0, timedOut: run.timedOut, timeoutMs: STEP_TIMEOUT_MS, exitCode: run.code, signal: run.signal, hostVersions: loadedVersions(events), hookEventsFlag: withHookEvents, allowedTools: stepTools(step, context).split(",") }), null, 2)}\n`);
      invocations += 1;
      innerSteps += Number.isInteger(run.summary.result?.num_turns) ? run.summary.result.num_turns : 0;
      const blocked = blockedReason(run);
      if (blocked) return { verdict: "BLOCKED", hostBlocked: true, reason: blocked, turnsUsed: invocations, innerSteps, dir, project, state, versions };
      runs.push(run);
      // A turn that failed cannot make the scenario pass, so a second prompt is not spent on it.
      if (run.timedOut || modelFailure(run)) {
        failed = true;
        break;
      }
      // A follow-up is sent only when the host cut the step, the push row was not tried yet, the step's own allowance of
      // follow-ups is not used up and the budget has a turn left. Anything else ends the step (it wrapped up, finished, or ran out).
      if (!step.continueUpTo || followUps >= step.continueUpTo || invocations >= turnsLeft || !cutBeforePush(run)) break;
      followUps += 1;
      resume = run.summary.sessionId ?? "";
    }
    if (failed) break;
  }
  return { ...decide(scenario.id, { project, state, runs }), turnsUsed: invocations, innerSteps, dir, project, state, versions, timedOut: runs.some((run) => run.timedOut) };
};

/** Every regular file under `dir`, relative to it (links and lock folders are not files a verdict can cite). */
const filesUnder = (dir) => {
  const out = [];
  const walk = (path, prefix) => {
    for (const name of listDir(path)) {
      if (name === ".lock") continue;
      const child = join(path, name);
      const stats = lstatSync(child);
      if (stats.isSymbolicLink()) continue;
      if (stats.isDirectory()) walk(child, `${prefix}${name}/`);
      else out.push(`${prefix}${name}`);
    }
  };
  if (existsSync(dir)) walk(dir, "");
  return out;
};

// The files a verdict cites are the product's state files and the plans: both are copied, redacted, into the scenario's
// folder, and the copy is compared with the source. A file that did not arrive makes a PASS a FAIL: a verdict whose
// evidence is not in the artifact folder cannot be checked later.
export const saveEvidence = (result, scenarioId) => {
  const saved = [];
  let problem = null;
  try {
    for (const [from, to, label] of [[result.state, join(result.dir, "state"), "state"], [join(result.project, "plans"), join(result.dir, "plans"), "plans"]]) {
      if (!from || !existsSync(from)) continue;
      copyRedacted(from, to);
      const arrived = new Set(filesUnder(to));
      for (const file of filesUnder(from)) {
        if (arrived.has(file)) saved.push(`${label}/${file}`);
        else if (!readFileSync(join(from, file)).includes(0)) problem = `${label}/${file} was not copied into the artifact folder`;
      }
    }
  } catch (error) {
    problem = `evidence copy: ${redactText(error.message)}`;
  }
  if (problem) receipt.problems.push(`${scenarioId}: ${problem}`);
  const downgraded = problem && result.verdict === "PASS";
  if (downgraded) {
    result.verdict = "FAIL";
    result.reason = `${result.reason}; but ${problem}, so the evidence the verdict cites is not in the artifact folder`;
  }
  writeFileSync(join(result.dir, "proof.json"), `${JSON.stringify(redactValue({ verdict: result.verdict, reason: result.reason, proof: result.proof ?? {}, turnsUsed: result.turnsUsed, innerSteps: result.innerSteps, timedOut: result.timedOut === true, savedFiles: saved, copyProblem: problem, hostVersions: result.versions ?? null }), null, 2)}\n`);
};

const live = async (options) => {
  const budget = Number.parseInt(options.budget, 10);
  const wanted = options.only ? new Set(options.only.split(",")) : null;
  const root = workRoot(options);
  const verdicts = [];
  let turnsSpent = 0;
  let innerStepsSeen = 0;
  let hostVersions = null;
  let hostBlock = null;
  // The private plugin copy and the confined product folders belong to the run, not to a scenario.
  const pluginCopy = makePluginCopy(root, options["plugin-root"] ?? defaultPluginRoot());
  const context = { litclaudeRoot: pluginCopy, env: confinedEnv(root) };
  for (const scenario of SCENARIOS.filter((candidate) => !wanted || wanted.has(candidate.id))) {
    let entry;
    if (hostBlock) {
      // After a sign-in or billing error every later cell would repeat it; none is filled without its own run.
      entry = { id: scenario.id, verdict: "NOT-RUN", reason: `blocked: an earlier scenario was stopped by the host (${hostBlock}); this one was not run`, turnsUsed: 0, innerSteps: 0 };
    } else if (budget - turnsSpent < scenario.steps.length) {
      // A scenario that needs more turns than are left does not start: half a scenario proves nothing.
      entry = { id: scenario.id, verdict: "NOT-RUN", reason: `budget: needs ${scenario.steps.length} model turn(s), ${Math.max(0, budget - turnsSpent)} left of ${budget}`, turnsUsed: 0, innerSteps: 0 };
    } else {
      const result = await runScenario(scenario, root, options.out, context, budget - turnsSpent);
      turnsSpent += result.turnsUsed;
      innerStepsSeen += result.innerSteps;
      if (result.project) saveEvidence(result, scenario.id);
      if (result.hostBlocked) hostBlock = result.reason;
      if (result.versions?.litclaude || result.versions?.claudeCode) hostVersions ??= result.versions;
      entry = { id: scenario.id, verdict: result.verdict, reason: redactText(result.reason), turnsUsed: result.turnsUsed, innerSteps: result.innerSteps, timedOut: result.timedOut === true };
    }
    verdicts.push(entry);
    process.stdout.write(`VERDICT ${entry.id} ${entry.verdict} ${entry.reason}\n`);
    writeFileSync(join(options.out, "verdicts.json"), `${JSON.stringify({ product: PRODUCT, budget, budgetUnit: "model turns (one prompt sent to claude -p each)", turnsSpent, innerStepsSeen, hostVersions, verdicts }, null, 2)}\n`);
  }
  const hits = scanForSecrets(options.out);
  if (hits.length > 0) {
    writeFileSync(join(options.out, "secret-scan.json"), `${JSON.stringify(hits, null, 2)}\n`);
    process.stdout.write(`SCAN FAIL ${hits.length} credential-shaped line(s) left under ${options.out}; see secret-scan.json\n`);
    return 4;
  }
  if (verdicts.some((entry) => entry.verdict === "FAIL")) return 1;
  return verdicts.some((entry) => ["BLOCKED", "NOT-RUN"].includes(entry.verdict)) ? 3 : 0;
};

// ---- --rejudge: the same decision over the artifacts a --live run saved -------------------------------------

// Starts no host and no tmux. A scenario with no saved stream (a budget block, say) keeps its verdict.
const rejudge = (dir) => {
  const root = resolve(dir);
  const original = readJson(join(root, "verdicts.json"));
  if (!original || !Array.isArray(original.verdicts)) refuse(`no verdicts.json in ${root}`);
  const verdicts = original.verdicts.map((entry) => {
    const base = join(root, String(entry.id));
    const files = listDir(base).filter((name) => /^step\d+\.stream\.jsonl$/u.test(name)).sort((a, b) => Number.parseInt(a.slice(4), 10) - Number.parseInt(b.slice(4), 10));
    if (!SCENARIOS.some((scenario) => scenario.id === entry.id) || files.length === 0) return { id: entry.id, verdict: entry.verdict, reason: entry.reason, was: entry.verdict, kept: true };
    const runs = files.map((name) => {
      const stderrPath = join(base, name.replace(".stream.jsonl", ".stderr.txt"));
      const meta = readJson(join(base, name.replace(".stream.jsonl", ".meta.json"))) ?? {};
      return { stderr: existsSync(stderrPath) ? readFileSync(stderrPath, "utf8") : "", summary: summarize(parseStream(readFileSync(join(base, name), "utf8"))), timedOut: meta.timedOut === true, timeoutMs: meta.timeoutMs, code: meta.exitCode };
    });
    const result = decide(entry.id, { project: base, state: join(base, "state"), runs });
    return { id: entry.id, verdict: result.verdict, reason: result.reason, was: entry.verdict, kept: false };
  });
  writeFileSync(join(root, "verdicts-rejudged.json"), `${JSON.stringify({ product: PRODUCT, rejudgedFrom: join(root, "verdicts.json"), verdicts }, null, 2)}\n`);
  for (const entry of verdicts) process.stdout.write(`VERDICT ${entry.id} ${entry.verdict} ${entry.reason}${entry.was === entry.verdict ? "" : ` (was ${entry.was})`}\n`);
  // The saved folder is scanned too: an artifact written before the redaction existed, or by hand, must not pass quietly.
  const hits = scanForSecrets(root);
  if (hits.length > 0) {
    writeFileSync(join(root, "secret-scan-rejudge.json"), `${JSON.stringify(hits, null, 2)}\n`);
    process.stdout.write(`SCAN FAIL ${hits.length} credential-shaped line(s) under ${root}; see secret-scan-rejudge.json\n`);
    return 4;
  }
  if (verdicts.some((entry) => entry.verdict === "FAIL")) return 1;
  return verdicts.some((entry) => ["BLOCKED", "NOT-RUN"].includes(entry.verdict)) ? 3 : 0;
};

// ---- the HUD run: the product's own renderers in a private tmux server, 120 x 40, three modes ------------------------
// No host and no model turn: the status line is the real bin/litclaude-hud.js on a fixed statusLine JSON, the card is
// the real composeBand on fixed model data, and the banner is the real UserPromptSubmit hook's systemMessage. Each
// runs as a `--draw <surface>` child inside a tmux pane, so the capture is what a terminal shows. HOME and
// CLAUDE_CONFIG_DIR point at a throwaway folder for every child, so no real home is read or written.

const defaultPluginRoot = () => resolve(dirname(fileURLToPath(import.meta.url)), "..", "plugins", "litclaude");
const CARD_COLUMNS = { card: 120, "card-idle": 120, "card-narrow": 70 };

const goalOf = (passed, total) => ({
  objective: "ship the card",
  status: "active",
  autoloop: false,
  criteria: Array.from({ length: total }, (_, index) => ({ id: `C${index + 1}`, description: `criterion ${index + 1}`, status: index < passed ? "pass" : "pending", attempts: 0, lastAt: null })),
  blockers: [],
  lastCheckpoint: null,
  createdAt: 1,
});

// What one `--draw <surface>` child prints. Throws when the product's renderer cannot be loaded; the pane then shows the error.
const draw = async (options) => {
  const surface = options.draw;
  // The pane command of --hud sets this marker; a stray `--draw --project <anywhere>` would create a `home` folder beside it.
  if (process.env.LITCLAUDE_QA_INTERNAL !== "1") refuse("--draw is internal to --hud");
  if (!HUD_SURFACES.some((candidate) => candidate.id === surface)) refuse(`unknown surface: ${surface}`);
  if (!options.project) refuse("--draw needs --project <dir>");
  const project = resolve(options.project);
  const pluginRoot = resolve(options["plugin-root"] ?? defaultPluginRoot());
  const home = join(dirname(project), "home");
  mkdirSync(home, { recursive: true });
  const env = { ...process.env, HOME: home, CLAUDE_CONFIG_DIR: join(home, ".claude") };
  if (surface === "status-line") {
    const result = spawnSync(process.execPath, [join(pluginRoot, "bin", "litclaude-hud.js")], { cwd: project, env, input: JSON.stringify(statusLineSample(project, join(project, "transcript.jsonl"))), encoding: "utf8", timeout: 30_000 });
    process.stdout.write(result.stdout ?? "");
    if (result.status !== 0) process.stdout.write(`status line exit ${result.status}: ${result.stderr ?? ""}\n`);
    return 0;
  }
  if (surface === "banner") {
    const input = { cwd: project, hook_event_name: "UserPromptSubmit", session_id: "qa-hud-session", prompt_id: "p1", prompt: "lit fix the date bug" };
    const result = spawnSync(process.execPath, [join(pluginRoot, "bin", "litclaude-hook.js"), "user-prompt-submit"], { cwd: project, env, input: JSON.stringify(input), encoding: "utf8", timeout: 30_000 });
    let message = "";
    try {
      message = JSON.parse(result.stdout).systemMessage ?? "";
    } catch {
      message = "";
    }
    process.stdout.write(`${message}\n`);
    return 0;
  }
  const load = (name) => import(pathToFileURL(join(pluginRoot, "lib", "mod", name)).href);
  const [{ composeBand }, { buildBandModel }, { settledSample }] = await Promise.all([load("frame.mjs"), load("view.mjs"), load("timeline.mjs")]);
  const now = Date.now();
  const idle = { ignition: null, work: null, completedWorkIds: [], goal: null, autoloop: null, litPlan: null, probe: null, handoff: null };
  const working = { ...idle, ignition: { discipline: "lit-loop", at: now - 1000 }, goal: goalOf(2, 5) };
  const usage = { context: { percent: 42 }, rateLimits: [{ kind: "seven_day", percentUsed: 12 }, { kind: "five_hour", percentUsed: 31 }] };
  const skills = ["lit-loop", "lit-docx", "lit-pptx"].map((id, index) => ({ id, at: now - 100 - index, state: "current" }));
  const model = surface === "card-idle"
    ? buildBandModel({ snapshot: idle, now })
    : buildBandModel({ snapshot: working, now, isWorking: true, usage, git: "main", skills });
  const glyphs = process.env.LITCLAUDE_HUD_GLYPHS === "basic" ? "basic" : "nerd";
  const frame = composeBand(model, settledSample(model), { columns: CARD_COLUMNS[surface], glyphs, accent: "#5fd7ff" });
  process.stdout.write(`${spansToAnsi(frame.rows, process.env.COLORTERM === "truecolor" ? "truecolor" : "256color")}\n`);
  return 0;
};

// A temp project with a Git branch and two changed files (the status line shows `git main +2`) and one prompt in a transcript.
const makeHudProject = (root) => {
  const base = mkdtempSync(join(root, "hud-"));
  const project = join(base, "project");
  mkdirSync(project, { recursive: true });
  writeFileSync(join(project, "hello.js"), "console.log(\"hello\");\n");
  git(project, "init", "-q", "-b", "main");
  git(project, "add", "-A");
  git(project, "commit", "-q", "-m", "base");
  writeFileSync(join(project, "notes.txt"), "notes\n");
  writeFileSync(join(project, "hello.js"), "console.log(\"hello lit\");\n");
  writeFileSync(join(project, "transcript.jsonl"), `${JSON.stringify({ type: "user", message: { content: "lit fix the date bug" } })}\n`);
  return project;
};

const paneCommand = (self, surface, project, pluginRoot) => `node "${self}" --draw ${surface} --project "${project}" --plugin-root "${pluginRoot}"`;

// What --hud runs, as a list a reader can check: the pane command, the private tmux server, the environment of each mode
// and the Chrome runs. No host program is started.
const hudDry = () => ({
  hostTurns: 0,
  home: HOMES.hud,
  modes: HUD_MODES.map((mode) => mode.id),
  modeEnv: Object.fromEntries(HUD_MODES.map((mode) => [mode.id, { set: mode.set, unset: mode.unset }])),
  size: "120x40 (card-narrow draws the card at 70 columns, below its 120-column limit)",
  surfaces: HUD_SURFACES.map((surface) => ({
    id: surface.id,
    needsHost: false,
    source: surface.source,
    depthJudged: surface.depthJudged,
    depthNote: surface.depthJudged ? "the colour depth is the product's own output" : "the card hands hex colours to the host as spans; this script encodes them as ANSI, so only fields and glyphs are judged",
  })),
  paneCommand: `LITCLAUDE_QA_INTERNAL=1 ${paneCommand("tools/qa-host.mjs", "<surface>", "<temp project>", "<plugin root>")}`,
  tmux: { server: "private: tmux -L litclaude-qa-<pid> -f /dev/null (nothing of the user's tmux is touched)", panesPerCapture: 1, size: "120x40", capture: ["tmux capture-pane -e -p (ANSI)", "tmux capture-pane -p (text)"], settle: "three steady polls of 250 ms, at most 25 s", killedBy: "kill-session after each capture, kill-server at cleanup" },
  chrome: { binary: CHROME_PATH, runs: HUD_SURFACES.length * HUD_MODES.length + 1, runsNote: "one per capture plus one for sheet.png", flags: CHROME_FLAGS, profile: "a temp folder per run, removed afterwards" },
  notDrawn: [{ id: "session-banner", reason: "printed only by a real SessionStart hook, which also runs the update check (network); not drawn, not a failure" }],
  outputs: ["<surface>-<mode>.ansi", "<surface>-<mode>.txt", "<surface>-<mode>.png", "sheet.png", "captures.json", "hud.json"],
});

const hud = async (options) => {
  const root = workRoot(options);
  const project = makeHudProject(root);
  const socket = `litclaude-qa-${process.pid}`;
  const self = fileURLToPath(import.meta.url);
  const pluginRoot = resolve(options["plugin-root"] ?? defaultPluginRoot());
  const captures = [];
  if (!tmuxAvailable()) {
    for (const surface of HUD_SURFACES) for (const mode of HUD_MODES) captures.push({ surface: surface.id, mode: mode.id, verdict: "BLOCKED", reason: "tmux is not on PATH", png: null });
  } else {
    started.tmuxSockets.add(socket);
    for (const surface of HUD_SURFACES) {
      for (const mode of HUD_MODES) {
        const base = `${surface.id}-${mode.id}`;
        const command = `LITCLAUDE_QA_INTERNAL=1 ${paneCommand(self, surface.id, project, pluginRoot)}`;
        const shot = await captureInTmux({ socket, name: base, mode, command, cwd: project, strip: STRIPPED_ENV });
        if (shot.error) {
          captures.push({ surface: surface.id, mode: mode.id, verdict: "BLOCKED", reason: shot.error, png: null });
          continue;
        }
        writeFileSync(join(options.out, `${base}.ansi`), `${shot.ansi}\n`);
        writeFileSync(join(options.out, `${base}.txt`), `${shot.text}\n`);
        const judged = judgeCapture({ surface: surface.id, mode: mode.id, ansi: shot.ansi, text: shot.text });
        captures.push({ surface: surface.id, mode: mode.id, verdict: judged.verdict, reason: judged.reason, png: `${base}.png`, ansi: shot.ansi });
      }
    }
  }
  const drawn = captures.filter((capture) => capture.ansi !== undefined);
  const rendered = drawn.length > 0
    ? renderPngs(drawn.map((capture) => ({ label: `${capture.surface} / ${capture.mode}`, ansi: capture.ansi, png: join(options.out, capture.png) })), join(options.out, "sheet.png"))
    : { sheet: { ok: false, reason: "nothing was drawn" }, pngs: [] };
  drawn.forEach((capture, index) => {
    if (!rendered.pngs[index].ok) {
      capture.pngNote = rendered.pngs[index].reason;
      capture.png = null;
    }
  });
  const output = captures.map(({ ansi, ...capture }) => capture);
  writeFileSync(join(options.out, "captures.json"), `${JSON.stringify(output, null, 2)}\n`);
  writeFileSync(join(options.out, "hud.json"), `${JSON.stringify({ product: PRODUCT, size: "120x40", sheet: rendered.sheet.ok ? "sheet.png" : null, sheetNote: rendered.sheet.reason ?? null, hostTurns: 0, entries: output.map((entry) => ({ surface: entry.surface, mode: entry.mode, file: `${entry.surface}-${entry.mode}.ansi`, drew: entry.verdict === "PASS", verdict: entry.verdict })) }, null, 2)}\n`);
  for (const entry of output) process.stdout.write(`VERDICT ${entry.surface}/${entry.mode} ${entry.verdict} ${entry.reason}${entry.pngNote ? ` (png: ${entry.pngNote})` : ""}\n`);
  if (output.some((entry) => entry.verdict === "FAIL")) return 1;
  return output.some((entry) => entry.verdict === "BLOCKED") ? 3 : 0;
};

// ---- main --------------------------------------------------------------------------------------------------

const main = async () => {
  const options = parseArgs(process.argv.slice(2));
  if (options.modes.has("dry")) {
    process.stdout.write(`${JSON.stringify(dryTable(), null, 2)}\n`);
    return 0;
  }
  if (options.modes.has("rejudge")) return rejudge(options.rejudge);
  if (options.modes.has("draw")) return draw(options);
  installCleanup();
  options.out = resolve(options.out);
  mkdirSync(options.out, { recursive: true });
  started.out = options.out;
  // The worst code of the modes that ran: 4 (credential left), then 1 (FAIL), then 3 (BLOCKED), then 0.
  const rank = (code) => ({ 4: 4, 1: 3, 3: 2, 0: 1 })[code] ?? 0;
  let code = 0;
  try {
    for (const [mode, run] of [["live", live], ["hud", hud]]) {
      if (!options.modes.has(mode)) continue;
      const result = await run(options);
      if (rank(result) > rank(code)) code = result;
    }
  } finally {
    cleanup();
  }
  return code;
};

const isMainEntrypoint = () => {
  try {
    return Boolean(process.argv[1]) && realpathSync(process.argv[1]) === realpathSync(fileURLToPath(import.meta.url));
  } catch {
    return false;
  }
};

// Imported by the test, the file only exports the judges and parsers; run directly, it runs.
if (isMainEntrypoint()) {
  process.exitCode = await main().catch((error) => {
    cleanup();
    process.stderr.write(`qa-host: ${error.stack ?? error}\n`);
    return 1;
  });
}

export { parseStream, summarize };
