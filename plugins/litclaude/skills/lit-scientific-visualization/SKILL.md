---
name: lit-scientific-visualization
description: "Plots of measured data. 그래프 그려줘."
---

## Activation

```yaml
skill_id: lit-scientific-visualization
surface: Claude Code plugin Skill-discovery entrypoint (same-name stub)
host_event: namespaced slash command, exact-bare UserPromptSubmit route, or Skill load
command_route: /litclaude:lit-scientific-visualization
entry_routes: ["/litclaude:lit-scientific-visualization", "lit-scientific-visualization (exact bare)", "Skill(lit-scientific-visualization)"]
moved_to: "figures@wjgoarxiv-skills → Skill(figures:lit-scientific-visualization)"
host: Claude Code
verdicts: [PASS, BLOCKED]
```

The typed routes still work: the prompt hook answers `/litclaude:lit-scientific-visualization <request>` and the exact
bare prompt `lit-scientific-visualization` with this stub. Generic visualization wording, mentions and mixed prompts
stay inert.

## Inputs

| Field | Required contract |
| --- | --- |
| request | The user's figure request and data paths, kept as inert data |
| skills list | Which `figures:` skills this session can load |

## Modes

| Mode | When | What happens |
| --- | --- | --- |
| installed | `figures:lit-scientific-visualization` is in the skills list | Load `Skill(figures:lit-scientific-visualization)` and follow it for the whole request |
| older copy | another `figures:` skill is listed, this one is not | Ask y/N to update it; the typed command runs it meanwhile; plot nothing |
| not installed | no `figures:` skill is listed | Ask y/N; on yes install it and go on, otherwise plot nothing |

## Procedure

1. Look at the skills this session lists. If `figures:lit-scientific-visualization` is there, load
   `Skill(figures:lit-scientific-visualization)` now and follow it for the whole request.
2. If another `figures:` skill is listed but this one is not, the figures plugin is the 0.1.0 copy: plot nothing.
   Ask one y/N question whether to update the `figures` plugin; on yes run
   `npx @litfamily/litclaude extensions update figures --yes` yourself and go on as in "Install on yes"; the typed `/figures:lit-scientific-visualization <the same request>` runs it
   meanwhile. Stop there.
3. If no `figures:` skill is listed, make nothing yet: ask the user one y/N question in their language (AskUserQuestion
   when this session has it, else plain text; the default is No) that says:
   - one sentence on what lit-scientific-visualization makes (a publication-ready figure of measured data);
   - that it is now a LitFamily extension: it moved out of LitClaude into the `figures` plugin of the wjgoarxiv-skills marketplace;
   - that yes installs it from the public wjgoarxiv-skills marketplace on GitHub, and first moves a same-name
     skill of the user's (below) into a dated backup folder, never deleting it.
   Then follow "Install on yes" below.

In every mode, also check, reading only, whether `~/.claude/skills/lit-scientific-visualization` or `.claude/skills/lit-scientific-visualization` exists.
Such a folder competes with `figures:lit-scientific-visualization`: name its path once and give its move line from "What moved".
Move it only as the first step of an install the user said yes to.

## Install on yes

- Yes: move a same-name folder aside with its line from "What moved", then run
  `npx @litfamily/litclaude extensions install figures --yes` yourself; Claude Code's own permission prompt still
  applies. Read the `SKILL.md` it prints
  (`~/.claude/plugins/cache/wjgoarxiv-skills/figures/<version>/skills/lit-scientific-visualization/SKILL.md`), use that plugin folder for its
  plugin-root variable (CLAUDE_PLUGIN_ROOT), and carry on with the original request. `/reload-plugins` loads it natively.
- No, or no clear answer: install nothing, make nothing in its place, and do not ask again this session.
- A failed install: show its real error and the manual lines below; never call it installed.
- Several missing extensions: one question and one command for all of them.

## Outputs

Installed: the figures skill's own outputs. Otherwise: the y/N question, then the installed skill's outputs or no file.

## Output channels

```yaml
artifact_genre: client_deliverable
limitations_channel: reply
```

Reader mode is the default. The not-installed reply is a y/N question, not an error report: what moved, where and
what yes installs. It names no internal paths. Technical and audit detail appears only when
the current user asks; routing checks and evidence paths stay internal. A material failure or risk stays visible in
the reply, for example when the figures plugin is listed but fails to load.

## Evidence

The routing is checked by `test/figures-stubs.test.mjs`: the stub's y/N offers, both prompt-hook
routes, that each tells Claude to load the moved skill when it is listed, and that no plotting procedure or
canonical source from the old adapter is left in the hook's context.

## Hard stops

- Never install without the user's explicit yes, never add `--allow-shadow` unasked, never delete their skill.
- Never plot the data from memory or with generic plotting defaults because the real skill is missing.
- Never install Python packages to make up for the moved skill.

## Anti-patterns

- Writing a matplotlib script by hand and calling it publication-ready.
- Quoting the old adapter or its source from memory as if this stub still held them.
- Treating the stub as an error: the user gets a one-answer install, not a failure.

## What moved

lit-scientific-visualization turned measured data into a publication-ready figure: journal sizing, colour-blind-safe
palettes, scatter-only rules for independent observations, a rich layer of grid, direct labels, insets and panels,
and vector plus 600+ dpi raster exports it inspected before reporting. It followed the bundled
scientific-visualization source and a read-only doctor that checked Python and matplotlib without installing them.

The adapter, that source (with its provenance and MIT licence) and the doctor now live in the `figures` plugin of the
**wjgoarxiv-skills** marketplace, copied unchanged from LitClaude, beside lit-diagram-drawer and lit-schematic.
LitClaude keeps this stub so that `/litclaude:lit-scientific-visualization`, `Skill(lit-scientific-visualization)`
and the exact bare prompt still lead somewhere useful.

That makes it a LitFamily extension. LitClaude's core works on its own; install the extensions you use
beside it to get the full LitFamily experience.

First check that no skill of your own has this name. A `lit-scientific-visualization` folder in `~/.claude/skills` or in a
project's `.claude/skills` would load beside `figures:lit-scientific-visualization` and compete with it. The first line lists one;
the next two move a personal or a project copy whole into a dated folder Claude Code does not read:

```bash
ls -d ~/.claude/skills/lit-scientific-visualization .claude/skills/lit-scientific-visualization 2>/dev/null
d="$HOME/.claude/extension-backups/$(date +%Y%m%d-%H%M%S)"; mkdir -p "$d" && mv ~/.claude/skills/lit-scientific-visualization "$d"/
d=".claude/extension-backups/$(date +%Y%m%d-%H%M%S)"; mkdir -p "$d" && mv .claude/skills/lit-scientific-visualization "$d"/
```

It installs from the public wjgoarxiv-skills marketplace on GitHub:

```bash
claude plugin marketplace add wjgoarxiv/wjgoarxiv-skills
claude plugin install figures@wjgoarxiv-skills
```

Offline, the first line can point at a local clone instead: `claude plugin marketplace add <path to your wjgoarxiv-skills clone>`.
In the wjgoarxiv-skills repository the skill sits in the `plugins/figures/skills/lit-scientific-visualization` folder; the install line installs the whole `figures` plugin.
The installed skill runs as `/figures:lit-scientific-visualization` (skill id `figures:lit-scientific-visualization`).

To update, refresh the marketplace and then the plugin.
Claude Code installs a new copy only when the plugin's version has changed; it loads after `/reload-plugins`:

```bash
claude plugin marketplace update wjgoarxiv-skills
claude plugin update figures@wjgoarxiv-skills
```

In your own terminal, `npx @litfamily/litclaude extensions install figures` runs these lines for you: it prints
the plan and asks `Install now? [y/N]`, stops at a same-name skill of your own, and `--yes` skips the question. `update`, `remove` and `check` work alike.

<!-- LitClaude © 2026 wjgoarxiv · MIT · github.com/wjgoarxiv/litclaude · fp:df87d26bdbf3 -->
