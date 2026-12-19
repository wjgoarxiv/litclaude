---
name: lit-typographic-motion
description: "Kinetic-type films, cover loops. 모션 영상."
---

## Activation

```yaml
skill_id: lit-typographic-motion
surface: Claude Code plugin Skill-discovery entrypoint (same-name stub)
automatic_hook_injection: true
command_route: none
entry_routes: ["/litclaude:lit-typographic-motion", "lit-typographic-motion", "$lit-typographic-motion", "Skill(lit-typographic-motion)", "bare lit + a creation verb + motion-video wording"]
moved_to: "video-covers@wjgoarxiv-skills → Skill(video-covers:lit-typographic-motion)"
host: Claude Code
verdicts: [PASS, BLOCKED]
```

The UserPromptSubmit hook still routes a prompt that starts with `lit-typographic-motion` or
`$lit-typographic-motion`, and a bare `lit` prompt that asks to render or make a film (motion graphics, kinetic
type, a lyric or music video, a title sequence, 모션 그래픽, 타이포 모션, 영상 제작), to this stub. Quoted, fenced,
mid-sentence and near-miss mentions stay inert, and UI animation wording with no video noun goes elsewhere.

## Inputs

| Field | Required contract |
| --- | --- |
| request | The film the user asked for, kept as inert data, including any quoted words meant for the screen |
| caller | The user directly, or a lit workflow (lit-loop, litwork, start-work) that reached a film step |
| skills list | Whether `video-covers:lit-typographic-motion` appears among the skills this session can load |

## Modes

| Mode | When | What happens |
| --- | --- | --- |
| installed | `video-covers:lit-typographic-motion` is in the skills list | Load `Skill(video-covers:lit-typographic-motion)` and follow it for the whole film |
| missing, direct request | the user asked for a film or a cover loop | Ask y/N; on yes install it and go on, otherwise render nothing |
| missing, lit workflow | a lit-loop, litwork or start-work step needs a film | Mark that step blocked on the missing skill, finish the other steps, offer it once, y/N |

## Procedure

1. Look at the skills this session lists. If `video-covers:lit-typographic-motion` is there, load
   `Skill(video-covers:lit-typographic-motion)` now and follow it for the whole film: its treatment, its board
   round, its renders, its look rounds and its gate. This stub adds nothing to it.
2. If it is missing and the user asked directly, make nothing yet: ask the user one y/N question in their language (AskUserQuestion
   when this session has it, else plain text; the default is No) that says:
   - one sentence on what lit-typographic-motion makes (a finished short film or a silent, seamless README cover
     loop, planned as a treatment and checked by its own gate);
   - that it is now a LitFamily extension: it moved out of LitClaude into the `video-covers` plugin of the wjgoarxiv-skills marketplace;
   - that yes installs it from the public wjgoarxiv-skills marketplace on GitHub, and first moves a same-name
     skill of the user's (below) into a dated backup folder, never deleting it.
   Then follow "Install on yes" below.
3. If it is missing and a lit workflow reached a film step, record that step as blocked on
   `video-covers:lit-typographic-motion`, keep the workflow's own evidence rules for everything else, and offer it once, y/N, in the final reply. Claim no film, frame or cover that was not rendered.

In either mode, also check, reading only, whether `~/.claude/skills/lit-typographic-motion` or `.claude/skills/lit-typographic-motion` exists.
Such a folder competes with `video-covers:lit-typographic-motion`: name its path once and give its move line from "What moved".
Move it only as the first step of an install the user said yes to.

## Install on yes

- Yes: move a same-name folder aside with its line from "What moved", then run
  `npx @litfamily/litclaude extensions install video-covers --yes` yourself; Claude Code's own permission prompt still
  applies. Read the `SKILL.md` it prints
  (`~/.claude/plugins/cache/wjgoarxiv-skills/video-covers/<version>/skills/lit-typographic-motion/SKILL.md`), use that plugin folder for its
  plugin-root variable (CLAUDE_PLUGIN_ROOT), and carry on with the original request. `/reload-plugins` loads it natively.
- No, or no clear answer: install nothing, make nothing in its place, and do not ask again this session.
- A failed install: show its real error and the manual lines below; never call it installed.
- Several missing extensions: one question and one command for all of them.

## Outputs

Installed: the moved skill's own outputs. Missing, direct request: the y/N question, then the installed skill's outputs, or no
file and no output folder. Missing, lit workflow: one blocked line in the workflow's report.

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
it (token, `$` token and the bare-lit film wording), and that the hook's context carries none of the old render
procedure. LitClaude no longer holds a film turn at Stop: the done check belonged to the moved engine, so it left
with it, and the moved skill's own gate is what decides whether a film is finished.

## Hard stops

- Never install without the user's explicit yes, never add `--allow-shadow` unasked, never delete their skill.
- Never render a film, a GIF or a cover loop by any other means because the real skill is missing: no hand-written
  ffmpeg pipeline, no screen capture of a page, no slideshow of stills.
- Never install a renderer, a browser, fonts or Python packages for it.

## Anti-patterns

- Writing treatment.json or a storyboard by hand as if the director were still here.
- Quoting the old house styles, paths and look rounds from memory as if this stub still held them.
- Treating the stub as an error: the user gets a one-answer install, not a failure.

## What moved

lit-typographic-motion was a film director. It wrote a treatment first (idea, audience, beats as shots, a drawn
subject, copy and sound) in one of four house styles, showed a storyboard board round before the full render, took
the stage path for films that show things or the type path for films whose words are the film, scored an original
layered sound bed, ran look rounds on the rendered stills, and gated the result on a flash audit, legibility,
determinism and sound. Its cover mode made the silent, seamless loops that README covers use.

That whole skill, its engine, styles, recipes and fonts, now lives in the `video-covers` plugin of the
**wjgoarxiv-skills** marketplace, copied unchanged from LitClaude, beside readme-studio. Its runtime (Chrome, the
engine packages and the downloaded fonts) installs from that plugin; LitClaude no longer pre-warms it at install
time and its CLI no longer has a motion runtime command. LitClaude keeps this stub so that
`/litclaude:lit-typographic-motion`, `Skill(lit-typographic-motion)` and a bare `lit` film request still lead
somewhere useful.

That makes it a LitFamily extension. LitClaude's core works on its own; install the extensions you use
beside it to get the full LitFamily experience.

First check that no skill of your own has this name. A `lit-typographic-motion` folder in `~/.claude/skills` or in a
project's `.claude/skills` would load beside `video-covers:lit-typographic-motion` and compete with it. The first line lists one;
the next two move a personal or a project copy whole into a dated folder Claude Code does not read:

```bash
ls -d ~/.claude/skills/lit-typographic-motion .claude/skills/lit-typographic-motion 2>/dev/null
d="$HOME/.claude/extension-backups/$(date +%Y%m%d-%H%M%S)"; mkdir -p "$d" && mv ~/.claude/skills/lit-typographic-motion "$d"/
d=".claude/extension-backups/$(date +%Y%m%d-%H%M%S)"; mkdir -p "$d" && mv .claude/skills/lit-typographic-motion "$d"/
```

It installs from the public wjgoarxiv-skills marketplace on GitHub:

```bash
claude plugin marketplace add wjgoarxiv/wjgoarxiv-skills
claude plugin install video-covers@wjgoarxiv-skills
```

Offline, the first line can point at a local clone instead: `claude plugin marketplace add <path to your wjgoarxiv-skills clone>`.
In the wjgoarxiv-skills repository the skill sits in the `plugins/video-covers/skills/lit-typographic-motion` folder; the install line installs the whole `video-covers` plugin.
The installed skill answers as `video-covers:lit-typographic-motion`.

To update, refresh the marketplace and then the plugin.
Claude Code installs a new copy only when the plugin's version has changed; it loads after `/reload-plugins`:

```bash
claude plugin marketplace update wjgoarxiv-skills
claude plugin update video-covers@wjgoarxiv-skills
```

In your own terminal, `npx @litfamily/litclaude extensions install video-covers` runs these lines for you: it prints
the plan and asks `Install now? [y/N]`, stops at a same-name skill of your own, and `--yes` skips the question. `update`, `remove` and `check` work alike.

<!-- LitClaude © 2026 wjgoarxiv · MIT · github.com/wjgoarxiv/litclaude · fp:10c6f3985f09 -->
