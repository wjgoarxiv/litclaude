# LitClaude App

LitClaude App은 LitClaude의 작업 습관을 Claude 앱과 Cowork로 옮긴 플러그인입니다. 코드를 쓰기 전에 계획을 세우고,
변경을 검토하고, 출처를 달아 조사하고, 증거에서 출발해 디버깅하고, 초안을 내 목소리로 다시 쓰는 일을 할 때마다
Claude가 그때그때 방식을 지어내지 않고 같은 절차를 따릅니다.

Claude Code용 LitClaude 플러그인에 든 스킬 가운데 채팅에서 돌아가는 부분만 골라 담았습니다. Claude Code 플러그인은
내 컴퓨터에서 훅, 상태 카드, start-work 가드, 명령줄 도우미도 함께 돌립니다. Claude 앱과 Cowork에는 그런 것을 둘
자리가 없어서 이 판에서는 뺐고, 여기 담긴 스킬도 그것들에 기대지 않습니다. 같은 이유로 오래 혼자 도는 작업
(start-work, litgoal, lit-team)은 Claude Code에 남겨 두었습니다.

## 설치

- **Claude 앱(채팅)과 Cowork:** LitClaude 릴리스 페이지에서 `litclaude-app` zip을 받은 뒤, Customize > Plugins >
  Upload plugin에서 고릅니다.
- **Claude Code:** 전체 `litclaude` 플러그인(`npx @litfamily/litclaude install`)을 설치하세요. 여기 있는 스킬이 모두
  들어 있습니다.

메시지를 `lit`으로 시작하거나 스킬 이름을 부르면("lit-plan으로") 시작됩니다.

## 스킬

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

## 개인정보

LitClaude App은 어떤 데이터도 모으거나 저장하거나 보내지 않습니다. [PRIVACY.md](PRIVACY.md)를 보세요.

## 라이선스

MIT. [LICENSE](LICENSE)를 보세요.
