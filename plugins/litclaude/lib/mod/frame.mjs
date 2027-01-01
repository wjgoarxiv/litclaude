// Turns a band model and one sampled frame into the LIT card: five rows of coloured spans. A span is
// { text, fg?, bg?, bold? }; the surface module draws each row as a line of Text elements. The card
// draws its own rounded border so the top edge can carry the title and the bottom edge the live
// figures, and every row is fitted to exactly the card's width, counting Hangul and emoji as two
// cells, so nothing wraps and the card keeps its height whether LitClaude is working or idle.
//
//   ╭─ [🔥 LIT] · start-work ───────────────────────────────── WORK ● ─╮
//   │ interview ✓ ━━ plan ✓ ━━ [work 3/7] ━━ review · ── done ·  1 lane │
//   │ └ task 3/7 ███░░░░░ · next ▸ 4. README demo        - Bash · 0:12 │
//   │ skills [start-work] [lit-plan]                             │
//   ╰─ ctx 42% ▰▰▱▱▱ · 5h 31% · 1w 12% · git main ─────────────────────╯
//
// The second row is the workflow map (workflow.mjs): done stages carry a check in a colour graded
// along the rail from flame orange through pink to the accent, the current stage is a pill, the
// stages ahead are dim. The rail leaving the current stage fills with its count and, while
// LitClaude works, carries a bright head; the rails ahead are dim `─`. A narrow card drops the
// rails, then shortens the names, then shows only the current stage and its neighbours. With no
// family to place the session in, the row is the PLAN / WORK / REVIEW track instead. The third row
// is the stage's detail and, on the right, the tool the main loop is running and for how long.
//
// Each bracket pair stands for the two end cells of a filled pill: the brand on Tokyo Night cyan to
// red in tone-on-tone letters, the current stage on violet into the accent, this request's skills on the accent, those two with dark text, skills from earlier requests on
// dark grey. Those end cells are rounded Nerd Font caps in the pill's colour, or one cell of
// padding in that colour with basic glyphs, so a pill is as wide in either glyph set.
//
// In a real Claude Code 2.1.292 terminal, a row whose only change is a non-ASCII glyph (a block,
// symbol, Hangul or Nerd Font cell) keeps showing the old glyph; a change to ASCII text, or to the
// colour of an ASCII cell, repaints. So every change is carried by ASCII: a bar cell is a space on
// its colour and the leading cell fades in by colour, the sea, stars and embers are ASCII (sunset.mjs), labels pop in letter
// by letter, a notice slides by its leading spaces, a chip's light moves over its ASCII name, and a
// glyph swaps only together with the colour of its words. The map's rail cells keep their glyph
// and move by colour alone (a colour change on `─` or `━` repaints), and the live step's spinner
// and clock are ASCII.

import { gauge, knownFacts } from "../rewind/gauge.mjs";
import { PILL_STOPS, toneInk } from "./brand-ink.mjs";
import { textWidth, truncateToWidth } from "./layout.mjs";
import { CLUB_GLINT, CLUB_GOLD, CLUB_PILL, CLUB_STOPS, LOOKS, laneColor, lookOf } from "./looks.mjs";
import { barCells, gradientAt, lerpColor, rainbowAt } from "./motion.mjs";
import { glyphSet } from "./settings.mjs";
import { SUN_W, mixed, paintScene } from "./sunset.mjs";
import { compactTokens, formatDuration } from "./view.mjs";
import { TITLE_CELLS, blockedWords } from "./workflow.mjs";

export const PALETTE = Object.freeze({
  pink: "#ff2d95",
  pinkText: "#ff6fae",
  orange: "#ff6337",
  cyan: "#00e5ff",
  accent: "#5fd7ff",
  green: "#6bdb8f",
  amber: "#ffaf3c",
  red: "#ff5f5f",
  violet: "#b48cff",
  white: "#e6edf3",
  dim: "#6e7681",
  faint: "#30363d",
});

// The status line's level colours (xterm 71, 178, 167) and its empty bar cells (238).
const HUD = Object.freeze({ green: "#5faf5f", yellow: "#d7af00", red: "#d75f5f", empty: "#444444" });
// Past this many columns the card stops growing, so a wide terminal does not stretch it thin.
export const CARD_MAX = 120;
// Pill colours: dark text on the bright fills, the muted pill for earlier skills and +N, the brand
// pink of the status line's prefix, and the connectors between phases.
const PILL = Object.freeze({ ink: "#0b0f14", muted: "#2d333b", mutedText: "#adb5bf", brand: PALETTE.pink, rail: "#46505c" });
const TONE = Object.freeze({
  pink: { bar: PALETTE.pink, title: PALETTE.pinkText, icon: "🔥" },
  amber: { bar: PALETTE.amber, title: PALETTE.amber, icon: "⚠" },
  red: { bar: PALETTE.red, title: PALETTE.red, icon: "✗" },
});
const LABELS = Object.freeze({ plan: "PLAN", work: "WORK", review: "REVIEW" });
const PHASES = Object.freeze(["plan", "work", "review"]);

const span = (text, style = {}) => ({ text, ...style });
export const rowWidth = (row) => row.reduce((sum, part) => sum + textWidth(part.text), 0);
export const rowText = (row) => row.map(({ text }) => text).join("");

// Cuts a row to `cells`, splitting the span that crosses the edge.
export const clipRow = (row, cells) => {
  const out = [];
  let room = cells;
  for (const part of row) {
    if (room <= 0) break;
    const width = textWidth(part.text);
    if (width <= room) {
      out.push(part);
      room -= width;
    } else {
      out.push({ ...part, text: truncateToWidth(part.text, room, "") });
      room = 0;
    }
  }
  return out;
};

// Clips a row to `cells` and pads it with spaces to exactly that width.
const fitRow = (row, cells) => {
  const clipped = clipRow(row, cells);
  const missing = cells - rowWidth(clipped);
  return missing > 0 ? [...clipped, span(" ".repeat(missing))] : clipped;
};

// A label popping in: the first `reveal` share of its characters, and while ease-out-back carries
// the reveal past 1, a cell or two of extra padding so the label visibly overshoots and settles.
export const revealText = (label, reveal) => {
  if (!(reveal > 0)) return null;
  const chars = [...label];
  const count = Math.max(1, Math.round(reveal * chars.length));
  return chars.slice(0, Math.min(count, chars.length)).join("") + " ".repeat(Math.max(0, count - chars.length));
};

// Text inside a pill, one span per character, when a light is passing: the fill brightens around
// `shimmer` (0 to 1 across the visible characters). Without a light the text stays one span.
const litText = (text, style, shimmer) => {
  if (shimmer === null || shimmer === undefined) return [span(text, style)];
  const chars = [...text];
  const visible = chars.filter((ch) => ch.trim()).length;
  let k = 0;
  return chars.map((ch) => {
    if (!ch.trim()) return span(ch, { ...style });
    const position = visible <= 1 ? 0 : k / (visible - 1);
    k += 1;
    const near = Math.abs(position - shimmer);
    return span(ch, near < 0.18 ? { ...style, bg: lerpColor(style.bg, "#ffffff", (1 - near / 0.18) * 0.6) } : { ...style });
  });
};

// A filled pill around `body` (spans that already carry the fill as `bg`): rounded caps in the
// fill colour where the glyph set has them, one cell of padding in the fill otherwise.
const pill = (body, fill, glyphs) => (glyphs.capLeft
  ? [span(glyphs.capLeft, { fg: fill }), ...body, span(glyphs.capRight, { fg: fill })]
  : [span(" ", { bg: fill }), ...body, span(" ", { bg: fill })]);

// A pill graded along `stops`; `sweep` is the light passing over it, `lift` brightens it, and
// `ink` gives each letter its colour from the cell's fill.
const gradedPill = (text, stops, glyphs, sweep = null, lift = 0, ink = () => PILL.ink) => {
  const chars = [...text];
  const at = (i) => lerpColor(gradientAt(stops, chars.length < 2 ? 0 : i / (chars.length - 1)), "#ffffff", lift);
  const visible = chars.filter((ch) => ch.trim()).length;
  let k = 0;
  const body = chars.map((ch, i) => {
    let fill = at(i);
    if (ch.trim()) {
      const near = sweep === null || sweep === undefined ? 1 : Math.abs((visible < 2 ? 0 : k / (visible - 1)) - sweep);
      k += 1;
      if (near < 0.18) fill = lerpColor(fill, "#ffffff", (1 - near / 0.18) * 0.6);
    }
    return span(ch, { fg: ink(fill, ch), bg: fill, bold: true });
  });
  return glyphs.capLeft
    ? [span(glyphs.capLeft, { fg: at(0) }), ...body, span(glyphs.capRight, { fg: at(chars.length - 1) })]
    : [span(" ", { bg: at(0) }), ...body, span(" ", { bg: at(chars.length - 1) })];
};

// The brand pill's Tokyo Night stops (the status line's), and its tone-on-tone ink: the cell's own
// hue, deep enough for 4.5:1, a little lighter on dots.
const hex = (rgb) => `#${rgb.map((v) => v.toString(16).padStart(2, "0")).join("")}`;
const BRAND_STOPS = PILL_STOPS.map(hex);
const brandInk = (fill, ch) => hex(toneInk([1, 3, 5].map((i) => Number.parseInt(fill.slice(i, i + 2), 16)), ch === "." ? 0.48 : 0.4));

// The rewind look's pills: each cell a step further round the hue wheel, lightened so the dark ink
// keeps its contrast, with each cap in the colour of the cell beside it.
const RAINBOW_SPREAD = 0.35;
const rainbowCell = (rainbow, at) => lerpColor(rainbow(at), "#ffffff", 0.3);
const rainbowPill = (text, rainbow, from, glyphs, bold = true) => {
  const chars = [...text];
  const at = (i) => from + (chars.length <= 1 ? 0 : (i / (chars.length - 1)) * RAINBOW_SPREAD);
  const body = chars.map((ch, i) => span(ch, { fg: PILL.ink, bg: rainbowCell(rainbow, at(i)), bold }));
  return glyphs.capLeft
    ? [span(glyphs.capLeft, { fg: rainbowCell(rainbow, at(0)) }), ...body, span(glyphs.capRight, { fg: rainbowCell(rainbow, at(chars.length - 1)) })]
    : [span(" ", { bg: rainbowCell(rainbow, at(0)) }), ...body, span(" ", { bg: rainbowCell(rainbow, at(chars.length - 1)) })];
};

// The club look's `CLUB ✦`: dark ink on a fill graded gold to rose, a cell at a time, each cap in
// the colour of the cell beside it.
const clubPill = (text, glyphs) => {
  const chars = [...text];
  const fill = (i) => gradientAt(CLUB_PILL, chars.length <= 1 ? 0 : i / (chars.length - 1));
  const body = chars.map((ch, i) => span(ch, { fg: PILL.ink, bg: fill(i), bold: true }));
  return glyphs.capLeft
    ? [span(glyphs.capLeft, { fg: fill(0) }), ...body, span(glyphs.capRight, { fg: fill(chars.length - 1) })]
    : [span(" ", { bg: fill(0) }), ...body, span(" ", { bg: fill(chars.length - 1) })];
};

const inkOf = (accent) => ({ done: lerpColor(accent, PALETTE.dim, 0.45), now: accent, todo: PALETTE.dim, warn: PALETTE.amber });

// Colour of one phase in this frame: the crossfade from its previous state, then the amber mix for
// the work phase while the context warning is up.
const phaseColor = (id, sample, ink) => {
  const { from, to, mix } = sample.phases[id];
  const color = lerpColor(ink[from], ink[to], mix);
  return id === "work" && sample.warn > 0 ? lerpColor(color, ink.warn, sample.warn) : color;
};

// The warning glyph swaps on the same frame the ASCII `ctx` text appears, so the row repaints.
const warned = (id, sample) => id === "work" && sample.warn > 0.02;

const segment = (id, priority, spans, joiner = "  ") => (spans && spans.length ? { id, priority, spans, joiner, width: rowWidth(spans) } : null);

// Keeps segments in display order, dropping the highest priority numbers first until the joined
// row fits `room`; each kept segment after the first is preceded by its own joiner.
const fitJoined = (segments, room) => {
  let kept = segments.filter(Boolean);
  const total = () => kept.reduce((sum, part, index) => sum + part.width + (index > 0 ? textWidth(part.joiner) : 0), 0);
  while (kept.length > 0 && total() > room) {
    const worst = kept.reduce((a, b) => (b.priority >= a.priority ? b : a));
    kept = kept.filter((part) => part !== worst);
  }
  return kept;
};

// `18 blocked` beside a count, the first part of a row to go.
const blockedSegment = (count) => {
  const words = blockedWords(count);
  return words && segment("blocked", 99, [span(words, { fg: PALETTE.white })], " · ");
};

const joinSegments = (kept, joinerColor) => kept.flatMap((part, index) => (index > 0 ? [span(part.joiner, { fg: joinerColor }), ...part.spans] : part.spans));

const COMET_TAIL = 12;

// The comet's colour `k` of the way from its tail (0) to its head (1): flame orange fading in, pink
// through the body and white at the head, laid over the rule's own colour.
const cometColor = (base, k) => {
  const hue = k > 0.8 ? lerpColor(PALETTE.pink, "#ffffff", (k - 0.8) / 0.2) : lerpColor(PALETTE.orange, PALETTE.pink, k / 0.8);
  return lerpColor(base, hue, Math.min(1, k * 1.6));
};

// The rule of an edge, `count` cells from column `start`. With a comet ({ x, dir }: its head's
// column and travel direction) the cells behind the head light up, brightest at the head, and the
// rule becomes one span per cell; without one it stays a single span. `paint` (column to colour)
// gives every cell its own colour; the rewind sweep's comet (`arrow`) draws its head as ASCII `<<`.
const ruleSpans = (count, color, start, comet, paint = null) => {
  if (!comet && !paint) return [span("─".repeat(count), { fg: color })];
  return Array.from({ length: count }, (_, i) => {
    const base = paint ? paint(start + i) : color;
    if (!comet) return span("─", { fg: base });
    const behind = comet.dir * (comet.x - (start + i));
    const k = behind >= 0 && behind <= COMET_TAIL ? 1 - behind / COMET_TAIL : 0;
    return span(comet.arrow && behind >= 0 && behind < 2 ? "<" : "─", { fg: k > 0 ? cometColor(base, k) : base });
  });
};

// An edge of the card: `open` and `close` are its corners, `left` its title or figures and
// `right` the phase indicator, with the rule filling whatever room is left.
const edgeRow = (open, left, right, close, width, color, comet = null, paint = null) => {
  const piece = (text, at) => (paint ? [...text].map((ch, i) => span(ch, { fg: paint(at + i) })) : [span(text, { fg: color })]);
  const tail = right.length ? [span(" "), ...right, ...piece(` ${close}`, width - textWidth(close) - 1)] : piece(close, width - textWidth(close));
  const fill = Math.max(1, width - textWidth(open) - rowWidth(left) - 1 - rowWidth(tail));
  const start = textWidth(open) + rowWidth(left) + 1;
  // Too narrow for the corners, the title, a gap and one rule cell: keep both corners, shed the dash after the opening
  // corner and the gap, shorten the title if it still does not fit, and let the rule take what is left.
  if (textWidth(open) + rowWidth(left) + 1 + 1 + rowWidth(tail) > width) {
    const corner = [...open][0];
    const end = [...close].at(-1);
    const head = clipRow(left, Math.max(0, width - 2));
    return [...piece(corner, 0), ...head, ...ruleSpans(width - 2 - rowWidth(head), color, 1 + rowWidth(head), comet, paint), ...piece(end, width - 1)];
  }
  return clipRow([...piece(open, 0), ...left, span(" "), ...ruleSpans(fill, color, start, comet, paint), ...tail], width);
};

// Where the ambient comet is on this card: along the top rule left to right for the first half of
// its loop, then back along the bottom rule, starting and ending just off the card. The rewind look
// spends the whole loop sweeping the bottom rule right to left; the other looks run no comet.
const cometOn = (sample, edge, width, look = null) => {
  const u = sample.ambient?.comet;
  if (u === null || u === undefined) return null;
  const span = width + 2 * COMET_TAIL;
  if (look === "rewind") return edge === "bottom" ? { x: width + COMET_TAIL - u * span, dir: -1, arrow: true } : null;
  if (look) return null;
  if (edge === "top") return u < 0.5 ? { x: u * 2 * span - COMET_TAIL, dir: 1 } : null;
  return u >= 0.5 ? { x: width + COMET_TAIL - (u - 0.5) * 2 * span, dir: -1 } : null;
};

// `🔥 LIT` on the Tokyo Night pill; while LitClaude works it breathes lighter and back.
// The rewind look turns it through the rainbow instead, lightened so its dark ink stays readable;
// YOUR TURN holds it amber, the club look gold.
const brandSpans = (sample, glyphs, rainbow = null, look = null) => {
  const reveal = revealText("🔥 LIT", sample.pills[0]);
  if (reveal === null) return [];
  if (rainbow) return rainbowPill(reveal, rainbow, 0, glyphs);
  if (!look) return gradedPill(reveal, BRAND_STOPS, glyphs, sample.completion?.shimmer ?? null, 0.22 * (sample.ambient?.breath ?? 0), brandInk);
  const fill = look === "turn" ? PALETTE.amber : look === "club" ? CLUB_GOLD : sample.ambient ? lerpColor(PILL.brand, PALETTE.orange, 0.85 * sample.ambient.breath) : PILL.brand;
  return pill(litText(reveal, { fg: PILL.ink, bg: fill, bold: true }, sample.completion?.shimmer ?? null), fill, glyphs);
};
// `REWIND <<` while the rewind look is on, each letter a step further round the hue wheel, lightened
// to keep 4.5:1 on the card; the letters stay put and only their colours move.
const rewindSpans = (rainbow) => [..."REWIND <<"].map((ch, i) => span(ch, { fg: lerpColor(rainbow(i / 9), "#ffffff", 0.4), bold: true }));
// The review look counts the lanes that have reported, passed or failed.
const indicatorSpans = (model, sample, glyphs, accent, rainbow = null, look = null) => {
  if (sample.completion) return [span(`DONE ${glyphs.done}`, { fg: PALETTE.green, bold: true })];
  if (rainbow) return rewindSpans(rainbow);
  if (look === "turn") return [span(LOOKS.turn.label, { fg: PALETTE.amber, bold: true })];
  if (look === "review") {
    const lanes = model.workflow.verdicts;
    return [span(`${LOOKS.review.label} ${lanes.filter(({ state }) => state === "pass" || state === "fail").length}/${lanes.length}`, { fg: accent, bold: true })];
  }
  if (look === "club") return clubPill(`${LOOKS.club.label} ✦`, glyphs);
  if (model.idle) return [span("idle", { fg: PALETTE.dim })];
  const flow = model.workflow;
  if (flow && flow.current >= 0) {
    const warn = model.ctxWarning && sample.warn > 0.02;
    if (flow.paused) return [span(`${flow.stages[flow.current].id.toUpperCase()} ||`, { fg: PALETTE.dim, bold: true })];
    return [span(`${flow.stages[flow.current].id.toUpperCase()} ${warn ? glyphs.warn : glyphs.now}`, { fg: warn ? lerpColor(accent, PALETTE.amber, sample.warn) : accent, bold: true })];
  }
  if (flow && model.lanes.count === 0) return [span(`DONE ${glyphs.done}`, { fg: PALETTE.green, bold: true })];
  const current = PHASES.find((id) => model.phases[id] === "now");
  if (current) return [span(`${LABELS[current]} ${warned(current, sample) ? glyphs.warn : glyphs.now}`, { fg: phaseColor(current, sample, inkOf(accent)), bold: true })];
  if (PHASES.every((id) => model.phases[id] === "done") && model.lanes.count === 0) return [span(`DONE ${glyphs.done}`, { fg: PALETTE.green, bold: true })];
  return [span(`LIVE ${glyphs.now}`, { fg: accent, bold: true })];
};

// ╭─ [🔥 LIT] · <discipline> ──── <PHASE ●> ─╮. On a narrow card the phase indicator goes first,
// then the discipline shortens, then it goes too.
// A newer LitClaude installed than the one loaded adds `restart to <version>` before the
// indicator, dropped first when the edge has no room for it.
// The club look sets a sparkle at each corner of the title: `✧` before the brand, `✦` after the name.
const topEdge = (model, sample, { width, glyphs, accent, edge, look, paint, rainbow }) => {
  const sparkle = look === "club";
  const brand = [...(sparkle ? [span("✧ ", { fg: CLUB_STOPS[1] })] : []), ...brandSpans(sample, glyphs, rainbow, look)];
  const indicator = indicatorSpans(model, sample, glyphs, accent, rainbow, look);
  const name = model.title ?? "ready";
  const nameStyle = look === "club" ? { fg: CLUB_STOPS[1] } : model.idle && !rainbow ? { fg: PALETTE.dim } : { fg: accent, bold: true };
  const title = (text) => (text ? [span(" · ", { fg: PALETTE.dim }), span(text, nameStyle), ...(sparkle ? [span(" ✦", { fg: CLUB_GOLD })] : [])] : []);
  const fixed = textWidth("╭─ ") + rowWidth(brand) + 1 + 1;
  const fits = (spans) => fixed + rowWidth(title(name)) + 1 + rowWidth(spans) + textWidth(" ─╮") <= width;
  const chip = model.restart ? [span(`restart to ${model.restart}`, { fg: PALETTE.amber }), span(" · ", { fg: PALETTE.dim }), ...indicator] : null;
  const right = chip && fits(chip) ? chip : indicator;
  const withRight = fixed + rowWidth(title(name)) + 1 + rowWidth(right) + textWidth(" ─╮");
  const comet = cometOn(sample, "top", width, look);
  if (withRight <= width) return edgeRow("╭─ ", [...brand, ...title(name)], right, "─╮", width, edge, comet, paint[0]);
  const room = width - fixed - textWidth("─╮") - textWidth(" · ");
  const shown = room >= 4 ? truncateToWidth(name, room) : "";
  return edgeRow("╭─ ", [...brand, ...title(shown)], [], "─╮", width, edge, comet, paint[0]);
};

// A gauge's end cells become caps and its empty cells one smooth track, in the same number of cells.
const TRACK = "#2a2340";
const roundGauge = (cells, glyphs) => {
  if (!glyphs.capLeft) return cells.map(({ glyph, color }) => (glyph === "█" ? span(" ", { bg: color }) : span(glyph, { fg: color })));
  return roundCells(cells.map(({ glyph, color }) => (glyph === "█" ? color : TRACK)), glyphs);
};
const roundCells = (paint, glyphs) => paint.map((color, i) => (i === 0 ? span(glyphs.capLeft, { fg: color }) : i === paint.length - 1 ? span(glyphs.capRight, { fg: color }) : span(" ", { bg: color })));

// ●● 2 lanes 1:07: a dot per lane (amber once stalled, dim and still while idle), the count and the longest lane's
// clock. While LitClaude works a light walks across the dots (full motion) or they breathe (subtle),
// so running lanes move while the main turn waits; a dot changes only by colour, which repaints.
const laneSegment = (model, sample, glyphs) => {
  const list = model.lanes.list.slice(0, 4);
  const ambient = model.idle ? null : sample.ambient;
  const dots = list.map((lane, index) => {
    if (lane.status === "idle") return span(glyphs.lane, { fg: PALETTE.dim });
    const base = lane.status === "stalled" ? PALETTE.amber : PALETTE.green;
    let light = 0;
    if (ambient?.flow !== null && ambient?.flow !== undefined) light = 0.8 * Math.max(0, 1 - Math.abs(ambient.flow * (list.length + 1) - 0.5 - index));
    else if (ambient) light = 0.5 * ambient.breath;
    return span(glyphs.lane, { fg: lerpColor(base, "#ffffff", light) });
  });
  const clock = sample.lanes ? ` ${formatClock(sample.lanes.elapsedMs)}` : "";
  return segment("lanes", 3, [...dots, span(` ${model.lanes.count} ${model.lanes.count === 1 ? "lane" : "lanes"}${clock}`, { fg: PALETTE.dim })]);
};

// The right half of the phase row: a context warning, the lanes, the autoloop budget and the
// progress of the plan or goal, dropped in that priority order when the row is narrow.
const progressSegment = (model, sample, glyphs, cells) => {
  if (model.progress) {
    const label = model.progress.unit === "tasks" ? "tasks" : "goal";
    return segment("progress", 1, [
      span(`${label} `, { fg: PALETTE.dim }),
      ...roundGauge(barCells(sample.fill, cells, sample.fillGlow ?? 0), glyphs),
      span(" "),
      span(String(model.progress.done), { fg: lerpColor(PALETTE.white, PALETTE.cyan, Math.max(sample.flash, sample.fillGlow ?? 0)), bold: true }),
      span(`/${model.progress.total}`, { fg: PALETTE.dim }),
    ]);
  }
  const goal = model.goal;
  if (!goal) return null;
  const met = goal.status === "complete";
  return segment("progress", 1, [
    span("goal ", { fg: PALETTE.dim }),
    span(met ? `${glyphs.done} ` : "", { fg: PALETTE.green }),
    span(`${goal.passed}/${goal.total}`, { fg: met ? PALETTE.green : PALETTE.white, bold: met }),
  ]);
};

// ● PLAN ━━ [WORK] ━━ ○ REVIEW: the active phase is a pill on the accent (amber while the context
// warning is up), done phases a dim-accent dot and the rest a dim ring. Each form of a label is
// as wide as the others, so a phase changing state never moves the row.
const phaseTrack = (model, sample, { glyphs, accent, rail, short, rainbow }) => {
  const ink = inkOf(accent);
  const out = [];
  PHASES.forEach((id, index) => {
    const label = short ? LABELS[id][0] : LABELS[id];
    const state = sample.phases[id].to;
    const shown = revealText(state === "now" ? label : `${state === "done" ? "●" : "○"} ${label}`, sample.pills[index + 1]);
    if (shown === null) return;
    if (out.length) out.push(span(` ${glyphs.rail.repeat(rail)} `, { fg: rainbow ? rainbow(index / PHASES.length) : sample.phases[PHASES[index - 1]].to === "done" ? ink.done : PILL.rail }));
    if (state === "now" && rainbow) {
      out.push(...rainbowPill(shown.slice(0, label.length).padEnd(label.length), rainbow, index / PHASES.length, glyphs));
    } else if (state === "now") {
      const fill = model.idle ? lerpColor(phaseColor(id, sample, ink), PILL.muted, 0.5) : phaseColor(id, sample, ink);
      const sweep = model.idle ? null : sample.ambient?.sweep ?? null;
      out.push(...pill(litText(shown.slice(0, label.length).padEnd(label.length), { fg: PILL.ink, bg: fill, bold: true }, sweep), fill, glyphs));
    } else {
      out.push(span(warned(id, sample) ? shown.replace(/^[●○]/u, glyphs.warn) : shown, { fg: rainbow && !warned(id, sample) ? rainbow(index / PHASES.length + 0.15) : phaseColor(id, sample, ink), bold: Boolean(rainbow) }));
    }
  });
  return out;
};

const phaseRow = (model, sample, { inner, glyphs, accent, rainbow }) => {
  const variants = [{ rail: 2, short: false }, { rail: 1, short: false }, { rail: 1, short: true }];
  const tracks = variants.map((variant) => phaseTrack(model, sample, { glyphs, accent, rainbow, ...variant }));
  const right = [];
  if (sample.rest > 0) {
    const warning = model.ctxWarning && sample.warn > 0.02
      ? [span(`ctx ${model.ctxWarning.percent}% → ${model.ctxWarning.threshold}%`, { fg: lerpColor(PALETTE.dim, PALETTE.amber, sample.warn), bold: sample.warn > 0.5 })]
      : null;
    right.push(segment("ctx", 1, warning));
    if (model.lanes.count > 0) {
      right.push(laneSegment(model, sample, glyphs));
    }
    if (model.autoloop) {
      right.push(segment("loop", 4, [span(`${glyphs.loop} ${model.autoloop.n}/${model.autoloop.max}`, { fg: PALETTE.violet }), span(` · ${formatDuration(model.autoloop.leftMs)}`, { fg: PALETTE.dim })]));
    }
    right.push(progressSegment(model, sample, glyphs, inner >= 70 ? 8 : 5), blockedSegment(model.progress));
  }
  const track = tracks.find((candidate) => rowWidth(candidate) + 2 + 10 <= inner) ?? tracks.at(-1);
  const kept = fitJoined(right, inner - rowWidth(track) - 2);
  const tail = joinSegments(kept, PALETTE.faint);
  if (!tail.length) return fitRow(track, inner);
  return fitRow([...track, span(" ".repeat(Math.max(2, inner - rowWidth(track) - rowWidth(tail)))), ...tail], inner);
};

// The colour of a point `position` (0 to 1) of the way along the map: flame orange, pink, accent.
const mapColor = (accent, position) => gradientAt([PALETTE.orange, PALETTE.pink, accent], position);

// A stage name cut to its first three letters, its count kept: `work 3/7` becomes `wor 3/7`.
const shortLabel = (label) => label.replace(/^[A-Za-z]+/u, (word) => word.slice(0, 3));

// The rail from stage `index - 1` to stage `index`, `cells` wide. Behind the current stage it is
// `━` graded along the map; leaving it, `━` filled by the stage's count with a bright head while
// LitClaude works; ahead, dim `─`. With no room for rails, one space. The rewind look grades the
// `━` cells by its `rainbow` instead.
const railSpans = (model, sample, index, cells, accent, rainbow = null) => {
  if (cells === 0) return [span(" ")];
  // Idle, the rails behind the current stage keep their grade but sink toward the rail colour.
  const grade = rainbow ?? (model.idle ? (position) => lerpColor(mapColor(accent, position), PILL.rail, 0.6) : (position) => mapColor(accent, position));
  const { stages } = model.workflow;
  const last = Math.max(1, stages.length - 1);
  const at = (cell) => (index - 1 + (cell + 0.5) / cells) / last;
  const into = stages[index].state;
  const from = stages[index - 1].state;
  let body;
  if (into === "done" || into === "now") {
    body = Array.from({ length: cells }, (_, cell) => span("━", { fg: grade(at(cell)) }));
  } else if (from === "now") {
    const filled = model.workflow.count ? sample.fill * cells : 0;
    const flow = model.idle || model.workflow.paused ? null : sample.ambient?.flow ?? null;
    const head = flow === null ? -1 : Math.floor(flow * cells);
    body = Array.from({ length: cells }, (_, cell) => {
      const base = cell < filled ? grade(at(cell)) : PILL.rail;
      return span("━", { fg: cell === head ? lerpColor(base, "#ffffff", 0.75) : base });
    });
  } else {
    body = [span("─".repeat(cells), { fg: PILL.rail })];
  }
  return [span(" "), ...body, span(" ")];
};

// interview ✓ ━━ plan ✓ ━━ [work 3/7] ━━ review · ── done ·
const mapTrack = (model, sample, { glyphs, accent, rail, short = false, window = false, rainbow = null }) => {
  const { stages, current } = model.workflow;
  const last = Math.max(1, stages.length - 1);
  const focus = current < 0 ? stages.length - 1 : current;
  const shown = stages.map((_, index) => index).filter((index) => !window || Math.abs(index - focus) <= 1);
  const out = [];
  if (window && shown[0] > 0) out.push(span("… ", { fg: PALETTE.dim }));
  shown.forEach((index) => {
    const stage = stages[index];
    const label = short ? shortLabel(stage.label) : stage.label;
    const text = stage.state === "now" ? label : `${label} ${stage.state === "done" ? glyphs.done : "·"}`;
    const revealed = revealText(text, sample.pills[Math.min(3, 1 + Math.floor(index / 2))]);
    if (revealed === null) return;
    if (out.length && !(window && out.length === 1 && shown[0] > 0)) out.push(...railSpans(model, sample, index, rail, accent, rainbow));
    if (stage.state === "now" && model.workflow.paused) {
      // A paused stage holds still: the muted pill, no breath and no light along it.
      out.push(...pill([span(revealed.slice(0, label.length).padEnd(label.length), { fg: PILL.mutedText, bg: PILL.muted, bold: true })], PILL.muted, glyphs));
    } else if (stage.state === "now") {
      let fill = model.idle ? lerpColor(accent, PILL.muted, 0.5) : accent;
      if (model.ctxWarning) fill = lerpColor(fill, PALETTE.amber, sample.warn);
      if (sample.ambient && !model.idle) fill = lerpColor(fill, "#ffffff", 0.2 * sample.ambient.breath);
      // The stage just changed: the new stage's pill takes the spring's kick (motion.mjs springKick).
      const kick = model.idle ? 0 : sample.kick ?? 0;
      if (kick > 0) fill = lerpColor(fill, "#ffffff", 0.7 * kick);
      else if (kick < 0) fill = lerpColor(fill, PILL.ink, -0.35 * kick);
      const sweep = model.idle ? null : sample.ambient?.sweep ?? null;
      const text = revealed.slice(0, label.length).padEnd(label.length);
      out.push(...(model.look === null && !model.idle && !model.ctxWarning ? gradedPill(text, [lerpColor(fill, PALETTE.violet, 0.75), fill], glyphs, sweep) : pill(litText(text, { fg: PILL.ink, bg: fill, bold: true }, sweep), fill, glyphs)));
    } else {
      const done = mapColor(accent, index / last);
      out.push(span(revealed, { fg: stage.state === "done" ? (model.idle ? lerpColor(done, PALETTE.dim, 0.6) : done) : PALETTE.dim }));
    }
  });
  if (window && shown.at(-1) < stages.length - 1) out.push(span(" …", { fg: PALETTE.dim }));
  return out;
};

const MAP_VARIANTS = Object.freeze([
  { rail: 2 },
  { rail: 1 },
  { rail: 0 },
  { rail: 0, short: true },
  { rail: 0, short: true, window: true },
]);

// The map, then the context warning, the lanes and the autoloop budget while there is room.
const mapRow = (model, sample, { inner, glyphs, accent, rainbow }) => {
  const tracks = MAP_VARIANTS.map((variant) => mapTrack(model, sample, { glyphs, accent, rainbow, ...variant }));
  const track = tracks.find((candidate) => rowWidth(candidate) <= inner) ?? tracks.at(-1);
  const right = [];
  if (sample.rest > 0) {
    if (model.ctxWarning && sample.warn > 0.02) {
      right.push(segment("ctx", 1, [span(`ctx ${model.ctxWarning.percent}% → ${model.ctxWarning.threshold}%`, { fg: lerpColor(PALETTE.dim, PALETTE.amber, sample.warn), bold: sample.warn > 0.5 })]));
    }
    if (model.lanes.count > 0) {
      right.push(laneSegment(model, sample, glyphs));
    }
    if (model.autoloop) {
      right.push(segment("loop", 4, [span(`${glyphs.loop} ${model.autoloop.n}/${model.autoloop.max}`, { fg: PALETTE.violet }), span(` · ${formatDuration(model.autoloop.leftMs)}`, { fg: PALETTE.dim })]));
    }
  }
  const kept = fitJoined(right, inner - rowWidth(track) - 2);
  const tail = joinSegments(kept, PALETTE.faint);
  if (!tail.length) return fitRow(track, inner);
  return fitRow([...track, span(" ".repeat(Math.max(2, inner - rowWidth(track) - rowWidth(tail)))), ...tail], inner);
};

const SPINNER = Object.freeze(["-", "\\", "|", "/"]);

// m:ss, or h:mm:ss past the hour.
export const formatClock = (ms) => {
  const seconds = Math.max(0, Math.floor(ms / 1000));
  const minutes = Math.floor(seconds / 60);
  const ss = String(seconds % 60).padStart(2, "0");
  return minutes >= 60 ? `${Math.floor(minutes / 60)}:${String(minutes % 60).padStart(2, "0")}:${ss}` : `${minutes}:${ss}`;
};

// The live step: an ASCII spinner, the tool's name and how long it has run. Nothing else of the call.
const stepSpans = (sample, accent) => {
  if (!sample.step) return [];
  return [
    span(`${SPINNER[sample.spin ?? 0]} `, { fg: accent, bold: true }),
    span(sample.step.name, { fg: PALETTE.white }),
    span(` · ${formatClock(sample.step.elapsedMs)}`, { fg: PALETTE.dim }),
  ];
};

const VERDICT_STYLE = Object.freeze({
  pass: (glyphs) => [glyphs.done, PALETTE.green],
  fail: (glyphs) => [glyphs.fail, PALETTE.red],
  pending: () => ["·", PALETTE.dim],
  running: (glyphs) => [glyphs.lane, PALETTE.amber],
});

// The review lanes or a crucible verdict: each name in its verdict's colour (a lane under review
// amber), so a change repaints.
// `cut` shortens the names to that many letters; 0 drops them and leaves the marks.
const verdictSpans = (verdicts, glyphs, cut = Infinity) => verdicts.flatMap(({ name, state }, index) => {
  const [mark, color] = VERDICT_STYLE[state](glyphs);
  const text = cut === 0 ? mark : `${name.slice(0, cut)} ${mark}`;
  return [...(index > 0 ? [span(" ")] : []), span(text, { fg: color })];
});

// └ task 3/7 ███░░░░░ · 2 blocked · paused · next ▸ <task>        - Bash · 0:12
const detailRow = (model, sample, { inner, glyphs, accent }) => {
  const flow = model.workflow;
  const right = stepSpans(sample, accent);
  const segments = [];
  if (flow?.count) {
    const { done, total, unit } = flow.count;
    const glow = sample.ambient && !model.idle ? 0.5 * sample.ambient.breath : sample.fillGlow ?? 0;
    const bar = roundGauge(barCells(sample.fill, inner >= 70 ? 8 : 5, glow), glyphs);
    segments.push(segment("count", 1, [
      span(`${unit} `, { fg: PALETTE.dim }),
      span(String(done), { fg: lerpColor(PALETTE.white, PALETTE.cyan, Math.max(sample.flash, sample.fillGlow ?? 0)), bold: true }),
      span(`/${total} `, { fg: PALETTE.dim }),
      ...bar,
    ], " · "));
  }
  const lead = [span("└ ", { fg: PALETTE.dim })];
  const room = inner - rowWidth(lead) - (right.length ? rowWidth(right) + 2 : 0);
  if (flow?.verdicts) {
    const before = segments.reduce((sum, part) => sum + part.width + textWidth(part.joiner), 0);
    const forms = [Infinity, 3, 0].map((cut) => segment("verdicts", 2, verdictSpans(flow.verdicts, glyphs, cut), " · "));
    segments.push(forms.find((form) => before + form.width <= room) ?? forms.at(-1));
  }
  (flow?.items ?? []).forEach((item, index) => segments.push(segment(`item-${index}`, 3 + index, [span(item, { fg: PALETTE.white })], " · ")));
  segments.splice(flow?.count ? 1 : segments.length, 0, blockedSegment(flow?.count ?? flow?.paused?.count));
  const label = [span("next ", { fg: PALETTE.dim }), span(`${glyphs.next} `, { fg: accent })];
  const titleRoom = (row) => room - rowWidth(row) - (row.length ? textWidth(" · ") : 0) - rowWidth(label);
  const kept = fitJoined(segments, room);
  let left = joinSegments(kept, PALETTE.faint);
  if (flow?.next && titleRoom(left) < Math.min(TITLE_CELLS, textWidth(flow.next))) left = joinSegments(kept.filter(({ id }) => id !== "blocked"), PALETTE.faint);
  if (flow?.next) {
    const gap = left.length ? [span(" · ", { fg: PALETTE.faint })] : [];
    const avail = titleRoom(left);
    if (avail >= 6) left = [...left, ...gap, ...label, span(truncateToWidth(flow.next, avail), { fg: PALETTE.white })];
  }
  if (!left.length && !right.length) return fitRow([], inner);
  const body = [...lead, ...left];
  if (!right.length) return fitRow(body, inner);
  return fitRow([...body, span(" ".repeat(Math.max(1, inner - rowWidth(body) - rowWidth(right)))), ...right], inner);
};

// A thread's state: its glyph, its colour and the word written beside it. The word is ASCII, so a
// state change always repaints the glyph with it. Paused is an ASCII bar: `‖` is ambiguous-width
// and some fonts draw it two cells wide, which pushes the card's right edge out.
const THREAD_STATE = Object.freeze({
  running: (glyphs) => [glyphs.lane, PALETTE.green],
  paused: () => ["|", PALETTE.dim],
  blocked: () => ["!", PALETTE.amber],
  idle: () => ["-", PALETTE.dim],
  done: (glyphs) => [glyphs.done, lerpColor(PALETTE.green, PALETTE.dim, 0.4)],
});
// A background task's glyph says its kind (ASCII, so it repaints with the row): a shell or a monitor.
const TASK_GLYPH = Object.freeze({ shell: "$", monitor: "~" });
const plural = (count, word) => `${count} ${word}${count === 1 ? "" : "s"}`;
const parallelCount = ({ laneCount = 0, taskCount = 0 }) => laneCount + taskCount;
/** `3 lanes in parallel`, `2 lanes · 1 task in parallel`, `2 tasks in parallel`. */
export const forkLabel = ({ laneCount = 0, taskCount = 0 }) => `${[laneCount ? plural(laneCount, "lane") : null, taskCount ? plural(taskCount, "task") : null].filter(Boolean).join(" · ")} in parallel`;
// The last child of a branch draws `└─` and the others `├─`. Those are not ASCII, so the name beside
// them takes a slightly different white: the row repaints when a branch's last child changes.
const THREAD_NAME = Object.freeze({ mid: PALETTE.white, last: "#d8e0e8" });

/**
 * The thread rows (view.mjs threadsOf), `model.threads.reserve` of them, blank rows filling the
 * rest. The stack goes parent first, each child under the one before it; lanes hang under the top
 * frame, with a fork line over them when two or more run in parallel; other sessions come last.
 *
 *   | lit-plan   plan  ▉▉░░░ 2/5 paused
 *   └─ ● lit-loop RED   ▉░░░ 1/4 running
 *      ┬ 2 lanes · 1 task in parallel
 *      ├─ ● executor    ▉▉░ 2/3 running
 *      ├─ ● reviewer    ━━━━━ running · 7 steps · 2m · last: Read a.mjs
 *      └─ $ dev server shell ━━━━━ running 4m
 *
 * A thread with two real numbers draws its gauge. One without a total never draws a guess: an
 * indeterminate pulse (fixed `━` cells whose light moves by colour while the card animates) and
 * what is known in words. The rewind look turns the gauge cells and the pulse through its rainbow.
 */
const PULSE_CELLS = 5;
const pulseSpans = (sample, rainbow, index) => {
  const ambient = sample.ambient;
  const at = ambient?.flow ?? (ambient ? ambient.breath : null);
  const head = at === null ? -1 : Math.floor(((at + index * 0.17) % 1) * PULSE_CELLS);
  return Array.from({ length: PULSE_CELLS }, (_, cell) => {
    const base = rainbow ? rainbow(cell / PULSE_CELLS + index * 0.1) : PILL.rail;
    return span("━", { fg: cell === head ? lerpColor(base, "#ffffff", rainbow ? 0.45 : 0.7) : rainbow ? lerpColor(base, PALETTE.faint, 0.35) : base });
  });
};
const gaugeSpans = (text, rainbow, index, color = PALETTE.white, glyphs = {}) => {
  // The gauge text carries brackets for the plain-text brief; the card draws the same cells without them.
  const [, cells, count] = /^\[([▉░]+)\](.*)$/u.exec(text);
  if (!rainbow) {
    if (!glyphs.capLeft) return [span(`${cells}${count}`, { fg: PALETTE.white })];
    const full = cells.replace(/░/gu, "").length;
    const tint = (i) => (i < full ? lerpColor(color, "#ffffff", 0.25 * (i / cells.length)) : TRACK);
    return [span(glyphs.capLeft, { fg: tint(0) }), ...[...cells].map((_, i) => span(" ", { bg: tint(i) })), span(glyphs.capRight, { fg: tint(cells.length - 1) }), span(count, { fg: PALETTE.white })];
  }
  return [
    ...[...cells].map((cell, i) => span(cell, { fg: cell === "▉" ? rainbow(i / cells.length + index * 0.1) : PALETTE.dim })),
    span(count, { fg: PALETTE.white }),
  ];
};
const progressSpans = (thread, sample, rainbow, index, color, glyphs) => {
  const drawn = gauge(thread.done, thread.total);
  if (drawn) return [span(" "), ...gaugeSpans(drawn, rainbow, index, color, glyphs), span(` ${thread.state}`, { fg: color })];
  const facts = knownFacts({ steps: thread.steps, elapsedMs: thread.elapsedMs, last: thread.last, state: thread.state });
  const words = facts.startsWith(thread.state)
    ? [span(facts, { fg: color })]
    : [span(thread.state, { fg: color }), span(` · ${facts}`, { fg: PALETTE.dim })];
  // An idle thread does nothing, so its pulse carries no moving light.
  const pulse = thread.state === "idle" ? { ...sample, ambient: null } : sample;
  return [span(" "), ...pulseSpans(pulse, rainbow, index), span(" "), ...words];
};

const threadRows = (model, sample, { inner, glyphs, rainbow }) => {
  const { chain, lanes, herdrLanes = [], others, more, reserve } = model.threads;
  const lines = [];
  chain.forEach((thread, index) => lines.push({ thread, lead: index === 0 ? "" : `${"   ".repeat(index - 1)}└─ `, last: true }));
  // Lanes and background tasks are children of the top frame, so they hang at its indent.
  const under = "   ".repeat(Math.max(0, chain.length - 1));
  if (parallelCount(model.threads) >= 2) {
    lines.push({ fork: `${under}┬ ${forkLabel(model.threads)}` });
    lanes.forEach((thread, index) => {
      const last = index === lanes.length - 1;
      lines.push({ thread, lead: `${under}${last ? "└─" : "├─"} `, last });
    });
  } else {
    lanes.forEach((thread) => lines.push({ thread, lead: chain.length ? `${under}└─ ` : "", last: true }));
  }
  // herdr lanes of this project run beside this session, so they sit at the root, before other sessions.
  herdrLanes.forEach((thread) => lines.push({ thread, lead: "", last: true }));
  others.forEach((thread) => lines.push({ thread, lead: "", last: true }));
  const rows = lines.map((line) => line.thread ?? null).filter(Boolean);
  // A wide card spends its room on names, so lanes that share a prefix stay apart.
  const nameWidth = Math.min(inner >= 90 ? 28 : 18, Math.max(...rows.map(({ name }) => textWidth(name))));
  const stageWidth = Math.min(10, Math.max(0, ...rows.map(({ stage }) => (stage ? textWidth(stage) : 0))));
  // Every row's stage and gauge start in one column, however deep its branch is drawn, so nested
  // rows and wide (CJK) names never push their bars sideways (card scenario D1-7).
  const leadWidth = Math.max(0, ...lines.filter((line) => line.thread).map((line) => textWidth(line.lead)));
  const lastIndex = lines.length - 1;
  const out = lines.map((line, index) => {
    const tail = index === lastIndex && more > 0 ? [span(`+${more} more`, { fg: PALETTE.dim })] : [];
    const room = tail.length ? inner - rowWidth(tail) - 1 : inner;
    let body;
    if (line.fork) {
      body = [span(line.fork, { fg: PALETTE.dim })];
    } else {
      const { thread } = line;
      const [stateGlyph, color] = THREAD_STATE[thread.state](glyphs);
      const glyph = thread.task ? TASK_GLYPH[thread.task] ?? "$" : stateGlyph;
      const name = truncateToWidth(thread.name, nameWidth);
      const rowOf = (blocked) => [
        span(line.lead, { fg: PALETTE.dim }),
        span(`${glyph} `, { fg: color }),
        span(name + " ".repeat(Math.max(0, nameWidth + leadWidth - textWidth(line.lead) - textWidth(name))), { fg: line.last ? THREAD_NAME.last : THREAD_NAME.mid, bold: thread.active }),
        ...(stageWidth ? [span(` ${(thread.stage ?? "").slice(0, stageWidth).padEnd(stageWidth)}`, { fg: PALETTE.dim })] : []),
        ...progressSpans(thread, sample, rainbow, index, color, glyphs),
        ...(blocked ? [span(` · ${blocked}`, { fg: PALETTE.white })] : []),
        ...(thread.session ? [span(` · other session ${thread.session}`, { fg: PALETTE.dim })] : []),
      ];
      body = rowOf(blockedWords(thread));
      if (rowWidth(body) > room) body = rowOf(null);
    }
    if (!tail.length) return fitRow(body, inner);
    const clipped = clipRow(body, room);
    return fitRow([...clipped, span(" ".repeat(Math.max(1, inner - rowWidth(clipped) - rowWidth(tail)))), ...tail], inner);
  });
  while (out.length < reserve) out.push(fitRow([], inner));
  return out;
};

const CHIP_TONE = Object.freeze({
  current: (accent) => ({ fill: accent, text: PILL.ink }),
  recent: () => ({ fill: PILL.muted, text: PILL.mutedText }),
});

// One chip pill: the skill name, on the accent for this request or muted for an
// earlier one. A chip that just arrived carries full motion's light along its name, or fills up
// from the muted pill under subtle; a chip changing state crossfades its colours.
const chipSpans = (chip, timed, glyphs, accent, sweep = null) => {
  const to = timed?.to ?? chip.state;
  const from = timed?.from ?? to;
  const mix = timed?.mix ?? 1;
  const arrive = timed?.arrive ?? 1;
  let fill = lerpColor(CHIP_TONE[from](accent).fill, CHIP_TONE[to](accent).fill, mix);
  const text = lerpColor(CHIP_TONE[from](accent).text, CHIP_TONE[to](accent).text, mix);
  if (arrive < 1 && (timed?.shimmer === null || timed?.shimmer === undefined)) fill = lerpColor(PILL.muted, fill, arrive);
  const bold = to === "current";
  return pill(litText(chip.id, { fg: text, bg: fill, bold }, timed?.shimmer ?? (to === "current" && arrive >= 1 ? sweep : null)), fill, glyphs);
};

const mutedPill = (text, glyphs) => pill([span(text, { fg: PALETTE.dim, bg: PILL.muted })], PILL.muted, glyphs);

// After a break the idle card offers the cross-session brief, in the longest form that fits.
const AWAY_HINTS = Object.freeze([[" · back? type ", "lit now", " to catch up"], [" · back? ", "lit now", ""], [" ", "lit now", ""]]);
const awayHint = (room, accent) => {
  const hint = AWAY_HINTS.find((parts) => textWidth(parts.join("")) <= room);
  return hint ? [span(hint[0], { fg: PALETTE.dim }), span(hint[1], { fg: accent }), ...(hint[2] ? [span(hint[2], { fg: PALETTE.dim })] : [])] : [];
};

// The club card's quiet `invited by @<id>` chip, on the muted pill.
const inviteChip = (model, glyphs) => (model.invitedBy
  ? pill([span("invited by ", { fg: PILL.mutedText, bg: PILL.muted }), span(`@${model.invitedBy}`, { fg: CLUB_STOPS[1], bg: PILL.muted, bold: true })], PILL.muted, glyphs)
  : null);
// `row` with the chip at its right end, two cells apart at least, or null when they do not both fit.
const withChip = (row, chip, inner) => (chip && rowWidth(row) + 2 + rowWidth(chip) <= inner
  ? fitRow([...row, span(" ".repeat(inner - rowWidth(row) - rowWidth(chip))), ...chip], inner)
  : null);

const chipsRow = (model, sample, { inner, glyphs, accent, rainbow }) => {
  const chips = model.skills;
  const invite = inviteChip(model, glyphs);
  if (chips.length === 0) {
    if (!model.idle && model.next && !model.workflow?.next) return fitRow([span("▸ ", { fg: accent }), span(truncateToWidth(model.next, inner - 2), { fg: PALETTE.white })], inner);
    if (!model.idle) return fitRow([span("no LitFamily skill yet in this request", { fg: PALETTE.dim })], inner);
    const hints = [
      [span("no LitFamily skill yet · type ", { fg: PALETTE.dim }), span("lit <task>", { fg: accent }), span(" to start one", { fg: PALETTE.dim })],
      [span("no skill yet · type ", { fg: PALETTE.dim }), span("lit <task>", { fg: accent })],
      [span("type ", { fg: PALETTE.dim }), span("lit <task>", { fg: accent })],
    ];
    for (const hint of hints) {
      const shown = withChip(hint, invite, inner);
      if (shown) return shown;
    }
    return fitRow(hints.find((hint) => rowWidth(hint) <= inner) ?? hints.at(-1), inner);
  }
  const row = inner >= 30 ? [span("skills", { fg: PALETTE.dim })] : [];
  let shown = 0;
  for (const chip of chips) {
    // While LitClaude works the light that crosses the active phase crosses this request's chips too.
    const entry = rainbow && lookOf(chip.id) === "rewind"
      ? rainbowPill(chip.id, rainbow, 0.5, glyphs)
      : chipSpans(chip, sample.chips?.[chip.id], glyphs, accent, model.idle ? null : sample.ambient?.sweep ?? null);
    const gap = row.length ? [span(" ")] : [];
    const rest = chips.length - shown - 1;
    const reserve = rest > 0 ? 1 + rowWidth(mutedPill(`+${rest}`, glyphs)) : 0;
    if (rowWidth(row) + rowWidth(gap) + rowWidth(entry) + reserve > inner) break;
    row.push(...gap, ...entry);
    shown += 1;
  }
  if (shown < chips.length) row.push(...(row.length ? [span(" ")] : []), ...mutedPill(`+${chips.length - shown}`, glyphs));
  if (model.away) return fitRow([...row, ...awayHint(inner - rowWidth(row), accent)], inner);
  return withChip(row, invite, inner) ?? fitRow(row, inner);
};

const noticeRow = (sample, inner) => {
  const { data, offset } = sample.notice;
  const tone = TONE[data.tone] ?? TONE.pink;
  return fitRow([
    span(" ".repeat(offset)),
    span("▎", { fg: tone.bar }),
    span(` ${tone.icon} ${data.title}`, { fg: tone.title, bold: true }),
    ...(data.detail ? [span(`  · ${data.detail}`, { fg: PALETTE.dim })] : []),
  ], inner);
};

const SPARKS = [".", "+", "*"];

const completionRow = (sample, inner) => {
  const completion = sample.completion;
  const glow = completion.embers === null ? 0 : 0.6 * Math.sin(Math.PI * completion.embers);
  const words = [
    span("COMPLETE", { fg: lerpColor(lerpColor(PALETTE.dim, PALETTE.white, completion.title), PALETTE.pinkText, glow), bold: true }),
    span(` · ${completion.data.detail}`, { fg: lerpColor(PALETTE.dim, PALETTE.green, completion.detail) }),
  ];
  const row = [];
  if (completion.embers !== null) {
    const count = Math.max(0, Math.min(18, Math.floor((inner - rowWidth(words) - 2) / 2)));
    for (let i = 0; i < count; i += 1) {
      const life = Math.min(1, Math.max(0, completion.embers * 1.6 - i * 0.04));
      const alpha = life <= 0 || life >= 1 ? 0 : Math.sin(life * Math.PI);
      const glyph = alpha < 0.05 ? " " : SPARKS[Math.min(2, Math.floor(alpha * 3))];
      row.push(span(glyph, { fg: lerpColor(PALETTE.faint, rainbowAt(i / count), alpha) }), span(" "));
    }
    row.push(span("  "));
  } else {
    row.push(span("✦ ", { fg: PALETTE.pink }));
  }
  return fitRow([...row, ...words], inner);
};

const TRACK_EDGE = "#4a3f6b";
const EIGHTHS = "▏▎▍▌▋▊▉";
const levelColor = (percent) => (percent >= 90 ? HUD.red : percent >= 70 ? HUD.yellow : HUD.green);

// ╰─ ctx 42% ▰▰▱▱▱ · 5h 31% · 1w 12% · git main ───╯, or a warning first when one is up. The branch goes
// first on a narrow card, then the weekly window, the five-hour one and the context bar.
const bottomEdge = (model, sample, { width, glyphs, accent, edge, look, paint, rainbow }) => {
  const { context, rates, git } = model.figures;
  const warning = model.warnings[0];
  const segments = [];
  if (warning) {
    const color = warning.tone === "red" ? PALETTE.red : PALETTE.amber;
    segments.push(segment("warning", 0, [span(`${warning.tone === "red" ? glyphs.fail : "⚠"} ${warning.subject}`, { fg: color, bold: true }), span(` ${warning.text}`, { fg: color })], " · "));
  }
  if (context !== null) {
    segments.push(segment("ctx", 1, [span("ctx ", { fg: PALETTE.dim }), span(`${context}%`, { fg: rainbow ? rainbow(0.8) : accent, bold: Boolean(rainbow) })], " · "));
    // The fill ends inside cell `head`, `part` of the way in. That cell lights by `part`, so the bar
    // changes every percent, not every twenty; its colour moves with each step, so the region repaints it.
    const exact = Math.max(0, Math.min(5, context / 20));
    const head = Math.floor(exact);
    const part = exact - head;
    // The rewind look turns every cell of the bar, filled or not, so even 0% shows the colour.
    const fill = (i) => (rainbow ? rainbow(i / 5) : model.ctxWarning ? PALETTE.amber : gradientAt([PALETTE.violet, accent], i / 4));
    const empty = (i) => (rainbow ? lerpColor(rainbow(i / 5), HUD.empty, 0.5) : glyphs.capLeft ? TRACK : TRACK_EDGE);
    const lit = (k) => lerpColor(empty(head), fill(head), k);
    let cells;
    if (glyphs.capLeft) {
      cells = roundCells(Array.from({ length: 5 }, (_, i) => (i < head ? fill(i) : i === head && part > 0 ? lit(part) : empty(i))), glyphs);
      // A cap glyph has no partial form, so a cap fades in by colour; between the caps the head is an
      // eighth block on the track, as the status line draws it.
      if (part > 0 && head > 0 && head < 4) cells[head] = span(EIGHTHS[Math.max(1, Math.min(7, Math.round(part * 8))) - 1], { fg: lit(0.55 + 0.45 * part), bg: empty(head) });
    } else {
      // ▰ and ▱ have no partial forms: the head turns solid past half, as the rounded bar did, and fades in colour.
      cells = Array.from({ length: 5 }, (_, i) => (i < head ? span("▰", { fg: fill(i) }) : i === head && part > 0 ? span(part >= 0.5 ? "▰" : "▱", { fg: lit(part) }) : span("▱", { fg: empty(i) })));
    }
    segments.push(segment("ctxbar", 2, cells, " "));
  }
  // This turn's weight: the tokens the main loop's requests added and the share the cache served. A narrow card
  // drops it right after the branch.
  const weight = model.figures.weight;
  if (weight) {
    segments.push(segment("weight", 3.8, [span("turn ", { fg: PALETTE.dim }), span(`+${compactTokens(weight.added)}`, { fg: accent }), span(" · cache ", { fg: PALETTE.dim }), span(`${weight.hit}%`, { fg: accent })], " · "));
  }
  // Each window leads with a quarter ring of its share used; the ring changes only with its ASCII
  // percent beside it, so the row repaints.
  const ring = (percent) => "◔◑◕●"[Math.min(3, Math.max(0, Math.ceil(percent / 25) - 1))];
  rates.forEach((rate, index) => segments.push(segment(`rate-${rate.label}`, 3 + index * 0.5, [span(`${ring(rate.percent)} `, { fg: levelColor(rate.percent) }), span(`${rate.label} `, { fg: PALETTE.dim }), span(`${rate.percent}%`, { fg: levelColor(rate.percent) })], " · ")));
  if (git) segments.push(segment("git", 4, [span(`${glyphs.branch} `, { fg: PALETTE.dim }), span(git, { fg: accent })], " · "));
  const room = width - textWidth("╰─ ") - 1 - 1 - textWidth("─╯");
  let kept = fitJoined(segments, room);
  if (kept[0]?.id === "ctxbar") kept = kept.slice(1);
  if (kept.length === 0 && warning) kept = [{ ...segments[0], spans: clipRow(segments[0].spans, room) }];
  return edgeRow("╰─ ", joinSegments(kept, edge), [], "─╯", width, edge, cometOn(sample, "bottom", width, look), paint[4]);
};

// The border: red or amber under a warning, otherwise the accent. Idle it is a calm, dim accent;
// while LitClaude works it sits a step above the accent and breathes brighter toward white with the
// brand pill. YOUR TURN breathes amber over TIMINGS.breath, and holds it with motion off. The club
// look's border is gold (its rules and sides are painted with CLUB_STOPS).
const edgeColor = (model, sample, accent, look) => {
  if (model.warnings.some(({ tone }) => tone === "red")) return PALETTE.red;
  if (look === "turn") return sample.ambient ? lerpColor(lerpColor(PALETTE.amber, PALETTE.faint, 0.5), PALETTE.amber, sample.ambient.breath) : PALETTE.amber;
  if (model.warnings.length) return PALETTE.amber;
  if (look === "club") return CLUB_GOLD;
  if (model.idle) return lerpColor(PALETTE.faint, accent, 0.2);
  return lerpColor(accent, "#ffffff", 0.15 + 0.3 * (sample.ambient?.breath ?? 0));
};

// A painted rule comes one span per cell; neighbours of one colour join, so a frame draws fewer elements.
const joinRules = (row) => row.reduce((out, part) => {
  const last = out.at(-1);
  if (last && last.fg === part.fg && /^─+$/u.test(part.text) && /^─+$/u.test(last.text)) out[out.length - 1] = { ...last, text: last.text + part.text };
  else out.push(part);
  return out;
}, []);

// How far the glint's light reaches either side of its centre, in cells.
const GLINT_REACH = 8;

// The club ring's colour at a border cell (`col`, `y`) of a card `width` by `height`: CLUB_STOPS laid
// clockwise from the top-left corner, so the ring closes gold on gold. `glint` (0 to 1 across its
// pass, or null) lays a warm white light over the top edge, entering and leaving off the card.
const clubRing = (width, height, glint) => {
  const right = width - 1;
  const bottom = height - 1;
  const perimeter = 2 * right + 2 * bottom;
  const along = (col, y) => {
    if (y === 0) return col;
    if (y === bottom) return right + bottom + (right - col);
    return col === right ? right + y : 2 * right + bottom + (bottom - y);
  };
  const center = glint === null ? null : glint * (width + 2 * GLINT_REACH) - GLINT_REACH;
  return (col, y) => {
    const base = gradientAt(CLUB_STOPS, along(col, y) / perimeter);
    if (center === null || y !== 0) return base;
    const k = Math.max(0, 1 - Math.abs(col - center) / GLINT_REACH);
    return k > 0 ? lerpColor(base, CLUB_GLINT, 0.8 * k) : base;
  };
};

/**
 * The card for one frame: `{ mode: "card", border, width, rows }`, five rows (top edge, workflow
 * map or phase track, detail line, chips row, bottom edge), with the thread rows between the detail
 * line and the chips while more than one thread is live, each exactly `width` cells:
 * the terminal's columns up to CARD_MAX. `accent` is the status line's accent colour
 * (settings.mjs accentFromSettings). `color: false` (NO_COLOR) draws the same cells with no colour.
 */
export const composeBand = (model, sample, { columns, glyphs: glyphMode = "basic", accent = PALETTE.accent, color = true }) => {
  const glyphs = glyphSet(glyphMode);
  const width = Math.max(12, Math.min(CARD_MAX, columns));
  const inner = width - 4;
  // The model names its look (looks.mjs); a model built without one keeps the rewind rule it had.
  const look = "look" in model ? model.look : model.rewind ? "rewind" : model.idle || lookOf(model.discipline) !== "rewind" ? null : "rewind";
  const edge = edgeColor(model, sample, accent, look);
  // The rewind look's rainbow turns with the ambient hue (still at 0 with motion off). A warning
  // keeps the border its warning colour; the rails stay rainbow. The review look splits the top
  // and bottom rules into its five lanes, a fifth of the width each.
  const hue = sample.ambient?.hue ?? 0;
  const rainbow = look === "rewind" ? (position) => rainbowAt(position + hue) : null;
  const painted = rainbow && model.warnings.length === 0;
  const lanes = look === "review" ? model.workflow.verdicts : null;
  const laneAt = (col) => Math.min(lanes.length - 1, Math.floor((col * lanes.length) / width));
  const lanePaint = lanes ? (col) => laneColor(laneAt(col), lanes[laneAt(col)].state) : null;
  const options = { width, inner, glyphs, accent, edge, look, rainbow };
  const middle = sample.completion ? completionRow(sample, inner) : sample.notice ? noticeRow(sample, inner) : chipsRow(model, sample, options);
  // The rows between the edges, each with the paint slot its sides take (thread rows share the detail line's).
  const body = [
    [model.workflow ? mapRow(model, sample, options) : phaseRow(model, sample, options), 1],
    [detailRow(model, sample, options), 2],
    ...(model.threads ? threadRows(model, sample, options).map((row) => [row, 2]) : []),
    [middle, 3],
  ];
  // The sun's place is fixed on the card, and it stays away while any of its cells hold text.
  const sunAt = Math.round(inner * 0.62);
  // The invited card rests between glints, so its sea and sun move only while a glint passes, swelling and settling with it.
  const t = look === "club" ? sample.glintT ?? null : (model.idle && look === null ? null : sample.ambient?.t ?? null);
  const lift = look === "club" ? Math.sin(Math.PI * (sample.glint ?? 0)) : 1;
  let sun = false;
  if (color && !sample.completion && !sample.notice) {
    const last = body.slice(-3);
    const scene = paintScene(last.map(([row]) => row), sunAt, t, model.idle && look === null, width >= 90, { look, rainbow, lift, sparks: sample.ambient?.sparks ?? null });
    sun = scene.sun;
    scene.rows.forEach((row, i) => { last[i][0] = row; });
  }
  const breath = t === null ? 0 : 0.3 * (sample.ambient?.breath ?? 0);
  const neonOn = look === null && color && model.warnings.length === 0;
  const neonStops = ["#ff2d95", "#b48cff", accent];
  const neon = (col, r) => {
    const i = Math.floor(col / 4) * 4;
    const g = i / width;
    let hue = g < 0.5 ? mixed(neonStops[0], neonStops[1], g * 2) : mixed(neonStops[1], neonStops[2], g * 2 - 1);
    hue = mixed(hue, "#ffffff", breath);
    // Under the sun the rule is water: rings of sunset light run outward along it.
    if (r === 4 && sun) {
      const dx = i - (sunAt + 1.5 + SUN_W / 2);
      const near = Math.max(0, 1 - Math.abs(dx) / 26);
      const ring = 0.5 + 0.5 * Math.sin(Math.abs(dx) * 0.55 - (t ?? 0) * 2.6);
      hue = mixed(hue, near > 0.6 ? "#7dcfff" : "#7aa2f7", Math.min(1, near * (0.45 + 0.85 * ring)));
    }
    return model.idle ? mixed(hue, PALETTE.faint, 0.45) : hue;
  };
  // The club look's ring: its velvet laid clockwise round the whole border, with the glint's light
  // crossing the top edge while a pass runs. Without warnings only; it never touches the body.
  const ring = look === "club" && model.warnings.length === 0 ? clubRing(width, body.length + 2, sample.glint ?? null) : null;
  const paint = [0, 1, 2, 3, 4].map((r) => {
    if (painted) return (col) => rainbow(col / width + r * 0.04);
    if (ring) return r === 0 ? (col) => ring(col, 0) : r === 4 ? (col) => ring(col, body.length + 1) : null;
    if (neonOn) return (col) => neon(col, r);
    return r === 0 || r === 4 ? lanePaint : null;
  });
  const side = (row, r, y) => {
    const at = ring ? (col) => ring(col, y) : paint[r];
    return at
      ? [span("│", { fg: at(0) }), span(" "), ...row, span(" "), span("│", { fg: at(width - 1) })]
      : [span("│ ", { fg: edge }), ...row, span(" │", { fg: edge })];
  };
  const edges = { ...options, paint };
  const rows = [
    joinRules(topEdge(model, sample, edges)),
    ...body.map(([row, r], index) => side(row, r, index + 1)),
    joinRules(bottomEdge(model, sample, edges)),
  ];
  return {
    mode: "card",
    border: color ? edge : null,
    width,
    look,
    rows: color ? rows : rows.map((row) => row.map(({ text, bold }) => (bold ? { text, bold } : { text }))),
  };
};

const GATE_STYLE = Object.freeze({
  ok: (glyphs) => ({ glyph: glyphs.done, fg: PALETTE.green }),
  pending: () => ({ glyph: "…", fg: PALETTE.amber }),
  fail: (glyphs) => ({ glyph: glyphs.fail, fg: PALETTE.red }),
});

const gateEntries = (gates, glyphs) => gates.map((gate) => {
  const style = GATE_STYLE[gate.state](glyphs);
  return [span(style.glyph, { fg: style.fg }), span(` ${gate.label}`, { fg: PALETTE.dim })];
});

/** Rows for the evidence pane's tab (`goal`, `lanes` or `gates`), fitted to `columns`. */
export const composeEvidence = (evidence, tab, { columns, glyphs: glyphMode = "basic" }) => {
  const glyphs = glyphSet(glyphMode);
  const rows = [];
  const line = (...parts) => rows.push(clipRow(parts, columns));
  if (tab === "lanes") {
    if (evidence.lanes.length === 0) line(span("No subagents in this session.", { fg: PALETTE.dim }));
    for (const lane of evidence.lanes) {
      const color = lane.status === "failed" ? PALETTE.red : lane.status === "running" ? PALETTE.green : PALETTE.dim;
      line(span(`${lane.status === "failed" ? glyphs.fail : glyphs.lane} `, { fg: color }), span(lane.name, { fg: PALETTE.white }), span(`  ${lane.type} · ${lane.status}${lane.quiet ? ` · quiet ${lane.quiet}` : ""}`, { fg: PALETTE.dim }));
    }
    return rows;
  }
  if (tab === "gates") {
    if (evidence.work) line(span("plan  ", { fg: PALETTE.dim }), span([evidence.work.plan ?? "plan", `${evidence.work.done}/${evidence.work.total}`, blockedWords(evidence.work)].filter(Boolean).join(" · "), { fg: PALETTE.white }));
    if (evidence.gates.length === 0) line(span("No gate is armed in this session.", { fg: PALETTE.dim }));
    for (const entry of gateEntries(evidence.gates, glyphs)) line(...entry);
    if (evidence.icons) line(span("icons ", { fg: PALETTE.dim }), span(evidence.icons, { fg: PALETTE.dim }));
    return rows;
  }
  const goal = evidence.goal;
  if (!goal) {
    line(span("No litgoal goal in this project for this session.", { fg: PALETTE.dim }));
  } else {
    line(span("goal  ", { fg: PALETTE.dim }), span(goal.objective, { fg: PALETTE.white, bold: true }), span(`  ${goal.status}`, { fg: PALETTE.dim }));
    line(span(""));
    for (const criterion of goal.criteria) {
      const mark = criterion.status === "pass" ? [glyphs.done, PALETTE.green] : criterion.status === "fail" || criterion.status === "blocked" ? [glyphs.fail, PALETTE.red] : ["·", PALETTE.faint];
      const tail = `  ${criterion.ago}`;
      const description = truncateToWidth(criterion.description, Math.max(8, columns - textWidth(criterion.id) - textWidth(tail) - 5));
      line(span(`${mark[0]} `, { fg: mark[1] }), span(criterion.id, { fg: PALETTE.white }), span(`  ${description}`, { fg: PALETTE.dim }), span(tail, { fg: PALETTE.dim }));
    }
    for (const blocker of goal.blockers) line(span(`${glyphs.flag} `, { fg: PALETTE.amber }), span(blocker, { fg: PALETTE.amber }));
    if (goal.reviewBlocked) line(span(`${glyphs.flag} `, { fg: PALETTE.amber }), span("review: blocked", { fg: PALETTE.amber }));
  }
  if (evidence.timeline.length) {
    line(span(""));
    for (const entry of evidence.timeline) {
      const color = entry.event.startsWith("evidence") ? PALETTE.accent : entry.event.startsWith("checkpoint") ? PALETTE.violet : PALETTE.green;
      line(span(entry.ago.padEnd(10), { fg: PALETTE.dim }), span(entry.event.padEnd(20), { fg: color }), span(entry.detail, { fg: PALETTE.dim }));
    }
  }
  return rows;
};
