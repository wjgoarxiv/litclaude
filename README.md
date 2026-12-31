<p align="center"><picture><source media="(prefers-reduced-motion: reduce)" srcset="./docs/assets/cover-motion-still.webp" /><img src="./docs/assets/cover-motion.webp" width="100%" alt="LitFamily motion cover: a terminal in a sunset look. LitClaude's round-cornered LIT card frames the screen with its stage map, task gauge, skill pills, lanes and context gauge, a pixel LITFAMILY wordmark and a striped half-sunk sun fill the middle, the row of eight product names lights LITCLAUDE, and a Claude Code prompt types a request at the bottom." /></picture></p>

<h1 align="center">LitClaude</h1>
<p align="center"><strong>Keep the work lit.</strong></p>
<p align="center">LitClaude is an add-on for Claude Code. It makes Claude check its own work before it says "done", and leaves a note so the next session starts where this one stopped.</p>

<p align="center">
<a href="https://www.npmjs.com/package/@litfamily/litclaude"><img src="https://img.shields.io/npm/v/@litfamily/litclaude?color=FF6337&amp;label=npm" alt="npm version" /></a>
<a href="https://www.npmjs.com/package/@litfamily/litclaude"><img src="https://img.shields.io/npm/dm/@litfamily/litclaude?color=D7F75B" alt="npm downloads per month" /></a>
<a href="./LICENSE"><img src="https://img.shields.io/badge/license-MIT-blue" alt="MIT license" /></a>
<a href="https://github.com/wjgoarxiv/litclaude/stargazers"><img src="https://img.shields.io/github/stars/wjgoarxiv/litclaude?style=flat" alt="GitHub stars" /></a>
</p>

You ask Claude for a feature. It writes the code and says it is finished, and a day later you find the tests
never ran. You open a new session and explain the whole project again.

With LitClaude you add `lit` to the same request. Claude first writes down what "finished" means for this
task, adds a test that fails, makes it pass, and ends by telling you what it checked and what it could not.
When you stop, type `handoff`. Claude saves a note, and the next session reads it and carries on.

<p align="center"><a href="#install">Install</a> &nbsp; <a href="#quick-start">Quick start</a> &nbsp; <a href="#what-you-see">Showcase</a> &nbsp; <a href="./docs/guide.md"><img src="./docs/assets/readme/lucide-book-open.svg" width="16" alt="" /> Guide</a> &nbsp; <a href="./docs/skills.md">Skills</a> &nbsp; <a href="./docs/guide.md#safety"><img src="./docs/assets/readme/lucide-shield-check.svg" width="16" alt="" /> Safety</a> &nbsp; <a href="./README_ko-KR.md">한국어</a></p>

<!-- demo-gif --><p align="center"><img src="./docs/assets/demo.webp" width="960" alt="A silent loop of one LitClaude request in Claude Code, in eight captioned steps. The prompt &quot;lit fix the --shout flag so it prints capitals, with a test&quot; is sent and the reply opens with LIT IGNITED · lit-loop, with fire words such as Igniting and Stoking on the working line. The LIT card above the prompt draws its map, PIN, RED, GREEN, VERIFY, REVIEW and RECORD, at criterion 0/1, and three subagent lanes, lit-executor, qa-runner and lit-verifier, run under it. The new npm test fails first and the map turns RED; after the fix it passes 2/2 and node greet.js --shout Ada prints HELLO, ADA!. The card ends on COMPLETE · goal met · 1/1 criteria and DONE ✓." /></p>

The loop above is one request from start to finish. You type `lit` and the request, the hook names the route, and the LIT card above the prompt lights its map. Claude pins one criterion it can check, three helper lanes work side by side, the new test fails first and then passes, and the card ends on COMPLETE.

<p align="center"><sub>The card, the hook text and the status line are LitClaude's own output; the Claude Code chat around them is redrawn.</sub></p>

## Install

You need Node.js with npm, and Claude Code. Run this once, from any terminal:

```bash
npx @litfamily/litclaude@latest install
```

The installer asks up to six short questions: the status-line colour, an optional output style,
the context percent for an automatic handoff note, the Co-Authored-By line, a short LitFamily block in your
`CLAUDE.md`, and the skill pack. Enter takes the marked answer each time ([what the installer looks like](./docs/guide.md#what-you-will-see-on-screen)). It also adds the small icon font that draws the round ends of the status line and the LIT card, with no question, when no icon font is here. Quit Claude Code and
start it again afterwards, so the plugin loads.

Want to look first? `npx @litfamily/litclaude@latest --dry-run install` prints every change and makes none.
[What install writes](./docs/reference.md#what-install-writes) names each folder, and the reference also covers the
[marketplace route](./docs/reference.md#plugin-only-from-the-marketplace) and the
[Claude app and Duet](./docs/reference.md#in-the-claude-app-or-duet).

If you would rather have a coding agent do it, paste it the prompt below. It shows you what would change and waits
for your yes.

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

## Quick start

Open Claude Code in a project and write your request the way you always do. Put `lit` at the start or at the end:

```text
lit fix the date parsing bug in src/dates.js, with a test
```

The reply opens with `🔥 LIT IGNITED · lit-loop 🔥`. When your project has a test command, Claude first offers to make
"the tests pass and this is done" the goal, and you answer `yes` or `no`. Then it writes a test that fails, fixes the
bug, runs the test again, and ends by telling you what it checked and what it could not.

When you stop for the day, type `handoff`. Next time, or whenever you lose the thread, type
`lit now` and Claude tells you where things stand and what you have to do.
If you chose an Auto handoff percent at install, Claude also writes that note by itself once the context fills
that far, and asks you to run `/compact` ([automatic handoff](./docs/reference.md#automatic-handoff)).

A request without `lit` runs as plain Claude Code.

## What you can type

Most days `lit <task>` is all you need. For a bigger job, go step by step; each step leaves a file the next one reads.

| When you want to… | Type | What you get |
| --- | --- | --- |
| Get a task done and checked | `lit <task>` | A failing test, the fix, the check, and a short report |
| Think before building | `lit plan <task>` | A written plan. Nothing is edited until you answer `yes` |
| Test a plan before it runs | `lit crucible` | How the plan could fail, where it would wait for you, and when to stop. During a run it answers `CONTINUE`, `FIX` or `STOP` |
| Let a plan run on its own | `yes` to that plan | The whole plan worked through, then one report |
| Clear up a vague idea | `/litclaude:deep-interview <idea>` | Questions until the goal is clear |
| Have work reviewed | `/litclaude:review-work` | A review from five angles, problems first |
| Research a question | `/litclaude:litresearch <question>` | An answer with its sources |
| Stop for now | `handoff` | Decisions and the next step, saved to a file |
| See where things stand | `lit now` | What is done, what is running, and what you do now. In a new session, a card of your recent sessions |

[All skills, with pictures](./docs/skills.md) · [every command and setting](./docs/reference.md#commands-and-settings)

## What you see

Every picture here is drawn by LitClaude's own code, from made-up projects.

**While it works,** the LIT card sits by the prompt and shows the stage you are in, the helpers running beside it and how
full the context is. Claude Code's own spinner burns along with it: `🔥 KINDLING…`, `🔥 FANNING THE FLAMES…`.

<table>
<tr><td colspan="2" valign="top"><img src="./docs/assets/showcase/card-threads.webp" width="820" alt="The LIT card: lit-loop running, start-work blocked at GREEN 2/5 beneath it, three helper lanes running (executor at 3/6, librarian-researcher at 1/4, lit-verifier at 1/3), skill pills for start-work and lit-loop, context 23%, 5h 31%, 1w 58%, branch main, and a pixel sunset on the right." /><br /><b>LIT card</b> · a run with three helpers</td></tr>
<tr><td colspan="2" valign="top"><img src="./docs/assets/showcase/statusline.webp" width="820" alt="Status line: the LIT pill with the release, O5.5 [xhigh], ctx 23%/1m, 5h 31% resets in 2h13m, 1w 58% ↻ 3d5h ! out ~3d, git main, and the last prompt under it." /><br /><b>Status line</b> · context and usage at a glance</td></tr>
</table>

**When a long run ends,** you get one report: what is done, what is blocked and why, what was skipped, and the line that
puts your files back.

<table>
<tr><td colspan="2" valign="top"><img src="./docs/assets/showcase/end-report.webp" width="820" alt="End-of-run list from a zero-touch run: start-work ended by itself and nothing waits for an answer; Done: 1 of 2 rows, 1. First task; Blocked: 2. Second task (needs the release token); Skipped, not run (1), git push origin main; and the restore line litclaude-ai start-work restore work-pics." /><br /><b>start-work</b> · the end-of-run list of the zero-touch run</td></tr>
</table>

[More screens: the goal question, the six-line card, a ported skill and its proof](./docs/reference.md#more-screens)

### If you use the Tern terminal

[Tern](https://docs.stencil.so/tern/) is a terminal that opens `claude` in a chat window of its own. Claude Code's screen is
not drawn there, so LitClaude brings the LIT card and the status line into that chat, above and below the input. A list below
Tern's side tabs shows all your Claude chats, their helpers and which one waits for you. When Tern is on
your computer (macOS, Linux or Windows), the installer asks once whether to add them. You can also do it yourself, and take them
out again at any time:

```bash
npx @litfamily/litclaude@latest tern install
npx @litfamily/litclaude@latest tern remove
```

Do you use WSL in Tern for Windows? If Tern is installed inside WSL as well, run the first command there. It puts the card into
Tern for Windows too, and WSL tabs you open from then on show it. Without a Tern inside WSL, `claude` runs as in any terminal, with the usual card and status
line. [What the card in Tern shows](./docs/reference.md#in-the-tern-terminal)

## Let it run while you are away

Write a plan with `lit plan <task>` and answer `yes`. LitClaude first saves a copy of your project files, then Claude works
through the plan without asking you anything. It will not push, publish, tag, bump a version, read secrets or delete
things outside the project; those steps are skipped and listed in the report, ready for you to run yourself.
When a row keeps failing, Claude is nudged to run a `lit crucible` check (continue, fix or stop) before it tries again.

If you don't like the result, run the last line of the report to bring the saved files back. The guard reads commands as text, so it
is a careful helper and not a sandbox. [How a run works, and the run that asks first](./docs/reference.md#long-runs-that-finish-themselves)

## Extensions

Slides, Word reports, Excel sheets, figures, web pages, short films and 3D scenes come from seven extra plugins on the
[wjgoarxiv/wjgoarxiv-skills](https://github.com/wjgoarxiv/wjgoarxiv-skills) shelf. You don't have to set anything up: ask for a deck,
Claude asks once whether to install the plugin, and after your `y` it installs it and makes the deck. The 3D scenes
plugin has no such prompt; the installer's skill-pack question adds it, or `npx @litfamily/litclaude extensions install 3dscenes`.

<table>
<tr><td width="25%" valign="top"><img src="./docs/assets/showcase/deck-newsroom.webp" width="200" alt="Contact sheet of a ten-slide newsroom-style deck: black masthead bands, an orange data series, bar and line charts and big figures." /><br /><b>lit-pptx</b> · a deck</td><td width="25%" valign="top"><img src="./docs/assets/showcase/docx-report.webp" width="200" alt="Three pages of a Korean operations report: a title page with three key figures and an approval box, then pages with ruled tables and numbered sections." /><br /><b>lit-docx</b> · a Word report</td><td width="25%" valign="top"><img src="./docs/assets/showcase/pid-reactor-feed.webp" width="200" alt="P&amp;ID of a reactor feed train with parts drawn as their real shapes: feed tank TK-101, pump P-101, heater E-101, stirred reactor R-101, control valves TV-201 and LV-101, relief valve PSV-101, a legend on the right and a title block at the bottom." /><br /><b>lit-schematic</b> · a P&amp;ID, pack example</td><td width="25%" valign="top"><img src="./docs/assets/showcase/ui-dashboard.webp" width="200" alt="Coldline operations dashboard: four figure cards (on-time rate 91.7%, five temperature excursions, trucks on the road, deliveries), a planned-versus-delivered bar chart with a now marker and an excursion list." /><br /><b>frontend-ui-ux</b> · a dashboard page</td></tr>
<tr><td colspan="4" valign="top"><img src="./docs/assets/showcase/3d-lab-rig.webp" width="820" alt="Photoreal render of a gas hydrate lab rig on a bench: a red gas cylinder, a syringe pump, a gas chromatograph, a view cell in a glass water bath, and a chiller on the floor joined to the bath by two black hoses." /><br /><b>3d-plant</b> · a hydrate lab rig built in 3D from its own P&amp;ID and rendered, pack example</td></tr>
</table>

| Plugin | What it makes |
| --- | --- |
| `decks` | PowerPoint decks |
| `documents` | Word reports, proposals and manuscripts |
| `sheets` | Excel workbooks with live formulas |
| `figures` | Diagrams, P&IDs and cutaways, journal figures |
| `design` | Web pages, and a visual check of a finished one |
| `video-covers` | Short films and README covers |
| `3dscenes` | 3D scenes (rendering needs Blender, which the pack does not install) |

[Installing by hand, updating and removing them](./docs/reference.md#extensions)

## Check, update, remove

```bash
npx @litfamily/litclaude@latest doctor      # is everything in place?
npx @litfamily/litclaude@latest update      # get the newest release now
npx @litfamily/litclaude@latest uninstall   # take out what LitClaude added
```

A healthy `doctor` ends in `DOCTOR_PASS`. You rarely need `update`, because LitClaude looks for a new release once a day.

## Learn more

| Page | What it covers |
| --- | --- |
| [Guide](./docs/guide.md) | Every install option, the screens you will see, each way of working, safety |
| [Reference](./docs/reference.md) | The LIT card, automatic handoff, long runs, how it works, all commands and settings |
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
[MIT license](./LICENSE). The LitClaude and LitFamily names and logos are covered separately by the
[trademark policy](./TRADEMARK.md): a fork is welcome under a name of its own.
