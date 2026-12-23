// The LitFamily extensions notice. Ten skills that make files live on the wjgoarxiv-skills
// marketplace; LitClaude keeps a same-name stub for each. Seven 3D skills sit beside them in the pack with no stub. The installer prints this notice after every
// install or update, and the SessionStart hook shows it once in the first session that runs a new
// version (recorded in LitClaude's own home, beside the update-notifier state). On an upgrade it also
// names what older versions left on disk, and any skill of the user's own that has an extension's name.
// It names no install command to copy: a stub asks y/N in the session and the CLI asks y/N in a terminal
// (the manual `claude plugin` lines stay in each stub's "What moved" and in the README as the fallback).
// Plain text only: no colour, never in a JSON result.
import { lstatSync, readFileSync, readdirSync, realpathSync, renameSync, writeFileSync } from "node:fs";
import { homedir } from "node:os";
import { join, relative, sep } from "node:path";

// Each moved skill and the wjgoarxiv-skills plugin that now ships it.
export const EXTENSION_SKILLS = Object.freeze({
  "lit-pptx": "decks",
  "lit-docx": "documents",
  "lit-xlsx": "sheets",
  "lit-diagram-drawer": "figures",
  "lit-schematic": "figures",
  "lit-scientific-visualization": "figures",
  "frontend-ui-ux": "design",
  "visual-qa": "design",
  "lit-typographic-motion": "video-covers",
  "readme-studio": "video-covers",
});

// The pack also carries seven skills that have no same-name stub in LitClaude: no route word, no suggestion, no
// always-on text. Only the extensions verbs, the notice and the offer know them, so they are kept apart from the ten.
export const PACK_ONLY_SKILLS = Object.freeze({
  "3d-director": "3dscenes",
  "3d-build": "3dscenes",
  "3d-lookdev": "3dscenes",
  "3d-assets": "3dscenes",
  "3d-web": "3dscenes",
  "3d-review": "3dscenes",
  "3d-plant": "3dscenes",
});

/** Every skill the pack installs, each with its plugin: the ten stubbed ones first, then the stubless ones. */
export const PACK_SKILLS = Object.freeze({ ...EXTENSION_SKILLS, ...PACK_ONLY_SKILLS });

const FAMILY_LABELS = Object.freeze({ "video-covers": "video covers", "3dscenes": "3D scenes" });

/** Plain-words names of plugins ("video covers", "3D scenes") joined as "a, b and c", and how many skills they carry. */
export const packWords = (families) => {
  const names = families.map((family) => FAMILY_LABELS[family] ?? family);
  return names.length < 2 ? names.join("") : `${names.slice(0, -1).join(", ")} and ${names.at(-1)}`;
};
export const packSkillCount = (families = null) => Object.values(PACK_SKILLS).filter((family) => !families || families.includes(family)).length;

export const EXTENSIONS_SHELF = "github.com/wjgoarxiv/wjgoarxiv-skills";
export const MARKETPLACE_LINE = "claude plugin marketplace add wjgoarxiv/wjgoarxiv-skills";
export const installLine = (plugin) => `claude plugin install ${plugin}@wjgoarxiv-skills`;

const stableVersion = /^(0|[1-9]\d*)\.(0|[1-9]\d*)\.(0|[1-9]\d*)$/u;
const STATE_FILE = "extensions-notice.json";

const isDirectory = (path) => {
  try {
    const value = lstatSync(path);
    return value.isDirectory() && !value.isSymbolicLink();
  } catch {
    return false;
  }
};

const oldVersions = (parent, currentVersion) => {
  try {
    return readdirSync(parent)
      .filter((name) => stableVersion.test(name) && name !== currentVersion && isDirectory(join(parent, name)))
      .sort((a, b) => a.localeCompare(b, "en", { numeric: true }));
  } catch {
    return [];
  }
};

const homeRelative = (path, home) => {
  const rel = home ? relative(home, path) : "";
  return rel && !rel.startsWith("..") && !rel.startsWith(sep) ? `~/${rel.split(sep).join("/")}` : path;
};

/**
 * What older LitClaude versions left on disk: old version folders of the plugin cache and of the
 * compatibility copy, and the two runtime caches the moved skills used. Only folders that exist.
 */
const versionParents = (claudeHome, litHome) => [join(claudeHome, "plugins", "cache", "litclaude-ai", "litclaude"), join(litHome, "litclaude-ai")];

/** Every old version folder of the plugin cache and of the compatibility copy, as { parent, name, path }. */
export const oldVersionFolders = ({ claudeHome, litHome, currentVersion }) => versionParents(claudeHome, litHome)
  .flatMap((parent) => oldVersions(parent, currentVersion).map((name) => ({ parent, name, path: join(parent, name) })));

export const extensionLeftovers = ({ claudeHome, litHome, cacheHome, currentVersion, home = homedir() }) => {
  const rows = [];
  for (const parent of versionParents(claudeHome, litHome)) {
    const versions = oldVersions(parent, currentVersion);
    if (versions.length > 0) rows.push(`${homeRelative(parent, home)}/ old versions ${versions.join(", ")} (keep ${currentVersion})`);
  }
  for (const name of ["office-runtime", "motion-runtime"]) {
    const path = join(cacheHome, "litclaude", name);
    if (isDirectory(path)) rows.push(homeRelative(path, home));
  }
  return rows;
};

const exists = (path) => {
  try {
    lstatSync(path);
    return true;
  } catch {
    return false;
  }
};

// The real path of a folder, so a cwd reached through a symlink still reads as inside the home folder.
const real = (path) => {
  try {
    return realpathSync(path);
  } catch {
    return path;
  }
};

// A path for a shell line: "$HOME/..." under the home folder, single-quoted otherwise.
const shellPath = (path, home) => {
  const rel = home ? relative(home, path) : "";
  if (rel && !rel.startsWith("..") && !rel.startsWith(sep)) return `"$HOME/${rel.split(sep).join("/").replace(/["$`\\]/gu, "\\$&")}"`;
  return `'${path.replaceAll("'", "'\\''")}'`;
};

// One line that moves a same-name skill whole into a dated folder Claude Code does not read.
const moveAsideLine = (path, backups, home) => {
  const folder = shellPath(backups, home);
  const stamped = folder.startsWith('"') ? `${folder.slice(0, -1)}/$(date +%Y%m%d-%H%M%S)"` : `${folder}/"$(date +%Y%m%d-%H%M%S)"`;
  return `d=${stamped}; mkdir -p "$d" && mv ${shellPath(path, home)} "$d"/`;
};

/**
 * Skills of the user's own that carry an extension's name: `<claudeHome>/skills/<id>` (personal) and
 * `<cwd>/.claude/skills/<id>` (project). Claude Code loads such a folder beside the extension's
 * `<plugin>:<id>`, so the two compete for the same requests. Read only; each row carries the line that
 * moves the folder into `extension-backups/<date>/` beside its skills folder, which Claude Code does not read.
 */
export const sameNameSkills = ({ claudeHome, cwd, home = homedir() }) => {
  const realHome = real(home);
  const bases = [{ scope: "personal", base: real(claudeHome) }];
  if (typeof cwd === "string" && cwd) {
    const project = join(real(cwd), ".claude");
    if (project !== bases[0].base) bases.push({ scope: "project", base: project });
  }
  const rows = [];
  for (const { scope, base } of bases) {
    for (const [id, plugin] of Object.entries(PACK_SKILLS)) {
      const path = join(base, "skills", id);
      if (!exists(path)) continue;
      rows.push({
        id, plugin, scope, path,
        shown: homeRelative(path, realHome),
        move: moveAsideLine(path, join(base, "extension-backups"), realHome),
      });
    }
  }
  return rows;
};

/** The notice as lines; `leftovers` adds the upgrade part and `sameName` (from sameNameSkills) the move lines. */
export const extensionsNoticeLines = ({ leftovers = [], sameName = [] } = {}) => [
  "LitFamily extensions",
  "  LitClaude's core is complete and works on its own.",
  `  ${packSkillCount()} skills that make files and 3D scenes (decks, documents, sheets, figures, design, video covers,`,
  `  3D scenes) are LitFamily extensions, kept on the extension shelf at ${EXTENSIONS_SHELF}. Install the ones`,
  "  you use beside LitClaude to get the full LitFamily experience. You type no install command: when a",
  "  request needs one that is not installed, Claude asks you once, y/N, and installs it on a yes.",
  "  Rendering 3D needs Blender, which the pack does not install. The 3D scenes plugin has no stub, so",
  "  no request asks for it: add it with `litclaude-ai extensions install 3dscenes`.",
  "  In a terminal, `litclaude-ai extensions install decks` (or update, remove) shows its plan and asks",
  "  the same y/N; `litclaude-ai extensions list` shows what is installed. Claude Code installs a new copy",
  "  only when the plugin's version has changed, and it loads after /reload-plugins or in a new session.",
  ...(sameName.length === 0 ? [] : [
    "  A skill of your own has the name of an extension, so Claude Code loads it beside the extension and",
    "  the two compete for the same requests. Move it whole into a dated folder Claude Code does not read:",
    ...sameName.flatMap((row) => [`    ${row.shown} competes with ${row.plugin}:${row.id}`, `      ${row.move}`]),
    "  `litclaude-ai extensions check` lists every such folder with its fix line; nothing changes on its own.",
  ]),
  ...(leftovers.length === 0 ? [] : [
    "  Older versions left these behind. The old version folders can be deleted once older Claude Code",
    "  sessions are closed. The extensions reuse the runtime caches, so delete those only if you do not",
    "  install them:",
    ...leftovers.map((row) => `    ${row}`),
    "  `litclaude-ai extensions prune-versions` lists the old version folders; --yes deletes them.",
  ]),
];

const environmentHomes = (env) => {
  const home = env.HOME || homedir();
  return {
    home,
    claudeHome: env.CLAUDE_CONFIG_DIR || env.CLAUDE_HOME || join(home, ".claude"),
    litHome: env.LITCLAUDE_HOME || join(home, ".litclaude"),
    cacheHome: env.XDG_CACHE_HOME || join(home, ".cache"),
  };
};

const insideFolder = (path, folder) => {
  try {
    const rel = relative(realpathSync(folder), realpathSync(path));
    return rel.length > 0 && !rel.startsWith("..") && !rel.startsWith(sep);
  } catch {
    return false;
  }
};

/**
 * The SessionStart notice, once per version: null when this plugin does not run from Claude Code's
 * plugin cache (a checkout or --plugin-dir), when this version already showed it, or when the record
 * cannot be written (so a broken record never repeats it every session).
 */
export const claimSessionExtensionsNotice = ({ pluginRoot, version, cwd, env = process.env, now = Date.now() }) => {
  try {
    if (typeof version !== "string" || !stableVersion.test(version)) return null;
    const homes = environmentHomes(env);
    if (!insideFolder(pluginRoot, join(homes.claudeHome, "plugins", "cache"))) return null;
    if (!isDirectory(homes.litHome)) return null;
    const record = join(homes.litHome, STATE_FILE);
    try {
      if (lstatSync(record).isSymbolicLink()) return null;
      if (JSON.parse(readFileSync(record, "utf8")).version === version) return null;
    } catch {
      // No record yet, or an unreadable one: show the notice and rewrite it.
    }
    const staging = `${record}.${process.pid}.tmp`;
    writeFileSync(staging, `${JSON.stringify({ version, shownAt: new Date(now).toISOString() })}\n`, { flag: "wx" });
    renameSync(staging, record);
    const leftovers = extensionLeftovers({ ...homes, currentVersion: version });
    const sameName = sameNameSkills({ claudeHome: homes.claudeHome, cwd, home: homes.home });
    return extensionsNoticeLines({ leftovers, sameName }).join("\n");
  } catch {
    return null;
  }
};
