// 9.160: a suite run must leave the system temp dir as it found it. The preload every test process
// loads (helpers/scrub-ambient-env.mjs) points TMPDIR at one suite folder and removes it on exit,
// so a fixture's own folders and the `litclaude-<work id>` scratch a started run makes go with it.
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { existsSync, mkdtempSync, realpathSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { after, describe, it } from "node:test";
import { fileURLToPath } from "node:url";

const repoRoot = fileURLToPath(new URL("..", import.meta.url));
const preload = join(repoRoot, "test", "helpers", "scrub-ambient-env.mjs");
const lifecycle = join(repoRoot, "plugins", "litclaude", "lib", "start-work-lifecycle.mjs");
const outer = realpathSync(mkdtempSync(join(tmpdir(), "litclaude-temp-cleanup-")));
after(() => rmSync(outer, { recursive: true, force: true }));

// A test process as `npm test` starts it, with a temp dir of its own so the check counts only its folders.
const child = (body) => spawnSync(process.execPath, ["--import", preload, "--input-type=module", "-e", body], {
  cwd: outer,
  encoding: "utf8",
  env: { PATH: process.env.PATH, HOME: join(outer, "home"), TMPDIR: outer, LITCLAUDE_NO_UPDATE_CHECK: "1" },
});

describe("the suite cleans its system-temp folders", () => {
  it("a test process works in one suite folder and removes it on exit", () => {
    const run = child(`import { tmpdir } from "node:os"; import { mkdtempSync } from "node:fs"; import { join } from "node:path";
      mkdtempSync(join(tmpdir(), "litclaude-fixture-")); console.log(tmpdir());`);
    assert.equal(run.status, 0, run.stderr);
    const suiteTmp = run.stdout.trim();
    assert.ok(suiteTmp.startsWith(join(outer, "litclaude-suite-")), suiteTmp);
    assert.equal(existsSync(suiteTmp), false, "the suite folder is gone after exit");
  });

  it("the scratch folder of a run started in a test goes with it", () => {
    const project = join(outer, "project");
    const run = child(`import { mkdirSync, writeFileSync } from "node:fs"; import { tmpdir } from "node:os"; import { join } from "node:path";
      import { startWorkFromInvocation } from ${JSON.stringify(lifecycle)};
      mkdirSync(join(${JSON.stringify(project)}, "plans"), { recursive: true });
      writeFileSync(join(${JSON.stringify(project)}, "package.json"), "{}");
      writeFileSync(join(${JSON.stringify(project)}, "plans", "p.md"), "# P\\n\\n- [ ] 1. a\\n");
      const result = startWorkFromInvocation(${JSON.stringify(project)}, { sessionId: "s", promptId: "p", plan: "plans/p.md" });
      console.log(JSON.stringify({ started: Boolean(result.started), tmp: tmpdir() }));`);
    assert.equal(run.status, 0, run.stderr);
    const { started, tmp } = JSON.parse(run.stdout.trim().split("\n").at(-1));
    assert.equal(started, true, run.stdout);
    assert.equal(existsSync(tmp), false);
    const left = spawnSync("ls", [outer], { encoding: "utf8" }).stdout.split("\n").filter((name) => name.startsWith("litclaude-"));
    assert.deepEqual(left, [], "no run scratch outside the suite folder");
  });
});
