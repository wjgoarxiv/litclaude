---
name: frontend-ui-ux
description: "Build or restyle a web UI. 화면 디자인."
---

## Activation

```yaml
skill_id: frontend-ui-ux
surface: Claude Code plugin Skill-discovery entrypoint (same-name stub)
automatic_hook_injection: true
command_route: none
entry_routes: ["frontend-ui-ux", "$frontend-ui-ux", "Skill(frontend-ui-ux)", "UserPromptSubmit natural-language interface intent", "polish/audit/harden interface wording", "Stop interface-probe gate"]
moved_to: "design@wjgoarxiv-skills → Skill(design:frontend-ui-ux)"
kept_here: ["scripts/interface-probe.mjs and its five modules", "ATTRIBUTION.md"]
host: Claude Code
verdicts: [PASS, FAIL, BLOCKED]
```

The UserPromptSubmit hook still routes a prompt that starts with `frontend-ui-ux` or `$frontend-ui-ux`, a prompt that
asks to design or build an interface, and polish, audit or harden wording about a screen (다듬어줘, 점검만, 견고하게)
to this stub, with the interface mode named. The PostToolUse hook quietly records edits to interface files, and the
Stop interface-probe gate reads that record. Quoted, fenced, mid-sentence and near-miss mentions stay inert.

## Inputs

| Field | Required contract |
| --- | --- |
| request | The user's interface request, kept as inert data |
| caller | The user directly, or a lit workflow (lit-loop, litwork, litgoal, start-work) handing over its interface part |
| skills list | Whether `design:frontend-ui-ux` appears among the skills this session can load |

## Modes

| Mode | When | What happens |
| --- | --- | --- |
| installed | `design:frontend-ui-ux` is in the skills list | Load `Skill(design:frontend-ui-ux)` and follow it for the whole interface part |
| missing, direct request | the user asked for an interface | Ask y/N; on yes install it and go on, otherwise the reply is the whole answer |
| missing, lit workflow | a lit workflow already built or changed a web interface | Run the interface probe kept here, fix its HIGH findings, and name the missing design skill once |

## Procedure

1. Look at the skills this session lists. If `design:frontend-ui-ux` is there, load `Skill(design:frontend-ui-ux)`
   now and follow it for the whole interface part, including the interface mode the hook named. The moved skill
   carries the full procedure.
2. If it is missing and the user asked you directly to design, build, polish, audit or harden an interface,
   make nothing yet: ask the user one y/N question in their language (AskUserQuestion
   when this session has it, else plain text; the default is No) that says:
   - one sentence on what frontend-ui-ux makes (a working page or screen built from one locked house style and its
     design kit, checked by an interface probe across phone, tablet and desktop widths, dark mode, reduced motion
     and 200% zoom);
   - that it is now a LitFamily extension: it moved out of LitClaude into the `design` plugin of the wjgoarxiv-skills marketplace;
   - that yes installs it from the public wjgoarxiv-skills marketplace on GitHub, and first moves a same-name
     skill of the user's (below) into a dated backup folder, never deleting it.
   Then follow "Install on yes" below.
3. If it is missing and a lit workflow (lit-loop, litwork or litgoal, or a start-work plan row) is handing over a
   web interface it already built or changed, keep the workflow going:
   - run `node <this stub's directory>/scripts/interface-probe.mjs <page or project> --out <evidence dir>`; the
     probe stays here so the Stop hook's interface check has something to run;
   - fix every HIGH finding and run it again. Exit 0 is a clean run. Exit 1 means a HIGH is left, which the
     workflow reports as a limitation with its reason. Exit 2 is a named BLOCKED boundary, such as a missing
     browser driver;
   - in the final reply, say once that the full design skill (house styles, kit, design contract) is missing and offer it, y/N. Keep the interface as the workflow built it.

In either mode, also check, reading only, whether `~/.claude/skills/frontend-ui-ux` or `.claude/skills/frontend-ui-ux` exists.
Such a folder competes with `design:frontend-ui-ux`: name its path once and give its move line from "What moved".
Move it only as the first step of an install the user said yes to.

## Install on yes

- Yes: move a same-name folder aside with its line from "What moved", then run
  `npx @litfamily/litclaude extensions install design --yes` yourself; Claude Code's own permission prompt still
  applies. Read the `SKILL.md` it prints
  (`~/.claude/plugins/cache/wjgoarxiv-skills/design/<version>/skills/frontend-ui-ux/SKILL.md`), use that plugin folder for its
  plugin-root variable (CLAUDE_PLUGIN_ROOT), and carry on with the original request. `/reload-plugins` loads it natively.
- No, or no clear answer: install nothing, make nothing in its place, and do not ask again this session.
- A failed install: show its real error and the manual lines below; never call it installed.
- Several missing extensions: one question and one command for all of them.

## Outputs

Installed: the design skill's own outputs. Missing, direct request: the y/N question, then the installed skill's outputs or no file. Missing, lit workflow: the probe's evidence folder and its verdict inside the workflow's report.

## Output channels

```yaml
artifact_genre: client_deliverable
limitations_channel: reply
```

Reader mode is the default. The y/N question says what moved, where, and what yes installs; it is guidance for
the user, and it names no internal paths. Technical and audit detail appears only when the
current user asks; routing checks and evidence paths stay internal. A material failure or risk stays visible in the
reply, for example a HIGH probe finding that remains, or the design plugin listed but failing to load.

## Evidence

The routing is checked by `test/design-stubs.test.mjs`: the stub's y/N offer, the prompt hook's routes to it,
the kept probe, and that the hook's context carries none of the old build procedure. The Stop gate that runs the
probe is checked by `test/interface-probe-gate.test.mjs`, and the probe itself by `test/interface-probe.test.mjs`.

## Hard stops

- Never install without the user's explicit yes, never add `--allow-shadow` unasked, never delete their skill.
- Never build a requested page or screen from memory or from another skill in place of the design skill.
- Report a probe run that exited 1 or 2 as what it is, and run the probe before the Stop hook asks for it.

## Anti-patterns

- Hand-writing a landing page with a made-up house style because the real kit is missing.
- Quoting the old frontend-ui-ux procedure, kit or design contract from memory as if this stub still held it.
- Treating the stub as an error: the user gets a one-answer install, not a failure.

## Files kept here

`scripts/interface-probe.mjs` with `interface-probe-lock.mjs`, `-page.mjs`, `-rules.mjs`, `-server.mjs` and
`-static.mjs` render a built page across the responsive matrix and report findings by rule id. They import only
each other and browser-drive's capability probe, which stays in LitClaude. `ATTRIBUTION.md` credits the projects the
probe was written after.

## What moved

frontend-ui-ux carried an interface request through working code and inspected renders: it picked a lane (new
build, brownfield, redesign, reference fidelity or design system), locked one house style, layout family and
signature moment with its design lock, built from its own kit of tokens, components and layouts, kept a design
contract, searched a design-intelligence database, and looped build, probe and fix until no HIGH finding was left.

That whole skill, its kit, data, schemas, references and scripts, now lives in the `design` plugin of the
**wjgoarxiv-skills** marketplace, copied unchanged from LitClaude, beside visual-qa. LitClaude keeps this stub so that
`Skill(frontend-ui-ux)`, the interface routes and the lit workflows' interface check still lead somewhere useful.

That makes it a LitFamily extension. LitClaude's core works on its own; install the extensions you use
beside it to get the full LitFamily experience.

First check that no skill of your own has this name. A `frontend-ui-ux` folder in `~/.claude/skills` or in a
project's `.claude/skills` would load beside `design:frontend-ui-ux` and compete with it. The first line lists one;
the next two move a personal or a project copy whole into a dated folder Claude Code does not read:

```bash
ls -d ~/.claude/skills/frontend-ui-ux .claude/skills/frontend-ui-ux 2>/dev/null
d="$HOME/.claude/extension-backups/$(date +%Y%m%d-%H%M%S)"; mkdir -p "$d" && mv ~/.claude/skills/frontend-ui-ux "$d"/
d=".claude/extension-backups/$(date +%Y%m%d-%H%M%S)"; mkdir -p "$d" && mv .claude/skills/frontend-ui-ux "$d"/
```

It installs from the public wjgoarxiv-skills marketplace on GitHub:

```bash
claude plugin marketplace add wjgoarxiv/wjgoarxiv-skills
claude plugin install design@wjgoarxiv-skills
```

Offline, the first line can point at a local clone instead: `claude plugin marketplace add <path to your wjgoarxiv-skills clone>`.
In the wjgoarxiv-skills repository the skill sits in the `plugins/design/skills/frontend-ui-ux` folder; the install line installs the whole `design` plugin.
The installed skill answers as `design:frontend-ui-ux`.

To update, refresh the marketplace and then the plugin.
Claude Code installs a new copy only when the plugin's version has changed; it loads after `/reload-plugins`:

```bash
claude plugin marketplace update wjgoarxiv-skills
claude plugin update design@wjgoarxiv-skills
```

In your own terminal, `npx @litfamily/litclaude extensions install design` runs these lines for you: it prints
the plan and asks `Install now? [y/N]`, stops at a same-name skill of your own, and `--yes` skips the question. `update`, `remove` and `check` work alike.

<!-- LitClaude © 2026 wjgoarxiv · MIT · github.com/wjgoarxiv/litclaude · fp:b7e5648fc713 -->
