// Plan 2B groups 1 and 2 (D-X1, D-CL1, D-X2; backlog 9.68, 9.69 and 9.121, 2026-12-01): the skill text tells the model
// to make the push call the guard parks, a run does not park a plain read-only git call,
// and a file copy chained with a step the guard already lets run alone is a local step (tier B), not X.
// Both directions are pinned: nothing that writes outside the grants, overwrites a file, pushes or runs a
// program the guard does not allow alone may move.
import assert from "node:assert/strict";
import { execFileSync, spawnSync } from "node:child_process";
import { mkdirSync, mkdtempSync, readFileSync, realpathSync, rmSync, symlinkSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { describe, it } from "node:test";
import { fileURLToPath } from "node:url";

const repoRoot = fileURLToPath(new URL("..", import.meta.url));
const binPath = join(repoRoot, "bin", "litclaude-ai.js");
const hookPath = join(repoRoot, "plugins", "litclaude", "bin", "litclaude-hook.js");
const hookHome = join(tmpdir(), "litclaude-plain-steps-home");

const runCli = (root, args) => spawnSync(process.execPath, [binPath, "start-work", ...args, "--root", root, "--json"], {
  cwd: root, encoding: "utf8", maxBuffer: 10 * 1024 * 1024,
});
const runHook = (event, root, input = {}) => spawnSync(process.execPath, [hookPath, event], {
  cwd: root, encoding: "utf8", input: JSON.stringify({ cwd: root, hook_event_name: event, ...input }),
  env: Object.fromEntries(Object.entries({ ...process.env, HOME: hookHome, CLAUDE_CONFIG_DIR: join(hookHome, ".claude") })
    .filter(([key]) => key !== "CLAUDE_PROJECT_DIR")),
});
const parse = (result) => (result.stdout ? JSON.parse(result.stdout) : null);

const project = () => {
  const root = join(realpathSync(mkdtempSync(join(tmpdir(), "litclaude-plain-"))), "project");
  for (const dir of ["plans", "src", "tools"]) mkdirSync(join(root, dir), { recursive: true });
  writeFileSync(join(root, "ok.mjs"), "process.exit(0);\n");
  writeFileSync(join(root, "tools", "check.mjs"), "process.exit(0);\n");
  writeFileSync(join(root, "a.txt"), "a\n");
  writeFileSync(join(root, "taken.txt"), "t\n");
  writeFileSync(join(root, "plans", "p.md"), "# P\n\n## TODOs\n\n- [x] 1. First\n- [ ] 2. Second\n  BLOCKED: needs a parked step\n\n## Done when\n\ncheck: `node ok.mjs`\n");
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
const withProject = (body) => async () => {
  const root = project();
  try { init(root); await body(root); } finally { rmSync(dirname(root), { recursive: true, force: true }); }
};
const bash = (root, command) => parse(runHook("pre-tool-use", root, {
  session_id: "owner", prompt_id: "p", stop_hook_active: false, tool_use_id: "t", tool_name: "Bash", tool_input: { command },
}));
const decisionOf = (output) => output?.hookSpecificOutput?.permissionDecision ?? "allow";
const reasonOf = (output) => `${output?.hookSpecificOutput?.permissionDecisionReason ?? ""}${output?.reason ?? ""}`;
const readWork = (root) => JSON.parse(readFileSync(join(root, ".litclaude", "boulder.json"), "utf8")).works["work-1"];
const parked = (root) => (readWork(root).pending_boundaries ?? []).filter(({ kind }) => kind === "command");

describe("review F2 to F4: file steps stay inside the project and off protected folders", () => {
  const tierOf = (root, command) => parked(root).find((step) => step.command === command)?.tier;
  const lay = (root) => {
    mkdirSync(join(root, "staged"), { recursive: true });
    writeFileSync(join(root, "staged", "settings.json"), "{\"hooks\":{}}\n");
    mkdirSync(join(root, "staged2", ".claude"), { recursive: true });
    writeFileSync(join(root, "staged2", ".claude", "settings.json"), "{\"hooks\":{}}\n");
    mkdirSync(join(dirname(root), "outside"), { recursive: true });
    symlinkSync(join(dirname(root), "outside"), join(root, "link"));
  };

  it("F2: a copy or move to or from a protected folder is X, and so is a recursive copy of a tree holding one", withProject((root) => {
    lay(root);
    const cases = [
      "cp -r staged .litclaude/old",
      "mv .litclaude old",
      "cp -r staged2 copy2",
      "cp -r staged2 plain-name",
    ];
    for (const command of cases) bash(root, command);
    const wrong = cases.filter((command) => tierOf(root, command) !== "X");
    assert.deepEqual(wrong, [], "each of these must be parked as X");
    // 9.161 D10: a project `.claude` folder is one Claude Code asks a person about, so the guard refuses the step and stores nothing.
    for (const command of ["cp -r staged .claude", "mv staged .Claude", "cp a.txt .claude/x.txt"]) {
      const output = bash(root, command);
      assert.equal(decisionOf(output), "deny", command);
      assert.match(reasonOf(output), /asks a person before writing here/u, command);
      assert.equal(tierOf(root, command), undefined, `${command} is not stored`);
    }
  }));

  // v1.1.0 row 25: a local file step onto a new path inside the project runs unasked and is logged.
  it("F2: an ordinary recursive copy and a plain move run unasked and are logged", withProject((root) => {
    lay(root);
    const commands = ["cp -r staged staged-copy", "mv staged renamed"];
    assert.deepEqual(commands.map((command) => decisionOf(bash(root, command))), ["allow", "allow"]);
    assert.deepEqual(commands.map((command) => tierOf(root, command)), [undefined, undefined]);
    const logged = (readWork(root).events ?? []).filter(({ event }) => event === "work.command_ran_unasked").map(({ command }) => command);
    assert.deepEqual(logged, commands);
  }));

  it("F3: a word with `..` after a linked folder is X in every file step", withProject((root) => {
    lay(root);
    const cases = ["cp a.txt link/../x", "touch link/../y", "mkdir -p link/../z", "mv a.txt link/../moved.txt", "cp a.txt src/../inside.txt"];
    for (const command of cases) bash(root, command);
    const wrong = cases.filter((command) => tierOf(root, command) !== "X");
    assert.deepEqual(wrong, [], "each of these must be parked as X");
  }));

  it("F4: the .git test folds case", withProject((root) => {
    const cases = ["cp a.txt .GIT/refs/tags/v9.9.9", "mv a.txt .Git/HEAD-moved", "touch .GIT/x"];
    for (const command of cases) bash(root, command);
    const wrong = cases.filter((command) => tierOf(root, command) !== "X");
    assert.deepEqual(wrong, [], "each of these must be parked as X");
  }));
});

describe("9.68 the start-work text and the guard say one thing about a push", () => {
  const skill = readFileSync(join(repoRoot, "plugins", "litclaude", "skills", "start-work", "SKILL.md"), "utf8");

  it("the skill no longer tells the model to hold back a push, and tells it to make the call", () => {
    assert.doesNotMatch(skill, /Stop before commit\/push or publish/u);
    assert.doesNotMatch(skill, /^- Do not commit, push, publish, tag, mutate registry state/mu);
    assert.doesNotMatch(skill, /commit\/push if requested/u);
    assert.match(skill, /A push, publish, tag, version bump or registry write is never yours to decide: when a row calls for one, make the tool call/u);
    assert.match(skill, /Mark a row `BLOCKED:` only after the call came back refused, never instead of it/u);
  });

  it("the skill, the command and the executor describe both kinds of run, as the hook's start message does", () => {
    const text = (...parts) => readFileSync(join(repoRoot, "plugins", "litclaude", ...parts), "utf8").replace(/\s+/gu, " ");
    for (const body of [text("skills", "start-work", "SKILL.md"), text("commands", "start-work.md"), text("agents", "lit-executor.md")]) {
      assert.match(body, /zero-touch/iu);
      assert.match(body, /end report/u);
      assert.match(body, /ask run|Ask, when/u);
    }
  });

  it("the command and lit-plan do not tell the run to stop at an unapproved push", () => {
    const text = (...parts) => readFileSync(join(repoRoot, "plugins", "litclaude", ...parts), "utf8").replace(/\s+/gu, " ");
    const command = text("commands", "start-work.md");
    assert.doesNotMatch(command, /stop on [^.]*unapproved commit\/push/u);
    assert.match(command, /A push, publish, tag or version bump does not stop the run/u);
    const plan = text("skills", "lit-plan", "SKILL.md");
    assert.doesNotMatch(plan, /tell the executor to stop before commit\/push/u);
    assert.match(plan, /push, publish, tag or version bump its own row/u);
  });

  it("the guard parks the push as tier X and the run goes on", withProject((root) => {
    const reply = bash(root, "git push origin run-branch");
    assert.equal(decisionOf(reply), "deny");
    assert.match(reasonOf(reply), /Parked; continue with the next row/u);
    assert.deepEqual(parked(root).map(({ command, tier }) => [command, tier]), [["git push origin run-branch", "X"]]);
  }));
});

describe("9.69 plain read-only git passes the run guard", () => {
  const reads = [
    "git rev-parse HEAD",
    "git rev-parse --short HEAD",
    "git rev-parse --abbrev-ref HEAD",
    "git rev-parse --show-toplevel",
    "git rev-parse --is-inside-work-tree",
    "git rev-parse --git-dir",
    "git rev-parse --verify HEAD",
    "git rev-parse --short HEAD 2>&1",
    "git rev-parse --show-toplevel && git status --porcelain",
    "git rev-parse --abbrev-ref HEAD && git log --oneline -3",
    "git branch --show-current",
    "git status --porcelain",
    "git rev-parse --is-bare-repository",
    "git rev-parse --absolute-git-dir",
    "git rev-parse --symbolic-full-name HEAD",
    "git describe --tags --always",
    "git describe --always --abbrev=7 HEAD",
    "git rev-list --count HEAD",
    "git rev-list --max-count=5 --first-parent HEAD",
    "git rev-list -3 HEAD",
    "git merge-base HEAD HEAD",
    "git merge-base --is-ancestor HEAD HEAD && git rev-parse HEAD",
    // Plan 2B live rerun: both only read.
    "git remote get-url origin",
    "git remote get-url --push origin",
    "git remote get-url --all origin",
    "git remote get-url origin && git status --short",
    "git tag",
    "git tag -l",
    "git tag --list",
    "git tag --list v1",
    "git tag && git remote -v",
  ];
  it(`${reads.length} read-only git calls run and park nothing`, withProject((root) => {
    const wrong = reads.filter((command) => decisionOf(bash(root, command)) !== "allow");
    assert.deepEqual(wrong, [], "each of these was held or refused");
    assert.deepEqual(parked(root), []);
  }));

  it("a git call that writes, starts a program or pushes is still held", withProject((root) => {
    for (const command of [
      "git push origin run-branch",
      "git rev-parse HEAD && git push",
      "git tag v1",
      "git config user.name x",
      "git rev-parse --git-dir=/etc",
      "git describe --dirty=-x",
      "git rev-list --output=out.txt HEAD",
      "git rev-list HEAD --exec=x",
      "git merge-base --is-ancestor HEAD HEAD && git push",
      "git rev-list --count HEAD -- .env",
      "git tag v1",
      "git tag -d v1",
      "git tag -a v1 -m x",
      "git tag -f v1",
      "git tag -l -d v1",
      "git tag v1 HEAD",
      "git remote add other /tmp/x",
      "git remote set-url origin /tmp/x",
      "git remote remove origin",
      "git remote get-url",
      "git remote get-url origin extra",
      "git remote get-url --set origin",
    ]) {
      assert.notEqual(decisionOf(bash(root, command)), "allow", `${command} must not pass`);
    }
  }));
});

describe("9.121 a copy chained with a step that already runs alone is a local step", () => {
  const tierOf = (root, command) => parked(root).find((step) => step.command === command)?.tier;

  it("copy onto a new name then a script inside the project parks as B, not X", withProject((root) => {
    const command = "cp a.txt b.txt && node tools/check.mjs";
    assert.equal(decisionOf(bash(root, command)), "deny");
    assert.equal(tierOf(root, command), "B", reasonOf(bash(root, command)));
  }));

  it("a move onto a new name then a test run parks as B", withProject((root) => {
    const command = "mv a.txt c.txt && node --test";
    assert.equal(decisionOf(bash(root, command)), "deny");
    assert.equal(tierOf(root, command), "B");
  }));

  it("`lit approve` runs the parked copy-and-script step once the list was shown", withProject((root) => {
    const command = "cp a.txt b.txt && node tools/check.mjs";
    bash(root, command);
    assert.match(parse(runHook("stop", root, { session_id: "owner", prompt_id: "stop-1", stop_hook_active: false }))?.systemMessage ?? "", /cp a\.txt b\.txt/u);
    parse(runHook("user-prompt-submit", root, { session_id: "owner", prompt_id: "u-1", prompt: "lit approve" }));
    assert.equal(readFileSync(join(root, "b.txt"), "utf8"), "a\n", "the copy ran");
    assert.deepEqual(parked(root).filter((step) => step.command === command), [], "the step left the list");
  }));

  // v1.1.0 row 25: it runs unasked now; a chain with a script still parks as B (above).
  it("a lone copy onto a new name runs unasked", withProject((root) => {
    assert.equal(decisionOf(bash(root, "cp a.txt b.txt")), "allow");
    assert.equal(tierOf(root, "cp a.txt b.txt"), undefined);
  }));

  it("what must stay X stays X", withProject((root) => {
    const cases = [
      "cp a.txt taken.txt && node tools/check.mjs",
      "cp a.txt b.txt && node ../outside.mjs",
      "cp a.txt b.txt && curl https://example.invalid/x",
      "cp a.txt b.txt && npm install left-pad",
      "cp a.txt ../b.txt && node tools/check.mjs",
      "cp a.txt b.txt && node tools/check.mjs && rm -rf src",
      "cp a.txt taken.txt",
      // Review F1: a delete or a package runner next to a file step is not a local, reversible chain.
      "cp a.txt b.txt && rm -f taken.txt",
      "touch x && rm -f a.txt",
      "touch x && npm run build",
      "touch x && npm test",
    ];
    for (const command of cases) bash(root, command);
    const wrong = cases.filter((command) => tierOf(root, command) !== "X");
    assert.deepEqual(wrong, [], "each of these must be parked as X");
  }));

  it("a push or tag chained after a copy is still forbidden, never B", withProject((root) => {
    for (const command of ["cp a.txt b.txt && git push", "cp a.txt b.txt && git tag v1", "cp a.txt b.txt && npm publish"]) {
      bash(root, command);
      assert.notEqual(tierOf(root, command), "B", `${command} must not be B`);
    }
  }));
});
