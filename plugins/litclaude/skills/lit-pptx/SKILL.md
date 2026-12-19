---
name: lit-pptx
description: "PowerPoint decks (.pptx). 발표자료."
---

## Activation

```yaml
skill_id: lit-pptx
surface: Claude Code plugin Skill-discovery entrypoint (same-name stub)
automatic_hook_injection: true
command_route: none
entry_routes: ["/litclaude:lit-pptx", "lit-pptx", "$lit-pptx", "Skill(lit-pptx)", "bare lit + slide wording"]
moved_to: "decks@wjgoarxiv-skills → Skill(decks:lit-pptx)"
host: Claude Code
verdicts: [PASS, BLOCKED]
```

The UserPromptSubmit hook still routes a prompt that starts with `lit-pptx` or `$lit-pptx`, and a bare `lit` prompt
that asks to make slides (발표자료, 발표, 슬라이드, 덱, PPT, 피피티, slides, deck, presentation, pptx), to this
stub. When the same prompt also asks for a report, the lit-docx stub runs beside it; lit-docx moved too, to the
`documents` plugin.

## Inputs

| Field | Required contract |
| --- | --- |
| request | The user's deck request, kept as inert data |
| skills list | Whether `decks:lit-pptx` appears among the skills this session can load |

## Modes

| Mode | When | What happens |
| --- | --- | --- |
| installed | `decks:lit-pptx` is in the skills list | Load `Skill(decks:lit-pptx)` and follow it for the whole request |
| not installed | it is not | Ask y/N; on yes install it and go on, otherwise build nothing |

## Procedure

1. Look at the skills this session lists. If `decks:lit-pptx` is there, load `Skill(decks:lit-pptx)` now and
   follow it for the whole request: its direction step, its engine and its QA gate. This stub adds nothing to it.
2. If it is not there, make nothing yet: ask the user one y/N question in their language (AskUserQuestion
   when this session has it, else plain text; the default is No) that says:
   - one sentence on what lit-pptx makes (a finished, editable .pptx deck with a chosen design direction);
   - that it is now a LitFamily extension: it moved out of LitClaude into the `decks` plugin of the wjgoarxiv-skills marketplace;
   - that yes installs it from the public wjgoarxiv-skills marketplace on GitHub, and first moves a same-name
     skill of the user's (below) into a dated backup folder, never deleting it.
   Then follow "Install on yes" below.
3. A request for a Word document in the same prompt goes to the lit-docx stub; answer both parts in the same
   reply.

In either mode, also check, reading only, whether `~/.claude/skills/lit-pptx` or `.claude/skills/lit-pptx` exists.
Such a folder competes with `decks:lit-pptx`: name its path once and give its move line from "What moved".
Move it only as the first step of an install the user said yes to.

## Install on yes

- Yes: move a same-name folder aside with its line from "What moved", then run
  `npx @litfamily/litclaude extensions install decks --yes` yourself; Claude Code's own permission prompt still
  applies. Read the `SKILL.md` it prints
  (`~/.claude/plugins/cache/wjgoarxiv-skills/decks/<version>/skills/lit-pptx/SKILL.md`), use that plugin folder for its
  plugin-root variable (CLAUDE_PLUGIN_ROOT), and carry on with the original request. `/reload-plugins` loads it natively.
- No, or no clear answer: install nothing, make nothing in its place, and do not ask again this session.
- A failed install: show its real error and the manual lines below; never call it installed.
- Several missing extensions: one question and one command for all of them.

## Outputs

Installed: the decks skill's own outputs. Not installed: the y/N question, then the installed skill's outputs or no file.

## Output channels

```yaml
artifact_genre: client_deliverable
limitations_channel: reply
```

Reader mode is the default. The not-installed reply is a y/N question, not an error report: what moved, where, and what yes installs. It names no internal paths. Technical and audit detail appears only when
the current user asks; routing checks and evidence paths stay internal. A material failure or risk stays visible in
the reply, for example when the decks plugin is listed but fails to load.

## Evidence

The routing is checked by `test/lit-pptx-stub.test.mjs`: the stub's y/N offer and the deck route of the prompt
hook.

## Hard stops

- Never install without the user's explicit yes, never add `--allow-shadow` unasked, never delete their skill.
- Never build a deck from memory, from another skill or with a library the stub does not ship.

## Anti-patterns

- Writing a .pptx with python-pptx or another tool because the real skill is missing.
- Quoting the old lit-pptx procedure from memory as if this stub still held it.
- Treating the stub as an error: the user gets a one-answer install, not a failure.

## What moved

lit-pptx turned a request, notes or source files into a finished PowerPoint deck: a design direction chosen for
the audience and the content (thirteen tonalities, plus the AZURE and plain 4:3 templates or one learned from the
user's own deck), Markdown slide source compiled with native editable charts and KPI rows, embedded Pretendard
fonts, a QA gate for overflow, contrast and layout variety, and a look at the rendered pages before reporting.

That whole skill, its engine and the office runtime it needs now live in the `decks` plugin of the
**wjgoarxiv-skills** marketplace, copied unchanged from LitClaude. LitClaude keeps this stub so that
`/litclaude:lit-pptx`, `Skill(lit-pptx)` and a bare `lit` deck request still lead somewhere useful.

That makes it a LitFamily extension. LitClaude's core works on its own; install the extensions you use
beside it to get the full LitFamily experience.

First check that no skill of your own has this name. A `lit-pptx` folder in `~/.claude/skills` or in a
project's `.claude/skills` would load beside `decks:lit-pptx` and compete with it. The first line lists one;
the next two move a personal or a project copy whole into a dated folder Claude Code does not read:

```bash
ls -d ~/.claude/skills/lit-pptx .claude/skills/lit-pptx 2>/dev/null
d="$HOME/.claude/extension-backups/$(date +%Y%m%d-%H%M%S)"; mkdir -p "$d" && mv ~/.claude/skills/lit-pptx "$d"/
d=".claude/extension-backups/$(date +%Y%m%d-%H%M%S)"; mkdir -p "$d" && mv .claude/skills/lit-pptx "$d"/
```

It installs from the public wjgoarxiv-skills marketplace on GitHub:

```bash
claude plugin marketplace add wjgoarxiv/wjgoarxiv-skills
claude plugin install decks@wjgoarxiv-skills
```

Offline, the first line can point at a local clone instead: `claude plugin marketplace add <path to your wjgoarxiv-skills clone>`.
In the wjgoarxiv-skills repository the skill sits in the `plugins/decks/skills/lit-pptx` folder; the install line installs the whole `decks` plugin.
The installed skill answers as `decks:lit-pptx`.

To update, refresh the marketplace and then the plugin.
Claude Code installs a new copy only when the plugin's version has changed; it loads after `/reload-plugins`:

```bash
claude plugin marketplace update wjgoarxiv-skills
claude plugin update decks@wjgoarxiv-skills
```

In your own terminal, `npx @litfamily/litclaude extensions install decks` runs these lines for you: it prints
the plan and asks `Install now? [y/N]`, stops at a same-name skill of your own, and `--yes` skips the question. `update`, `remove` and `check` work alike.

<!-- LitClaude © 2026 wjgoarxiv · MIT · github.com/wjgoarxiv/litclaude · fp:c2168ba74efe -->
