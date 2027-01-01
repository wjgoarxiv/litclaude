# LitClaude reference

Everything the [README](../README.md) keeps short is here in full. For a tour with pictures, read the [guide](./guide.md).

## Contents

- [Why LitClaude](#why-litclaude)
- [Ways to start](#ways-to-start)
- [Install switches](#install-switches)
- [What install writes](#what-install-writes)
- [Plugin only, from the marketplace](#plugin-only-from-the-marketplace)
- [In the Claude app or Duet](#in-the-claude-app-or-duet)
- [Extensions](#extensions)
- [More screens](#more-screens)
- [The LIT card](#the-lit-card)
- [In the Tern terminal](#in-the-tern-terminal)
- [In the Claude app, Cowork and Duet](#in-the-claude-app-cowork-and-duet)
- [Invite a friend](#invite-a-friend)
- [Skills and helpers, on their own](#skills-and-helpers-on-their-own)
- [Automatic handoff](#automatic-handoff)
- [Long runs that finish themselves](#long-runs-that-finish-themselves)
- [While you are away](#while-you-are-away)
- [What you get](#what-you-get)
- [How it works](#how-it-works)
- [Requirements, update and uninstall](#requirements-update-and-uninstall)
- [Commands and settings](#commands-and-settings)
- [Marks on outputs](#marks-on-outputs)
- [The LitFamily block in CLAUDE.md](#the-litfamily-block-in-claudemd)
- [Commit and pull request attribution](#commit-and-pull-request-attribution)
- [How to tell the official build](#how-to-tell-the-official-build)

## Why LitClaude

Starting a Claude Code task (a bug fixed, a screen built, a project finished) takes one sentence; the trouble
comes later. The conversation grows, the context gets compacted, the session ends, and next time you have to
work out what you decided, what you checked and what comes next, while "done" often means the model said so.
LitClaude gives each session a routine, and for a bigger change `lit plan` writes a plan you approve before
anything is edited.

Claude Code still runs the session and picks the model; LitClaude adds the way of working on top. It suits
people who already use Claude Code on real projects and want proof before "done" and a session that picks up
where the last one stopped. It helps most on work that runs longer than one sitting, such as a feature with
tests, a refactor or a research question, and it is useful outside code too, for slides, Word reports and
stiff Korean or English prose.

## Ways to start

**The easy way.** Write your request as usual and put `lit` at the start or at the end:

```text
fix the date parsing bug in src/dates.js lit
```

Claude sets the goal, writes a failing test, fixes the bug, checks the result and tells you what it checked.
Most tasks need nothing more.

The end of the request works just like the start. When the project has a test command, Claude first asks once
whether to set Claude Code's goal to the words before `lit`, and you answer `yes`, `edit` or `no`. `lit-loop`
and `litwork` also work at either end and start the same workflow wherever you put them. `lit continue` picks
up the work you already have and asks no new question.

**The full workflow.** For a bigger job, go one step at a time. Each step leaves a file the next step reads,
and you can skip any step you do not need.

| Step | Type | What happens |
| --- | --- | --- |
| 1. Explore | `/litclaude:lit-brainstorm <question>` | Many options, scored, cut to a short list |
| 2. Clarify | `/litclaude:deep-interview <idea>` | Claude asks questions until the goal is clear |
| 3. Plan | `lit-crucible <approach>` or `/litclaude:lit-plan <task>` | Crucible attacks the approach first, then plans, and `lit crucible` on a saved plan says how it would fail; lit-plan writes the steps and waits for your yes |
| 4. Build | `yes` to the plan, or `/litclaude:lit-loop <task>` | Claude works through it with tests and checks |
| 5. Review | `/litclaude:review-work` | A review in five lanes, findings first |
| 6. Hand off | `handoff` | Decisions and the next step, saved to a file |

**Without `lit`.** Nothing happens. A plain request starts no workflow, and LitClaude adds nothing to it, with
one exception: when the request clearly asks for a diagram, a plot of measured data, a kinetic-type film, a
visual check of a built page or a wiki, Claude sees that skill as a candidate beside "none" and decides whether
it fits. A skill that lives in an extension plugin is offered only when you have installed that plugin. A few
short parts are always on and still apply: the rules note and the reader contract at the start of a session,
the check on reader-facing text Claude writes, and the run guard whenever a start-work run is open.

## Install switches

A new install starts in the `safe` permission mode, which adds no permission rules, and leaves the rest of
your Claude settings as they are. Quit Claude Code and start it again afterwards so the plugin loads. Two
switches change how the install runs:

- `--yes` after `install` keeps the default colour and style, for when you would rather not answer questions.
- `--dry-run` before `install` prints every change and makes none, for when you want to look first:
  `npx @litfamily/litclaude@latest --dry-run install`.

[Permission modes, version pins, global installs and every other switch](./guide.md#installation-reference).

## What install writes

It helps to know where an installer writes before you let it near your Claude settings. LitClaude's installer
works in five numbered steps, each writing to a folder you can open yourself, and records every write as
LitClaude's own, which is how `uninstall` can take its entries out and leave the rest of your settings where
they were; `--dry-run` prints the same list before anything happens.

<p align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="./assets/readme/diagrams/install-writes.en.dark.png" />
    <img src="./assets/readme/diagrams/install-writes.en.light.png" width="900" alt="What install writes, and where. litclaude install runs down a column of steps, each with an arrow to the place it writes: 1 plugin payload, copied to ~/.claude/plugins/cache/litclaude-ai/litclaude/&lt;version&gt;/ with an ownership receipt; 2 local marketplace, written to ~/.litclaude/marketplaces/litclaude-ai/ as .claude-plugin/marketplace.json; 3 Claude registry, registered in ~/.claude/settings.json (enabledPlugins, statusLine, permissions) and in plugins/installed_plugins.json and known_marketplaces.json; 4 compatibility copy in ~/.litclaude/litclaude-ai/&lt;version&gt;/, with ~/.litclaude/current pointing at it; 5 install check, which reads the four steps back and shows INSTALL_PASS; then the CLAUDE.md block, added to ~/.claude/CLAUDE.md only between its own markers, after asking and with a backup first. The column ends with restart Claude Code. Cards below describe --dry-run, doctor, update and uninstall. Folders under ~/.claude are drawn in cyan, folders under ~/.litclaude in orange." />
  </picture>
</p>

<details>
<summary>The five steps in words</summary>

1. The plugin is copied into Claude Code's plugin cache.
2. A small local marketplace goes under `~/.litclaude`, so Claude Code can register the plugin without a
   GitHub login.
3. The plugin, the status line and your permission mode are written into `~/.claude/settings.json` and Claude
   Code's two plugin registries.
4. A second copy under `~/.litclaude/litclaude-ai/` backs the helper commands.
5. The last step reads all four back before it prints `INSTALL_PASS`.

Only after that, and only after asking you, does the short LitFamily block go into `~/.claude/CLAUDE.md`.

</details>

## Plugin only, from the marketplace

If you only want the plugin, without the status line or the installer, Claude Code can add it from the
LitFamily marketplace:

```text
/plugin marketplace add wjgoarxiv/litfamily
/plugin install litclaude@litfamily
```

Pick one of the two routes, because enabling the plugin both ways loads its hooks twice.
[Choosing between the npm and marketplace routes](./migration.md#scoped-npm-migration).

## In the Claude app or Duet

The Claude app (desktop and web) and Duet have no hooks, status line or command line, so they get a separate
build, `litclaude-app`: the same skills, cut down to the parts that work in a chat. Download the
`litclaude-app` zip from the newest [app release](https://github.com/wjgoarxiv/litclaude/releases?q=app-v&expanded=true), then open Customize > Plugins > Upload plugin and choose it. Duet lists the plugin
once it is uploaded.

Put `lit` anywhere in a message and the reply starts with the LIT banner; then Claude does the task and checks it.
Long autonomous runs (start-work, litgoal, lit-team) need Claude Code and stay there.

## Extensions

LitClaude's core is complete and works on its own: the lit workflows, planning, review, research, handoffs and
Korean prose all ship in this package. The 17 skills that make files and 3D scenes are LitFamily extensions, seven
Claude Code plugins on the extension shelf [wjgoarxiv-skills](https://github.com/wjgoarxiv/wjgoarxiv-skills),
and installing the ones you use beside LitClaude gives you the full LitFamily experience. Nine are the same
skills LitClaude used to ship; the tenth, lit-xlsx for Excel workbooks, started on the shelf. A same-name stub
in LitClaude hands your request to each one once it is installed. When it is not, Claude asks you once, y/N,
and on a yes installs it and carries on with your request; you never type an install command. The seven
3D skills (`3dscenes`) have no stub, so no request asks for them: the installer's offer of the whole pack, one y/N at
its end (Enter is No, and a No is remembered), or `extensions install 3dscenes` adds them. Rendering 3D needs Blender,
which the pack does not install. Someone who already has the ten and never said no is offered only the 3D plugin.

<p align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="./assets/readme/diagrams/core-extensions.en.dark.png" />
    <img src="./assets/readme/diagrams/core-extensions.en.light.png" width="900" alt="What ships in LitClaude, and what you add. Left, the LitClaude core of 33 skills in five groups: work loops (lit-loop, lit-plan, start-work, review-work, litwork, litgoal, lit-team, deep-interview, lit-brainstorm, ultra-brainstorm, lit-crucible), code craft (lit-code, debugging, refactor, lit-burnoff, lit-burnoff-file, lit-commit, structural-search, lit-init, lsp-setup), research and prose (litresearch, autoresearch, autoconference, lit-hijack, lit-comprehend, browser-drive, wikify, lit-humanizer), pick up later (lit-handoff, lit-adhd) and runs on its own (rules, lsp, comment-checker), with a card for 11 agents, hooks, the LIT card, the status line, MCP and LSP. Middle, ten same-name stubs inside LitClaude: frontend-ui-ux, lit-diagram-drawer, lit-docx, lit-pptx, lit-schematic, lit-scientific-visualization, lit-typographic-motion, lit-xlsx, readme-studio and visual-qa. Right, seven extension plugins from wjgoarxiv-skills. The stubs hand off to six of them: decks (lit-pptx), documents (lit-docx), figures (lit-diagram-drawer, lit-schematic, lit-scientific-visualization), design (frontend-ui-ux, visual-qa), video-covers (lit-typographic-motion, readme-studio) and sheets (lit-xlsx). The seventh, 3dscenes (3d-director, 3d-build, 3d-lookdev, 3d-assets, 3d-web, 3d-review, 3d-plant), has no stub and you add it yourself. A band at the bottom gives the four install steps (check for a same-name skill of your own, move it aside into extension-backups, claude plugin install copies the plugin into Claude Code's cache, and Claude Code's installed_plugins.json records it), the litclaude-ai extensions verbs that run them (list, check, install, update, remove, prune-backups, the changing ones only with --yes), and a note that a stub answers with the install line when its plugin is missing." />
  </picture>
</p>

On the left is the core: 33 skills grouped by the job they do, plus the agents, hooks, LIT card, status line
and the MCP and LSP servers around them. The middle column holds the ten stubs, which ship in the same
package and keep the old skill names, so a deck request or a bare `lit-pptx` still lands somewhere; the band
at the bottom shows the four steps an install takes and the `litclaude-ai extensions` commands that run them
for you.

To install by hand instead, add the shelf once, then install the plugins you want, and run `/reload-plugins` or
open a new session:

```bash
claude plugin marketplace add wjgoarxiv/wjgoarxiv-skills
claude plugin install decks@wjgoarxiv-skills   # or documents, sheets, figures, design, video-covers, 3dscenes
```

| Plugin | Skills | What it makes |
| --- | --- | --- |
| `decks` | lit-pptx | PowerPoint decks |
| `documents` | lit-docx | Word reports, proposals and manuscripts |
| `sheets` | lit-xlsx | Excel workbooks with live formulas, recalculated and checked as rendered sheets |
| `figures` | lit-diagram-drawer, lit-schematic, lit-scientific-visualization | diagrams, P&IDs and cutaways, journal figures |
| `design` | frontend-ui-ux, visual-qa | web interfaces and the visual check of a built one |
| `video-covers` | lit-typographic-motion, readme-studio | short films and README covers |
| `3dscenes` | 3d-director, 3d-build, 3d-lookdev, 3d-assets, 3d-web, 3d-review, 3d-plant | 3D scenes: Blender stills and clips, three.js pages, plant models |

> [!WARNING]
> A skill of your own named like an extension, an old copy of `lit-pptx` for example, loads beside
> `decks:lit-pptx` and competes with it for the same requests. Check for one before the first install, as
> described in the first block below.

<details>
<summary>Check for a same-name skill and move it aside</summary>

Claude Code reads personal skills from `~/.claude/skills` and a project's skills from `.claude/skills`. This
line lists such a folder for one skill and prints nothing when there is none:

```bash
ls -d ~/.claude/skills/lit-pptx .claude/skills/lit-pptx 2>/dev/null
```

If it lists one, move the folder whole into a dated folder under `~/.claude/extension-backups/`
(or `.claude/extension-backups/` in the project for a project copy). Claude Code does not read those folders,
and your files stay there as they were. Each stub prints the move line for its own skill, and so does the
installer notice when it finds such a folder.

</details>

<details>
<summary>Update an extension</summary>

Refresh the shelf first and then the plugin:

```bash
claude plugin marketplace update wjgoarxiv-skills
claude plugin update decks@wjgoarxiv-skills   # or the plugin you installed
```

The first line fetches the shelf's current catalog; without it, the second compares against the catalog it
fetched last time. The second installs a new copy only when the plugin's version number has changed, and
otherwise says it is already at the latest version. The new copy loads after `/reload-plugins` or in a new
session, and updating LitClaude itself leaves the extension plugins alone.

</details>

<details>
<summary>Let <code>litclaude-ai extensions</code> run these lines for you</summary>

LitClaude's own CLI reads Claude Code's record of installed plugins, looks for a skill of your own with an
extension's name, and then runs the same `claude plugin` lines in the same order. A command that would change
something first prints the lines it would run; in a terminal it then asks `Install now? [y/N]` (or Update now,
Remove now), and `--yes` runs them without asking. A run with no terminal, CI, `--dry-run` or `--json` never
waits and changes nothing without `--yes`. Install stops at a
same-name skill of your own and prints its move line, and remove never touches such a folder.

```bash
litclaude-ai extensions list                  # what is installed, and any skill of yours with an extension's name
litclaude-ai extensions check                 # what needs action, each with the line that fixes it
litclaude-ai extensions install decks --yes   # adds the shelf if needed, then installs the plugin
litclaude-ai extensions update --yes          # refreshes the shelf, then updates every installed plugin
litclaude-ai extensions remove decks --yes    # uninstalls the plugin through Claude Code
litclaude-ai extensions prune-backups         # lists the dated folders in extension-backups; --yes deletes them
litclaude-ai extensions prune-versions        # lists old LitClaude version folders; --yes deletes them
```

Offline, `--from <path>` points the shelf at a local clone of wjgoarxiv-skills. `litclaude-ai doctor` prints
one line about the extensions, and when the notice finds a same-name folder it also points at
`litclaude-ai extensions check`. Nothing changes until you run a line.

</details>

<details>
<summary>What an upgrade from a built-in version leaves on disk</summary>

The installer ends every install or update with a short extensions notice and the one y/N offer of the skill pack,
and the first session on a new version shows the notice once. After an upgrade from a version that still had these skills built in, the same
notice also lists what that version left on disk:

- **Old version folders** under `~/.claude/plugins/cache/litclaude-ai/litclaude/` and
  `~/.litclaude/litclaude-ai/`. Delete them once older Claude Code sessions are closed.
- **The `office-runtime` and `motion-runtime` caches** under `~/.cache/litclaude/`. The decks, documents and
  video-covers plugins reuse them, so delete those only if you do not install the extensions.

</details>

## More screens

The card, the status line, the hook text and the lit-adhd answers below are real output of LitClaude's own code, captured from a
throwaway project. The lit-hijack part shows a port report and its proof from a Claude Code session.

### Watch a run

The LIT card sits under the prompt and draws what is running now. Here start-work runs under a paused
lit-loop, and three helpers work beside it, each with its state. The status line under it shows the
model, how full the context is, and both usage windows; the weekly one turns amber when, at this pace,
it would run out before it resets.

<table>
<tr><td colspan="2" valign="top"><img src="./assets/showcase/card-threads.webp" width="820" alt="The LIT card: lit-loop running, start-work blocked at GREEN 2/5 beneath it, three helper lanes running (executor at 3/6, librarian-researcher at 1/4, lit-verifier at 1/3), skill pills for start-work and lit-loop, context 23%, 5h 31%, 1w 58%, branch main, and a pixel sunset on the right." /><br /><b>LIT card</b> · a run with three helpers</td></tr>
<tr><td colspan="2" valign="top"><img src="./assets/showcase/statusline.webp" width="820" alt="Status line: the LIT pill with the release, O5.5 [xhigh], ctx 23%/1m, 5h 31% resets in 2h13m, 1w 58% ↻ 3d5h ! out ~3d, git main, and the last prompt under it." /><br /><b>Status line</b> · context and usage at a glance</td></tr>
</table>

### Start with a goal, end with proof

Type `lit loop` and a task. If the project has a test command, LitClaude offers a goal you can accept
with one word: the tests pass and the task is done. The card then counts the goal's criteria, and the
run only reads COMPLETE once they all pass.

<table>
<tr><td width="50%" valign="top"><img src="./assets/showcase/loop-ignition.webp" width="400" alt="After typing lit loop make the CSV parser keep commas inside quoted fields: the LIT mark, the line LIT IGNITED · lit-loop, and the question Set goal for this lit-loop: /goal `npm test` exits 0 and this is done … (yes / no), with what yes and no do." /><br /><b>lit-loop</b> · the goal question<br /><code>lit loop make the CSV parser keep commas inside quoted fields</code></td><td width="50%" valign="top"><img src="./assets/showcase/card-done.webp" width="400" alt="The LIT card at the end: PIN, RED, GREEN, VERIFY, REVIEW and RECORD all ticked, DONE in the corner, and COMPLETE · goal met · 5/5 criteria · npm test passed." /><br /><b>LIT card</b> · done means checked</td></tr>
</table>

### Let it run, then read one report

A plan you approve with `yes` runs without asking you anything. Before the first step, LitClaude saves a copy of
your project files, so there is a restore point. Then Claude does every local step itself and refuses only a
short list of things that leave your machine or cannot be undone, such as a push, a publish, a tag or a version
bump. When the run ends, you get one report: the rows done, what was skipped, and the one command that puts the
project back as it was. If you would rather be asked, `npx @litfamily/litclaude@latest config autonomy ask` gives you the asking
run, where those steps wait in a list for your answer. The pictures show the two lists.

<table>
<tr><td colspan="2" valign="top"><img src="./assets/showcase/inbox.webp" width="820" alt="End-of-run list: start-work is waiting on you; waiting row 4, bump to 0.3.1, tag and publish; four parked steps npm version patch, git tag v0.3.1, npm publish --access public and git push origin main --tags; answers lit approve x, lit deny, lit skip-row and lit pause." /><br /><b>start-work</b> · the end-of-run list of the asking run</td></tr>
<tr><td colspan="2" valign="top"><img src="./assets/showcase/end-report.webp" width="820" alt="End-of-run list from a zero-touch run: start-work ended by itself and nothing waits for an answer; Done: 1 of 2 rows, 1. First task; Blocked: 2. Second task (needs the release token); Skipped, not run (1), git push origin main; and the restore line litclaude-ai start-work restore work-pics." /><br /><b>start-work</b> · the end-of-run list of the zero-touch run</td></tr>
</table>

### See where things stand

`lit now` says where things stand. In a session that has work, it shows each stage, what is happening, and what you have
to do, which may be nothing. In a new session it shows the card of your recent sessions. You can also just ask, without
`lit`: "What should I do now?" gets the same answer when it is the whole message. It only reads, so running work goes on
and a question waiting for your answer stays open.

That card reads your sessions, plans and Git and answers in six lines: what changed since you last looked, the one thing
to do now, and what to type. Add `--en` or "in English" for English. `lit now detail` opens the whole board from any
session. `lit adhd` is the same command as `lit now`.

<table>
<tr><td width="50%" valign="top"><img src="./assets/showcase/adhd-verdict-en.webp" width="400" alt="The lit now card in English: Since 09:10: 1 finished, 1 waiting on you; Do now: in payments-api: approve or cancel the parked step of release-v2; Type: lit approve; Why: the run waits for approval (1 parked step(s)), and if not, the run stays parked with nothing lost; Read 2/2 sessions." /><br /><b>lit now</b> · the six-line card in English<br /><code>lit now --en</code></td><td width="50%" valign="top"><img src="./assets/showcase/adhd-verdict-ko.webp" width="400" alt="The lit now card in Korean: 09:10 이후: 1개 끝남, 1개가 너를 기다림; 지금 할 일: payments-api에서 release-v2의 멈춘 단계 승인 또는 취소; 입력: lit approve; 이유: 작업이 승인을 기다림 (멈춘 단계 1개), 안 하면 계속 멈춰 있고 잃는 것은 없음; 읽음 2/2 세션." /><br /><b>lit now</b> · in Korean<br /><code>lit 지금</code></td></tr>
</table>

### Learn from others

Point <code>lit hijack</code> at an article, a post, a PDF or a repository and name your own skill. It records
where each source came from and what its licence allows, writes a spec in its own words, has it built in
isolation, runs the old and new skill on the same held-out prompt, and ends with a port report.

<table>
<tr><td width="50%" valign="top"><img src="./assets/showcase/hijack-report.webp" width="400" alt="The port report: five mechanisms taken with their parity results (2/2 new runs against 0/2 old), six left with reasons, a provenance table marking the source ideas-only, and exposure, credit and review-by sections." /><br /><b>lit-hijack</b> · port report<br /><code>lit hijack https://x.com/… into .claude/skills/promo-brief</code></td><td width="50%" valign="top"><img src="./assets/showcase/hijack-ab.webp" width="400" alt="Contact sheet of four promo briefs side by side, two from the old skill and two from the new one, with the new briefs carrying takeaway, real assets, timed scenes and reject-if sections." /><br /><b>lit-hijack</b> · old skill against new<br /><sub>Two runs of the old skill beside two of the new one on the same prompt. The old briefs invent product features; the new ones ask instead.</sub></td></tr>
</table>

## The LIT card

While you work, LitClaude keeps a small card just above the prompt. It shows where you are in the LIT
workflow, what Claude is doing at this moment and which skills it has used, so you can follow Claude without
scrolling back through the conversation. Read it from top to bottom:

| Part | What it shows |
| --- | --- |
| Top edge | The workflow and its stage |
| First row | A map of that workflow: stages behind you carry a check, the current one is lit |
| Second row | More about that stage, with the running tool and its time on the right |
| Third row | A chip for each LitFamily skill that fired |
| Bottom edge | Context, five-hour and weekly usage and the Git branch, from the status line |

<details>
<summary>What the map and the second row can show</summary>

- **The map.** A request runs from the interview through the plan, the work and the review to done, a research
  run goes wave by wave, and a lit-loop criterion steps from PIN through RED and GREEN to RECORD. A request
  that fits none of these keeps the simpler PLAN, WORK and REVIEW track.
- **The second row.** It shows the task count and the next task, the review lanes that have passed, or the
  interview round. Only the tool's name appears on its right; what the tool was given stays out.

</details>

Before anything runs, the card rests and tells you how to begin:

<p align="center"><img src="./assets/card/idle.webp" width="960" alt="The LIT card above an empty Claude Code prompt. The top edge reads LIT · ready with idle on the right, the first row shows PLAN, WORK and REVIEW as empty rings, a dimmed half-sunk sun with stars and a calm sea stands in the free space to the right, the skills row reads no LitFamily skill yet · type lit &lt;task&gt; to start one, and the bottom edge shows 5h 17%, 1w 52% and the branch main." /></p>

Give it a request with `lit`, and the card names the workflow, lights the stage it is in and a chip for the
skill that took the request. LitClaude's own hooks move the map on as the work happens, when the plan is
saved, a task is ticked or a reviewer reports, so it keeps up without Claude having to report each step:

<p align="center"><img src="./assets/card/working.webp" width="960" alt="The LIT card in the middle of a start-work run. The top edge reads LIT · start-work with WORK ● on the right, the map shows interview and plan checked in orange and pink, work 1/2 as a filled cyan pill and review and done still dim, the detail row reads task 1/2 with a rounded, half-filled pink bar and next ▸ implement shout, with thinking · 0:05 on its right, a striped sun in blue, violet and pink glows among stars over a sea of waves, the border runs from pink through violet to cyan, the skills row holds start-work, and the bottom edge shows ctx 9%, 5h 20%, 1w 53% and the branch main." /></p>

While Claude is busy, the card keeps moving, so a glance is enough to tell that LitClaude is still at work.
When several things run at once, each gets a row of its own, and `lit continue` brings an interrupted loop
back at the count where it stopped:

<p align="center"><img src="./assets/card/threads.webp" width="960" alt="The LIT card with thread rows. The top edge reads LIT · lit-loop || > start-work with GREEN || on the right, the map shows PIN and RED checked and || GREEN 2/5 paused, the detail row reads start-work · back: lit continue with 3 lanes and GREEN · 2:00 on the right. Below it the row lit-loop work running 15m, and under it └─ ! start-work GREEN 2/5 blocked. A fork line ┬ 3 lanes in parallel leads to executor 3/6 running, librarian-researcher 1/4 running and lit-verifier 1/3 running, with +1 more on the right. The striped sun and its sea stand in the free space. The skills row holds start-work and lit-loop, and the bottom edge shows ctx 23%, 5h 31%, 1w 58% and the branch main." /></p>

<details>
<summary>How the card moves, and how thread rows work</summary>

- **The sunset.** On a card at least 90 columns wide, a half-sunk sun stands in the last three rows. Its light
  ripples, waves run outward from it, the stars twinkle and a shooting star passes now and then. It is drawn
  only where no words are, and it steps aside when a message or a long line needs the room. Rows that appear
  for parallel work, and go away after it, push the sun down and bring it back up.
- **Motion.** The LIT pill, in the Tokyo Night colours from cyan to red, slowly glows brighter and back, a light passes over the stage it is
  in and over the skill chip, a bright point travels along the map toward the next stage, and a spark runs
  along the top edge and back along the bottom. With `NO_COLOR` the card keeps its words and draws no scene.
- **The example above.** A lit-loop is halfway through when you type `/litclaude:start-work`, Claude sends
  three subagents out in parallel, and a dev server keeps running in the background. The card gives each of
  them a row under the map, nested the way they belong together.
- **Paused work.** The loop you interrupted stays on the card as paused, with its stage and count kept, and
  the start-work run that took over hangs under it. When the start-work run is done, `lit continue` brings the
  loop back.
- **Parallel work.** Subagents and background tasks branch off a fork line, each with a small gauge of its own
  progress (a short moving pulse while its total is still unknown). Past four rows, the last one says how many
  more there are.

</details>

When the turn ends, the card goes back to idle and stops moving. The map keeps where the work got to, and the
chip turns grey and stays as a recent skill, so you can still see what ran last:

<p align="center"><img src="./assets/card/after.webp" width="960" alt="The LIT card after the review. The top edge reads LIT · review-work in a dim colour with idle on the right, every stage of the map from interview through work and review to done carries a check, the dimmed sun rests on the right, the detail row reads complete, the skills row keeps review-work as a grey chip, and the bottom edge shows ctx 16%, 5h 21%, 1w 53% and the branch main." /></p>

The card needs Claude Code 2.1.287 or later, in the terminal or in the Code tab of the Claude desktop app. The
installer sets up both, since the app reads the same settings; open a new session in the app after installing.
The app draws the card as a picture with the same rows and motion, because it sets mod text in a proportional
font. The sunset is there too, drawn as a smooth picture: the sun, its reflection, the sea and the stars.

<p align="center"><picture><source media="(prefers-color-scheme: dark)" srcset="./assets/look/look-dark.webp" /><img src="./assets/look/look-light.webp" width="960" alt="The Claude desktop app in the Ignition look, looping through one run. Behind the chat, a synthwave sunset fills the gutters on both sides of the conversation column: a starry violet-to-pink sky, hills and a neon floor running to the horizon. At rest the panel reads STATE: STANDBY, the colours are dim and the sun is low. When the run starts a slash wipes across and it powers on: the slit sun rises behind the column, a pink-to-orange fuse burns along the top rail, a neon frame lights up round the column, orange glyph particles (| / * - + ·) drift up through the gutters and the floor starts to roll. While Claude waits for an answer the sun sinks a little, the frame starts lime and the panel reads STATE: ASKING; when the work completes, lime glyphs burst from the corner, a check mark lights and the panel reads STATE: DONE, then powers down to standby. The LIT card carries a small sunset of its own, and the conversation stays calm and readable on the blurred glass column throughout." /></picture></p>

In the desktop app the backdrop is a synthwave sunset that rests while nothing runs, rises and burns while Claude
works, signals while it waits on you and bursts when the work completes. The conversation sits on the app's blurred glass column, so the motion stays
in the gutters and the text stays calm.

By default the card stays for the whole session and moves while Claude works, and the desktop and mobile apps
wear the Ignition look, a moving backdrop that follows the LIT state. Four options in `/config`, under
LitClaude, change that:

| Option | Setting | Use it when |
| --- | --- | --- |
| `band` | `auto` shows the card only while work runs; `off` hides it | You like a clean prompt between tasks |
| `motion` | `subtle` gives a quieter card; `off` keeps it still | You want less movement on screen |
| `notify` | `finish` notifies through your terminal when the work completes, a LIT turn over three minutes ends, or the work waits on you | You step away during long work; it stays off until you turn it on |
| `look` | `still` keeps the app look without motion; `off` gives the app its own look back | You want a calmer app, or its own colours |

The desktop app has no editor for these options, so change them from a terminal there:

```bash
npx @litfamily/litclaude@latest config             # show the options
npx @litfamily/litclaude@latest config band auto   # or motion subtle, glyphs basic, notify finish, look still
```

[Everything the card can show](./hooks.md#the-lit-band-claude-code-mod).

## In the Tern terminal

[Tern](https://docs.stencil.so/tern/) opens `claude` in a chat of its own. Claude Code's screen is not drawn there, so
neither the LIT card nor the status line shows by itself. LitClaude can put both inside the chat. They look as in a
terminal: the same rows, badges and gauges, in the font you chose for the terminal in Tern (`font_family`):

- The card stands above the input: the stages, the plan with its count (`2/5`) and next task, the tool that runs now, helpers,
  skills, context, the 5-hour and weekly limits, Git branch, model and version. Where the chat is too narrow, words end with `…` before the evening, and the lower
  edge leaves out the version first, then the model and the limits. While Claude works it moves as in a terminal: the badge of the stage breathes, a light sweeps
  over it and over the skill in use, a comet runs along the edges, stars twinkle and the sea rolls. At rest, or when your system or
  Tern reduces motion, it holds still. When Claude waits for you, the card turns amber and says `YOUR TURN` and what it waits for.
- While Claude works and no tool runs, the card says a fire word such as `IGNITING · 0:12`, one for each request. It is one of the words LitClaude gives
  Claude Code's spinner and has the same switch: with a `spinnerVerbs` list of your own, after `config spinner off`, or without LitClaude's list it says
  `thinking`. A change shows from the next request on. Tern's own `Working` row stays as it is.
- The status line stands below the input: version, model, context, `handoff@40%`, the 5-hour and weekly limits with the time until each starts again (`↻ 2h5m`), the branch, and
  under it your last request.
- The last row of the card tells whose turn it is. While Claude works: `usually 4–8 min`, or `about 13–19 min left` in a plan. These come from
  the last twenty times on this computer, and nothing is said before the fifth. After the turn: `still runs: Run the release gate` for work that goes on
  in the background, or `nothing runs · nothing for you`. An older Claude Code does not tell what runs in the background, so nothing is said there.
- A list below Tern's side tabs shows all Claude chats of the window, whichever tab they are in: `?` waits for you, a dot works, `✓` finished
  and `!` failed while you looked elsewhere. A chat that waits shows its question, or the `lit approve` that a parked step needs, and for how long it has
  waited. `✓` and `!` say since when, and stay after the plugin starts anew, until you look at the chat, it works again, it closes or a day is over. A warning
  with the percent stands on a chat whose context is 80% full or more. `Next Claude chat that needs me` in Tern's command palette goes to the next chat that
  waits, failed or finished, round and round; it has no key until you give it one. Under each chat stand its helpers with their task, tool and time. A click on a chat goes to it, and one on the head folds the
  list. The head says `1 for you`, `3 at work` or `nothing runs`; the last means that no chat, helper, background task or command runs in this window,
  so it is safe to close. With the tabs at the top Tern has no such place, and the list is not there.
- A chat nobody has typed in shows the big LIT picture above the card, with the name and version of LitClaude under it. After a prompt that starts
  a `lit` workflow or calls a LIT skill by name the picture is back for six seconds and says `LIT IGNITED` and which one. A chat less than 560 px high leaves it out.

Every chat has its own, also side by side, and both move with the input, so they cover nothing. A status line too long for one row goes on in the next one, and on a phone the stages do too. A chat less than 460 px high
keeps one row of each. A number nobody told LitClaude reads `--%`: the limits come from the chat's own input, and context and
model appear after the first answer. In a crowded split, two chats that touch the same edges of the window (the
middle ones of four in a column) cannot be told apart, so neither of them shows a card.

```bash
npx @litfamily/litclaude@latest tern install   # shows what it would do, then asks y/N; --yes does it
npx @litfamily/litclaude@latest tern status
npx @litfamily/litclaude@latest tern remove    # takes the card out again
```

An install or update asks about it once when Tern is on your computer, and remembers a No. The card is a Tern plugin, so
it runs with your rights, and LitClaude never adds it without your yes. A Tern plugin of yours with the same name, one
you linked, or a copy you changed stays as it is. `uninstall` takes the card out too.

LitClaude looks for `tern` on your PATH, and then where Tern installs itself: `/Applications` or `~/Applications` on macOS,
`~/.local/bin` or `~/.local/share/tern/build` on Linux, `%LOCALAPPDATA%\Programs\Tern` on Windows. If yours is somewhere else,
put the full path of the program in `LITCLAUDE_TERN_APP`. Without Tern, the install, the update, `doctor` and the general `--help`
do not mention the card. When Tern comes later, the next install or update asks.

In a WSL tab of Tern for Windows it depends on whether Tern is installed inside WSL as well. If it is, `claude` opens Tern's chat there.
The window belongs to Tern for Windows, which loads only the plugins of Windows, so `tern install` in WSL puts the card into both Terns, and an update brings
it to Tern for Windows for those who already have the card. The card shows in the WSL tabs you open from then on. `status`, `remove` and `uninstall`
cover both places. If you take the card out in Tern for Windows, updates leave it out until you run `tern install` again. The phone's plugin does not go into Tern for Windows this way.
Without a Tern inside WSL, `claude` runs as in any terminal, with the usual card and status line, and LitClaude leaves Tern for Windows alone.

Use Tern on your phone with this computer and the card and the status line are there too, with nothing to install on the phone. A phone runs no
plugins of your computer, but it does take their style files, so `tern install` adds a second small plugin, `litclaude-phone`, that carries the
cards. They follow within about ten seconds and hold still: no moving light, no running tool. Nothing tells the plugin the phone's font, so they use Tern's own. The status line takes as many lines as it needs, over the keyboard
one row of each is left, and about seven chats, the latest ones, have a card. On a Windows computer this needs the right to make symbolic links
(Developer Mode gives it); without it the phone shows no card, and the computer still does. A Tern window on another computer shows none, and neither
does a chat you reach with plain ssh. The hooks keep one small file per
chat in `~/.litclaude/tern/`, which only you can read: names, counts, times, the short names of tasks and the first 120 characters of your last request. One more file there, `times.json`, keeps how many seconds each kind of work took. While a phone or
another computer is connected to this Tern, the cards go to it over Tern's own connection.
It goes when the chat ends. In a Tern chat the
[automatic handoff](#automatic-handoff) works as in a terminal, but nothing compacts by itself: type `/compact` when
Claude says the handoff is saved.

## In the Claude app, Cowork and Duet

The full plugin also runs in the Code tab of the Claude desktop app, with the same settings (the card section
above says how to change them from a terminal). The Claude app's chat, Cowork and Duet are another matter: they
load no hooks, no status line and no command line, so the card, the run guard, the restore point and every
command on this page are missing there. For them there is a separate, smaller edition called LitClaude App. It
keeps the skills that work in a chat, such as lit-plan, lit-crucible, review-work, litresearch, debugging and
lit-humanizer, and it starts a reply with the LIT banner when `lit` appears anywhere in a message. Long runs
(start-work, litgoal, lit-team) stay in Claude Code. The edition is built on its own and this package does not
install it.

## Invite a friend

LitFamily spreads by word of mouth, and an invite lets you say who showed you LitClaude. Type that person's
GitHub id once, as the whole prompt:

```text
lit invite @octocat
```

LitClaude answers right away, without starting a Claude turn, and saves the name in `~/.litclaude/invite.json`
on your machine; nothing is sent anywhere. From then on the resting card wears the club look. If you want your
friend to get the credit, post "invited by @octocat" in the
[LitFamily Discussions](https://github.com/wjgoarxiv/litfamily/discussions); the wall of fame on the LitFamily
page is gathered from there by hand.

<details>
<summary>The club look and the other invite commands</summary>

- **The club look.** A ring runs from gold through rose to violet round the whole border, a slow gold glint
  passes along the top, and the card wears `CLUB ✦` on a gold pill and a small `invited by @octocat` chip.
- **The first invite stays.** Another id later is not recorded, and LitClaude tells you so.
- **Inviting others.** Type `lit invite` alone to get the line to send your own friends.
- **From a terminal.** `npx @litfamily/litclaude@latest invite @octocat` does the same, and `config club off`
  brings back the plain card.

</details>

## Skills and helpers, on their own

Type `lit` and LitClaude does two things for you without being asked. It picks the skills that fit your task,
and it decides whether helpers should join.

**Skills.** The hook names the skills that fit and puts the key steps of each into the plan Claude reads, so
Claude does not have to load a skill first to know what it asks. Seven skills carry their steps this way:
debugging, refactor, review-work, litresearch, structural-search, lit-humanizer and lit-crucible. Before its
first file change Claude writes one line, such as `Skills: debugging use`, or `skip` with a reason. A plan has up
to eight skills. If Claude forgets the line, the first change goes through once with a reminder. The full skill
stays one Skill call away when a step needs more. To choose skills yourself, name them after `lit`:
`lit +debug the login crash`, `lit +refactor +viz`. Three names at most; `litclaude-ai why "<prompt>"` shows
which workflow and skill plan a prompt gets.

**Helpers.** The hook reads the prompt and adds at most one line, the rung of a ladder with five steps:

| Rung | When | What Claude does |
| --- | --- | --- |
| single | A small fix, or edits that depend on each other | Works alone, in one pass |
| explore | A read across the whole repository, with no change asked | One read-only explorer reads and reports file and line |
| parallel | Work across several named packages or services | A shared base first, then one helper for each unit |
| fan-out | Dozens of similar items | Asks you once, with the size and the cost, and starts only on your yes |
| review | A risky change (migrations, security, login or token code, releases) | A fresh reviewer, limited to about five minutes, before Claude calls it done |

A word like "release note" or "login button" on a text or style change does not count as risk. A prompt
without `lit` gets none of this.

## Automatic handoff

A long session fills Claude's context window, and when Claude Code compacts it, details of your work can drop
out of the summary. Automatic handoff has Claude write a handoff file while there is still room, then reads it
back after the compaction, so the rest of the session picks up from your own notes.

Every compaction already gets a short save, with nothing to turn on. Before Claude Code compacts, whether you typed
`/compact` or it started on its own, LitClaude writes `.litclaude/auto-handoff/precompact-<session>.md` itself: the
plan in use, the row you are on and `git status`. The session reads it back once after the compaction.
`LITCLAUDE_PRECOMPACT_HANDOFF=0` turns this save off, and `litclaude doctor` shows whether it is on.

The fuller handoff, which Claude writes in its own words at a percent you choose, stays off until you turn it on.
Type `lit-handoff auto on 65` as your whole prompt,
with any whole number from 1 to 99, and LitClaude answers with a single line without starting any other work.
Later, `status` tells you what is in force, and `off` turns it off while keeping your percent for next time:

<p align="center"><picture><source media="(prefers-color-scheme: dark)" srcset="./assets/handoff/settings-dark.webp" /><img src="./assets/handoff/settings-light.webp" width="686" alt="Terminal window titled claude. The prompt lit-handoff auto on 65, the hook line UserPromptSubmit says: Automatic handoff is on at 65%. and Claude replying Automatic handoff is on at 65%. Then lit-handoff auto status, answered with Automatic handoff is on at 65%. again, and lit-handoff auto off, answered with Automatic handoff is off." /></picture></p>

The setting belongs to the project folder you start Claude Code in, so each project keeps its own. Choose a
percent below the point where Claude Code compacts by itself; if the compaction comes first, there is no
handoff to bring back. While it is on, the status line shows `handoff@65%`.

When a turn ends with the context at or past your percent, the Stop hook asks Claude to write the handoff
before it stops. Claude Code gives a plugin no way to start a compaction, so Claude ends with a one-line
reminder and you run `/compact`. When the compaction is done, LitClaude reads the fresh handoff back into the
conversation:

<p align="center"><picture><source media="(prefers-color-scheme: dark)" srcset="./assets/handoff/compact-dark.webp" /><img src="./assets/handoff/compact-light.webp" width="686" alt="Terminal window titled claude. Claude ends its turn with Handoff saved. Run /compact now. The user types /compact, and Claude Code reports Compacted (ctrl+o to see full summary) and Read .handoff/HANDOFF.md (44 lines). The status line below reads ctx 0%/1m │ handoff@65%." /></picture></p>

You can also switch it on from the shell before you start Claude Code. The two variables win over the saved
setting, and the doctor shows what is in force:

<p align="center"><picture><source media="(prefers-color-scheme: dark)" srcset="./assets/handoff/env-dark.webp" /><img src="./assets/handoff/env-light.webp" width="686" alt="Terminal window titled zsh. The commands export LITCLAUDE_AUTO_HANDOFF=1, export LITCLAUDE_AUTO_HANDOFF_PERCENT=65 and npx @litfamily/litclaude@latest doctor, then among the doctor lines Auto-handoff: on at 65% and, last, DOCTOR_PASS." /></picture></p>

[How automatic handoff works, step by step](./guide.md#automatic-handoff).

## Long runs that finish themselves

A plan you approve with `yes` runs row by row until every row is ticked and the plan's `## Done when` check
passes. Then the run closes itself. You do not type `complete`, and nothing tells you to type `lit cancel` to
get out of a stuck step. LitClaude can guard such a run in two ways, and the first is the default.

### The no-question run

A run you start yourself, with `yes` to a plan or a typed `/litclaude:start-work`, asks you nothing from start
to end. You can leave the room.

- **A restore point first.** Before the first step LitClaude saves a copy of your project files in
  `.litclaude/snapshots.git`, a private store. Your own git, its index and its hooks are not touched. The copy
  leaves out `.git`, the state folder, `node_modules`, `.env*`, `*.pem`, `*.key`, `id_*` files and any file over
  5 MB. In a project over 500 MB or fifty thousand files the largest folders are left out until the rest fits;
  the start and the end report name them, and a change or a delete in there cannot be undone. When git is missing
  or the copy takes more than 60 seconds there is no copy. Then the run falls back to the asking run below and says why once.
  The last five runs keep their copy.
- **Every local step runs.** Claude edits, runs your tests and scripts, and uses plain `git add` and
  `git status` without waiting for you. A commit needs the plan's `Run charter:` line, described under
  [The asking run](#the-asking-run); without that line a commit is refused.
- **A short list is refused.** A refused step is skipped, never stored for later approval, and listed in the
  end report. Claude carries on with the next row.
- **One report at the end.** It names the rows done, the rows blocked with their reasons, every skipped step
  as a command you can run yourself, and the restore line.

What the run guard refuses, in plain words:

| It refuses | Examples |
| --- | --- |
| Anything that sends or publishes | `git push`, tags, `npm publish`, version bumps, `gh release create`, a container or package push, `curl -d @file`, `scp` or `rsync` to another host |
| Secrets and credential prints | Reading `.env`, keys, `~/.ssh` or settings files; `env`, `printenv`, `gh auth token`, `git credential`, keychain readers, `os.environ` dumped from code |
| Deletes and writes outside the project | `rm -rf` of a folder outside the project, writes into `.git` or the state folder (the run's own temp folder and the host's session folders are allowed) |
| History that cannot come back | `git reset`, `git clean`, `git config`, a forced branch delete, `git stash drop`, `git checkout .`, and a merge, rebase, revert, cherry-pick or pull that would make a commit the run charter never named |
| A download piped into a shell, and `sudo` | `curl ... \| sh` |
| Code the guard cannot see through | Inline code that starts programs (`python -c`, `node -e`), a script this run wrote that starts a program the guard cannot read or one it would refuse if you typed it, a program or git or npm verb built from a variable, a hidden shell body (`bash -c`, `eval`, a here-doc into a shell), a launcher such as `npx` or `bunx` that hides a publisher or a printer, a variable that makes git or npm run a program of its own (`GIT_SSH_COMMAND`, npm's `script-shell`), `git -c` or an alias that carries a push, and a preload or hook on the command line (`node -r`, `--import`, `bun --preload`, `LD_PRELOAD`) |

A step the guard cannot read to the end, such as a script named by a variable or a glob, is set aside unrun, and
its command stays in `.litclaude/boulder.json`. The check is careful on purpose, so a harmless line that carries
one of these shapes, for example `ssh host ls && echo "npm publish"`, is refused too.

**A known limit.** The run guard is not a sandbox. Running your tests runs code the run wrote. A script the
run wrote is judged by its own text and by the programs it starts, and a script that reads a secret in
its own text still runs. Files a tool loads by itself (`pytest.ini`, `conftest.py`, workspace packages' scripts,
`node_modules`) and programs the run compiled are not read either. The restore point covers your files. It
cannot take back something that already left your machine, which is why the sends above are refused.

**To put the project back:**

```bash
npx @litfamily/litclaude@latest start-work restore <work-id>          # write back the saved files, also over newer edits
npx @litfamily/litclaude@latest start-work restore <work-id> --exact  # also take away files made since
```

Nothing is lost: what a restore writes over or takes away is first moved to a folder in `.litclaude/restored-over/`,
and the answer names it.

The end report names the work id. An unknown id, or a run that took no copy, answers with a plain error.

**To switch.** The setting is called `autonomy` and has two values, `zero-touch` (the default) and `ask`. It is
read when a run starts. Without a saved choice, a plan that an agent starts on its own asks.

```bash
npx @litfamily/litclaude@latest config autonomy ask         # the asking run, below
npx @litfamily/litclaude@latest config autonomy zero-touch  # back to the no-question run
npx @litfamily/litclaude@latest config                      # shows the value beside the other options
```

### The asking run

With `autonomy ask`, or when no restore point could be saved, Claude stops short of what it cannot check. Parked
local steps and searches do not hold a finished run open: the closing line names up to three steps it set aside,
or counts them and points to `.litclaude/start-work/ledger.jsonl`, where every one is kept in full. Push, publish,
tag, bumps, deploys, network calls, deletes outside the project and other steps that may reach outside this
machine keep the run waiting for you. Three things keep the run moving while you are not there.

The plan can allow commits. When a plan carries a line like the one below, the approval question shows it
first, and your `yes` lets the run make local commits on that branch of that repository with plain `git add`
of named files and `git commit -m`. Amending, other branches, push, tag, publish and version bumps stay
outside it.

```text
Run charter: commit on feat/csv-export in /path/to/your/repo
```

A step that needs your yes is parked, and the run goes on. LitClaude keeps the exact command and the folder it
was meant to run in, tells Claude to continue with the next row, and saves the step for you. Secrets and your
real home folders are never parked; those calls stay refused. A row Claude cannot finish at all gets the marker
`IMPOSSIBLE: <reason>` in the plan, and the run moves past it.

When the rows are done, or nothing else can move, the run wraps up with one inbox: the rows still waiting, the
`IMPOSSIBLE` rows, and the parked steps an answer can run, numbered, up to eight per list, with the folder
when it differs from the project root. Steps the guard could not read are counted on one line and stay
where they are. You answer it in one prompt:

| Type | What happens |
| --- | --- |
| `lit approve` | Runs the [B] steps of the list you were shown (`cd`, `mkdir`, `touch`, `git add`, and `cp` or `mv` onto a new path, all inside the project and outside `.git`) in order, each in its folder. A failure stops only the later steps parked by the same request; the rest still run. A list older than 30 minutes is shown again instead of run, and a step nobody retried for 12 hours drops off the list |
| `lit approve x` | Typed alone as the whole prompt, runs the list's [X] steps: push, publish, tag, bumps and every command LitClaude cannot show to be local and undoable. A list older than 30 minutes is shown again first, unless it holds only pushes and tags and nothing about them changed |
| `lit deny` | Drops the parked steps and keeps those exact commands refused |
| `lit clear` | Empties the list without refusing anything, so a step can be parked again later |
| `lit skip-row` or `lit skip-row 3` | Skips every waiting row, or row 3, and drops its parked steps |
| `lit pause`, then `lit resume` | Holds the run where it is, then lets it go on |

`lit pause`, `lit resume` and `lit cancel` work in both runs. A plain `pause`, `stop here`, `잠깐` or `멈춰` as the
whole prompt also pauses. The other answers belong to the asking run.

Claude Code's own `/goal` stays out of it unless you ask for it: answer the approval question with
`yes goal`, or put a `goal: native` line in the plan. Even then the goal ends by itself: its condition always closes with "or the latest reply starts with
WAITING-ON-USER:, or after 30 turns".

[The run guard, step by step](./hooks.md#long-runs-that-finish-themselves).

## While you are away

The no-question run needs no answer and ends with its report. When a run asks, two helpers tell you it needs you.

- **A ping when a step parks.** The first time a step parks you get one terminal notification naming the
  command that waits. It is on by default; set the `park_ping` option to `off` (or `osc777`) in `/plugin` →
  LitClaude → configure. Answer with `lit approve`, `lit deny` or `lit skip-row` when you are back; approving
  stays with you. Inside tmux, add `set -g allow-passthrough on`.
- **A check back later.** When a loop ends waiting on something that changes by itself, such as a CI run, Claude
  may offer to check back in a few minutes. Only your yes sets the timer. That later turn only reports, and when
  nothing changed no turn runs at all. The timer lives in this Claude Code session and ends with it.

[The ping, step by step](./hooks.md#ping-when-a-step-parks).

## What you get

LitClaude ships 30 core skills you can start, three that run on their own, 22 slash commands and 11 agents,
plus ten stubs that lead to the extension skills. Most days you will use a handful of them, one per job:

| Job | Type | What you get |
| --- | --- | --- |
| The work loop | `Fix the date parsing bug in src/dates.js and add a test that fails without the fix. lit` | A failing test first, the smallest fix, a record |
| Plan first, then build | `lit plan Add CSV export to the reports page, with tests.`<br />`/litclaude:start-work <the plan file it wrote>` | A plan you approve, then run task by task |
| A second look before you merge | `lit review the changes on this branch` | Five review lanes, findings first |
| Research with sources | `lit research Which SQLite settings matter most for write speed in a small web app?` | An answer that keeps facts and uncertainty apart |
| Slides, reports and Korean prose | `팀 워크숍 발표자료 만들어줘 lit`<br />`write a two-page project proposal for the new onboarding flow lit`<br />`lit-humanizer docs/intro.md` | An editable `.pptx` or `.docx`, or rewritten prose |
| P&IDs, apparatus figures and cutaways | `lit draw a P&ID of the high-pressure hydrate reactor loop`<br />`lit 논문용 실험 장치 모식도 그려줘` | A checked SVG, PDF and 600 dpi PNG |
| Bring in a technique you read about | `lit hijack https://x.com/… and docs/paper.pdf into my lit-pptx skill` | A port with provenance and a proof run |
| Many ideas at once | `lit ultra-brainstorm names for my coffee logging CLI` | A scored top 10 from 30 to 300 idea agents |
| Hand a big job to a team | `lit team move the docs to the new layout` | This session runs the team and reports back |
| Carry work into the next session | `handoff` | A continuation file |
| Where are we, what do I do? | `lit now` | The stages, what is happening, and what you do now |
| Where was I across sessions? | `lit now` in a new session, then `go` | A six-line card with the one thing to do now, then that step |

<details>
<summary>How each job runs</summary>

- **The work loop.** Add `lit` to any request. Claude pins the goal, writes a failing test first, makes the
  smallest change that passes it, checks the real result, and leaves a record in the project.
- **Plan first, then build.** For a larger change, `lit plan` writes a plan with numbered tasks and a
  yes-or-no check for each one, and edits nothing yet. Read it, and when it looks right, answer `yes` to
  the question it ends with. That one word starts the work. Claude Code's own goal is set only when you answer
  `yes goal`, or when the plan carries a `goal: native` line. You can also type `/litclaude:start-work` with the
  plan file; typing the command is the approval, so there is no goal line to paste first. The run goes task by
  task without asking you anything, ticks a box only after its checks pass, and ends with one report
  ([Long runs that finish themselves](#long-runs-that-finish-themselves)). With a single open plan the command
  alone is enough.
- **A second look before you merge.** `lit review` picks a mode from what exists: plan review for a plan that
  has not started, work review for a finished change. Work review sends five independent review lanes over the
  same change and its evidence, and they report findings first; fixing them is a separate step.
  `lit review plan` or `lit review work` forces a mode, and `review-plan plans/<slug>.md` reviews a plan
  before you answer `yes`. The plan review also checks who runs each row: a plan with more than one lane
  needs a dependency matrix and an orchestration section, and the plan checker fails it without them.
- **Research with sources.** `lit research` splits a question, sends parallel searchers over public sources,
  and keeps facts and uncertainty apart in the answer. It stops at logins and paywalls.
- **Slides, reports and Korean prose.** Ask for slides or a report and end the prompt with `lit`: you get an
  editable `.pptx` deck with native charts or a styled `.docx` document, set in Pretendard and checked page by
  page as rendered. `lit-humanizer` rewrites stiff English or Korean prose and keeps the facts.
- **P&IDs, apparatus figures and cutaways.** `lit-schematic` draws real equipment: a P&ID with ISA-5.1 tags,
  routed lines, a legend and a title block, a two-panel journal figure of an experimental setup, or an
  isometric cutaway of a vessel. Each drawing passes a QA gate for overlaps, lines through symbols and small
  text, and is exported as SVG, PDF and a 600 dpi PNG that Claude opens before it reports. It now ships in the
  `figures` plugin of wjgoarxiv-skills; LitClaude's `lit-schematic` stub offers to install it with one y/N question.
- **Bring in a technique you read about.** You read a thread, an article or a repository that does something
  your own skill does not, and you want that know-how without copying their text. `lit hijack` takes the
  sources and the target, records where each one came from, checks its licence and drops what may not be used,
  and finds what your skill lacks, with file and line evidence. It then writes a spec in its own words, has it
  built through `lit plan` and start-work, proves the change by running the same prompt against the old and
  the new version, and reports what was taken, what was left and why.
- **Carry work into the next session.** `handoff` writes a continuation file with the goal, what was checked
  and what is left. Automatic handoff can write it for you before Claude Code compacts a long session; it
  stays off until you pick a percent with `lit-handoff auto on 60`.
- **Many ideas at once.** `lit ultra-brainstorm <topic>` asks one question first: how many idea agents to
  run (30, 100 or 300), with the token cost of each size. Claude Code's Workflow then sends the topic to
  that many small agents, groups what comes back, and a judge scores a top 10. You pick one, combine two or
  ask for a wider round, and the notes are saved in the project.
- **Hand a big job to a team.** `lit team <goal>` makes this session the orchestrator. It splits the goal
  into slices, picks how to run them (subagents, a Workflow, herdr panes or worktrees), writes a short brief
  for each member, launches them and keeps watch. When they finish it merges the work, checks it again and
  tells you the result. Members never commit, and each one works in its own scratch folder.
- **Where was I?** After a day of several windows, worktrees and interruptions, open a new
  session and type `lit now`. It reads every recent Claude Code session of this repository and answers with a
  six-line card (add `--en` for English): what changed since you last looked, the one thing to do
  now and what to type, and how much it could read. `lit now detail` opens the whole board with progress
  gauges. It changes nothing.
  If that step is what you want, type `go` in the same session within two hours, and Claude takes it.

</details>

[All routes](./guide.md#what-to-type) and [all skills, with a picture of each](./skills.md).

## How it works

Three things meet in every LitClaude turn: what you type, a hook that Claude Code runs before Claude reads
your message, and the skill Claude then follows. The picture traces each way in, what stays in your project,
and the hooks that run while Claude works.

<p align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="./assets/readme/diagrams/lit-route.en.dark.png" />
    <img src="./assets/readme/diagrams/lit-route.en.light.png" width="900" alt="What happens when you type lit. Four columns. You type: a lit prompt (lit fix the date bug), a slash command (/litclaude:start-work) and, when you stop, handoff. Claude Code hook: UserPromptSubmit reads the prompt and picks the workflow; it routes to lit-loop and, for lit plan, to lit-plan. Skills Claude follows: lit-loop (PIN, RED, GREEN, VERIFY, REVIEW, RECORD), lit-plan, start-work, which the slash command reaches directly and which runs the plan once you approve it, review-work with five lanes over the finished change (scope, tests, package, security, real surface), and lit-handoff, reached through the same hook. Kept in your project: lit-loop records goal, tasks and evidence in .litclaude/, which has its own .gitignore; lit-plan writes plans/&lt;slug&gt;.md; lit-handoff writes the handoff file the next session reads. Notes say the hook only suggests and nothing runs between sessions. A band lists the other hooks: SessionStart, PreToolUse, PostToolUse, Stop, SubagentStart with SubagentStop, and SessionEnd." />
  </picture>
</p>

<details>
<summary>The picture, column by column</summary>

- **Ways in.** A prompt with `lit` in it passes the UserPromptSubmit hook, which reads it and tells Claude
  which workflow fits: lit-loop for one change, lit-plan when you asked for a plan. A slash command opens its
  skill directly. Typing `handoff` when you stop goes through the same hook to lit-handoff.
- **What stays in your project.** lit-loop keeps its goal, tasks and evidence in `.litclaude/`, which carries
  its own `.gitignore`, so Git never sees it. lit-plan writes the plan you approve to `plans/<slug>.md`, and
  the handoff file is where the next session starts, since nothing runs between sessions.
- **The band along the bottom.** It holds the hooks that run while Claude works: project rules at session
  start, an authority check before each tool, a reminder of what to check after an edit, and the Stop hook,
  which asks whether the plan and the goal are really done.

</details>

The installer copies the plugin into Claude Code's plugin folder and registers it;
[What install writes](#what-install-writes) lists every place it touches. The `.gitignore` inside
`.litclaude/` holds a single `*`, so Git skips the folder without any change to your own ignore files.
[The hooks in detail](./hooks.md) and [what goes over the network](./privacy.md).

### The same route, drawn as a plant

If flow sheets are how you think, here is the same route as a small process plant. The stream table under the
drawing says what each numbered line carries and where it is kept.

<p align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="./assets/readme/schematic/lit-plant.en.dark.png" />
    <img src="./assets/readme/schematic/lit-plant.en.png" width="900" alt="Process flow diagram of LitClaude as a plant inside a dashed Claude Code session boundary. A prompt enters on the left through a control valve set by a controller labelled UserPromptSubmit and goes to the lit-loop reactor; a branch goes to the lit-plan vessel, whose plan passes a hand valve labelled you approve into the jacketed start-work reactor. lit-loop and start-work both feed the review-work column with five trays. An analyser labelled five-lane verdict moves a three-way valve: one outlet leaves as Checked result, the other returns findings to start-work. Evidence from lit-loop and start-work drains into the .litclaude/ tank; a level controller labelled Stop hook works a valve after the lit-handoff pump, which sends out the Handoff file. A stream table lists streams 1 to 7: lit prompt, lit plan, approved plan in plans/&lt;slug&gt;.md, change in your files, findings, evidence in .litclaude/, and the next step in a file you keep." />
  </picture>
</p>

<details>
<summary>Reading the plant</summary>

- **Feed.** The prompt comes in on the left through a control valve that the UserPromptSubmit hook sets.
  lit-loop is the stirred reactor at the top.
- **Approval.** lit-plan feeds start-work through a hand valve, because nothing runs until you approve the
  plan.
- **Review.** Every change then goes into the review-work column, whose five trays are its five review lanes.
  An analyser on the column's outlet moves a three-way valve: clean work leaves as the checked result, and
  findings run back to start-work for another pass.
- **Evidence and handoff.** Evidence drains into the `.litclaude/` tank, where the Stop hook watches the
  level, and lit-handoff pumps the handoff file out for the next session.

</details>

Inside, lit-loop behaves like a column with six trays: the prompt enters at the bottom and climbs through PIN,
RED, GREEN, VERIFY, REVIEW and RECORD, one tray for each stage, and what reaches the top is drawn off into the
ledger drum. The gauge on the drum is the Stop hook asking whether the work is done, and the valve at the far
end is where the handoff file leaves. With reduced motion turned on, you get the still drawing.

<p align="center">
  <picture>
    <source media="(prefers-reduced-motion: reduce) and (prefers-color-scheme: dark)" srcset="./assets/readme/schematic/lit-column.en.dark.png" />
    <source media="(prefers-reduced-motion: reduce)" srcset="./assets/readme/schematic/lit-column.en.png" />
    <source media="(prefers-color-scheme: dark)" srcset="./assets/readme/schematic/lit-column-loop.en.dark.webp" />
    <img src="./assets/readme/schematic/lit-column-loop.en.webp" width="900" alt="Isometric cutaway of the lit-loop column, looping: flow marks run along the feed pipe labelled lit prompt in, up the column past six stage trays (PIN goal pinned, RED failing test in red, GREEN smallest fix in green, VERIFY real surface, REVIEW second look, RECORD evidence kept), across the overhead pipe and down into a horizontal drum labelled .litclaude/ ledger. A gauge on the drum reads Stop hook: done?, and a valved outlet at its end is labelled Handoff file out." />
  </picture>
</p>

## Requirements, update and uninstall

Three commands look after an npm install:

```bash
npx @litfamily/litclaude@latest doctor      # check the plugin, status line and permission mode
npx @litfamily/litclaude@latest update      # install the latest release now
npx @litfamily/litclaude@latest uninstall   # remove what LitClaude installed
```

`install`, `doctor` and `--help` open with the synthwave LIT mark, sized to your terminal's width. Without
colour (`NO_COLOR` or a CI log) the same scene is drawn in plain glyphs. A terminal without UTF-8, `TERM=dumb`,
a very narrow window or output piped into another program gets one plain line instead, `LIT · claude code`,
followed by the version. In a truecolor terminal the status line shows the same colours: its `🔥LIT v<version>`
badge sits on a Tokyo Night pill that runs from cyan to red, and on a dark background the gauges have round ends when
a Nerd Font is installed or the terminal draws them itself (Windows Terminal 1.21 or later, VS Code, WezTerm,
Ghostty, kitty). Where the ends cannot be drawn the gauges keep their gradient cells and lose only the ends, and
no gauge has brackets. The card and the installer follow the same rule. `install` and `update` add the icon font
when none is here, and the `ROUND_ENDS:` line at the end of `install`, `update` and `doctor` says what to expect.
Troubleshooting: if a terminal shows boxes where the ends should be, set `LITCLAUDE_HUD_GLYPHS=square` in the
environment Claude Code starts in; the gauges then draw plain cells with no ends. An old saved `round` or `square`
`glyphs` option is read as `auto`.

A healthy `doctor` run ends in `DOCTOR_PASS`. You rarely need `update` by hand: once a day at most, a new
Claude Code session checks npm for a newer version in the background, and a later session installs it before
it starts work. `uninstall` removes only the plugin, status line, permission and local state entries LitClaude
manages; if an install was changed by hand, it leaves it alone and points you to the
[ownership guidance](./migration.md#ownership-conflicts).

If you added the plugin through the marketplace, it has no LitClaude status line, and you update or remove it
from Claude Code's `/plugin` menu. The `decks` and `documents` plugins of wjgoarxiv-skills, which now make
slides and documents, install their pinned tools into `~/.cache/litclaude/office-runtime` the first time you
use them.

LitClaude keeps its run state behind small lock folders, so two sessions never write the same file at once.
A lock left behind by a session that crashed clears itself: the next session takes over a lock folder that
still has no owner record after five seconds, one whose process has ended, or one held for more than ten
minutes. The start-work guard decides each tool call from a snapshot of the state, so a busy lock no longer
holds up your tools or `lit cancel`. If you still see `state lock timed out`, the message names the lock folder
and the process holding it. Close the Claude Code sessions in that project, then delete the folder it names.

## Commands and settings

Two kinds of words steer LitClaude. The first kind you type as the whole prompt in Claude Code. The second kind
you run in a terminal; `npx @litfamily/litclaude@latest <command>` needs no global install, and an installed copy
answers to `litclaude-ai` as well.

| Type this as the whole prompt | What happens |
| --- | --- |
| `lit <task>`, `lit +debug <task>` | Starts the work loop; `+name` picks skills yourself |
| `lit plan <task>`, then `yes` or `go` | Writes a plan, then runs it after your answer |
| `lit approve`, `lit approve x`, `lit deny`, `lit clear`, `lit skip-row [N]` | Answer the asking run's list |
| `lit pause`, `lit resume`, `lit cancel` | Hold, release or end a start-work run |
| `lit continue` | Pick up an interrupted loop |
| `lit now` | Where things stand and what you do now; in a new session, the card of your recent ones |
| `handoff`, `lit-handoff auto on 65` | The handoff note, the automatic handoff |
| `lit prune` | A read-only report on the text every session loads |
| `lit invite @<github-id>` | Record who invited you |

| Run this in a terminal | What it does |
| --- | --- |
| `config` | Lists the settings below; `config <option> <value>` changes one |
| `start-work restore <work-id> [--exact]` | Writes back the files a no-question run saved at its start |
| `start-work lane-finalize --work-id <id> --lane <id> --session-id <id>` | Closes a helper that never stopped; the run's own message prints the full line |
| `start-work repair-ledger` | Settles a run record that parallel helpers split |
| `why "<prompt>"` | Shows which workflow and skill plan a prompt gets, and why |
| `prune [--json] [--root <dir>]` | The report that `lit prune` prints |
| `sessions` | Lists this project's session state folders, read-only |
| `path`, `run -- <claude arguments>` | Prints the installed plugin folder; starts Claude Code after the install |
| `doctor`, `update`, `uninstall` | Check, refresh or remove the install |
| `extensions list` | Shows which LitFamily extension plugins are installed |
| `tern install`, `tern remove`, `tern status` | Adds the LIT card to the Tern terminal, takes it out, or says whether it is there ([In the Tern terminal](#in-the-tern-terminal)) |

`config` knows these settings, and `config` alone prints the current values:

| Setting | Values (first is the default, except where noted) | What it changes |
| --- | --- | --- |
| `autonomy` | `zero-touch`, `ask` | How a start-work run guards itself ([Long runs](#long-runs-that-finish-themselves)) |
| `receiptGate` | `shadow`, `off`, `enforce` | What Stop does when code changed after the last passing check; `shadow` warns |
| `verifyNudge` | `off`, `on` | Stop asks once for a check after a code edit with none since |
| `notify` | `off`, `finish` | A notification when work completes, a long turn ends, or the work waits on you |
| `band`, `motion`, `look`, `club`, `glyphs` | `always`, `full`, `on`, `on`, `auto` (the defaults, in this order) | How the card, the status line and the desktop app look ([The LIT card](#the-lit-card)) |
| `mark` | `on`, `meta`, `off` | Whether files LitClaude makes carry its marks |
| `agentFile` | `on`, `off` | The short LitFamily block in your global `CLAUDE.md` |
| `attribution` | `keep`, `off` | Keeps or hides Claude Code's Co-Authored-By and pull request line |
| `spinner` | `on`, `off` | Fire words in Claude Code's spinner, and on the LIT card in Tern, while Claude works; a `spinnerVerbs` list of your own is left alone |

The brand pill and the installer use the Tokyo Night colours, and that is fixed. `look` only switches the
desktop app's moving backdrop.

## Marks on outputs

Files LitClaude makes say where they came from: an invisible tag on every file its engines write, and a small
visible credit on pieces made to be shown. One setting chooses how much of this you want, and marking is
local: nothing is sent anywhere.

<details>
<summary>What gets marked, and the setting</summary>

- **Invisible tag.** Every document, deck, picture and film its engines write carries a small tag naming
  LitClaude and its version: the `Application` field of a Word or PowerPoint file, the `Creator` of a PDF, a
  line in an image's or a video's metadata. The pages themselves stay exactly as you wrote them.
- **Visible credit.** Pieces made to be shown carry the flame logo and "made with LitClaude": a half-second
  card after a film's last beat, a quiet corner mark on a cover loop, a diagram or a README cover, and a line
  in a P&ID's title block.
- **Never marked.** Your code, commits, chat replies and the pages of your documents stay unmarked.

```bash
npx @litfamily/litclaude@latest config mark on     # invisible tag and visible credit (default)
npx @litfamily/litclaude@latest config mark meta   # invisible tag only
npx @litfamily/litclaude@latest config mark off    # no marks
```

The choice is kept in `~/.litclaude/config.json`; `LITCLAUDE_MARK=off` sets it for a single run.

</details>

## The LitFamily block in CLAUDE.md

Claude Code reads your global `~/.claude/CLAUDE.md` at the start of every session. Install offers to add a
short LitFamily block of about ten lines at the end of that file: what `lit` means, where plans and handoffs
live, and that nothing is pushed or published without your yes.

<details>
<summary>How the block is kept, and how to switch it</summary>

The detailed rules still arrive through LitClaude's hooks on each turn, so the block stays small. It sits
between `<!-- litfamily:litclaude:start -->` and `<!-- litfamily:litclaude:end -->` markers, and LitClaude
only ever writes between them. The first time it goes in, your file is copied to
`CLAUDE.md.litfamily-backup-<time>`; an update refreshes only the block; `uninstall` takes it out and leaves
your file as it was.

```bash
npx @litfamily/litclaude@latest config agentFile off   # remove the block and keep it off
npx @litfamily/litclaude@latest config agentFile on    # add it back
```

An interactive install asks before adding it, `install --yes` adds it, and `install --no-agent-file` skips it
for that run. `doctor` prints the state as `AGENT_FILE:`. For a single repo, `lit init` writes the project
version of the block into that repo's `AGENTS.md`.

</details>

## Commit and pull request attribution

Claude Code adds a `Co-Authored-By` line to the commits it makes and a "Generated with Claude Code" line to
pull requests. Some people want that record and some don't, so LitClaude leaves it alone unless you choose
otherwise; an interactive install asks once.

<details>
<summary>Change it later</summary>

Run either line from any terminal:

```bash
npx @litfamily/litclaude@latest config attribution off    # hide it
npx @litfamily/litclaude@latest config attribution keep   # Claude Code's default again
```

`off` sets Claude Code's own `attribution` setting in `~/.claude/settings.json` to hide both lines and adds a
matching rule to the LitFamily block. `keep` and `uninstall` put back whatever that setting held before
LitClaude changed it.

</details>

## How to tell the official build

LitClaude is published on npm as `@litfamily/litclaude`, built from
[github.com/wjgoarxiv/litclaude](https://github.com/wjgoarxiv/litclaude). `doctor` prints both as
`OFFICIAL_BUILD`, and adds `OFFICIAL_BUILD_WARNING` when the copy you run carries another package name or
points at another repository.

Every skill and agent file ends with a one-line copyright and licence notice. If you meet a copy that drops it
or sells it under another name, please [open an issue](https://github.com/wjgoarxiv/litclaude/issues).
