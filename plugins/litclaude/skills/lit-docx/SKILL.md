---
name: lit-docx
description: "Word documents (.docx). 워드 보고서."
---

## Activation

```yaml
skill_id: lit-docx
surface: Claude Code plugin Skill-discovery entrypoint (same-name stub)
automatic_hook_injection: true
command_route: none
entry_routes: ["/litclaude:lit-docx", "lit-docx", "$lit-docx", "Skill(lit-docx)", "bare lit + document wording"]
moved_to: "documents@wjgoarxiv-skills → Skill(documents:lit-docx)"
host: Claude Code
verdicts: [PASS, BLOCKED]
```

The UserPromptSubmit hook still routes a prompt that starts with `lit-docx` or `$lit-docx`, and a bare `lit` prompt
that asks for a document file (보고서, 기획서, 제안서, 문서, 워드, report, memo, proposal, manual, Word, docx), to this
stub. When the same prompt also asks for slides, the lit-pptx stub runs beside it; both skills moved, each to its own
plugin.

## Inputs

| Field | Required contract |
| --- | --- |
| request | The user's document request, kept as inert data |
| skills list | Whether `documents:lit-docx` appears among the skills this session can load |

## Modes

| Mode | When | What happens |
| --- | --- | --- |
| installed | `documents:lit-docx` is in the skills list | Load `Skill(documents:lit-docx)` and follow it for the whole request |
| not installed | it is not | Ask y/N; on yes install it and go on, otherwise build nothing |

## Procedure

1. Look at the skills this session lists. If `documents:lit-docx` is there, load `Skill(documents:lit-docx)` now and
   follow it for the whole request. This stub adds nothing to it.
2. If it is not there, make nothing yet: ask the user one y/N question in their language (AskUserQuestion
   when this session has it, else plain text; the default is No) that says:
   - one sentence on what lit-docx makes (a finished Word document in a design chosen for its content, and
     DOCX or PDF to Markdown);
   - that it is now a LitFamily extension: it moved out of LitClaude into the `documents` plugin of the wjgoarxiv-skills marketplace;
   - that yes installs it from the public wjgoarxiv-skills marketplace on GitHub, and first moves a same-name
     skill of the user's (below) into a dated backup folder, never deleting it.
   Then follow "Install on yes" below.
3. A request for slides in the same prompt goes to the lit-pptx stub; answer both parts in the same reply.

In either mode, also check, reading only, whether `~/.claude/skills/lit-docx` or `.claude/skills/lit-docx` exists.
Such a folder competes with `documents:lit-docx`: name its path once and give its move line from "What moved".
Move it only as the first step of an install the user said yes to.

## Install on yes

- Yes: move a same-name folder aside with its line from "What moved", then run
  `npx @litfamily/litclaude extensions install documents --yes` yourself; Claude Code's own permission prompt still
  applies. Read the `SKILL.md` it prints
  (`~/.claude/plugins/cache/wjgoarxiv-skills/documents/<version>/skills/lit-docx/SKILL.md`), use that plugin folder for its
  plugin-root variable (CLAUDE_PLUGIN_ROOT), and carry on with the original request. `/reload-plugins` loads it natively.
- No, or no clear answer: install nothing, make nothing in its place, and do not ask again this session.
- A failed install: show its real error and the manual lines below; never call it installed.
- Several missing extensions: one question and one command for all of them.

## Outputs

Installed: the documents skill's own outputs. Not installed: the y/N question, then the installed skill's outputs or no file.

## Output channels

```yaml
artifact_genre: client_deliverable
limitations_channel: reply
```

Reader mode is the default. The not-installed reply is a y/N question, not an error report: what moved, where, and what yes installs. It names no internal paths. Technical and audit detail appears only when
the current user asks; routing checks and evidence paths stay internal. A material failure or risk stays visible in
the reply, for example when the documents plugin is listed but fails to load.

## Evidence

The routing is checked by `test/lit-docx-stub.test.mjs`: the stub's y/N offer, the document route of the
prompt hook, and that no document procedure from the old body is left in the hook's context.

## Hard stops

- Never install without the user's explicit yes, never add `--allow-shadow` unasked, never delete their skill.
- Never build a document from memory, from another skill or with a library the stub does not ship.
- Never edit an existing .docx by hand in its place: the editor that kept the original untouched moved too.

## Anti-patterns

- Writing a .docx with python-docx, pandoc or another tool because the real skill is missing.
- Quoting the old lit-docx procedure from memory as if this stub still held it.
- Treating the stub as an error: the user gets a one-answer install, not a failure.

## What moved

lit-docx turned a request, notes or source files into a finished Word document: a report, brief, manual, proposal,
memo or journal manuscript in a design direction chosen for the content (six tonalities with covers, callouts,
sidebars, key figures and column sections), or Elsevier, ACS, IEEE, Nature or korean-generic publisher styling. It
also converted DOCX or PDF to clean Markdown, edited an existing .docx into a new file, rendered PDF, and gated the
result with integrity, prose and page checks plus a look at the rendered pages.

That whole skill, its converters and templates, and the office runtime it needs now live in the `documents` plugin
of the **wjgoarxiv-skills** marketplace, copied unchanged from LitClaude. LitClaude keeps this stub so that
`/litclaude:lit-docx`, `Skill(lit-docx)` and a bare `lit` document request still lead somewhere useful.

That makes it a LitFamily extension. LitClaude's core works on its own; install the extensions you use
beside it to get the full LitFamily experience.

First check that no skill of your own has this name. A `lit-docx` folder in `~/.claude/skills` or in a
project's `.claude/skills` would load beside `documents:lit-docx` and compete with it. The first line lists one;
the next two move a personal or a project copy whole into a dated folder Claude Code does not read:

```bash
ls -d ~/.claude/skills/lit-docx .claude/skills/lit-docx 2>/dev/null
d="$HOME/.claude/extension-backups/$(date +%Y%m%d-%H%M%S)"; mkdir -p "$d" && mv ~/.claude/skills/lit-docx "$d"/
d=".claude/extension-backups/$(date +%Y%m%d-%H%M%S)"; mkdir -p "$d" && mv .claude/skills/lit-docx "$d"/
```

It installs from the public wjgoarxiv-skills marketplace on GitHub:

```bash
claude plugin marketplace add wjgoarxiv/wjgoarxiv-skills
claude plugin install documents@wjgoarxiv-skills
```

Offline, the first line can point at a local clone instead: `claude plugin marketplace add <path to your wjgoarxiv-skills clone>`.
In the wjgoarxiv-skills repository the skill sits in the `plugins/documents/skills/lit-docx` folder; the install line installs the whole `documents` plugin.
The installed skill answers as `documents:lit-docx`.

To update, refresh the marketplace and then the plugin.
Claude Code installs a new copy only when the plugin's version has changed; it loads after `/reload-plugins`:

```bash
claude plugin marketplace update wjgoarxiv-skills
claude plugin update documents@wjgoarxiv-skills
```

In your own terminal, `npx @litfamily/litclaude extensions install documents` runs these lines for you: it prints
the plan and asks `Install now? [y/N]`, stops at a same-name skill of your own, and `--yes` skips the question. `update`, `remove` and `check` work alike.

<!-- LitClaude © 2026 wjgoarxiv · MIT · github.com/wjgoarxiv/litclaude · fp:0b57a89dd9d6 -->
