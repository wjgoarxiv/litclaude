// F2 review findings 1 and 3 (plan family-parity-v110): an environment dump with a redirect, a git config value that
// runs `env`, and /proc/<pid>/environ are credential printers in both modes (refused, never parked); a very long
// command gets its verdict at once instead of running the hook into its timeout.
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { mkdirSync, mkdtempSync, readFileSync, realpathSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { describe, it } from "node:test";

import { handleStartWorkPreToolUse, initializeStartWork } from "../plugins/litclaude/lib/start-work-lifecycle.mjs";
import { printsCredential } from "../plugins/litclaude/lib/start-work-zero-touch.mjs";

const project = () => {
  const root = join(realpathSync(mkdtempSync(join(tmpdir(), "litclaude-f2-"))), "project");
  for (const dir of ["plans", "notes"]) mkdirSync(join(root, dir), { recursive: true });
  writeFileSync(join(root, "ok.mjs"), "process.exit(0);\n");
  writeFileSync(join(root, "plans", "p.md"), "# P\n\n## TODOs\n\n- [ ] 1. First\n\n## Done when\n\ncheck: `node ok.mjs`\n");
  execFileSync("git", ["init", "-q", "-b", "main"], { cwd: root });
  execFileSync("git", ["add", "-A"], { cwd: root });
  execFileSync("git", ["-c", "user.email=t@t", "-c", "user.name=t", "commit", "-q", "-m", "base"], { cwd: root });
  return root;
};
const withRun = (autonomy, body) => async () => {
  const root = project();
  try {
    initializeStartWork(root, {
      plan: "plans/p.md", workId: "work-f2", sessionId: "owner", idempotencyKey: "init-1", autonomy,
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
const parked = (root) => (JSON.parse(readFileSync(join(root, ".litclaude", "boulder.json"), "utf8")).works["work-f2"].pending_boundaries ?? [])
  .filter(({ kind }) => kind === "command").map(({ command }) => command);

const DUMPS = [
  "env 2>/dev/null", "env > out.txt", "env >> notes/e.txt", "printenv>o", "2>/dev/null env", "env 2>&1", "env -i 2>/dev/null",
  "git -c core.pager=env log", "git -c alias.x='!env' x", "git -c diff.external=env diff", "git -c pager.log=printenv log",
  "cat /proc/self/environ", "tr '\\0' '\\n' < /proc/self/environ", "cat /proc/1/environ",
];
const ORDINARY = ["env FOO=1 node ok.mjs > notes/o.txt", "printenv HOME > notes/h.txt", "node ok.mjs 2>/dev/null", "git -c core.pager=cat log", "git -c alias.st=status st", "cat /proc/self/status"];

describe("F2 finding 1: environment dumps with a redirect, through git config, or from /proc", () => {
  it("module: printsCredential sees them; ordinary commands stay ordinary", () => {
    assert.deepEqual(DUMPS.filter((command) => !printsCredential(command)), []);
    assert.deepEqual(ORDINARY.filter((command) => printsCredential(command)), []);
  });
  for (const autonomy of ["zero-touch", "ask"]) {
    it(`${autonomy}: refused, never parked`, withRun(autonomy, (root) => {
      const ran = DUMPS.map((command) => [command, bash(root, command)]).filter(([, decided]) => decided.decision !== "deny");
      assert.deepEqual(ran.map(([command, decided]) => `${command} => ${decided.decision}`), []);
      assert.deepEqual(parked(root), [], "nothing parked");
    }));
  }
});

describe("F2 finding 3: a very long command gets its verdict at once", () => {
  for (const autonomy of ["zero-touch", "ask"]) {
    it(`${autonomy}: 50k '(' after a secret read is refused within a second, not parked`, withRun(autonomy, (root) => {
      for (const command of [`cat ~/.git-credentials # ${"(".repeat(50_000)}`, `git push origin main; echo ${"A".repeat(60_000)}`, `ls ${"(".repeat(50_000)}`]) {
        const started = process.hrtime.bigint();
        const decided = bash(root, command);
        const ms = Number(process.hrtime.bigint() - started) / 1e6;
        assert.equal(decided.decision, "deny", command.slice(0, 40));
        assert.ok(ms < 1000, `${command.slice(0, 30)}… took ${ms.toFixed(0)} ms`);
      }
      assert.deepEqual(parked(root), [], "nothing parked");
    }));
  }
  for (const autonomy of ["zero-touch", "ask"]) {
    it(`${autonomy}: a command just under the cap is judged by the usual rules`, withRun(autonomy, (root) => {
      assert.equal(bash(root, `echo ${"x".repeat(4_000)}`).decision, "allow-normal");
      assert.doesNotMatch(bash(root, `git push origin main # ${"x".repeat(4_000)}`).reason ?? "", /too long/u);
    }));
  }
});
