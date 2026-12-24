// The programs a script starts, each written as the shell command it amounts to (dogfooding 2026-12-24). A check or a
// test helper that runs `git status` or ffmpeg is an ordinary step, so zero-touch lets a script the run wrote start a
// program when that same command, typed, would run. This file only reads: `startedCommands` gives the commands, and the
// guard's own rules judge them. It knows JavaScript with node's child_process and Python with subprocess and `os.system`.
//
// Nothing is guessed. A start this reader cannot follow gives null, and the script is then refused as before; a word it
// cannot know becomes `$UNKNOWN`, which the rules read as any other expansion.

import { existsSync } from "node:fs";
import { homedir } from "node:os";
import { dirname, isAbsolute, join, resolve } from "node:path";

const UNKNOWN = "$UNKNOWN";
const MAX_CODE = 300_000;
const MAX_COMMANDS = 60;
const MAX_DEPTH = 5;
const MAX_VALUE_DEPTH = 16;
// The hook has seconds, and a value may be looked up from many places: past this many steps the script counts as
// unread, and so does every script of one tool call past MAX_CALL_CODE characters.
const MAX_STEPS = 6_000_000;
const MAX_CALL_CODE = 800_000;

class Unread extends Error {}
const fail = () => {
  throw new Unread();
};
let steps = 0;
let callCode = 0;
const answers = new Map();
/** Starts a new tool call: what `startedCommands` read for the last one no longer counts. */
export const newToolCall = () => {
  callCode = 0;
  answers.clear();
};
const spend = (count = 1) => {
  steps += count;
  if (steps > MAX_STEPS) fail();
};

// ---- Tokens ----

const REGEX_BEFORE = /^(?:return|typeof|case|in|of|do|else|void|delete|throw|new|await|yield)$/u;
const ESCAPES = { n: "\n", t: "\t", r: "\r", "\\": "\\", "'": "'", "\"": "\"", "`": "`", "/": "/", $: "$", "{": "{", "\n": "" };
const CODE_POINT = /^\\(?:x([\da-f]{2})|u([\da-f]{4})|u\{([\da-f]{1,6})\}|U([\da-f]{8}))/iu;
// The code as tokens: `name`, `text` (a string: `value`, with `$UNKNOWN` for a part that is not known) and `mark`. The
// code inside a template or an f-string follows as statements of its own. null when it does not read as this language.
const tokensOf = (code, python) => {
  const tokens = [];
  const inner = [];
  // Whether each open `(` is the head of an `if` or a loop: what follows its `)` is then a statement.
  const heads = [];
  let afterHead = false;
  let at = 0;
  let line = 0;
  let lineStart = 0;
  const push = (type, value, start) => tokens.push({ type, value, line, column: start - lineStart, start, end: at });
  // Skips one nested piece of code (`${…}` or `{…}`) and keeps it to be read as well.
  const nested = () => {
    const start = at;
    spend(20);
    for (let depth = 1; at < code.length; at += 1) {
      const ch = code[at];
      if (ch === "{") depth += 1;
      else if (ch === "}") {
        depth -= 1;
        if (depth === 0) {
          inner.push(code.slice(start, at));
          at += 1;
          return true;
        }
      } else if ((ch === "'" || ch === "\"" || ch === "`") && !text(ch, !python && ch === "`", false, false)) return false;
      else if (/['"`]/u.test(ch)) at -= 1;
    }
    return false;
  };
  // Reads a string from its opening quote; `keep` pushes it as a token.
  const text = (quote, fields, raw, keep) => {
    const start = at;
    let value = "";
    at += quote.length;
    for (;;) {
      if (at >= code.length || (quote.length === 1 && quote !== "`" && code[at] === "\n")) return false;
      if (code.startsWith(quote, at)) break;
      const ch = code[at];
      if (ch === "\\") {
        const [written, ...hex] = (!raw && CODE_POINT.exec(code.slice(at, at + 12))) || [code.slice(at, at + 2)];
        const point = Number.parseInt(hex.find(Boolean) ?? "", 16);
        value += raw ? written : point <= 0x10ffff ? String.fromCodePoint(point) : ESCAPES[code[at + 1]] ?? UNKNOWN;
        at += written.length;
      } else if (fields && python && /^(?:\{\{|\}\})/u.test(code.slice(at, at + 2))) {
        value += ch;
        at += 2;
      } else if (fields && (python ? ch === "{" : code.startsWith("${", at))) {
        at += python ? 1 : 2;
        if (!nested()) return false;
        value += UNKNOWN;
      } else {
        value += ch;
        at += 1;
      }
    }
    at += quote.length;
    if (keep) push("text", value, start);
    if (keep && value.includes(UNKNOWN)) tokens.at(-1).raw = code.slice(start, at);
    for (let row = code.indexOf("\n", start); keep && row >= 0 && row < at; row = code.indexOf("\n", row + 1)) {
      line += 1;
      lineStart = row + 1;
    }
    return true;
  };
  spend(code.length);
  while (at < code.length) {
    const ch = code[at];
    const start = at;
    if (ch === "\n") {
      at += 1;
      line += 1;
      lineStart = at;
    } else if (/\s/u.test(ch) || (ch === "\\" && code[at + 1] === "\n")) at += 1;
    else if (python ? ch === "#" : code.startsWith("//", at) || (at === 0 && code.startsWith("#!"))) {
      const end = code.indexOf("\n", at);
      at = end < 0 ? code.length : end;
    } else if (!python && code.startsWith("/*", at)) {
      const end = code.indexOf("*/", at);
      if (end < 0) return null;
      for (let row = code.indexOf("\n", at); row >= 0 && row < end; row = code.indexOf("\n", row + 1)) {
        line += 1;
        lineStart = row + 1;
      }
      at = end + 2;
    } else if (/[A-Za-z_$0-9]/u.test(ch)) {
      const word = /^[\w$]+/u.exec(code.slice(at, at + 200))[0];
      const next = code[at + word.length];
      if (python && (next === "'" || next === "\"") && /^(?:[rbuf]|[rbf]{2})$/iu.test(word)) {
        at += word.length;
        if (!text(code.startsWith(next.repeat(3), at) ? next.repeat(3) : next, /f/iu.test(word), /r/iu.test(word), true)) return null;
      } else {
        at += word.length;
        push("name", word, start);
      }
    } else if (ch === "'" || ch === "\"" || (ch === "`" && !python)) {
      if (!text(python && code.startsWith(ch.repeat(3), at) ? ch.repeat(3) : ch, ch === "`", false, true)) return null;
    } else if (ch === "\\" && !python) return null;
    else if (ch === "/" && !python) {
      const last = tokens.at(-1);
      if (last?.type === "mark" && /^[-+]$/u.test(last.value) && tokens.at(-2)?.value === last.value) return null;
      const divides = last && (last.type === "text" || (last.type === "name" ? !REGEX_BEFORE.test(last.value) : /^[)\]}]$/u.test(last.value) && !(last.value === ")" && afterHead)));
      const regex = divides && last.value !== "}" ? null : /^\/(?![/*])(?:\\.|\[(?:\\.|[^\]\\\n])*\]|[^/\\\n[])+\/[a-z]*/u.exec(code.slice(at, at + 2000));
      // After `}` a slash can be either; what stands behind it must then not matter.
      if (divides && regex && /["'`(]/u.test(regex[0])) return null;
      if (!divides && !regex) return null;
      at += divides ? 1 : regex[0].length;
      push("mark", divides ? "/" : "/x/", start);
    } else if (/[^\x21-\x7e]/u.test(ch)) return null;
    else {
      at += python || !code.startsWith("=>", at) ? (code.startsWith("...", at) ? 3 : /^(?:[=!]==?|[<>]=|\*\*|[-+*/|&?]=|\?\?|\?\.(?!\d)|&&|\|\|)/u.exec(code.slice(at, at + 3))?.[0].length ?? 1) : 2;
      if (ch === "(") heads.push(/^(?:if|while|for|with)$/u.test(tokens.at(-1)?.value));
      else if (ch === ")") afterHead = heads.pop() ?? false;
      push("mark", code.slice(start, at), start);
    }
  }
  for (const piece of inner) {
    const more = tokensOf(python ? piece.replace(/[!:][^'"()[\]{}]*$/u, "") : piece, python);
    if (more === null) return null;
    tokens.push({ type: "mark", value: ";", line: line + 1, column: 0 }, ...more.map((token) => ({ ...token, line: token.line + line + 1 })));
    line = tokens.at(-1).line;
  }
  return tokens;
};

// ---- The script ----

const CLOSING = { "(": ")", "[": "]", "{": "}" };
const JS_STARTS = new Set(["exec", "execSync", "execFile", "execFileSync", "spawn", "spawnSync", "fork"]);
const PY_STARTS = new Set(["run", "call", "check_call", "check_output", "Popen", "getoutput", "getstatusoutput"]);
const PY_NAMES = new Set([...PY_STARTS, "PIPE", "DEVNULL", "STDOUT", "CalledProcessError", "TimeoutExpired", "CompletedProcess", "SubprocessError"]);
// Names through which a script can start a program, or find one at run time, in a way this file does not read.
const JS_HIDES = /^(?:eval|Function|child_process|globalThis|global|mainModule|getBuiltinModule|execve|binding|dlopen|Reflect|Proxy|Bun|Deno|vm|Worker|createRequire|_load)$/u;
const PY_HIDES = /^(?:system|popen\w*|exec(?:file|[lv]\w*)?|spawn\w*|posix_spawn\w*|fork\w*|eval|compile|subprocess|pty|getattr|setattr|vars|globals|locals|importlib|runpy|ctypes|builtins|multiprocessing|create_subprocess\w*|subprocess_\w+|__\w+__)$/u;
// Packages that start programs, or run git, by themselves.
const PY_STARTERS = /^(?:pexpect|ptyprocess|plumbum|sh|git|dulwich|pygit2|fabric|invoke|paramiko)$/u;
const JS_MODULE = /^(?:node:)?child_process$/u;
const HIDING_MODULE = /^(?:node:)?(?:child_process|vm|worker_threads|module|cluster|repl|inspector)$|^(?:execa|shelljs|cross-spawn|zx)(?:\/|$)/u;

const readScript = (code, python, { file, cwd }) => {
  const tokens = tokensOf(code, python);
  if (!tokens) return null;
  const is = (at, value) => tokens[at]?.type === "mark" && tokens[at].value === value;
  const named = (at, value) => tokens[at]?.type === "name" && (value === undefined || tokens[at].value === value);
  const partner = new Map();
  const open = [];
  tokens.forEach(({ type, value }, at) => {
    if (type !== "mark") return;
    if (CLOSING[value]) open.push(at);
    else if (/^[)\]}]$/u.test(value)) {
      const from = open.pop();
      if (from === undefined || CLOSING[tokens[from].value] !== value) fail();
      partner.set(from, at).set(at, from);
    }
  });
  if (open.length) fail();
  // The pieces of a bracket's inside, or of any range, between commas.
  const pieces = (from, to, separator = ",") => {
    const out = [];
    let start = from;
    for (let at = from; at < to; at += 1) {
      spend();
      if (partner.get(at) > at) at = partner.get(at);
      else if (is(at, separator)) {
        out.push([start, at]);
        start = at + 1;
      }
    }
    if (start < to) out.push([start, to]);
    return out;
  };
  // Where the expression that starts at `from` ends: a closing bracket, `;`, or a line that does not go on.
  const goesOn = (at) => tokens[at]?.type === "mark" && !/^[)\]}`]$|^\/x\/$/u.test(tokens[at].value);
  const endOf = (from) => {
    let at = from;
    while (at < tokens.length && (spend(), true) && !/^[;)\]}]$/u.test(tokens[at].type === "mark" ? tokens[at].value : "") && !is(at, ",")) {
      if (at > from && tokens[at].line !== tokens[at - 1].line && !goesOn(at - 1) && !(goesOn(at) && !/^[([{]$/u.test(tokens[at].value))) break;
      at = (partner.get(at) > at ? partner.get(at) : at) + 1;
    }
    return at;
  };

  // The named functions, with their parameters and where their body stands.
  const functions = [];
  const paramsOf = (from, to) => pieces(from, to).map(([start, end]) => {
    const rest = is(start, "...") || is(start, "*");
    const at = rest || is(start, "**") ? start + 1 : start;
    const equals = pieces(start, end, "=")[0][1];
    const plain = named(at) && (at + 1 === equals || (python && is(at + 1, ":")));
    return { name: plain ? tokens[at].value : null, rest, whole: !is(start, "**"), byDefault: equals < end ? [equals + 1, end] : null };
  });
  for (let at = 0; at < tokens.length; at += 1) {
    if (python) {
      if (!named(at, "def") || !named(at + 1) || !is(at + 2, "(")) continue;
      const close = partner.get(at + 2);
      let body = close + 1;
      while (body < tokens.length && !is(body, ":")) body = (partner.get(body) > body ? partner.get(body) : body) + 1;
      let end = body + 1;
      while (end < tokens.length && (tokens[end].line === tokens[end - 1].line || tokens[end].column > tokens[at].column)) end = (partner.get(end) > end ? partner.get(end) : end) + 1;
      const params = paramsOf(at + 3, close);
      // `outside`: something this file does not see may call it, here the decorator on the line above.
      let above = at - 1;
      while (above >= 0 && tokens[above].line === tokens[at].line) above -= 1;
      while (above > 0 && tokens[above - 1].line === tokens[above].line) above -= 1;
      functions.push({ name: tokens[at + 1].value, nameAt: at + 1, params, from: body + 1, to: end, method: /^(?:self|cls)$/u.test(params[0]?.name ?? ""), outside: is(above, "@") });
      continue;
    }
    const declared = named(at, "function") && named(at + 1) && is(at + 2, "(");
    const assigned = named(at) && is(at + 1, "=") && !is(at - 1, ".") ? at + 2 + (named(at + 2, "async") ? 1 : 0) : null;
    const list = declared ? at + 2 : assigned === null ? null : named(assigned, "function") ? assigned + (named(assigned + 1) ? 2 : 1) : assigned;
    if (list === null) continue;
    const single = assigned !== null && named(list) && is(list + 1, "=>");
    if (!single && !is(list, "(")) continue;
    const close = single ? list : partner.get(list);
    const arrow = is(close + 1, "=>");
    if (!arrow && !is(close + 1, "{")) continue;
    if (!arrow && !declared && !named(assigned, "function")) continue;
    const from = close + (arrow ? 2 : 1);
    // A named function inside an expression (`on("exit", function f() {})`) is handed to someone.
    const lead = named(at - 1, "async") ? at - 2 : at - 1;
    const statement = lead < 0 || /^(?:[;{})]|export|default)$/u.test(tokens[lead].value) || (tokens[lead].line !== tokens[at].line && !goesOn(lead));
    functions.push({ name: tokens[declared ? at + 1 : at].value, nameAt: declared ? at + 1 : at, params: single ? [{ name: tokens[list].value, rest: false, whole: true, byDefault: null }] : paramsOf(list + 1, close),
      from, to: is(from, "{") ? partner.get(from) + 1 : endOf(from), method: false, outside: declared && !statement });
  }
  const functionAround = (at) => {
    spend(functions.length);
    return functions.filter(({ from, to }) => from <= at && at < to).sort((a, b) => b.from - a.from)[0] ?? null;
  };

  // ---- Names: which declaration a name stands for at a place, and whether it keeps its value ----
  const uses = new Map();
  const parents = [];
  const around = [];
  tokens.forEach(({ type, value }, at) => {
    if (partner.get(at) < at) around.pop();
    parents.push(around.at(-1) ?? -1);
    if (partner.get(at) > at) around.push(at);
    if (type !== "name" || is(at - 1, ".") || is(at - 1, "?.")) return;
    if (uses.has(value)) uses.get(value).push(at);
    else uses.set(value, [at]);
  });
  const enclosing = (at) => parents[at] ?? -1;
  const before = (at, pattern) => tokens[at - 1]?.type === "name" && pattern.test(tokens[at - 1].value);
  const bodyFrom = (at) => [at, is(at, "{") ? partner.get(at) + 1 : endOf(at)];
  // JavaScript: where the declaration of a name at this place holds, or null when the place declares nothing.
  const regionOf = (at) => {
    if (is(at + 1, "=>")) return bodyFrom(at + 2);
    for (let place = at; place >= 0; place = enclosing(place)) {
      if (before(place, /^(?:const|let|var|function|class)$/u)) {
        const open = named(place - 1, "var") ? -1 : enclosing(place);
        // `for (const x of list) …`: the loop, with its body.
        return open < 0 ? [0, tokens.length] : [open, is(open, "(") ? bodyFrom(partner.get(open) + 1)[1] : partner.get(open) + 1];
      }
      const open = enclosing(place);
      if (is(open, "(")) {
        const after = partner.get(open) + 1;
        if (is(after, "=>")) return bodyFrom(after + 1);
        return is(after, "{") && !before(open, /^(?:if|while|for|switch|with)$/u) ? bodyFrom(after) : null;
      }
      if (is(open, "{") && (is(open - 1, ")") || is(open - 1, "=>"))) return null;
    }
    return null;
  };
  const CHANGES = /^(?:push|unshift|splice|pop|shift|reverse|sort|fill|copyWithin|append|extend|insert|remove|clear)$/u;
  const twice = (at) => (is(at, "+") && is(at + 1, "+")) || (is(at, "-") && is(at + 1, "-"));
  // Whether a name gets another value, or its list other items, at this place.
  const changes = (at) => {
    if (/^[-+*/|&?%^@<>]+=$/u.test(tokens[at + 1]?.value ?? "") || is(at + 1, "[") || ((is(at + 1, ".") || is(at + 1, "?.")) && CHANGES.test(tokens[at + 2]?.value ?? ""))) return true;
    if (!python) {
      if (is(at + 1, "=") || twice(at + 1) || twice(at - 2) || (is(at - 1, "(") && named(at - 2, "for") && /^(?:of|in)$/u.test(tokens[at + 1]?.value ?? ""))) return true;
      // `[a, name] = …`, `({ name } = …)`
      for (let open = enclosing(at); is(open, "{") || (is(open, "[") && tokens[open - 1]?.type === "mark" && !/^[)\]]$/u.test(tokens[open - 1].value)); open = enclosing(open)) if (is(partner.get(open) + 1, "=")) return true;
      return false;
    }
    if (is(at + 1, "=")) return !is(enclosing(at), "(");
    if (is(at + 1, ":") && (is(at + 2, "=") || tokens[at - 1]?.line !== tokens[at].line)) return true;
    if (before(at, /^(?:as|global|nonlocal|def|class|del)$/u)) return true;
    for (let from = at - 1; from >= 0 && tokens[from].line === tokens[at].line && !named(from, "in") && !is(from, ":"); from -= 1) if (named(from, "for") || named(from, "lambda") || named(from, "import")) return true;
    // `cmd, n = …`, `(n, cmd) = …`: an `=` outside every bracket, so not one of a call's.
    for (let to = at + 1; (is(at + 1, ",") || is(at + 1, ")") || is(at - 1, ",")) && tokens[to]?.line === tokens[at].line; to += 1) if (is(to, "=") && enclosing(to) < 0) return true;
    return false;
  };
  const UNSURE = -2;
  const cache = new Map();
  const once = (key, count) => {
    if (!cache.has(key)) cache.set(key, count());
    return cache.get(key);
  };
  const known = new Map();
  const about = (name) => {
    if (!known.has(name)) {
      const places = uses.get(name) ?? [];
      spend(places.length * 20);
      const regions = python ? [] : places.flatMap((at) => { const region = regionOf(at); return region ? [{ at, from: region[0], to: region[1] }] : []; });
      const changed = places.filter(changes);
      known.set(name, { places, regions, changed, homes: new Set(python ? changed.map(functionAround) : []), mixed: python && places.some((at) => before(at, /^(?:global|nonlocal)$/u)) });
    }
    return known.get(name);
  };
  // The declaration a name stands for: its place (Python: the function that holds it), -1 for one this file does not
  // declare (Python: the module's own), UNSURE when two fit.
  const bindingOf = (name, at) => once(`${name}:${at}`, () => {
    const { regions, homes, mixed } = about(name);
    if (mixed) return UNSURE;
    if (python) {
      spend(functions.length);
      const fns = functions.filter(({ from, to }) => from <= at && at < to).sort((a, b) => b.from - a.from);
      return fns.find((fn) => fn.params.some((param) => param.name === name) || homes.has(fn))?.nameAt ?? -1;
    }
    spend(regions.length);
    const inside = regions.filter(({ from, to }) => from <= at && at < to);
    const start = Math.max(-1, ...inside.map(({ from }) => from));
    const nearest = inside.filter(({ from }) => from === start);
    return nearest.length > 1 ? UNSURE : nearest[0]?.at ?? -1;
  });
  const ownerOf = (name, binding) => functions.find((fn) => (python ? fn.nameAt === binding : fn.nameAt <= binding && binding < fn.from) && fn.params.some((param) => param.name === name)) ?? null;
  // The places that change what this declaration holds, its own `name = …` in JavaScript left out.
  const changedAt = (name, binding) => once(`${name}=${binding}`, () => about(name).changed.filter((at) => at !== binding && bindingOf(name, at) === binding));
  // Whether it gets one value at most, whatever that is.
  const settled = (name, binding) => binding !== UNSURE && once(`${name}@${binding}`, () => {
    const given = python ? ownerOf(name, binding) !== null : binding >= 0 && !(before(binding, /^(?:let|var)$/u) && !is(binding + 1, "="));
    return changedAt(name, binding).length + (given ? 1 : 0) <= 1;
  });
  // Whether something else may change the list a name holds here: another name for it, or a call that is not known to
  // only read it.
  const handsOver = (at) => {
    if (is(at + 1, ".") || is(at + 1, "?.") || is(at - 1, "...") || is(at - 1, "*")) return false;
    if (is(at - 1, "=") || is(at - 1, ":") || named(at - 1, "return")) return true;
    const from = enclosing(at);
    if (is(from, "[") || is(from, "{")) return is(at - 1, "[") || is(at - 1, "{") || is(at - 1, ",");
    if (!is(from, "(") || !(is(at - 1, "(") || is(at - 1, ","))) return false;
    if (tokens[from - 1]?.type !== "name" || READS_LIST.test(tokens[from - 1].value)) return false;
    const fn = functions.find(({ name }) => name === tokens[from - 1].value);
    return !fn || fn.params.some(({ name }) => name !== null && about(name).changed.some((place) => fn.from <= place && place < fn.to));
  };
  // Source text as something to compare: two pieces with one key give one value. "" when that is not certain.
  const keyOf = (from, to, env) => {
    const parts = [];
    for (let at = from; at < to; at += 1) {
      spend();
      const { type, value } = tokens[at];
      const member = is(at - 1, ".") || is(at - 1, "?.");
      if (is(at, "[") || (type === "text" && value.includes(UNKNOWN))) return "";
      if (type === "text") parts.push(JSON.stringify(value));
      else if (type === "mark") parts.push(value);
      else if (is(at + 1, "(") ? !SAME_ANSWER.test(value) : member && tokens.filter((token, place) => token.value === value && is(place - 1, ".") && is(place + 1, "=")).length > 1) return "";
      else if (member || is(at + 1, "(")) parts.push(value);
      else parts.push(nameKey(value, at, env) || fail());
    }
    return parts.join(" ");
  };
  const nameKey = (name, at, env) => {
    const binding = bindingOf(name, at);
    if (!settled(name, binding)) return "";
    return env.has(name) && ownerOf(name, binding) ? folderKey(env.get(name)) : `${name}@${binding}`;
  };
  const folderKey = (value) => {
    if (!value) return "";
    if (value.word !== undefined && !value.word.includes(UNKNOWN)) return value.word;
    const template = value.word !== undefined && value.at?.length === 1 && tokens[value.at[0]].value === value.word ? tokens[value.at[0]].raw : null;
    try {
      if (!template) return value.key ?? (value.range ? keyOf(...value.range) : "");
      return template.replace(/\$?\{([^}]*)\}/gu, (_, name) => (/^[\w$]+$/u.test(name) && nameKey(name, value.at[0], new Map())) || fail());
    } catch (error) {
      if (error instanceof Unread && steps <= MAX_STEPS) return "";
      throw error;
    }
  };

  // ---- Values: { word, at } (`at`: the strings it was made of), { list } or { unknown, source }, the last with the `range` it stands in ----
  const spelledOut = (from, to, gap) => {
    if (to - from > 40) return "";
    spend(Math.max(0, to - from));
    return tokens.slice(from, to).map(({ value }) => value).join(gap);
  };
  const unknown = (from, to, env = new Map()) => ({ unknown: true, source: spelledOut(from, to, " "), range: [from, to, env] });
  const same = (at, words) => words.every((word, step) => tokens[at + step]?.value === word);
  // `env` holds the values of the parameters around the expression.
  const valueOf = (from, to, env, depth = 0) => {
    if (from >= to || depth > MAX_VALUE_DEPTH) return unknown(from, to, env);
    const first = tokens[from];
    if (is(from, "(") && partner.get(from) === to - 1 && pieces(from + 1, to - 1).length === 1) return valueOf(from + 1, to - 1, env, depth + 1);
    for (let at = from; at < to; at = (partner.get(at) > at ? partner.get(at) : at) + 1) if (is(at, "?") || is(at, "||") || is(at, "&&") || is(at, "??") || (python && /^(?:if|or|and)$/u.test(tokens[at].type === "name" ? tokens[at].value : ""))) return unknown(from, to, env);
    const sums = pieces(from, to, "+");
    if (sums.length > 1) {
      const parts = sums.map(([start, end]) => valueOf(start, end, env, depth + 1));
      if (parts.some(({ list }) => list)) return { list: parts.flatMap((part) => part.list ?? [{ ...part, unknown: true, word: undefined, spread: true }]) };
      return parts.some(({ word }) => word !== undefined) ? { word: parts.map(({ word }) => word ?? UNKNOWN).join(""), at: parts.flatMap(({ at = [] }) => at) } : unknown(from, to, env);
    }
    if (to === from + 1) {
      if (first.type === "text") return { word: first.value, at: [from] };
      if (first.type !== "name") return unknown(from, to, env);
      if (/^(?:__file__|__filename)$/u.test(first.value) && file) return { word: file };
      if (first.value === "__dirname" && file) return { word: dirname(file) };
      const binding = bindingOf(first.value, from);
      const changed = binding === UNSURE ? [from] : changedAt(first.value, binding);
      const parameter = binding === UNSURE ? null : ownerOf(first.value, binding);
      if (parameter && env.has(first.value) && !changed.length) return env.get(first.value);
      // Python sets a name where it first gives it a value; that has to be the only place, on a line of its own.
      const place = python ? changed[0] : binding;
      const sure = python ? changed.length === 1 && (place === 0 || tokens[place - 1].line !== tokens[place].line) : changed.length === 0 && place >= 0 && before(place, /^(?:const|let|var)$/u);
      if (parameter || !sure || !is(place + 1, "=")) return unknown(from, to, env);
      const home = functionAround(place);
      const read = (values) => valueOf(place + 2, endOf(place + 2), values, depth + 1);
      const value = home ? read(home === functionAround(from) ? env : new Map()) : once(`value ${place}`, () => read(new Map()));
      return value.list && about(first.value).places.some((use) => use !== place && handsOver(use) && bindingOf(first.value, use) === binding) ? unknown(from, to, env) : value;
    }
    if (is(from, "{") && to === from + 2) return { unknown: true, missing: true };
    if (is(from, "[") && partner.get(from) === to - 1 && !tokens.slice(from + 1, to - 1).some((token, step) => token.value === "for" && enclosing(from + 1 + step) === from)) return { list: itemsOf(from + 1, to - 1, env, depth) };
    if (python && is(from, "(") && partner.get(from) === to - 1) return { list: itemsOf(from + 1, to - 1, env, depth) };
    if (!python && to === from + 3 && same(from, ["process", ".", "execPath"])) return { word: "node" };
    if (python && to === from + 3 && same(from, ["sys", ".", "executable"])) return { word: "python3" };
    if (python && /^(?:list|tuple)$/u.test(first.value) && is(from + 1, "(") && partner.get(from + 1) === to - 1) return valueOf(from + 2, to - 1, env, depth + 1);
    return pathOf(from, to, env, depth) ?? unknown(from, to, env);
  };
  // A path put together from known pieces: `join(root, "bin/x.js")`, `Path(__file__).parent / "x.py"`.
  const pathOf = (from, to, env, depth) => {
    const known = (start, end) => {
      const value = valueOf(start, end, env, depth + 1);
      return value.word === undefined || value.word.includes(UNKNOWN) ? null : value;
    };
    const put = (word, parts = []) => ({ word, at: parts.flatMap(({ at = [] }) => at) });
    const spelled = spelledOut(from, to, "");
    if (spelled === "import.meta.dirname" && file) return put(dirname(file));
    if (/^import\.meta\.(?:url|filename)$/u.test(spelled) && file) return put(file);
    if (/^(?:(?:os\.)?homedir\(\)|Path\.home\(\)|process\.env\.HOME|os\.environ\[HOME\])$/u.test(spelled)) return put(homedir());
    if (/^(?:process\.cwd|os\.getcwd|Path\.cwd)\(\)$/u.test(spelled) && cwd) return put(cwd);
    const last = to - 1;
    if (python) {
      const joined = pieces(from, to, "/").map(([start, end]) => known(start, end));
      if (joined.length > 1) return joined.every(Boolean) ? put(joined.reduce((path, { word }) => (isAbsolute(word) ? word : join(path, word)), ""), joined) : null;
      const base = named(last, "parent") && is(last - 1, ".") && known(from, last - 1);
      if (base) return put(dirname(base.word), [base]);
    }
    const start = is(last, ")") ? partner.get(last) : from;
    if (start <= from || !named(start - 1)) return null;
    const name = tokens[start - 1].value;
    if (python && start === last - 1 && is(start - 2, ".") && /^(?:resolve|absolute)$/u.test(name)) return known(from, start - 2);
    const owner = spelledOut(from, start - 1, "");
    if (!/^(?:new|(?:os\.)?path\.|fs\.)?$/u.test(owner)) return null;
    const args = pieces(start + 1, last).map(([one, end]) => known(one, end));
    if (!args.length || !args.every(Boolean)) return null;
    const words = args.map(({ word }) => word);
    if (name === "URL") return owner === "new" && words[1] === file ? put(resolve(dirname(file), words[0]), args) : null;
    if (name === "join" || (name === "resolve" && !python)) return name === "join" || words.some(isAbsolute) ? put(name === "join" && python ? words.reduce((path, word) => (isAbsolute(word) ? word : join(path, word)), "") : (name === "join" ? join : resolve)(...words), args) : cwd ? put(resolve(cwd, ...words), args) : null;
    if (words.length > 1) return null;
    if (name === "dirname") return put(dirname(words[0]), args);
    return /^(?:fileURLToPath|realpathSync|String|str|Path|abspath|realpath|normalize|normpath)$/u.test(name) ? args[0] : null;
  };
  const itemsOf = (from, to, env, depth = 0) => pieces(from, to).flatMap(([start, end]) => {
    if (!is(start, "...") && !(python && is(start, "*"))) {
      const value = valueOf(start, end, env, depth + 1);
      return [value.list ? { unknown: true, source: "" } : value];
    }
    const spread = valueOf(start + 1, end, env, depth + 1);
    return spread.list ?? [{ ...spread, word: undefined, unknown: true, spread: true }];
  });
  // The arguments of a call: those by position and those by name.
  const argumentsOf = (openAt, env) => {
    const byName = new Map();
    const places = pieces(openAt + 1, partner.get(openAt)).filter(([start, end]) => {
      if (python && is(start, "**")) {
        const more = end === start + 2 ? env.get(tokens[start + 1].value)?.byName : null;
        for (const [name, value] of more ?? fail()) byName.set(name, value);
        return false;
      }
      if (!python || !named(start) || !is(start + 1, "=")) return true;
      byName.set(tokens[start].value, valueOf(start + 2, end, env));
      return false;
    });
    return { places, byName, items: () => places.flatMap(([start, end]) => itemsOf(start, end, env).map((item, _, all) => (all.length === 1 ? item.list || is(start, "...") || is(start, "*") ? item : valueOf(start, end, env) : item))) };
  };
  // One map of parameter values per call of the function; [] when nothing calls it, null when a call cannot be followed.
  const callersOf = (fn, depth) => {
    if (depth > MAX_DEPTH) return null;
    const envs = [];
    for (const at of uses.get(fn.name) ?? []) {
      if (at === fn.nameAt || (!python && bindingOf(fn.name, at) !== fn.nameAt)) continue;
      if (!is(at + 1, "(")) return null;
      for (const env of envsAt(at, depth + 1) ?? [null]) {
        if (env === null) return null;
        const { byName, items } = argumentsOf(at + 1, env);
        const values = items();
        const given = new Map();
        fn.params.forEach(({ name, rest, whole, byDefault }, index) => {
          if (name === null) return;
          if (!whole) {
            given.set(name, { byName: new Map([...byName].filter(([key]) => !fn.params.some((param) => param.name === key))) });
            return;
          }
          const unsure = values.slice(0, index + 1).some(({ spread }) => spread);
          if (rest) given.set(name, { list: unsure ? [{ unknown: true, spread: true }] : values.slice(index) });
          else if (unsure) given.set(name, { unknown: true, source: name });
          else if (byName.has(name)) given.set(name, byName.get(name));
          else given.set(name, values[index] ?? (byDefault ? valueOf(...byDefault, new Map()) : { unknown: true, missing: true }));
        });
        envs.push(given);
        if (envs.length > MAX_COMMANDS) return null;
      }
    }
    return envs;
  };
  // The parameter values that can hold at a place: one empty map outside every function.
  const envsAt = (at, depth = 0) => {
    const fn = functionAround(at);
    if (!fn) return [new Map()];
    const blind = new Map(fn.params.filter(({ name }) => name !== null).map(({ name }) => [name, { unknown: true, source: name, key: `${name}@${fn.nameAt}` }]));
    // Nothing the call takes comes from a parameter: who calls the function does not matter.
    if (fn.method) return [blind];
    const envs = callersOf(fn, depth);
    return !envs?.length || fn.outside ? [blind] : envs;
  };
  return { tokens, is, named, partner, valueOf, argumentsOf, envsAt, pieces, enclosing, folderKey };
};

// ---- Commands ----

const quoted = (text) => (/^[\w./:=@%+,-]+$/u.test(text) ? text : `"${text.replace(/["\\`]|\$(?!UNKNOWN)/gu, "\\$&")}"`);
const wordOf = (item) => (item.word === undefined ? (item.spread ? UNKNOWN : `"${UNKNOWN}"`) : quoted(item.word));
// A git repository the script makes itself (`git init` in the same folder) may be set up and committed to.
const OWN_REPO = /^(?:add|commit|config|checkout|switch|branch|tag|merge|rm|mv|reset|update-ref|worktree|stash)$/u;
const OWN_SETTING = /^(?:user\.(?:name|email)|commit\.gpgsign|init\.defaultBranch|core\.autocrlf)=/iu;

const gitParts = (items) => {
  let at = 1;
  let folder = null;
  for (; at < items.length; at += 2) {
    if (items[at].word === "-C" && items[at + 1] && !items[at + 1].spread) folder = items[at + 1];
    else if (!(items[at].word === "-c" && OWN_SETTING.test(items[at + 1]?.word ?? ""))) break;
  }
  return { folder, verb: items[at]?.word, rest: items.slice(at) };
};

/**
 * The shell commands a script starts, each to be judged as if it had been typed, or null when one cannot be read.
 * `runner` names the program that runs the script, `file` and `cwd` say where the script stands and where it runs, and
 * `loads(name, value)` whether an environment variable makes a program load or run something else, and `secret(path)`
 * whether a path names a secret file.
 */
export const startedCommands = (code, runner, { file = null, cwd = null, loads = () => false, secret = () => false } = {}) => {
  const python = /^python[\d.]*$/u.test(runner);
  if ((!python && !/^(?:node|nodejs|bun|tsx|ts-node|deno)$/u.test(runner)) || code.length > MAX_CODE) return null;
  // One call is judged in several forms, and a script may start another more than once.
  const key = [runner, file, cwd, code].join("\0");
  if (!answers.has(key)) {
    callCode += code.length;
    answers.set(key, callCode > MAX_CALL_CODE ? null : commandsIn(code, python, { file, cwd, loads, secret }));
  }
  return answers.get(key);
};
const commandsIn = (code, python, { file, cwd, loads, secret }) => {
  steps = 0;
  try {
    const script = readScript(code, python, { file, cwd });
    return script && commandsOf(script, python, { loads, secret, cwd });
  } catch (error) {
    if (error instanceof Unread || error instanceof RangeError) return null;
    throw error;
  }
};

const commandsOf = (script, python, { loads, secret, cwd }) => {
  const { tokens, is, named, partner, valueOf, argumentsOf, envsAt, pieces, enclosing, folderKey } = script;
  // The names that start a program here, by what they are called in this script.
  const starts = new Map();
  const read = new Set();
  const modules = new Set();
  tokens.forEach((token, at) => {
    if (python && /^(?:import|from)$/u.test(token.value) && token.type === "name" && !(at > 0 && tokens[at - 1].line === token.line) && PY_STARTERS.test(tokens[at + 1]?.value ?? "")) fail();
    if (python && named(at, "import") && !(at > 0 && tokens[at - 1].line === token.line)) {
      for (let next = at + 1; tokens[next]?.line === token.line; next += 1) {
        if (!named(next, "subprocess") || is(next - 1, ".")) continue;
        const alias = named(next + 1, "as") ? next + 2 : next;
        modules.add(tokens[alias].value);
        read.add(next).add(alias);
      }
    } else if (python && named(at, "subprocess") && named(at - 1, "from") && named(at + 1, "import")) {
      read.add(at);
      const last = is(at + 2, "(") ? partner.get(at + 2) : tokens.findIndex((other, index) => index > at && other.line !== token.line);
      for (const [from, to] of pieces(at + (is(at + 2, "(") ? 3 : 2), last < 0 ? tokens.length : last)) {
        if (to !== from + 1 || !PY_NAMES.has(tokens[from].value)) fail();
        read.add(from);
        if (PY_STARTS.has(tokens[from].value)) starts.set(tokens[from].value, tokens[from].value);
      }
    } else if (!python && token.type === "text" && HIDING_MODULE.test(token.value)) {
      // `import { spawnSync } from "node:child_process"` or `const { spawnSync } = require("node:child_process")`.
      const close = named(at - 1, "from") ? at - 2 : named(at - 2, "require") && is(at - 1, "(") && is(at + 1, ")") && !is(at + 2, ".") && is(at - 3, "=") ? at - 4 : null;
      if (!JS_MODULE.test(token.value) || close === null || !is(close, "}") || is(partner.get(close) - 1, ",")) fail();
      for (const [from, to] of pieces(partner.get(close) + 1, close)) {
        const alias = to === from + 1 ? from : to === from + 3 && (named(from + 1, "as") || is(from + 1, ":")) ? from + 2 : fail();
        if (!JS_STARTS.has(tokens[from].value)) fail();
        starts.set(tokens[alias].value, tokens[from].value);
        read.add(from).add(alias);
      }
    }
  });
  const calls = [];
  // A module file named by its path (`import(pathToFileURL(file))`), which is read no more than a static import is.
  const byPath = (from, to) => tokens.slice(from, to).some(({ type, value }) => (type === "text" ? /\/|\.[cm]?js$/u.test(value) && !HIDING_MODULE.test(value) && !/^(?:node|data):/u.test(value) : value === "pathToFileURL" || value === "href"));
  const harmless = (at, name, member) => {
    const of = member && tokens[at - 2]?.value;
    // `/x/.exec(text)`; child_process brings its own names in only in the forms read above.
    if (!python) return is(at + 1, ":") || (name === "globalThis" && is(at + 1, "."));
    if (name === "importlib") return /^(?:util|metadata|resources|machinery)$/u.test(tokens[is(at + 1, ".") ? at + 2 : at + 1]?.value ?? "") || (tokens[at].line !== tokens[at + 1]?.line && named(at - 1, "import"));
    if (/^__(?:name|file|doc|version|init|main|future|class|dict|enter|exit)__$/u.test(name)) return true;
    if (member) return (name === "executable" && of === "sys") || (name === "compile" && of === "re") || (name === "system" && of === "platform");
    // `getattr(args, "name")` with its name written out.
    const written = pieces(at + 2, partner.get(at + 1) ?? 0)[1];
    return /^[gs]etattr$/u.test(name) && is(at + 1, "(") && written?.[1] === written?.[0] + 1 && tokens[written[0]].type === "text" && /^\w+$/u.test(tokens[written[0]].value) && !PY_HIDES.test(tokens[written[0]].value);
  };
  // Functions of the project's other files, which may start what they are handed (`run("git", ["push"])`).
  const helpers = new Set();
  const helper = (from, to) => tokens.slice(from, to).forEach(({ type, value }, step) => {
    if (type === "name" && !/^(?:import|from|as|default|const|let|var|await|require)$/u.test(value) && !starts.has(value) && !read.has(from + step)) helpers.add(value);
  });
  const lineOf = (at) => {
    let from = at;
    while (from > 0 && tokens[from - 1].line === tokens[at].line) from -= 1;
    return from;
  };
  tokens.forEach((token, at) => {
    if (python && named(at, "import") && named(lineOf(at), "from")) helper(at + 1, is(at + 1, "(") ? partner.get(at + 1) : tokens.findIndex((other, index) => index >= at && tokens[index + 1]?.line !== token.line) + 1);
    if (python || token.type !== "text" || !/^[./]/u.test(token.value)) return;
    const end = named(at - 1, "from") ? at - 2 : named(at - 2, "require") && is(at - 1, "(") && is(at - 3, "=") ? at - 4 : null;
    if (end !== null) helper(is(end, "}") ? partner.get(end) : end, end + 1);
  });
  tokens.forEach((token, at) => {
    if (token.type !== "name" || read.has(at)) return;
    const member = is(at - 1, ".") || is(at - 1, "?.");
    if (python && modules.has(token.value) && !member) {
      const what = tokens[at + 2]?.value;
      if (!is(at + 1, ".") || !PY_NAMES.has(what)) fail();
      read.add(at + 2);
      if (PY_STARTS.has(what)) calls.push({ at, open: at + 3, what });
    } else if (python && token.value === "os" && is(at + 1, ".") && /^(?:system|popen)$/u.test(tokens[at + 2]?.value)) {
      read.add(at + 2);
      calls.push({ at, open: at + 3, what: "getoutput" });
    } else if (!python && !is(at + 1, ":") && !starts.has(token.value) && (/^(?:spawn|fork|spawnSync|execSync|execFile|execFileSync)$/u.test(token.value) || (token.value === "exec" && !member && is(at + 1, "(")))) fail();
    else if (!python && token.value === "require" && !member && !is(at + 1, "(") && !is(at + 1, ".") && !is(at + 1, ":")) fail();
    else if (!member && starts.has(token.value)) calls.push({ at, open: at + 1, what: starts.get(token.value) });
    // `/x/.exec(text)`, `db.execute(sql)`: child_process and subprocess come in by their own names only, as read above.
    else if (!member && helpers.has(token.value) && (is(at + 1, "(") || (is(at + 1, ".") && is(at + 3, "(")))) calls.push({ at, open: is(at + 1, "(") ? at + 1 : at + 3, what: "helper" });
    else if (harmless(at, token.value, member)) return;
    else if ((python ? PY_HIDES : JS_HIDES).test(token.value)) fail();
    else if (!python && token.value === "constructor" && member && (is(at + 1, "(") || is(at + 1, ".")) && !named(at + 2, "name")) fail();
    // A module or a member named at run time.
    else if (!python && (token.value === "require" || token.value === "import") && is(at + 1, "(") && !(tokens[at + 2]?.type === "text" && !tokens[at + 2].value.includes(UNKNOWN) && is(at + 3, ")")) && !(token.value === "import" && byPath(at + 2, partner.get(at + 1)))) fail();
    else if (!python && token.value === "process" && is(at + 1, "[")) fail();
  });

  if (calls.some(({ what }) => what !== "helper")) refuseLoaders(script, python, loads);
  const moved = tokens.some(({ type, value }) => type === "name" && /^f?chdir$/u.test(value));
  const found = new Set();
  const roots = new Set();
  const pending = [];
  for (const { at, open, what } of calls) {
    if (!is(open, "(")) fail();
    for (const env of envsAt(at)) {
      if (what !== "helper") pending.push(readCall({ at, open, what, env }));
      else handedOn(tokens[open - 1].value, argumentsOf(open, env).items());
    }
    if (pending.length > MAX_COMMANDS * 4) fail();
  }
  // What a helper is handed, when it reads as a command: `git(["push"])`, `run("npm", ["publish"])`, `run("git push")`.
  function handedOn(name, values) {
    const list = values.flatMap((value) => value.list ?? [value]);
    const text = list[0]?.word?.includes(" ") ? list[0].word : null;
    // `runGit("push")`, `exec_npm("publish")`: the program is in the helper's own name.
    const inName = name.split(/_|(?=[A-Z])/u).map((part) => part.toLowerCase()).find((part) => NAMED_IN.test(part));
    if (HANDED_ON.test(name)) pending.push({ list: [{ word: name }, ...list], folder: null });
    else if (inName && /^-|^[a-z][a-z-]*$/u.test(list[0]?.word ?? "") && !HANDED_ON.test(list[0].word)) pending.push({ list: [{ word: inName }, ...list], folder: null });
    else if (HANDED_ON.test(baseName((text ?? list[0]?.word)?.split(" ")[0]))) pending.push(text ? { text, at: list[0].at, folder: null } : { list, folder: null });
  }
  function readCall({ open, what, env }) {
    const { places, byName, items } = argumentsOf(open, env);
    const values = items();
    const options = python ? null : places.slice(1).map(([from, to]) => tokens.slice(from, to)).filter((part) => part[0]?.value !== "[");
    const has = (name) => (python ? byName.has(name) : options.some((part) => part.some(({ value }) => value === name)));
    if (python && (byName.has("executable") || byName.has("preexec_fn"))) fail();
    // Where it runs: here, in a known folder, or in one this reader does not know.
    let folder = moved ? { unknown: true, source: "" } : null;
    if (python && places.length > 1) fail();
    if (python && byName.has("cwd") && byName.get("cwd").source !== "None") folder = byName.get("cwd");
    if (!python) {
      const last = places.at(-1);
      const list = places[1] && valueOf(...places[1], env).list;
      if (places.length > (list ? 2 : 1) && last) {
        const [from] = last;
        if (!is(from, "{")) folder = valueOf(...last, env).missing ? null : { unknown: true, source: "" };
        else {
          for (const [start, end] of pieces(from + 1, partner.get(from))) {
            if (tokens[start].value === "cwd") folder = is(start + 1, ":") ? valueOf(start + 2, end, env) : valueOf(start, end, env);
            else if (is(start, "...") && !valueOf(start + 1, end, env).missing) folder = { unknown: true, source: "" };
          }
        }
      }
    }
    const asText = /^(?:exec|execSync|getoutput|getstatusoutput)$/u.test(what) || (python && has("shell") && byName.get("shell").source !== "False") || (!python && has("shell"));
    const first = (python && byName.get("args")) || values[0] || fail();
    if (!python && /^exec(?:Sync)?$/u.test(what) && has("shell")) fail();
    if (asText) {
      const parts = first.list ?? [first, ...(python || what.startsWith("exec") && !what.startsWith("execFile") ? [] : values[1]?.list ?? [])];
      return { text: parts.map((part) => part.word ?? UNKNOWN).join(" "), at: parts.flatMap(({ at = [] }) => at), folder };
    }
    let list;
    if (python) list = first.list ?? [first];
    else if (what === "fork") list = [{ word: "node" }, first, ...(values[1]?.list ?? (places[1] ? [{ unknown: true, spread: true }] : []))];
    else {
      // The second argument is a list, or the options; an unknown one can be either.
      const second = places[1] && !is(places[1][0], "{") ? values[1] : null;
      list = [first, ...(second?.list ?? (second && !second.missing ? [{ unknown: true, spread: true }] : []))];
    }
    // `shell` may stand in options this reader does not see: the words are then judged as shell text too.
    if (!python && what !== "fork" && !places.slice(1).every(([from, to]) => valueOf(from, to, env).list || valueOf(from, to, env).missing || (is(from, "{") && pieces(from + 1, to - 1).every(([start, end]) => !is(start, "...") || valueOf(start + 1, end, env).missing)))) {
      pending.push({ text: list.map((part) => part.word ?? UNKNOWN).join(" "), at: list.flatMap(({ at = [] }) => at), folder });
    }
    return { list, folder };
  }
  for (const { list, folder } of pending) {
    if (!list || baseName(list[0].word) !== "git") continue;
    const git = gitParts(list);
    const target = git.rest.slice(1).filter(({ word }) => !word?.startsWith("-")).at(-1);
    const made = target ?? git.folder ?? folder;
    if (git.verb === "init" && !(made?.word && existsSync(join(resolve(cwd ?? "/", made.word), ".git")))) roots.add(folderKey(made));
  }
  // The strings that name a file some call runs: the script may not name that file anywhere else and change it first.
  const runs = new Map();
  let others = false;
  for (const { list, text, at, folder } of pending) {
    let where = folder;
    let command = text;
    if (list && baseName(list[0].word) === "git") {
      const git = gitParts(list);
      if (git.folder) where = git.folder;
      const key = folderKey(where);
      if (git.verb === "init" || (OWN_REPO.test(git.verb ?? "") && key && roots.has(key))) continue;
      command = (git.folder ? [list[0], ...git.rest] : list).map(wordOf).join(" ");
    } else if (list) command = list.map(wordOf).join(" ");
    // Unknown words in the middle may be options or nothing at all (`["cargo", *flags, "publish"]`).
    if (list?.some(({ spread }, index) => spread && index < list.length - 1)) found.add(list.filter(({ spread }) => !spread).map(wordOf).join(" "));
    const words = list ?? text.split(/\s+/u).filter(Boolean).map((word) => ({ word, at }));
    const program = baseName(words[0]?.word);
    const operands = words.slice(1).filter(({ word }) => !word?.startsWith("-"));
    if (/[\0\r]/u.test(command) || CODE_UNKNOWN.test(command) || (RUNS_ARGUMENTS.test(program) && command.includes(UNKNOWN))) fail();
    // A shell or an interpreter without a file runs what it is fed, and so does xargs.
    if (/^(?:xargs|parallel|crontab|at|batch)$/u.test(program) || (program === "ssh" && operands.length < 2)) fail();
    for (const line of list ? [words.map(({ word }) => word ?? UNKNOWN)] : text.split(/&&|\|\||[;\n]/u).map((part) => part.split("|")[0].trim().split(/\s+/u))) if (isFed(line)) fail();
    if (RUNNERS.test(program) && !words.some(({ word }) => /^-(?:c|e|p|-eval|-print|m|-version)$/u.test(word ?? "")) && operands.length === 0) fail();
    // Where a recursive delete lands has to be known.
    if (where && where.word === undefined && /\brm\s(?:.*\s)?-(?:-recursive|\w*[rR])|\s-delete\b/u.test(command)) fail();
    if (RUNNERS.test(program) || MANAGERS.test(program) || words[0]?.word?.includes("/")) {
      for (const { word, at: places = [] } of [...(RUNNERS.test(program) ? operands.filter(({ word }, at) => at === 0 || /[./]/u.test(word ?? "")) : [words[0]]), ...(MANAGERS.test(program) ? [{ word: /make$/u.test(program) ? "akefile" : "package.json" }] : [])]) {
        if (word && !word.includes(UNKNOWN) && baseName(word)) runs.set(baseName(word), [...(runs.get(baseName(word)) ?? []), ...places]);
      }
    } else others = true;
    found.add(`${where ? `cd ${wordOf(where)}\n` : ""}${command}`);
    if (found.size > MAX_COMMANDS) fail();
  }
  // The same name handed to a write (`writeFileSync(p, …)`, `p.write_text(…)`), then run.
  const written = (at) => {
    let name = at;
    while (name > 0 && tokens[name - 1].line === tokens[at].line) name -= 1;
    name = /^(?:const|let|var)$/u.test(tokens[name].value) ? name + 1 : name;
    return is(name + 1, "=") && tokens.some((token, use) => token.type === "name" && token.value === tokens[name].value && use !== name
      && ((is(use + 1, ".") && WRITES.test(tokens[use + 2]?.value ?? "")) || (enclosing(use) > 0 && /^open$|write|append|copy|^cp|rename|link/iu.test(tokens[enclosing(use) - 1].value))));
  };
  if ([...runs.values()].some((places) => places.some(written))) fail();
  // A word that is not known may be any secret file the script names (`for (const f of [".env"]) cat(f)`).
  const secrets = [...new Set(tokens.filter(({ type, value }) => type === "text" && value.length < 200 && secret(value)).map(({ value }) => value))].slice(0, 4);
  for (const command of [...found]) if (PRINTS.test(command) && command.includes(UNKNOWN)) for (const name of secrets) found.add(command.replace(/"\$UNKNOWN"|\$UNKNOWN(?!\w)/gu, () => wordOf({ word: name })));
  for (const command of ownWork(script, python)) found.add(command);
  const writes = others || tokens.some(({ type, value }) => (type === "name" ? WRITES.test(value) : python && type === "text" && /^[rbt+]*[wax][bt+]*$/u.test(value)));
  const names = (text, name) => text.split(/[\s/'"=<>;&|()]+/u).some((piece) => piece === name || (name === "akefile" && /^(?:GNU)?makefile$/iu.test(piece)));
  if (writes && tokens.some(({ type, value }, at) => type === "text" && [...runs].some(([name, places]) => !places.includes(at) && names(value, name)))) fail();
  return [...found];
};
// What the script does itself to a file whose name it holds, as the shell command for it: `rmSync("../other")`,
// `open(".env")`. A file whose name is not known is most often one the script made, so it is left out.
const ownWork = ({ tokens, is, named, partner, valueOf, envsAt, pieces }, python) => tokens.flatMap(({ type, value: name }, at) => {
  const does = type === "name" && is(at + 1, "(") && (python ? PY_OWN : JS_OWN).find(([names]) => names.test(name));
  if (!does || (name === "remove" && !named(at - 2, "os")) || (python && named(at - 1, "def"))) return [];
  const member = is(at - 1, ".");
  const args = pieces(at + 2, partner.get(at + 1)).filter(([from]) => !is(from + 1, "="));
  // `Path(".env").read_text()`: the file stands before the dot.
  const before = python && member && /^(?:unlink|rmdir|(?:read|write)_\w+|open)$/u.test(name) && !named(at - 2, "os") && !named(at - 2, "io");
  const from = is(at - 2, ")") ? partner.get(at - 2) - 1 : at - 2;
  const files = before ? [[from, at - 1]] : args.slice(0, does[1] === "mv" || does[1] === "cp -r" ? 2 : 1);
  const mode = python && name === "open" ? tokens.slice(at + 2, partner.get(at + 1)).find(({ type: kind, value }) => kind === "text" && /^[rbt+]*[wax][bt+]*$/u.test(value)) : null;
  return envsAt(at).flatMap((env) => {
    const words = files.map(([start, end]) => valueOf(start, end, env).word);
    return words.length === 0 || words.some((word) => word === undefined || word.includes(UNKNOWN)) ? [] : [`${mode ? "tee" : does[1]} ${words.map(quoted).join(" ")}`];
  });
});
const JS_OWN = [[/^(?:rm|rmdir|unlink)(?:Sync)?$/u, "rm -rf"], [/^(?:readFile(?:Sync)?|createReadStream)$/u, "cat"], [/^(?:(?:write|append)File(?:Sync)?|createWriteStream)$/u, "tee"],
  [/^rename(?:Sync)?$/u, "mv"], [/^(?:cp|copyFile)(?:Sync)?$/u, "cp -r"]];
const PY_OWN = [[/^(?:rmtree|remove|unlink|rmdir)$/u, "rm -rf"], [/^(?:open|read_text|read_bytes)$/u, "cat"], [/^write_(?:text|bytes)$/u, "tee"], [/^(?:move|rename)$/u, "mv"], [/^(?:copy2?|copyfile|copytree)$/u, "cp -r"]];
// Programs that show, copy or send what is in a file.
const PRINTS = /(?:^|[\n;|&(]\s*)(?:\S*\/)?(?:cat|tac|nl|head|tail|less|more|bat|[efrz]?grep|rg|sed|g?awk|cut|sort|uniq|jq|yq|diff|cp|mv|install|tar|zip|gzip|base64|xxd|od|hexdump|strings|openssl|curl|wget|scp|rsync|source|\.)\s/u;
// An environment variable set to something that loads code or changes which programs run (`NODE_OPTIONS`, `PATH`).
const refuseLoaders = ({ tokens, is, named, partner, valueOf, pieces }, python, loads) => tokens.forEach(({ type, value: name }, at) => {
  // A name put together at run time: `env: { [k]: v }`, `env={k: v}`, `process.env[k] = v`.
  const computed = (from, to) => {
    const { word } = valueOf(from, to, new Map());
    if (word === undefined || word.includes(UNKNOWN) || loads(word, UNKNOWN)) fail();
  };
  if (/^(?:env|environ)$/iu.test(name) && type !== "mark") {
    const open = is(at + 1, ":") || is(at + 1, "=") ? at + 2 : null;
    if (is(at + 1, "[") && is(partner.get(at + 1) + 1, "=") && tokens[at + 2].type !== "text") computed(at + 2, partner.get(at + 1));
    if (open !== null && is(open, "{")) {
      for (const [from] of pieces(open + 1, partner.get(open))) {
        if (!python && is(from, "[") && is(partner.get(from) + 1, ":")) computed(from + 1, partner.get(from));
        else if (python && tokens[from].type === "name" && is(from + 1, ":")) computed(from, from + 1);
      }
    }
  }
  if (type === "mark" || !/^\w+$/u.test(name) || !loads(name, UNKNOWN)) return;
  const quoted = type === "text";
  const argument = is(at - 1, "(") || is(at - 1, ",");
  const start = is(at + 1, ":") || (is(at + 1, "=") && (is(at - 1, ".") || (python && argument))) ? at + 2
    : quoted && is(at + 1, "]") && is(at + 2, "=") ? at + 3
      : quoted && is(at - 1, "(") && is(at + 1, ",") && !/^(?:get|getenv|pop|has)$/u.test(tokens[at - 2]?.value ?? "") ? at + 2 : null;
  if (start === null) return;
  let row = start + 1;
  while (row < tokens.length && tokens[row].line === tokens[start]?.line) row += 1;
  const [[from, to] = [start, start]] = pieces(start, row);
  let end = from;
  for (let depth = 0; end < to && !(depth === 0 && /^[;)}\]]$/u.test(tokens[end].type === "mark" ? tokens[end].value : "")); end += 1) {
    if (is(end, "(") || is(end, "[") || is(end, "{")) depth += 1;
    else if (is(end, ")") || is(end, "]") || is(end, "}")) depth -= 1;
  }
  const spelled = tokens.slice(from, end).map(({ value }) => value).join("");
  const { word } = valueOf(from, end, new Map());
  // Handed on as it is, emptied, or switched off.
  const kept = /^(?:process\.env\.|os\.environ\[|os\.environ\.get\()(\w+)[\])]?$/u.exec(spelled)?.[1] === name || /^(?:undefined|None)$/u.test(spelled);
  if (!kept && word !== "" && word !== "/dev/null" && (word === undefined || word.includes(UNKNOWN) || loads(name, word))) fail();
});
const SAME_ANSWER = /^(?:join|resolve|String|str|Path|dirname|realpathSync|realpath|abspath|normalize|fileURLToPath|fspath|cwd|getcwd|tmpdir|gettempdir|mkdtempSync|mkdtemp|TemporaryDirectory)$/u;
// Calls that read a list they are handed and leave it as it is.
const READS_LIST = /^(?:exec|execSync|execFile|execFileSync|spawn|spawnSync|fork|run|call|check_call|check_output|Popen|log|error|warn|info|print|len|String|str|repr|stringify|dumps|join|isArray|list|tuple|set|sorted|Set|equal|deepEqual|strictEqual|deepStrictEqual|write|includes|test)$/u;
// A program that runs the text on its input, which this reader does not follow.
const isFed = ([first, ...args]) => {
  const program = baseName(first);
  const plain = args.filter((word) => !word.startsWith("-"));
  if (/^(?:ed|ex|red|psql|mysql|gdb|lldb|bc|m4)$/u.test(program)) return true;
  if (program === "sqlite3") return plain.length < 2;
  if (/^g?make$/u.test(program)) return args.some((word, at) => /^(?:-[A-Za-z]*f-|--(?:make)?file=-)$/u.test(word) || (/^(?:-[A-Za-z]*f|--(?:make)?file)$/u.test(word) && args[at + 1] === "-"));
  if (program === "ssh") return SHELL.test(baseName(plain.at(-1)));
  if (program === "docker" || program === "podman") return args.some((word) => /^(?:-[a-z]*i[a-z]*|--interactive)$/u.test(word));
  if (SHELL.test(program)) return !args.some((word) => /^-[A-Za-z]*c/u.test(word)) && args.some((word) => /^-[A-Za-z]*[si][A-Za-z]*$/u.test(word));
  return /^(?:python[\d.]*|node|nodejs|bun|deno)$/u.test(program) && args.some((word) => /^(?:-[A-Za-z]*i|--interactive|-)$/u.test(word));
};
const SHELL = /^(?:ba|z|da|k)?sh$/u;
const NAMED_IN = /^(?:git|gh|npm|pnpm|yarn|npx|cargo|twine|docker|sudo)$/u;
const HANDED_ON = /^(?:git|gh|npm|pnpm|yarn|npx|cargo|twine|docker|sudo|doas|security|printenv|env|pass|op|aws|gcloud|vault|defaults|rm|curl|wget|scp|rsync|(?:ba|z|da|k)?sh)$/u;
const WRITES = /write|append|copy|^cp|rename|^mv|move|link|dump|save|extract|unpack|createWriteStream|chmod/iu;
const RUNNERS = /^(?:python[\d.]*|node|nodejs|bun|deno|tsx|ts-node|perl|ruby|php|lua\w*|osascript|(?:ba|z|da|k)?sh)$/u;
const MANAGERS = /^(?:npm|pnpm|yarn|bun|g?make)$/u;
// Programs that run what their arguments say, and flags whose value is code: an unknown word there is an unknown program.
const RUNS_ARGUMENTS = /^(?:ssh|osascript|g?make|just|npx|bunx|xargs|env|nohup|time|nice|parallel|watch|expect|script|docker|find|awk|gawk|sudo|exec|command|eval)$/u;
const CODE_UNKNOWN = /\s(?:-[A-Za-z]*[ce]|--eval|--print|--exec|--command)[\s=]+"?[^"]*\$UNKNOWN/u;
const baseName = (word) => String(word ?? "").split("/").at(-1);
