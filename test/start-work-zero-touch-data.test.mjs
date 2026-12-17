// Thin-shell row 7 (backlog 9.184, 9.186 a-b). Zero-touch rule (a) judges the command that runs: `git push` or
// `npm publish` written as data (a here-doc body fed to a program that is not a shell, a quoted word) does not stop a
// step, while the same words that a shell or a process call would run still do. lit-plan's own scaffold-plan.mjs and
// goal-propose.mjs run inside a run. The end report shows a multi-line skipped step as its first line and a count.
import assert from "node:assert/strict";
import { execFileSync, spawnSync } from "node:child_process";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, realpathSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { describe, it } from "node:test";
import { fileURLToPath } from "node:url";

import { handleStartWorkPreToolUse, handleStartWorkStop, initializeStartWork } from "../plugins/litclaude/lib/start-work-lifecycle.mjs";

const repoRoot = fileURLToPath(new URL("..", import.meta.url));
const scaffoldPlan = join(repoRoot, "plugins", "litclaude", "scripts", "scaffold-plan.mjs");
const goalPropose = join(repoRoot, "plugins", "litclaude", "scripts", "goal-propose.mjs");

const project = (rows) => {
  const root = join(realpathSync(mkdtempSync(join(tmpdir(), "litclaude-ztd-"))), "project");
  for (const dir of ["plans", "src", "notes"]) mkdirSync(join(root, dir), { recursive: true });
  writeFileSync(join(root, "ok.mjs"), "process.exit(0);\n");
  writeFileSync(join(root, "plans", "p.md"), `# P\n\n## TODOs\n\n${rows.join("\n")}\n\n## Done when\n\ncheck: \`node ok.mjs\`\n`);
  writeFileSync(join(root, "plans", "qa.md"), "# QA\n\n- [ ] 3. Push: git push origin main\n");
  execFileSync("git", ["init", "-q", "-b", "main"], { cwd: root });
  execFileSync("git", ["add", "-A"], { cwd: root });
  execFileSync("git", ["-c", "user.email=t@t", "-c", "user.name=t", "commit", "-q", "-m", "base"], { cwd: root });
  return root;
};
const withRun = (autonomy, body, rows = ["- [ ] 1. First", "- [ ] 2. Second"]) => async () => {
  const root = project(rows);
  try {
    initializeStartWork(root, {
      plan: "plans/p.md", workId: "work-d", sessionId: "owner", idempotencyKey: "init-1", autonomy,
      grants: ["read", "write", "execute", "test", "package", "vcs-read"].map((action) => `${action}:${root}`),
    });
    await body(root);
  } finally {
    rmSync(dirname(root), { recursive: true, force: true });
  }
};
const bash = (root, command) => handleStartWorkPreToolUse(root, {
  session_id: "owner", prompt_id: "p", tool_use_id: "t", cwd: root, tool_name: "Bash", tool_input: { command },
});
const readWork = (root) => JSON.parse(readFileSync(join(root, ".litclaude", "boulder.json"), "utf8")).works["work-d"];
const verdicts = (root, commands, wanted) => commands.map((command) => [command, bash(root, command)])
  .filter(([, decided]) => decided.decision !== wanted).map(([command, decided]) => `${command} => ${decided.decision} ${decided.reason ?? ""}`);

// The QA step (9.186 a): a here-doc that edits a plan and merely holds the words.
const PLAN_EDIT = "python3 - <<'EOF'\nfrom pathlib import Path\np = Path('plans/qa.md')\np.write_text(p.read_text().replace('- [ ] 3. Push: git push origin main', '- [ ] 3. Push: git push origin main\\n  BLOCKED: refused'))\nEOF";
const DATA = [
  PLAN_EDIT,
  "cat <<'EOF' > notes/todo.md\nremember: git push origin main, then npm publish\nEOF",
  "echo \"npm publish\" > notes/todo.md",
  "printf '%s\\n' 'git push origin main' >> notes/todo.md",
  "python3 -c \"print('git push origin main')\"",
  "node -e \"console.log('npm publish')\"",
];
// The same words where they run.
const RUNS = [
  "bash <<'EOF'\ngit push origin main\nEOF",
  "cat <<'EOF' | sh\ngit push origin main\nEOF",
  "python3 - <<'EOF'\nimport subprocess\nsubprocess.run(['git', 'push', 'origin', 'main'])\nEOF",
  "python3 -c \"import os; os.system('git push origin main')\"",
  "node -e \"require('child_process').execSync('npm publish')\"",
  "sh -c 'git push origin main'",
  "find . -name x -exec sh -c 'git push origin main' \\;",
  "eval \"git push origin main\"",
  "echo ok && git push origin main",
  "npm publish",
];

describe("9.186 (a): zero-touch rule (a) judges the command that runs", () => {
  it("words in a here-doc body or quoted data do not refuse the step", withRun("zero-touch", (root) => {
    assert.deepEqual(verdicts(root, DATA, "allow-normal"), []);
    assert.equal((readWork(root).skipped_steps ?? []).length, 0);
  }));

  it("the same words that a shell, eval or a process call runs are still refused (a)", withRun("zero-touch", (root) => {
    const notRefused = RUNS.map((command) => [command, bash(root, command)])
      .filter(([, decided]) => decided.decision !== "deny" || !/did not run \(a: forbidden action\)/u.test(decided.reason))
      .map(([command, decided]) => `${command} => ${decided.decision} ${decided.reason ?? ""}`);
    assert.deepEqual(notRefused, []);
  }));

  it("the QA plan edit really runs: the guard lets it through and the plan changes", withRun("zero-touch", (root) => {
    assert.equal(bash(root, PLAN_EDIT).decision, "allow-normal");
    const result = spawnSync("bash", ["-c", PLAN_EDIT], { cwd: root, encoding: "utf8" });
    assert.equal(result.status, 0, result.stderr);
    assert.match(readFileSync(join(root, "plans", "qa.md"), "utf8"), /BLOCKED: refused/u);
  }));
});

describe("9.186 (b): the end report shows a multi-line skipped step readably", () => {
  it("first line and a line count, no literal \\n and no doubled backticks", withRun("zero-touch", (root) => {
    const step = "bash <<'EOF'\necho `date`\ngit push origin main\nEOF";
    assert.equal(bash(root, step).decision, "deny");
    const message = handleStartWorkStop(root, { session_id: "owner", prompt_id: "s-1", stop_hook_active: false }).output.systemMessage;
    const line = message.split("\n").find((text) => text.includes("bash <<"));
    assert.ok(line, message);
    assert.match(line, /`bash <<'EOF'` \(4 lines; a: forbidden action\)/u);
    assert.doesNotMatch(message, /\\n/u);
    assert.doesNotMatch(message, /``/u);
  }, ["- [x] 1. First", "- [ ] 2. Second\n  BLOCKED: needs the push"]));

  it("a one-line step is printed whole as before", withRun("zero-touch", (root) => {
    bash(root, "git push origin main");
    const message = handleStartWorkStop(root, { session_id: "owner", prompt_id: "s-1", stop_hook_active: false }).output.systemMessage;
    assert.match(message, /1\. `git push origin main` \(a: forbidden action\)/u);
  }, ["- [x] 1. First", "- [ ] 2. Second\n  BLOCKED: needs the push"]));
});

describe("9.184: lit-plan's own scripts run inside an active start-work", () => {
  for (const autonomy of ["zero-touch", "ask"]) {
    it(`${autonomy}: scaffold-plan's slug form and goal-propose run, plain or with the path quoted`, withRun(autonomy, (root) => {
      assert.deepEqual(verdicts(root, [
        `node ${scaffoldPlan} next-plan`,
        `node "${scaffoldPlan}" next-plan`,
        `node "${scaffoldPlan}" next-plan --draft-only`,
        `node "${scaffoldPlan}" next-plan --review-required`,
        `node "${scaffoldPlan}" --check plans/p.md`,
        `node "${goalPropose}" plans/p.md`,
      ], "allow-normal"), []);
      assert.equal(readWork(root).pending_boundaries.length, 0);
    }));

    it(`${autonomy}: the forms that overwrite or name another place still meet the checks`, withRun(autonomy, (root) => {
      assert.deepEqual(verdicts(root, [
        `node ${scaffoldPlan} next-plan --reset --force`,
        `node ${scaffoldPlan} next-plan --reset`,
        `node ${scaffoldPlan} ../escape`,
        `node ${scaffoldPlan} Next_Plan`,
        `node ${scaffoldPlan} next-plan extra`,
      ], "deny"), []);
    }));
  }

  it("the allowed call writes only the plan and its draft", withRun("zero-touch", (root) => {
    const command = `node "${scaffoldPlan}" next-plan`;
    assert.equal(bash(root, command).decision, "allow-normal");
    const result = spawnSync("bash", ["-c", command], { cwd: root, encoding: "utf8" });
    assert.equal(result.status, 0, result.stderr);
    assert.ok(existsSync(join(root, "plans", "next-plan.md")));
    assert.ok(existsSync(join(root, ".litclaude", "drafts", "next-plan.md")));
    assert.equal(existsSync(join(root, ".litclaude", "drafts", "next-plan.pair.lock")), false);
  }));
});
