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

/** The rows of pixels of a picture. Tern writes 8 bits a colour. */
const pixels = (path) => {
  const png = readFileSync(path);
  const [wide, depth] = [png.readUInt32BE(16), { 2: 3, 6: 4 }[png[25]]];
  const parts = [];
  for (let at = 8; at < png.length; at += 12 + png.readUInt32BE(at)) if (png.toString("latin1", at + 4, at + 8) === "IDAT") parts.push(png.subarray(at + 8, at + 8 + png.readUInt32BE(at)));
  const raw = inflateSync(Buffer.concat(parts));
  const rows = [Buffer.alloc(wide * depth)];
  for (let start = 0; start < raw.length; start += wide * depth + 1) {
    const [above, row] = [rows.at(-1), Buffer.from(raw.subarray(start + 1, start + 1 + wide * depth))];
    for (let k = 0; k < row.length; k += 1) {
      const [a, b, c] = [k < depth ? 0 : row[k - depth], above[k], k < depth ? 0 : above[k - depth]];
      const near = [a, b, c].reduce((best, one) => (Math.abs(a + b - c - one) < Math.abs(a + b - c - best) ? one : best));
      row[k] += [0, a, b, (a + b) >> 1, near][raw[start]];
    }
    rows.push(row);
  }
  return { rows: rows.slice(1), depth };
};
/** Where the first and the last pixel stand that differ from the one at `from`, in the row `y` of a picture. */
const drawnFrom = (path, y, from, to) => {
  const { rows: { [y]: row }, depth } = pixels(path);
  const other = (x) => [0, 1, 2].some((k) => Math.abs(row[x * depth + k] - row[from * depth + k]) > 12);
  const all = Array.from({ length: to - from }, (_, k) => from + k).filter(other);
  return [all[0], all.at(-1) + 1];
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
  // Stands in for the tern command the plugin asks who looks on: a phone does. It keeps the last sheet with a new chat in it (every letter has its own place in a picture, so the words have no blanks there).
  writeFileSync(join(dir, "who"), `#!/bin/sh\necho "$@" >> '${join(dir, "asked")}'\ngrep -q 'claudecode' '${join(dir, "new.css")}' 2>/dev/null && cp '${join(dir, "new.css")}' '${join(dir, "kept.css")}'\necho '{"clients":[{"kind":"window","identity":{"hops":[{"method":"local"}]}},{"kind":"remote","identity":{"hops":[{"method":"local"}]}}]}'\n`);
  chmodSync(join(dir, "who"), 0o755);
  // Gives such a program up to a second of real time, or less when the sheet has what the scene waits for.
  writeFileSync(join(dir, "settle.sh"), "for k in 1 2 3 4 5 6 7 8 9 10; do grep -q \"$2\" \"$1\" 2>/dev/null && exit; sleep 0.1; done\n");
  writeFileSync(join(dir, "plugin", "config.json"), JSON.stringify({ folder: state, phone: join(dir, "phone.css"), tern: join(dir, "who") }));
  const scene = (name, folder) => writeFileSync(join(folder, `${name}.txt`), readFileSync(join(root, "test", "fixtures", "tern", `${name}.txt`), "utf8").replaceAll("FAKE_CHAT", join(root, "test", "helpers", ["console", "phone-tray"].includes(name) ? "console-chat.sh" : "fake-chat.sh")));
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

  // A row of the card and of the status line is 16.5 px high, as a cell of the terminal with Tern's own font. Tern rounds a half pixel.
  const ROW = 16.5;
  const near = (actual, expected, message) => assert.ok([actual].flat().every((high, k) => Math.abs(high - [expected].flat()[k]) <= 1) && [actual].flat().length === [expected].flat().length, `${message ?? "heights"}: ${actual} instead of ${expected}`);
  // From top to bottom, how much higher than the bare input each chat's part is.
  const shot = (name, from = "card") => {
    const docks = JSON.parse(readFileSync(join(out, from, `${name}.layout.json`), "utf8")).elements.filter(({ path, visible }) => visible && /\.sf-dock[^>]*$/u.test(path));
    return docks.sort((a, b) => a.rect[0] - b.rect[0] || a.rect[1] - b.rect[1]).map(({ rect }) => Math.round(rect[3]));
  };
  const others = shot("others");
  const bare = Math.min(...others);
  const [FULL, IDLE] = [8 * ROW + 14 + 6 + 3 * ROW - 16, 5 * ROW + 14 + 6 + ROW - 16]; // rows, the gaps and the lines below, less the room Tern left
  near(shot("one"), [bare + FULL]);
  near(shot("two"), [bare + FULL, bare + IDLE], "each chat shows its own file");
  assert.deepEqual(shot("from-the-shell"), shot("two"), "nothing jumps when the focus goes to the shell");
  near(others.map((high) => high - bare).sort((a, b) => a - b), [0, IDLE, FULL], "a broken file draws nothing");
  const large = shot("large");
  assert.ok(others.every((high, chat) => Math.abs(large[chat] - high * 15 / 13) <= 2), `a larger font enlarges the card as much as the input: ${others} becomes ${large}`);
  // What moves differs from one picture to the next; a chat without news for half an hour holds still.
  const same = (one, two) => readFileSync(join(out, "card", `${one}.png`)).equals(readFileSync(join(out, "card", `${two}.png`)));
  assert.ok(!same("moves", "moves-on"), "the card moves while Claude works");
  assert.ok(same("rests", "rests-on"), "and holds still without news");
  assert.ok(Math.max(...shot("low")) - bare <= ROW + 14 + 6 + ROW - 16 + 1, "a low chat keeps one row above and one below");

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
  const [START, BEGAN] = [14 * 8 + 2.5 + 2 * ROW + 8, 12 * 8 + 2.5 + ROW + 8]; // rows of pixels, the words under them and the gap to the card
  near(["new", "new-narrow", "new-low"].map(over), [IDLE + START, IDLE + ROW + START, IDLE], "a low window has no place for the picture, and a narrow one has the facts in two rows");
  near([over("began"), over("after")], [IDLE + 2 * ROW + BEGAN, IDLE + 2 * ROW], "it stays for a moment");
  assert.equal(over("other"), -24, "the empty chat of another program is left alone; Tern has no room above its input");
  assert.match(readFileSync(join(dir, "kept.css"), "utf8"), /LIT·claudecode[^]*litclaudev9\.9\.9/u, "a phone gets it too");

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
  // The same first chat with a background job: a phone does not show it over the input, and the line keeps its place.
  const scenes6 = join(dir, "scenes6");
  mkdirSync(scenes6);
  scene("phone-tray", scenes6);
  show("phone", scenes6);
  const { elements: parts } = JSON.parse(readFileSync(join(out, "phone-tray", "tray.layout.json"), "utf8"));
  const [part, field] = [/\.sf-dock[^>]*$/u, /\.sf-dock[^>]*>div\.sf\.sf-col[^>]*$/u].map((mark) => parts.find(({ path, visible }) => visible && mark.test(path) && !/\.sf-tray\b(?!-low)/u.test(path)).rect);
  near(part[1] + part[3] - field[1] - field[3], 6 + 5 * ROW + 12, "all rows of the status line are below the input");
  // The new chat on a phone.
  cpSync(join(dir, "kept.css"), join(dir, "phone", "phone.css"));
  const scenes4 = join(dir, "scenes4");
  mkdirSync(scenes4);
  scene("phone-new", scenes4);
  show("phone", scenes4);
  assert.ok(shot("new", "phone-new")[0] - shot("other", "phone")[0] > START + 5 * ROW + 14, "with the picture above its card");
  // Rows of the card, the gaps, rows of the status line; a phone adds 8 px where the wide window takes some away.
  const above = (name) => shot(name, "phone")[0] - shot("other", "phone")[0];
  near(above("phone"), 9 * ROW + 14 + 6 + 5 * ROW + 8, "the chat in front has its card, with the stages in two lines, and the status line in four with the last request under it");
  near(above("second"), 5 * ROW + 14 + 6 + 2 * ROW + 8, "the next chat has its own");
  near(above("typing"), ROW + 14 + 6 + ROW + 8, "over the keyboard one row of each is left");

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
    const [left, right] = drawnFrom(join(out, "console", `${name}.png`), Math.round((dock[1] + 50) * scale), Math.round((dock[0] + 1) * scale), Math.round((dock[0] + dock[2]) * scale)).map((x) => x / scale);
    assert.ok(Math.abs(left - input[0]) <= 3 && Math.abs(right - input[0] - input[2]) <= 3, `${name}: the card goes from ${left} to ${right}, the input from ${input[0]} to ${input[0] + input[2]}`);
  }
});

test("the status line stands below the input, and is one row in the middle of a pane that has the room", { skip: missing ? "Tern is not installed" : false, timeout: 120_000 }, async (t) => {
  const dir = mkdtempSync("/tmp/lc-line-");
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  for (const folder of ["state", "config", "scenes"]) mkdirSync(join(dir, folder));
  cpSync(join(root, "plugins", "litclaude", "tern"), join(dir, "plugin"), { recursive: true });
  writeFileSync(join(dir, "plugin", "config.json"), JSON.stringify({ folder: join(dir, "state") }));
  // Stands in for the user, who chooses the chat width a file names.
  const window = join(dir, "plugin", "window.luau");
  writeFileSync(window, `${readFileSync(window, "utf8")}
local function choose(cx)
	tern.timer(200, choose)
	local ok, name = pcall(tern.fs.read, "${join(dir, "state", "width")}", 1000)
	if ok and name ~= cx.settings:get("chat_width") then
		cx.settings:set_many({ chat_width = name })
	end
end
tern.timer(200, choose)
`);
  // The row of facts is 135 cells long, more than the card gets in any look but at the width Full.
  const LONG = 135 * 7.8;
  writeFileSync(join(dir, "state", "4.json"), JSON.stringify({
    version: 1, session: "s", at: Math.floor(Date.now() / 1000), look: "work", state: "WORK", title: "signup-page", helpers: [], skills: [], handoff: 40, last: "lit start work",
    stages: [{ name: "interview", state: "done" }, { name: "work", state: "now" }],
    foot: [{ kind: "ctx", percent: 42, size: "1m" }, { kind: "git", text: "feat/the-line-below-the-input" }, { kind: "model", text: "Opus 5.6 [1m] [very high]" }, { kind: "version", text: "v9.9.9" }],
  }));
  const chat = join(root, "test", "helpers", "console-chat.sh");
  writeFileSync(join(dir, "scenes", "tray.txt"), readFileSync(join(root, "test", "fixtures", "tern", "tray.txt"), "utf8").replaceAll("FAKE_CHAT", chat));
  // In each look the narrowest window with the room for one row, and one that is a little narrower. A window is 2 px wider than its pane.
  const LOOKS = [["Standard", "reader", 13], ["Standard", "reader", 18], ["Standard", "spine", 15], ["Standard", "console", 13], ["Standard", "console", 18], ["Wide", "reader", 15], ["Wide", "spine", 13], ["Full", "reader", 13], ["Full", "spine", 18]];
  let before;
  const steps = LOOKS.map(([width, look, font]) => {
    const [zoom, turn] = [font / 13, width === before ? "" : `zoom\nfocus left\nrun "printf ${width} > state/width"\nfocus right\nzoom\n`];
    before = width;
    const holds = Math.ceil((LONG + 32 + (look === "console" ? 12 : 0) + 2) * zoom) + 1;
    return `${turn}plugins run chat:${look}\nfont ${font}\n${[["one", holds], ["two", holds - 4]].map(([name, wide]) => `size ${wide} 900\nwait 1500\nshot ${width}-${look}-${font}-${name}\n`).join("")}`;
  });
  writeFileSync(join(dir, "scenes", "long.txt"), `size 1900 900\nready\nagent-command "${chat}"\nblock agent\nplugins expect "Ask"\nzoom\nwait 2500\nshot wide\nsize 500 900\nwait 1500\nshot narrow\n${steps.join("")}zoom\nfocus left\nrun "printf Standard > state/width" done\n`);
  const env = { ...process.env, HOME: dir, TERN_CONFIG_DIR: join(dir, "config"), TERN_DAEMON_SOCKET: join(dir, "d.sock") };
  for (const name of ["TERN_PANE", "TERN_PANE_SOCKET", "TERN_WINDOW_KEY"]) delete env[name];
  const out = process.env.LITCLAUDE_TERN_SHOTS || join(dir, "shots");
  const run = spawnSync(tern, ["plugin", "test", join(dir, "plugin"), join(dir, "scenes"), "--out", out], { encoding: "utf8", env, cwd: dir });
  assert.equal(run.status, 0, `${run.stdout}${run.stderr}`);
  // In px before the zoom: how high the part under the input is, and of the first row drawn there how long it is, how much of the pane
  // is free at its two ends, how far it begins from the card and how far its middle is from the input's.
  const line = (from, name, zoom = 1) => {
    const { elements, viewport } = JSON.parse(readFileSync(join(out, from, `${name}.layout.json`), "utf8"));
    const box = (mark) => elements.find(({ path, visible }) => visible && mark.test(path) && !/\.sf-tray-(?:card|dotted)/u.test(path)).rect;
    const [pane, dock, editor, row] = [box(/\.tn-body$/u), box(/\.sf-dock[^>]*$/u), box(/\.sf-dock[^>]*>div\.sf\.sf-col[^>]*$/u), box(/\.sf-dock[^>]*>.*div\.sf\.sf-row[^>]*$/u)];
    // The Reader look draws the input as the box around its row, the others give that box the whole width.
    const input = editor[2] < dock[2] ? editor : row;
    const under = editor[1] + editor[3];
    const { rows, depth } = pixels(join(out, from, `${name}.png`));
    const scale = rows[0].length / depth / viewport.width;
    const [first, last] = [pane[0] + 4, pane[0] + pane[2] - 4].map((x) => Math.round(x * scale));
    const drawn = (y) => {
      const pixel = rows[Math.round(y * scale)];
      const all = [];
      for (let x = first; x < last; x += 1) if ([0, 1, 2].some((k) => Math.abs(pixel[x * depth + k] - pixel[first * depth + k]) > 40)) all.push(x / scale);
      return all;
    };
    const card = drawn(dock[1] + 1.5 * 16.5 * zoom)[0];
    let facts = [];
    for (let y = under + 4 * zoom; facts.length === 0 && y < dock[1] + dock[3] - 8; y += 1) if (drawn(y).length > 0) facts = Array.from({ length: 24 }, (_, k) => drawn(y + k * zoom / 2)).flat();
    const [left, right] = [Math.min(...facts), Math.max(...facts)];
    return { foot: (dock[1] + dock[3] - under) / zoom, long: (right - left) / zoom, free: [(left - pane[0]) / zoom, (pane[0] + pane[2] - right) / zoom], left: (left - card) / zoom, middle: ((left + right) / 2 - input[0] - input[2] / 2) / zoom };
  };
  const about = (actual, expected, room, message) => assert.ok(Math.abs(actual - expected) <= room, `${message}: ${actual} instead of ${expected}`);
  await t.test("below the input of a chat with a background job, in each look and in a low window", () => {
    for (const [name, rows] of [["reader", 2], ["spine", 2], ["console", 2], ["low", 1]]) {
      const { foot } = line("tray", name);
      assert.ok(foot >= 6 + rows * 16.5 - 1 && foot < 6 + rows * 16.5 + 15, `${name}: ${foot} px under the input for ${rows} rows`);
    }
  });
  await t.test("one row where 16 px stay free at both ends, else two that begin with the card", () => {
    const one = line("long", "wide");
    assert.ok(one.foot < 6 + 2 * 16.5 + 15, `a wide pane has the facts in one row, over the last request: ${one.foot}`);
    about(one.long, LONG, 3, "with all of them");
    about(line("long", "narrow").left, 0, 1, "a narrow pane has them in many rows");
    for (const [width, look, font] of LOOKS) {
      const [name, zoom] = [`${width}-${look}-${font}`, font / 13];
      const [full, less] = ["one", "two"].map((rows) => line("long", `${name}-${rows}`, zoom));
      about(full.long, LONG, 3, `${name}: a row with all the facts`);
      about(full.middle, 0, 2, `${name}: its middle is the input's`);
      assert.ok(Math.min(...full.free) >= 15.5 && Math.min(...full.free) <= 20, `${name}: free at the ends: ${full.free}`);
      about(less.foot - full.foot, 16.5, 1, `${name}: a narrower pane has one more row`);
      about(less.left, 0, 1, `${name}: which begins with the card`);
    }
  });
});

test("the card, the status line and the list take the font of the user's terminal, whatever its name is, on the grid of its cells", { skip: missing ? "Tern is not installed" : false, timeout: 90_000 }, (t) => {
  const dir = mkdtempSync("/tmp/lc-font-");
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  for (const folder of ["state", "config", "scenes"]) mkdirSync(join(dir, folder));
  cpSync(join(root, "plugins", "litclaude", "tern"), join(dir, "plugin"), { recursive: true });
  writeFileSync(join(dir, "plugin", "config.json"), JSON.stringify({ folder: join(dir, "state") }));
  // What a user may have typed in Tern's settings, and the fonts a picture gets for it.
  const NAMES = [
    ["Courier New", "'Courier New'"],
    ["Menlo", "'Menlo'"],
    [`O'Hara <&> ")" Mono, Menlo`, "'Menlo'"],
    [`O'Hara <&>;) #1 Mono, "Menlo"`, `"O'Hara <&>;) #1 Mono", 'Menlo'`],
    ["Back\\slash, 'Courier New' ,, monospace", "'Courier New', monospace"],
    ["", null],
  ];
  // Stands in for the user, who chooses the font a file names; and tells in Tern's log what the pictures are made of then.
  const window = join(dir, "plugin", "window.luau");
  writeFileSync(window, `${readFileSync(window, "utf8")}
local chosen
local function choose(cx)
	tern.timer(200, choose)
	local ok, name = pcall(tern.fs.read, "${join(dir, "state", "font")}", 1000)
	if ok and name and name ~= chosen then
		chosen = name
		cx.settings:set_many({ font_family = name })
		local size = fit.read(cx.settings)
		local m = { look = "idle", state = "idle", title = "가나 ab", helpers = {}, more = 0, foot = {}, hud = { last = "다시 <go> & \\"run\\"" }, fit = size }
		local _, pictures = card.chat(".x", m, "x", {})
		print("MADE" .. tern.json.encode({ name = name, face = size.face, left = pictures[1], hud = pictures[3], night = (select(2, card.night("work", "dark", size.face))) }) .. "EDAM")
	end
end
tern.timer(200, choose)
`);
  writeFileSync(join(dir, "state", "4.json"), JSON.stringify({ version: 1, session: "s", at: Math.floor(Date.now() / 1000), look: "idle", state: "idle", title: "ready", helpers: [], skills: [], foot: [], note: "type `lit <task>`", last: "lit fix it" }));
  NAMES.forEach(([name], k) => writeFileSync(join(dir, `font${k}`), name));
  const steps = NAMES.map((_, k) => `run "cp font${k} state/font"\nwait 2500\nshot f${k}\n`).join("");
  writeFileSync(join(dir, "scenes", "font.txt"), `size 1500 600\nready\ntabs vertical\nagent-command "${join(root, "test", "helpers", "fake-chat.sh")}"\nblock agent\nplugins expect "Ask"\nfocus left\n${steps}`);
  const env = { ...process.env, HOME: dir, TERN_CONFIG_DIR: join(dir, "config"), TERN_DAEMON_SOCKET: join(dir, "d.sock") };
  for (const name of ["TERN_PANE", "TERN_PANE_SOCKET", "TERN_WINDOW_KEY"]) delete env[name];
  const run = spawnSync(tern, ["plugin", "test", join(dir, "plugin"), join(dir, "scenes"), "--out", join(dir, "shots")], { encoding: "utf8", env, cwd: dir });
  assert.equal(run.status, 0, `${run.stdout}${run.stderr}`);
  // What Tern shows: the card stands at the top of the chat's part, the last request at its foot. Nothing moves in them.
  const seen = NAMES.map((_, k) => {
    const { elements, viewport } = JSON.parse(readFileSync(join(dir, "shots", "font", `f${k}.layout.json`), "utf8"));
    const box = (mark) => elements.find(({ path, visible }) => visible && mark.test(path)).rect;
    const { rows, depth } = pixels(join(dir, "shots", "font", `f${k}.png`));
    const scale = (rows[0].length / depth) / viewport.width;
    const part = ([left, top, wide, high]) => Buffer.concat(rows.slice(Math.round(top * scale), Math.round((top + high) * scale)).map((row) => row.subarray(Math.round(left * scale) * depth, Math.round((left + wide) * scale) * depth))).toString("latin1");
    const [left, top, wide, high] = box(/\.sf-dock[^>]*$/u);
    return { card: part([left, top, wide, 5 * 16.5]), "status line": part([left, top + high - 16, wide, 16]), list: part(box(/\.lit$/u)) };
  });
  for (const name of ["card", "status line", "list"]) {
    const [courier, menlo, broken, , list, none] = seen.map((one) => one[name]);
    assert.ok(courier !== menlo && courier !== none, `the ${name} is drawn again when the font changes`);
    assert.ok(broken === menlo && list === courier, `the ${name} takes the first font of a list that can be used`);
  }
  const log = readFileSync(join(dir, "Library", "Logs", "Tern", "tern-shot.log"), "utf8");
  assert.doesNotMatch(log, /cannot load CSS image/u);
  const made = [...log.matchAll(/MADE(.*?)EDAM/gu)].map(([, text]) => JSON.parse(text));
  const text = (mark) => mark.replaceAll("&lt;", "<").replaceAll("&gt;", ">").replaceAll("&quot;", '"').replaceAll("&apos;", "'").replaceAll("&amp;", "&");
  for (const [name, face] of NAMES) {
    const one = made.find((each) => each.name === name);
    assert.equal(one?.face ?? null, face);
    for (const url of [one.left, one.hud, one.night]) {
      assert.match(url, /^url\("data:image\/svg\+xml,[^"\\\n#]*"\)$/u, "one string of a sheet");
      const svg = decodeURIComponent(url.slice(24, -2));
      assert.match(svg, /^(?:<\/?[a-z]+(?: [\w:-]+='[^'<>]*')*\/?>|[^<>&]|&(?:amp|lt|gt|quot|apos);)+$/u, "well-formed for any name");
      assert.ok(text(svg.match(/font-family='([^']*)'/u)[1]).startsWith(face ? `${face}, ` : "Ioskeley Mono Term"));
    }
  }
  // Every letter has the place of its cell: 7.8 px each, two for Hangul, which stands in their middle.
  const places = (url, words) => {
    const [, list] = decodeURIComponent(url).match(new RegExp(`x='([^']*)'>${words}</text>`, "u"));
    return list.split(" ").map((x) => Number(x) / 7.8);
  };
  const cells = (list, from, middle) => list.forEach((x, k) => assert.ok(Math.abs(x - from[k] - (k < 2 ? middle : 0)) < 0.02, `${list}`));
  cells(places(made[0].left, "가나ab"), [14, 16, 19, 20].map((cell) => cell - 3.5 / 7.8), 1.3 / 7.8);
  cells(places(made[0].hud, "다시&lt;go&gt;&amp;&quot;run&quot;"), [3, 5, 8, 9, 10, 11, 13, 15, 16, 17, 18, 19], 1.3 / 7.8);
});

test("a card says its chat's fire word while no tool runs, and thinking without one", { skip: missing ? "Tern is not installed" : false, timeout: 60_000 }, (t) => {
  const dir = mkdtempSync("/tmp/lc-word-");
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  for (const folder of ["state", "config", "scenes"]) mkdirSync(join(dir, folder));
  cpSync(join(root, "plugins", "litclaude", "tern"), join(dir, "plugin"), { recursive: true });
  writeFileSync(join(dir, "plugin", "config.json"), JSON.stringify({ folder: join(dir, "state") }));
  // Tells in Tern's log what the live step of each card is made of.
  const window = join(dir, "plugin", "window.luau");
  const code = readFileSync(window, "utf8");
  const sheet = 'tern.css("clock", live)';
  assert.ok(code.includes(sheet));
  writeFileSync(window, code.replace(sheet, `${sheet} print("LIVE" .. tern.json.encode(live) .. "EVIL")`));
  const now = Math.floor(Date.now() / 1000);
  const record = (name, facts) => writeFileSync(join(dir, name), JSON.stringify({ version: 1, session: "s", at: now, look: "work", state: "WORK", title: "ready", turn: now, helpers: [], skills: [], foot: [], ...facts }));
  record("state/4.json", { word: "IGNITING" });
  record("state/6.json", { word: "ROASTING" });
  record("tool.json", { word: "IGNITING", tool: { name: "Bash", at: now } });
  record("old.json", {});
  const chat = `agent-command "${join(root, "test", "helpers", "fake-chat.sh")}"\nblock agent\nplugins expect "Ask"\n`;
  writeFileSync(join(dir, "scenes", "word.txt"), `size 1700 800\nready\n${chat}${chat}focus left\nfocus left\nwait 2500\nshot words\nrun "cp tool.json state/4.json; cp old.json state/6.json" done\nwait 2500\nshot others\n`);
  const env = { ...process.env, HOME: dir, TERN_CONFIG_DIR: join(dir, "config"), TERN_DAEMON_SOCKET: join(dir, "d.sock") };
  for (const name of ["TERN_PANE", "TERN_PANE_SOCKET", "TERN_WINDOW_KEY"]) delete env[name];
  const run = spawnSync(tern, ["plugin", "test", join(dir, "plugin"), join(dir, "scenes"), "--out", process.env.LITCLAUDE_TERN_SHOTS || join(dir, "shots")], { encoding: "utf8", env, cwd: dir });
  assert.equal(run.status, 0, `${run.stdout}${run.stderr}`);
  const log = readFileSync(join(dir, "Library", "Logs", "Tern", "tern-shot.log"), "utf8");
  const live = new Set([...log.matchAll(/--lit-tool: \\+"\S+ (\S+) \d+:\d\d\\+"/gu)].map(([, name]) => name));
  assert.deepEqual(live, new Set(["IGNITING", "ROASTING", "Bash", "thinking"]), "each chat its own word; a tool goes before it; an older file has none");
});

test("a card says how many rows of its plan are blocked where the count and the next row keep their room", { skip: missing ? "Tern is not installed" : false, timeout: 90_000 }, (t) => {
  const dir = mkdtempSync("/tmp/lc-blocked-");
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  for (const folder of ["state", "config", "scenes"]) mkdirSync(join(dir, folder));
  cpSync(join(root, "plugins", "litclaude", "tern"), join(dir, "plugin"), { recursive: true });
  writeFileSync(join(dir, "plugin", "config.json"), JSON.stringify({ folder: join(dir, "state") }));
  const record = { version: 1, session: "s", at: Math.floor(Date.now() / 1000), look: "work", state: "WORK", title: "signup-page", done: 3, total: 22, unit: "task", next: "4. Show the errors of the form beside its fields", helpers: [], skills: [{ id: "start-work", now: true }], foot: [{ kind: "ctx", percent: 45, size: "200k" }] };
  const cases = {
    long: { ...record, blocked: 18 },
    short: { ...record, blocked: 18, next: "4. b" },
    asks: { ...record, blocked: 18, next: null, waiting: "answer its question" },
    under: { ...record, blocked: 18, next: null, note: "↳ lit-brainstorm · back: lit continue" },
    none: { ...record, blocked: 0 },
    wrong: { ...record, blocked: "18" },
    before: record,
  };
  writeFileSync(join(dir, "state", "cases"), JSON.stringify(cases));
  // Tells in Tern's log the letters of the pictures, each of which has its own place.
  const window = join(dir, "plugin", "window.luau");
  writeFileSync(window, `${readFileSync(window, "utf8")}
local cases = {}
local function draw_case()
	local one = table.remove(cases)
	if not one then
		return
	end
	local m = facts.of(one.record, os.time(), function() return {} end) :: any
	m.phone, m.fit = one.phone or nil, if one.phone then nil else fit.of("Reader", "Standard", 13)
	local css, pictures = card.chat(".x", m, "x", {})
	local words, high = {}, string.match(pictures[1], "height='([%d.]+)'")
	for k, picture in pictures do
		local texts = {}
		for text in string.gmatch(picture, "<text[^>]*>[^<]*") do
			table.insert(texts, text)
		end
		words[k] = table.concat(texts)
	end
	-- The left picture and the one a narrower chat has, the width where they change, and the widest chat without the sunset.
	local lefts, dusk = {}, 0
	for left in string.gmatch(css, "%-%-lit%-left: var%(%-%-lit%-p(%d+)%)") do
		table.insert(lefts, tonumber(left))
	end
	for wide in string.gmatch(css, "@container lit %(width < (%d+)px%) { [^{}]*{ display: none; } }") do
		dusk = math.max(dusk, tonumber(wide) :: number)
	end
	print("MADE" .. tern.json.encode({ name = one.name, phone = one.phone, words = words, high = high, size = #css, lefts = lefts, turn = string.match(css, "@container lit %(width < (%d+)px%) { [^{}]*{ %-%-lit%-left"), dusk = dusk }) .. "EDAM")
	tern.timer(100, draw_case) -- one card at a time: Tern stops a plugin that takes long
end
tern.timer(100, function()
	for name, record in tern.json.decode(tern.fs.read("${join(dir, "state", "cases")}", 10000)) do
		for _, phone in { false, true } do
			table.insert(cases, { name = name, record = record, phone = phone })
		end
	end
	tern.timer(100, draw_case)
end)
`);
  writeFileSync(join(dir, "state", "4.json"), JSON.stringify(cases.long));
  writeFileSync(join(dir, "scenes", "blocked.txt"), `size 1700 900\nready\nagent-command "${join(root, "test", "helpers", "fake-chat.sh")}"\nblock agent\nplugins expect "Ask"\nfocus left\nwait 2500\nshot wide\nsize 900 900\nwait 1500\nshot narrow\n`);
  const env = { ...process.env, HOME: dir, TERN_CONFIG_DIR: join(dir, "config"), TERN_DAEMON_SOCKET: join(dir, "d.sock") };
  for (const name of ["TERN_PANE", "TERN_PANE_SOCKET", "TERN_WINDOW_KEY"]) delete env[name];
  const out = process.env.LITCLAUDE_TERN_SHOTS || join(dir, "shots");
  const run = spawnSync(tern, ["plugin", "test", join(dir, "plugin"), join(dir, "scenes"), "--out", out], { encoding: "utf8", env, cwd: dir });
  assert.equal(run.status, 0, `${run.stdout}${run.stderr}`);
  const log = readFileSync(join(dir, "Library", "Logs", "Tern", "tern-shot.log"), "utf8");
  const made = new Map([...log.matchAll(/MADE(.*?)EDAM/gu)].map(([, text]) => JSON.parse(text)).map((one) => [`${one.name}${one.phone ? " on a phone" : ""}`, one]));
  assert.deepEqual([...made.keys()].sort(), Object.keys(cases).flatMap((name) => [name, `${name} on a phone`]).sort(), "every card was drawn");
  // The row of the task in the pictures that have one: its letters from left to right, one blank where cells are free.
  const rows = (name, from = 0) => made.get(name).words.slice(from).flatMap((text) => {
    const lines = new Map();
    for (const [, about, words] of text.matchAll(/<text([^>]*)>([^<]*)/gu)) {
      const [x, y] = ["x", "y"].map((key) => new RegExp(` ${key}='([^']*)'`, "u").exec(about)[1]);
      const places = x.split(" ").map(Number);
      const letters = places.length > 1 ? [...words] : [words];
      lines.set(y, [...(lines.get(y) ?? []), ...letters.map((letter, k) => [places[k], letter])]);
    }
    return [...lines.values()].map((line) => line.sort(([a], [b]) => a - b).map(([at, letter], k, all) => (k && at - all[k - 1][0] > 8.5 ? " " : "") + letter).join("")).filter((line) => line.startsWith("task "));
  });
  assert.match(rows("long")[0], /^task 3\/22 · 18 blocked · next 4\. Show the errors/u);
  assert.match(rows("short")[0], /^task 3\/22 · 18 blocked · next 4\. b$/u);
  assert.match(rows("asks")[0], /^task 3\/22 · 18 blocked · answer its question$/u);
  assert.match(rows("under")[0], /^task 3\/22 · 18 blocked · ↳ lit-brainstorm · back: lit continue$/u);
  // The row takes 61 cells with 16 of the title, and two stay free: 492 px; a card is 52 px narrower than its pane. Under that width
  // the chat has the row it has without blocked ones, and the sunset stays away from words that need its place.
  const { lefts, turn, dusk } = made.get("long");
  assert.deepEqual([lefts.map((left) => rows("long", left)[0]), Number(turn)], [[rows("long")[0], rows("before")[0], rows("long")[0], rows("before")[0]], 544]);
  assert.ok(dusk > 99_999 && made.get("short").dusk < 760 && made.get("before").dusk < 760, "a card has at most 92 cells, so no chat is wide enough for the long title and the sunset");
  assert.match(rows("long on a phone")[0], /^task 3\/22 · 4\. Show the errors/u);
  assert.match(rows("short on a phone")[0], /^task 3\/22 · 18 blocked · 4\. b$/u);
  for (const phone of ["", " on a phone"]) {
    const before = made.get(`before${phone}`);
    for (const name of ["none", "wrong"]) assert.deepEqual({ ...made.get(name + phone), name: "before" }, before, `${name}${phone}: the card is the same as before`);
    for (const name of ["long", "short", "asks", "under"]) assert.equal(made.get(name + phone).high, before.high, `${name}${phone}: the card is as high`);
  }
});

test("the sidebar lists the chats of every tab with their helpers, folds, and leads to a chat", { skip: missing ? "Tern is not installed" : false, timeout: 60_000 }, (t) => {
  const dir = mkdtempSync("/tmp/lc-crew-");
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const [state, plugin, config, scenes] = ["state", "plugin", "config", "scenes"].map((name) => join(dir, name));
  for (const folder of [state, config, scenes]) mkdirSync(folder);
  cpSync(join(root, "plugins", "litclaude", "tern"), plugin, { recursive: true });
  writeFileSync(join(plugin, "config.json"), JSON.stringify({ folder: state }));
  // Tern finds the stand-in chats idle at about the time of the first picture; here the files alone tell who works.
  const code = readFileSync(join(plugin, "window.luau"), "utf8");
  const told = ["states[ev.pane] = ev.new", "states[agent.pane] = agent.state"];
  assert.ok(told.every((line) => code.includes(line)));
  writeFileSync(join(plugin, "window.luau"), told.reduce((text, line) => text.replace(line, ""), code));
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
