import assert from "node:assert/strict";
import test from "node:test";

import {
  HUD_ACCENT_THEMES,
  accentCodeForName,
  hudColorDepth,
  litBrandPrefix,
  normalizeHudAccent,
  normalizeHudAppearance,
  nearestXterm256,
  normalizeHudColorDepth,
} from "../plugins/litclaude/lib/hud-accent-palette.mjs";

test("nearestXterm256 maps an RGB colour to the closest xterm palette entry, cube or grey ramp", () => {
  assert.equal(nearestXterm256(0, 0, 0), 16);
  assert.equal(nearestXterm256(255, 255, 255), 231);
  assert.equal(nearestXterm256(128, 128, 128), 244, "a mid grey lands on the grey ramp, not on a cube corner");
  assert.equal(nearestXterm256(255, 0, 0), 196);
  assert.equal(nearestXterm256(255, 95, 135), 204, "an exact cube colour maps to itself");
  for (const [red, green, blue] of [[255, 45, 149], [255, 99, 55], [0, 229, 255], [11, 14, 20], [250, 250, 250]]) {
    const code = nearestXterm256(red, green, blue);
    assert.ok(Number.isInteger(code) && code >= 16 && code <= 255, `${red},${green},${blue} -> ${code}`);
  }
});

const packageJson = JSON.parse(await import("node:fs/promises").then(({ readFile }) => readFile(new URL("../package.json", import.meta.url), "utf8")));

test("LitClaude HUD accent palette exposes ten vivid choices", () => {
  const expected = [
    ["cyan", 81],
    ["blue", 39],
    ["teal", 49],
    ["green", 118],
    ["lavender", 177],
    ["rose", 198],
    ["gold", 220],
    ["orange", 208],
    ["slate", 75],
    ["gray", 231],
  ];

  assert.deepEqual(
    HUD_ACCENT_THEMES.map((theme) => [theme.name, theme.code]),
    expected,
  );
  assert.equal(new Set(HUD_ACCENT_THEMES.map((theme) => theme.code)).size, 10);
  assert.equal(HUD_ACCENT_THEMES.some((theme) => [60, 66, 132, 136, 139, 173, 245].includes(theme.code)), false);
  assert.equal(normalizeHudAccent("not-a-theme"), "cyan");
  assert.equal(normalizeHudAccent(" ROSE "), "rose");
  assert.equal(accentCodeForName("rose"), 198);
  assert.equal(accentCodeForName("not-a-theme"), 81);
});

test("LitClaude HUD keeps appearance separate from capability depth and preserves WSL detection", () => {
  assert.equal(normalizeHudAppearance("light"), "light");
  assert.equal(normalizeHudAppearance("dark"), "dark");
  assert.equal(normalizeHudAppearance("anything-else"), "unknown");
  assert.equal(normalizeHudAppearance(undefined), "dark");
  assert.equal(normalizeHudAppearance(""), "dark");
  assert.equal(normalizeHudColorDepth("none"), "plain");
  assert.equal(normalizeHudColorDepth("24bit"), "truecolor");
  assert.equal(normalizeHudColorDepth("ansi256"), "256");
  assert.equal(normalizeHudColorDepth("ansi16"), "16");
  assert.equal(hudColorDepth({ COLORTERM: "truecolor", LITCLAUDE_HUD_COLOR_DEPTH: "16" }), "16");
  assert.equal(hudColorDepth({ WSL_DISTRO_NAME: "Ubuntu", TERM: "xterm-256color" }), "truecolor");
  assert.equal(hudColorDepth({ TERM: "xterm-256color" }), "256");
  assert.equal(hudColorDepth({ TERM: "xterm" }), "16");
  assert.equal(hudColorDepth({ TERM: "dumb", COLORTERM: "truecolor" }), "plain");
  assert.equal(hudColorDepth({ NO_COLOR: "", COLORTERM: "truecolor" }), "plain");
  assert.match(litBrandPrefix(packageJson.version, { depth: "16" }), /\x1b\[36m/u);
  assert.doesNotMatch(litBrandPrefix(packageJson.version, { depth: "16" }), /38;5|38;2/u);
  assert.match(litBrandPrefix(packageJson.version, { depth: "truecolor", appearance: "light" }), /^\x1b\[0m\x1b\[1m/u);
  assert.match(litBrandPrefix(packageJson.version, { depth: "truecolor", appearance: "unknown" }), /^\x1b\[0m\[/u);
  assert.match(litBrandPrefix(packageJson.version, { depth: "truecolor", appearance: "dark" }), /^\x1b\[0m\x1b\[1m/u);
});

const luminance = (rgb) => {
  const [r, g, b] = rgb.map((v) => { const c = v / 255; return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4; });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
};
const contrast = (a, b) => {
  const [high, low] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (high + 0.05) / (low + 0.05);
};

test("the truecolor brand pill runs the Tokyo Night stops and every letter reads at 4.5:1 or better", () => {
  for (const roundCaps of [false, true]) {
    const pill = litBrandPrefix("1.1.0", { depth: "truecolor", roundCaps });
    const cells = [...pill.matchAll(/\x1b\[38;2;(\d+);(\d+);(\d+)m\x1b\[48;2;(\d+);(\d+);(\d+)m([^\x1b])/gu)]
      .map((m) => ({ ink: m.slice(1, 4).map(Number), bg: m.slice(4, 7).map(Number), ch: m[7] }));
    const letters = cells.filter((cell) => cell.ch.trim() && cell.ch !== "🔥");
    assert.equal(letters.map((cell) => cell.ch).join(""), "LITv1.1.0", "the label letters each sit on their own cell");
    for (const cell of letters) {
      assert.ok(contrast(cell.ink, cell.bg) >= 4.5, `${cell.ch}: ${contrast(cell.ink, cell.bg).toFixed(2)}:1`);
    }
    if (!roundCaps) {
      assert.deepEqual(cells[0].bg, [125, 207, 255], "starts at #7dcfff");
      assert.deepEqual(cells.at(-1).bg, [247, 118, 142], "ends at #f7768e");
    }
  }
});
