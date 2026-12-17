// The LIT brand pill's colours, shared by the status line (hud-accent-palette.mjs) and the mod's cards:
// Tokyo Night stops from cyan to red, and tone-on-tone ink for the letters on them. Pure colour math,
// with no environment access, so the mod may load it.

// Tokyo Night stops for the brand pill: cyan → blue → magenta → red.
export const PILL_STOPS = Object.freeze([[125, 207, 255], [122, 162, 247], [187, 154, 247], [247, 118, 142]]);
export const pillStop = (t) => {
  const at = t * (PILL_STOPS.length - 1);
  const i = Math.min(PILL_STOPS.length - 2, Math.floor(at));
  return PILL_STOPS[i].map((v, k) => Math.round(v + (PILL_STOPS[i + 1][k] - v) * (at - i)));
};
// WCAG 2 contrast between two RGB colours.
const channel = (v) => { const c = v / 255; return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4; };
const luminance = ([r, g, b]) => 0.2126 * channel(r) + 0.7152 * channel(g) + 0.0722 * channel(b);
const contrastRatio = (a, b) => {
  const [high, low] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (high + 0.05) / (low + 0.05);
};
const hueOf = ([r, g, b]) => {
  const [x, y, z] = [r / 255, g / 255, b / 255];
  const max = Math.max(x, y, z);
  const d = max - Math.min(x, y, z);
  if (d === 0) return 0;
  const h = max === x ? ((y - z) / d) % 6 : max === y ? (z - x) / d + 2 : (x - y) / d + 4;
  return (h * 60 + 360) % 360;
};
const fromHsl = (h, s, l) => {
  const a = s * Math.min(l, 1 - l);
  const f = (n) => { const k = (n + h / 30) % 12; return Math.round(255 * (l - a * Math.max(-1, Math.min(k - 3, 9 - k, 1)))); };
  return [f(0), f(8), f(4)];
};
// Tone-on-tone ink: the cell's own hue, deepened from `start` until it reads at 4.5:1 or better.
export const toneInk = (bg, start = 0.4) => {
  for (let step = 0; step < 40; step += 1) {
    const ink = fromHsl(hueOf(bg), 0.95, start - step * 0.01);
    if (contrastRatio(ink, bg) >= 4.5) return ink;
  }
  return [0, 0, 0];
};
