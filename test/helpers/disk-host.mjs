// A copy of the disk-backed card host of mod-workflow-auto.test.mjs, with every card line returned as `all`.
import { lstatSync, readFileSync, readdirSync, statSync } from "node:fs";
import { join } from "node:path";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import assert from "node:assert/strict";

import { clearSky } from "./clear-sky.mjs";
import { register } from "../../plugins/litclaude/hooks/lit-mod.mjs";
import { installModH } from "./mod-h.mjs";

const hookPath = fileURLToPath(new URL("../../plugins/litclaude/bin/litclaude-hook.js", import.meta.url));

export const runHook = (project, event, input, env, SESSION = "card-truth-session") => {
  const result = spawnSync(process.execPath, [hookPath, event], {
    cwd: project,
    encoding: "utf8",
    env,
    input: JSON.stringify({ cwd: project, session_id: SESSION, prompt_id: "prompt-1", hook_event_name: event, ...input }),
  });
  assert.equal(result.status, 0, `${event}: ${result.stderr}`);
  return result;
};

// Claude Code's mods host as far as the card needs it, over the real project directory.
export const diskHost = async (project, SESSION = "card-truth-session") => {
  const hooks = [];
  register((event, matcher, hook) => {
    hooks.push(typeof matcher === "function" ? { event, matcher: {}, hook: matcher } : { event, matcher, hook });
    return { catch: () => undefined };
  }, { glyphs: "basic", motion: "off" });
  const timers = [];
  const stat = async (path) => {
    try {
      const info = statSync(path);
      return { kind: info.isFile() ? "file" : "dir", size: info.size, isLink: lstatSync(path).isSymbolicLink(), mtimeMs: info.mtimeMs };
    } catch {
      return null;
    }
  };
  const elements = {
    Box: ({ children = [] }) => ({ kind: "box", children }),
    Text: ({ children }) => ({ kind: "text", text: children }),
  };
  const $ = {
    fs: {
      stat,
      read: async (path) => readFileSync(path, "utf8"),
      list: async (path) => readdirSync(path, { withFileTypes: true }).map((entry) => ({
        name: entry.name,
        kind: entry.isDirectory() ? "dir" : entry.isFile() ? "file" : "other",
        isLink: entry.isSymbolicLink(),
        mtimeMs: statSync(join(path, entry.name)).mtimeMs,
      })),
    },
    session: { cwd: async () => project, id: async () => SESSION, usage: async () => null },
    agent: { list: async () => [] },
    clock: { now: async () => Date.now(), after: (ms, fn) => timers.push(fn), every: () => () => undefined },
    env: { get: async (name) => (name === "LITCLAUDE_HUD_STATE_ROOT" ? join(project, ".hud") : undefined) },
    settings: { read: async () => null },
    command: { register: async () => undefined },
    ui: { invalidate: () => undefined, toast: () => undefined, notify: async () => ({ isSent: false }), resolve: () => elements },
  };
  const fire = async (event, e, matcher = {}, core = undefined) => {
    const chain = hooks.filter((entry) => entry.event === event && Object.entries(matcher).every(([key, value]) => entry.matcher[key] === value));
    const run = async (index, input) => (index < chain.length ? chain[index].hook($, input, (next) => run(index + 1, next)) : core);
    return run(0, e);
  };
  installModH(() => elements);
  // The host's AbovePrompt Client failed to load: the card falls back to its cell drawing.
  if (!elements.Client) await fire("ui.fault", { component: "AbovePrompt", phase: "load", reason: "no Client in this table" });
  const flush = async () => {
    while (timers.length) await timers.shift()();
    await new Promise((resolve) => setTimeout(resolve, 0));
  };
  const flatten = (node) => (node.kind === "text" ? [node] : node.children.flatMap(flatten));
  return {
    fire,
    // One tool call as the host runs it: the PreToolUse hook, the mod's tool.call, the PostToolUse hook.
    tool: async (env, toolName, toolInput, { response, skill } = {}) => {
      runHook(project, "pre-tool-use", { tool_name: toolName, tool_input: toolInput }, env, SESSION);
      await fire("tool.call", { tool: toolName, ...(skill ? { skill } : {}) });
      if (["Write", "Edit", "MultiEdit", "Bash", "Agent"].includes(toolName)) {
        runHook(project, "post-tool-use", { tool_name: toolName, tool_input: toolInput, tool_response: response ?? {} }, env, SESSION);
      }
      await fire("tool.call", { tool: "Read" });
      await flush();
    },
    // The map row and the detail line, without the card's border.
    rows: async () => {
      // The host's two-second poll, run now: a context measure asks the card for a quick refresh.
      // A second flush lets a completion moment the refresh started play out.
      await fire("session.measure", { context: null, rateLimits: [], changed: ["context"] });
      await flush();
      await flush();
      const drawn = await fire("ui.render", { surface: "terminal", props: { bodyColumns: 110 } }, { component: "AbovePrompt" });
      const lines = drawn.children.map((row) => flatten(row).map(({ text }) => text).join(""));
      const inside = (line) => clearSky(line).slice(1, -1).trim().replace(/\s+/gu, " ");
      // The live step on the detail line's right (`- thinking · 0:00`) is another test's subject.
      return { map: inside(lines[1]), detail: inside(lines[2]).replace(/ [-\\|/] \w+ · \d+:\d\d$/u, ""), top: lines[0], all: lines.map(inside) };
    },
  };
};

