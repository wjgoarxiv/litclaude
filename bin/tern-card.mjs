// `litclaude-ai tern <install|remove|status>`: the LIT card for Claude chats in the Tern terminal, a small Tern plugin
// (plugins/litclaude/tern). Tern's own `tern plugin` commands put it in and take it out; a plugin runs with the user's
// rights, so it only goes in on a yes. What LitClaude put there is recorded by its hash in `<litHome>/tern-card.json`:
// a plugin of the same name without that record, a linked one or a changed copy belongs to the user and is left alone.
import { spawnSync } from "node:child_process";
import { createHash } from "node:crypto";
import { cpSync, lstatSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { isAbsolute, join } from "node:path";
import { fileURLToPath } from "node:url";
import { shellFreeCommand } from "../plugins/litclaude/lib/npm-invocation.mjs";
import { askYesNo } from "./extensions.mjs";

const ID = "litclaude";
const CLI = "litclaude-ai tern";
const APP = "/Applications/Tern.app/Contents/MacOS/tern";
const SOURCE = fileURLToPath(new URL("../plugins/litclaude/tern", import.meta.url));

export const TERN_LATER = `${CLI} install`;
export const TERN_ADDS = "The LIT card at the foot of Tern shows where the LIT work in the focused Claude chat stands. It is a Tern plugin, so it runs with your rights; it reads small state files on this computer only.";

const recordPath = (litHome) => join(litHome, "tern-card.json");
const paneFolder = (litHome) => join(litHome, "tern");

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

const runTern = (command, args, env) => {
  const invocation = shellFreeCommand(command, args, { env });
  const result = spawnSync(invocation.command, invocation.args, { encoding: "utf8", env, stdio: ["ignore", "pipe", "pipe"], timeout: 90_000 });
  return { ok: result.status === 0, stdout: result.stdout ?? "", why: result.error?.message ?? `${result.stderr}${result.stdout}`.trim() };
};

// Another program can be called tern too, so it counts only when it names its plugins folder. LITCLAUDE_TERN_APP names
// the one to use when Tern is somewhere else.
const findTern = (env) => {
  for (const command of env.LITCLAUDE_TERN_APP ? [env.LITCLAUDE_TERN_APP] : ["tern", APP]) {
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

const hasOurId = (folder) => new RegExp(`^\\s*id\\s*=\\s*["']${ID}["']`, "mu").test(readText(join(folder, "plugin.toml")));

// Tern goes by the id in plugin.toml, whatever the folder or the link file is called.
const placeOf = (plugins) => {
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
      if (name === `${ID}.path` || hasOurId(target)) return { path: target, linked: true };
    } else if (name === ID || hasOurId(path)) return { path, linked: lstatSync(path).isSymbolicLink() };
  }
  return null;
};

/** `state` is no-tern, absent, ours, or one that is left alone: linked, foreign, edited. */
const inspect = ({ env, litHome }) => {
  const record = readRecord(litHome);
  const tern = findTern(env);
  if (!tern) return { state: "no-tern", record, tern };
  const place = placeOf(tern.plugins);
  if (!place) return { state: "absent", record, tern };
  const at = { record, tern, path: place.path };
  if (place.linked) return { ...at, state: "linked" };
  if (record.path !== place.path) return { ...at, state: "foreign" };
  return { ...at, state: folderHash(place.path) === record.sha256 ? "ours" : "edited" };
};

const LEFT_ALONE = {
  linked: "is linked into Tern by you",
  foreign: "is a Tern plugin of the same name that LitClaude did not add",
  edited: "was changed since LitClaude added it",
};
const leftAlone = ({ state, path }) => `${path} ${LEFT_ALONE[state]}, so it stays as it is.`;

const withStaged = (litHome, work) => {
  const staged = mkdtempSync(join(tmpdir(), "litclaude-tern-"));
  try {
    cpSync(SOURCE, staged, { recursive: true });
    writeFileSync(join(staged, "config.json"), `${JSON.stringify({ folder: paneFolder(litHome) })}\n`);
    return work(staged, folderHash(staged));
  } finally {
    rmSync(staged, { recursive: true, force: true });
  }
};

// "installed", "current", or an error text. The record is written only after Tern has the same files.
const add = ({ env, litHome }, { tern, state, record }) => withStaged(litHome, (staged, sha256) => {
  if (state === "ours" && record.sha256 === sha256) return "current";
  const result = runTern(tern.command, ["plugin", "install", staged, ...(state === "ours" ? ["--force"] : [])], env);
  if (!result.ok) return result.why || "tern plugin install failed";
  const path = join(tern.plugins, ID);
  if (folderHash(path) !== sha256) return `Tern did not keep the plugin's files as they were at ${path}`;
  writeRecord(litHome, { path, sha256 });
  return "installed";
});

const take = ({ env }, { tern }) => {
  const result = runTern(tern.command, ["plugin", "remove", ID], env);
  return result.ok ? null : result.why || "tern plugin remove failed";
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

export const runTernCli = async (args, { env = process.env, litHome, stdin = process.stdin, stdout = process.stdout, stderr = process.stderr }) => {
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
  const context = { env, litHome };
  const found = inspect(context);
  const { state } = found;
  if (state === "no-tern") {
    write("Tern was not found: no tern on PATH and no Tern app in /Applications.");
    return verb === "status" ? 0 : 1;
  }
  if (verb === "status") {
    write(state === "absent" ? `The LIT card is not in Tern. Add it with: ${TERN_LATER}` : state === "ours" ? `The LIT card is in Tern: ${found.path}` : leftAlone(found));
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
    write(install ? `LIT card for Tern\n  ${TERN_ADDS}\n  Would run: tern plugin install, into ${join(found.tern.plugins, ID)}` : `LIT card for Tern\n  Would run: tern plugin remove ${ID}, from ${found.path}`);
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
  if (install ? !["installed", "current"].includes(error) : error) {
    warn(`Tern could not do it: ${error}`);
    return 1;
  }
  if (!install) writeRecord(litHome, { answer: "no" });
  write(!install ? "The LIT card is out of Tern." : error === "current" ? "The LIT card in Tern is up to date." : `The LIT card is in Tern. It shows in a Claude chat at that chat's next prompt. Take it out with: ${CLI} remove`);
  return 0;
};

/**
 * What an install or update does about the card: `ask` when its one question is due, and `finish(answer)`, which acts and
 * returns the line to show, or null. A copy of ours is brought up to date without a question; a No is kept, and so is a
 * card the user took out through Tern.
 */
export const ternCardStep = ({ env, litHome, assumeYes, stdin = process.stdin, stdout = process.stdout }) => {
  const context = { env, litHome };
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
    if (result === "current") return null;
    return result === "installed" ? "TERN_CARD: in Tern; it shows in a Claude chat at that chat's next prompt" : `TERN_CARD_FAILED: ${result}. Try again: ${TERN_LATER}`;
  };
  return { ask, finish };
};

/** The product's uninstall: takes out only a copy of ours, then the record and the pane files. Returns the lines to show. */
export const uninstallTernCard = ({ env, litHome, dryRun = false }) => {
  const lines = [];
  const { path, sha256 } = readRecord(litHome);
  if (sha256) {
    const context = { env, litHome };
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
