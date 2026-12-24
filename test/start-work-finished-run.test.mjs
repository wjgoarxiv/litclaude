// Backlog 9.151 (dogfood 2026-12-04): a finished run kept guarding, and once its [X] list was full the guard
// refused `node -v` and the next plan's tools; closing it by hand named its four flags one error at a time.
// (a) a run with every row ticked and a passing Done-when check closes at one Stop, and an open row or a
// failing check keeps it; (b) a full parked list still lets plain reads and the plugin's own plan tools run,
// while a push stays refused; (c) `complete` with no flags names all of them in one error.
import assert from "node:assert/strict";
import { execFileSync, spawnSync } from "node:child_process";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, realpathSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { describe, it } from "node:test";
import { fileURLToPath } from "node:url";

const repoRoot = fileURLToPath(new URL("..", import.meta.url));
const binPath = join(repoRoot, "bin", "litclaude-ai.js");
const hookPath = join(repoRoot, "plugins", "litclaude", "bin", "litclaude-hook.js");
const scaffoldPlan = join(repoRoot, "plugins", "litclaude", "scripts", "scaffold-plan.mjs");
const goalPropose = join(repoRoot, "plugins", "litclaude", "scripts", "goal-propose.mjs");

const runCli = (root, args) => spawnSync(process.execPath, [binPath, "start-work", ...args, "--root", root, "--json"], {
  cwd: root, encoding: "utf8", maxBuffer: 10 * 1024 * 1024,
});
// Each project folder has its own HOME beside it, removed with the project, so two runs never share one.
const runHook = (event, root, input = {}) => {
  const hookHome = join(dirname(root), "home");
  mkdirSync(hookHome, { recursive: true });
  return spawnSync(process.execPath, [hookPath, event], {
    cwd: root, encoding: "utf8", input: JSON.stringify({ cwd: root, hook_event_name: event, ...input }),
    env: Object.fromEntries(Object.entries({ ...process.env, HOME: hookHome, CLAUDE_CONFIG_DIR: join(hookHome, ".claude") })
      .filter(([key]) => key !== "CLAUDE_PROJECT_DIR")),
  });
};
const parse = (result) => (result.stdout ? JSON.parse(result.stdout) : null);

const OPEN_ROWS = ["- [ ] 1. First", "- [ ] 2. Second"];
const TICKED_ROWS = ["- [x] 1. First", "- [x] 2. Second"];
const BLOCKED_ROWS = ["- [x] 1. First", "- [ ] 2. Second\n  BLOCKED: needs a parked step"];
const writePlan = (root, rows, check = "node ok.mjs") => writeFileSync(join(root, "plans", "p.md"), `# P\n\n## TODOs\n\n${rows.join("\n")}\n\n## Done when\n\ncheck: \`${check}\`\n`);
const project = (rows = OPEN_ROWS, check) => {
  const root = join(realpathSync(mkdtempSync(join(tmpdir(), "litclaude-finished-"))), "project");
  for (const dir of ["plans", "src"]) mkdirSync(join(root, dir), { recursive: true });
  writeFileSync(join(root, "ok.mjs"), "process.exit(0);\n");
  writeFileSync(join(root, "bad.mjs"), "process.exit(1);\n");
  writeFileSync(join(root, "a.txt"), "a\n");
  writePlan(root, rows, check);
  execFileSync("git", ["init", "-q", "-b", "run-branch"], { cwd: root });
  execFileSync("git", ["-c", "user.email=t@t", "-c", "user.name=t", "commit", "-q", "--allow-empty", "-m", "base"], { cwd: root });
  return root;
};
const init = (root) => {
  const result = runCli(root, [
    "init", "--plan", "plans/p.md", "--work-id", "work-1", "--session-id", "owner",
    ...[`read:${root}`, `write:${root}`, `execute:${root}`, `test:${root}`].flatMap((grant) => ["--grant", grant]),
    "--idempotency-key", "init-1",
  ]);
  assert.equal(result.status, 0, result.stderr);
};
const withProject = (rows, body, check) => async () => {
  const root = project(rows, check);
  try { await body(root); } finally { rmSync(dirname(root), { recursive: true, force: true }); }
};

// A hook that crashed prints nothing and exits non-zero: that must not read as "allow".
const bash = (root, command) => {
  const result = runHook("pre-tool-use", root, {
    session_id: "owner", prompt_id: "p", stop_hook_active: false, tool_use_id: "t", tool_name: "Bash", tool_input: { command },
  });
  assert.equal(result.status, 0, `the hook failed on ${command}: ${result.stderr}`);
  return parse(result);
};
const decisionOf = (output) => output?.hookSpecificOutput?.permissionDecision ?? "allow";
const reasonOf = (output) => `${output?.hookSpecificOutput?.permissionDecisionReason ?? ""}${output?.reason ?? ""}`;
const stopOnce = (root, promptId) => parse(runHook("stop", root, { session_id: "owner", prompt_id: promptId, stop_hook_active: false }));
const statePath = (root) => join(root, ".litclaude", "boulder.json");
const readWork = (root) => JSON.parse(readFileSync(statePath(root), "utf8")).works["work-1"];

// Puts one [X] command step into the run's parked list exactly as parkCommand stores it.
const injectParked = (root, command) => {
  const state = JSON.parse(readFileSync(statePath(root), "utf8"));
  const work = state.works["work-1"];
  work.pending_boundaries.push({
    boundary_id: `boundary-injected-${work.pending_boundaries.length}`, kind: "command", tier: "X", action: "irreversible",
    root, cwd: root, command, reason: "test", origin_session_id: "owner", origin_prompt_id: "p", origin_tool_use_id: "t",
    requested_at: new Date().toISOString(), last_seen: new Date().toISOString(), hits: 1,
  });
  writeFileSync(statePath(root), `${JSON.stringify(state, null, 2)}\n`);
};
const fillXList = (root) => {
  for (let index = 1; index <= 16; index += 1) injectParked(root, `git tag t${index}`);
  assert.equal(readWork(root).pending_boundaries.length, 16);
};

describe("9.151 (a) a finished run closes at one Stop", () => {
  it("every row ticked and the check exits 0: completed after one Stop, and the message says so", withProject(TICKED_ROWS, (root) => {
    init(root);
    const message = stopOnce(root, "stop-1")?.systemMessage ?? "";
    assert.equal(readWork(root).status, "completed", message);
    assert.match(message, /is complete: every row is ticked and `node ok\.mjs` passed/u);
  }));

  it("an outward step holds the finished run, and once `lit deny` settles it the next Stop closes the run", withProject(TICKED_ROWS, (root) => {
    init(root);
    assert.equal(decisionOf(bash(root, "git tag v1")), "deny");
    assert.match(stopOnce(root, "stop-1")?.systemMessage ?? "", /waiting on you/u);
    assert.equal(readWork(root).status, "active");
    runHook("user-prompt-submit", root, { session_id: "owner", prompt_id: "u-1", prompt: "lit deny" });
    assert.equal(readWork(root).pending_boundaries.length, 0, "the list is settled");
    const message = stopOnce(root, "stop-2")?.systemMessage ?? "";
    assert.equal(readWork(root).status, "completed", message);
    assert.match(message, /is complete: every row is ticked/u);
  }));

  it("an outward step that `lit approve x` ran no longer holds the run: the next Stop closes it", withProject(TICKED_ROWS, (root) => {
    init(root);
    assert.equal(decisionOf(bash(root, "git tag v1")), "deny");
    stopOnce(root, "stop-1");
    runHook("user-prompt-submit", root, { session_id: "owner", prompt_id: "u-1", prompt: "lit approve x" });
    assert.equal(readWork(root).pending_boundaries.length, 0, "the step ran and left the list");
    const message = stopOnce(root, "stop-2")?.systemMessage ?? "";
    assert.equal(readWork(root).status, "completed", message);
  }));

  // Backlog 9.255: no answer runs a held step and a remote read changes nothing, so neither keeps the guard on.
  for (const command of ["cat $V/release.md", "rg \"$V publish\" src | tee out.txt", "npm view left-pad version", "npm view left-pad version --json && git fetch origin main", "git -C src fetch origin"]) {
    it(`a parked \`${command}\` does not hold the finished run`, withProject(TICKED_ROWS, (root) => {
      init(root);
      assert.equal(decisionOf(bash(root, command)), "deny");
      const message = stopOnce(root, "stop-1")?.systemMessage ?? "";
      assert.equal(readWork(root).status, "completed", message);
    }));
  }

  it("control: an open row keeps the run active", withProject(["- [x] 1. First", "- [ ] 2. Second"], (root) => {
    init(root);
    stopOnce(root, "stop-1");
    assert.equal(readWork(root).status, "active");
  }));

  it("control: every row ticked but a failing check keeps the run active", withProject(TICKED_ROWS, (root) => {
    init(root);
    stopOnce(root, "stop-1");
    assert.equal(readWork(root).status, "active");
  }, "node bad.mjs"));
});

describe("9.151 (b) a full parked list still lets reads and the plugin's own plan tools run", () => {
  const allowed = [
    "node -v",
    "node --version",
    "cat a.txt",
    `node ${scaffoldPlan} --check plans/p.md`,
    `node ${goalPropose} plans/p.md`,
    `node ${binPath} start-work status`,
    `node ${binPath} start-work complete --work-id work-1 --session-id owner --expected-revision 1 --idempotency-key k`,
  ];

  it("with 16 parked [X] steps each of them runs, and git push is still refused", withProject(OPEN_ROWS, (root) => {
    init(root);
    fillXList(root);
    const refused = allowed.filter((command) => decisionOf(bash(root, command)) !== "allow");
    assert.deepEqual(refused, [], "each of these should have run");
    const run = ["git push origin main", "git tag t99", "npm publish"].filter((command) => decisionOf(bash(root, command)) !== "deny");
    assert.deepEqual(run, [], "each of these should stay refused");
  }));

  // Backlog 9.184 (thin-shell row 7): scaffold-plan's plain slug form now runs too; its overwrite form does not.
  it("the plan tools keep their limits: scaffold-plan's overwrite form, a path outside the project and free text still meet the checks", withProject(OPEN_ROWS, (root) => {
    init(root);
    assert.equal(decisionOf(bash(root, `node ${scaffoldPlan} next-plan`)), "allow");
    for (const command of [
      `node ${scaffoldPlan} next-plan --reset --force`,
      `node ${scaffoldPlan} ../escape`,
      `node ${goalPropose} /etc/passwd`,
      `node ${goalPropose} plans/../../x.md`,
      `node ${goalPropose} ../x.md`,
      `node ${goalPropose} --loop --check "node ok.mjs" make it done`,
    ]) {
      assert.equal(decisionOf(bash(root, command)), "deny", command);
    }
  }));

  // goal-propose may run the plan's Done-when check once, so the call passes only when that check would run now.
  const planWith = (root, name, check) => writeFileSync(join(root, "plans", name), `# P\n\n## TODOs\n\n- [ ] 1. First\n\n${check === null ? "" : `## Done when\n\ncheck: \`${check}\`\n`}`);

  it("goal-propose runs when the plan's check would itself run under the guard, and stays parked when it would not", withProject(OPEN_ROWS, (root) => {
    init(root);
    planWith(root, "ok-script.md", "node ok.mjs");
    planWith(root, "ok-npm.md", "npm run check");
    planWith(root, "no-check.md", null);
    planWith(root, "up.md", "node ../x.js");
    planWith(root, "abs.md", "node /usr/local/lib/x.js");
    planWith(root, "release.md", "npm run release");
    planWith(root, "shell.md", "bash scripts/x.sh");
    const run = (name) => decisionOf(bash(root, `node ${goalPropose} plans/${name}`));
    const wrongAllowed = ["p.md", "ok-script.md", "ok-npm.md", "no-check.md"].filter((name) => run(name) !== "allow");
    assert.deepEqual(wrongAllowed, [], "these plans' checks run under the guard, so the call runs");
    const wrongParked = ["up.md", "abs.md", "release.md", "shell.md", "missing.md"].filter((name) => run(name) !== "deny");
    assert.deepEqual(wrongParked, [], "these plans' checks (or the plan) would not run, so the call stays parked");
  }));

  it("a goal-propose call that stays parked is stored as a step, never run by the guard", withProject(OPEN_ROWS, (root) => {
    init(root);
    planWith(root, "up.md", "node ../x.js");
    assert.equal(decisionOf(bash(root, `node ${goalPropose} plans/up.md`)), "deny");
    assert.equal(existsSync(join(root, ".litclaude", "goal")), false, "nothing was written");
  }));
});

describe("9.151 (c) `complete` names every missing flag in one error", () => {
  it("no flags: all four are named, with the revision and session the run would accept", withProject(TICKED_ROWS, (root) => {
    init(root);
    const result = runCli(root, ["complete"]);
    assert.notEqual(result.status, 0);
    const { message } = parse(result).error;
    for (const flag of ["--work-id", "--session-id", "--expected-revision", "--idempotency-key"]) {
      assert.ok(message.includes(flag), `${flag} is named in: ${message}`);
    }
    assert.match(message, /--work-id work-1/u);
    assert.match(message, /--session-id owner/u);
    assert.match(message, /--expected-revision 1\b/u);
  }));

  it("one flag given: only the three missing ones are named", withProject(TICKED_ROWS, (root) => {
    init(root);
    const { message } = parse(runCli(root, ["complete", "--work-id", "work-1"])).error;
    assert.doesNotMatch(message.split(";")[0], /--work-id/u);
    for (const flag of ["--session-id", "--expected-revision", "--idempotency-key"]) assert.ok(message.includes(flag), message);
  }));

  it("no state at all: the error still names the four flags and offers no values", () => {
    const root = join(realpathSync(mkdtempSync(join(tmpdir(), "litclaude-finished-"))), "project");
    mkdirSync(root, { recursive: true });
    try {
      const { message } = parse(runCli(root, ["complete"])).error;
      for (const flag of ["--work-id", "--session-id", "--expected-revision", "--idempotency-key"]) assert.ok(message.includes(flag), message);
      assert.doesNotMatch(message, /owner|work-1/u);
    } finally {
      rmSync(dirname(root), { recursive: true, force: true });
    }
  });
});

// Backlog 9.154 (D10): the live chain a push row opens with. A chain of plain reads plus one
// `git ls-remote [flags] <remote name>` parks as a [B] step that `lit approve` runs, and its reply says to go on with
// the next step of the row (the push); a push, a fetch, an ext:: URL or any other operand keeps today's [X] verdict.
describe("9.154 D10 a read-only remote check parks as [B], never as an outward [X] step", () => {
  const LIVE_CHAIN = "git status --porcelain && echo '---BRANCH---' && git rev-parse --abbrev-ref HEAD && git remote get-url origin && git ls-remote origin && git rev-parse HEAD";
  const parked = (root) => (readWork(root).pending_boundaries ?? []).filter(({ kind }) => kind === "command");
  const tierOf = (root, command) => {
    const reply = bash(root, command);
    assert.equal(decisionOf(reply), "deny", command);
    return [parked(root).find((step) => step.command === command)?.tier, reasonOf(reply)];
  };

  it("the live chain parks as [B] and the reply says to go on with the next step of the row", withProject(OPEN_ROWS, (root) => {
    init(root);
    const [tier, reply] = tierOf(root, LIVE_CHAIN);
    assert.equal(tier, "B", reply);
    assert.match(reply, /go on with the next step of the row/iu);
    assert.match(reply, /push/u);
  }));

  it("each allowed ls-remote flag with one remote name parks as [B]", withProject(OPEN_ROWS, (root) => {
    init(root);
    const wrong = ["--heads", "--tags", "--refs", "-q", "--exit-code"]
      .map((flag) => `git remote get-url origin && git ls-remote ${flag} origin`)
      .filter((command) => tierOf(root, command)[0] !== "B");
    assert.deepEqual(wrong, []);
  }));

  it("controls: a push, a fetch, ext::, --upload-pack, -c, two operands, a URL and a second ls-remote stay [X]", withProject(OPEN_ROWS, (root) => {
    init(root);
    const wrong = [
      "git push origin main",
      "git status --porcelain && git push origin main",
      LIVE_CHAIN + " && git fetch origin",
      "git ls-remote ext::sh -c touch% /tmp/x",
      "git ls-remote origin ext::sh",
      "git ls-remote --upload-pack=x origin",
      "git -c core.sshCommand=x ls-remote origin",
      "git ls-remote origin main",
      "git ls-remote https://example.invalid/r.git",
      "git ls-remote origin && git ls-remote origin",
      "git ls-remote origin && touch a1.txt && git ls-remote origin",
      "git ls-remote origin && curl -s https://example.invalid",
      "git status\ngit ls-remote origin",
      "git status; git ls-remote origin",
      "git ls-remote origin | cat",
      "git status && git ls-remote origin & touch a1.txt",
      "git -C src ls-remote origin",
      "git status && git -C src ls-remote origin",
      "GIT_SSH_COMMAND=x git ls-remote origin",
      "git status && GIT_SSH_COMMAND=x git ls-remote origin",
      "env GIT_SSH_COMMAND=x git ls-remote origin",
    ].filter((command) => {
      const reply = bash(root, command);
      const step = parked(root).find((entry) => entry.command === command);
      return decisionOf(reply) !== "deny" || (step && step.tier !== "X");
    });
    assert.deepEqual(wrong, []);
  }));

  it("a finished run with only that chain parked closes: it is set aside, not held as outward", withProject(TICKED_ROWS, (root) => {
    init(root);
    assert.equal(tierOf(root, LIVE_CHAIN)[0], "B");
    const message = stopOnce(root, "stop-1")?.systemMessage ?? "";
    assert.equal(readWork(root).status, "completed", message);
    assert.match(message, /1 set-aside step was not run/u);
  }));

  it("lit approve runs exactly the proved chain, and a stored chain edited to add a push is never run", withProject(BLOCKED_ROWS, (root) => {
    init(root);
    const remote = join(dirname(root), "origin.git");
    execFileSync("git", ["init", "-q", "--bare", remote]);
    execFileSync("git", ["remote", "add", "origin", remote], { cwd: root });
    const [tier] = tierOf(root, LIVE_CHAIN);
    assert.equal(tier, "B");
    stopOnce(root, "stop-1");
    const state = JSON.parse(readFileSync(statePath(root), "utf8"));
    state.works["work-1"].pending_boundaries.find((step) => step.command === LIVE_CHAIN).command = `${LIVE_CHAIN} && git push origin HEAD`;
    writeFileSync(statePath(root), `${JSON.stringify(state, null, 2)}\n`);
    const refused = parse(runHook("user-prompt-submit", root, { session_id: "owner", prompt_id: "u-1", prompt: "lit approve" }));
    assert.equal(execFileSync("git", ["ls-remote", remote], { encoding: "utf8" }).trim(), "", "nothing was pushed");
    assert.match(refused?.systemMessage ?? "", /no longer a known local|held|did not run|ran 0/iu);
  }));

  it("lit approve on the untouched chain runs it", withProject(BLOCKED_ROWS, (root) => {
    init(root);
    const remote = join(dirname(root), "origin.git");
    execFileSync("git", ["init", "-q", "--bare", remote]);
    execFileSync("git", ["remote", "add", "origin", remote], { cwd: root });
    assert.equal(tierOf(root, LIVE_CHAIN)[0], "B");
    stopOnce(root, "stop-1");
    const reply = parse(runHook("user-prompt-submit", root, { session_id: "owner", prompt_id: "u-1", prompt: "lit approve" }));
    assert.match((reply?.systemMessage ?? "").split("\n")[0], /ran 1 of 1 listed \[B\] steps?/u, reply?.systemMessage);
    assert.equal(parked(root).length, 0);
  }));
});

// Backlog 9.158 (a), D10: the live line a model wrote for a push row, with an exit-code label after each read part.
// `; echo "<word label>:$?"` (`$?` the only `$`, nothing after the closing quote) on a read part classifies like the clean
// `&&` chain; every other `;` or `$` keeps its verdict.
describe("9.158 D10 a read chain may end each read part in an exit-code label", () => {
  const LABELLED = "git status && git remote get-url origin; echo \"origin_exit:$?\" && git ls-remote origin; echo \"ls_remote_exit:$?\"";
  const BASE = "git status && git remote get-url origin && git ls-remote origin";
  const stored = (root, command) => (readWork(root).pending_boundaries ?? []).find((step) => step.kind === "command" && step.command === command);

  it("the live labelled chain parks as [B], replayable, and the reply says to go on and to run the row's own command", withProject(OPEN_ROWS, (root) => {
    init(root);
    const reply = bash(root, LABELLED);
    assert.equal(decisionOf(reply), "deny");
    const step = stored(root, LABELLED);
    assert.equal(step?.tier, "B", reasonOf(reply));
    assert.equal(step.hold_reason, undefined, "a held step is never replayed");
    assert.match(reasonOf(reply), /go on with the next step of the row/iu);
    assert.match(reasonOf(reply), /do not wrap it in extra check chains/iu);
  }));

  it("a label after one read part parks like the clean chain", withProject(OPEN_ROWS, (root) => {
    init(root);
    const wrong = [
      `${BASE}; echo "after:$?"`,
      "git status; echo \"s:$?\" && git ls-remote origin",
      "git ls-remote --heads origin; echo \"heads_exit:$?\"",
    ].filter((command) => {
      bash(root, command);
      return stored(root, command)?.tier !== "B" || stored(root, command).hold_reason;
    });
    assert.deepEqual(wrong, []);
  }));

  it("controls: any other `;` or `$`, a label on a non-read part and a push stay as before", withProject(OPEN_ROWS, (root) => {
    init(root);
    const wrong = [
      "a; rm x",
      "echo $HOME",
      "git status; rm x",
      `${BASE}; rm x`,
      `${BASE}; echo "x:$(rm y)"`,
      `${BASE}; echo "x:\`rm y\`"`,
      `${BASE}; echo "$(rm y):$?"`,
      `${BASE}; echo "$HOME:$?"`,
      `${BASE}; echo "x:\${?}"`,
      `${BASE}; echo "x:$?x"`,
      `${BASE}; echo "x:$? "`,
      `${BASE}; echo "x y:$?"`,
      `${BASE}; echo 'x:$?'`,
      `${BASE}; echo -e "x:$?"`,
      `${BASE}; echo "x:$?" > out.txt`,
      `${BASE}; echo "x:$?"; rm x`,
      `${BASE}; echo "a:$?"; echo "b:$?"`,
      `${BASE}; ; echo "x:$?"`,
      "echo \"x:$?\" && git ls-remote origin",
      "; echo \"x:$?\" && git ls-remote origin",
      "git status && git fetch origin; echo \"x:$?\" && git ls-remote origin",
      "touch a1.txt; echo \"x:$?\" && git ls-remote origin",
      "git status && git ls-remote origin; echo \"x:$?\" && git ls-remote origin",
      "git status; git ls-remote origin",
      `${BASE}; echo "x:$?"`,
      `${BASE}; echo "x:$?"`,
      `${BASE} ; echo "x:$?"`,
      `${BASE};\necho "x:$?"`,
      `${BASE}\n; echo "x:$?"`,
      `${BASE}; echo "x:$?"\n`,
      `${BASE}; echo "x:$?"\nrm x`,
      `${BASE}; echo "x\n:$?"`,
      `${BASE}; echo "x:$?" `,
    ].filter((command) => {
      const reply = bash(root, command);
      const step = stored(root, command);
      return decisionOf(reply) !== "deny" || (step && step.tier === "B" && !step.hold_reason);
    });
    assert.deepEqual(wrong, []);
  }));

  it("a push stays [X] with or without the label", withProject(OPEN_ROWS, (root) => {
    init(root);
    const wrong = [
      "git push origin main; echo \"push_exit:$?\"",
      "git status && git push origin main; echo \"push_exit:$?\" && git ls-remote origin",
      `${BASE}; echo "x:$?" && git push origin main`,
    ].filter((command) => {
      const reply = bash(root, command);
      return decisionOf(reply) !== "deny" || stored(root, command)?.tier !== "X";
    });
    assert.deepEqual(wrong, []);
  }));

  it("lit approve runs the labelled chain once and the list is empty after", withProject(BLOCKED_ROWS, (root) => {
    init(root);
    const remote = join(dirname(root), "origin.git");
    execFileSync("git", ["init", "-q", "--bare", remote]);
    execFileSync("git", ["remote", "add", "origin", remote], { cwd: root });
    bash(root, LABELLED);
    assert.equal(stored(root, LABELLED)?.tier, "B");
    stopOnce(root, "stop-1");
    const reply = parse(runHook("user-prompt-submit", root, { session_id: "owner", prompt_id: "u-1", prompt: "lit approve" }));
    assert.match((reply?.systemMessage ?? "").split("\n")[0], /ran 1 of 1 listed \[B\] steps?/u, reply?.systemMessage);
    assert.equal((readWork(root).pending_boundaries ?? []).filter(({ kind }) => kind === "command").length, 0);
  }));

  // Backlog 9.162: a `cd` part before the label means the label is not neutral; the chain parks as it did before 9.158.
  it("a label after a `cd` part parks as it did before; the same chain without the `cd` stays [B]", withProject(OPEN_ROWS, (root) => {
    init(root);
    const withCd = [
      "cd x && git status; echo \"a:$?\" && git ls-remote origin",
      "cd x && git status && git ls-remote origin; echo \"a:$?\"",
      "git status && cd x && git ls-remote origin; echo \"a:$?\"",
    ];
    const without = ["git status; echo \"a:$?\" && git ls-remote origin", "git status && git ls-remote origin; echo \"a:$?\""];
    const asBefore = withCd.filter((command) => {
      const reply = bash(root, command);
      const step = stored(root, command);
      return decisionOf(reply) !== "deny" || (step?.tier === "B" && !step.hold_reason);
    });
    assert.deepEqual(asBefore, [], "no label after a cd parks as [B]");
    const lost = without.filter((command) => {
      bash(root, command);
      return stored(root, command)?.tier !== "B";
    });
    assert.deepEqual(lost, []);
  }));

  it("the park reply of any command tells the model to run the row's own command", withProject(OPEN_ROWS, (root) => {
    init(root);
    assert.match(reasonOf(bash(root, "git push origin main")), /Run the row's own command as it stands; do not wrap it in extra check chains\./u);
  }));
});
