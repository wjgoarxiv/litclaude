// What the zero-touch guard judges in place of a Bash command (dogfooding 2026-12-24). The guard reads text, so words
// that are only written somewhere (a Python here-doc that puts `git push` into a document) and names that stand for a
// plain word (`for p in a b; do git -C lanes/$p log; done`) used to stop ordinary steps. `plainForms` gives the
// commands to judge instead: the same command without the text that is only data, once per value of its names.
//
// It never makes a verdict. Anything this small shell reader does not follow (a substitution, a here-string, an open
// quote) gives the command back as it was typed, and the typed command is what a refusal lists.
import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import { homedir, tmpdir } from "node:os";
import { resolve } from "node:path";

const WINDOWS = process.platform === "win32";
// One spelling per path: on Windows `resolve` writes `C:\x\y`, while Git Bash and the rules below write `C:/x/y`.
const pathFrom = (folder, path) => {
  const full = resolve(folder, path);
  return WINDOWS ? full.replaceAll("\\", "/").replace(/^[a-z]:/u, (drive) => drive.toUpperCase()) : full;
};
const DRIVE = /(?<=^|[\s;&|()<>"'`=,{]|(?<!(?:^|\W)[a-z]):)(?:\/([a-z])|([a-z]):)(?=\/)/giu;
/**
 * Git Bash calls `C:/x` also `/c/x` (that is what its `pwd` prints) and `c:/x`: on Windows each is written `C:/x` when the
 * drive holds that `x`, so that a text such as `sed '/c/d'` stays as it is.
 */
export const withDrives = (command) => {
  if (!WINDOWS) return command;
  const tops = new Map();
  return command.replace(DRIVE, (typed, bash, lower, at) => {
    const drive = `${(bash ?? lower).toUpperCase()}:`;
    if (!tops.has(drive)) {
      let names = [];
      try { names = readdirSync(`${drive}/`).map((name) => name.toLowerCase()); } catch { /* no such drive */ }
      tops.set(drive, names);
    }
    const rest = command.slice(at + typed.length + 1, at + 300).replace(/\\(?=\W)/gu, "").toLowerCase();
    return tops.get(drive).some((name) => rest.startsWith(name) && !/[\w.-]/u.test(rest[name.length] ?? "")) ? drive : typed;
  });
};
/**
 * The readers cut a text at its spaces. Where the working folder's own path holds some (`"/x/a b/own"`, `/x/a\ b/own`),
 * each becomes a mark that `withSpaces` turns back: the first for one in quotes, the second for one behind a backslash.
 */
export const keepSpaces = (text, folder) => {
  const top = /^.*\s[^\\/]*/su.exec(folder)?.[0].replaceAll("\\", "/").replace(/^[a-z]:/iu, "");
  if (!top || /[\0\x01]/u.test(text)) return text;
  const spelled = (space) => [...top].map((ch) => (/\s/u.test(ch) ? space : /[\w/]/u.test(ch) ? ch : `\\\\?\\u{${ch.codePointAt(0).toString(16)}}`)).join("");
  return text.replace(new RegExp(`(?<=["'](?:[a-z]:)?)${spelled("\\s")}`, "giu"), (path) => path.replace(/\s/gu, "\x01"))
    .replace(new RegExp(spelled("\\\\\\s"), "giu"), (path) => path.replace(/\\\s/gu, "\0"));
};
export const withSpaces = (text) => text.replace(/[\0\x01]/gu, " ");

const KEYWORDS = new Set(["do", "then", "else", "elif", "if", "while", "until", "!", "{", "}", "done", "fi", "time"]);
const MAX_FORMS = 16;

// The command as the shell splits it: `segments` (their words, the operators around them, the `(` depth), `bodies` (the
// here-docs) and `uses` (each `$NAME`). null when it holds something this reader does not follow.
const readShell = (command) => {
  const segments = [];
  const bodies = [];
  const uses = [];
  let words = [];
  let word = null;
  let before = "";
  let depth = 0;
  let pending = [];
  let at = 0;
  const begin = () => (word ??= { start: at, end: at, text: "", quotes: 0, bare: false, expands: false });
  const close = () => {
    if (word) words.push(Object.assign(word, { end: at }));
    word = null;
  };
  const cut = (operator) => {
    close();
    if (words.length) segments.push({ words, before, after: operator, depth });
    // An empty segment (`&&` then a newline) keeps the operator that really joins the two commands.
    if (words.length || operator !== "\n" || before === "") before = operator;
    words = [];
  };
  // A `$` outside single quotes: a name is recorded, `$?` and `$1` pass, a substitution ends the reading.
  const dollar = () => {
    const rest = command.slice(at);
    const name = /^\$(?:([A-Za-z_]\w*)|\{([A-Za-z_]\w*)\})/u.exec(rest);
    if (!name) {
      if (/^\$[({'"[]/u.test(rest)) return false;
      begin().expands = true;
      word.text += "$";
      at += 1;
      return true;
    }
    begin().expands = true;
    word.text += name[0];
    // zsh reads `$p:h` and `$p[1]` as more than the name.
    uses.push({ start: at, end: at + name[0].length, name: name[1] ?? name[2], odd: /^(?::[A-Za-z]|\[)/u.test(rest.slice(name[0].length)) });
    at += name[0].length;
    return true;
  };
  while (at < command.length) {
    const ch = command[at];
    const next = command[at + 1];
    if (ch === "\0" || ch === "\r" || ch === "`") return null;
    if (ch === "\\") {
      if (next === undefined) return null;
      if (next !== "\n") {
        begin().text += next;
        word.bare = true;
      }
      at += 2;
    } else if (ch === "'") {
      const end = command.indexOf("'", at + 1);
      if (end < 0) return null;
      const inner = command.slice(at + 1, end);
      if (pending.length && inner.includes("\n")) return null;
      begin().text += inner;
      word.quotes += 1;
      at = end + 1;
    } else if (ch === "\"") {
      begin().quotes += 1;
      at += 1;
      while (command[at] !== "\"") {
        const inner = command[at];
        if (inner === undefined || inner === "`" || (inner === "\n" && pending.length)) return null;
        if (inner === "$") {
          if (!dollar()) return null;
        } else if (inner === "\\" && /[$`"\\\n]/u.test(command[at + 1] ?? "")) {
          if (command[at + 1] !== "\n") word.text += command[at + 1];
          at += 2;
        } else {
          word.text += inner;
          at += 1;
        }
      }
      at += 1;
    } else if (ch === "$") {
      if (!dollar()) return null;
      word.bare = true;
    } else if (ch === "#" && !word) {
      const end = command.indexOf("\n", at);
      const comment = command.slice(at, end < 0 ? command.length : end);
      // Where comments are off, a quote or a here-doc marker in one would count.
      if (/['"\\<$`;&|()]/u.test(comment)) return null;
      at += comment.length;
    } else if (ch === "<" && next === "<") {
      const open = /^<<(-?)[ \t]*(?:(['"])([A-Za-z_]\w*)\2|([A-Za-z_]\w*))(?=[\s;&|)>]|$)/u.exec(command.slice(at));
      if (!open || (word && !/^\d*$/u.test(word.text))) return null;
      close();
      const marker = begin();
      marker.text = "<<";
      at += open[0].length;
      close();
      pending.push({ dash: open[1], quoted: Boolean(open[2]), delimiter: open[3] ?? open[4], words, marker });
    } else if ((ch === "<" || ch === ">") && next === "(") {
      return null;
    } else if (ch === "<" || ch === ">" || (ch === "&" && (next === ">" || /[<>]/u.test(command[at - 1] ?? "")))
      || (ch === "|" && command[at - 1] === ">")) {
      begin().text += ch;
      word.bare = true;
      at += 1;
    } else if (ch === "\n") {
      cut("\n");
      at += 1;
      for (const body of pending) {
        const start = at;
        for (;;) {
          if (at >= command.length) return null;
          const line = command.slice(at, command.indexOf("\n", at) < 0 ? command.length : command.indexOf("\n", at));
          if ((body.dash ? line.replace(/^\t+/u, "") : line) === body.delimiter) {
            const end = at;
            at = Math.min(command.length, at + line.length + 1);
            bodies.push({ ...body, start, end, after: at });
            break;
          }
          at += line.length + 1;
        }
      }
      pending = [];
    } else if (/[;&|()]/u.test(ch)) {
      if (ch === "(" && (next === "(" || word)) return null;
      const operator = next === ch && ch !== "(" && ch !== ")" ? ch + next : ch;
      cut(operator);
      if (ch === "(") depth += 1;
      if (ch === ")") depth -= 1;
      at += operator.length;
    } else if (/\s/u.test(ch)) {
      close();
      at += 1;
    } else {
      begin().text += ch;
      word.bare = true;
      at += 1;
    }
  }
  if (pending.length) return null;
  cut("");
  return { segments, bodies, uses };
};

const commandWords = ({ words }) => {
  let first = 0;
  while (first < words.length && KEYWORDS.has(words[first].text)) first += 1;
  return words.slice(first);
};
const baseName = (word) => String(word ?? "").split("/").at(-1);
const edited = (text, edits) => [...edits].sort((a, b) => b.start - a.start)
  .reduce((out, { start, end, text: put }) => out.slice(0, start) + put + out.slice(end), text);

// ---- Python that only edits files ----

// Modules that hold data and files. A program is started, and a name looked up at run time, through the others.
const DATA_MODULES = new Set(["re", "json", "sys", "os", "os.path", "pathlib", "glob", "fnmatch", "io", "datetime", "time", "math", "collections",
  "itertools", "functools", "textwrap", "difflib", "hashlib", "shutil", "tempfile", "csv", "statistics", "string", "random", "unicodedata", "struct",
  "zlib", "base64", "enum", "dataclasses", "decimal", "fractions", "bisect", "heapq", "copy", "pprint", "html", "numpy", "PIL"]);
// What reaches a program, a secret or another name outside the strings: found here, the code is judged as typed.
const NOT_DATA = /system|popen|exec|spawn|fork|startfile|environ|getenv|putenv|eval|compile|import_|getattr|setattr|delattr|globals|locals|\bvars\b|modules|builtins|breakpoint|pickle|type_hints|dispatch|\bhelp\b|\.show\b|\binput\b|__(?!name__|file__|init__|version__)\w+__/iu;
// What a string may hold that the path rules read: a path, cut where a character no path has begins (a regex, a tag).
// Text of which some word is no path is prose, unless the whole of it is one path with spaces.
const PATHY = /^[~.]|\/|^id_|\.(?:pem|key|p12|pfx|keystore|jks)$|credentials/iu;
const SECRET_END = /(?:^|\/)(?:\.env[\w.-]*|id_\w+|\.netrc|[^/]*\.(?:pem|key|p12|pfx|keystore|jks))$/iu;
const homePaths = (text) => text.replace(/\$(?:HOME\b|\{HOME\})(?=\/)/gu, "~");
// Every path in a string, whatever words stand beside it.
const everyPath = (text) => homePaths(text).split(/[^\w./~@+*%:-]+/u).filter((piece) => PATHY.test(piece)).join(" ");
// The same for a string the code takes apart itself (`"a.md ../b".split()`, `json.loads("…")`), at whatever character.
const SECRET_PART = /\.(?:env|netrc|npmrc|ssh|aws|pem|key|p12|pfx|jks)(?![A-Za-z])|id_(?:rsa|dsa|ecdsa|ed25519)/giu;
const everyPart = (text) => [everyPath(text.replace(/\\./gu, " ").replaceAll(":", " ")), ...text.match(SECRET_PART) ?? []].join(" ").trim();
const keptText = (typed) => {
  const text = homePaths(typed);
  if (!text.includes("\n") && (SECRET_END.test(text.trim()) || /(?:^|\/)\.\.\//u.test(text))) return everyPath(text);
  const words = text.replace(/["'\\`$]/gu, "").split(/\s+/u).filter(Boolean);
  const oneLine = !text.trim().includes("\n") && /^(?:~|\.{0,2})\/[\w.~]/u.test(text.trim());
  if (!oneLine && !words.every((word) => PATHY.test(word))) return "";
  return words.flatMap((word) => word.split(/[^\w./~@+*%:-]+/u)).filter((piece) => oneLine || PATHY.test(piece)).join(" ").trim();
};

// The code with its comments gone and each string replaced by the path it holds, or by "". An f-string keeps what is in
// its braces. null when the code does not read as Python this simple.
const TAKEN_APART = /^\s*\)*\s*\.\s*(?:r?split|splitlines|r?partition)\b/u;
const withoutStrings = (code, keep = keptText, listed = new Set()) => {
  let out = "";
  let at = 0;
  let nested = 0;
  // Reads one string from its opening quote; appends what stays of it. Returns false for an unterminated one.
  const string = (prefix) => {
    const quote = code.startsWith(code[at].repeat(3), at) ? code[at].repeat(3) : code[at];
    const fields = /[ft]/iu.test(prefix);
    let text = "";
    const inner = [];
    at += quote.length;
    for (;;) {
      if (at >= code.length || (quote.length === 1 && code[at] === "\n")) return false;
      if (code.startsWith(quote, at)) break;
      if (code[at] === "\\") {
        text += code.slice(at, at + 2);
        at += 2;
      } else if (fields && /^(?:\{\{|\}\})/u.test(code.slice(at, at + 2))) {
        at += 2;
      } else if (fields && code[at] === "{") {
        at += 1;
        const field = scan("}");
        if (field === null) return false;
        inner.push(field);
      } else {
        text += code[at];
        at += 1;
      }
    }
    at += quote.length;
    // The statement so far: the name this string goes to, while the line or its brackets are open.
    const [, name, rest] = /(?:^|\n)[ \t]*(\w+)[ \t]*\+?=(?!=)([^\n]*|[^\n]*[([{][\s\S]*)$/u.exec(out.slice(-2000)) ?? [];
    const parts = TAKEN_APART.test(code.slice(at, at + 40)) || /\bloads\s*\(\s*$/u.test(out.slice(-20)) || (rest !== undefined && listed.has(name));
    const kept = JSON.stringify(parts ? everyPart(text) : keep(text));
    out += inner.length ? `(${[kept, ...inner].join(", ")})` : kept;
    return true;
  };
  // Reads code up to `until` (a closing brace of an f-string field, or the end) and returns it without its strings.
  function scan(until) {
    if (nested > 8) return null;
    nested += 1;
    const saved = out;
    out = "";
    let brackets = 0;
    let spec = false;
    for (;;) {
      const ch = code[at];
      if (ch === undefined) {
        if (until) return null;
        break;
      }
      if (until && brackets === 0 && ch === until) {
        at += 1;
        break;
      }
      // After the `:` of a field come format characters, where a quote is only a quote; a nested field is code again.
      if (spec) {
        at += 1;
        if (ch === "\n") return null;
        if (ch === "{") {
          const field = scan("}");
          if (field === null) return null;
          out += ` ${field} `;
        }
        continue;
      }
      if (until && brackets === 0 && ch === ":") {
        spec = true;
        at += 1;
        continue;
      }
      if (ch === "'" || ch === "\"") {
        const prefix = /(?<![A-Za-z0-9_])[A-Za-z]{1,2}$/u.exec(out.slice(-3))?.[0] ?? "";
        if (prefix && !/^(?:[rbuft]|[rbft]{2})$/iu.test(prefix)) return null;
        out = out.slice(0, out.length - prefix.length);
        if (!string(prefix)) return null;
        continue;
      }
      if (ch === "#") {
        if (until) return null;
        const comment = /^[^\n]*/u.exec(code.slice(at))[0];
        at += comment.length;
        continue;
      }
      if ("([{".includes(ch)) brackets += 1;
      if (")]}".includes(ch)) brackets -= 1;
      if (brackets < 0) return null;
      out += ch;
      at += 1;
    }
    const read = out;
    out = saved;
    nested -= 1;
    return read;
  }
  return scan(null);
};

// The plain form of Python code that only works on data and files; null for any other code. A name outside ASCII, a
// carriage return or a coding line would let Python read other code than this does.
const plainPython = (code) => {
  if (/[\r\0\f]/u.test(code) || /^(?:[^\n]*\n)?[ \t]*#[^\n]*coding[:=]/u.test(code)) return null;
  const bare = withoutStrings(code, () => "");
  if (bare === null || /[^\t\n\x20-\x7e]|\\/u.test(bare) || NOT_DATA.test(bare.replace(/\bre\.compile\b/gu, "re"))) return null;
  const imports = [...bare.matchAll(/(?:\bfrom[ \t]+([\w.]+)[ \t]+)?\bimport\b[ \t]*([\w., \t]*|\([\w., \t\n]*\))/gu)];
  const roots = imports.flatMap(([, from, names]) => (from ? [from] : names.split(",").map((name) => name.trim().split(/\s+/u)[0])));
  if (!roots.every((name) => DATA_MODULES.has(name) || DATA_MODULES.has(name.split(".")[0]))) return null;
  // `import *` hides which names come in.
  if (/\bimport[ \t]*\*/u.test(bare)) return null;
  // Names whose text is taken apart later: the paths in it are single words by then.
  const listed = new Set([...bare.matchAll(/\b(\w+)\s*\.\s*(?:r?split|splitlines|r?partition)\b|\bloads\s*\(\s*(\w+)/gu)].map(([, split, loaded]) => split ?? loaded));
  return {
    text: withoutStrings(code, keptText, listed).split("\n").filter((line) => line.trim()).join("\n"),
    reads: onlyReads(bare) ? pathsIn(withoutStrings(code, everyPath)) : null,
    // The files it writes may be found by the code, or named in data it reads, and named nowhere here.
    finds: /\b(?:r?glob|iterdir|walk|listdir|scandir|fnmatch)\b/u.test(bare) || (/\b(?:loads?|reader|readlines?|argv|stdin)\b|\bin[ \t]+open\(|\.read\(\)\s*\.\s*split/u.test(bare) && opensUnknown(bare)),
  };
};
// Whether some file the code (its strings blank) opens is not one string, nor a name set to one.
const opensUnknown = (bare) => [...bare.matchAll(/(?:\bopen|\bPath)\(\s*([^,()]*)|\b(\w+)\.(?:write_text|write_bytes|open)\(/gu)].some(([, first, owner]) => {
  const name = (first ?? owner).trim();
  return name !== `""` && !(/^\w+$/u.test(name) && new RegExp(`(?:^|\\n|;)[ \\t]*${name}[ \\t]*=[ \\t]*(?:""|(?:pathlib\\.)?Path\\(\\s*""\\s*\\))[ \\t]*(?:\\n|;|$)`, "u").test(bare));
});
// Whether the code (its strings blank) changes no file: no word that writes, `open` without a mode, only the parts of
// `os` that look, and `replace` only on text (two arguments).
const WRITES = /writ|unlink|remove|rename|mkdir|rmdir|makedirs|rmtree|copy|move|dump\b|save|truncate|touch|chmod|chown|link|utime|tofile|memmap|fileio|fdopen|extract|shutil|tempfile|\bos[ \t]+as\b|\bfrom[ \t]+os[ \t]+import|\bos\.(?!path\b|walk\b|listdir\b|scandir\b|stat\b|getcwd\b|sep\b)|(?<!\.)\breplace\(|\.replace\((?![^()]*(?:\([^()]*\)[^()]*)*,\s*[^)\s])/iu;
const onlyReads = (bare) => !WRITES.test(bare) && [...bare.matchAll(/(\bImage)?(\.?)\bopen\b(\(?)([^()]*(?:\([^()]*\)[^()]*)*)/gu)].every(([, image, dot, call, args]) => {
  const [, ...more] = args.split(",");
  return call && !args.includes("*") && (image || !dot || !args.trim()) && more.every((arg) => /^\s*(?:encoding|errors|newline)\s*=\s*""\s*$/u.test(arg));
});

// The paths that Python code which only reads names, to be judged as `cat` of them; null when one is no plain word.
const pathsIn = (plain) => {
  const words = [...plain.matchAll(/"([^"]*)"/gu)].flatMap(([, text]) => text.split(" ")).filter((word) => word && !word.startsWith("-"));
  return words.every((word) => /^[\w./~@+:-]+$/u.test(word)) ? words.join(" ") : null;
};

const PYTHON = /^python[\d.]*$/u;
const PLAIN_FLAG = /^-[uBIsSE]+$/u;
// Programs that can take a program's output, or run beside a here-doc, without running any of its text.
const PIPE_READERS = new Set(["grep", "egrep", "fgrep", "head", "tail", "wc", "cut", "sort", "uniq", "tr", "cat", "nl", "column"]);
const RUNS_NO_FILE = new Set([...PIPE_READERS, "cd", "mkdir", "echo", "printf", "ls", "diff", "cmp", "touch", "true", "test", "[", "rm", "cp", "mv", "for", "stat", "sleep", "date"]);
// git commands that start nothing a here-doc could have written (its hooks live in `.git`, which no run writes).
const GIT_RUNS_NO_FILE = new Set(["status", "diff", "log", "show", "add", "commit", "ls-files", "rev-parse", "branch", "checkout", "switch", "restore",
  "grep", "blame", "fetch", "config", "merge-base", "remote", "describe", "mv", "rm", "init", "apply", "worktree", "stash", "shortlog", "cat-file", "ls-tree"]);
const ASSIGN = /^([A-Za-z_]\w*)(\+?)=([\s\S]*)$/u;
// The words of a command past its redirects and their targets.
const operandsOf = (words) => words.filter(({ text }, at) => !/^(?:\d*|&)[<>]/u.test(text) && !/^(?:(?:\d*|&)(?:<|>>?|>\||<>|[<>]&))$/u.test(words[at - 1]?.text ?? ""));
const SED_PRINT = /^(?:(?:\d+|\$|\/[^/]*\/)(?:,(?:\+?\d+|\$|\/[^/]*\/))?p[;\s]*)+$/u;
// Whether a command runs no file: a reader, `sed -n` that prints, awk with its program on the line, a syntax check.
const runsNoFile = (words) => {
  const [name, ...args] = operandsOf(words).map(({ text }, at) => (at === 0 ? baseName(text) : text));
  if (name === undefined || RUNS_NO_FILE.has(name)) return true;
  if (name === "git") return GIT_RUNS_NO_FILE.has(args[args[0] === "-C" ? 2 : 0]);
  if (name === "sed") return /^-n?E?$|^-En$/u.test(args[0]) && SED_PRINT.test(args[1]) && args.slice(2).every((arg) => !arg.startsWith("-"));
  if (name === "awk") return !args.some((arg) => /^-(?![Fv])/u.test(arg) || /system|getline|\||@/u.test(arg));
  if (name === "node") return args[0] === "--check" && args.slice(1).every((arg) => !arg.startsWith("-"));
  return /^(?:ba|z)?sh$/u.test(name) && args[0] === "-n" && args.slice(1).every((arg) => !/^[-+]/u.test(arg));
};
const TEXT_FILE = /\.(?:md|txt|json|csv|html|css|svg|png)$/iu;

// The command without the text it only writes: a quoted here-doc to `cat`, and the strings of Python that edits files.
const withoutData = (command) => {
  const shell = readShell(command);
  if (!shell) return command;
  const { segments, bodies } = shell;
  // What a command prints goes to the user or to a reader, never into a shell.
  const outputRead = (index) => {
    for (let at = index; segments[at].after === "|"; at += 1) {
      if (!segments[at + 1] || !PIPE_READERS.has(baseName(commandWords(segments[at + 1])[0]?.text))) return false;
    }
    return segments[index].depth === 0;
  };
  // A program that runs files runs none the text could have been written to: it names each file in full, and no such
  // name (nor a project file it reads by itself) is anywhere else in the command. npm's bare words are script names, and
  // a document given to a node or Python script is read by it.
  const runsNothingNamed = ({ words: all }) => {
    const rest = command.slice(0, all[0].start) + command.slice(all.at(-1).end);
    if (/package\.json|makefile|justfile|\.npmrc|\.config\.|conftest/iu.test(rest)) return false;
    const words = commandWords({ words: all });
    const [program, script] = words.filter(({ text }) => !text.startsWith("-"));
    return words.every((word) => {
      const text = word.text.replace(/^(?:\d*|&)[<>]+[&|]?/u, "").replace(/\/+$/u, "");
      if (word.expands || /[*?[\]{}]/u.test(text)) return false;
      if (!text || text.startsWith("-") || (word === program && !text.includes("/"))) return true;
      if (program.text === "npm" && /^[\w:-]+$/u.test(text)) return true;
      if (/^(?:node|python[\d.]*)$/u.test(program.text) && word !== script && TEXT_FILE.test(text)) return true;
      // A quoted word can hold a whole command (`bash -c "bash run.sh"`), so each piece of it counts.
      return text.split(/[\s;&|()<>'"=,]+/u).every((piece) => !piece || !rest.includes(baseName(piece)));
    });
  };
  // A here-doc that is only data leaves with its marker and its end line.
  const gone = ({ marker, start, after }) => [{ start: marker.start, end: marker.end, text: "" }, { start, end: after, text: "" }];
  const edits = [];
  const texts = [];
  const others = [];
  let finds = false;
  segments.forEach((segment, index) => {
    const [program, ...args] = commandWords(segment);
    const name = baseName(program?.text);
    const fed = bodies.filter(({ words }) => words === segment.words);
    if (name === "cat" && outputRead(index)) texts.push(...fed.filter(({ quoted }) => quoted).flatMap(gone));
    if (runsNoFile(commandWords(segment)) || segment.words.every(({ text }) => ASSIGN.test(text))) return;
    if (PYTHON.test(name) && outputRead(index)) {
      const flags = args.findIndex(({ text }) => !PLAIN_FLAG.test(text));
      const [first, code] = args.slice(flags);
      if (first?.text === "-c" && code && code.quotes === 1 && !code.bare && !code.expands) {
        // The code word is one quoted piece with nothing for the shell to fill in.
        const plain = plainPython(code.text);
        finds ||= plain?.finds;
        if (typeof plain?.reads === "string") return edits.push({ ...program, text: "cat" }, { start: first.start, end: code.end, text: plain.reads });
        if (plain) return edits.push({ start: code.start, end: code.end, text: `'${plain.text.replaceAll("'", "")}'` });
      } else if (fed.length === 1 && fed[0].quoted && (first.text === "-" || operandsOf(args.slice(flags)).length === 0)) {
        const plain = plainPython(command.slice(fed[0].start, fed[0].end));
        finds ||= plain?.finds;
        if (typeof plain?.reads === "string") return edits.push({ ...program, text: `cat ${plain.reads}` }, ...gone(fed[0]));
        if (plain) return edits.push({ start: fed[0].start, end: fed[0].end, text: plain.text && `${plain.text}\n` });
      }
    }
    others.push(segment);
  });
  return others.length <= MAX_FORMS && !(finds && others.length) && others.every(runsNothingNamed) ? edited(command, [...edits, ...texts]) : command;
};

// ---- Names that stand for a plain word ----

const PLAIN_VALUE = /^[\w./@%+:,-]+$/u;
// Programs that can give a name another value or change how the shell reads one, and those that run such a program.
const CHANGES_NAMES = new Set(["eval", "source", ".", "read", "let", "declare", "typeset", "local", "export", "readonly", "unset", "print", "mapfile",
  "readarray", "getopts", "select", "set", "setopt", "unsetopt", "shopt", "emulate", "trap", "alias", "function", "vared", "strftime", "zparseopts",
  "zstat", "zformat", "zstyle", "sysread", "coproc", "builtin", "command", "noglob"]);
// `IFS` changes how a value is split; the others the shell gives a value of its own, or never sets as told.
const SHELL_SETS = /^(?:IFS|PWD|OLDPWD|SECONDS|S?RANDOM|LINENO|EPOCH\w+|_|FUNCNAME|GROUPS|DIRSTACK|PIPESTATUS|HISTCMD|BASH\w*|COMP_\w+|SHELLOPTS|E?UID|PPID|REPLY|ARGC)$/u;
const OPENS = new Set(["if", "while", "until", "case", "for", "{"]);
const CLOSES = new Set(["fi", "done", "esac", "}"]);

// The names of a command, each with the plain values it can have and where they hold: a loop name inside its loop, an
// assignment until its block or its `&&` chain ends (after that, it may never have run). A name set twice has none.
const knownNames = (segments) => {
  const names = new Map();
  const define = (name, list, from, block) => names.set(name, names.has(name) ? { list: null } : { list, from, block, until: Number.POSITIVE_INFINITY });
  const open = [];
  const closed = new Map();
  for (const [index, segment] of segments.entries()) {
    let first = 0;
    for (; first < segment.words.length; first += 1) {
      const { text, start } = segment.words[first];
      if (OPENS.has(text)) open.push(start);
      else if (CLOSES.has(text)) {
        if (open.length === 0) return null;
        closed.set(open.pop(), start);
      }
      if (!KEYWORDS.has(text)) break;
    }
    const words = segment.words.slice(first);
    const program = operandsOf(words).find(({ text }) => !ASSIGN.test(text))?.text ?? "";
    if (CHANGES_NAMES.has(program) || (["printf", "wait"].includes(program) && words.slice(1).some(({ text }) => /^-\w*[vp]/u.test(text)))) return null;
    if (program === "for") {
      const at = words.findIndex(({ text }) => text === "in");
      const list = at === 2 ? words.slice(3) : [];
      const plain = list.length > 0 && list.every(({ text, expands }) => !expands && PLAIN_VALUE.test(text));
      for (const { text } of words.slice(1, at < 0 ? words.length : at)) define(text, plain ? list.map((word) => word.text) : null, words.at(-1).end, open.at(-1));
      continue;
    }
    const joins = ["", ";", "\n", "&&"];
    const alone = segment.depth === 0 && joins.includes(segment.before) && joins.includes(segment.after) && words.every(({ text }) => ASSIGN.test(text));
    for (const { text, expands, end } of words) {
      const [, name, adds, value] = ASSIGN.exec(text) ?? [];
      if (!name) continue;
      if (SHELL_SETS.test(name)) return null;
      define(name, alone && !expands && !adds && PLAIN_VALUE.test(value) ? [value] : null, end, open.at(-1));
      if (segment.before !== "&&") continue;
      let last = index;
      while (segments[last].after === "&&") last += 1;
      names.get(name).until = segments[last].words.at(-1).end;
    }
  }
  if (open.length) return null;
  for (const known of names.values()) if (known.block !== undefined) known.until = Math.min(known.until, closed.get(known.block));
  return names;
};

// The command once per value of its names; null when there would be more than `budget` of them.
const namedForms = (command, budget) => {
  const shell = readShell(command);
  const names = shell && shell.uses.length ? knownNames(shell.segments) : null;
  if (!names) return [command];
  const holds = ({ name, start, odd }) => !odd && Boolean(names.get(name)?.list) && names.get(name).from <= start && start < names.get(name).until;
  const use = shell.uses.find(holds);
  if (!use) return [command];
  const values = new Set(names.get(use.name).list);
  if (values.size > budget) return null;
  const forms = [];
  for (const value of values) {
    const same = shell.uses.filter((other) => other.name === use.name && holds(other));
    const more = namedForms(edited(command, same.map(({ start, end }) => ({ start, end, text: value }))), Math.floor(budget / values.size));
    if (!more) return null;
    forms.push(...more);
  }
  return forms;
};

// ---- Reads of one setting ----

// Keys whose value is a name, a switch or an address, never a credential or a command's output.
const SETTING = /^(?:remote\.[\w./-]+\.(?:url|fetch)|user\.(?:name|email|signingkey)|(?:core|branch|init|pull|push|diff|merge|commit|color|status|rerere)\.[\w./-]+)$/iu;
const READS_ONE = new Set(["--get", "--get-all", "--local", "--global", "--system", "--show-origin", "--show-scope"]);

// `git tag -l` and `git clean -n` only list.
const LISTS_TAGS = /^(?:-l|--list|-n\d*|-i|--ignore-case|--(?:sort|format|contains|no-contains|merged|no-merged|points-at|column)(?:=.*)?)$/u;
const onlyLists = (verb, rest) => {
  const flags = rest.filter(({ text }) => text.startsWith("-")).map(({ text }) => text);
  if (rest.some(({ expands }) => expands)) return false;
  if (verb === "tag") return rest.length === 0 || (flags.some((flag) => flag === "-l" || flag === "--list") && flags.every((flag) => LISTS_TAGS.test(flag)));
  return verb === "clean" && flags.some((flag) => flag === "--dry-run" || /^-[dxXfq]*n[dxXfq]*$/u.test(flag)) && flags.every((flag) => /^-[ndxXfq]+$|^--dry-run$/u.test(flag));
};

// `git config user.name` reads one setting and is as plain as `git status`, the form the rules know. A second word
// after the key would set it.
const withoutSettingReads = (command) => {
  const shell = readShell(command);
  if (!shell) return command;
  const edits = shell.segments.flatMap((segment) => {
    const words = operandsOf(commandWords(segment));
    const at = words[1]?.text === "-C" ? 3 : 1;
    if (words[0]?.text !== "git") return [];
    const rest = words.slice(at + 1);
    if (onlyLists(words[at]?.text, rest)) return [{ ...words[at], text: "status" }, ...rest.map(({ start, end }) => ({ start, end, text: "" }))];
    if (words[at]?.text !== "config") return [];
    const keys = rest.filter(({ text }) => !READS_ONE.has(text));
    if (keys.length !== 1 || keys[0].expands || !SETTING.test(keys[0].text)) return [];
    return [{ ...words[at], text: "status" }, ...rest.map(({ start, end }) => ({ start, end, text: "" }))];
  });
  return edited(command, edits);
};

// ---- Here-doc markers that open nothing ----

/**
 * The command with each `<<WORD` that opens no here-doc (inside quotes, a comment or arithmetic) spelled `__WORD`, so a
 * rule that finds here-docs by their marker still reads the lines after it: in `echo "<<EOF"`, newline, `git push`, the
 * push runs.
 */
export const withoutFalseMarkers = (command) => {
  const lines = String(command ?? "").split("\n");
  // What encloses the current character: ' " $' ( (( or `; empty at the top.
  const inside = [];
  for (let row = 0; row < lines.length; row += 1) {
    const line = lines[row];
    const opened = [];
    let out = "";
    let comment = false;
    for (let at = 0; at < line.length; at += 1) {
      const ch = line[at];
      const top = inside.at(-1);
      const quoted = top === "'" || top === "\"" || top === "$'";
      const marker = /^<<-?[ \t]*(['"]?)([A-Za-z_][\w-]*)\1/u.exec(line.slice(at));
      if (marker && line[at - 1] !== "<") {
        // `<<EOF.x` ends at a line the rules would not find, so they read its text as commands.
        if (quoted || comment || top === "((" || !/^[\s;|&<>()]?$/u.test(line[at + marker[0].length] ?? "")) {
          out += "__";
          at += 1;
        } else {
          opened.push({ dash: line[at + 2] === "-", delimiter: marker[2] });
          out += marker[0];
          at += marker[0].length - 1;
        }
        continue;
      }
      out += ch;
      if (comment) continue;
      if (ch === "\\" && top !== "'") {
        out += line[at + 1] ?? "";
        at += 1;
      } else if (top === "'" || top === "$'") {
        if (ch === "'") inside.pop();
      } else if (ch === "\"") {
        if (top === "\"") inside.pop();
        else inside.push(ch);
      } else if (ch === "`") {
        if (top === "`") inside.pop();
        else inside.push(ch);
      } else if (ch === "(" && (top !== "\"" || line[at - 1] === "$")) {
        const double = line[at + 1] === "(";
        inside.push(double ? "((" : "(");
        if (double) {
          out += "(";
          at += 1;
        }
      } else if (ch === ")" && (top === "(" || (top === "((" && line[at + 1] === ")"))) {
        inside.pop();
        if (top === "((") {
          out += ")";
          at += 1;
        }
      } else if (ch === "'" && top !== "\"") {
        inside.push(line[at - 1] === "$" ? "$'" : "'");
      } else if (ch === "#" && !quoted && /[\s;&|(]/u.test(line[at - 1] ?? " ")) {
        comment = true;
      }
    }
    lines[row] = out;
    for (const { dash, delimiter } of opened) {
      do row += 1;
      while (row < lines.length && (dash ? lines[row].replace(/^\t+/u, "") : lines[row]) !== delimiter);
    }
  }
  return lines.join("\n");
};

// The rules refuse a command over 4096 bytes unread, so a longer one is worth no more forms, and all forms together stay
// near what one hook call can judge in half a second. Past MAX_READ nothing is read.
const MAX_JUDGED = 4096;
const MAX_TOTAL = 3 * MAX_JUDGED;
const MAX_READ = 200_000;
// `T=$(mktemp -d)` makes a new folder, so the name stands for one: written here as a folder no one else has.
const MADE_FOLDER = "/tmp/.litclaude-mktemp-";
const NEW_FOLDER = /(?<=^|[\s;&|(])([A-Za-z_]\w*)=("?)\$\(mktemp -d(?: -t [\w.-]+| (?:\/tmp\/)?[\w.-]+)?\)\2(?=[\s;&|)]|$)/gu;
/** Whether a path lies in a folder the judged command makes with `mktemp -d`. */
export const inMadeFolder = (path) => path.startsWith(MADE_FOLDER);
const formsOf = (typed) => {
  const command = typed.replace(NEW_FOLDER, (_, name) => `${name}=${MADE_FOLDER}${name}`);
  const plain = withoutData(command);
  const named = plain.length > MAX_JUDGED ? null : namedForms(plain, MAX_FORMS);
  const forms = named && named.join("").length <= Math.max(MAX_TOTAL, plain.length) ? named : [plain];
  return forms.map(withoutSettingReads);
};

const PATH_GIVEN = /(?<![\w$])(?:PATH|path)(?:\[\w+\])?\+?=(?:\(([^)]*)\)|([^\s;&|()]*))|\bfor[ \t]+(?:PATH|path)[ \t]+in[ \t]+([^;\n]*)|\bunset[ \t][^;&|\n]{0,200}\bPATH\b/gu;
// The `:` of `C:/x` parts nothing.
const PATH_CUT = WINDOWS ? /(?<!(?:^|:)[A-Za-z]):|:(?!\/)/u : ":";
const NAME_TIED = /\bhash[ \t]+(?:-[a-z]+[ \t]+)*?-p[ \t]+(\S+)[ \t]+([^\s;&|()]+)|(?:\bhash[ \t]+(?:-[a-z]+[ \t]+)*|\b(?:BASH_CMDS|commands)\[)([\w.+-]+)\]?=([^\s;&|()]+)/gu;
const BARE_WORD = /(?<![\w./$~{=:@%+\\-])\w[\w.+@-]*(?![\w./=({-])/gu;
const KNOWN_NAME = /^(?:(?:ba|z|da|k|fi|tc|c|a)?sh|pwsh|env|node|nodejs|bun|bunx|deno|tsx|ts-node|npm|npx|pnpm|pnpx|yarn|corepack|python[\d.]*|pypy[\d.]*|pytest|pip[\d.]*|pipx|uv|uvx|poetry|ruby|gem|bundle|rake|perl|php|composer|lua|R|Rscript|osascript|swift|java|go|cargo|make|gmake|cmake|ninja|just|[gmn]?awk|g?sed|jq|yq|git|gh|glab|docker|kubectl|find|fd|rg|grep|xargs|tee|cat|ls|cp|mv|rm|ln|dd|tar|zip|unzip|install|open|curl|wget|ssh|scp|rsync|vim?|nvim|tmux|screen|watch|parallel|time|timeout|nice|nohup|sudo|echo|printf|test|true|false|sort|head|tail|diff|patch|chmod|mkdir|touch)$/u;
const PROGRAM_PLACE = /(^|[;&|(){}!`"'\n]|[ \t]-exec(?:dir)?(?=[ \t]))((?:[ \t]*(?:if|then|elif|else|while|until|do|time|exec|command|builtin|env|nohup|nice|timeout|xargs|-[\w-]+|\d\w*|[A-Za-z_]\w*=(?:"[^"\n]*"|'[^'\n]*'|[^\s;&|(){}<>"'`])*)(?=[ \t]))*[ \t]*)((?:"[^"\n]*"|'[^'\n]*'|[^\s;&|(){}<>"'`])+)/gu;
/**
 * `PATH=$PWD/bin:$PATH ship` and `hash -p bin/ship s; s` run `bin/ship`: the command with each such name written as the
 * file it finds, so that the rules for a script this run wrote read it. Null when no name leads to a file the run can fill.
 */
export const namedByPath = (given, cwd, root = cwd) => {
  if (given.length > MAX_READ) return null;
  const command = keepSpaces(given, cwd);
  const renamed = /PATH|\bpath\b|\bhash\b|\bBASH_CMDS\b|\bcommands\[/u.test(command);
  if (!renamed && !command.split(/[\s;&|()<>"'`]+/u).some((word) => word.includes("/") && KNOWN_NAME.test(word.slice(word.lastIndexOf("/") + 1)))) return null;
  const bare = (text) => text.replace(/\$\{PWD\}|\$\(pwd(?: -[LP])?\)|`pwd`/gu, () => "$PWD").replace(/["'\\]/gu, "");
  const typed = bare(command);
  const values = new Map();
  for (const [, name, value] of typed.matchAll(/(?<![\w$])([A-Za-z_]\w*)=([^\s;&|()]*)/gu)) if (!/^path$/iu.test(name)) values.set(name, value);
  const filled = (text) => [1, 2, 3].reduce((now) => now.length > 4096 ? now : now.replace(/\$\{?(\w+)\}?/gu, (all, name) => values.get(name) ?? all), text);
  const folders = [cwd];
  const places = (text) => {
    const path = withSpaces(filled(text)).replace(/^\$PWD(?=\/|$)/u, ".").replace(/^(?:~|\$\{?HOME\}?)(?=\/|$)/u, () => homedir());
    return path.includes("$") ? [] : folders.map((folder) => pathFrom(folder, path));
  };
  for (const [, to] of typed.matchAll(/\b(?:cd|pushd)[ \t]+([^\s;&|()]+)/gu)) if (folders.length < 16) folders.push(...places(to));
  const own = [cwd, root, tmpdir(), "/tmp", "/private/tmp", "/var/folders", "/private/var/folders"].map((top) => pathFrom(cwd, top));
  const fills = (path) => own.some((top) => path === top || path.startsWith(`${top}/`));
  const searched = new Map();
  // Quotes keep a folder with a space whole; without them the line inside `sh -c "…"` is read too.
  for (const text of [bare(command.replace(/'[^']*'|"[^"]*"/gu, (piece) => piece.replace(/\s/gu, "\0"))), typed]) {
    for (const [, list, value, looped] of text.matchAll(PATH_GIVEN)) {
      for (const entry of value?.split(PATH_CUT) ?? (list ?? looped ?? ".").trim().split(/\s+/u)) for (const folder of places(entry)) {
        if (searched.size >= 32 || searched.has(folder) || folder.endsWith("/node_modules/.bin") || !fills(folder)) continue;
        let names = [];
        try { names = readdirSync(folder, { withFileTypes: true }).filter((item) => !item.isDirectory()).map((item) => item.name); } catch { /* made by this command, or not there */ }
        searched.set(folder, new Set(names));
      }
    }
  }
  const tied = new Map();
  for (const [, file, word, key, target] of typed.matchAll(NAME_TIED)) {
    const at = places(file ?? target ?? "");
    const path = at.find((one) => existsSync(one)) ?? at[0];
    if (path !== undefined) tied.set(word ?? key ?? "", path);
  }
  // A file this command makes is not there yet.
  const made = new Set(typed.split(/[\s;&|()<>]+/u).filter((word) => word.includes("/")).flatMap(places));
  const found = (word) => {
    if (tied.has(word)) return tied.get(word);
    const folder = [...searched].find(([at, names]) => names.has(word) || made.has(pathFrom(at, word)))?.[0];
    return folder === undefined ? undefined : pathFrom(folder, word);
  };
  // With its interpreter in front, a file named `npm` is read as a script too. A compiled program stays as it is.
  const run = (path) => {
    const file = path.replace(/[^\w./@+:-]/gu, "\\$&");
    let head = "";
    try {
      const info = statSync(path);
      if (!info.isFile() || info.size > MAX_READ) return file;
      head = readFileSync(path, "latin1").slice(0, 4096);
    } catch {
      /* made by this command */
    }
    if (head.includes("\0")) return file;
    const [, by = "sh"] = /^#![^\n]*\b(python|node|ruby|perl)/u.exec(head) ?? [];
    return `${by === "python" ? "python3" : by} ${file}`;
  };
  const named = searched.size + tied.size === 0 ? command : command.replace(BARE_WORD, (word) => {
    const path = found(word);
    return path === undefined ? word : run(path);
  });
  // `own/npm test` runs `own/npm` and nothing of npm. A file not there yet counts when this command writes it.
  const written = new Set(bare(named.replace(PROGRAM_PLACE, (_, start, before) => start + before)).split(/[\s;&|()<>,]+/u).filter((word) => KNOWN_NAME.test(word.slice(word.lastIndexOf("/") + 1))).flatMap(places));
  const called = named.replace(PROGRAM_PLACE, (all, start, before, word) => {
    const plain = bare(word);
    if (!plain.includes("/") || !KNOWN_NAME.test(plain.slice(plain.lastIndexOf("/") + 1))) return all;
    const at = places(plain).filter((path) => fills(path) && !path.includes("/node_modules/.bin/"));
    const path = at.find((one) => existsSync(one)) ?? at.find((one) => written.has(one));
    return path === undefined ? all : `${start}${before}${run(path)}`;
  });
  return called === command ? null : called.replaceAll("\0", "\\ ").replaceAll("\x01", " ");
};

/** The commands to judge in place of `command`: at least one, and the command itself when nothing can be made plainer. */
export const plainForms = (command) => {
  const text = withDrives(String(command ?? ""));
  if (text.length > MAX_READ) return [text];
  const marked = withoutFalseMarkers(text);
  return marked === text ? formsOf(text) : [...formsOf(text), ...formsOf(marked)];
};

// The shell keeps PWD on the folder it stands in, so `$PWD/x` is `./x`, which every rule can follow. Beside a step that runs
// from another folder than the shell's (`env -C`) it is the whole path. A command that names PWD itself stays as typed.
export function fromHere(command, cwd) {
  if (!/\$\{?PWD\b/u.test(command) || /(?<![$\w]|\$\{)PWD\b/u.test(command)) return command;
  const elsewhere = /(?<!\S)-C|--(?:chdir|directory|cwd|prefix)\b|execdir|\b(?:chdir|ln)\b/u.test(command);
  if (elsewhere && /\b(?:cd|pushd|popd)\b/u.test(command)) return command;
  const folder = elsewhere ? pathFrom(cwd, ".") : ".";
  const spelled = (text, unsafe) => text.replace(/(^|[\s;&|(])\$(?:PWD|\{PWD\})(?=\/)/gu, (_, lead) => lead + folder.replace(unsafe, "\\$&"));
  // A single-quoted `$PWD` is text; `"$PWD"/x` closes its quote before the slash.
  return command.replace(/"\$(?:PWD|\{PWD\})"(?=\/)|'[^']*'|"((?:[^"\\]|\\[\s\S])*)"|(?:[^'"\\]|\\[\s\S])+/gu, (piece, inner, at) => {
    const opens = at === 0 || /[\s;&|(]/u.test(command[at - 1] ?? "");
    if (piece.startsWith("'")) return piece;
    if (!piece.startsWith('"')) return opens ? spelled(piece, /[^\w./@+:-]/gu) : piece.slice(0, 1) + spelled(piece.slice(1), /[^\w./@+:-]/gu);
    if (!opens) return piece;
    return `"${spelled(inner ?? "$PWD/", /["$`\\]/gu).replace(/^(.*)\/$/su, (all, start) => (inner === undefined ? start : all))}"`;
  });
}

const MOVERS = new Set(["cd", "pushd", "popd"]);
const MAX_PLACES = 16;
const isThere = (path) => {
  try {
    return statSync(path).isDirectory();
  } catch {
    return false;
  }
};
/**
 * The steps of a command that may run in another folder than the one the `cd`s before them lead to, each with those
 * folders. A `cd` in a subshell moves only that; one in a pipe, a block or after `||` may not run; one into a folder that
 * is not there fails, and so does what follows it up to the end of its `&&` chain. Nothing for a command that is not read.
 */
export const stepsElsewhere = (command, cwd, home) => {
  const segments = /\b(?:cd|pushd|popd)\b/u.test(command) ? readShell(command)?.segments ?? [] : [];
  const join = (...sets) => new Set(sets.flatMap((set) => [...set]).slice(0, MAX_PLACES));
  const steps = [];
  const shells = [];
  const seen = new Set([cwd]);
  let here = new Set([cwd]);
  let stopped = new Set(); // where the shell stands when the `&&` chain so far has failed
  let leads = cwd;
  let blocks = 0;
  let removed = false;
  for (const { words, before, after, depth } of segments) {
    const level = Math.max(0, depth);
    while (shells.length > (before === "(" ? Math.max(0, level - 1) : level)) ({ here, stopped } = shells.pop());
    while (shells.length < level) {
      shells.push({ here, stopped });
      stopped = new Set();
    }
    if (before !== "&&" && before !== "|") {
      here = join(here, stopped);
      stopped = new Set();
    }
    let at = 0;
    for (; at < words.length; at += 1) {
      const { text } = words[at];
      if (["if", "for", "while", "until", "case", "{"].includes(text)) blocks += 1;
      else if (["fi", "done", "esac", "}"].includes(text)) blocks -= 1;
      else if (!["then", "do", "else", "elif", "!", "time", "builtin", "command"].includes(text) && !/^\w+\+?=/u.test(text)) break;
    }
    const [program, ...args] = words.slice(at).map(({ text }) => text);
    if (!MOVERS.has(program)) {
      const others = [...here].filter((folder) => folder !== leads);
      if (program && others.length) steps.push({ step: command.slice(words[at].start, words.at(-1).end), others });
      removed ||= /^(?:rm|rmdir|mv|git)$/u.test(program);
      continue;
    }
    const target = args.find((word) => word === "-" || !word.startsWith("-"));
    const back = program === "popd" || target === "-";
    const to = (target ?? "~").replace(/^~(?=\/|$)/u, () => home);
    const moved = back ? join(seen) : new Set([...here].map((folder) => resolve(folder, to)));
    leads = back || leads === null ? null : resolve(leads, to);
    if (before === "&&" || removed || ![...moved].every(isThere)) stopped = join(stopped, here);
    const mayNotRun = blocks > 0 || before === "||" || [before, after].some((operator) => operator === "|" || operator === "&");
    here = mayNotRun ? join(here, moved) : moved;
    for (const folder of here) seen.add(folder);
  }
  return steps;
};
