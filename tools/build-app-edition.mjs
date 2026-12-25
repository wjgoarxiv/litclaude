#!/usr/bin/env node
// Builds plugins/litclaude-app, the LitClaude App edition for the Claude app (chat), Cowork and Duet, from
// plugins/litclaude. Those surfaces load skills, commands and agents and nothing else, so the edition carries only the
// items tools/app-edition.json allows, with app-edition/overrides/<path> replacing a file whose source text depends on
// hooks or the CLI, plus its own manifest, READMEs, privacy note, licence and icon.
//   node tools/build-app-edition.mjs [--out <dir>]   write the edition (default plugins/litclaude-app)
//   node tools/build-app-edition.mjs --list          print the allowlisted sets as JSON
import { cpSync, existsSync, mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { dirname, join, relative, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const root = fileURLToPath(new URL("..", import.meta.url));
const source = join(root, "plugins", "litclaude");
const editionDir = join(root, "app-edition");
const allow = JSON.parse(readFileSync(join(root, "tools", "app-edition.json"), "utf8"));

const args = process.argv.slice(2);
if (args.includes("--list")) {
  const { skills, commands, agents } = allow;
  process.stdout.write(`${JSON.stringify({ skills, commands, agents }, null, 2)}\n`);
  process.exit(0);
}
const outFlag = args.indexOf("--out");
const out = resolve(outFlag >= 0 ? args[outFlag + 1] : join(root, "plugins", "litclaude-app"));

const walk = (dir) =>
  readdirSync(dir, { withFileTypes: true })
    .sort((a, b) => a.name.localeCompare(b.name))
    .flatMap((entry) => (entry.isDirectory() ? walk(join(dir, entry.name)) : [join(dir, entry.name)]));
const write = (path, data) => {
  mkdirSync(dirname(path), { recursive: true });
  writeFileSync(path, data);
};
const dropped = new Set(allow.drop ?? []);

rmSync(out, { recursive: true, force: true });
for (const skill of allow.skills) {
  for (const file of walk(join(source, "skills", skill))) {
    const rel = relative(source, file);
    if (!dropped.has(rel)) write(join(out, rel), readFileSync(file));
  }
}
for (const command of allow.commands) cpSync(join(source, "commands", `${command}.md`), join(out, "commands", `${command}.md`));
for (const agent of allow.agents) cpSync(join(source, "agents", `${agent}.md`), join(out, "agents", `${agent}.md`));

// A patch file app-edition/patches/<path>.json edits one shipped file. Each step either replaces the lines from the one
// starting with `from` up to (not including) the next line starting with `to`, or replaces the text `find`; `with` is
// the new text. Every anchor must match exactly once, so a change in the source fails the build instead of shipping a
// half-patched file.
const patches = join(editionDir, "patches");
if (existsSync(patches)) {
  for (const file of walk(patches)) {
    const rel = relative(patches, file).replace(/\.json$/u, "");
    const target = join(out, rel);
    if (!existsSync(target)) throw new Error(`patch for a file that does not ship: ${rel}`);
    let text = readFileSync(target, "utf8");
    for (const step of JSON.parse(readFileSync(file, "utf8"))) {
      const fail = (why) => {
        throw new Error(`${rel}: ${why}: ${JSON.stringify(step.find ?? step.from).slice(0, 80)}`);
      };
      if (step.find !== undefined) {
        if (text.split(step.find).length !== 2) fail("find must match exactly once");
        text = text.replace(step.find, () => step.with);
        continue;
      }
      const lines = text.split("\n");
      const starts = lines.flatMap((line, index) => (line.startsWith(step.from) ? [index] : []));
      if (starts.length !== 1) fail(`from matched ${starts.length} lines`);
      const end = lines.findIndex((line, index) => index > starts[0] && line.startsWith(step.to));
      if (end < 0) fail("to not found after from");
      const insert = step.with === "" ? [] : step.with.replace(/\n$/u, "").split("\n");
      lines.splice(starts[0], end - starts[0], ...insert);
      text = lines.join("\n");
    }
    writeFileSync(target, text);
  }
}

const overrides = join(editionDir, "overrides");
if (existsSync(overrides)) {
  for (const file of walk(overrides)) {
    const rel = relative(overrides, file);
    const [kind, name] = rel.split("/");
    const listed = kind === "skills" ? allow.skills.includes(name) : allow[kind]?.includes(name.replace(/\.md$/u, ""));
    if (!listed) throw new Error(`override for an item that does not ship: ${rel}`);
    write(join(out, rel), readFileSync(file));
  }
}

// Every shipped skill (and any agent that has one) carries a host adapter from app-edition/adapters/<kind>/<name>.md
// right after its frontmatter, saying what the skill does in chat, Duet and Cowork; see app-edition/adapters/README.md.
const adapters = join(editionDir, "adapters");
const withAdapter = (path, adapterPath) => {
  const text = readFileSync(path, "utf8");
  const end = text.startsWith("---\n") ? text.indexOf("\n---\n", 4) : -1;
  if (end < 0) throw new Error(`no frontmatter to put the adapter after: ${relative(out, path)}`);
  const head = text.slice(0, end + 5);
  writeFileSync(path, `${head}\n${readFileSync(adapterPath, "utf8").trim()}\n${text.slice(end + 5)}`);
};
for (const skill of allow.skills) {
  const adapter = join(adapters, "skills", `${skill}.md`);
  if (!existsSync(adapter)) throw new Error(`missing host adapter: app-edition/adapters/skills/${skill}.md`);
  withAdapter(join(out, "skills", skill, "SKILL.md"), adapter);
}
for (const agent of allow.agents) {
  const adapter = join(adapters, "agents", `${agent}.md`);
  if (existsSync(adapter)) withAdapter(join(out, "agents", `${agent}.md`), adapter);
}

// Skills and agents are addressed by plugin name (`/litclaude:lit-plan`, `litclaude:quality-reviewer`); the edition's
// plugin is `litclaude-app`, so every such address is renamed to match.
for (const kind of ["skills", "commands", "agents"]) {
  const dir = join(out, kind);
  if (!existsSync(dir)) continue;
  for (const file of walk(dir).filter((path) => path.endsWith(".md"))) {
    const text = readFileSync(file, "utf8");
    const renamed = text.replace(/\blitclaude:(?=[a-z])/gu, "litclaude-app:");
    if (renamed !== text) writeFileSync(file, renamed);
  }
}

// Cowork runs plugin hooks (chat and Duet ignore them), so the edition ships two small ones: the route hook, which
// reads app-edition/routes.json and the Claude Code prompt matcher (copied byte for byte into hooks/lib), and a session
// note. Claude finds hooks/hooks.json on its own, so the manifest names no hooks.
const HOOK_LIB = ["route-match.mjs", "rename-aliases.mjs", "interface-mode.mjs", "now-question.mjs", "skill-plan.mjs", "extensions-notice.mjs", "skill-cores.mjs"];
for (const name of ["hooks.json", "route.mjs", "session.mjs"]) cpSync(join(editionDir, "hooks", name), join(out, "hooks", name));
cpSync(join(editionDir, "routes.json"), join(out, "hooks", "routes.json"));
for (const name of HOOK_LIB) cpSync(join(source, "lib", name), join(out, "hooks", "lib", name));

// One line per shipped skill for the READMEs, from each SKILL.md's own description.
const describe = (skill) => {
  const text = readFileSync(join(out, "skills", skill, "SKILL.md"), "utf8");
  const match = /^description:\s*(.+)$/mu.exec(text);
  const line = (match?.[1] ?? "").replace(/^["']|["']$/gu, "").trim();
  return `- \`${skill}\`: ${line.split(/(?<=\.)\s/u)[0]}`;
};
const skillList = allow.skills.map(describe).join("\n");
for (const name of ["README.md", "README_ko-KR.md", "PRIVACY.md", "NOT-PORTED.md"]) {
  write(join(out, name), readFileSync(join(editionDir, name), "utf8").replaceAll("{{SKILLS}}", skillList));
}
cpSync(join(root, "LICENSE"), join(out, "LICENSE"));
cpSync(join(root, "docs", "assets", "litclaude-clay-icon.png"), join(out, "icon.png"));

const core = JSON.parse(readFileSync(join(source, ".claude-plugin", "plugin.json"), "utf8"));
const repo = "https://github.com/wjgoarxiv/litclaude";
const manifest = {
  name: "litclaude-app",
  displayName: "LitClaude App",
  description:
    "LitClaude's planning, review, research, debugging and writing workflows as skills for the Claude app and Cowork.",
  version: core.version,
  author: core.author,
  homepage: core.homepage,
  repository: core.repository,
  license: core.license,
  keywords: ["planning", "review", "research", "debugging", "writing", "workflow"],
  icon: "./icon.png",
  documentationUrl: `${repo}/blob/main/plugins/litclaude-app/README.md`,
  supportUrl: `${repo}/issues`,
  privacyPolicyUrl: `${repo}/blob/main/plugins/litclaude-app/PRIVACY.md`,
};
write(join(out, ".claude-plugin", "plugin.json"), `${JSON.stringify(manifest, null, 2)}\n`);
