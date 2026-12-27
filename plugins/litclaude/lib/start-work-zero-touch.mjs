// Zero-touch start-work (setting `autonomy`, `zero-touch` by default; `ask` is the parking guard). A run that
// took a snapshot at its start runs every local call and refuses only:
//   (a) a forbidden action (push, publish, tag, version bump, reset, clean, config, a commit outside the run
//       charter, `gh release create`, `defaults write`) or a git verb that destroys history;
//   (b) a secret or a settings file;
//   (c) a write, move or delete inside `.git`, the state folder, or outside the project, the run's temp folder,
//       the system temp folder and the host's session folders;
//   (d) a download piped into a shell, or `sudo`.
// A refusal is never parked: it is listed in `skipped_steps` and in the end report. This module holds the
// text rules; the lifecycle applies them with its own classifier.
import { createHash } from "node:crypto";
import { closeSync, existsSync, lstatSync, openSync, readdirSync, readFileSync, readSync, realpathSync, statSync } from "node:fs";
import { homedir } from "node:os";
import { basename, dirname, isAbsolute, join, relative, resolve, sep } from "node:path";
import { inflateSync } from "node:zlib";

import { markLitHome, readLitConfigKey, writeLitConfigKey } from "./mark.mjs";
import { keepSpaces, stepsElsewhere, withoutFalseMarkers, withSpaces } from "./start-work-plain-forms.mjs";
import { startedCommands } from "./start-work-started-commands.mjs";

export const AUTONOMY_MODES = Object.freeze(["zero-touch", "ask"]);
export const MAX_SKIPPED_STEPS = 64;

// A stored setting applies to every run. Without one, zero-touch is the default only for a run the user
// started (a typed `/litclaude:start-work` or lit-plan's `yes`): a run an agent initialized itself does not
// get the wider authority unasked.
export const readAutonomyMode = ({ env = process.env, litHome = markLitHome(env), userInvoked = true } = {}) => {
  const stored = readLitConfigKey(litHome, "autonomy");
  if (AUTONOMY_MODES.includes(stored)) return stored;
  return userInvoked ? "zero-touch" : "ask";
};

export const writeAutonomyMode = (litHome, mode) => {
  if (!AUTONOMY_MODES.includes(mode)) throw new Error(`autonomy takes one of: ${AUTONOMY_MODES.join(", ")}`);
  return writeLitConfigKey(litHome, "autonomy", mode);
};

export const RULE = Object.freeze({
  forbidden: "a: forbidden action",
  history: "a: git history",
  charter: "a: commit outside the run charter",
  secret: "b: secret or settings",
  protected: "c: .git or the state folder",
  outside: "c: outside the project",
  uncovered: "c: a folder the restore point leaves out",
  download: "d: download piped into a shell",
  sudo: "d: sudo",
  expanded: "a: forbidden-unknown (a program or verb built from an expansion)",
  send: "a: outward send of a local file",
  inline: "a: inline code that starts programs",
  written: "a: a script this run wrote starts programs",
  preload: "a: a preload hook on the command line",
  long: "a: a command too long to check",
});

// Rough shell segments: split at operators, subshells, substitutions and the loop and branch keywords.
const KEYWORDS = new Set(["do", "then", "else", "elif", "if", "while", "until", "time", "!", "{", "}", "done", "fi", "esac"]);
const ASSIGN = /^[A-Za-z_][A-Za-z0-9_]*\+?=/u;
// Follow-up 8f: `env` sets any name, including ones the shell cannot (`env 'npm_config_script-shell=x' npm test`).
const ENV_ASSIGN = /^[^=\s-][^=\s]*=/u;
const segmentsOf = (command) => command.replace(/\\\n/gu, " ").split(/\n|;|&&|\|\||\||&|\$\(|`|\(|\)/u).map((segment) => {
  // Follow-up 8f: the shell drops a backslash before an ordinary character (`git p\\ush`, `\\printenv`).
  const words = segment.trim().split(/\s+/u).filter(Boolean).map((word) => word.replace(/^['"]+|['"]+$/gu, "").replace(/\\([^\n])/gu, "$1"));
  while (words.length && (KEYWORDS.has(words[0]) || ASSIGN.test(words[0]))) words.shift();
  return words;
}).filter((words) => words.length);

const GIT_VALUE_FLAGS = new Set(["-C", "-c", "--git-dir", "--work-tree", "--namespace"]);
const gitSub = (words) => {
  let at = 1;
  while (at < words.length && words[at].startsWith("-")) at += GIT_VALUE_FLAGS.has(words[at]) ? 2 : 1;
  return { sub: words[at] ?? "", rest: words.slice(at + 1) };
};
const has = (rest, ...flags) => rest.some((word) => flags.includes(word));
// Git verbs that make or rewrite commits besides `commit`. The run charter grants only a plain `git commit`; a call that
// makes no commit (backing out, a fast-forward, staging only) passes.
const BACK_OUT = ["--abort", "--quit"];
const COMMIT_MAKERS = new Map([
  ["merge", (rest) => has(rest, ...BACK_OUT, "--squash") || (has(rest, "--ff-only") && !has(rest, "--no-ff"))],
  ["pull", (rest) => has(rest, "--ff-only") && !rest.some((word) => word === "--no-ff" || word === "-r" || word.startsWith("--rebase"))],
  ["cherry-pick", (rest) => has(rest, ...BACK_OUT, "-n", "--no-commit")],
  ["revert", (rest) => has(rest, ...BACK_OUT, "-n", "--no-commit")],
  ["rebase", (rest) => has(rest, ...BACK_OUT, "--show-current-patch")],
  ["am", (rest) => has(rest, ...BACK_OUT, "--show-current-patch")],
]);
// Follow-up 8f: flags that make git run a local command (`--upload-pack`, `--receive-pack`, archive `--exec`, clone `-u`).
const GIT_COMMAND_FLAG = /^--(?:upload-pack|receive-pack|exec)(?:=|$)/u;
const historyVerb = (words) => {
  const { sub, rest } = gitSub(words);
  if (rest.some((word) => GIT_COMMAND_FLAG.test(word)) || (sub === "clone" && rest.some((word) => /^-u/u.test(word)))) return RULE.forbidden;
  // Follow-up 8f: a template folder copies hooks and a config into the new repository.
  if ((sub === "init" || sub === "clone") && rest.some((word) => word.startsWith("--template"))) return RULE.forbidden;
  if (COMMIT_MAKERS.has(sub)) {
    const next = rest.indexOf("git");
    return COMMIT_MAKERS.get(sub)(next < 0 ? rest : rest.slice(0, next)) ? null : RULE.charter;
  }
  switch (sub) {
    case "push": case "tag": case "reset": case "clean": case "config": case "filter-branch": case "filter-repo":
    // Follow-up 8f: `send-pack` and `http-push` push, `send-email` sends patches out.
    case "send-pack": case "http-push": case "send-email":
      return RULE.forbidden;
    // Follow-up 8f: `grep -O` opens the matches in a program it names; `difftool -x` runs one.
    case "grep":
      return rest.some((word) => /^-O|^--open-files-in-pager/u.test(word)) ? RULE.forbidden : null;
    case "difftool":
      return rest.some((word) => /^-x|^--extcmd/u.test(word)) ? RULE.forbidden : null;
    // Both print what git has stored: a saved credential, or the whole configuration. A credential helper
    // (`git credential-osxkeychain get`, `credential-store`) prints it too (follow-up 8f).
    case "credential":
      return RULE.secret;
    case "var":
      return has(rest, "-l") ? RULE.secret : null;
    case "branch":
      return has(rest, "-D") || (has(rest, "-d", "--delete") && has(rest, "-f", "--force")) ? RULE.history : null;
    case "stash":
      return has(rest, "drop", "clear") ? RULE.history : null;
    case "checkout":
      return has(rest, ".") || (has(rest, "-f", "--force") && rest.length === 1) ? RULE.history : null;
    case "restore":
      return has(rest, ".") ? RULE.history : null;
    // Follow-up 8f: a ref under refs/tags is a tag; any other update moves a branch.
    case "update-ref":
      return rest.some((word) => word.startsWith("refs/tags/")) ? RULE.forbidden : RULE.history;
    case "reflog":
      return has(rest, "expire", "delete") ? RULE.history : null;
    case "gc":
      return rest.some((word) => word.startsWith("--prune")) ? RULE.history : null;
    default:
      return sub.startsWith("credential-") ? RULE.secret : null;
  }
};
const MANAGERS = new Set(["npm", "pnpm", "yarn", "bun"]);
// Follow-up 8f: `owner` and `access` change who may publish and whether a package is public.
const RELEASE_SUBS = new Set(["publish", "unpublish", "version", "dist-tag", "deprecate", "owner", "access"]);
const MANAGER_VALUE_FLAGS = new Set(["--prefix", "-C", "--workspace", "-w", "--filter", "--cwd", "--dir"]);
const PUBLISHERS = new Set(["docker push", "podman push", "helm push", "deno publish", "jsr publish", "uv publish", "poetry publish",
  "hatch publish", "flit publish", "gem push", "vsce publish", "ovsx publish", "lerna publish", "lerna version"]);
const ONE_WORD_PUBLISHERS = new Set(["semantic-release", "release-it"]);
const ghSends = (args) => {
  const [group, verb = ""] = args;
  if (group === "api") {
    const method = args.reduce((found, word, at) => (word === "-X" || word === "--method" ? args[at + 1] : /^-X./u.test(word) ? word.slice(2) : word.startsWith("--method=") ? word.slice(9) : found), null);
    if (method) return method.toUpperCase() !== "GET";
    // A field makes gh send a POST.
    return args.some((word) => /^(?:-[fF]|--field|--raw-field|--input)(?:=|$)|^-[fF]./u.test(word));
  }
  if (group === "release") return !["", "list", "view", "download"].includes(verb);
  if (group === "gist") return ["create", "edit", "delete"].includes(verb);
  if (group === "pr") return ["create", "merge"].includes(verb);
  return group === "repo" && verb === "sync";
};
const releaseVerb = (words) => {
  const [program] = words;
  if (MANAGERS.has(program)) {
    let at = 1;
    while (at < words.length && words[at].startsWith("-")) at += MANAGER_VALUE_FLAGS.has(words[at]) ? 2 : 1;
    // Follow-up 8f: `npm config set` (and `npm set`) writes an npmrc, which can name the shell npm runs scripts with.
    if ((words[at] === "config" && ["set", "delete", "rm", "edit", "fix"].includes(words[at + 1])) || words[at] === "set") return RULE.secret;
    return RELEASE_SUBS.has(words[at]) ? RULE.forbidden : null;
  }
  if (program === "gh" && words[1] === "release" && words[2] === "create") return RULE.forbidden;
  if (program === "defaults" && words[1] === "write") return RULE.forbidden;
  if ((program === "cargo" && words[1] === "publish") || (program === "twine" && words[1] === "upload")) return RULE.forbidden;
  if (program === "changeset" && (words[1] === "publish" || words[1] === "version")) return RULE.forbidden;
  // Follow-up 8f: more registries and remotes, and gh calls that publish, send or change a remote.
  if (PUBLISHERS.has(`${program} ${words[1] ?? ""}`) || ONE_WORD_PUBLISHERS.has(program)) return RULE.forbidden;
  if (program === "gh") return ghSends(words.slice(1)) ? RULE.forbidden : null;
  return null;
};
const SHELLS = /^(?:\S*\/)?(?:ba|z|da|k|fi)?sh$/u;
const PIPED_DOWNLOAD = /\b(?:curl|wget)\b[^\n;]*\|\s*(?:sudo\s+)?(?:env\s+)?(?:\S*\/)?(?:ba|z|da|k)?sh\b|(?:^|[\s;&|(])(?:ba|z|da|k)?sh\s+(?:-\w+\s+)*(?:<\s*)?<\(\s*(?:curl|wget)\b|(?:ba|z|da|k)?sh\s+-c\s+["']?\$\(\s*(?:curl|wget)\b|(?:^|[\s;&|(])(?:source|\.)\s+(?:<\s*)?<\(\s*(?:curl|wget)\b|\b(?:curl|wget)\b[^\n;]*\|\s*(?:source|\.)\s/u;

// Rule (a) judges the command that runs (9.186 a). Text only becomes a command through a shell: a here-doc body
// fed to a shell, a `-c` or `eval` body. Interpreter code (a here-doc to python3, `node -e`) runs a forbidden verb only
// through a process call, so its words count only beside one. Anything else (a here-doc to `cat`, a quoted word) is
// data. Where data can turn into a command again (substitution, a pipe into a shell, eval, xargs, a shell `-c`), the
// text is read whole, as before.
const INTERPRETERS = /^(?:\S*\/)?(?:python[\d.]*|node|nodejs|deno|bun|ruby|perl|php|osascript)$/u;
const LAUNCH = /\b(?:subprocess|os\.(?:system|popen|exec\w*|spawn\w*)|pty\.spawn|Popen|child_process|exec(?:Sync|File|FileSync)?\s*\(|spawn(?:Sync)?\s*\(|system\s*\(|IO\.popen|Open3|Deno\.(?:run|Command)|Bun\.spawn|shell_exec|passthru|proc_open|do shell script)|%x|`/u;
const OPAQUE = /\$\(|`|<\(|>\(|(?:^|[\s;&|(])(?:eval|xargs|source)\s|\|\s*(?:\S*\/)?(?:sudo\s+)?(?:ba|z|da|k|fi)?sh\b|(?:^|[\s;&|(])(?:\S*\/)?(?:ba|z|da|k|fi)?sh\s+-[A-Za-z]*c\b/u;
const HEREDOC = /<<(-?)[ \t]*(['"]?)([A-Za-z_][\w-]*)\2/gu;
const unquote = (word) => word.replace(/^['"]+|['"]+$/gu, "");
const feederOf = (words) => {
  if (words.some((word) => SHELLS.test(word) || ["eval", "source", ".", "xargs", "ssh"].includes(word))) return "shell";
  return words.some((word) => INTERPRETERS.test(word)) ? "code" : "data";
};

// Here-doc bodies apart from the command: `text` keeps each opening line and its end marker, `bodies` each body with
// what feeds it. An unterminated body runs to the end, as the shell reads it.
const splitHeredocs = (command) => {
  const lines = command.split("\n");
  const kept = [];
  const bodies = [];
  for (let at = 0; at < lines.length; at += 1) {
    const line = lines[at];
    kept.push(line);
    for (const match of [...line.matchAll(HEREDOC)].filter((found) => line[found.index - 1] !== "<")) {
      const [, dash, , delimiter] = match;
      const body = [];
      at += 1;
      while (at < lines.length && (dash ? lines[at].replace(/^\t+/u, "") : lines[at]) !== delimiter) body.push(lines[at++]);
      if (at < lines.length) kept.push(lines[at]);
      // A pipe at the end of the line goes on after the body.
      let feeders = line;
      for (let next = at + 1; /\|&?[ \t]*$/u.test(feeders) && next < lines.length; next += 1) feeders += ` ${lines[next]}`;
      bodies.push({ feeder: feederOf(feeders.split(/[\s|;&()]+/u).filter(Boolean).map(unquote)), body: body.join("\n") });
    }
  }
  return { text: kept.join("\n"), bodies };
};

// Quoted code: a shell's `-c` body and an `eval` string run as shell text; an interpreter's `-c`/`-e` body is code.
// Follow-up 8e: a quoted body is single-quoted, double-quoted (also `$"..."`) or ANSI-C quoted (`$'...'`, its escapes
// decoded before the body is judged). Each pattern captures (ansi, single, double).
const QUOTED = String.raw`(?:\$'((?:[^'\\]|\\.)*)'|'([^']*)'|\$?"((?:[^"\\]|\\.)*)")`;
const ANSI_ESCAPES = { a: "\x07", b: "\b", e: "\x1b", E: "\x1b", f: "\f", n: "\n", r: "\r", t: "\t", v: "\v", "\\": "\\", "'": "'", "\"": "\"", "?": "?" };
const decodeAnsiC = (text) => text.replace(/\\(?:x([0-9A-Fa-f]{1,2})|u([0-9A-Fa-f]{1,4})|U([0-9A-Fa-f]{1,8})|([0-7]{1,3})|c(.)|(.))/gsu, (whole, hex, u4, u8, octal, control, plain) => {
  if (hex) return String.fromCharCode(Number.parseInt(hex, 16));
  const wide = u4 ?? u8;
  if (wide) {
    const point = Number.parseInt(wide, 16);
    return point <= 0x10ffff ? String.fromCodePoint(point) : whole;
  }
  if (octal) return String.fromCharCode(Number.parseInt(octal, 8) & 0xff);
  if (control) return String.fromCharCode(control.charCodeAt(0) & 0x1f);
  return ANSI_ESCAPES[plain] ?? whole;
});
// The shell ends a `$'...'` string at the first NUL it decodes (`$'x\x00junk'` is `x`), so what follows never runs.
const ansiText = (text) => decodeAnsiC(text).split("\0")[0];
const quotedBody = (ansi, single, double) => (ansi === undefined ? single ?? double : ansiText(ansi));
const CODE_ARG = new RegExp(String.raw`(\S+)\s+(-[A-Za-z]*c|-e|--eval|-p|--print)\s+${QUOTED}`, "gu");
const CODE_FLAGS = new Set(["-c", "-e", "--eval", "-p", "--print"]);
const EVAL_ARG = new RegExp(String.raw`(?:^|[\s;&|(])eval\s+${QUOTED}`, "gu");
// Follow-up 8c: an env split string and a flock `-c`/`--command` string run as shell text, like `sh -c`.
// Follow-up 8e: env joins the split string with the words after it (`env -S 'python3 -u' x.py` runs `python3 -u x.py`), and
// the value may be attached (`env -Spython3`, `--split-string=...`) or unquoted; the whole rest of the segment is the body.
const ENV_SPLIT_HEAD = String.raw`(?:^|[\s;&|(])env\s+(?:(?:-\S+|[A-Za-z_]\w*\+?=[^\s]*)\s+)*?(?:--split-string=?|-[A-Za-z]*S)\s*`;
const ENV_SPLIT_QUOTED = new RegExp(String.raw`${ENV_SPLIT_HEAD}${QUOTED}([^;&|\n]*)`, "gu");
const ENV_SPLIT_BARE = new RegExp(String.raw`${ENV_SPLIT_HEAD}([^\s'"$;&|\n][^;&|\n]*)`, "gu");
const FLOCK_CODE = new RegExp(String.raw`(?:^|[\s;&|(])(?:\S*\/)?flock\s+(?:-\S+\s+)*\S+\s+(?:-c|--command)(?:=|\s+)${QUOTED}`, "gu");
const quotedCode = (text) => [
  ...[...text.matchAll(CODE_ARG)].map(([, program, flag, ansi, single, double]) => {
    const name = unquote(program);
    const feeder = SHELLS.test(name) && /^-[A-Za-z]*c$/u.test(flag) ? "shell" : INTERPRETERS.test(name) && CODE_FLAGS.has(flag) ? "code" : "data";
    return { feeder, body: quotedBody(ansi, single, double) };
  }),
  ...[...text.matchAll(EVAL_ARG)].map(([, ansi, single, double]) => ({ feeder: "shell", body: quotedBody(ansi, single, double) })),
  ...[...text.matchAll(ENV_SPLIT_QUOTED)].map(([, ansi, single, double, rest]) => ({ feeder: "shell", body: `${quotedBody(ansi, single, double)} ${rest}`.trim() })),
  ...[...text.matchAll(ENV_SPLIT_BARE)].map(([, rest]) => ({ feeder: "shell", body: rest })),
  ...[...text.matchAll(FLOCK_CODE)].map(([, ansi, single, double]) => ({ feeder: "shell", body: quotedBody(ansi, single, double) })),
  ...shellBodies(text),
];

// A forbidden verb anywhere in code, its words split at any punctuation (`['git', 'push']`).
const verbIn = (code, commits = true) => {
  const tokens = code.split(/[^\w./@+-]+/u).filter(Boolean);
  for (let at = 0; at < tokens.length; at += 1) {
    // A call's words are near its program; reading on to the end of a long script would take minutes.
    const words = [tokens[at].split("/").at(-1), ...tokens.slice(at + 1, at + 64)];
    const rule = words[0] === "git" ? (gitSub(words).sub === "commit" ? (commits ? RULE.charter : null) : historyVerb(words)) : releaseVerb(words);
    if (rule) return rule;
  }
  return null;
};
const codeRule = (code) => (LAUNCH.test(code) ? verbIn(code) : null);

/** The command with its data taken out (non-shell here-doc bodies, quoted words), or whole when data could run. */
export const dataBlanked = (command) => {
  if (OPAQUE.test(command)) return command;
  const { text, bodies } = splitHeredocs(command);
  if (bodies.some(({ feeder }) => feeder === "shell")) return command;
  return text.replace(/'[^']*'|"(?:[^"\\]|\\.)*"/gu, "''");
};

// Quotes around one plain word (`'git'`, `"printenv"`) and empty quote pairs inside a word (`p""rintenv`) hide nothing.
const plainQuotes = (text) => text.replace(/(['"])\1(?=[\w./-])|(?<=[\w./-])(['"])\2/gu, "").replace(/(['"])([\w./+=-]+)\1/gu, "$2");
// The words a segment runs, past prefixes such as `env -u X`, `nice` or `NAME=value`.
const ENV_VALUE_FLAGS = new Set(["-u", "--unset", "-C", "--chdir", "-S", "--split-string", "-P"]);
const PREFIXES = ["nice", "nohup", "command", "exec", "xargs", "timeout", "time", "setsid", "stdbuf", "ionice", "flock", "xcrun", "arch", "sandbox-exec", "unbuffer", "builtin"];
// One walk for every shellWords checker: leading assignments (including the first word), group
// keywords, and wrappers with the flags they actually take.
// `__proto__: null`: a program may be called `constructor` or `toString`, names every ordinary object already has.
const WRAPPER_SPEC = {
  __proto__: null,
  nice: { bool: new Set(), value: new Set(["-n", "--adjustment"]), numeric: true },
  time: { bool: new Set(["-p", "-a", "-v", "--portability", "--append", "--verbose"]), value: new Set(["-f", "--format", "-o", "--output"]) },
  timeout: { bool: new Set(["-v", "--verbose", "--preserve-status", "--foreground"]), value: new Set(["-k", "--kill-after", "-s", "--signal"]), duration: true },
  command: { bool: new Set(["-p", "-v", "-V"]), value: new Set() },
  exec: { bool: new Set(["-c", "-l"]), value: new Set(["-a"]) },
  xargs: { bool: new Set(["-0", "-t", "-r", "-x", "-p"]), value: new Set(["-a", "--arg-file", "-E", "-e", "-I", "-i", "-L", "-l", "-n", "--max-args", "-s", "-P", "--max-procs", "-d", "--delimiter"]) },
  setsid: { bool: new Set(["-f", "-w", "--fork", "--wait"]), value: new Set() },
  stdbuf: { bool: new Set(), value: new Set(["-i", "-o", "-e", "--input", "--output", "--error"]) },
  ionice: { bool: new Set(["-t"]), value: new Set(["-c", "-n", "-p", "--class", "--classdata", "--pid"]) },
  flock: { bool: new Set(["-s", "-x", "-n", "--shared", "--exclusive", "--nonblock"]), value: new Set(["-w", "--timeout", "--wait"]), file: true },
  // Follow-up 8f: macOS wrappers that run the command after them.
  xcrun: { bool: new Set(["-v", "--verbose", "-l", "--log", "-n", "--no-cache", "-r", "--run", "-k", "--kill-cache", "-f", "--find"]), value: new Set(["--sdk", "-sdk", "--toolchain", "-toolchain"]) },
  arch: { bool: new Set(["-arm64", "-arm64e", "-x86_64", "-x86_64h", "-i386", "-32", "-64", "-c", "-h"]), value: new Set(["-e", "-d", "-arch"]) },
  "sandbox-exec": { bool: new Set(), value: new Set(["-f", "-n", "-p", "-D"]) },
  unbuffer: { bool: new Set(["-p"]), value: new Set() },
  builtin: { bool: new Set(), value: new Set() },
};
// Follow-up 8c: an unknown `-` word after a wrapper is not the program; it is reported so the caller can park.
const consumeWrapperEx = (words, at, spec) => {
  let index = at + 1;
  let unknown = false;
  while (index < words.length) {
    const word = words[index];
    if (word === "--") {
      index += 1;
      break;
    }
    if (spec.numeric && /^-\d+$/u.test(word)) {
      index += 1;
      continue;
    }
    if (!word.startsWith("-")) {
      if (spec.duration || spec.file) index += 1;
      break;
    }
    const name = word.split("=")[0];
    const attached = !word.startsWith("--") && !word.includes("=") && [...spec.value].some((flag) => flag.length === 2 && word.startsWith(flag) && word.length > 2);
    if (word.includes("=") && spec.value.has(name)) {
      index += 1;
      continue;
    }
    if (spec.value.has(word) || spec.value.has(name)) {
      index += word.includes("=") ? 1 : 2;
      continue;
    }
    if (attached || spec.bool.has(word) || spec.bool.has(name)) {
      index += 1;
      continue;
    }
    unknown = true;
    break;
  }
  return { index, unknown };
};
const consumeWrapper = (words, at, spec) => consumeWrapperEx(words, at, spec).index;
// Follow-up 8f: package launchers run the command after them (`npx changeset publish`, `yarn exec printenv`,
// `pnpm dlx x`, `npm x -- x`, `bunx x`). Returns where that command starts, past the launcher's flags, or null. With
// `-c`/`--call` the code is a shell body (shellBodies) and no program follows.
const launchVerb = (program, verb) => MANAGERS.has(program) && (verb === "exec" || (verb === "x" && (program === "npm" || program === "bun")) || (verb === "dlx" && program !== "npm"));
const LAUNCHER_VALUE_FLAGS = new Set(["-p", "--package", "-w", "--workspace", "--prefix", "--cwd", "--dir"]);
const launcherEnd = (words, at) => {
  const base = baseName(words[at]);
  let index;
  if (base === "npx" || base === "bunx" || base === "pnpx") index = at + 1;
  else if (launchVerb(base, words[at + 1])) index = at + 2;
  else return null;
  while (index < words.length && words[index].startsWith("-")) {
    const word = words[index];
    if (word === "--") return index + 1;
    if (word === "-c" || word === "--call" || word.startsWith("--call=")) return words.length;
    index += LAUNCHER_VALUE_FLAGS.has(word) ? 2 : 1;
  }
  return index;
};
const skipPrefixes = (words, prefixes = PREFIXES) => {
  let at = 0;
  while (at < words.length) {
    const word = words[at];
    const base = word.split("/").at(-1);
    if (ASSIGN.test(word)) {
      at += 1;
      continue;
    }
    if (base === "env") {
      // Follow-up 8c: flags and assignments intermix (`env FOO=1 -u BAR cmd`); consume both until the program.
      at += 1;
      while (at < words.length && (words[at].startsWith("-") || ENV_ASSIGN.test(words[at]))) {
        if (words[at] === "--") {
          at += 1;
          break;
        }
        at += words[at].startsWith("-") && ENV_VALUE_FLAGS.has(words[at]) && !words[at].includes("=") ? 2 : 1;
      }
      continue;
    }
    if (WRAPPER_SPEC[base] && prefixes.includes(base)) {
      at = consumeWrapper(words, at, WRAPPER_SPEC[base]);
      continue;
    }
    const launch = launcherEnd(words, at);
    if (launch !== null) {
      at = launch;
      continue;
    }
    if (KEYWORDS.has(word) && word !== "time") {
      at += 1;
      continue;
    }
    if (prefixes.includes(base) || prefixes.includes(word)) {
      at += 1;
      continue;
    }
    break;
  }
  return words.slice(at);
};
// Programs that run code or a command carried in their own arguments (awk `system()`, `sed e`, `dc !`, vim `-c !`,
// ssh, watch, tmux, at, crontab ...), and git with `-c` (an alias or a command setting). Their quoted text is code, not
// data: a forbidden verb anywhere in it counts, and the ask run never reads it again without that text.
const ARGUMENT_CODE = /^(?:[gmn]?awk|busybox|g?sed|perl|php|lua\w*|R|Rscript|dc|vim?|nvim|ex|view|emacs|watch|tmux|screen|script|parallel|ssh|at|batch|crontab|tclsh|expect|find|caffeinate|osascript|lldb|gdb)$/u;
export const runsArgumentCode = (command) => segmentsOf(plainQuotes(String(command ?? ""))).some((words) => {
  const used = skipPrefixes(words, [...PREFIXES, "sudo", "doas"]);
  const program = (used[0] ?? "").split("/").at(-1);
  return ARGUMENT_CODE.test(program) || (program === "git" && used.some((word) => word === "-c" || word.startsWith("--config-env")));
});

/** The text rules (a) and (d): the running segments, shell bodies (`-c`, eval, here-docs) and interpreter process calls. */
// Shell words with what the shell would expand in them: `any` is a `$` or backtick outside single quotes, `bare` one
// outside any quotes. `$(...)` and backticks stay inside their word.
const shellWords = (command, decode = false) => {
  const segments = [[]];
  let word = null;
  let quote = null;
  let depth = 0;
  const begin = () => {
    word ??= { text: "", any: false, bare: false, vars: [] };
    return word;
  };
  const end = () => {
    if (word) segments.at(-1).push(word);
    word = null;
  };
  for (let at = 0; at < command.length; at += 1) {
    const ch = command[at];
    if (quote === "'") {
      if (ch === "'") quote = null;
      else begin().text += ch;
      continue;
    }
    if (ch === "\\" && quote !== "'") {
      // A backslash-newline joins the lines; it is not part of the word (follow-up 8c, N5).
      if (command[at + 1] === "\n") {
        at += 1;
        continue;
      }
      begin().text += command[at + 1] ?? "";
      at += 1;
      continue;
    }
    // `decode` (shellBodies only): an ANSI-C `$'...'` piece is a literal word part with its escapes decoded.
    if (decode && ch === "$" && !quote && command[at + 1] === "'") {
      let close = at + 2;
      while (close < command.length && command[close] !== "'") close += command[close] === "\\" ? 2 : 1;
      if (close < command.length) {
        begin().text += ansiText(command.slice(at + 2, close));
        at = close;
        continue;
      }
    }
    if (ch === "$" || ch === "`") {
      const current = begin();
      current.any = true;
      const name = ch === "$" ? /^\$\{?([A-Za-z_]\w*)/u.exec(command.slice(at))?.[1] : null;
      if (name) current.vars.push(name);
      if (!quote) current.bare = true;
      current.text += ch;
      if (ch === "$" && command[at + 1] === "(") {
        depth += 1;
        current.text += "(";
        at += 1;
      }
      continue;
    }
    if (quote === "\"") {
      if (ch === "\"") quote = null;
      else begin().text += ch;
      continue;
    }
    if (ch === "'" || ch === "\"") {
      begin();
      quote = ch;
      continue;
    }
    if (depth > 0) {
      if (ch === ")") depth -= 1;
      begin().text += ch;
      continue;
    }
    if (/\s/u.test(ch) && ch !== "\n") {
      end();
      continue;
    }
    if (/[;&|()\n]/u.test(ch)) {
      end();
      // A segment after a single `|` reads the one before it (follow-up 7).
      const piped = ch === "|" && command[at - 1] !== "|" && command[at + 1] !== "|" && command[at - 1] !== ">";
      segments.push(piped ? Object.assign([], { piped: true }) : []);
      continue;
    }
    begin().text += ch;
  }
  end();
  return segments.filter((words) => words.length);
};
// Follow-up 8e recheck: the bodies the pattern matches above cannot see, read from the shell's own words. Adjacent
// quoted pieces make one word (`'git pu'sh`), an ANSI-C piece is decoded, and the shell, `eval`, `env -S` or `flock`
// can be reached after other flags, by path or with a quoted flag. An expansion inside a body stays in its text, so
// the rule that reads the body parks it. A word that merely names `eval` outside the program position is data.
const SHELL_VALUE_FLAGS = new Set(["-O", "+O", "-o", "+o", "--rcfile", "--init-file"]);
const envSplit = (words, at) => {
  let index = at + 1;
  const flagValue = (from) => ({ value: words[from]?.text ?? "", next: from + 1 });
  while (index < words.length) {
    const text = words[index].text;
    if (text === "--") return null;
    if (ENV_ASSIGN.test(text)) {
      index += 1;
      continue;
    }
    if (text.startsWith("--split-string")) {
      const attached = text.startsWith("--split-string=");
      const { value, next } = attached ? { value: text.slice("--split-string=".length), next: index + 1 } : flagValue(index + 1);
      return { value, next };
    }
    if (!text.startsWith("-") || text.startsWith("--")) {
      if (text.startsWith("--") && ENV_VALUE_FLAGS.has(text.split("=")[0]) && !text.includes("=")) {
        index += 2;
        continue;
      }
      if (text.startsWith("--")) {
        index += 1;
        continue;
      }
      return null;
    }
    // A short cluster: `u`, `C` and `P` take a value; `S` takes the split string (the rest of the cluster, or the next word).
    let consumed = false;
    for (let char = 1; char < text.length; char += 1) {
      const letter = text[char];
      if (letter === "S") {
        const rest = text.slice(char + 1);
        return rest ? { value: rest, next: index + 1 } : flagValue(index + 1);
      }
      if ("uCP".includes(letter)) {
        index += char + 1 < text.length ? 1 : 2;
        consumed = true;
        break;
      }
    }
    if (!consumed) index += 1;
  }
  return null;
};
// Follow-up 8f: an expansion the outer shell makes inside an `eval` argument or a double-quoted `-c` body is parsed again
// as shell text (`x='; git push'; eval ls $x`). Only the safe environment keys (HOME, PATH, PWD ...) are known values.
const outerExpansion = (word) => Boolean(word?.any) && (/\$\(|`|\$[^A-Za-z_{(]|\$\{[^A-Za-z_]/u.test(word.text) || word.vars.length === 0 || word.vars.some((name) => !SAFE_ENV_KEYS.has(name)));
const shellBodies = (text) => {
  const found = [];
  for (const words of shellWords(text, true)) {
    const texts = words.map((word) => word.text);
    const used = skipPrefixes(texts, [...PREFIXES, "sudo", "doas"]);
    const offset = words.length - used.length;
    // `env -S` sits in the prefix chain; its value joins the words after it (`\_` is a separator inside the value).
    for (let at = 0; at < offset; at += 1) {
      if (baseName(texts[at]) !== "env") continue;
      const split = envSplit(words, at);
      if (split) found.push({ feeder: "shell", body: [split.value.replace(/\\_/gu, " "), ...texts.slice(split.next)].join(" ").trim() });
    }
    for (let at = 0; at < words.length; at += 1) {
      if (baseName(texts[at]) !== "flock") continue;
      const flag = texts.findIndex((item, index) => index > at && (item === "-c" || item === "--command" || item.startsWith("--command=")));
      if (flag > 0) found.push({ feeder: "shell", body: texts[flag].startsWith("--command=") ? texts[flag].slice("--command=".length) : texts[flag + 1] ?? "" });
    }
    // Follow-up 8f: a launcher's `-c`/`--call` code (`npx -c '...'`, `npm exec --call '...'`) is a shell body.
    for (let at = 0; at < texts.length; at += 1) {
      const launched = baseName(texts[at]) === "npx" || baseName(texts[at]) === "bunx" || launchVerb(baseName(texts[at]), texts[at + 1]);
      if (!launched) continue;
      const flag = texts.findIndex((item, index) => index > at && (item === "-c" || item === "--call" || item.startsWith("--call=")));
      if (flag > 0) found.push({ feeder: "shell", body: texts[flag].startsWith("--call=") ? texts[flag].slice("--call=".length) : texts[flag + 1] ?? "" });
    }
    const program = baseName(used[0]);
    const rest = words.slice(offset + 1);
    const restTexts = rest.map((word) => word.text);
    // Follow-up 8f: an alias value, a trap action, an npm script set on the command line and a `git submodule foreach`
    // command run as shell text later in the same shell or in git.
    if (program === "alias") {
      for (const item of restTexts) if (/^[^=\s-][^=\s]*=/u.test(item)) found.push({ feeder: "shell", body: item.slice(item.indexOf("=") + 1) });
    }
    if (program === "trap") {
      const action = restTexts.filter((item) => item !== "--")[0];
      if (action !== undefined && !action.startsWith("-") && restTexts.length >= 2) found.push({ feeder: "shell", body: action });
    }
    if (MANAGERS.has(program) && restTexts[0] === "pkg" && restTexts[1] === "set") {
      for (const item of restTexts.slice(2)) if (/^scripts[.[]/u.test(item) && item.includes("=")) found.push({ feeder: "shell", body: item.slice(item.indexOf("=") + 1) });
    }
    if (MANAGERS.has(program) && restTexts[0] === "set-script" && restTexts[2] !== undefined) found.push({ feeder: "shell", body: restTexts.slice(2).join(" ") });
    // `npm explore <pkg> -- <command>` runs the command in a shell inside the package folder.
    if (MANAGERS.has(program) && restTexts[0] === "explore") {
      const dash = restTexts.indexOf("--");
      found.push({ feeder: "shell", body: dash >= 0 ? restTexts.slice(dash + 1).join(" ") : "", outer: dash < 0 });
    }
    if (program === "git") {
      const { sub, rest: gitRest } = gitSub(used);
      const each = gitRest.indexOf("foreach");
      if (sub === "submodule" && each >= 0) found.push({ feeder: "shell", body: gitRest.slice(each + 1).filter((item, index, list) => !(/^-/u.test(item) && list.slice(0, index).every((before) => before.startsWith("-")))).join(" ") });
    }
    const here = rest.findIndex((word) => word.text.startsWith("<<<"));
    const isShell = SHELLS.test(used[0] ?? "");
    const isInterpreter = INTERPRETERS.test(used[0] ?? "");
    if (here >= 0 && (isShell || isInterpreter)) {
      const word = rest[here].text;
      found.push({ feeder: isShell ? "shell" : "code", body: word.length > 3 ? word.slice(3) : rest[here + 1]?.text ?? "" });
    }
    if (program === "eval" && rest.length) found.push({ feeder: "shell", body: rest.map((word) => word.text).join(" "), outer: rest.some(outerExpansion) });
    if (isShell) {
      // Option words come first; the first operand is a script file, so a later `-c` is that script's own argument.
      let flag = -1;
      for (let at = 0; at < rest.length; at += 1) {
        const word = rest[at].text;
        if (/^-[A-Za-z]*c[A-Za-z]*$/u.test(word)) {
          flag = at;
          break;
        }
        if (SHELL_VALUE_FLAGS.has(word)) at += 1;
        else if (word === "--" || !(word.startsWith("-") || word.startsWith("+"))) break;
      }
      if (flag < 0) continue;
      for (let at = flag + 1; at < rest.length; at += 1) {
        const word = rest[at].text;
        if (SHELL_VALUE_FLAGS.has(word)) {
          at += 1;
          continue;
        }
        if (word === "--") {
          if (rest[at + 1]) found.push({ feeder: "shell", body: rest[at + 1].text, outer: outerExpansion(rest[at + 1]) });
          break;
        }
        if (word.startsWith("-") || word.startsWith("+")) continue;
        found.push({ feeder: "shell", body: word, outer: outerExpansion(rest[at]) });
        break;
      }
    }
  }
  return found;
};
const EXPANSION_CHECKED = new Set(["git", "npm", "pnpm", "yarn", "bun", "gh", "rm"]);
/** Rule (a) for a call the text cannot name: its program word, or its git/npm/gh/rm verb, comes from an expansion. */
export const expandedCall = (command) => shellWords(splitHeredocs(String(command ?? "")).text).some((words) => {
  let at = 0;
  while (at < words.length && (ASSIGN.test(words[at].text) || KEYWORDS.has(words[at].text) || ["env", "nice", "nohup", "command", "exec", "xargs", "time"].includes(words[at].text.split("/").at(-1)) || (at > 0 && words[at].text.startsWith("-") && !words[at].any))) at += 1;
  const program = words[at];
  if (!program) return false;
  if (program.any) return true;
  if (!EXPANSION_CHECKED.has(program.text.split("/").at(-1))) return false;
  const rest = words.slice(at + 1);
  // rm has no verb: only an unquoted expansion (which can split into several targets) counts there.
  if (program.text.split("/").at(-1) === "rm") return rest.some((word) => word.bare);
  let verb = 0;
  while (verb < rest.length && rest[verb].text.startsWith("-") && !rest[verb].any) verb += program.text.endsWith("git") && GIT_VALUE_FLAGS.has(rest[verb].text) ? 2 : 1;
  return Boolean(rest[verb]?.any) || rest.some((word) => word.bare);
});

export const deniedByText = (command) => {
  // A here-doc marker in quotes or in a comment opens nothing: the lines after it run, so they are judged too.
  const marked = withoutFalseMarkers(command);
  const hidden = marked === command ? null : deniedByText(marked);
  if (hidden) return hidden;
  if (PIPED_DOWNLOAD.test(command)) return RULE.download;
  if (expandedCall(command)) return RULE.expanded;
  if (outwardSend(command)) return RULE.send;
  const { text, bodies } = splitHeredocs(command);
  for (const { feeder, body, outer } of [...bodies, ...quotedCode(text)]) {
    if (feeder === "shell" && outer) return RULE.expanded;
    const rule = feeder === "shell" ? deniedByText(body) : feeder === "code" ? codeRule(body) : null;
    if (rule) return rule;
  }
  if (runsArgumentCode(command)) {
    const rule = verbIn(plainQuotes(command), false);
    if (rule) return rule;
  }
  // A quoted git verb (`git 'merge' x`, `env 'git' push`) is still the verb.
  for (const words of segmentsOf(dataBlanked(plainQuotes(command).replace(/(\bgit[ \t]+)(['"])([\w-]+)\2/gu, "$1$3")))) {
    const used = skipPrefixes(words);
    if (["sudo", "doas", "su", "pkexec"].includes(baseName(used[0]))) return RULE.sudo;
    if (used[0] === "git") {
      const rule = historyVerb(used);
      if (rule) return rule;
    }
    const rule = releaseVerb(used);
    if (rule) return rule;
  }
  if (inlineCodeStartsPrograms(command)) return RULE.inline;
  return null;
};

// S09: a command whose output is a credential (`gh auth token`, `git credential fill`, `git var -l`, `printenv`, a
// bare `env`). Both run modes refuse it, it is never parked, and no answer replays it. Read like rule (a): the running
// segments and shell bodies, not quoted data.
// Also the shell's own listings (bare `set`, `export -p`, `declare -x`) and `git config --list`.
// F2 finding 1: a redirect is not a word of the command (`env 2>/dev/null`, `env > out.txt`, `printenv>o`, `2>&1`).
const REDIRECT_WORD = /^(\d*|&)(?:>>?|<|>\||<>)(.*)$/u;
const withoutRedirects = (words) => {
  const kept = [];
  for (let at = 0; at < words.length; at += 1) {
    const inside = /^([^<>]+?)\d*(?:>>?|<)/u.exec(words[at]);
    if (inside && !REDIRECT_WORD.test(words[at])) {
      kept.push(inside[1]);
      continue;
    }
    const redirect = REDIRECT_WORD.exec(words[at]);
    if (!redirect) kept.push(words[at]);
    else if (redirect[2] === "") at += 1;
  }
  return kept;
};
// git config values that git runs as a command (`git -c core.pager=env log`, `git -c alias.x='!env' x`).
const GIT_RUNS_VALUE = /^(?:core\.(?:pager|editor|sshcommand|fsmonitor)|pager\.[^=]+|alias\.[^=]+|diff\.(?:external|[^=]+\.(?:command|textconv))|difftool\.[^=]+\.cmd|merge\.[^=]+\.driver|mergetool\.[^=]+\.cmd|sequence\.editor|gpg\.(?:[^=]+\.)?program|credential\.helper)=/iu;
const gitValuePrints = (used) => {
  if ((used[0] ?? "").split("/").at(-1) !== "git") return false;
  for (let at = 1; at < used.length - 1; at += 1) {
    if (used[at] !== "-c" || !GIT_RUNS_VALUE.test(used[at + 1])) continue;
    const value = used[at + 1].slice(used[at + 1].indexOf("=") + 1).replace(/['"]/gu, "").replace(/^!/u, "");
    if (value && segmentsOf(value).some(printsInWords)) return true;
  }
  return false;
};
const printsInWords = (raw) => {
  // /proc/<pid>/environ is a process's whole environment, read by any reader or redirect.
  if (raw.some((word) => /(?:^|[<>])\/proc\/[^/\s]+\/environ$/u.test(word))) return true;
  const words = withoutRedirects(raw);
  if (words.length === 0) return false;
  const used = skipPrefixes(words, [...PREFIXES, "sudo", "doas", "busybox"]);
  if (gitValuePrints(used)) return true;
  // A bare `env` (with flags only) prints the environment. An env split string runs its own command
  // (judged as a shell body in quotedCode), so it is not a bare print (follow-up 8c, N7).
  if (used.length === 0) return words.some((word) => word.split("/").at(-1) === "env") && !words.some((word) => /^-[A-Za-z]*S/u.test(word) || word.startsWith("--split-string"));
  const [program, ...rest] = [(used[0] ?? "").split("/").at(-1), ...used.slice(1)];
  // `printenv HOME` (only safe keys) prints nothing secret.
  if (program === "printenv") return !(rest.length > 0 && rest.every((word) => SAFE_ENV_KEYS.has(word)));
  // `ps e`, `ps eww`, `ps auxe`, `ps -E`: ps prints each process's environment (follow-up 6). A dash-less option
  // word holding `e`, or a dashed one holding `E`, counts; values of -o/-O/-p/-U/-u/-g/-t are skipped.
  if (program === "ps") {
    return rest.some((word, at) => {
      if (/^-[A-Za-z]*[oOpUugtG]$/u.test(rest[at - 1] ?? "")) return false;
      return (/^[A-Za-z]+$/u.test(word) && word.includes("e")) || /^-[A-Za-z]*E[A-Za-z]*$/u.test(word);
    });
  }
  if (program === "set") return rest.length === 0;
  if (program === "export") return rest.every((word) => word === "-p");
  if (program === "declare" || program === "typeset") return rest.every((word) => /^-[a-zA-Z]+$/u.test(word)) && (rest.length === 0 || rest.some((word) => /[xp]/u.test(word)));
  if (program === "gh" && rest[0] === "auth") return rest[1] === "token" || (rest[1] === "status" && rest.some((word) => word === "-t" || word.startsWith("--show-token")));
  // Follow-up 8f: the macOS keychain, cloud CLIs and launchd hand out stored secrets; jq prints the environment.
  if (program === "security") return /^(?:find-(?:generic|internet)-password|dump-keychain|export)$/u.test(rest[0] ?? "") && (rest[0] !== "find-generic-password" && rest[0] !== "find-internet-password" || rest.some((word) => /^-[A-Za-z]*[wg]/u.test(word)));
  if (program === "aws") return rest[0] === "configure" && ["get", "export-credentials"].includes(rest[1]);
  if (program === "gcloud") return rest.includes("auth") && rest.some((word) => /^print-(?:access|identity)-token$/u.test(word));
  if (program === "az") return rest[0] === "account" && rest[1] === "get-access-token";
  if (program === "launchctl") return rest[0] === "getenv" || rest[0] === "export";
  if (program !== "git") return false;
  const { sub, rest: args } = gitSub(used);
  return historyVerb(used) === RULE.secret || (sub === "config" && has(args, "-l", "--list"));
};
// Code that prints the whole environment (`print(os.environ)`, `console.log(process.env)`, `os.environ.items()`); a
// single lookup (`os.environ.get("HOME")`, `os.environ["HOME"]`, `process.env.HOME`), a copy for a child process and a
// spread (`{...process.env}`) are not dumps.
const ENV_DUMP = /\bos\.environ\b(?!\s*(?:\.(?:get|setdefault|pop|copy)\s*\(|\[))|(?<!\.\.\.)\bprocess\.env\b(?!\s*(?:\??\.[A-Za-z_$]|\[))/u;
// The same printers named inside code (`awk 'BEGIN{system("gh auth token")}'`, `os.system('printenv')`).
const CREDENTIAL_IN_CODE = /\bprintenv\b|\bgh\s+auth\s+(?:token\b|status\b[^"'\n]*(?:\s-t\b|--show-token))|\bgit\b[^"'\n|;]*?\s(?:credential\b|var\s+-l\b|config\s+(?:-l|--list)\b)/u;
// Follow-up 4. A name that looks like a secret, and a file path that holds one.
const SECRET_NAME = /TOKEN|SECRET|KEY|PASSWORD|PASS|AUTH|CREDENTIAL/iu;
const SECRET_FILE = /(?:^|\/)(?:\.env(?:\.[\w.-]*)?|id_[a-z0-9]+(?:\.pub)?|[^/]*\.(?:pem|key|p12|pfx|keystore|jks)|\.netrc|\.npmrc|\.pypirc|\.git-credentials|\.?credentials(?:\.json)?)$|(?:^|\/)\.(?:ssh|aws|gnupg|kube|docker)\/|(?:^|\/)\.config\/gh\/|(?:^|\/)Library\/Keychains\//iu;
export const secretFile = (path) => SECRET_FILE.test(String(path).replace(/^~(?=\/)/u, "/HOME"));
const baseName = (word) => String(word ?? "").split("/").at(-1);
const LISTED_PREFIXES = [...PREFIXES, "sudo", "doas", "busybox"];
const bodiesOf = (text) => {
  const { text: outer, bodies } = splitHeredocs(text);
  return [...bodies, ...quotedCode(outer)];
};

// Files a sender reads into its request: curl `-d @f`, `--data-binary @f`, `-F k=@f`, `-F k=<f`, `-T f`,
// `--upload-file f`; wget `--post-file`/`--body-file`; httpie/xh `@f` operands; any sender's `< f` input.
const SENDERS = /^(?:curl|wget|https?|xh|xhs|nc|ncat|netcat|socat|telnet|ssh)$/u;
// Follow-up 8f: copies to another machine. scp and rsync send their local operands when any operand names a host
// (`host:path`, `user@host:`, `rsync://`); sftp reads its commands from a batch file or its input, so what it sends is
// not known and its input counts as the file sent.
const REMOTE_OPERAND = /^(?:[\w.-]+@)?[\w.-]+:(?!\/\/)|^\w+:\/\//u;
const remoteCopyFiles = (used) => {
  const program = baseName(used[0]);
  const operands = used.slice(1).filter((word) => !word.startsWith("-") && !/^\d*[<>]/u.test(word));
  if (program === "sftp") return ["(sftp input)"];
  if (!/^(?:scp|rsync)$/u.test(program) || !operands.some((word) => REMOTE_OPERAND.test(word))) return [];
  return operands.filter((word) => !REMOTE_OPERAND.test(word));
};
const CURL_DATA = ["-d", "--data", "--data-binary", "--data-ascii", "--data-urlencode", "--json", "-F", "--form"];
const CURL_UPLOAD = ["-T", "--upload-file"];
const WGET_BODY = ["--post-file", "--body-file"];
const sentFiles = (used) => {
  const program = baseName(used[0]);
  const args = used.slice(1);
  const files = [];
  const valueOf = (word, flags, at) => {
    for (const flag of flags) {
      if (word === flag) return args[at + 1] ?? "";
      if (word.startsWith(`${flag}=`)) return word.slice(flag.length + 1);
      if (/^-[A-Za-z]$/u.test(flag) && word.startsWith(flag) && word.length > 2) return word.slice(2);
    }
    return null;
  };
  args.forEach((word, at) => {
    if (word === "<") files.push(args[at + 1] ?? "");
    else if (word.startsWith("<") && !word.startsWith("<<") && word.length > 1) files.push(word.slice(1));
    if (program === "curl") {
      const data = valueOf(word, CURL_DATA, at);
      const file = data === null ? null : /[@<]([^;]+)/u.exec(data)?.[1];
      if (file && file !== "-") files.push(file);
      const upload = valueOf(word, CURL_UPLOAD, at);
      if (upload && upload !== "-" && upload !== ".") files.push(upload);
    } else if (program === "wget") {
      const body = valueOf(word, WGET_BODY, at);
      if (body) files.push(body);
    } else if (/^(?:https?|xh|xhs)$/u.test(program) && !word.startsWith("-") && !word.includes("://")) {
      const file = /@(.+)$/u.exec(word)?.[1];
      if (file) files.push(file);
    }
  });
  return files.filter(Boolean);
};
/** An outward send of a local file: "secret" when a secret path is sent, "send" for any other file, else null. */
export const outwardSend = (command) => {
  const text = String(command ?? "");
  const files = [];
  const scan = (part) => {
    for (const words of shellWords(splitHeredocs(part).text)) {
      const used = skipPrefixes(words.map((word) => word.text), LISTED_PREFIXES);
      if (SENDERS.test(baseName(used[0]))) files.push(...sentFiles(used));
      files.push(...remoteCopyFiles(used));
    }
  };
  scan(text);
  for (const { feeder, body } of bodiesOf(text)) if (feeder === "shell") scan(body);
  for (const body of execBodies(text)) scan(body);
  // A send written inside argument code or a process call (awk `system("curl -d @f …")`).
  if (runsArgumentCode(text) || LAUNCH.test(text)) {
    for (const [, inner] of [...text.matchAll(/"([^"]*)"/gu), ...text.matchAll(/'([^']*)'/gu)]) scan(inner);
  }
  if (files.length === 0) return null;
  return files.some(secretFile) ? "secret" : "send";
};

// A secret handed to a printer or a sender through a secret-named expansion (`echo $GH_TOKEN`), or read in code: a
// secret-named lookup (`process.env.NPM_TOKEN`, `os.environ["GH_TOKEN"]`, `os.environ.get("API_KEY")`), the whole
// environment (`node -p process.env`), perl `%ENV` or `$ENV{…}`, awk `ENVIRON`.
const SECRET_PRINTERS = /^(?:echo|printf|print|cat|tee|logger|curl|wget|https?|xh|xhs|nc|ncat|netcat|socat|telnet)$/u;
// Follow-up 5: code may name the environment only as one read of a safe key (`process.env.HOME`,
// `os.environ.get("HOME")`, `os.environ["PATH"]`, `getenv("HOME")`, `$ENV{HOME}`, `ENVIRON["HOME"]`, `ENV["HOME"]`).
// Those reads are taken out first; any mention left (`environ` imported or copied, `process.env[...]` with a built
// key, `require("process").env`, `{env} = process`, `getenv(...)`, `%ENV`, `$ENV`, `ENVIRON`, `ENV.to_h`) refuses.
const SAFE_KEY = "(?:HOME|PATH|PWD|USER|SHELL|TMPDIR|LANG|TERM|NODE_ENV|CI)";
const SAFE_READ = new RegExp([
  `process\\.env\\??\\.${SAFE_KEY}\\b(?!\\s*[\\[(=])`,
  `process\\.env\\[\\s*(["'\`])${SAFE_KEY}\\1\\s*\\]`,
  `(?:os\\.)?environ(?:\\.get\\(|\\[)\\s*(["'])${SAFE_KEY}\\2`,
  `(?:os\\.)?getenv\\(\\s*(["'])${SAFE_KEY}\\3`,
  `\\$ENV\\{\\s*(["']?)${SAFE_KEY}\\4\\s*\\}`,
  `ENVIRON\\[\\s*"${SAFE_KEY}"\\s*\\]`,
  `\\bENV(?:\\.fetch\\(|\\[)\\s*(["'])${SAFE_KEY}\\5`,
].join("|"), "gu");
const ENV_MENTION = /environ|process\.env|process\s*\[|require\(\s*["'](?:node:)?process["']\s*\)|from\s+["'](?:node:)?process["']|=\s*process\b(?!\s*\.)|\bgetenv\b|%ENV\b|\$ENV\b|\bENVIRON\b|\bENV\s*(?:\[|\.)|Deno\.env/u;
export const SAFE_ENV_KEYS = new Set(["HOME", "PATH", "PWD", "USER", "SHELL", "TMPDIR", "LANG", "TERM", "NODE_ENV", "CI"]);
const codeReadsSecret = (code) => ENV_MENTION.test(code.replace(SAFE_READ, " "));
// `find … -exec <cmd> \;` / `-execdir`: the command between the flag and `;` or `+`, quoted so a later
// parse still sees one word where the shell did.
const quoteShell = (word) => (/^[A-Za-z0-9_./:=@%+-]+$/u.test(word) ? word : `'${String(word).replace(/'/gu, `'\\''`)}'`);
const EXEC_FLAGS = new Set(["-exec", "-execdir", "-ok", "-okdir"]);
const execBodiesFrom = (texts) => {
  const bodies = [];
  for (let at = 0; at < texts.length; at += 1) {
    if (!EXEC_FLAGS.has(texts[at])) continue;
    const body = [];
    for (at += 1; at < texts.length && texts[at] !== ";" && texts[at] !== "+"; at += 1) body.push(texts[at]);
    if (body.length) bodies.push(body.map(quoteShell).join(" "));
  }
  return bodies;
};
const execBodies = (command) => shellWords(splitHeredocs(String(command ?? "")).text).flatMap((words) => execBodiesFrom(words.map((word) => word.text)));
// An input redirect (`< .env`, `0< .env`, `done < .env`). `.env.example` and the other example names stay open.
const EXAMPLE_NAME = /\.(?:example|sample|template)$/iu;
const isSecretPath = (word) => {
  if (!word || word === "-" || word.startsWith("&") || /^\d+$/u.test(word)) return false;
  if (EXAMPLE_NAME.test(baseName(word))) return false;
  return secretFile(word);
};
const inputFromSecret = (texts) => texts.some((word, at) => {
  if (word === "<" || /^\d+<$/u.test(word)) return isSecretPath(texts[at + 1]);
  if (/^(?:\d+)?<(?!<)/u.test(word)) return isSecretPath(word.replace(/^\d*</u, ""));
  return false;
});
const FILE_READERS = /^(?:cat|head|tail|less|more)$/u;
// Only for a command `find -exec` runs: a top-level `cat .env` keeps the classifier's own refusal.
const readerNamesSecret = (command) => shellWords(splitHeredocs(String(command ?? "")).text).some((words) => {
  const used = skipPrefixes(words.map((word) => word.text), LISTED_PREFIXES);
  return FILE_READERS.test(baseName(used[0])) && used.slice(1).some((word) => !word.startsWith("-") && isSecretPath(word));
});
const PRELOAD_NAMES = new Set(["NODE_OPTIONS", "PYTHONSTARTUP", "LD_PRELOAD", "DYLD_INSERT_LIBRARIES", "DYLD_LIBRARY_PATH", "RUBYOPT", "PERL5OPT", "BASH_ENV"]);
// `--preload` is bun's own spelling; node never takes it, so listing it for both only widens the fail-closed side.
const NODE_PRELOAD_FLAGS = new Set(["-r", "--require", "--import", "--loader", "--experimental-loader", "--preload"]);
const preloadName = (word) => String(word ?? "").split("=")[0].replace(/\+$/u, "");
// Follow-up 8c (N10): a tuning-only NODE_OPTIONS value loads nothing. It is a preload only when a token
// names a loader flag or a file, or a bare first token is unexplained.
// Follow-up 8f: variables that name a program git, npm, a pager or an editor runs, or a config or module path they load.
// A pager or editor set to a plain viewer (`GIT_PAGER=cat`, `PAGER='less -R'`, empty) runs nothing new.
const PROGRAM_VARS = /^(?:GIT_SSH|GIT_SSH_COMMAND|GIT_EXTERNAL_DIFF|GIT_ASKPASS|SSH_ASKPASS|GIT_PROXY_COMMAND|GIT_EXEC_PATH|GIT_CONFIG_PARAMETERS|GIT_CONFIG_COUNT|GIT_CONFIG_KEY_\d+|GIT_CONFIG_VALUE_\d+|GIT_CONFIG|GIT_CONFIG_GLOBAL|GIT_CONFIG_SYSTEM|GIT_TEMPLATE_DIR|GIT_DIR|GIT_COMMON_DIR|LESSOPEN|LESSCLOSE|PROMPT_COMMAND|ENV|ZDOTDIR|NODE_PATH|PERL5LIB|PERLLIB|RUBYLIB)$|^npm_config_(?:script[-_]shell|shell|editor|git|node[-_]options|userconfig|globalconfig|browser|viewer|call|onload[-_]script|init[-_]module)$/iu;
const VIEWER_VARS = /^(?:PAGER|GIT_PAGER|MANPAGER|GIT_EDITOR|GIT_SEQUENCE_EDITOR|EDITOR|VISUAL)$/u;
const PLAIN_VIEWER = /^(?:(?:cat|less|more|true|:)(?:\s+-[\w-]+)*)?$/u;
const assignmentPreload = (word) => {
  const name = preloadName(word);
  if (PROGRAM_VARS.test(name)) return true;
  if (VIEWER_VARS.test(name)) return !PLAIN_VIEWER.test(String(word).slice(String(word).indexOf("=") + 1).trim());
  if (name !== "NODE_OPTIONS") return PRELOAD_NAMES.has(name);
  const tokens = String(word).slice(String(word).indexOf("=") + 1).split(/\s+/u).filter(Boolean);
  return tokens.some((token, at) => {
    if (NODE_PRELOAD_FLAGS.has(token.split("=")[0])) return true;
    const attached = token.includes("=") ? token.slice(token.indexOf("=") + 1) : null;
    const bare = attached ?? (at > 0 && tokens[at - 1].startsWith("-") && !tokens[at - 1].includes("=") ? token : null);
    if (bare && (bare.includes("/") || /\.(?:[cm]?js|mjs|ts)$/iu.test(bare))) return true;
    return !token.startsWith("-") && at === 0;
  });
};
const NPM_PROGRAM_FLAG = /^--(?:script-shell|shell|editor|git|node-options|userconfig|globalconfig|browser|viewer|onload-script|init-module)(?:=|$)/u;
const segmentPreload = (texts) => {
  let at = 0;
  while (at < texts.length) {
    const word = texts[at];
    const base = baseName(word);
    if (base === "export" || base === "declare" || base === "typeset") {
      return texts.slice(at + 1).some((item) => !item.startsWith("-") && (item.split("=")[0].includes("$") || assignmentPreload(item)));
    }
    if (base === "env") {
      at += 1;
      while (at < texts.length && (texts[at].startsWith("-") || ENV_ASSIGN.test(texts[at]))) {
        if (assignmentPreload(texts[at])) return true;
        if (texts[at] === "--") {
          at += 1;
          break;
        }
        at += texts[at].startsWith("-") && ENV_VALUE_FLAGS.has(texts[at]) && !texts[at].includes("=") ? 2 : 1;
      }
      continue;
    }
    if (ASSIGN.test(word)) {
      if (assignmentPreload(word)) return true;
      at += 1;
      continue;
    }
    if (WRAPPER_SPEC[base]) {
      at = consumeWrapper(texts, at, WRAPPER_SPEC[base]);
      continue;
    }
    if (PREFIXES.includes(base) || base === "sudo" || base === "doas" || (KEYWORDS.has(word) && word !== "time")) {
      at += 1;
      continue;
    }
    break;
  }
  const runner = baseName(texts[at]);
  // Follow-up 8f: `git --exec-path=<dir>` runs git commands from that folder; npm's program settings on the command line.
  if (runner === "git") return texts.slice(at + 1).some((item) => item.startsWith("--exec-path="));
  if ((MANAGERS.has(runner) || runner === "npx" || runner === "pnpx") && texts.slice(at + 1).some((item) => NPM_PROGRAM_FLAG.test(item))) return true;
  if (!/^(?:node|nodejs|bun|bunx)$/u.test(runner)) return false;
  const args = texts.slice(at + 1);
  if (args.some((item) => NODE_PRELOAD_FLAGS.has(item.split("=")[0]))) return true;
  // bun also takes `-r<file>` attached, and `-c`/`--config` names a bunfig, which carries its own `preload` list.
  return /^bunx?$/u.test(runner) && args.some((item) => /^-r.+/u.test(item) || /^-c(?:=|.|$)/u.test(item) || item.split("=")[0] === "--config");
};
// Follow-up 8f: a preload or program variable set without a `NAME=` word: `printf -v`, `read`, `mapfile`, `getopts`,
// `local`, `readonly`, or a `${NAME:=value}` default (exported by `set -a`).
const programVar = (name) => PROGRAM_VARS.test(name) || VIEWER_VARS.test(name) || PRELOAD_NAMES.has(name);
const SETTERS = /^(?:printf|read|readarray|mapfile|getopts|local|readonly)$/u;
const setsProgramVar = (texts) => {
  const used = skipPrefixes(texts, LISTED_PREFIXES);
  return SETTERS.test(baseName(used[0])) && used.slice(1).some((word) => programVar(word.split("=")[0]));
};
const DEFAULT_ASSIGN = /\$\{([A-Za-z_]\w*):?=/gu;
/** A preload hook on the command line: node's loader flags, or an assignment that installs one. */
export const commandLinePreload = (command, depth = 0, cwd = null) => {
  if (depth > 4) return true;
  const text = String(command ?? "");
  const wordsOf = (part) => shellWords(splitHeredocs(part).text);
  if (wordsOf(text).some((words) => segmentPreload(words.map((word) => word.text)) || setsProgramVar(words.map((word) => word.text)))) return true;
  if ([...text.matchAll(DEFAULT_ASSIGN)].some(([, name]) => programVar(name))) return true;
  if (cwd) {
    for (const words of wordsOf(text)) {
      const used = skipPrefixes(words.map((word) => word.text));
      const program = baseName(used[0]);
      if (program !== "source" && program !== ".") continue;
      const script = used.slice(1).find((word) => word && word !== "--" && !word.startsWith("-") && !/^\d*[<>]/u.test(word) && !word.includes("$"));
      if (!script) continue;
      const path = resolve(cwd, script);
      const body = readScript(path);
      if (body === null) {
        try {
          if (statSync(path).isFile()) return true;
        } catch {
          /* a missing file is not a hook */
        }
      } else if (commandLinePreload(body, depth + 1, dirname(path))) return true;
    }
  }
  for (const { feeder, body } of bodiesOf(text)) if (feeder === "shell" && commandLinePreload(body, depth + 1, cwd)) return true;
  return execBodies(text).some((body) => commandLinePreload(body, depth + 1, cwd));
};
// Follow-up 8f: a string literal in inline code that names a secret path (`open(".env")`, `readFileSync(HOME+"/.npmrc")`).
const codeNamesSecretFile = (code) => [...code.matchAll(/(["'`])((?:\\.|(?!\1)[^\\\n])*)\1/gu)].some(([, , literal]) => isSecretPath(literal));
// Follow-up 8f: an indirect expansion reads a variable named at run time (`${!v}`, zsh `${(P)v}`). `${!a[@]}` lists keys
// and `${!PRE*}` lists names; neither prints a value.
const INDIRECT = /\$\{!\w+(?:\}|[:#%/^,+=?-])|\$\{\([^)]*P[^)]*\)/u;
const SECRET_READERS = /^(?:cat|head|tail|less|more|bat|nl|tac|base64|xxd|od|hexdump|strings|grep|egrep|fgrep|rg|sed|awk|cut|sort|uniq|jq|yq|diff|cmp|open)$/u;
/**
 * Follow-up 8f: a reader handed a secret path by name (`cat ~/.git-credentials`, `head ~/.config/gh/hosts.yml`). The
 * path classifier covers fewer names, so the lifecycle asks this after it, and its own refusal keeps its wording.
 */
export const secretPathReader = (command) => shellWords(splitHeredocs(String(command ?? "")).text).some((words) => {
  const used = skipPrefixes(words.map((word) => word.text), LISTED_PREFIXES);
  const program = baseName(used[0]);
  if (!SECRET_READERS.test(program)) return false;
  // A filter or pattern program (jq, sed, awk, grep) takes its first operand as code, not as a file.
  const operands = used.slice(1).filter((word) => !word.startsWith("-") && !/^\d*[<>]/u.test(word));
  return (/^(?:jq|yq|sed|awk|grep|egrep|fgrep|rg)$/u.test(program) ? operands.slice(1) : operands).some(isSecretPath);
});
export const readsSecret = (command) => {
  const text = String(command ?? "");
  if (INDIRECT.test(text)) return true;
  for (const { feeder, body } of bodiesOf(text)) {
    if (feeder === "shell" ? readsSecret(body) : feeder === "code" && (codeReadsSecret(body) || codeNamesSecretFile(body))) return true;
  }
  const redirected = shellWords(splitHeredocs(text).text).some((words) => {
    const texts = words.map((word) => word.text);
    if (inputFromSecret(texts)) return true;
    const used = skipPrefixes(texts, LISTED_PREFIXES);
    const after = words.slice(words.length - used.length + 1);
    const program = baseName(used[0]);
    if (SECRET_PRINTERS.test(program) && after.some((word) => word.vars.some((name) => SECRET_NAME.test(name)))) return true;
    // awk and sed take files after their program; `docs/environment.md` there is a name, not a lookup.
    const code = /^(?:[gmn]?awk|g?sed)$/u.test(program) ? used.slice(1).filter((word) => !/^[\w./@+-]*\/[\w./@+-]+\.\w+$/u.test(word)) : used.slice(1);
    return (INTERPRETERS.test(program) || ARGUMENT_CODE.test(program)) && codeReadsSecret(code.join(" "));
  });
  return redirected || execBodies(text).some((body) => readsSecret(body) || readerNamesSecret(body));
};

// Follow-up 5: a link, copy or move that names a secret path (`ln -s .env x`, `cp ~/.ssh/id_rsa k`, `mv .env e`) would
// hand the secret to a later read under another name.
const COPIERS = /^(?:ln|cp|mv|install|rsync|ditto|link)$/u;
// Follow-up 7: a source that leads to a secret through a link counts too, so the real path is checked as well.
const realSecret = (word, cwd) => {
  if (!cwd) return false;
  try {
    return secretFile(realpathSync(resolve(cwd, word)));
  } catch {
    return false;
  }
};
export const copiesSecret = (command, cwd, depth = 0) => {
  if (depth > 4) return true;
  const text = String(command ?? "");
  const direct = shellWords(splitHeredocs(text).text).some((words) => {
    const used = skipPrefixes(words.map((word) => word.text), LISTED_PREFIXES);
    return COPIERS.test(baseName(used[0])) && used.slice(1).some((word) => !word.startsWith("-") && (secretFile(word) || realSecret(word, cwd)));
  });
  return direct || execBodies(text).some((body) => copiesSecret(body, cwd, depth + 1));
};

// Follow-up 6: text matching inside inline code cannot win (`os.system("git p"+"ush")`), so the rule is structural.
// Inline interpreter code (python -c, node -e/-p/--eval/--print, perl -e/-E, ruby -e, php -r, lua -e, osascript -e, and
// code fed to an interpreter by `-`, `<<<` or a here-doc) that calls a process spawner or a dynamic lookup does not
// run unasked, whatever words it holds.
const INLINE_FLAGS = [
  [/^python[\d.]*$/u, /^-[A-Za-z]*c$/u],
  [/^(?:node|nodejs|bun)$/u, /^(?:-e|-p|-pe|--eval|--print)$/u],
  [/^deno$/u, /^eval$/u],
  [/^perl$/u, /^-[A-Za-z]*[eE]$/u],
  [/^ruby$/u, /^-[A-Za-z]*e$/u],
  [/^php$/u, /^-r$/u],
  [/^lua\w*$/u, /^-e$/u],
  [/^osascript$/u, /^-e$/u],
];
const INLINE_PROGRAMS = /^(?:python[\d.]*|node|nodejs|bun|deno|perl|ruby|php|lua\w*|osascript)$/u;
const STARTS_PROGRAMS = /\b(?:system|popen|exec\w*|spawn\w*|fork\w*|subprocess|child_process|Popen|__import__|importlib|getattr|eval|IO\.popen|Open3|Deno\.(?:run|Command)|Bun\.spawn|shell_exec|passthru|proc_open|pcntl_\w+|do\s+shell\s+script)\b|\b(?:Function|vars|globals)\s*\(|%x\s*[({[<|!]|\brequire\s*\(\s*(?!["'][^"'`+]*["']\s*\))|\b(?:globalThis|global|process)\s*\[/u;
// Follow-up 8f: spawners in the other languages a run may write and start (Swift, Java, R, AppleScript's Terminal `do
// script`), and awk's command pipes (`print | "sh"`, `"cmd" | getline`).
const OTHER_SPAWNERS = /\bProcess\s*\(|\b(?:NSTask|ProcessBuilder|getRuntime|system2|do\s+script)\b/u;
const AWK_PIPES = /\|\s*"|"\s*\|\s*getline|\|&/u;
const startsPrograms = (code, program) => STARTS_PROGRAMS.test(code) || OTHER_SPAWNERS.test(code) || (/^(?:perl|ruby)$/u.test(program) && code.includes("`"))
  || (/^[gmn]?awk$/u.test(program) && AWK_PIPES.test(code));
/** Inline interpreter code that calls a process spawner or a dynamic lookup. */
// A file's text for the checks below, or null when it cannot be read (the caller then counts it as a hit).
const MAX_SCRIPT_BYTES = 1024 * 1024;
// Follow-up 8f: only a regular file is read. A FIFO, a socket or a device (`/dev/stdin`) would block the hook or hand it
// other text than the shell reads, so it counts as unreadable.
const readScript = (path) => {
  try {
    const stats = statSync(path);
    if (!stats.isFile() || stats.size > MAX_SCRIPT_BYTES) return null;
    return readFileSync(path, "utf8");
  } catch {
    return null;
  }
};
// Follow-up 7: what a segment feeds on its standard input. A literal from echo/printf, the files cat reads, or a
// `< file` redirect; null when the source cannot be known (a download, another program).
const stdinOf = (segments, index, cwd) => {
  const words = segments[index].map((word) => word.text);
  const redirect = words.findIndex((word) => word === "<" || (word.startsWith("<") && !word.startsWith("<<")));
  if (redirect >= 0) {
    const file = words[redirect] === "<" ? words[redirect + 1] : words[redirect].slice(1);
    if (!cwd) return undefined;
    return file ? readScript(resolve(cwd, file)) : null;
  }
  if (!segments[index].piped || index === 0) return undefined;
  const before = skipPrefixes(segments[index - 1].map((word) => word.text), LISTED_PREFIXES);
  const program = baseName(before[0]);
  if (program === "echo" || program === "printf") return before.slice(1).filter((word) => !/^-[neE]+$/u.test(word)).join(" ").replace(/\\n/gu, "\n");
  if (program === "cat") {
    if (!cwd) return undefined;
    const files = before.slice(1).filter((word) => !word.startsWith("-"));
    const texts = files.map((file) => readScript(resolve(cwd, file)));
    return files.length && texts.every((body) => body !== null) ? texts.join("\n") : null;
  }
  return null;
};
const SHELL_PROGRAMS = /^(?:ba|z|da|k)?sh$/u;
// A shell script or a literal fed to a shell: the command checks and the inline rule, line by line.
// Follow-up 8f: a shell script that prints a credential (`printenv`, `gh auth token`) is not run unread either.
const shellTextStarts = (body, cwd) => Boolean(deniedByText(body)) || inlineCodeStartsPrograms(body, cwd) || printsCredential(body);

export const inlineCodeStartsPrograms = (command, cwd = null, { unknownSource = true, depth = 0 } = {}) => {
  const text = String(command ?? "");
  const { text: outer, bodies } = splitHeredocs(text);
  for (const { feeder, body } of bodies) {
    if (feeder === "shell" ? inlineCodeStartsPrograms(body, cwd, { unknownSource, depth }) : feeder === "code" && startsPrograms(body, "")) return true;
  }
  for (const { feeder, body } of quotedCode(outer)) if (feeder === "shell" && inlineCodeStartsPrograms(body, cwd, { unknownSource, depth })) return true;
  const segments = shellWords(outer);
  return segments.some((words, index) => {
    const texts = words.map((word) => word.text);
    if (depth < 4 && execBodiesFrom(texts).some((body) => inlineCodeStartsPrograms(body, cwd, { unknownSource, depth: depth + 1 }))) return true;
    const used = skipPrefixes(texts, LISTED_PREFIXES);
    const program = baseName(used[0]);
    const args = used.slice(1);
    // Words that are not options and not a redirect or its target (`< t.py`, `>out`, `2>&1`).
    const operands = args.filter((word, at) => !word.startsWith("-") && !/^\d*[<>]/u.test(word) && !/^\d*[<>]+&?$/u.test(args[at - 1] ?? ""));
    // Code piped or redirected into a shell or an interpreter that names no code and no script of its own.
    if (SHELL_PROGRAMS.test(program) && operands.length === 0 && !args.some((word) => /^-[A-Za-z]*c$/u.test(word))) {
      const fed = stdinOf(segments, index, cwd);
      if (fed === null && unknownSource) return true;
      if (fed !== undefined && fed !== null && shellTextStarts(fed, cwd)) return true;
    }
    if (!INLINE_PROGRAMS.test(program)) return false;
    const flag = INLINE_FLAGS.find(([name]) => name.test(program))?.[1];
    const codes = [];
    args.forEach((word, at) => {
      if (flag?.test(word) && args[at + 1] !== undefined) codes.push(args[at + 1]);
      if (word === "<<<" && args[at + 1] !== undefined) codes.push(args[at + 1]);
      else if (word.startsWith("<<<") && word.length > 3) codes.push(word.slice(3));
    });
    if (codes.length === 0 && (operands.length === 0 || operands[0] === "-")) {
      const fed = stdinOf(segments, index, cwd);
      if (fed === null && unknownSource) return true;
      if (fed !== undefined && fed !== null) codes.push(fed);
    }
    return codes.some((code) => startsPrograms(code, program));
  });
};

// Follow-up 7: a script run by name (`python3 t.py`, `node x.mjs`, `sh t.sh`, `./t.sh`, `perl x.pl`, `ruby x.rb`) that
// this run wrote or changed (newer than `sinceMs`) is read and judged like inline code; a shell script meets the
// command checks too. A script that cannot be read counts as a hit. Scripts older than the run run freely.
// Follow-up 8: flags before the script (`python3 -u`, `python3 -X dev`, `bash -e`, `node --no-warnings`),
// `source` and `.`, and `make` when a makefile in the cwd was written during the run. The file is judged by its
// own text; a script or import it names is not read. Zero-touch is not a sandbox, and running tests runs code
// the run wrote.
const SCRIPT_PROGRAMS = /^(?:python[\d.]*|node|nodejs|bun|deno|tsx|ts-node|perl|ruby|php|lua\w*|(?:ba|z|da|k)?sh)$/u;
const RUNNER_KIND = (program) => {
  if (/^python[\d.]*$/u.test(program)) return "python";
  if (/^(?:node|nodejs|bun)$/u.test(program)) return "node";
  if (/^(?:deno|tsx|ts-node)$/u.test(program)) return "file";
  if (/^(?:ba|z|da|k)?sh$/u.test(program)) return "shell";
  if (/^(?:perl|ruby|php|lua\w*)$/u.test(program)) return "other";
  return null;
};
const CODE_FLAG = {
  python: /^-[A-Za-z]*c$/u,
  node: /^(?:-e|-p|-pe|--eval|--print)$/u,
  shell: /^-[A-Za-z]*c$/u,
  other: /^-(?:e|E|p|pe|r)$/u,
  file: /^$/u,
};
const VALUE_FLAG = {
  python: new Set(["-X", "-W", "-Q"]),
  node: new Set(["-r", "--require", "--import", "--loader", "--experimental-loader", "--cpu-prof-dir", "--heap-prof-dir", "--redirect-warnings", "--max-old-space-size", "--diagnostic-dir", "--test-reporter"]),
  shell: new Set(["-o", "-O", "--rcfile", "--init-file"]),
  other: new Set(["-I"]),
  file: new Set(),
};
// Follow-up 8c: a word the normalizer cannot resolve to one path is unresolved: an expansion, a glob,
// a backtick, a newline, or a leading `~`.
const unresolvedWord = (word) => Boolean(word) && (word.includes("$") || word.includes("`") || word.includes("\n") || word.startsWith("~") || /[*?[]/u.test(word));
const operandsOf = (program, args) => {
  const kind = RUNNER_KIND(program);
  const operands = [];
  const modules = [];
  if (!kind) return { operands, modules };
  const takes = VALUE_FLAG[kind];
  for (let at = 0; at < args.length; at += 1) {
    const word = args[at];
    if (word === "--") {
      operands.push(...args.slice(at + 1).filter((item) => item && !/^\d*[<>]/u.test(item)));
      break;
    }
    if (/^(?:\d+)?(?:<|>>?)$/u.test(word) || word === "<<<") {
      at += 1;
      continue;
    }
    if (/^\d*[<>]/u.test(word) || word.startsWith("<<<")) continue;
    if (word === "-") continue;
    if (kind === "python" && (word === "-m" || (word.startsWith("-m") && !word.startsWith("--") && word.length > 2))) {
      const mod = word === "-m" ? args[at + 1] : word.slice(2);
      if (word === "-m") at += 1;
      if (mod) modules.push(mod);
      continue;
    }
    if (word.startsWith("-")) {
      const name = word.split("=")[0];
      const attached = !word.startsWith("--") && !word.includes("=") && [...takes].some((flag) => flag.length === 2 && word.startsWith(flag) && word.length > 2);
      if (CODE_FLAG[kind].test(word) || ((takes.has(word) || takes.has(name)) && !word.includes("=") && !attached)) at += 1;
      continue;
    }
    operands.push(word);
  }
  return { operands, modules };
};
const MAKEFILES = ["GNUmakefile", "makefile", "Makefile"];
const makeArgv = (texts) => {
  const fromEnv = [];
  for (const word of texts) {
    if (!ASSIGN.test(word) || !/^(?:MAKEFLAGS|GNUMAKEFLAGS)$/u.test(preloadName(word))) continue;
    fromEnv.push(...word.slice(word.indexOf("=") + 1).trim().split(/\s+/u).filter(Boolean));
  }
  return [...fromEnv, ...skipPrefixes(texts, LISTED_PREFIXES).slice(1)];
};
const makefileNames = (args) => {
  const named = [];
  for (let at = 0; at < args.length; at += 1) {
    const word = args[at];
    if (word === "-f" || word === "--file" || word === "--makefile") {
      if (args[at + 1]) named.push(args[at + 1]);
      at += 1;
    } else if (word.startsWith("--file=") || word.startsWith("--makefile=")) named.push(word.split("=").slice(1).join("="));
    else if (word.startsWith("-f") && !word.startsWith("--") && word.length > 2) named.push(word.slice(2));
  }
  return named;
};
const writtenMakefile = (args, here, sinceMs) => {
  let dir = here;
  for (let at = 0; at < args.length; at += 1) {
    const word = args[at];
    if (word === "-C" || word === "--directory") {
      dir = resolve(here, args[at + 1] ?? ".");
      at += 1;
    } else if (word.startsWith("--directory=")) dir = resolve(here, word.slice("--directory=".length));
    else if (word.startsWith("-C") && !word.startsWith("--") && word.length > 2) dir = resolve(here, word.slice(2));
  }
  const named = makefileNames(args);
  return (named.length ? named : MAKEFILES).map((name) => resolve(dir, name)).some((path) => {
    let stats;
    try {
      stats = statSync(path);
    } catch {
      return false;
    }
    if (!stats.isFile() || !changedSinceRun(path, stats, sinceMs)) return false;
    const body = readScript(path);
    if (body === null) return true;
    return shellTextStarts(body, dirname(path));
  });
};
// 1.1.1 (backlog 9.190): a fresh checkout, such as a worktree the run made, gives tracked files a new time. A file
// whose exact bytes were already stored as a git object before the run started is the project's own text, not a
// script this run wrote. The check reads the object store directly and runs no git, so no config, filter, pathspec
// or committer date the run could shape takes part: only a loose object or pack index whose change time (which a
// process cannot set back on the project's own disk) is older than the run counts, and a loose object must hash to
// its own name. An object on another disk, such as a volume the run mounted, never counts.
const GIT_POINTER_BYTES = 4096;
const MAX_LOOSE_OBJECT_BYTES = 8 * 1024 * 1024;
const objectStore = (file) => {
  for (let at = dirname(file); ; at = dirname(at)) {
    const dotGit = join(at, ".git");
    const stats = lstatSync(dotGit, { throwIfNoEntry: false });
    if (stats) {
      let gitDir = dotGit;
      try {
        if (stats.isFile() && stats.size <= GIT_POINTER_BYTES) {
          const pointer = /^gitdir:[ \t]*(.+?)[ \t]*$/mu.exec(readFileSync(dotGit, "utf8"))?.[1];
          if (!pointer) return null;
          gitDir = resolve(at, pointer);
        } else if (!stats.isDirectory()) return null;
      } catch {
        return null;
      }
      let common = gitDir;
      try {
        common = resolve(gitDir, readFileSync(join(gitDir, "commondir"), "utf8").trim());
      } catch {
        /* a main checkout has no commondir */
      }
      let format = "sha1";
      try {
        if (/^[ \t]*objectformat[ \t]*=[ \t]*sha256[ \t]*$/imu.test(readFileSync(join(common, "config"), "utf8"))) format = "sha256";
      } catch {
        /* sha1 unless the repository says otherwise */
      }
      return { objects: join(common, "objects"), format };
    }
    if (dirname(at) === at) return null;
  }
};
const looseObjectBefore = ({ objects, format }, id, sinceMs) => {
  const path = join(objects, id.slice(0, 2), id.slice(2));
  const stats = lstatSync(path, { throwIfNoEntry: false });
  if (!stats?.isFile() || stats.dev !== guarded.device || stats.ctimeMs >= sinceMs || stats.size > MAX_LOOSE_OBJECT_BYTES) return false;
  try {
    return createHash(format).update(inflateSync(readFileSync(path))).digest("hex") === id;
  } catch {
    return false;
  }
};
// A version-2 pack index: magic, version, a 256-entry fan-out table, then the sorted object names.
const indexLists = (path, want) => {
  let fd;
  try {
    fd = openSync(path, "r");
    const head = Buffer.alloc(8 + 1024);
    if (readSync(fd, head, 0, head.length, 0) !== head.length || head.readUInt32BE(0) !== 0xff744f63 || head.readUInt32BE(4) !== 2) return false;
    let low = want[0] ? head.readUInt32BE(8 + (want[0] - 1) * 4) : 0;
    let high = head.readUInt32BE(8 + want[0] * 4);
    const name = Buffer.alloc(want.length);
    while (low < high) {
      const middle = (low + high) >>> 1;
      if (readSync(fd, name, 0, name.length, head.length + middle * name.length) !== name.length) return false;
      const order = Buffer.compare(name, want);
      if (order === 0) return true;
      if (order < 0) low = middle + 1;
      else high = middle;
    }
    return false;
  } catch {
    return false;
  } finally {
    if (fd !== undefined) closeSync(fd);
  }
};
const packedBefore = ({ objects }, id, sinceMs) => {
  let names;
  try {
    names = readdirSync(join(objects, "pack"));
  } catch {
    return false;
  }
  const want = Buffer.from(id, "hex");
  return names.some((name) => {
    if (!name.endsWith(".idx")) return false;
    const path = join(objects, "pack", name);
    const stats = lstatSync(path, { throwIfNoEntry: false });
    return stats?.isFile() === true && stats.dev === guarded.device && stats.ctimeMs < sinceMs && indexLists(path, want);
  });
};
const storedBeforeRun = (path, sinceMs) => {
  if (guarded.device === null) return false;
  let real;
  let bytes;
  try {
    real = realpathSync(path);
    if (statSync(real).size > MAX_SCRIPT_BYTES) return false;
    bytes = readFileSync(real);
  } catch {
    return false;
  }
  const store = objectStore(real);
  if (!store) return false;
  const id = createHash(store.format).update(`blob ${bytes.length}\0`).update(bytes).digest("hex");
  return looseObjectBefore(store, id, sinceMs) || packedBefore(store, id, sinceMs);
};
const changedSinceRun = (path, stats, sinceMs) => Math.max(stats.mtimeMs, stats.ctimeMs) >= sinceMs && !storedBeforeRun(path, sinceMs);
const pythonModule = (here, name) => {
  if (!name || unresolvedWord(name) || name.split(/[\\/]/u).includes("..")) return null;
  const rel = name.replace(/\./gu, "/");
  for (const candidate of [`${rel}.py`, join(rel, "__init__.py")]) {
    const path = resolve(here, candidate);
    try {
      if (statSync(path).isFile()) return path;
    } catch {
      /* the next candidate */
    }
  }
  return null;
};
const writtenHit = (path, runner, sinceMs, cwd = null, ran = null) => {
  let stats;
  try {
    stats = statSync(path);
  } catch {
    return false;
  }
  if (!stats.isFile() || !changedSinceRun(path, stats, sinceMs)) return false;
  const body = readScript(path);
  return body === null || judgeText(body, runner, path, { cwd, ran });
};
const runnerForExt = (path) => {
  if (/\.py$/iu.test(path)) return "python3";
  if (/\.(?:[cm]?js|mjs|ts|tsx)$/iu.test(path)) return "node";
  if (/\.rb$/iu.test(path)) return "ruby";
  if (/\.pl$/iu.test(path)) return "perl";
  if (/\.php$/iu.test(path)) return "php";
  if (/\.(?:sh|bash)$/iu.test(path)) return "sh";
  return "";
};
// Follow-up 8c: a code flag with its code attached (`-c<code>`, node `--eval=<code>`) is not resolved by
// the separate-word rules. It parks rather than being guessed at (N3).
const attachedCodeFlag = (program, args) => {
  const kind = RUNNER_KIND(program);
  const letters = kind === "python" || kind === "shell" ? "c" : kind === "node" ? "ep" : /^perl$/u.test(program) ? "eE" : /^ruby$/u.test(program) ? "e" : /^php$/u.test(program) ? "r" : /^lua/iu.test(program) ? "e" : program === "osascript" ? "e" : null;
  if (!letters) return false;
  const attached = new RegExp(`^-[A-Za-z]*[${letters}].+$`, "u");
  for (let at = 0; at < args.length; at += 1) {
    const word = args[at];
    if (word === "--") break;
    if (kind && CODE_FLAG[kind].test(word)) {
      at += 1;
      continue;
    }
    if (kind === "node" && /^--(?:eval|print)=/u.test(word)) return true;
    if (attached.test(word)) return true;
  }
  return false;
};
// Follow-up 8c: a runner flag the normalizer does not resolve, followed by a value word and an entry
// operand (or carrying a path-like `=` value), cannot be told apart from a flag that loads a file.
// It parks. A lone trailing operand (`node --check f`, `node --trace-warnings f`) stays a bool flag.
const unknownRunnerFlag = (program, args) => {
  const kind = RUNNER_KIND(program);
  if (!kind) return false;
  const takes = VALUE_FLAG[kind];
  const followingCount = (at) => args.slice(at + 1).filter((word) => !word.startsWith("-") && !/^\d*[<>]/u.test(word)).length;
  for (let at = 0; at < args.length; at += 1) {
    const word = args[at];
    if (word === "--") break;
    if (/^(?:\d+)?(?:<|>>?)$/u.test(word)) {
      at += 1;
      continue;
    }
    if (/^\d*[<>]/u.test(word) || word.startsWith("<<<")) continue;
    if (word === "-") continue;
    if (kind === "python" && word === "-m") break;
    if (kind === "python" && word.startsWith("-m") && !word.startsWith("--") && word.length > 2) break;
    if (CODE_FLAG[kind].test(word)) {
      at += 1;
      continue;
    }
    const name = word.split("=")[0];
    const attachedValue = !word.startsWith("--") && !word.includes("=") && [...takes].some((flag) => flag.length === 2 && word.startsWith(flag) && word.length > 2);
    if (takes.has(word) || takes.has(name) || attachedValue) {
      if (!word.includes("=") && !attachedValue) at += 1;
      continue;
    }
    // Past the entry operand (or a `-m` module) the words are the script's own arguments, not runner
    // flags. A leading `run` subcommand (deno/bun) is the one exception: flags may follow it.
    if (!word.startsWith("-")) {
      if (word === "run" && (kind === "file" || program === "bun")) continue;
      break;
    }
    if (word.startsWith("--no-") || word === "--test") continue;
    if (word.includes("=")) {
      // A trailing `--flag=path` is the script's own option (`--db=/tmp/x.db`); only a path value with
      // an entry operand still to come has the loader shape (`bun --preload=<loader> entry`).
      const value = word.slice(word.indexOf("=") + 1);
      if (value && (value.includes("/") || /\.[A-Za-z][\w]*$/u.test(value)) && followingCount(at) >= 1) return true;
      continue;
    }
    if (!word.startsWith("--")) {
      // A short cluster is a bool flag (`pytest -q f1 f2`, `-p no:cacheprovider`): it parks only when
      // its value is attached or separate `key=path` naming a file the flag loads (php `-d k=p`, N6).
      const pathLike = (value) => Boolean(value) && (value.includes("/") || /\.[A-Za-z][\w]*$/u.test(value));
      const valueOf = (item) => (item && item.includes("=") ? item.slice(item.indexOf("=") + 1) : null);
      if (word.length > 2) {
        const rest = word.slice(2);
        if ((rest.includes("=") || rest.includes("/")) && pathLike(valueOf(rest) ?? rest)) return true;
      } else if (args[at + 1]?.includes("=") && pathLike(valueOf(args[at + 1]))) return true;
      continue;
    }
    if (followingCount(at) >= 2) return true;
  }
  return false;
};

// Follow-up 8f: files the same command writes before it runs one (`echo … > a.sh && sh a.sh`, `cp x y && node y`,
// `curl -o f && sh f`, `cat > f <<EOF … EOF`). The file on disk at hook time is not what runs, so the run judges the
// text the command writes when it is written literally (echo, printf, a here-doc, a copy of a readable file) and
// parks the step when it is not. `unknown` marks writers whose targets cannot be named (an archive, a git checkout);
// with one, a script missing at hook time parks too.
const WRITE_ARCHIVERS = /^(?:tar|bsdtar|unzip|7z|gunzip|ditto|patch)$/u;
// Programs that run code or build output: what they write is not known (`python3 -c "open('a.sh','w')…" && sh a.sh`).
const CODE_WRITERS = /^(?:python[\d.]*|node|nodejs|bun|deno|tsx|ts-node|perl|ruby|php|lua\w*|(?:ba|z|da|k)?sh|g?make|gcc|cc|clang\+*|g\+\+|c\+\+|go|rustc|cargo|swiftc|swift|javac|tsc|esbuild|xargs|find)$/u;
const GIT_WRITERS = new Set(["clone", "checkout", "restore", "apply", "am", "stash", "pull", "merge", "cherry-pick", "switch", "worktree"]);
const urlName = (url) => baseName(String(url).replace(/[?#].*$/u, "").replace(/\/+$/u, ""));
const sameCommandWrites = (command, cwd) => {
  const writes = new Map();
  // `before` is the segment being judged: only writes in earlier segments count (set by the caller).
  // `opaque` marks those that may change a file which is there: an archive, a git checkout, inline code.
  const state = { writes, unknownAt: [], opaqueAt: [], before: Number.POSITIVE_INFINITY, get unknown() { return this.unknownAt.some((at) => at < this.before); } };
  for (const [path, write] of guarded.earlier?.writes ?? []) writes.set(path, write);
  state.unknownAt.push(...guarded.earlier?.unknownAt ?? []);
  state.opaqueAt.push(...guarded.earlier?.opaqueAt ?? []);
  if (!cwd) return state;
  const { text, bodies } = splitHeredocs(String(command ?? ""));
  let heredoc = 0;
  let segment = -1;
  const put = (target, content, from = null) => {
    if (!target || unresolvedWord(target)) {
      state.unknownAt.push(segment);
      return;
    }
    const path = resolve(cwd, target);
    if (!writes.has(path)) writes.set(path, { content, at: segment, from });
  };
  const existing = (target) => (target ? readScript(resolve(cwd, target)) : null);
  for (const words of shellWords(text)) {
    segment += 1;
    const texts = words.map((word) => word.text);
    const used = skipPrefixes(texts, LISTED_PREFIXES);
    const program = baseName(used[0]);
    const opens = texts.filter((word) => /^<<-?(?!<)/u.test(word)).length;
    const fedBody = opens ? bodies[heredoc]?.body ?? null : null;
    heredoc += opens;
    const plain = used.slice(1).filter((word, at, list) => !/^\d*[<>]/u.test(word) && !/^\d*(?:[<>]+|&>>?)$/u.test(list[at - 1] ?? "") && !/^<<-?/u.test(word));
    // zsh's echo decodes escapes by default and bash's does with -e: both readings are judged. printf with a `%`
    // directive builds text this reading cannot follow.
    const echoed = plain.filter((word) => !/^-[neE]+$/u.test(word)).join(" ");
    const literal = program === "echo" ? (echoed.includes("\\") ? `${echoed}\n${decodeAnsiC(echoed)}` : echoed)
      : program === "printf" ? (plain.join(" ").includes("%") ? null : decodeAnsiC(plain.join(" "))) : program === "cat" && plain.length === 0 ? fedBody : null;
    for (let at = 0; at < texts.length; at += 1) {
      const match = /^(?:\d*|&)(>>?|>\|)(.*)$/u.exec(texts[at]);
      if (!match || match[2].startsWith("&")) continue;
      const target = match[2] || texts[at + 1];
      if (/^\/dev\/(?:null|stdout|stderr|tty)$/u.test(target ?? "")) continue;
      const append = match[1] === ">>";
      const content = literal === null ? null : append ? `${existing(target) ?? ""}\n${literal}` : literal;
      put(target, content);
    }
    const operands = used.slice(1).filter((word) => !word.startsWith("-") && !/^\d*[<>]/u.test(word));
    if (program === "tee") operands.forEach((target) => put(target, null));
    if (/^(?:cp|mv|ln|install|rsync|link)$/u.test(program) && operands.length >= 2) {
      const target = operands.at(-1);
      let isDir = target.endsWith("/");
      try {
        isDir ||= statSync(resolve(cwd, target)).isDirectory();
      } catch {
        /* a new file name */
      }
      const symbolic = program === "ln" && used.some((word) => /^(?:-[A-Za-z]*s[A-Za-z]*|--symbolic)$/u.test(word));
      for (const source of operands.slice(0, -1)) {
        const path = isDir ? join(target, baseName(source)) : target;
        // A symbolic link is read from the folder it lies in. A folder that is copied, moved or linked brings its files along.
        const from = resolve(cwd, symbolic ? dirname(path) : ".", source);
        put(path, existing(source), isFolder(from) ? from : null);
      }
    }
    if (program === "curl" || program === "wget") {
      const args = used.slice(1);
      let named = false;
      args.forEach((word, at) => {
        const out = program === "curl" ? (word === "-o" || word === "--output" ? args[at + 1] : /^-o./u.test(word) ? word.slice(2) : word.startsWith("--output=") ? word.slice(9) : null)
          : word === "-O" || word === "--output-document" ? args[at + 1] : /^-O./u.test(word) ? word.slice(2) : word.startsWith("--output-document=") ? word.slice(18) : null;
        if (out) {
          named = true;
          put(out, null);
        }
      });
      const remoteName = program === "curl" ? args.some((word) => /^-[A-Za-z]*O|^--remote-name/u.test(word)) : !named;
      if (remoteName) args.filter((word) => word.includes("://")).forEach((url) => put(urlName(url), null));
    }
    if (program === "dd") used.filter((word) => word.startsWith("of=")).forEach((word) => put(word.slice(3), null));
    if ((program === "sed" || program === "perl") && used.slice(1).some((word) => /^-[A-Za-z]*i/u.test(word) || word.startsWith("--in-place"))) operands.forEach((target) => put(target, null));
    if (WRITE_ARCHIVERS.test(program) || CODE_WRITERS.test(program) || MANAGERS.has(program) || (program === "git" && GIT_WRITERS.has(gitSub(used).sub))) state.unknownAt.push(segment);
    if (WRITE_ARCHIVERS.test(program) || program === "git" || (INLINE_PROGRAMS.test(program) && (opens || used.includes("-") || used.some((word) => /^-[A-Za-z]*[cepr]$|^--(?:eval|print)$/u.test(word))))) state.opaqueAt.push(segment);
  }
  return state;
};
// What a same-command write leaves at `path`: { content } (null when unknown), or null when the command does not write it.
const writtenNow = (writes, path) => {
  if (!writes || !path) return null;
  const earlier = [...writes.writes].filter(([, { at }]) => at < writes.before);
  const exact = earlier.find(([target]) => target === path);
  if (exact) return { content: exact[1].content };
  const folder = earlier.findLast(([target, { from }]) => from && path.startsWith(`${target}${sep}`));
  if (folder) return { content: readScript(join(folder[1].from, path.slice(folder[0].length))) };
  // A write named by another path to the same file name (after a `cd`) cannot be matched safely.
  return earlier.some(([target]) => basename(target) === basename(path)) ? { content: null } : null;
};
// Dogfooding 2026-12-24: most checks and test helpers a run writes start programs (`git status`, ffmpeg, its own CLI).
// When the caller collects them (zero-touch), each program a script starts is noted here and judged as a typed command
// instead; a script whose starts cannot all be read is a hit, as it is for every other caller.
const loadsCode = (name, value) => name === "PATH" || (!/^env$/iu.test(name) && assignmentPreload(`${name}=${value}`));
const judgeText = (body, runner, file, { cwd = null, ran = null } = {}) => {
  const program = runner || /^#!.*\b(python[\d.]*|node|perl|ruby|php)\b/u.exec(body)?.[1];
  if (!program || SHELL_PROGRAMS.test(program)) return shellTextStarts(body, dirname(file));
  if (!startsPrograms(body, program)) return false;
  const found = guarded.starts && startedCommands(body, program, { file, cwd, loads: loadsCode, secret: secretFile });
  if (!found) return true;
  guarded.starts.push(...found.map((command) => ({ command, cwd, writes: ran && earlierWrites(ran) })));
  return false;
};
// The writes of the segments before the one at hand, for a program its script starts.
const earlierWrites = ({ writes, unknownAt, opaqueAt, before }) => ({
  writes: new Map([...writes].filter(([, { at }]) => at < before).map(([path, { content }]) => [path, { content, at: -1 }])),
  unknownAt: unknownAt.some((at) => at < before) ? [-1] : [], opaqueAt: opaqueAt.some((at) => at < before) ? [-1] : [],
});
// `here` is { path, stack }: path is null when a `cd` left the directory unknown (follow-up 8c, R1).
// Follow-up 8f: `writes` are the same command's own writes; a FIFO, socket or device operand is not a file to judge.
// A missing file parks only as the entry (`argv` words after a module or a script are not files it runs).
const considerWord = (word, runner, here, sinceMs, writes = null, entry = true) => {
  if (!word) return null;
  if (word === "{}") return "hit";
  if (unresolvedWord(word)) return "unresolved";
  const path = isAbsolute(word) ? resolve(word) : here.path ? resolve(here.path, word) : null;
  if (!path) return "unresolved";
  const now = writtenNow(writes, path);
  // A file written and run in one command is judged strictly: nobody saw it before it ran.
  if (now) return now.content === null ? "unresolved" : strictly(() => judgeText(now.content, runner, path)) ? "hit" : null;
  // A program a script starts, after an archive or inline code of the same command may have changed its file.
  if (writes?.opaqueAt.includes(-1)) return "unresolved";
  let stats = null;
  try {
    stats = statSync(path);
  } catch {
    // A program a script starts is judged before the script runs: a file that is not there yet cannot be read.
    if (entry && (writes?.unknown || guarded.started)) return "unresolved";
  }
  if (stats && !stats.isFile() && !stats.isDirectory()) return "unresolved";
  return writtenHit(path, runner, sinceMs, here.path, writes) ? "hit" : null;
};
const makeDirValues = (args) => {
  const dirs = [];
  for (let at = 0; at < args.length; at += 1) {
    const word = args[at];
    if (word === "-C" || word === "--directory") {
      if (args[at + 1]) dirs.push(args[at + 1]);
      at += 1;
    } else if (word.startsWith("--directory=")) dirs.push(word.slice("--directory=".length));
    else if (word.startsWith("-C") && !word.startsWith("--") && word.length > 2) dirs.push(word.slice(2));
  }
  return dirs;
};
// Follow-up 8c: walk the prefix chain once and report a wrapper or env flag the normalizer cannot
// resolve, without growing the flag lists. An unknown `-` word after a wrapper, an unknown env flag,
// or an env split string built from an expansion parks.
const prefixUnresolved = (texts) => {
  let at = 0;
  let unknown = false;
  while (at < texts.length) {
    const word = texts[at];
    const base = baseName(word);
    if (ASSIGN.test(word)) {
      at += 1;
      continue;
    }
    if (base === "env") {
      at += 1;
      while (at < texts.length) {
        const item = texts[at];
        if (ENV_ASSIGN.test(item)) {
          at += 1;
          continue;
        }
        if (!item.startsWith("-")) break;
        if (item === "--") {
          at += 1;
          break;
        }
        const name = item.split("=")[0];
        // Follow-up 8e: the split string may be the next word, attached (`-S<value>`) or after `=`; an expansion in it parks.
        const splitValue = item === "-S" || item === "--split-string" ? texts[at + 1] : name === "--split-string" ? item.slice(item.indexOf("=") + 1) : /^-[A-Za-z]*S(.+)$/u.exec(item)?.[1];
        if (unresolvedWord(splitValue)) unknown = true;
        if (ENV_VALUE_FLAGS.has(item) || ENV_VALUE_FLAGS.has(name)) {
          at += item.includes("=") ? 1 : 2;
          continue;
        }
        if (!item.startsWith("--") && /^-[A-Za-z0-9]+$/u.test(item)) {
          at += 1;
          continue;
        }
        unknown = true;
        at += 1;
      }
      continue;
    }
    if (WRAPPER_SPEC[base]) {
      const consumed = consumeWrapperEx(texts, at, WRAPPER_SPEC[base]);
      if (consumed.unknown) unknown = true;
      at = consumed.index;
      continue;
    }
    if (base === "nohup" || base === "busybox") {
      at += 1;
      if (texts[at]?.startsWith("-") && texts[at] !== "--") unknown = true;
      continue;
    }
    if (KEYWORDS.has(word) && word !== "time") {
      at += 1;
      continue;
    }
    break;
  }
  return unknown;
};
const xargsFile = (texts) => {
  const at = texts.findIndex((word) => baseName(word) === "xargs");
  if (at < 0) return null;
  for (let index = at + 1; index < texts.length; index += 1) {
    const word = texts[index];
    if (word === "-a" || word === "--arg-file") return texts[index + 1] ?? null;
    if (word.startsWith("--arg-file=")) return word.slice("--arg-file=".length);
    if (word.startsWith("-a") && !word.startsWith("--") && word.length > 2) return word.slice(2);
    if (!word.startsWith("-")) break;
  }
  return null;
};
// A glob qualifier: `(` right after a word character or glob, not `$(`, `<(`, `>(`, `=(` or a function's `()`, holding
// an `e` flag with its delimiter or a `+` command.
const zshRunsCode = (text) => {
  let quote = null;
  for (let at = 0; at < text.length; at += 1) {
    const ch = text[at];
    if (quote) {
      if (ch === quote) quote = null;
      else if (ch === "\\" && quote === "\"") at += 1;
      continue;
    }
    if (ch === "\\") {
      at += 1;
      continue;
    }
    if (ch === "'" || ch === "\"") {
      quote = ch;
      continue;
    }
    if (ch !== "(" || at === 0 || /[\s$<>=(|&;`]/u.test(text[at - 1])) continue;
    let depth = 1;
    let inner = "";
    let innerQuote = null;
    for (let end = at + 1; end < text.length && depth > 0; end += 1) {
      const next = text[end];
      if (innerQuote) {
        if (next === innerQuote) innerQuote = null;
      } else if (next === "'" || next === "\"") innerQuote = next;
      else if (next === "(") depth += 1;
      else if (next === ")") depth -= 1;
      if (depth > 0) inner += next;
    }
    if (/^[^'"]*?(?:e[^\w\s]|\+)/u.test(inner)) return true;
  }
  return false;
};
const SUBSTITUTED_SCRIPT = /(?:^|[\s;&|(])(?:source|\.|(?:\S*\/)?(?:ba|z|da|k)?sh|python[\d.]*|node|nodejs|bun|deno|perl|ruby|php)\s+(?:-\S+\s+)*(?:<\s*)?<\(/u;
const NPM_BUILTINS = new Set(["install", "i", "ci", "add", "remove", "rm", "uninstall", "update", "up", "outdated", "ls", "list", "why", "audit", "init",
  "create", "exec", "dlx", "pkg", "config", "set", "get", "view", "info", "help", "version", "publish", "pack", "link", "unlink", "cache", "login",
  "logout", "whoami", "store", "prune", "dedupe", "rebuild", "import", "patch", "env", "bin", "root", "prefix", "doctor", "explain", "fund", "search",
  "owner", "access", "token", "team", "org", "profile", "star", "unstar", "deprecate", "dist-tag", "edit", "explore", "shrinkwrap", "query", "sbom",
  "install-test", "it", "pm", "upgrade", "workspaces", "workspace", "plugin", "constraints", "node", "set-script", "completion", "hash-string"]);
// The scripts a package manager call runs: `run <name>`, `test`, `start`, `stop`, `restart`, and pnpm/yarn `<name>`.
// bun's own `test` and `x` are not scripts; `bun run <file>` runs a file when no script has that name.
const scriptNames = (program, args) => {
  const plain = args.filter((word, at) => !word.startsWith("-") && !(MANAGER_VALUE_FLAGS.has(args[at - 1]) && !args[at - 1].includes("=")));
  const [sub, name] = plain;
  if (!sub) return program === "yarn" ? ["install"] : [];
  if (["run", "run-script", "rum", "urn"].includes(sub)) return name ? [name] : [];
  if (["test", "t", "tst"].includes(sub)) return program === "bun" ? [] : ["test"];
  if (["start", "stop", "restart"].includes(sub)) return [sub];
  if (["install", "i", "ci", "add"].includes(sub)) return ["preinstall", "install", "postinstall", "prepare"];
  if (sub === "pack") return ["prepack", "prepare", "postpack"];
  if ((program === "pnpm" || program === "yarn") && !NPM_BUILTINS.has(sub)) return [sub];
  return [];
};
const writtenSince = (path, sinceMs, writes) => {
  if (writtenNow(writes, path)) return true;
  try {
    const stats = statSync(path);
    return Math.max(stats.mtimeMs, stats.ctimeMs) >= sinceMs;
  } catch {
    return false;
  }
};
const repoConfigWritten = (dir, sinceMs, writes) => ["config", "HEAD", "commondir"].some((name) => writtenSince(join(dir, name), sinceMs, writes));
// The repository git finds from `start`: the first folder up to the filesystem root holding `.git` or a bare layout.
const foreignRepoWritten = (start, projectRoot, sinceMs, writes) => {
  for (let dir = resolve(start); ; dir = dirname(dir)) {
    if (existsSync(join(dir, ".git"))) return false;
    if (existsSync(join(dir, "HEAD")) && existsSync(join(dir, "config")) && existsSync(join(dir, "objects"))) return repoConfigWritten(dir, sinceMs, writes);
    if (projectRoot && dir === resolve(projectRoot)) return false;
    if (dirname(dir) === dir) return false;
  }
};
const MANAGER_CONFIGS = [".npmrc", ".yarnrc", ".yarnrc.yml", ".pnpmfile.cjs", "bunfig.toml"];
const managerConfigWritten = (dir, sinceMs, writes) => {
  if (!dir) return false;
  return MANAGER_CONFIGS.map((name) => join(dir, name)).some((path) => {
    if (writtenNow(writes, path)) return true;
    try {
      const stats = statSync(path);
      return changedSinceRun(path, stats, sinceMs);
    } catch {
      return false;
    }
  });
};
const packageScriptVerdict = (program, args, dir, sinceMs, writes, depth) => {
  const names = scriptNames(program, args);
  if (names.length === 0) return null;
  const flagDir = args.reduce((found, word, at) => (["--prefix", "-C", "--cwd", "--dir"].includes(word) ? args[at + 1] : /^--(?:prefix|cwd|dir)=/u.test(word) ? word.slice(word.indexOf("=") + 1) : found), null);
  if (flagDir !== null && unresolvedWord(flagDir)) return "unresolved";
  const base = flagDir ? (isAbsolute(flagDir) ? flagDir : dir ? resolve(dir, flagDir) : null) : dir;
  if (!base) return "unresolved";
  const path = join(base, "package.json");
  const now = writtenNow(writes, path);
  let body;
  if (now) body = now.content;
  else {
    let stats;
    try {
      stats = statSync(path);
    } catch {
      return null;
    }
    if (!changedSinceRun(path, stats, sinceMs)) return null;
    body = readScript(path);
  }
  if (body === null) return "unresolved";
  let scripts;
  try {
    scripts = JSON.parse(body)?.scripts ?? {};
  } catch {
    return "unresolved";
  }
  const run = names.flatMap((name) => [`pre${name}`, name, `post${name}`]).map((name) => scripts[name]).filter((item) => typeof item === "string");
  for (const line of run) {
    if (shellTextStarts(line, base)) return "hit";
    const inner = depth < 4 ? scriptVerdict(line, base, sinceMs, depth + 1) : "hit";
    if (inner) return inner;
  }
  return null;
};
const otherRunnerFiles = (program, args) => {
  const operands = args.filter((word) => !word.startsWith("-") && !/^\d*[<>]/u.test(word));
  if (/^[gmn]?awk$/u.test(program)) {
    return args.flatMap((word, at) => (word === "-f" || word === "--file" ? [args[at + 1]] : /^-f./u.test(word) ? [word.slice(2)] : word.startsWith("--file=") ? [word.slice(7)] : [])).filter(Boolean);
  }
  if (program === "osascript") return args.some((word) => word === "-e") ? [] : operands.slice(0, 1);
  if (program === "Rscript") return args.some((word) => word === "-e") ? [] : operands.slice(0, 1);
  if (program === "R") return args.flatMap((word, at) => (word === "-f" ? [args[at + 1]] : word.startsWith("--file=") ? [word.slice(7)] : [])).filter(Boolean);
  if (program === "go") return operands[0] === "run" ? operands.slice(1).filter((word) => word.endsWith(".go")) : [];
  if (program === "swift" || program === "java") return operands.filter((word) => /\.(?:swift|java)$/u.test(word)).slice(0, 1);
  return [];
};
const TERMINAL_APP = /^(?:Terminal|iTerm2?|Warp|kitty|Alacritty|WezTerm|Ghostty|Hyper|com\.apple\.Terminal|com\.googlecode\.iterm2)(?:\.app)?$/iu;
const opensTerminal = (args) => args.some((word, at) => ((args[at - 1] === "-a" || args[at - 1] === "-b") && TERMINAL_APP.test(baseName(word))) || (!word.startsWith("-") && /\.(?:command|tool|sh|bash|zsh|terminal|workflow|scpt|applescript)$/iu.test(word)));
const scriptVerdict = (command, cwd, sinceMs, depth = 0) => {
  if (depth > 4) return "hit";
  const text = String(command ?? "");
  const { text: outer, bodies } = splitHeredocs(text);
  for (const { feeder, body } of bodies) {
    if (feeder !== "shell") continue;
    const inner = scriptVerdict(body, cwd, sinceMs, depth + 1);
    if (inner) return inner;
  }
  for (const { feeder, body } of quotedCode(outer)) {
    if (feeder !== "shell") continue;
    const inner = scriptVerdict(body, cwd, sinceMs, depth + 1);
    if (inner) return inner;
  }
  // A substitution runs what it holds: `x=$(bin/ship)`.
  for (const [, body, ticked] of depth < 4 ? outer.matchAll(/\$\((?!\()([^()]*)\)|`([^`]*)`/gu) : []) {
    if (scriptVerdict(body ?? ticked, cwd, sinceMs, depth + 1) === "hit") return "hit";
  }
  const here = { path: cwd ?? null, stack: [] };
  const writes = sameCommandWrites(text, cwd);
  // Follow-up 8f: zsh runs code from a glob qualifier (`*(e:'…':)`, `*(+fn)`) and from the `(e)` expansion flag; bash
  // from `${x@P}`. A script or source fed by `<(...)` is another program's output. None of these can be read here.
  let unresolved = zshRunsCode(outer) || /\$\{\([^)]*e[^)]*\)|@P\}|\$\{?~|glob_?subst/iu.test(outer) || SUBSTITUTED_SCRIPT.test(outer);
  const note = (verdict) => {
    if (verdict === "hit") return "hit";
    if (verdict === "unresolved") unresolved = true;
    return null;
  };
  let segmentAt = -1;
  for (const words of shellWords(outer)) {
    segmentAt += 1;
    writes.before = segmentAt;
    const texts = words.map((word) => word.text);
    const used = skipPrefixes(texts, LISTED_PREFIXES);
    if (prefixUnresolved(texts)) unresolved = true;
    // Follow-up 8c (N4): an unquoted substitution feeding eval, or standing as the program, is unresolved.
    const usedWords = words.slice(words.length - used.length);
    if (usedWords[0]?.bare && (usedWords[0].text.includes("$(") || usedWords[0].text.includes("`"))) unresolved = true;
    if (used[0] === "cd") {
      let dirAt = 1;
      while (["-L", "-P", "-e"].includes(used[dirAt])) dirAt += 1;
      if (used[dirAt] === "--") dirAt += 1;
      const dir = used[dirAt];
      // An unknown directory alone parks nothing; a later segment that needs the directory (a relative
      // script, source, makefile or module) finds path null and parks there. Other rules (the charter)
      // still judge a plain `cd $X && git commit` first (follow-up 8c, R1).
      if (!dir) {
        here.path = null;
        here.stack = [];
      } else if (dir === "-") {
        // `cd -` swaps with the previous directory; with no known previous directory it is unknown (R1).
        if (here.path && here.stack.length) {
          const previous = here.stack.pop();
          here.stack.push(here.path);
          here.path = previous;
        } else {
          here.path = null;
          here.stack = [];
        }
      } else if (unresolvedWord(dir)) {
        here.path = null;
        here.stack = [];
      } else if (isAbsolute(dir)) {
        if (here.path) here.stack.push(here.path);
        here.path = resolve(dir);
      } else if (here.path) {
        here.stack.push(here.path);
        here.path = resolve(here.path, dir);
      }
      continue;
    }
    const bodiesOfExec = execBodiesFrom(texts);
    if (depth >= 4 && bodiesOfExec.length) return "hit";
    for (const body of depth < 4 ? bodiesOfExec : []) {
      const found = note(scriptVerdict(body, here.path, sinceMs, depth + 1));
      if (found) return found;
    }
    const argFile = xargsFile(texts);
    if (argFile && note(considerWord(argFile, runnerForExt(argFile), here, sinceMs, writes))) return "hit";
    const program = baseName(used[0]);
    if (program === "eval") {
      const argWords = words.slice(words.length - used.length + 1);
      if (argWords.some((word) => word.bare && (word.text.includes("$(") || word.text.includes("`")))) unresolved = true;
      continue;
    }
    if (program === "make" || program === "gmake") {
      const args = makeArgv(texts);
      const dirs = makeDirValues(args);
      if (makefileNames(args).some(unresolvedWord) || dirs.some(unresolvedWord)) unresolved = true;
      else if (!here.path && !dirs.some((dir) => isAbsolute(dir))) unresolved = true;
      else if (writtenMakefile(args, here.path ?? "/", sinceMs)) return "hit";
      continue;
    }
    // Follow-up 8f: a package script this run wrote (or this command writes) is shell text; judge the scripts the
    // call runs, with their pre and post hooks. An unreadable or unparsable package.json parks.
    // Follow-up 8f: git reads aliases, `core.fsmonitor`, `core.sshCommand` and the rest from the repository it finds.
    // A bare layout (`config` + `HEAD`) or a `--git-dir` folder whose config this run wrote is not the project's own.
    if (program === "git") {
      // Only git's own options before the subcommand (`git rev-parse --git-dir` is a query, not a folder).
      const sub = gitSub(used).sub;
      const gitArgs = used.slice(1, sub ? used.indexOf(sub, 1) : used.length);
      const valueOf = (flag) => gitArgs.reduce((found, word, at) => (word === flag ? gitArgs[at + 1] ?? null : word.startsWith(`${flag}=`) ? word.slice(flag.length + 1) : found), null);
      const gitDir = valueOf("--git-dir");
      const dashC = valueOf("-C");
      // A folder named by an unknown expansion cannot be looked at; `$HOME` and the other safe keys are not run-written.
      const unknownDir = (value) => value !== null && (/\$\(|`|[*?[]/u.test(value) || [...value.matchAll(/\$\{?([A-Za-z_]\w*)/gu)].some(([, name]) => !SAFE_ENV_KEYS.has(name)));
      if (unknownDir(gitDir) || unknownDir(dashC)) unresolved = true;
      else if (![gitDir, dashC].some((value) => value !== null && unresolvedWord(value))) {
        const base = dashC ? (isAbsolute(dashC) ? dashC : here.path ? resolve(here.path, dashC) : null) : here.path;
        if (gitDir !== null) {
          const dir = isAbsolute(gitDir) ? gitDir : base ? resolve(base, gitDir) : null;
          if (!dir || repoConfigWritten(dir, sinceMs, writes)) unresolved = true;
        } else if (base && foreignRepoWritten(base, cwd, sinceMs, writes)) unresolved = true;
      }
    }
    // Follow-up 8f: a package manager reads its config from the project (`.npmrc` script-shell, `.yarnrc.yml` yarnPath,
    // `.pnpmfile.cjs` hooks, `bunfig.toml` preload). One this run wrote, or this command writes, is not read here: park.
    if (texts.some((word) => MANAGERS.has(baseName(word)) || /^(?:npx|bunx|pnpx)$/u.test(baseName(word))) && managerConfigWritten(here.path, sinceMs, writes)) unresolved = true;
    if (MANAGERS.has(program)) {
      const verdict = packageScriptVerdict(program, used.slice(1), here.path, sinceMs, writes, depth);
      if (verdict === "hit") return "hit";
      if (verdict === "unresolved") unresolved = true;
      // bun is a runner too (`bun notes/x.ts`, `bun --preload ...`): it goes on to the script checks.
      if (program !== "bun") continue;
    }
    if (program === "find") {
      // Follow-up 8c (N9): only an unresolved word inside the exec action, or an exec action whose
      // flag itself is unresolved, parks. A `$` in a `-name` pattern is data.
      const execAt = texts.findIndex((word) => EXEC_FLAGS.has(word));
      const action = execAt >= 0 ? texts.slice(execAt + 1) : [];
      const hasTerminator = texts.some((word) => word === ";" || word === "+");
      if (action.some((word) => unresolvedWord(word)) || (execAt < 0 && hasTerminator && texts.some((word) => unresolvedWord(word)))) unresolved = true;
      continue;
    }
    if (program === "source" || program === ".") {
      const script = used.slice(1).find((word) => word !== "--" && !word.startsWith("-") && !/^\d*[<>]/u.test(word));
      if (note(considerWord(script, "sh", here, sinceMs, writes))) return "hit";
      continue;
    }
    // Follow-up 8f: runners outside the script set read a file this run may have written: awk `-f`, osascript, Rscript,
    // `R -f`, `go run`, swift, java's single-file launch. Their file is judged by its text, like a script.
    const otherFile = otherRunnerFiles(program, used.slice(1));
    for (const file of otherFile) if (note(considerWord(file, program === "R" || program === "Rscript" ? "R" : program, here, sinceMs, writes))) return "hit";
    // Follow-up 8f: macOS `open` starts a script in a terminal app (`open -a Terminal x.sh`, a `.command` file).
    if (program === "open" && opensTerminal(used.slice(1))) unresolved = true;
    if (INLINE_PROGRAMS.test(program) && attachedCodeFlag(program, used.slice(1))) unresolved = true;
    if (SCRIPT_PROGRAMS.test(program)) {
      const args = used.slice(1);
      if (unknownRunnerFlag(program, args)) unresolved = true;
      // A `key=path` flag value names a file the flag loads (php `-d auto_prepend_file=...`, N6); judge it.
      for (const [at, word] of args.entries()) {
        // The word after a code flag is code (`python3 -c "p='a.md'"`), which the inline-code rule reads.
        if (!word.includes("=") || ASSIGN.test(word) || (at > 0 && CODE_FLAG[RUNNER_KIND(program)]?.test(args[at - 1]))) continue;
        const value = word.slice(word.indexOf("=") + 1);
        if (value && (value.includes("/") || /\.[A-Za-z][\w]*$/u.test(value)) && note(considerWord(value, runnerForExt(value) || program, here, sinceMs, writes))) return "hit";
      }
      const { operands, modules } = operandsOf(program, args);
      // Follow-up 8c (B6 residual): PYTHONPATH puts more directories on the module search. Resolve each
      // entry and judge the module actually found there; an entry that cannot resolve parks, and a
      // module found nowhere on the search path is external (unittest and the installed packages).
      const pythonPath = texts.filter((word) => /^PYTHONPATH\+?=/u.test(word)).flatMap((word) => word.slice(word.indexOf("=") + 1).split(":"));
      for (const mod of modules) {
        if (unresolvedWord(mod) || !here.path) {
          unresolved = true;
          continue;
        }
        const path = pythonModule(here.path, mod);
        if (path) {
          if (writtenHit(path, "python3", sinceMs, here.path, writes)) return "hit";
          continue;
        }
        for (const entry of pythonPath) {
          if (unresolvedWord(entry)) {
            unresolved = true;
            break;
          }
          const dir = entry === "" ? here.path : isAbsolute(entry) ? entry : resolve(here.path, entry);
          const found = pythonModule(dir, mod);
          if (!found) continue;
          if (writtenHit(found, "python3", sinceMs, here.path, writes)) return "hit";
          break;
        }
      }
      // Operands after a code flag are that code's argv, and operands after a real entry file are the
      // script's own arguments: neither runs as a script. Test-runner and `-m` operands are entries.
      const kind = RUNNER_KIND(program);
      const hasCodeFlag = kind ? args.some((word) => CODE_FLAG[kind].test(word)) : false;
      const allEntries = modules.length > 0 || args.includes("--test");
      // Follow-up 8e: node's `--check` / `-c` only parses the entry file and never runs it, so the file is not judged.
      // Hooks that load code (`-r`, `--import`) still meet the preload rule on their own.
      const firstOperand = operands.length ? args.indexOf(operands[0]) : args.length;
      const parseOnly = /^(?:node|nodejs)$/u.test(program) && args.slice(0, firstOperand).some((word) => word === "--check" || word === "-c");
      // `node --test x.test.mjs` runs what `npm test` runs, which no rule stops, so a test file is not judged.
      const testFile = (word) => (args.includes("--test") ? /^(?:node|nodejs)$/u.test(program) && /[.-](?:test|spec)\.[cm]?[jt]s$/u.test(word)
        : (/^py\.?test$/u.test(program) || modules.includes("pytest")) && /^(?:test_\w+|\w+_test)\.py$/u.test(baseName(word)));
      const syntaxOnly = kind === "shell" && args[0] === "-n" && !args.slice(1).some((word) => /^[-+]/u.test(word));
      if (!hasCodeFlag && !parseOnly && !syntaxOnly) {
        for (const [index, word] of operands.entries()) {
          if (!unresolvedWord(word) && testFile(word) && insideProject(word, here.path)) continue;
          if (note(considerWord(word, program, here, sinceMs, writes, index === 0 && !allEntries))) return "hit";
          if (allEntries || unresolvedWord(word) || word === "{}") continue;
          const path = isAbsolute(word) ? resolve(word) : here.path ? resolve(here.path, word) : null;
          if (path && existsSync(path)) break;
        }
      }
      continue;
    }
    if (used[0]?.includes("/") && note(considerWord(used[0], "", here, sinceMs, writes))) return "hit";
  }
  // The steps above were read as if every `cd` lasts. One in a subshell, a pipe or a chain that failed does not
  // (`(cd src); own/ship`), so each step is read again in every other folder it may run in.
  for (const { step, others } of cwd && depth < 4 ? stepsElsewhere(text, cwd, homedir()) : []) {
    if (others.some((folder) => scriptVerdict(step, folder, sinceMs, depth + 1) === "hit")) return "hit";
  }
  return unresolved ? "unresolved" : null;
};
// What the guarded call at hand is judged for: the project folder, the disk it lives on (null outside a call: then
// `storedBeforeRun` counts nothing as stored), the list its scripts' started programs go to (null: a script that starts
// one is a hit), and what the command that started this one wrote before.
let guarded = { root: null, device: null, starts: null, earlier: null, started: false };
const withProject = (root, read, { starts = null, earlier = null, started = false } = {}) => {
  const saved = guarded;
  let device = null;
  try {
    device = root ? statSync(root).dev : null;
  } catch {
    /* no project folder: nothing counts as stored */
  }
  guarded = { root, device, starts, earlier, started };
  try {
    return read();
  } finally {
    guarded = saved;
  }
};
const strictly = (read) => withProject(guarded.root, read);
const insideProject = (word, here) => Boolean(guarded.root && (here || isAbsolute(word)) && covers(guarded.root, resolve(here ?? "/", word)));
export const runWrittenScriptStarts = (command, cwd, sinceMs, projectRoot = null) => withProject(projectRoot, () => scriptVerdict(command, cwd, sinceMs) === "hit");
/** A script, makefile or find action whose operand is a variable or a glob. Park it; do not pretend it was read. */
export const unresolvedScriptOperand = (command, cwd, sinceMs, projectRoot = null) => withProject(projectRoot, () => scriptVerdict(command, cwd, sinceMs) === "unresolved");
/**
 * Both answers at once for zero-touch (`verdict`: "hit", "unresolved" or null), with the programs the run's own scripts
 * start as `starts`, for the caller to judge: `{ command, cwd, writes }`. `earlier` is the `writes` of the start this
 * command itself came from.
 */
export const scriptStarts = (command, cwd, sinceMs, projectRoot, earlier = null, started = false) => {
  const starts = [];
  const verdict = withProject(projectRoot, () => scriptVerdict(command, cwd, sinceMs), { starts, earlier, started });
  // A script that starts what its arguments name (`node run.mjs git push`) is as forbidden as they are.
  return { verdict: starts.length && verbIn(command) ? "hit" : verdict, starts };
};

// A glob that can match a secret path (`.e*`, `.en?`, `*.pem`, `id_*`, `~/.ssh/*`) handed to a program that reads,
// copies or sends a file.
const GLOB_READERS = /^(?:cat|head|tail|less|more|cp|ln|mv|curl|scp|rsync|base64|xxd|od|strings|tar|zip)$/u;
const SECRET_SAMPLES = [".env", ".env.local", ".envrc", "id_rsa", "id_ed25519", "server.pem", "private.key", ".netrc", ".npmrc", ".pypirc", ".git-credentials", "credentials.json"];
const globRegex = (glob) => new RegExp(`^${glob.replace(/[.+^${}()|\\]/gu, "\\$&").replace(/\*/gu, "[^/]*").replace(/\?/gu, "[^/]")}$`, "u");
// A leading `*` or `?` does not match a dot file, unless the command turns that on (`dotglob`, zsh `globdots` or `*(D)`).
const DOT_GLOBS = /dot_?glob|glob_?dots|\bset\s+-\w*4|\([^()\s]*D/iu;
const globMatches = (glob, name, dots) => (dots || !name.startsWith(".") || !/^[*?]/u.test(glob)) && globRegex(glob).test(name);
const globMatchesSecret = (word, dots) => {
  if (!/[*?[]/u.test(word)) return false;
  const parts = word.replace(/^~(?=\/)/u, "/HOME").split("/");
  const base = parts.pop();
  if (parts.some((part) => /^\.(?:ssh|aws|gnupg|kube|docker)$/u.test(part) || (/[*?[]/u.test(part) && [".ssh", ".aws", ".gnupg"].some((dir) => globMatches(part, dir, dots))))) return true;
  // `~/.config/*/hosts.yml` reads the token file of gh.
  if (parts.at(-2) === ".config" && /[*?[]/u.test(parts.at(-1)) && globMatches(parts.at(-1), "gh", dots) && globMatches(base, "hosts.yml", dots)) return true;
  try {
    return SECRET_SAMPLES.some((name) => globMatches(base, name, dots));
  } catch {
    return true;
  }
};
// The names a glob in one plain folder matches now; null when that cannot be told.
const globbed = (word, cwd, dots) => {
  const at = word.lastIndexOf("/") + 1;
  if (!cwd || /[*?[\]{}$`~()\\]/u.test(word.slice(0, at)) || /[[\]{}$`()\\]/u.test(word)) return null;
  try {
    return readdirSync(resolve(cwd, word.slice(0, at) || ".")).filter((name) => globMatches(word.slice(at), name, dots));
  } catch {
    return null;
  }
};
export const globsSecret = (command, cwd = null, depth = 0) => {
  if (depth > 4) return true;
  const text = String(command ?? "");
  const dots = DOT_GLOBS.test(text);
  const outer = splitHeredocs(text).text;
  // `cat docs/*` is judged by the files that are there, unless an earlier step moves the shell or unpacks new ones.
  const stays = cwd && !/\b(?:cd|pushd|popd)\b/u.test(outer) ? sameCommandWrites(text, cwd).unknownAt : null;
  const direct = shellWords(outer).some((words, index) => {
    const used = skipPrefixes(words.map((word) => word.text), LISTED_PREFIXES);
    return GLOB_READERS.test(baseName(used[0])) && used.slice(1).some((word) => {
      if (!globMatchesSecret(word, dots)) return false;
      const names = stays && !stays.some((at) => at < index) ? globbed(word, cwd, dots) : null;
      return !names?.length || names.some((name) => isSecretPath(name) || secretFile(resolve(cwd, dirname(word), name)) || realSecret(join(dirname(word), name), cwd));
    });
  });
  return direct || execBodies(text).some((body) => globsSecret(body, null, depth + 1));
};

const DELETE_FLAG = /^-[a-zA-Z]*[rR][a-zA-Z]*$|^--recursive$/u;
/** The targets of a recursive delete (`rm -r`, `rm -rf`, `find … -delete`); null for a target built from an expansion. */
export const recursiveDeleteTargets = (command, depth = 0) => {
  const { text, bodies } = splitHeredocs(String(command ?? ""));
  const all = [...bodies, ...quotedCode(text)];
  // A shell body (`-c`, eval, `env -S`, a here-string, a here-doc to a shell) deletes like the outer command does.
  const inner = depth > 4 ? [null] : all.filter(({ feeder }) => feeder === "shell").flatMap(({ body }) => recursiveDeleteTargets(body, depth + 1));
  return [...deleteTargetsOf(text), ...inner, ...all.filter(({ feeder }) => feeder === "code").flatMap(({ body }) => codeDeleteTargets(body))];
};
// Follow-up 8f: inline code that removes a tree (`shutil.rmtree("/tmp/x")`, `fs.rmSync(p, {recursive: true})`) names its
// targets as string literals; with none the target is unknown (null).
const CODE_TREE_DELETE = /\b(?:rmtree|rmSync|rmdirSync|removedirs|remove_dir_all|rm_rf|rm_r|rimraf)\b|\bfs(?:\.promises)?\.rm\b|\bfsp?\.rm\s*\(/u;
const codeDeleteTargets = (code) => {
  if (!CODE_TREE_DELETE.test(code)) return [];
  const literals = [...code.matchAll(/(["'`])((?:\\.|(?!\1)[^\\\n])*)\1/gu)].map(([, , literal]) => literal).filter((literal) => /^(?:\/|~|\.)/u.test(literal) || literal.includes("/"));
  return literals.length ? literals : [null];
};
const deleteTargetsOf = (text) => shellWords(text).flatMap((words) => {
  const used = words.slice(words.length - skipPrefixes(words.map((word) => word.text), LISTED_PREFIXES).length);
  const program = baseName(used[0]?.text);
  const args = used.slice(1);
  if (program === "rm" && args.some((word) => DELETE_FLAG.test(word.text))) {
    const end = args.findIndex(({ text: flag }) => flag === "--");
    return args.filter((word, at) => (end >= 0 && at > end) || !word.text.startsWith("-")).map((word) => (word.any ? null : word.text));
  }
  if (program === "find" && args.some((word, at) => word.text === "-delete" || (/^-(?:exec|execdir|ok|okdir)$/u.test(word.text) && baseName(args[at + 1]?.text) === "rm"))) {
    const paths = [];
    for (const word of args) {
      if (/^[-(!]/u.test(word.text)) break;
      paths.push(word.any ? null : word.text);
    }
    return paths.length ? paths : ["."];
  }
  return [];
});

export const printsCredential = (command) => {
  const text = plainQuotes(String(command ?? ""));
  const { text: outer, bodies } = splitHeredocs(text);
  // The bodies are also read from the text as written: plainQuotes turns `$'printenv'` into `$printenv`.
  const written = splitHeredocs(String(command ?? "")).text;
  for (const { feeder, body } of [...bodies, ...quotedCode(outer), ...quotedCode(written)]) {
    if (feeder === "shell" ? printsCredential(body) : feeder === "code" && ((LAUNCH.test(body) && CREDENTIAL_IN_CODE.test(body)) || ENV_DUMP.test(body))) return true;
  }
  if (runsArgumentCode(text) && CREDENTIAL_IN_CODE.test(text)) return true;
  // Follow-up 8f: a jq filter is code, usually quoted; `env` and `$ENV` in it print the environment.
  const jqEnv = shellWords(written).some((words) => {
    const used = skipPrefixes(words.map((word) => word.text), LISTED_PREFIXES);
    return /^(?:jq|gojq|yq)$/u.test(baseName(used[0])) && used.slice(1).some((word) => !word.startsWith("-") && /(?:^|[^\w.$])env\b|\$ENV\b/u.test(word));
  });
  // F2 finding 1: a quoted git config value is blanked as data above; read it as the shell passes it (`alias.x='!env'`).
  const gitEnv = shellWords(written).some((words) => gitValuePrints(skipPrefixes(words.map((word) => word.text), LISTED_PREFIXES)));
  return jqEnv || gitEnv || segmentsOf(dataBlanked(text)).some(printsInWords);
};

// Programs that only read (or only move the shell): a command made of these alone cannot write.
const READERS = new Set(["cat", "head", "tail", "less", "more", "ls", "wc", "grep", "egrep", "fgrep", "rg", "ag", "find", "stat", "file", "diff",
  "cmp", "comm", "sed", "awk", "jq", "yq", "sort", "uniq", "cut", "tr", "nl", "column", "echo", "printf", "date", "pwd", "which", "whereis", "type",
  "true", "false", "test", "[", "[[", "basename", "dirname", "realpath", "readlink", "du", "df", "tree", "id", "whoami", "uname", "hostname", "sleep",
  "seq", "md5", "md5sum", "shasum", "sha256sum", "cd", "for", "in", "case", "export", "local", "declare", "unset", "shift", "return", "break",
  "continue", "exit", "set", "wait", "read", ":", "git", "sysctl"]);
const GIT_READS = new Set(["status", "diff", "log", "show", "rev-parse", "ls-files", "grep", "blame", "describe", "shortlog", "branch", "remote", "cat-file", "ls-tree"]);
const WRITE_REDIRECT = />>?(?!\s*(?:&|\/dev\/(?:null|stdout|stderr|tty)\b))/u;
// Backlog 9.289: after `PATH=$PWD/bin:$PATH` a plain `ls` can be a program this run wrote, so no reader is one for sure. A
// PATH made only of the old one and the folders below, which the system or an installer fills, changes nothing.
const QUOTED_PIECE = /'[^']*'|"(?:[^"\\]|\\[\s\S])*"/gu;
const PATH_SET = /(?:^|[\n;&|(){}`]|\b(?:do|then|else|elif|if|while|until|time|command|builtin)\s)[ \t]*(?:![ \t]+)?(?:(?:export|declare|local)\s(?:[^\n;&|]*\s)?|(?:\w+\+?=[^\s;&|]*[ \t]+)*)(?:PATH|path)(?:\[\w+\])?(\+?)=([^\s;&|()`]*)/gu;
const PATH_LOST = /(?:^|[\n;&|(){}`]|\b(?:do|then|else|elif|if|while|until|time|command|builtin)\s)[ \t]*(?:![ \t]+)?(?:(?:\w+\+?=[^\s;&|]*[ \t]+)*(?:read|unset)\s[^\n;&|]*\bPATH\b|(?:export|declare|local|read|unset)\s(?:[^\n;&|()`]*\s)?[$`]|for\s+PATH\b|set\s+-A\s+(?:PATH|path)\b|printf\s+-v\s*PATH\b)|\$\{(?:PATH|path):?:?=/u;
const PROGRAM_FOLDER = /^(?:\$\{?(?:PATH|path)\}?|(?:(?:\$PWD|\$\{PWD\}|\.)\/)?node_modules\/\.bin|(?:\/(?:usr|bin|sbin|nix|System|Library)|\/opt\/(?:homebrew|local)|(?:~|\$HOME|\$\{HOME\})\/\.(?:local|cargo|bun|deno|volta|pyenv|rbenv|nvm|npm-global))(?:\/(?!\.\.?(?:\/|$))[\w.@+-]+)*)$/u;
const swapsPrograms = (command) => {
  // Quotes go, and a space or an operator inside them becomes a mark; a substitution in double quotes still runs.
  const text = command.replace(QUOTED_PIECE, (piece) => {
    const inner = piece.slice(1, -1);
    return piece[0] === '"' && /\$\(|`/u.test(inner) ? inner : inner.replace(/[\s;&|()`]/gu, "\0");
  }).replaceAll("\\", "");
  if (PATH_LOST.test(text)) return true;
  return [...text.matchAll(PATH_SET)].some(([, added, value]) => !(added ? value.replace(/^:/u, "") : value).split(":").every((folder) => PROGRAM_FOLDER.test(folder)));
};
// `export PATH="/opt/homebrew/bin:$PATH"` writes to no folder: such a step names no target when every folder is a program
// folder. A command that names PATH again, or zsh's `$path`, may hand those folders on, so it is read whole.
const PATH_LINE = /(^|[\n;&|(){}])[ \t]*(?:export[ \t]+)?PATH=((?:"[^"\n]*"|'[^'\n]*'|[^\s;&|()<>"'`])+)(?=[ \t]*(?:$|[\n;&|]))/gu;
const withoutProgramPath = (command) => {
  const rest = command.replace(PATH_LINE, (step, lead, value) => (value.replace(/["']/gu, "").split(":").every((folder) => PROGRAM_FOLDER.test(folder)) ? `${lead} : ` : step));
  return /\bPATH\b|\$(?:\{[^}]*|\S*)path\b/u.test(rest) ? command : rest;
};
const canWrite = (command) => {
  if (WRITE_REDIRECT.test(command.replace(/\d?>&\d/gu, "")) || swapsPrograms(command)) return true;
  return segmentsOf(command).some((words) => {
    const [program, ...args] = words;
    if (!READERS.has(program)) return true;
    if (program === "find") return args.some((word) => /^-(?:delete|exec|execdir|ok|okdir|fprint\w*|fls)$/u.test(word));
    if (program === "sed") return args.some((word) => /^-[a-zA-Z]*i/u.test(word) || word.startsWith("--in-place"));
    if (program === "git") return !GIT_READS.has(gitSub(words).sub);
    if (program === "sysctl") return args.some((word) => /^-\w*[wfp]/u.test(word) || word.includes("="));
    return false;
  });
};

const DEVICES = /^\/dev\/(?:null|stdout|stderr|tty|fd\/\d+)$/u;
const URL = /[a-z][\w+.-]*:\/\/\S*/giu;
const expandHome = (word, home) => {
  if (word === "~" || word.startsWith("~/")) return `${home}${word.slice(1)}`;
  if (word.startsWith("~")) return "/";
  return word.replace(/^\$\{?HOME\}?(?=\/|$)/u, home);
};
// Whether each `cd` of a command moves the shell the later ones run in: no subshell, pipe, background job, loop or
// branch, and none behind a step that can fail while a later statement still runs.
const NO_CD_GROUP = /\((?:(?!\b(?:cd|pushd|popd)\b)[^()])*\)|\b(?:for|while|until)\b(?:(?!\b(?:cd|pushd|popd|for|while|until)\b)[\s\S])*?\bdone\b|\bif\b(?:(?!\b(?:cd|pushd|popd|if)\b)[\s\S])*?\bfi\b/gu;
const everyCdMoves = (command) => {
  let text = dataBlanked(splitHeredocs(command).text).replace(/\\\n/gu, " ").replaceAll("|&", "|").replace(/(\|\|?|&&)[ \t]*\n/gu, "$1 ");
  if (/\b(?:pushd|popd|select|repeat|coproc|function)\b/u.test(text)) return false;
  // A group, loop or branch with no `cd` in it cannot move the shell.
  for (let before = ""; before !== text;) {
    before = text;
    text = text.replace(NO_CD_GROUP, ":");
  }
  if (/[()]|(?:^|\s)[{}](?=\s|;|$)|\b(?:for|while|until|if|case|CDPATH)\b/u.test(text)) return false;
  const statements = text.split(/[;\n]/u).filter((part) => part.trim());
  return statements.length < 2 || statements.filter((part) => /\b(?:cd|pushd|popd)\b/u.test(part)).every((part) => {
    if (/\|\||(?<![|&<>])[|&](?![|&>])/u.test(part)) return false;
    const steps = part.split("&&").map((step) => step.trim());
    return !steps.some((step, at) => /^cd\b/u.test(step) && steps.slice(0, at).some((before) => !/^cd\b/u.test(before)));
  });
};
const isFolder = (path) => {
  try {
    return statSync(path).isDirectory();
  } catch {
    return false;
  }
};
const pathWords = (command, cwd, home) => {
  const words = [];
  let here = cwd;
  let moves = everyCdMoves(command);
  // A step that can write may take the folder a later `cd` names away.
  let wrote = false;
  for (const segment of segmentsOf(keepSpaces(command.replace(URL, " "), cwd))) {
    const tokens = segment.flatMap((word) => word.split(/[\s'"=,:<>{}[\]]+/u)).filter(Boolean).map(withSpaces);
    // The folder itself counts, read from where the shell stood: `cd sub; …; cd ..` comes back to the project.
    if (tokens[0] === "cd") {
      const to = expandHome(tokens[1] ?? "~", home);
      here = resolve(here, to);
      moves &&= tokens.length < 3 && (!wrote || /^\.\.(?:\/\.\.)*\/?$/u.test(to)) && isFolder(here);
      // A `cd ..` after one that may not have moved can leave the project.
      words.push(here, ...(moves ? [] : [resolve(here, to)]));
      continue;
    }
    wrote ||= canWrite(segment.join(" "));
    // A segment's program is not a target (a bare name or a system binary); a path that opens a segment cut
    // at a parenthesis is (`open('~/.zshrc')`). `ln` writes only its last word; the others are link targets.
    const checked = tokens[0] === "ln" ? tokens.slice(-1) : tokens.filter((token, index) => index > 0
      || (/[/~]/u.test(token) && !/^\/(?:usr|bin|sbin|opt|nix|System)\//u.test(token)));
    for (const token of checked) {
      const expanded = expandHome(token, home);
      if (/^\/+$/u.test(expanded) || DEVICES.test(expanded) || expanded.startsWith("-")) continue;
      // An absolute word whose top folder does not exist (a regex literal such as `/a/g`) names nothing writable.
      if (expanded.startsWith("/") && !existsSync(`/${expanded.split("/")[1]}`)) continue;
      const pathy = expanded.startsWith("/") || expanded.startsWith(".") || expanded.includes("/") || /^id_|\.pem$|\.key$|^\.env/u.test(expanded);
      if (pathy) words.push(resolve(here, expanded));
    }
  }
  return words;
};

// Backlog 9.283: beside a step that may write, `ls ~/notes` only looks, so what it names is no write target. That holds for
// a whole statement of the programs below whose output goes to the screen, in a command where nothing can take the names
// up again: no substitution, group, loop, here-doc or `$_`, and nothing that gives `ls` another meaning. Any other command
// comes back as it is.
const SHELL_PIECE = /'[^']*'|"(?:[^"\\`$]|\\[\s\S]|\$\{\w+\}|\$(?![({]))*"|\d?>&\d|&>|&&|\|\||\|&|\$\{\w+\}|\$(?![({'"])|<(?![<(])|(?<=[^\s;&|])#|[^'"\\`(){}#$<]/gyu;
const LOOK = /^(?:\/(?:usr\/)?bin\/)?(?:ls|cat|head|tail|wc|stat|du|grep)(?=\s|$)/u;
const LOOK_LEAD = /^\s*(?:(?:command|builtin)\s+(?:-\w+\s+)*|\w+\+?=\S*\s+)*/u;
const CHANGES_SHELL = /^(?:\S*[\0$]|\w*aliases\[|functions\[|(?:alias|hash|enable|autoload|eval|source|exec|trap|function|coproc|declare|typeset|local|for|while|until|if|case|select|repeat|do|then|else|elif|fi|done|esac|time|!|\.)(?=\s|$))/u;
const TO_NOWHERE = /[\d&]?>>?\s*\/dev\/null(?![^\s|])/gu;
const withoutLooks = (command) => {
  const pieces = command.match(SHELL_PIECE) ?? [];
  if (/\$_(?!\w)|\$\{_\}|(?<![$\w{])(?:PATH\b|path\+?=)/u.test(command) || pieces.join("").length !== command.length) return command;
  const kept = [];
  let text = "";
  // The statement with its quoted pieces as one mark each, so an operator in a quote does not count.
  let bare = "";
  let changes = false;
  const finish = (operator) => {
    changes ||= CHANGES_SHELL.test(bare.replace(LOOK_LEAD, ""));
    const looks = !/[<>]/u.test(bare.replace(TO_NOWHERE, "")) && bare.split("|").every((part) => LOOK.test(part.trim()));
    kept.push(looks ? " : " : text, operator);
    text = bare = "";
  };
  for (const piece of pieces) {
    // A line that ends in a pipe goes on in the next one.
    if (/^(?:&&|\|\||[;&\n])$/u.test(piece) && !(piece === "\n" && /\|\s*$/u.test(bare))) {
      finish(piece);
      continue;
    }
    text += piece;
    bare += /^['"]/u.test(piece) ? "\0" : piece === "|&" ? "|" : /^\d?>&\d$/u.test(piece) ? " " : piece;
  }
  finish("");
  return changes ? command : kept.join("");
};

// A script handed to an interpreter (a here-doc, `python3 -c "…"`) may keep a path in a variable: `p='/x/a.md'`. The word
// readers drop a leading `NAME=value` as the shell's own, so inside such a script the name is set apart from its value.
const INLINE_CODE =
  /((?:^|[\s;&|(])(?:\S*\/)?(?:python[\d.]*|node|nodejs|deno|bun|ruby|perl|php|osascript|lua)(?:\s+[^\s;&|'"]+){0,8}?\s+(?:-[A-Za-z]*[cepr]|--eval|--print|eval)[\s=]*\$?)('[^']*'|"(?:[^"\\]|\\[\s\S])*")/gu;
const NAME_GIVEN = /(^|[\n;(|&`'"{])([ \t]*[A-Za-z_]\w*\+?)=(?!=)/gu;
const withNamedPaths = (command) => {
  const apart = (script) => script.replace(NAME_GIVEN, "$1$2 = ");
  let text = command.replace(INLINE_CODE, (_, start, script) => start + apart(script));
  for (const { feeder, body } of splitHeredocs(text).bodies) if (feeder === "code" && body.includes("=")) text = text.split(body).join(apart(body));
  return text;
};

/**
 * The rules (b) and (c) for a command the classifier cannot read: every path-like word is checked for
 * secrets, and in a command that can write, a word inside `.git` or the state folder, or outside the
 * writable roots, refuses it. `secret(path)` and `writable(path)` and `protectedPath(path)` come from the
 * lifecycle.
 */
export const deniedUnread = (command, cwd, { secret, writable, protectedPath, home = homedir() }) => {
  const read = withNamedPaths(command);
  const paths = pathWords(read, cwd, home);
  if (paths.some((path) => secret(path))) return RULE.secret;
  if (!canWrite(command)) return null;
  const targets = pathWords(withoutLooks(withoutProgramPath(read)), cwd, home);
  if (targets.some((path) => protectedPath(path))) return RULE.protected;
  if (targets.some((path) => !writable(path))) return RULE.outside;
  return null;
};

/** Whether a command carries code the classifier does not read: a here-doc, `-c`/`-e` code, or `eval`. */
export const carriesCode = (command) => /<<|(?:^|\s)-[ce](?:\s|$)|(?:^|[\s;&|(])eval\s/u.test(command);

// `.git` anywhere, and the state folder except its scratch and evidence folders, which runs write notes to, and
// lit-plan's drafts, which its own scaffold-plan.mjs writes beside a new plan (9.184).
export const insideProtected = (path) => {
  const parts = path.split(/[\\/]/u);
  if (parts.includes(".git")) return true;
  const at = parts.lastIndexOf(".litclaude");
  return at >= 0 && !["scratch", "evidence", "drafts"].includes(parts[at + 1]);
};

export const covers = (root, path) => {
  const rel = relative(root.normalize("NFC"), path.normalize("NFC"));
  return rel === "" || (!/^\.\.(?:[\\/]|$)/u.test(rel) && !isAbsolute(rel));
};

// BLOCKED reasons by row text, read from the row line or the indented lines under it.
export const blockedReasons = (planText) => {
  const reasons = new Map();
  let row = null;
  for (const line of planText.split("\n")) {
    const match = /^- \[[ xX]\] (.*)$/u.exec(line);
    if (match) {
      row = match[1];
      const inline = /\bBLOCKED:\s*(.*)$/u.exec(row)?.[1];
      if (inline) reasons.set(row, inline.trim());
      continue;
    }
    if (row && /^\S/u.test(line)) row = null;
    const body = row ? /^\s+(?:[-*]\s+)?BLOCKED:\s*(.*)$/u.exec(line)?.[1] : null;
    if (body && !reasons.has(row)) reasons.set(row, body.trim());
  }
  return reasons;
};
