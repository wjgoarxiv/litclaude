// `lit prune`: a read-only, ablation-style report of the agent-facing text a session loads. It reads the
// project's CLAUDE.md, AGENTS.md and rules files plus the user's own CLAUDE.md, estimates their tokens,
// flags lines that restate the code or that a test or lint could hold, and suggests an A/B/C check for
// the rest. This module only reads: it has no write call, and the hook and CLI print what it returns.
import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import { homedir } from "node:os";
import { isAbsolute, join, relative, resolve, sep } from "node:path";

import { findProjectRoot } from "./rules/project-root.mjs";

export const PRUNE_PROMPT = "lit prune";
export const isPrunePrompt = (prompt) => typeof prompt === "string"
  && prompt.trim().replace(/\s+/gu, " ").toLowerCase() === PRUNE_PROMPT;

const PROJECT_FILES = ["CLAUDE.md", "CLAUDE.local.md", ".claude/CLAUDE.md", "AGENTS.md", "GEMINI.md", ".cursorrules", ".github/copilot-instructions.md"];
const PROJECT_DIRS = [[".claude/rules", /\.md$/u], [".github/instructions", /\.md$/u], [".cursor/rules", /\.mdc?$/u]];
const MAX_FILES = 30;
const MAX_FILE_BYTES = 256 * 1024;
const SHOWN_PER_KIND = 5;
const LINE_CHARS = 90;

const CJK = /[\p{Script=Han}\p{Script=Hangul}\p{Script=Hiragana}\p{Script=Katakana}]/u;
/** A tokenizer-free estimate: one token per CJK character, one per four other characters. */
export const estimateTokens = (text) => {
  let cjk = 0;
  let other = 0;
  for (const ch of String(text ?? "")) {
    if (CJK.test(ch)) cjk += 1;
    else other += 1;
  }
  return cjk + Math.ceil(other / 4);
};

const TREE = /[├└│]/u;
const RULE_WORD = /\b(?:always|never|must|should|do not|don't|use|prefer|avoid|no|keep)\b/iu;
const LINT_TOPIC = /\b(?:indent(?:ation|ed)?|tabs?|semicolons?|(?:single|double) quotes?|trailing (?:whitespace|commas?)|line length|\d+ (?:characters|chars|columns|lines)|import order|sort(?:ed)? imports|camelCase|snake_case|kebab-case|PascalCase|console\.log|unused (?:imports?|variables?)|type annotations?|prettier|eslint|biome|ruff|black|gofmt|rustfmt|lint(?:er|ing)?|format(?:ter|ting)?)\b|console\.log/iu;
const SCRIPT_CALL = /^(?:npm|pnpm|yarn|bun)(?: run)? ([\w:.-]+)/u;

const packageScripts = (root) => {
  try {
    const scripts = JSON.parse(readFileSync(join(root, "package.json"), "utf8")).scripts;
    return scripts && typeof scripts === "object" ? new Set(Object.keys(scripts)) : new Set();
  } catch {
    return new Set();
  }
};

// Why a line repeats what the repo already says, or null. A file path counts only in a list item or
// table row, where the line is an index of the repo; in running prose it is usually an instruction.
const restatement = (text, root, scripts) => {
  if (TREE.test(text)) return "folder tree";
  const indexLine = /^(?:[-*+]|\d+\.|\|)\s/u.test(text);
  for (const [, token] of text.matchAll(/`([^`\n]+)`/gu)) {
    const script = SCRIPT_CALL.exec(token.trim());
    if (script && scripts.has(script[1])) return "package.json script";
    if (!indexLine || !/[/.]/u.test(token) || isAbsolute(token) || /\s/u.test(token.trim())) continue;
    const target = resolve(root, token.trim());
    if ((target === root || target.startsWith(`${root}${sep}`)) && existsSync(target)) return "file the repo has";
  }
  return null;
};

const lintable = (text) => RULE_WORD.test(text) && LINT_TOPIC.test(text);

const analyse = (text, root, scripts) => {
  const restates = [];
  const lint = [];
  const sections = [];
  let rest = 0;
  let section = null;
  let fenced = false;
  text.split(/\r?\n/u).forEach((raw, index) => {
    const line = index + 1;
    const trimmed = raw.trim();
    if (/^(?:```|~~~)/u.test(trimmed)) {
      fenced = !fenced;
      return;
    }
    if (!fenced && /^#{1,6}\s/u.test(trimmed)) {
      section = { heading: trimmed.slice(0, LINE_CHARS), line, tokens: 0, lines: 0 };
      sections.push(section);
      return;
    }
    if (!trimmed) return;
    if (section) {
      section.tokens += estimateTokens(raw);
      section.lines += 1;
    }
    const why = restatement(trimmed, root, scripts);
    if (why) restates.push({ line, text: trimmed, why });
    else if (lintable(trimmed)) lint.push({ line, text: trimmed });
    else rest += 1;
  });
  return { restates, lintable: lint, rest, sections: sections.filter(({ lines }) => lines > 0) };
};

const candidates = (root, env) => {
  const home = env.HOME || homedir();
  const userDir = env.CLAUDE_CONFIG_DIR || join(home, ".claude");
  const userFile = join(userDir, "CLAUDE.md");
  const label = (path) => (path.startsWith(`${home}${sep}`) ? `~/${relative(home, path).split(sep).join("/")}` : path);
  const found = [{ path: userFile, label: label(userFile) }];
  for (const name of PROJECT_FILES) found.push({ path: join(root, name), label: name });
  for (const [dir, pattern] of PROJECT_DIRS) {
    let names = [];
    try {
      names = readdirSync(join(root, dir), { recursive: true }).map(String).filter((name) => pattern.test(name)).sort();
    } catch {
      names = [];
    }
    for (const name of names) found.push({ path: join(root, dir, name), label: `${dir}/${name.split(sep).join("/")}` });
  }
  return found;
};

/** Reads the agent-facing files for `cwd`'s project and returns the per-file analysis. Never writes. */
export const pruneReport = ({ cwd = process.cwd(), env = process.env } = {}) => {
  const root = findProjectRoot(cwd) ?? resolve(cwd);
  const scripts = packageScripts(root);
  const seen = new Set();
  const files = [];
  const skipped = [];
  for (const { path, label } of candidates(root, env)) {
    if (files.length >= MAX_FILES) break;
    let stat;
    try {
      stat = statSync(path);
    } catch {
      continue;
    }
    if (!stat.isFile() || seen.has(`${stat.dev}:${stat.ino}`)) continue;
    seen.add(`${stat.dev}:${stat.ino}`);
    if (stat.size > MAX_FILE_BYTES) {
      skipped.push({ path: label, reason: "over 256 KiB" });
      continue;
    }
    let text;
    try {
      text = readFileSync(path, "utf8");
    } catch {
      continue;
    }
    files.push({ path: label, tokens: estimateTokens(text), lines: text.split(/\r?\n/u).filter((line) => line.trim()).length, ...analyse(text, root, scripts) });
  }
  return { root, files, skipped, totalTokens: files.reduce((sum, { tokens }) => sum + tokens, 0) };
};

// File text is data: one clipped line, no angle brackets that could close the report block.
const quote = (text) => {
  const flat = String(text).replace(/[\u0000-\u001f\u007f]/gu, " ").replace(/</gu, "‹").replace(/>/gu, "›");
  return flat.length > LINE_CHARS ? `${flat.slice(0, LINE_CHARS - 1)}…` : flat;
};
const listed = (items, show) => {
  const lines = items.slice(0, SHOWN_PER_KIND).map(show);
  if (items.length > SHOWN_PER_KIND) lines.push(`    … and ${items.length - SHOWN_PER_KIND} more`);
  return lines;
};

/** The plain-text report the hook injects and the CLI prints. */
export const formatPruneReport = (report) => {
  const out = ["LitClaude prune: a read-only report; nothing was changed."];
  if (!report.files.length) {
    out.push(`No agent-facing text found (CLAUDE.md, AGENTS.md, .claude/rules, ~/.claude/CLAUDE.md) for ${quote(report.root)}.`);
    return out.join("\n");
  }
  out.push(`Agent-facing text: ${report.files.length} file${report.files.length === 1 ? "" : "s"}, ≈ ${report.totalTokens} tokens loaded into each session (estimate: 4 characters per token, 1 per CJK character).`);
  for (const file of report.files) {
    out.push("", `${quote(file.path)} ≈ ${file.tokens} tokens, ${file.lines} lines`);
    if (file.restates.length) {
      out.push(`  Restates the code (${file.restates.length}): the repo already says this; cut it or point to the file.`);
      out.push(...listed(file.restates, ({ line, text, why }) => `    L${line} ${quote(text)} (${why})`));
    }
    if (file.lintable.length) {
      out.push(`  Could be a test or lint (${file.lintable.length}): a check enforces it every run; prose only asks.`);
      out.push(...listed(file.lintable, ({ line, text }) => `    L${line} ${quote(text)}`));
    }
    if (file.rest) {
      const largest = [...file.sections].sort((a, b) => b.tokens - a.tokens).slice(0, 3);
      out.push(`  The rest (${file.rest} lines): check by ablation${largest.length ? `; largest sections: ${largest.map(({ heading, line, tokens }) => `${quote(heading)} (L${line}) ≈ ${tokens}`).join(", ")}` : ""}.`);
    }
  }
  for (const { path, reason } of report.skipped) out.push("", `${quote(path)} skipped: ${reason}.`);
  out.push(
    "",
    "An ablation-style check for the rest, one section at a time: run the same 3-5 real tasks in fresh sessions with",
    "A: the file as it is, B: the section removed, C: the section cut to the one line that matters.",
    "Keep the section only where A clearly beats B and C; otherwise keep the cheaper of B and C.",
  );
  return out.join("\n");
};
