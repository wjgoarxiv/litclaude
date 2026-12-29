import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdirSync, mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { after, describe, it } from "node:test";
import { micro, standard } from "../plugins/litclaude/lib/lit-mark.mjs";
import { synthwaveRows } from "../plugins/litclaude/lib/synthwave-mark.mjs";
import { MONO_ROWS } from "../plugins/litclaude/lib/synthwave-rows.mjs";

const root = fileURLToPath(new URL("..", import.meta.url));
const hookPath = join(root, "plugins/litclaude/bin/litclaude-hook.js");
const version = JSON.parse(readFileSync(join(root, "package.json"), "utf8")).version;
const scratch = mkdtempSync(join(tmpdir(), "hook-banner-"));
after(() => rmSync(scratch, { recursive: true, force: true }));

const ESC = "\x1b";
const strip = (text) => text.replace(/\x1b\[[\d;]*m/gu, "");
// The flame emoji takes two terminal cells.
const cells = (text) => [...strip(text)].reduce((sum, glyph) => sum + (glyph === "🔥" ? 2 : 1), 0);
const widest = (message) => Math.max(...message.split("\n").map(cells));

const env = (extra = {}) => {
  const base = { ...process.env, LANG: "en_US.UTF-8", LC_ALL: "en_US.UTF-8", TERM: "xterm-256color", COLORTERM: "truecolor", LITCLAUDE_NO_AUTO_UPDATE: "1" };
  delete base.NO_COLOR;
  delete base.CI;
  delete base.LC_CTYPE;
  // The hook reads the status line's two colour switches too; a shell that exports either must not change these tests.
  delete base.LITCLAUDE_HUD_COLOR_DEPTH;
  delete base.LITCLAUDE_HUD_NO_COLOR;
  // Nor may the chat this suite happens to run in.
  delete base.CLAUDE_CODE_ENTRYPOINT;
  return { ...base, ...extra };
};
const colour = () => env();
const mono = () => env({ NO_COLOR: "1" });
const noBlocks = () => env({ LANG: "C", LC_ALL: "C" });

let counter = 0;
const run = (event, input, environment) => {
  const cwd = mkdtempSync(join(scratch, "project-"));
  mkdirSync(join(cwd, ".git"));
  counter += 1;
  const result = spawnSync(process.execPath, [hookPath, event], {
    cwd, env: environment, encoding: "utf8", input: JSON.stringify({ cwd, session_id: `banner-${process.pid}-${counter}`, ...input }),
  });
  assert.equal(result.status, 0, result.stderr);
  return JSON.parse(result.stdout);
};
const sessionStart = (environment) => run("session-start", { source: "startup" }, environment);
const activation = (environment, prompt = "lit plan the update") => run("user-prompt-submit", { prompt }, environment);

const versionRow = (width) => {
  const line = `litclaude v${version}`;
  return `${" ".repeat(Math.max(0, Math.floor((width - line.length) / 2)))}${line}`;
};
const label = "🔥 LIT IGNITED · lit-plan 🔥";
const count = (text, needle) => text.split(needle).length - 1;

describe("session-start banner draws the sunset mark", () => {
  it("in colour: the 24-wide mark, then the version row, and no Ignition row", () => {
    const { systemMessage } = sessionStart(colour());
    assert.equal(systemMessage, `\n${[...synthwaveRows({ cols: 24, mode: "truecolor" }), versionRow(24)].join("\n")}`);
    assert.ok(systemMessage.startsWith("\n"));
    assert.ok(systemMessage.includes(ESC));
    assert.ok(systemMessage.endsWith(`litclaude v${version}`));
    for (const row of standard) assert.ok(!strip(systemMessage).includes(row.trimEnd()) || row.trim() === "", `Ignition row ${row}`);
  });

  it("draws the 256-colour palette when the terminal has no truecolor", () => {
    const { systemMessage } = sessionStart(env({ COLORTERM: "" }));
    assert.equal(systemMessage, `\n${[...synthwaveRows({ cols: 24, mode: "256" }), versionRow(24)].join("\n")}`);
    assert.ok(!/[34]8;2;/u.test(systemMessage));
  });

  it("NO_COLOR draws the mono glyph scene with no escape byte", () => {
    const { systemMessage } = sessionStart(mono());
    assert.ok(!systemMessage.includes(ESC));
    assert.equal(systemMessage, `\n${[...synthwaveRows({ cols: 24, mode: "mono" }), versionRow(24)].join("\n")}`);
    for (const row of MONO_ROWS["B-S"]) assert.ok(systemMessage.includes(row), row);
  });

  it("blocks unsupported keeps the single word LIT, with or without colour and with an unset locale", () => {
    const unsetLocale = env({ LANG: "", LC_ALL: "", LC_CTYPE: "" });
    for (const environment of [noBlocks(), env({ ...noBlocks(), NO_COLOR: "1" }), unsetLocale, env({ TERM: "dumb" })]) {
      const { systemMessage } = sessionStart(environment);
      assert.equal(systemMessage, `\nLIT\nlitclaude v${version}`);
    }
  });

  it("the banner fills the 24-cell mark exactly and no row is wider, in any colour form", () => {
    for (const environment of [colour(), mono()]) {
      const message = sessionStart(environment).systemMessage;
      assert.equal(widest(message), 24);
      for (const row of message.split("\n")) assert.ok(cells(row) <= 24, row);
    }
  });
});

describe("activation banner draws a compact sunset mark", () => {
  it("in colour: letters and sun down to the horizon, then the label", () => {
    const { systemMessage } = activation(colour());
    const rows = systemMessage.split("\n");
    const art = synthwaveRows({ cols: 24, mode: "truecolor" });
    assert.equal(rows[0], "");
    assert.deepEqual(rows.slice(1, 7), art.slice(0, 6), "letters, sun and horizon");
    assert.equal(strip(rows[7]), label);
    assert.equal(rows.length, 8, "no grid row and no tagline");
    assert.ok(!systemMessage.includes(art[6]), "grid row absent");
    assert.ok(!strip(systemMessage).includes("claude code"), "tagline absent");
    assert.equal(count(strip(systemMessage), "LIT IGNITED · lit-plan"), 1);
    for (const row of micro) assert.ok(!systemMessage.includes(row.trimEnd()), `micro row ${row}`);
    assert.match(rows[7], /\x1b\[1m\x1b\[38;2;/u, "the label keeps its gradient paint");
  });

  // The label follows the status line's depth decision (hudColorDepth) and the art follows COLORTERM (lib/lit-mark.mjs
  // colorMode) unless LITCLAUDE_HUD_COLOR_DEPTH forces a depth. A terminal that announces 256 colours only (TERM names
  // 256color, nothing says truecolor) gets no 24-bit escape; the tests below pin that and the cases that keep 24-bit.
  const noTruecolor = () => env({ COLORTERM: "", TERM_PROGRAM: "", WT_SESSION: "", WSL_DISTRO_NAME: "", WSL_INTEROP: "", TERM: "xterm-256color" });
  const escapes = (text) => [...text.matchAll(/\x1b\[([\d;]*)m/gu)].map((match) => match[1]);

  it("on 256 colours the label draws the same gradient with 38;5 codes and no 24-bit escape anywhere", () => {
    const { systemMessage } = activation(noTruecolor());
    const rows = systemMessage.split("\n");
    assert.ok(!/[34]8;2;/u.test(systemMessage), "no 24-bit escape in the whole banner");
    assert.equal(strip(rows[7]), label, "the label text is unchanged");
    assert.match(rows[7], /\x1b\[1m\x1b\[38;5;\d+m/u, "the label keeps its bold gradient paint, in 256-colour codes");
    const codes = new Set(escapes(rows[7]).filter((code) => code.startsWith("38;5;")));
    assert.ok(codes.size >= 5, `a gradient, not one flat colour (${codes.size} distinct codes)`);
    assert.ok([...codes].every((code) => Number(code.slice(5)) >= 16 && Number(code.slice(5)) <= 255), "codes are xterm palette entries");
    assert.deepEqual(rows.slice(1, 7), synthwaveRows({ cols: 24, mode: "256" }).slice(0, 6), "the art is the 256-colour art");
    assert.ok(widest(systemMessage) <= 44);
  });

  it("keeps the 24-bit label wherever the product's own detection says truecolor, with or without COLORTERM", () => {
    for (const environment of [colour(), env({ COLORTERM: "", WT_SESSION: "abc" }), env({ COLORTERM: "", TERM_PROGRAM: "WezTerm" }), env({ COLORTERM: "", WSL_DISTRO_NAME: "Ubuntu" }), env({ COLORTERM: "", TERM: "xterm-direct" })]) {
      assert.match(activation(environment).systemMessage.split("\n")[7], /\x1b\[1m\x1b\[38;2;/u);
    }
  });

  // The label follows the status line's one depth decision (hudColorDepth): 24-bit unless the terminal says 256 colours
  // (TERM names 256color, or LITCLAUDE_HUD_COLOR_DEPTH=256). A terminal that drops COLORTERM and announces nothing else
  // (kitty, alacritty or foot over ssh, TERM=xterm, no TERM) keeps the released 24-bit label.
  const noSignal = (term) => {
    const environment = env({ COLORTERM: "", TERM_PROGRAM: "", WT_SESSION: "", WSL_DISTRO_NAME: "", WSL_INTEROP: "" });
    if (term === undefined) delete environment.TERM;
    else environment.TERM = term;
    return environment;
  };
  const labelRow = (environment) => activation(environment).systemMessage.split("\n")[7];

  it("keeps the released 24-bit label where COLORTERM is dropped and the terminal does not say 256 colours", () => {
    for (const term of [undefined, "xterm", "xterm-kitty", "alacritty", "foot", "screen"]) {
      assert.match(labelRow(noSignal(term)), /\x1b\[1m\x1b\[38;2;/u, `TERM=${term ?? "(unset)"}`);
    }
  });

  it("draws the 256-colour label only when TERM names 256color or the depth override says 256", () => {
    for (const term of ["xterm-256color", "screen-256color", "tmux-256color"]) {
      assert.match(labelRow(noSignal(term)), /\x1b\[1m\x1b\[38;5;/u, `TERM=${term}`);
      assert.ok(!/38;2;/u.test(labelRow(noSignal(term))), `TERM=${term} has no 24-bit label`);
    }
    for (const override of ["256", "256color", "ansi256"]) {
      const { systemMessage } = activation(env({ LITCLAUDE_HUD_COLOR_DEPTH: override }));
      assert.ok(!/[34]8;2;/u.test(systemMessage), `override ${override}: no 24-bit escape anywhere, art included, even with COLORTERM=truecolor`);
      assert.match(systemMessage.split("\n")[7], /\x1b\[38;5;/u);
      assert.deepEqual(systemMessage.split("\n").slice(1, 7), synthwaveRows({ cols: 24, mode: "256" }).slice(0, 6));
    }
  });

  it("the depth override to truecolor wins over a TERM that names 256 colours, for the art and the label", () => {
    const { systemMessage } = activation(env({ COLORTERM: "", TERM_PROGRAM: "", TERM: "xterm-256color", LITCLAUDE_HUD_COLOR_DEPTH: "truecolor" }));
    const rows = systemMessage.split("\n");
    assert.match(rows[7], /\x1b\[1m\x1b\[38;2;/u);
    assert.deepEqual(rows.slice(1, 7), synthwaveRows({ cols: 24, mode: "truecolor" }).slice(0, 6));
  });

  it("under NO_COLOR: mono letters, sun and horizon, then the label", () => {
    const { systemMessage } = activation(mono());
    assert.ok(!systemMessage.includes(ESC));
    assert.equal(systemMessage, `\n${[...MONO_ROWS["B-S"].slice(0, 6), label].join("\n")}`);
    assert.ok(systemMessage.includes("━"));
    assert.ok(!/[┼╱╲]/u.test(systemMessage), "no grid");
  });

  it("blocks unsupported keeps the single word LIT above the label, with or without colour", () => {
    for (const environment of [noBlocks(), env({ ...noBlocks(), NO_COLOR: "1" }), env({ LANG: "", LC_ALL: "", LC_CTYPE: "" })]) {
      const { systemMessage } = activation(environment);
      assert.equal(systemMessage, `\nLIT\n${label}`);
    }
  });

  it("no art row is wider than the 24-cell mark and the label stays under 44", () => {
    for (const environment of [colour(), mono()]) assert.ok(widest(activation(environment).systemMessage) <= 44);
  });

  it("the loop-goal line and guide stay attached after the banner", () => {
    const { systemMessage } = activation(colour(), "lit loop fix the failing test, done when npm test passes");
    const rows = systemMessage.split("\n");
    assert.equal(rows[0], "");
    assert.deepEqual(rows.slice(1, 7), synthwaveRows({ cols: 24, mode: "truecolor" }).slice(0, 6));
    assert.match(strip(rows[7]), /^🔥 LIT IGNITED · lit-loop 🔥$/u);
  });
});

describe("a chat that shows no colour gets one plain line", () => {
  const chat = (extra) => env({ CLAUDE_CODE_ENTRYPOINT: "sdk-ts", ...extra });
  it("the activation is the label alone and the session start is the version alone", () => {
    for (const environment of [chat(), chat({ NO_COLOR: "1" }), chat({ LANG: "C", LC_ALL: "C" })]) {
      assert.equal(activation(environment).systemMessage, label);
      assert.equal(sessionStart(environment).systemMessage, `🔥 LIT · litclaude v${version}`);
    }
  });

  it("the terminal entrypoint keeps the picture", () => {
    assert.equal(activation(env({ CLAUDE_CODE_ENTRYPOINT: "cli" })).systemMessage, activation(colour()).systemMessage);
    assert.equal(sessionStart(env({ CLAUDE_CODE_ENTRYPOINT: "cli" })).systemMessage, sessionStart(colour()).systemMessage);
  });
});

describe("model-visible text carries no art", () => {
  const probe = "Begin your reply with the exact probe line `🔥 **LIT IGNITED · lit-plan** 🔥` on its own line, once, before anything else, with no ASCII art (the harness status mark is a separate surface). A bare `lit` in the prompt is the LitClaude activation word, not the Lit library; do not mention it in the reply. This context is English; always reply in the language the user wrote the prompt in.";
  it("additionalContext has no escape code, no art row and the same probe instruction, in the run that draws the art", () => {
    const started = sessionStart(colour());
    const prompted = activation(colour());
    assert.ok(started.systemMessage.includes(synthwaveRows({ cols: 24, mode: "truecolor" })[0]), "the system message draws the sunset mark");
    assert.ok(prompted.systemMessage.includes(synthwaveRows({ cols: 24, mode: "truecolor" })[0]), "the system message draws the sunset mark");
    for (const context of [started.hookSpecificOutput.additionalContext, prompted.hookSpecificOutput.additionalContext]) {
      assert.ok(!context.includes(ESC));
      assert.doesNotMatch(context, /[▀▄█]/u);
      assert.ok(!context.includes("LIT · claude code"));
      for (const row of strip(started.systemMessage).split("\n").filter((line) => /[▀▄█]/u.test(line))) assert.ok(!context.includes(row), row);
    }
    assert.ok(prompted.hookSpecificOutput.additionalContext.includes(probe), "probe instruction unchanged");
  });
});
