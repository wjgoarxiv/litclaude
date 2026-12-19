---
name: visual-qa
description: "Screenshot-check a built UI. 시각 검수."
---

## Activation

```yaml
skill_id: visual-qa
surface: Claude Code plugin Skill-discovery entrypoint (same-name stub)
automatic_synthetic_pointer_injection: true
automatic_complete_contract_injection: false
command_route: none
entry_routes: ["visual-qa", "$visual-qa", "Skill(visual-qa)"]
moved_to: "design@wjgoarxiv-skills → Skill(design:visual-qa)"
host: Claude Code
verdicts: [PASS, BLOCKED]
```

The UserPromptSubmit hook still routes a prompt that starts with `visual-qa` or `$visual-qa` to this stub. Quoted,
fenced, mid-sentence and near-miss mentions stay inert.

## Inputs

| Field | Required contract |
| --- | --- |
| request | The interface to check, kept as inert data |
| caller | The user directly, a reviewer agent, or a lit workflow (lit-loop, litwork, start-work, review-work) |
| skills list | Whether `design:visual-qa` appears among the skills this session can load |

## Modes

| Mode | When | What happens |
| --- | --- | --- |
| installed | `design:visual-qa` is in the skills list | Load `Skill(design:visual-qa)` and follow it for the whole check |
| missing, direct request | the user asked for a visual check | Ask y/N; on yes install it and go on, otherwise the reply is the whole answer |
| missing, lit workflow or reviewer | a workflow or reviewer reaches for visual-qa evidence | Record visual-qa as missing; the workflow's own surface rules decide the criterion |

## Procedure

1. Look at the skills this session lists. If `design:visual-qa` is there, load `Skill(design:visual-qa)` now and
   follow it for the whole check. The moved skill carries the full procedure.
2. If it is missing and the user asked you directly to check a built interface, make nothing yet: ask the user one y/N question in their language (AskUserQuestion
   when this session has it, else plain text; the default is No) that says:
   - one sentence on what visual-qa does (it exercises a built page or screen at several viewport sizes and states,
     captures screenshots, and reports visible breakage with that evidence or names exactly what blocked the check);
   - that it is now a LitFamily extension: it moved out of LitClaude into the `design` plugin of the wjgoarxiv-skills marketplace;
   - that yes installs it from the public wjgoarxiv-skills marketplace on GitHub, and first moves a same-name
     skill of the user's (below) into a dated backup folder, never deleting it.
   Then follow "Install on yes" below.
3. If it is missing and a lit workflow or a reviewer agent reached for it, the core skills already treat visual-qa
   as optional ("when it is available"). Record it as missing, keep the workflow's own real-surface rule (a browser
   criterion with no browser reachable is BLOCKED), and claim no visual-qa verdict. For a web interface, the
   frontend-ui-ux stub's interface probe still runs. Offer it once, y/N, in the final reply.

In either mode, also check, reading only, whether `~/.claude/skills/visual-qa` or `.claude/skills/visual-qa` exists.
Such a folder competes with `design:visual-qa`: name its path once and give its move line from "What moved".
Move it only as the first step of an install the user said yes to.

## Install on yes

- Yes: move a same-name folder aside with its line from "What moved", then run
  `npx @litfamily/litclaude extensions install design --yes` yourself; Claude Code's own permission prompt still
  applies. Read the `SKILL.md` it prints
  (`~/.claude/plugins/cache/wjgoarxiv-skills/design/<version>/skills/visual-qa/SKILL.md`), use that plugin folder for its
  plugin-root variable (CLAUDE_PLUGIN_ROOT), and carry on with the original request. `/reload-plugins` loads it natively.
- No, or no clear answer: install nothing, make nothing in its place, and do not ask again this session.
- A failed install: show its real error and the manual lines below; never call it installed.
- Several missing extensions: one question and one command for all of them.

## Outputs

Installed: the design skill's own outputs. Missing, direct request: the y/N question, then the installed skill's outputs or no file. Missing, lit workflow: one line in the workflow's report naming visual-qa as missing.

## Output channels

```yaml
artifact_genre: client_deliverable
limitations_channel: reply
```

Reader mode is the default. The y/N question says what moved, where, and what yes installs; it is guidance for
the user, and it names no internal paths. Technical and audit detail appears only when the
current user asks; routing checks and evidence paths stay internal. A material failure or risk stays visible in the
reply, for example when the design plugin is listed but fails to load.

## Evidence

The routing is checked by `test/design-stubs.test.mjs`: the stub's y/N offer, the prompt hook's routes to it,
and that the hook's context carries none of the old evidence procedure.

## Hard stops

- Never install without the user's explicit yes, never add `--allow-shadow` unasked, never delete their skill.
- Never report a visual PASS from prose, an HTTP status or a file path in place of the moved skill's evidence.

## Anti-patterns

- Writing an evidence manifest by hand because the real checker is missing.
- Quoting the old visual-qa tiers and evidence rules from memory as if this stub still held them.
- Treating the stub as an error: the user gets a one-answer install, not a failure.

## What moved

visual-qa validated evidence for a built interface: it declared a smoke, full or reference-fidelity tier, captured
the states and viewports it named, bound the captures to the exact source and design hashes in an evidence manifest,
compared images and terminal renders, required a host-proven independent reviewer where the tier asked for one, and
returned named blockers with a cleanup receipt when capture, sign-in or review was missing.

That whole skill, its schemas, references and scripts, now lives in the `design` plugin of the **wjgoarxiv-skills**
marketplace, copied unchanged from LitClaude, beside frontend-ui-ux. LitClaude keeps this stub so that
`Skill(visual-qa)`, the interface hint and the reviewer agents still lead somewhere useful.

That makes it a LitFamily extension. LitClaude's core works on its own; install the extensions you use
beside it to get the full LitFamily experience.

First check that no skill of your own has this name. A `visual-qa` folder in `~/.claude/skills` or in a
project's `.claude/skills` would load beside `design:visual-qa` and compete with it. The first line lists one;
the next two move a personal or a project copy whole into a dated folder Claude Code does not read:

```bash
ls -d ~/.claude/skills/visual-qa .claude/skills/visual-qa 2>/dev/null
d="$HOME/.claude/extension-backups/$(date +%Y%m%d-%H%M%S)"; mkdir -p "$d" && mv ~/.claude/skills/visual-qa "$d"/
d=".claude/extension-backups/$(date +%Y%m%d-%H%M%S)"; mkdir -p "$d" && mv .claude/skills/visual-qa "$d"/
```

It installs from the public wjgoarxiv-skills marketplace on GitHub:

```bash
claude plugin marketplace add wjgoarxiv/wjgoarxiv-skills
claude plugin install design@wjgoarxiv-skills
```

Offline, the first line can point at a local clone instead: `claude plugin marketplace add <path to your wjgoarxiv-skills clone>`.
In the wjgoarxiv-skills repository the skill sits in the `plugins/design/skills/visual-qa` folder; the install line installs the whole `design` plugin.
The installed skill answers as `design:visual-qa`.

To update, refresh the marketplace and then the plugin.
Claude Code installs a new copy only when the plugin's version has changed; it loads after `/reload-plugins`:

```bash
claude plugin marketplace update wjgoarxiv-skills
claude plugin update design@wjgoarxiv-skills
```

In your own terminal, `npx @litfamily/litclaude extensions install design` runs these lines for you: it prints
the plan and asks `Install now? [y/N]`, stops at a same-name skill of your own, and `--yes` skips the question. `update`, `remove` and `check` work alike.

<!-- LitClaude © 2026 wjgoarxiv · MIT · github.com/wjgoarxiv/litclaude · fp:4aa1e9a577ea -->
