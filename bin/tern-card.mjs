// `litclaude-ai tern <install|remove|status>`: the LIT card for Claude chats in the Tern terminal, a small Tern plugin
// (plugins/litclaude/tern), and a tiny second one that hands the cards to a phone (plugins/litclaude/tern-phone). Tern's own `tern plugin` commands put it in and take it out; a plugin runs with the user's
// rights, so it only goes in on a yes. What LitClaude put there is recorded by its hash in `<litHome>/tern-card.json`:
// a plugin of the same name without that record, a linked one or a changed copy belongs to the user and is left alone.
import { spawnSync } from "node:child_process";
import { createHash } from "node:crypto";
import { cpSync, existsSync, lstatSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, symlinkSync, writeFileSync } from "node:fs";
import { homedir, tmpdir } from "node:os";
import { isAbsolute, join, win32 } from "node:path";
import { fileURLToPath } from "node:url";
import { shellFreeCommand } from "../plugins/litclaude/lib/npm-invocation.mjs";
import { askYesNo } from "./extensions.mjs";
import { windowsTern } from "./tern-windows.mjs";

const ID = "litclaude";
const PHONE = "litclaude-phone";
const CLI = "litclaude-ai tern";
const { version } = JSON.parse(readFileSync(new URL("../package.json", import.meta.url), "utf8"));
const SOURCES = { [ID]: fileURLToPath(new URL("../plugins/litclaude/tern", import.meta.url)), [PHONE]: fileURLToPath(new URL("../plugins/litclaude/tern-phone", import.meta.url)) };

export const TERN_LATER = `${CLI} install`;
export const TERN_ADDS = "The LIT card at the foot of Tern shows where the LIT work in the focused Claude chat stands, and a list in the sidebar shows all chats and their helpers. It is a Tern plugin, so it runs with your rights; it reads small state files on this computer. A second small plugin shows the cards on a phone that looks on.";

// The question speaks of a phone, so a card that went in without that part says so.
const phoneNote = (litHome) => (readRecord(litHome).phone ? "" : " Its part for a phone could not be added, so it shows on this computer only (Windows needs Developer Mode for that part).");

const recordPath = (litHome) => join(litHome, "tern-card.json");
const paneFolder = (litHome) => join(litHome, "tern");
const phoneSheet = (litHome) => join(paneFolder(litHome), "phone.css");

const readText = (path) => {
  try {
    return readFileSync(path, "utf8");
  } catch {
    return "";
  }
};

const readRecord = (litHome) => {
  try {
    return JSON.parse(readText(recordPath(litHome))) ?? {};
  } catch {
    return {};
  }
};

const writeRecord = (litHome, record) => {
  mkdirSync(litHome, { recursive: true });
  writeFileSync(recordPath(litHome), `${JSON.stringify(record)}\n`);
};

/**
 * The environment Tern gets. An unattended update hands on a short list of names without APPDATA and LOCALAPPDATA, and
 * without them Tern on Windows names no plugins folder, so the old card stayed there and nothing said so.
 */
export const ternEnvironment = (env, { platform = process.platform, home = homedir() } = {}) => (platform !== "win32" ? env : {
  ...env,
  APPDATA: env.APPDATA || win32.join(home, "AppData", "Roaming"),
  LOCALAPPDATA: env.LOCALAPPDATA || win32.join(home, "AppData", "Local"),
});

const runTern = (command, args, given, cwd) => {
  const env = ternEnvironment(given);
  const invocation = shellFreeCommand(command, args, { env });
  const result = spawnSync(invocation.command, invocation.args, { cwd, encoding: "utf8", env, stdio: ["ignore", "pipe", "pipe"], timeout: 90_000 });
  return { ok: result.status === 0, stdout: result.stdout ?? "", why: result.error?.message ?? `${result.stderr}${result.stdout}`.trim() };
};

/** Where Tern installs itself. */
export const ternPlaces = ({ env, platform = process.platform, home = homedir() }) => ({
  darwin: ["/Applications", join(home, "Applications")].map((apps) => join(apps, "Tern.app/Contents/MacOS/tern")),
  linux: [join(home, ".local/bin/tern"), join(home, ".local/share/tern/build/tern")],
  win32: [win32.join(env.LOCALAPPDATA || win32.join(home, "AppData", "Local"), "Programs", "Tern", "tern.exe")],
})[platform] ?? [];

// LITCLAUDE_TERN_APP names the one to use when Tern is somewhere else.
const candidates = (context) => (context.env.LITCLAUDE_TERN_APP ? [context.env.LITCLAUDE_TERN_APP] : ["tern", ...ternPlaces(context)]);

/** Whether a file of that name is there. It starts no program, so the general help can ask. */
export const ternOnDisk = (context) => {
  const windows = (context.platform ?? process.platform) === "win32";
  const folders = (context.env.PATH ?? context.env.Path ?? "").split(windows ? ";" : ":").filter(Boolean);
  const onPath = () => folders.some((folder) => (windows ? ["tern.exe", "tern.com"] : ["tern"]).some((name) => existsSync(join(folder, name))));
  return candidates(context).some((command) => (command === "tern" ? onPath() : existsSync(command)));
};

// Another program can be called tern too, so it counts only when it names its plugins folder.
const findTern = (context) => {
  const { env } = context;
  for (const command of candidates(context)) {
    try {
      const { dir } = JSON.parse(runTern(command, ["plugin", "dir", "--json"], env).stdout);
      if (typeof dir === "string" && isAbsolute(dir)) return { command, plugins: dir };
    } catch {
      // Not there, or not this Tern.
    }
  }
  return null;
};

export const folderHash = (folder) => {
  const rows = readdirSync(folder, { recursive: true, withFileTypes: true })
    .filter((entry) => !entry.isDirectory() && entry.name !== ".DS_Store")
    .map((entry) => {
      const path = join(entry.parentPath ?? entry.path, entry.name);
      return [path.slice(folder.length + 1), entry.isFile() ? createHash("sha256").update(readFileSync(path)).digest("hex") : "link"];
    })
    .sort(([a], [b]) => (a < b ? -1 : 1));
  return createHash("sha256").update(JSON.stringify(rows)).digest("hex");
};

const hasId = (id, folder) => new RegExp(`^\\s*id\\s*=\\s*["']${id}["']`, "mu").test(readText(join(folder, "plugin.toml")));

// Tern goes by the id in plugin.toml, whatever the folder or the link file is called.
const placeOf = (plugins, id) => {
  let names;
  try {
    names = readdirSync(plugins);
  } catch {
    return null;
  }
  for (const name of names.filter((entry) => !entry.startsWith("."))) {
    const path = join(plugins, name);
    if (name.endsWith(".path")) {
      const target = readText(path).trim();
      if (name === `${id}.path` || hasId(id, target)) return { path: target, linked: true };
    } else if (name === id || hasId(id, path)) return { path, linked: lstatSync(path).isSymbolicLink() };
  }
  return null;
};

const stateOf = (plugins, id, record) => {
  const place = placeOf(plugins, id);
  if (!place) return { state: "absent" };
  if (place.linked) return { state: "linked", path: place.path };
  if (record?.path !== place.path) return { state: "foreign", path: place.path };
  return { state: folderHash(place.path) === record.sha256 ? "ours" : "edited", path: place.path };
};

/** `state` is no-tern, absent, ours, or one that is left alone: linked, foreign, edited. */
const inspect = (context) => {
  const record = readRecord(context.litHome);
  const tern = findTern(context);
  if (!tern) return { state: "no-tern", record, tern };
  return { record, tern, ...stateOf(tern.plugins, ID, record), phone: stateOf(tern.plugins, PHONE, record.phone) };
};

const LEFT_ALONE = {
  linked: "is linked into Tern by you",
  foreign: "is a Tern plugin of the same name that LitClaude did not add",
  edited: "was changed since LitClaude added it",
};
const leftAlone = ({ state, path }) => `${path} ${LEFT_ALONE[state]}, so it stays as it is.`;

const withStaged = (id, config, work) => {
  const staged = mkdtempSync(join(tmpdir(), "litclaude-tern-"));
  try {
    cpSync(SOURCES[id], staged, { recursive: true });
    if (config) writeFileSync(join(staged, "config.json"), `${JSON.stringify(config)}\n`);
    return work(staged, folderHash(staged));
  } finally {
    rmSync(staged, { recursive: true, force: true });
  }
};

const putIn = ({ env }, tern, id, staged, isThere) => {
  const result = runTern(tern.command, ["plugin", "install", staged, ...(isThere ? ["--force"] : [])], env, tern.cwd);
  return result.ok ? null : result.why || "tern plugin install failed";
};

// The sheet lies outside Tern's folder, because Tern starts every plugin again when a file in there changes. So the
// plugin's own sheet becomes a link to it. Returns the record, or null where that is not possible: then a phone shows no card.
const addPhone = (context, { tern, phone, record }) => {
  if (LEFT_ALONE[phone.state]) return null;
  return withStaged(PHONE, null, (staged, source) => {
    if (phone.state === "ours" && record.phone.source === source) return record.phone;
    if (putIn(context, tern, PHONE, staged, phone.state === "ours")) return null;
    const path = join(tern.plugins, PHONE);
    const [sheet, own] = [phoneSheet(context.litHome), join(path, "phone.css")];
    try {
      mkdirSync(paneFolder(context.litHome), { recursive: true, mode: 0o700 });
      cpSync(own, sheet);
      rmSync(own);
      symlinkSync(sheet, own);
    } catch {
      runTern(tern.command, ["plugin", "remove", PHONE], context.env);
      return null;
    }
    return { path, sha256: folderHash(path), source };
  });
};

// "installed", "current", or an error text. The record is written only after Tern has the same files.
const add = (context, found) => {
  const { litHome } = context;
  const { tern, state, record } = found;
  const phone = addPhone(context, found);
  const config = { folder: paneFolder(litHome), version: `v${version}`, ...(phone ? { phone: phoneSheet(litHome), tern: tern.command } : {}) };
  return withStaged(ID, config, (staged, sha256) => {
    const path = join(tern.plugins, ID);
    const save = () => writeRecord(litHome, { path, sha256, ...(phone ? { phone } : {}), ...(record.windows ? { windows: record.windows } : {}) });
    if (state === "ours" && record.sha256 === sha256) {
      if (phone?.sha256 === record.phone?.sha256) return "current";
      save();
      return "installed";
    }
    const why = putIn(context, tern, ID, staged, state === "ours");
    if (why) {
      if (phone && state !== "ours") runTern(tern.command, ["plugin", "remove", PHONE], context.env);
      return why;
    }
    if (folderHash(path) !== sha256) return `Tern did not keep the plugin's files as they were at ${path}`;
    save();
    return "installed";
  });
};

const take = ({ env }, { tern, phone }) => {
  for (const id of phone.state === "ours" ? [PHONE, ID] : [ID]) {
    const result = runTern(tern.command, ["plugin", "remove", id], env);
    if (!result.ok) return result.why || "tern plugin remove failed";
  }
  return null;
};

// In WSL the yes for Tern counts for the window of Tern for Windows too: it draws the chats, and reads only its own plugins.
const windowsSide = (context) => {
  const tern = windowsTern({ env: context.env, platform: context.platform, ...context.windows });
  const record = readRecord(context.litHome).windows;
  return tern && { tern, record, ...stateOf(tern.plugins, ID, record) };
};

// The line to show, or null when nothing changed. A copy the user took out there stays out until `tern install`.
const addWindows = (context, { asked = false } = {}) => {
  const { litHome } = context;
  const side = windowsSide(context);
  if (!side || (side.state === "absent" && side.record && !asked)) return null;
  const { tern, record, state } = side;
  if (LEFT_ALONE[state]) return `In Tern for Windows, ${leftAlone(side)}`;
  try {
    mkdirSync(paneFolder(litHome), { recursive: true, mode: 0o700 });
    return withStaged(ID, { folder: tern.pathOf(paneFolder(litHome)), version: `v${version}`, wsl: true }, (staged, sha256) => {
      if (state === "ours" && record.sha256 === sha256) return null;
      const path = join(tern.plugins, ID);
      const why = putIn(context, tern, ID, tern.pathOf(staged), state === "ours");
      if (why) throw new Error(why);
      if (folderHash(path) !== sha256) throw new Error(`Tern did not keep the plugin's files as they were at ${path}`);
      writeRecord(litHome, { ...readRecord(litHome), windows: { path, sha256 } });
      return "The LIT card is in Tern for Windows too. It shows in the WSL tabs you open from now on.";
    });
  } catch (error) {
    return `The LIT card could not go into Tern for Windows: ${error.message}. Try again with: ${TERN_LATER}`;
  }
};

const takeWindows = (context) => {
  const side = readRecord(context.litHome).windows ? windowsSide(context) : null;
  if (side && LEFT_ALONE[side.state]) return `In Tern for Windows, ${leftAlone(side)}`;
  if (side?.state !== "ours") return null;
  const result = runTern(side.tern.command, ["plugin", "remove", ID], context.env, side.tern.cwd);
  return result.ok ? "The LIT card is out of Tern for Windows too." : `The LIT card stays in Tern for Windows: ${result.why || "tern plugin remove failed"}`;
};

const mayAsk = (env, stdin, stdout) => {
  if (env.LITCLAUDE_TERN_PROMPT === "1") return true;
  if (env.LITCLAUDE_TERN_PROMPT === "0") return false;
  return Boolean(stdin.isTTY && stdout.isTTY && !Object.hasOwn(env, "CI"));
};

const usage = `Usage: ${CLI} <install|remove|status> [--yes]
  install  add the LIT card to the Tern terminal, or bring it to this version
  remove   take it out again
  status   say whether it is there
install and remove say what they would do and ask y/N in a terminal; --yes does it.
`;

export const runTernCli = async (args, { env = process.env, litHome, platform, home, windows, stdin = process.stdin, stdout = process.stdout, stderr = process.stderr }) => {
  const write = (line) => stdout.write(`${line}\n`);
  const warn = (line) => stderr.write(`${line}\n`);
  const [verb, ...rest] = args;
  if (["help", "--help", "-h"].includes(verb)) {
    stdout.write(usage);
    return 0;
  }
  const unknown = rest.find((arg) => !["--yes", "-y", "--dry-run", "--dry-run=true"].includes(arg));
  if (!["install", "remove", "status"].includes(verb) || unknown) {
    warn(unknown ? `Unknown tern option: ${unknown}` : `Unknown tern command: ${verb ?? "(none)"}`);
    stderr.write(usage);
    return 64;
  }
  const context = { env, litHome, platform, home, windows };
  const found = inspect(context);
  const { state } = found;
  if (state === "no-tern") {
    write(`Tern was not found. Looked for: ${candidates(context).map((command) => (command === "tern" ? "tern on PATH" : command)).join(", ")}.`);
    return verb === "status" ? 0 : 1;
  }
  if (verb === "status") {
    write(state === "absent" ? `The LIT card is not in Tern. Add it with: ${TERN_LATER}` : state === "ours" ? `The LIT card is in Tern: ${found.path}` : leftAlone(found));
    const side = state === "ours" ? windowsSide(context) : null;
    if (side) write(side.state === "ours" ? `The LIT card is in Tern for Windows: ${side.path}` : side.state === "absent" ? `The LIT card is not in Tern for Windows, whose window draws your WSL chats. Add it with: ${TERN_LATER}` : `In Tern for Windows, ${leftAlone(side)}`);
    return 0;
  }
  if (LEFT_ALONE[state]) {
    warn(leftAlone(found));
    return 1;
  }
  const install = verb === "install";
  if (!install && state === "absent") {
    write("The LIT card is not in Tern. Nothing changed.");
    return 0;
  }
  const dryRun = rest.some((arg) => arg.startsWith("--dry-run"));
  if (dryRun || !rest.some((arg) => arg === "--yes" || arg === "-y")) {
    const there = install ? windowsSide(context) : null;
    write(install ? `LIT card for Tern\n  ${TERN_ADDS}\n  Would run: tern plugin install, into ${join(found.tern.plugins, ID)}${there ? `, and in Tern for Windows, into ${join(there.tern.plugins, ID)}` : ""}` : `LIT card for Tern\n  Would run: tern plugin remove ${ID}, from ${found.path}`);
    if (dryRun || !mayAsk(env, stdin, stdout)) {
      write("  Nothing changed. Add --yes to do it.");
      return 0;
    }
    if (!await askYesNo(`  ${install ? "Install" : "Remove"} now? [y/N] `, { stdin, stdout })) {
      write("  Nothing changed.");
      return 0;
    }
  }
  const error = install ? add(context, found) : take(context, found);
  const other = install ? (["installed", "current"].includes(error) ? addWindows(context, { asked: true }) : null) : error ? null : takeWindows(context);
  if (install ? !["installed", "current"].includes(error) : error) {
    warn(`Tern could not do it: ${error}`);
    return 1;
  }
  if (!install) writeRecord(litHome, { answer: "no" });
  write(!install ? "The LIT card is out of Tern." : error === "current" ? "The LIT card in Tern is up to date." : `The LIT card is in Tern. It shows in a Claude chat at that chat's next prompt. Take it out with: ${CLI} remove.${phoneNote(litHome)}`);
  if (other) write(other);
  return 0;
};

/**
 * What an install or update does about the card: `ask` when its one question is due, and `finish(answer)`, which acts and
 * returns the line to show, or null. A copy of ours is brought up to date without a question; a No is kept, and so is a
 * card the user took out through Tern.
 */
export const ternCardStep = ({ env, litHome, assumeYes, stdin = process.stdin, stdout = process.stdout, platform, home, windows }) => {
  const context = { env, litHome, platform, home, windows };
  const found = inspect(context);
  const { state, record } = found;
  const ask = state === "absent" && !record.answer && !record.sha256 && !assumeYes && mayAsk(env, stdin, stdout);
  const finish = (answer) => {
    if (LEFT_ALONE[state]) return record.sha256 ? `TERN_CARD: ${leftAlone(found)}` : null;
    if (state === "absent" && !ask) return record.answer || record.sha256 ? null : `TERN_CARD: not added; the LIT card for Tern comes with: ${TERN_LATER}`;
    if (ask && !answer) {
      writeRecord(litHome, { answer: "no" });
      return `TERN_CARD: skipped; add it later: ${TERN_LATER}`;
    }
    if (state === "no-tern") return null;
    const result = add(context, found);
    if (!["installed", "current"].includes(result)) return `TERN_CARD_FAILED: ${result}. Try again: ${TERN_LATER}`;
    const other = addWindows(context);
    return [result === "installed" ? `TERN_CARD: in Tern; it shows in a Claude chat at that chat's next prompt.${phoneNote(litHome)}` : null, other && `TERN_CARD: ${other}`].filter(Boolean).join("\n") || null;
  };
  return { ask, finish };
};

/** The product's uninstall: takes out only a copy of ours, then the record and the pane files. Returns the lines to show. */
export const uninstallTernCard = ({ env, litHome, dryRun = false, platform, home, windows }) => {
  const lines = [];
  const { path, sha256, windows: there } = readRecord(litHome);
  const context = { env, litHome, platform, home, windows };
  if (there) {
    const line = dryRun ? `Would remove the LIT card from Tern for Windows: ${there.path}` : takeWindows(context);
    if (line) lines.push(line);
  }
  if (sha256) {
    const found = inspect(context);
    if (found.state === "ours" && dryRun) lines.push(`Would remove the LIT card from Tern: ${path}`);
    else if (found.state === "ours") {
      const error = take(context, found);
      lines.push(error ? `TERN_CARD_KEPT: ${path} (${error})` : `TERN_CARD_REMOVED: ${path}`);
    } else if (LEFT_ALONE[found.state]) lines.push(`TERN_CARD_KEPT: ${leftAlone(found)}`);
    else if (found.state === "no-tern") lines.push(`TERN_CARD_KEPT: ${path} (Tern was not found)`);
  }
  if (!dryRun) {
    rmSync(recordPath(litHome), { force: true });
    rmSync(paneFolder(litHome), { recursive: true, force: true });
  }
  return lines;
};
