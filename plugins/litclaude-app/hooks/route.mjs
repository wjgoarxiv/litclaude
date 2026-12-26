// Cowork route hook of the LitClaude App edition (UserPromptSubmit). Chat and Duet ignore plugin hooks; Cowork runs
// them. It reads the prompt from stdin, picks the skill a `lit` word names (routes.json first, then the Claude Code
// matcher copied into ./lib), and adds one routing note for the model. It never writes files, reads memory, starts
// programs or sends anything anywhere, and on any problem it prints nothing and exits 0.
import { existsSync, readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { isStatusQuestion } from "./lib/now-question.mjs";
import { findWorkflowTrigger, hasLitTrigger, rawTriggerText } from "./lib/route-match.mjs";

const here = dirname(fileURLToPath(import.meta.url));
const pluginRoot = dirname(here);
const ships = (skill) => /^[a-z][a-z0-9-]*$/u.test(skill) && existsSync(join(pluginRoot, "skills", skill, "SKILL.md"));

const startsWithWord = (text, word) => {
  if (!text.startsWith(word)) return false;
  const next = text.slice(word.length, word.length + 1);
  return next === "" || /[\s.,:;!?)]/u.test(next);
};

const pick = (prompt) => {
  const routes = JSON.parse(readFileSync(join(here, "routes.json"), "utf8"));
  const text = prompt.trim().toLowerCase().replace(/^\/lit\b/u, "lit").replace(/\s+/gu, " ");
  const hit = routes.routes.find(({ words }) => words.some((word) => startsWithWord(text, word.toLowerCase())));
  if (hit) return { skill: hit.skill, wanted: hit.skill };
  if (isStatusQuestion(prompt)) return { skill: "lit-adhd", wanted: "lit-adhd", question: true };
  if (!hasLitTrigger(rawTriggerText(prompt))) return null;
  const wanted = findWorkflowTrigger(prompt)?.skillId ?? routes.fallback;
  return { skill: ships(wanted) ? wanted : routes.fallback, wanted };
};

const context = ({ skill, wanted, question }) => {
  if (question) {
    return `The user asks where this conversation stands or what to do now. Load the skill litclaude-app:${skill}, answer in its \`lit now\` shape without a banner, then go on with any work that was running.`;
  }
  const name = skill === "lit-adhd" ? "lit-now" : skill;
  const lines = [
    `LitClaude App route: the user's message starts a lit workflow. Load the skill litclaude-app:${skill} and follow it.`,
    `Begin the reply with the line 🔥 **LIT IGNITED · ${name}** 🔥 once, then do the work.`,
  ];
  if (wanted !== skill) {
    lines.push(`The ${wanted} skill is not in this app; say so in one line and continue with lit-loop.`);
  }
  return lines.join("\n");
};

try {
  const input = JSON.parse(readFileSync(0, "utf8"));
  const prompt = input?.prompt;
  if (typeof prompt === "string" && prompt.trim()) {
    const route = pick(prompt);
    if (route && ships(route.skill)) {
      process.stdout.write(`${JSON.stringify({ hookSpecificOutput: { hookEventName: "UserPromptSubmit", additionalContext: context(route) } })}\n`);
    }
  }
} catch {
  // Malformed input or a missing file: stay silent so the user's message goes through untouched.
}
