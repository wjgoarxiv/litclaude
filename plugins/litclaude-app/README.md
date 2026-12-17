# LitClaude App

LitClaude App brings LitClaude's working habits to the Claude app and to Cowork. You ask for a plan before code, a
review of a change, a research pass with sources, a debugging session that starts from evidence, or a rewrite of a
draft in your own voice, and Claude follows the same written workflow each time instead of improvising one.

It carries LitClaude's core skills, copied whole from the Claude Code plugin. Each one opens with a short "In the
Claude app" note that says how it behaves in chat, Duet and Cowork. Planning, plan runs (start-work), goal ledgers
(litgoal), teams (lit-team), handoffs and recaps all work here, in a form that fits a conversation. The Claude Code
plugin also has a start-work guard, a status card, automatic handoffs and a command-line helper on your own machine;
the app has no place for those, and [NOT-PORTED.md](NOT-PORTED.md) lists what is left out and why.

## Where it works

- **Chat and Duet:** skills load from their descriptions or the `/` menu. Plugin hooks and agents do not run there,
  so a task that would use helpers is done step by step in the conversation.
- **Cowork:** skills, agents and two small hooks run. One hook routes a `lit` message to its skill; the other adds a
  short note when a session starts. Both read only your message and write nothing.

## The lit words

Start a message with `lit` and a word to pick a workflow: `lit plan`, `lit review`, `lit brainstorm`, `lit debug`,
`lit research`, `lit goal`, `lit start work`, `lit team`, `lit handoff`, `lit recap` and more. The full table is in
the lit-loop skill. Any other `lit` task runs lit-loop, the evidence-driven build loop.

## Install

- **Claude app (chat) and Cowork:** download the `litclaude-app` zip from the LitClaude releases page, then open
  Customize > Plugins > Upload plugin and choose it.
- **Claude Code:** install the full `litclaude` plugin (`npx @litfamily/litclaude install`) instead; it already
  contains every skill listed here.

Type `lit` at the start of a message, or name a skill ("use lit-plan"), to start one.

Note: chat and Duet need Code execution and file creation turned on (Settings > Capabilities) for skills that run a
bundled script.

## Skills

- `autoconference`: Budgeted multi-agent conference on one question.
- `autoresearch`: Budgeted experiment loop: one change per round, kept only if a metric improves.
- `comment-checker`: Prune noisy code comments.
- `debugging`: Root-cause a failure, fix, verify.
- `deep-interview`: Clarify a vague request before planning.
- `lit-adhd`: After a break: what changed in this conversation, where things stand, and the one next step.
- `lit-brainstorm`: Brainstorm and score options.
- `lit-burnoff`: Remove AI code bloat across files, tests kept.
- `lit-burnoff-file`: Remove AI code smells from a SINGLE file.
- `lit-code`: Strict test-first typed code.
- `lit-commit`: Commits and git history.
- `lit-comprehend`: Explain agent-written work with a quiz.
- `lit-crucible`: Pressure-test a plan's risks.
- `lit-handoff`: Write a continuation packet so a fresh conversation can pick up the work.
- `lit-hijack`: Port published know-how into your skill, clean-room.
- `lit-humanizer`: Make a draft read in the writer's voice.
- `lit-init`: Map a repo, write a short AGENTS.md.
- `lit-loop`: Evidence-driven build loop for lit followed by a task.
- `lit-plan`: Plan before code: steps, files, tests.
- `lit-team`: Split a goal into parallel members and merge.
- `litgoal`: Goal ledger: one outcome, checkable criteria, evidence for each criterion, re-read before claiming done.
- `litresearch`: Multi-source research.
- `litwork`: Discipline for a routed lit task: failing-first proof, a check on the real surface, cleanup.
- `refactor`: Restructure code, behaviour kept.
- `review-work`: Review a diff, branch or plan.
- `start-work`: Run an approved plan row by row, tick each row and show each check's output.
- `structural-search`: Syntax-aware search and rewrite (ast-grep).
- `ultra-brainstorm`: Wide ideation across many lenses, judged into a sorted top list.

## Privacy

LitClaude App collects, stores and sends no data. See [PRIVACY.md](PRIVACY.md).

## License

MIT. See [LICENSE](LICENSE).
