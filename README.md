<p align="center"><picture><source media="(prefers-reduced-motion: reduce)" srcset="./docs/assets/cover-motion-still.webp" /><img src="./docs/assets/cover-motion.webp" width="100%" alt="LitFamily motion cover: a terminal in a sunset look. LitClaude's round-cornered LIT card frames the screen with its stage map, task gauge, skill pills, lanes and context gauge, a pixel LITFAMILY wordmark and a striped half-sunk sun fill the middle, the row of eight product names lights LITCLAUDE, and a Claude Code prompt types a request at the bottom." /></picture></p>

<h1 align="center">LitClaude</h1>
<p align="center"><strong>Keep the work lit.</strong></p>
<p align="center">LitClaude is an add-on for Claude Code. Write lit before a request, and Claude first settles what "done" means, then tests its own work, then tells you what it checked and what it could not.</p>

## Install

```bash
npx @litfamily/litclaude@latest install
```

Run it once, from any terminal. You need Claude Code, and Node.js with npm.

- **Look first:** `npx @litfamily/litclaude@latest --dry-run install` prints every change and makes none.
- **Take it out:** `npx @litfamily/litclaude@latest uninstall` removes what LitClaude added to your Claude settings.

**Then do this:**

1. Answer a few short questions, such as the colour of the status line. Enter keeps the marked answer.
   For the two extras Enter means **No**: the skill pack, and the card for the Tern terminal, which is asked
   only when Tern is on your computer. With Enter, a short LitFamily block goes into your global `CLAUDE.md`. If you
   have no icon font, the installer adds a small one without asking (macOS and Linux).
2. Quit Claude Code and start it again, so the plugin loads. There is nothing else to approve.
3. Open a project and put `lit` in front of your next request.

[Every question the installer asks](./docs/guide.md#install-time-questions) ·
[every folder it writes to](./docs/reference.md#what-install-writes) ·
[the plugin alone, from the marketplace](./docs/reference.md#plugin-only-from-the-marketplace)

You can also hand the job to a coding agent. Paste it the prompt below. It shows you what would change and waits for your yes.

<details>
<summary>Install prompt for a coding agent</summary>

Copy the whole block:

```text
Please install LitClaude, a plugin for Claude Code, on this computer.

- Use only the official npm package @litfamily/litclaude; add no other source, except the skill pack
  below if I say yes to it. Leave hook approvals,
  folder trust and sign-in to me.
- Check that Node.js, npm and Claude Code are here. Then preview, which changes nothing:
  npx --yes @litfamily/litclaude@latest --dry-run install --yes
  Show me what it would change.
- Ask me whether to keep every default; the install line below does. These are the choices:
  Status-line colour: cyan. Output style: None. I can pick both later in my own terminal with
  npx --yes @litfamily/litclaude@latest install
  Icon font: no question; the install and the update add it only when no icon font is here, and a failed
  download never fails the install. --icon-font adds it in any case. It is
  SymbolsNerdFontMono-Regular.ttf with its licence, put in ~/Library/Fonts (macOS) or
  ~/.local/share/fonts (Linux); Windows gets no font.
  Auto handoff: off, or the percent I saved before; --auto-handoff <percent|off> sets it for every project.
  Co-Authored-By line: stays. I can turn it off later with
  npx --yes @litfamily/litclaude@latest config attribution off
  LitFamily block: added to my global CLAUDE.md; --no-agent-file leaves that file alone.
  Skill pack: No. It would add 17 skills that make decks, documents, workbooks, figures, web interfaces,
  covers and films, and 3D scenes, from github.com/wjgoarxiv/wjgoarxiv-skills (rendering 3D needs Blender,
  which it does not install). If I give no answer, or say keep every default, install nothing and say no
  more about it. The install's --yes is not a yes to it.
  The status line and the LIT card are on after the install, with no flag.
  Wait for my answer.
- When I say yes, install:
  npx --yes @litfamily/litclaude@latest install --yes
  To update an installed LitClaude, run this line in its place:
  npx --yes @litfamily/litclaude@latest update --yes
- Check it:
  npx --yes @litfamily/litclaude@latest doctor
  It should end in DOCTOR_PASS, and print one ROUND_ENDS: line. If a step fails, show me the lines
  and stop.
- Only if I said yes to the skill pack, and only after the install finished, run:
  npx --yes @litfamily/litclaude@latest extensions install --all --yes
- Show me this and ask if both ends are round:  LIT 
  If I see boxes, tell me that round ends need a full Nerd Font as my terminal's own font, or Symbols
  Nerd Font Mono as its fallback font (iTerm2 Non-ASCII Font, VS Code terminal.integrated.fontFamily,
  kitty symbol_map). Terminal.app has no fallback setting, so it needs the full Nerd Font. Over SSH or
  from a phone, leave it.
- Finally, remind me to quit Claude Code and start it again so the plugin loads. Signing in and
  answering Claude Code's own questions stay with me.
```

</details>

<p align="center">
<a href="https://www.npmjs.com/package/@litfamily/litclaude"><img src="https://img.shields.io/npm/v/@litfamily/litclaude?color=FF6337&amp;label=npm" alt="npm version" /></a>
<a href="https://www.npmjs.com/package/@litfamily/litclaude"><img src="https://img.shields.io/npm/dm/@litfamily/litclaude?color=D7F75B" alt="npm downloads per month" /></a>
<a href="./LICENSE"><img src="https://img.shields.io/badge/license-MIT-blue" alt="MIT license" /></a>
<a href="https://github.com/wjgoarxiv/litclaude/stargazers"><img src="https://img.shields.io/github/stars/wjgoarxiv/litclaude?style=flat" alt="GitHub stars" /></a>
</p>

<p align="center"><a href="#install">Install</a> &nbsp; <a href="#quick-start">Quick start</a> &nbsp; <a href="#what-you-see">Showcase</a> &nbsp; <a href="./docs/guide.md"><img src="./docs/assets/readme/lucide-book-open.svg" width="16" alt="" /> Guide</a> &nbsp; <a href="./docs/skills.md">Skills</a> &nbsp; <a href="./docs/guide.md#safety"><img src="./docs/assets/readme/lucide-shield-check.svg" width="16" alt="" /> Safety</a> &nbsp; <a href="./README_ko-KR.md">한국어</a></p>

## What you see

**Before.** You ask Claude for a feature. It writes the code and says it is finished. A day later you find that
the tests never ran.

**With `lit`.** You send the same request with one word in front. If your project has a test command, Claude first
asks whether "the tests pass and this is done" should be the goal. You answer `yes` or `no`:

<p align="center"><img src="./docs/assets/showcase/loop-ignition.webp" width="820" alt="After typing lit loop make the CSV parser keep commas inside quoted fields: the LIT mark, the line LIT IGNITED · lit-loop, and the question Set goal for this lit-loop: /goal `npm test` exits 0 and this is done … (yes / no), with what yes and no do." /></p>

Then Claude writes a test that fails, makes the change, and runs the test again. The LIT card, a small panel by the
prompt, ticks off each stage. It says COMPLETE when every point of the goal has passed:

<p align="center"><img src="./docs/assets/showcase/card-done.webp" width="820" alt="The LIT card at the end: PIN, RED, GREEN, VERIFY, REVIEW and RECORD all ticked, DONE in the corner, and COMPLETE · goal met · 5/5 criteria · npm test passed." /></p>

Here is one whole request, from the first word to the finished card:

<!-- demo-gif --><p align="center"><img src="./docs/assets/demo.webp" width="960" alt="A silent loop of one LitClaude request in Claude Code, in eight captioned steps. The prompt &quot;lit fix the --shout flag so it prints capitals, with a test&quot; is sent and the reply opens with LIT IGNITED · lit-loop, with fire words such as Igniting and Stoking on the working line. The LIT card above the prompt draws its map, PIN, RED, GREEN, VERIFY, REVIEW and RECORD, at criterion 0/1, and three subagent lanes, lit-executor, qa-runner and lit-verifier, run under it. The new npm test fails first and the map turns RED; after the fix it passes 2/2 and node greet.js --shout Ada prints HELLO, ADA!. The card ends on COMPLETE · goal met · 1/1 criteria and DONE ✓." /></p>

<p align="center"><sub>The film shows an earlier release. The card, the hook text and the status line are LitClaude's own output; the Claude Code chat around them is redrawn.</sub></p>

## Quick start

Open Claude Code in a project and write your request the way you always do, with `lit` at the start or at the end:

```text
lit fix the date parsing bug in src/dates.js, with a test
```

The reply opens with `🔥 LIT IGNITED · lit-loop 🔥` and closes with a short report. Most days this is all you need.
These are the other words worth knowing:

| Type this | What you get |
| --- | --- |
| `lit plan <task>` | A written plan. Nothing is edited until you answer `yes` |
| `lit review <scope>` | A review from five angles, problems first |
| `lit research <question>` | An answer with its sources |
| `handoff` | Decisions and the next step, saved to a file |
| `lit now` | What is done, what is running, and what you do now |

Leave `lit` out and Claude Code works as usual: no LitClaude workflow starts. One question is an exception. Ask only
"What should I do now?" and you get the `lit now` answer.

[Every word you can type](./docs/guide.md#every-route) · [every command and setting](./docs/reference.md#commands-and-settings)

## What it is good at

### Let it run while you are away

Type `lit plan <task>`, read the plan, and answer `yes`. LitClaude saves a copy of your project files, and Claude works
through the plan row by row. LitClaude asks you nothing on the way. Claude does not push, publish, tag, raise a version
or read secrets during the run. It skips such a step and writes it down for you.

At the end you get one report: what is done, what is blocked and why, and what was skipped. If you do not like the result,
bring your saved files back with `npx @litfamily/litclaude@latest start-work restore <work-id>`; the report names the id.

<p align="center"><img src="./docs/assets/showcase/end-report.webp" width="820" alt="End-of-run list from a run that asked nothing: start-work ended by itself and nothing waits for an answer; Done: 1 of 2 rows, 1. First task; Blocked: 2. Second task (needs the release token); Skipped, not run (1), git push origin main; and the restore line litclaude-ai start-work restore work-pics." /></p>

Three things to know before you walk away. Claude Code's own permission questions still appear, and one of them can hold the
run until you answer. The saved copy needs Git; without it, LitClaude holds risky steps for your answer. The run commits only
when the plan names the branch.
[How a run works](./docs/reference.md#long-runs-that-finish-themselves)

### Get proof with "done"

A `lit` task ends with what Claude checked and what it could not check. If the code changes after the last passing check,
LitClaude warns that the check is out of date.

### Stop today, go on tomorrow

Type `handoff` before you stop. Claude writes the decisions and the next step to a file and tells you where it is. In
the next session, ask Claude to read that file, and you do not have to explain the project again. If you lost the thread, type
`lit now`.

LitClaude can also save this note when a long chat fills up. This automatic handoff note is off until you choose a percentage,
at install or later. Claude then writes the note at that point and asks you to run `/compact`
([automatic handoff](./docs/reference.md#automatic-handoff)).

### See what is going on

The LIT card shows the stage, the helpers working beside Claude, and how full the context is. The status line below shows the
model, your usage and the Git branch. Both are on after the install. The card needs Claude Code 2.1.287 or later.

<p align="center"><img src="./docs/assets/showcase/card-threads.webp" width="820" alt="The LIT card: lit-loop running, start-work blocked at GREEN 2/5 beneath it, three helper lanes running (executor at 3/6, librarian-researcher at 1/4, lit-verifier at 1/3), skill pills for start-work and lit-loop, context 23%, 5h 31%, 1w 58%, branch main, and a pixel sunset on the right." /></p>

<p align="center"><img src="./docs/assets/showcase/statusline.webp" width="820" alt="Status line: the LIT pill with the release, O5.5 [xhigh], ctx 23%/1m, 5h 31% resets in 2h13m, 1w 58% ↻ 3d5h ! out ~3d, git main, and the last prompt under it." /></p>

## It also does this

- **Finds the weak spots of a plan.** `lit crucible` says how a plan could fail and when to stop.
- **Clears up a vague idea.** `/litclaude:deep-interview <idea>` asks questions until the goal is clear.
- **Brings its own helpers.** Eleven of them share the work: writing, testing, reviewing, research and Korean prose ([agents](./docs/agents.md)).

[All skills, with pictures](./docs/skills.md)

### Extensions

Seven extra plugins make files, pictures and 3D scenes. They come from
[wjgoarxiv-skills](https://github.com/wjgoarxiv/wjgoarxiv-skills). Ask for a slide deck, and Claude asks once whether to install
the plugin. After your `y` it installs it and makes the deck.

| Plugin | What it makes |
| --- | --- |
| `decks` | PowerPoint decks |
| `documents` | Word reports, proposals and manuscripts |
| `sheets` | Excel workbooks with live formulas |
| `figures` | Diagrams, journal figures, and plant drawings with `lit-schematic` |
| `design` | Web pages, and a visual check of a finished one |
| `video-covers` | Short films and README covers |
| `3dscenes` | 3D scenes. Rendering needs Blender, which you install yourself |

Claude does not offer `3dscenes` by itself. Say yes to the skill pack at install, or run
`npx @litfamily/litclaude extensions install 3dscenes`. [Installing by hand, updating, removing](./docs/reference.md#extensions)

<p align="center"><img src="./docs/assets/showcase/deck-newsroom.webp" width="820" alt="Contact sheet of a ten-slide newsroom-style deck: black masthead bands, an orange data series, bar and line charts and big figures." /><br /><sub>A ten-slide deck from the <code>decks</code> plugin.</sub></p>

### If you use the Tern terminal

[Tern](https://docs.stencil.so/tern/) opens `claude` in a chat window of its own, where the LIT card and the status line do not
show by themselves. LitClaude can put both into that chat, but only after your yes:

```bash
npx @litfamily/litclaude@latest tern install
```

With the card in, each chat shows the LIT card above its input and the status line under it, and the sidebar lists your Claude chats: the one that waits for you, the ones at work and the ones that are finished.

<p align="center"><img src="./docs/assets/showcase/tern.webp" width="820" alt="A Tern window with three Claude chats for made-up projects. The open chat, bakery, runs a start-work plan: the pixel LIT mark and the line LIT IGNITED · start-work, the LIT card with the plan order-page.md at work 3/6, the next row 4. Message the baker and the start-work skill, and under the input the status line with local-lab, ctx 24%/200k and git order-page, and the last request lit start work. Under the tabs the list shows Jeju post photo waiting with the question Which one should come first?, Ingredient search finished, and Phone number check at work, 3/6." /><br /><sub>Three Claude chats in Tern. The answers come from a stand-in model on the same computer.</sub></p>

`tern remove` takes them out again. [The card in Tern, on a phone and in WSL](./docs/reference.md#in-the-tern-terminal)

## Limits

- **Claude can still be wrong.** LitClaude makes it test and report. Read the report before you rely on the work.
- **The stop before a push is no sandbox.** While Claude works through a plan alone, a guard reads each command as text. A
  script that Claude wrote can still do something the guard does not see. [Safety](./docs/guide.md#safety)
- **The saved copy leaves some files out:** files over 5 MB, `node_modules`, `.env` files and keys.
- **It needs Claude Code.** The chat in the Claude app has its own, smaller build
  ([LitClaude in the Claude app](./docs/reference.md#in-the-claude-app-or-duet)).
- **It goes online for updates.** LitClaude asks the npm registry for a new release at most once a day, and you can turn that off
  ([privacy](./docs/privacy.md)).

## Check, update, remove

```bash
npx @litfamily/litclaude@latest doctor
```

`doctor` checks that everything is in place and ends in `DOCTOR_PASS`. New releases install by themselves. To get one now, use `update`
in place of `doctor`; to take LitClaude out, use `uninstall`. The `.litclaude/` folders in your projects hold your own records, so
`uninstall` leaves them there.

## Learn more

| Page | What it covers |
| --- | --- |
| [Guide](./docs/guide.md) | Every install option, each way of working, safety |
| [Reference](./docs/reference.md) | The LIT card, long runs, all commands and settings |
| [All skills](./docs/skills.md) | One row and one picture per skill |
| [Hooks](./docs/hooks.md), [agents](./docs/agents.md), [privacy](./docs/privacy.md) | What runs, who runs it, and what leaves your machine |
| [Moving from an older install](./docs/migration.md) | Package names, ownership conflicts, npm or marketplace |
| [Native `/goal`](./docs/native-goal-surface.md), [workflow audit](./docs/workflow-compatibility-audit.md) | How LitClaude fits Claude Code's own features |
| [Development](./docs/development.md), [release history](./CHANGELOG.md) | Working on LitClaude, and what changed per version |

## LITFAMILY

LitClaude is one of eight. Each LitFamily product is made for its own coding agent and works on its own, so install only the one
you use: LitClaude, [LitHermes](https://github.com/wjgoarxiv/lithermes), [LitCodex](https://github.com/wjgoarxiv/litcodex),
[LitOpenCode](https://github.com/wjgoarxiv/litopencode), [LitGrok](https://github.com/wjgoarxiv/litgrok),
[LitMuse](https://github.com/wjgoarxiv/litmuse), [LitGravity](https://github.com/wjgoarxiv/litgravity)
and [LitPi](https://github.com/wjgoarxiv/litpi) (for pi and oh-my-pi). The [LitFamily page](https://github.com/wjgoarxiv/litfamily) shows them side by side.

<p align="center"><img src="./docs/assets/readme/ascii-readme.svg" width="480" alt="LitClaude ASCII logo" /></p>

<details>
<summary>Copy ASCII logo</summary>

```text
                             ▄▄▄▄
                   ▗███▌   ▗██████▖
 ▗▄▄▄▄▄          ▗▟████▌   ▝██████▘
 ▐█████        ▗▟██████▌    ▝▀▜█▀▘
 ▐█████      ▗▟███████▄▄▄▄▄▄▄▄▄▄▄▄▄▄▄▄▄▄▄▄
 ▐█████    ▗▟█████████████████████████ ▐█▀
 ▐█████    ████████████████████████████▀
 ▐█████    ██▛▘   ▄ ▄▄▄▄▖▄▄▄▄▄▄▄▄▄▄▄▄▄▖
 ▐█████    ▀    ▄██ ████▌█████████████▌
 ▐█████       ▄████ ████▌█████████████▌
 ▐█████     ▄█████▛                                 claude
 ▐█████  ▗▟█████▀▘       ▄▄▄▄▄     ▗▖               ──────────────
 ▐█████ ▐█████▀          █████     ▐▛▀              hermes · codex
 ▐█████ ▐███▀            █████                      opencode · grok
 ▐█████ ▐█▀              █████                      muse · gravity
 ▐█████ ▝                █████
 ▐█████▄▄▄▄▄▄▄▖          █████
 ▐███████████▛           █████
 ▐██████████▀            █████

```

</details>

If LitClaude saves you from explaining the same project twice, a star on GitHub helps other Claude Code users
find it.

To contribute, start with the [contributing guide](./CONTRIBUTING.md); questions go to
[support](./SUPPORT.md), security reports follow [security](./SECURITY.md), and the
[code of conduct](./CODE_OF_CONDUCT.md) applies to everyone. LitClaude is released under the
[MIT license](./LICENSE). It is an independent project, not made by or affiliated with Anthropic.
The LitClaude and LitFamily names and logos are covered separately by the
[trademark policy](./TRADEMARK.md): a fork is welcome under a name of its own.
