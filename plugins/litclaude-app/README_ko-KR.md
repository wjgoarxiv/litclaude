# LitClaude App

LitClaude App은 LitClaude의 작업 습관을 Claude 앱과 Cowork로 옮긴 플러그인입니다. 코드를 쓰기 전에 계획을 세우고,
변경을 검토하고, 출처를 달아 조사하고, 증거에서 출발해 디버깅하고, 초안을 내 목소리로 다시 쓰는 일을 할 때마다
Claude가 그때그때 방식을 지어내지 않고 같은 절차를 따릅니다.

Claude Code용 LitClaude 플러그인의 핵심 스킬을 통째로 옮겨 담았습니다. 스킬마다 맨 앞에 "In the Claude app"
안내가 붙어 있어서, 채팅·Duet·Cowork에서 각각 어떻게 동작하는지 알려 줍니다. 계획, 계획 실행(start-work), 목표
장부(litgoal), 팀(lit-team), 인계 메모, 되짚기가 모두 대화에 맞는 모양으로 돌아갑니다. Claude Code 플러그인에만
있는 start-work 가드, 상태 카드, 자동 인계, 명령줄 도우미는 앱에 둘 자리가 없습니다. 무엇이 왜 빠졌는지는
[NOT-PORTED.md](NOT-PORTED.md)에 적어 두었습니다.

## 어디서 돌아가나

- **채팅과 Duet:** 스킬은 설명이나 `/` 메뉴로 불러옵니다. 플러그인 훅과 에이전트는 돌지 않아서, 도우미를 쓰는
  일은 대화 안에서 한 단계씩 합니다.
- **Cowork:** 스킬, 에이전트, 작은 훅 두 개가 돕니다. 훅 하나는 `lit` 메시지를 맞는 스킬로 보내고, 다른 하나는
  세션을 시작할 때 짧은 안내를 붙입니다. 둘 다 내 메시지만 읽고 아무것도 쓰지 않습니다.

## lit 단어

메시지를 `lit`과 단어로 시작하면 절차를 고를 수 있습니다: `lit plan`, `lit review`, `lit brainstorm`,
`lit debug`, `lit research`, `lit goal`, `lit start work`, `lit team`, `lit handoff`, `lit now`, `lit recap` 등. 전체 표는
lit-loop 스킬에 있습니다. 그 밖의 `lit` 작업은 증거로 움직이는 lit-loop이 맡습니다.

## 설치

- **Claude 앱(채팅)과 Cowork:** LitClaude 릴리스 페이지에서 `litclaude-app` zip을 받은 뒤, Customize > Plugins >
  Upload plugin에서 고릅니다.
- **Claude Code:** 전체 `litclaude` 플러그인(`npx @litfamily/litclaude install`)을 설치하세요. 여기 있는 스킬이 모두
  들어 있습니다.

메시지를 `lit`으로 시작하거나 스킬 이름을 부르면("lit-plan으로") 시작됩니다.

## 스킬

- `autoconference`: Budgeted multi-agent conference on one question.
- `autoresearch`: Budgeted experiment loop: one change per round, kept only if a metric improves.
- `comment-checker`: Prune noisy code comments.
- `debugging`: Root-cause a failure, fix, verify.
- `deep-interview`: Clarify a vague request before planning.
- `lit-adhd`: Where this conversation stands and what to do now, or what changed after a break.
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

## 개인정보

LitClaude App은 어떤 데이터도 모으거나 저장하거나 보내지 않습니다. [PRIVACY.md](PRIVACY.md)를 보세요.

## 라이선스

MIT. [LICENSE](LICENSE)를 보세요.
