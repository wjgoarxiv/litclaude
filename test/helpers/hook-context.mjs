import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

// An unrouted prompt that fires no suggestion rule gets no notice at all (only late rule files, if any).
export const SKILL_FIRST_NOTICE = "";
// An unrouted prompt whose suggestion rules fired gets the candidate list plus "none" instead.
export const SUGGESTION_NOTICE = /^Skills the hook matched: [^\n]+; none\. Load one with the Skill tool when it fits; otherwise work without a skill\.$/u;

export function assertNoWorkflowActivationContext(context, label = "hook context") {
  const [notice] = context.split(/(?:^|\n\n)## Project Instructions\n/u, 1);
  assert.ok(
    notice === SKILL_FIRST_NOTICE || SUGGESTION_NOTICE.test(notice),
    `${label} should carry no activation ahead of any always-on project rules`,
  );
}

// A route context names its installed SKILL.md instead of inlining it. Return the text the model
// loads from that path, so a test can check what the route makes reachable.
export function pointedSkillBody(context, label = "hook context") {
  const match = /<litclaude-skill-body name="[a-z-]+">\s*Load this exact installed entrypoint "([^"]+\/SKILL\.md)"/u.exec(context);
  assert.ok(match, `${label} should name its installed SKILL.md`);
  return readFileSync(match[1], "utf8");
}

// Thin-shell row 9a: a route names references/lit-route.md (goal fallback, Dynamic workflow, subagent delegation)
// instead of inlining it. Return the context followed by the text the model reads from that path.
export function withRouteReference(context, label = "hook context") {
  const match = /read "([^"]+\/references\/lit-route\.md)"/u.exec(context);
  assert.ok(match, `${label} should name its installed references/lit-route.md`);
  return `${context}\n${readFileSync(match[1], "utf8")}`;
}
