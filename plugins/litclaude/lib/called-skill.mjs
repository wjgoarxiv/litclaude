// A skill called by name: a slash name at the start, which Claude Code expands itself, or one in the sentence beside a
// typed `lit`, which it only points out to the model. Either way the skill's text is the host's, so the routes of
// route-match.mjs stay silent; the card and the picture name the skill. A name in code, in quotes, on a quoted line or
// after a leading `lit <word>` is only talk about it, and so is one in the sentence that does not silence the routes
// (`/rules`). start-work is left out: its lifecycle says whether a run started.
import { litSkillId, ownSkillName } from "./mod/skills.mjs";
import { containsSlashCommandMention, hasLitTrigger, rawTriggerText } from "./route-match.mjs";

const COMMAND_SKILLS = Object.freeze({ "init-deep": "lit-init", "lit-korean": "lit-humanizer", "korean-ai-slop-remover": "lit-humanizer", "review-plan": "review-work", "start-work": null });
const quotedText = /"[^"\n]*"|“[^”\n]*”|‘[^’\n]*’|「[^」\n]*」|『[^』\n]*』|(?<!\w)'[^'\n]*'(?!\w)|^[ \t]*>.*$/gmu;
const slashName = /(?:^|\s)\/((?:[a-z0-9-]+:)?[a-z0-9][a-z0-9-]*)(?=$|[\s.,;:!?)}\]])/gu;

const calledSkillId = (name) => {
  const id = ownSkillName(name);
  return litSkillId(Object.hasOwn(COMMAND_SKILLS, id) ? COMMAND_SKILLS[id] : id);
};

export const calledSkill = (prompt) => {
  if (typeof prompt !== "string") return null;
  // A command at the start is the whole call, also when it is not LitClaude's (`/goal …`).
  const command = /^\s*\/([\w:-]+)(?=\s|$)/u.exec(prompt);
  if (command) return calledSkillId(command[1]);
  const text = rawTriggerText(prompt).replace(quotedText, " ");
  if (!hasLitTrigger(text.replace(/\S*\/\S*/gu, " "))) return null;
  for (const [, name] of text.matchAll(slashName)) {
    const id = containsSlashCommandMention(`/${name}`) && calledSkillId(name);
    if (id) return id;
  }
  return null;
};
