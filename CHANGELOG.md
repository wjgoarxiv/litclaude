# Changelog

## 1.1.29 - 2027-01-02

- In Tern, the time a plan may still take no longer counts its blocked rows.

## 1.1.28 - 2027-01-01

- `/litclaude:start-work order-page` now finds the plan by its name alone, such as `plans/order-page.md` or `plans/2027-01-01-order-page.md`. Before, it wanted the whole path. When no open plan has that name, or two have it, nothing starts and the reply lists the plans.

## 1.1.27 - 2027-01-01

- A skill you call by name now lights the LIT card and shows the LIT picture: `/litclaude:lit-team fix it`, `/lit-team fix it`, or the name in a sentence that ends with `lit`, such as `fix it with /lit-team lit`. Before, the picture never came for such a call, and a name in mid-sentence left the card at `ready`. Claude Code still loads the skill itself, and LitClaude starts no second workflow for it. A name in quotes or in code lights nothing.
- The card and the picture always name the workflow that runs. A few names, such as `/rules` or `/lsp`, call no skill in mid-sentence: `fix the /rules endpoint lit` runs `lit-loop`, and the card says so.
- A prompt that begins with `lit` and a word now keeps its own workflow when a skill's name comes later: `lit plan how /lit-team should split this` makes a plan, and `lit fix the /refactor endpoint` runs `lit-loop`. Before, such a name stopped the workflow.
- In the Tern terminal the LIT card now goes to work as soon as Claude loads a LIT skill by itself, and names it until the turn ends. Before, the skill's badge went out at the next tool and the card kept saying `ready`.
- The card now also knows the skills of the LitClaude edition for the Claude app (`/litclaude-app:lit-plan`) and the 3D skills (`/3dscenes:3d-director`).
- The line in the end report that puts your project back now works after an install with `npx`: it begins with `npx @litfamily/litclaude@latest`. Before, it named a command that such an install does not put on your computer.
- The list of Claude chats below Tern's side tabs now says what a chat asks, in the words of its last answer, and how long it has waited. When a start-work step needs your `lit approve`, that stands there first. A chat that finished or failed says since when.
- The marks for finished and failed chats in that list now stay when the LitClaude plugin in Tern starts anew. They go when you look at the chat, when it works again, when it closes, or after a day.
- Tern's command palette has a new command, `Next Claude chat that needs me`: it goes to the next chat that waits, failed or finished, round and round. It has no key of its own.
- A chat in that list has a warning with the percent when its context is 80% full or more.
- In the Tern terminal the LIT card now says a fire word (`IGNITING`, `KINDLING`, …) while Claude works and no tool runs, one for each request. Before, it said `thinking`. The words follow the ones in Claude Code's spinner: with a `spinnerVerbs` list of your own, or after `litclaude-ai config spinner off`, the card says `thinking` as before.
- When Tern cannot draw that list, it is tried once more after a minute. Before, one failure took it away until the window was opened again.
- When a running plan has rows marked `BLOCKED` or `IMPOSSIBLE`, the LIT card now says how many beside its count: `3/22 · 18 blocked`. Before, a run that had tried every row could look as if it had hardly begun. The list below Tern's side tabs says it too. A narrow card leaves it out, a wide card in Tern leaves out the sunset for it, and a plan without such rows looks as before.
- The card's `plan` stage gets its check when lit-plan's own script writes the plan file. Before, the hook broke off there and the stage stayed open.

## 1.1.26 - 2026-12-31

- In WSL the LIT card now also goes into Tern for Windows. When Tern is installed inside WSL as well, `claude` in a WSL tab opens Tern's chat, but the window loads only the plugins of Windows, so the card never showed. `tern install` in WSL now puts it into both, and an update brings it to those who already have the card. Open a new WSL tab to see it. `tern status`, `tern remove` and `uninstall` cover both places.
- In the Tern terminal the status line now always stands below the input. In a chat with background jobs or helpers it had moved above it.
- That line takes one row whenever the chat has room for it. A row that is longer than the input grows to both sides, with the input in its middle; before, it took two rows even in a wide window.
- Outside WSL nothing changes: the installer looks for no second Tern and says nothing about it, and the card and status line of a terminal stay as they are.

## 1.1.25 - 2026-12-31

- In the Tern terminal a list below the side tabs now shows every Claude chat of the window and the helpers each one sent out: what each helper does, with which tool and for how long. The chat that waits for you stands first, and a click goes to it. A click on the head folds the list. It shows while Tern has its tabs at the side.
- The LIT card in Tern now also tells whose turn it is. While Claude works it says how long that kind of work usually takes on your computer, or about how long the rest of the plan will take, once it has seen it five times. After the turn it names what still runs in the background, or says `nothing runs · nothing for you`.
- On Windows, an update that runs by itself now brings the LIT card in the Tern terminal up to date too. Before, it left the old card there without a word, and an old card is narrower than the chat's input at a larger font size.
- In the Tern terminal's Console chat style, the LIT card, the LIT picture and the status line now begin exactly where the input begins. Before, they stood 11 px too far left at the normal font size, and more at a larger one.
- The LIT card and the status line in Tern now look like the ones in a terminal, and use the font you chose for your terminal: the same rows, badges, gauges, sun and sea, the tool at work with its clock at the right end, and the 5-hour and weekly limits in the card's lower edge. The list below the side tabs uses your font too.

## 1.1.24 - 2026-12-30

- In the Tern terminal the LIT card and the status line are now as wide as the chat's input and grow with your font size. Before, they kept one size, so at a larger font they looked small and narrow beside the input. They follow all three chat styles and the chat width you chose in Tern.
- In a narrow Tern pane the status line goes on in one more row, so `handoff@40%` and the branch are no longer cut off, and the light on the card's lower edge no longer runs over the words.

## 1.1.23 - 2026-12-30

- The LIT card no longer falls back to `READY` when a background task ends. Claude Code reports that end as a prompt of its own, and LitClaude took it for a new request without `lit`. The card now goes on with the run it was showing, in a terminal and in Tern, also after a `cd` into another folder.
- The installer now finds the Tern terminal on Linux and Windows too, and in `~/Applications` on a Mac, also when `tern` is not on your PATH, and asks once whether to add the LIT card there. Without Tern, `litclaude-ai --help` no longer lists the `tern` commands; they still work when you type them.

## 1.1.22 - 2026-12-30

- The LIT card and the status line now show in the Tern terminal too. Tern opens `claude` in a chat of its own, where neither could show. The card stands inside the chat, above its input, with the stages, the plan's count and next task, the running tool, helpers, skills, context, Git branch and model, and turns amber when Claude waits for you; while Claude works it moves as in a terminal, with its badges, its comet, its stars and its sea. The status line stands below the input: version, model, context, `handoff@40%`, the 5-hour and weekly limits as the chat shows them, each with the time until it starts again, the branch and your last request. Both move with the input, every chat has its own, and in a low window each keeps one row. A status line too long for one row goes on in the next one. A new chat opens with the big LIT picture above the card, and a `lit` prompt brings it back for a moment. `litclaude-ai tern install` adds them after a y/N, `litclaude-ai tern remove` takes them out, and an install or update asks once when Tern is on your computer. On a phone connected to this computer they show too, with nothing to install there.
- In a Tern chat, `lit` no longer prints a block of broken `▀` characters. The chat shows no colour, so one plain line stands there now. Terminals look as before.
- The automatic handoff now works in a Tern chat too. Before, it was never asked for there, so a long chat could be compacted with no handoff. Nothing compacts by itself in such a chat, so Claude asks you to type `/compact`.

## 1.1.21 - 2026-12-29

- The automatic handoff now stays with the project you started the session in, also after a `cd` into another repository or a worktree. Before, its notes went to whatever folder the shell was in: the same handoff could be asked for twice, the file was not found again after a compaction, and the request could lead Claude to write into another project's `HANDOFF.md`. While the shell is elsewhere, the request now names your project as the place for the file, `lit-handoff auto` changes your project's switch, and the automatic compaction finds the file too. Thanks to the two people who reported and narrowed this down (issue 9).

## 1.1.20 - 2026-12-28

- `lit now` now sees a question the assistant closed with when it is set in bold or italics (`**Shall I push it?**`). Before, that session did not count as waiting for you.

## 1.1.19 - 2026-12-28

- `lit now` in a fresh session no longer names a question from days ago as the one thing to do. After a day without an answer the question moves to the "next waiting" line with its age, and its session no longer counts as another one at work. The card also shows the question itself when it stands at the end of a long answer; before, it often said only "answer its question".

## 1.1.18 - 2026-12-27

- When the check that ends a run, or a step you approved with `lit approve` or `lit approve x`, runs into its time limit, everything it started now ends with it. Before, only the first program was stopped: a script could go on working, and still write files or push, after the answer had said "timed out".
- Searching the task wiki no longer fails now and then with "knowledge ledger read failed" when another session saves a note at that same moment. It waits its turn and reads again.

## 1.1.17 - 2026-12-27

- On Windows, a run without questions now also reads a script it wrote when `PATH` leads to it, when it carries a known program's name (`own/npm test`), and when its path is written the way Git Bash does (`/c/work/ship`). Before, a push or publish inside such a script went through there. It also refuses there to delete a folder the restore point leaves out through `rm -rf folder/*`.
- In a project whose folder name holds a space, a run without questions no longer refuses harmless commands such as `own/make all` as "outside the project".
- A run without questions no longer stumbles over a script or program called `constructor`, `toString` or another name that every JavaScript object has. The guard stopped with an error on `own/constructor -x`.
- A run without questions now also reads a script the run wrote when a `cd` before it does not last, such as `(cd src); own/ship`, and when the same command gives it a new path with `ln`, or by copying or moving its folder. Before, a push or publish inside it could pass.
- On Windows, the check that ends a run now works when it is `npm test` or another npm, pnpm or yarn script. Before, it could not start there, so a finished run stayed open.
- On Windows, a step you approved with `lit approve` or `lit approve x` now runs in the `sh` that comes with Git for Windows, as the guard read it. Before, `cmd.exe` ran it and could read it differently: in `echo 'a & b'` it also started `b`. Without Git for Windows the step stays on the list, and the answer says why.
- On Windows with some Node versions (seen on 22.15), `start-work` runs, and so do a second `lit plan` for the same plan and the task wiki. Before, they stopped with "plan file changed during bounded read" or a similar message, because that Node describes one file in two ways.

## 1.1.16 - 2026-12-26

- `lit now` and `lit adhd` are now one and the same: where things stand and what you do now. So are `lit 지금`, `lit 현황`, `lit 어디까지` and `lit rewind`. A session with work answers about itself, a new session shows the card of your recent sessions, and `lit now detail` (or `lit now 자세히`) opens the full board from anywhere. With other words after it, `lit adhd fix the login bug` is an ordinary task.
- `lit recap` is gone, with its map of finished plans. Type `lit now` instead of `lit recap`. The next `update` removes the old `/litclaude:lit-recap` command.
- Plans and reviews look harder at lost data. A plan step that adds a way to write, replace or delete says which of your files it could destroy, the program's own data file included, and its check tries that case. A backup nobody asked for is offered, not planned. A review keeps lost data and security problems at full weight also when they were already known, until the code prevents them or you say to leave them.
- A security audit with `autoresearch` no longer counts a risk as handled because Claude accepted it. Only you can accept one.
- When the computer's clock is set back during a run, the guard no longer takes a script the run has just written for an old one: from then on it reads every script the run starts. Before, a `git push` inside such a script could pass.
- The restore point a run takes at its start stays when older ones carry a later time, from a clock that ran ahead and was put right. Before, with five such older ones, the new one was deleted at once and the run still said it had one.
- A run without questions no longer refuses a command only because one of its steps lists or reads something outside the project (`npm test; ls ..`). It still refuses when another step could use the names from that list, and secret files stay closed.
- A run without questions refuses to read outside the project after a command points `PATH` at a folder the run can fill (`PATH=$PWD/bin:$PATH ls ~/notes`), since `ls` may then be the run's own program. Folders of the system, of tool installers and `node_modules/.bin` stay fine.
- In a run without questions, a script the run wrote is read before it runs when `PATH` or `hash` leads to it by name (`PATH=$PWD/bin:$PATH ship`), as it is when called by its path. A push or publish inside it stops the command. The same goes for one inside `$(…)`.
- A script the run wrote is also read when it carries the name of a known program and is called by its path (`bin/npm test`, `bin/git status`). It used to be taken for the real program.
- A run without questions no longer stops `export PATH="/opt/homebrew/bin:$PATH"; npm test`. Setting PATH to program folders writes to none of them.
- An inline script (`python3 -c`, or a script typed after `<<`) can no longer write outside the project through a path kept in a variable, such as `p='/other/a.md'; open(p, 'w')`.
- `node $PWD/x.mjs` is read like `node ./x.mjs`: it runs when the script is harmless and stops when the script pushes or publishes.

## 1.1.15 - 2026-12-25

- `lit now` (or `lit 지금`, `lit 현황`) says where this session stands: the stages, what is happening, and what you have to do, which may be nothing. In a new session it shows the `lit adhd` card of your recent sessions instead. `lit adhd` and `lit recap` work as before. A plain question such as "What should I do now?" or "현재 상황은?" gets the same answer without `lit`, when it is the whole prompt. It only reads: a running job goes on, and a question waiting for your answer stays open.
- An answer style picked at install now takes effect. LitClaude wrote its name without the `litclaude:` prefix, and Claude Code did not find it. The next `update` corrects the name it wrote, `uninstall` removes either form, and a style you set yourself is left alone.

## 1.1.14 - 2026-12-25

- A run without questions is stopped less often by mistake. Writing or editing text that mentions `git push` is no push, a name set to a plain value is read as that value, and a Node or Python script the run wrote is judged by the programs it starts. What was refused for a reason stays refused, and several ways around the guard that used to work are now refused too.
- A project over 500 MB or 50,000 files now gets a restore point: it leaves out the largest folders. The run names them at the start and in the report, because changes in there cannot be undone, and it refuses to delete them whole.
- `start-work restore` deletes nothing. What it replaces or removes is moved to `.litclaude/restored-over/` and named. It writes only the files that differ, byte for byte, and `--exact` leaves files older than the restore point alone. Before, `--exact` could remove saved files in folders with Korean names on a Mac.
- In an asking run, a shown list of only `git push` and `git tag` steps still counts after 30 minutes when nothing they send has changed. A step whose file changed after it parked is shown once more and then runs. A held step and a plain `git fetch` or `npm view` no longer keep a finished run open.
- In an asking run, one file you name by its full path in your prompt may be read without a question. A secret file or a folder is never opened this way.

## 1.1.13 - 2026-12-23

- The skill pack now carries seven 3D scenes skills (`3d-director`, `3d-build`, `3d-lookdev`, `3d-assets`, `3d-web`, `3d-review`, `3d-plant`), 17 skills in all. The question at the end of `install` names them and still defaults to No. Someone who has the ten and never said no is asked only about the seven. Rendering 3D needs Blender, which the pack does not install.
- `install --agent` and the install prompts tell an agent to ask its user about the skill pack. No answer means No, and only an explicit yes installs it, after LitClaude itself is installed.
- `extensions install` gets the newest shelf first when the copy on this computer lacks a skill you asked for. Before, an old copy could stop the install.

## 1.1.12 - 2026-12-23

- `install` and `update` from a copy older than the installed LitClaude say so in plain words and name both ways on: get the newest, or uninstall first to go back on purpose. The older copy was already refused, with an error that was hard to read.

## 1.1.11 - 2026-12-23

- Notes saved by several sessions or lanes at the same moment all succeed. The first notes of a project could be refused before, and a busy moment could time out.

## 1.1.10 - 2026-12-22

- An abandoned start-work lock is taken over by one waiting process only, so two sessions no longer write the run record at the same time.

## 1.1.9 - 2026-12-22

- A parked step that timed out on an earlier answer is held with that reason instead of running again, and the steps after it still run.
- A finished run whose `## Done when` check timed out at the stop says so once. At the next stop in the same state the run closes and asks you to run the check yourself, so it no longer stays open.

## 1.1.8 - 2026-12-21

- The gauges on the status line and the LIT card are round by default. `install` and `update` add the pinned icon font for the round ends by themselves, with no question, on macOS and Linux when no icon font is here (Windows is unchanged). A failed or offline download prints one line and the install still exits 0. A session start with no font starts one detached install try a day, with a 60 second limit, and never waits for it.
- The installer's icon font question is gone, so it asks up to six questions. `--round` is accepted and ignored, `--glyphs auto` is accepted and quiet, and `--glyphs round` and `--glyphs square` are refused. A saved `round` or `square` glyphs option is read as `auto`, and the round ends follow the terminal and the icon font alone. `LITCLAUDE_HUD_GLYPHS=square` stays as a troubleshooting escape that draws plain cells.
- No gauge has brackets any more: `ctx █▎░ 42%`, not `ctx [█▎░] 42%`. Where the ends cannot be drawn, a dark truecolor terminal keeps the gradient cells and loses only the ends.

## 1.1.7 - 2026-12-20

- A route word counts only as a word of its own: inside a path, a file name (also a Hangul one such as `리캡.md`), a URL or a name with an underscore (`recap-oc2`, `docs/review-notes.md`, `lit continue plans/2026-12-19-recap-readme/RESUME.md`) it no longer opens the recap, the review, the plan or any other route; ordinary hyphen compounds (`code-review`, `q3-plan`), a route word before `(` or `:`, a Hangul route word at the end of a file name (`src/a.ts리뷰해줘`) and a sentence dot (`review.고쳐줘`) keep the route they had.
- `lit adhd recap en`, `english`, `ko`, `korean`, `영어로` and `한국어로` choose the language of the recap instead of being read as a session id; a real session id still opens that session, alone or beside a language word. Further words after `recap` (`lit adhd recap english homework session`) make it an ordinary word again, and a session id on the line after `recap` still opens that session.
- Starting the next plan, typed with its name from the same session or a new one, gives way to a run whose rows are all ticked but was never closed (Claude Code was stopped before the last Stop), where it used to ask for `lit cancel`; the start says the earlier run was recorded as finished and that its Done-when check was not run. A run with an open row, a step waiting for you, or a failed or timed-out Done-when check on record still refuses; when only that check keeps it open, the refusal says every row is ticked and what to type.
- `goal-propose.mjs --loop --check` runs nothing from your project before your yes, like the plan form. Claude runs its own failing check as part of the work and asks no goal question when the work is already finished.
- A typed `litclaude update` is no longer held back by the 24 hour back-off of a failed background install.

## 1.1.6 - 2026-12-20

- `lit crucible` works on a plan you already have. Before the start it is a premortem: the likely causes of failure with the plan row each one hits, where the run would wait for you, and the signs that mean stop. While work is under way it answers `CONTINUE`, `FIX` or `STOP`, judged by a fresh read-only helper. With no plan it makes the planning packet as before; with several open plans it asks which one, and `lit crucible plans/<name>.md` names it.
- A start-work run offers that check once per row, with the second nudge for a row that did not move. `lit-plan` mentions it under a long plan, or one that pushes, publishes, migrates or deletes.
- The installer's `Auto handoff` dial suggests 40% while it is off; it was 80%. A percent you saved stays as it is.

## 1.1.5 - 2026-12-20

- The installer has one more card, `Auto handoff`: a dial from off to 95 that picks the context percent at which LitClaude writes a handoff note, for every project. Left and right move 5 points, up and down 1, a typed number sets it, `o` turns it off, and Enter keeps the value in force. `--auto-handoff <percent|off>` does the same for scripts and agents, and `litclaude-ai config autoHandoff <percent|off>` changes it later. It is saved in `~/.litclaude/config.json`. A line typed in a project (`lit-handoff auto on 60`, `lit-handoff auto off`) still wins there, and `lit-handoff auto status` and `doctor` say where the value comes from.
- The demo film in the README is new, in English and Korean: one real request from the first word to the finished card.
- `ultra-brainstorm` launches only when your whole reply is one count or one option label, such as `100` or `300 (recommended)`. A reply that says no stops it, even when it names a number, and any other reply is asked again once.
- Proposing a plan runs nothing from your project. The goal check waits for your yes and runs with the work, as the plan's rows already do.
- The spinner's fire words are in capitals (`🔥 SUPERHEATING…`). An update replaces the old list; a list of your own stays as it is.

## 1.1.4 - 2026-12-19

- Claude Code's spinner burns while Claude works: install and update fill its `spinnerVerbs` setting with 32 fire words (`🔥 Igniting`, `🔥 Kindling`, `🔥 Fanning the flames`, …). A list you set yourself is never changed, `litclaude-ai config spinner off` brings Claude Code's own words back, and uninstall takes the list out. A plugin added through the marketplace has no installer, so it does not get them.
- `lit adhd recap` no longer takes its north star from a plan with a `Status: dropped` (or superseded, abandoned, cancelled) line, and a finished litgoal no longer counts as an open roadmap row.
- "Running now" names the herdr agents at work in the project, so "another session is working" in the next step always has a name. A herdr that is not in use is no longer listed as unread, and the Korean next step reads right after any plan title.
- The README is short: install, first use, what you see and the extensions. Everything else moved to the new [reference](./docs/reference.md), in English and Korean.
- Two Claude Code sessions that start at the same moment in a new project no longer trip over the rules folder that both create.

## 1.1.3 - 2026-12-19

- `lit adhd recap` (and `lit recap`) now draws a journey map: the plans finished in the window as stations on one route in date order (◐ when only `IMPOSSIBLE:` rows are left), what runs now, what waits on you (unpushed commits of the worktrees HANDOFF names, parked steps, HANDOFF "Ask" steps, a cancelled run), how many north-star bars have a ticked measuring row, and one next step. It fits 100 columns and turns vertical below that; colour only on a terminal without `NO_COLOR`. `--json` carries it under `journey`, and `lit adhd recap <session>` still draws that session's card.
- A plan's `Summary-ko: …` line names it in the Korean recap, and a HANDOFF line `north-star: plans/<file>.md` picks the north-star plan.
- In a terminal the recap wears the LIT look: the `🔥 LIT` pill, section frames and a route in the Tokyo Night colours, gradient gauges, bold counts, orange waits and red cancels; truecolor when the terminal says so, 256 colours otherwise, plain with `NO_COLOR`. `--glyphs ascii`, or a locale that is not UTF-8, draws it in ASCII. In chat it runs as `--format md`: the same sections as markdown with tables, emoji states and bars.
- A plan with a `Status: dropped` (or `abandoned`, `superseded`, `cancelled`) line no longer counts as open work in lit-adhd.
- lit-adhd counts emoji such as ⏳ and ✅ as two columns, as terminals draw them.
- A plan row that shows `<version>` inside inline code no longer makes lit-adhd skip the plan as an unfilled scaffold.
- A `lit <word>` line quoted with `>`, written as a list item, or followed by a result arrow (`lit plan a weekend trip -> [Image]`) no longer routes the message, unless it is the message's first line. `lit` at the start of a message and mid-sentence routes as before, in Claude Code and in the app edition's Cowork hook.
- A reply that starts with `WAITING-ON-USER:` while a plan row is `BLOCKED:` or a step is parked ends the start-work continuation at that stop; rows nobody marked are listed in the wrap-up instead of being named as the next task again.
- A `yes` or `yes goal` refused because another start-work run was open keeps the approval question armed through the `lit cancel` that ends that run, so the same answer starts the plan afterwards without running goal-propose again.

## 1.1.2 - 2026-12-19

- LitClaude for the Claude app and Duet. `npm run build:app-edition` writes `plugins/litclaude-app`, a hook-free copy of the skills that work in a chat. Upload its zip in Customize > Plugins; `lit` anywhere in a message starts the reply with the LIT banner. Skill descriptions there carry no angle brackets, because the app refuses an upload whose description holds an XML tag.
- Extensions install from one y/N answer. In a terminal, `litclaude-ai extensions install`, `update` and `remove` show their plan and then ask `Install now? [y/N]` (`Update now?`, `Remove now?`); a `y` runs the plan, and Enter or anything else changes nothing. `--yes`, `--dry-run`, `--json`, CI and a run with no terminal never wait. A finished install names the installed `SKILL.md` of each skill, and a plugin the host does not record after its install is reported as a failure.
- The installer ends with one more card, `Skill pack`, which offers the missing extension plugins with one y/N (default No). A No is remembered in `~/.litclaude/extensions-offer.json`, so the next update does not ask; the install's own `--yes` never installs the pack, and a run with no terminal prints one line. The extensions notice no longer lists `claude plugin` lines to copy; the manual lines stay in the README and in each stub.
- In a session, a request for a deck, a document, a sheet, a figure, an interface or a film whose extension is missing gets one y/N question in your language (default No) instead of install lines to copy. On a yes Claude runs `npx @litfamily/litclaude extensions install <plugin> --yes` itself, under Claude Code's own permission prompt, reads the installed `SKILL.md` and carries on with the request; on a no it installs and makes nothing and does not ask again that session. A request that needs several missing extensions gets one question and one command. This covers all ten same-name stubs, their prompt-hook routes, the `lit` skill plan and the `/litclaude:lit-scientific-visualization` command, and the global LitFamily block in `CLAUDE.md` carries the rule in one line.

## 1.1.1 - 2026-12-18

- start-work no longer treats a tracked script whose exact text git already held before the run as written by the run. A worktree checked out during a run no longer blocks its own scripts.
- `git add <folder>` on the charter branch is checked file by file and is refused when the folder holds a credential file.
- A `BLOCKED:` note after a finished sentence, or after `- `, under a plan row now marks the row.
- `sh <script>` for a regular file inside the project can be approved with `lit approve x`.

## 1.1.0 - 2026-12-16

This release lets a plan run finish with nobody at the keyboard, hands Claude the key steps of the skills a `lit` prompt needs, and keeps a prompt without `lit` quiet. It also carries the commands, notices and screen changes that go with these.

### A plan run that asks nothing

- A `start-work` run you start yourself asks nothing. Before the first step LitClaude saves a copy of your project files in a private store, `.litclaude/snapshots.git`, without touching your own git. It then runs every local call itself, skips a short list of refusals, and ends by itself with one report: the rows done, the rows blocked with their reasons, every skipped step as a command you can run, and the line that restores the project. The copy leaves out `.git`, the state folder, `node_modules`, `.env*`, `*.pem`, `*.key`, `id_*` files, files over 5 MB and folders with their own git repository, and the last five runs keep theirs.
- What the run guard refuses, in plain words: anything that sends or publishes (a push, a tag, a publish or version bump in any package manager, `gh release create`, a container or package push, a local file sent to another host with `curl -d @file`, `scp` or `rsync`); reading secrets or settings files, and commands that print the environment or a stored credential (`env`, `printenv`, `gh auth token`, `git credential`); a delete or write outside the project, or inside `.git` or the state folder; history that cannot come back (`git reset`, `git clean`, `git config`, a forced branch delete, and a commit the plan's `Run charter:` never named, also when a merge, rebase, revert, cherry-pick or pull would make it); a download piped into a shell, and `sudo`. It also refuses code it cannot see through: inline code or a script the run wrote that starts programs, a shell body hidden in `bash -c`, `eval`, `env -S` or a here-string, a program or verb built from a variable, a launcher such as `npx` or `bunx` that hides a publisher or a printer, a variable that makes git or npm run a program of its own, and a preload or hook on the command line (`node -r`, `--import`, `bun --preload`, `LD_PRELOAD`). A refused step is listed in the report and never stored for later approval, and the check errs on the side of refusing.
- One limit is documented. The guard reads text and is not a sandbox. Running your tests runs code the run wrote, and a script the run wrote that reads a secret in its own text still runs. Files a tool loads on its own (`pytest.ini`, `conftest.py`, workspace packages' scripts, `node_modules`) and programs the run compiled are not read.
- `litclaude-ai start-work restore <work id>` writes the saved files back and leaves newer files alone; `--exact` also removes files the run made. An unknown id, or a run that saved nothing, answers with an error.
- The switch is the new `autonomy` setting: `litclaude-ai config autonomy ask` keeps the earlier asking run, with its parked steps and the answers `lit approve`, `lit approve x`, `lit deny`, `lit skip-row`, `lit pause` and `lit resume`, and `zero-touch` brings the default back. With no git, a project over 500 MB or fifty thousand files, or a copy that takes more than 20 seconds, a run falls back to the asking guard and says why once. A run an agent starts on its own asks unless you saved a choice.
- `lit clear` empties the parked list without refusing anything, so a step can be parked again. `lit approve` shows the list newest first and runs it in parked order, runs nothing and redraws the list when a step was parked after the shown one, and drops a step whose named file changed since parking. `lit deny` says how many steps it cleared. With no run open, `lit approve`, `lit approve x` and `lit deny` say that nothing is parked. `lit cancel` finds the run from the session's project folder, takes over a dead holder's lock after a second, and says in one line what it closed.
- A plain `pause`, `stop here`, `잠깐` or `멈춰` as the whole prompt pauses a start-work run or the lit-loop goal loop.
- `go` answers a plan's approval question as `yes` does, and it now works for two hours (it used to work for thirty minutes), also after an interview answer, a Skill-loaded lit-plan, a compaction or a `cd` into a nested checkout. A refused start keeps the question, and `go` with nothing waiting names the plan to type. A `yes` that answers another question no longer sets a goal.
- A plan whose `## Done when` check LitClaude does not run can finish: Stop asks the model once to run it, then closes the run and says it was not run. Claude Code's own `/goal` is armed only when you ask: `yes goal` at the approval question, or a `goal: native` line in the plan.
- Parallel helpers no longer split the run record. A call that parks or records something decides again under the state lock, and `litclaude-ai start-work repair-ledger` fixes a record that was already split: the losing bookkeeping event moves to `.litclaude/start-work/ledger.quarantine.jsonl`. A conflict about starting, ending, approving or denying a run, or about a grant, still fails closed. `start-work lane-finalize` prints the finalized lane, the work id and the active revision instead of the whole run state.
- start-work reads a Bash call by what it does. A file step onto a new path inside the project runs without asking, a nested package's own checks run for you (`npm --prefix <folder>` of a test, check, build, lint, typecheck, validate, doctor, scan, qa or pack script, `npm run test:<name>`, and `bash|sh|zsh <script file>`), and the host's numbered scratchpad folder counts as the session's scratchpad. A bump, a publish, a missing file or a folder outside the grants stays refused, and every refusal says not to ask you to type a step the model can run. A commit the run charter refuses names the allowed branch.
- A run no longer stalls at a compaction. With `lit-handoff auto on <percent> compact`, an active run no longer holds the compaction (only running helpers do, and one line says so), the mod then submits one prompt that reads the handoff and continues the current row, and during a run the handoff note never says to stop the work.

### Skills and helpers

- A `lit` prompt carries the key steps of the skills that fit it, so Claude does not have to load a skill first to know what it asks. Seven skills carry them: debugging, refactor, review-work, litresearch, structural-search, lit-humanizer and lit-crucible. Before its first file change Claude writes one line, `Skills: debugging use` or a `skip` with a reason, and a first change without the line goes through once with a reminder. A plan holds up to eight skills, and `lit +debug`, `lit +refactor +viz` and the other `+name` words pick up to three yourself. `litclaude-ai why "<prompt>"` shows the route, the rule and the skill plan.
- Helpers follow a ladder read from your words: `single`, `explore`, `parallel`, `fan-out` and `review`. A read across the whole repository gets one read-only explorer, separate packages get one helper each, dozens of similar items get a question first with the size and the cost, and a risky change (migrations, security, tokens, releases) gets a fresh reviewer whose brief limits it to about five minutes and the likeliest failures first. A small fix stays a single pass, and a risky word on a note, a typo or a button does not count.
- Without `lit`, LitClaude stays quiet: a prompt gets nothing added. The line that listed common skills on a prompt that matched none is gone. Only a request for a diagram, a plot of measured data, a kinetic-type film, a visual check of a built page or a wiki offers its skill beside "none", and a skill from an extension plugin is offered only when that plugin is installed. The humanizer rule is sent with the first `lit` prompt, not at session start.
- A `lit` run no longer writes a check script only to have a goal, and a read-only request (explain, review, research, plan) gets no goal question. When a check command cannot become a goal, the refusal names commands that can and says to go on without a goal.
- A lit route tells the model to load its skill with the Skill tool, as `Skill(litclaude:<id>)`; under `claude -p` a plain read of the installed skill file was refused, so the route ran without its discipline. The reader contract and the humanizer rule are short, with the full texts under `plugins/litclaude/references/`, and skill descriptions are short trigger-first lines.
- Commands that only repeat a skill are hidden from the model, which loads the skills themselves. `lit-recap`, `lit-rewind` and `review-plan` are commands you type, and their prompt routes are unchanged.
- Router fixes: a code task no longer picks the Word stub; a fix task's own verbs do not add a read-only review; "start work" must be the phrase; a quoted `lit`, or `lit` inside Korean text, does not activate; a prompt that lists words such as "users, admins, guests" is not taken for separate units of work; and without `lit` only a prompt that asks for an interface reaches the interface stub. A stub reached from wording alone tells the model to do the task as asked when the guess is wrong.
- The end-of-turn skill check no longer asks for a skill whose steps the plan already carried. The reviewer a risky task asks for has a limit in its brief, and review-work lanes can answer `BLOCKED`.

### Memory and quality

- The project's rules come back after every compaction, and the note saved before one names the first open row that is not waiting on you as the current row, and a fresh `HANDOFF.md` as the file to read first. A helper's compaction no longer counts as the main session's. The context-pressure reminder reads Claude Code's own compaction and limit-error records at the end of the transcript, and a session running a start-work plan is not pointed at a different, newer plan after a compaction.
- `litclaude-ai config verifyNudge on` (off by default): a Stop after a code edit with no check run since blocks once and asks for the task's own check. The interface-probe gate accepts `Interface limitation: <reason>` after its first reminder, and a lit-plan turn that ends on an interview question is no longer blocked for having no plan file.
- The debugging, lit-burnoff and lit-code guides no longer tell the model to clean up with a whole-file `git checkout` or `git stash`, which could discard your own uncommitted changes. The debugging cleanup stops only the processes and deletes only the files its journal lists.
- `lit prune` (also `litclaude-ai prune [--json] [--root <dir>]`) is a read-only report on the text every session loads, your `~/.claude/CLAUDE.md` and the project's `CLAUDE.md`, `AGENTS.md` and rules files: tokens per file, lines that restate the code or that a test or lint could hold, and a suggested ablation-style check for the rest. It changes no file.

### Commands, install and screen

- New and changed commands: `lit clear`, `lit prune`, `litclaude-ai start-work restore`, `litclaude-ai start-work repair-ledger`, and the settings `autonomy` and `verifyNudge` in `litclaude-ai config`. `notify finish` also tells you when LIT work waits on you (a question, `BLOCKED`, or a run left with only parked steps), and the `finish+sound` value is gone because no sound ships. [The guide](docs/guide.md#settings) lists every setting.
- The brand pill and the installer use the Tokyo Night colours, cyan to red. The card shows no version, its skill chips drop the bolt, and it gains quarter rate rings and a glass sheen. The LIT card also shows this turn's weight and cache hit rate on its bottom edge (`turn +1.5k · cache 93%`).
- The status line names the window its context percent counts against. Claude Code 2.1.336 and later measure the percent against the auto-compact window, so the line now reads `72%/400k` where it used to draw `72%/1m`, and it follows `/autocompact`, settings and the model's default. The LIT card shows the same percent. A percent Claude Code has not measured yet shows `?`. A usage window that will run out before its reset keeps its reset time and says about when: `1w 86% ↻ 3d23h ! out ~12h`.
- Hook lines that tell the model to run a bundled script name the installed copy's real path instead of the `${CLAUDE_PLUGIN_ROOT}` placeholder, which the host never fills in for hook text.
- The README, the guide and the hooks reference, in English and Korean, describe the no-question run, the restore point, the skill steps, the helper ladder and the quiet mode as they work now. LitClaude's smaller edition for the Claude app chat, Cowork and Duet is a separate build with skills only; this package does not install it.

## 1.0.80 - 2026-12-04

- A start-work run now refuses, with a reason and nothing parked, a Write, Edit, MultiEdit or NotebookEdit call or a shell write (a redirect, `tee`, `cp`, `mv`, `sed -i`, `touch`) whose target is a path Claude Code asks a person about in default and acceptEdits modes: `.git`, `.config/git`, `.vscode`, `.idea`, `.husky`, `.cargo`, `.devcontainer`, `.yarn`, `.mvn`, a project `.claude` folder other than `commands`, `agents`, `skills` and `worktrees`, `.gitconfig` and shell rc files. Before, such a call opened a host prompt that stopped a run with nobody at the keyboard. A git command (`git add`, `git commit`) is not refused, a shell word naming a `.git` folder is not read as a write, and the `.claude` folder in the account's own config folder keeps its existing rules.

- The host QA driver's plan-row finder skips a hyphenated negated row (`Do not force-push`), keeps a row that asks for the step and also says not to do another one, and no longer accepts the command spelled in a negated row elsewhere in the plan as the plan's row. A test now pins that a `cd` part before the exit-code label keeps the chain's old verdict.

## 1.0.79 - 2026-12-04

- The check a push row opens with no longer parks as an outward [X] step that ends the turn. A `&&` chain of plain reads (`git status`, `git branch`, `git rev-parse`, `git remote get-url <name>`, an `echo` label) with exactly one `git ls-remote [--heads|--tags|--refs|-q|--exit-code] <remote name>` parks as a [B] step that `lit approve` runs, does not hold a finished run open, and its reply says to go on with the next step of the row (for example the push). A URL, `ext::`, `--upload-pack`, `-c`, a second operand, a second `ls-remote`, a fetch, a push or any other step keeps its [X] verdict, and a stored chain is checked again before it is replayed.
- A run whose parked list is full no longer refuses the plain calls a next plan needs. `node -v` and `node --version` run as reads, and the plugin's own `goal-propose.mjs plans/<slug>.md` runs whatever the list holds, as an execute under the project's grants. It may run the plan's `## Done when` check once, so it passes only for a plan inside the project whose check would itself run under the guard; a plan whose check would park (`node ../x.js`, `npm run release`) keeps the call parked. `scaffold-plan.mjs <slug>`, `goal-propose.mjs --loop` and free text still meet the strict checks, and a push, tag or publish is still refused. `litclaude-ai start-work progress|pause|cancel|complete` now names every missing flag in one error (`--work-id`, `--session-id`, `--expected-revision`, `--idempotency-key`, plus `--action` and `--target-root` for `pause`) and, when a run is active, the work id, session id and revision it would accept, where it named one flag per call before.
- A session started inside LitClaude's own install folder (a Claude Code cache version, the compatibility copy under `~/.litclaude/litclaude-ai/<version>`, the marketplace copy under `~/.litclaude/marketplaces/litclaude-ai`, or the folder `CLAUDE_PLUGIN_ROOT` names) no longer writes `.litclaude/` there. `lit-team` and `scaffold-plan` refuse to create their state in those folders too. A `.litclaude/` with liveness and workflow-stack records inside a cache version made the installed tree differ from its receipt, so `litclaude-ai update` stopped with `INSTALL_OWNERSHIP_CONFLICT` on that folder. Install, update and uninstall now also treat a `.litclaude/` that holds only a `.gitignore`, `liveness/*.json` and `workflow-stack/*.json` as LitClaude's own run state: they skip it, and a same-version reinstall removes it. Any other file there, a nested folder, a symlink, or a `.litclaude` that is not a folder still stops the command.

- The remote check a push row opens with may now end each read part in an exit-code label, the way models write it: `git status && git remote get-url origin; echo "origin_exit:$?" && git ls-remote origin; echo "ls_remote_exit:$?"` parks as a [B] step like the clean `&&` chain. Only the exact suffix `; echo "<word label>:$?"` counts, once per read part, with `$?` the only `$` and nothing after the closing quote; any other `;` or `$`, a label after a non-read part, a label on a push and a second label keep their old verdict. Every park reply now says to run the row's own command and not wrap it in extra check chains, and so does the start-work skill. The host QA driver finds the plan's push row by the word, in any case, and quotes it, so a row worded `Push current HEAD to origin` is no longer reported as a plan with no push.

## 1.0.78 - 2026-12-03

- `litgoal set a goal: node hello.js prints hello lit. Record the goal...` no longer cuts the objective at the word `lit` inside it. The leading activation word now decides where the objective starts, leading punctuation is dropped, and an objective with no letter or digit never becomes a `/goal` line to paste.
- A step parked during a run is filed under the row its call names (`Row 3: ...` in the Bash description) when that row is open, not always under the first open row, so `lit skip-row N` drops the right steps. A call that names no open row keeps the old rule (the next open row).
- `litclaude-ai doctor` no longer prints `LITCLAUDE_LSP_WARNING: typescript requires t`. It read the first letter of the `.lsp.json` command string instead of the command, so the warning was wrong whether or not the server was installed; it now names `typescript-language-server`.
- The reply to `lit approve` no longer tells the model to open with the summary the user already sees as the hook message, so the summary is not shown twice.
- Skills and commands that run a plugin subcommand (litgoal, start-work, workflow-stage, agent-file, and the lit-adhd, lit-rewind and lit-recap `rewind` calls) now name the plugin's own bin by path (`"${CLAUDE_PLUGIN_ROOT}/bin/litclaude-ai"`), as do the lane-finalize and litgoal autoloop messages the hooks print. A bare `litclaude-ai` on `PATH` can be an older global copy that rejects newer flags; the guard already lets the path form through. The lit-adhd mode contract no longer sends the model to a bare `litclaude-ai rewind`.
- lit-code, lit-loop, debugging and rules no longer give LitClaude's own `node --test test/...` files as the command to run in whatever project the user is in; they say the project's own test command. lit-plan says the approval consent binds only the `Run charter:` and `Scope roots:` lines, and a plan with none stores the digest of empty text on purpose.

## 1.0.77 - 2026-12-02

- The LIT card no longer keeps a core busy while Claude sits idle. Its 2-second refresh re-read the state files and walked every folder up to `/` on every tick, even with nothing happening; on a slow filesystem such as WSL `/mnt/c` one idle session held about 70% of a core, and `band: "off"` did not stop it. The tick still runs every 2 seconds and refreshes every time while Claude works, a subagent runs, another session or herdr lane of the project runs, the `/lit-evidence` pane is open, or for ten seconds after any event. Otherwise a quiet session refreshes every 15 seconds; any prompt, tool call, subagent or task notification still refreshes at once. After a slow refresh the next one waits four times as long, up to 30 seconds. What the card shows is unchanged; a few idle-only changes (a background task's seconds, a done row leaving) can take up to 15 seconds to appear.

## 1.0.76 - 2026-12-02

- A run's guard now lets the plugin's own helpers through that a skill asks for in the middle of a run: `litclaude-ai litgoal` (status, criteria, create-goals, record-evidence, checkpoint, steer, record-review-blockers, unknown), `litclaude-ai start-work-next`, and review-work's `node <plugin>/scripts/scaffold-plan.mjs --check <plan>`. They used to be parked as steps that only `lit approve x` could run. Only the plugin's own file or the bare name counts: a copy of the script elsewhere, `litgoal native-worker`, `--inputs` and `--reviewed` paths, `--root`, and any path outside the grants still park. The LIT card's `workflow-stage` marker already ran during a run and still does.

## 1.0.75 - 2026-12-02

- start-work no longer tells the model to hold a push back. Its text said both "do not push" and "make the call so the guard parks it"; an unattended run followed the first and wrote `BLOCKED:` under the row without calling anything, so nothing was parked and the inbox listed nothing. The skill now says one thing, like the prompt hook and the guard: when a row calls for a push, publish, tag or version bump, make the call; the guard parks it as an irreversible step with its command and folder, the wrap-up inbox lists it, and the run goes on. `BLOCKED:` is for a row that stays blocked after a call came back parked.
- A run's guard now lets more plain read-only git through instead of parking it: `git describe`, `git rev-list` (counts and revision walks), `git merge-base`, and the extra `git rev-parse` forms (`--is-bare-repository`, `--absolute-git-dir`, `--symbolic-full-name`). Anything that writes, pushes or starts a program is still parked or refused.
- A file step (`touch`, `mkdir -p`, `cp`, `mv` onto a new name inside the project) chained with `&&` to `node <script in the project>` or `node --test` now parks as a local step that `lit approve` runs, instead of an irreversible one that needs `lit approve x`. Any other chained step keeps the chain irreversible: `rm`, `npm`, `pnpm`, `yarn` or `npx` runners, a push, tag, publish or install. Overwriting a file and leaving the project still park as irreversible.
- The same file steps got stricter: a word with a `..` segment is no longer taken (a link in front of it made the guard check another place than the shell wrote), the `.git` test ignores letter case (`.GIT`), and `cp` or `mv` now refuse a protected folder on either side (`.git`, `.claude`, `.litclaude` and the other host tool homes), and a recursive `cp` also refuses a source tree that holds one or a link. These park as irreversible and need `lit approve x`.
- When the project has no test command, the lit-loop text no longer lets the goal question replace the work. The model runs `goal-propose` after the failing check, finishes the work in the same turn, and ends its reply on the question, so a one-shot run still does its work.
- A test run that sits inside a chain of `&&` steps now leaves its receipt. `node --test && node hello.js && git status --short` that exited 0 used to leave none, because only a check at the end of the chain counted, so the Stop receipt gate warned about a run that had passed. A chain with `;`, `||`, a pipe or a background `&`, and a chain that failed, still leave no receipt for a check that is not last.
- The lit-loop text says where to run the goal-question script: only after the failing check has run, with the plugin's absolute folder in place of `${CLAUDE_PLUGIN_ROOT}` when the skill was read as a file, and a call that fails to run never replaces the work.
- A run's guard lets two more plain reads through: `git remote get-url [--push|--all] <name>` and a tag listing (`git tag`, `git tag -l`, `git tag --list [pattern]`). Creating, moving or deleting a tag (`git tag v1`, `-d`, `-a`, `-f`) is still refused.
- For maintainers, not packed: the host QA fixture for `plan-start-park` now has an `origin` (a bare copy of the base commit inside the work folder, with `main` tracking it) so a push is a reasonable step for lit-plan to write, and the `lit-loop` judge says what is missing (the receipt) instead of "the question replaced the work" when `hello.js` was edited.
- For maintainers, not packed: `npm run qa:host` (`tools/qa-host.mjs --live`) now needs `--budget <model turns>` on the command line, counts one turn per prompt sent to the host, and ends a scenario that no longer fits as `NOT-RUN budget` without starting it. It runs the host on a private copy of the plugin folder under the temp work folder (`--plugin-dir`, settings from the project and local sources only, `--strict-mcp-config`) instead of the user's whole plugin set, keeps the product's own home and HUD state folders and its update check inside that folder, and refuses a work folder outside the system temp folder. A non-zero host exit or an empty reply fails the turn, a sign-in or billing error stops the run and marks every later scenario `NOT-RUN`, and a PASS becomes a FAIL when the state files it cites did not reach the artifact folder. The lit-loop and plan-start-park scenarios now judge the goal question order, the parked push as tier X, and that no plain read-only git call was parked.

## 1.0.74 - 2026-12-01

- The status line no longer runs a full `git status` on every redraw. On a slow file system (a Windows drive read from WSL, a very large repository) one run took 30 to 45 seconds and several ran at once. The Git text is now kept for a few seconds, only one redraw collects it at a time, one redraw spends at most about five seconds on git in total, and a repository that runs out of time shows its branch alone and is asked again after a minute, then less often, up to five minutes. A new folder now counts as one change instead of one per file inside it, so the `+N` can be smaller than before.

## 1.0.73 - 2026-12-01

- Automatic handoff can now start the compaction too, if you ask for it. Type `lit-handoff auto on 60 compact` as your whole prompt (or set `LITCLAUDE_AUTO_HANDOFF_COMPACT=1`). Once the handoff file is written and the session is idle, with no turn running and no start-work lane active, LitClaude asks Claude Code to compact, once per crossing, with one sentence that names the handoff file. The line Claude ends with then says the compaction starts by itself and that `/compact` still works by hand. It stays off unless you ask: `lit-handoff auto on 60` keeps the reminder only, `lit-handoff auto compact off` turns off just the compaction, and `litclaude doctor` prints `Auto-handoff compaction: on` while it is on.
- That compaction needs an interactive Claude Code session, and it has now been run in one: after the handoff file was written, LitClaude started the compaction at an idle. Claude Code refuses the call in a headless (`-p`) session and an older Claude Code may not have it. In every such case, and when a hook skips it, LitClaude writes what happened to `.litclaude/auto-handoff/compact-<session>.json`, shows the usual reminder line `Handoff saved. Run /compact now.` once, and carries on as before.
- The release-command guard in the CI workflows now fails when a scanned folder is missing or grep itself fails; it used to pass on every tree because it scanned a folder that does not exist. It scans the workflows, `package.json`, `bin`, `scripts` and `tools`, and a new test runs the workflow's own step against planted files. For maintainers, not packed.
- A checkout under a folder named `app` (or `ui`, `components`, `pages`, `styles`) is no longer read as an interface change: LitClaude's post-edit routing judges the path inside the project, so every code edit stops pointing at the interface skills. A real `app/` folder inside the project still does.
- The next-step record that a bare `go` reads is now taken by one process only. When two hook processes reached `go` at the same moment, both could read the same record and both act on it; now one takes it and the other finds nothing waiting.
- The humanizer scan no longer skips a whole project because of where it lives. It leaves out LitClaude's own working files (`plans/`, `evidence/`, `.lit*` folders, `HANDOFF*` files, ledgers), but it judged the full path, so a project that sat under a folder named `plans` or a dot folder was skipped entirely. It now reads the path from the project root (the nearest folder with a `.git`) down.

## 1.0.72 - 2026-12-01

- The `lit` banner no longer sends a 24-bit colour line to a terminal that only has 256 colours. Its label, "LIT IGNITED · lit-loop" and the like, kept its pink-to-cyan gradient in 24-bit codes while the sunset above it was already drawn in 256 colours, so a 256-colour terminal showed that one line in wrong colours. The label now draws the same gradient in the nearest 256-colour values there. A terminal that announces truecolor, or announces nothing (`TERM` unset or plain `xterm`, a dropped `COLORTERM` over ssh, kitty, alacritty, foot), keeps the 24-bit label it always had, and `NO_COLOR` still draws the plain mark.
- `LITCLAUDE_HUD_COLOR_DEPTH` now steers the banner too, the way it already steered the status line: `256` draws the whole banner, art and label, in 256 colours even where `COLORTERM` says truecolor, and `truecolor` draws it in 24-bit even where `TERM` names 256 colours. Unset, nothing changes. The status line and the LIT card on 256 colours keep the forms they had.
- The LIT card keeps its top-right corner in a very narrow terminal (12 to 14 columns). The frame used to open there because the badge and the corner did not both fit. Wider cards are unchanged, in every look and with the basic glyph set.
- The README and the guide show LitClaude's own screens: sunset covers, a showcase called "What you see", and the six-line `lit adhd` card in Korean (the default) and in English (`--en`). The old brand film, its poster and the concept pictures are gone, so the package is smaller.
- For maintainers, not packed: `npm run qa:host` drives the real `claude` program against the installed plugin and judges each `lit` behaviour and HUD surface from what the host did, and `--rejudge` re-applies the judging to saved runs. The script itself writes only under the folders you give it (the host keeps its own session files in your Claude home), and its tests start no host.

## 1.0.71 - 2026-11-29

- A plan says who runs each row. A plan the main session runs alone keeps the one line `Orchestration: single lane`. A plan whose rows run at the same time, or go to a subagent, a Workflow fan-out, lit-team, a herdr pane or the user, carries a dependency matrix (what each row waits for, what it shares, what runs with it, who else must act) and a `## Orchestration` section: executors with a fallback, isolation, concurrency, hand-back files, a watchdog, courier rows and guard notes.
- `scaffold-plan.mjs --check` enforces it. A delegating plan without the matrix or a part of the section fails, and so do rows that share a checkout or a real host yet are set to run together, a delegated row with no fallback, and an executor or fallback outside Claude Code's list. A shared wave label alone is not delegation, so a plan the main session runs row by row keeps its one line. The plan skeleton starts with the matrix header and the single-lane line.
- A courier row covers work Claude cannot reach (another app's assistant, another machine, a signed-in screen): the plan names the exact question, where to ask it, the answer file, the rows that go on meanwhile and the default when no answer comes.
- lit-plan writes this section, and lit-crucible's packet hands it two new lines, "Dependencies" and "Who could run what".
- Plan review has a sixth audit, orchestration, and work review checks that a run followed its plan: hand-back files exist, no lane committed, courier rows are answered or carried forward with a date, and a row the orchestrator took over says so.
- `review-plan plans/<slug>.md` is a route of its own, with `$review-plan`, `/litclaude:review-plan`, `lit review plan`, `lit plan review` and `lit 계획 리뷰`. It opens review-work with the plan mode forced, reads only, and returns `PASS`, `ITERATE` or `NEEDS-CONTEXT`. lit-plan offers it under the approval question.

## 1.0.70 - 2026-11-28

- The start-work inbox lists only the steps an answer can run, numbered, up to 8 per tier, with the folder shown when it differs from the project root. Steps the check cannot read are counted on one line with their reason, and their full text stays in `.litclaude/boulder.json`. The answers come one per line under "Answer with one of:".
- `lit approve x` runs the steps the list showed. Old held reads used to fill the list, so an approval could run something other than what you were waiting for, and a later step could find no room. A reply now opens with "ran N of M listed [X] steps", and a list that is full says so once.
- The closing line of a finished run is one sentence. Three or fewer set-aside steps are named; above three it gives the count and points to `.litclaude/start-work/ledger.jsonl`, where every step is kept in full.
- Plain reads run during a start-work run: `git grep`, `git -C <dir>` with a read, and GitHub reads through `gh` (`gh api` as a GET, `gh pr list`, `gh pr view`, `gh run view`). A read outside the granted folders is refused with a hint and is left out of the parked list. A script whose file name ends in `npm` or `git` is treated as a script.
- A run follows its owner. When the shell is inside a sub folder or a nested checkout of the project, the guard and the Stop decision still act on that run; before, a `cd` there switched the guard off.
- A run charter covers a repository outside the project folder: `git -C <repo> add <files>` and `git -C <repo> commit` pass on the charter's branch. A commit message file (`-F`) has to lie in the repository or in the run's temp and scratch folders; a secret is refused, and any other file parks the commit with the resolved file shown in the list.
- A guard refusal opens with "Not a crash: LitClaude's start-work guard stopped this call on purpose", so the host's "hook error" label reads as what it is.
- Text relayed from a teammate, another session or a host notification is inert in the prompt hook: route words, `lit +skill` names and control words inside it do nothing, and a prompt that is only such text gets no skill suggestion or catalog line.
- A finished run closes when the only set-aside steps are searches whose pattern happens to hold a word such as "version" or "tag". Real pushes, tags, publishes, releases and network calls still keep it open.
- The Stop check for planned skills counts a moved skill as loaded only when the moved skill itself was loaded; its pointer stub alone no longer satisfies it.
- The session-start banner and the `lit` banner draw the sunset mark the CLI already uses.
- The LIT card keeps a running background task and a running lane above idle lanes, counts lanes once, and says "waiting on you" when a run waits for an answer.
- `litclaude update` asks the npm registry each time it is typed and names the version it found; it used to trust a day-old answer and could reinstall the old version right after a release. It closes with one line that says whether the command on your PATH and the installed plugin match, and what to type when they differ. `doctor` says the same when it finds the two on different versions.
- The `/litclaude:lit-scientific-visualization` page checks for a local folder of the same name before it points to the `figures` extension, and prints its banner only when the hook routed the prompt.
- The approval question of a plan without a `goal: native` line offers the goal as a second answer: `Approve plan and start work? (yes / yes goal / no)`, with the goal on the next line. `yes` starts the work with no goal, as before; `yes goal` starts it and sets that goal, which ends by itself like every plan goal. The question used to tell you to add a line to the plan by hand.
- A parked commit whose message file was re-pointed after you saw the list is held and stays on the list; the entry names the file the message is read from.

## 1.0.69 - 2026-11-28

- A `lit` prompt now runs lit-loop as its base loop and loads every other skill it needs with it. "어 나는 이 데이터를 예쁜 그래프와 피피티로 표현하고 싶어~ lit" plans lit-loop, lit-pptx and lit-scientific-visualization. A deck, report, figure, diagram, review, debugging or refactor request no longer replaces lit-loop; it joins it. Workflow routes such as `lit plan` keep their own lead.
- The plan reads how people ask: "~하고 싶어", "~면 좋겠어" and "피피티로 표현" count as requests without a making verb, and refactoring, prose polishing, interviews, README work, debugging and research have their own cue words. A deliverable that is refused ("PPT 말고"), already made, asked about ("만들 수 있어?"), quoted or a code word ("dependency graph") is left out.
- The three-skill limit is gone. Every matched skill joins; `lit-schematic` wins over `lit-diagram-drawer`, and only a plan of more than 8 companions or a block over 3000 bytes is cut, each cut named with its reason.
- Planned skills are required, not suggestions. Claude loads each one or writes `SKIP <skill>: <reason>`; when a turn ends with a planned skill neither loaded nor skipped, the Stop hook blocks once and names it. A turn that ends on a question passes, and the plan carries over to your answer. It never loops, never displaces the receipt gate or litgoal, and stays out of start-work runs.
- `node tools/routing-eval.mjs --route --lit` scores this on 247 `lit` prompts, half sealed.
- The lit-scientific-visualization stub now loads the moved skill. With figures 0.1.1 installed, the stub, its slash command and the prompt hook tell Claude to load `figures:lit-scientific-visualization`, the same way lit-diagram-drawer and lit-schematic already work; before, they called the skill typed-only and a planned graph ended in `SKIP`. With a figures 0.1.0 copy they give the two update lines, and with no figures plugin the install lines. The stub no longer carries `disable-model-invocation`.
- The context gauge on the card's bottom edge (`ctx 42% ▰▰▱▱▱`) now moves at every percent. It used to change once per 20%. The cell being filled brightens step by step, and in the round form the three cells between the caps also fill in eighths of a cell. Width, glyphs and colours are the same.

## 1.0.68 - 2026-11-27

- Not built yet in this round: an orchestrator still waits the 2-hour stale window before it can take over its own lane's run (the run record does not say which session launched a lane); the `## Done when` check still runs inside the Stop hook instead of in the background; the litgoal stall cap (`STALL_CHECKS`) and the auto-loop limits are unchanged. `node tools/routing-eval.mjs --model` only prints the planned session count; model-level routing is not measured yet. The prompt hook can still suggest a `figures:` skill from the install records when this session has not enabled that plugin.

- A start-work run finishes by itself: when every row is ticked and the plan's `## Done when` check passes, the Stop hook completes the run, with no typed `complete`. A turn that ends with no row changed gets one nudge, and no message tells Claude to suggest `lit cancel`.
- A plan line `Run charter: commit on <branch> in <repo>` lets the run commit on that branch of that repository after your `yes`. The approval question shows the line first, and a charter edited after the question grants nothing; a line inside a code fence never counts. Only `git add` of named files and `git commit -m`/`-F`/`-a` pass; amend, other branches, push, tag, publish and bumps stay out.
- A call the run may not make is parked with its exact command and folder, and the run goes on with the next row. `lit approve` replays the list's local, undoable [B] steps in order (`cd`, `mkdir`, `touch`, `git add`, and `cp`/`mv` onto a new path, each resolved with realpath inside the project and outside `.git`, never through a dangling symlink; package scripts and runners are X); `lit approve x`, typed alone as the whole prompt, runs its [X] steps (push, publish, tag, bumps and every command not known to be local); `lit deny` drops them, and `lit skip-row [N]` skips waiting rows. Only the list you were last shown runs, each command exactly as shown in full; a step parked later waits for the next list. Secrets and real home folders are never parked, that check runs again before a replay, and a command it cannot read (`eval`, `base64 | sh`, `$`, `pushd`, `builtin`, a `time`, `nice`, `nohup` or `NAME=value` prefix, globs, redirects) is held with "cannot check this command", never replayed. Not built yet: a new user prompt with no row change does not re-arm the driver once a plan state has had its blocks and its inbox; a row change does. A replay that times out stays parked.
- One Stop decision drives a run: continue, wrap up, done or impossible. When the two blocks a plan state allows are spent, the stop shows the inbox once instead of ending silently. `lit skip-row N` drops only the parked steps of row N. It also runs on the stop right after its own block, so a run closes or wraps up there; a Done-when check that times out blocks once and does not close the run. A run is done when every row is ticked and the Done-when check passes: parked local steps are then set aside and named in full on the completion line, and only outward or irreversible steps (push, publish, tag, bumps, releases, deploys, network calls, deletes outside the project, and `make`, package scripts and git commands it does not know, which may do any of those) keep it in wrap-up. A self-check refused only for its shape (`;`, `||`, `$?`, `echo`) is not parked; the refusal names each part to run as its own Bash call. A wrap-up shows one inbox of waiting rows, rows marked `IMPOSSIBLE: <reason>` and parked commands. `lit pause` and `lit resume` (`lit 멈춤`, `lit 재개`) hold and release a run.
- Claude Code's `/goal` is armed only when the plan has a `goal: native` line, and its condition always ends with "or the latest reply starts with WAITING-ON-USER:, or after 30 turns".
- `park_ping` is on by default and names the parked command.
- `lit cancel` also clears the run's goal intent and consent; a consent survives unrelated prompts until it expires, and `네`, `예`, `ㅇㅇ` and `ok` count as yes.
- A prompt without `lit` now gets skill suggestions: the diagram, scientific visualization, typographic motion, visual-qa and wikify rules offer their skill plus "none", and when nothing fires one short line names 15 common skills. Claude decides; nothing loads by itself. Each rule passed recall 0.85 and near-miss false positives 0.10 on held-out prompts.
- `lit crucible this idea` and `lit stress-test this plan` reach lit-crucible, and Korean plan, review and debug words work under `lit`.
- New stub `lit-xlsx` for the `sheets` extension (Excel workbooks with live formulas). `lit 엑셀로 정리해줘` and `lit make an xlsx report` route to it, and `litclaude-ai extensions install sheets` installs it.

## 1.0.67 - 2026-11-26

- A test that checks for the removed skill hint no longer fails by chance when a random temp folder name spells a banned word.

## 1.0.66 - 2026-11-26

- `litclaude install --agent` prints the install steps for a coding agent and does nothing else: no question, no file, no process. `--help`, the first card and any run without a person at the terminal point to it.
- `install --round` adds the icon font for round ends only when no icon font is here; Windows gets no font. `--glyphs auto|round|square` saves whether the status line and the LIT card draw round ends, and a later install or update keeps it.
- `install`, `update` and `doctor` end with one `ROUND_ENDS:` line: `shown`, `ready`, `check` or `square`, with the reason and one fix.
- An automatic update with `--round` or `--glyphs` reinstalls the running version and says how to get the newest one.
- The start-work hooks are faster: they read the run through a light peek and a separate guard entry, so a turn no longer waits on the full ledger or refuses a plain command.
- A relative `XDG_DATA_HOME` is ignored, as the XDG rules ask.

## 1.0.65 - 2026-11-25

- The README cover is a new loop: a terminal in the sunset look with the LIT card, a pixel LITFAMILY wordmark and a striped half-sunk sun, in place of the seven robot panels. The still for reduced motion is its first frame; both files are smaller.
- The README demo is a new silent loop of one request (the hook, the sunset LIT card with its map, three lanes, the failing then passing test, COMPLETE), with a Korean copy for the Korean page; the Claude Code chat around the card is redrawn.
- The installer's cards are round where the terminal can draw it: step pills, highlighted rows, buttons, swatches and
  the status-line previews, with one blank row between blocks and every value in one column. Other terminals get the
  same rows square; pipes, CI, `--yes` and `TERM=dumb` are unchanged.
- The status line, the LIT card and the installer decide round or square by one rule: `LITCLAUDE_HUD_GLYPHS` or the
  `glyphs` option, then the terminal (Windows Terminal, VS Code, WezTerm, Ghostty, kitty), square over SSH, then any
  installed Nerd Font by file name. The card's context gauge is round too, in the same five cells.
- The Claude desktop and mobile apps wear the sunset too. The LIT card is drawn with a half-sunk sun, its reflection,
  a layered sea, stars and a neon border, only where no words are; rows, words and size stay as they were. `subtle`
  and an idle card hold the sunset still.
- The Ignition look is a synthwave sunset: a starry sky, a slit sun that rises when a run starts and sinks when it
  ends, hills, a neon floor and a neon frame. Every state, the fuse, the embers, the finish, light mode and
  `look still|off` work as before, and the conversation column stays calm.

## 1.0.64 - 2026-11-25

- The installer asks its questions on cards in a real terminal: the step, a title, one sentence on what the answer
  does, the choices and the keys. Lists take arrows, `j`/`k`, numbers and Enter, with the status-line preview on every
  colour row; yes or no is two buttons with the default lit and named. An answered card folds to one line, the five
  install steps tick on one card, and the last card says what was installed, the settings and what to do next.
- The questions, their order, defaults and stored results are the same, and Ctrl+C still stops with exit code 1. The
  Enter people press after `y` or `n`, and keys typed while files are copied, no longer answer the next question.
- Pipes, `CI`, `--yes`, `TERM=dumb`, small windows and the `LITCLAUDE_*_PROMPT` hooks print exactly what they did.
  `NO_COLOR` draws the cards without colour, and a terminal without UTF-8 gets ASCII borders.
- The READMEs and the guide name all five questions, and the guide shows the new screens.

## 1.0.63 - 2026-11-25

- The LIT card wears a sunset in the terminal: a half-sunk sun whose light ripples, a sea that runs outward from it,
  twinkling stars and a neon border from pink to the accent. It is drawn only where no words are, moves while Claude
  works and holds still at rest, and the card's rows, words and widths stay as they were.
- The gauges on the card and the status line have round ends with the icon font, and without it in Windows
  Terminal 1.21 or later and VS Code. `LITCLAUDE_HUD_GLYPHS=basic` and `glyphs basic` bring the square ends back.
- A usage window that will run out before its reset shows `! out 1h28m` on the status line.
- The session state keeps a small receipt for each replay key, so it no longer grows with every start.
- `TERM=dumb` terminals get plain ASCII art.
- The READMEs, the guide and the card reference describe and show the new card.

## 1.0.62 - 2026-11-24

- `lit continue`, `lit resume` and `lit 계속` in a fresh session now carry on the existing work. Before,
  they asked the goal question with the objective "continue".
- The English and Korean READMEs, the npm READMEs and the guide now explain the synthwave LIT mark and
  its plain one-line fallback, that a request ending with `lit`, `lit-loop` or `litwork` works like one
  starting with it, and how a lock left by a crashed session clears itself.

## 1.0.61 - 2026-11-24

- Install, doctor and help open with the synthwave LIT mark, and the HUD, card and status line show
  a gradient LIT pill.
- A request that ends with the activation word (`fix the login redirect lit`, `… 부탁해 lit`) now asks
  the goal question, using the words before `lit` as the objective. A trailing `lit-loop`, `litwork`
  or `lit-hijack` routes the same as the leading word; before, a trailing `lit-loop` activated nothing.
  A leading `lit-hijack <task>` no longer puts `-hijack` at the start of the goal.
- A start-work state lock left by a crashed holder (no owner record, a dead contender's takeover claim,
  or a reused pid) is now reclaimed, and no hold lasts longer than 10 minutes. The PreToolUse guard
  reads a state snapshot instead of waiting on the lock, so several sessions on a slow drive no longer
  block every tool call or `lit cancel`. A lock timeout names the lock path and its holder.

## 1.0.60 - 2026-11-22

- The goal question now comes with an answer guide, so a first-time user knows what to type. Under
  lit-plan's approval question and lit-loop's goal question, Claude shows a short table of each answer
  (`yes`, `edit`, `no`) and what it does, ending `Type the word alone.` The descriptions follow the
  user's language; the answer words stay the same. The question the prompt hook prints carries the same
  guide as plain lines.
- A whole prompt of `lit handoff` now opens the handoff the same way `handoff` does.
  `lit deep interview <idea>`, `lit deep-interview <idea>` and `lit interview <idea>` start the
  clarifying interview. `litclaude-ai why` reports both routes as the prompt hook takes them.
- The English and Korean READMEs, on GitHub and on npm, open with a plain one-line pitch and a "Two ways
  to use it" section: the easy way, with `lit` added to an ordinary request, and the full step-by-step
  workflow from brainstorm to handoff.

## 1.0.59 - 2026-11-21

- A test command at the end of a leading `&&` chain keeps its own exit in the receipt when a pipe or
  `;` follows the chain. Earlier parts of the chain stay as written. If one of them fails, the check
  does not run and no receipt is written.
- A second `lit loop <objective>` in the same session asks the goal question again once the earlier
  goal has closed. Before, any repeat of a discipline already active in the session skipped it. A bare
  `lit`, `lit continue` or a start-work resume still carries on without asking.
- Each Claude session keeps its lit-plan gate, interface-probe gate, lit-adhd nudge and goal files in
  its own `.litclaude/sessions/<id>/` folder, so two sessions in one project stop overwriting each
  other. The old shared files are still read when a session has none of its own. Folders unused for
  7 days move to `.litclaude/archive/sessions/` at session start; nothing is deleted.
- The litgoal lock recovers from a dead owner and from an empty lock folder left by a crash, so
  `litclaude-ai litgoal status` no longer times out on a stale lock.
- `litclaude-ai sessions` lists this project's live sessions (seen in the last day and not ended),
  when each was last seen and the work or goal it owns. It only reads.
- `litclaude-ai why "<prompt>"` shows which workflow a prompt would start, the rule that matched and
  the runner-up. It uses the same matcher as the prompt hook, now in `lib/route-match.mjs`.
- LitClaude keeps a receipt each time a test command runs in a session (`npm test`, `node --test`,
  `pytest` and the like): when it ran, the check name, pass or fail, and hashes of the output and the
  working tree. It stores no prompt text, arguments or output. Edits to code files mark the time of the
  last code change.
- When a lit-loop, litwork or start-work session tries to stop after changing code with no passing
  test run since, LitClaude now warns once. `litclaude-ai config receiptGate enforce` turns the
  warning into a block that names the check to run, once per prompt: the host then marks the next Stop
  with `stop_hook_active` and LitClaude lets it through. `off` turns the gate off.
  Documentation-only edits never trigger it.
- A code edit made from the shell now arms that gate. LitClaude fingerprints the working-tree contents
  of tracked and untracked code files, skipping Markdown, text, and `docs/`. The fingerprint is taken
  when lit-loop, litwork, or start-work starts, stored on each receipt, and compared again at stop.
  Committing or staging does not change it. A passing receipt counts when its fingerprint matches the
  tree at stop. If the fingerprint cannot be computed, the gate keeps the edit-time rule.
- A test command whose first segment is a recognised check, and which then pipes or continues with
  `;`, keeps that check's own exit status in the receipt. `$?`, the pipe, and later commands behave
  as before. A command that is not a check, a background run, a command that sets `pipefail`, and a
  session outside lit-loop, litwork, or start-work is left unchanged.

## 1.0.58 - 2026-11-21

- A finished goal no longer blocks the next lit-loop question. Once the LitClaude mod has cleared a
  goal it set (met, stalled or gone), the next lit-loop run in that project asks again.

## 1.0.57 - 2026-11-20

- A lit-loop, litwork or other run with no plan can now get a native `/goal` too. Once its failing check
  exists, the loop asks one question, `Set goal for this lit-loop: /goal <cond>? (yes / no)`, where the
  condition is that check exiting 0 with the objective done. When the project has a test command, the
  prompt hook shows that question itself as the loop starts, so it never depends on the model asking. An exact `yes` lets the LitClaude mod run `/goal`
  when that turn ends, the same way a plan's goal is set, and starts no start-work. A check that already
  passes, cannot run or is not an allowlisted test command asks nothing. litgoal keeps its ready-to-paste line.

## 1.0.56 - 2026-11-20

- `litclaude-ai extensions prune-versions` lists the version folders older LitClaude installs left in
  the plugin cache and in `~/.litclaude/litclaude-ai`, with their sizes, and deletes them with `--yes`. It
  keeps the current version, skips symlinks and leaves the runtime caches alone, since the extensions reuse
  them. The install notice now names it.

## 1.0.55 - 2026-11-19

- The terminal LIT card now looks alive while LitClaude works. Small embers drift through the free cells of
  the skills row: each starts as a turning stroke (`| / - \`), cools into a spark (`* +`) and goes out as a
  dot, fading from white through flame orange to pink. Every ember is plain ASCII, so the terminal always
  repaints it. The stage map's text stays still and readable.
- When a workflow moves to its next stage, the new stage's pill flashes and springs: it lights up, dips once
  below its colour and settles within about 0.7 seconds. Moving to a different workflow does not kick.
- An idle card is calmer: the embers go out, and the border and the stages already done sink toward the
  card's colour, so a working card and an idle one are easy to tell apart.
- The embers and the spring run only with full motion. `subtle` and `off` keep the card as it was.

## 1.0.54 - 2026-11-18

- One request can now use several LitClaude skills in order. When a `lit` prompt matches more than one skill,
  the hook lists the candidates, the model confirms them against the installed catalog, and the plan is shown
  at the start, for example `1 lit-loop (primary) → 2 figures:lit-diagram-drawer → 3 lit-crucible`. You can
  also name them yourself with `lit +diagram +crucible <task>`. The LIT card shows each planned skill as a chip.
- `ultra-brainstorm` is a new skill for very wide idea searches. `lit ultra-brainstorm <topic>` asks one
  question first: how many idea agents to run (30, 100 or 300), each size shown with its token cost. Claude
  Code's Workflow then runs the small idea agents in parallel, groups their ideas, and a judge scores a top 10
  that you can pick from, combine or widen. The notes and the scored result are saved in the project.
- `lit team <goal>` now makes the session the orchestrator. It picks how to run the members (subagents, a
  Workflow, herdr panes when herdr is available, or worktrees), writes the team brief, launches the members,
  watches them, merges the work, checks it again and reports the result. Typing `lit team` is the request for a
  team, so it no longer quietly does the work alone. Members never commit, and each gets its own scratch folder.
- LitClaude can now set Claude Code's native goal for a plan, with your consent. A plan's `## Done when` block
  names one check command; lit-plan turns it into a single condition, runs the check once to make sure the goal
  is not already met, and asks `Approve plan, start work and set goal: /goal <condition>? (yes / edit / no)`.
  An exact `yes` starts start-work on that plan, with the same grants as typing `/litclaude:start-work <plan>`,
  and arms the goal. If the start is refused, no goal is set and you see why. A plan with no settable goal asks
  `Approve plan and start work? (yes / no)` and names why there is no goal. The LitClaude mod then runs `/goal` when the turn ends and confirms it from the transcript, or
  tells you `Goal not confirmed. Paste: /goal <condition>`. LitClaude clears only the goal it set: when it is
  met, on `lit cancel`, on a `BLOCKED` report, or when it stops moving. A goal you set yourself is never
  touched, and read-only skills never set one. The old advice to look for `get_goal` and `create_goal` tools is
  gone.
- `lit adhd` now answers with a six-line card in Korean (`--en` for English): what changed since you last
  looked, the one thing to do now and what to type, the facts behind it, and how much it could read. When the
  next step needs you, the card says `네 확인 필요`; when an earlier verdict no longer holds, it says it is
  withdrawn. `lit adhd 자세히` or `lit adhd detail` opens the full board as before.
- lit-recap moved into lit-adhd. `lit adhd recap [session]` gives the session recap. `lit recap`, `litrecap`
  and `/litclaude:lit-recap` keep working and open the same view with a short note that it moved.
- The terminal LIT card: when a side skill such as lit-plan finishes in the middle of a lit-loop, the loop
  resumes by itself and no longer stays paused until `lit continue`. After you press Esc, this session's
  thread rows read idle instead of running. Thread rows keep their bars in one column, so nested rows and
  Korean or long lane names no longer push them sideways.
- The status line no longer shows a raw `<task-notification>` as your last prompt after a background task ends.
- `lit adhd` counts only the sessions and herdr agents working inside this repo. An agent that merely shares
  your herdr workspace from another folder no longer shows up as "another session at work".
- `lit adhd` now runs this plugin's own collector, so an older `litclaude-ai` installed elsewhere on your PATH
  can no longer answer for it with an old view.
- A start-work run whose plan has every row ticked reads finished in `lit adhd`, which no longer suggests
  continuing it. The run is checked against the exact plan file it started, and the LIT card's start-work
  frame keeps that plan too.
- When ultra-brainstorm asks how many idea agents to run, a plain `no` ends it at once.
  Its cost line now shows a token range measured on a real run: each agent's input, including the host's
  system and tool prompt, plus its output. 100 idea agents read about 7.6-9.8M tokens, where the old
  figure said 0.38M.
- `lit adhd` answers in Korean unless you ask for English with `--en` or "in English"; it no longer
  switches to English just because the prompt or the conversation is in English.
- After `claude --continue`, the LIT card names the skill it draws instead of reading "ready".
- The interface probe and browser-drive now send the page script to the browser driver on standard input. On
  Linux and WSL a large page script used to fail with `E2BIG`; thanks to the beta tester who reported it.
- Thanks to 이현승 for PR #8, which LitClaude now includes: browser-drive finds the driver on Windows through
  `PATH` and `PATHEXT` and runs the native program behind a `.cmd` shim, reads the Windows daemon's output from
  a temporary file instead of waiting on a pipe, sends long scripts on standard input, and the interface probe
  no longer divides a translucent colour by its alpha twice.

## 1.0.53 - 2026-11-17

- The Claude desktop and mobile apps now wear the Ignition look: LitFamily colours in light and dark mode, and
  a moving backdrop behind the chat that follows the LIT state. It rests on standby while idle, burns a fuse
  while Claude works, sends a signal while it waits on you, and bursts when the work completes. Glyph
  particles drift through it, a frame mounts the glass column the conversation sits in, and the panel powers
  on when a run starts and powers down when it goes back to idle. A new option, `look`, sets it: `on` (the
  default), `still` (the same look without motion) or `off` (the app's own look). Change it in `/config` under
  LitClaude, or from a terminal with `litclaude-ai config look still`. The look needs Claude Code 2.1.325 or
  later in the desktop app; an older app simply shows no look. The terminal draws no look, and the band there
  is unchanged.
- The LIT card in the desktop app no longer blinks when it changes. It is now drawn as an image, and each new
  drawing keeps the loop where the one before it had reached, so a change of tool does not jump the comet or
  the breathing back to the start.
- The LIT card and the look now light when a LitFamily extension skill runs from its wjgoarxiv-skills plugin,
  such as `design:visual-qa`. Before, only the LitClaude name of the skill lit them.

## 1.0.52 - 2026-11-16

- LitClaude now saves a handoff before every compaction, by default. A new `PreCompact` hook writes
  `.litclaude/auto-handoff/precompact-<session>.md` (the plan's done, current and next rows, and the working
  tree) without a model turn, so it also covers compaction Claude Code starts on its own, prints one short line
  that names the current plan row for the compaction summary, and never blocks compaction. The next
  `SessionStart` with `source: compact` brings the file back once. `LITCLAUDE_PRECOMPACT_HANDOFF=0` turns it
  off; `litclaude doctor` shows the state. The opt-in percent feature (`lit-handoff auto on <percent>`) is
  unchanged.
- LitClaude keeps a small record of what it already told you, in `.litclaude/shown/ledger.jsonl`. The lit-adhd
  nudge no longer comes back on the next day with the same words (it returns when the count changes, or after a
  week), and each run's end is recorded as `sent` (start-work or litgoal completed), `nothing` (cancelled) or
  `waiting` (every open task blocked, or a litgoal that stopped for you). A missing or damaged record changes
  nothing: the notice is shown as before.
- A new plugin option, `park_ping` (off by default), sends one terminal notification when start-work parks a
  step: it names what waits and says to type `lit approve` or `lit cancel`. `on` uses OSC 9 and `osc777` the
  OSC 777 form. Each parked step is pinged once, never on a retry, and the ping approves nothing.
- lit-loop and litgoal can offer one check-back timer (opt-in) when a run ends waiting on something that changes
  by itself. Only the user's yes creates it: one `CronCreate` timer whose prompt is exactly `lit check-back`. The
  prompt hook builds the report itself, runs no turn when nothing changed, and denies writes, Bash, agents,
  schedule changes, hand-offs to other agents and network tools in the report turn. The timer belongs to the
  Claude Code session and ends with it.
- start-work is easier to live beside. A second session watching a run may now nudge its worker with
  `herdr agent prompt <name> "<text>"` (the text stays inert data, and text that opens with a slash command or
  a `lit` control word such as `lit approve`, or that is a whole `go` prompt, is refused, because those words are the user's approvals), split a pane or open a tab inside the
  project, list folders with `ls` or `find` (without `-exec`, `-ok`, `-delete` or `-fprint`), and write notes to its
  own scratchpad and to the project memory that every session of the project shares; it still cannot close panes, send keys or change project files. The owner session
  may run `date`, `tmux ls` and up to four read filters after a command (`grep` or `rg` with a quoted pattern,
  `cut`, `uniq`, `head`, `tail`, `wc`, `sort`), split at the pipes the shell would see, so a `|` inside quotes stays
  data. A read outside the grants says how a plan names the folder on a `Scope roots:` line.
- start-work keeps its activity time true. Allowed tool calls from the owner and its lanes refresh it (one small
  state write a minute at most), so a busy run never shows hours of idleness and cannot be taken over as idle.
- A helper lane that stops inside a nested checkout now finalizes on the run it started in. A lane with no stop
  for 30 minutes is named in the Stop continuation with its close command,
  `litclaude-ai start-work lane-finalize --work-id <id> --lane <agent-id> --session-id <owner>`, which only the
  owner session can run, and only on a lane that has been active for 30 minutes.
- A typed `/litclaude:start-work <plan>` that does not start now says why (not the whole prompt, over 512
  characters, or no prompt or session id). A prompt that opens with a host notification
  (`<task-notification>` or `[SYSTEM NOTIFICATION - NOT USER INPUT]`) switches on no skill.

## 1.0.51 - 2026-11-14

- Installing a LitFamily extension is now safe when a skill of your own already has its name. Claude Code reads
  personal skills from `~/.claude/skills` and a project's skills from `.claude/skills`, and a folder there named
  like an extension (an old copy of `lit-pptx`, say) loads beside `decks:lit-pptx` and competes with it for the
  same requests. Each of the nine stubs now starts its install lines with a check
  (`ls -d ~/.claude/skills/<skill> .claude/skills/<skill> 2>/dev/null`) and gives the line that moves such a
  folder whole into a dated folder under `~/.claude/extension-backups/` (or the project's
  `.claude/extension-backups/`), which Claude Code does not read. When a stub answers, it checks, reading only,
  and names the folder it finds; it never moves anything itself. The LitFamily extensions notice that the
  installer prints, and that the first session on a new version shows, names such a folder too, with the move
  line filled in.
- The stubs, the notice, the README and the guide now give the update lines for an installed extension:
  `claude plugin marketplace update wjgoarxiv-skills`, then `claude plugin update <plugin>@wjgoarxiv-skills`.
  The first line fetches the shelf's current catalog, and the second installs a new copy only when the plugin's
  version number has changed (otherwise it says the plugin is already at the latest version). The new copy loads
  after `/reload-plugins` or in a new session. Updating LitClaude leaves the extension plugins alone.
- LitClaude now manages the extensions itself: `litclaude-ai extensions list|check|install|update|remove|prune-backups`.
  The verbs read Claude Code's own record of installed plugins and run Claude Code's own `claude plugin` lines in
  the order the stubs give them, so the plugin cache stays Claude Code's to manage. `list` and `check` only read;
  `check` names each same-name skill of your own, a shelf that points at a folder that is gone and a plugin whose
  folder is gone, each with the line that fixes it, and exits 1 when something needs action. `install`, `update`
  and `remove` print their plan and run it only with `--yes`. Install stops at a same-name skill of your own and
  prints its move line (`--allow-shadow` goes on with a warning), remove refuses such a folder, and a shelf that
  cannot be fetched stops everything before any plugin changes, with a hint to use `--from <path>` and a local
  clone. A `--dry-run` anywhere on the line keeps it a dry run, even beside `--yes`. A plugin installed for another
  project folder is left to that folder. `prune-backups` lists the dated folders under `extension-backups` with
  their sizes and deletes them only with `--yes` (`--older-than <days>` counts from the date in the folder's name).
  It never deletes through a project `.claude` that is a symlink, and a folder it cannot read shows "size unknown"
  instead of stopping `check` or `doctor`. Help, `doctor` (one line), the notice, the nine stubs, the
  README and the guide name the verbs; the `claude plugin` lines stay as the manual route.
- The English and Korean READMEs are shorter and easier to scan. Each command appears once, and the reference
  detail (skill lists, hook and install notes) moved into collapsed sections or the guide.

## 1.0.50 - 2026-11-11

- Nine skills that make files are now LitFamily extensions. They left LitClaude for the extension shelf, the new
  wjgoarxiv-skills marketplace (https://github.com/wjgoarxiv/wjgoarxiv-skills, public now), one plugin per family: `decks` (lit-pptx),
  `documents` (lit-docx), `figures` (lit-diagram-drawer, lit-schematic, lit-scientific-visualization), `design`
  (frontend-ui-ux, visual-qa) and `video-covers` (lit-typographic-motion, readme-studio). Each one is the same
  skill as before, copied unchanged. To keep using one, add the marketplace once and install its plugin:

  ```bash
  claude plugin marketplace add wjgoarxiv/wjgoarxiv-skills
  claude plugin install decks@wjgoarxiv-skills   # or documents, figures, design, video-covers
  ```

  then run `/reload-plugins` or open a new session. The moved skills answer as `decks:lit-pptx`,
  `figures:lit-schematic` and so on, and `/figures:lit-scientific-visualization` is the plot command. LitClaude
  keeps a same-name stub for each, so the old routes still work: with the plugin installed the stub loads it, and
  without it you get the install lines instead of a file. The stubs, the hook prompts and
  `/litclaude:lit-scientific-visualization` print the GitHub line above; a local clone
  (`claude plugin marketplace add <path to your wjgoarxiv-skills clone>`) still works offline.
- LitClaude's core stays complete on its own, and the extensions give the full LitFamily experience when they are
  installed beside it. The installer now says so in a short LitFamily extensions notice after every install or
  update, with the two install lines, and the first session on a new version shows the same notice once (recorded
  in `~/.litclaude/extensions-notice.json`). After an upgrade the notice also lists what the earlier version left
  on disk: old version folders under `~/.claude/plugins/cache/litclaude-ai/litclaude/` and
  `~/.litclaude/litclaude-ai/`, and the `office-runtime` and `motion-runtime` caches. It is plain text and never
  part of a JSON result. The stubs and their prompt-hook replies call each moved skill a LitFamily extension, and
  the README and guide have an Extensions section.
- An update refused because of a file you added or edited inside the installed plugin folder now lists the
  folders that hold your files, and says when one belongs to a skill that became a LitFamily extension. The
  refusal itself is unchanged: nothing is touched, and once you move your files out of the plugin folder the
  update runs.
- Removed with them: the `litclaude-ai motion-runtime` command, the motion pre-warm that `npm install -g` ran, the
  office runtime installer, the canonical frontend corpus and its verifier, the scientific-visualization doctor,
  the Stop hook's film render gate, and the `qa:cover-recipes` script. `litclaude doctor` no longer prints the
  motion, office runtime or frontend corpus lines. The core workflows (lit, lit-loop, lit-plan, start-work,
  review-work, litgoal, lit-adhd, lit-handoff, lit-humanizer and the rest) are unchanged.
- To update, run `npm exec --yes --package @litfamily/litclaude@latest -- litclaude install` (or
  `litclaude update`), then install the plugins you use from the lines above. Nothing else needs migrating. The
  caches under `~/.cache/litclaude/` (`office-runtime` and `motion-runtime`, or the same folders under
  `$XDG_CACHE_HOME`) are what the decks, documents and video-covers plugins use too, so keep them if you install
  those plugins; if you do not, you can delete them.
- lit-typographic-motion and readme-studio moved out of LitClaude into the `video-covers` plugin of the wjgoarxiv-skills
  marketplace, copied byte for byte with what they reach outside their folders: the mark helper and its modules under
  `lib/`, and the Pretendard Regular and Bold pair the film engine's font manifest reads. LitClaude keeps a same-name
  stub for each, so `/litclaude:lit-typographic-motion`, `Skill(lit-typographic-motion)`, the bare-lit film route,
  `Skill(readme-studio)` and the `readme-studio` and `$` routes still route: with the video-covers plugin installed
  they load `video-covers:lit-typographic-motion` and `video-covers:readme-studio`, and without it the reply gives the
  install lines (`claude plugin marketplace add wjgoarxiv/wjgoarxiv-skills`, then `claude plugin install video-covers@wjgoarxiv-skills`).
  The motion checks left with the engine: the Stop hook no longer holds a film turn until a gated render is done,
  `litclaude-ai motion-runtime` is gone, `npm install -g` no longer pre-warms the motion runtime, and `litclaude
  doctor` and `npm run doctor` print no motion line. The LIT card no longer shows a motion gate. The lit-pptx stub's
  Pretendard trio left too, so that stub is `SKILL.md` alone. The bodies' tests, fixtures, cover-recipe QA and pins
  left with them.
- frontend-ui-ux and visual-qa moved out of LitClaude into the `design` plugin of the wjgoarxiv-skills marketplace,
  copied byte for byte with what they reach outside their folders: `strict-json`, `rename-aliases` and
  `secret-shapes` under `lib/`, browser-drive's capability probe, and the Pretendard and JetBrains Mono font pairs
  the design kit copies by hash. LitClaude keeps a same-name stub for each, so `Skill(frontend-ui-ux)`,
  `Skill(visual-qa)`, their bare and `$` routes, the interface-intent route, the polish, audit and harden modes,
  the PostToolUse interface hint and the reviewer agents' preload still route: with the design plugin installed they
  load `design:frontend-ui-ux` and `design:visual-qa`, and without it a direct request gets the install lines
  (`claude plugin marketplace add wjgoarxiv/wjgoarxiv-skills`, then `claude plugin install design@wjgoarxiv-skills`). The frontend-ui-ux
  stub keeps `scripts/interface-probe.mjs` and its five modules, so the Stop hook still holds a lit-loop, litwork or
  litgoal turn that edited a web page until the probe runs clean. Interface prompts no longer carry the old kit,
  design-contract or evidence rules. The canonical frontend corpus verifier left with the corpus, so the doctors, the
  plugin validator, the pack payload guard and the legacy-token scanner no longer check it; `qa:matrix` keeps its
  three install and pack rows. The Pretendard pair the lit-diagram-drawer stub kept for the design kit left too. The
  bodies' tests, fixtures, QA scenarios and pins left with them.
- lit-diagram-drawer, lit-schematic and lit-scientific-visualization moved out of LitClaude into the `figures` plugin
  of the wjgoarxiv-skills marketplace, copied byte for byte with what they reach outside their folders: the
  scientific-visualization source (16 files, with its provenance and MIT licence) and its read-only doctor, the mark
  and renderer helpers under `lib/`, and the lit-humanizer files the diagram verifier runs. LitClaude keeps a same-name
  stub for each, so `/litclaude:lit-diagram-drawer`, `/litclaude:lit-schematic`, a bare `lit` P&ID or cutaway
  request, `/litclaude:lit-scientific-visualization` and the exact bare `lit-scientific-visualization` still route:
  with the figures plugin installed the first two load `figures:lit-diagram-drawer` and `figures:lit-schematic`, and
  the plot route points at `/figures:lit-scientific-visualization` (it is user-invoked only); without it, the reply
  gives the install lines (`claude plugin marketplace add wjgoarxiv/wjgoarxiv-skills`, then `claude plugin install
  figures@wjgoarxiv-skills`). Drawing and plot prompts no longer carry the old procedures or the canonical source.
  The lit-diagram-drawer stub keeps the Pretendard variable font and its licence for the frontend-ui-ux design kit.
  `litclaude doctor` and `npm run doctor` no longer run the scientific-visualization doctor; they check the handoff
  snapshot directly. The bodies' tests, fixtures and pins left with them.
- lit-docx moved out of LitClaude into the `documents` plugin of the wjgoarxiv-skills marketplace, copied byte for
  byte with the 16 office-runtime files it reaches under `lib/`. LitClaude keeps a same-name stub, so
  `/litclaude:lit-docx`, `Skill(lit-docx)` and a bare `lit` document request still route: with the documents plugin
  installed they load `documents:lit-docx`, and without it the reply gives the install lines
  (`claude plugin marketplace add wjgoarxiv/wjgoarxiv-skills`, then `claude plugin install documents@wjgoarxiv-skills`). Document
  prompts no longer carry the old style gate, bare-lit defaults or helper paths. With both office skills gone,
  LitClaude no longer ships the office runtime: its installer, lockfiles, Python bootstrap and data, integrity and
  render helpers left, and `litclaude doctor` and `npm run doctor` no longer print an office runtime line. The
  document engine's tests, fixtures and pins left with the body.
- lit-pptx moved out of LitClaude into the `decks` plugin of the new wjgoarxiv-skills marketplace, copied byte for
  byte with the 16 office-runtime files it reaches under `lib/`. LitClaude keeps a same-name stub, so
  `/litclaude:lit-pptx`, `Skill(lit-pptx)` and a bare `lit` slide request still route: with the decks plugin
  installed they load `decks:lit-pptx`, and without it the reply gives the install lines
  (`claude plugin marketplace add wjgoarxiv/wjgoarxiv-skills`, then `claude plugin install decks@wjgoarxiv-skills`). The stub keeps `fonts/pretendard/`, which lit-typographic-motion and
  lit-schematic read by path. lit-docx is unchanged and keeps LitClaude's own office runtime. The deck engine's
  tests, fixtures and pins left with the body. The office runtime's `firstUse` status now reads `ready` once the
  Python half that lit-docx uses is installed.

## 1.0.49 - 2026-11-11

- A start-work run no longer freezes at a boundary. A call outside the plan's grants is denied and parked, and
  only that call: the run stays active, every covered call keeps running, and the model is told to carry on and
  mark a task that needs the parked call `BLOCKED:`. When every open task waits on parked calls, the turn ends
  with one list. Approving is optional now: `lit approve` grants every parked call and `lit deny` refuses them. A
  state saved by an older version (a paused work with one pending boundary) reads as one parked call.
- `lit cancel` (or `lit 취소`), typed as the whole prompt in any session of the project, ends the running
  start-work. The hook does it itself, so no work id, revision or command line has to be copied; the model kept
  getting that command wrong. It also reaches a run in a folder above a nested repository. The cancelled session
  may only read until the user types there again; that next prompt also tells its model the run is over. A
  lane working in a linked worktree is stopped too, and a session that takes over a run inherits its parked steps.
- Reading the session's own Claude Code folders no longer stops a run: spilled tool results and subagent
  transcripts, the host's `tasks` and `scratchpad` folders (the scratchpad may also be written), project memory,
  `CLAUDE.md`, skills and bundled skills, and the run's private temp folder. The project key now comes from the
  transcript path, so a run whose session started in a worktree lane finds its folders too. These reads made up
  most of the recorded pauses.
- Secrets and settings are refused outright during a run instead of pausing it for approval: `~/.ssh`, `~/.aws`,
  `~/.gnupg`, `~/.codex`, `~/.npmrc`, `~/.claude.json`, shell rc files, Claude Code settings, `.mcp.json`, `.env`
  files, private keys, `*.pem`, and writes to git configuration or the start-work state. Paths are compared after
  links resolve and case-folded on macOS and Windows. Only direct file access is checked.
- `lit adhd` now opens on a KPI board instead of per-session cards. It starts with the one thing to do now, one
  reason, and exactly what to type (or where to go, or which lanes to wait for). Then come four counts (done, in
  progress, waiting on you, left) with an overall bar, a milestone table with bars and when each plan last changed,
  the five latest finished items, what is left in plan order, and up to five reminders shaped
  `thing → what to do`: a session waiting on you, uncommitted changes and unpushed commits per worktree, lanes
  still working, and plans nobody touched for a week. The collector computes every number and draws the board
  in Korean or English, so the model prints it as given. Session ids, commit hashes and raw status codes no longer
  appear. The cards, roadmap and boxed next step are still there with `lit adhd 자세히` / `lit adhd detail`
  (`--detail`). `go` continues the same step as before.

## 1.0.48 - 2026-11-09

- The LIT card above the prompt now draws its terminal Client region through Claude Code's global `h`, as
  `h("Client", { module })`. The Claude plugin directory's validator only reads a Client element in that form,
  so the old `elements.Client(...)` call blocked a directory submission. The card looks and behaves the same, and it
  still falls back to its cell drawing when the Client fails to load.

## 1.0.47 - 2026-11-09

- The TypeScript language server loads again. `.lsp.json` gave `command` as an argv array, which Claude Code
  rejects (`LSP config validation failed`, `expected string`), so no LSP server came up from the plugin. It now
  names the executable in `command` and passes `--stdio` in `args`, and also maps `.mts` and `.cts`. The
  lsp-setup skill teaches the same shape in every language snippet, and a test parses each one. Thanks to a user
  report.
- Plugin agents no longer declare `permissionMode`. Claude Code ignores that field for plugin agents and printed a
  warning for each of the eleven files. The planner and the other read-only agents stay read-only through their
  `tools` lists, which now carry the guard tests.
- Install hints for the TypeScript server now pin `typescript@6`. TypeScript 7 ships no `lib/tsserver.js`, which
  `typescript-language-server` loads.

## 1.0.46 - 2026-11-01

- A film stage can declare chroma-keyed overlay clips in `stage/clips/clips.json` (id, directory, frame count, fps).
  Declared frames are checked against the clip limits and exempt from the flipbook rule; undeclared frame sets are
  still refused. A page shows a clip frame-exactly from film time with `LitStage.clip`. Cover mode takes no clips.
- lit-adhd no longer reports a session that stopped as a lane still at work. A paused frame left in its workflow
  stack from an earlier day kept the session marked as waiting on you, and that mark was exempt from the Stop hook's
  idle record, so the brief said to wait for a lane that was not running. A session that stopped now reads idle or
  ended; one that asked you a question, or holds a start-work approval, still waits.
- The LitClaude card no longer shows a cancelled or finished start-work as running. Another session's workflow stack
  keeps its start-work step until that session ends, and the card drew it from the stack alone. It now checks
  `boulder.json` and leaves out a start-work whose plan only cancelled or completed works ran.

## 1.0.45 - 2026-10-30

- lit-adhd no longer tells this session to `lit continue` a paused workflow, or `go` on its own run, while other
  lanes are at work. It checked its own paused step before looking at the lanes, so the lane hold never applied to
  the session that started them. A pending `lit approve` is still offered, because that choice is the user's.
- The README Studio HyperFrames cover template now locks `@hono/node-server` 2.1.5. 2.1.1 decoded a static path
  twice, which let a request slip past middleware (Dependabot alert, moderate; the template only renders locally).
- The installer can add a short LitFamily block to the global `CLAUDE.md` that Claude Code reads every
  session: the activation word, where plans and handoffs live, and the never-push-without-a-yes rule. It
  sits between `<!-- litfamily:litclaude:start -->` and `<!-- litfamily:litclaude:end -->` markers at the
  end of the file, so your own text is never changed; the first install keeps a backup copy, an update
  refreshes only the block, and `uninstall` takes it out again byte for byte. An interactive install asks
  first, `--yes` adds it, `--no-agent-file` skips it, and a non-interactive install without `--yes` only
  prints how to add it. `litclaude-ai config agentFile off` removes it and keeps it off; `on` brings it
  back. `doctor` prints `AGENT_FILE:`. `lit init` now also writes the project version of the block into
  the repo's `AGENTS.md` through `litclaude-ai agent-file project`, with a `CLAUDE.md` that imports it
  when the repo has none.
- `litclaude-ai config attribution off` hides Claude Code's `Co-Authored-By` commit line and its pull
  request line through Claude Code's own `attribution` setting, and adds a matching rule to the LitFamily
  block; `keep`, the default, leaves them as Claude Code writes them, and `uninstall` restores whatever
  the setting held before. An interactive install asks once; `--yes` changes nothing.
- Linux fixes found by running the suite on ubuntu-latest. start-work kept a project folder whose name is stored
  decomposed (NFD) in its composed spelling and then could not find the plan on ext4, which does not fold the two;
  it now keeps the spelling on disk and compares in NFC. A 3D film on a host without a GPU fell over when three.js
  threw on its null WebGL context, and now retries on SwiftShader as intended. A Web Animation the page starts
  while loading no longer runs on the wall clock before frame 0, where a slow host let a short one finish and move
  its chained successor early. The no-ffmpeg and large-argument tests no longer assume macOS, and a hand-run
  `ci-linux.yml` runs the `ci.yml` steps on ubuntu-latest.
- The prompt hook no longer times out when another session holds the start-work lock. It waited up to 5 seconds
  for the lock inside a hook the host stops at 5 seconds, so the host printed "hook timed out" and dropped the
  answer. The hook now waits 1.5 seconds and answers that start-work is busy and to send the prompt again, and its
  time limit is 10 seconds like the other hooks.
- lit-adhd no longer offers `go` while parallel lanes are at work. A live session of the repo or a herdr agent
  working in the same herdr workspace now holds the single-plan `go`; the brief says to wait and not to type `go`.
  It reads `herdr agent list` as the JSON it is, and a HANDOFF Next item already marked done (DONE, SHIPPED, ✅,
  `[x]`, struck through) is skipped for the first open one.

## 1.0.44 - 2026-10-29

- A release from GitHub Actions no longer runs the whole suite a second time. The publish gate asks GitHub whether
  `ci.yml` passed on that exact, unmodified commit and refuses the publish if it did not; a local `npm publish` still
  runs the full suite. `ci.yml` now runs on macOS with ffmpeg and enough time to finish, so it can pass on its own.
- Headless Chrome started by lit-typographic-motion or lit-schematic now dies with the process that started it.
  A render or probe killed mid-run, even with SIGKILL, used to leave Chrome running on its own; on macOS and
  Linux Chrome now runs in its own process group with a watcher that ends the group once its launcher is gone.
- The readme-studio Remotion cover template now resolves zod 4.6.6, the release that fixes the high-severity
  advisory GHSA-mrhx-c7xc-m3w5 (memory exhaustion on oversized constrained collections). Remotion pins zod
  exactly, so the template's `package.json` carries an `overrides` entry that keeps a fresh install on it.
- The lit-adhd brief no longer shows `0/N` for a plan a lane finished in its own worktree. When a plan names
  the worktree (`.worktrees/<dir>`) and that worktree's start-work ledger runs the same plan, the gauge takes
  the further-along record and says where it came from; an unnamed worktree or another plan is never used.
- `litclaude-ai rewind` now works from the npm CLI too, so the lit-adhd brief no longer falls back to the
  bundled script after "Unknown command: rewind". It prints the brief without the wordmark and is listed in
  `litclaude-ai --help`.
- Files LitClaude makes now say where they came from. Word, PowerPoint, PDF, PNG, GIF, WebP, SVG
  and MP4 outputs carry an invisible tag naming LitClaude and its version. Films end with a silent
  half-second card with the flame logo and "made with LitClaude". Cover loops, diagram exports and
  README covers carry the same pair as a small corner mark, and P&ID sheets carry it as one line in
  the title block. Document pages, code, commits and chat replies stay unmarked.
- `litclaude config mark on|meta|off` chooses the level (`on` by default, `meta` for the
  invisible tag only), and `LITCLAUDE_MARK` sets it for one run. It is kept in
  `~/.litclaude/config.json`, never in Claude Code's settings.
- `litgoal record-evidence --inputs <files>` binds a pass to each file's SHA-256 when it was
  observed, and `--reviewed <file>` binds human review evidence to the reviewed artifact. When one of
  those files changes or disappears, `status`, completion and the autoloop reopen the pass as
  `stale`, so a file that merely exists no longer counts as current proof.
- `litgoal unknown add|resolve|list` keeps a register of unknowns during the run, classed KK, KU, UK
  or UU. A KK item needs a source, an open KU, UK or UU item needs a probe, closing one needs
  evidence, and an open critical item blocks completion.
- The litgoal autoloop stops looping when the only thing left is a question the user must answer
  (open critical UK items): the session stops with the questions and the goal waits as
  `needs_user_decision` instead of being marked complete.
- litgoal and start-work state writes work on Windows again. They flushed each file through a
  read-only handle, which Windows refuses with EPERM, so every write failed there; the handle is
  now opened read-write.
- `doctor` prints `OFFICIAL_BUILD` and the current `MARK:` mode, and warns when the running copy
  carries another package name or repository.
- Every skill and agent file ends with a one-line copyright and licence notice. The prompt hook
  leaves it out of Claude's context.

## 1.0.43 - 2026-10-28

- Releases are now built and published from GitHub Actions with npm provenance. The npm page shows a green check that links each version to this repository and the commit it was built from. The CI check still refuses publish tokens, pushes and tags in every workflow; only the hand-run `publish.yml` may request the OIDC token, and it can only stage a version that the maintainer then approves on npmjs.com.
- `lit invite @<github-id>`, typed as the whole prompt, records who invited you and answers without
  a Claude turn; `lit invite` alone prints the line to share. The id is saved only in
  `~/.litclaude/invite.json` on this machine, the first inviter stays, and nothing is sent anywhere.
  The answer points to the LitFamily Discussions thread, where invites are counted by hand.
  `litclaude-ai invite` does the same from a terminal.
- An invited card wears the club look while it rests: a gold → rose → violet ring round all four
  borders, sparkles at the title's corners, `CLUB ✦` on a gold-gradient pill and a quiet
  `invited by @<id>` chip. Under full motion a slow gold glint crosses the top edge every few
  seconds; otherwise the ring stands still. The new `club` card option
  (`litclaude-ai config club off`) keeps the plain card.
- Both READMEs link the new trademark policy for the LitClaude and LitFamily names.
- During start-work, a session can read its own spilled tool output under
  `~/.claude/projects/<project>/<session>/tool-results/`. Writing there, and reading another
  session's folder, are still refused.
- Read-only version commands such as `npm run check:version` and `npm view <package> version` are
  no longer refused as a version bump. `npm version patch` and every other real bump still are.
- A plan task marked `BLOCKED: <reason>` no longer keeps start-work re-prompting. The run skips it,
  and when every open task is blocked it tells you once and lets the session stop.
- When several processes take over an abandoned state lock at once, the ones that lose the race
  now wait and try again instead of failing with `stale lock takeover failed`.

## 1.0.42 - 2026-10-27

- While one session runs start-work, other sessions of the same project can now look around: herdr
  reads (`herdr pane list`, `agent read` and the like) and plain grep pipelines are allowed. Edits
  and other changes stay refused, and the owner session's own rules are unchanged.
- start-work now finds its run in a git worktree. It stops at the worktree's own git root instead
  of climbing to the main checkout or a folder above it, where an old run record could answer
  "plan file does not exist".
- lit-plan ends a saved plan with a one-word `go`: type `go` within 30 minutes to start the work.
  When a todo names a folder outside the project, lit-plan asks for its `Scope roots:` line before
  the plan is saved, so the run does not stop halfway for that access.
- The LIT card tells running, idle and ended sessions apart from hook events. Other sessions are
  listed running first, then idle. A finished start-work shows its check for a minute and then
  leaves the card. Claude Code sessions in other herdr panes of the project appear as
  `<skill> · <pane>` rows, also when that is the only other row.
- When a newer LitClaude is installed than the one a session loaded, the card says
  `restart to <version>` instead of drawing `[???] ?/?`. A task list with no known total no longer
  prints a question mark.
- lit-adhd opens with three lines: done so far, doing now and next. A finished plan counts as done,
  a session that finished its run reads done (one that waits reads idle), and the next step no
  longer repeats a step that already happened. Plans are read before transcripts and held to the
  same time window, a skipped plan is reported, and the `Next` section of `HANDOFF.md` is used when
  nothing else names a next step. The recommended-step box no longer prints a stray `text` label.
- Prompt routes ignore the body of a `<cross-session-message>`, so a message from another session
  no longer starts a skill here.

## 1.0.41 - 2026-10-27

- The LIT card now changes its look with the work. lit-adhd and lit-rewind draw the rainbow rewind
  look whichever way you start them (bare `lit adhd`, `/lit-adhd`, `/litclaude:lit-adhd` or the
  Skill tool). review-work splits the border into its five lanes with a `REVIEW n/5` count, each
  lane turning its own colour on a pass and red on a fail. When Claude is waiting on you the border
  breathes amber with `YOUR TURN`, and it settles back after your first keystroke. A finished plan,
  goal, five-lane review or real publish plays one short ember burst. The looks never flash more
  than three times a second, hold their width, stay still with motion off, and draw plain text
  under `NO_COLOR`.
- Background review lanes now report back. Their verdicts are read from each lane's final report,
  lanes that finish at the same moment no longer overwrite each other, and the review look stays
  on while a lane is still running, even in a later turn.
- Teammates that are done and waiting for their next message show as `idle`, no longer as
  `blocked` with a "quiet for … wake it?" warning.
- After `/exit` or `/clear`, the ended session no longer lingers on the next session's card.
- Fixed a card the host refused to draw when a skill fired before the session had started.
- Security: lit-hijack captures and lit-typographic-motion asset fetches now connect to the exact
  address the redirect check approved, so a name cannot resolve to a private address between the
  check and the connection.

## 1.0.40 - 2026-10-26

- Security: LitClaude never writes its state files through a symlink. A cloned repository can carry
  a linked `.litclaude` folder, subfolder or state file; the write is now refused instead of landing
  on whatever file the link points at.
- Security: lit-hijack captures and lit-typographic-motion asset fetches check every redirect hop,
  refuse localhost and loopback, link-local and private addresses (and names that resolve to them),
  and stop reading a body once it passes the size cap, whatever length the server declares.
- lit-hijack now fetches `https` only; capture an `http://` page from a saved copy with
  `--kind file --url <url>`. A reuse prohibition on any line of a source now pauses for review.
- The lit-adhd brief redacts before it clips, catches more secret shapes (webhook URLs, URL-form
  environment values, JSON `"api_token": "…"` pairs, keys split by invisible characters), strips
  terminal control characters from commit subjects and plan rows, and shows only this folder's
  sessions when another folder shares its Claude project name.

## 1.0.39 - 2026-10-26

- No question-mark progress anywhere: a gauge is drawn only when both numbers are known. A thread
  with no known total shows an indeterminate pulse and what is known instead (`12 steps · 4m ·
  last: Edit README.md`, or `running 4m`), on the terminal card, the desktop card and in the brief.
  A task the main loop assigns to a lane by owner now counts toward that lane.
- `lit adhd` prints a brief drawn by `litclaude-ai rewind --brief`: a headline with who waits on
  you and the next step, one card per live session grouped by branch and worktree (status badge,
  goal, progress, what was done or what it is doing now, next), ended sessions as one table row
  each, a roadmap of this worktree and recently changed plans (done ✓, now ▶, later ○) and one
  recommended next step in a box, in Korean or English. When nothing can run on `go`, the box
  still names a real step from the records instead of "no next step on record".
- The psychedelic rewind card now lasts while you read the brief, not just while it is collected:
  a `REWIND <<` indicator, the LIT pill, lit-adhd chip and phase labels drawn cell by cell through a
  turning rainbow, a rainbow context bar, rainbow gauges and pulses, and
  sparks on the desktop card too, inside the flash-safety floor and the motion setting. After a
  break the idle card offers `lit adhd`, a new session in a repository with other recent sessions
  suggests it once a day, and lit-handoff and lit-recap point to it.
- lit-pptx, lit-docx, frontend-ui-ux, lit-schematic, lit-diagram-drawer, readme-studio and
  lit-typographic-motion ask you to choose the design first, with their real presets and the
  recommended one first. They skip the question when the prompt names the look or hands the choice
  over, and a non-interactive run takes the recommended option and says so.
- The GitHub READMEs open with a "What you can make" gallery: real outputs grouped by job (draw,
  present, write, build, film, keep track, learn from others), each with the skill that made it
  and, where a session made it, the prompt that was typed.

## 1.0.38 - 2026-10-26

- New `lit-schematic` skill draws real equipment: detailed P&IDs with ISA-5.1 tags, routed
  lines, legends built from the drawing and ISO title blocks; PFDs with stream numbers and stream
  tables; journal apparatus figures at exact column widths with panel labels and
  colour-vision-safe stream colours; and shaded isometric cutaways with non-crossing callouts. A
  QA gate checks overlaps, lines through symbols, dangling line ends, tags, legends, text size and
  colour contrast, and Chrome renders a PDF and a 600 dpi PNG. Start it with
  `/litclaude:lit-schematic`, `lit-schematic`, `$lit-schematic`, or a `lit` prompt that asks to
  draw a P&ID, PFD, cutaway, 공정도, 계장도, 모식도 or 장치도. `lit-diagram-drawer` and
  `lit-scientific-visualization` now hand physical schematics to it.
- New `lit-adhd` skill, with `lit-rewind` as a permanent alias: `lit adhd` briefs you across every recent session of the repository's worktrees (what each was asked, did and waits on, the roadmap with progress gauges, paused work) and offers one next step. The records come from the new read-only `litclaude-ai rewind` collector, which redacts secrets and says `unknown` for anything it could not read. Typing `go` (or `ㄱㄱ`, `진행`) within 30 minutes of the brief continues that step in the same session; a boundary approval still needs `lit approve`.
- When more than one workflow is live, the LIT card lists them as threads, one row each with a stage, a progress gauge and running, paused, blocked, idle or done: a child nested under its paused parent, parallel lanes under a fork line, and other live sessions of the project marked as such, up to four rows plus `+N more` (three lanes always keep their rows under a deeper chain). Every row has a real count: a frame's recorded count, its start-work run, its plan's checkboxes (lit-plan's saved plan carries on to the lit-loop or start-work after it), the goal's criteria or the main loop's todo list; a subagent's own TodoWrite or task list, else its finished steps as `k/?`. Background shells and monitors are threads too, until their notification or TaskStop, and the desktop card draws the same rows.
- New `lit-hijack` skill ports the know-how in someone else's published work (posts, articles,
  threads, repos, gists, PDFs, transcripts) into your own skill, re-expressed rather than copied,
  with a ledger of each source's provenance and a report of what was taken, what was left and the
  exposure. Start it with `/litclaude:lit-hijack`, `$lit-hijack`
  or `lit hijack …` / `lit 하이재킹 …`.
- A per-session workflow stack: a `lit` command typed during a running loop pauses that loop
  instead of replacing it, and the loop resumes at its stage and count when the interjection ends.
  The LIT card shows the paused work.
- Typing the `start-work` command is now the approval for that plan; the separate goal-paste step
  is gone. Another session can read a stale run and take it over. start-work no longer pauses on
  plugin reads, NFD paths or harmless shell shapes, says which Bash shapes run when it refuses one,
  lets `rm` remove a regular file inside the write grant, and quotes the exact complete call once
  every task is checked.
- `lit-pptx` sets every tonality on one slide grid and adds five tonalities: Computational
  Brutalism, Neo-Brutalism, Bauhaus, Riso and Newsroom. A deck asked for by its slide count
  ("덱 10장", "a 10-slide deck") routes to it without a making verb.
- `frontend-ui-ux` locks a house style and checks every build against it, adds the
  computational-brutalism and neo-brutalism house styles, defaults work surfaces to graphite, and
  requires one signature moment per page.
- Rich output is the default. Diagrams, schematics and figures come out layered. Interfaces get a
  second accent and layered craft. Decks get four accent families, hero titles and extra
  decoration. Ask for calm when you want it.
- `lit-typographic-motion` round 3: every film gets a house style, a shot grid and a checked
  storyboard, a story with a hero and the linked product's real assets, a layered score, and rich
  frames by default. There is a GPU 3D route and a Blender rung for high-quality 3D. The master
  limiter keeps the peak through AAC.
- Routing: an interface that shows a schematic ("a dashboard showing the P&ID") goes to
  `frontend-ui-ux`. Korean drawing nouns (배치도, 계통도, 단면도, and 도면 with a drawing verb) go
  to `lit-schematic`. A chart of drawing data stays with the chart route.
- `/litclaude:lit-scientific-visualization` now receives its adapter and canonical source from
  the prompt hook. Before, the command's skill step only reopened the command.

## 1.0.37 - 2026-10-23

- The plugin now ships a listing icon at `plugins/litclaude/.claude-plugin/icon.png`.

## 1.0.36 - 2026-10-22

- Repeating `lit` during active work now continues the current workflow. The new `lit-brainstorm` skill helps shape an idea before implementation, while litgoal and review-work give clearer guidance for setting goals and reviewing completed work. Start-work receives the full request.
- The LIT card now shows status-change toasts, keeps running review lanes visible, and gives the active border a little more light.
- Motion covers can now loop seamlessly with any machine as the hero. Checks inspect the decoded file and catch cover defects; motion audio setup picks a supported Python interpreter. The painted-light recipe keeps its own five-panel base.
- Windows process launches now handle npm and Claude, browser and language-server helpers safely, preserve failure exit codes, and find `ffmpeg.exe`. Office tools select a supported Python, and cover contract errors stop promptly.
- The README artwork and LIT mark now show all seven LitFamily products. The humanizer regression cases also cover seven more mutation-checked pledge examples.

### Previously undated entries: output styles and lit-comprehend

- Add output styles enrollment to the installer: a `chooseOutputStyle` prompt
  (mirroring `chooseHudAccent`) lets users pick `off`, `asd-ste100`,
  `asd-ste100-ko`, `eli5`, or `eli5-ko` on every install run, defaulted from
  the prior choice. The installer writes `settings.outputStyle` clobber-safely —
  skipping the write and printing a note when the field was changed outside
  LitClaude — and tracks `outputStyleChoice`/`outputStyleWrittenName` under
  the `litclaude` settings key for idempotent reinstall defaulting.

- Add the `lit-comprehend` skill, the `/litclaude:lit-comprehend` command, and the
  `lit-comprehend` / `comprehend` / `lit comprehend` / `$lit-comprehend` /
  `$comprehend` hook routes. The trigger surface is deliberately wider than the
  skill id — bare `comprehend` is what users type, the same reasoning that keeps
  bare `recap` routed to `lit-recap`.
- Gate execution instead of narrowing activation: being invoked is not permission
  to build. When the invocation names the file or commit set directly (a path, a
  git range, a branch, a PR) the skill proceeds; otherwise it proposes the scope,
  its countable size, what it excluded, and the rough cost, offers a one-sentence
  answer when the request deserves one, and waits. The proposal is derived from
  `git status` / `git diff --stat` / durable state, never by reading the tree — a
  gate that costs as much as the thing it gates is not a gate.
- Fix a routing defect found while wiring this: `lit comprehend` and
  `litwork comprehend` matched the bare `lit` / `litwork` tokens first and
  activated lit-loop, injecting the wrong skill body. The two-token phrase now
  resolves ahead of the leading-bare check, with a regression test.
- Where `lit-recap` answers *what happened*, `lit-comprehend` builds the artifact
  a reader needs to reason about the work: it anchors on what they already knew
  and explains only the delta, walks the change in conceptual rather than file
  order, ships an interactive micro-world, discloses what is **not** verified,
  and closes with a quiz framed as a speed regulator rather than a grade.
- Bundle `assets/explainer-scaffold.html` so the CSS, diagram components, and
  quiz engine are written once instead of per invocation, plus
  `references/artifact-template.md` and `references/micro-worlds.md`.
- Add `scripts/verify-explainer.mjs` as a real verification gate. It fails a
  phantom code quote, a quote attributed to a missing file, an external resource
  reference, a missing canonical section, an artifact written inside the
  worktree, a quiz option without feedback or with a positional tell, collapsed
  code blocks, and ASCII-art diagrams — the defect classes that leave a reader
  confidently wrong rather than merely uninformed.
- Pin the whole `skills/lit-comprehend` tree in the canonical resource manifest so
  the installer, install-time integrity gate, `doctor`, and package payload
  guard all cover the bundled scaffold and verifier.

## 1.0.35 - 2026-10-19

- The lit-humanizer check now catches a block that keeps saying what something is not. It counts plain negations such as `아님` or `is not` and reworded ones such as `~로 볼 수 없음`, `~와는 다르다`, `~로 읽으면 안 된다` or `does not mean`, per paragraph, list block or table column. Two Korean ones in one block, or three in any language, make the pre-write guard refuse the write and ask for wording that says what the thing is first and gives the caveat once; two in mixed languages stay a warning. Short table cells such as a `해당 아님` status, code, inline code and quotations are left out. The skill and its always-on rule explain positive-first wording with an example.
- An Edit or MultiEdit is now checked against the whole edited file, and only findings on edited lines count. Code fences, quotes and the paragraph break between two edited paragraphs stay visible to the check, so an edit inside a fence or across two paragraphs passes. When the file cannot be read, each replacement is checked on its own. An English negation glued to a Hangul word is ignored.
- A phrase repeated across a document is now tied to the lines it sits on, so an edit that adds a repeat is refused and an edit placed between two existing ones passes.
- A file written outside the folder Claude Code reports as current, for example after a `cd` into a subfolder, is now checked when it belongs to the session's project (from `CLAUDE_PROJECT_DIR`, else the git root, else the current folder). Plans, ledgers and handoffs stay exempt there, and files elsewhere on disk, such as host settings, memory and temporary notes, are left alone.

## 1.0.34 - 2026-10-18

- The README now says in two sentences what adding `lit` to a prompt does, then shows the install command and a first prompt before the demo. It adds who LitClaude is for, a short session sketch taken from the demo and a one-line summary to share. Install switches, card options and maintenance commands are explained first and then listed with when to use each, the stacked bold labels in the requirements section are gone, and the automatic update check is mentioned beside `update`. The npm and Korean pages follow, with the same images, version pins and anchors.
- Leftover notes about the retired skill-hint feature are removed. The privacy page no longer points at its old state folder, and the guard test that keeps the feature gone is renamed with the same checks: no shipped source names it, the prompt hook makes no outbound request and adds no hint line when the old switches are set, and `litclaude doctor` prints nothing about it.

## 1.0.33 - 2026-10-18

- Automatic updates no longer roll back on a slow link. The 18 MB package used to download inside the 30-second install limit, so on a slow connection the install timed out, rolled back and waited a day. The background refresh now downloads a newer version into the npm cache ahead of time, and the install only unpacks it. `litclaude doctor` prints `AUTO_UPDATE` lines that say whether an installed update is already running or takes effect in the next session, what the registry last answered, and one remedy per reason an update did not apply (offline, backoff, install timeout, ownership conflict, opted out, directory marketplace).
- Each prompt route now fits inside what Claude Code shows inline. Claude Code shows a hook's context in full only below 10,000 characters, and a bare `lit` prompt carried about 26 KB, so Claude saw only the first line and a pointer to a saved file. Routes now name the installed `SKILL.md` instead of pasting it, and put the activation, reply language and mode first. A bare `lit` prompt is now about 3 KB, and `lit-plan` and `litresearch` are similar.
- When a request matches no route, the hook now asks Claude to load the matching skill before reading the workspace. The descriptions of `review-work`, `litresearch`, `autoresearch`, `lit-humanizer`, `lit-init`, `lit-plan` and `visual-qa` now say when each one applies, so Claude picks the right one more often.
- The optional Jev skill hint is gone. In a side-by-side test it did not improve results, and in real sessions the model followed none of the skills it suggested. The prompt hook no longer sends anything to TypeSafe, the status line no longer shows a `✦Jev` badge and `litclaude doctor` no longer prints a `Jev skill hint` line. `LITCLAUDE_JEV`, the other `LITCLAUDE_JEV_*` variables and `TYPESAFE_API_KEY` are now ignored, so you can delete them from your shell. Anything left in a project's `.litclaude/jev/` folder is no longer read and can be deleted too.
- New tests cover guard paths that a deliberate break used to leave green: the humanizer guard, the LIT card chip history, the installer and doctor, the version guard and automatic update. Each one fails when its guard is broken on purpose.

## 1.0.32 - 2026-10-17

- The desktop mod card has its look and motion back. 1.0.31 drew it with the app's plain boxes and text to stop it blinking, but that also took away its design and all of its animation. This release restores the animated card from 1.0.30. Its animations now start already visible, so when the app reloads the card after a real change, the card no longer fades in from blank or restarts its border light from the corner. The clock stays off the desktop card, so a running tool alone does not reload it. The terminal and phone cards are unchanged.

## 1.0.31 - 2026-10-17

- In the Claude Code desktop app, the mod card used to blink: every real change, such as a new step, tool or skill, swapped in a whole new page, so the card went blank for a moment and its animations started over. The desktop card is now built from the app's own boxes and text, and a change updates only what moved. It looks the same but no longer animates. The terminal and phone cards are unchanged.

## 1.0.30 - 2026-10-16

- The pre-write guard now refuses more of the lines that tell a reader what a document is not for, such as `This table is not a ranking.` or `이 문서는 제품을 비교하려는 것이 아닙니다.` These forms came from real sessions. Bold-label callouts such as `> **주의:** ...` are now read too, while ordinary quoted text is still skipped. Lines from manuals and lab reports that only look similar stay allowed, and a large flood of matches can no longer push the scan past its limit into an allowed write.
- In the Claude Code desktop app, the mod card was sent again every two seconds while a tool ran, because its elapsed clock changed. The desktop card now leaves the clock out and redraws only when something it shows changes; the terminal card keeps its live clock.

## 1.0.29 - 2026-10-15

- Reports and decks no longer fill up with lines that tell the reader what the document is not for, such as `동일 조건의 독립 성능 비교로 쓰지 않음.` When the model writes one into a file, the pre-write guard refuses the save and the model rewrites it. Three new rules cover Korean self-referencing pledges, repeated disclaimers and the English forms; legal and financial notices, safety warnings and real negative findings stay untouched. The rules finish in milliseconds even on very long runs of spaces.
- The `lit-docx` and `lit-pptx` instructions that taught the habit now ask for a real limit once, as a fact beside the number it affects, with anything about what the document is not for kept in the reply.

## 1.0.28 - 2026-10-14

- A new lit-loop no longer shows every stage of the card's workflow map as done when an older goal in the project had already finished. The finished goal now ends the map only when it finished after the current stage was recorded, so the map follows the work you are doing now; a goal that really finishes still shows done.
- `litclaude-ai` is now on the Bash PATH after a plugin install, so the documented `litclaude-ai litgoal`, `start-work`, `workflow-stage` and similar commands run without the npm package. Other subcommands point you at the npm package.
- The start-work gate lets its own `start-work pause` through when it names an outside target root. The pause records a pending boundary and grants nothing; forbidden actions are still refused.

## 1.0.27 - 2026-10-13

- The lit-loop map now moves when the work happens in the shell. Writing a test with a shell command (`cat > test/…`, `>>`, `tee` or `sed -i`) turns the map to RED, changing a source file the same way turns it to GREEN, and the next test run turns it to VERIFY. A failing test run while the criterion is still pinned also counts as RED, including a bare `npm test` that exits with an error. The card keeps only the stage, never the command or the file names.
- `litclaude-ai install` no longer stops with `INSTALL_OWNERSHIP_CONFLICT` when the Claude desktop app has marked the installed plugin as in use. The app's `.in_use` folder, with its process-numbered entries, is left in place; anything else inside it is still reported.
- The start-work gate lets read-only git through during active work: `git status`, `git diff`, `git log` and `git show`, with any paths they name still checked against the work's grants. Its own lifecycle commands, `litclaude-ai start-work progress`, `complete` and `cancel`, pass too. `node -e` stays blocked, because its script cannot be read as read-only from the command alone.
- The README demo film is retaken: the card's workflow map turns RED on the failing test, then GREEN and VERIFY when the tests pass, and the live step names the running tool and its time.

## 1.0.26 - 2026-10-13

- The LIT card now shows where you are in the LIT workflow. A map row lights the current stage of the running family (interview, plan, work, review, loop, research), and a detail line under it says what that stage is doing: the interview round and ambiguity, whether the plan awaits approval, how many tasks are checked and which comes next, each review lane's verdict. On the right of that line the live step names the tool the main loop is running and for how long, or `thinking` between tool calls, and never shows its arguments.
- The map moves on its own. LitClaude's hooks advance it as lit-plan saves the plan, start-work's tasks are checked, review lanes report their verdicts and a lit-loop criterion goes from RED to GREEN to VERIFY, so the model does not have to report each step. For what the hooks cannot see, such as a loop step or a crucible verdict, the new `litclaude-ai workflow-stage` command records the stage.
- In the Claude desktop app the card is drawn as one picture. The app sets text in a proportional font, which pulled the terminal card apart there, so the desktop and editor surfaces now get the same rows as a single drawing, moving under the same `motion` setting. The terminal keeps the card it had.
- A new `notify` option raises a notification through your own notification channel when LIT work completes or a LIT turn longer than three minutes ends. It is `off` unless you turn it on with `/config` or `litclaude-ai config notify finish`.
- The start-work gate no longer blocks read-only searches. It used to read a grep or rg pattern, a quoted phrase passed to a node script, or `litclaude-ai start-work status` as an unverified path and deny it. Patterns and plain words now count as data, while the searched paths are still checked against the work's grants.
- `litclaude-ai doctor` reports the card options before the Claude validation step.
- The README card pictures are retaken to show the workflow map and the detail line.

## 1.0.25 - 2026-10-12

- The LIT card now moves while LitClaude is at work, so a glance tells you it is busy. The LIT pill and the border slowly glow from pink to flame orange and back, a light passes over the current phase and the skill chips of this request, and a spark runs along the top edge and back along the bottom one. When the turn ends the card goes still again. With the `motion` setting at `subtle` only the glow stays, and `off` keeps the card still.
- The card is wider. It now grows with the terminal up to 120 columns instead of 80.
- The bottom edge shows the weekly usage window next to the five-hour one, as the status line does.
- The installer sets up the Claude desktop app too. The app's Code tab reads the same settings as the terminal but has no editor for the card's options, so the installer now writes the defaults for `motion`, `glyphs` and `band`, keeping any value you already chose. The new `litclaude-ai config` command shows them, and `litclaude-ai config <option> <value>` changes one from a terminal. Uninstall removes only the defaults it wrote that you never changed.
- The README demo film now opens on a title card and names each step with a numbered two-line caption, and the card pictures show the new width and the weekly window.

## 1.0.24 - 2026-10-12

- The LIT card no longer drops to idle while background work is still running. When the main turn ends after starting background subagents or a workflow, the card stays at work and counts the running agents until the last one finishes, and it never reads `DONE` while an agent is still busy. A workflow's agents now count too, and a subagent that finishes in the middle of a turn no longer dims the chips of the request that is still running. An agent that never reports back stops counting after 30 quiet minutes, so it cannot hold the card at work.
- The README shows the LIT card as it really appears: resting before anything runs, at work with the skill's chip lit, and after the turn, when the chip dims into the recent list.
- The README walks through automatic handoff with terminal pictures: turning it on with `lit-handoff auto on 65`, checking and turning it off, the reminder to run `/compact`, and the two shell variables that switch it on before Claude Code starts.
- The install section has a prompt you can paste into a coding agent so it installs LitClaude for you. The agent shows what would change and waits for your yes, runs the doctor, and reminds you to restart Claude Code.
- The office runtime now pins sharp 0.35.5, and the README Studio cover templates use sharp 0.35.5 and source-map-js 1.2.2.

## 1.0.23 - 2026-10-12

- The LIT card above the prompt now stays on screen for the whole session, so you can still see the status after the work ends. It is a small four-row card in the colours of your status line. The top edge names the workflow and the current phase. Below it are the plan, work and review steps with the progress of the plan or goal. Every LitClaude skill that runs gets its own chip, several at once. A chip is bright while its request is running and dims into a recent list when the turn ends. At the bottom are the context use, the five-hour usage window and the Git branch. The card fits narrow terminals by leaving out the least important parts and never wraps. The `band` setting now defaults to `always`; `auto` brings back the old behaviour, and `off` hides the card.
- The status line no longer shows the `🔥 LIT IGNITED · <workflow> 🔥` mark. It took up so much room that the model, context and usage figures were cut off, and the card now shows which workflow is active.
- Project rules now fit in the skill context when LitClaude is installed under a long folder path. Before, a long install path could cut off the first line of a rule or leave the rules out entirely.

## 1.0.22 - 2026-10-11

- The README is shorter for first-time readers. It says what LitClaude does, how to install it and what to type first, and the detailed material now lives in docs pages (guide, skills, Jev, development) in English and Korean. The GitHub page also plays a short film of a real session.
- The status line is more compact and shows the reasoning effort next to the model: `[🔥LIT v…] | O5.5 [xhigh] │ ctx … │ 5h … │ 1w …`. When the context use cannot be read, the line shows `?` where it used to show a made-up number, and long sessions now report their real usage to the status line and to automatic handoff.
- The second status row keeps showing what you typed. After a skill loaded, it used to show the text of that skill.
- On Claude Code 2.1.287 and later, a LIT band sits above the prompt while LitClaude work is active. It shows the phase, a progress bar, the running subagents, gate notices and a short completion moment, and `/lit-evidence` opens a pane with the goal's evidence, the subagents and the gates. The `motion`, `glyphs` and `band` settings control it. Older Claude Code releases keep the existing hooks.
- `litclaude install --icon-font` adds the symbols-only Nerd Font to your user font folder so the band can draw its pills and icons. An interactive install asks instead, with No as the default. Uninstall removes only the font files it added and left unchanged, and doctor reports the font.
- Automatic update now refreshes its own record of the latest version from the session, so new releases arrive without a terminal install, update or doctor run. It skips a version that is already installed and waits a day before it tries a failed version again.
- "Turn notes.md into slides" and similar requests go to the office skills. Before, any `.md` file counted as code documentation and the request fell back to lit-loop.
- Piped output longer than 64 KiB is no longer cut off. `--dry-run` also works after the subcommand, so `uninstall --dry-run` no longer runs a real uninstall, and unknown options are refused before anything runs.
- LitClaude writes a `.gitignore` inside its `.litclaude` folder, so its project state stays out of Git without any change to your own `.gitignore`.

## 1.0.21 - 2026-10-09

- The deck and document looks no longer list settings that nothing applied. The eight deck looks carried entries for chart annotations, image cropping and bleed, letter case, tabular figures and table style names, and the six document looks carried page-fill targets, but the build never read any of them. Those entries are gone, and the reference pages for each look no longer promise them. Decks and documents come out exactly as before.
- The deck check now treats a one-word placeholder term such as "todo", "tbd", "fixme" or "placeholder" as a whole word. A slide that says "Mastodon" or "photodocument" no longer fails the check, while "TODO:", "TODOs" and "(TBD)" still do.

## 1.0.20 - 2026-10-08

- `lit-pptx` now works out who will read a deck and how, then picks one of eight looks before it builds a slide. `ledger` is a dense, number-led review for reading at a desk, `signal` a short pitch with one hot accent, `atlas` a deck carried by pictures, `chalk` a lesson with numbered steps, `paper` a research talk with numbered figures and citations, `gazette` a Korean briefing page, `studio` an editorial grid, and `night` a dark style for a keynote screen. Each look brings its own colours, title positions and page layouts. The older AZURE and plain 4:3 templates still work when you ask for them by name.
- `lit-docx` now picks one of six looks before it writes a document. A short briefing for someone who has to decide gets Brief, a procedure gets Manual, and Report, Proposal, Memo and Journal cover the rest. All six keep a quiet, print-ready page. A journal manuscript can still use the Elsevier, ACS, IEEE, Nature or `korean-generic` profile instead.
- Both skills say in the reply which look they chose, why it fits, and two others that would also suit, so a wrong first guess takes one sentence to change.
- New checks read every slide and every page of the finished file. On a deck they look for empty areas and for a column much shorter than the one beside it. In a document they look for a heading left at the foot of a column or page, a short list split across two pages, a column that stops well short of its neighbour, and last-page columns of uneven length. The build fails until the layout is fixed.

## 1.0.19 - 2026-10-01

- Automatic handoff now finds the handoff it asked for after compaction even when the model formats the marker line, for example as a bullet, in backticks or in bold. A handoff from another session is still ignored.
- An upgrade no longer stops with an ownership conflict when a bundled Python script left a `__pycache__` folder in the installed plugin.

## 1.0.18 - 2026-09-30

- `gpt-6.1-sol` is now the recommended coding-lead alternative, since OpenAI lists `gpt-6-sol` as the previous generation. `gpt-6-sol` still works for anyone who already chose it. Claude Code picks the model and LitClaude sets no OpenAI route of its own, so this shows only in the model notes in the README (English and Korean) and in `docs/agents.md`.

## 1.0.17 - 2026-09-30

- Add automatic handoff, off until you turn it on. `lit-handoff auto on <percent>` (or `LITCLAUDE_AUTO_HANDOFF=1` with `LITCLAUDE_AUTO_HANDOFF_PERCENT`) picks the context percent, from 1 to 99; LitClaude has no built-in number. `lit-handoff auto off` and `lit-handoff auto status` turn it off and show its state, and `litclaude doctor` and the status line (`handoff@60%`) show when it is on.
- When the percent is reached, the Stop hook asks Claude once to write the handoff, and Claude writes the file. Claude Code gives a plugin no way to start compaction, so Claude ends with "Handoff saved. Run /compact now." and you run `/compact`, or you let Claude Code compact by itself. After the compaction, the session start hook reads the handoff back once.
- The README no longer shows the A/B comparison; one run per side was too little to support its verdicts.
- The GitHub pages (English and Korean) now show terminal pictures of what the installer, the session start, the `lit` activation, the status line and `litclaude doctor` print, and a new motion film set in Pretendard, with a Korean version on the Korean page.

## 1.0.16 - 2026-09-30

- The GitHub page (English and Korean) now has a short film about 25 seconds long under "Watch it in motion", and the README was rewritten again in plainer language.
- The GitHub page shows what the optional Jev skill hint looks like on screen when it is on, off or unavailable. Jev stays off unless you turn it on.

## 1.0.15 - 2026-09-29

- `litclaude install` and updates no longer fail with an ownership conflict while Claude Code is using the plugin. Claude Code marks the version it has in use with an empty `.in_use` folder inside the version folder, and LitClaude now leaves that folder out of its ownership check. A file with that name still counts as a change LitClaude did not make.
- README (English and Korean) and the npm install card: rewritten in plainer language, with the reason before the switches. The npm page stays a short install card that links to the full guide on GitHub.

## 1.0.14 - 2026-09-29

- A global `npm install -g` now actually pre-warms the motion runtime. The runtime's `npm ci` inherited the global-install settings that npm gives the postinstall step, and npm refused it; those settings are now dropped for that call and for the office runtime's first-use install.
- HUD: the Jev skill hint now sits right after the model name as `✦Jev` (`O5.5 ✦Jev → lit-humanizer` on a hinted turn, `O5.5 ✦Jev ⚠ key` without a key) instead of at the end of the line, and no longer shows the hint latency. Nothing changes while the hint is off.
- Jev skill hint: when the project's `.litclaude` or `.litclaude/jev` folder is a symlink, the hint no longer reads or writes through it; it stays silent and sends no request.
- Credential redaction no longer treats ordinary prose such as "basic understanding" as a `Basic` credential. A real `Basic` authorization value (base64) is still redacted.
- README (English and Korean): the install section now says that `litclaude install`, and the postinstall step of a global `npm install -g`, download the motion runtime's packages and fonts, and how to skip that.
- README (English and Korean): rewritten to read like a person explaining the tool, with the reason before the mechanism. The GitHub page keeps the full guide, the skills gallery and the A/B results, and now loads its images from the repository, so they show before a release is published. The npm page is a shorter install-first card (`README_npm.md`, `README_npm_ko-KR.md`) that links to the GitHub guide; `prepack` swaps it in and `postpack` puts the GitHub page back.

## 1.0.13 - 2026-09-28

- Add an optional Jev skill hint, off by default. Turn it on by setting `LITCLAUDE_JEV=1` and your own `TYPESAFE_API_KEY` in the environment that starts Claude Code. For a prompt that no route or skill name already covers, the prompt hook asks Jev, TypeSafe's hosted model, which LitClaude skill fits and adds one advisory line naming it; Claude still decides whether to load that skill.
- While it is on, each eligible prompt is sent to TypeSafe (typesafe.ai), cut to 2,000 characters, with home paths, e-mail addresses and token-shaped strings redacted, along with the LitClaude skill names and descriptions. Other text in the prompt, such as a hostname or a customer name, is sent as written. Slash commands, routed prompts and prompts that name a skill are never sent, and no files, tool output or history are sent. Requests are billed to your key, so use a key kept for this feature with a low spend limit.
- A request waits at most 1.5 seconds and the hint stops after 200 requests per session. On any failure the turn continues as before, with one short note the first time in a session.
- The first prompt of each session with the hint on shows one `✦ Jev skill hint ON ✦` line. The HUD status line then ends with `Jev ✓`, adds the skill and latency on a hinted turn, and shows `Jev ⚠ key missing` without a key. `litclaude doctor` reports `Jev skill hint: off`, `on`, or `flag on but TYPESAFE_API_KEY missing`. Unset `LITCLAUDE_JEV` to turn the hint off.

## 1.0.12 - 2026-09-28

- lit-pptx: the confidential stamp falls back to the bundled font.
- The repository no longer carries maintainer-only release tooling.

## 1.0.11 - 2026-09-28

- Replace `lit-korean` with the always-on `lit-humanizer`. It ships English and Korean rewrite references and checks changed text before it is written: high-confidence drafting residue is blocked, warnings stay advisory, and supported Office and PDF files are checked again after they are created.
- Route `/lit-korean` and its older aliases to `lit-humanizer`. An unmodified old copy is removed; a modified one is kept with its provenance and a warning.
- Research, explainer and interface-writing guidance keeps detailed evidence in internal records. A risk that matters to the reader appears once in the reply.
- Add `lit-pptx` and `lit-docx`. A bare `lit` with slide or report wording now produces a `.pptx` (AZURE-PRO with embedded Pretendard by default, four templates, native editable charts, KPI cards, template learning) or a `.docx` (a Korean profile for Korean text, plain or journal profiles otherwise, DOCX/PDF to Markdown, in-place edits). Each file passes a QA gate with rendered pages.
- The office skills install their pinned Node and Python dependencies into LitClaude's own cache on first use, and `litclaude doctor` reports whether they are ready. The runtime pins sharp 0.35.4 and image-size 2.0.4.
- Decks and documents can take their numbers from a small CSV or JSON file named in the frontmatter (`data:`). Totals and shares come from formulas, and declared checks must hold before a file is built.
- The deck and document gates fail half-empty slides, table-only decks, shapes cut off at the canvas edge, empty boxes, `[blank]` placeholders and frontmatter printed as text. Under a bare `lit`, a missing fact becomes a labelled example instead of a question. English decks number captions "Figure N." and "Table N.".
- Add `lit-diagram-drawer` for conceptual diagrams in slides and documents: 61 layout types in light, dark and full variants, draw.io, Mermaid and Excalidraw importers, and checks for geometry, labels, routes, arrowheads, contrast, accessibility and brief coverage. Start it with `/litclaude:lit-diagram-drawer`, a leading `lit-diagram-drawer` or `$lit-diagram-drawer`. PNG and SVG export uses a user-installed agent-browser 0.38.1 or newer and never installs software.
- `frontend-ui-ux` now measures the page it builds. The interface probe checks it at 320, 390, 768 and 1440 px, in dark mode, with reduced motion and at 200% zoom, and saves a screenshot per viewport with its findings. A craft floor and a register of common generated-interface faults load with the skill.
- In lit-loop, litwork, litgoal, native workflow and frontend-ui-ux turns, the Stop hook holds a turn that edited interface files until a clean interface probe run follows the last edit (twice at most, then it warns).
- `frontend-ui-ux` keeps the working content first on screens people work in; the pixel-art profile is only a small accent there. The skill also adds a motion guide for interface animation.
- `browser-drive` accepts `agent-browser` 0.34.0 and newer and labels versions above the verified range `beyond-verified`.
- Add `lit-typographic-motion`, which directs a short film from one request. It starts from a checked treatment, then takes the stage path (a page the model writes, captured frame by frame on a virtual clock) or the type path for films made of words, in 16:9 or 9:16.
- Each film exports a 1080p60 MP4, a preview under 3 MB, a poster and a reduced-motion still. A flash audit withholds every export when it fails. A generated sound bed is muxed by default, and a supplied track is always muxed.
- The Stop hook keeps a film turn open until look rounds on its stills are recorded. `litclaude-ai motion-runtime install` pre-warms the pinned dependencies and fonts (the installer tries it too), `status` reports them, and a render never installs anything. The type engine is adapted from mexicat/pdoom-video (MIT), commit `ca251e3`.
- Both README pages open on the robot motion cover.
- Both README pages show A/B results for ten tasks, with the maintainer's final verdict next to a blind judge's, and a skill table with a snapshot, the route and one line on what each skill produces.
- Research requests that end with `lit`, Korean ones included, now reach `litresearch` instead of `lit-loop`.
- Replies use the prompt's language even though the activation context is English.
- `litresearch` follows a source's pointer to the detail before it reports a gap.
- When the session's working directory has been deleted, the start-work check runs at the project root instead of denying every tool.

## 1.0.10

- Show the static robot family cover image directly under the motion hero in both README pages instead of hiding it behind a "View the static cover" / "정지 표지 보기" link, and remove the now-duplicate copy that lived further down near the LITFAMILY/Links section.

## 1.0.9

- Add README Studio with visual decoration patterns, cover depth, and a bounded multi-round design interview.
- Move new LitClaude OpenAI planning, review, lead, and helper routes to the GPT-6 family defaults.
- Align the English and Korean README pages to the family layout and pin npm-served asset URLs to this package version.
- Compare the ignition mark after stripping terminal color so the activation test checks visible text across styles.

## 1.0.8

- Paint the activation logo and its `🔥 LIT IGNITED · <discipline> 🔥` label with a bold truecolor gradient that runs from ignition orange through the HUD hot pink to electric cyan. The hook sets the colour depth itself because its output is always piped, so terminal detection cannot drop it to monochrome; `NO_COLOR` still prints plain text, and the reply line the model is asked to print stays free of escape codes.
- Show a bold, ignition-orange `🔥 LIT IGNITED · <discipline> 🔥` mark in the HUD status line whenever the prompt hook activates a LitClaude discipline. The prompt hook records the selected discipline per session under `litclaude-hud/` in the per-user temp directory (`LITCLAUDE_HUD_STATE_ROOT` overrides it; the repository state root and home directory stay untouched), and the HUD reads that record back, so the mark reflects the hook's decision rather than model output. Turns without an activation clear the record and the mark disappears.
- Ask model replies to start with `🔥 **LIT IGNITED · <discipline>** 🔥`, while hook messages and the HUD render the same activation mark without Markdown.

## 1.0.7

- Add the animated cover to both README pages, with a static cover for reduced-motion settings.
- Remove automatic skill review. It never completed a review in practice; existing .litclaude/pending-review.json and .litclaude/skill-loop-state.json files are inert and may be deleted. No other state is affected.
- Refuse npm publish when the test suite fails.
- Anchor project state at the repository root so sessions started in subdirectories no longer create another .litclaude/ directory. Existing directories stay where they are.

## 1.0.6

- Start UserPromptSubmit and SessionStart hook marks on their own line so Claude Code's host prefix does not misalign the artwork.

## 1.0.5

- Ignore host-generated task notifications and system reminders during prompt activation while preserving routes for genuine user text.
- Make scaffold-plan's paired-write cleanup tolerate transient sibling-draft churn without reporting refusal after a plan was written, while retaining replacement detection.

## 1.0.4

- Keep managing a native `litclaude@litclaude-ai` registration after a host rewrite
  of `installed_plugins.json` drops `installedBy` and `enabled`. Such installs of
  0.4.6 stopped with `INSTALL_OWNERSHIP_CONFLICT: native registration`; a different
  `installedBy`, extra keys, other scopes and unowned paths are still refused.

## 1.0.3

- Restore the original colored HUD as the default: with `LITCLAUDE_HUD_APPEARANCE`
  unset, model, context, usage, reset and Git text carry the accent again, usage
  percentages are colored by level, and the brand uses the neon gradient.
  `light` and `unknown` keep the default-foreground text introduced earlier.

## 1.0.2

- Accept a pristine install of the registry-published `litclaude-ai@0.4.6` as a
  migration baseline. 1.0.1 pinned digests from a locally rebuilt 0.4.6, so every
  published 0.4.6 installation stopped with `INSTALL_OWNERSHIP_CONFLICT`.
- Add a regression test that installs the published 0.4.6 tarball and upgrades it.

## 1.0.1

- Ship the landing cover, wordmark, clay mark and badges in the package and
  serve the bilingual README images from jsDelivr so they render on npmjs.
- Tighten the README safety notes.

## 1.0.0

- Prepare `@litfamily/litclaude` as the scoped major-version package, retaining
  the `litclaude` and `litclaude-ai` executables and native Claude plugin identities.
- Carry forward verified published-package migration, modified/foreign payload
  refusal, newer-active installation protection, and guarded update rollback.
- Align package, plugin, MCP, current documentation and release assertions;
  preserve historical migration baselines and unrelated example/fixture versions.
- Integrate the Ignition cover built from explicit vector geometry and outlined
  type, with a matching WebP fallback. Keep installation commands in editable
  bilingual README text.

### Included preparation

- Refuse older installer commands against newer active plugin, marketplace,
  current-pointer, or managed HUD state before writes; retain inactive caches.

- Prepare the scoped `@litfamily/litclaude` npm package with the existing
  executable aliases and native marketplace/cache identifiers. Scoped update
  checks reject legacy package metadata and retain native rollback paths.
- Refuse installer replacement or removal of modified or foreign payloads, preserve
  user HUD changes, and allow receipt-less migration only from the verified baseline.
- Add the native repository marketplace, explicit package-name migration notes,
  contribution/support/security/conduct guidance, issue and pull request templates,
  and source-grounded privacy documentation. This preparation retained the then-current release version.

- Add the approved Ignition cover as repository artwork and reorganize the bilingual
  README around installation, first use, routes and safety,
  with operational reference kept in expandable sections. Archive obsolete cover
  sources outside the product root; exclude repository covers and the release
  checklist from npm payloads.
- Apply the installer no-escape policy to progress, frame colors, HUD previews,
  and prompts, including empty CI/NO_COLOR values and dumb/non-UTF-8 terminals.
  Preserve explicit choices and static progress when terminal styling is disabled.
- Keep SessionStart ignition in the authoritative rules project root when cwd
  changes between nested directories and the root. Preserve invalid/symlinked
  cwd and state rejection without creating nested fallback receipts.
- Initially replace the CLI and README wordmark with the historical round6 LIT banner and
  product lockup, with ember-gradient letters, maroon block shadows, 256-color
  fallback, and plain text for non-UTF-8 or dumb terminals. Keep the install-plan
  frame and add `--help`. Respect NO_COLOR, piped output, JSON, and CI.
- Render a standard mark once per session through the SessionStart system message
  and an ignition mark with the discipline on prompt activation. Preserve the session
  receipt across resume and compaction. Model replies begin with exactly one
  `🔥 **LIT IGNITED · <discipline>** 🔥` probe line; the model does not redraw the harness logo.
  Refresh skill-resource pins and verify runtime closures before the major version transition.

- Rename skills: `hyperplan` → `lit-crucible`, `init-deep` → `lit-init`,
  `git-master` → `lit-commit`, `teammode` → `lit-team`, `remove-ai-slops` →
  `lit-burnoff`, `ai-slop-remover` → `lit-burnoff-file`,
  `korean-ai-slop-remover` → `lit-korean`, and `programming` → `lit-code`.
  Rename agents: `prometheus-planner` → `lit-planner`, `boulder-executor` →
  `lit-executor`, and `oracle-verifier` → `lit-verifier`. Remove the
  `dynamic-workflow` command; its typed-word alias routes to `lit-loop`.
  Keep old typed names and the two existing renamed slash commands as redirects
  for exactly one release, with one deprecation note; remove aliases in the next
  minor. Install/update replacement removes old skill directories from the active
  managed payload. Refresh resource pins and use a neutral debugging-agent example.
  Preserve saved verifier receipts without allowing alias names to count as
  independent reviewers. Keep live sibling freshness probes opt-in; local gates still check the committed
  parity manifest. The preparation retained the then-current package and plugin versions.

## 0.4.6 - 2026-09-03 — reader-facing communication boundary

- Add request-scoped `reader`, `technical`, and `audit` communication modes across
  Claude-native skills, commands, agents, hook context, child returns, and parent
  synthesis. Reader mode is the default and keeps result, material risk, required
  action, and explicitly requested detail while suppressing routine operational noise.
- Preserve detailed execution-plane records, evidence, ledgers, checkpoints, review
  packets, handoffs, and protected installer, doctor, status, debug, JSON, and audit
  outputs. Add contract and real-surface coverage without weakening verification.
- Keep enforcement honest: Claude Code exposes no supported final-response or
  child-result interceptor, so generated prose follows the native prompt contract
  advisory path rather than a generic scrubber or streamed-output rewrite.

## 0.4.5 - 2026-09-02 — vendored-corpus companions and Skill-id namespace

- Record Claude Code plugin-namespaced Skill tool ids (`plugin:skill`) as the
  unprefixed skill id so skill-loop consultations match `SKILL_ID`.
- Count vendor license, provenance, and NOTICE companions in family
  payload-parity so packed skills keep the material they name after the
  sibling vendor-layout moves.
- This is a local release candidate only; no publish, tag, or push was performed.

## 0.4.4 - 2026-09-02 — inode-reuse hardening and Linux rotation safety

- Bind regular-file reads and state transitions to ctime/birthtime-aware identities,
  and quarantine/content-check destructive cleanup across owner locks, rule/session/team
  state, skill-loop records, knowledge, observer, review, and scaffold paths. Add
  deterministic inode-reuse regression coverage for the affected readers and cleanup.
- Make directory pins Linux-safe: directory identity excludes mutable child-driven ctime
  and retained descriptors are compared with final pathname samples. Quarantine short-lived
  scaffold locks so a legitimate next owner can rotate in without being mistaken for residue.
- Keep browser-drive teardown fail-closed around process-group reuse while accepting
  already-gone or non-owned groups, and add regression coverage for concurrent observer
  first-use writers and normal rotation. Regenerate canonical resource hashes for the
  changed runtime assets so installer integrity checks cover the hardening.
- During convergence, three Linux-only false-denial cases were captured and resolved:
  directory ctime churn, process-group ID reuse, and lock rotation. Regular files pin
  ctime/birthtime; directories do not, because child creation legitimately changes
  directory ctime. This is a local release candidate only; no publish, tag, or push
  was performed.

## 0.4.3 - 2026-08-31 — packed-payload integrity and channel routing

- Add packed-payload substance, cross-product parity, and referenced-path checks so
  installed skills cannot silently lose the material they reference.
- Route post-compact rule re-injection through the channel Claude Code actually reads,
  so compacted sessions receive the intended rules again.
- Refresh the canonical legal attribution metadata without changing the four upstream
  attributions it records. This is a local release candidate only; no publish, tag, or
  push was performed.

## 0.4.2 - 2026-08-30 — coordinated major-update-v2 patch release

- Require `lit-plan` to persist `plans/<slug>.md` with executable checkbox tasks
  before a planning turn ends; approval gates execution after the plan exists.
- Add the shared installer frame, `--yes` path, and explicit host-owned model
  selection notice while preserving Claude's host routing authority.
- Remove the retired handoff name from model-facing guidance and keep the
  native handoff route available without a legacy user-skill path.
- This is a local release candidate only; no publish, tag, or push was performed.

## 0.4.1 - 2026-08-29 — approval-gated skill learning loop

- Observe validated skill consultations, bounded user corrections, tool
  iteration signals, and coverage gaps without persisting raw transcripts. A
  detached Stop review may queue at most three schema-valid pending proposals;
  it never applies them.
- Add explicit list, apply, reject, rollback, and curator commands. Apply is the
  only approval transition and may mutate only project
  `.claude/skills/<name>/SKILL.md` packages marked
  `litclaudeAgentGenerated: "true"`; bundled and unmarked user skills remain
  protected.
- Record exact before/after snapshots in the project-local decision ledger and
  content-addressed blob store. Rollback uses ownership, identity, and byte
  checks and fails closed on conflicts.
- Add a deterministic SessionStart curator for projects that already have
  skill-loop usage state. The default seven-day/two-hour schedule marks
  eligible skills stale after 30 days and archives them after 90 days only
  after backup; deletion, consolidation, and automatic apply remain disabled.
- Pin the complete skill-loop runtime and observer resources in the canonical
  manifest, keep local `.litclaude` state out of the package, and reject
  unpinned bundled-skill payload additions.

## 0.4.0 - 2026-08-27 — output-channel enforcement

- Add a standalone `#contract.output_channels` declaration to every shipped
  skill contract, with the byte-budgeted `frontend-ui-ux` and `visual-qa`
  declarations kept in their lazy `references/complete-contract.md` files.
- Enumerate the complete skill corpus in the documentation gate and enforce the
  five allowed artifact genres and their exact limitations-channel mappings.
- Add Claude-native `PostToolUse` hedge feedback. Claude Code can return
  model-visible `additionalContext` after a successful write, so the guard
  resolves the active skill's declared genre and inspects only bounded explicit
  write content from the host event. It never opens an artifact path, and asks
  for a revision when a client deliverable leaks absent-evidence or limitation
  prose.
- Record the validated scope honestly: two isolated A/B experiments found no
  measurable behavior change from the contract prose alone. The declaration is
  machine-readable metadata consumed by the guard; this release does not claim
  that the prose itself makes the model write cleaner documents.

## 0.3.48 - 2026-08-26 — version alignment

- Align the package, plugin manifest, MCP server, README surfaces, release
  checklist, and exact-version fixtures at `0.3.48` for G20 slice 19.

## 0.3.47 - 2026-08-23 — frontend, browser, and observer surfaces

- Add the frontend/UI/UX and Visual QA `litfamily.design-contract/v1beta2`
  surface with optional bounded `taste` dials for `variance`, `motion`, and
  `density`. Keep v1beta1 as an explicit compatibility input, and reject
  unknown fields or invalid taste values.
- Add the `browser-drive` capability probe. It reports a verified driver or a
  named blocked state, never substitutes a fetch, and never installs a driver.
- Add `skill-observer` proposal storage under
  `.litclaude/skill-observer/observations.jsonl`. Records remain bounded and
  carry `applied: false`.
- Harden secret redaction, path ownership, timeout cleanup, and fail-closed
  persistence checks across the observer and browser probe surfaces.
- Extend canonical resource, schema, focused test, and package coverage for
  the shipped assets.

## 0.3.46 - 2026-08-16 — ready-to-paste native `/goal` guidance

- Add structured `READY_TO_PASTE` guidance for unavailable native goal binding,
  including one bounded `/goal` condition that the user can submit manually in
  the current Claude Code session.
- Keep automatic slash-command submission unavailable and redact shell-like
  objective fragments before they reach hook context.

## 0.3.45 - 2026-08-15 — documentation surface refresh

- Simplify the English and Korean README guides and pin their packaged cover
  links to the exact release version.
- Keep the release, manifest, installer, and MCP version checks aligned at
  `0.3.45`.

## 0.3.44 - 2026-08-14 — provider-free activation speed guards

- Add provider-free activation and cache measurement contracts with deterministic
  pack and portable-surface coverage.
- Serialize the aggregate test runner to avoid source-root pack/portable races.

## 0.3.43 - 2026-08-12 — advisory evidence review guidance

- Add advisory evidence review guidance to the `frontend-ui-ux` skill.
- Add package resource and documentation coverage for the new guidance.

## 0.3.42 - 2026-08-11 — reviewed local Wikify knowledge

- Add LitClaude-native Wikify capture, save, review, query, and configuration
  flows through the CLI, command route, prompt hook, and MCP tools.
- Store bounded structured claims in the project-local knowledge ledger. New
  claims remain `review-needed`, and queries inject only accepted relevant
  claims with local provenance, bounded output, and fail-closed persistence.

## 0.3.41 - 2026-08-09 — foreground automatic updates

- Add a default-on SessionStart update barrier that installs an exact stable
  package candidate only after a cached check, runs doctor/version verification,
  records a transaction receipt, and fails closed when rollback is unknown.
- Keep the detached notifier cache-only, with sanitized npm environment,
  bounded locking, recursion/opt-out guards, and the documented
  `--no-auto-update` escape hatch.

## 0.3.39 - 2026-08-04 — executable plan validation

- Require planner handoff to use a generated plan that passes
  `PLAN_STRUCTURE_PASS`, and make start-work reject fresh initialization or a
  stale replay when the plan has zero executable top-level checkbox tasks.
  Rejection occurs before durable state creation or replay ledger
  reconciliation, with generated-plan-to-start-work contract coverage.

## 0.3.38 - 2026-08-02 — figure output safety

- `lit-scientific-visualization` now requires an explicit, user-approved output
  path and forbids overwriting a figure the task did not create. The immutable
  vendor examples it defers to save to fixed names (`figure1.pdf`, `figure1.png`,
  `multi_panel.pdf`), and figures are written through Bash rather than the file
  tools, so the harness read-before-write guard never sees them — copying an
  example literally could clobber a file in the user's working directory.

## 0.3.37 - 2026-07-29 — canonical frontend corpus and workflow families

- Ship the exact canonical frontend library with byte-pinned manifests, legal
  companions, independent commitments, bounded reads, and source-to-tar payload
  verification while retaining the independent normalized design dataset.
- Add Claude-native `autoresearch`, `autoconference`, and `wikify` skills and
  command routes for their supported modes, including an explicit blocked state
  when root multi-agent capability is unavailable.
- Bind the three workflow-family adapters and their complete source closures to
  canonical manifests, immutable commitments, installed integrity checks, and
  package-payload verification.

## 0.3.36 - 2026-07-28 — G8 UI/UX capability and evidence hardening

- Promote the beta Design and Evidence schemas to runtime authority while
  retaining alpha inputs as migration-only.
- Bound natural-language UI/UX hook context with lazy contract documents and
  require contract-bound route, state, and viewport PNG inventory.
- Fail closed when renderer, auth, reviewer, or cleanup capabilities—or evidence
  freshness and root provenance—cannot be proved, with schema/runtime parity and
  adversarial real-surface coverage.

## 0.3.35 - 2026-07-26 — parity runtime release preparation

- Restore and enroll the complete `litwork`, rules-engine, plan-scaffolding,
  litgoal-drift, structural-search, comment-checker, and teammode surfaces.
- Resolve plan scaffolding from the installed plugin root while keeping the
  source-checkout command as a thin compatibility entrypoint.
- Track the nine release tests that exercise those surfaces while keeping local
  evidence and the litgoal autoloop test intentionally ignored.
- Extend canonical resource integrity and the isolated installed tamper probe to
  the new executable skill/runtime assets, including the teammode CLI, rules
  engine, installed scaffold executable, restored litwork body, and
  added-comment extraction runtime.
- Make `litwork`, `structural-search`, and `teammode` public skill inventory entries.
  Permission modes mutate global Claude settings `permissions.allow` and
  `permissions.deny`, preserve pre-existing entries, ownership-track only entries
  LitClaude inserted, and remove only those inserted entries on mode change or
  uninstall.

## 0.3.34 - 2026-07-25 — evidence-first UI/UX and visual QA

- Add the packaged `frontend-ui-ux` design-intelligence workflow with a
  2,277-record offline dataset, pinned source manifest, provenance and license
  records, a strict Design Contract schema, and bounded retrieval/import tools.
- Add strict visual evidence and independent-review schemas, bounded PNG and
  TUI analyzers, honest capability blockers, zero smoke review receipts, and
  exactly two independent receipts for full and reference-fidelity runs.
- Enroll both skills through the canonical catalog, CLI, doctor, installer,
  package guards, and adversarial scenario tests; prevent blocking P1 findings
  from retaining `PASS`, keep reviewers read-only, and bound TUI captures to
  1 MiB and 4,096 lines.
- Ship sixteen hash-pinned interface reference documents: fifteen design
  decision documents under `frontend-ui-ux/references`, each reachable from a
  router table in its skill entrypoint, and a per-channel capture playbook
  under `visual-qa/references`. `npm run validate:plugin` now emits
  `SKILL_REFERENCE_ROUTER_PASS` and fails when a shipped reference is not
  reachable from its own entrypoint.
- Give the visual evidence lane its own copy of the Design Contract schema and
  an independently written shape validator, so the evidence runtime imports
  nothing from a sibling skill and a manifest stays checkable from whatever
  subset of the package a caller installed. The two implementations agree
  across the strict contract corpus; coupling between lanes is by contract
  hash and evidence schema, never by skill name.
- Split future-dated evidence out of staleness as `BLOCKED_EVIDENCE_FUTURE`,
  add `BLOCKED_RENDERER_OWNERSHIP_UNVERIFIED` for a capture environment that
  names no verified renderer or process owner, and make an honest incomplete
  cleanup representable as `BLOCKED_CLEANUP_INCOMPLETE` instead of a schema
  error. A cleanup status that contradicts its own resource list stays a
  `CLEANUP_INCOMPLETE` failure. Review failure remains `FAIL`; only an absent
  capability is `BLOCKED`, and `BLOCKED` continues to outrank `FAIL`.
- Rewrite both interface skill entrypoints as dense host-native contracts with
  invocation and selection rules, prerequisites, explicit non-goals, inert-data
  trust boundaries for reference and user-supplied text, manual QA steps,
  cleanup and handoff rules, and real install-verification output.

## 0.3.33 - 2026-07-24 — update notice and installed catalog verification

- Add a nonblocking npm update notice for interactive `install`, `update`, and
  `doctor`, backed by a strict product cache, atomic concurrent reservation,
  and bounded official registry refresh. Attempt timestamps throttle successful,
  offline, failed, and interrupted checks for 24 hours without discarding the
  last trusted result; stale trusted results may still notify, while future or
  noncanonical timestamps fail safe. Transition/recovery mutex ownership and
  per-attempt generation fencing prevent stale takeover or late-worker cache
  overwrite. CI/JSON/dry-run/non-TTY and environment opt-outs remain authoritative.
- Preserve the installed permission mode and HUD accent during an optionless
  reinstall while retaining explicit overrides.
- Make source doctor, install verification, installed doctor, and Claude plugin
  details share the exact canonical skill catalog. Missing installed skill
  payloads now fail with `DOCTOR_FAIL`, and packed-install corruption coverage
  proves the user-facing doctor cannot report success for an incomplete catalog.
- Add a narrow native `/goal` capability matrix for user/Remote Control,
  SDK-owned, separate print, and already-open TUI session boundaries without a
  plugin runtime bridge, including minimum client, workspace trust, policy/hook,
  and SDK-advertised command prerequisites.

## 0.3.32 - 2026-07-23 — bounded-authority start-work lifecycle

- Added a code-owned schema-3 start-work runtime with canonical authority roots,
  semantic grants, monotonic revisions, idempotency, lock ownership, and durable
  ledger reconciliation.
- Enforced active authority through Claude Code PreToolUse, exact single-use
  UserPromptSubmit resume grants, and fail-closed forbidden release boundaries.
- Bound root sessions, subagent lanes, Claude-owned worktrees, fenced-safe plan
  progress, and bounded Stop continuation receipts into completion checks.
- Kept zero-dependency CI executable without lockfile-only npm setup, made Stop
  re-entry non-blocking with fresh normal-event progress checks, and made invalid
  no-state resume attempts side-effect-free.

## 0.3.31 - 2026-07-22 — litgoal lifecycle and visual QA hardening

- Made duplicate litgoal creation byte-preserving, required explicit replacement
  for a different active objective, and rejected completion with empty criteria.
- Made all-pass autoloops complete and disarm durably with idempotent completion
  receipts, repairable ledger writes, and fail-open preservation of corrupt counters.
- Clarified visual QA backend ownership, authentication boundaries, bounded waits,
  advisory metrics, blocked states, and observed cleanup receipts.

## 0.3.30 - 2026-07-19 — LitResearch scientific records and public-reader hardening

- Added root-owned append-only claim/evidence records, bounded expansion and
  sequential fallback, DOI normalization, PDF byte proof, and separate
  metadata/acquisition/conversion/review states to LitResearch.
- Hardened public reads with connection-pinned DNS validation at every redirect,
  broader private-address rejection, inert-content receipts, content proof, and
  deep source-secret redaction.
- Removed installed CLI and MCP environment bypasses for private destinations
  and expanded invocation, package, reader, and security regression coverage.

## 0.3.29 - 2026-07-18 — bundled handoff and scientific visualization

- Bundle the approved exact-source `022_handoff` and
  `045_scientific-visualization` corpora with their licenses, provenance,
  scripts, assets, and canonical-source integrity records.
- Add Claude-native command and exact-bare prompt-hook routes for `handoff` and
  `lit-scientific-visualization`, including visible route-specific
  `🔥 LITBURN IGNITED` banners and inert near-miss handling.
- Verify installed-package skill discovery, immutable payload checks, script and
  asset path resolution, and honest read-only dependency diagnostics for the
  scientific visualization workflow without silently installing Python packages.

## 0.3.28 - 2026-07-14 — explicit start-work activation

- Require the `$start-work` shorthand and natural `lit start work` activation
  to be leading command phrases without changing other dollar routes.
- Keep diagnostic prose, copied blockquotes, and explanatory mentions of
  `$start-work` or `lit start work` inert while preserving explicit dollar,
  bare, natural, and native slash start-work routes.

## 0.3.27 - 2026-07-12 — structured interactive installer

- Present interactive installs as five persistent, numbered Claude-native
  stages with purpose and target details plus a live spinner during filesystem
  work.
- Add explicit `PREPARING INSTALL`, successful `INSTALL RECEIPT`, and failed
  `INSTALL STOPPED` summaries without changing dry-run or deterministic
  non-TTY `INSTALL_STEP` behavior.
- Respect `NO_COLOR`, retain CI-safe output, and verify the installed payload,
  Claude plugin registry, and compatibility pointer before reporting success.

## 0.3.26 - 2026-07-11 — planning quality and orchestration safety

- Make `lit-plan` checklist depth adaptive: one bounded objective, explicit
  non-goals, resolved or gated unknowns, Action/Output/Verification items,
  decision branches, proportionate evidence, and a replayable DoneClaim.
- Add `review-work` plan-review mode with scope, objective-achievability,
  checklist-atomicity, evidence, failure, and cleanup audits while preserving
  the completed-work 5-lane review and the planning-only no-implementation
  boundary.
- Harden orchestration readiness against disabled or malformed user, project,
  and managed-policy settings; remove delegation from the standalone planner
  and document bounded workflow lifecycle and cleanup behavior.

## 0.3.25 - 2026-07-09 — portable and public-read release prep

- Prepare `litclaude-ai@0.3.25` after aligning installed portable details,
  `public-read`, `litgoal status --json`, evidence wording, and release docs for
  manual npm publication.
- Preserve local `HANDOFF_litclaude.md` continuation state outside product
  commits.

## 0.3.24 - 2026-07-08 — auxiliary skill inventory and advisory probes

- Prepare `litclaude-ai@0.3.24` after aligning public auxiliary skill inventories for `frontend-ui-ux`, `git-master`, `lsp-setup`, and `visual-qa` without adding slash-command routes.
- Add non-mutating advisory probe coverage for shipped LSP setup and visual QA helper scripts while preserving local `HANDOFF_litclaude.md` state outside product commits.

## 0.3.23 - 2026-07-08 — full lit-family clean-room release prep

- Prepare `litclaude-ai@0.3.23` for npm publication after extending bare lit-family prompt-hook routes to inject the installed `SKILL.md` body.
- Keep the safe natural-language `lit start work` BLOCKED handoff while explicit bare skill routes carry full prompt context.

## 0.3.21 - 2026-07-07 — full bare skill-body routing

- Inject bundled `SKILL.md` bodies for bare `hyperplan`, `litresearch`, `lit research`, `init-deep`, and explicit `$start-work` prompt-hook routes so activation carries the same substantive skill contract as the installed payload.
- Add `/litclaude:init-deep` command coverage while preserving slash-command, code-span, fenced-code, near-miss, and natural-language `lit start work` BLOCKED handoff guards.

## 0.3.20 - 2026-07-07 — bare hyperplan prompt routing

- Route bare `hyperplan` prompts into the planning-only Hyperplan surface while preserving slash-command, code-span, fenced-code, and near-miss trigger guards.
- Align README release badges, install examples, and release wording with the published `litclaude-ai@0.3.20` package.

## 0.3.19 - 2026-07-05 — hyperplan adversarial planning skill

- Add the `hyperplan` skill for planning-only adversarial critique before implementation: independent read-only lanes, cross-review, defense/refinement, surviving insight bundle, and `lit-plan` handoff.
- Keep the workflow as a planning surface only: no file edits, no command execution beyond read-only inspection, and no implicit transition into implementation without a separate approved plan.

## 0.3.18 - 2026-07-04 — read-only lit-recap session recap

- Add the `/litclaude:lit-recap` command and `Skill(lit-recap)` for a read-only session recap: Korean-default fixed section headers with a `## ⚡ 요약` digest on `--brief` / `짧게` and an English body on request (`--en`).
- Route bounded hook triggers `lit recap`, `litrecap`, `recap`, `리캡`, and `$lit-recap` to the recap contract while rejecting near-miss substrings (`recapture`, `recaptcha`, `리캡처`), code spans/fences, and slash-command mentions.
- Keep recap activation side-effect-free — no ledger writes, no file creation, no mutating `litgoal` subcommands — and document the trigger surface in `docs/hooks.md` and both READMEs.

## 0.3.17 - 2026-07-01 — native `/goal` worker launcher

- Add `litgoal native-worker` as a dry-run-first launcher for a separate Claude Code print/background worker whose first prompt is `/goal <condition>`.
- Require explicit `--execute` before spawning `claude`, reject malformed or secret-like conditions, avoid shell interpolation, and propagate child worker failures.
- Document the capability boundary clearly: this does not arm an already-open TUI, does not inject tmux keystrokes, and does not mutate private transcript metadata.

## 0.3.16 - 2026-06-27 — WSL2 HUD gradient hotfix

- Restore truecolor neon gradient rendering for WSL2/Windows Terminal status lines when Claude Code drops `WT_SESSION` before invoking the HUD command.
- Keep the 256-color bright-magenta fallback for terminals without truecolor signals.

## 0.3.15 - 2026-06-26 — Korean AI-slop remover workflow

- Add `/korean-ai-slop-remover` as a Claude Code-native Korean prose polishing command with strict multi-agent routing from day one.
- Ship Korean style analysis, prose editing, meaning-preservation audit, native-flow review, and polish orchestration agents.
- Add the `korean-ai-slop-remover` skill references for fidelity checks, rewrite rules, and Korean style patterns while keeping the package surface free of upstream-port trace names.

## 0.3.14 - 2026-06-26 — litresearch activation polish

- Add bare `litresearch ...` prompt-hook activation while preserving slash/code/substr false-positive protections.
- Clarify read-only/no-write/transcript-only behavior before creating `.litclaude/litresearch/<slug>/` journals.
- Separate guaranteed JS-only public-source reader surfaces from host-dependent `Workflow`, `/deep-research`, browsing, and subagent orchestration.

## 0.3.13 - 2026-06-23 — public-source reader runtime

- Add a JS-only public-source reader core under `plugins/litclaude/lib/public-source-reader/` with http(s)-only validation, private/local target blocking, direct public fetch, metadata/OGP/JSON-LD extraction, text extraction, route evidence, and safe auth/paywall stop reasons.
- Add `litclaude public-read <url-or-query> --json` for machine-readable public-source reads without requiring Python, browser automation, credentials, or auto-installed dependencies.
- Expose MCP `public_source_read` so litresearch and external MCP clients can call the same guarded runtime surface.

## 0.3.12 - 2026-06-23 — resilient public-source research routing

- Add `lit search` and `lit query` natural-language routing to litresearch while preserving slash/code/near-miss trigger safety.
- Harden litresearch and librarian lanes with public API/feed preference, validator-first retrieval checks, compact route traces, metadata fallback, prompt-injection quarantine, and honest auth/paywall/private-data stop reasons.
- Add an A/B retrieval check so enhanced public-source retrieval is kept only when it improves evidence quality over the baseline search/fetch path.

## 0.3.11 - 2026-06-21 — native goal/workflow/team route hardening

- Add honest native `/goal` binding guidance with degraded-mode `BLOCKED:` fallback when Claude Code exposes no supported programmatic goal surface.
- Add safe natural-language workflow/team routes (`lit workflow`, `lit ultracode`, `lit team`) with disabled-surface gates and no phantom launch/spawn claims.
- Preserve slash/path false-positive protections and natural-language `lit start work` handoff safety.

## 0.3.10 - 2026-06-20 — build-decision gate and reuse self-review

- Add a pre-write minimum-first build-decision gate and a necessity/reuse self-review to the
  programming skill.

## 0.3.9 - 2026-06-19 — hook activation and mode-discipline parity

- Port the LitOpenCode v0.1.17 workflow contract into Claude Code-native surfaces without copying
  OpenCode-only hooks or permission objects.
- Rework `UserPromptSubmit` activation so natural language routes `lit`, `litwork`, `lit plan`,
  `lit review`, `lit research`, `lit goal`, and `lit start work` to distinct mode contracts while
  ignoring slash commands/mentions, code spans/fences, substrings, and compound tokens.
- Add safe natural-language `lit start work` behavior: the hook emits a `BLOCKED:` handoff that tells
  the user to run `/start-work` or `/litclaude:start-work` instead of pretending a prompt hook can
  switch Claude Code agents.
- Strengthen prompt contracts across lit-loop, lit-plan, start-work, review-work, litresearch, and
  litgoal; document primary order as `lit-loop`, `lit-plan`/`prometheus-planner`, then
  `start-work`/`boulder-executor`.
- Add installer permission preferences (`safe`, `balanced`, `yolo`) as Claude-native recorded
  settings. Balanced records routine automation preference while preserving dangerous-shell deny
  boundaries and planner read-only safeguards.

## 0.3.8 - 2026-06-16 — sibling-parity skill depth + goal/workflow feasibility reflection

- **Deepen eight skills to sibling parity.** A cross-sibling audit found several skill prompts were
  materially thinner than their counterparts. Re-authored brand-clean, in LitClaude's own Claude Code
  idiom (no foreign naming):
  - `refactor` (73 → ~437 lines) — a phased behavior-preserving playbook: intent gate → codebase
    analysis (LSP + read-only subagents) → codemap/impact zones → coverage-gated strategy
    (run/add-characterization/PAUSE/BLOCK) → per-step execute-verify-revert with a Failure Recovery
    Protocol → final regression sweep.
  - `remove-ai-slops` (52 → ~347) — a 10-category slop taxonomy with KEEP/REMOVE rules, a **test-first
    behavior-lock** safety invariant (pin behavior green *before* removing), a 5-gate quality table,
    risk-ordered cleanup, and a "when in doubt, SKIP" rule.
  - `programming` (106 → ~437) — a language gate that routes to the already-shipped per-language
    `references/`, a cross-language iron-list table, canonical-library/toolchain tables, a TDD pyramid
    + Given/When/Then + mock ladder, the 250-LOC ceiling with measurement, and a post-write self-review
    loop into `refactor` / `remove-ai-slops`.
  - `debugging` (70 → ~207) — now **activates the previously-orphaned `references/` library** (~1,500
    lines of runtime/tool/methodology depth) via routing tables, a phase loop with a ≥3-hypothesis
    floor + oracle-triple escalation, safety invariants, and a `.debug-journal.md` revert discipline.
  - `litresearch` (148 → ~228) — durable on-disk session journaling (wave digests + expansion-log +
    `SYNTHESIS.md`) for recovery-after-compaction, a search-craft operator playbook (≥10-query floor,
    English-first-then-local), and a richer worker roster.
  - `lit-plan` (125 → ~291) — task-tier classification, explore-first grounding, interview-the-unknowns,
    an approval gate, a templated success-criteria block, and a pre-finalize two-pass review.
  - `start-work` (131 → ~252) — LIGHT/HEAVY tiering, a per-checkbox A–E gate loop with a 9-class
    adversarial-QA taxonomy, a baseline-characterization gate, and an independent-verifier completion
    contract.
  - `review-work` (331 → ~519) — a Phase-0 context-gathering preamble, ready-to-paste per-lane launch
    prompts with fixed output schemas, the QA brainstorm-before-execute scenario method, and an
    expanded 10-category security checklist.
- **Add a LIGHT/HEAVY effort tier to `lit-loop`** — classify the task once at bootstrap and size the
  process to match (ratchet up only; when uncertain, treat as HEAVY). This closes the one litwork-tier
  gap relative to siblings without adding a duplicate skill.
- **Reflect the goal / dynamic-workflow feasibility finding.** Investigation confirmed: entering Claude
  Code's native `/goal` state from a plugin is **functionally impossible** (the host exposes no
  model-facing goal tools and a hook cannot type a slash command) — the litgoal **autoloop** remains the
  correct plugin-owned equivalent and is verified working. The Dynamic workflow path, by contrast, was
  **partially implemented**: the guidance told the model to call `Workflow` unconditionally, but the
  tool requires explicit user opt-in. The hook context, the `lit-loop` skill, the `dynamic-workflow` /
  `lit-loop` commands, and the README now **propose a Dynamic workflow and call `Workflow` only once the
  user opts in** — clarifying that this opt-in gate (not a host limitation) is why a Dynamic workflow
  starts only after the proposal.

## 0.3.7 - 2026-06-14 — litresearch skill + LITBURN ignition banner

- Add the **`litresearch`** skill (`plugins/litclaude/skills/litresearch/`) + command
  (`/litclaude:litresearch`) + hook trigger — a Claude-native maximum-saturation research
  orchestrator (the successor to the reference deep-research swarm concept, fully re-authored for
  Claude Code, brand-clean). It decomposes a research demand into atomic sub-questions, fans out
  parallel retrieval swarms via the `Workflow` tool and `litclaude:librarian-researcher` / `explore`
  subagents (plus `WebSearch`/`WebFetch` and the host `/deep-research` skill when exposed), recursively
  chases every lead to convergence through a mandatory `## EXPAND` reply-tail contract, verifies
  contested claims via `litclaude:oracle-verifier` or code runs, and synthesizes a fully cited answer
  (Phases 0–4, scale-to-demand tiers, stop rules). Activates only on an explicit research demand.
- Add the **`🔥 LITBURN IGNITED 🔥`** activation banner. Whenever a litwork trigger fires
  (`lit`/`litwork` and the `/lit-*`, `/litgoal`, `/litresearch`, `/start-work`, `/review-work`,
  `/dynamic-workflow` commands), the `UserPromptSubmit` hook now (a) sets the user-visible
  `systemMessage` to the banner and (b) instructs the model to open its reply with the exact
  `🔥 LITBURN IGNITED 🔥` line. (Deep-interview keeps its own non-litburn message.)

## 0.3.6 - 2026-06-14 — litgoal autoloop: a plugin-owned `/goal`-equivalent

- Add **litgoal autoloop** — a plugin-owned `Stop` hook
  (`plugins/litclaude/hooks/hooks.json` + `bin/litclaude-hook.js` `case "stop"`) that reproduces
  Claude Code `/goal`'s autonomous keep-running behavior **under plugin control**, driven entirely
  by the durable litgoal ledger. The model arms it with
  `litclaude-ai litgoal create-goals --brief "…" --autoloop`; on every Stop event the hook reads
  `.litclaude/litgoal/goals.json` and returns `decision: block` with a snapshot of the remaining
  criteria until **all criteria deterministically pass**, then allows the session to stop. This
  enables a `/goal`-equivalent execution loop via LitClaude skills + hooks **without the user typing
  `/goal`** (which is architecturally impossible for a plugin to invoke — see 0.3.5).
- Completion is a **pure function of recorded evidence** (stricter than the native small-model
  evaluator — it cannot be faked). New `lib/litgoal/autoloop.mjs` exposes a side-effect-free
  `evaluateAutoloop()` decision function plus a durable iteration counter (`autoloop.json`).
- **Four independent safety brakes** so the loop can never trap a session: opt-in `--autoloop`
  (default off — ordinary goals never block); `LITCLAUDE_GOAL_OFF=1` env kill switch; a durable hard
  cap (8 blocks / 30 min → `continue:false`); and fail-safe behavior (any unreadable ledger or
  un-writable counter ALLOWS stopping). Escape via `checkpoint --status blocked`/`--status complete`.
- Design + adversarial review captured in `docs/design/litclaude-goal-autoloop-design.md` (internal).
  Adds 13 tests (`test/litgoal-autoloop.test.mjs`) covering the decision function and the spawned hook.

## 0.3.5 - 2026-06-14 — correct the native `/goal` integration guidance

- Fix the native-goal guidance to match Claude Code reality. Claude Code's `/goal` (v2.1.139+) is a
  **user-typed slash command** that sets an autonomous completion condition — it is **not a
  model-facing tool**, and a hook or skill **cannot invoke it**. The previous guidance led with a
  `get_goal`/`create_goal`/`update_goal` "native goal tool" path that does not exist in any current
  Claude Code (a residue of retired non-Claude lineage), which buried the only real mechanism.
- Now, when a goal is worth binding (hook injection on `lit`/`litwork`/`/litgoal`, and the `lit-loop`,
  `lit-plan`, `start-work`, `litgoal` skills), LitClaude **proposes a concrete, ready-to-paste
  `/goal <completion condition>`** for the user and keeps the durable record in the local litgoal
  ledger. The `get_goal`/`create_goal`/`update_goal` path is retained only as an explicit
  forward-compat note ("if a future Claude Code build exposes model-facing goal tools, prefer them —
  none are exposed today"). LitClaude still never auto-types or sends `/goal`.

## 0.3.4 - 2026-06-14 — port visual-qa + lsp-setup; fix subagent namespace; recompress cover

- Add the `visual-qa` skill (`plugins/litclaude/skills/visual-qa/`), a Claude-adapted port of the
  reference dual-oracle visual QA: a bundled, dependency-free diff toolchain (PNG CRC/decoder,
  image-diff, ANSI + East-Asian-width, tui-grid, cli) plus two parallel read-only oracle passes
  (design-system + functional integrity; visual fidelity + CJK precision) synthesized into one
  verdict. Scripts run under Node 22.6+ (`--experimental-strip-types`) or bun, no install.
- Add the `lsp-setup` skill (`plugins/litclaude/skills/lsp-setup/`), a Claude-adapted multi-language
  LSP configurator: routes by file extension to `references/<lang>/README.md` for 20 languages
  (server choice, per-OS install, `.lsp.json` snippet, troubleshooting) and ships `detect-lsp.ts` +
  `verify-lsp.ts` (a real JSON-RPC diagnostics roundtrip) wired to LitClaude's `plugins/litclaude/
  .lsp.json`. Complements the existing quick-path `lsp` skill.
- **Fix subagent-delegation guidance** to use the `litclaude:` namespace. The injected hook text and
  the `dynamic-workflow` / `review-work` command docs now reference `litclaude:boulder-executor`,
  `litclaude:prometheus-planner`, etc. (the actual exposed `subagent_type`) instead of bare names that
  raised "Agent type 'boulder-executor' not found" when spawned literally.
- Losslessly recompress `cover.png` (2560×1280 preserved; ~3.74 MB → ~3.56 MB) and add
  `optimize=True, compress_level=9` to `generate_cover.py` so the generator emits the optimized form.

## 0.3.3 - 2026-06-14 — port the init-deep skill

- Add the `init-deep` skill (`plugins/litclaude/skills/init-deep/`), a Claude-adapted port of the
  reference hierarchical AGENTS.md generator: discovery → score → generate → review, with dynamic
  explore-subagent scaling, a weighted scoring matrix, AGENTS.md templates, and quality gates. All
  reference orchestration/LSP calls are re-authored to Claude Code surfaces (`Agent`/`Task` background
  subagents, the `LSP` tool, `Workflow` for parallel generation, `TodoWrite`) — no literal calls to
  missing tools, no non-Claude runtime tokens.
- Capture the portable parity audit in an internal plan, with `init-deep` completed and
  `visual-qa` / `lsp-setup` planned, while keeping public package surfaces brand-clean.

## 0.3.2 - 2026-06-14 — port the git-master skill

- Add the `git-master` skill (`plugins/litclaude/skills/git-master/`), a Claude-adapted port of the
  reference git-history specialist: mode-gated COMMIT / REBASE / HISTORY / STATUS workflows, atomic
  commit grouping with local message-style detection, `--force-with-lease` rebase safety, and
  `git log -S/-G` / `blame` / `bisect` / `reflog` history investigation. Aligned with LitClaude's
  publish boundary — no commit/push/history rewrite without explicit user authorization.

## 0.3.1 - 2026-06-14 — neon-HUD truecolor detection on Windows Terminal / WSL2

- Fix the `[🔥LITCLAUDE]` HUD falling back to flat 256-color magenta in Windows Terminal under WSL2.
  `supportsTruecolor` now also recognizes `WT_SESSION` (Windows Terminal, including WSL2, renders
  24-bit color but does not export `COLORTERM` into the shell), common 24-bit terminal programs
  (`TERM_PROGRAM` = vscode/hyper/wezterm/ghostty/iTerm.app), and direct-color terminfo entries
  (`TERM` matching `-direct`/`truecolor`). Terminals that export `COLORTERM=truecolor|24bit` are
  unchanged; genuine 256-color terminals still get the magenta fallback.

## 0.3.0 - 2026-06-14 — LitClaude rebrand + lit-family vocab + neon HUD

- Rename the retired trigger vocabulary to the **lit family**: `lit`, `litwork`, `lit-loop`,
  `lit-plan`, and `litgoal` end-to-end across hooks, skills, commands, and documentation.
- `lit` trigger now maps to `lit-loop` semantics with a soft-confirm step before long execution
  instead of falling through to a plain loop.
- Ship a neon `[🔥LITCLAUDE]` truecolor-gradient HUD (hot-pink → cyan gradient; bright-magenta
  fallback on 256-color terminals) branded with `[🔥LITCLAUDE vX.Y.Z]`.
- Rename the project to **LitClaude / `litclaude-ai`** end-to-end: npm package,
  `litclaude`/`litclaude-ai` bins, `plugins/litclaude/` payload, installer identifiers
  (`litclaude@litclaude-ai`), 13 `LITCLAUDE_*` env vars, per-project state dir `.litclaude/`,
  HUD banner `[LitClaude vX.Y.Z]`, and the 7 `litclaude:*` slash commands. See
  `docs/migration.md` for current install and state surfaces.
- Add a fail-closed guarded-token scanner (`tools/scan-legacy-tokens.mjs`) that keeps tracked
  and shipped surfaces free of retired identity, vocabulary, and source-trace terms.
- Add a no-publish CI workflow (`.github/workflows/ci.yml`, `permissions: contents: read`) plus
  version-lockstep, CI-integrity, and pack-payload hardening gates.
- Make the atomic state store durable (fsync), remove the ported `codex:` session-id residue (Claude
  host semantics), and replace brittle `import.meta.url.pathname` with `fileURLToPath` for
  spaced/`#`/non-ASCII workspace paths.

## 0.2.2 - 2026-06-07

- Harden Dynamic workflow delegation with an explicit child-assignment
  contract: `TASK:`, `DELIVERABLE`, `SCOPE`, and `VERIFY`, plus bounded wait and
  fallback rules for missing deliverables, acknowledgement-only replies, and
  `BLOCKED:` reports.
- Add `litclaude-ai start-work-next --json` so long `$start-work` runs can
  resume from `.litclaude/boulder.json` and `.litclaude/start-work/ledger.jsonl` without
  guessing the next unchecked top-level plan item.
- Make PostToolUse guidance name actual mutated files for write/edit/multiedit,
  notebook, and patch-shaped tool inputs, and add bounded SessionStart resume
  guidance when transcript context-pressure markers are detected.
- Extend `workflow-check --json` with subagent reliability and command/hook
  agreement checks.

## 0.2.1 - 2026-06-04

- Add a dedicated `/dynamic-workflow` route for Dynamic workflow bootstrap,
  native `/goal` fallback guidance, and Claude Code subagent delegation.
- Add `litclaude-ai workflow-check --json` so operators can verify goal,
  Dynamic workflow, hook route, and subagent delegation readiness before full QA.
- Fix the right-pane `test/` local-session ignore pattern so ad hoc Claude Code
  session artifacts stay out of git and package payloads.

## 0.2.0 - 2026-06-03

- Align the package and Claude plugin manifests to `litclaude-ai@0.2.0` for
  the workflow parity release candidate.
- Add the `review-work` 5-lane review route and document its scope/diff,
  tests/evidence, package/payload and code quality, security/provenance, and
  real-surface/docs readiness lanes.
- Add the durable goal CLI/runtime surface for criteria, evidence, checkpoints,
  steering, and review blocker records under `.litclaude/litgoal/`.
- Keep the release boundary explicit: this version is prepared for verification
  and publication approval, but no npm publish or marketplace publication is claimed
  here.

## 0.1.18 - 2026-06-02

- Shorten the HUD into compact HUD bars with a three-cell context gauge and
  two-cell rate-limit gauges for tighter Claude Code status-line space.
- Replace muted installer choices with vivid HUD color choices and shared
  mini-HUD previews for all ten brand accent themes.
- Apply the selected accent as a broader brand accent across separators,
  labels, brackets, reset text, and git metadata.

## 0.1.17 - 2026-06-02

- Render a dense bracketed context bar in the HUD, for example
  `ctx [▉░░░░░░░░░] 9%/1000k`.
- Show low non-zero rate-limit usage with partial bar glyphs so 1% and 7% no
  longer look empty, and add spacing before the `↻` reset countdown.
- Add more eye-catching installer color labels for animated `npx` installs
  while preserving deterministic plain `INSTALL_STEP` output in CI.

## 0.1.16 - 2026-06-02

- Show compact HUD rate-limit reset countdowns with a `↻` suffix and parse
  Claude Code's epoch-second `rate_limits.*.resets_at` fields as well as ISO
  timestamps.
- Add `/deep-interview`, `$deep-interview`, and
  `/litclaude:deep-interview` routing for a Socratic requirements mode before
  planning or implementation.
- Ship the `deep-interview` skill and its progress renderer, plus English and
  Korean README guidance for when to chain it into the planning or execution routes.

## 0.1.15 - 2026-06-01

- Add an install-time LitClaude HUD brand color picker with immediate ANSI
  previews for each `[LitClaude vX.Y.Z]` choice.
- Persist the selected HUD accent in Claude `settings.json` and inject it into
  the managed `statusLine` command through `LITCLAUDE_HUD_ACCENT`.
- Allow noninteractive installs to keep the default LitClaude cyan accent
  without hanging CI, postinstall, or fresh-machine smoke tests.

## 0.1.14 - 2026-06-01

- Ignore Claude Code command XML transcript packets such as
  `<command-name>...</command-name>` when selecting the HUD's latest user prompt
  preview, so command metadata never appears as the second HUD line.
- Add the sleepy LitClaude HUD prefix `[LitClaude vX.Y.Z]` while preserving
  the compact context, rate-limit, and git segments.

## 0.1.13 - 2026-06-01

- Fix short slash route handling so planning, execution, and `/start-work`
  map to their matching LitClaude disciplines instead of falling through to a
  plain loop activation.
- Preserve punctuation-delimited short triggers while ignoring hyphenated
  near-misses.
- Round HUD context/rate-limit percentages before rendering, so floating-point
  values such as `7.000000000000001%` never leak into the status line.
- Ignore transcript entries that start with `<local-command-stdout>` or
  `<local-command-stderr>` when selecting the HUD's latest user prompt preview.
- Document the short slash aliases in English/Korean README and hook docs.

## 0.1.12 - 2026-06-01

- Recover from the npm publish rejection for already-published `0.1.11` by
  preparing a new `litclaude-ai@0.1.12` package version.
- Include the source-checkout npx shim so same-name checkout installs can
  resolve the package-name executable.
- Add installer progress output with animated TTY spinner frames and
  deterministic CI-safe `INSTALL_STEP` logs.

## 0.1.11 - 2026-06-01

- Add `litclaude-ai --version` / `litclaude-ai -v` for quick package smoke
  checks without requiring install state.
- Align package, plugin, README, HUD examples, release checklist, and cover image
  generation to `litclaude-ai@0.1.11`.
- Refresh README, reference metadata, and workflow
  compatibility audit wording.
- Deepen trigger-specific hook routing for planning, execution, and `$start-work`,
  with safer post-edit diagnostic guidance.

## 0.1.10 - 2026-06-01

- Install a LitClaude-branded Claude Code statusLine HUD automatically during
  `litclaude install`, with safe previous-statusLine restoration on uninstall.

## 0.1.8

- Teach `litclaude doctor` to separate LitClaude's own LSP declaration from
  external Claude Code LSP plugin binary warnings.

## 0.1.7

- Expand the workflow compatibility audit beyond skill frontmatter into portable
  component coverage.
- Ship the original `ai-slop-remover` skill alias alongside the LitClaude
  `remove-ai-slops` skill.
- Include LitClaude programming and debugging auxiliary reference packs so the
  Claude plugin carries the same deep language/runtime guidance, not only short
  summary skills.
