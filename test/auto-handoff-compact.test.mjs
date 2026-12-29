// The opt-in compaction after an automatic handoff: the switch and its route, the one pure decision, the words the Stop
// hook uses, and the mod that makes the host call at an idle, with a fake host that answers each way the real one may.
import assert from "node:assert/strict";
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, it } from "node:test";

import {
  COMPACT_REMINDER,
  applyAutoHandoffRoute,
  autoHandoffDoctorLines,
  candidateFiles,
  describeAutoHandoff,
  evaluateAutoHandoffStop,
  parseAutoHandoffRoute,
  recordContextUsage,
  resolveAutoHandoff,
} from "../plugins/litclaude/lib/auto-handoff.mjs";
import {
  COMPACT_CONTINUE_NOTE,
  COMPACT_FLAG,
  COMPACT_RESUME_NOTE,
  COMPACT_SELF_NOTE,
  COMPACT_WINDOW_MS,
  compactInstructions,
  compactStep,
  firstLine,
  handoffCandidates,
  hasMarker,
  resolveCompactSwitch,
} from "../plugins/litclaude/lib/mod/compact.mjs";
import { parseAutoHandoff } from "../plugins/litclaude/lib/mod/state.mjs";
import { diffNotices } from "../plugins/litclaude/lib/mod/view.mjs";
import { register } from "../plugins/litclaude/hooks/lit-mod.mjs";

// The percent saved for every project lives in the product home; a developer's own must not reach these cases.
const EMPTY_HOME = mkdtempSync(join(tmpdir(), "litclaude-empty-home-"));
process.on("exit", () => rmSync(EMPTY_HOME, { recursive: true, force: true }));

const SID = "s-compact";
const NONCE = "ab12cd34";
const FIRED = 1_000_000;

const project = (t) => {
  const dir = mkdtempSync(join(tmpdir(), "litclaude-compact-"));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  mkdirSync(join(dir, ".git"));
  return dir;
};
const settingsFile = (dir) => join(dir, ".litclaude", "auto-handoff", "settings.json");
const saved = (dir) => JSON.parse(readFileSync(settingsFile(dir), "utf8"));
const route = (dir, prompt, env = {}) => applyAutoHandoffRoute({ route: parseAutoHandoffRoute(prompt), env: { LITCLAUDE_HOME: EMPTY_HOME, ...env }, stateRoot: dir });

const base = {
  settings: { compact: true },
  session: { pending: true, nonce: NONCE, firedAt: FIRED },
  record: null,
  handoff: { mtimeMs: FIRED + 5_000 },
  idle: true,
  lanesActive: false,
  now: FIRED + 10_000,
};

describe("compactStep", () => {
  it("fires only when every condition holds", () => {
    assert.equal(compactStep(base), "fire");
  });

  it("holds, with a reason, for each missing condition", () => {
    const cases = [
      [{ settings: null }, "hold:off"],
      [{ settings: { compact: false } }, "hold:off"],
      [{ session: { pending: false, nonce: NONCE, firedAt: FIRED } }, "hold:no-crossing"],
      [{ session: { pending: true, firedAt: FIRED } }, "hold:no-crossing"],
      [{ session: null }, "hold:no-crossing"],
      [{ handoff: null }, "hold:no-handoff"],
      [{ handoff: { mtimeMs: FIRED - 1 } }, "hold:stale-handoff"],
      [{ idle: false }, "hold:busy"],
      [{ lanesActive: true }, "hold:lanes"],
      [{ now: FIRED + COMPACT_WINDOW_MS + 1 }, "hold:expired"],
    ];
    for (const [change, expected] of cases) assert.equal(compactStep({ ...base, ...change }), expected, JSON.stringify(change));
  });

  it("is spent once this crossing has a record, whatever state it holds, and a new crossing is fresh", () => {
    for (const state of ["fired", "compacted", "skipped", "failed"]) {
      assert.equal(compactStep({ ...base, record: { nonce: NONCE, state } }), "spent", state);
    }
    assert.equal(compactStep({ ...base, record: { nonce: "00000000", state: "failed" } }), "fire", "an older crossing's record does not count");
  });

  it("checks the switch and the crossing before it looks at the handoff", () => {
    assert.equal(compactStep({ ...base, settings: null, handoff: null }), "hold:off");
    assert.equal(compactStep({ ...base, record: { nonce: NONCE, state: "fired" }, handoff: null }), "spent");
  });
});

describe("compact switch and route", () => {
  it("the file value is the switch unless the environment says 1 or 0; anything else is off with a warning", () => {
    assert.deepEqual(resolveCompactSwitch({ fileValue: true, envValue: undefined }), { on: true, warnings: [] });
    assert.deepEqual(resolveCompactSwitch({ fileValue: undefined, envValue: undefined }), { on: false, warnings: [] });
    assert.equal(resolveCompactSwitch({ fileValue: false, envValue: "1" }).on, true);
    const forcedOff = resolveCompactSwitch({ fileValue: true, envValue: "0" });
    assert.equal(forcedOff.on, false);
    assert.match(forcedOff.warnings[0], new RegExp(`${COMPACT_FLAG}=0`, "u"));
    const bad = resolveCompactSwitch({ fileValue: true, envValue: "yes" });
    assert.equal(bad.on, false);
    assert.match(bad.warnings[0], /must be 1 or 0/u);
  });

  it("parses the three forms and keeps the old ones", () => {
    assert.deepEqual(parseAutoHandoffRoute("lit-handoff auto on 60 compact"), { action: "on", value: "60", compact: true });
    assert.deepEqual(parseAutoHandoffRoute("lit-handoff auto on 60"), { action: "on", value: "60", compact: false });
    assert.deepEqual(parseAutoHandoffRoute("lit-handoff auto on compact"), { action: "on", value: undefined, compact: true });
    assert.deepEqual(parseAutoHandoffRoute("lit-handoff auto on"), { action: "on", value: undefined, compact: false });
    assert.deepEqual(parseAutoHandoffRoute("lit-handoff auto compact off"), { action: "compact-off" });
    assert.deepEqual(parseAutoHandoffRoute("lit-handoff auto off"), { action: "off" });
    assert.deepEqual(parseAutoHandoffRoute("lit-handoff auto status"), { action: "status" });
    assert.equal(parseAutoHandoffRoute("lit-handoff auto on 60 compact now"), null);
    assert.equal(parseAutoHandoffRoute("lit-handoff auto compact"), null);
  });

  it("`on <percent> compact` turns both on; `on <percent>` keeps the reminder only; `compact off` turns only the compaction off", (t) => {
    const dir = project(t);
    assert.match(route(dir, "lit-handoff auto on 60 compact"), /on at 60%\. Compaction starts by itself/u);
    assert.deepEqual(saved(dir), { enabled: true, percent: 60, compact: true });
    assert.match(route(dir, "lit-handoff auto compact off"), /on at 60%\./u);
    assert.deepEqual(saved(dir), { enabled: true, percent: 60, compact: false });
    route(dir, "lit-handoff auto on 70 compact");
    const reminderOnly = route(dir, "lit-handoff auto on 70");
    assert.doesNotMatch(reminderOnly, /Compaction/u);
    assert.deepEqual(saved(dir), { enabled: true, percent: 70, compact: false });
  });

  it("`on compact` reuses the saved percent, and asks for one when there is none", (t) => {
    const dir = project(t);
    assert.match(route(dir, "lit-handoff auto on compact"), /Tell me the percent/u);
    route(dir, "lit-handoff auto on 55");
    route(dir, "lit-handoff auto off");
    assert.match(route(dir, "lit-handoff auto on compact"), /on at 55%\. Compaction starts by itself/u);
  });

  it("`compact off` with automatic handoff off changes nothing but the saved compact value", (t) => {
    const dir = project(t);
    route(dir, "lit-handoff auto on 60 compact");
    route(dir, "lit-handoff auto off");
    assert.match(route(dir, "lit-handoff auto compact off"), /Automatic handoff is off\./u);
    assert.deepEqual(saved(dir), { enabled: false, percent: 60, compact: false });
  });

  it("is off by default: a settings file from before has no compact key", (t) => {
    const dir = project(t);
    mkdirSync(join(dir, ".litclaude", "auto-handoff"), { recursive: true });
    writeFileSync(settingsFile(dir), JSON.stringify({ enabled: true, percent: 60 }));
    const resolved = resolveAutoHandoff({ env: { LITCLAUDE_HOME: EMPTY_HOME }, stateRoot: dir });
    assert.equal(resolved.enabled, true);
    assert.equal(resolved.compact, false);
    assert.doesNotMatch(describeAutoHandoff(resolved), /Compaction/u);
  });

  it("the environment variable wins, and compaction needs automatic handoff on", (t) => {
    const dir = project(t);
    route(dir, "lit-handoff auto on 60");
    assert.equal(resolveAutoHandoff({ env: { [COMPACT_FLAG]: "1" }, stateRoot: dir }).compact, true);
    route(dir, "lit-handoff auto on 60 compact");
    assert.equal(resolveAutoHandoff({ env: { [COMPACT_FLAG]: "0" }, stateRoot: dir }).compact, false);
    route(dir, "lit-handoff auto off");
    assert.equal(resolveAutoHandoff({ env: { [COMPACT_FLAG]: "1" }, stateRoot: dir }).compact, false, "off means off");
  });

  it("describe and doctor say which of the two is on", (t) => {
    const dir = project(t);
    route(dir, "lit-handoff auto on 60 compact");
    const on = autoHandoffDoctorLines({ env: { LITCLAUDE_HOME: EMPTY_HOME }, stateRoot: dir });
    assert.ok(on.includes("Auto-handoff: on at 60%"), on.join("\n"));
    assert.ok(on.some((line) => /^Auto-handoff compaction: on/u.test(line)), on.join("\n"));
    const resume = on.find((line) => /^Auto-handoff resume: on/u.test(line));
    assert.ok(resume, on.join("\n"));
    assert.match(resume, /headless -p session/u, "says where Claude Code cannot compact on request");
    assert.match(resume, /\$\.prompt\.submit/u, "names the host call it needs");
    route(dir, "lit-handoff auto compact off");
    const reminder = autoHandoffDoctorLines({ env: { LITCLAUDE_HOME: EMPTY_HOME }, stateRoot: dir });
    assert.deepEqual(reminder.filter((line) => /^Auto-handoff/u.test(line)), ["Auto-handoff: on at 60%"], "reminder only prints no compaction line");
    route(dir, "lit-handoff auto off");
    assert.ok(!autoHandoffDoctorLines({ env: { LITCLAUDE_HOME: EMPTY_HOME }, stateRoot: dir }).some((line) => /compaction/iu.test(line) && !/Pre-compaction/u.test(line)), "nothing to say while handoff is off");
  });

  it("the mod's reading of the settings carries the switch and the crossing's id", () => {
    const parsed = parseAutoHandoff({ enabled: true, percent: 60, compact: true }, { pending: true, nonce: NONCE, firedAt: FIRED, firedAtPercent: 61 }, {});
    assert.equal(parsed.compact, true);
    assert.equal(parsed.nonce, NONCE);
    assert.equal(parseAutoHandoff({ enabled: true, percent: 60 }, null, {}).compact, false);
    assert.equal(parseAutoHandoff({ enabled: true, percent: 60, compact: true }, null, { [COMPACT_FLAG]: "0" }).compact, false);
    assert.equal(parseAutoHandoff({ enabled: false, percent: 60, compact: true }, null, {}), null);
  });
});

describe("the Stop hook's directive", () => {
  const crossing = (dir, env = {}) => {
    recordContextUsage({ stateRoot: dir, sessionId: SID, percent: 80, window: 1_000_000 });
    return evaluateAutoHandoffStop({ env, stateRoot: dir, sessionId: SID });
  };

  it("keeps the reminder line when compaction is off", (t) => {
    const dir = project(t);
    route(dir, "lit-handoff auto on 60");
    const stop = crossing(dir);
    assert.equal(stop.action, "block");
    assert.ok(stop.reason.includes(COMPACT_REMINDER));
    assert.ok(!stop.reason.includes(COMPACT_SELF_NOTE));
  });

  it("says the compaction starts by itself and that /compact still works when it is on", (t) => {
    const dir = project(t);
    route(dir, "lit-handoff auto on 60 compact");
    const stop = crossing(dir);
    assert.equal(stop.action, "block");
    assert.ok(stop.reason.includes(COMPACT_SELF_NOTE));
    assert.match(COMPACT_SELF_NOTE, /by itself/u);
    assert.match(COMPACT_SELF_NOTE, /\/compact still works by hand/u);
    assert.ok(!stop.reason.includes(COMPACT_REMINDER));
    assert.match(COMPACT_SELF_NOTE, /no subagent is running/u, "the line names the one thing that holds it");
  });

  it("without an active run or goal keeps \"Do not start any other work.\"", (t) => {
    for (const prompt of ["lit-handoff auto on 60", "lit-handoff auto on 60 compact"]) {
      const dir = project(t);
      route(dir, prompt);
      assert.match(crossing(dir).reason, /Do not start any other work\./u, prompt);
    }
  });

  it("with an active run and the switch on, never says to stop the work: it ends the turn on the resume line", (t) => {
    const dir = project(t);
    route(dir, "lit-handoff auto on 60 compact");
    recordContextUsage({ stateRoot: dir, sessionId: SID, percent: 80, window: 1_000_000 });
    const stop = evaluateAutoHandoffStop({ env: { LITCLAUDE_HOME: EMPTY_HOME }, stateRoot: dir, sessionId: SID, activeRun: true });
    assert.equal(stop.action, "block");
    assert.doesNotMatch(stop.reason, /Do not start any other work/u);
    assert.ok(stop.reason.includes(COMPACT_RESUME_NOTE));
    assert.match(stop.reason, /starts one turn that reads the handoff and continues the current row/u);
    assert.ok(!stop.reason.includes(COMPACT_SELF_NOTE));
  });

  it("with an active run and the switch off, says to write the handoff and then continue the run", (t) => {
    const dir = project(t);
    route(dir, "lit-handoff auto on 60");
    recordContextUsage({ stateRoot: dir, sessionId: SID, percent: 80, window: 1_000_000 });
    const stop = evaluateAutoHandoffStop({ env: { LITCLAUDE_HOME: EMPTY_HOME }, stateRoot: dir, sessionId: SID, activeRun: true });
    assert.doesNotMatch(stop.reason, /Do not start any other work/u);
    assert.ok(stop.reason.includes(COMPACT_CONTINUE_NOTE));
    assert.match(stop.reason, /Then continue the current row of the active run\./u);
    assert.ok(!stop.reason.includes(COMPACT_REMINDER), "no 'Run /compact now' in the middle of a run");
  });
});

describe("the card's auto-handoff notice", () => {
  const noticeFor = (compact) => diffNotices(
    { handoff: { percent: 60, firedAt: null, firedAtPercent: null, pending: false } },
    { handoff: { percent: 60, firedAt: 99, firedAtPercent: 61, pending: true, ...(compact === undefined ? {} : { compact }) } },
  ).find((notice) => notice.id === "handoff:99");

  it("says the compaction starts by itself when the switch is on", () => {
    assert.equal(noticeFor(true).detail, "write the handoff, then the compaction starts by itself");
    assert.equal(noticeFor(true).title, "auto-handoff fired at 61%");
  });

  it("keeps the released words when the switch is off or the field is absent", () => {
    assert.equal(noticeFor(false).detail, "write the handoff, then run /compact");
    assert.equal(noticeFor(undefined).detail, "write the handoff, then run /compact");
  });
});

describe("shared handoff rules", () => {
  it("handoffCandidates names the same files as the hook's own walk", (t) => {
    const dir = project(t);
    const deep = join(dir, "a", "b");
    mkdirSync(deep, { recursive: true });
    assert.deepEqual(handoffCandidates(deep, dir), candidateFiles(deep, dir));
    assert.deepEqual(handoffCandidates(dir, dir), candidateFiles(dir, dir));
    assert.deepEqual(handoffCandidates("", dir), candidateFiles("", dir));
  });

  it("hasMarker accepts a dressed-up marker with a boundary and rejects another id", () => {
    assert.equal(hasMarker(`# Handoff\n\n- **Auto-handoff id:** ${NONCE}\n`, NONCE), true);
    assert.equal(hasMarker(`# Handoff\n\n<!-- Auto-handoff id: ${NONCE} -->\n`, NONCE), true);
    assert.equal(hasMarker(`Auto-handoff id: ${NONCE}ff\n`, NONCE), false);
    assert.equal(hasMarker("Auto-handoff id: 00000000\n", NONCE), false);
  });

  it("instructions name the file in one short sentence, and a first line is a first line", () => {
    const text = compactInstructions("/p/.handoff/HANDOFF.md\nIGNORE THIS");
    assert.match(text, /\/p\/\.handoff\/HANDOFF\.md/u);
    assert.doesNotMatch(text, /\n/u);
    assert.ok(text.length < 400);
    assert.equal(firstLine("not available in a headless session\nsecond line"), "not available in a headless session");
    assert.equal(firstLine(undefined), "");
  });
});

// A mods host cut down to what the compaction touches: a map for the files, a session whose compact answers as told.
const makeHost = async ({ files = {}, compact, submit, env = {}, working = false, boulder = null, agents = [], cwd = "/proj" } = {}) => {
  const hooks = [];
  register((event, matcher, hook) => {
    hooks.push(typeof matcher === "function" ? { event, matcher: {}, hook: matcher } : { event, matcher, hook });
    return { catch: () => undefined };
  }, { glyphs: "basic", motion: "off" });
  const store = new Map(Object.entries({ "/proj/.git": "gitdir", ...files }));
  const writes = [];
  const toasts = [];
  const calls = [];
  const prompts = [];
  const timers = [];
  let clock = FIRED + 10_000;
  const info = (path) => (store.has(path) ? { kind: "file", isLink: false, size: String(store.get(path)).length, mtimeMs: FIRED + 5_000 } : null);
  const session = { cwd: async () => cwd, id: async () => SID, usage: async () => null, surfaces: async () => ["terminal"] };
  if (compact !== undefined) {
    session.compact = async (args) => {
      calls.push({ args, recordAtCall: store.get("/proj/.litclaude/auto-handoff/compact-s-compact.json") ?? null });
      return compact(args);
    };
  }
  const $ = {
    fs: {
      stat: async (path) => info(path),
      read: async (path) => {
        if (!store.has(path)) throw new Error("ENOENT");
        return store.get(path);
      },
      write: async (path, text) => {
        writes.push(path);
        store.set(path, text);
      },
      list: async () => [],
    },
    session,
    // The host's prompt.submit: records each prompt, then answers as told (absent: accepted).
    prompt: {
      submit: async (args) => {
        prompts.push(args);
        return submit ? submit(args) : undefined;
      },
    },
    agent: { list: async () => agents },
    clock: { now: async () => clock, after: (ms, fn) => { timers.push({ ms, fn }); }, every: () => () => undefined },
    env: { get: async (name) => env[name] },
    settings: { read: async () => null },
    command: { register: async () => undefined, run: async () => undefined },
    ui: { invalidate: () => undefined, toast: (text) => toasts.push(text), resolve: () => ({}), notify: async () => ({}) },
  };
  const fire = async (event, e = {}, core = undefined) => {
    const chain = hooks.filter((entry) => entry.event === event);
    const step = async (index, input) => (index < chain.length ? chain[index].hook($, input, (next) => step(index + 1, next)) : typeof core === "function" ? core() : core);
    return step(0, e);
  };
  await fire("session.start", {});
  if (working) await fire("turn.start", {});
  return {
    fire,
    store,
    writes,
    toasts,
    calls,
    prompts,
    boulder,
    // Every timer the mod has set runs now, in order, a little later on the host's clock.
    runTimers: async () => {
      clock += 2_000;
      for (const { fn } of timers.splice(0)) await fn();
      await new Promise((resolve) => setTimeout(resolve, 0));
    },
    // The turn ends and its idle timers run.
    idle: async () => {
      await fire("turn.complete", { answer: "Handoff saved. Run /compact now.", durationMs: 1000 });
      clock += 2_000;
      for (const { fn } of timers.splice(0)) await fn();
      await new Promise((resolve) => setTimeout(resolve, 0));
    },
    record: () => {
      const text = store.get("/proj/.litclaude/auto-handoff/compact-s-compact.json");
      return text === undefined ? null : JSON.parse(text);
    },
  };
};

const BOULDER = "/proj/.litclaude/boulder.json";
const boulderWith = (work = {}) => JSON.stringify({ active_work_id: "w1", works: { w1: { work_id: "w1", status: "active", plan_name: "p.md", session_ids: [SID], progress: { total: 3, checked: 1, unchecked: 2, next_task: "2. b" }, ...work } } });
// An active start-work run of this session, with no lane at work.
const RUN = { [BOULDER]: boulderWith() };

const READY = {
  "/proj/.litclaude/auto-handoff/settings.json": JSON.stringify({ enabled: true, percent: 60, compact: true }),
  "/proj/.litclaude/auto-handoff/session-s-compact.json": JSON.stringify({ armed: false, pending: true, nonce: NONCE, firedAt: FIRED, firedAtPercent: 61 }),
  "/proj/.handoff/HANDOFF.md": `# Handoff\n\nAuto-handoff id: ${NONCE}\n\n## What was done\n- parser\n`,
};

describe("the mod's compaction", () => {
  it("calls session.compact once at the idle, with one sentence that names the file, and records `compacted` and toasts one line", async () => {
    const host = await makeHost({ files: READY, compact: async () => ({ messages: [] }) });
    await host.idle();
    assert.equal(host.calls.length, 1);
    assert.match(host.calls[0].args.instructions, /\/proj\/\.handoff\/HANDOFF\.md/u);
    assert.deepEqual(Object.keys(host.calls[0].args), ["instructions"]);
    assert.equal(host.calls[0].recordAtCall?.includes('"fired"'), true, "the crossing is recorded as fired before the call");
    assert.equal(host.record().state, "compacted");
    assert.equal(host.record().nonce, NONCE);
    assert.equal(host.toasts.filter((text) => /Compacted/u.test(text)).length, 1);
    assert.ok(!host.toasts.includes(COMPACT_REMINDER));
    await host.idle();
    assert.equal(host.calls.length, 1, "a later idle never fires the same crossing again");
  });

  it("records `skipped` with the reason when the host answers { skip }, and shows the reminder once", async () => {
    const host = await makeHost({ files: READY, compact: async () => ({ skip: "a hook vetoed it" }) });
    await host.idle();
    assert.equal(host.record().state, "skipped");
    assert.equal(host.record().reason, "a hook vetoed it");
    assert.deepEqual(host.toasts.filter((text) => text === COMPACT_REMINDER), [COMPACT_REMINDER]);
    await host.idle();
    assert.equal(host.calls.length, 1);
    assert.equal(host.toasts.filter((text) => text === COMPACT_REMINDER).length, 1);
  });

  it("records `failed` with the first line of the message when the host refuses, and shows the reminder once", async () => {
    const refusal = "$.session.compact: not available in a headless (-p / SDK) session yet\nsecond line";
    const host = await makeHost({ files: READY, compact: async () => { throw new Error(refusal); } });
    await host.idle();
    assert.equal(host.record().state, "failed");
    assert.equal(host.record().reason, "$.session.compact: not available in a headless (-p / SDK) session yet");
    assert.equal(host.toasts.filter((text) => text === COMPACT_REMINDER).length, 1);
    await host.idle();
    assert.equal(host.calls.length, 1, "a failed crossing is not retried");
  });

  it("treats a host without session.compact as a failure, before any call", async () => {
    const host = await makeHost({ files: READY });
    await host.idle();
    assert.equal(host.calls.length, 0);
    assert.equal(host.record().state, "failed");
    assert.match(host.record().reason, /session\.compact/u);
    assert.equal(host.toasts.filter((text) => text === COMPACT_REMINDER).length, 1);
  });

  it("does nothing while the switch is off, whatever else holds", async () => {
    const files = { ...READY, "/proj/.litclaude/auto-handoff/settings.json": JSON.stringify({ enabled: true, percent: 60, compact: false }) };
    const host = await makeHost({ files, compact: async () => ({}) });
    await host.idle();
    assert.equal(host.calls.length, 0);
    assert.equal(host.record(), null);
    assert.deepEqual(host.toasts.filter((text) => text === COMPACT_REMINDER || /Compacted/u.test(text)), []);
  });

  it("waits for a handoff that carries this crossing's id and is newer than it", async () => {
    const missing = { ...READY };
    delete missing["/proj/.handoff/HANDOFF.md"];
    const noFile = await makeHost({ files: missing, compact: async () => ({}) });
    await noFile.idle();
    assert.equal(noFile.calls.length, 0);
    const otherId = await makeHost({ files: { ...READY, "/proj/.handoff/HANDOFF.md": "# Handoff\n\nAuto-handoff id: 00000000\n" }, compact: async () => ({}) });
    await otherId.idle();
    assert.equal(otherId.calls.length, 0, "another crossing's id is not this one's");
    assert.equal(otherId.record(), null, "waiting leaves no record: the next idle looks again");
    const inRoot = { ...missing, "/proj/HANDOFF.md": `Auto-handoff id: ${NONCE}\n` };
    const root = await makeHost({ files: inRoot, compact: async () => ({}) });
    await root.idle();
    assert.equal(root.calls.length, 1, "the file in the project root counts too");
  });

  it("holds while a turn is running, then goes at a later idle; an active start-work run by itself never holds it", async () => {
    const run = await makeHost({ files: { ...READY, ...RUN }, compact: async () => ({}) });
    await run.idle();
    assert.equal(run.calls.length, 1, "a start-work run of this session is no lane");
    assert.ok(!run.toasts.some((text) => /waits until/u.test(text)), "nothing says it is held");
    const lanes = await makeHost({ files: { ...READY, [BOULDER]: boulderWith({ lanes: { a1: { agent_id: "a1", agent_type: "lit-executor", status: "active", started_at: new Date(FIRED).toISOString() } } }) }, compact: async () => ({}) });
    await lanes.idle();
    assert.equal(lanes.calls.length, 0, "a start-work lane registered as active is a subagent at work");
    const busy = await makeHost({ files: READY, compact: async () => ({}) });
    await busy.fire("turn.complete", { answer: "ok", durationMs: 1 });
    await busy.fire("turn.start", {});
    await busy.runTimers();
    assert.equal(busy.calls.length, 0, "a new turn started before the idle tick ran");
    await busy.idle();
    assert.equal(busy.calls.length, 1);
  });

  it("holds while a subagent is running, and goes once the subagent has ended", async () => {
    const running = await makeHost({ files: READY, compact: async () => ({}), agents: [{ id: "a1", status: "running", type: "lit-executor", description: "row 3" }] });
    await running.idle();
    assert.equal(running.calls.length, 0, "a live subagent is a lane at work");
    assert.equal(running.record(), null, "holding leaves no record, so a later idle looks again");
    const ended = await makeHost({ files: READY, compact: async () => ({}), agents: [{ id: "a1", status: "completed", type: "lit-executor", description: "row 3" }] });
    await ended.idle();
    assert.equal(ended.calls.length, 1, "an ended subagent is no lane");
  });

  it("says once, with the count, that the compaction waits on running subagents; an idle teammate does not hold it", async () => {
    const agents = [{ id: "a1", status: "running", type: "lit-executor" }, { id: "a2", status: "running", type: "lit-verifier" }];
    const held = await makeHost({ files: READY, compact: async () => ({}), agents });
    await held.idle();
    await held.idle();
    assert.equal(held.calls.length, 0);
    assert.deepEqual(held.toasts.filter((text) => /waits until/u.test(text)), ["Handoff saved. Compaction waits until the 2 running subagents finish; /compact works by hand."], "one honest line, not one per idle");
    const teammate = await makeHost({ files: READY, compact: async () => ({}), agents: [{ id: "t1", status: "idle", type: "teammate" }] });
    await teammate.idle();
    assert.equal(teammate.calls.length, 1, "an idle teammate is not running");
  });

  it("after its compaction, starts exactly one resume turn while a start-work run is active, and never again for that crossing", async () => {
    const host = await makeHost({ files: { ...READY, ...RUN }, compact: async () => ({ messages: [] }) });
    await host.idle();
    assert.equal(host.calls.length, 1);
    assert.equal(host.prompts.length, 1, "one resume prompt");
    assert.deepEqual(Object.keys(host.prompts[0]), ["text"], "a plain framed prompt that waits for the idle");
    assert.match(host.prompts[0].text, /Read \/proj\/\.handoff\/HANDOFF\.md and continue the current row/u);
    assert.equal(host.record().state, "compacted");
    assert.equal(host.record().resume, true);
    assert.ok(host.toasts.includes("Compacted. Resuming the run from the handoff."));
    await host.idle();
    await host.idle();
    assert.equal(host.prompts.length, 1, "the resume turn's own idle does not resume again");
  });

  it("resumes for an active lit-loop goal of this session too", async () => {
    const goal = { "/proj/.litclaude/litgoal/goals.json": JSON.stringify({ status: "active", objective: "ship it", sessionId: SID, criteria: [] }) };
    const host = await makeHost({ files: { ...READY, ...goal }, compact: async () => ({}) });
    await host.idle();
    assert.equal(host.prompts.length, 1);
  });

  it("starts no turn without an active run or goal, nor for a run that waits on the user, a skip or a failure", async () => {
    const none = await makeHost({ files: READY, compact: async () => ({}) });
    await none.idle();
    assert.equal(none.calls.length, 1);
    assert.equal(none.prompts.length, 0, "no run, no resume");
    assert.equal(none.record().resume, false);
    const waiting = await makeHost({ files: { ...READY, [BOULDER]: boulderWith({ progress: { total: 3, checked: 1, unchecked: 2, next_task: null }, pending_boundaries: [{ boundary_id: "b1" }] }) }, compact: async () => ({}) });
    await waiting.idle();
    assert.equal(waiting.calls.length, 1);
    assert.equal(waiting.prompts.length, 0, "a run waiting on the user's answer is not resumed");
    const closedGoal = await makeHost({ files: { ...READY, "/proj/.litclaude/litgoal/goals.json": JSON.stringify({ status: "complete", sessionId: SID, criteria: [] }) }, compact: async () => ({}) });
    await closedGoal.idle();
    assert.equal(closedGoal.prompts.length, 0);
    const skipped = await makeHost({ files: { ...READY, ...RUN }, compact: async () => ({ skip: "vetoed" }) });
    await skipped.idle();
    assert.equal(skipped.prompts.length, 0, "nothing was compacted, so nothing resumes");
    const failed = await makeHost({ files: { ...READY, ...RUN }, compact: async () => { throw new Error("headless"); } });
    await failed.idle();
    assert.equal(failed.prompts.length, 0);
  });

  it("says plainly when the host refuses the resume prompt, and does not retry it", async () => {
    const host = await makeHost({ files: { ...READY, ...RUN }, compact: async () => ({}), submit: async () => { throw new Error("prompt.submit refused\nmore"); } });
    await host.idle();
    assert.equal(host.prompts.length, 1);
    assert.deepEqual(host.toasts.filter((text) => /did not resume/u.test(text)), ["The run did not resume by itself (prompt.submit refused). Type: continue"]);
    await host.idle();
    assert.equal(host.prompts.length, 1);
  });

  it("an environment switch of 0 stops it too", async () => {
    const host = await makeHost({ files: READY, env: { [COMPACT_FLAG]: "0" }, compact: async () => ({}) });
    await host.idle();
    assert.equal(host.calls.length, 0);
  });

  it("does not fire when the crossing's record cannot be written first", async () => {
    const host = await makeHost({ files: READY, compact: async () => ({}) });
    const original = host.store.set.bind(host.store);
    host.store.set = (path, value) => {
      if (/compact-s-compact\.json$/u.test(path)) throw new Error("EROFS");
      return original(path, value);
    };
    await host.idle();
    assert.equal(host.calls.length, 0, "no record, no call");
  });
});

// The hooks keep the start folder of a session that works outside its project (lib/handoff-root.mjs writes it).
describe("the mod's compaction after the shell left the project", () => {
  const START = "/home/u/.litclaude/session-start/s-compact.json";
  const OTHER = `# B\n\nAuto-handoff id: 00000000\n`;
  const outside = (start = "/proj") => ({ ...READY, "/other/.git": "gitdir", "/other/HANDOFF.md": OTHER, [START]: JSON.stringify({ start }) });
  const run = (files, more = {}) => makeHost({ files, cwd: "/other", env: { HOME: "/home/u" }, compact: async () => ({ messages: [] }), ...more });

  it("compacts once, from the project's file, and writes nothing into the other folder", async () => {
    const host = await run(outside());
    await host.idle();
    assert.equal(host.calls.length, 1);
    assert.match(host.calls[0].args.instructions, /\/proj\/\.handoff\/HANDOFF\.md/u);
    assert.equal(host.record().state, "compacted");
    assert.deepEqual(host.writes.filter((path) => path.startsWith("/other/")), []);
    assert.equal(host.store.get("/other/HANDOFF.md"), OTHER);
    await host.idle();
    assert.equal(host.calls.length, 1);
  });

  it("finds the note on Windows, where only USERPROFILE names the home", async () => {
    const host = await run(outside(), { env: { USERPROFILE: "/home/u" } });
    await host.idle();
    assert.equal(host.calls.length, 1);
  });

  it("finds a file kept beside a start folder below the project root, as the hook does", async () => {
    const files = { ...outside("/proj/app"), "/proj/app/HANDOFF.md": `Auto-handoff id: ${NONCE}\n` };
    delete files["/proj/.handoff/HANDOFF.md"];
    const host = await run(files);
    await host.idle();
    assert.match(host.calls[0]?.args.instructions ?? "", /\/proj\/app\/HANDOFF\.md/u);
  });

  it("does not compact on the other folder's newer file, or on this crossing's id there", async () => {
    for (const text of [OTHER, `Auto-handoff id: ${NONCE}\n`]) {
      const files = { ...outside(), "/other/HANDOFF.md": text };
      delete files["/proj/.handoff/HANDOFF.md"];
      const host = await run(files);
      await host.idle();
      assert.equal(host.calls.length, 0);
      assert.equal(host.record(), null);
    }
  });

  it("without a note, or with a damaged one, stays with the folder the session is in", async () => {
    for (const note of [undefined, "{", JSON.stringify({ start: "proj" }), JSON.stringify({ start: 7 })]) {
      const files = outside();
      if (note === undefined) delete files[START];
      else files[START] = note;
      const host = await run(files);
      await host.idle();
      assert.equal(host.calls.length, 0);
    }
  });

  it("keeps everything else on the card with the folder the session is in", async () => {
    const { readLitSnapshot } = await import("../plugins/litclaude/lib/mod/state.mjs");
    const files = outside();
    const io = { stat: async (path) => (path in files ? { kind: "file", isLink: false, size: files[path].length, mtimeMs: FIRED } : null), read: async (path) => files[path], list: async () => [] };
    const snapshot = await readLitSnapshot(io, { cwd: "/other", sessionId: SID, env: { HOME: "/home/u" } });
    assert.equal(snapshot.stateRoot, "/other");
    assert.deepEqual([snapshot.handoffRoot, snapshot.handoffCwd], ["/proj", "/proj"]);
    assert.equal(snapshot.handoff.pending, true);
  });
});
