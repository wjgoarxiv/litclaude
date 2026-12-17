// Judge a Bash line by what each command in it does, not by how it is spelled.
// The line is tokenized like a POSIX shell, flat `for` loops are unrolled, a flat `while|until` wait loop is
// read once and may hold only reads, globs are expanded
// against the file system, and every simple command is then judged on its own:
//   - a command with no file effect (date, ps, docker ps, echo, test, node --check) passes when every
//     path it names passes the injected `targets(cwd, words, "read")` check;
//   - a known local step (git switch -c, git mv onto a new path) passes the same check with "write";
//   - an output redirect needs "write" on a new target; `2>&1` and `2>/dev/null` are free;
//   - anything else goes to the injected `strict(command, cwd)` classifier, so every refusal the
//     guard has today still holds.
// Any form this file does not read ($(...), backticks, ${...}, here-docs, subshells, background
// `&`, a backslash outside quotes, `~`, an unbound variable, nested or other compound commands)
// returns null and the caller keeps its own verdict.
import { lstatSync, readdirSync, statSync } from "node:fs";
import { resolve } from "node:path";

const OPS = ["&&", "||", ";", "|", "\n"];

// Tokens: { word, glob, vars } or { op } or { redirect }. Null on a form not read here.
export const tokenize = (line) => {
  const out = [];
  let cur = null;
  let quote = null;
  const push = () => { if (cur) out.push({ word: cur.text, glob: cur.glob, vars: cur.vars }); cur = null; };
  const start = () => (cur ??= { text: "", glob: "", vars: false });
  for (let i = 0; i < line.length; i += 1) {
    const ch = line[i];
    const next = line[i + 1];
    if (quote === "'") {
      if (ch === "'") quote = null; else { cur.text += ch; cur.glob += escapeGlob(ch); }
      continue;
    }
    if (quote === '"') {
      if (ch === '"') { quote = null; continue; }
      if (ch === "`" || (ch === "$" && (next === "(" || next === "{"))) return null;
      if (ch === "\\" && /[$`"\\]/u.test(next ?? "")) { cur.text += next; cur.glob += escapeGlob(next); i += 1; continue; }
      // `$?` is the last exit status, a number: it names no file and runs nothing.
      if (ch === "$" && next === "?") { cur.text += "0"; cur.glob += "0"; i += 1; continue; }
      if (ch === "$") {
        const name = /^\$([A-Za-z_][A-Za-z0-9_]*)/u.exec(line.slice(i));
        if (!name) return null;
        cur.text += `\u0000${name[1]}\u0000`; cur.glob += `\u0000${name[1]}\u0000`; cur.vars = true; i += name[0].length - 1;
        continue;
      }
      cur.text += ch; cur.glob += escapeGlob(ch);
      continue;
    }
    if (ch === " " || ch === "\t") { push(); continue; }
    if (ch === "'" || ch === '"') { start(); quote = ch; continue; }
    // A whole word `{}` (find's `-exec … {} +` placeholder) expands to nothing else in bash or zsh.
    if (ch === "{" && next === "}" && !cur && /^(?:[ \t;|&\n]|$)/u.test(line.slice(i + 2))) { start(); cur.text += "{}"; cur.glob += "{}"; i += 1; continue; }
    if (ch === "\\" || ch === "`" || ch === "(" || ch === ")" || ch === "~" || ch === "#" || ch === "{" || ch === "}") return null;
    // zsh, the shell Claude Code may run: `=cmd` at a word's start expands to a program path, `^` is a
    // negated glob, `!` a history or negation form.
    // A word made only of `=` (a `======` divider line) names no program.
    if (ch === "^" || ch === "!" || (ch === "=" && !cur && !/^=+(?=[ \t;|&\n]|$)/u.test(line.slice(i)))) return null;
    if (ch === "$" && next === "?") { start(); cur.text += "0"; cur.glob += "0"; i += 1; continue; }
    if (ch === "$") {
      const name = /^\$([A-Za-z_][A-Za-z0-9_]*)/u.exec(line.slice(i));
      if (!name) return null;
      start(); cur.text += `\u0000${name[1]}\u0000`; cur.glob += `\u0000${name[1]}\u0000`; cur.vars = true; i += name[0].length - 1;
      continue;
    }
    if (ch === "&" && next === "&") { push(); out.push({ op: "&&" }); i += 1; continue; }
    if (ch === "&") return null;
    if (ch === "|" && next === "|") { push(); out.push({ op: "||" }); i += 1; continue; }
    if (ch === "|" || ch === ";" || ch === "\n") { push(); out.push({ op: ch }); continue; }
    if (ch === "<" && next === "<") return null;
    if (ch === ">" || ch === "<") {
      // An fd number right before a redirect belongs to it (2>, 2>>, 2>&1).
      let fd = "";
      if (cur && /^\d$/u.test(cur.text) && !cur.vars) { fd = cur.text; cur = null; }
      push();
      let op = ch;
      if (next === ">" && ch === ">") { op = ">>"; i += 1; }
      if (line[i + 1] === "&") {
        const m = /^&(\d)/u.exec(line.slice(i + 1));
        if (!m) return null;
        out.push({ redirect: `${fd}${op}&${m[1]}` }); i += 1 + m[1].length; continue;
      }
      out.push({ redirect: `${fd}${op}` });
      continue;
    }
    start(); cur.text += ch; cur.glob += ch;
  }
  if (quote) return null;
  push();
  // Keep a glob pattern only on words that still hold a bare * ? or [ outside quotes.
  return out.map((t) => (t.word === undefined ? t : { ...t, glob: /(?<!\\)[*?[]/u.test(t.glob) ? t.glob : null }));
};
const escapeGlob = (ch) => (/[*?[\]\\]/u.test(ch) ? `\\${ch}` : ch);

// Simple commands, each { words, redirects, expanded, loop? }, after loops are unrolled. Null on a
// compound form other than a flat `for NAME in ...; do ...; done` or a flat wait loop
// `while|until <list>; do <list>; done`, whose commands are marked `loop` (the caller lets them only read).
// Words are expanded from the folder the last plain `cd <dir>` named, as the shell would.
// A line's own assignments (`export NAME=value`, a bare `NAME=value` statement) bind `$NAME` for the commands after them;
// such a command is returned with `assign: [[name, value], ...]` for the caller to judge.
const ASSIGNMENT_WORD = /^([A-Za-z_][A-Za-z0-9_]*)=(.*)$/su;
export const commands = (tokens, startCwd) => {
  const out = [];
  const globals = {};
  let i = 0;
  let cwd = startCwd;
  let looping = false;
  const atOp = () => tokens[i]?.op;
  const readSimple = (bound) => {
    const words = [];
    const redirects = [];
    const scope = bound ? { ...globals, ...bound } : globals;
    // `expanded`: a loop or a glob chose this command's operands, so one line may touch many files.
    let expanded = Boolean(bound);
    while (i < tokens.length && !atOp()) {
      const t = tokens[i];
      if (t.glob) expanded = true;
      if (t.redirect) {
        if (/&\d$/u.test(t.redirect)) { redirects.push({ op: t.redirect, target: null }); i += 1; continue; }
        const target = tokens[i + 1];
        if (!target || target.word === undefined) return null;
        const [value] = expandWord(target, scope, cwd) ?? [];
        if (value === undefined) return null;
        redirects.push({ op: t.redirect, target: value }); i += 2; continue;
      }
      const values = expandWord(t, scope, cwd);
      if (!values) return null;
      words.push(...values); i += 1;
    }
    return { words, redirects, expanded };
  };
  const skipTo = (word) => { while (i < tokens.length && tokens[i].word !== word) i += 1; return i < tokens.length; };
  const readList = (bound, until) => {
    while (i < tokens.length) {
      while (OPS.includes(atOp())) i += 1;
      if (i >= tokens.length) return true;
      const head = tokens[i].word;
      if (until && head === until) return true;
      if ((head === "while" || head === "until") && !bound && !until && !looping) {
        looping = true;
        const first = out.length;
        i += 1;
        if (!readList(null, "do") || tokens[i]?.word !== "do") return false;
        i += 1;
        if (!readList(null, "done") || tokens[i]?.word !== "done") return false;
        i += 1;
        looping = false;
        for (const simple of out.slice(first)) simple.loop = true;
        continue;
      }
      if (["if", "then", "else", "elif", "fi", "while", "until", "case", "esac", "function", "select", "do", "done"].includes(head)) return false;
      if (head === "for") {
        if (bound || looping) return false;
        const name = tokens[i + 1]?.word;
        if (!/^[A-Za-z_]\w*$/u.test(name ?? "") || tokens[i + 2]?.word !== "in") return false;
        i += 3;
        const items = [];
        while (i < tokens.length && !atOp()) { const v = expandWord(tokens[i], globals, cwd); if (!v) return false; items.push(...v); i += 1; }
        while (OPS.includes(atOp())) i += 1;
        if (tokens[i]?.word !== "do") return false;
        i += 1;
        const bodyStart = i;
        for (const item of items.length ? items : [null]) {
          i = bodyStart;
          if (item === null) { if (!skipTo("done")) return false; break; }
          if (!readList({ [name]: item }, "done")) return false;
        }
        if (tokens[i]?.word !== "done") return false;
        i += 1;
        continue;
      }
      const piped = tokens[i - 1]?.op === "|";
      const simple = readSimple(bound);
      if (!simple) return false;
      const named = simple.words[0] === "export" ? simple.words.slice(1) : simple.words;
      if (named.length && !simple.redirects.length && named.every((word) => ASSIGNMENT_WORD.test(word))) {
        if (bound || looping || piped) return false;
        simple.assign = named.map((word) => ASSIGNMENT_WORD.exec(word).slice(1, 3));
        for (const [name, value] of simple.assign) globals[name] = value;
      }
      if (piped) simple.pipedFrom = out.at(-1) ?? null;
      if (simple.words.length) out.push(simple);
      if (simple.words[0] === "cd" && simple.words.length === 2) cwd = resolve(cwd, simple.words[1]);
    }
    return !until;
  };
  return readList(null, null) ? out : null;
};

// A word's values: variables substituted from `bound`, then an unquoted glob expanded. An unbound
// variable gives null. A glob with no match keeps its literal text (as bash does).
const expandWord = (token, bound, cwd) => {
  if (token.word === undefined) return null;
  const sub = (text) => text.replace(/\u0000(\w+)\u0000/gu, (_, n) => (bound && Object.hasOwn(bound, n) ? bound[n] : "\u0001"));
  const text = sub(token.word);
  if (text.includes("\u0001")) return null;
  if (!token.glob) return [text];
  const pattern = sub(token.glob);
  if (pattern.includes("\u0001")) return null;
  let hits;
  try { hits = globExpand(pattern, cwd); } catch { return null; }
  // A file whose name starts with `-` would reach the command as a flag.
  if (hits.some((hit) => hit.startsWith("-"))) return null;
  if (hits.length) return hits;
  // No match: bash passes the word unchanged, so it is judged as that literal word, marked as unmatched.
  return text.startsWith("-") ? [text] : [`\u0002${text}`];
};
const segmentRegex = (seg) => new RegExp(`^${seg.replace(/\\(.)|([*?])|([.+^${}()|\]\\/])|(\[)/gu, (m, esc, wild, special, open) => {
  if (esc) return esc.replace(/[.*+?^${}()|[\]\\]/gu, "\\$&");
  if (wild === "*") return "[^/]*";
  if (wild === "?") return "[^/]";
  if (special) return `\\${special}`;
  if (open) return "[";
  return m;
})}$`, "u");
const globExpand = (pattern, cwd) => {
  const parts = pattern.split("/").filter((p, k) => p || k === 0);
  let paths = [pattern.startsWith("/") ? "/" : ""];
  const join2 = (p, name) => (p ? (p.endsWith("/") ? p + name : `${p}/${name}`) : name);
  for (const part of parts) {
    if (part === "") continue;
    const next = [];
    for (const p of paths) {
      if (!/(?<!\\)[*?[]/u.test(part)) { next.push(join2(p, part.replace(/\\(.)/gu, "$1"))); continue; }
      let names = [];
      try { names = readdirSync(resolve(cwd, p || ".")); } catch { names = []; }
      const re = segmentRegex(part);
      // As in bash, a dot file matches only a part that itself starts with a dot (`.e*` finds `.env`).
      for (const name of names.sort()) if ((!name.startsWith(".") || part.startsWith(".")) && re.test(name)) next.push(join2(p, name));
    }
    paths = next;
  }
  const isDir = (p) => { try { return statSync(resolve(cwd, p)).isDirectory(); } catch { return false; } };
  const present = (p) => { try { statSync(resolve(cwd, p)); return true; } catch { return false; } };
  const trailingSlash = pattern.endsWith("/");
  return paths.filter(present).filter((p) => !trailingSlash || isDir(p)).map((p) => (trailingSlash ? `${p}/` : p));
};

// --- what each simple command does -------------------------------------------------------------
const unglob = (w) => (w.startsWith("\u0002") ? w.slice(1) : w);
const exists = (p) => { try { statSync(p); return true; } catch { return false; } };
const isPathish = (w, cwd) => w.startsWith("\u0002") || w.includes("/") || exists(resolve(cwd, w));
const operands = (args) => {
  const out = [];
  let ended = false;
  for (const a of args) { if (!ended && a === "--") { ended = true; continue; } if (ended || !a.startsWith("-") || a === "-") out.push(a); }
  return out;
};
// `--name=value` flags whose value is a path are read too.
const flagPaths = (args, cwd) => args.filter((a) => /^--[\w-]+=/u.test(a)).map((a) => a.slice(a.indexOf("=") + 1)).filter((v) => isPathish(v, cwd));

// A write target that is undone by deleting it: nothing (not even a dangling link) sits there yet,
// and no part of its path is `.git`.
const freshTarget = (cwd, target) => {
  const full = resolve(cwd, target);
  if (full.split(/[\\/]/u).includes(".git")) return false;
  try { lstatSync(full); return false; } catch { return true; }
};
const plainFile = (cwd, target) => {
  const full = resolve(cwd, target);
  if (full.split(/[\\/]/u).includes(".git")) return false;
  try { return lstatSync(full).isFile(); } catch { return false; }
};
const DESTRUCTIVE = new Set(["rm", "rmdir", "unlink", "mv", "truncate", "shred", "dd", "chmod", "chown", "ln", "git"]);
// `docker inspect` and `docker logs` can print a container's secrets, so they are not here.
const DOCKER_READ = new Set(["ps", "images", "version", "info", "stats"]);

// `sed -i` edits files the way the Edit tool does. Its script may hold only `s`, `y`, `d` and `p` commands, with addresses
// and the `g I i p <n>` flags: no `w` or `r` (another file), no `e` (a program). The files must already be plain files.
// Returns the files, or null when this is not such a call (a `sed -n` print goes to the reader rules).
const sedScriptSafe = (s) => {
  const address = /^(?:\d+|\$|\/(?:\\.|[^\\/])*\/)(?:,(?:\d+|\$|\/(?:\\.|[^\\/])*\/))?/u;
  let k = 0;
  while (k < s.length) {
    while (/[\s;]/u.test(s[k] ?? "")) k += 1;
    if (k >= s.length) return true;
    k += address.exec(s.slice(k))?.[0].length ?? 0;
    while (s[k] === " ") k += 1;
    const c = s[k];
    if (c === "d" || c === "p") { k += 1; continue; }
    if (c !== "s" && c !== "y") return false;
    const d = s[k + 1];
    if (!d || /[\s\\]/u.test(d)) return false;
    k += 2;
    for (let part = 0; part < 2; part += 1) {
      while (k < s.length && s[k] !== d) k += s[k] === "\\" ? 2 : 1;
      if (s[k] !== d) return false;
      k += 1;
    }
    if (c === "s") k += /^[gIip0-9]*/u.exec(s.slice(k))[0].length;
    if (k < s.length && !/[\s;]/u.test(s[k])) return false;
  }
  return true;
};
const inPlaceSedFiles = (args, cwd) => {
  let inPlace = false;
  const scripts = [];
  const files = [];
  for (let k = 0; k < args.length; k += 1) {
    const a = args[k];
    if (a === "-i" || a === "--in-place") { inPlace = true; if (args[k + 1] === "") k += 1; continue; }
    if (/^-i[\w.~-]+$/u.test(a) || /^--in-place=[\w.~-]*$/u.test(a)) { inPlace = true; continue; }
    if (a === "-E" || a === "-r" || a === "--regexp-extended") continue;
    if (a === "-e" || a === "--expression") { if (args[k + 1] === undefined) return null; scripts.push(args[k + 1]); k += 1; continue; }
    if (a.startsWith("-") || a.startsWith("\u0002")) return null;
    if (scripts.length === 0 && files.length === 0) scripts.push(a);
    else files.push(a);
  }
  if (!inPlace || !scripts.length || !files.length || !scripts.every(sedScriptSafe)) return null;
  return files.every((file) => { try { return lstatSync(resolve(cwd, file)).isFile(); } catch { return false; } }) ? files : null;
};

// { read: [paths] } | { write: [paths] } | { free: true } | null (not a known reader or step)
export const meaningOf = (words, cwd) => {
  const [cmd, ...args] = words.map(unglob);
  const raw = words.slice(1);
  const paths = (list) => [...list.filter((w) => isPathish(w, cwd)).map(unglob), ...flagPaths(args, cwd)];
  // File readers (cat, grep, find, sort, jq, ...) are not here: the guard's own reader allowlists judge
  // each of them, flag by flag, once this file has taken the line apart.
  switch (cmd) {
    case "echo": case "printf": case "true": case "false": case "pwd": case "which": case "basename": case "dirname":
    case "sleep": case "whoami": case "uname": case "id": case "hostname":
      return { free: true };
    case "test": case "[":
      return { read: paths(args.filter((a) => !a.startsWith("-") && a !== "]" && a !== "!")) };
    case "date":
      return args.every((a) => a === "-u" || a.startsWith("+") || /^-[uR]+$/u.test(a)) ? { free: true } : null;
    case "ps":
      // `e` (BSD, no dash) and `-E` print each process's environment.
      return args.some((a) => (!a.startsWith("-") && a.includes("e")) || /^-[a-zA-Z]*E/u.test(a)) ? null : { free: true };
    case "docker":
      if (args[0] === "system" && args[1] === "df" && args.length === 2) return { free: true };
      return DOCKER_READ.has(args[0]) ? { free: true } : null;
    case "git":
      // A git read goes to the guard's own git reader, which knows every flag that writes, runs a program
      // or leaves the checkout (`--git-dir=/etc`, `describe --dirty`, `diff --no-index`). Only the two
      // local steps below are judged here.
      if ((args[0] === "switch" && (args[1] === "-c" || (args.length === 2 && !args[1].startsWith("-")))) || (args[0] === "checkout" && args[1] === "-b")) return { write: ["."] };
      if (args[0] === "mv") {
        // git refuses to overwrite without -f; the destination must also be new and outside .git.
        const ops = operands(raw.slice(1)).map(unglob);
        if (args.some((a) => /^-[a-z]*f|^--force$/u.test(a)) || ops.length < 2 || !freshTarget(cwd, ops.at(-1))) return null;
        return { write: ops };
      }
      return null;
    case "node":
      return args[0] === "--check" && args.length === 2 ? { read: [args[1]] } : null;
    case "cat":
      // With no file `cat` copies its input (a here-doc or a pipe) to its output; with files the reader rules judge it.
      return args.every((a) => a === "-" || /^-[nsbvetAE]+$/u.test(a)) ? { free: true } : null;
    case "sed": {
      const files = inPlaceSedFiles(raw, cwd);
      return files ? { write: files } : null;
    }
    default:
      return null;
  }
};

/**
 * Classify a Bash line by meaning. `targets(cwd, words, action)` returns `{ denied }` or a target
 * object; `strict(command, cwd)` is the guard's own classifier for the commands not read here.
 * Returns `{ chain }`, `{ denied }`, or null when the line holds a form not read here.
 */
export const classifyByMeaning = (line, cwd, { targets, strict, assign = () => null }) => {
  const tokens = tokenize(line);
  if (!tokens) return null;
  // A `cd` in a pipe runs in a subshell, and one after `||` may not run at all, so the guard would judge later paths from
  // the wrong folder: neither is read. A `cd` is judged only onto a folder that exists, so it does not fail and a `;`
  // after it runs where it went.
  const cdAt = tokens.flatMap((t, k) => (t.word === "cd" && (k === 0 || tokens[k - 1].op !== undefined || tokens[k - 1].word === "do") ? [k] : []));
  for (const k of cdAt) {
    const before = tokens[k - 1]?.op;
    const after = tokens.slice(k).find((t) => t.op !== undefined)?.op;
    if (before === "|" || before === "||" || after === "|" || tokens[k - 1]?.word === "do") return null;
  }
  const list = commands(tokens, cwd);
  if (!list || list.length === 0 || list.length > 32) return null;
  const chain = [];
  // A wait loop's commands only read: a step that writes, runs a program or redirects output is refused there.
  const loopDenied = { denied: "a while or until loop may only read" };
  const readsOnly = (r) => (r.chain ? r.chain.every(readsOnly) : !r.control && (r.action === "read" || r.action === "vcs-read"));
  const literal = (list) => list.map(unglob).map((w) => (/^[\w@%+=:,./-]+$/u.test(w) ? w : `'${w.replaceAll("'", "'\\''")}'`)).join(" ");
  for (const { words, redirects, expanded, loop, assign: assigned, pipedFrom } of list) {
    if (words[0].startsWith("\u0002")) return null;
    // An assignment the guard allows as a command prefix may also stand alone; a value that names a path is a target.
    if (assigned) {
      for (const [name, value] of assigned) {
        const paths = assign(name, value);
        if (!paths) return null;
        if (!paths.length) continue;
        const r = targets(cwd, paths, "write");
        if (r.denied) return r;
        chain.push(r);
      }
      continue;
    }
    // `xargs <reader>` reads the files a lister before it in the pipe printed (find, ls, git ls-files, grep -l), which
    // lie under the folders that lister was allowed to read. Its reader must pass the reader rules on its own.
    if (words[0] === "xargs") {
      const lister = pipedFrom?.words ?? [];
      const lists = lister[0] === "find" || lister[0] === "ls" || (lister[0] === "git" && lister[1] === "ls-files")
        || ((lister[0] === "grep" || lister[0] === "rg") && lister.slice(1).some((a) => /^-[A-Za-z]*[lL][A-Za-z]*$|^--files(?:-with(?:out)?-match(?:es)?)?$/u.test(a)));
      let k = 1;
      while (k < words.length && words[k].startsWith("-")) {
        if (/^-[0rt]+$|^--(?:null|no-run-if-empty)$|^-[nLP]\d+$/u.test(words[k])) k += 1;
        else if (/^-[nLP]$/u.test(words[k]) && /^\d+$/u.test(words[k + 1] ?? "")) k += 2;
        else return null;
      }
      const inner = words.slice(k);
      if (!lists || !inner.length || loop || DESTRUCTIVE.has(unglob(inner[0]).split("/").pop())) return null;
      const r = strict(literal([...inner, "."]), cwd);
      if (r.denied || !readsOnly(r)) return null;
      chain.push(r);
      continue;
    }
    // `cd <dir>` moves where the next commands' paths start. Only a plain folder word is read here; zsh's
    // `cd +1`, `cd -` and a two-word `cd old new` are not.
    if (words[0] === "cd") {
      if (words.length !== 2 || redirects.length || expanded || loop || /^[-+\u0002]/u.test(words[1])) return null;
      const r = strict(`cd '${words[1].replaceAll("'", "'\\''")}'`, cwd);
      if (r.denied) return r;
      chain.push(r);
      cwd = resolve(cwd, words[1]);
      continue;
    }
    // A delete, move or mode change whose files a loop or glob picked is never judged here.
    if (expanded && DESTRUCTIVE.has(unglob(words[0]).split("/").pop())) return { denied: "bulk destructive Bash command" };
    for (const { op, target } of redirects) {
      if (target === null || target === "/dev/null") continue;
      if (op.includes("<")) { const r = targets(cwd, [unglob(target)], "read"); if (r.denied) return r; chain.push(r); continue; }
      if (loop) return loopDenied;
      // Output goes to a new file, or to a plain file inside the write grant the way the Write tool would (no link, nothing
      // under `.git`); the guard's protected-path rules still judge the target.
      if (!freshTarget(cwd, unglob(target)) && !plainFile(cwd, unglob(target))) return { denied: "redirect onto an existing path" };
      const r = targets(cwd, [unglob(target)], "write");
      if (r.denied) return r;
      chain.push(r);
    }
    const meaning = meaningOf(words, cwd);
    if (meaning?.free) continue;
    if (meaning?.read || meaning?.write) {
      if (loop && meaning.write) return loopDenied;
      for (const action of ["read", "write"]) {
        if (!meaning[action]) continue;
        const r = targets(cwd, meaning[action].length ? meaning[action] : ["."], action);
        if (r.denied) return r;
        chain.push(r);
      }
      continue;
    }
    // Not a known reader or step: the guard's own rules decide, on the literal words.
    // A glob that matched nothing is judged as its literal word; a step that deletes, moves or
    // changes modes never is.
    if (words.some((w) => w.startsWith("\u0002")) && DESTRUCTIVE.has(unglob(words[0]).split("/").pop())) return { denied: "unverified path-bearing Bash argument" };
    let r = strict(literal(words), cwd);
    // An unmatched path names no file, so `ls src/*/` reads what `ls` reads without it.
    if (r.denied && words.some((w) => w.startsWith("\u0002"))) {
      const kept = words.filter((w) => !w.startsWith("\u0002"));
      const retry = strict(literal(kept), cwd);
      if (!retry.denied) r = retry;
    }
    if (r.denied) return r;
    if (loop && !readsOnly(r)) return loopDenied;
    chain.push(r);
  }
  return { chain };
};
