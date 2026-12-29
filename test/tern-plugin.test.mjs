// Runs the LIT card in a headless Tern (`tern plugin test`), apart from the user's own Tern. Skipped where Tern is not
// installed. LITCLAUDE_TERN_SHOTS keeps the pictures in a folder of your choice.
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { cpSync, existsSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";

const root = fileURLToPath(new URL("..", import.meta.url));
const APP = "/Applications/Tern.app/Contents/MacOS/tern";
const tern = existsSync(APP) ? APP : "tern";
const missing = process.platform === "win32" || spawnSync(tern, ["--version"]).status !== 0;

test("the LIT card follows the focused pane and shows nothing without a good file", { skip: missing ? "Tern is not installed" : false, timeout: 120_000 }, (t) => {
  // A Unix socket path has to stay short, which the macOS temp folder is not.
  const dir = mkdtempSync("/tmp/lc-tern-");
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const state = join(dir, "state");
  mkdirSync(state);
  mkdirSync(join(dir, "config"));
  cpSync(join(root, "plugins", "litclaude", "tern"), join(dir, "plugin"), { recursive: true });
  writeFileSync(join(dir, "plugin", "config.json"), JSON.stringify({ folder: state }));

  const now = Math.floor(Date.now() / 1000);
  const record = (facts) => JSON.stringify({ version: 1, session: "s", at: now, look: "work", state: "WORK", title: "ready", helpers: [], skills: [], foot: [], ...facts });
  const work = record({
    title: "tern-hud-and-folder", done: 2, total: 5, unit: "task", next: "3. Draw the card at the foot of the window, in the colours of the terminal card", turn: now - 65, tool: { name: "Bash", at: now - 12 },
    stages: [{ name: "interview", state: "done" }, { name: "plan", state: "done" }, { name: "work 2/5", state: "now" }, { name: "review", state: "todo" }, { name: "done", state: "todo" }],
    helpers: ["executor", "librarian-researcher", "quality-reviewer", "qa-runner"].map((name, index) => ({ id: name, name, state: index === 1 ? "back" : "running", at: now - 30 * index })),
    skills: [{ id: "start-work", now: true }, { id: "lit-plan", now: false }],
    foot: [{ kind: "ctx", percent: 42, size: "1m" }, { kind: "git", text: "feat/tern-card" }, { kind: "model", text: "O5.6 [high]" }, { kind: "version", text: "v1.1.21" }],
  });
  writeFileSync(join(dir, "work.json"), work);
  // A headless Tern numbers the panes of its one tab 2, 4, 6, ...
  [
    work,
    record({ look: "turn", state: "YOUR TURN", title: "a plan with a very long title that goes on and on until nobody could read it in one line", done: 4, total: 12, waiting: "`lit approve` runs 2 steps · `lit deny` drops them", skills: [{ id: "lit-plan", now: true }] }),
    record({ title: "yesterday", at: now - 25 * 60 * 60 }),
    // Not JSON of ours: a wrong type must not reach the drawing.
    record({ title: ["x"], stages: "none" }),
  ].forEach((text, index) => writeFileSync(join(state, `${2 * (index + 1)}.json`), text));

  const env = { ...process.env, HOME: dir, TERN_CONFIG_DIR: join(dir, "config"), TERN_DAEMON_SOCKET: join(dir, "d.sock") };
  for (const name of ["TERN_PANE", "TERN_PANE_SOCKET", "TERN_WINDOW_KEY"]) delete env[name];
  const out = process.env.LITCLAUDE_TERN_SHOTS || join(dir, "shots");
  const run = spawnSync(tern, ["plugin", "test", join(dir, "plugin"), join(root, "test", "fixtures", "tern"), "--out", out], { encoding: "utf8", env, cwd: dir });
  assert.equal(run.status, 0, `${run.stdout}${run.stderr}`);
});
