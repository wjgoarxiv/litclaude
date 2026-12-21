// Helper of tools/qa-host.mjs for `--hud`: what each LitClaude HUD surface is, how a capture is judged, and how
// a capture becomes a PNG. Nothing here starts a host. The surfaces are drawn by the product's own renderers
// (the status-line command, the card's composeBand, the prompt hook's banner) inside a private tmux server, so the
// captured ANSI is what a terminal shows. The PNG is drawn from that ANSI: a cell grid in HTML, shot by headless
// Chrome (mock keychain, so no keychain dialog). Not shipped: tools/ is outside the pack list.
import { spawnSync } from "node:child_process";
import { existsSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { homedir, tmpdir } from "node:os";
import { join } from "node:path";
import { pathToFileURL } from "node:url";

// The three modes of the brief. `set`/`unset` are applied with env(1) inside the pane; the product's own switch for
// basic glyphs is LITCLAUDE_HUD_GLYPHS=basic (status line, card and banner read it). Round ends follow the auto rule
// alone, so the truecolor mode names a terminal that draws them (a fixture font would be the other way).
export const HUD_MODES = [
  { id: "truecolor", set: ["COLORTERM=truecolor", "TERM=xterm-256color", "TERM_PROGRAM=ghostty"], unset: [] },
  { id: "256color", set: ["TERM=xterm-256color"], unset: ["COLORTERM"] },
  { id: "no-icon-font", set: ["COLORTERM=truecolor", "TERM=xterm-256color", "LITCLAUDE_HUD_GLYPHS=basic"], unset: [] },
];

// Fields a drawn surface must show. A surface that draws nothing is a FAIL with its empty capture.
// `depthJudged` is true where the product itself writes the ANSI (the status line, the banner). The card hands hex
// colours to the host as spans and this script encodes them, so a colour-depth verdict for the card would test the
// script; the card is judged on its fields and on the glyph set the product chose. `iconFont` marks surfaces that must
// carry the icon font's glyphs (private-use code points) when the mode has the font.
export const HUD_SURFACES = [
  { id: "status-line", depthJudged: true, iconFont: false, expect: [/LIT\s*v\d+\.\d+\.\d+/u, /\bctx\b/u, /\b5h\b/u, /\b1w\b/u, /git main/u], source: "bin/litclaude-hud.js on a fixed Claude Code statusLine JSON" },
  // With the icon font the branch label is the font's branch glyph (a private-use code point), not the word `git`.
  { id: "card", depthJudged: false, iconFont: true, expect: [/╭/u, /LIT/u, /ctx\s*\d+%/u, /(?:git|\p{Co})\s*main/u], source: "lib/mod/frame.mjs composeBand, a working lit-loop sample" },
  { id: "card-idle", depthJudged: false, iconFont: true, expect: [/╭/u, /LIT/u], source: "lib/mod/frame.mjs composeBand, the idle card" },
  { id: "card-narrow", depthJudged: false, iconFont: true, expect: [/╭/u, /LIT/u], source: "composeBand at 70 columns, below the card's 120-column limit (CARD_MAX)" },
  { id: "banner", depthJudged: true, iconFont: false, expect: [/LIT/u], source: "the systemMessage the UserPromptSubmit hook prints for a lit prompt" },
];

const ESC = String.fromCharCode(27);
const TRUECOLOR = /(?:\[|;)(?:38|48)[;:]2[;:]\d/u;
const PALETTE = /(?:\[|;)(?:38|48);5;\d/u;
// \p{Co} is the private-use category, so no private-use character is written into this file.
const PRIVATE_USE = /\p{Co}/u;

/** PASS needs: not empty, the surface's fields in the text, the glyph set of the mode, and (where the product writes it) the colour depth. */
export const judgeCapture = ({ surface, mode, ansi, text }) => {
  const def = HUD_SURFACES.find((candidate) => candidate.id === surface);
  if (!def) return { verdict: "FAIL", reason: `unknown surface ${surface}` };
  if (!String(text).trim()) return { verdict: "FAIL", reason: "the capture is empty: the surface drew nothing" };
  const missing = def.expect.filter((pattern) => !pattern.test(text)).map(String);
  if (missing.length > 0) return { verdict: "FAIL", reason: `fields missing from the text: ${missing.join(", ")}` };
  const privateUse = PRIVATE_USE.test(text);
  if (mode === "no-icon-font" && privateUse) return { verdict: "FAIL", reason: "private-use (icon font) glyphs in the no-icon-font mode" };
  if (def.iconFont && mode !== "no-icon-font" && !privateUse) return { verdict: "FAIL", reason: "no icon-font glyphs although this mode draws the icon-font set" };
  if (!def.depthJudged) return { verdict: "PASS", reason: `fields present, ${mode === "no-icon-font" ? "no private-use glyphs" : "icon-font glyphs drawn"}; colour depth not judged (this script encodes the card's colours, the product does not write ANSI)` };
  const truecolor = TRUECOLOR.test(ansi);
  const palette = PALETTE.test(ansi);
  if (mode === "truecolor" && !truecolor) return { verdict: "FAIL", reason: "no 38;2 (24-bit) colour sequences in the ANSI" };
  if (mode === "256color" && truecolor) return { verdict: "FAIL", reason: "24-bit colour sequences in the 256-colour mode" };
  if (mode === "256color" && !palette) return { verdict: "FAIL", reason: "no 38;5 (256-colour) sequences in the ANSI" };
  const depth = mode === "256color" ? "256-colour sequences only" : mode === "truecolor" ? "24-bit sequences present" : "no private-use glyphs";
  return { verdict: "PASS", reason: `fields present, ${depth}` };
};

// ---- colours for the card's spans ----------------------------------------------------------------------------

const rgbOf = (hex) => [1, 3, 5].map((index) => Number.parseInt(hex.slice(index, index + 2), 16));
const CUBE = [0, 95, 135, 175, 215, 255];
const nearest256 = (hex) => {
  const [r, g, b] = rgbOf(hex);
  const near = (value) => CUBE.reduce((best, level, index) => (Math.abs(level - value) < Math.abs(CUBE[best] - value) ? index : best), 0);
  const [ri, gi, bi] = [near(r), near(g), near(b)];
  const cube = 16 + 36 * ri + 6 * gi + bi;
  const grayLevel = Math.max(0, Math.min(23, Math.round(((r + g + b) / 3 - 8) / 10)));
  const gray = 232 + grayLevel;
  const distance = (code) => {
    const target = code >= 232 ? Array(3).fill(8 + (code - 232) * 10) : [CUBE[Math.floor((code - 16) / 36)], CUBE[Math.floor((code - 16) / 6) % 6], CUBE[(code - 16) % 6]];
    return target.reduce((sum, value, index) => sum + (value - [r, g, b][index]) ** 2, 0);
  };
  return distance(gray) < distance(cube) ? gray : cube;
};

/** Rows of { text, fg?, bg?, bold? } spans as ANSI text: depth "truecolor" or "256color"; each row ends in a reset. */
export const spansToAnsi = (rows, depth) => rows.map((row) => `${row.map((part) => {
  const codes = [];
  if (part.bold) codes.push("1");
  if (part.fg) codes.push(depth === "truecolor" ? `38;2;${rgbOf(part.fg).join(";")}` : `38;5;${nearest256(part.fg)}`);
  if (part.bg) codes.push(depth === "truecolor" ? `48;2;${rgbOf(part.bg).join(";")}` : `48;5;${nearest256(part.bg)}`);
  return codes.length > 0 ? `${ESC}[${codes.join(";")}m${part.text}${ESC}[0m` : part.text;
}).join("")}${ESC}[0m`).join("\n");

// ---- ANSI -> cell grid -> HTML -------------------------------------------------------------------------------

const THEME = {
  window: "#1a1124", bar: "#231732", edge: "#3b2953", title: "#a593bd", fg: "#e9e0f5",
  ansi: ["#2b2039", "#ff5c8a", "#4fe0a5", "#ffcc66", "#7aa2ff", "#d18cff", "#5fe1ff", "#d9cfe6",
    "#6f5d86", "#ff86a8", "#82f3c6", "#ffe08a", "#a3c0ff", "#e3b0ff", "#93efff", "#ffffff"],
};
const hexOf = (r, g, b) => `#${[r, g, b].map((value) => value.toString(16).padStart(2, "0")).join("")}`;
const color256 = (code) => {
  if (code < 16) return THEME.ansi[code];
  if (code < 232) return hexOf(CUBE[Math.floor((code - 16) / 36)], CUBE[Math.floor((code - 16) / 6) % 6], CUBE[(code - 16) % 6]);
  const level = 8 + (code - 232) * 10;
  return hexOf(level, level, level);
};
const cellWidth = (cp) => {
  if ((cp >= 0x300 && cp <= 0x36f) || cp === 0x200d || (cp >= 0xfe00 && cp <= 0xfe0f)) return 0;
  const ch = String.fromCodePoint(cp);
  if (/\p{Extended_Pictographic}/u.test(ch) && cp >= 0x1f000) return 2;
  if (cp === 0x26a1 || cp === 0x2728 || cp === 0x2705 || cp === 0x274c) return 2;
  if ((cp >= 0x1100 && cp <= 0x115f) || (cp >= 0x2e80 && cp <= 0x303e) || (cp >= 0x3041 && cp <= 0x33ff) || (cp >= 0x3400 && cp <= 0x4dbf)
    || (cp >= 0x4e00 && cp <= 0x9fff) || (cp >= 0xac00 && cp <= 0xd7a3) || (cp >= 0xf900 && cp <= 0xfaff) || (cp >= 0xff00 && cp <= 0xff60)) return 2;
  return 1;
};

const freshStyle = () => ({ fg: null, bg: null, bold: false, dim: false, italic: false, underline: false, inverse: false });

/** Lines of cells { ch, w, ...style } from ANSI text (SGR colours, newlines; cursor moves are not needed for a capture). */
export const parseGrid = (source) => {
  const lines = [[]];
  let style = freshStyle();
  const sgr = (params) => {
    const values = params ? params.split(/[;:]/u).map((value) => (value === "" ? 0 : Number(value))) : [0];
    for (let index = 0; index < values.length; index += 1) {
      const code = values[index];
      if (code === 0) style = freshStyle();
      else if (code === 1) style.bold = true;
      else if (code === 2) style.dim = true;
      else if (code === 3) style.italic = true;
      else if (code === 4) style.underline = true;
      else if (code === 7) style.inverse = true;
      else if (code === 22) { style.bold = false; style.dim = false; }
      else if (code === 23) style.italic = false;
      else if (code === 24) style.underline = false;
      else if (code === 27) style.inverse = false;
      else if (code >= 30 && code <= 37) style.fg = THEME.ansi[code - 30];
      else if (code >= 90 && code <= 97) style.fg = THEME.ansi[code - 90 + 8];
      else if (code >= 40 && code <= 47) style.bg = THEME.ansi[code - 40];
      else if (code >= 100 && code <= 107) style.bg = THEME.ansi[code - 100 + 8];
      else if (code === 39) style.fg = null;
      else if (code === 49) style.bg = null;
      else if (code === 38 || code === 48) {
        let value = null;
        if (values[index + 1] === 5) { value = color256(values[index + 2] ?? 0); index += 2; }
        else if (values[index + 1] === 2) { value = hexOf(values[index + 2] ?? 0, values[index + 3] ?? 0, values[index + 4] ?? 0); index += 4; }
        if (code === 38) style.fg = value; else style.bg = value;
      }
    }
  };
  const text = source.replace(/\r\n/gu, "\n");
  for (let index = 0; index < text.length;) {
    if (text[index] === ESC) {
      const rest = text.slice(index);
      const csi = /^\x1b\[([0-9;:?]*)([@-~])/u.exec(rest);
      if (csi) {
        if (csi[2] === "m") sgr(csi[1]);
        index += csi[0].length;
        continue;
      }
      const osc = /^\x1b\][^\x07\x1b]*(?:\x07|\x1b\\)/u.exec(rest);
      index += osc ? osc[0].length : 2;
      continue;
    }
    if (text[index] === "\n") { lines.push([]); index += 1; continue; }
    const cp = text.codePointAt(index);
    const ch = String.fromCodePoint(cp);
    index += ch.length;
    if (cp < 0x20) continue;
    const w = cellWidth(cp);
    const row = lines[lines.length - 1];
    if (w === 0) {
      if (row.length > 0) row[row.length - 1].ch += ch;
      continue;
    }
    row.push({ ch, w, ...style });
  }
  while (lines.length > 1 && lines[lines.length - 1].length === 0) lines.pop();
  return lines;
};

const CELL_W = 9;
const CELL_H = 21;
const escapeHtml = (text) => text.replace(/&/gu, "&amp;").replace(/</gu, "&lt;").replace(/>/gu, "&gt;");
// Block elements and the round caps are drawn as shapes so they fill the cell at any line height.
const SHAPES = {
  "█": "left:0;right:0;top:0;bottom:0", "▀": "left:0;right:0;top:0;bottom:50%", "▄": "left:0;right:0;top:50%;bottom:0",
  "▌": "left:0;right:50%;top:0;bottom:0", "▐": "left:50%;right:0;top:0;bottom:0",
  // The round caps of the icon font, U+E0B6 and U+E0B4, by code point.
  [String.fromCodePoint(0xe0b6)]: "left:8%;right:0;top:12%;bottom:12%;border-radius:100% 0 0 100% / 50% 0 0 50%",
  [String.fromCodePoint(0xe0b4)]: "left:0;right:8%;top:12%;bottom:12%;border-radius:0 100% 100% 0 / 0 50% 50% 0",
};
[..."▁▂▃▄▅▆▇"].forEach((ch, index) => { SHAPES[ch] = `left:0;right:0;bottom:0;height:${((index + 1) / 8) * 100}%`; });
[..."▏▎▍▌▋▊▉"].forEach((ch, index) => { SHAPES[ch] = `left:0;top:0;bottom:0;width:${((index + 1) / 8) * 100}%`; });
const ARMS = { "│": "1010", "─": "0101", "┌": "0110", "┐": "0011", "└": "1100", "┘": "1001", "├": "1110", "┤": "1011", "┬": "0111", "┴": "1101", "┼": "1111" };
const CORNERS = { "╭": [0, 1, 1, 0], "╮": [0, 0, 1, 1], "╰": [1, 1, 0, 0], "╯": [1, 0, 0, 1] };

const cellHtml = (cell) => {
  let fg = cell.fg ?? THEME.fg;
  let bg = cell.bg;
  if (cell.inverse) [fg, bg] = [bg ?? THEME.window, fg];
  const style = [`color:${fg}`, `width:${cell.w * CELL_W}px`];
  if (bg) style.push(`background:${bg}`);
  if (cell.bold) style.push("font-weight:700");
  if (cell.dim) style.push("opacity:.55");
  if (cell.italic) style.push("font-style:italic");
  if (cell.underline) style.push("text-decoration:underline");
  const ch = cell.ch;
  let inner = "";
  if (SHAPES[ch]) inner = `<i style="${SHAPES[ch]};background:${fg}"></i>`;
  else if (ARMS[ch]) {
    const [up, right, down, left] = [...ARMS[ch]].map((bit) => bit === "1");
    const bar = (css) => `<i style="${css};background:${fg}"></i>`;
    inner = [up && bar("left:calc(50% - .6px);width:1.3px;top:0;bottom:50%"), down && bar("left:calc(50% - .6px);width:1.3px;top:50%;bottom:0"),
      left && bar("top:calc(50% - .6px);height:1.3px;left:0;right:50%"), right && bar("top:calc(50% - .6px);height:1.3px;left:50%;right:0")].filter(Boolean).join("");
  } else if (CORNERS[ch]) {
    const [up, right, down, left] = CORNERS[ch];
    const bar = (css) => `<i style="${css};background:${fg}"></i>`;
    inner = [up && bar("left:calc(50% - .6px);width:1.3px;top:0;bottom:50%"), down && bar("left:calc(50% - .6px);width:1.3px;top:50%;bottom:0"),
      left && bar("top:calc(50% - .6px);height:1.3px;left:0;right:50%"), right && bar("top:calc(50% - .6px);height:1.3px;left:50%;right:0")].filter(Boolean).join("");
  } else if (ch !== " ") inner = `<span>${escapeHtml(ch)}</span>`;
  return `<b style="${style.join(";")}">${inner}</b>`;
};

const FONT_DIR = join(homedir(), "Library", "Fonts");
const fontFace = (family, weight, file) => (existsSync(join(FONT_DIR, file))
  ? `@font-face{font-family:${family};font-weight:${weight};src:url("${pathToFileURL(join(FONT_DIR, file)).href}")}` : "");

const windowHtml = (grid, title, id) => {
  const width = Math.max(1, ...grid.map((line) => line.reduce((sum, cell) => sum + cell.w, 0)));
  const body = grid.map((line) => `<div class="l">${line.map(cellHtml).join("") || " "}</div>`).join("");
  return { width: width * CELL_W + 36, height: grid.length * CELL_H + 36 + 34, html: `<section id="${id}" class="win" style="width:${width * CELL_W + 36}px"><div class="bar"><i></i><i></i><i></i><div class="t">${escapeHtml(title)}</div></div><div class="term">${body}</div></section>` };
};

const pageHtml = (items, { columns = 1 } = {}) => `<!doctype html><html><head><meta charset="utf-8"><style>
${fontFace("TermMono", 400, "JetBrainsMonoNerdFontMono-Regular.ttf")}
${fontFace("TermMono", 700, "JetBrainsMonoNerdFontMono-Bold.ttf")}
${fontFace("TermKo", 400, "D2CodingLigatureNerdFontMono-Regular.ttf")}
html,body{margin:0;background:${THEME.window}}
body{padding:20px;display:grid;grid-template-columns:repeat(${columns},max-content);gap:26px;align-items:start}
.win{border-radius:10px;background:${THEME.window};border:1px solid ${THEME.edge};overflow:hidden}
.bar{height:34px;display:flex;align-items:center;gap:8px;padding:0 14px;background:${THEME.bar};border-bottom:1px solid ${THEME.edge};position:relative}
.bar i{width:11px;height:11px;border-radius:50%;display:block;background:#ff5f8f}.bar i:nth-child(2){background:#ffc66b}.bar i:nth-child(3){background:#5fe1a0}
.bar .t{position:absolute;left:0;right:0;text-align:center;font:600 12px/34px TermMono,Menlo,monospace;color:${THEME.title}}
.term{padding:18px;font:15px/${CELL_H}px TermMono,TermKo,"JetBrainsMono Nerd Font Mono",Menlo,monospace;color:${THEME.fg};font-variant-ligatures:none}
.l{white-space:pre;height:${CELL_H}px}
b{position:relative;display:inline-block;height:${CELL_H}px;vertical-align:top;font-weight:inherit;text-align:center;overflow:visible}
b span{position:relative}b i{position:absolute;display:block}
</style></head><body>${items.map((item) => item.html).join("\n")}</body></html>`;

export const CHROME_PATH = process.env.SHOT_CHROME || "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome";
// The flags of every Chrome run, as --dry shows them; the <...> parts are filled in per run. The mock keychain and the
// basic password store keep a macOS keychain dialog from appearing on the user's screen.
export const CHROME_FLAGS = ["--headless=new", "--disable-gpu", "--hide-scrollbars", "--use-mock-keychain", "--password-store=basic", "--user-data-dir=<temp profile>", "--force-device-scale-factor=2", "--window-size=<width>,<height>", "--virtual-time-budget=3000", "--screenshot=<png>", "<file URL of the page>"];

const shootPage = (html, png, width, height) => {
  if (!existsSync(CHROME_PATH)) return { ok: false, reason: `Chrome is not at ${CHROME_PATH}` };
  const dir = mkdtempSync(join(tmpdir(), "litclaude-qa-shot-"));
  try {
    writeFileSync(join(dir, "page.html"), html);
    const fill = { "<temp profile>": join(dir, "profile"), "<width>": String(Math.ceil(width)), "<height>": String(Math.ceil(height)), "<png>": png, "<file URL of the page>": pathToFileURL(join(dir, "page.html")).href };
    const args = CHROME_FLAGS.map((flag) => Object.entries(fill).reduce((text, [key, value]) => text.replace(key, value), flag));
    const result = spawnSync(CHROME_PATH, args, { encoding: "utf8", timeout: 90_000, stdio: ["ignore", "ignore", "pipe"] });
    return existsSync(png) ? { ok: true } : { ok: false, reason: `Chrome wrote no PNG (exit ${result.status}): ${String(result.stderr).slice(-160)}` };
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
};

/**
 * One PNG per capture (`png` path) and `sheet` with every capture labelled. `captures` are { label, ansi, png }.
 * Returns { sheet: { ok, reason? }, pngs: [{ ok, reason? }] }.
 */
export const renderPngs = (captures, sheet) => {
  const items = captures.map((capture, index) => ({ ...windowHtml(parseGrid(capture.ansi), capture.label, `w${index}`), capture }));
  const pngs = items.map((item) => shootPage(pageHtml([item]), item.capture.png, item.width + 40, item.height + 40));
  const columns = 2;
  const rows = [];
  for (let at = 0; at < items.length; at += columns) rows.push(items.slice(at, at + columns));
  const width = Math.max(...rows.map((row) => row.reduce((sum, item) => sum + item.width + 26, 0))) + 40;
  const height = rows.reduce((sum, row) => sum + Math.max(...row.map((item) => item.height)) + 26, 0) + 40;
  return { sheet: shootPage(pageHtml(items, { columns }), sheet, width, height), pngs };
};

// ---- tmux: a private server, so nothing of the user's tmux is touched ------------------------------------------

const tmux = (socket, ...args) => spawnSync("tmux", ["-L", socket, "-f", "/dev/null", ...args], { encoding: "utf8" });
const sleep = (ms) => new Promise((done) => setTimeout(done, ms));
const trimBlank = (text) => text.replace(/(?:\s*\n)+$/u, "").replace(/\n+$/u, "");

/**
 * Runs `command` (a shell string) in a pane of a private tmux server at 120 x 40 under the mode's environment and
 * returns the settled screen as { ansi, text }, or { error }. `strip` names variables of the calling session to unset.
 */
export const captureInTmux = async ({ socket, name, mode, command, cwd, strip, settleMs = 25_000 }) => {
  const envArgs = ["env", ...strip.flatMap((key) => ["-u", key]), ...mode.unset.flatMap((key) => ["-u", key]), ...mode.set];
  const started = tmux(socket, "new-session", "-d", "-s", name, "-x", "120", "-y", "40", "-c", cwd, ...envArgs, "sh", "-c", `${command}; sleep 20`);
  if (started.status !== 0) return { error: `tmux new-session failed: ${String(started.stderr).trim().slice(0, 200)}` };
  let previous = null;
  let steady = 0;
  for (let waited = 0; waited < settleMs; waited += 250) {
    await sleep(250);
    const text = trimBlank(tmux(socket, "capture-pane", "-t", name, "-p").stdout ?? "");
    if (text.trim() && text === previous) steady += 1;
    else steady = 0;
    previous = text;
    if (steady >= 3) break;
  }
  const ansi = trimBlank(tmux(socket, "capture-pane", "-t", name, "-e", "-p").stdout ?? "");
  const text = trimBlank(tmux(socket, "capture-pane", "-t", name, "-p").stdout ?? "");
  tmux(socket, "kill-session", "-t", name);
  return { ansi, text };
};

export const killTmuxServer = (socket) => tmux(socket, "kill-server").status === 0;
export const tmuxAvailable = () => spawnSync("tmux", ["-V"]).status === 0;

/** Sample Claude Code statusLine JSON for the status-line surface. */
export const statusLineSample = (cwd, transcript) => {
  const now = Math.floor(Date.now() / 1000);
  return {
    session_id: "qa-hud-session",
    cwd,
    transcript_path: transcript,
    model: { id: "claude-opus-4-7", display_name: "Opus 4.7" },
    effort: { level: "high" },
    context_window: { context_window_size: 200000, used_percentage: 42 },
    rate_limits: { five_hour: { used_percentage: 31, resets_at: now + 2 * 3600 }, seven_day: { used_percentage: 12, resets_at: now + 3 * 86400 } },
  };
};
