// Helper of tools/qa-host.mjs: everything a live run saves goes through here first. The host runs under the
// signed-in account with the user's whole plugin, MCP and hook set, so a raw stream carries absolute home paths,
// the list of installed plugins, and the bodies of other plugins' hooks. Judges read the unredacted events in
// memory; only the redacted form is written under --out. Not shipped: tools/ is outside the pack list.
import { lstatSync, mkdirSync, readdirSync, readFileSync, realpathSync, writeFileSync } from "node:fs";
import { homedir } from "node:os";
import { dirname, join } from "node:path";

import { SECRET_SHAPE_PATTERNS } from "../plugins/litclaude/lib/secret-shapes.mjs";

const GLOBAL_PATTERNS = SECRET_SHAPE_PATTERNS.map((pattern) => new RegExp(pattern.source, pattern.flags.includes("g") ? pattern.flags : `${pattern.flags}g`));

const homePaths = () => {
  const paths = new Set([homedir()]);
  try {
    paths.add(realpathSync(homedir()));
  } catch {
    // An unreadable home keeps the plain path only.
  }
  return [...paths].filter((path) => path.length > 1);
};

/** The home folder becomes `~`, and every credential shape the product guards becomes `[redacted]`. */
export const redactText = (text) => {
  let out = String(text);
  for (const home of homePaths()) out = out.split(home).join("~");
  for (const pattern of GLOBAL_PATTERNS) out = out.replace(pattern, "[redacted]");
  return out;
};

// A key that names a credential: its string value goes whatever the value looks like, because `password: hunter2` has
// no shape of its own and key and value sit in different strings once the JSON is parsed.
const SECRET_KEY = /^(?:password|passwd|passphrase|secret|client_secret|token|access_token|refresh_token|id_token|api[_-]?key|authorization|credentials?)$/iu;

/** The same, over every string and object key of a JSON value (so a match can never cut across the JSON syntax). */
export const redactValue = (value) => {
  if (typeof value === "string") return redactText(value);
  if (Array.isArray(value)) return value.map(redactValue);
  if (value && typeof value === "object") {
    return Object.fromEntries(Object.entries(value).map(([key, item]) => [redactText(key), SECRET_KEY.test(key) && typeof item === "string" && item !== "" ? "[redacted]" : redactValue(item)]));
  }
  return value;
};

const versionOfPath = (text) => /\/litclaude\/(\d+\.\d+\.\d+)/u.exec(text)?.[1] ?? null;

/** The LitClaude plugin entries of a stream-json init event: { name, version }. */
export const litclaudeEntries = (init) => (Array.isArray(init?.plugins) ? init.plugins : [])
  .filter((plugin) => /litclaude/iu.test(JSON.stringify(plugin)))
  .map((plugin) => ({ name: plugin?.name ?? null, version: plugin?.version ?? versionOfPath(JSON.stringify(plugin)) }));

/** What the saved init event keeps: scalar fields, a count for every list or object, and the LitClaude entries. */
export const reduceInit = (event) => {
  const out = {};
  for (const [key, value] of Object.entries(event)) {
    if (value === null || ["string", "number", "boolean"].includes(typeof value)) out[key] = value;
    else if (Array.isArray(value)) out[key] = { count: value.length };
    else out[key] = { keys: Object.keys(value).length };
  }
  const litclaude = litclaudeEntries(event);
  if (litclaude.length > 0) out.litclaude = litclaude;
  return out;
};

/** The versions the host reported loading, from the first init event of a stream. */
export const loadedVersions = (events) => {
  const init = events.find((event) => event.type === "system" && event.subtype === "init");
  const litclaude = litclaudeEntries(init)[0]?.version ?? null;
  return { claudeCode: init?.claude_code_version ?? null, litclaude };
};

// A stream-json hook_response carries hook_id, hook_name, hook_event, stdout, output, stderr, exit_code and outcome: no
// plugin and no command, so a hook's identity cannot be read from the event. What identifies LitClaude's hooks is how
// their text STARTS (checked on the saved real streams): the text field is additionalContext, reason, systemMessage or
// terminalSequence of the JSON the hook printed, or the raw body. A body that only mentions LitFamily words, as another
// plugin's memory text may, does not start like that and is dropped.
const LITCLAUDE_START = /^\s*(?:LitClaude |LITWORK MODE ENABLED|Begin your reply with the exact probe line|Base loop: lit-loop|Reader-facing contract reference|LitClaude rules loaded|Skills the hook matched: )/u;
// A terminalSequence starts with the terminal's OSC introducer (ESC ] 9 ;) before the words.
const OSC_INTRO = new RegExp(`^${String.fromCharCode(27)}\\]\\d+;`, "u");

/** The text a hook body says: its JSON text field, or the raw body when it is not JSON. */
export const hookBodyText = (body) => {
  try {
    const parsed = JSON.parse(body);
    const text = parsed?.hookSpecificOutput?.additionalContext ?? parsed?.reason ?? parsed?.systemMessage ?? parsed?.terminalSequence;
    return typeof text === "string" ? text.replace(OSC_INTRO, "") : body;
  } catch {
    return body;
  }
};

/** True when a hook body starts like one of LitClaude's own hooks. */
export const isLitclaudeHookBody = (body) => LITCLAUDE_START.test(hookBodyText(body));

/** A stream-json file redacted line by line: the init event reduced, foreign hook bodies dropped, strings scrubbed. */
export const redactStream = (text) => text.split("\n").map((line) => {
  let event;
  try {
    event = JSON.parse(line);
  } catch {
    return redactText(line);
  }
  if (event?.type === "system" && event.subtype === "init") event = reduceInit(event);
  else if (event?.type === "system" && event.subtype === "hook_response") {
    for (const field of ["stdout", "output", "stderr"]) {
      if (typeof event[field] === "string" && event[field] !== "" && !isLitclaudeHookBody(event[field])) event[field] = "[omitted: not a LitClaude hook body]";
    }
  }
  return JSON.stringify(redactValue(event));
}).join("\n");

/** A saved state or plan file redacted by its kind: JSON as a value, JSON lines per line, anything else as text. */
export const redactFile = (name, text) => {
  if (name.endsWith(".json")) {
    try {
      return `${JSON.stringify(redactValue(JSON.parse(text)), null, 2)}\n`;
    } catch {
      return redactText(text);
    }
  }
  if (name.endsWith(".jsonl")) return redactStream(text);
  return redactText(text);
};

/** Copies a folder with every file redacted; lock folders, symlinks and files with NUL bytes are not copied. */
export const copyRedacted = (from, to) => {
  const copied = [];
  const walk = (source, target) => {
    for (const name of readdirSync(source)) {
      if (name === ".lock") continue;
      const path = join(source, name);
      const stats = lstatSync(path);
      if (stats.isSymbolicLink()) continue;
      if (stats.isDirectory()) {
        walk(path, join(target, name));
        continue;
      }
      const text = readFileSync(path, "utf8");
      if (text.includes("\u0000")) continue;
      mkdirSync(dirname(join(target, name)), { recursive: true });
      writeFileSync(join(target, name), redactFile(name, text));
      copied.push(join(target, name));
    }
  };
  walk(from, to);
  return copied;
};

// The JSON form of a credential key with a string value that is not already redacted: `"password": "hunter2"`.
const SECRET_PAIR = /"(?:password|passwd|passphrase|secret|client_secret|token|access_token|refresh_token|id_token|api[_-]?key|authorization|credentials?)"\s*:\s*"(?!\[redacted\])[^"]+"/iu;

/** Every credential-shaped line left under `dir` (png files are skipped): [{ file, line }]. */
export const scanForSecrets = (dir) => {
  const hits = [];
  const walk = (path) => {
    for (const name of readdirSync(path)) {
      const child = join(path, name);
      const stats = lstatSync(child);
      if (stats.isSymbolicLink()) continue;
      if (stats.isDirectory()) walk(child);
      else if (!name.endsWith(".png")) {
        readFileSync(child, "utf8").split("\n").forEach((line, index) => {
          if (SECRET_PAIR.test(line) || SECRET_SHAPE_PATTERNS.some((pattern) => pattern.test(line))) hits.push({ file: child, line: index + 1 });
        });
      }
    }
  };
  walk(dir);
  return hits;
};
