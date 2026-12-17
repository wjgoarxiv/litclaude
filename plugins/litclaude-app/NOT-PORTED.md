# What LitClaude App does not do

LitClaude App carries LitClaude's workflows into the Claude app (chat), Duet and Cowork. Those places run skills and,
in Cowork, agents and hooks, but they have no terminal of yours to run a helper program in, no status line and no
place where a plugin can keep notes between chats. So some of what the Claude Code plugin does is left out here. This
page lists it, so nothing in the edition pretends otherwise. Each skill also opens with a short "In the Claude app"
note that says how it behaves on each surface.

## Machinery that stays in Claude Code

- **The start-work guard.** In Claude Code a run's scope, parked steps and approvals are enforced by code. Here
  start-work is a written discipline: Claude runs an approved plan row by row and asks before any step that leaves
  the conversation or your Cowork folder. Nothing blocks a step on its own.
- **Automatic handoff.** Claude Code writes a handoff when the context fills up. Here a handoff is written only when
  you ask for one.
- **The status line and the LIT card.** The app has no status line, so there is no card, gauge or context meter.
- **The receipt gate.** Claude Code checks for test evidence before a run may finish. Here the skills ask Claude to
  show the passing check in the reply before calling something done.
- **The goal ledger file.** litgoal keeps its ledger as a checklist in the chat, or in a file in your Cowork folder,
  because the app gives plugins no storage of their own.
- **Hooks in chat and Duet.** Chat and Duet ignore plugin hooks. Routing there comes from each skill's description and
  lit-loop's table of `lit` words. Cowork runs the edition's two small hooks (routing and a session note); they read
  only your message and write nothing. `hooks/lib` is an unchanged copy of the Claude Code matcher; its functions that
  read settings or write files are never called by these hooks.
- **The command-line helper, slash commands and the language-server setup.** There is no `bin/` in the app, so
  nothing here calls one.

## Skills this edition leaves out

These skills depend on a local browser, a language server, local tooling or a separate install:

- browser-drive: drives a real browser on your machine.
- lsp and lsp-setup: language-server diagnostics and their installer.
- rules: how Claude Code loads project rule files.
- wikify: needs LitClaude's local MCP server.

These creative and document skills moved to a separate collection (wjgoarxiv-skills) and are not part of LitClaude's
core; they may come to the app as their own plugin later:

- frontend-ui-ux and visual-qa: building and checking web interfaces.
- lit-docx, lit-pptx and lit-xlsx: Word, PowerPoint and Excel files.
- lit-diagram-drawer, lit-schematic and lit-scientific-visualization: diagrams, schematics and plots.
- lit-typographic-motion and readme-studio: motion films and README covers.

When you type one of their `lit` words here, lit-loop takes the task and says the skill is not in this app.

## 한국어 요약

LitClaude App은 Claude 앱, Duet, Cowork용입니다. start-work 가드, 자동 handoff, 상태 줄과 LIT 카드, 완료 전
증거 검사, 명령줄 도우미는 Claude Code에만 있습니다. 여기서는 같은 규칙을 스킬 문구로 따르고, 대신 막아 주는
장치는 없습니다. 채팅과 Duet은 훅을 무시하고, Cowork만 이 판의 작은 훅 두 개(라우팅, 세션 안내)를 돌립니다.
`hooks/lib`는 Claude Code 매처를 그대로 복사한 것이고, 그 안의 설정 읽기·파일 쓰기 함수는 이 훅들이 부르지 않습니다.
빠진 스킬은 위 목록에 있습니다.
