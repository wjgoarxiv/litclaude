// Guard friction (2026-12-13): calls a real session saw parked although each was a read or an in-grant step.
// (a) a `;` chain of reads, a `cd` after a `;`, and an `until|while <read>; do sleep N; done` wait loop run as reads;
// (b) a project's own `npm run <script>` / `npm test` (also `npm --prefix <dir> ...`) run under the execute or test grant;
// (c) `lit clear` (`lit 비우기`) empties the parked list with no grant and no refusal; `lit deny` keeps its meaning;
// (d) a full list refuses only calls that would need parking: a covered read or in-grant step still runs.
// (e) row 29: allow-listed `NAME=value` prefixes, the run temp folder's read/execute/test grants, `rm -f` of a missing
// file and `rm -r` strictly inside the run temp folder, and the owner's calls from a cwd with no lifecycle are judged.
import assert from "node:assert/strict";
import { execFileSync, spawnSync } from "node:child_process";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, realpathSync, rmSync, symlinkSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { describe, it } from "node:test";
import { fileURLToPath } from "node:url";
import { parseStartWorkInvocation } from "../plugins/litclaude/lib/start-work-lifecycle.mjs";

const repoRoot = fileURLToPath(new URL("..", import.meta.url));
const binPath = join(repoRoot, "bin", "litclaude-ai.js");
const hookPath = join(repoRoot, "plugins", "litclaude", "bin", "litclaude-hook.js");

// These tests describe the parking (`ask`) guard, so every child gets a private lit home with `autonomy: ask`.
const askHome = mkdtempSync(join(tmpdir(), "litclaude-friction-home-"));
writeFileSync(join(askHome, "config.json"), JSON.stringify({ autonomy: "ask" }));
process.env.LITCLAUDE_HOME = askHome;
process.on("exit", () => rmSync(askHome, { recursive: true, force: true }));

const project = () => {
  const root = join(realpathSync(mkdtempSync(join(tmpdir(), "litclaude-friction-"))), "project");
  for (const dir of ["plans", "logs", "sub/foo-1", "packages/x", "test"]) mkdirSync(join(root, dir), { recursive: true });
  const scripts = { test: "node ok.mjs", "test:foo": "node ok.mjs", foo: "node ok.mjs", lint: "node ok.mjs", release: "node ok.mjs", "publish:npm": "node ok.mjs" };
  writeFileSync(join(root, "package.json"), JSON.stringify({ name: "p", private: true, scripts }));
  writeFileSync(join(root, "packages", "x", "package.json"), JSON.stringify({ name: "x", private: true, scripts }));
  writeFileSync(join(root, "ok.mjs"), "process.exit(0);\n");
  writeFileSync(join(root, "a.txt"), "a\n");
  writeFileSync(join(root, ".env"), "TOKEN=x\n");
  writeFileSync(join(root, "test", "a.test.mjs"), "\n");
  writeFileSync(join(root, "logs", "file.log"), "done x\n");
  writeFileSync(join(root, "plans", "p.md"), "# P\n\n## TODOs\n\n- [x] 1. First\n- [ ] 2. Second\n  BLOCKED: needs a parked step\n\n## Done when\n\ncheck: `node ok.mjs`\n");
  const outside = join(dirname(root), "outside");
  mkdirSync(outside, { recursive: true });
  writeFileSync(join(outside, "package.json"), JSON.stringify({ name: "o", private: true, scripts }));
  execFileSync("git", ["init", "-q", "-b", "run-branch"], { cwd: root });
  execFileSync("git", ["-c", "user.email=t@t", "-c", "user.name=t", "commit", "-q", "--allow-empty", "-m", "base"], { cwd: root });
  const home = join(dirname(root), "home");
  mkdirSync(home, { recursive: true });
  const init = spawnSync(process.execPath, [binPath, "start-work",
    "init", "--plan", "plans/p.md", "--work-id", "work-1", "--session-id", "owner",
    ...[`read:${root}`, `write:${root}`, `execute:${root}`, `test:${root}`].flatMap((grant) => ["--grant", grant]),
    "--idempotency-key", "init-1", "--root", root, "--json"], { cwd: root, encoding: "utf8" });
  assert.equal(init.status, 0, init.stderr);
  return root;
};
const runHook = (root, event, input) => {
  const home = join(dirname(root), "home");
  const result = spawnSync(process.execPath, [hookPath, event], {
    cwd: root, encoding: "utf8",
    input: JSON.stringify({ cwd: root, hook_event_name: event, session_id: "owner", ...input }),
    env: Object.fromEntries(Object.entries({ ...process.env, HOME: home, CLAUDE_CONFIG_DIR: join(home, ".claude") }).filter(([key]) => key !== "CLAUDE_PROJECT_DIR")),
  });
  assert.equal(result.status, 0, result.stderr);
  return result.stdout.trim() ? JSON.parse(result.stdout) : null;
};
const bash = (root, command) => runHook(root, "pre-tool-use", { prompt_id: "p", tool_use_id: "t", tool_name: "Bash", tool_input: { command } });
const decision = (root, command) => bash(root, command)?.hookSpecificOutput?.permissionDecision ?? "allow";
const reasonOf = (output) => `${output?.hookSpecificOutput?.permissionDecisionReason ?? ""}${output?.reason ?? ""}`;
const ask = (root, prompt, promptId) => {
  const output = runHook(root, "user-prompt-submit", { prompt_id: promptId, prompt });
  return { message: output?.systemMessage ?? "", context: output?.hookSpecificOutput?.additionalContext ?? "" };
};
const stopText = (root, promptId) => runHook(root, "stop", { prompt_id: promptId, stop_hook_active: false })?.systemMessage ?? "";
const stateOf = (root) => JSON.parse(readFileSync(join(root, ".litclaude", "boulder.json"), "utf8")).works["work-1"];
const commands = (root) => (stateOf(root).pending_boundaries ?? []).filter(({ kind }) => kind === "command");
const withProject = (body) => () => {
  const root = project();
  try { body(root); } finally { rmSync(dirname(root), { recursive: true, force: true }); }
};

describe("(a) read-only `;` chains and wait loops run as reads", () => {
  it("runs reads joined by `;`, a `cd` after a `;`, and until/while loops over reads and sleep", withProject((root) => {
    const allowed = [
      "find . -type f -mmin -5 | head; echo ---; ls",
      `until grep -qE "done x|# exit" ${root}/logs/file.log; do sleep 30; done`,
      "until grep -q done logs/file.log; do sleep 5; done",
      "until test -f logs/file.log; do sleep 5; done",
      "while test -f logs/lock; do sleep 2; done",
      `date -u +%H:%M; cd ${root}/sub && ls -d foo-* 2>/dev/null`,
      "cd sub && ls -d foo-*",
      `git -C ${root}/sub log --oneline -3`,
      `sed -n '1,20p' ${root}/a.txt`,
    ];
    const wrong = allowed.filter((command) => decision(root, command) !== "allow");
    assert.deepEqual(wrong, [], "each of these must run");
  }));

  it("keeps writes, programs, unknown expansions, secrets and outside paths in a loop or chain from running", withProject((root) => {
    const refused = [
      "until rm -rf x; do sleep 1; done",
      "until grep -q x $(cat a.txt); do sleep 1; done",
      "until grep -q x `cat a.txt`; do sleep 1; done",
      "while true; do touch b.txt; done",
      "until grep -q x a.txt; do sleep 1 > out.txt; done",
      "until node ok.mjs; do sleep 1; done",
      "until grep -q x /etc/hosts; do sleep 1; done",
      "until grep -q x .env; do sleep 1; done",
      "while test -f a.txt; do for f in a.txt; do rm $f; done; done",
      "cd nowhere && ls; cat a.txt",
      "true || cd sub && ls -d foo-*",
      "ls | cd sub && ls -d foo-*",
      "npm run foo; rm -rf .git",
      "cd sub; rm -rf x",
    ];
    const wrong = refused.filter((command) => decision(root, command) === "allow");
    assert.deepEqual(wrong, [], "none of these may run");
  }));
});

describe("(b) the project's own npm scripts run under the execute and test grants", () => {
  it("runs a declared script, `npm test` with arguments, and the same through `--prefix` inside the project", withProject((root) => {
    const allowed = [
      "npm run test:foo",
      "npm run foo",
      "npm run-script foo",
      "npm run test:foo -- --grep x",
      "npm test -- --watch=false",
      "npm run foo -- test/a.test.mjs",
      "npm --prefix packages/x test",
      "npm --prefix packages/x run foo",
      "npm --prefix packages/x run lint",
    ];
    const wrong = allowed.filter((command) => decision(root, command) !== "allow");
    assert.deepEqual(wrong, [], "each of these must run");
  }));

  it("keeps undeclared and release-shaped scripts, installs, exec, link, publish, version and outside folders from running", withProject((root) => {
    const refused = [
      "npm run missing",
      "npm run release",
      "npm run publish:npm",
      "npm --prefix packages/x run release",
      "npm install",
      "npm ci",
      "npm exec foo",
      "npm link",
      "npm publish",
      "npm version patch",
      "npm --prefix ../outside run foo",
      "npm --prefix ../outside test",
      "npm run foo -- /etc/hosts",
      "npm run foo -- $(cat a.txt)",
    ];
    const wrong = refused.filter((command) => decision(root, command) === "allow");
    assert.deepEqual(wrong, [], "none of these may run");
  }));
});

describe("(b2) a script whose body reaches a release or remote step still parks as X", () => {
  const scripts = {
    ship: "npm publish",
    rel: "git push origin main",
    build: "node ok.mjs && npm run rel",
    test: "node --test",
    pretest: "npm version patch",
    deep: "npm run d1", d1: "npm run d2", d2: "npm run d3", d3: "npm run d4", d4: "node ok.mjs",
    ghost: "npm run nowhere",
    all: "npm-run-all lint rel",
    lint: "node ok.mjs",
    tagit: "git tag v1",
    dist: "npm dist-tag add p@1 latest",
    cs: "changeset publish",
    ghr: "gh release create v1",
    wild: "npm-run-all 'lint:*'",
    check: "node ok.mjs",
    postcheck: "git push",
    other: "npm --prefix ../outside run lint",
  };
  const parkedTier = (root, command) => commands(root).find((boundary) => boundary.command === command)?.tier;

  it("parks publish, bump, dist-tag, tag, push, gh release and changeset bodies, their pre/post hooks and the scripts that reach them", withProject((root) => {
    writeFileSync(join(root, "package.json"), JSON.stringify({ name: "p", private: true, scripts }));
    writeFileSync(join(root, "packages", "x", "package.json"), JSON.stringify({ name: "x", private: true, scripts }));
    const parkedX = [
      "npm run ship", "npm run build", "npm test", "npm run deep", "npm run ghost", "npm run all", "npm run tagit",
      "npm run dist", "npm run cs", "npm run ghr", "npm run wild", "npm run check", "npm run other",
      "npm --prefix packages/x run ship", "npm --prefix packages/x test",
    ];
    const ran = parkedX.filter((command) => decision(root, command) === "allow");
    assert.deepEqual(ran, [], "none of these may run");
    const notX = parkedX.filter((command) => parkedTier(root, command) !== "X");
    assert.deepEqual(notX, [], "each is parked as X");
  }));

  it("still runs a plain test and scripts whose references resolve to plain steps", withProject((root) => {
    writeFileSync(join(root, "package.json"), JSON.stringify({ name: "p", private: true, scripts: {
      test: "node --test", lint: "node ok.mjs", both: "npm run lint && node ok.mjs", chain: "npm run c1", c1: "npm run c2", c2: "node ok.mjs", pair: "npm-run-all lint c2",
    } }));
    const allowed = ["npm test", "npm run both", "npm run chain", "npm run pair"];
    const wrong = allowed.filter((command) => decision(root, command) !== "allow");
    assert.deepEqual(wrong, [], "each of these must run");
  }));

  it("reads version, dist-tag and publish only as the package manager's subcommand", withProject((root) => {
    writeFileSync(join(root, "package.json"), JSON.stringify({ name: "p", private: true, scripts: {
      v1: "npm --version", v2: "npm -v && node ok.mjs", v3: "npm run check:version", "check:version": "node ok.mjs",
      v4: "node tools/check-version-lockstep.mjs", v5: "npm run version:check", "version:check": "node ok.mjs", v6: "pnpm --version",
      bump: "npm version patch", rpub: "pnpm -r publish", ypub: "yarn npm publish", tagd: "npm dist-tag add p@1 latest", qpub: "npm --silent publish",
      rgpub: "npm --registry https://r.example publish", foopub: "npm --foo bar publish",
    } }));
    const allowed = ["npm run v1", "npm run v2", "npm run v3", "npm run v4", "npm run v5", "npm run v6"];
    const wrong = allowed.filter((command) => decision(root, command) !== "allow");
    assert.deepEqual(wrong, [], "each of these must run");
    const parkedX = ["npm run bump", "npm run rpub", "npm run ypub", "npm run tagd", "npm run qpub", "npm run rgpub", "npm run foopub"];
    assert.deepEqual(parkedX.filter((command) => decision(root, command) === "allow"), [], "none of these may run");
    assert.deepEqual(parkedX.filter((command) => parkedTier(root, command) !== "X"), [], "each is parked as X");
  }));
});

describe("(c) `lit clear` empties the parked list without a grant or a refusal", () => {
  it("parses only as the whole prompt, in English and Korean", () => {
    assert.deepEqual(parseStartWorkInvocation("lit clear"), { kind: "clear" });
    assert.deepEqual(parseStartWorkInvocation("  lit 비우기 "), { kind: "clear" });
    assert.equal(parseStartWorkInvocation("lit clear the list"), null);
    assert.deepEqual(parseStartWorkInvocation("lit deny"), { kind: "deny" });
  });

  it("drops every parked step; nothing runs and the same command can be parked again", withProject((root) => {
    bash(root, "git tag v1");
    bash(root, "touch b.txt && node ok.mjs");
    bash(root, "cat $V0/a");
    assert.equal(commands(root).length, 3);
    const { message, context } = ask(root, "lit clear", "u-1");
    assert.equal(commands(root).length, 0, "the list is empty");
    assert.match(message, /cleared 3 parked steps with `lit clear`/u);
    assert.match(context, /lit clear/u);
    assert.deepEqual(stateOf(root).authority.denied_commands ?? [], [], "nothing is refused for later");
    assert.equal(execFileSync("git", ["tag"], { cwd: root, encoding: "utf8" }).trim(), "", "nothing ran");
    const again = reasonOf(bash(root, "git tag v1"));
    assert.doesNotMatch(again, /the user denied/u);
    assert.equal(commands(root).length, 1, "parked again");
  }));

  it("says so when nothing is parked", withProject((root) => {
    const { message } = ask(root, "lit clear", "u-1");
    assert.match(message, /nothing was parked/u);
  }));

  it("`lit deny` still refuses the dropped command for this work", withProject((root) => {
    bash(root, "git tag v1");
    ask(root, "lit deny", "u-1");
    assert.match(reasonOf(bash(root, "git tag v1")), /the user denied/u);
  }));

  it("the full-list refusal and the wrap-up name `lit clear` beside `lit approve` and `lit deny`", withProject((root) => {
    for (let index = 1; index <= 16; index += 1) bash(root, `git tag t${index}`);
    const refused = reasonOf(bash(root, "git tag t17"));
    assert.match(refused, /`lit clear` empties the list/u);
    const text = stopText(root, "stop-1");
    const lines = text.split("\n");
    assert.ok(lines.some((line) => line.startsWith("  `lit clear`")), text);
    assert.ok(lines.some((line) => line.startsWith("  `lit deny`")), text);
  }));
});

describe("(d) a full list refuses only calls that would need parking", () => {
  it("with the [B], [X] and held lists full, covered reads and in-grant steps still run", withProject((root) => {
    for (let index = 0; index < 32; index += 1) bash(root, `touch t${index}.txt && node ok.mjs`);
    for (let index = 1; index <= 16; index += 1) bash(root, `git tag t${index}`);
    for (let index = 0; index < 32; index += 1) bash(root, `cat $V${index}/a`);
    assert.match(reasonOf(bash(root, "touch t32.txt && node ok.mjs")), /32 commands already wait for the user's OK/u);
    assert.match(reasonOf(bash(root, "git tag t17")), /16 irreversible commands already wait/u);
    const allowed = [
      "cat a.txt",
      "ls",
      "git status",
      "node ok.mjs",
      "npm test",
      "npm run foo",
      "until test -f a.txt; do sleep 1; done",
      "find . -type f -mmin -5 | head; echo ---; ls",
    ];
    const wrong = allowed.filter((command) => decision(root, command) !== "allow");
    assert.deepEqual(wrong, [], "each of these must run");
  }));
});

describe("(e) row 29: ordinary dev commands run, the dangerous neighbours stay held", () => {
  // A run started the way a user starts one (a typed `/litclaude:start-work`), so its grants include the run temp folder.
  const typedRun = (body) => () => {
    const base = realpathSync(mkdtempSync(join(tmpdir(), "litclaude-row29-")));
    const root = join(base, "app");
    const home = join(base, "home");
    for (const dir of ["plans", "tests", "src", join("..", "home", ".claude")]) mkdirSync(join(root, dir), { recursive: true });
    writeFileSync(join(root, "shelf.py"), "print('ok')\n");
    writeFileSync(join(root, "ok.mjs"), "process.exit(0);\n");
    writeFileSync(join(root, "src", "a.mjs"), "export const a = 1;\n");
    writeFileSync(join(root, "tests", "test_shelf.py"), "def test_ok():\n    assert True\n");
    writeFileSync(join(root, "package.json"), JSON.stringify({ name: "p", private: true, scripts: { test: "node ok.mjs" } }));
    writeFileSync(join(root, "plans", "task.md"), "# Task\n\n## TODOs\n\n- [ ] 1. Add migrate command\n\n## Done when\n\ncheck: `node ok.mjs`\n");
    execFileSync("git", ["init", "-q", "-b", "main"], { cwd: root });
    execFileSync("git", ["-c", "user.email=t@t", "-c", "user.name=t", "commit", "-q", "--allow-empty", "-m", "base"], { cwd: root });
    const env = (extra = {}) => ({ ...Object.fromEntries(Object.entries({ ...process.env, HOME: home, CLAUDE_CONFIG_DIR: join(home, ".claude") }).filter(([key]) => key !== "CLAUDE_PROJECT_DIR")), ...extra });
    const hook = (event, input, { cwd = root, extra = {} } = {}) => {
      const result = spawnSync(process.execPath, [hookPath, event], {
        cwd: root, encoding: "utf8", env: env(extra),
        input: JSON.stringify({ cwd, hook_event_name: event, session_id: "owner", transcript_path: join(home, ".claude", "projects", "x", "owner.jsonl"), ...input }),
      });
      assert.equal(result.status, 0, result.stderr);
      return result.stdout.trim() ? JSON.parse(result.stdout) : null;
    };
    hook("user-prompt-submit", { prompt_id: "p1", prompt: "/litclaude:start-work plans/task.md" });
    const state = JSON.parse(readFileSync(join(root, ".litclaude", "boulder.json"), "utf8"));
    const scratch = join(realpathSync(tmpdir()), `litclaude-${state.active_work_id}`);
    let counter = 0;
    const run = {
      root, scratch, tmp: realpathSync(tmpdir()),
      decide: (command, { cwd = root, projectDir = false } = {}) => {
        counter += 1;
        const output = hook("pre-tool-use", { prompt_id: "p1", tool_use_id: `t-${counter}`, tool_name: "Bash", tool_input: { command } }, { cwd, extra: projectDir ? { CLAUDE_PROJECT_DIR: root } : {} });
        return { decision: output?.hookSpecificOutput?.permissionDecision ?? "allow", reason: `${output?.hookSpecificOutput?.permissionDecisionReason ?? ""}` };
      },
      parked: () => (JSON.parse(readFileSync(join(root, ".litclaude", "boulder.json"), "utf8")).works[state.active_work_id].pending_boundaries ?? []).filter(({ kind }) => kind === "command"),
    };
    try {
      mkdirSync(scratch, { recursive: true });
      body(run);
    } finally {
      rmSync(base, { recursive: true, force: true });
      rmSync(scratch, { recursive: true, force: true });
    }
  };
  const wrongly = (run, commands, want, options) => commands.filter((command) => (run.decide(command, options).decision === "allow") !== want);

  it("R1: strips allow-listed plain `NAME=value` prefixes and judges the rest as before", typedRun((run) => {
    const { root, scratch } = run;
    writeFileSync(join(scratch, "t.db"), "x");
    const allowed = [
      `SHELF_DB=${scratch}/t.db python3 ${root}/shelf.py migrate up`,
      "SHELF_DB=./data/t.db python3 shelf.py migrate up",
      "CI=1 node ok.mjs",
      "NODE_ENV=test FORCE_COLOR=0 NO_COLOR=1 node ok.mjs",
      "TERM=dumb COLUMNS=120 LINES=40 TZ=UTC LANG=C LANGUAGE=en LC_ALL=C python3 shelf.py",
      "DEBUG=app:server node ok.mjs",
      "APP_MODE=dev python3 shelf.py && CI=1 python3 -m pytest -q tests/test_shelf.py",
      "CI=1 npm test",
    ];
    assert.deepEqual(wrongly(run, allowed, true), [], "each of these must run");
  }));

  it("R1: keeps deny-family names, `DEBUG=*`, expanded or outside-path values and opaque runners from running", typedRun((run) => {
    const refused = [
      "LD_PRELOAD=./x.so python3 shelf.py",
      "DYLD_INSERT_LIBRARIES=./x.dylib python3 shelf.py",
      "PATH=. python3 shelf.py",
      "HOME=. python3 shelf.py",
      "NODE_OPTIONS=--require=./x.js node ok.mjs",
      "npm_config_script_shell=./x.sh npm test",
      "BASH_ENV=./x.sh python3 shelf.py",
      "GIT_CONFIG_GLOBAL=./x git status",
      "GIT_DIR=./x git status",
      "PYTHONSTARTUP=./x.py python3 shelf.py",
      "PYTEST_ADDOPTS=-x python3 -m pytest -q tests/test_shelf.py",
      "CLAUDE_CONFIG_DIR=. node ok.mjs",
      "LITCLAUDE_DEBUG=1 node ok.mjs",
      "XDG_CONFIG_HOME=. node ok.mjs",
      "TMPDIR=. node ok.mjs",
      "HTTPS_PROXY=http://x node ok.mjs",
      "DEBUG=* node ok.mjs",
      "APP_DIR=$PWD node ok.mjs",
      "APP_DIR=`pwd` node ok.mjs",
      "APP_DIR=~/x node ok.mjs",
      "APP_DIR='a b' node ok.mjs",
      "SHELF_DB=/etc/t.db python3 shelf.py",
      "SHELF_DB=../t.db python3 shelf.py",
      "CI=1 env node ok.mjs",
      "CI=1 sh -c 'node ok.mjs'",
      "CI=1 eval node ok.mjs",
      "CI=1 sudo node ok.mjs",
      "CI=1 exec node ok.mjs",
      "CI=1 xargs node ok.mjs",
      "CI=1 git push origin main",
      "A=1 cd .. && touch x",
      "A=1 cd src && touch x",
    ];
    assert.deepEqual(wrongly(run, refused, false), [], "none of these may run");
    const held = run.parked().find((boundary) => boundary.command === "A=1 cd src && touch x");
    assert.ok(held?.hold_reason, "an assignment in front of `cd` stays held");
  }));

  it("R1: a secret-shaped value is refused and never stored", typedRun((run) => {
    const secret = `API_TOKEN=ghp_${"a1".repeat(15)} node ok.mjs`;
    const { decision, reason } = run.decide(secret);
    assert.equal(decision, "deny");
    assert.doesNotMatch(reason, /ghp_/u);
    assert.deepEqual(run.parked().filter((boundary) => boundary.command.includes("ghp_")), [], "not stored");
  }));

  it("R2: the run temp folder is readable, runnable and testable, and a covered `cd` into it counts", typedRun((run) => {
    const { root, scratch } = run;
    writeFileSync(join(scratch, "t.db"), "x");
    const allowed = [
      `python3 shelf.py migrate up --db ${scratch}/t.db`,
      `python3 shelf.py migrate up --db=${scratch}/t.db`,
      `cat ${scratch}/t.db`,
      `cd ${scratch} && python3 -m pytest -q ${root}/tests/test_shelf.py`,
      `cd ${scratch} && ls`,
      "python3 -m pytest -q tests/test_shelf.py",
    ];
    assert.deepEqual(wrongly(run, allowed, true), [], "each of these must run");
    assert.deepEqual(wrongly(run, [`python3 -m pytest -q ${root}/tests/test_shelf.py`], true, { cwd: scratch, projectDir: true }), [], "pytest from the run temp folder");
  }));

  it("R2: pytest outside the grants, an outside `--rootdir=` and a `cd` outside the grants stay parked", typedRun((run) => {
    const { root } = run;
    const refused = [
      "python3 -m pytest /etc",
      "pytest -q /etc",
      "python3 -m pytest -q --rootdir=/etc tests/test_shelf.py",
      `python3 -m pytest -q --rootdir=/etc ${root}/tests/test_shelf.py`,
      `cd .. && python3 -m pytest -q ${root}/tests/test_shelf.py`,
      "cd .. && touch x",
    ];
    assert.deepEqual(wrongly(run, refused, false), [], "none of these may run");
  }));

  it("R3: `rm -f` of a missing file in the write grant and `rm -r` strictly inside the run temp folder run", typedRun((run) => {
    const { root, scratch } = run;
    mkdirSync(join(scratch, "sub", "deep"), { recursive: true });
    writeFileSync(join(scratch, "sub", "deep", "f.txt"), "x");
    mkdirSync(join(scratch, "sub2"), { recursive: true });
    const allowed = [
      `rm -f ${scratch}/missing.db`,
      `rm -f ${root}/tests/test_shelf.py.bak`,
      "rm -f tests/missing.bak",
      `rm -f ${scratch}/missing.db && python3 ${root}/shelf.py migrate up`,
      `rm -rf ${scratch}/x`,
      `rm -rf ${scratch}/sub`,
      `rm -r ${scratch}/sub2`,
      // Row 31: a glob on the last name, a cache sweep, and a delete in a `;` list with no `cd`.
      `rm -rf ${scratch}/*`,
      `rm -rf ${scratch}/smoke-* ${scratch}/missing.py`,
      `find ${root} -name __pycache__ -type d -not -path "*/.git/*" -exec rm -rf {} +`,
      `find ${root} -name __pycache__ -type d -prune -exec rm -rf {} + ; git status --short`,
      `rm -rf ${scratch}/x; ls -A ${scratch}`,
    ];
    assert.deepEqual(wrongly(run, allowed, true), [], "each of these must run");
  }));

  it("R3: the folder itself, links, dot globs, loops, project folders and missing parents stay refused", typedRun((run) => {
    const { root, scratch, tmp } = run;
    mkdirSync(join(scratch, "real"), { recursive: true });
    symlinkSync(join(root, "src"), join(scratch, "link"));
    symlinkSync(join(root, "src"), join(scratch, "linkdir"));
    const outside = realpathSync(mkdtempSync(join(tmp, "litclaude-row29-outside-")));
    try {
      const refused = [
        `rm -rf ${scratch}`,
        `rm -rf ${scratch}/`,
        `rm -rf ${scratch}/.`,
        `rm -rf ${scratch}/link`,
        `rm -rf ${scratch}/link/`,
        `rm -f ${scratch}/linkdir/missing.txt`,
        `rm -rf ${scratch}/.*`,
        `rm -rf ${root}/.*`,
        `rm -rf ${scratch}/*/x`,
        `for d in real; do rm -rf ${scratch}/$d; done`,
        `rm -rf ${outside}`,
        `rm -rf ${tmp}`,
        `rm -rf ${root}`,
        "rm -rf .",
        "rm -rf .git",
        "rm -rf .litclaude",
        "rm -rf src",
        "rm -r src",
        "rm src/*.mjs",
        "ls; rm -rf src",
        "cd src; rm -rf x",
        `find ${root} -not -name __pycache__ -exec rm -rf {} +`,
        `find ${root} -name __pycache__ -o -name src -exec rm -rf {} +`,
        `find ${root} -name src -exec rm -rf {} +`,
        `find ${outside} -name __pycache__ -exec rm -rf {} +`,
        "find src -exec rm {} +",
        "rm -f /etc/missing.x",
        "rm -f nodir/missing.x",
        `rm ${scratch}/missing.db`,
      ];
      assert.deepEqual(wrongly(run, refused, false), [], "none of these may run");
      assert.ok(existsSync(join(root, "src", "a.mjs")) && existsSync(join(scratch, "real")) && existsSync(outside), "nothing ran");
    } finally {
      rmSync(outside, { recursive: true, force: true });
    }
  }));

  it("the hole: the owner's call from a cwd with no lifecycle (the system temp folder) is judged", typedRun((run) => {
    const { root, tmp } = run;
    assert.deepEqual(wrongly(run, [`python3 -m pytest -q ${root}/tests/test_shelf.py`], true, { cwd: tmp, projectDir: true }), [], "an in-grant pytest runs");
    const refused = ["python3 -m pytest -q /etc", "touch litclaude-row29-x.txt", "python3 -m pytest -q"];
    assert.deepEqual(wrongly(run, refused, false, { cwd: tmp, projectDir: true }), [], "judged, not let through");
  }));

  // Row 31 (2026-12-14): the forms a long run still lost turns to. Each allowed line is one a bench trial sent.
  const benchTree = (root) => {
    for (const dir of ["inventory", "reporter", "docs", "data", "tests/__pycache__", ".pytest_cache"]) mkdirSync(join(root, dir), { recursive: true });
    writeFileSync(join(root, "inventory", "__init__.py"), "");
    writeFileSync(join(root, "inventory", "__main__.py"), "print('ok')\n");
    writeFileSync(join(root, "reporter", "__init__.py"), "");
    writeFileSync(join(root, "reporter", "__main__.py"), "print('ok')\n");
    writeFileSync(join(root, "docs", "spec-a.md"), "## A\n");
    writeFileSync(join(root, "docs", "spec-b.md"), "## B\n");
    writeFileSync(join(root, "data", "sample.csv"), "a,b\n");
    writeFileSync(join(root, "tests", "__pycache__", "x.pyc"), "");
  };

  it("R4: the run's own program, its env and an inline script run inside the grants", typedRun((run) => {
    const { root, scratch } = run;
    benchTree(root);
    const allowed = [
      'python3 -m inventory warehouse add main "  Main hall "',
      'python3 -m inventory warehouse add main "  Main \\t hall " && python3 -m inventory warehouse show MAIN',
      `env INVENTORY_DB=${scratch}/s1.json python3 -m inventory warehouse add main Main`,
      `env INVENTORY_DB=${scratch}/s1.json INVENTORY_TODAY=2026-03-10 python3 -m inventory warehouse add main Main`,
      `PYTHONPATH=${root} python3 -m reporter info data/sample.csv`,
      "python3 -m reporter show data/sample.csv --sort=-qty --thousands --format text",
      `export SHELF_DB=${scratch}/qa.db && python3 shelf.py migrate up`,
      `cd ${root} && SHELF_DB=${scratch}/s.db python3 shelf.py migrate up; echo "exit=$?"; SHELF_DB=${scratch}/s.db python3 shelf.py migrate up`,
      `export SHELF_DB=${scratch}/qa.db; rm -f "$SHELF_DB"; python3 ${root}/shelf.py migrate up; echo "exit $?"`,
      'python3 shelf.py --now 2026-03-02T10:00Z add demo --cron "*/5 * * * *" --cmd "true" --desc "smoke"',
      "python3 - <<'EOF'\nimport re\np = 'tests/test_shelf.py'\nprint(open(p).read())\nEOF",
      "python3 -c \"import sys; print(sys.version)\"",
      "node -e \"console.log(1)\"",
      "python3 -m pyflakes shelf.py tests",
      "python3 -m py_compile shelf.py",
    ];
    assert.deepEqual(wrongly(run, allowed, true), [], "each of these must run");
  }));

  it("R4: other modules, loader names, outside values and expanded heredocs stay held", typedRun((run) => {
    const { root } = run;
    benchTree(root);
    const refused = [
      "python3 -m pip install requests",
      "python3 -m http.server 8000",
      "python3 -m venv /tmp/venv",
      "python3 -m notamodule run",
      "PYTHONPATH=/etc python3 shelf.py",
      "PYTHONHOME=. python3 shelf.py",
      "env LD_PRELOAD=./x.so python3 shelf.py",
      "env -i python3 shelf.py",
      "env python3 shelf.py",
      "export PATH=. && python3 shelf.py",
      "export SHELF_DB=/etc/x.db && python3 shelf.py",
      "python3 - <<EOF\n$(cat a.txt)\nEOF",
      "python3 -c \"import os; os.system('git push origin main')\"",
      "python3 shelf.py --db /etc/t.db",
    ];
    assert.deepEqual(wrongly(run, refused, false), [], "none of these may run");
  }));

  it("R5: read loops after a `cd`, `$?` labels, quoted backslashes, `=====` lines and xargs over listed files run", typedRun((run) => {
    const { root } = run;
    benchTree(root);
    const allowed = [
      `cd ${root}/docs && for f in spec-a.md spec-b.md; do echo "=====$f"; cat $f; done`,
      "for f in docs/*.md; do echo \"=== $f\"; cat \"$f\"; done",
      'grep -c "^- \\[x\\]" plans/task.md; grep -c "^- \\[ \\]" plans/task.md',
      `grep -c "^- \\[ \\]" plans/task.md; cd ${root} && python3 -m pytest -q tests 2>&1 | tail -2`,
      "cat docs/spec-a.md; echo ======; cat docs/spec-b.md",
      "awk '/^## /{p=0} /^## A/{p=1} p' docs/spec-a.md",
      "find docs tests -type f | xargs wc -l",
      "grep -ln \"import\" tests/*.py | xargs grep -h \"^import \" | sort | uniq -c",
      "cd docs && ls; cat spec-a.md",
    ];
    assert.deepEqual(wrongly(run, allowed, true), [], "each of these must run");
  }));

  it("R5: xargs from an unknown source, destructive xargs and a `cd` that can fail stay held", typedRun((run) => {
    const { root } = run;
    benchTree(root);
    const refused = [
      "echo /etc/hosts | xargs cat",
      "find docs -type f | xargs rm",
      "find docs -type f | xargs sh -c 'cat'",
      "cd nowhere; cat spec-a.md",
      "true || cd docs && ls",
      "ls | cd docs && ls",
    ];
    assert.deepEqual(wrongly(run, refused, false), [], "none of these may run");
  }));

  it("R6: in-place edits, appends and cache cleanup inside the write grant run", typedRun((run) => {
    const { root } = run;
    benchTree(root);
    const allowed = [
      "sed -i 's/assert True/assert 1/' tests/test_shelf.py",
      "sed -i '' 's|a/b|c|g; s/x/y/' tests/test_shelf.py",
      `sed -i -e 's/^- \\[ \\] 1\\. /- [x] 1. /' ${root}/plans/task.md`,
      `cat >> ${root}/tests/test_shelf.py <<'EOF'\n\ndef test_more():\n    assert True\nEOF`,
      "cat > tests/test_new.py <<'EOF'\nimport json\nEOF",
      `rm -rf ${root}/tests/__pycache__ ${root}/.pytest_cache`,
      "rm -r tests/__pycache__",
      `timeout 600 python3 -m pytest -q ${root}/tests/test_shelf.py 2>&1 | tail -40`,
      `PYTHONDONTWRITEBYTECODE=1 python3 -m pytest -q -p no:cacheprovider ${root}/tests`,
      "PYTHONUNBUFFERED=1 python3 -m pytest -q tests",
    ];
    assert.deepEqual(wrongly(run, allowed, true), [], "each of these must run");
  }));

  it("R6: sed with a write or exec flag, edits outside the grants or in protected folders and other recursive deletes stay held", typedRun((run) => {
    const { root } = run;
    benchTree(root);
    const refused = [
      "sed -i 's/a/b/w /tmp/x' tests/test_shelf.py",
      "sed -i 's/a/b/e' tests/test_shelf.py",
      "sed -i '1r /etc/hosts' tests/test_shelf.py",
      "sed -i 's/a/b/' /etc/hosts",
      "cat >> /etc/hosts <<'EOF'\nx\nEOF",
      `cat > ${root}/.git/config <<'EOF'\nx\nEOF`,
      `rm -rf ${root}/tests`,
      `rm -rf ${root}/.git`,
      `rm -rf ${root}/../x/__pycache__`,
      "for d in tests; do rm -rf $d/__pycache__; done",
      "timeout 5 git push origin main",
      "timeout 5 curl https://example.com",
      `timeout 5 cd ${root}`,
      "PYTHONSTARTUP=tests/test_shelf.py python3 -m pytest -q tests",
      "PYTHONHOME=/usr python3 -m pytest -q tests",
      "PYTHONDONTWRITEBYTECODE=1 git push origin main",
      "PYTHONUNBUFFERED=1 curl https://example.com",
    ];
    assert.deepEqual(wrongly(run, refused, false), [], "none of these may run");
  }));
});
