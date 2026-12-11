# LitClaude App

LitClaude App brings LitClaude's working habits to the Claude app and to Cowork. You ask for a plan before code, a
review of a change, a research pass with sources, a debugging session that starts from evidence, or a rewrite of a
draft in your own voice, and Claude follows the same written workflow each time instead of improvising one.

It is the same set of skills that ships in the LitClaude plugin for Claude Code, cut down to the parts that work in a
chat. The Claude Code plugin also runs hooks, a status card, a start-work guard and a command-line helper on your own
machine; the Claude app and Cowork have no place for those, so this edition leaves them out and its skills never
depend on them. Long autonomous runs (start-work, litgoal, lit-team) stay in Claude Code for the same reason.

## Install

- **Claude app (chat) and Cowork:** download the `litclaude-app` zip from the LitClaude releases page, then open
  Customize > Plugins > Upload plugin and choose it.
- **Claude Code:** install the full `litclaude` plugin (`npx @litfamily/litclaude install`) instead; it already
  contains every skill listed here.

Type `lit` at the start of a message, or name a skill ("use lit-plan"), to start one.

## Skills

- `debugging`: Debug a failure to its root cause, fix minimally, verify.
- `deep-interview`: Clarify a vague request with targeted questions before planning.
- `lit-brainstorm`: Brainstorm and score options for an open question.
- `lit-burnoff`: Remove AI-generated code bloat across a bounded set of files, behaviour locked by tests.
- `lit-burnoff-file`: Remove AI-generated code smells from a SINGLE file, behaviour kept.
- `lit-code`: Strict test-first code with typed boundaries, when asked.
- `lit-crucible`: Pressure-test a plan for risks; no implementation.
- `lit-humanizer`: Make a draft read in the writer’s own voice.
- `lit-loop`: Load this first whenever the user's message contains lit as a separate word, at the start, middle or end, whatever the task: code, research, directions, a question or only a greeting.
- `lit-plan`: Plan before code: ordered steps, files, tests and checks.
- `litresearch`: Multi-source research with references.
- `refactor`: Restructure code without behaviour change.
- `review-work`: Review a diff, branch or plan; findings first.

## Privacy

LitClaude App collects, stores and sends no data. See [PRIVACY.md](PRIVACY.md).

## License

MIT. See [LICENSE](LICENSE).
