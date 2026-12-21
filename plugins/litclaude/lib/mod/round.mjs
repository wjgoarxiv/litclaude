// The one answer to "does this terminal draw the round caps (U+E0B6, U+E0B4)?", for the status line, the
// card and the installer. The person's glyph setting wins; then terminals that draw the caps themselves;
// over SSH the fonts here are not the ones on screen; otherwise a Nerd Font installed here, told by file
// names alone. No Node built-ins: the card reads folders through the host, the rest through lib/round-caps.mjs.

// Auto is the only choice that draws round ends. The card's saved `glyphs` option keeps `nerd` and
// `basic`; a saved `round` or `square` from an older install is read as auto. The environment keeps
// one escape for a terminal that shows broken boxes: `square` (or its other name `basic`).
const WORDS = { auto: "auto", nerd: "nerd", basic: "basic" };
const ENV_WORDS = { auto: "auto", basic: "basic", square: "basic" };
const FONT_NAME = /(?:nerd[ _-]?font|[a-z0-9]NF[MP]?[-_. ]).*\.(?:ttf|otf|ttc)$/iu;
const MAX_NAMES = 4000;
const MAX_FOLDERS = 200;
const MAX_LEVELS = 3;

/** "auto", "nerd" or "basic" for a saved value; null for anything else, a saved `round` or `square` included. */
export const glyphWord = (value) => (Object.hasOwn(WORDS, value ?? "") ? WORDS[value] : null);

/** "auto" or "basic" for `LITCLAUDE_HUD_GLYPHS` (`square` is its escape); null for anything else. */
export const envGlyphWord = (value) => (Object.hasOwn(ENV_WORDS, value ?? "") ? ENV_WORDS[value] : null);

/** `LITCLAUDE_HUD_GLYPHS`, then the card's `glyphs` option; "auto" when neither chooses. */
export const glyphSetting = (env, option) => envGlyphWord(env?.LITCLAUDE_HUD_GLYPHS) ?? glyphWord(option) ?? "auto";

export const drawsRoundCaps = (env) => Boolean(env?.WT_SESSION || env?.KITTY_WINDOW_ID)
  || env?.TERM === "xterm-kitty" || /^(?:vscode|wezterm|ghostty)$/iu.test(env?.TERM_PROGRAM ?? "");

/** XDG_DATA_HOME, or null when it is not an absolute path: the XDG rule ignores a relative one. */
export const xdgDataHome = (env) => {
  const path = env?.XDG_DATA_HOME?.trim();
  return /^(?:[\\/]|[a-z]:[\\/])/iu.test(path ?? "") ? path : null;
};

/** Every platform's font folders the environment names; one that is not here is simply empty. */
export const fontFolders = (env) => {
  const home = env?.HOME?.trim();
  const data = xdgDataHome(env) || (home && `${home}/.local/share`);
  return [
    home && `${home}/Library/Fonts`, "/Library/Fonts",
    data && `${data}/fonts`, home && `${home}/.fonts`, "/usr/local/share/fonts", "/usr/share/fonts",
    env?.LOCALAPPDATA && `${env.LOCALAPPDATA}/Microsoft/Windows/Fonts`, env?.WINDIR && `${env.WINDIR}/Fonts`,
  ].filter(Boolean);
};

/** Whether a Nerd Font's file name is in `folders`. `list(path)` gives { name, kind, isLink } entries; no font is opened. */
export const findNerdFont = async (list, folders) => {
  let names = 0;
  let opened = 0;
  let level = folders;
  for (let depth = 0; depth < MAX_LEVELS; depth += 1) {
    const below = [];
    for (const folder of level) {
      opened += 1;
      if (opened > MAX_FOLDERS) return false;
      let entries = [];
      try {
        entries = await list(folder);
      } catch {
        // A missing or unreadable folder holds no font we can name.
      }
      for (const entry of Array.isArray(entries) ? entries : []) {
        names += 1;
        if (names > MAX_NAMES) return false;
        if ((entry.kind === "file" || entry.isLink) && FONT_NAME.test(entry.name)) return true;
        if (entry.kind !== "file" && !entry.isLink) below.push(`${folder}/${entry.name}`);
      }
    }
    level = below;
  }
  return false;
};

/** `hasFont` is asked only when neither the setting nor the terminal has answered, and never over SSH. */
export const roundCaps = async ({ env, setting = glyphSetting(env), hasFont }) => {
  if (setting !== "auto") return setting !== "basic";
  return drawsRoundCaps(env) || (!env?.SSH_CONNECTION && await hasFont());
};
