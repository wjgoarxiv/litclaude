// Runs the LIT card and the status line in a headless Tern (`tern plugin test`), apart from the user's own Tern. Skipped where Tern is not
// installed. LITCLAUDE_TERN_SHOTS keeps the pictures in a folder of your choice.
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { chmodSync, cpSync, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";
import { inflateSync } from "node:zlib";

import { synthwaveRows } from "../plugins/litclaude/lib/synthwave-mark.mjs";
import { PIXEL_ROWS } from "../plugins/litclaude/lib/synthwave-rows.mjs";

const root = fileURLToPath(new URL("..", import.meta.url));
const APP = "/Applications/Tern.app/Contents/MacOS/tern";
const tern = existsSync(APP) ? APP : "tern";
const missing = process.platform === "win32" || spawnSync(tern, ["--version"]).status !== 0;

/** Where the first and the last pixel stand that differ from the one at `from`, in the row `y` of a picture. Tern writes 8 bits a colour. */
const drawnFrom = (path, y, from, to) => {
  const png = readFileSync(path);
  const [wide, depth] = [png.readUInt32BE(16), { 2: 3, 6: 4 }[png[25]]];
  const parts = [];
  for (let at = 8; at < png.length; at += 12 + png.readUInt32BE(at)) if (png.toString("latin1", at + 4, at + 8) === "IDAT") parts.push(png.subarray(at + 8, at + 8 + png.readUInt32BE(at)));
  const raw = inflateSync(Buffer.concat(parts));
  let above = Buffer.alloc(wide * depth);
  for (let line = 0; ; line += 1) {
    const start = line * (wide * depth + 1);
    const row = Buffer.from(raw.subarray(start + 1, start + 1 + wide * depth));
    for (let k = 0; k < row.length; k += 1) {
      const [a, b, c] = [k < depth ? 0 : row[k - depth], above[k], k < depth ? 0 : above[k - depth]];
      const near = [a, b, c].reduce((best, one) => (Math.abs(a + b - c - one) < Math.abs(a + b - c - best) ? one : best));
      row[k] += [0, a, b, (a + b) >> 1, near][raw[start]];
    }
    above = row;
    if (line < y) continue;
    const other = (x) => [0, 1, 2].some((k) => Math.abs(row[x * depth + k] - row[from * depth + k]) > 12);
    const all = Array.from({ length: to - from }, (_, k) => from + k).filter(other);
    return [all[0], all.at(-1) + 1];
  }
};

test("the picture in Tern has the pixels and the colours of the terminal's small one", () => {
  const source = readFileSync(join(root, "plugins", "litclaude", "tern", "mark.luau"), "utf8");
  assert.deepEqual([...source.matchAll(/^\t"(.{24})",$/gmu)].map(([, row]) => row), [...PIXEL_ROWS["B-S"]]);
  const drawn = synthwaveRows({ cols: 24, mode: "truecolor" }).join("");
  const colours = [...source.slice(source.indexOf("local COLOURS"), source.indexOf("local GLOW")).matchAll(/(?:\["(.)"\]|\b([a-z])) = "(#[0-9a-f]{6})"/gu)];
  assert.deepEqual(new Set(colours.map(([, sign, letter]) => sign ?? letter)), new Set(PIXEL_ROWS["B-S"].join("")));
  for (const [, , , hex] of colours) assert.ok(drawn.includes([1, 3, 5].map((at) => Number.parseInt(hex.slice(at, at + 2), 16)).join(";")), hex);
});

test("each chat gets its own card and status line, and one without a good file stays as Tern draws it", { skip: missing ? "Tern is not installed" : false, timeout: 120_000 }, (t) => {
  // A Unix socket path has to stay short, which the macOS temp folder is not.
  const dir = mkdtempSync("/tmp/lc-tern-");
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const [state, scenes] = ["state", "scenes"].map((name) => join(dir, name));
  for (const folder of [state, scenes, join(dir, "config")]) mkdirSync(folder);
  cpSync(join(root, "plugins", "litclaude", "tern"), join(dir, "plugin"), { recursive: true });
  // Stands in for the tern command the plugin asks who looks on: a phone does. It keeps the last sheet with a new chat in it.
  writeFileSync(join(dir, "who"), `#!/bin/sh\necho "$@" >> '${join(dir, "asked")}'\ngrep -q 'claude code' '${join(dir, "new.css")}' 2>/dev/null && cp '${join(dir, "new.css")}' '${join(dir, "kept.css")}'\necho '{"clients":[{"kind":"window","identity":{"hops":[{"method":"local"}]}},{"kind":"remote","identity":{"hops":[{"method":"local"}]}}]}'\n`);
  chmodSync(join(dir, "who"), 0o755);
  // Gives such a program up to a second of real time, or less when the sheet has what the scene waits for.
  writeFileSync(join(dir, "settle.sh"), "for k in 1 2 3 4 5 6 7 8 9 10; do grep -q \"$2\" \"$1\" 2>/dev/null && exit; sleep 0.1; done\n");
  writeFileSync(join(dir, "plugin", "config.json"), JSON.stringify({ folder: state, phone: join(dir, "phone.css"), tern: join(dir, "who") }));
  const scene = (name, folder) => writeFileSync(join(folder, `${name}.txt`), readFileSync(join(root, "test", "fixtures", "tern", `${name}.txt`), "utf8").replaceAll("FAKE_CHAT", join(root, "test", "helpers", name === "console" ? "console-chat.sh" : "fake-chat.sh")));
  scene("card", scenes);

  const now = Math.floor(Date.now() / 1000);
  const record = (facts) => JSON.stringify({ version: 1, session: "s", at: now, look: "work", state: "WORK", title: "ready", helpers: [], skills: [], foot: [], handoff: 40, ...facts });
  // A headless Tern numbers the panes of its one tab 2, 4, 6, ...; the first is the shell.
  const files = {
    2: record({ title: "a shell shows no card" }),
    4: record({
      title: "signup-page", done: 2, total: 5, unit: "task", next: "3. 오류를 <또렷하게> & \"크게\" 보여 주기", turn: now - 65, tool: { name: "Bash", at: now - 12 }, last: "lit start work",
      stages: [{ name: "interview", state: "done" }, { name: "plan", state: "done" }, { name: "work 2/5", state: "now" }, { name: "review", state: "todo" }, { name: "done", state: "todo" }], skills: [{ id: "start-work", now: true }],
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
  const show = (plugin, from) => {
    const run = spawnSync(tern, ["plugin", "test", join(dir, plugin), from, "--out", out], { encoding: "utf8", env, cwd: dir });
    assert.equal(run.status, 0, `${run.stdout}${run.stderr}`);
  };
  show("plugin", scenes);

  // From top to bottom, how much higher than the bare input each chat's part is.
  const shot = (name, from = "card") => {
    const docks = JSON.parse(readFileSync(join(out, from, `${name}.layout.json`), "utf8")).elements.filter(({ path, visible }) => visible && /\.sf-dock[^>]*$/u.test(path));
    return docks.sort((a, b) => a.rect[0] - b.rect[0] || a.rect[1] - b.rect[1]).map(({ rect }) => Math.round(rect[3]));
  };
  const others = shot("others");
  const bare = Math.min(...others);
  const [FULL, IDLE] = [8 * 20 + 14 + 6 + 3 * 20 - 16, 5 * 20 + 14 + 6 + 20 - 16]; // rows, the gaps and the lines below, less the room Tern left
  assert.deepEqual(shot("one"), [bare + FULL]);
  assert.deepEqual(shot("two"), [bare + FULL, bare + IDLE], "each chat shows its own file");
  assert.deepEqual(shot("from-the-shell"), shot("two"), "nothing jumps when the focus goes to the shell");
  assert.deepEqual(others.map((high) => high - bare).sort((a, b) => a - b), [0, IDLE, FULL].sort((a, b) => a - b), "a broken file draws nothing");
  const large = shot("large");
  assert.ok(others.every((high, chat) => Math.abs(large[chat] - high * 15 / 13) <= 2), `a larger font enlarges the card as much as the input: ${others} becomes ${large}`);
  // What moves differs from one picture to the next; a chat without news for half an hour holds still.
  const same = (one, two) => readFileSync(join(out, "card", `${one}.png`)).equals(readFileSync(join(out, "card", `${two}.png`)));
  assert.ok(!same("moves", "moves-on"), "the card moves while Claude works");
  assert.ok(same("rests", "rests-on"), "and holds still without news");
  assert.ok(Math.max(...shot("low")) - bare <= 20 + 14 + 6 + 20 - 16, "a low chat keeps one row above and one below");

  // A chat nobody has typed in: the card with the LIT picture above it, without any file. A lit prompt shows the picture once more.
  const fresh = join(dir, "fresh");
  mkdirSync(fresh);
  cpSync(join(dir, "plugin"), join(dir, "plugin-new"), { recursive: true });
  writeFileSync(join(dir, "plugin-new", "config.json"), JSON.stringify({ folder: fresh, version: "v9.9.9", phone: join(dir, "new.css"), tern: join(dir, "who") }));
  writeFileSync(join(dir, "began.json"), record({ session: "s", last: "lit fix it", lit: { name: "lit-loop", at: 0 } }).replaceAll(/"at":\d+/gu, '"at":NOW'));
  writeFileSync(join(dir, "began.sh"), "sed s/NOW/$(($(date +%s) - $1))/g began.json > fresh/4.json\n");
  const scenes3 = join(dir, "scenes3");
  mkdirSync(scenes3);
  scene("new", scenes3);
  show("plugin-new", scenes3);
  const over = (name) => shot(name, "new").at(-1) - bare;
  const [START, BEGAN] = [14 * 8 + 15 + 21 + 8, 12 * 8 + 15 + 5 + 8]; // rows of pixels, the words under them and the gap to the card
  assert.deepEqual(["new", "new-narrow", "new-low"].map(over), [IDLE + START, IDLE + 20 + START, IDLE], "a low window has no place for the picture");
  assert.deepEqual([over("began"), over("after")], [IDLE + 40 + BEGAN, IDLE + 40], "it stays for a moment");
  assert.equal(over("other"), -24, "the empty chat of another program is left alone; Tern has no room above its input");
  assert.match(readFileSync(join(dir, "kept.css"), "utf8"), /LIT · claude code[^]*litclaude v9\.9\.9/u, "a phone gets it too");

  // The phone: only the style file of the small plugin gets there.
  const [asked, sheet] = ["asked", "phone.css"].map((name) => readFileSync(join(dir, name), "utf8"));
  assert.ok(asked.split("plugin reload litclaude-phone\n").length > 2, "each change goes out at once, and only the small plugin starts again");
  assert.ok(sheet.includes("2h10m") && sheet.includes("3d6h"), "the time until each limit starts again comes from the chat's input");
  assert.ok(sheet.length < 60 * 1024, `a sheet goes over the phone's line, so it stays small: ${sheet.length}`);
  cpSync(join(root, "plugins", "litclaude", "tern-phone"), join(dir, "phone"), { recursive: true });
  cpSync(join(dir, "phone.css"), join(dir, "phone", "phone.css"));
  const scenes2 = join(dir, "scenes2");
  mkdirSync(scenes2);
  scene("phone", scenes2);
  show("phone", scenes2);
  // The new chat on a phone.
  cpSync(join(dir, "kept.css"), join(dir, "phone", "phone.css"));
  const scenes4 = join(dir, "scenes4");
  mkdirSync(scenes4);
  scene("phone-new", scenes4);
  show("phone", scenes4);
  assert.ok(shot("new", "phone-new")[0] - shot("other", "phone")[0] > START + 5 * 20 + 14, "with the picture above its card");
  // Rows of the card, the gaps, rows of the status line; a phone adds 8 px where the wide window takes some away.
  const above = (name) => shot(name, "phone")[0] - shot("other", "phone")[0];
  assert.equal(above("phone"), 9 * 20 + 14 + 6 + 4 * 20 + 8, "the chat in front has its card, with the stages in two lines and the status line in three");
  assert.equal(above("second"), 5 * 20 + 14 + 6 + 2 * 20 + 8, "the next chat has its own");
  assert.equal(above("typing"), 20 + 14 + 6 + 20 + 8, "over the keyboard one row of each is left");

  // In the Console look the card begins and ends with the input.
  writeFileSync(join(state, "4.json"), files[4]);
  const scenes5 = join(dir, "scenes5");
  mkdirSync(scenes5);
  scene("console", scenes5);
  show("plugin", scenes5);
  for (const name of ["wide", "narrow", "large"]) {
    const { elements, viewport } = JSON.parse(readFileSync(join(out, "console", `${name}.layout.json`), "utf8"));
    const box = (mark) => elements.find(({ path, visible }) => visible && mark.test(path)).rect;
    const [dock, input] = [box(/\.sf-dock[^>]*$/u), box(/\.sf-dock[^>]*>.*div\.sf\.sf-row[^>]*$/u)];
    const scale = readFileSync(join(out, "console", `${name}.png`)).readUInt32BE(16) / viewport.width;
    const [left, right] = drawnFrom(join(out, "console", `${name}.png`), Math.round((dock[1] + 50) * scale), Math.round((dock[0] + 1) * scale), Math.round((dock[0] + dock[2] - 1) * scale)).map((x) => x / scale);
    assert.ok(Math.abs(left - input[0]) <= 3 && Math.abs(right - input[0] - input[2]) <= 3, `${name}: the card goes from ${left} to ${right}, the input from ${input[0]} to ${input[0] + input[2]}`);
  }
});

test("the sidebar lists the chats of every tab with their helpers, folds, and leads to a chat", { skip: missing ? "Tern is not installed" : false, timeout: 60_000 }, (t) => {
  const dir = mkdtempSync("/tmp/lc-crew-");
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const [state, plugin, config, scenes] = ["state", "plugin", "config", "scenes"].map((name) => join(dir, name));
  for (const folder of [state, config, scenes]) mkdirSync(folder);
  cpSync(join(root, "plugins", "litclaude", "tern"), plugin, { recursive: true });
  writeFileSync(join(plugin, "config.json"), JSON.stringify({ folder: state }));
  writeFileSync(join(scenes, "crew.txt"), readFileSync(join(root, "test", "fixtures", "tern", "crew.txt"), "utf8").replaceAll("FAKE_CHAT", join(root, "test", "helpers", "fake-chat.sh")));
  const now = Math.floor(Date.now() / 1000);
  const record = (pane, facts) => writeFileSync(join(state, `${pane}.json`), JSON.stringify({ version: 1, session: "s", at: now, look: "work", state: "WORK", title: "ready", helpers: [], skills: [], foot: [], ...facts }));
  // A shell and a chat in each tab: the chats are the panes 4, 8 and 12.
  record(4, {
    title: "signup-page", done: 2, total: 5, turn: now - 700, asked: { kind: "start-work", at: now - 700 }, left: [600, 1300], skills: [{ id: "start-work", now: true }],
    helpers: ["Fix the words of the form", "Check the form on a phone", null, ...Array(5).fill("Read the docs")].map((task, k) => ({ id: `h${k}`, name: "qa-runner", task, tool: k ? "Read" : null, state: k === 2 ? "back" : "running", at: now - 100 * k })),
  });
  record(8, { look: "turn", state: "YOUR TURN", title: "release-notes", waiting: "answer its question" });
  record(12, { look: "idle", state: "idle", runs: [], wakes: false });
  const env = { ...process.env, HOME: dir, TERN_CONFIG_DIR: config, TERN_DAEMON_SOCKET: join(dir, "d.sock") };
  for (const name of ["TERN_PANE", "TERN_PANE_SOCKET", "TERN_WINDOW_KEY"]) delete env[name];
  const out = process.env.LITCLAUDE_TERN_SHOTS || join(dir, "shots");
  const run = spawnSync(tern, ["plugin", "test", plugin, scenes, "--out", out], { encoding: "utf8", env, cwd: dir });
  assert.equal(run.status, 0, `${run.stdout}${run.stderr}`);
  const seen = (name, mark) => JSON.parse(readFileSync(join(out, "crew", `${name}.layout.json`), "utf8")).elements.filter(({ path, visible }) => visible && path.startsWith("aside#sidebar") && mark.test(path)).map(({ path }) => path.split(">").at(-1));
  assert.deepEqual(seen("list", />div\.chat[^>]*$/u), ["div.chat.ask", "div.chat.work", "div.chat.rest.here"], "who waits for you comes first");
  assert.deepEqual([seen("list", />div\.helper\.runs$/u).length, seen("list", />div\.helper\.back$/u).length, seen("list", />div\.more$/u).length], [6, 0, 1], "who works comes first, and the rest is a number");
  assert.equal(seen("list", />span\.usual$/u).length, 1);
  assert.deepEqual(seen("jumped", />div\.chat[^>]*$/u), ["div.chat.ask.here", "div.chat.work", "div.chat.rest"], "a click goes to the chat");
  assert.deepEqual([seen("folded", />div\.chat[^>]*$/u).length, seen("folded", />button\.head$/u).length], [0, 1]);
});
