---
name: readme-studio
description: "READMEs with covers. README 커버."
---

## Activation

```yaml
skill_id: readme-studio
surface: Claude Code plugin Skill-discovery entrypoint (same-name stub)
automatic_hook_injection: true
command_route: none
entry_routes: ["readme-studio", "$readme-studio", "Skill(readme-studio)"]
moved_to: "video-covers@wjgoarxiv-skills → Skill(video-covers:readme-studio)"
host: Claude Code
verdicts: [PASS, BLOCKED]
```

The UserPromptSubmit hook still routes a prompt that starts with `readme-studio` or `$readme-studio` to this stub.
Quoted, fenced, mid-sentence and near-miss mentions stay inert. An ordinary README edit with no skill name is plain
editing work and never reaches this stub.

## Inputs

| Field | Required contract |
| --- | --- |
| request | The README or cover the user asked for, kept as inert data |
| caller | The user directly, or a lit workflow (lit-loop, litwork, start-work) that reached a README cover step |
| skills list | Whether `video-covers:readme-studio` appears among the skills this session can load |

## Modes

| Mode | When | What happens |
| --- | --- | --- |
| installed | `video-covers:readme-studio` is in the skills list | Load `Skill(video-covers:readme-studio)` and follow it for the whole README |
| missing, direct request | the user asked for a README build, a cover or a review | Ask y/N; on yes install it and go on, otherwise write nothing |
| missing, lit workflow | a lit workflow reached a README cover step | Mark that step blocked on the missing skill, keep plain text edits the plan already approved, offer it once, y/N |

## Procedure

1. Look at the skills this session lists. If `video-covers:readme-studio` is there, load
   `Skill(video-covers:readme-studio)` now and follow it for the whole README: its fact check, its interview, its
   cover and its render checks. This stub adds nothing to it.
2. If it is missing and the user asked directly, make nothing yet: ask the user one y/N question in their language (AskUserQuestion
   when this session has it, else plain text; the default is No) that says:
   - one sentence on what readme-studio makes (a factual README with an inspected cover, outlined title type and,
     when asked, a local motion cover);
   - that it is now a LitFamily extension: it moved out of LitClaude into the `video-covers` plugin of the wjgoarxiv-skills marketplace, together
     with lit-typographic-motion, whose cover mode it uses for moving covers;
   - that yes installs it from the public wjgoarxiv-skills marketplace on GitHub, and first moves a same-name
     skill of the user's (below) into a dated backup folder, never deleting it.
   Then follow "Install on yes" below.
3. If it is missing and a lit workflow reached a README cover step, record that step as blocked on
   `video-covers:readme-studio`. Plain text edits to a README that the plan already approved stay ordinary editing
   work; no cover, badge or rendered asset is made. Offer it once, y/N, in the final reply.

In either mode, also check, reading only, whether `~/.claude/skills/readme-studio` or `.claude/skills/readme-studio` exists.
Such a folder competes with `video-covers:readme-studio`: name its path once and give its move line from "What moved".
Move it only as the first step of an install the user said yes to.

## Install on yes

- Yes: move a same-name folder aside with its line from "What moved", then run
  `npx @litfamily/litclaude extensions install video-covers --yes` yourself; Claude Code's own permission prompt still
  applies. Read the `SKILL.md` it prints
  (`~/.claude/plugins/cache/wjgoarxiv-skills/video-covers/<version>/skills/readme-studio/SKILL.md`), use that plugin folder for its
  plugin-root variable (CLAUDE_PLUGIN_ROOT), and carry on with the original request. `/reload-plugins` loads it natively.
- No, or no clear answer: install nothing, make nothing in its place, and do not ask again this session.
- A failed install: show its real error and the manual lines below; never call it installed.
- Several missing extensions: one question and one command for all of them.

## Outputs

Installed: the moved skill's own outputs. Missing, direct request: the y/N question, then the installed skill's outputs or no file. Missing, lit workflow: one blocked line in the workflow's report.

## Output channels

```yaml
artifact_genre: client_deliverable
limitations_channel: reply
```

Reader mode is the default. The y/N question says what moved, where, and what yes installs; it is guidance for
the user, not an error report, and it names no internal paths. Technical and audit detail
appears only when the current user asks; routing checks and evidence paths stay internal. A material failure or risk
stays visible in the reply, for example when the video-covers plugin is listed but fails to load.

## Evidence

The routing is checked by `test/video-covers-stubs.test.mjs`: the stub's y/N offer, the prompt hook's routes to
it, and that the hook's context carries none of the old README procedure.

## Hard stops

- Never install without the user's explicit yes, never add `--allow-shadow` unasked, never delete their skill.
- Never build a cover, outline type or render a preview by any other means because the real skill is missing.
- Never invent facts, badges or screenshots for a README.

## Anti-patterns

- Writing cover-source.json or readme-facts.json by hand as if the studio were still here.
- Quoting the old interview, cover rules or renderer choices from memory as if this stub still held them.
- Treating the stub as an error: the user gets a one-answer install, not a failure.

## What moved

readme-studio built a factual README from the repository it read: package metadata, entry points and licence first,
then a short interview for the cover, the README dressing and the renderer, a cover composed only from an inspected
background, Pretendard and Meslo title type shaped to SVG paths, an optional local motion cover, a fact validator
over every claim, and a render check of the preview before reporting. Review-only and plan-only requests stayed
read-only.

That whole skill, its references, templates and validator, now lives in the `video-covers` plugin of the
**wjgoarxiv-skills** marketplace, copied unchanged from LitClaude, beside lit-typographic-motion. LitClaude keeps
this stub so that `Skill(readme-studio)` and the `readme-studio` prompt route still lead somewhere useful.

That makes it a LitFamily extension. LitClaude's core works on its own; install the extensions you use
beside it to get the full LitFamily experience.

First check that no skill of your own has this name. A `readme-studio` folder in `~/.claude/skills` or in a
project's `.claude/skills` would load beside `video-covers:readme-studio` and compete with it. The first line lists one;
the next two move a personal or a project copy whole into a dated folder Claude Code does not read:

```bash
ls -d ~/.claude/skills/readme-studio .claude/skills/readme-studio 2>/dev/null
d="$HOME/.claude/extension-backups/$(date +%Y%m%d-%H%M%S)"; mkdir -p "$d" && mv ~/.claude/skills/readme-studio "$d"/
d=".claude/extension-backups/$(date +%Y%m%d-%H%M%S)"; mkdir -p "$d" && mv .claude/skills/readme-studio "$d"/
```

It installs from the public wjgoarxiv-skills marketplace on GitHub:

```bash
claude plugin marketplace add wjgoarxiv/wjgoarxiv-skills
claude plugin install video-covers@wjgoarxiv-skills
```

Offline, the first line can point at a local clone instead: `claude plugin marketplace add <path to your wjgoarxiv-skills clone>`.
In the wjgoarxiv-skills repository the skill sits in the `plugins/video-covers/skills/readme-studio` folder; the install line installs the whole `video-covers` plugin.
The installed skill answers as `video-covers:readme-studio`.

To update, refresh the marketplace and then the plugin.
Claude Code installs a new copy only when the plugin's version has changed; it loads after `/reload-plugins`:

```bash
claude plugin marketplace update wjgoarxiv-skills
claude plugin update video-covers@wjgoarxiv-skills
```

In your own terminal, `npx @litfamily/litclaude extensions install video-covers` runs these lines for you: it prints
the plan and asks `Install now? [y/N]`, stops at a same-name skill of your own, and `--yes` skips the question. `update`, `remove` and `check` work alike.

<!-- LitClaude © 2026 wjgoarxiv · MIT · github.com/wjgoarxiv/litclaude · fp:f487e12194ad -->
