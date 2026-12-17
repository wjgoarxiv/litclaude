# Host adapters for the Claude app edition

Each shipped skill gets one adapter file, `skills/<skill>.md`. The build puts it right after the skill's
frontmatter, so the model reads it before the rest of the body. An agent may have one too, under
`agents/<agent>.md`. This folder's README is not shipped.

## Block format

Every adapter is at most 12 lines and has this shape:

```markdown
## In the Claude app

- Chat and Duet: what this skill does there, and which part of the body to skip.
- Cowork: what changes when a folder and the Cowork hook are present.
- Not here: what the Claude Code version does that this edition cannot, in one line.
```

Write it in plain words. Explain before you list. Never promise a guard, a status line, a card, a ledger file
the app cannot keep, or a hook in chat or Duet.

## What replaces each Claude Code behaviour

| Claude Code behaviour | In the app |
| --- | --- |
| The prompt hook routes `lit <word>` and prints the LIT IGNITED banner | Chat and Duet: lit-loop's router table and each skill's description name the `lit` words in `../routes.json`. Cowork: the route hook adds the same routing note, and the model prints the banner. |
| lit-plan's approval question and `go` | A written protocol: write the plan in the reply (or in a project file in Cowork), ask "start?", and wait for the user's go. Nothing starts by itself. |
| The litgoal ledger and its Stop check | A markdown checklist the user keeps in the chat or, in Cowork, in a file in the folder. Re-read it before claiming the goal is met. |
| Automatic handoff at a context percentage | Only on request: when the user asks, write the handoff in the reply or a file in the Cowork folder. |
| The receipt gate before "done" | Show the passing check's output in the reply before saying something is done. |
| The humanizer's pre-write guard | Run the skill's own `scripts/detect.mjs` in the code sandbox before handing over reader-facing text. |
| The start-work guard (scope, parked steps, approvals) | Not available. Ask before every step that leaves the conversation or the Cowork folder. |
| Subagents and teams | Cowork runs agents. Chat and Duet do the slices one after another and say so. |
| CLI calls under the plugin's own folder | Not available. The adapter names the in-conversation substitute. |

## Where things live

- `../routes.json`: the `lit` word table (first match wins, fallback lit-loop, `notInApp` for skills this edition
  does not ship).
- `../overrides/skills/<skill>/SKILL.md`: a full app rewrite, used for litgoal, start-work and lit-adhd, whose
  Claude Code bodies are mostly CLI and hook steps.
- `../patches/<path>.json`: line edits to a shipped file.
- `../NOT-PORTED.md`: the honest list of what this edition cannot do.
