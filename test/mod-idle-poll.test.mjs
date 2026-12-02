// The mod's 2 s poll re-read every state file and walked every folder up to `/` even while Claude sat idle. On a slow
// filesystem (WSL `/mnt/c`, 40-70 ms a stat) one idle session held most of a core. The poll now refreshes every tick
// only while the main loop works or a subagent runs, otherwise every IDLE_POLL_MS, and waits longer after a slow read.
import assert from "node:assert/strict";
import test from "node:test";

import * as mod from "../plugins/litclaude/hooks/lit-mod.mjs";
import { installModH } from "./helpers/mod-h.mjs";

const { register } = mod;
const IDLE_POLL_MS = mod.IDLE_POLL_MS ?? 15_000;
const NOW = 10_000_000;

const host = async ({ listed = [], readCostMs = 0 } = {}) => {
  const hooks = [];
  register((event, matcher, hook) => {
    hooks.push(typeof matcher === "function" ? { event, matcher: {}, hook: matcher } : { event, matcher, hook });
    return { catch: () => undefined };
  }, { glyphs: "basic", motion: "off" });
  let now = NOW;
  let poll = null;
  let refreshes = 0;
  const timers = [];
  const $ = {
    fs: { stat: async () => null, read: async () => { throw new Error("ENOENT"); }, list: async () => [] },
    session: { cwd: async () => "/mnt/c/Users/me/project", id: async () => "poll-session", usage: async () => null, surfaces: async () => ["terminal"] },
    // One `$.agent.list()` call per refresh; a slow filesystem is the clock moving while it runs.
    agent: { list: async () => { refreshes += 1; now += readCostMs; return listed; } },
    clock: { now: async () => now, after: (ms, fn) => { timers.push(fn); }, every: (ms, fn) => { poll = { ms, fn }; return () => undefined; } },
    env: { get: async () => undefined },
    settings: { read: async () => null },
    command: { register: async () => undefined },
    ui: { invalidate: () => undefined, toast: () => undefined, resolve: () => elements, notify: async () => ({}), open: async () => ({ isPlaced: true }) },
  };
  const elements = { Box: ({ children = [] }) => ({ kind: "box", children }), Text: ({ children }) => ({ kind: "text", text: children }) };
  installModH(() => elements);
  const fire = async (event, e) => {
    const chain = hooks.filter((entry) => entry.event === event);
    const step = async (index, input) => (index < chain.length ? chain[index].hook($, input, (next) => step(index + 1, next)) : undefined);
    return step(0, e);
  };
  await fire("session.start", {});
  // The host's timer: every `poll.ms` the clock moves on and the callback runs to the end of its refresh.
  const ticks = async (count) => {
    for (let i = 0; i < count; i += 1) {
      now += poll.ms;
      await poll.fn();
      await new Promise((resolve) => setTimeout(resolve, 0));
    }
  };
  // The quick refreshes and turn-end ticks events scheduled, run now.
  const flush = async () => {
    while (timers.length) await timers.shift()();
    await new Promise((resolve) => setTimeout(resolve, 0));
  };
  // Timers from session.start are not part of any test's count.
  await flush();
  return { fire, flush, ticks, poll: () => poll, refreshes: () => refreshes };
};

test("the poll timer itself still ticks every 2 s", async () => {
  const h = await host();
  assert.equal(h.poll().ms, 2000);
});

test("idle: a quiet session refreshes once per IDLE_POLL_MS, not on every 2 s tick", async () => {
  const h = await host();
  const start = h.refreshes();
  await h.ticks(30);
  const seconds = 30 * 2;
  assert.ok(h.refreshes() - start <= Math.ceil((seconds * 1000) / IDLE_POLL_MS), `idle refreshes: ${h.refreshes() - start}`);
  assert.ok(h.refreshes() - start >= 1, "an idle session still refreshes now and then");
});

test("working: while the main loop works, every 2 s tick refreshes, as before", async () => {
  const h = await host();
  await h.fire("turn.start", {});
  const start = h.refreshes();
  await h.ticks(10);
  assert.equal(h.refreshes() - start, 10);
});

test("a running subagent keeps the 2 s refresh after the main turn ended", async () => {
  const h = await host({ listed: [{ id: "agent-1", name: "explore", type: "Explore", status: "running" }] });
  await h.fire("turn.start", {});
  await h.fire("turn.complete", {});
  await h.ticks(1);
  const start = h.refreshes();
  await h.ticks(10);
  assert.equal(h.refreshes() - start, 10);
});

test("a pending or waiting subagent also keeps the 2 s refresh; an idle teammate does not", async () => {
  for (const status of ["pending", "waiting"]) {
    const h = await host({ listed: [{ id: "agent-1", name: "lane", type: "executor", status }] });
    await h.ticks(1);
    const start = h.refreshes();
    await h.ticks(5);
    assert.equal(h.refreshes() - start, 5, status);
  }
  const h = await host({ listed: [{ id: "t1", name: "alpha", type: "teammate", status: "idle" }] });
  const start = h.refreshes();
  await h.ticks(30);
  assert.ok(h.refreshes() - start <= Math.ceil(60_000 / IDLE_POLL_MS), "an idle teammate is not work");
});

test("an event keeps the 2 s refresh for ten seconds, so state a Stop hook writes late still shows at once", async () => {
  const h = await host();
  await h.fire("turn.start", {});
  await h.fire("turn.complete", {});
  await h.flush();
  const start = h.refreshes();
  await h.ticks(4);
  assert.equal(h.refreshes() - start, 4, "inside the grace every tick refreshes");
  const after = h.refreshes();
  await h.ticks(30);
  assert.ok(h.refreshes() - after <= Math.ceil(60_000 / IDLE_POLL_MS) + 1, `after the grace: ${h.refreshes() - after}`);
});

test("the open evidence pane keeps the 2 s refresh until it closes", async () => {
  const h = await host();
  await h.fire("command.run", { command: "lit-evidence" });
  const start = h.refreshes();
  await h.ticks(10);
  assert.equal(h.refreshes() - start, 10);
  await h.fire("ui.close", { id: "lit-evidence" });
  const closed = h.refreshes();
  await h.ticks(30);
  assert.ok(h.refreshes() - closed <= Math.ceil(60_000 / IDLE_POLL_MS), `after the pane closed: ${h.refreshes() - closed}`);
});

test("the turn ending returns the poll to the idle rate", async () => {
  const h = await host();
  await h.fire("turn.start", {});
  await h.fire("turn.complete", {});
  const start = h.refreshes();
  await h.ticks(30);
  assert.ok(h.refreshes() - start <= Math.ceil(60_000 / IDLE_POLL_MS), `refreshes after the turn: ${h.refreshes() - start}`);
});

test("slow filesystem: after a slow refresh the next one waits about four times as long", async () => {
  const h = await host({ readCostMs: 1500 });
  await h.fire("turn.start", {});
  const start = h.refreshes();
  await h.ticks(12);
  // Each refresh costs 1.5 s, so the next waits 6 s. Twelve ticks plus the read time are about 33 s of clock: about
  // six refreshes, where the old poll ran all twelve.
  const done = h.refreshes() - start;
  assert.ok(done >= 4 && done <= 6, `slow refreshes over twelve ticks: ${done}`);
});

test("another session or herdr lane of the project running keeps the 2 s refresh; an idle one does not", () => {
  assert.equal(typeof mod.pollBusy, "function");
  const quiet = { isWorking: false, paneOpen: false, eventAt: Number.NEGATIVE_INFINITY, agents: [], model: null };
  assert.equal(mod.pollBusy(quiet, NOW), false);
  const withThreads = (key, state) => ({ ...quiet, model: { threads: { [key]: [{ state }] } } });
  assert.equal(mod.pollBusy(withThreads("others", "running"), NOW), true);
  assert.equal(mod.pollBusy(withThreads("herdrLanes", "running"), NOW), true);
  assert.equal(mod.pollBusy(withThreads("others", "idle"), NOW), false);
  assert.equal(mod.pollBusy(withThreads("herdrLanes", "done"), NOW), false);
});
