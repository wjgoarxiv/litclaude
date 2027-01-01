# LitClaude guide

[README](../README.md) · [Skills](./skills.md) · [Development](./development.md) · [한국어](./guide_ko-KR.md)

LitClaude adds evidence-first execution, planning, research and review to Claude Code.
The README gets you installed and through a first task. This guide holds the rest: every
install option, pictures of what LitClaude prints, every route you can type, automatic
handoff, the office and README skills, the status line, safety boundaries and how the
plugin hooks into Claude Code.

## Install

`@litfamily/litclaude` is a scoped package. You need Node.js with npm, and Claude Code. One
command sets everything up:

```bash
npm exec --yes --package @litfamily/litclaude@latest -- litclaude install --yes
```

`--yes` skips the install questions and keeps the defaults. A new install starts in the
`safe` permission mode, which adds no permission rules. The rest of your Claude settings
stay as they are: permissions, the HUD color and the output style change only when you
pick them. The [installation reference](#installation-reference) covers those choices and
how to pin a version. If you want to try LitClaude before it touches your usual setup,
start with a [separate trial profile](./migration.md#separate-trial-profile).

The install fetches nothing beyond the plugin itself. Earlier releases also downloaded a
rendering engine and fonts for the video skill, lit-typographic-motion. That skill now lives in
the `video-covers` plugin of the wjgoarxiv-skills marketplace, and its runtime comes with that
plugin, so LitClaude no longer prepares it.

`npm install -g @litfamily/litclaude` sets everything up by itself: its
`scripts/postinstall.mjs` hook runs `litclaude install`. Only a global install runs that hook.
A local install, a `CI` environment or a source checkout skips it. If you'd rather not have the
automatic setup, set `LITCLAUDE_AUTO_INSTALL=0` (or `LITCLAUDE_POSTINSTALL_SKIP=1`), or add
`--ignore-scripts` to the npm command. npm still downloads the package, and you run
`litclaude install` yourself when you're ready.

## What you will see on screen

The pictures below show what LitClaude prints in your terminal, so you can see it before you
install anything. Each one is output captured from LitClaude's own installer, doctor command,
session hook, prompt hook and status line, run on an empty demo project with a temporary home
folder. Only the path of that home folder is shortened to `~`. The window frame is drawn around
the text, and your own terminal will use its own fonts and colors. The version number inside a
picture belongs to the release it was captured from.

At a terminal the install opens with the synthwave LIT mark, then asks its questions one card at a
time. A card has the step, a short title, one sentence on what the answer does, the choices and the
keys. Lists take the arrow keys (or `j` and `k`), a number to jump and Enter. The status-line colour
shows a preview on every row, and the card's border takes the colour you are on. This picture and
the next show a dark terminal.

<p align="center"><img src="./assets/screens/install-colour.webp" width="824" alt="Terminal window titled zsh. The synthwave LIT mark, chrome letters before a sunset over a pink grid, then LIT · claude code, litclaude vX.Y.Z and the line Installs into ~/.claude and ~/.litclaude. Other Claude settings stay as is. Below it a card with a border that fades from pink through violet to cyan. A round orange to pink label reads LIT 1/5 and the title Status-line colour. The sentence reads: Sets the accent colour of the status line; press Enter to keep cyan. Ten rows follow, 1 cyan to 9 slate and 0 gray, each with a round swatch and a status-line preview with round gauges; cyan is highlighted and marked default. The last line reads ↑ ↓ move, 1-9, 0 jump, Enter choose, Ctrl+C stop." /></p>

*Captured from the installer.*

A yes or no question has two buttons. The default is lit, says `(default)` and is the capital letter
in `[y/N]`. `y` or `n` answers at once, the left and right arrows or Tab switch, and Enter takes the
lit button. An answered card folds to one line. Esc answers nothing, and Ctrl+C stops the install;
before the files are copied, that leaves nothing installed.

<p align="center"><img src="./assets/screens/install-yes-no.webp" width="824" alt="Terminal window titled zsh. Two folded answers with check marks: Status-line colour cyan and Output style None / keep current. Below them a card labelled LIT 3/5 with the title Icon font [y/N]. The sentence reads: Downloads the symbols-only Nerd Font (MIT) into your user font folder for the status band's icons and round pills; No leaves your fonts as they are. Two buttons stand side by side: Yes in a thin outline, and No (default) lit by a round fill from pink to violet. The last line reads y / n answer, ← → switch, Enter = No, Ctrl+C stop." /></p>

*Captured from the installer.*

The five install steps tick off on a card of their own. The last card says what was installed, the
settings it runs with and what to do next, and shows any warning in full. The lines for the LitFamily
extensions and `INSTALL_PASS` follow it.

<p align="center"><picture><source media="(prefers-color-scheme: dark)" srcset="./assets/screens/install-done-dark.webp" /><img src="./assets/screens/install-done-light.webp" width="824" alt="Terminal window titled zsh. Six folded answers with check marks: Status-line colour cyan, Output style None / keep current, Icon font no, Install steps 5 of 5 checked, Co-Authored-By line keep, LitFamily block add. Below them a card titled LitClaude X.Y.Z is installed. Installed: Plugin litclaude@litclaude-ai; Plugin path ~/.claude/plugins/cache/litclaude-ai/litclaude/X.Y.Z; Marketplace ~/.litclaude/marketplaces/litclaude-ai; Status line LitClaude status line, cyan; Co-Authored-By keep (change: litclaude-ai config attribution &lt;keep|off&gt;); CLAUDE.md created ~/.claude/CLAUDE.md. Settings: Permissions safe and what that mode does; Card options motion full · glyphs auto · band always · notify off · club on · look on; Models host-owned (Claude Code exposes no native route surface). Next: Terminal quit Claude Code if it is open; launch with: claude; Desktop app ready — the Code tab reads these same settings; open a new session there." /></picture></p>

*Captured from the installer.*

The mark and the cards follow the window's size. `NO_COLOR` draws them without colour, and a terminal
without UTF-8 gets ASCII borders. Piped output, `CI`, `--yes`, `TERM=dumb` and a window under 40 columns
or 12 rows get the plain install instead: typed prompts where it may ask, an install plan with five
stages, a receipt, and lines such as `INSTALL_PASS:` that scripts can read.

Every time a Claude Code session starts, LitClaude prints its mark and version. When you see it,
the plugin has loaded in that session.

<p align="center"><picture><source media="(prefers-color-scheme: dark)" srcset="./assets/screens/session-start-dark.webp" /><img src="./assets/screens/session-start-light.webp" width="656" alt="Terminal window titled claude. The LitClaude block-letter mark, and under it the line litclaude vX.Y.Z." /></picture></p>

*Captured from the session-start hook.*

Type `lit` and the prompt hook prints the ignition mark with the name of the workflow it chose,
here lit-loop. The status line carries the same mark next to the brand name and keeps it until
a prompt comes along that starts no workflow. The enlarged label under the window makes the mark
easy to read on a small screen. This picture shows a dark terminal.

<p align="center"><img src="./assets/screens/activation.webp" width="1076" alt="Terminal window titled claude. The LitClaude mark in a blue, violet, pink and orange gradient with [flame icon] LIT IGNITED · lit-loop [flame icon] beside it, then the goal question: Set goal for this lit-loop, with yes setting the goal when this turn ends. Below it, the status line: [flame icon]LIT vX.Y.Z | O4.7 [high] │ ctx 42%/200k │ 5h 31% │ 1w 12%, and a second line reading └─ lit fix the date bug. Under the window, an enlarged label reading [flame icon] LIT IGNITED · lit-loop [flame icon]." /></p>

*Captured from the prompt hook and the status line.*

`litclaude doctor` checks the installed plugin, and its report is long, so the picture shows the
last lines: the Claude Code version, plugin validation, the permission mode and
the status line check, ending in DOCTOR_PASS. The window is 100 columns wide, and the longest
line wraps the way a terminal wraps it.

<p align="center"><picture><source media="(prefers-color-scheme: dark)" srcset="./assets/screens/doctor-dark.webp" /><img src="./assets/screens/doctor-light.webp" width="1004" alt="Terminal window titled zsh with the end of the doctor report: MOTION_PREWARM: ready — engine deps: ready (opentype.js 2.0.0); fonts: ready (21 verified by sha256). CLAUDE_VERSION: 2.1.285 (Claude Code). CLAUDE_PLUGIN_VALIDATE_PASS. CLAUDE_PLUGIN_DETAILS_PASS. Plugin path: ~/.claude/plugins/cache/litclaude-ai/litclaude/X.Y.Z. PERMISSION_INTEGRITY_PASS. PERMISSION_MODE: safe. PERMISSION_SETTINGS_SCOPE: global Claude settings permissions.allow/deny. PERMISSION_OWNERSHIP: preserves pre-existing entries; removes only LitClaude-inserted entries. PERMISSION_PROFILE: global Claude settings permissions.allow/deny: adds no rules; preserves pre-existing entries; removes only LitClaude-inserted entries on mode change or uninstall. HUD_STATUSLINE_PASS. Launch with: claude. DOCTOR_PASS." /></picture></p>

*Captured from the doctor command.*
## Watch it in motion

A request ends with lit, and a giant dim word catches fire. The same light then follows one
small job through the loop: the goal is pinned, its three checks fail first, a real page gets
clicked until they pass, and the result goes into a record for the next session. The film runs
about 22 seconds and is set in Pretendard. Everything on screen is drawn for the film, and the
status row at the end repeats the text of the real status line. The preview loops without sound;
the MP4 carries a generated music bed. The Korean page shows the same film with Korean lines.

<p align="center"><picture><source media="(prefers-reduced-motion: reduce)" srcset="./assets/promo/litclaude-promo-still.webp" /><img src="./assets/promo/litclaude-promo-preview.webp" width="100%" alt="Promo film. The line End any request with sits above a huge grey lit word whose i dot is an orange ember, and a prompt about a to-do list types out below it and ends in lit. The word ignites orange, dims and shrinks into a small lit mark in the corner. The headline Pin the goal. appears beside three empty rings named add, complete and delete, and each ring gets an orange cross under the headline Fail first. Under Check the real page. a cream to-do page is clicked and the crosses turn into ticks. Under Hand it on. the ticks fly into a small record card and a spark drops into a new terminal that reads the handoff. The film ends on Keep the work lit., a large flame, the line about planning, building and checking in Claude Code, the install command and a status row." /></picture></p>

[Play the MP4 with sound](./assets/promo/litclaude-promo.mp4)

## What to type

### Start with one task

End a prompt with `lit` and LitClaude adds a short note telling Claude which workflow to
follow. Claude Code still does the work.

The word works the same at the start or at the end. When the project has a test command, the
first run of a request asks once whether to set Claude Code's goal to the words around `lit`
(`fix the login redirect lit` asks about "fix the login redirect"). `lit-loop` and `litwork`
start the same workflow at either end. `lit continue`, `lit resume` and `lit 계속` carry on
the existing work and ask nothing new. A read-only request (explain, review, research, plan) gets
no goal question, and LitClaude never writes a check script only to have something to set a goal on.

| Prompt or route | Effect |
| --- | --- |
| `lit` | Activate the evidence-first work loop in the current Claude Code conversation. |
| `handoff` | Carry the checked result and next step into another session. |
| `lit-plan` | Write a bounded plan and its checks before implementation. |
| `/litclaude:start-work <approved-plan>` | Execute a plan that has already been approved. |
| `review-work` | Read the change and evidence, then report remaining work. |
| `litresearch` | Research with sources; this route records facts and uncertainty separately. |

When the activation mark shows, the work has started. Look at the result yourself before
you trust it.

LitClaude reads a plain prompt such as `lit` when you send it. Slash commands go straight
to Claude Code's own command handling, so a command like `/litclaude:lit-loop` starts its
skill once and the hook stays out of the way. Use that form when you want to call a skill
by name.

### Skills and helpers on a `lit` prompt

Two decisions are made for a `lit` prompt before Claude starts, both from the words of the prompt
alone. Without `lit` neither is made.

**Skills and their key steps.** The hook builds a skill plan: the route the prompt matched plus the
companions its wording asks for, up to eight skills. A skill the plan names would otherwise be easy to
skip, so seven of them carry their key steps inside the plan itself and Claude does not need to load the
skill first:

| Skill | Key steps the plan carries |
| --- | --- |
| `debugging` | Reproduce with the smallest command; write down at least three causes, each with the observation that tells them apart; observe runtime values; confirm the cause by turning the failure on and off; add a test that fails first, make the smallest fix; remove every print and temporary file |
| `refactor` | Pin the current behaviour with tests first; keep every public name, signature and output; move in small steps with the same tests after each; done when the diff changes structure only |
| `review-work` | Read the whole diff and its surroundings; look at scope, tests and evidence, packaging, security and the real surface; findings first with file and line; a finding is real only when the failing input can be named; fixes only when asked |
| `litresearch` | Split the question; prefer primary sources; follow a strong lead to its origin; check claims the sources dispute; recommendation first, evidence after, a link for each material claim |
| `structural-search` | Search by syntax when text would match comments or look-alikes; one exact pattern first, then widen; preview a rewrite before applying it, then run the tests |
| `lit-humanizer` | Keep meaning, facts, numbers, names and stated doubt; remove template scaffolding; say what a thing is before its caveat; match the writer's register and language |
| `lit-crucible` | Restate goal, scope, non-goals and proof before planning; look for the risks a first plan misses; name the check that catches each; keep only constraints backed by a file, a command or the user's words |

Before its first file change Claude writes one line, `Skills: debugging use` or `<id> skip: <reason>`. If
the line is missing, the first change still goes through, once, with a reminder. At the end of the turn a
skill that was neither loaded nor skipped is asked for once. A skill whose steps the plan already carried
is not asked for again. A review, research or plan route stays read-only: no companion that writes joins it.
The full skill is always one Skill call away when a step needs more than its core.

**Choosing skills yourself.** Name them after `lit` with a plus sign, for example
`lit +debug the login crash` or `lit +refactor +viz`. At most three are taken, the plan then holds exactly
those, and a name LitClaude does not know is reported back. Names: `viz`, `plot`, `ui`, `design`, `qa`,
`crucible`, `plan`, `research`, `review`, `debug`, `deck`, `slides`, `pptx`, `doc`, `docx`, `xlsx`,
`excel`, `diagram`, `schematic`, `motion`, `video`, `readme`, `ast`, `refactor`, `brainstorm`, `ultra`,
`humanize`, `commit`, or any skill id. `litclaude-ai why "<prompt>"` prints the route, the rule that chose
it and the runner-up, and the skill plan a plain-worded prompt gets (for example `lit refactor the parser`).

**The helper ladder.** The same hook reads the prompt for the shape of the work and adds at most one
`Route:` line, for work routes only (lit-loop, debugging, refactor, structural-search). Helpers help in
four shapes and cost time everywhere else, so a small or tightly coupled task stays a single pass.

| Rung | The prompt reads like | What Claude is told |
| --- | --- | --- |
| `single` | A small fix, edits that depend on each other, a question | Work alone |
| `explore` | "find all", "list every", "map how", "trace how ... across", an audit of the repository, and no change asked | One read-only Explore helper does the reading and returns a short list with file and line; the edits and the answer stay with Claude |
| `parallel` | "each package", "every service", "in parallel", three named packages or services | Shared pieces first, done by Claude; then one helper per independent unit, in one message, each writer in its own worktree where the host allows |
| `fan-out` | Dozens of similar files, pages, records, endpoints or tests | Ask you once, in one line, with the number of agents and the cost, and start a Workflow only on your yes; until then work through the items alone |
| `review` | Migrations, security, credentials, encryption, data loss; or auth, password, token checks, login, release or deploy on a change that is not a text or style change | One fresh-context reviewer before the end, with a brief that limits it to about five minutes and the likeliest failures first; Claude fixes what it confirms and reruns the checks |

When two rungs fit, review wins over fan-out, fan-out over parallel, parallel over explore. A risky word
on a note, a typo, a colour, a label or a button does not make a change risky.

### Carry work into the next session

```text
Plan → Build → Check → Hand off
```

| When you want to | In Claude Code | Leave behind |
| --- | --- | --- |
| Define the work | `lit plan <what>` | A plan and success criteria |
| Execute an approved plan | Give that plan to `/litclaude:start-work` | Changes and checked results |
| Review the result | `lit review <scope>` | Findings and remaining work |
| Finish the session | `/litclaude:lit-handoff` | A continuation file and its path |

Goal-bound work records its state under the project's `.litclaude/litgoal/`. When you
hand off, keep the **actual file path** the handoff gives you. In a new session, open
the same project and ask Claude to read that file, check the current state and name the
next action. Then decide what to continue. The
[goal and ledger reference](./migration.md#review-and-litgoal-parity) explains the
recording commands and host boundaries.

"Keep the work lit" means leaving work another session can pick up. When a session
closes, everything stops; the next one starts only when you open it. Read the record,
compare it with the files as they are now, and then carry on.

### Every route

| Type this | Purpose |
| --- | --- |
| `lit`, `litwork` | Evidence-first, test-first execution loop; also `$lit-loop`, `/lit-loop`, and `/litclaude:lit-loop` |
| `lit +debug <task>`, `lit +refactor +viz <task>` | Pick the skills yourself, up to three ([Skills and helpers](#skills-and-helpers-on-a-lit-prompt)) |
| `lit plan <what>` | Planning only; also `$lit-plan` and `/lit-plan` |
| `lit review <scope>` | Review a plan (plan review) or completed work (work review), picked from what exists; `lit review plan` or `lit review work` forces one; also `$review-work` and `/review-work` |
| `lit crucible`, `lit crucible plans/<slug>.md` | Judge a plan you already have. Before the start: why it would probably fail, where the run would wait for you, and the signs that mean stop. Once rows are ticked or a run is active: `CONTINUE`, `FIX` (only the plan lines to change) or `STOP` (the one decision needed), judged by a fresh read-only helper. With no plan it makes the planning packet |
| `review-plan plans/<slug>.md` | Review a plan before you answer `yes`: six read-only audits, the last one on who runs each row (dependency matrix and orchestration section); also `$review-plan` and `/litclaude:review-plan` |
| `lit research <question>` | Cited public-source research; also `$litresearch` and `/litclaude:litresearch` |
| `lit search <question>` | Public-source retrieval |
| `lit query <question>` | Evidence lookup against durable local state |
| `lit goal <outcome>` | Set and keep the finish line: one objective and checkable criteria that `lit` and `start-work` run toward; also `$litgoal` and `/litgoal` |
| `lit brainstorm <topic>`, `lit ideation`, `lit idea` | Open-ended ideas scored and cut to a short list, then handed to `deep-interview` or `lit plan`; also `$lit-brainstorm` and `/litclaude:lit-brainstorm` |
| `lit hijack <sources> into <target>` | Port someone else's published technique into your own skill or system: provenance, licence gate, a source-free spec built through `lit plan` and `start-work`, and a before/after proof; also `$lit-hijack` and `/litclaude:lit-hijack` |
| `lit workflow <objective>` | Propose a Dynamic workflow for broad delegated work |
| `lit ultra-brainstorm <topic>`, `ultra-brainstorm <topic>` | Asks one launch question (30, 100 or 300 idea agents, with the token cost), then runs the brainstorm as a Claude Code Workflow and returns a scored top 10; also `$ultra-brainstorm` and `/litclaude:ultra-brainstorm` |
| `lit team <goal>`, `lit teammates` | This session becomes the orchestrator: it picks subagents, a Workflow, herdr panes or worktrees, writes the team packet, launches the members, watches them, merges and re-checks the result, then reports. Members never commit, and each gets its own scratch folder |
| `$deep-interview`, `/deep-interview` | Turn an underspecified request into a decision-complete brief |
| `lit now`, `lit 지금`, `lit 현황`, `lit 어디까지`, `$lit-now`, `/litclaude:lit-now` | Where things stand and what you do now. A session with work answers about itself. A new one shows a six-line card of your recent sessions of this repo: what changed since you last looked, the one thing to do now and what to type, and how much it read; say `go` to take the step. `--here`, `--since 7d` or `--max 12` asks for that card from any session. A question that is the whole message ("What should I do now?", "현재 상황은?") gets the same answer without `lit`. Words about language or form may follow (`lit now in English`, `--en`); any other words make it an ordinary lit task. `lit adhd` and `lit rewind` are the same command |
| `lit now detail`, `lit now 자세히` | The full board across your recent sessions, from any session: the one thing to do now and exactly what to type, done / in progress / waiting on you / left with an overall bar, a milestone table, what you finished lately, what is left in plan order, reminders shaped `thing → what to do` (uncommitted changes, unpushed commits, lanes still working, plans untouched for a week), and a card for each session under it. It only reads |
| `handoff`, `/litclaude:lit-handoff` | Write a verified continuation packet |
| `lit-handoff auto on <percent>` (add `compact` to let LitClaude start the compaction), `auto compact off`, `auto off`, `auto status` | Turn [automatic handoff](#automatic-handoff) on at your percent, turn only its compaction off, turn it off, or show its state |
| `lit invite @<github-id>`, `lit invite` | Say who invited you, as the whole prompt: LitClaude answers without a Claude turn, saves the id in `~/.litclaude/invite.json` on this machine only and gives the resting card the club look (`config club off` turns it off). Alone, it prints the line to share with friends. Also `litclaude-ai invite` |
| `lit prune` | A read-only report on the text every session loads (your `~/.claude/CLAUDE.md`, the project's `CLAUDE.md`, `AGENTS.md` and rules files): tokens per file, lines that restate the code (a folder tree, a file index, a `package.json` script), lines a test or lint could enforce, and an ablation-style check for the rest (the same tasks run with the file as is, without the section, and with the section cut to one line). It changes no file; you decide what to cut. Also `litclaude-ai prune [--json]` |
| `lit-scientific-visualization` | Prepare publication figures; also `/litclaude:lit-scientific-visualization`. The skill now lives in the `figures` plugin of wjgoarxiv-skills; with it installed, LitClaude's same-name stub loads `figures:lit-scientific-visualization` (typing `/figures:lit-scientific-visualization` works too), and otherwise it offers to install it with one y/N question |
| `/litclaude:lit-diagram-drawer <brief>` | Draw, check, and export a conceptual diagram; also `lit-diagram-drawer` and `$lit-diagram-drawer`. The skill now lives in the `figures` plugin of wjgoarxiv-skills; LitClaude's same-name stub routes to it or offers to install it with one y/N question |
| `lit <draw a P&ID …>`, `/litclaude:lit-schematic <brief>` | Draw a P&ID, PFD, apparatus figure or isometric cutaway of real equipment; also `lit-schematic` and `$lit-schematic`. The skill now lives in the `figures` plugin of wjgoarxiv-skills; LitClaude's same-name stub routes to it or offers to install it with one y/N question |
| `<make slides …> lit`, `/litclaude:lit-pptx` | Build a `.pptx` deck from a request or sources; also `lit-pptx` and `$lit-pptx`. The skill now lives in the `decks` plugin of wjgoarxiv-skills; LitClaude's same-name stub routes to it or offers to install it with one y/N question |
| `<write a report …> lit`, `/litclaude:lit-docx` | Build a `.docx` report, plan, proposal, or manuscript; also `lit-docx` and `$lit-docx`. The skill now lives in the `documents` plugin of wjgoarxiv-skills; LitClaude's same-name stub routes to it or offers to install it with one y/N question |
| `lit <엑셀로 정리해줘 …>`, `lit make an xlsx report`, `/litclaude:lit-xlsx` | Build an `.xlsx` workbook with live formulas, recalculated, audited and checked as rendered sheets; also `lit-xlsx` and `$lit-xlsx`. The skill lives in the `sheets` plugin of wjgoarxiv-skills; LitClaude's same-name stub routes to it or offers to install it with one y/N question |
| `lit approve`, `lit approve x`, `lit deny`, `lit clear`, `lit skip-row [N]` | Answer a start-work run's inbox: replay the listed local [B] steps in order, replay the listed [X] steps (push, publish, tag, bumps and anything not known to be local), drop the parked steps (`lit clear` drops them without refusing them), or skip the waiting rows (or row N). See [Long runs that finish themselves](#long-runs-that-finish-themselves) |
| `lit pause`, `lit resume` | Hold a start-work run where it is, then let it go on; also `lit 멈춤`, `lit 일시정지` and `lit 재개` |
| `litclaude wikify <capture/save/review/query/config>` | Manage reviewed local structured knowledge |
| `browser-drive`, `$browser-drive` | Drive a real page. It first checks for `vercel-labs/agent-browser` 0.34.0 or later; anything newer than 0.34.0 still works and is marked `beyond-verified`. If the driver is missing or older, it names the install commands and leaves running them to you |

Some skills are called by name: `lit-crucible` (what could go wrong, before a plan, before a start or mid-run), `lit-init`
(repository guidance), `lit-commit` (Git history), `lit-team` (native teams),
`lit-burnoff` (change-set cleanup), `lit-burnoff-file` (single-file cleanup),
`lit-humanizer` (Korean and English prose) and `lit-code` (implementation discipline).
Start the prompt with the bare name or with `$<skill-id>`. Older names still work for one
release and print a deprecation note; see
[the alias migration table](./migration.md#one-release-rename-aliases).

### Without `lit`

Nothing happens. A prompt with no `lit` starts no workflow, and LitClaude adds no text to it. There is
one exception. When the prompt clearly asks for a diagram, a plot of measured data, a kinetic-type film,
a visual check of a built page or a wiki, the hook names that skill as a candidate plus "none", and Claude
decides whether to load it. A skill that lives in an extension plugin is offered only when that plugin is
installed and enabled; a prompt that asks for a diagram without the `figures` plugin gets nothing. No skill
loads by itself, and a prompt with `lit` routes exactly as before. A rule joins the table only after a test
on held-out prompts, which it was not tuned on, shows that it finds the requests it should and rarely
fires on look-alikes.

A few short parts are always on, with or without `lit`, and they keep applying:

- At session start, a one-paragraph note that names the project's rule files and plan, and the reader
  contract (the result, material risks and what you must do; no commands, counts or paths unless you ask).
  The longer humanizer rule waits for the first `lit` prompt.
- The check on reader-facing text Claude writes (`PreToolUse`), which blocks a clear finding and warns on
  a softer one.
- The run guard, whenever a start-work run is open. It reads each tool call against that run's grants.

## Long runs that finish themselves

A plan you approve runs row by row until every row is ticked and the plan's `## Done when` check
passes, and then start-work closes the run itself. You type nothing to finish it, and no message tells
Claude to suggest `lit cancel`. The run is built for the hours you are away, so a step that needs you
does not stop it, and it keeps following you when you `cd` into a nested checkout or a sub folder of
the project. Two modes decide how the run guards itself. The first is the default.

### The no-question run

A run you start yourself, with `yes` to a plan or a typed `/litclaude:start-work`, asks nothing from
start to end. Four things make that safe enough to leave.

1. **A restore point.** Before the first step the run records your project files in a private bare git
   store, `.litclaude/snapshots.git`, as `refs/runs/<work id>`, through a private index, so your own
   git (index, refs, hooks) is untouched. Ignored files such as plans, handoffs and evidence are taken
   too. Left out: `.git`, the state folder, `node_modules`, `.env*`, `*.pem`, `*.key`, `id_*` and any file
   over 5 MB. A folder that holds its own `.git` is not saved, and
   `--exact` never removes anything inside it. In a project over 500 MB or fifty thousand files the
   largest folders are left out until the rest fits. The start and the end report name them. The run
   refuses to delete such a folder whole, and any other change or delete in it cannot be undone. When git is
   missing or the copy takes more than 60 seconds there is no copy. Then the run keeps the asking guard (below) and says why once. The last five runs keep their copy.
2. **Every local call runs.** Edits, your tests, scripts, builds, reads of the network, local git reads
   and `git add`. Only a commit needs the plan's `Run charter:` line (next section).
3. **A short list is refused.** A refused call is skipped. It is never stored to be approved later, it
   is listed in the end report, and Claude moves to the next row. A call the guard cannot read to the end,
   such as a script named by a variable or a glob, is set aside instead, unrun, and its command stays
   in `.litclaude/boulder.json`.
4. **One end report.** The run closes itself, and the closing message names the rows done, the rows
   blocked with their reasons, the skipped steps as commands you can run yourself (twenty are shown, and
   the rest stay in `.litclaude/boulder.json`), and the restore line. It asks nothing, and the next prompt
   is an ordinary one.

What the run guard refuses, in plain words:

| Group | What is refused |
| --- | --- |
| Outward sends and publishing | `git push`, tags, version bumps, `npm publish` and its `pnpm`, `yarn` and `bun` forms, `npm owner` and `npm access`, `gh release create`, `gh pr create` and `merge`, `gh gist create`, a `gh api` call that changes something, container and package pushes (`docker push`, `helm push`, `gem push`, `deno publish`, `uv publish`, `vsce publish` and the like), release tools (`semantic-release`, `release-it`, `lerna publish`), `git send-pack` and `git send-email`, and a local file sent to another host with `curl -d @file`, `scp`, `rsync` or `sftp` |
| Secrets and credential prints | Reading a secret or settings file (`~/.ssh`, `~/.aws`, `~/.gnupg`, `~/.npmrc`, `~/.git-credentials`, `~/.netrc`, shell rc files, Claude settings, `.mcp.json`, `.env` files, private keys, `*.pem`); printing the environment (`env`, `printenv`, bare `set`, `export -p`, `declare -x`, `git config --list`, `git var -l`, and `os.environ` or `process.env` dumped from code); printing stored credentials (`gh auth token`, `git credential`, keychain readers, `aws`, `gcloud` and `az` token commands) |
| Deletes and writes outside the project | A recursive delete outside the project, and a write into `.git`, the state folder or a path outside the project. The run's own temp folder, the system temp folder and the host's session folders are allowed |
| History that cannot come back | `git reset`, `git clean`, `git config`, a forced or capital-D branch delete, `git stash drop`, `git checkout .`, `git restore .`, `git filter-branch`, `git reflog expire`; and a commit the run charter never named, including one that a merge, rebase, revert, cherry-pick, pull or am would make |
| A download piped into a shell, and `sudo` | `curl ... \| sh`, `wget ... \| python3`, `sudo`, `doas`, `su -c` |
| Code started through a hook or a preload | A preload on the command line (`node -r`, `--import`, `--loader`, `bun --preload`, `LD_PRELOAD`, `DYLD_INSERT_LIBRARIES`, a `NODE_OPTIONS` that loads a file), a variable that makes git or npm run a program of its own (`GIT_SSH_COMMAND`, `GIT_PAGER` other than a plain pager, npm's `script-shell`), and a package-manager config the run wrote (`.npmrc`, `.yarnrc.yml`, `.pnpmfile.cjs`, `bunfig.toml`) that the next call would read |
| Code the guard cannot see through | A script the run wrote that starts a program the guard cannot read, or one it would refuse if you typed it (any other JavaScript or Python script runs); inline code that starts programs (`python -c`, `node -e`, `perl -e`, an `awk` that calls `system()`, a here-doc into an interpreter); a shell body hidden in `bash -c`, `eval`, `env -S`, a here-string or a `$'...'` word; a program, a verb or an argument built from a variable or a command substitution (`x=push; git $x`); a launcher that hides a publisher or a printer (`npx`, `bunx`, `pnpm dlx`, `yarn exec`, `npm exec -c`); and `git -c` or an alias that carries a push |

The check errs on the side of refusing. A harmless line that holds one of these shapes, such as
`ssh host ls && echo "npm publish"`, is refused as well. A row that needs a refused step is marked
`BLOCKED: <reason>` by Claude, and the step shows up in the report for you to run.

**Known limits.** The run guard is a backstop. It is no sandbox, and the no-question run is unsafe
against hostile code.

- Running your tests runs code the run wrote. A script, a file named with `source` or `.` and a makefile
  the run wrote are judged by their own text and by the programs they start; imports are not followed. A
  run-written script that reads a secret in its own text still runs. That is a documented limit: the
  rule that watches secret reads does not cover a read the script performs itself.
- Files a tool loads on its own (`pytest.ini`, `conftest.py`, the scripts of workspace packages,
  `node_modules`) and programs the run compiled are not read.
- Restore brings back files. It cannot take back a message, a push or a publish that already left
  your machine, which is why those are refused.

**Restore.** The end report prints the line. `npx @litfamily/litclaude@latest start-work restore <work id>` writes the saved
files back, also over newer edits. `--exact` also takes away files made since the copy. Nothing is lost: what it
writes over or takes away is first moved to a folder in `.litclaude/restored-over/`, and the answer names it.
Run it from the project. An unknown id, or a run that saved nothing, answers with an error and changes
nothing.

**Switching (`autonomy`).** A run you start yourself is zero-touch unless you say otherwise.
`litclaude-ai config autonomy ask` makes it the asking run, and `litclaude-ai config autonomy zero-touch`
switches back. `litclaude-ai config` shows the current value beside the other settings. The value is
read when a run starts. Without a saved choice, a run that an agent starts on its own asks.

### Commits, if the plan allows them

Put a line like this in the plan:

```text
Run charter: commit on feat/csv-export in /path/to/your/repo
```

The approval question shows it first, and your `yes` lets the run commit on that branch of that
repository by itself, with `git add` of named files and `git commit -m` (also as `git -C <repo> …`, so the
repository may sit outside the project). A message file given with `-F` must be in that repository or in
Claude's own scratch folders. Amend, other branches, push, tag, publish and version bumps are not covered.

### The asking run

With `autonomy ask`, or when no restore point could be saved, a command the run may not do by itself is set aside with its folder, and Claude moves on
to the next row. Reads run as usual, `git grep` and GitHub reads such as `gh pr view` included; a read the
run may not do is refused with a hint and not set aside, since its output would never reach Claude. A row
that cannot be done at all gets `IMPOSSIBLE: <reason>` in the plan. Secrets and your real home folders are
refused outright and never parked. When the guard decides to stop a call, its message starts with
"Not a crash", so a refusal is easy to tell from an error.

**One inbox at the end.** When the rows are done or nothing else can move, the run lists what waits: the
open rows, the `IMPOSSIBLE` rows and the parked commands, numbered, up to eight [B] and eight [X] steps, with the folder
only when it is not the project root. A command the guard could not read is held: the inbox only counts
held steps, their full text stays in `.litclaude/boulder.json`, and nothing runs them. Answer it with one
prompt:

| Type | What happens |
| --- | --- |
| `lit approve` | Runs the [B] steps of the list you were shown (local and undoable: `cd`, `mkdir`, `touch`, `git add`, and `cp` or `mv` onto a new path, all inside the project and outside `.git`; a package script or any program is X) in order, each in its folder. A failure stops only the later steps parked by the same request; the rest still run. A list older than 30 minutes is shown again instead of run, and a step nobody retried for 12 hours drops off the list |
| `lit approve x` | Typed alone as the whole prompt, runs the list's [X] steps: push, publish, tag, bumps and every other command not known to be local and undoable. The reply starts by saying how many of them ran, or that nothing ran when no [X] step was waiting or the list had not been shown yet; a step parked after you saw the list waits for the next one. A list older than 30 minutes is shown again first, unless it holds only pushes and tags and nothing about them changed |
| `lit deny` | Drops the parked steps and keeps those commands refused |
| `lit clear` | Empties the list without refusing anything, so a step can be parked again later (`lit 비우기`) |
| `lit skip-row`, `lit skip-row 3` | Skips the waiting rows, or row 3, and drops their parked steps |
| `lit pause`, `lit resume` | Holds the run where it is, then lets it go on (`lit 멈춤`, `lit 재개`) |

`lit pause`, `lit resume` and `lit cancel` work in both runs, and a plain `pause`, `stop here`, `잠깐` or `멈춰` as
the whole prompt pauses one too. The other answers belong to the asking run.

If the stored [B] or [X] steps reach their limit (32 and 16), the next step is refused instead of stored,
and the inbox says so once; answer the list and Claude can try it again. The first time a step parks, a terminal notification
names it; turn that off with the `park_ping`
option. Claude Code's `/goal` joins only when you ask for it, with `yes goal` at the approval question or
a `goal: native` line in the plan, and then it ends by
itself after a reply that starts with `WAITING-ON-USER:` or after 30 turns. The hook details are in
[the hooks reference](./hooks.md#long-runs-that-finish-themselves).

## Automatic handoff

A long session fills the context window, and when Claude Code compacts it, details of your work can drop out of the summary. Automatic handoff saves a handoff file while there is still room and brings it back after the compaction. It stays off until you choose a percent. The installer asks for it once and saves it for every project, and any project can change it later. LitClaude has no built-in percent.

The installer's **Auto handoff** card is a dial from `off` to 95. Left and right move 5 points, up and down 1, a typed number sets it, `o` turns it off, and Enter keeps what you see. It starts on the percent in force now, and 40 is a good first choice. The same choice from a script is `npx @litfamily/litclaude@latest install --auto-handoff 40` (or `off`), and later `litclaude-ai config autoHandoff 40` changes it. It is saved as `autoHandoff` in `~/.litclaude/config.json`. `--yes`, CI, a pipe and `--dry-run` never ask and never change it.

The card writes the note and reminds you to compact. Adding `compact` in a project, as below, lets LitClaude start the compaction too. If `CLAUDE_AUTOCOMPACT_PCT_OVERRIDE` is set, the card warns when the dial sits at or above it.

In a project, type one of these lines as your whole prompt:

- `lit-handoff auto on 60` turns it on at 60% of the context window for this project. Use any whole number from 1 to 99. Typing `lit-handoff auto on` with no number reuses the last percent you set here, then the installer's percent, and asks for one if there is neither.
- `lit-handoff auto on 60 compact` turns it on at 60% and also lets LitClaude start the compaction itself (see step 3 below). `lit-handoff auto on 60` keeps the reminder only, and `lit-handoff auto compact off` turns off only the compaction. The compaction is off unless you ask for it.
- `lit-handoff auto off` turns it off for this project, even when the installer saved a percent, and remembers the percent for next time.
- `lit-handoff auto status` tells you what is in force right now and where it comes from.

You can also set it from the shell before you start Claude Code: `LITCLAUDE_AUTO_HANDOFF=1` switches it on and `LITCLAUDE_AUTO_HANDOFF_PERCENT=60` picks the percent; `LITCLAUDE_AUTO_HANDOFF_COMPACT=1` or `0` sets the compaction switch. Three places can decide, in this order: the variables, then a line you typed in the project, then the installer's percent. `LITCLAUDE_AUTO_HANDOFF=0` keeps it off whatever else is saved. A percent outside 1 to 99 leaves it off, and `litclaude doctor` says why. A line you type is kept per project in `.litclaude/auto-handoff/`.

Here is what happens once it is on. Each step says whether LitClaude does it for you or only reminds you, because Claude Code decides which of these a plugin may do.

1. **Automatic:** the status line notes the context percent after every reply. Without the LitClaude status line, the Stop hook estimates it from the transcript when you also set `LITCLAUDE_AUTO_HANDOFF_WINDOW` to your model's window in tokens.
2. **Automatic:** when the percent first reaches your number, the Stop hook asks Claude to write the handoff by following the lit-handoff procedure, then to end with one plain line. Claude writes the file, so this step depends on Claude following the instruction. It happens once per crossing; usage has to fall below your percent before it can happen again.
3. **Reminder:** by default the line Claude ends with is `Handoff saved. Run /compact now.` and you run `/compact`. To let Claude Code compact by itself, set `CLAUDE_AUTOCOMPACT_PCT_OVERRIDE` to a number above your percent; the reminder still appears, and you can ignore it. This step becomes automatic only with the compaction switch on (`lit-handoff auto on 60 compact`): the line then says the compaction starts by itself once the session is idle and no subagent is running, and `/compact` still works by hand. Once the handoff file exists and carries this crossing's id, and no turn and no subagent is running, the LitClaude mod asks Claude Code to compact, once per crossing, with one sentence that names the handoff file; a start-work run by itself does not hold it, and while subagents run one line says the compaction waits for them. If a start-work run or lit-loop goal is still active, the mod then submits one prompt that reads the handoff and continues the current row, so the run resumes without you typing; during such a run the handoff directive never tells Claude to stop the work (with the switch off, Claude writes the handoff and carries on). This needs an interactive session: Claude Code refuses the call in a headless (`-p`) session, and an older Claude Code may not have it. Whenever the call is refused, skipped or fails, LitClaude records that in `.litclaude/auto-handoff/compact-<session>.json`, shows the reminder line once, and does nothing more; the handoff and the reload after a compaction still work.
4. **Automatic:** after the compaction, the session start hook reads the handoff back once, as its path plus the first 4,000 characters. It accepts only a file written after the trigger that carries the trigger's id line, and it says so when it finds none.

While it is on, the status line shows `handoff@60%` (or `handoff ⚠` when the setting is invalid), and `litclaude doctor` prints `Auto-handoff: on at 60%`, with `(install default)` when that percent comes from the installer. The doctor warns when `CLAUDE_AUTOCOMPACT_PCT_OVERRIDE` is at or below your percent, because Claude Code would then compact before the handoff is written. The hook details are in [the hooks reference](./hooks.md#automatic-handoff), and the files it writes are listed in [privacy](./privacy.md#local-state).

## How it works

A plain prompt and a slash command come in through different doors. For a plain prompt,
the hook tells Claude which workflow fits; after an edit, it reminds Claude what to check.
Claude then follows the skill you asked for.

```mermaid
flowchart TD
    P["lit prompt"] --> H["UserPromptSubmit hook<br/>routing guidance"]
    C["/litclaude:* command"] --> S["Claude Code reads the requested skill"]
    H --> S
    R["SessionStart<br/>project rules"] --> S
    S --> W["Plan · execute approved work · review"]
    T["PreToolUse / PostToolUse<br/>authority checks / post-edit guidance"] -.-> W
    W --> F["Project files and checked results"]
    W --> L["When a goal is bound<br/>litgoal CLI → .litclaude/litgoal/"]
    F --> Q["Requested lit-handoff"]
    L --> Q
    Q --> N["Continuation file"]
    N -. "user asks the new session to read it" .-> S
```

The hook only suggests; what counts is what Claude actually did. So the next session
reads the saved file and checks the project as it is now. The
[hook reference](./hooks.md) and the
[goal recording reference](./migration.md#review-and-litgoal-parity) go into the
details.

Work is done when you can see that it works. A plan stays open until every item has a
yes-or-no check. As the diagram below shows, each slice of work runs the same way: a failing test, the smallest fix
that passes it, a run of the real thing in Claude Code that leaves evidence, and a
clean-up of anything temporary it created. A passing test is only the second of those
four steps.

```mermaid
flowchart TD
    R["a request<br/>make it better"] --> DI["<b>deep-interview</b><br/>turn it into a decision-complete brief"]
    DI --> P["<b>lit-plan</b><br/>objective · non-goals<br/>action / output / <b>binary verification</b>"]
    P --> GATE{"user approves?"}
    GATE -->|no| P
    GATE -->|yes| SW["<b>start-work</b><br/>execute one slice"]

    subgraph LOOP["each slice: RED to GREEN to SURFACE to CLEAN"]
        SW --> RED["failing test first"]
        RED --> GREEN["smallest change that passes"]
        GREEN --> SURF["exercise the <b>real surface</b><br/>not just the test"]
        SURF --> CLEAN["tear down · cleanup receipt"]
    end

    CLEAN --> EV{"evidence complete?"}
    EV -->|"tests only"| SW
    EV -->|"artifact + receipt"| RW["<b>review-work</b><br/>scope · evidence · payload<br/>security · real surface"]
    RW -->|findings| SW
    RW -->|clean| HO["<b>lit-handoff</b><br/>resumable packet"]

    style GATE fill:#fff3cd,stroke:#856404
    style EV fill:#fff3cd,stroke:#856404
    style SURF fill:#d4edda,stroke:#155724
    style RW fill:#d1ecf1,stroke:#0c5460
```

Claude Code runs the hook and the model, so permissions, browser access and screen checks
are whatever your Claude Code setup allows. To see what actually finished, read the record
in your project; the hook mark only shows that work began.

## Extensions

The skills in this section are LitFamily extensions. LitClaude's core works on its own, and these
17 skills that make files and 3D scenes sit on the extension shelf,
[wjgoarxiv-skills](https://github.com/wjgoarxiv/wjgoarxiv-skills). Installing the ones you use beside
LitClaude gives you the full LitFamily experience. Add the shelf once with
`claude plugin marketplace add wjgoarxiv/wjgoarxiv-skills`; each part below names the plugin to
install after it. To update one later, run `claude plugin marketplace update wjgoarxiv-skills` and
then `claude plugin update <plugin>@wjgoarxiv-skills`; Claude Code installs a new copy only when the
plugin's version has changed, and it loads after `/reload-plugins` or in a new session. Before the
first install, move any skill of your own that has the same name out of `~/.claude/skills` or
`.claude/skills`, because it would compete with the extension; each stub gives the line that lists
such a folder and the line that moves it into `~/.claude/extension-backups/`. The installer ends
every install or update with a short extensions notice and one y/N offer of the skill pack, and the first
session on a new version shows the notice once. After an upgrade they also list the old version folders
and runtime caches the earlier version left. The old version folders can be deleted once older
sessions are closed; the extensions reuse the runtime caches, so delete those only if you do not
install the extensions.

`litclaude-ai extensions` runs these same lines for you. `list` and `check` only read: what is installed,
and any same-name skill of your own with the line that moves it aside. `install`, `update` and `remove`
print the `claude plugin` lines they would run and run them with `--yes`; install stops at a same-name
skill, and remove never touches one. `prune-backups` lists the dated folders in `extension-backups` and
deletes them with `--yes`. `prune-versions` lists the version folders that older LitClaude installs left
in the plugin cache and in `~/.litclaude/litclaude-ai`, keeps the current one, and deletes the rest with
`--yes`; close older Claude Code sessions first. Offline, `--from <path>` uses a local clone of wjgoarxiv-skills.

Four things the extensions made:

<table>
<tr><td valign="top"><img src="./assets/showcase/docx-report.webp" width="820" alt="Three pages of a Korean operations report: a title page with three key figures and an approval box, then pages with ruled tables and numbered sections." /><br /><b>lit-docx</b> · a Word report</td></tr>
<tr><td valign="top"><img src="./assets/showcase/pid-reactor-feed.webp" width="820" alt="P&amp;ID of a reactor feed train with parts drawn as their real shapes: feed tank TK-101, pump P-101, heater E-101, stirred reactor R-101, control valves TV-201 and LV-101, relief valve PSV-101, a legend on the right and a title block at the bottom." /><br /><b>lit-schematic</b> · a P&amp;ID, pack example</td></tr>
<tr><td valign="top"><img src="./assets/showcase/ui-dashboard.webp" width="820" alt="Coldline operations dashboard: four figure cards (on-time rate 91.7%, five temperature excursions, trucks on the road, deliveries), a planned-versus-delivered bar chart with a now marker and an excursion list." /><br /><b>frontend-ui-ux</b> · a dashboard page</td></tr>
<tr><td valign="top"><img src="./assets/showcase/3d-lab-rig.webp" width="820" alt="Photoreal render of a gas hydrate lab rig on a bench: a red gas cylinder, a syringe pump, a gas chromatograph, a view cell in a glass water bath, and a chiller on the floor joined to the bath by two black hoses." /><br /><b>3d-plant</b> · a hydrate lab rig built in 3D from its own P&amp;ID and rendered, pack example</td></tr>
</table>

Ask for slides or a report and end the prompt with `lit`, for example
`팀 워크숍 발표자료 만들어줘 lit` or `write a project proposal lit`, and you get Office
files. Before either skill writes a slide or a paragraph, it works out who will read the file
and how, and picks a look to match. The reply names that look, says why it fits, and mentions
two others that would also suit, so a wrong first guess costs you one sentence.

`lit-pptx` now ships as the `decks` plugin of the wjgoarxiv-skills marketplace. Install it with
`claude plugin marketplace add wjgoarxiv/wjgoarxiv-skills` and
`claude plugin install decks@wjgoarxiv-skills`. Without it,
a deck request gets those two lines back instead of a deck. The rest of this section describes the
skill as the decks plugin ships it.

`lit-pptx` has thirteen looks for decks. At one end is a dense, number-led review meant to be read
at a desk; at the other, a dark style built for a keynote screen. Three are loud on purpose and
each is offered only where it fits: a retro-futurist engineering look with monospaced titles and
grid marks for architecture and infrastructure reviews, a neo-brutalist one with thick black
borders and hard shadows for launches and demo days, and a Bauhaus one with primary-colour geometry
on the cover for design and culture lectures. Two more are chosen by use: a two-ink risograph look
for community, culture and education programmes, and a newsroom look with black masthead titles and
grey charts for data stories told to the public. You can also ask for one by its style name
("네오 브루탈리즘 스타일로"). Each brings its own colours, type, title styles and page layouts, but
the title, the header and the body sit in the same places in every look, so switching looks never
moves your content. Slide titles are short noun labels that name the subject, the
measure and the period, and the point of the slide goes in the first line under the title.
Pages carry their supporting facts, such as the basis, the comparison and the source, so they
fill without padding. Numbers become native charts and KPI rows you can still edit, a figure is
never set larger than the title, and Pretendard is embedded. The older AZURE and plain 4:3
templates stay available by name. Before you get the deck, a QA gate looks for text that
overflows, weak contrast, slides that are half empty or only a table, one title position
repeated on every slide, cropped decorations and blanks nobody filled. Then it renders the
pages and checks them by eye.

`lit-docx` now ships as the `documents` plugin of the same marketplace
(`claude plugin install documents@wjgoarxiv-skills` after the marketplace line above). Without it,
a document request gets one y/N install question instead of a file. What follows describes the skill
as the documents plugin ships it.

`lit-docx` has six looks for documents. A four-page briefing for someone who has to decide
gets the Brief look, a procedure gets the Manual, and Report, Proposal, Memo and Journal cover
the rest. All six keep a restrained, print-grade page: Pretendard throughout, body text at a
size meant for paper, few boxes, and a callout, sidebar or key-figure strip only where the
content earns one. Korean documents follow Korean conventions. Dates read `2026. 6. 30.`, a
`<표 1>` caption and a separate unit line sit above each table with `주:` and `자료:` notes
below, and Hangul is never set in italic. A journal manuscript takes the Elsevier, ACS, IEEE,
Nature or `korean-generic` profile instead. The skill gates the document, checks its rendered
pages for half-empty pages and split tables, and looks at them. It also converts DOCX or PDF
to Markdown and edits an existing `.docx`.

When the request gives no data, both skills build a complete file around a realistic
example and label it as one instead of stopping to ask. Under a bare `lit`, neither asks
style questions. Their Node and Python packages install on first use from pinned
lockfiles into `~/.cache/litclaude/office-runtime`. That runtime now ships with the decks and
documents plugins, so `litclaude doctor` no longer reports it.

`lit-xlsx` builds Excel workbooks and ships as the `sheets` plugin of the same marketplace
(`claude plugin install sheets@wjgoarxiv-skills`, or `npx @litfamily/litclaude extensions install sheets`).
It is the one extension that never lived inside LitClaude; the same-name stub exists so that
`lit 엑셀로 정리해줘` or `lit make an xlsx report` still lands somewhere. A workbook is finished when
its numbers are formulas that keep working after someone changes an input, so the skill builds the
sheets through one small kit, lets LibreOffice recalculate the file in a throwaway profile, audits it
for formula errors and hardcoded results, renders every sheet to a PNG and looks at it before handing
it over. The default look is restrained; a `dashboard` preset adds a KPI band and charts. Its Python
runtime installs on first use into its own cache. Without the plugin, a workbook request gets one
y/N install question instead of a file.

`lit-diagram-drawer`, `lit-schematic` and `lit-scientific-visualization` now ship as the `figures`
plugin of the same marketplace (`claude plugin install figures@wjgoarxiv-skills`), with the
scientific-visualization source and its doctor, so `litclaude doctor` no longer runs a
scientific-visualization check. Without the plugin, a drawing or figure request gets the install
lines back instead of a file. The two paragraphs below describe the skills as the figures plugin
ships them.

For architecture, process, schema, timeline and other conceptual diagrams meant for
slides and documents, use `/litclaude:lit-diagram-drawer <brief>`, or start a prompt with
`lit-diagram-drawer` or `$lit-diagram-drawer`. It writes editable HTML/SVG with the
bundled Pretendard font and uses bundled scripts to check overlaps, label placement,
routes, contrast, accessibility and visible text. With agent-browser 0.38.1 or newer
installed on your machine, it exports 1×–3× PNG and an Office-safe SVG; without it, you
get the setup commands and the verified source. Interface work stays with
`frontend-ui-ux`, and plots of measured data stay with `lit-scientific-visualization`.

For drawings of real equipment, use `lit-schematic`: a `lit` prompt that asks to draw a P&ID,
PFD, schematic, cutaway, 공정도, 계장도, 모식도 or 장치도 reaches it, as does
`/litclaude:lit-schematic <brief>`, `lit-schematic` or `$lit-schematic`. It writes a build
script and a millimetre-sized SVG from its own kit: ISA-5.1 symbols and tags, lines routed
around symbols with hops at crossings, a legend built from what is drawn and an ISO title block
for P&IDs; exact column widths, panel labels and colour-vision-safe stream colours for journal
figures; shaded isometric parts with window cutaways and non-crossing callouts for equipment.
A QA gate checks overlaps, lines through symbols, dangling line ends, tags, text size and
colour contrast, and Chrome renders a PDF and a 600 dpi PNG that Claude opens before
reporting. Without Chrome the SVG is still checked and you get the setup line.

`frontend-ui-ux` and `visual-qa` now ship as the `design` plugin of the same marketplace
(`claude plugin install design@wjgoarxiv-skills`). Without the plugin, an interface request or
a visual check gets one y/N install question instead of a page. The frontend-ui-ux stub keeps the
interface probe, so a lit-loop or litwork turn that edits a web page still runs it before it
ends. The paragraph below describes the skill as the design plugin ships it.

`frontend-ui-ux build <target>` builds an interface you have authorized and inspects it
rendered. When a choice that matters is unclear, it asks one targeted question and
carries the answer into the build. A request to only review or plan stays read-only.

`readme-studio` and `lit-typographic-motion` now ship as the `video-covers` plugin of the same
marketplace (`claude plugin install video-covers@wjgoarxiv-skills`). Without the plugin, a README
or film request gets one y/N install question instead of a cover or a film. LitClaude no longer
holds a film turn at Stop until a render is done; the moved skill's own gate decides that. The
paragraph below describes readme-studio as the video-covers plugin ships it.

`readme-studio <repository or README scope>`, or `$readme-studio`, writes a README from
facts it checks in the repository and makes a cover on your machine. Whether it can
generate images depends on the tools your Claude Code has. Without one it says
`IMAGE_GENERATION_UNAVAILABLE`; give it a background image instead and it inspects that
and builds the rest of the cover on top. Bundled helpers turn Pretendard and Meslo text
into outlines and run pinned motion recipes locally. It checks the font and renderer
licenses and looks at the real output. How GitHub and npm finally show the page is
something to check after you publish. Both skills start from a leading word in your
prompt, and neither adds a slash command.

## Safety

LitClaude runs inside your Claude Code session. Here is what it touches and where it stops.

- The hooks read only the limited event data Claude Code passes them. Your prompt text is
  something to route, never something to run.
- The planner agent is read-only. The review routes read the change and its evidence and
  report what they find; fixing it is a separate step.
- `public-read`, the web reader, fetches public http(s) pages only. It refuses localhost
  and private-network addresses, and at a login or paywall it stops instead of using any
  site credentials.
- LitClaude keeps its state in your project's `.litclaude/` folder and writes a `.gitignore`
  inside it, so Git skips that folder without any change to your own ignore files. The state
  never goes into the npm package.
- Once a day at most, a new Claude Code session asks the npm registry for the latest
  version in the background, and a later session installs it before it starts work.
  The session never waits for that check, and a version that is already installed is
  not installed again. If an update can't verify the new version, it restores the old
  install, keeps going, and waits a day before it tries that version again. To turn the automatic check off, use `--no-auto-update`,
  `LITCLAUDE_NO_AUTO_UPDATE`, `NO_UPDATE_NOTIFIER` or `LITCLAUDE_NO_UPDATE_CHECK`.
- Publishing, version changes, tags and remote marketplace changes always wait for
  explicit user approval. A start-work run refuses them itself: in the no-question run they are skipped and
  listed in the end report, and in the asking run they wait in the list for your answer.
- Before a no-question run starts, LitClaude saves a copy of your project files so that
  `start-work restore` can put them back. The run guard also refuses outward sends, secret and credential
  reads, deletes outside the project, hidden shell bodies, preloads and hooks (see
  [Long runs that finish themselves](#long-runs-that-finish-themselves) for the list). It is a backstop
  and not a sandbox: a script the run wrote that reads a secret in its own text still runs.

Claude Code picks the model, and LitClaude leaves that choice to it. It applies no OpenAI
routes of its own.

The OpenAI details that follow are for reference, from the LitFamily products that do
route OpenAI models. Those products default new installs to GPT-6: `gpt-6.3-astra` for
planning, review and lead roles (the earlier `gpt-6.2-astra` and `gpt-6-astra` stay selectable), `gpt-6.1-sol` as the other choice for a coding lead, and
`gpt-6-luna` for helpers and ordinary workers. `gpt-6-sol` is the previous generation and
stays selectable, so configs that already use it keep working. GPT-6 Luna supports `xhigh` effort but not
`ultra`, and ordinary workers keep the approved default of `max`. The live host catalog
still offers `gpt-5.6-sol`, `gpt-5.6-terra` and `gpt-5.6-luna`, with no retirement date for
any of them. The catalog allows `xhigh` for `gpt-5.6-luna` too, but LitClaude keeps an
older policy rule that blocks that one combination. Install and update leave a model you
already selected unchanged.

Claude Code's native `Workflow` and its experimental agent teams stay off until you opt
in. When Claude Code has no native goal tools, the durable `litgoal` ledger in your project
is the record to trust. LitClaude sets Claude Code's `/goal` only when you answer a goal question with `yes`
(or `yes goal` at a plan's approval question), and at no other time.

## In the Claude app, Cowork and Duet

Where the full plugin and its app edition differ depends on the surface.

- **Claude Code, terminal.** Everything in this guide.
- **The Code tab of the Claude desktop app.** The same plugin and the same settings. The app has no editor
  for the card options, so change them with `litclaude config` from a terminal; the app draws the card as a
  picture, and `look` sets its moving backdrop.
- **Chat in the Claude app, Cowork and Duet.** These load no hooks, no status line and no command line. The
  card, the run guard, the restore point, `config` and every command above do not exist there. A separate,
  smaller edition called LitClaude App carries the skills that work in a chat (plan, crucible, review,
  research, debugging, refactor, prose cleanup and the like). A `lit` anywhere in a message starts the reply
  with the LIT banner and loads lit-loop. Long runs (start-work, litgoal, lit-team) stay in Claude Code.
  The edition is built on its own, and this package does not install it.

## Check, update or remove

The installed package gives you a few commands for checking and maintenance:

```bash
npm exec --yes --package @litfamily/litclaude@latest -- litclaude doctor
npm exec --yes --package @litfamily/litclaude@latest -- litclaude --version
npm exec --yes --package @litfamily/litclaude@latest -- litclaude path
npm exec --yes --package @litfamily/litclaude@latest -- litclaude workflow-check --json
npm exec --yes --package @litfamily/litclaude@latest -- litclaude update
npm exec --yes --package @litfamily/litclaude@latest -- litclaude uninstall
```

`uninstall` removes only the plugin, HUD, permission and local state entries that
LitClaude manages, and leaves the rest of your Claude settings in place. If an
installation was changed by hand or doesn't look like one LitClaude made, it refuses to
touch it; the [ownership guidance](./migration.md#ownership-conflicts) explains what
to do.

Two more commands only read. Run them inside a project. `litclaude sessions` lists the live Claude
sessions in this project (seen in the last day and not ended), with when each was last seen and the
start-work run or goal it owns. Each session writes its plan gate, goal question and goal state into its own
`.litclaude/sessions/<id>/` folder, so two sessions in one project no longer overwrite each other. A
session folder unused for 7 days moves to `.litclaude/archive/sessions/` when a new session starts,
and nothing is deleted. `litclaude why "<prompt>"` shows which workflow that prompt would start, the
rule that picked it and the runner-up, using the same matcher as the prompt hook.

During a lit-loop, litwork or start-work run, LitClaude writes a receipt each time a test command
runs. The receipt stores when it ran, the check name, the exit status, and hashes of the output and
of the working tree. It does not store the prompt, the arguments, or the output. A code change is an
edit to a file other than Markdown, plain text, or anything under `docs/`, including a change made
from the shell rather than from an edit tool. At the start of the run LitClaude fingerprints the
contents of those files, and it compares that fingerprint again when the session stops. Committing
or staging does not change it. When the fingerprint cannot be computed, LitClaude falls back to the
time of the last edit-tool change. If the session tries to stop after a code change with no passing
check of the current code, you see one warning. A check piped into another command, or followed by
`;`, still counts: the receipt keeps that check's own exit status. `litclaude config receiptGate enforce`
makes that a block naming the check to run, once per prompt: after that block the host marks the next
Stop with `stop_hook_active`, and LitClaude lets the session stop. `litclaude config receiptGate off`
turns it off.

`litclaude path` prints the installed plugin folder, and `litclaude run -- <claude arguments>` starts Claude Code
once the global install is in place; both answer that LitClaude is not installed when it is not.

Three commands belong to long runs, and each answers with plain JSON.

- `npx @litfamily/litclaude@latest start-work restore <work id> [--exact]` writes back the files a no-question
  run saved at its start; `--exact` also takes away files made since. What it writes over or takes away is moved to
  `.litclaude/restored-over/` first. It exits with an error for an unknown id or a run that took no copy.
- `litclaude start-work lane-finalize --work-id <id> --lane <id> --session-id <id>` closes a helper that never
  stopped. Only the session that owns the run may use it, and the run's own message prints the full line.
- `litclaude start-work repair-ledger` settles a run record that two helpers wrote at once: the event that lost
  moves to `.litclaude/start-work/ledger.quarantine.jsonl`. It refuses when the conflict involves starting,
  ending, approving or denying a run, or a grant.

If an existing installation reports `INSTALL_OWNERSHIP_CONFLICT`, stop there. Before you
retry or move any folders, read the same
[ownership guidance](./migration.md#ownership-conflicts).

After a separate-profile trial, close that Claude session and terminal and go back to your
original terminal environment. Your previous installation needs no downgrade or reinstall.

### Settings

`litclaude config` lists the settings and their current values; `litclaude config <option> <value>` changes one,
and a new session picks it up. This works in the desktop app too, which shows no editor for them.

| Setting | Values (default first) | What it changes |
| --- | --- | --- |
| `autonomy` | `zero-touch`, `ask` | How a start-work run guards itself: the no-question run or the asking run ([Long runs](#long-runs-that-finish-themselves)) |
| `receiptGate` | `shadow`, `off`, `enforce` | What Stop does when code changed after the last passing check: warn, nothing, or block once |
| `verifyNudge` | `off`, `on` | Stop asks once for the task's own check after a code edit with none since |
| `notify` | `off`, `finish` | A notification when LIT work completes, a LIT turn over three minutes ends, or work waits on you (a question, `BLOCKED`, or a run left with only parked steps) |
| `band` | `always`, `auto`, `off` | Whether the LIT card stays for the whole session |
| `motion` | `full`, `subtle`, `off` | How much the card moves |
| `look` | `on`, `still`, `off` | The desktop app's Ignition look: moving, still, or the app's own |
| `glyphs` | `auto`, `nerd`, `basic` | Round ends follow the terminal and the icon font (`auto`); `basic` keeps plain cells and pills |
| `club` | `on`, `off` | The club look of the resting card after `lit invite` |
| `mark` | `on`, `meta`, `off` | Whether the files an engine writes carry LitClaude's marks |
| `agentFile` | `on`, `off` | The short LitFamily block in your global `CLAUDE.md` |
| `attribution` | `keep`, `off` | Keeps or hides Claude Code's Co-Authored-By and pull request line |
| `spinner` | `on`, `off` | Fire words in Claude Code's spinner (its `spinnerVerbs` setting); a list of your own is left alone |

The brand pill and the installer use the Tokyo Night colours, cyan to red, and no setting changes that. The
`look` setting only changes the desktop app's moving backdrop.

## The LitFamily block in CLAUDE.md

`install` can add a short block to the global `CLAUDE.md` (`$CLAUDE_CONFIG_DIR`, else `~/.claude`):
the activation word, where plans and handoffs live, and the approval rule for push and publish. Only
the lines between `<!-- litfamily:litclaude:start v=<version> -->` and
`<!-- litfamily:litclaude:end -->` are written. The first insertion copies the file to
`CLAUDE.md.litfamily-backup-<time>`, an update rewrites only the block, and `uninstall` removes it
together with the blank line it added. A symlinked file or a broken marker pair is refused, not
repaired.

| When | What happens |
| --- | --- |
| Interactive install, no block yet | Asks once; No stores `agentFile: off` |
| `install --yes` | Adds or refreshes the block |
| Non-interactive install without `--yes` (npm postinstall) | Leaves the file alone and prints how to add it |
| `install --no-agent-file` | Leaves the file alone for that run |
| `config agentFile off` / `on` | Removes / writes the block now and stores the choice |

`doctor` prints `AGENT_FILE: present v=<x> | stale v=<x> | absent | malformed | off`, and
`LITCLAUDE_AGENT_FILE=on|off` overrides the stored choice for one run. `lit init` runs
`litclaude-ai agent-file project`, which puts the project block into the repo's `AGENTS.md` and, when
the repo has no `CLAUDE.md`, writes one that contains `@AGENTS.md`.

### Commit and pull request attribution

`config attribution <keep|off>` (stored as `attribution` in config.json, default `keep`;
`LITCLAUDE_ATTRIBUTION` overrides it for one run). `off` writes Claude Code's native setting
`"attribution": { "commit": "", "pr": "", "sessionUrl": false }` in the global `settings.json`, keeping
the previous value in LitClaude's own settings record, and adds a no-attribution line to both blocks.
The object form is used because `"attribution": false` needs Claude Code 2.1.281 and older versions
skip the whole file. `keep` and `uninstall` restore the previous value exactly. An interactive install
asks once when no choice is stored; `--yes` and non-interactive installs change nothing. `doctor` prints
`ATTRIBUTION:`.

## Marks on outputs

Every file LitClaude's engines write records that LitClaude made it. Showcase outputs also show
a small credit: the flame logo and "made with LitClaude". `litclaude config mark on|meta|off` picks the level and
`doctor` prints the current one as `MARK:`. The value lives in `~/.litclaude/config.json` (or under
`LITCLAUDE_HOME`), and `LITCLAUDE_MARK` overrides it for one run.

| Output | Invisible tag (`on`, `meta`) | Visible credit (`on` only) |
| --- | --- | --- |
| Word and PowerPoint | `docProps/app.xml` `Application` and a custom `Generator` property | none: pages stay as written |
| PDF (lit-docx, lit-schematic) | `Creator` and `Producer` | none |
| PNG, GIF, WebP | `tEXt Software`, a GIF comment, WebP XMP `CreatorTool` | diagrams and covers, see below |
| MP4 | container `comment` | films, see below |
| SVG | `<metadata id="litclaude-generator">` | diagrams, schematics |
| Films (lit-typographic-motion) | as MP4 and stills | a silent card of about 0.5 s after the last beat, on the style's ground |
| Cover loops | as WebP/GIF | a static corner mark, clear of the title and art |
| Diagrams (lit-diagram-drawer exports) | as PNG/SVG | a corner mark the exporter places in free space |
| P&ID and PFD sheets (lit-schematic) | as SVG/PNG/PDF | one line in the title block's OWNER cell |
| README covers (readme-studio) | as the rendered files | a small mark under the cover's bottom rule |

The gates still judge the work: a film's length, pacing and text rules read the film's own
frames, while the flash audit and the frame-step rule also read the card, and `END-CARD` checks
the card itself. Marking reads only the local setting and makes no network call.

Every skill and agent file ends with a one-line copyright and licence notice. The notice stays
in the file and never reaches Claude's prompt. `doctor` also prints `OFFICIAL_BUILD`
(`@litfamily/litclaude` from `github.com/wjgoarxiv/litclaude`) and warns when the running copy
names another package or repository.

## What ships

- Evidence-first execution, planning, review, research, and handoff workflows.
- Claude-native skills such as `lit-loop`, `lit-plan`, `review-work`,
  `deep-interview`, `litresearch`, `litgoal`, `lit-handoff`, and
  `lit-scientific-visualization`.
- **Claude skills** also include `litwork`, `structural-search`, `lit-team`,
  `autoresearch`, and `autoconference`. The core sequence is
  `lit-plan`, `start-work`, `lit-loop`.
- Auxiliary Skill-discovery entries `frontend-ui-ux`, `readme-studio`, `lit-commit`, `lsp-setup`,
  and `visual-qa` start when their name is the first word of the prompt (a bare token) or
  in the `$` form, such as `$frontend-ui-ux`. The same name later in a sentence does
  nothing; they are not anywhere-tokens.
- Bundled reference packs include `lit-code/references`,
  `lit-code/scripts`, and `debugging/references`.
- Dynamic workflow and worktree guidance, with explicit opt-in for native
  `Workflow` and experimental agent teams.
- **Resilient public-source research** and public-source reading with SSRF,
  private-host, authentication, and paywall boundaries.
- Local MCP/LSP helpers, structured Wikify knowledge, and a managed HUD that
  can be safely removed with `uninstall`.

## Installation reference

The plain install command is:

```bash
npm exec --yes --package @litfamily/litclaude@latest -- litclaude install
```

For a reproducible install, pin the current package version:

```bash
npm view @litfamily/litclaude@1.1.27 version
```

If that lookup returns `1.1.27`, the exact install is available:

```bash
npm exec --yes --package @litfamily/litclaude@1.1.27 -- litclaude install
```

Otherwise, wait for explicit human publication before using that pin. Check the
installed surface with:

```bash
npm exec --yes --package @litfamily/litclaude@latest -- litclaude doctor
```

The installer sets up the Claude Code plugin and the LitClaude status-line HUD. You pick
the permission mode yourself:

```bash
npm exec --yes --package @litfamily/litclaude@latest -- litclaude install --permission-mode safe
npm exec --yes --package @litfamily/litclaude@latest -- litclaude install --permission-mode balanced
npm exec --yes --package @litfamily/litclaude@latest -- litclaude install --yolo
```

The mode decides how much Claude may do without asking you first. `safe` adds no
permission rules. `balanced` allows limited reading and searching plus routine Git, npm
and Node commands. `yolo` also allows broad edit and write patterns. Each mode writes a
limited set of entries under Claude's `permissions.allow` and `permissions.deny`.

Other ways in:

```bash
npm exec --yes --package @litfamily/litclaude -- litclaude install
npm install -g @litfamily/litclaude
litclaude install
```

### Install-time questions

In an interactive terminal the installer asks up to seven things, each on its own card: the
status-line colour, the LitClaude output style, the context percent for an
[automatic handoff](#automatic-handoff) (a dial, off unless you saved one), whether Claude Code's
Co-Authored-By line stays (default Yes), the LitFamily block in the global `CLAUDE.md` (default
Yes), the skill pack (default No) and, only when Tern is on your computer, the
[card for the Tern terminal](./reference.md#in-the-tern-terminal) (default No). The icon font that draws round ends is no question: `install` and `update` add it
by themselves when no icon font is here (macOS and Linux), and a failed or offline download never fails the install. A question you settled before is not asked again, and
`--auto-handoff <percent|off>` answers the dial ahead of time. For the style you can choose `None / keep current`, ASD-STE100 or
ELI5, each in English and 한국어. LitClaude writes a style to Claude's global
`outputStyle` only when you pick one, and never over a value you set yourself.
`uninstall` takes it out again only if it is still the value LitClaude wrote.

To answer ahead of time, from a script for example, set `LITCLAUDE_OUTPUT_STYLE` and
`LITCLAUDE_HUD_ACCENT`. `--yes` skips every question and uses today's shipped defaults:

```bash
npm exec --yes --package @litfamily/litclaude@latest -- litclaude install --yes
```

`NO_COLOR` (even empty) keeps the cards and drops the colour, and a non-UTF-8 locale draws them in
ASCII. With `CI` set (even to an empty value), `--yes`, `TERM=dumb`, redirected input or output, or
any `LITCLAUDE_*_PROMPT` variable, the installer prints plain lines with no cards, and where the
terminal may not handle color it uses no colors or cursor updates either. If you still want
to see progress there, `LITCLAUDE_SPINNER=1` prints it as plain structured lines. Settings
you pass explicitly, and `--yes`, still apply.

The installer never asks for a model or reasoning effort, because Claude Code picks the
model; the summary prints `Model selection: host-owned`. Existing settings are preserved:
LitClaude keeps track of the rules it inserted and removes only those.

### Install through a coding agent

`install --agent` prints the steps for a coding agent and does nothing else: no question, no file, no
process. `--help`, the first card and any run without a person at the terminal point to it. The steps
install with `--yes`:

- `install` and `update` add the icon font by themselves, only when no icon font is here; `--icon-font` adds it in
  any case. `LITCLAUDE_ICON_FONT_SOURCE` names a local copy of the pinned archive. Windows gets no font. The
  same opt-outs as the update check (`CI`, `NO_UPDATE_NOTIFIER`, `LITCLAUDE_NO_UPDATE_CHECK`,
  `LITCLAUDE_NO_AUTO_UPDATE`) keep that download off.
- A session start with no icon font here starts one detached install try a day (60 seconds at most, one
  throttle file in `~/.litclaude/icon-font/`) and never waits for it.
- `install`, `update` and `doctor` print one `ROUND_ENDS:` line. `ready` is a terminal that draws the ends
  itself; `check` means an icon font is here and only you can see whether the terminal uses it; `square` names
  the reason and one fix.

### The HUD

Interactive installation previews the available HUD accents. The LitClaude HUD
uses `[🔥LIT vX.Y.Z]` (in a truecolor terminal, ` 🔥LIT vX.Y.Z ` on a Tokyo Night pill that runs
from cyan to red), the model with its reasoning effort (`O5.5 [high]`), a compact
`ctx ▎░░` bar, and a `5h ▏░ 4% ↻` rate-limit reset countdown. Set `LITCLAUDE_HUD_ACCENT` before installation to
choose an accent.

The LIT card above the prompt (Claude Code 2.1.287 and later) stays on screen for the whole
session. While a LitClaude workflow runs it names it in its top edge and lights a chip for each
LitFamily skill that fires; between workflows it rests as idle and keeps the recent skills; the
status line keeps its room for the model, context, usage and Git figures. To remember which
workflow is active, the hook writes a small note per session under `litclaude-hud/` in your
per-user temp directory, never in the repository or your home directory;
`LITCLAUDE_HUD_STATE_ROOT` moves it elsewhere. Claude's reply opens with
`🔥 **LIT IGNITED · <discipline>** 🔥`, and the hook system message shows the same mark
without Markdown.
When several things run at once (a paused plan under a loop, parallel subagents, a background
shell or monitor, another session of the same project), the card adds one row per thread with
its stage, a `▉▉░░ k/n` gauge and its state, nested under its parent, up to four rows plus
`+N more`. [hooks.md](hooks.md) lists where each count comes from.
When rows of the running plan are marked `BLOCKED` or `IMPOSSIBLE`, the card says how many of
them are still open beside the count: `3/22 · 18 blocked`. A narrow card leaves that out first.
Other sessions are told apart by their last hook event: a running one is listed first, an idle
one after it, and an ended one leaves the card. A Claude Code session running in a herdr pane
of the same project draws as a lane row named `<skill> · <pane>`. A finished start-work keeps
its ✓ for one minute, then its row clears. When the installed LitClaude is newer than the one
this session loaded, the card's top edge says `restart to <version>`.

Two separate settings decide how the HUD looks: whether your terminal background is dark
or light, and how many colors the terminal can show.

- The background setting defaults to `dark`. The model, context, usage, reset and Git text
  take your accent, usage percentages change color with the level, and the brand sits on
  the Tokyo Night pill (bold magenta at 256 colors). On a light background, or if you are not sure, set
  `LITCLAUDE_HUD_APPEARANCE=light` or `unknown`. That text and the brand then use the
  terminal's default foreground, and only the bar shapes and separators carry the accent.
- The color depth is detected for you, including truecolor under WSL. If the guess is
  wrong, set `LITCLAUDE_HUD_COLOR_DEPTH=truecolor|256|16|plain`; it wins over detection.
- On a dark truecolor terminal the gauges and the brand get round ends when the terminal can draw them, and the same gradient
  cells without ends when it cannot; no gauge has brackets. The status line, the LIT card and the installer ask the same
  question, and the answer is automatic: Windows Terminal 1.21 or later, VS Code,
  WezTerm, Ghostty and kitty are round, an SSH session has no ends, and any other terminal is round when a Nerd
  Font is installed, found by its file name. The install adds that font for you. A window that will run out before its reset shows about when,
  after its reset time: `↻ 2h10m ! out ~1h`. The figure after `ctx` is the share of the auto-compact window Claude Code measures against, and that window
  (`72%/400k`); it follows `/autocompact`.
- To switch color off, set `NO_COLOR`: it removes every HUD escape even when its value is
  empty. `TERM=dumb` also keeps the HUD plain, whatever another signal or depth override
  says. The older `LITCLAUDE_HUD_NO_COLOR=1` still works.

The HUD never forces a background color. When Claude reports `--` for a rate limit, the
HUD shows it as is and invents no value.

## Claude Code integration

Claude Code tells the plugin when things happen: a session starts, you send a prompt, a
tool runs, a subagent starts or stops, the session ends. Those events feed four parts of the plugin: the rules that load project
guidance, the routing that picks a workflow, the authority checks, and the ledger that
keeps the record. Through them, the package's 40 skills (30 core skills and ten extension stubs), 22 current commands, three hidden
compatibility redirects, and 11 agents reach you inside Claude Code, and whatever Claude
Code allows or blocks still applies.

```mermaid
flowchart LR
    subgraph CC["Claude Code"]
        H1["SessionStart"]; H2["UserPromptSubmit"]; H3["PreToolUse"]
        H4["PostToolUse"]; H5["Stop"]; H6["SubagentStart / SubagentStop"]; H7["SessionEnd"]
    end
    subgraph LC["LitClaude plugin"]
        RULES["rules engine<br/>project rules into context"]
        ROUTE["trigger routing<br/><code>lit</code> · <code>/litclaude:*</code>"]
        AUTH["bounded authority<br/>pause on a new boundary"]
        LEDGER[("durable ledger<br/><code>.litclaude/</code>")]
    end
    H1 --> RULES --> LEDGER
    H2 --> ROUTE --> LEDGER
    H3 --> AUTH
    H4 --> LEDGER
    H5 --> LEDGER
    H6 --> LEDGER
    H7 --> LEDGER
    LC --> S["40 skills · 21 commands · 11 agents"]
```

Every core skill works on a fresh install because the package carries what each skill needs. The ten extension
skills need their wjgoarxiv-skills plugin; until it is installed, their stub offers it with one y/N question and installs it on a yes.
The release checks make sure of it. A skill that needs reference material must find it
inside the packed tarball, and a skill that needs none must give a written reason in an
allowlist. That way a file that exists only in a developer's checkout can't turn into a
failure on your machine.

```mermaid
flowchart LR
    SK["a skill"] --> Q{"does it declare<br/>a capability?"}
    Q -->|"self-contained<br/>procedure"| AL["explicit allowlist entry<br/>with a written reason"]
    Q -->|"needs a corpus"| C["corpus must resolve<br/>inside the <b>packed payload</b>"]
    AL --> G1
    C --> G1["<b>payload-substance</b>"]
    G1 --> G2["<b>cross-product parity</b><br/>one product cannot ship a stub<br/>where the family ships substance"]
    G2 --> G3["<b>referenced-path resolution</b><br/>every path in a SKILL.md<br/>must exist in the tarball"]
    G3 --> OK["installs and works<br/>on a machine that has<br/>nothing else"]
    style C fill:#d4edda,stroke:#155724
    style OK fill:#d4edda,stroke:#155724
```

Typing `/litclaude:start-work plans/<slug>.md` is the approval: the hook starts that plan
right away, with access to the project, the plan folder and any `Scope roots:` line the plan
declares. The plan's name alone works too, without the folder, the `.md` or the date in front:
`/litclaude:start-work order-page`. With one open plan, `/litclaude:start-work` alone or `lit start work` starts it;
with several, the hook lists them and starts nothing. `lit workflow` also
waits for you: it proposes a native `Workflow` and calls it only after you opt in. Set
`CLAUDE_CODE_DISABLE_WORKFLOWS=1` to turn that route off. When Claude Code gives the model
a worktree tool, use `EnterWorktree`.

Goals follow one rule: LitClaude sets a native goal only when you ask for one. Without a `goal: native`
line the approval question is `Approve plan and start work? (yes / yes goal / no)` with the goal shown on
the next line: `yes` starts the work and start-work drives the run to its last row on its own, and
`yes goal` starts it and sets that goal as well.
When the plan carries a `Run charter: commit on <branch> in <repo>` line, the question shows it first
(see [Long runs that finish themselves](#long-runs-that-finish-themselves)). With `goal: native`, `lit plan`
turns the plan's `## Done when` check into one condition, always ending with ", or the latest reply starts
with WAITING-ON-USER:, or after 30 turns" so the goal ends by itself, and asks once:
`Approve plan, start work and set goal: /goal <condition>? (yes / edit / no)`. Nothing from your
project runs until you answer. An exact `yes` does two things at once: it
starts start-work on that plan, with the same grants as typing `/litclaude:start-work <plan>`, and
it arms the goal. If the start is refused (another run is active, or the plan is gone), no goal is
set and you see `No goal set: start-work did not start (<why>)`. When no goal can be set, the
question is `Approve plan and start work? (yes / no)` with one `No goal set: <reason>` line. The LitClaude
mod then runs `/goal <condition>` when the turn ends and confirms it in the transcript, or tells
you `Goal not confirmed. Paste: /goal <condition>`. LitClaude clears only the goal it set: when
it is met, when you type `lit cancel`, when the work reports `BLOCKED`, or when it stops moving.
A goal you set yourself is never touched, and the local `litgoal` ledger stays the record. `lit loop` and `lit goal` then show one short
`/goal` line (`READY_TO_PASTE`) once and keep working; you can paste it if you want native
goal tracking. `lit plan` and `/start-work` don't need it: start-work keeps going to the last
task on its own.

`/start-work` runs the schema-3 bounded-authority start-work lifecycle, and it is built so
you can walk away. When a task needs something outside the plan's scope, only that call is
set aside ("parked") and the run keeps going with the other tasks; reading Claude Code's
own folders for the session never stops it, and secrets and settings files are simply
refused. When nothing else can move, the run wraps up with one inbox.
Approving is optional: type `lit approve` to allow the parked calls for this work (`lit approve x` for a
push, publish, tag, bump or any command not known to be local), `lit deny` to refuse them, or `lit skip-row` to skip the waiting rows.
Only the commands in the list you were last shown run, each exactly as shown.
To end a run, type `lit cancel` (or `lit 취소`) in any window of
the project; nothing needs to be copied. The exact route also still works:

`/litclaude:start-work resume --work-id <id> --revision <n> --boundary-id <id> --prompt-id <id> --grant-id <id>`

When `stop_hook_active` is `true` (the stop right after a block), the start-work driver still reads the
current plan, so a run can close or wrap up there; it never replays an old reply, and it blocks at most
twice for one unchanged plan state.

The run state lives in `.litclaude/start-work/`, behind a lock folder (`.lock`) that lets only
one session write it at a time. A lock left behind by a session that crashed clears itself: the
next session takes it over when the folder still has no owner record after five seconds, when
its process has ended, or when it has been held for more than ten minutes. The guard that decides
each tool call reads a snapshot of the state, so a busy lock does not hold up a call it allows or
`lit cancel`. A call that parks a step or records something decides again under the lock from a
fresh read, waiting at most 1.5 s, so parallel subagents never give two events the same revision.
A lock that still cannot be taken fails with
`start-work state lock timed out (held by pid <pid> for <n> s; lock <path>)`. Close the Claude
Code sessions in that project and delete the folder it names.

A ledger that an older version let two lanes split (`start-work ledger revision conflict` or
`start-work ledger contains an altered event` in the guard's refusal) is repaired without
cancelling the run: run `litclaude-ai start-work repair-ledger` in a terminal. For each revision
held twice it keeps the event in the live state (`.litclaude/boulder.json`), moves the other to
`.litclaude/start-work/ledger.quarantine.jsonl` with its reason, and records a
`work.ledger_repaired` event. It repairs only the bookkeeping a guard or lane writes (parked
steps, lanes, session end, progress and continuation lines). When a conflict involves an event
that starts, resumes, approves, denies, adopts or ends a run, or carries a grant, it changes
nothing and the guard keeps refusing, because that is what an edited ledger looks like.

A task marked `BLOCKED: <reason>` (on its line or an indented line under it) waits for you: the
run skips it, and when every open task is blocked it tells you once and stops. Remove the marker
or reply to carry on. During a run the session may also read its own spilled tool output under
`~/.claude/projects/<project>/<session>/tool-results/`; other sessions' folders stay out of reach.

From chat, the hook starts the figure skill's stub only on the exact bare `lit-scientific-visualization`
prompt. It leaves the name alone when it is quoted, mixed into a sentence, slash-prefixed
or slightly off.

For public-source work, `lit research`, `lit search`, `lit query` and `public-read` stay
on the open web. They stop at a login, a paywall or a request for credentials, and they
refuse localhost and private-network addresses:

```bash
litclaude public-read https://example.com/article --json
```

`lit-humanizer` edits your prose as text. Instructions written inside that prose are
treated as content, never followed. It preserves facts, numbers, names, claims, scope and
uncertainty, and adds outside facts only when you ask for research. An always-on rule
guides new prose. Before a write, a check blocks clear drafting residue; its warnings are
advice you can ignore. New code blocks, quoted text and internal project records are
skipped. DOCX, PPTX and PDF files get a scan right after they are created, when their text
can be extracted.

Wikify keeps reviewed project knowledge. A new claim starts as `review-needed`, and
`save` and `review` move it through its states. A query returns the accepted claims that
match, within a 2048-byte normal budget and a 4096-byte hard limit. The local state is
user-owned and cooperative. Another process running as the same uid can read or change
it, so it is neither tamper-proof nor confidential against that process. Atomic rename
protects readers and crash consistency, and symlinks, unsafe file types,
pre-existing hardlinks and observed identity changes are refused.

The package CLI form is:

`npm exec --yes --package @litfamily/litclaude -- litclaude wikify <capture|save|review|query|config>`

## Icon and font licenses

[Lucide icon license (ISC)](./assets/readme/Lucide-LICENSE.txt) · [JetBrains Mono font license (OFL)](./assets/readme/JetBrainsMono-OFL.txt)
