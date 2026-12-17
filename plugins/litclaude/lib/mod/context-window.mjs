// The window Claude Code's context percent is measured against. Since 2.1.336 that is the user's auto-compact
// window (`/autocompact`, a setting, an environment variable or the model's default), or the model's whole window
// when auto-compact is off. The status line input carries the percent and the tokens but not that window, so it is
// worked out from the two. Pure: the LIT card (a mod, no Node modules) imports this too.

const AUTO_COMPACT_BASE = [2, 1, 336];
const STEPS = [100_000, 50_000, 10_000, 5_000, 1_000];

const measuresAutoCompact = (version) => {
  const parts = /^(\d+)\.(\d+)\.(\d+)/u.exec(String(version ?? ""))?.slice(1).map(Number);
  if (!parts) return false;
  const i = parts.findIndex((part, at) => part !== AUTO_COMPACT_BASE[at]);
  return i === -1 || parts[i] > AUTO_COMPACT_BASE[i];
};

/**
 * The window in tokens, or null when nothing says. `known` is the window this session showed last: it stays while it
 * still fits, so a coarse early percent cannot make the label jump between neighbours.
 */
export const contextWindowOf = ({ size, percent, tokens, version, known = null }) => {
  if (percent >= 1 && percent < 100 && tokens > 0) {
    // The host may round the percent: every window within half a point fits, and people pick round ones.
    const low = (tokens * 100) / (percent + 0.5);
    const high = (tokens * 100) / (percent - 0.5);
    const fits = (window) => window >= low && window <= high;
    const exact = (tokens * 100) / percent;
    const round = STEPS.map((step) => Math.round(exact / step) * step);
    return Math.min(size, [known, size, ...round].find((window) => window > 0 && fits(window)) ?? Math.round(exact));
  }
  return known ?? (measuresAutoCompact(version) && size > 200_000 ? null : size);
};

/**
 * The card's percent: `hostPercent` is `$.session.usage()`'s, which counts against the model's whole window, and
 * `record` what the status line last drew. The two agree on the status line's figure; when the record is behind,
 * the host's percent is carried over to the same window.
 */
export const contextFigure = (hostPercent, record) => {
  if (!Number.isFinite(hostPercent)) return null;
  if (!record) return hostPercent;
  const near = (percent) => Math.abs(percent - hostPercent) <= 1.5;
  if (near((record.percent * record.window) / record.size) || near(record.percent)) return record.percent;
  return Math.min(100, (hostPercent * record.size) / record.window);
};
