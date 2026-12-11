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

{{SKILLS}}

## Privacy

LitClaude App collects, stores and sends no data. See [PRIVACY.md](PRIVACY.md).

## License

MIT. See [LICENSE](LICENSE).
