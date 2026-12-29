// Runs the LIT card and the status line in a headless Tern (`tern plugin test`), apart from the user's own Tern. Skipped where Tern is not
// installed. LITCLAUDE_TERN_SHOTS keeps the pictures in a folder of your choice.
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { cpSync, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";

const root = fileURLToPath(new URL("..", import.meta.url));
const APP = "/Applications/Tern.app/Contents/MacOS/tern";
const tern = existsSync(APP) ? APP : "tern";
const missing = process.platform === "win32" || spawnSync(tern, ["--version"]).status !== 0;

test("each chat gets its own card and status line, and one without a good file stays as Tern draws it", { skip: missing ? "Tern is not installed" : false, timeout: 120_000 }, (t) => {
  // A Unix socket path has to stay short, which the macOS temp folder is not.
  const dir = mkdtempSync("/tmp/lc-tern-");
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const [state, scenes] = ["state", "scenes"].map((name) => join(dir, name));
  for (const folder of [state, scenes, join(dir, "config")]) mkdirSync(folder);
  cpSync(join(root, "plugins", "litclaude", "tern"), join(dir, "plugin"), { recursive: true });
  writeFileSync(join(dir, "plugin", "config.json"), JSON.stringify({ folder: state }));
  writeFileSync(join(scenes, "card.txt"), readFileSync(join(root, "test", "fixtures", "tern", "card.txt"), "utf8").replace("FAKE_CHAT", join(root, "test", "helpers", "fake-chat.sh")));

  const now = Math.floor(Date.now() / 1000);
  const record = (facts) => JSON.stringify({ version: 1, session: "s", at: now, look: "work", state: "WORK", title: "ready", helpers: [], skills: [], foot: [], handoff: 40, ...facts });
  // A headless Tern numbers the panes of its one tab 2, 4, 6, ...; the first is the shell.
  const files = {
    2: record({ title: "a shell shows no card" }),
    4: record({
      title: "signup-page", done: 2, total: 5, unit: "task", next: "3. 오류를 <또렷하게> & \"크게\" 보여 주기", turn: now - 65, tool: { name: "Bash", at: now - 12 }, last: "lit start work",
      stages: [{ name: "plan", state: "done" }, { name: "work 2/5", state: "now" }, { name: "done", state: "todo" }], skills: [{ id: "start-work", now: true }],
      helpers: ["executor", "librarian-researcher", "quality-reviewer", "qa-runner"].map((name, index) => ({ id: name, name, state: index === 1 ? "back" : "running", at: now - 30 * index })),
      foot: [{ kind: "ctx", percent: 42, size: "1m" }, { kind: "git", text: "feat/tern-card" }, { kind: "model", text: "O5.6 [high]" }, { kind: "version", text: "v9.9.9" }],
    }),
    6: record({ look: "idle", state: "idle", note: "type `lit <task>`" }),
    8: record({ title: ["a wrong type"], stages: "none" }),
  };
  writeFileSync(join(dir, "work.json"), files[4]);
  writeFileSync(join(dir, "quiet.json"), JSON.stringify({ ...JSON.parse(files[4]), at: now - 31 * 60, turn: null, tool: null }));
  for (const [pane, text] of Object.entries(files)) writeFileSync(join(state, `${pane}.json`), text);

  const env = { ...process.env, HOME: dir, TERN_CONFIG_DIR: join(dir, "config"), TERN_DAEMON_SOCKET: join(dir, "d.sock") };
  for (const name of ["TERN_PANE", "TERN_PANE_SOCKET", "TERN_WINDOW_KEY"]) delete env[name];
  const out = process.env.LITCLAUDE_TERN_SHOTS || join(dir, "shots");
  const run = spawnSync(tern, ["plugin", "test", join(dir, "plugin"), scenes, "--out", out], { encoding: "utf8", env, cwd: dir });
  assert.equal(run.status, 0, `${run.stdout}${run.stderr}`);

  // From top to bottom, how much higher than the bare input each chat's part is.
  const shot = (name) => {
    const docks = JSON.parse(readFileSync(join(out, "card", `${name}.layout.json`), "utf8")).elements.filter(({ path, visible }) => visible && /\.sf-dock[^>]*$/u.test(path));
    return docks.sort((a, b) => a.rect[0] - b.rect[0] || a.rect[1] - b.rect[1]).map(({ rect }) => Math.round(rect[3]));
  };
  const others = shot("others");
  const bare = Math.min(...others);
  const [FULL, IDLE] = [8 * 20 + 14 + 6 + 2 * 20 - 16, 5 * 20 + 14 + 6 + 20 - 16]; // rows, the gaps and the lines below, less the room Tern left
  assert.deepEqual(shot("one"), [bare + FULL]);
  assert.deepEqual(shot("two"), [bare + FULL, bare + IDLE], "each chat shows its own file");
  assert.deepEqual(shot("from-the-shell"), shot("two"), "nothing jumps when the focus goes to the shell");
  assert.deepEqual(others.map((high) => high - bare).sort((a, b) => a - b), [0, IDLE, FULL].sort((a, b) => a - b), "a broken file draws nothing");
  // What moves differs from one picture to the next; a chat without news for half an hour holds still.
  const same = (one, two) => readFileSync(join(out, "card", `${one}.png`)).equals(readFileSync(join(out, "card", `${two}.png`)));
  assert.ok(!same("moves", "moves-on"), "the card moves while Claude works");
  assert.ok(same("rests", "rests-on"), "and holds still without news");
  assert.ok(Math.max(...shot("low")) - bare <= 20 + 14 + 6 + 20 - 16, "a low chat keeps one row above and one below");
});
