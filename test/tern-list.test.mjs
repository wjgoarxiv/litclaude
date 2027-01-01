// The list of Claude chats in Tern's sidebar, in a headless Tern (`tern plugin test`) apart from the user's own: what a chat
// asks, since when, who comes next, and what outlasts a new start of the plugin. The scenes check the words, this file the
// order and the places. Skipped where Tern is not installed. LITCLAUDE_TERN_SHOTS keeps the pictures in a folder of your choice.
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { cpSync, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";

const root = fileURLToPath(new URL("..", import.meta.url));
const APP = "/Applications/Tern.app/Contents/MacOS/tern";
const tern = existsSync(APP) ? APP : "tern";
const skip = process.platform === "win32" || spawnSync(tern, ["--version"]).status !== 0 ? "Tern is not installed" : false;

const world = (t) => {
  // A Unix socket path has to stay short, which the macOS temp folder is not.
  const dir = mkdtempSync("/tmp/lc-list-");
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  for (const name of ["state", "talk", "config", "scenes"]) mkdirSync(join(dir, name));
  const plugin = join(dir, "plugin");
  cpSync(join(root, "plugins", "litclaude", "tern"), plugin, { recursive: true });
  writeFileSync(join(plugin, "config.json"), JSON.stringify({ folder: join(dir, "state") }));
  const out = process.env.LITCLAUDE_TERN_SHOTS || join(dir, "shots");
  const now = Math.floor(Date.now() / 1000);
  const record = (facts) => JSON.stringify({ version: 1, session: "s", at: now, look: "idle", state: "idle", title: "ready", helpers: [], skills: [], foot: [], ...facts });
  return {
    dir,
    now,
    record,
    chat: (pane, name, answer, facts) => {
      writeFileSync(join(dir, "talk", name), JSON.stringify(answer));
      writeFileSync(join(dir, "state", `${pane}.json`), record(facts));
    },
    edit: (file, change) => writeFileSync(join(plugin, file), change(readFileSync(join(plugin, file), "utf8"))),
    play: (scene, text = readFileSync(join(root, "test", "fixtures", "tern", `${scene}.txt`), "utf8")) => {
      const chat = (_, name) => `"${join(root, "test", "helpers", "talking-chat.sh")} '${join(dir, "talk", name)}'"`;
      writeFileSync(join(dir, "scenes", `${scene}.txt`), text.replaceAll(/"CHAT\/([^"]+)"/gu, chat));
      const env = { ...process.env, HOME: dir, TERN_CONFIG_DIR: join(dir, "config"), TERN_DAEMON_SOCKET: join(dir, "d.sock") };
      for (const name of ["TERN_PANE", "TERN_PANE_SOCKET", "TERN_WINDOW_KEY"]) delete env[name];
      const { status, stdout, stderr } = spawnSync(tern, ["plugin", "test", plugin, join(dir, "scenes"), "--out", out], { encoding: "utf8", env, cwd: dir });
      assert.equal(status, 0, `${stdout}${stderr}`);
    },
    log: () => readFileSync(join(dir, "Library", "Logs", "Tern", "tern-shot.log"), "utf8"),
    /** The parts of the list with a class, from top to bottom: their classes and their places. */
    parts: (scene, shot, name) => JSON.parse(readFileSync(join(out, scene, `${shot}.layout.json`), "utf8")).elements
      .filter(({ path, visible }) => visible && path.startsWith("aside#sidebar") && new RegExp(`>[a-z]+\\.${name}[^>]*$`, "u").test(path))
      .map(({ path, rect: [left, top, wide, high] }) => ({ is: path.split(">").at(-1).split(".").slice(2).join("."), left, right: left + wide, top, bottom: top + high })),
  };
};

test("the list says what each chat asks and since when, and the command goes round all that wait", { skip, timeout: 120_000 }, (t) => {
  const w = world(t);
  const wait = (minutes, facts) => ({ look: "turn", state: "YOUR TURN", waiting: "answer its question", at: w.now - 60 * minutes, ...facts });
  w.chat(4, "clean the build", "I found two old folders.\n\n**Shall I delete `build/old` and [the cache](https://x.test/?a=1)?**\n- yes\n- no", wait(12));
  w.chat(8, "ship the page", "Two steps are parked. Shall I go on with the rest?", wait(65, { parked: "`lit approve` runs 2 steps · `lit deny` drops them" }));
  w.chat(12, "가입 화면", "두 가지 방법이 있습니다. 지금 가입 화면의 이메일 확인 단계를 먼저 고치고 나서 비밀번호 재설정 화면과 로그인 화면도 같은 방식으로 한꺼번에 바꾸는 순서로 진행해도 괜찮을까요?", wait(3));
  w.chat(16, "fetch the data", "BLOCKED: the key is missing.", wait(1, { waiting: "it is blocked · its last answer says why" }));
  w.chat(20, "run the tests", "Shall I run them?", { look: "work", state: "WORK", turn: w.now - 300, done: 1, total: 5, blocked: 2 });
  writeFileSync(join(w.dir, "talk", "run the tests.first"), "working blocked");
  w.chat(24, "write the docs", "I begin.", { look: "work", state: "WORK", title: "docs", done: 2, total: 5, blocked: 2, foot: [{ kind: "ctx", percent: 84, size: "1m" }] });
  writeFileSync(join(w.dir, "talk", "write the docs.first"), "working");
  w.play("asks");
  assert.deepEqual(w.parts("asks", "asks", "chat").map(({ is }) => is), ["ask", "ask", "ask", "ask", "ask", "work.here"]);
  assert.equal(w.parts("asks", "asks", "full").length, 1, "only a context that is nearly full has a mark");
  // In every width a line is one row, and nothing leaves the sidebar or covers its neighbour.
  for (const shot of ["asks", "wide", "narrow"]) {
    const [says, ago, names, full, count] = ["says", "ago", "name", "full", "count"].map((name) => w.parts("asks", shot, name));
    const edge = w.parts("asks", shot, "head")[0].right;
    assert.equal(ago.length, 5);
    ago.forEach((one, k) => assert.ok(one.right <= edge && says[k].right <= one.left && says[k].right - says[k].left > 60 && says[k].bottom - says[k].top < 20, `${shot}: the question ${k} has room beside its time`));
    assert.ok(names.at(-1).right <= full[0].left && names.at(-1).right - names.at(-1).left > 20 && full[0].right <= count.at(-1).left && count.at(-1).right <= edge, `${shot}: the name, the context and the count`);
  }
  // The blocked rows of a plan stand beside its count while the whole name has room too, which the context's mark takes here.
  const [stuck, counts, lines] = ["stuck", "count", "row"].map((name) => w.parts("asks", "asks", name));
  const beside = stuck.map((fact, k) => fact.top < lines.at(k - 2).bottom - 4 && fact.left >= counts[k].right && fact.right <= lines.at(k - 2).right);
  assert.deepEqual(beside, [true, false]);
  assert.equal(new Set(lines.map(({ top, bottom }) => bottom - top)).size, 1, "every row is as high");
  const front = [1, 2, 3, 4, 5, 6].map((turn) => w.parts("asks", `turn-${turn}`, "chat").findIndex(({ is }) => is.endsWith("here")));
  assert.deepEqual(front, [0, 1, 2, 3, 4, 0]);
});

test("how a chat ended outlasts a new start of the plugin, until it is looked at, works again or closes", { skip, timeout: 120_000 }, (t) => {
  const w = world(t);
  w.chat(4, "first job", "Done.", {});
  w.chat(8, "second job", "It broke.", {});
  w.chat(12, "third job", "Shall I go on?", { look: "turn", state: "YOUR TURN", waiting: "answer its question", at: w.now - 12 * 60 });
  w.edit("window.luau", (code) => `${code}
local function kept(word)
	print(word .. tern.json.encode(tern.kv.get("crew-marks") or {}) .. ";")
end
kept("BEGUN")
tern.on("pane_closed", function()
	tern.timer(500, function()
		kept("CLOSED")
	end)
end)
`);
  w.play("needs");
  const moods = (shot) => w.parts("needs", shot, "chat").map(({ is }) => is);
  assert.deepEqual(moods("working"), ["ask", "work", "work"]);
  assert.deepEqual(moods("ended"), ["ask", "failed", "done"]);
  assert.deepEqual(moods("reloaded"), ["ask", "failed", "done"]);
  assert.deepEqual(moods("next-1"), ["ask.here", "failed", "done"]);
  assert.deepEqual(moods("next-2"), ["ask", "done", "rest.here"], "a look takes the mark away");
  assert.deepEqual(moods("next-3"), ["ask.here", "done", "rest"], "after the last look the round begins again");
  assert.deepEqual(moods("next-4"), ["ask", "rest.here", "rest"]);
  assert.deepEqual(moods("again"), ["ask", "done", "done"]);
  assert.deepEqual(moods("works"), ["ask", "done", "work"], "new work takes the mark away");
  assert.deepEqual(moods("closed"), ["done", "work"]);
  assert.match(w.log(), /BEGUN\{[^;]*failed[^;]*;/u, "the plugin did start anew while the marks stood");
  assert.deepEqual(Object.keys(JSON.parse(/CLOSED(.*?);/u.exec(w.log())[1])), ["8"], "nothing stays of a chat that closed");
});

test("the question is cut out of an answer, and a mark is a day old at most", { skip, timeout: 60_000 }, (t) => {
  const w = world(t);
  const long = `Shall I ${"change this one ".repeat(20)}now?`;
  const cases = [
    ["Done.\n\nShall I go on?", "Shall I go on?"],
    ["Two ways are open. Shall I take the first, e.g. the short one?", "Shall I take the first, e.g. the short one?"],
    ["1. **Which colour?**\n   - red\n   - blue", "Which colour?"],
    ["> Do you want _all_ of `a? b`, [here](http://x.test/?q=1)?", "Do you want all of a? b, here?"],
    ["Delete it? (y/N)", "Delete it? (y/N)"],
    ["Is it done？", "Is it done?"],
    ["먼저 고쳤습니다. 이대로 올릴까요?", "이대로 올릴까요?"],
    ["Shall I take the first way\nor the second one?", "Shall I take the first way or the second one?"],
    ["Why did it break? The key was missing.", null],
    ["## What changed?\n\nThe form.", null],
    ["```\nReally?\n```\nDone.", null],
    ["The command is `rm x?`", null],
    ["All done.", null],
    ["???", null],
    ["", null],
    [`${"x".repeat(9000)}\n가나다?`, "가나다?"],
    [long, `${long.slice(0, 78)}…`],
    [`${"가".repeat(200)}?`, `${"가".repeat(79)}…`],
  ];
  writeFileSync(join(w.dir, "cases.json"), JSON.stringify(cases.map(([answer]) => answer)));
  w.edit("window.luau", (code) => `${code}
tern.timer(300, function()
	local question, marks, told = require("./question"), require("./marks"), {}
	for k, answer in tern.json.decode(tern.fs.read("${join(w.dir, "cases.json")}")) do
		told[k] = question(answer) or false
	end
	local now, kept = os.time(), {}
	marks.put(91, "done", now - 25 * 3600)
	marks.put(92, "failed", now - 23 * 3600)
	for k, pane in { 91, 92 } do
		kept[k] = marks.of(pane, now) ~= nil
	end
	print("TOLD" .. tern.json.encode({ told = told, kept = kept }) .. "DLOT")
end)
`);
  w.play("ready", "size 800 600\nready\nwait 2500\n");
  const { told, kept } = JSON.parse(/TOLD(.*?)DLOT/u.exec(w.log())[1]);
  cases.forEach(([answer, wanted], k) => assert.equal(told[k] || null, wanted, answer.slice(0, 80)));
  assert.deepEqual(kept, [false, true]);
});

test("a list that could not be drawn is tried once more after a minute", { skip, timeout: 120_000 }, (t) => {
  const w = world(t);
  const facts = { look: "work", state: "WORK", title: "signup-page", turn: w.now };
  w.chat(4, "first job", "Hello.", facts);
  writeFileSync(join(w.dir, "whole.json"), w.record(facts));
  writeFileSync(join(w.dir, "broken.json"), w.record({ ...facts, title: "broken" }));
  w.edit("crew.luau", (code) => code.replace("for _, chat in model.chats do\n", "$&\t\t\tif string.find(chat.line or \"\", \"broken\") then error(\"no picture\") end\n"));
  w.play("broken");
  const seen = (scene, shots) => shots.map((shot) => w.parts(scene, shot, "chat").length);
  assert.deepEqual(seen("broken", ["whole", "gone", "back", "away"]), [1, 0, 1, 0]);
  // The first picture fails already.
  rmSync(join(w.dir, "scenes", "broken.txt"));
  const start = 'size 1200 780\nready\ntabs vertical\nrun "cp broken.json state/4.json" done\nagent-command "CHAT/first job"\nblock agent\nplugins expect "Ask"\nwait 2500\n';
  w.play("never", `${start}shot never\nfocus left\nrun "cp whole.json state/4.json" done\nwait 65000\nshot then\n`);
  assert.deepEqual(seen("never", ["never", "then"]), [0, 1]);
});
