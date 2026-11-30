export const HUD_ACCENT_THEMES = Object.freeze([
  { name: "cyan", code: 81, mood: "LitClaude default" },
  { name: "blue", code: 39, mood: "electric blue" },
  { name: "teal", code: 49, mood: "bright teal" },
  { name: "green", code: 118, mood: "neon green" },
  { name: "lavender", code: 177, mood: "bright violet" },
  { name: "rose", code: 198, mood: "hot pink" },
  { name: "gold", code: 220, mood: "signal amber" },
  { name: "orange", code: 208, mood: "vivid orange" },
  { name: "slate", code: 75, mood: "ice blue" },
  { name: "gray", code: 231, mood: "bright white" },
]);

const accentNames = new Set(HUD_ACCENT_THEMES.map((theme) => theme.name));

export const normalizeHudAccent = (value) => {
  const normalized = String(value || "").trim().toLowerCase();
  return accentNames.has(normalized) ? normalized : "cyan";
};

export const themeForAccent = (value) => {
  const normalized = normalizeHudAccent(value);
  return HUD_ACCENT_THEMES.find((theme) => theme.name === normalized) ?? HUD_ACCENT_THEMES[0];
};

export const accentCodeForName = (value) => themeForAccent(value).code;

// An unset appearance keeps the original dark-terminal look; light and unknown opt
// into default-foreground text.
export const normalizeHudAppearance = (value) => {
  const normalized = String(value || "").trim().toLowerCase();
  if (!normalized) return "dark";
  return normalized === "light" || normalized === "dark" ? normalized : "unknown";
};

export const normalizeHudColorDepth = (value) => {
  const normalized = String(value || "").trim().toLowerCase();
  if (["truecolor", "24bit", "24"].includes(normalized)) return "truecolor";
  if (["256", "256color", "ansi256"].includes(normalized)) return "256";
  if (["16", "ansi16", "ansi"].includes(normalized)) return "16";
  if (["plain", "none", "0"].includes(normalized)) return "plain";
  return "";
};

export const ansi16CodeForAccent = (value) => ({
  cyan: 36,
  blue: 34,
  teal: 36,
  green: 32,
  lavender: 35,
  rose: 35,
  gold: 33,
  orange: 33,
  slate: 36,
  gray: 37,
}[normalizeHudAccent(value)] ?? 36);

// --- LitClaude neon brand banner (D21) -------------------------------------
// `[🔥LIT vX.Y.Z]` rendered as a neon glow. Truecolor terminals get a
// per-letter hot-pink -> electric-cyan gradient; 256-color terminals fall back
// to bright-magenta bold; NO_COLOR is plain text. The 🔥 is mandatory and the
// brand is accent-independent (LITCLAUDE_HUD_ACCENT still themes the HUD body).
const NEON_BRAND = "LIT";
export const NEON_START = Object.freeze([255, 45, 149]); // #ff2d95 hot pink
export const NEON_END = Object.freeze([0, 229, 255]); // #00e5ff electric cyan
const PILL_START = Object.freeze([139, 233, 253]); // #8be9fd, Synthwave chrome stop 1
const PILL_END = Object.freeze([255, 154, 213]); // #ff9ad5, Synthwave chrome stop 4

// The xterm palette entry (16-255) nearest to an RGB colour: the 6x6x6 cube or the 24-step grey ramp, whichever is
// closer. A 256-colour terminal gets the same gradient as a truecolor one, in the nearest values it has.
const CUBE_LEVELS = [0, 95, 135, 175, 215, 255];
export const nearestXterm256 = (red, green, blue) => {
  const nearLevel = (value) => CUBE_LEVELS.reduce((best, level, index) => (Math.abs(level - value) < Math.abs(CUBE_LEVELS[best] - value) ? index : best), 0);
  const cube = 16 + 36 * nearLevel(red) + 6 * nearLevel(green) + nearLevel(blue);
  const grey = 232 + Math.max(0, Math.min(23, Math.round(((red + green + blue) / 3 - 8) / 10)));
  const distance = (code) => {
    const target = code >= 232
      ? [8 + (code - 232) * 10, 8 + (code - 232) * 10, 8 + (code - 232) * 10]
      : [CUBE_LEVELS[Math.floor((code - 16) / 36)], CUBE_LEVELS[Math.floor((code - 16) / 6) % 6], CUBE_LEVELS[(code - 16) % 6]];
    return target.reduce((sum, value, index) => sum + (value - [red, green, blue][index]) ** 2, 0);
  };
  return distance(grey) < distance(cube) ? grey : cube;
};

export const supportsTruecolor = (env = process.env) => {
  // The portable signal: terminals that export COLORTERM=truecolor|24bit.
  if (/truecolor|24bit/iu.test(String(env.COLORTERM || ""))) return true;
  // Windows Terminal (including WSL2) renders 24-bit color but does NOT export
  // COLORTERM into the shell — it advertises itself via WT_SESSION instead.
  // Without this, WSL2 users get the 256-color magenta fallback by mistake.
  if (env.WT_SESSION) return true;
  // Claude Code may sanitize WT_SESSION before invoking statusLine commands,
  // while keeping WSL markers. Preserve the Windows Terminal/WSL2 gradient path.
  if (env.WSL_DISTRO_NAME || env.WSL_INTEROP) return true;
  // 24-bit terminal emulators that may not set COLORTERM in every shell.
  if (/\b(?:vscode|hyper|wezterm|ghostty|iterm\.app)\b/iu.test(String(env.TERM_PROGRAM || ""))) return true;
  // terminfo direct-color / truecolor entries (e.g. xterm-direct, *-truecolor).
  if (/-direct|truecolor/iu.test(String(env.TERM || ""))) return true;
  return false;
};

export const hudColorDepth = (env = process.env) => {
  if (Object.hasOwn(env, "NO_COLOR") || env.LITCLAUDE_HUD_NO_COLOR === "1" || /^dumb$/iu.test(String(env.TERM || ""))) return "plain";
  const override = normalizeHudColorDepth(env.LITCLAUDE_HUD_COLOR_DEPTH);
  if (override) return override;
  if (supportsTruecolor(env)) return "truecolor";
  return /256color/iu.test(String(env.TERM || "")) ? "256" : "16";
};

export const litBrandPrefix = (version, { noColor = false, truecolor = false, depth = "", appearance = "dark", roundCaps = false } = {}) => {
  const label = `[🔥${NEON_BRAND} v${version}]`;
  if (noColor) return label;
  const resolvedDepth = depth || (truecolor ? "truecolor" : "256");
  if (resolvedDepth === "plain") return label;
  if (appearance === "unknown") return `\x1b[0m${label}\x1b[0m`;
  if (appearance === "light") return `\x1b[0m\x1b[1m${label}\x1b[0m`;
  if (resolvedDepth === "16") return `\x1b[0m\x1b[1m\x1b[36m${label}\x1b[0m`;
  if (resolvedDepth !== "truecolor") {
    // 256-color neon fallback: bright magenta, bold.
    return `\x1b[0m\x1b[1m\x1b[38;5;201m${label}\x1b[0m`;
  }
  // Synthwave badge: the label sits on a cyan-to-rose pill (LitClaude chrome stops) in dark ink.
  const pill = [...` 🔥${NEON_BRAND} v${version} `];
  const n = pill.length;
  let out = "\x1b[0m\x1b[1m\x1b[38;2;11;14;20m";
  for (let i = 0; i < n; i += 1) {
    const t = n === 1 ? 0 : i / (n - 1);
    const [r, g, b] = PILL_START.map((v, k) => Math.round(v + (PILL_END[k] - v) * t));
    // Round caps take the pill's two padding cells, in the same colour.
    out += roundCaps && (i === 0 || i === n - 1)
      ? `\x1b[0m\x1b[38;2;${r};${g};${b}m${i === 0 ? "\ue0b6\x1b[1m\x1b[38;2;11;14;20m" : "\ue0b4"}`
      : `\x1b[48;2;${r};${g};${b}m${pill[i]}`;
  }
  return `${out}\x1b[0m`;
};
