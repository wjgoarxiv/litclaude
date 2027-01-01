// Hotfix 9.203 (2026-12-20): a start-work run whose plan has every row ticked can stay open when the host is killed
// before the closing Stop. The next plan the user starts records it as finished and starts; a run with an open row,
// or a parked step awaiting the user, or a failed or timed-out Done-when check on record, still refuses as before.
// The first block calls the store; the second types the start the way a user does, through the real prompt hook
// (and the Stop hook that records a failed check), from the same session and from a new one.
import assert from "node:assert/strict";
import { execFileSync, spawnSync } from "node:child_process";
import { mkdirSync, mkdtempSync, readFileSync, realpathSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { after, describe, it } from "node:test";

import { adoptStartWork, startWorkFromInvocation } from "../plugins/litclaude/lib/start-work-lifecycle.mjs";

const bases = [];
after(() => { for (const base of bases) rmSync(base, { recursive: true, force: true }); });

const planText = (rows) => `# P\n\n## TODOs\n\n${rows.join("\n")}\n\n## Done when\n\ncheck: \`node ok.mjs\`\n`;
const project = () => {
  const base = realpathSync(mkdtempSync(join(tmpdir(), "litclaude-next-plan-")));
  bases.push(base);
  const root = join(base, "project");
  mkdirSync(join(root, "plans"), { recursive: true });
  writeFileSync(join(root, "ok.mjs"), "process.exit(0);\n");
  writeFileSync(join(root, "plans", "a.md"), planText(["- [ ] 1. First", "- [ ] 2. Second"]));
  writeFileSync(join(root, "plans", "b.md"), planText(["- [ ] 1. Other"]));
  execFileSync("git", ["init", "-q", "-b", "run-branch"], { cwd: root });
  execFileSync("git", ["-c", "user.email=t@t", "-c", "user.name=t", "commit", "-q", "--allow-empty", "-m", "base"], { cwd: root });
  return root;
};
const statePath = (root) => join(root, ".litclaude", "boulder.json");
const readState = (root) => JSON.parse(readFileSync(statePath(root), "utf8"));
const startA = (root) => {
  const first = startWorkFromInvocation(root, { sessionId: "s1", promptId: "p1", plan: "plans/a.md" });
  assert.ok(first.started, JSON.stringify(first));
  return first.started.workId;
};
const next = (root) => startWorkFromInvocation(root, { sessionId: "s2", promptId: "p2", plan: "plans/b.md" });

describe("starting the next plan after a run that was left finished", () => {
  it("records a run with every row ticked as completed, then starts the next plan", () => {
    const root = project();
    const first = startA(root);
    writeFileSync(join(root, "plans", "a.md"), planText(["- [x] 1. First", "- [x] 2. Second"]));
    const result = next(root);
    assert.ok(result.started, JSON.stringify(result));
    const state = readState(root);
    assert.equal(state.works[first].status, "completed");
    assert.equal(state.active_work_id, result.started.workId);
    assert.equal(state.history.find(({ work_id: id }) => id === first)?.status, "completed");
  });

  it("still refuses while a row is open", () => {
    const root = project();
    const first = startA(root);
    writeFileSync(join(root, "plans", "a.md"), planText(["- [x] 1. First", "- [ ] 2. Second"]));
    const result = next(root);
    assert.match(result.refused ?? "", /is already running here/u);
    assert.equal(readState(root).active_work_id, first);
  });

  it("still refuses while a parked step waits for the user", () => {
    const root = project();
    const first = startA(root);
    writeFileSync(join(root, "plans", "a.md"), planText(["- [x] 1. First", "- [x] 2. Second"]));
    const state = readState(root);
    state.works[first].pending_boundaries.push({
      boundary_id: "boundary-1", kind: "command", tier: "X", action: "irreversible", root, cwd: root, command: "git tag t1",
      reason: "test", origin_session_id: "s1", origin_prompt_id: "p1", origin_tool_use_id: "t", requested_at: new Date().toISOString(), last_seen: new Date().toISOString(), hits: 1,
    });
    writeFileSync(statePath(root), `${JSON.stringify(state, null, 2)}\n`);
    const result = next(root);
    assert.match(result.refused ?? "", /is already running here/u);
    assert.equal(readState(root).active_work_id, first);
    assert.equal(readState(root).works[first].status, "active");
  });
});

// Through the hooks, the way a user starts the next plan. A killed host comes back as a new session, so the
// reported case is a start typed in a session that does not own the run.
const hookPath = fileURLToPath(new URL("../plugins/litclaude/bin/litclaude-hook.js", import.meta.url));
const hookHome = () => {
  const home = realpathSync(mkdtempSync(join(tmpdir(), "litclaude-next-plan-home-")));
  bases.push(home);
  return home;
};
const hook = (home, event, root, input) => {
  const result = spawnSync(process.execPath, [hookPath, event], {
    cwd: root, encoding: "utf8", input: JSON.stringify({ cwd: root, hook_event_name: event, ...input }),
    env: Object.fromEntries(Object.entries({ ...process.env, HOME: home, CLAUDE_CONFIG_DIR: join(home, ".claude"), LITCLAUDE_DONE_CHECK_TIMEOUT_MS: "1500" }).filter(([key]) => key !== "CLAUDE_PROJECT_DIR")),
  });
  assert.equal(result.status, 0, result.stderr);
  return result.stdout ? JSON.parse(result.stdout) : null;
};
const typed = (home, root, session, promptId, prompt) => {
  const out = hook(home, "user-prompt-submit", root, { session_id: session, prompt_id: promptId, prompt });
  return `${out?.hookSpecificOutput?.additionalContext ?? ""}\n${out?.systemMessage ?? ""}`;
};
const tickAll = (root) => writeFileSync(join(root, "plans", "a.md"), planText(["- [x] 1. First", "- [x] 2. Second"]));

describe("the next plan typed through the prompt hook", () => {
  for (const [label, second] of [["from the same session", "s1"], ["from a new session", "s2"]]) {
    it(`records the finished run and starts the named plan ${label}`, () => {
      const root = project();
      const home = hookHome();
      assert.match(typed(home, root, "s1", "p1", "/litclaude:start-work plans/a.md"), /started start-work/u);
      const first = readState(root).active_work_id;
      tickAll(root);
      const message = typed(home, root, second, "p2", "/litclaude:start-work plans/b.md");
      assert.match(message, /started start-work/u, message);
      assert.match(message, new RegExp(`${first}[^\\n]*recorded it as finished|recorded start-work ${first}`, "u"));
      assert.match(message, /Done-when check was not run at that moment/u);
      const state = readState(root);
      assert.equal(state.works[first].status, "completed");
      assert.equal(state.works[state.active_work_id].plan_name, "b.md");
      assert.equal(state.works[state.active_work_id].root_session_id, second);
    });
  }

  it("starts the only open plan from a new session when no plan is named", () => {
    const root = project();
    const home = hookHome();
    typed(home, root, "s1", "p1", "/litclaude:start-work plans/a.md");
    const first = readState(root).active_work_id;
    tickAll(root);
    assert.match(typed(home, root, "s2", "p2", "/litclaude:start-work"), /started start-work/u);
    assert.equal(readState(root).works[first].status, "completed");
  });

  it("keeps a run live while a row is open, from a new session too", () => {
    const root = project();
    const home = hookHome();
    typed(home, root, "s1", "p1", "/litclaude:start-work plans/a.md");
    const first = readState(root).active_work_id;
    writeFileSync(join(root, "plans", "a.md"), planText(["- [x] 1. First", "- [ ] 2. Second"]));
    const message = typed(home, root, "s2", "p2", "/litclaude:start-work plans/b.md");
    assert.doesNotMatch(message, /started start-work/u);
    assert.equal(readState(root).active_work_id, first);
    assert.equal(readState(root).works[first].status, "active");
  });

  it("closes nothing when the named plan does not exist", () => {
    const root = project();
    const home = hookHome();
    typed(home, root, "s1", "p1", "/litclaude:start-work plans/a.md");
    const first = readState(root).active_work_id;
    tickAll(root);
    for (const session of ["s1", "s2"]) {
      const message = typed(home, root, session, `p-${session}`, "/litclaude:start-work plans/missing.md");
      assert.doesNotMatch(message, /started start-work/u, message);
      assert.equal(readState(root).active_work_id, first);
      assert.equal(readState(root).works[first].status, "active");
    }
  });

  // The Stop hook ran the plan's check, it failed, and the record names this plan state: the run is not finished.
  for (const [label, check] of [["failed", "node bad.mjs"], ["timed-out", "node slow.mjs"]]) {
    it(`keeps a run live whose Done-when check ${label}, from the same session and a new one`, () => {
      const root = project();
      const home = hookHome();
      writeFileSync(join(root, "bad.mjs"), "process.exit(1);\n");
      writeFileSync(join(root, "slow.mjs"), "setTimeout(() => {}, 600000);\n");
      const plan = (rows) => `# P\n\n## TODOs\n\n${rows.join("\n")}\n\n## Done when\n\ncheck: \`${check}\`\n`;
      writeFileSync(join(root, "plans", "a.md"), plan(["- [ ] 1. First"]));
      typed(home, root, "s1", "p1", "/litclaude:start-work plans/a.md");
      const first = readState(root).active_work_id;
      writeFileSync(join(root, "plans", "a.md"), plan(["- [x] 1. First"]));
      const stopped = hook(home, "stop", root, { session_id: "s1", prompt_id: "p-stop", stop_hook_active: false });
      assert.ok(stopped, "the Stop hook must answer a run whose check does not pass");
      assert.equal(readState(root).works[first].status, "active");
      for (const session of ["s1", "s2"]) {
        const message = typed(home, root, session, `p-${session}`, "/litclaude:start-work plans/b.md");
        assert.doesNotMatch(message, /started start-work/u, message);
        assert.equal(readState(root).active_work_id, first, session);
        assert.equal(readState(root).works[first].status, "active");
      }
    });
  }

  // Second review (Z1): a step parked when the check failed changes the recorded value; clearing the step must not
  // make the run look finished.
  it("keeps a run live whose check failed while a step was parked, after the step is cleared", () => {
    const root = project();
    const home = hookHome();
    writeFileSync(join(root, "bad.mjs"), "process.exit(1);\n");
    const plan = (rows) => `# P\n\n## TODOs\n\n${rows.join("\n")}\n\n## Done when\n\ncheck: \`node bad.mjs\`\n`;
    writeFileSync(join(root, "plans", "a.md"), plan(["- [ ] 1. First"]));
    typed(home, root, "s1", "p1", "/litclaude:start-work plans/a.md");
    const first = readState(root).active_work_id;
    writeFileSync(join(root, "plans", "a.md"), plan(["- [x] 1. First"]));
    const state = readState(root);
    state.works[first].pending_boundaries.push({
      boundary_id: "boundary-1", kind: "command", tier: "B", action: "write", root, cwd: root, command: "git add -A",
      reason: "test", origin_session_id: "s1", origin_prompt_id: "p1", origin_tool_use_id: "t", requested_at: new Date().toISOString(), last_seen: new Date().toISOString(), hits: 1,
    });
    writeFileSync(statePath(root), `${JSON.stringify(state, null, 2)}\n`);
    assert.ok(hook(home, "stop", root, { session_id: "s1", prompt_id: "p-stop", stop_hook_active: false }));
    typed(home, root, "s1", "p-deny", "lit deny");
    assert.equal(readState(root).works[first].pending_boundaries.length, 0, "the parked step is cleared");
    for (const session of ["s1", "s2"]) {
      const message = typed(home, root, session, `p-${session}`, "/litclaude:start-work plans/b.md");
      assert.doesNotMatch(message, /started start-work/u, message);
      assert.equal(readState(root).active_work_id, first, session);
      assert.equal(readState(root).works[first].status, "active");
    }
  });

  // The open point: the run stays open only because its check does not pass. The message names only commands that
  // do what it says: typing the plan cannot close a run whose check failed or timed out as completed.
  it("says the check failed and names no command that cannot close the run", () => {
    const root = project();
    const home = hookHome();
    writeFileSync(join(root, "bad.mjs"), "process.exit(1);\n");
    const plan = (rows) => `# P\n\n## TODOs\n\n${rows.join("\n")}\n\n## Done when\n\ncheck: \`node bad.mjs\`\n`;
    writeFileSync(join(root, "plans", "a.md"), plan(["- [ ] 1. First"]));
    typed(home, root, "s1", "p1", "/litclaude:start-work plans/a.md");
    writeFileSync(join(root, "plans", "a.md"), plan(["- [x] 1. First"]));
    hook(home, "stop", root, { session_id: "s1", prompt_id: "p-stop", stop_hook_active: false });
    for (const [session, id] of [["s1", "p-own"], ["s2", "p-other"]]) {
      const message = typed(home, root, session, id, "/litclaude:start-work plans/b.md");
      assert.match(message, /has every row ticked, but its Done-when check `node bad\.mjs` failed\. Make it pass \(or fix the check in the plan\), or type `lit cancel` to drop it/u, message);
      assert.doesNotMatch(message, /to close it|takes it over/u, message);
    }
  });

  it("says a timed-out check timed out", () => {
    const root = project();
    const home = hookHome();
    writeFileSync(join(root, "slow.mjs"), "setTimeout(() => {}, 600000);\n");
    const plan = (rows) => `# P\n\n## TODOs\n\n${rows.join("\n")}\n\n## Done when\n\ncheck: \`node slow.mjs\`\n`;
    writeFileSync(join(root, "plans", "a.md"), plan(["- [ ] 1. First"]));
    typed(home, root, "s1", "p1", "/litclaude:start-work plans/a.md");
    writeFileSync(join(root, "plans", "a.md"), plan(["- [x] 1. First"]));
    hook(home, "stop", root, { session_id: "s1", prompt_id: "p-stop", stop_hook_active: false });
    const message = typed(home, root, "s2", "p-other", "/litclaude:start-work plans/b.md");
    assert.match(message, /Done-when check `node slow\.mjs` timed out\. Make it pass \(or fix the check in the plan\), or type `lit cancel` to drop it/u, message);
    assert.doesNotMatch(message, /to close it|takes it over/u, message);
  });

  it("says timed out for a check that timed out while a step was parked", () => {
    const root = project();
    const home = hookHome();
    writeFileSync(join(root, "slow.mjs"), "setTimeout(() => {}, 600000);\n");
    const plan = (rows) => `# P\n\n## TODOs\n\n${rows.join("\n")}\n\n## Done when\n\ncheck: \`node slow.mjs\`\n`;
    writeFileSync(join(root, "plans", "a.md"), plan(["- [ ] 1. First"]));
    typed(home, root, "s1", "p1", "/litclaude:start-work plans/a.md");
    const first = readState(root).active_work_id;
    writeFileSync(join(root, "plans", "a.md"), plan(["- [x] 1. First"]));
    const state = readState(root);
    state.works[first].pending_boundaries.push({
      boundary_id: "boundary-1", kind: "command", tier: "B", action: "write", root, cwd: root, command: "git add -A",
      reason: "test", origin_session_id: "s1", origin_prompt_id: "p1", origin_tool_use_id: "t", requested_at: new Date().toISOString(), last_seen: new Date().toISOString(), hits: 1,
    });
    writeFileSync(statePath(root), `${JSON.stringify(state, null, 2)}\n`);
    hook(home, "stop", root, { session_id: "s1", prompt_id: "p-stop", stop_hook_active: false });
    typed(home, root, "s1", "p-deny", "lit deny");
    for (const [session, id] of [["s1", "p-own"], ["s2", "p-other"]]) {
      const message = typed(home, root, session, id, "/litclaude:start-work plans/b.md");
      assert.match(message, /Done-when check `node slow\.mjs` timed out\./u, message);
      assert.doesNotMatch(message, /failed/u, message);
    }
  });

  // A check LitClaude does not run is handed to the model; the next Stop of the run, after typing the plan, closes it.
  it("keeps the type-the-plan wording for a check LitClaude does not run", () => {
    const root = project();
    const home = hookHome();
    const plan = (rows) => `# P\n\n## TODOs\n\n${rows.join("\n")}\n\n## Done when\n\ncheck: \`curl http://x\`\n`;
    writeFileSync(join(root, "plans", "a.md"), plan(["- [ ] 1. First"]));
    typed(home, root, "s1", "p1", "/litclaude:start-work plans/a.md");
    writeFileSync(join(root, "plans", "a.md"), plan(["- [x] 1. First"]));
    hook(home, "stop", root, { session_id: "s1", prompt_id: "p-stop", stop_hook_active: false });
    const mine = typed(home, root, "s1", "p-own", "/litclaude:start-work plans/b.md");
    assert.match(mine, /has every row ticked, but its Done-when check `curl http:\/\/x` is not confirmed\. Type \/litclaude:start-work plans\/a\.md to close it, or `lit cancel` to drop it/u, mine);
    const other = typed(home, root, "s2", "p-other", "/litclaude:start-work plans/b.md");
    assert.match(other, /ended or sat idle for 2 hours, \/litclaude:start-work plans\/a\.md here takes it over and closes it; or type `lit cancel` to drop it/u, other);
  });

  it("closes the finished run for a start the model's own init makes, and refuses on a failed check", () => {
    const root = project();
    const home = hookHome();
    typed(home, root, "s1", "p1", "/litclaude:start-work plans/a.md");
    const first = readState(root).active_work_id;
    tickAll(root);
    const cli = fileURLToPath(new URL("../bin/litclaude-ai.js", import.meta.url));
    const initB = spawnSync(process.execPath, [cli, "start-work", "init", "--plan", "plans/b.md", "--work-id", "work-b", "--session-id", "s2",
      ...[`read:${root}`, `write:${root}`, `execute:${root}`, `test:${root}`].flatMap((grant) => ["--grant", grant]), "--idempotency-key", "init-b", "--root", root, "--json"], { cwd: root, encoding: "utf8" });
    assert.equal(initB.status, 0, initB.stderr + initB.stdout);
    assert.equal(readState(root).works[first].status, "completed");
    assert.equal(readState(root).active_work_id, "work-b");
  });
});

describe("a plan typed by its name alone (9.427)", () => {
  const start = (root, plan, sessionId = "s1") => startWorkFromInvocation(root, { sessionId, promptId: `p-${plan}`, plan });
  const add = (root, name, rows = ["- [ ] 1. Row"]) => writeFileSync(join(root, "plans", name), planText(rows));

  it("finds the plan without the folder, the ending or the date", () => {
    for (const typed of ["order-page", "order-page.md", "2027-01-01-order-page", "plans/2027-01-01-order-page"]) {
      const root = project();
      add(root, "2027-01-01-order-page.md");
      const result = start(root, typed);
      assert.equal(result.started?.ref, "plans/2027-01-01-order-page.md", `${typed}: ${JSON.stringify(result)}`);
    }
  });

  it("prefers the full name, also beside a folder of that name", () => {
    const root = project();
    add(root, "order-page.md");
    add(root, "2027-01-01-order-page.md");
    mkdirSync(join(root, "order-page"));
    assert.equal(start(root, "order-page").started?.ref, "plans/order-page.md");
  });

  it("starts nothing when two open plans have the name, and lists those two", () => {
    const root = project();
    add(root, "2027-01-01-order-page.md");
    add(root, "2027-01-02-order-page.md");
    assert.deepEqual(start(root, "order-page"), { choose: ["plans/2027-01-01-order-page.md", "plans/2027-01-02-order-page.md"] });
  });

  it("leaves a finished plan of that name out, and names the open plans when none fits", () => {
    const root = project();
    add(root, "2026-01-01-order-page.md", ["- [x] 1. Row"]);
    const result = start(root, "order-page");
    assert.match(result.refused ?? "", /no open plan is named order-page.*plans\/a\.md, plans\/b\.md/u);
    assert.throws(() => readState(root), { code: "ENOENT" });
  });

  it("keeps a wrong path refused, and a plan of another folder is not searched for", () => {
    const root = project();
    for (const typed of ["plans/no.md", "other/a", "../a"]) assert.match(start(root, typed).refused ?? "", /plan file does not exist/u, typed);
  });

  it("is the same start for the session that already runs it, and takes over a stale run of another", () => {
    const root = project();
    add(root, "2027-01-01-order-page.md");
    const first = start(root, "order-page");
    assert.equal(startWorkFromInvocation(root, { sessionId: "s1", promptId: "again", plan: "order-page" }).running?.workId, first.started.workId);
    const later = Date.now() + 3 * 60 * 60_000;
    assert.equal(adoptStartWork(root, { sessionId: "s2", plan: "order-page", promptId: "p2", now: later }).adopted?.workId, first.started.workId);
  });
});
