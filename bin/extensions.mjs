// `litclaude-ai extensions <verb>`: manage the LitFamily extensions from LitClaude's own CLI. In Claude Code the
// extensions are plugins of the wjgoarxiv-skills marketplace, so Claude Code itself installs, updates and removes
// them (its plugin cache is the destination, and its installed_plugins.json record is the receipt). These verbs
// read that record, look for a skill of the user's own with an extension's name, and run Claude Code's own plugin
// commands in the order the stubs give them. Every write verb prints its plan; in a terminal install, update and
// remove then ask once (`Install now? [y/N]`, default No), and `--yes` runs the plan without asking.
import { createInterface } from "node:readline";
import { existsSync, lstatSync, readFileSync, readdirSync, realpathSync, rmSync } from "node:fs";
import { homedir } from "node:os";
import { join, resolve, sep } from "node:path";
import { spawnSync } from "node:child_process";
import { shellFreeCommand } from "../plugins/litclaude/lib/npm-invocation.mjs";
import {
  MARKETPLACE_LINE,
  PACK_SKILLS,
  extensionLeftovers,
  installLine,
  oldVersionFolders,
  sameNameSkills,
} from "../plugins/litclaude/lib/extensions-notice.mjs";

export const MARKETPLACE = "wjgoarxiv-skills";
export const DEFAULT_SOURCE = "wjgoarxiv/wjgoarxiv-skills";
export const CLI = "litclaude-ai extensions";
export const FAMILIES = Object.freeze([...new Set(Object.values(PACK_SKILLS))]);
const STAMP = /^\d{8}-\d{6}$/u;
const DAY_MS = 24 * 60 * 60 * 1000;

const pluginId = (family) => `${family}@${MARKETPLACE}`;
const idsOf = (family) => Object.keys(PACK_SKILLS).filter((id) => PACK_SKILLS[id] === family);

const readJson = (path) => {
  try {
    return JSON.parse(readFileSync(path, "utf8"));
  } catch {
    return null;
  }
};

const lstat = (path) => {
  try {
    return lstatSync(path);
  } catch {
    return null;
  }
};

const realDir = (path) => {
  const value = lstat(path);
  return Boolean(value && value.isDirectory() && !value.isSymbolicLink());
};

// Bytes under a folder, without following symlinks; null when a folder inside cannot be read.
const folderBytes = (path) => {
  const value = lstat(path);
  if (!value) return 0;
  if (!value.isDirectory() || value.isSymbolicLink()) return value.size;
  let names;
  try {
    names = readdirSync(path);
  } catch {
    return null;
  }
  let total = 0;
  for (const name of names) {
    const bytes = folderBytes(join(path, name));
    if (bytes === null) return null;
    total += bytes;
  }
  return total;
};

const sumBytes = (rows) => (rows.some((row) => row.bytes === null) ? null : rows.reduce((sum, row) => sum + row.bytes, 0));

const realpath = (path) => {
  try {
    return realpathSync(path);
  } catch {
    return null;
  }
};

// A project-scope (or local) install belongs to the folder it was made in; it counts here only from that folder.
const appliesHere = (entry, cwd) => {
  if (entry.scope === "user" || !entry.projectPath) return true;
  const project = realpath(entry.projectPath);
  const here = realpath(cwd);
  return Boolean(project && here && (here === project || here.startsWith(`${project}${sep}`)));
};

export const formatBytes = (bytes) => {
  if (bytes === null) return "size unknown";
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KiB`;
  return `${(bytes / 1024 / 1024).toFixed(1)} MiB`;
};

const describeSource = (record) => {
  const source = record?.source ?? {};
  if (source.source === "directory" || source.source === "file") return { text: source.path, path: source.path };
  if (source.source === "github") return { text: `github ${source.repo}` };
  if (source.source === "git" || source.source === "url") return { text: source.url };
  return { text: JSON.stringify(source) };
};

/** Everything the verbs read: the host's marketplace and plugin records, same-name skills and backups. */
export const readExtensionsState = ({ claudeHome, cwd, home = homedir() }) => {
  const known = readJson(join(claudeHome, "plugins", "known_marketplaces.json")) ?? {};
  const registry = readJson(join(claudeHome, "plugins", "installed_plugins.json"))?.plugins ?? {};
  const record = known[MARKETPLACE];
  let marketplace = null;
  if (record) {
    const source = describeSource(record);
    // The plugins the host's own copy of the shelf lists; null when that copy cannot be read.
    const copy = typeof record.installLocation === "string" ? record.installLocation : source.path;
    const listed = copy ? readJson(join(copy, ".claude-plugin", "marketplace.json"))?.plugins : null;
    marketplace = {
      source: source.text, path: source.path ?? null, missing: Boolean(source.path) && !lstat(source.path),
      plugins: Array.isArray(listed) ? listed.map((plugin) => plugin?.name) : null,
    };
  }
  const installed = {};
  for (const family of FAMILIES) {
    const entries = registry[pluginId(family)];
    if (Array.isArray(entries) && entries.length > 0) {
      installed[family] = entries.map((entry) => ({
        scope: entry.scope ?? "user",
        version: entry.version ?? "unknown",
        installedAt: entry.installedAt ?? null,
        installPath: entry.installPath ?? null,
        projectPath: entry.projectPath ?? null,
        missing: typeof entry.installPath === "string" && !lstat(entry.installPath),
      }));
    }
  }
  const sameName = sameNameSkills({ claudeHome, cwd, home });
  const extensions = Object.entries(PACK_SKILLS).map(([id, family]) => {
    const install = installed[family] ?? [];
    const others = sameName.filter((row) => row.id === id);
    const state = install.length > 0 ? (others.length > 0 ? "competing" : "installed") : others.length > 0 ? "user-managed" : "not installed";
    return { id, plugin: family, state, install, others };
  });
  return { marketplace, installed, extensions, sameName, backups: listBackups({ claudeHome, cwd }) };
};

// When a backup was made, from its `YYYYmmdd-HHMMSS` name (local time, as `date` wrote it).
const stampTime = (name) => {
  const [, y, mo, d, h, mi, s] = name.match(/^(\d{4})(\d\d)(\d\d)-(\d\d)(\d\d)(\d\d)$/u).map(Number);
  return new Date(y, mo - 1, d, h, mi, s).getTime();
};

// The backups folder of a base (`<claude home>` or `<project>/.claude`): a real folder that sits directly in the
// base, reached through no symlink below it. Returns its real path, or null.
const backupsParent = (base, { baseMayBeLink }) => {
  const parent = join(base, "extension-backups");
  if (!realDir(parent) || (!baseMayBeLink && !realDir(base))) return null;
  const realBase = realpath(base);
  const realParent = realpath(parent);
  return realBase && realParent === join(realBase, "extension-backups") ? realParent : null;
};

/** Dated backup folders under `<claude home>/extension-backups` and `<project>/.claude/extension-backups`. */
export const listBackups = ({ claudeHome, cwd, now = Date.now() }) => {
  // The Claude home may itself be a symlink (dotfile setups); a project `.claude` may not.
  const bases = [[claudeHome, true]];
  if (cwd) bases.push([join(cwd, ".claude"), false]);
  const rows = [];
  const seen = new Set();
  for (const [base, baseMayBeLink] of bases) {
    const shown = join(base, "extension-backups");
    if (!lstat(shown)) continue;
    const parent = backupsParent(base, { baseMayBeLink });
    if (!parent) {
      if (seen.has(realpath(shown))) continue;
      rows.push({ path: shown, name: "extension-backups", dated: false, linked: true, bytes: 0, contents: [] });
      continue;
    }
    if (seen.has(parent)) continue;
    seen.add(parent);
    let names = [];
    try {
      names = readdirSync(shown).sort();
    } catch {
      rows.push({ path: shown, name: "extension-backups", dated: false, unreadable: true, bytes: 0, contents: [] });
      continue;
    }
    for (const name of names) {
      const path = join(shown, name);
      const value = lstat(path);
      const dated = STAMP.test(name) && Boolean(value?.isDirectory()) && !value.isSymbolicLink();
      let contents = [];
      if (dated) {
        try {
          contents = readdirSync(path);
        } catch {
          contents = [];
        }
      }
      const ageDays = dated ? Math.floor((now - stampTime(name)) / DAY_MS) : null;
      rows.push({ path, parent, name, dated, bytes: dated ? folderBytes(path) : 0, ageDays, contents });
    }
  }
  return rows;
};

/** What `check` reports: problems that need action (each with its fix line) and notes that do not. */
export const checkExtensions = ({ claudeHome, cwd, home = homedir(), litHome, cacheHome, currentVersion }) => {
  const state = readExtensionsState({ claudeHome, cwd, home });
  const problems = [];
  for (const row of state.sameName) {
    const installed = Boolean(state.installed[row.plugin]);
    problems.push({
      kind: installed ? "competing" : "user-managed",
      text: installed
        ? `${row.shown} competes with ${row.plugin}:${row.id}; Claude Code loads both`
        : `${row.shown} is a skill of your own with the name of an extension; it would compete with ${row.plugin}:${row.id}`,
      fix: row.move,
    });
  }
  if (state.marketplace?.missing) {
    problems.push({
      kind: "source-missing",
      text: `the ${MARKETPLACE} marketplace points at ${state.marketplace.path}, which no longer exists`,
      fix: MARKETPLACE_LINE,
    });
  }
  for (const [family, entries] of Object.entries(state.installed)) {
    for (const entry of entries.filter((item) => item.missing)) {
      problems.push({
        kind: "install-missing",
        text: `${pluginId(family)} is recorded at ${entry.installPath}, which no longer exists`,
        fix: `claude plugin uninstall ${pluginId(family)} && ${installLine(family)}`,
      });
    }
  }
  const notes = [];
  const dated = state.backups.filter((row) => row.dated);
  if (dated.length > 0) {
    const bytes = sumBytes(dated);
    notes.push({ text: `${dated.length} backup folder(s) in extension-backups, ${formatBytes(bytes)}`, fix: `${CLI} prune-backups` });
  }
  if (litHome && cacheHome && currentVersion) {
    for (const row of extensionLeftovers({ claudeHome, litHome, cacheHome, currentVersion, home })) {
      notes.push({ text: `left by an older LitClaude: ${row}` });
    }
  }
  return { ...state, problems, notes };
};

const VERBS = new Set(["list", "check", "install", "update", "remove", "prune-backups", "prune-versions"]);

const usageText = `Usage: ${CLI} <list|check|install|update|remove|prune-backups|prune-versions> [...]
  list [--json]                     each extension: installed, not installed, or a skill of your own
  check [--json]                    what needs action, with the line that fixes it (exit 1 when something does)
  install <id|plugin...|--all>      add the shelf if needed, then claude plugin install
  update [<id|plugin...>|--all]     refresh the shelf, then claude plugin update each installed plugin
  remove <id|plugin...>             claude plugin uninstall; never touches a skill folder of your own
  prune-backups [--older-than <days>]  list dated backups in extension-backups; delete them with --yes
  prune-versions                    list the version folders older LitClaude installs left; delete them with --yes
Plugins: ${FAMILIES.join(", ")} (--family <plugin> names one; --all names every one).
Write verbs print their plan; in a terminal install, update and remove then ask y/N, and --yes runs it. --from <path> uses a local wjgoarxiv-skills clone,
and --allow-shadow lets install go on beside a same-name skill of your own (with a warning).
`;

export const parseExtensionsArgs = (args) => {
  const options = { verb: args[0], targets: [], all: false, yes: false, dryRun: false, json: false, from: null, allowShadow: false, olderThan: null };
  for (let index = 1; index < args.length; index += 1) {
    const arg = args[index];
    const value = () => {
      const next = args[index + 1];
      if (next === undefined || next.startsWith("--")) throw new Error(`${arg} needs a value`);
      index += 1;
      return next;
    };
    if (arg === "--yes" || arg === "-y") options.yes = true;
    else if (arg === "--dry-run" || arg === "--dry-run=true") options.dryRun = true;
    else if (arg === "--json") options.json = true;
    else if (arg === "--all") options.all = true;
    else if (arg === "--allow-shadow") options.allowShadow = true;
    else if (arg === "--from") options.from = value();
    else if (arg === "--family") options.targets.push(value());
    else if (arg === "--older-than") {
      const days = Number(value());
      if (!Number.isInteger(days) || days < 0) throw new Error("--older-than takes a whole number of days");
      options.olderThan = days;
    } else if (arg.startsWith("-")) throw new Error(`Unknown extensions option: ${arg}`);
    else options.targets.push(arg);
  }
  // A dry run asked for anywhere wins over --yes, whatever the order.
  if (options.dryRun) options.yes = false;
  return options;
};

/** Plugins named by extension ids or plugin names; an unknown name is an error. */
export const resolveFamilies = (targets) => {
  const families = [];
  for (const target of targets) {
    const family = FAMILIES.includes(target) ? target : PACK_SKILLS[target];
    if (!family) throw new Error(`Unknown extension: ${target}. Extensions: ${Object.keys(PACK_SKILLS).join(", ")}; plugins: ${FAMILIES.join(", ")}`);
    if (!families.includes(family)) families.push(family);
  }
  return families;
};

const runHost = (args, { env, cwd }) => {
  const invocation = shellFreeCommand("claude", args, { env });
  const result = spawnSync(invocation.command, invocation.args, { encoding: "utf8", env, cwd, stdio: ["ignore", "pipe", "pipe"] });
  return { status: result.error ? null : result.status, output: `${result.stdout ?? ""}${result.stderr ?? ""}`.trim(), error: result.error };
};

const hostAvailable = (context) => {
  const result = runHost(["--version"], context);
  return !result.error && result.status === 0;
};

const gitAvailable = ({ env }) => !spawnSync("git", ["--version"], { env, stdio: "ignore" }).error;

const fromHint = (verb = "install") => `Without network access, point the shelf at a local clone instead: ${CLI} ${verb}${verb === "install" ? " <plugin>" : ""} --from <path to a wjgoarxiv-skills clone>`;

// The marketplace step: `--from` (re)points the shelf at a local clone; otherwise the public shelf is added once.
const planMarketplace = (state, options, out) => {
  if (options.from) {
    const path = resolve(options.from);
    const catalog = readJson(join(path, ".claude-plugin", "marketplace.json"));
    if (catalog?.name !== MARKETPLACE) {
      return { error: `--from ${path} is not a ${MARKETPLACE} clone (no .claude-plugin/marketplace.json named ${MARKETPLACE})` };
    }
    if (state.marketplace?.path && resolve(state.marketplace.path) === path) return { steps: [] };
    if (state.marketplace) out.push(`  The ${MARKETPLACE} marketplace now reads from ${state.marketplace.source}; this points it at ${path}.`);
    return { steps: [["plugin", "marketplace", "add", path]] };
  }
  if (state.marketplace?.missing) {
    return { error: `The ${MARKETPLACE} marketplace points at ${state.marketplace.path}, which no longer exists.\n${fromHint(options.verb)}` };
  }
  if (state.marketplace) return { steps: [] };
  return { steps: [["plugin", "marketplace", "add", DEFAULT_SOURCE]], needsGit: true };
};

const shownLine = (args) => `claude ${args.map((arg) => (/^[\w@./:=+-]+$/u.test(arg) ? arg : `'${arg.replaceAll("'", "'\\''")}'`)).join(" ")}`;

const runSteps = (steps, context, write) => {
  for (const step of steps) {
    write(`  running: ${shownLine(step)}`);
    const result = runHost(step, context);
    if (result.status !== 0) {
      if (result.output) write(result.output.split("\n").map((line) => `    ${line}`).join("\n"));
      return { failed: step, output: result.output };
    }
    if (result.output) write(`    ${result.output.split("\n").filter(Boolean).at(-1)}`);
  }
  return { failed: null };
};

const listLines = (state) => {
  const lines = [
    "LitFamily extensions (Claude Code plugins from the wjgoarxiv-skills marketplace)",
    `  Marketplace: ${state.marketplace ? `${MARKETPLACE} from ${state.marketplace.source}${state.marketplace.missing ? " (missing)" : ""}` : "not added"}`,
  ];
  for (const row of state.extensions) {
    const head = `  ${row.id.padEnd(30)} ${row.plugin.padEnd(13)}`;
    if (row.install.length === 0) lines.push(`${head}${row.state === "user-managed" ? "not installed; a skill of your own has this name" : "not installed"}`);
    for (const entry of row.install) {
      lines.push(`${head}installed ${entry.version} (${entry.scope}${entry.installedAt ? `, ${entry.installedAt.slice(0, 10)}` : ""})${entry.missing ? " - its folder is gone" : ""}`);
    }
    for (const other of row.others) lines.push(`${" ".repeat(47)}${row.state === "competing" ? "competes with" : "your own skill:"} ${other.shown} (${other.scope})`);
  }
  return lines;
};

// One y/N answer; only an explicit y or yes counts. Enter, end of input or anything else is No.
export const askYesNo = (question, { stdin = process.stdin, stdout = process.stdout } = {}) => new Promise((done) => {
  const rl = createInterface({ input: stdin, output: stdout, terminal: false });
  let settled = false;
  const settle = (answer) => {
    if (settled) return;
    settled = true;
    rl.close();
    done(/^\s*y(?:es)?\s*$/iu.test(answer));
  };
  rl.once("line", settle);
  rl.once("close", () => settle(""));
  stdout.write(question);
});

// A person at a terminal: both ends are TTYs and this is not CI. LITCLAUDE_EXTENSIONS_PROMPT=1/0 forces it, as the
// installer's other *_PROMPT switches do. --yes, --dry-run and --json never ask.
export const extensionsMayAsk = (options, { env = process.env, stdin = process.stdin, stdout = process.stdout } = {}) => {
  if (options.yes || options.dryRun || options.json) return false;
  if (env.LITCLAUDE_EXTENSIONS_PROMPT === "1") return true;
  if (env.LITCLAUDE_EXTENSIONS_PROMPT === "0") return false;
  return Boolean(stdin.isTTY && stdout.isTTY && !Object.hasOwn(env, "CI"));
};

export const runExtensionsCli = (args, {
  env = process.env, cwd = process.cwd(), claudeHome, litHome, cacheHome, currentVersion,
  stdout = process.stdout, stderr = process.stderr, stdin = process.stdin,
} = {}) => {
  const home = env.HOME || homedir();
  const write = (line = "") => stdout.write(`${line}\n`);
  const warn = (line) => stderr.write(`${line}\n`);
  let options;
  try {
    options = parseExtensionsArgs(args);
  } catch (error) {
    warn(error.message);
    return 64;
  }
  if (!VERBS.has(options.verb)) {
    if (options.verb && !["help", "--help", "-h"].includes(options.verb)) warn(`Unknown extensions verb: ${options.verb}`);
    stdout.write(usageText);
    return options.verb && !["help", "--help", "-h"].includes(options.verb) ? 64 : 0;
  }
  const context = { env, cwd, stdin, stdout };

  if (options.verb === "list") {
    const state = readExtensionsState({ claudeHome, cwd, home });
    if (options.json) {
      write(JSON.stringify({ marketplace: state.marketplace, extensions: state.extensions.map(({ others, ...row }) => ({ ...row, others: others.map(({ scope, path, move }) => ({ scope, path, move })) })) }, null, 2));
    } else {
      for (const line of listLines(state)) write(line);
      write(`  Change them with: ${CLI} install|update|remove <plugin> (shows its plan and asks y/N; --yes runs it)`);
    }
    return 0;
  }

  if (options.verb === "check") {
    const result = checkExtensions({ claudeHome, cwd, home, litHome, cacheHome, currentVersion });
    if (options.json) {
      write(JSON.stringify({ ok: result.problems.length === 0, problems: result.problems, notes: result.notes }, null, 2));
      return result.problems.length === 0 ? 0 : 1;
    }
    write("LitFamily extensions check");
    if (result.problems.length === 0) write("  Nothing needs action.");
    for (const problem of result.problems) {
      write(`  NEEDS ACTION: ${problem.text}`);
      write(`    fix: ${problem.fix}`);
    }
    for (const note of result.notes) write(`  note: ${note.text}${note.fix ? ` (${note.fix})` : ""}`);
    return result.problems.length === 0 ? 0 : 1;
  }

  if (options.verb === "prune-backups") {
    const rows = listBackups({ claudeHome, cwd });
    const chosen = rows.filter((row) => row.dated && (options.olderThan === null || row.ageDays >= options.olderThan));
    write(`LitFamily extension backups${options.olderThan === null ? "" : ` older than ${options.olderThan} day(s)`}`);
    if (rows.length === 0) write("  No backups.");
    for (const row of rows) {
      if (row.linked) write(`  left alone (reached through a symlink): ${row.path}`);
      else if (row.unreadable) write(`  left alone (cannot be read): ${row.path}`);
      else if (!row.dated) write(`  left alone (not a dated backup folder): ${row.path}`);
      else write(`  ${chosen.includes(row) ? "" : "kept (newer): "}${row.path}  ${formatBytes(row.bytes)}, ${row.ageDays} day(s) old${row.contents.length ? `, holds ${row.contents.join(", ")}` : ""}`);
    }
    const bytes = sumBytes(chosen);
    if (chosen.length === 0) return 0;
    if (!options.yes) {
      write(`  Would delete ${chosen.length} folder(s), ${formatBytes(bytes)}. Nothing changed; add --yes to delete them.`);
      return 0;
    }
    let failed = false;
    for (const row of chosen) {
      // Look again right before deleting: still a real folder directly inside the vetted extension-backups folder.
      if (!realDir(row.path) || realpath(row.path) !== join(row.parent, row.name)) continue;
      try {
        rmSync(row.path, { recursive: true, force: false });
        write(`  deleted ${row.path}`);
      } catch (error) {
        warn(`  could not delete ${row.path}: ${error.code ?? error.message}`);
        failed = true;
      }
    }
    if (failed) return 1;
    write(`  Freed ${formatBytes(bytes)}.`);
    return 0;
  }

  if (options.verb === "prune-versions") {
    const rows = oldVersionFolders({ claudeHome, litHome, currentVersion }).map((row) => ({ ...row, bytes: folderBytes(row.path) }));
    write(`Old LitClaude version folders (keeping ${currentVersion})`);
    if (rows.length === 0) {
      write("  No old LitClaude version folders.");
      return 0;
    }
    for (const row of rows) write(`  ${row.path}  ${formatBytes(row.bytes)}`);
    const bytes = sumBytes(rows);
    if (!options.yes) {
      write(`  Would delete ${rows.length} folder(s), ${formatBytes(bytes)}. Nothing changed; close older Claude Code sessions first, then add --yes.`);
      return 0;
    }
    let failed = false;
    for (const row of rows) {
      // Look again right before deleting: still a real folder directly inside its version parent.
      if (!realDir(row.path) || realpath(row.path) !== join(realpath(row.parent) ?? "", row.name)) continue;
      try {
        rmSync(row.path, { recursive: true, force: false });
        write(`  deleted ${row.path}`);
      } catch (error) {
        warn(`  could not delete ${row.path}: ${error.code ?? error.message}`);
        failed = true;
      }
    }
    if (failed) return 1;
    write(`  Freed ${formatBytes(bytes)}.`);
    return 0;
  }

  let families;
  try {
    families = resolveFamilies(options.targets);
  } catch (error) {
    warn(error.message);
    return 64;
  }
  const state = readExtensionsState({ claudeHome, cwd, home });
  if (options.all) families = options.verb === "install" ? [...FAMILIES] : Object.keys(state.installed);
  if (options.verb === "update" && families.length === 0 && options.targets.length === 0) families = Object.keys(state.installed);
  if (families.length === 0) {
    if (options.verb === "update") {
      write("No LitFamily extension is installed, so there is nothing to update.");
      return 0;
    }
    warn(`Name what to ${options.verb}: an extension id or a plugin (${FAMILIES.join(", ")})${options.verb === "install" ? ", or --all" : ""}.`);
    return 64;
  }

  const plan = [];
  const notes = [];

  if (options.verb === "remove") {
    let refused = false;
    for (const family of families) {
      const recorded = state.installed[family] ?? [];
      const entries = recorded.filter((entry) => appliesHere(entry, cwd));
      for (const entry of recorded.filter((item) => !appliesHere(item, cwd))) {
        notes.push(`  ${pluginId(family)} is installed for ${entry.projectPath} (${entry.scope} scope); run remove from that folder.`);
      }
      const own = state.sameName.filter((row) => row.plugin === family && options.targets.some((target) => target === row.id || target === family));
      for (const row of own) {
        // Refused only when nothing else was asked of this plugin; beside an uninstall it is a note.
        if (entries.length === 0) {
          warn(`Refused: ${row.shown} is a skill of your own, not a plugin LitClaude or Claude Code installed; it stays where it is.`);
          refused = true;
        } else notes.push(`  ${row.shown} is a skill of your own; it stays where it is.`);
      }
      if (entries.length === 0) {
        if (own.length === 0 && recorded.length === 0) notes.push(`  ${pluginId(family)} is not installed.`);
        continue;
      }
      for (const entry of entries) {
        plan.push(entry.scope === "user" ? ["plugin", "uninstall", pluginId(family)] : ["plugin", "uninstall", pluginId(family), "--scope", entry.scope]);
      }
      const siblings = idsOf(family);
      if (siblings.length > 1) notes.push(`  ${pluginId(family)} carries ${siblings.join(", ")}; removing it removes all of them.`);
    }
    return finish({ verb: "remove", plan, notes, options, context, write, warn, claudeHome, cwd, home, families, exitOnRefuse: refused });
  }

  // install and update both start at the shelf.
  const blockers = state.sameName.filter((row) => families.includes(row.plugin));
  if (blockers.length > 0 && options.verb === "install") {
    const lines = blockers.flatMap((row) => [`    ${row.shown} would compete with ${row.plugin}:${row.id}`, `      ${row.move}`]);
    if (!options.allowShadow) {
      warn("Stopped: a skill of your own has the name of an extension, and Claude Code would load both.");
      warn("Move it whole into a dated folder Claude Code does not read, then run this again (or add --allow-shadow to keep both):");
      for (const line of lines) warn(line);
      return 1;
    }
    warn("Warning: these skills of your own will load beside the extension and compete with it (--allow-shadow):");
    for (const line of lines) warn(line);
  } else if (blockers.length > 0) {
    warn(`Note: ${blockers.map((row) => row.shown).join(", ")} still competes with the extension; see ${CLI} check.`);
  }

  if (options.verb === "update" && !state.marketplace && !options.from) {
    warn(`The ${MARKETPLACE} marketplace is not added, so nothing can be updated. Install first: ${CLI} install <plugin>`);
    return 1;
  }
  const shelf = planMarketplace(state, options, notes);
  if (shelf.error) {
    warn(shelf.error);
    return 1;
  }
  if (shelf.needsGit && !gitAvailable(context)) {
    warn(`git is not installed, and Claude Code needs it to fetch the ${MARKETPLACE} marketplace from GitHub.\n${fromHint(options.verb)}`);
    return 1;
  }
  plan.push(...shelf.steps);

  if (options.verb === "install") {
    for (const family of families) {
      const recorded = state.installed[family] ?? [];
      const here = recorded.find((entry) => appliesHere(entry, cwd));
      if (here) notes.push(`  ${pluginId(family)} is already installed (${here.version}); use ${CLI} update.`);
      else {
        for (const entry of recorded) notes.push(`  ${pluginId(family)} is installed only for ${entry.projectPath} (${entry.scope} scope); this installs it for you.`);
        plan.push(["plugin", "install", pluginId(family)]);
      }
    }
    // The host's copy of the shelf can be older than a plugin added since (the 3D family): refresh it before looking.
    const stale = shelf.steps.length === 0 && state.marketplace && plan.some((step) => step[1] === "install")
      && families.some((family) => plan.some((step) => step[2] === pluginId(family)) && !state.marketplace.plugins?.includes(family));
    if (stale) plan.unshift(["plugin", "marketplace", "update", MARKETPLACE]);
  } else {
    if (shelf.steps.length === 0) plan.push(["plugin", "marketplace", "update", MARKETPLACE]);
    for (const family of families) {
      if (!state.installed[family]) notes.push(`  ${pluginId(family)} is not installed; use ${CLI} install ${family}.`);
      else plan.push(["plugin", "update", pluginId(family)]);
    }
  }
  return finish({ verb: options.verb, plan, notes, options, context, write, warn, claudeHome, cwd, home, families, before: state, shelfStep: shelf.steps.length > 0 });
};

const QUESTION = { install: "Install now? [y/N] ", update: "Update now? [y/N] ", remove: "Remove now? [y/N] " };

function finish(input) {
  const { verb, plan, notes, options, context, write, exitOnRefuse = false } = input;
  write(`LitFamily extensions ${verb}`);
  for (const note of notes) write(note);
  const pluginSteps = plan.filter((step) => step[1] !== "marketplace");
  if (pluginSteps.length === 0) {
    write("  Nothing to run.");
    return exitOnRefuse ? 1 : 0;
  }
  if (options.yes) return runPlan(input);
  write("  Would run, in this order:");
  for (const step of plan) write(`    ${shownLine(step)}`);
  // A refused same-name skill or a non-terminal run never asks; the plan stays a plan.
  if (exitOnRefuse || !extensionsMayAsk(options, context)) {
    write("  Nothing changed. Add --yes to run these.");
    return exitOnRefuse ? 1 : 0;
  }
  return askYesNo(`  ${QUESTION[verb]}`, context).then((yes) => {
    if (yes) return runPlan(input);
    write("  Nothing changed.");
    return 0;
  });
}

function runPlan({ verb, plan, options, context, write, warn, claudeHome, cwd, home, families, before, shelfStep, exitOnRefuse = false }) {
  if (!hostAvailable(context)) {
    warn("Claude Code (`claude`) is not on PATH, so LitClaude cannot run its plugin commands. Nothing changed.");
    return 1;
  }
  const result = runSteps(plan, context, write);
  if (result.failed) {
    const shelfFailed = result.failed[1] === "marketplace";
    warn(`Stopped: \`${shownLine(result.failed)}\` failed${shelfFailed ? ", so no plugin was installed or updated" : ""}.`);
    if (shelfFailed && !options.from) warn(fromHint(verb));
    return 1;
  }
  const after = readExtensionsState({ claudeHome, cwd, home });
  let changed = verb === "install";
  let missing = false;
  for (const family of families) {
    if (!plan.some((step) => step[2] === pluginId(family))) continue;
    const now = after.installed[family]?.find((entry) => appliesHere(entry, cwd));
    if (verb === "remove") write(now ? `  ${pluginId(family)} is still recorded; see claude plugin list.` : `  removed ${pluginId(family)}`);
    else if (verb === "install") {
      if (!now) {
        warn(`  ${pluginId(family)} is not recorded as installed after the install ran; see claude plugin list.`);
        missing = true;
        continue;
      }
      write(`  installed ${pluginId(family)} ${now.version}`);
      // The installed skill files, so an agent can read one in this session before /reload-plugins.
      for (const id of idsOf(family)) {
        const skill = now.installPath ? join(now.installPath, "skills", id, "SKILL.md") : null;
        if (skill && existsSync(skill)) write(`    ${id}: ${skill}`);
      }
    } else if (now) {
      const was = before.installed[family]?.[0]?.version;
      if (was !== now.version) changed = true;
      write(was && was !== now.version ? `  updated ${pluginId(family)} ${was} -> ${now.version}` : `  current ${pluginId(family)} ${now.version}`);
    }
  }
  if (changed) write("  The change loads after /reload-plugins or in a new session.");
  if (shelfStep && verb === "update") write(`  The shelf now reads from ${after.marketplace?.source}.`);
  return exitOnRefuse || missing ? 1 : 0;
}

/** One doctor line: what is installed and whether `check` finds anything. */
export const extensionsDoctorLine = (input) => {
  let result;
  try {
    result = checkExtensions(input);
  } catch (error) {
    return `EXTENSIONS: could not be read (${error.code ?? error.message}); run ${CLI} check`;
  }
  const installed = Object.keys(result.installed);
  const head = `EXTENSIONS: ${installed.length === 0 ? "none installed" : `installed ${installed.join(", ")}`}`;
  return result.problems.length === 0
    ? `${head}; nothing needs action (${CLI} list)`
    : `${head}; ${result.problems.length} need(s) action - run ${CLI} check`;
};

export { usageText as extensionsUsage };
