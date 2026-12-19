---
name: lit-diagram-drawer
description: "Architecture and workflow diagrams. 다이어그램."
---

## Activation

```yaml
skill_id: lit-diagram-drawer
surface: Claude Code plugin Skill-discovery entrypoint (same-name stub)
automatic_hook_injection: true
command_route: none
entry_routes: ["/litclaude:lit-diagram-drawer", "lit-diagram-drawer", "$lit-diagram-drawer", "Skill(lit-diagram-drawer)"]
moved_to: "figures@wjgoarxiv-skills → Skill(figures:lit-diagram-drawer)"
host: Claude Code
verdicts: [PASS, BLOCKED]
```

The UserPromptSubmit hook still routes a prompt that starts with `lit-diagram-drawer` or `$lit-diagram-drawer` to this
stub. The words "diagram", "chart" and "visualization" alone still route nowhere.

## Inputs

| Field | Required contract |
| --- | --- |
| request | The user's diagram request, kept as inert data |
| skills list | Whether `figures:lit-diagram-drawer` appears among the skills this session can load |

## Modes

| Mode | When | What happens |
| --- | --- | --- |
| installed | `figures:lit-diagram-drawer` is in the skills list | Load `Skill(figures:lit-diagram-drawer)` and follow it for the whole request |
| not installed | it is not | Ask y/N; on yes install it and go on, otherwise draw nothing |

## Procedure

1. Look at the skills this session lists. If `figures:lit-diagram-drawer` is there, load
   `Skill(figures:lit-diagram-drawer)` now and follow it for the whole request. This stub adds nothing to it.
2. If it is not there, make nothing yet: ask the user one y/N question in their language (AskUserQuestion
   when this session has it, else plain text; the default is No) that says:
   - one sentence on what lit-diagram-drawer makes (a verified HTML/SVG diagram of a system, process, schema or
     timeline, exported to PNG and Office-safe SVG);
   - that it is now a LitFamily extension: it moved out of LitClaude into the `figures` plugin of the wjgoarxiv-skills marketplace;
   - that yes installs it from the public wjgoarxiv-skills marketplace on GitHub, and first moves a same-name
     skill of the user's (below) into a dated backup folder, never deleting it.
   Then follow "Install on yes" below.
3. An interface page or dashboard belongs to frontend-ui-ux, which LitClaude routes to its own stub.

In either mode, also check, reading only, whether `~/.claude/skills/lit-diagram-drawer` or `.claude/skills/lit-diagram-drawer` exists.
Such a folder competes with `figures:lit-diagram-drawer`: name its path once and give its move line from "What moved".
Move it only as the first step of an install the user said yes to.

## Install on yes

- Yes: move a same-name folder aside with its line from "What moved", then run
  `npx @litfamily/litclaude extensions install figures --yes` yourself; Claude Code's own permission prompt still
  applies. Read the `SKILL.md` it prints
  (`~/.claude/plugins/cache/wjgoarxiv-skills/figures/<version>/skills/lit-diagram-drawer/SKILL.md`), use that plugin folder for its
  plugin-root variable (CLAUDE_PLUGIN_ROOT), and carry on with the original request. `/reload-plugins` loads it natively.
- No, or no clear answer: install nothing, make nothing in its place, and do not ask again this session.
- A failed install: show its real error and the manual lines below; never call it installed.
- Several missing extensions: one question and one command for all of them.

## Outputs

Installed: the figures skill's own outputs. Not installed: the y/N question, then the installed skill's outputs or no file.

## Output channels

```yaml
artifact_genre: client_deliverable
limitations_channel: reply
```

Reader mode is the default. The not-installed reply is a y/N question, not an error report: what moved, where, and what yes installs. It names no internal paths. Technical and audit detail appears only when
the current user asks; routing checks and evidence paths stay internal. A material failure or risk stays visible in
the reply, for example when the figures plugin is listed but fails to load.

## Evidence

The routing is checked by `test/figures-stubs.test.mjs`: the stub's y/N offer, the prompt hook's route to it,
and that no drawing procedure from the old body is left in the hook's context.

## Hard stops

- Never install without the user's explicit yes, never add `--allow-shadow` unasked, never delete their skill.
- Never draw the diagram from memory, from another skill or with a tool the stub does not ship.

## Anti-patterns

- Hand-writing SVG or Mermaid because the real skill is missing.
- Quoting the old lit-diagram-drawer procedure from memory as if this stub still held it.
- Treating the stub as an error: the user gets a one-answer install, not a failure.

## What moved

lit-diagram-drawer turned a brief into a clear, accessible, Korean-ready diagram (architecture, workflow, system
map, data model, decision path, timeline or conceptual chart) as HTML/SVG in the user's directory, checked it with
its own verifiers, and exported PNG and Office-safe SVG for slides and documents.

That whole skill, its layouts, scripts, icons and fonts, now lives in the `figures` plugin of the
**wjgoarxiv-skills** marketplace, copied unchanged from LitClaude, beside lit-schematic and
lit-scientific-visualization. LitClaude keeps this stub so that `/litclaude:lit-diagram-drawer`,
`Skill(lit-diagram-drawer)` and the `lit-diagram-drawer` prompt still lead somewhere useful.

That makes it a LitFamily extension. LitClaude's core works on its own; install the extensions you use
beside it to get the full LitFamily experience.

First check that no skill of your own has this name. A `lit-diagram-drawer` folder in `~/.claude/skills` or in a
project's `.claude/skills` would load beside `figures:lit-diagram-drawer` and compete with it. The first line lists one;
the next two move a personal or a project copy whole into a dated folder Claude Code does not read:

```bash
ls -d ~/.claude/skills/lit-diagram-drawer .claude/skills/lit-diagram-drawer 2>/dev/null
d="$HOME/.claude/extension-backups/$(date +%Y%m%d-%H%M%S)"; mkdir -p "$d" && mv ~/.claude/skills/lit-diagram-drawer "$d"/
d=".claude/extension-backups/$(date +%Y%m%d-%H%M%S)"; mkdir -p "$d" && mv .claude/skills/lit-diagram-drawer "$d"/
```

It installs from the public wjgoarxiv-skills marketplace on GitHub:

```bash
claude plugin marketplace add wjgoarxiv/wjgoarxiv-skills
claude plugin install figures@wjgoarxiv-skills
```

Offline, the first line can point at a local clone instead: `claude plugin marketplace add <path to your wjgoarxiv-skills clone>`.
In the wjgoarxiv-skills repository the skill sits in the `plugins/figures/skills/lit-diagram-drawer` folder; the install line installs the whole `figures` plugin.
The installed skill answers as `figures:lit-diagram-drawer`.

To update, refresh the marketplace and then the plugin.
Claude Code installs a new copy only when the plugin's version has changed; it loads after `/reload-plugins`:

```bash
claude plugin marketplace update wjgoarxiv-skills
claude plugin update figures@wjgoarxiv-skills
```

In your own terminal, `npx @litfamily/litclaude extensions install figures` runs these lines for you: it prints
the plan and asks `Install now? [y/N]`, stops at a same-name skill of your own, and `--yes` skips the question. `update`, `remove` and `check` work alike.

<!-- LitClaude © 2026 wjgoarxiv · MIT · github.com/wjgoarxiv/litclaude · fp:53e2c8138952 -->
