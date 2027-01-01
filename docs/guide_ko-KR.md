# LitClaude 안내서

[README](../README_ko-KR.md) · [스킬](./skills_ko-KR.md) · [개발](./development_ko-KR.md) · [English](./guide.md)

LitClaude는 Claude Code에 근거를 남기며 실행하고, 계획하고, 조사하고, 검토하는 흐름을 더합니다.
README는 설치와 첫 작업까지만 안내합니다. 나머지는 이 안내서에 있습니다. 설치 옵션 전부,
LitClaude가 화면에 출력하는 모습, 입력할 수 있는 모든 경로, 자동 핸드오프, 문서와 README
스킬, 상태 줄, 안전 경계, 그리고 플러그인이 Claude Code와 연결되는 방식입니다.

## 설치

`@litfamily/litclaude`는 scoped package입니다. Node.js와 npm, 그리고 Claude Code가 있으면 되고,
명령 하나로 설치합니다.

```bash
npm exec --yes --package @litfamily/litclaude@latest -- litclaude install --yes
```

`--yes`는 설치 질문을 건너뛰고 기본값을 씁니다. 새로 설치하면 권한 규칙을 하나도 더하지
않는 `safe` 권한 모드로 시작합니다. 나머지 Claude 설정은 그대로이며, 권한·HUD 색상·출력
스타일은 직접 고를 때만 바뀝니다. 옵션과 버전 고정 방법은 [설치 상세](#설치-상세)에
있습니다. 평소 환경을 건드리기 전에 먼저 써 보고 싶다면
[별도 체험 프로필](./migration.md#separate-trial-profile)부터 준비하세요.

설치할 때 내려받는 것은 플러그인뿐입니다. 예전 릴리스는 영상 만들기 스킬(lit-typographic-motion)이
쓰는 렌더링 엔진과 글꼴도 함께 받았습니다. 이 스킬은 이제 wjgoarxiv-skills 마켓플레이스의
`video-covers` 플러그인으로 옮겨 갔고 엔진도 그 플러그인이 챙기므로, LitClaude는 더 이상 이것을
준비하지 않습니다.

`npm install -g @litfamily/litclaude`로 전역 설치하면 설정까지 자동으로 끝납니다. 설치 뒤에 도는
스크립트(`scripts/postinstall.mjs`)가 `litclaude install`을 실행하기 때문입니다. 이 스크립트는 전역
설치에서만 돌고, 전역이 아닌 설치나 `CI` 환경, 소스 checkout에서는 건너뜁니다. 자동 설정을 원하지
않으면 `LITCLAUDE_AUTO_INSTALL=0`(또는 `LITCLAUDE_POSTINSTALL_SKIP=1`)을 설정하거나 npm 명령에
`--ignore-scripts`를 붙이세요. 이때도 패키지는 내려받으니, 준비가 되면 `litclaude install`을 직접
실행하면 됩니다.

## 화면에 나오는 모습

아래 그림은 LitClaude가 터미널에 출력하는 내용입니다. 설치하기 전에 미리 볼 수 있도록 실었습니다.
그림마다 LitClaude의 설치 프로그램, doctor 명령, 세션 시작 훅, 프롬프트 훅, 상태 줄이 실제로
출력한 내용을 캡처했고, 빈 데모 프로젝트와 임시 홈 폴더에서 실행했습니다. 홈 폴더 경로만 `~`로
줄였습니다. 창 테두리는 글자 둘레에 그려 넣은 것이라 실제 터미널에서는 글꼴과 색이 다르게
보일 수 있습니다. 그림 속 버전 번호는 캡처한 릴리스의 번호입니다.

터미널에서 설치하면 신스웨이브 LIT 마크가 먼저 나오고, 질문이 카드로 하나씩 이어집니다. 카드에는
몇 번째 질문인지, 짧은 제목, 답하면 무엇이 달라지는지 알려 주는 한 문장, 고를 항목, 쓸 수 있는 키가
있습니다. 목록에서는 화살표(또는 `j`, `k`)로 움직이고, 숫자로 바로 건너뛰고, Enter로 고릅니다. 상태 줄
색상은 줄마다 미리보기가 있고, 카드 테두리도 지금 올라가 있는 색을 따라갑니다. 이 그림과 다음 그림은
어두운 터미널입니다.

<p align="center"><img src="./assets/screens/install-colour.webp" width="824" alt="zsh라는 제목의 터미널 창. 분홍 격자 위 노을을 배경으로 크롬 글자로 그린 신스웨이브 LIT 마크가 있고, LIT · claude code, litclaude vX.Y.Z, Installs into ~/.claude and ~/.litclaude. Other Claude settings stay as is. 줄이 이어집니다. 그 아래 분홍에서 보라를 지나 청록으로 번지는 테두리의 카드에 주황에서 분홍으로 번지는 둥근 LIT 1/5 표시와 Status-line colour라는 제목이 있습니다. 문장은 Sets the accent colour of the status line; press Enter to keep cyan.입니다. 1 cyan부터 9 slate, 0 gray까지 열 줄에 둥근 색 견본과 둥근 게이지가 든 상태 줄 미리보기가 있고, cyan이 강조되어 default라고 적혀 있습니다. 마지막 줄은 ↑ ↓ move, 1-9, 0 jump, Enter choose, Ctrl+C stop입니다." /></p>

*설치 프로그램에서 캡처*

예/아니요 질문에는 버튼이 두 개 있습니다. 기본값 버튼에 불이 들어와 있고 `(default)`라고 적혀 있으며,
`[y/N]`에서 대문자인 쪽이 기본값입니다. `y`나 `n`을 누르면 바로 답이 되고, 좌우 화살표나 Tab으로 옮기고,
Enter는 불이 들어온 버튼을 고릅니다. 답한 카드는 한 줄로 접힙니다. Esc는 아무 답도 하지 않고, Ctrl+C는
설치를 멈춥니다. 파일을 복사하기 전이라면 아무것도 설치되지 않습니다.

<p align="center"><img src="./assets/screens/install-yes-no.webp" width="824" alt="zsh라는 제목의 터미널 창. 체크 표시가 붙은 접힌 답 두 줄, Status-line colour cyan과 Output style None / keep current가 있습니다. 그 아래 LIT 3/5 카드의 제목은 Icon font [y/N]입니다. 문장은 Downloads the symbols-only Nerd Font (MIT) into your user font folder for the status band's icons and round pills; No leaves your fonts as they are.입니다. 얇은 테두리의 Yes 버튼과 분홍에서 보라로 둥글게 채워진 No (default) 버튼이 나란히 있습니다. 마지막 줄은 y / n answer, ← → switch, Enter = No, Ctrl+C stop입니다." /></p>

*설치 프로그램에서 캡처*

다섯 설치 단계는 따로 카드 하나에서 차례로 체크됩니다. 마지막 카드는 무엇이 설치됐는지, 어떤 설정으로
도는지, 다음에 무엇을 하면 되는지 알려 주고, 경고가 있으면 줄이지 않고 그대로 보여 줍니다. 그 뒤에
LitFamily 확장 안내와 `INSTALL_PASS`가 나옵니다.

<p align="center"><picture><source media="(prefers-color-scheme: dark)" srcset="./assets/screens/install-done-dark.webp" /><img src="./assets/screens/install-done-light.webp" width="824" alt="zsh라는 제목의 터미널 창. 체크 표시가 붙은 접힌 답 여섯 줄, Status-line colour cyan, Output style None / keep current, Icon font no, Install steps 5 of 5 checked, Co-Authored-By line keep, LitFamily block add가 있습니다. 그 아래 카드의 제목은 LitClaude X.Y.Z is installed입니다. Installed: Plugin litclaude@litclaude-ai, Plugin path ~/.claude/plugins/cache/litclaude-ai/litclaude/X.Y.Z, Marketplace ~/.litclaude/marketplaces/litclaude-ai, Status line LitClaude status line, cyan, Co-Authored-By keep, CLAUDE.md created ~/.claude/CLAUDE.md. Settings: Permissions safe와 그 모드가 하는 일, Card options motion full · glyphs auto · band always · notify off · club on · look on, Models host-owned (Claude Code exposes no native route surface). Next: Terminal quit Claude Code if it is open; launch with: claude, Desktop app ready — the Code tab reads these same settings; open a new session there." /></picture></p>

*설치 프로그램에서 캡처*

마크와 카드는 창 크기에 맞춰집니다. `NO_COLOR`에서는 색 없이, UTF-8이 아닌 터미널에서는 ASCII 테두리로
그립니다. 파이프로 넘긴 출력, `CI`, `--yes`, `TERM=dumb`, 40칸이나 12줄보다 작은 창에서는 카드 대신
평범한 설치 화면이 나옵니다. 물어볼 수 있을 때는 글자로 묻고, 다섯 단계의 설치 계획과 영수증,
스크립트가 읽는 `INSTALL_PASS:` 같은 줄을 출력합니다.

Claude Code 세션이 시작될 때마다 LitClaude가 마크와 버전을 출력합니다. 이 마크가 보이면 그 세션에서
플러그인이 로드된 것입니다.

<p align="center"><picture><source media="(prefers-color-scheme: dark)" srcset="./assets/screens/session-start-dark.webp" /><img src="./assets/screens/session-start-light.webp" width="656" alt="claude라는 제목의 터미널 창. 블록 글자로 그린 LitClaude 마크와 그 아래의 litclaude vX.Y.Z 줄." /></picture></p>

*세션 시작 훅에서 캡처*

`lit`를 입력하면 프롬프트 훅이 점화 마크와 함께 선택한 워크플로 이름을 출력합니다. 여기서는
lit-loop입니다. 상태 줄에도 브랜드 이름 옆에 같은 마크가 붙고, 워크플로를 시작하지 않는
프롬프트가 올 때까지 남아 있습니다. 창 아래의 확대 표지는 작은 화면에서도 마크를 읽기 쉽게
해 줍니다. 이 그림은 어두운 터미널입니다.

<p align="center"><img src="./assets/screens/activation.webp" width="1076" alt="claude라는 제목의 터미널 창. 파랑·보라·분홍·주황 그러데이션으로 그린 LitClaude 마크 옆에 [flame icon] LIT IGNITED · lit-loop [flame icon]가 있고, 그 아래에 목표를 묻는 줄이 있습니다: Set goal for this lit-loop, yes라고 하면 이 턴이 끝날 때 목표가 잡힙니다. 그 아래 상태 줄은 [flame icon]LIT vX.Y.Z | O4.7 [high] │ ctx 42%/200k │ 5h 31% │ 1w 12%이고, 둘째 줄은 └─ lit fix the date bug입니다. 창 아래에는 [flame icon] LIT IGNITED · lit-loop [flame icon]를 크게 보여 주는 확대 표지가 있습니다." /></p>

*프롬프트 훅과 상태 줄에서 캡처*

`litclaude doctor`는 설치된 플러그인을 점검하는데 보고서가 길어서, 그림에는 마지막 줄들을
실었습니다. Claude Code 버전, 플러그인 검증, 권한 모드, 상태 줄 점검이 나오고
DOCTOR_PASS로 끝납니다. 창 너비는 100칸이고, 가장 긴 줄은 터미널이 줄을 바꾸는 방식대로
접혀 있습니다.

<p align="center"><picture><source media="(prefers-color-scheme: dark)" srcset="./assets/screens/doctor-dark.webp" /><img src="./assets/screens/doctor-light.webp" width="1004" alt="zsh라는 제목의 터미널 창에 doctor 보고서의 끝부분이 나옵니다. MOTION_PREWARM: ready — engine deps: ready (opentype.js 2.0.0); fonts: ready (21 verified by sha256). CLAUDE_VERSION: 2.1.285 (Claude Code). CLAUDE_PLUGIN_VALIDATE_PASS. CLAUDE_PLUGIN_DETAILS_PASS. Plugin path: ~/.claude/plugins/cache/litclaude-ai/litclaude/X.Y.Z. PERMISSION_INTEGRITY_PASS. PERMISSION_MODE: safe. PERMISSION_SETTINGS_SCOPE: global Claude settings permissions.allow/deny. PERMISSION_OWNERSHIP: preserves pre-existing entries; removes only LitClaude-inserted entries. PERMISSION_PROFILE: global Claude settings permissions.allow/deny: adds no rules; preserves pre-existing entries; removes only LitClaude-inserted entries on mode change or uninstall. HUD_STATUSLINE_PASS. Launch with: claude. DOCTOR_PASS." /></picture></p>

*doctor 명령에서 캡처*
## 움직이는 모습 보기

요청 끝에 lit을 붙이면 흐릿하던 커다란 글자에 불이 붙습니다. 같은 불빛이 작은 작업 하나를 따라갑니다.
목표를 고정하고, 세 가지 확인 항목이 먼저 실패하고, 실제 페이지를 눌러 통과시킨 다음, 결과를 다음
세션이 읽을 기록에 남깁니다. 길이는 약 22초이고 글꼴은 Pretendard입니다. 화면에 나오는 모든 것은 영상을
위해 그렸고, 마지막 상태 줄은 실제 상태 줄의 문구를 옮겨 적었습니다. 미리보기는 소리 없이 반복되고,
MP4에는 생성한 배경 음악이 들어 있습니다. 이 한국어 판은 영어 판과 같은 영상에 한국어 문구를 넣은 것입니다.

<p align="center"><picture><source media="(prefers-reduced-motion: reduce)" srcset="./assets/promo/litclaude-promo-ko-still.webp" /><img src="./assets/promo/litclaude-promo-ko-preview.webp" width="100%" alt="홍보 영상. 회색으로 흐릿한 커다란 lit 글자 위에 모든 요청 끝에라는 문구가 있고, i의 점에는 주황색 불씨가 있습니다. 할 일 목록을 부탁하는 프롬프트가 입력되어 lit으로 끝나면 글자가 주황색으로 타오르고, 어두워지며 작아져 모서리의 작은 lit 표시가 됩니다. 목표를 고정합니다. 제목 옆에 add, complete, delete라는 이름의 빈 원 세 개가 나타나고, 실패하는 테스트부터. 아래에서 원마다 주황색 가위표가 그려집니다. 실제 화면을 확인합니다. 아래에서 크림색 할 일 페이지를 눌러 보면 가위표가 체크 표시로 바뀝니다. 다음 세션으로 넘깁니다. 아래에서 체크 표시들이 작은 기록 카드로 날아가고 불꽃 하나가 인수인계를 읽는 새 터미널로 떨어집니다. 영상은 Keep the work lit., 커다란 불꽃, 한국어 소개 문장, 설치 명령, 상태 줄로 끝납니다." /></picture></p>

[소리와 함께 MP4 재생](./assets/promo/litclaude-promo-ko.mp4)

## 무엇을 입력하나요

### 작은 작업 하나로 시작하기

프롬프트 끝에 `lit`을 붙이면 LitClaude가 어떤 작업 흐름을 따를지 Claude에게 짧게 일러 줍니다.
실제 작업은 Claude Code가 합니다.

`lit`은 앞에 붙여도 끝에 붙여도 똑같이 움직입니다. 프로젝트에 테스트 명령이 있으면 요청을 처음 실행할
때 `lit` 앞뒤의 말을 Claude Code의 목표로 삼을지 한 번 묻습니다(`로그인 버튼 고쳐줘 lit`이면
"로그인 버튼 고쳐줘"를 묻습니다). `lit-loop`와 `litwork`도 앞뒤 어디에 두든 같은 흐름을 시작합니다.
`lit continue`, `lit resume`, `lit 계속`은 하던 일을 이어 갈 뿐 새로 묻지 않습니다. 읽기만 하는 요청(설명, 검토, 조사, 계획)에는
목표 질문이 없고, LitClaude는 목표를 걸 거리를 만들려고 확인용 스크립트를 쓰지도 않습니다.

| 프롬프트 또는 경로 | 효과 |
| --- | --- |
| `lit` | 현재 Claude Code 대화에서 근거 중심 작업 루프를 시작합니다. |
| `handoff` | 확인한 결과와 다음 할 일을 다음 세션으로 건넵니다. |
| `lit-plan` | 구현 전에 범위와 확인 기준이 있는 계획을 만듭니다. |
| `/litclaude:start-work <승인된 계획>` | 이미 승인한 계획을 실행합니다. |
| `review-work` | 변경과 근거를 읽고 남은 일을 보고합니다. |
| `litresearch` | 출처를 남기는 조사 경로로 사실과 불확실성을 나눕니다. |

활성화 표시가 뜨면 작업이 시작된 것입니다. 끝난 결과는 직접 확인해 보세요.

`lit`처럼 짧게 입력한 프롬프트는 보낼 때 LitClaude가 읽습니다. slash command는 Claude Code의
명령 처리로 곧장 넘어갑니다. 그래서 `/litclaude:lit-loop` 같은 명령을 쓰면 hook이 끼어들지 않고
스킬이 한 번만 시작됩니다. 스킬을 이름으로 부르고 싶을 때 이 형태를 쓰세요.

### `lit` 프롬프트의 스킬과 helper

`lit` 프롬프트에는 Claude가 시작하기 전에 두 가지가 정해집니다. 둘 다 프롬프트의 말만 보고 정합니다. `lit`이 없으면 어느 쪽도 정하지 않습니다.

**스킬과 핵심 단계.** 훅이 스킬 계획을 만듭니다. 프롬프트가 맞춘 경로에, 말이 요구하는 동반 스킬을 더해 최대 여덟 개입니다. 계획에 이름만 올라간 스킬은 건너뛰기 쉬워서,
그중 일곱 개는 핵심 단계를 계획 안에 직접 싣습니다. 그래서 Claude가 스킬을 먼저 불러오지 않아도 됩니다.

| 스킬 | 계획에 실리는 핵심 단계 |
| --- | --- |
| `debugging` | 가장 작은 명령으로 재현하기. 원인 후보를 세 개 이상 쓰고 후보마다 구분해 줄 관찰 적기. 실행 중 값을 관찰하기. 원인은 실패를 켜고 끄는 것으로 확인하기. 먼저 실패하는 테스트를 추가하고 가장 작은 수정 하기. 출력문과 임시 파일 모두 지우기 |
| `refactor` | 먼저 테스트로 현재 동작을 고정하기. 공개 이름, 시그니처, 출력은 그대로 두기. 작은 단계로 옮기고 단계마다 같은 테스트 돌리기. diff가 구조만 바꾸면 끝 |
| `review-work` | diff 전체와 그 주변 읽기. 범위, 테스트와 근거, 패키징, 보안, 실제 화면을 살피기. 발견한 문제를 파일과 줄 번호와 함께 먼저 알리기. 실패하는 입력을 댈 수 있어야 진짜 문제. 고치기는 요청이 있을 때만 |
| `litresearch` | 질문 나누기. 1차 자료 우선. 강한 단서는 출처까지 따라가기. 자료끼리 엇갈리는 주장은 확인하기. 권고를 먼저, 근거를 뒤에, 중요한 주장마다 링크 |
| `structural-search` | 글자 검색이 주석이나 닮은 글자까지 잡을 때는 구문으로 검색하기. 정확한 패턴 하나로 시작해 넓히기. 고쳐 쓰기 전에 미리 보고, 적용한 뒤 테스트하기 |
| `lit-humanizer` | 뜻, 사실, 숫자, 이름, 밝힌 불확실함을 그대로 두기. 틀에 박힌 군더더기 걷어내기. 단서보다 대상 먼저 말하기. 글쓴이의 어조와 언어에 맞추기 |
| `lit-crucible` | 계획 전에 목표, 범위, 비목표, 증명 방법을 다시 적기. 첫 계획이 놓치는 위험 찾기. 위험마다 잡아낼 확인 이름 적기. 파일, 명령, 사용자의 말에 근거한 제약만 남기기 |

Claude는 첫 파일 수정 전에 `Skills: debugging use` 또는 `<id> skip: <이유>` 한 줄을 씁니다. 줄이 없으면 첫 수정은 알림을 한 번 받고 지나갑니다. 턴이 끝날 때 불러오지도 건너뛰지도 않은 스킬이 있으면
한 번 요청합니다. 계획이 이미 핵심 단계를 실었던 스킬은 다시 요청하지 않습니다. 검토, 조사, 계획 경로는 읽기 전용으로 남아서, 쓰는 동반 스킬이 붙지 않습니다. 단계가 핵심보다 더 필요하면 전체 스킬은 언제나 Skill 호출 한 번 거리에 있습니다.

**스킬을 직접 고르기.** `lit` 뒤에 더하기 기호와 함께 이름을 적으세요. `lit +debug 로그인 충돌 고쳐줘`, `lit +refactor +viz`처럼 씁니다. 최대 세 개까지 받고, 계획은 정확히 그것들로 채워지며,
LitClaude가 모르는 이름은 알려 줍니다. 이름은 `viz`, `plot`, `ui`, `design`, `qa`, `crucible`, `plan`, `research`, `review`, `debug`, `deck`, `slides`, `pptx`, `doc`, `docx`, `xlsx`, `excel`, `diagram`, `schematic`, `motion`, `video`, `readme`, `ast`, `refactor`, `brainstorm`, `ultra`, `humanize`, `commit`이고, 스킬 id도 됩니다.
`litclaude-ai why "<프롬프트>"`는 경로, 그것을 고른 규칙, 차선 후보를 출력하고, 평범하게 쓴 프롬프트(예: `lit refactor the parser`)의 스킬 계획도 보여 줍니다.

**helper 사다리.** 같은 훅이 일의 모양을 프롬프트에서 읽고 `Route:` 줄을 많아야 하나 붙입니다. 작업 경로(lit-loop, debugging, refactor, structural-search)에만 붙습니다. helper는 네 가지 모양에서만 도움이 되고
나머지에서는 시간만 듭니다. 그래서 작거나 서로 얽힌 일은 혼자 한 번에 끝냅니다.

| 칸 | 프롬프트가 이렇게 읽히면 | Claude가 듣는 것 |
| --- | --- | --- |
| `single` | 작은 수정, 서로 얽힌 수정, 질문 | 혼자 합니다 |
| `explore` | "모두 찾아", "전부 나열해", "어떻게 이어지는지 지도처럼", "…가로질러 따라가기", 저장소 감사. 변경 요청은 없음 | 읽기만 하는 Explore helper 하나가 읽고 파일과 줄을 짧게 보고합니다. 수정과 답은 Claude가 맡습니다 |
| `parallel` | "각 패키지", "모든 서비스", "병렬로", 이름을 댄 세 패키지나 서비스 | 공통 조각은 Claude가 먼저 하고, 그다음 독립된 단위마다 helper 하나를 한 번에 보냅니다. 쓰는 helper는 호스트가 허용하면 각자의 worktree에서 일합니다 |
| `fan-out` | 비슷한 파일, 페이지, 레코드, 엔드포인트, 테스트가 수십 개 | 에이전트 수와 비용을 한 줄로 한 번 묻고, 내가 `yes`라고 해야 Workflow를 시작합니다. 그때까지는 혼자 항목을 처리합니다 |
| `review` | 마이그레이션, 보안, 자격 증명, 암호화, 데이터 손실. 또는 글이나 스타일 변경이 아닌 곳의 auth, password, 토큰 검사, 로그인, 릴리스, 배포 | 끝나기 전에 새 맥락의 검토 helper 하나. 브리프가 약 5분과 가장 그럴듯한 실패부터라는 한도를 둡니다. Claude는 확인된 것을 고치고 검사를 다시 돌립니다 |

두 칸이 다 맞으면 review가 fan-out보다, fan-out이 parallel보다, parallel이 explore보다 앞섭니다. 노트, 오타, 색, 라벨, 버튼에 붙은 위험한 말은 그 변경을 위험하게 만들지 않습니다.

### 다음 세션으로 이어가기

```text
계획하기 → 만들기 → 확인하기 → 다음 작업에 건네기
```

| 할 일 | Claude Code에서 입력할 내용 | 남길 것 |
| --- | --- | --- |
| 범위 정하기 | `lit plan <what>` | 계획과 성공 기준 |
| 승인한 계획 실행하기 | `/litclaude:start-work`에 승인한 계획 전달 | 변경과 확인 결과 |
| 결과 검토하기 | `lit review <scope>` | 확인한 점과 남은 문제 |
| 세션 마무리하기 | `/litclaude:lit-handoff` | 다음 세션에 건넬 파일과 경로 |

목표를 연결하면 프로젝트의 `.litclaude/litgoal/`에 작업 기록이 남습니다. 마무리할 때는
handoff가 알려 준 **실제 파일 경로**를 챙겨 두세요. 다음 세션에서 같은 프로젝트를 열고,
Claude에게 그 파일을 읽고 현재 상태와 다음 행동을 확인해 달라고 하세요. 그런 뒤 이어갈
범위를 정하면 됩니다. 기록 명령과 호스트 경계는 [목표와 기록 안내](./migration.md#review-and-litgoal-parity)에
정리되어 있습니다.

“꺼지지 않는 불”은 **세션이 끝나도 이어갈 작업을 남긴다는 뜻입니다.** 세션을 닫으면 모든
것이 멈추고, 다음 세션은 직접 열어야 시작됩니다. 새 세션에서 기록을 읽고 지금 파일과 맞춰
본 뒤 이어가세요.

### 전체 경로 표

| 입력 | 용도 |
| --- | --- |
| `lit`, `litwork` | 근거를 남기며 테스트부터 쓰는 실행 루프입니다. `$lit-loop`, `/lit-loop`, `/litclaude:lit-loop`도 됩니다. |
| `lit +debug <task>`, `lit +refactor +viz <task>` | 스킬을 직접 고릅니다. 최대 세 개입니다([스킬과 helper](#lit-프롬프트의-스킬과-helper)). |
| `lit plan <what>` | 계획만 씁니다. `$lit-plan`, `/lit-plan`도 됩니다. |
| `lit review <scope>` | 계획(계획 검토)이나 끝낸 작업(작업 검토)을 있는 것에 맞춰 골라 검토합니다. `lit review plan`, `lit review work`로 직접 고를 수 있고, `$review-work`, `/review-work`도 됩니다. |
| `lit crucible`, `lit crucible plans/<slug>.md` | 이미 있는 계획을 따져 봅니다. 시작 전이면 실패할 만한 이유, 작업이 당신을 기다리며 멈출 자리, 멈춰야 한다는 신호를 알려 줍니다. 체크된 줄이 있거나 작업이 돌고 있으면 읽기 전용 도우미가 새 눈으로 보고 `CONTINUE`(계속), `FIX`(고칠 계획 줄만), `STOP`(필요한 결정 하나) 가운데 하나로 답합니다. 계획이 없으면 전처럼 계획 준비 자료를 만듭니다. |
| `review-plan plans/<slug>.md` | `yes`라고 답하기 전에 계획을 검토합니다. 읽기만 하는 여섯 가지 점검이고, 마지막은 줄마다 누가 맡는지(의존성 표와 오케스트레이션 절)를 봅니다. `$review-plan`, `/litclaude:review-plan`, `lit 계획 리뷰`도 됩니다. |
| `lit research <question>` | 출처를 밝히는 공개 자료 조사입니다. `$litresearch`, `/litclaude:litresearch`도 됩니다. |
| `lit search <question>` | 공개 자료를 찾아 옵니다. |
| `lit query <question>` | 프로젝트에 남긴 기록에서 근거를 찾습니다. |
| `lit goal <outcome>` | 끝낼 선을 정하고 지킵니다. 목표 하나와 확인할 수 있는 기준을 묶어 두면 `lit`과 `start-work`가 그 선을 향해 일합니다. `$litgoal`, `/litgoal`도 됩니다. |
| `lit brainstorm <topic>`, `lit ideation`, `lit idea` | 열린 질문에 아이디어를 많이 내고 점수를 매겨 짧은 목록으로 줄인 뒤, `deep-interview`나 `lit plan`으로 넘깁니다. `$lit-brainstorm`, `/litclaude:lit-brainstorm`도 됩니다. |
| `lit hijack <sources> into <target>` | 다른 사람이 공개한 기법을 내 스킬이나 시스템으로 옮깁니다. 출처를 기록하고 라이선스를 확인한 뒤, 원문 없이 쓴 명세를 `lit plan`과 `start-work`로 만들고, 바꾸기 전과 후를 비교해 증명합니다. `lit 하이재킹`, `$lit-hijack`, `/litclaude:lit-hijack`도 됩니다. |
| `lit workflow <objective>` | 여러 에이전트에게 나눠 맡길 큰 작업에 Dynamic workflow를 제안합니다. |
| `lit ultra-brainstorm <topic>`, `ultra-brainstorm <topic>` | 시작 질문을 한 번만 묻고(아이디어 에이전트 30·100·300개, 토큰 비용과 함께) Claude Code Workflow로 브레인스토밍을 돌려 점수를 매긴 상위 10개를 돌려줍니다. `$ultra-brainstorm`, `/litclaude:ultra-brainstorm`도 됩니다. |
| `lit team <goal>`, `lit teammates` | 이 세션이 오케스트레이터가 됩니다. 서브에이전트, Workflow, herdr 창, worktree 중에서 고르고, 팀 문서를 쓰고, 팀원을 띄워 지켜본 뒤 결과를 합쳐 다시 확인하고 알려 줍니다. 팀원은 커밋하지 않고, 저마다 따로 쓰는 임시 폴더를 받습니다. |
| `$deep-interview`, `/deep-interview` | 모호한 요청을 바로 결정할 수 있는 요구서로 다듬습니다. |
| `lit now`, `lit 지금`, `lit 현황`, `lit 어디까지`, `$lit-now`, `/litclaude:lit-now` | 지금 상황과 내가 할 일을 알려 줍니다. 하던 일이 있는 세션은 그 세션의 상황을 말합니다. 새 세션은 이 저장소의 최근 세션을 모은 여섯 줄 카드를 보여 줍니다. 마지막으로 본 뒤 바뀐 것, 지금 할 한 가지와 입력할 말, 얼마나 읽었는지가 들어 있고, `go`라고 하면 그 일을 이어 갑니다. `--here`, `--since 7d`, `--max 12`를 붙이면 어느 세션에서나 그 카드가 나옵니다. "현재 상황은?"이나 "내가 뭐하면 돼?"처럼 질문이 메시지의 전부면 `lit` 없이도 같은 답이 나옵니다. 뒤에는 `영어로`, `알기 쉽게`처럼 언어나 형식을 뜻하는 말만 붙일 수 있고, 다른 말이 붙으면 보통의 lit 작업이 됩니다. `lit adhd`와 `lit rewind`도 똑같은 명령입니다 |
| `lit now 자세히`, `lit now detail` | 최근 세션을 모은 전체 보드를 어느 세션에서나 엽니다. 맨 위에 지금 할 일 하나와 입력할 말이 있고, 끝남·진행 중·나를 기다림·남음 개수와 전체 진행 막대, 마일스톤 표, 최근 끝낸 일, 계획 순서대로 남은 일, `할 일 → 할 행동` 꼴의 알림(커밋 안 된 변경, 푸시 안 된 커밋, 아직 일하는 레인, 일주일 넘게 멈춘 계획), 세션별 카드가 이어집니다. 읽기만 합니다 |
| `handoff`, `/litclaude:lit-handoff` | 확인을 거친 이어가기 파일을 씁니다. |
| `lit-handoff auto on <퍼센트>`(끝에 `compact`를 붙이면 압축도 LitClaude가 시작), `auto compact off`, `auto off`, `auto status` | [자동 핸드오프](#자동-핸드오프)를 정한 퍼센트에서 켜고, 압축만 끄고, 끄고, 상태를 보여 줍니다. |
| `lit invite @<github-id>`, `lit invite` | 누가 초대했는지 남깁니다. 프롬프트 전체로 입력해야 합니다. Claude 턴 없이 바로 답하고, 아이디를 이 컴퓨터의 `~/.litclaude/invite.json`에만 저장하고, 쉬고 있는 카드를 클럽 룩으로 바꿉니다(`config club off`로 끕니다). 아이디 없이 입력하면 친구에게 보낼 문장을 보여 줍니다. `litclaude-ai invite`도 같습니다. |
| `lit prune` | 세션마다 읽히는 글(내 `~/.claude/CLAUDE.md`, 프로젝트의 `CLAUDE.md`, `AGENTS.md`, 규칙 파일)을 읽기만 하고 보고합니다. 파일별 토큰 수, 코드가 이미 말하는 줄(폴더 트리, 파일 목록, `package.json` 스크립트), 테스트나 린트로 옮길 수 있는 줄을 짚고, 나머지는 ablation-style 확인(같은 작업을 파일 그대로, 그 절을 뺀 채로, 그 절을 한 줄로 줄인 채로 돌려 비교)을 권합니다. 파일은 하나도 바꾸지 않으니, 무엇을 뺄지는 직접 정합니다. `litclaude-ai prune [--json]`도 같습니다. |
| `lit-scientific-visualization` | 논문에 넣을 그림을 준비합니다. `/litclaude:lit-scientific-visualization`도 됩니다. 이 스킬은 이제 wjgoarxiv-skills의 `figures` 플러그인에 있습니다. 설치돼 있으면 LitClaude의 같은 이름 안내 스킬이 `figures:lit-scientific-visualization`을 불러오고(`/figures:lit-scientific-visualization`을 직접 입력해도 됩니다), 없으면 설치할지 y/N으로 한 번 묻습니다. |
| `/litclaude:lit-diagram-drawer <요청>` | 개념 다이어그램을 그리고 검사한 뒤 내보냅니다. `lit-diagram-drawer`와 `$lit-diagram-drawer`도 지원합니다. 이 스킬은 이제 wjgoarxiv-skills의 `figures` 플러그인에 있고, LitClaude의 같은 이름 안내 스킬이 그쪽으로 보내거나 설치할지 y/N으로 한 번 묻습니다. |
| `lit <P&ID 그려줘 …>`, `/litclaude:lit-schematic <요청>` | 실제 장비의 P&ID, PFD, 실험 장치 그림, 아이소메트릭 컷어웨이를 그립니다. `lit-schematic`과 `$lit-schematic`도 지원합니다. 이 스킬은 이제 wjgoarxiv-skills의 `figures` 플러그인에 있고, LitClaude의 같은 이름 안내 스킬이 그쪽으로 보내거나 설치할지 y/N으로 한 번 묻습니다. |
| `<발표자료 만들어줘 …> lit`, `/litclaude:lit-pptx` | 요청이나 자료로 `.pptx` 발표자료를 만듭니다. `lit-pptx`와 `$lit-pptx`도 지원합니다. 스킬 본체는 wjgoarxiv-skills의 `decks` 플러그인으로 옮겼고, LitClaude의 같은 이름 스킬이 그쪽으로 보내거나 설치할지 y/N으로 한 번 묻습니다. |
| `<보고서 써줘 …> lit`, `/litclaude:lit-docx` | 보고서·기획서·제안서·논문 원고를 `.docx`로 만듭니다. `lit-docx`와 `$lit-docx`도 지원합니다. 이 스킬은 이제 wjgoarxiv-skills의 `documents` 플러그인에 있고, LitClaude의 같은 이름 안내 스킬이 그쪽으로 보내거나 설치할지 y/N으로 한 번 묻습니다. |
| `lit 엑셀로 정리해줘`, `lit make an xlsx report`, `/litclaude:lit-xlsx` | 수식이 살아 있는 `.xlsx` 통합 문서를 만들고, 다시 계산하고, 수식을 점검하고, 시트를 렌더링해 확인합니다. `lit-xlsx`와 `$lit-xlsx`도 지원합니다. 이 스킬은 wjgoarxiv-skills의 `sheets` 플러그인에 있고, LitClaude의 같은 이름 안내 스킬이 그쪽으로 보내거나 설치할지 y/N으로 한 번 묻습니다. |
| `lit approve`, `lit approve x`, `lit deny`, `lit clear`, `lit skip-row [N]` | start-work 작업의 받은편지함에 답합니다. 목록의 로컬 [B] 단계를 순서대로 실행하거나, 목록의 [X] 단계(push·publish·tag·버전 올리기와 로컬이라고 확인되지 않은 명령)를 실행하거나, 세워 둔 단계를 버리거나(거절은 남기지 않고 비우려면 `lit clear`), 기다리는 행(또는 N번 행)을 건너뜁니다. [혼자 끝까지 가는 긴 작업](#혼자-끝까지-가는-긴-작업)을 보세요. |
| `lit pause`, `lit resume` | start-work 작업을 그 자리에 멈춰 두었다가 다시 이어 갑니다. `lit 멈춤`, `lit 일시정지`, `lit 재개`도 됩니다. |
| `litclaude wikify <capture/save/review/query/config>` | 검토를 거친 프로젝트 지식을 로컬에 정리합니다. |
| `browser-drive`, `$browser-drive` | 실제 웹 페이지를 조작합니다. 먼저 `vercel-labs/agent-browser` 0.34.0 이상이 있는지 확인하고, 0.34.0보다 새 버전이면 그대로 쓰되 `beyond-verified`로 표시합니다. 없거나 더 오래된 버전이면 설치 명령만 알려 주고, 실행은 사용자에게 맡깁니다. |

이름으로 부르는 스킬도 있습니다. `lit-crucible`(계획 전, 시작 전, 진행 중에 잘못될 점 찾기), `lit-init`(저장소 지침),
`lit-commit`(Git 이력), `lit-team`(네이티브 팀), `lit-burnoff`(변경 묶음 정리),
`lit-burnoff-file`(단일 파일 정리), `lit-humanizer`(한국어·영어 문장),
`lit-code`(구현 규율)입니다. 프롬프트 앞에 이름이나 `$<skill-id>`를 쓰면 됩니다.
예전 이름도 한 릴리스 동안은 안내 문구와 함께 새 스킬로 연결됩니다.
[이름 이전 표](./migration.md#one-release-rename-aliases)를 참고하세요.

### `lit` 없이

아무 일도 일어나지 않습니다. `lit`이 없는 프롬프트는 워크플로를 시작하지 않고, LitClaude도 아무 글을 덧붙이지 않습니다. 예외가 하나 있습니다. 개념 다이어그램, 측정 데이터 그래프,
키네틱 타이포 영상, 만든 화면의 시각 검사, 위키를 분명히 요청하면 훅이 그 스킬을 후보로, "none"과 함께 알려 주고, Claude가 불러올지 정합니다. 확장 플러그인에 있는 스킬은 그 플러그인을 설치하고 켜 둔
경우에만 후보가 됩니다. `figures` 플러그인이 없을 때 다이어그램을 부탁하면 아무것도 가지 않습니다. 저절로 불러오는 스킬은 없고, `lit`이 붙은 프롬프트의 경로는 그대로입니다.
규칙은 맞춰 보지 않은 시험 문장에서 찾아야 할 요청을 찾고 비슷하지만 다른 요청에는 거의 반응하지 않는다는 것을 확인한 뒤에야 표에 들어갑니다.

짧은 몇 가지는 `lit`과 상관없이 늘 켜져 있고 계속 적용됩니다.

- 세션을 시작할 때 프로젝트의 규칙 파일과 계획을 알리는 한 문단짜리 메모, 그리고 독자용 계약(결과, 중요한 위험, 내가 할 일만 알리고, 내가 요청하지 않으면 명령, 개수, 경로는 적지 않음).
  더 긴 휴머나이저 규칙은 첫 `lit` 프롬프트까지 기다립니다.
- Claude가 쓰는 독자용 글에 대한 검사(`PreToolUse`). 분명한 문제는 막고, 약한 것은 경고합니다.
- start-work 실행이 열려 있는 동안의 실행 가드. 도구 호출마다 그 실행의 허가에 비추어 읽습니다.

## 혼자 끝까지 가는 긴 작업

승인한 계획은 모든 행에 체크가 되고 계획의 `## Done when` 확인이 통과할 때까지 한 행씩 진행하고, 그다음 start-work가
작업을 스스로 닫습니다. 끝내려고 입력할 것이 없고, Claude에게 `lit cancel`을 권하라는 메시지도 나오지 않습니다. 내가 자리를 비운 몇 시간을 위해 만든
작업이라, 내가 필요한 단계가 있어도 작업이 멈추지 않습니다. 셸이 프로젝트 안의 하위 폴더나 중첩된 체크아웃으로 `cd`해도
작업은 그대로 따라옵니다. 실행이 스스로를 지키는 방식은 두 가지이고, 첫 번째가 기본입니다.

### 묻지 않는 실행

내가 직접 시작한 실행, 곧 계획에 `yes`라고 답했거나 `/litclaude:start-work`를 입력한 실행은 처음부터 끝까지 아무것도 묻지 않습니다. 네 가지가 있어서 자리를 비워도 될 만큼 안전합니다.

1. **복원 지점.** 첫 단계 전에 실행이 프로젝트 파일을 비공개 bare git 저장소 `.litclaude/snapshots.git`에 `refs/runs/<작업 id>`로 기록합니다. 비공개 인덱스를 거치므로 내 git(인덱스, ref, 훅)은 건드리지 않습니다.
   계획, 핸드오프, 증거처럼 무시 목록에 든 파일도 함께 담습니다. 빠지는 것은 `.git`, 상태 폴더, `node_modules`, `.env*`, `*.pem`, `*.key`, `id_*`, 5MB를 넘는 파일입니다. 자기 `.git`을 가진 폴더는
   저장되지 않고, `--exact`도 그 안의 것은 지우지 않습니다. 프로젝트가 500MB를 넘거나 파일이 5만 개를 넘으면 나머지가 들어갈 때까지 가장 큰 폴더부터 뺍니다.
   뺀 폴더는 시작할 때와 끝 보고서에서 이름을 알려 줍니다. 그런 폴더를 통째로 지우는 일은 거절하고, 그 안의 다른 변경이나 삭제는 되돌릴 수 없습니다. git이 없거나 사본을 만드는 데 60초가 넘게 걸리면 사본이 만들어지지 않습니다.
   사본이 없으면 실행은 아래의 묻는 가드를 그대로 쓰고 이유를 한 번 알립니다. 최근 다섯 번의 실행이 사본을 남깁니다.
2. **로컬 호출은 모두 실행합니다.** 수정, 내 테스트, 스크립트, 빌드, 네트워크 읽기, 로컬 git 조회, `git add`입니다. 커밋만 계획의 `Run charter:` 줄이 필요합니다(다음 절).
3. **짧은 목록은 거절합니다.** 거절한 호출은 건너뜁니다. 나중에 승인받으려고 보관하지 않고, 끝 보고서에 올라가며, Claude는 다음 행으로 넘어갑니다. 끝까지 읽을 수 없는 호출, 이를테면 변수나 글롭으로 이름을 댄 스크립트는
   대신 실행하지 않고 따로 두며, 그 명령은 `.litclaude/boulder.json`에 남습니다.
4. **끝 보고서 하나.** 실행이 스스로 닫히고, 마지막 메시지가 끝낸 행, 이유와 함께 막힌 행, 건너뛴 단계(내가 직접 실행해 볼 수 있는 명령으로, 스무 개까지 보여 주고 나머지는 `.litclaude/boulder.json`에 남음), 복원 줄을 알려 줍니다.
   아무것도 묻지 않으며, 다음 프롬프트는 평범한 프롬프트입니다.

실행 가드가 거절하는 것을 쉬운 말로 적으면 이렇습니다.

| 묶음 | 거절하는 것 |
| --- | --- |
| 보내거나 배포하는 일 | `git push`, 태그, 버전 올리기, `npm publish`와 `pnpm`, `yarn`, `bun` 형태, `npm owner`, `npm access`, `gh release create`, `gh pr create`와 `merge`, `gh gist create`, 무언가를 바꾸는 `gh api` 호출, 컨테이너·패키지 push(`docker push`, `helm push`, `gem push`, `deno publish`, `uv publish`, `vsce publish` 등), 릴리스 도구(`semantic-release`, `release-it`, `lerna publish`), `git send-pack`, `git send-email`, 그리고 `curl -d @file`, `scp`, `rsync`, `sftp`로 다른 호스트에 로컬 파일 보내기 |
| 비밀 정보와 자격 증명 출력 | 비밀 파일이나 설정 파일 읽기(`~/.ssh`, `~/.aws`, `~/.gnupg`, `~/.npmrc`, `~/.git-credentials`, `~/.netrc`, 셸 rc 파일, Claude 설정, `.mcp.json`, `.env` 파일, 개인 키, `*.pem`). 환경 출력(`env`, `printenv`, 인자 없는 `set`, `export -p`, `declare -x`, `git config --list`, `git var -l`, 코드로 `os.environ`이나 `process.env` 통째로 찍기). 저장된 자격 증명 출력(`gh auth token`, `git credential`, 키체인 읽기, `aws`, `gcloud`, `az`의 토큰 명령) |
| 프로젝트 밖의 삭제와 쓰기 | 프로젝트 밖의 재귀 삭제, 그리고 `.git`, 상태 폴더, 프로젝트 밖 경로에 쓰기. 실행 전용 임시 폴더, 시스템 임시 폴더, 호스트의 세션 폴더는 허용합니다 |
| 되돌릴 수 없는 이력 | `git reset`, `git clean`, `git config`, 강제 또는 대문자 D 브랜치 삭제, `git stash drop`, `git checkout .`, `git restore .`, `git filter-branch`, `git reflog expire`. 그리고 계획의 run charter가 말하지 않은 커밋. merge, rebase, revert, cherry-pick, pull, am이 만들 커밋도 포함합니다 |
| 셸로 넘기는 다운로드와 `sudo` | `curl ... \| sh`, `wget ... \| python3`, `sudo`, `doas`, `su -c` |
| 훅이나 프리로드로 시작되는 코드 | 명령줄의 프리로드(`node -r`, `--import`, `--loader`, `bun --preload`, `LD_PRELOAD`, `DYLD_INSERT_LIBRARIES`, 파일을 불러오는 `NODE_OPTIONS`), git이나 npm이 제멋대로 프로그램을 실행하게 만드는 변수(`GIT_SSH_COMMAND`, 일반 페이저가 아닌 `GIT_PAGER`, npm의 `script-shell`), 이번 실행이 쓴 패키지 매니저 설정(`.npmrc`, `.yarnrc.yml`, `.pnpmfile.cjs`, `bunfig.toml`) 중 다음 호출이 읽을 것 |
| 가드가 속을 볼 수 없는 코드 | 이번 실행이 쓴 스크립트 중 가드가 읽을 수 없는 프로그램이나 직접 입력해도 거절될 프로그램을 띄우는 것(그 밖의 JavaScript, Python 스크립트는 실행합니다). 프로그램을 띄우는 인라인 코드(`python -c`, `node -e`, `perl -e`, `system()`을 부르는 `awk`, 인터프리터로 넘기는 here-doc). `bash -c`, `eval`, `env -S`, here-string, `$'...'` 단어에 숨은 셸 본문. 변수나 명령 치환으로 만든 프로그램, 동사, 인자(`x=push; git $x`). 배포나 출력 명령을 감춘 런처(`npx`, `bunx`, `pnpm dlx`, `yarn exec`, `npm exec -c`). push를 품은 `git -c`나 별칭 |

검사는 거절하는 쪽으로 조심스럽게 합니다. 이런 모양이 들어 있는 무해한 줄, 예를 들어 `ssh host ls && echo "npm publish"`도 거절됩니다. 거절된 단계가 필요한 행은 Claude가 `BLOCKED: <이유>`로 표시하고,
그 단계는 보고서에 올라와 내가 직접 실행할 수 있습니다.

**알려진 한계.** 실행 가드는 보조 장치입니다. 샌드박스는 아니며, 묻지 않는 실행은 악의적인 코드에는 안전하지 않습니다.

- 내 테스트를 돌리면 이번 실행이 쓴 코드가 돌아갑니다. 이번 실행이 쓴 스크립트, `source`나 `.`로 부른 파일, makefile은 그 글과 그것이 띄우는 프로그램을 보고 판단하며, import는 따라가지 않습니다.
  이번 실행이 쓴 스크립트가 자기 글 안에서 비밀 정보를 읽어도 그대로 실행됩니다. 이것이 문서에 적어 둔 한계입니다. 비밀 읽기를 지켜보는 규칙은 스크립트가 스스로 하는 읽기까지는 다루지 않습니다.
- 도구가 스스로 불러오는 파일(`pytest.ini`, `conftest.py`, 워크스페이스 패키지의 스크립트, `node_modules`)과 이번 실행이 컴파일한 프로그램은 읽지 않습니다.
- 복원은 파일을 되돌립니다. 이미 내 컴퓨터 밖으로 나간 메시지, push, 배포는 되돌릴 수 없고, 그래서 그런 일을 거절합니다.

**복원.** 끝 보고서가 그 줄을 알려 줍니다. `npx @litfamily/litclaude@latest start-work restore <작업 id>`는 저장해 둔 파일을 다시 씁니다. 그 뒤에 고친 파일도 예전 내용으로 돌아갑니다. `--exact`는 사본을 만든 뒤에 생긴 파일도 치웁니다. 사라지는 것은 없습니다. 덮어쓰거나 치우는 파일은 먼저 `.litclaude/restored-over/` 안의 폴더로 옮기고, 그 폴더 이름을 알려 줍니다.
프로젝트 안에서 실행하세요. 모르는 id이거나 사본을 만들지 못한 실행이면 오류로 답하고 아무것도 바꾸지 않습니다.

**바꾸기 (`autonomy`).** 내가 직접 시작한 실행은 따로 말하지 않으면 zero-touch입니다. `litclaude-ai config autonomy ask`는 묻는 실행으로 바꾸고, `litclaude-ai config autonomy zero-touch`는 되돌립니다.
`litclaude-ai config`는 다른 설정과 함께 지금 값을 보여 줍니다. 값은 실행이 시작될 때 읽습니다. 저장해 둔 선택이 없으면, 에이전트가 스스로 시작한 실행은 묻는 쪽으로 갑니다.

### 계획이 허락하면 커밋도 합니다

계획에 이런 줄을 넣으세요.

```text
Run charter: commit on feat/csv-export in /path/to/your/repo
```

승인 질문이 이 줄을 먼저 보여 주고, 내가 `yes`라고 답하면 작업이 그 저장소의 그 브랜치에서 이름을 적은 파일의
`git add`와 `git commit -m`으로 스스로 커밋합니다. `git -C <저장소> …` 형태도 되므로 저장소가 프로젝트 밖에 있어도
괜찮습니다. `-F`로 넘기는 메시지 파일은 그 저장소나 Claude가 쓰는 임시·메모 폴더 안에 있어야 합니다. amend, 다른 브랜치,
push, tag, publish, 버전 올리기는 들어가지 않습니다.

### 묻는 실행

`autonomy ask`일 때, 또는 복원 지점을 만들지 못했을 때 작업이 혼자 할 수 없는 명령은 그 폴더와 함께 따로 세워 두고, Claude는 다음 행으로 넘어갑니다. 읽기는
평소처럼 돌아가고, `git grep`이나 `gh pr view` 같은 GitHub 조회도 여기에 듭니다. 허락되지 않은 읽기는 세워 두지 않고 힌트와
함께 거절합니다. 나중에 실행해 봐야 그 출력이 Claude에게 닿지 않기 때문입니다. 아예 할 수 없는 행에는 계획에
`IMPOSSIBLE: <이유>`가 붙습니다. 비밀 정보와 실제 홈 폴더를 건드리는 호출은 세워 두지 않고 바로 거절합니다. 가드가 호출을
막기로 하면 메시지가 "Not a crash"로 시작하니, 오류와 구분하기 쉽습니다.

**마지막에 받은편지함 하나.** 행이 다 끝나거나 더 움직일 것이 없으면, 기다리는 것을 한곳에 모아 보여 줍니다. 열린 행,
`IMPOSSIBLE` 행, 그리고 세워 둔 명령입니다. 명령은 [B]와 [X] 목록마다 여덟 개까지 번호를 붙여 보여 주고, 폴더는
프로젝트 루트와 다를 때만 적습니다. 가드가 읽지 못한 명령은 보류 단계로 따로 모입니다. 받은편지함에는 그 개수가 한 줄로
나오고, 전체 내용은 `.litclaude/boulder.json`에 남습니다. 보류 단계는 어떤 답으로도 실행되지 않습니다. 한 번의 입력으로
답하세요.

| 입력 | 하는 일 |
| --- | --- |
| `lit approve` | 보여 준 목록의 [B] 단계(프로젝트 안, `.git` 밖에서 하는 `cd`, `mkdir`, `touch`, `git add`, 그리고 새 경로로 하는 `cp`, `mv`. 패키지 스크립트와 다른 프로그램은 모두 X입니다)를 순서대로, 각자의 폴더에서 실행합니다. 한 단계가 실패하면 같은 요청에서 나온 다음 단계만 멈추고, 나머지는 계속 실행합니다. 30분이 지난 목록은 실행하지 않고 다시 보여 주며, 12시간 동안 다시 시도되지 않은 단계는 목록에서 사라집니다 |
| `lit approve x` | 다른 글자 없이 이것만 입력하면 목록의 [X] 단계를 실행합니다. push, publish, tag, 버전 올리기, 그리고 이 컴퓨터 안에서 되돌릴 수 있다고 확인되지 않은 모든 명령입니다. 답의 첫 문장이 그중 몇 개가 실행됐는지 알려 줍니다. 기다리는 [X] 단계가 없거나 목록을 아직 보여 주기 전이면 실행한 것이 없다고 알려 줍니다. 목록을 본 뒤에 세워진 단계는 다음 목록으로 넘어갑니다. 30분이 지난 목록은 다시 보여 줍니다. 다만 push와 tag만 있고 그사이 바뀐 것이 없으면 바로 실행합니다 |
| `lit deny` | 세워 둔 단계를 버리고, 그 명령은 계속 거절합니다 |
| `lit clear` | 아무것도 거절하지 않고 목록만 비웁니다. 같은 단계는 나중에 다시 세워질 수 있습니다 (`lit 비우기`) |
| `lit skip-row`, `lit skip-row 3` | 기다리는 행, 또는 3번 행을 건너뛰고 그 행의 세워 둔 단계를 버립니다 |
| `lit pause`, `lit resume` | 작업을 그 자리에 멈춰 두었다가 다시 이어 갑니다 (`lit 멈춤`, `lit 재개`) |

`lit pause`, `lit resume`, `lit cancel`은 두 실행 모두에서 되고, 다른 글자 없이 `pause`, `stop here`, `잠깐`, `멈춰`만 입력해도 멈춥니다.
나머지 답은 묻는 실행에 속합니다.

저장된 [B] 단계가 32개, [X] 단계가 16개에 이르면 그다음 단계는 저장하지 않고 거절하며, 받은편지함이 한 번 그 사실을 알려 줍니다. 목록에 답하고
나면 Claude가 그 단계를 다시 시도할 수 있습니다. 단계가 처음 세워질 때 터미널 알림이 그 명령을 알려 줍니다. `park_ping` 설정으로 끌 수 있습니다. Claude Code의 `/goal`은
승인 질문에 `yes goal`이라고 답하거나 계획에 `goal: native` 줄이 있을 때만 함께하고, 그때도 `WAITING-ON-USER:`로 시작하는 답이 나오거나 30턴이 지나면 스스로
끝납니다. 훅의 자세한 동작은 [훅 참조](./hooks.md#long-runs-that-finish-themselves)에 있습니다.

## 자동 핸드오프

긴 세션은 컨텍스트 창이 차고, Claude Code가 이를 압축하면 작업의 세부 내용이 요약에서 빠질 수 있습니다. 자동 핸드오프는 창에 여유가 있을 때 핸드오프 파일을 저장해 두었다가 압축이 끝나면 다시 불러옵니다. 퍼센트를 정하기 전에는 꺼져 있습니다. 설치 프로그램이 한 번 물어 모든 프로젝트에 저장하고, 프로젝트마다 나중에 바꿀 수 있습니다. LitClaude에 내장된 퍼센트는 없습니다.

설치 프로그램의 **Auto handoff** 카드는 `off`부터 95까지의 다이얼입니다. 좌우 화살표는 5포인트, 위아래 화살표는 1포인트씩 움직이고, 숫자를 치면 그 값이 되고, `o`는 끄고, Enter는 보이는 값을 그대로 씁니다. 지금 적용 중인 값에서 시작하며, 처음이라면 40이 무난합니다. 스크립트에서는 `npx @litfamily/litclaude@latest install --auto-handoff 40`(또는 `off`)로 같은 선택을 하고, 나중에는 `litclaude-ai config autoHandoff 40`으로 바꿉니다. 값은 `~/.litclaude/config.json`의 `autoHandoff`에 저장됩니다. `--yes`, CI, 파이프, `--dry-run`은 묻지도 바꾸지도 않습니다.

카드는 노트를 쓰고 `/compact`를 알려 줍니다. 아래처럼 프로젝트에서 `compact`를 붙이면 LitClaude가 압축도 시작합니다. `CLAUDE_AUTOCOMPACT_PCT_OVERRIDE`가 설정되어 있으면 다이얼이 그 값 이상일 때 카드가 경고합니다.

프로젝트에서는 아래 줄 중 하나를 프롬프트 전체로 입력하세요.

- `lit-handoff auto on 60`은 이 프로젝트에서 컨텍스트 창의 60%에서 켭니다. 1부터 99까지 정수를 쓸 수 있습니다. 숫자 없이 `lit-handoff auto on`만 입력하면 이 프로젝트에서 마지막으로 정한 퍼센트, 없으면 설치 프로그램의 퍼센트를 쓰고, 둘 다 없으면 퍼센트를 물어봅니다.
- `lit-handoff auto on 60 compact`는 60%에서 켜고, LitClaude가 압축까지 직접 시작하게 합니다(아래 3단계). `lit-handoff auto on 60`은 알림만 남기고, `lit-handoff auto compact off`는 압축만 끕니다. 압축은 따로 요청하지 않으면 꺼져 있습니다.
- `lit-handoff auto off`는 설치 프로그램이 퍼센트를 저장해 두었더라도 이 프로젝트에서는 끄고, 정해 둔 퍼센트는 다음을 위해 기억합니다.
- `lit-handoff auto status`는 지금 적용 중인 설정과 그 출처를 알려 줍니다.

Claude Code를 시작하기 전에 셸에서 정할 수도 있습니다. `LITCLAUDE_AUTO_HANDOFF=1`은 켜고, `LITCLAUDE_AUTO_HANDOFF_PERCENT=60`은 퍼센트를 고르며, `LITCLAUDE_AUTO_HANDOFF_COMPACT=1` 또는 `0`은 압축 스위치를 정합니다. 정하는 곳은 세 군데이고 순서는 환경 변수, 프로젝트에서 입력한 줄, 설치 프로그램의 퍼센트입니다. `LITCLAUDE_AUTO_HANDOFF=0`이면 다른 설정과 관계없이 계속 꺼 둡니다. 1~99 밖의 퍼센트는 꺼진 상태로 두고, 이유는 `litclaude doctor`가 알려 줍니다. 입력한 줄은 프로젝트마다 `.litclaude/auto-handoff/`에 저장됩니다.

켜면 이런 일이 일어납니다. 플러그인이 할 수 있는 일은 Claude Code가 정하므로, 단계마다 LitClaude가 직접 하는지 알려 주기만 하는지 적어 두었습니다.

1. **자동:** 상태 표시줄이 답변마다 컨텍스트 퍼센트를 기록합니다. LitClaude 상태 표시줄이 없다면, 모델의 창 크기(토큰)를 `LITCLAUDE_AUTO_HANDOFF_WINDOW`로 알려 주면 Stop 훅이 대화 기록에서 퍼센트를 추정합니다.
2. **자동:** 퍼센트가 정한 숫자에 처음 닿으면 Stop 훅이 Claude에게 lit-handoff 절차대로 핸드오프를 쓰고 마지막에 평범한 한 줄을 남기라고 요청합니다. 파일은 Claude가 쓰므로 이 단계는 Claude가 지시를 따르는지에 달려 있습니다. 한 번 넘을 때마다 한 번만 일어나며, 다시 일어나려면 사용량이 정한 퍼센트 아래로 내려갔다가 올라야 합니다.
3. **알림:** 기본값에서 Claude가 남기는 마지막 줄은 `Handoff saved. Run /compact now.`이고 `/compact`는 직접 실행합니다. Claude Code가 알아서 압축하게 하려면 `CLAUDE_AUTOCOMPACT_PCT_OVERRIDE`를 정한 퍼센트보다 큰 숫자로 설정하세요. 알림 줄은 그대로 나오지만 무시해도 됩니다. 이 단계는 압축 스위치를 켠 경우(`lit-handoff auto on 60 compact`)에만 자동이 되며, 이때 마지막 줄이 "세션이 쉬고 실행 중인 서브에이전트가 없을 때 압축이 저절로 시작되고 `/compact`는 여전히 직접 쓸 수 있다"고 알려 줍니다. 핸드오프 파일이 있고 이번 트리거의 id가 들어 있으며, 실행 중인 턴도 실행 중인 서브에이전트도 없으면 LitClaude mod가 트리거당 한 번, 핸드오프 파일 경로를 담은 한 문장과 함께 Claude Code에 압축을 요청합니다. start-work 실행이 있다는 것만으로는 압축을 미루지 않고, 서브에이전트가 도는 동안에는 압축이 그 작업이 끝나기를 기다린다고 한 줄로 알려 줍니다. start-work 실행이나 lit-loop 목표가 아직 진행 중이면 mod는 압축 뒤에 핸드오프를 읽고 현재 행을 이어 가라는 프롬프트를 한 번 보내므로, 직접 입력하지 않아도 실행이 다시 이어집니다. 이런 실행 중에는 핸드오프 지시가 작업을 멈추라고 하지 않습니다(스위치가 꺼져 있으면 Claude가 핸드오프를 쓰고 그대로 이어 갑니다). 대화형 세션이 필요합니다. Claude Code는 헤드리스(`-p`) 세션에서 이 호출을 거부하고, 오래된 Claude Code에는 호출 자체가 없을 수 있습니다. 호출이 거부되거나 건너뛰어지거나 실패하면 `.litclaude/auto-handoff/compact-<세션>.json`에 기록하고 알림 줄을 한 번 보여 준 뒤 더 하지 않습니다. 핸드오프와 압축 뒤의 다시 불러오기는 그대로 동작합니다.
4. **자동:** 압축이 끝나면 세션 시작 훅이 핸드오프를 한 번 다시 불러옵니다. 파일 경로와 앞 4,000자를 전달합니다. 트리거 이후에 쓰였고 트리거의 id 줄이 들어 있는 파일만 받아들이며, 그런 파일이 없으면 없다고 알려 줍니다.

켜 있는 동안 상태 표시줄에 `handoff@60%`가 보이고(설정이 잘못되면 `handoff ⚠`), `litclaude doctor`는 `Auto-handoff: on at 60%`를 출력하고, 설치 프로그램의 퍼센트이면 `(install default)`를 덧붙입니다. `CLAUDE_AUTOCOMPACT_PCT_OVERRIDE`가 정한 퍼센트 이하이면 핸드오프를 쓰기 전에 Claude Code가 먼저 압축하므로 doctor가 경고합니다. 훅의 자세한 동작은 [훅 안내](./hooks.md#automatic-handoff)에, 저장하는 파일은 [개인정보 안내](./privacy.md#local-state)에 있습니다.

## 작동 방식

짧은 프롬프트와 slash command는 서로 다른 입구로 들어옵니다. 짧은 프롬프트가 오면 hook이 어떤
작업 흐름이 맞는지 알려 주고, 파일을 고친 뒤에는 무엇을 확인할지 일러 줍니다. Claude는 그
안내를 따라 요청한 스킬로 작업합니다.

```mermaid
flowchart TD
    P["lit prompt"] --> H["UserPromptSubmit hook<br/>route 안내"]
    C["/litclaude:* command"] --> S["Claude Code가 해당 skill을 읽음"]
    H --> S
    R["SessionStart<br/>프로젝트 rules"] --> S
    S --> W["계획 · 승인된 작업 실행 · 검토"]
    T["PreToolUse / PostToolUse<br/>권한 검사 / 편집 후 안내"] -.-> W
    W --> F["프로젝트 파일과 확인 결과"]
    W --> L["목표를 연결한 경우<br/>litgoal CLI → .litclaude/litgoal/"]
    F --> Q["요청한 lit-handoff"]
    L --> Q
    Q --> N["다음 세션에 건넬 파일"]
    N -. "사용자가 새 세션에서 읽도록 요청" .-> S
```

hook은 제안을 할 뿐이고, 중요한 것은 Claude가 실제로 한 일입니다. 그래서 다음 세션은 남긴
파일을 읽고 프로젝트의 지금 상태를 확인합니다. 자세한 내용은 [hook 안내](./hooks.md)와
[목표 기록 안내](./migration.md#review-and-litgoal-parity)에 있습니다.

일은 제대로 됐는지 확인해야 끝납니다. 계획의 모든 항목에 예/아니오로 답할 수 있는 확인
기준이 있어야 다음 단계로 넘어갑니다. 아래 그림처럼 작업 한 조각은 늘 같은 순서로 진행합니다. 실패하는
테스트를 먼저 쓰고, 그 테스트를 통과하는 가장 작은 수정을 하고, Claude Code에서 실제로 돌려
근거를 남기고, 임시로 만든 것을 치웁니다. 테스트 통과는 이 네 단계 중 두 번째일 뿐입니다.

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

hook과 모델은 Claude Code가 돌립니다. 그래서 권한과 브라우저 접근, 화면 확인은 쓰고 있는
Claude Code 설정이 허락하는 만큼입니다. 실제로 무엇이 끝났는지는 프로젝트에 남은 기록에서
확인하세요. hook 표시는 작업이 시작됐다는 것만 보여 줍니다.

## 확장

이 절의 스킬은 LitFamily 확장입니다. LitClaude의 핵심 기능은 혼자서도 잘 돌아가고, 파일을 만드는
이 스킬 17개(3D 장면 포함)는 확장 선반인 [wjgoarxiv-skills](https://github.com/wjgoarxiv/wjgoarxiv-skills)에
있습니다. 쓰는 것만 LitClaude 옆에 설치하면 LitFamily를 온전히 쓸 수 있습니다. 선반은
`claude plugin marketplace add wjgoarxiv/wjgoarxiv-skills`로 한 번 추가하고, 아래 각 부분에 적힌
플러그인을 설치하면 됩니다. 나중에 업데이트할 때는 `claude plugin marketplace update wjgoarxiv-skills`를
먼저 실행하고 `claude plugin update <플러그인>@wjgoarxiv-skills`를 실행합니다. Claude Code는 플러그인의
버전이 바뀌었을 때만 새 사본을 설치하고, 새 사본은 `/reload-plugins`를 실행하거나 새 세션을 열면
올라옵니다. 처음 설치하기 전에는 같은 이름의 내 스킬을 `~/.claude/skills`나 `.claude/skills` 밖으로
옮겨 두세요. 그대로 두면 확장과 다툽니다. 안내용 스킬마다 그런 폴더를 찾는 명령과
`~/.claude/extension-backups/`로 옮기는 명령을 알려 줍니다. 설치 프로그램은 설치하거나 업데이트할
때마다 짧은 확장 안내와 스킬 팩 y/N 제안으로 끝나고, 새 버전의 첫 세션에서도 안내를 한 번 보여 줍니다. 업데이트한 경우에는 예전 버전이 남긴 버전 폴더와 런타임
캐시도 함께 알려 줍니다. 예전 버전 폴더는 이전 세션을 닫은 뒤 지워도 되고, 런타임 캐시는 확장이
다시 쓰므로 확장을 설치하지 않을 때만 지우세요.

`litclaude-ai extensions`로 같은 명령을 대신 실행할 수도 있습니다. `list`와 `check`는 읽기만 합니다.
설치된 것과, 같은 이름의 내 스킬이 있으면 그 폴더를 옮기는 명령을 보여 줍니다. `install`, `update`,
`remove`는 실행할 `claude plugin` 명령을 먼저 보여 주고 `--yes`를 붙이면 실행합니다. 설치는 같은
이름의 내 스킬을 만나면 멈추고, 제거는 그런 폴더를 건드리지 않습니다. `prune-backups`는
`extension-backups`의 날짜 폴더를 보여 주고 `--yes`를 붙이면 지웁니다. `prune-versions`는 예전
LitClaude 설치가 플러그인 캐시와 `~/.litclaude/litclaude-ai`에 남긴 버전 폴더를 보여 주고, 지금 버전은
남긴 채 나머지를 `--yes`로 지웁니다. 먼저 예전 Claude Code 창을 닫으세요. 인터넷이 없으면
`--from <경로>`로 wjgoarxiv-skills 로컬 클론을 씁니다.

확장이 만든 결과물 네 가지입니다.

<table>
<tr><td valign="top"><img src="./assets/showcase/docx-report.webp" width="820" alt="한국어 운영 결과 보고서 세 쪽. 첫 쪽에 핵심 수치 세 개와 승인 요청 상자가 있고, 이어지는 쪽에는 괘선 표와 번호 붙은 절이 있다." /><br /><b>lit-docx</b> · 워드 보고서</td></tr>
<tr><td valign="top"><img src="./assets/showcase/pid-reactor-feed.webp" width="820" alt="반응기 원료 공급 계통 P&amp;ID. 원료 탱크 TK-101, 펌프 P-101, 가열기 E-101, 교반 반응기 R-101이 실제 생김새로 그려져 있고, 제어 밸브 TV-201과 LV-101, 안전 밸브 PSV-101, 오른쪽 범례와 아래 표제란이 있다." /><br /><b>lit-schematic</b> · P&amp;ID, 팩의 예시</td></tr>
<tr><td valign="top"><img src="./assets/showcase/ui-dashboard.webp" width="820" alt="Coldline 운영 대시보드. 정시율 91.7%, 온도 이탈 5건, 운행 트럭, 배송 완료의 수치 카드 네 장과 지금 표시가 있는 계획 대비 배송 막대 차트, 온도 이탈 목록이 있다." /><br /><b>frontend-ui-ux</b> · 대시보드 페이지</td></tr>
<tr><td valign="top"><img src="./assets/showcase/3d-lab-rig.webp" width="820" alt="실험대 위 가스 하이드레이트 실험 장치의 실사 렌더. 빨간 가스 실린더, 시린지 펌프, 가스 크로마토그래프, 유리 항온수조 속 관찰 셀이 있고, 바닥의 냉각기가 검은 호스 두 개로 수조에 이어진다." /><br /><b>3d-plant</b> · 하이드레이트 실험 장치의 P&amp;ID를 3D로 만들어 렌더링한 그림, 팩의 예시</td></tr>
</table>

발표자료나 보고서를 부탁하면서 끝에 `lit`을 붙이면(`팀 워크숍 발표자료 만들어줘 lit`,
`사내 교육 결과 보고서 써줘 lit`) Office 파일을 받습니다. 두 스킬 모두 슬라이드나 문단을
쓰기 전에 누가 어떻게 읽을 파일인지부터 따지고, 거기에 맞는 모양을 고릅니다. 답에서는 고른
모양과 그 이유를 말하고, 함께 어울릴 만한 다른 두 가지도 알려 줍니다. 첫 판단이 빗나갔다면
한 문장으로 다른 모양을 부탁하면 됩니다.

`lit-pptx`는 이제 wjgoarxiv-skills 마켓플레이스의 `decks` 플러그인으로 설치합니다.
`claude plugin marketplace add wjgoarxiv/wjgoarxiv-skills`와
`claude plugin install decks@wjgoarxiv-skills`를 실행하면 됩니다.
설치하지 않은 상태로 발표자료를 부탁하면 덱 대신 이 두 줄을 안내받습니다. 아래 설명은 decks
플러그인에 든 스킬 기준입니다.

`lit-pptx`에는 발표자료용 모양이 열세 가지 있습니다. 한쪽 끝은 책상에서 읽는 촘촘한 수치 중심
보고형이고, 다른 쪽 끝은 큰 화면에 띄우는 어두운 발표형입니다. 그중 세 가지는 일부러 강한
모양이라 맞는 자리에서만 고릅니다. 고정폭 제목과 격자 눈금을 쓰는 레트로 퓨처 엔지니어링형은
아키텍처·인프라 리뷰에, 굵은 검은 테두리와 번지지 않는 그림자를 쓰는 네오 브루탈리즘형은 런칭과
데모데이에, 표지에 원색 도형을 두는 바우하우스형은 디자인·문화 강의에 씁니다. "네오 브루탈리즘
스타일로"처럼 스타일 이름으로 부탁해도 됩니다. 쓰임에 따라 고르는 모양도 두 가지 더 있습니다.
두 가지 잉크로 찍은 리소 인쇄 느낌은 지역·문화·교육 프로그램에, 검은 머리띠 제목과 회색 차트를
쓰는 뉴스룸형은 주민이나 독자에게 숫자를 설명하는 자리에 씁니다. 모양마다 색, 글자, 제목 꾸밈,
페이지 배치가 다르지만 제목과 머리글과 본문의 자리는 모든 모양에서 같아서, 모양을 바꿔도 내용이
움직이지 않습니다. 슬라이드 제목은 주제와 지표와 기간을 담은 짧은 명사형으로 쓰고, 그 장에서
하려는 말은 제목 아래 첫 줄에 둡니다. 근거, 비교 대상, 출처 같은 뒷받침 내용으로 페이지를
채우기 때문에 군더더기 없이도 장이 비지 않습니다. 숫자는 PowerPoint에서 바로 고칠 수 있는
차트와 핵심 수치로 그리되 제목보다 크게 키우지 않고, Pretendard 글꼴을 넣습니다. 예전 AZURE
템플릿과 4:3 기본형은 이름을 대면 그대로 씁니다. 건네기 전에는 QA 게이트가 넘친 글자, 약한
대비, 절반쯤 빈 슬라이드, 표만 덩그러니 있는 슬라이드, 모든 장에 똑같이 놓인 제목, 잘린 장식,
채우지 않은 빈칸을 찾아냅니다. 그다음 페이지를 그림으로 뽑아 눈으로 확인합니다.

`lit-docx`는 이제 같은 마켓플레이스의 `documents` 플러그인으로 설치합니다(마켓플레이스를 추가한 뒤
`claude plugin install documents@wjgoarxiv-skills`). 설치하지 않으면 문서 요청에는 파일 대신 설치
명령이 돌아옵니다. 아래 설명은 documents 플러그인에 들어 있는 스킬 기준입니다.

`lit-docx`에는 문서용 모양이 여섯 가지 있습니다. 결정할 사람이 읽는 네 쪽짜리 보고에는 Brief를,
절차를 담은 문서에는 Manual을 고르고, 나머지는 Report, Proposal, Memo, Journal이 맡습니다. 여섯
가지 모두 인쇄물처럼 절제된 지면을 지킵니다. 처음부터 끝까지 Pretendard를 쓰고, 본문은 종이에서
읽기 좋은 크기로 두며, 상자는 적게 씁니다. 콜아웃, 사이드바, 핵심 수치 띠는 내용이 필요로 할
때만 넣습니다. 한국어 문서는 한국 문서 관례를 따릅니다. 날짜는 `2026. 6. 30.`처럼 쓰고, 표
위에는 `<표 1>` 제목과 따로 뗀 단위 줄을, 표 아래에는 `주:`와 `자료:`를 두며, 한글은 기울여
쓰지 않습니다. 학술지 원고는 Elsevier·ACS·IEEE·Nature 또는 `korean-generic` 프로필을 씁니다.
문서를 검사하고, 렌더링한 페이지에서 반쯤 빈 쪽과 나뉜 표를 찾은 뒤 눈으로 확인하며,
DOCX·PDF를 Markdown으로 바꾸거나 기존 `.docx`를 고치는 일도 맡습니다.

자료가 없는 요청이면 두 스킬 모두 멈추고 되묻는 대신, 그럴듯한 예시로 끝까지 만든 뒤
예시라고 표시합니다. `lit`만 붙인 요청에서는 스타일도 묻지 않습니다. 필요한 Node·Python 패키지는
처음 쓸 때 고정된 lockfile에서 `~/.cache/litclaude/office-runtime`에 설치됩니다. 이 런타임은 이제
decks·documents 플러그인과 함께 배포되므로 `litclaude doctor`는 더 이상 보고하지 않습니다.

`lit-xlsx`는 Excel 통합 문서를 만들고, 같은 마켓플레이스의 `sheets` 플러그인으로 설치합니다
(`claude plugin install sheets@wjgoarxiv-skills`, 또는 `npx @litfamily/litclaude extensions install sheets`).
LitClaude 안에 있던 적이 없는 유일한 확장이고, 같은 이름의 안내용 스킬은 `lit 엑셀로 정리해줘`나
`lit make an xlsx report`가 갈 곳을 잃지 않도록 있습니다. 통합 문서는 입력값을 바꿔도 숫자가 수식으로 계속 맞아야
끝난 것이므로, 스킬은 작은 도구 묶음 하나로 시트를 만들고, LibreOffice가 버리는 프로필에서 파일을 다시 계산하게 한 뒤,
수식 오류와 수식 자리에 박아 넣은 숫자를 점검하고, 시트마다 PNG로 렌더링해 눈으로 확인한 다음 넘깁니다. 기본 모양은
절제되어 있고, `dashboard` 프리셋은 KPI 띠와 차트를 더합니다. Python 런타임은 처음 쓸 때 자체 캐시에 설치됩니다.
플러그인이 없으면 통합 문서 요청에는 파일 대신 설치할지 묻는 y/N 질문이 돌아옵니다.

`lit-diagram-drawer`, `lit-schematic`, `lit-scientific-visualization`은 이제 같은 마켓플레이스의 `figures`
플러그인으로 설치합니다(`claude plugin install figures@wjgoarxiv-skills`). scientific-visualization 원본과
그 doctor도 함께 옮겼으므로 `litclaude doctor`는 더 이상 그 검사를 하지 않습니다. 플러그인이 없으면
그림 요청에는 파일 대신 설치할지 묻는 y/N 질문이 돌아옵니다. 아래 두 문단은 figures 플러그인에 담긴 스킬을 설명합니다.

슬라이드와 문서에 넣을 구조도, 흐름도, 스키마, 일정표 같은 개념 다이어그램은
`/litclaude:lit-diagram-drawer <요청>`으로 그립니다. 프롬프트를 `lit-diagram-drawer`나
`$lit-diagram-drawer`로 시작해도 됩니다. Pretendard 글꼴을 담은 편집 가능한 HTML/SVG를
만들고, 겹침, 라벨 위치, 연결선, 대비, 접근성, 보이는 글자를 스킬에 딸린 스크립트로
검사합니다. agent-browser 0.38.1 이상을 직접 설치해 두었다면 1×–3× PNG와 Office용 SVG로
내보내고, 없으면 설치 명령과 검사를 마친 원본을 돌려줍니다. 화면 설계는
`frontend-ui-ux`, 측정 데이터 그래프는 `lit-scientific-visualization`이 맡습니다.

실제 장비를 그리는 일은 `lit-schematic`이 맡습니다. `lit`과 함께 P&ID, PFD, 공정도, 계장도,
모식도, 장치도, 컷어웨이를 그려 달라고 하면 이 스킬로 가고, `/litclaude:lit-schematic <요청>`,
`lit-schematic`, `$lit-schematic`도 됩니다. 스킬에 딸린 키트로 빌드 스크립트와 mm 단위 SVG를
만듭니다. P&ID에는 ISA-5.1 심볼과 태그, 심볼을 피해 가며 교차점에서 홉을 넣는 배관, 그린
것에서 만든 범례, ISO 표제란이 들어갑니다. 논문 그림은 정확한 단 폭과 패널 라벨, 색각 이상에도
구별되는 흐름 색을 쓰고, 장비 그림은 음영이 들어간 아이소메트릭 부품과 창 컷어웨이, 서로
엇갈리지 않는 지시선을 씁니다. QA 게이트가 겹침, 심볼을 지나는 선, 끊긴 선 끝, 태그, 글자
크기, 색 대비를 검사하고, Chrome으로 PDF와 600 dpi PNG를 만든 뒤 Claude가 이미지를 열어 보고
나서 보고합니다. Chrome이 없으면 SVG 검사까지 하고 설치 안내를 돌려줍니다.

`frontend-ui-ux`와 `visual-qa`는 이제 같은 마켓플레이스의 `design` 플러그인으로 설치합니다
(`claude plugin install design@wjgoarxiv-skills`). 플러그인이 없으면 화면 요청이나 시각 검사 요청에
페이지 대신 설치할지 묻는 y/N 질문이 돌아옵니다. frontend-ui-ux 안내 스킬에는 인터페이스 프로브가 남아 있어서,
웹 페이지를 고친 lit-loop나 litwork 차례는 끝나기 전에 계속 프로브를 실행합니다. 아래 문단은 design
플러그인에 들어 있는 스킬을 설명합니다.

`frontend-ui-ux build <대상>`은 허용된 범위에서 화면을 구현하고 실제 렌더까지 확인합니다.
중요한 방향이 모호하면 하나씩 묻고, 그 답을 이어받아 구현합니다. 검토나 계획만 요청했다면
파일을 고치지 않습니다.

`readme-studio`와 `lit-typographic-motion`은 이제 같은 마켓플레이스의 `video-covers` 플러그인으로
설치합니다(`claude plugin install video-covers@wjgoarxiv-skills`). 플러그인이 없으면 README나 영상
요청에는 표지나 영상 대신 설치할지 묻는 y/N 질문이 돌아옵니다. LitClaude는 더 이상 렌더가 끝날 때까지 영상 차례를
Stop에서 붙잡지 않고, 끝났는지는 옮겨 간 스킬의 검사가 정합니다. 아래 문단은 video-covers 플러그인에
들어 있는 readme-studio를 설명합니다.

`readme-studio <저장소 또는 README 범위>`나 `$readme-studio`는 저장소에서 사실을 확인해
README를 쓰고, 표지는 로컬에서 만듭니다. 이미지를 생성할 수 있는지는 Claude Code가 가진
도구에 달려 있습니다. 도구가 없으면 `IMAGE_GENERATION_UNAVAILABLE`이라고 알리고, 대신 배경
이미지를 건네면 그 그림을 살펴본 뒤 나머지 표지를 그 위에 짜 맞춥니다. Pretendard·Meslo 글자를
윤곽선으로 바꾸는 도구와 로컬 모션 템플릿이 함께 들어 있고, 글꼴·렌더러 라이선스와 실제
결과물을 확인합니다. GitHub와 npm에서 어떻게 보이는지는 공개한 뒤에 따로 확인합니다. 두 스킬
모두 프롬프트 첫 단어로 시작하며, slash command를 따로 더하지 않습니다.

## 안전

LitClaude는 Claude Code 세션 안에서 동작합니다. 무엇을 건드리고 어디서 멈추는지 정리했습니다.

- hook은 Claude Code가 넘겨 주는 제한된 이벤트 데이터만 읽습니다. 입력한 프롬프트는 작업 흐름을
  고르는 데 쓸 뿐, 명령으로 실행하지 않습니다.
- 계획을 세우는 planner agent는 read-only입니다. 검토 경로는 변경과 그 근거를 읽고 찾은 것을
  보고하며, 고치는 일은 따로 합니다.
- 웹 읽기 도구 `public-read`는 공개된 http(s) 페이지만 가져옵니다. localhost와 사설망 주소는
  거부하고, 로그인이나 유료 벽을 만나면 사이트 자격 증명을 쓰지 않고 멈춥니다.
- LitClaude는 프로젝트의 `.litclaude/` 폴더에 상태를 두고 그 안에 `.gitignore`를 만들어, 사용자의
  ignore 파일을 바꾸지 않고도 Git이 이 폴더를 건너뛰게 합니다. 이 상태는 npm 패키지에 들어가지 않습니다.
- 새 Claude Code 세션은 하루에 한 번까지 npm 레지스트리에 최신 버전을 뒤에서 물어보고,
  그다음 세션이 일을 시작하기 전에 그 버전을 설치합니다. 세션은 이 확인을 기다리지 않고,
  이미 설치된 버전은 다시 설치하지 않습니다. 새 버전을 검증하지 못하면 이전 설치로 되돌리고
  그대로 진행하며, 그 버전은 하루가 지난 뒤에 다시 시도합니다. 자동 확인을 끄려면
  `--no-auto-update`, `LITCLAUDE_NO_AUTO_UPDATE`, `NO_UPDATE_NOTIFIER`,
  `LITCLAUDE_NO_UPDATE_CHECK` 중 하나를 쓰세요.
- publish, 버전 변경, 태그, 원격 마켓플레이스 변경은 모두 사용자의 명시적 승인을 기다립니다. start-work 실행은 이런 일을 스스로 거절합니다.
  묻지 않는 실행에서는 건너뛰고 끝 보고서에 올리며, 묻는 실행에서는 목록에서 내 답을 기다립니다.
- 묻지 않는 실행이 시작되기 전에 LitClaude가 프로젝트 파일의 사본을 저장해 두므로 `start-work restore`로 되돌릴 수 있습니다. 실행 가드는 밖으로 보내기,
  비밀 정보와 자격 증명 읽기, 프로젝트 밖 삭제, 숨은 셸 본문, 프리로드와 훅도 거절합니다(목록은 [혼자 끝까지 가는 긴 작업](#혼자-끝까지-가는-긴-작업)). 샌드박스가
  아니라 보조 장치이므로, 이번 실행이 쓴 스크립트가 자기 글 안에서 비밀 정보를 읽어도 그대로 실행됩니다.

### 모델 선택

모델은 Claude Code가 고르고, LitClaude는 그 선택을 건드리지 않습니다. Claude Code의 native
`Workflow`와 실험적 agent team은 직접 켜야 쓸 수 있습니다. Claude Code에 native goal 도구가
없으면 프로젝트에 남는 `litgoal` 기록을 기준으로 삼습니다. LitClaude는 목표 질문에 내가 `yes`라고 답했을 때만(계획의 승인 질문에서는 `yes goal`)
Claude Code의 `/goal`을 걸고, 그 밖에는 걸지 않습니다.

아래 OpenAI 모델 정보는 참고용입니다. OpenAI 모델 라우팅을 지원하는 LitFamily 제품들이 쓰는
값입니다.

- 새로 설치하면 GPT-6가 기본입니다. 계획·검토·리드 역할에는 `gpt-6.3-astra`(이전 `gpt-6.2-astra`, `gpt-6-astra`도 고를 수 있음), 코딩 리드의 다른
  선택지로 `gpt-6.1-sol`, helper와 일반 작업자에는 `gpt-6-luna`를 씁니다. 이전 세대 `gpt-6-sol`도
  계속 고를 수 있어서, 이미 쓰고 있는 설정은 그대로 동작합니다.
- GPT-6 Luna는 `xhigh`까지 지원하고 `ultra` effort는 지원하지 않습니다. `gpt-6-luna`의 `xhigh`는
  카탈로그에서 지원되며, 일반 작업자 경로의 기본 effort는 `max`입니다.
- 호스트 카탈로그에는 이전 세대 `gpt-5.6-sol`, `gpt-5.6-terra`, `gpt-5.6-luna`도 계속 나오며 셋
  다 고를 수 있습니다. 지원 종료일 정보는 어느 모델에도 없습니다. 카탈로그는 `gpt-5.6-luna`에도
  `xhigh`를 허용하지만, LitClaude는 예전부터 둔 정책 규칙으로 이 조합만은 막습니다.
- 일반 설치와 업데이트는 이미 설정된 모델을 바꾸지 않습니다.

LitClaude는 이 OpenAI 경로를 적용하지 않으며, 자체 OpenAI 모델 카탈로그도 없습니다.
`tools/check-model-routing.mjs`는 지원하지 않는 Claude Code 경로를 막는 참조용 검사입니다.

## Claude 앱, Cowork, Duet에서

전체 플러그인과 앱 전용 판이 어떻게 다른지는 어디서 쓰느냐에 달려 있습니다.

- **터미널의 Claude Code.** 이 안내서의 모든 것이 됩니다.
- **Claude 데스크톱 앱의 Code 탭.** 같은 플러그인과 같은 설정입니다. 앱에는 카드 옵션을 바꾸는 화면이 없으니 터미널에서 `litclaude config`로 바꾸세요. 앱은 카드를 그림으로 그리고, `look`이 움직이는 배경을 정합니다.
- **Claude 앱의 채팅, Cowork, Duet.** 이곳들은 훅도, 상태 줄도, 명령줄도 불러오지 않습니다. 카드, 실행 가드, 복원 지점, `config`, 위의 모든 명령이 없습니다. 따로 만든 더 작은 판 LitClaude App이
  채팅에서 돌아가는 스킬(계획, crucible, 검토, 조사, 디버깅, 리팩터링, 문장 다듬기 등)을 담고 있습니다. 메시지 어디에든 `lit`이 있으면 답을 LIT 배너로 시작하고 lit-loop를 불러옵니다.
  오래 혼자 도는 작업(start-work, litgoal, lit-team)은 Claude Code에 남아 있습니다. 이 판은 따로 만들어지며, 이 패키지는 설치하지 않습니다.

## 확인, 업데이트, 제거

설치된 package에는 확인과 관리에 쓰는 명령이 들어 있습니다.

```bash
npm exec --yes --package @litfamily/litclaude@latest -- litclaude doctor
npm exec --yes --package @litfamily/litclaude@latest -- litclaude --version
npm exec --yes --package @litfamily/litclaude@latest -- litclaude path
npm exec --yes --package @litfamily/litclaude@latest -- litclaude workflow-check --json
npm exec --yes --package @litfamily/litclaude@latest -- litclaude update
npm exec --yes --package @litfamily/litclaude@latest -- litclaude uninstall
```

`uninstall`은 LitClaude가 관리하는 플러그인, HUD, 권한, 로컬 상태 항목만 지우고 나머지 Claude
설정은 그대로 둡니다. 누가 손을 댔거나 LitClaude가 만든 것으로 알아볼 수 없는 설치는 건드리지
않고 거절합니다. 그때 할 일은 [소유권 충돌 안내](./migration.md#ownership-conflicts)에
있습니다.

읽기만 하는 명령이 두 개 더 있어요. 둘 다 프로젝트 안에서 실행하세요. `litclaude sessions`는 이
프로젝트에서 지금 살아 있는 Claude 세션(지난 하루 안에 보였고 끝나지 않은 세션)을 보여줘요. 세션마다 마지막으로 보인 시각과, 그 세션이
맡은 start-work 실행이나 목표가 함께 나와요. 세션은 계획 확인, 목표 질문, 목표 상태를 각자의
`.litclaude/sessions/<id>/` 폴더에 적어요. 그래서 한 프로젝트에서 세션 두 개를 열어도 서로 덮어쓰지
않아요. 7일 동안 쓰지 않은 세션 폴더는 새 세션이 시작될 때 `.litclaude/archive/sessions/`로 옮겨지고,
지워지는 건 없어요. `litclaude-ai why "<프롬프트>"`는 그 프롬프트가 어떤 워크플로를 시작할지 알려줘요.
골라낸 규칙과 그다음 후보도 같이 보여줘요. 프롬프트 훅과 같은 판별 코드를 써요.

lit-loop, litwork, start-work를 돌리는 동안 LitClaude는 테스트 명령이 실행될 때마다 영수증을 남깁니다.
영수증에는 시각, 검사 이름, 종료 코드, 출력과 작업 트리의 해시만 들어가고, 프롬프트나 인자, 출력
원문은 들어가지 않아요. 코드 변경은 Markdown, 텍스트 파일, `docs/`를 뺀 파일이 바뀌는 것이고, 편집
도구가 아니라 셸에서 고친 경우도 포함해요. 실행이 시작될 때 그 파일들의 내용 지문을 찍어 두고, 세션이
멈추려 할 때 다시 비교해요. 커밋하거나 스테이징해도 지문은 바뀌지 않아요. 지문을 만들지 못하면 예전처럼
편집 도구가 코드를 고친 시각으로 판단해요. 코드가 바뀐 뒤 그 코드에 대해 통과한 검사가 없으면 경고가
한 번 떠요. `npm test | tail`처럼 파이프를 붙이거나 `npm test; echo`처럼 이어서 실행해도 검사 자체의
종료 코드를 영수증에 적어요. `litclaude config receiptGate enforce`로 바꾸면 경고 대신 멈춤을 막고, 돌려야 할
검사를 알려줘요. 막는 건 한 프롬프트에 한 번이에요. 그다음 Stop에는 호스트가 `stop_hook_active`를
붙이고, LitClaude는 그때 세션을 멈추게 둬요. `litclaude config receiptGate off`로 끌 수 있어요.

`litclaude path`는 설치된 플러그인 폴더를 출력하고, `litclaude run -- <claude 인자>`는 전역 설치가 끝난 뒤 Claude Code를 실행합니다. 둘 다 LitClaude가 설치되어 있지 않으면 설치되지 않았다고 답합니다.

긴 작업에 속하는 명령이 세 개 있고, 모두 평범한 JSON으로 답합니다.

- `npx @litfamily/litclaude@latest start-work restore <작업 id> [--exact]`는 묻지 않는 실행이 시작할 때 저장한 파일을 다시 쓰고, `--exact`는 그 뒤에 생긴 파일도 치웁니다. 덮어쓰거나 치우는 파일은 먼저 `.litclaude/restored-over/`로 옮깁니다. 모르는 id이거나 사본을 만들지 못한 실행이면 오류로 끝납니다.
- `litclaude start-work lane-finalize --work-id <id> --lane <id> --session-id <id>`는 끝나지 않은 helper를 닫습니다. 그 실행을 맡은 세션만 쓸 수 있고, 전체 줄은 실행이 직접 알려 줍니다.
- `litclaude start-work repair-ledger`는 helper 둘이 동시에 쓴 실행 기록을 바로잡습니다. 진 사건은 `.litclaude/start-work/ledger.quarantine.jsonl`로 옮겨집니다. 실행을 시작, 끝, 승인, 거절하는 사건이나 허가가 얽힌 충돌이면 거절합니다.

기존 설치에서 `INSTALL_OWNERSHIP_CONFLICT`가 나오면 거기서 멈추세요. 설치를 다시 돌리거나
폴더를 옮기기 전에 같은 [소유권 충돌 안내](./migration.md#ownership-conflicts)를 먼저
읽어야 합니다.

별도 프로필 체험을 마쳤다면 그 세션과 터미널을 닫고 원래 환경의 터미널로 돌아가면
됩니다. 이전 설치를 되돌리거나 다시 설치할 필요는 없습니다.

### 설정

`litclaude config`는 설정과 지금 값을 나열하고, `litclaude config <옵션> <값>`은 하나를 바꾸며, 새 세션부터 반영됩니다. 이 설정을 바꾸는 화면이 없는 데스크톱 앱에서도 이 명령으로 바꿀 수 있습니다.

| 설정 | 값(기본값이 맨 앞) | 바꾸는 것 |
| --- | --- | --- |
| `autonomy` | `zero-touch`, `ask` | start-work 실행이 스스로를 지키는 방식. 묻지 않는 실행이냐 묻는 실행이냐([긴 작업](#혼자-끝까지-가는-긴-작업)) |
| `receiptGate` | `shadow`, `off`, `enforce` | 마지막으로 통과한 확인 뒤에 코드가 바뀌었을 때 Stop이 하는 일. 경고, 아무것도 안 함, 한 번 막기 |
| `verifyNudge` | `off`, `on` | 코드를 고친 뒤 확인이 없으면 Stop이 그 작업의 확인을 한 번 요청 |
| `notify` | `off`, `finish` | LIT 작업이 끝나거나, 3분 넘게 걸린 LIT 턴이 끝나거나, 작업이 내 답을 기다릴 때(질문, `BLOCKED`, 세워 둔 단계만 남은 실행) 알림 |
| `band` | `always`, `auto`, `off` | LIT 카드가 세션 내내 머무를지 |
| `motion` | `full`, `subtle`, `off` | 카드가 얼마나 움직일지 |
| `look` | `on`, `still`, `off` | 데스크톱 앱의 Ignition 룩. 움직이거나, 멈추거나, 앱 자체 모습 |
| `glyphs` | `auto`, `nerd`, `basic` | 둥근 끝은 터미널과 아이콘 글꼴을 따릅니다(`auto`). `basic`은 평평한 칸과 알약을 씁니다 |
| `club` | `on`, `off` | `lit invite` 뒤 쉬는 카드의 클럽 룩 |
| `mark` | `on`, `meta`, `off` | 엔진이 쓰는 파일에 LitClaude의 표시를 남길지 |
| `agentFile` | `on`, `off` | 전역 `CLAUDE.md`의 짧은 LitFamily 구역 |
| `attribution` | `keep`, `off` | Claude Code의 Co-Authored-By 줄과 PR 줄을 두거나 숨김 |
| `spinner` | `on`, `off` | Claude Code 진행 표시의 불 단어(`spinnerVerbs` 설정). 직접 정한 목록은 건드리지 않음 |

브랜드 알약과 설치 화면은 청록에서 빨강으로 이어지는 Tokyo Night 색을 쓰고, 이것을 바꾸는 설정은 없습니다. `look` 설정은 데스크톱 앱의 움직이는 배경만 바꿉니다.

## CLAUDE.md의 LitFamily 구역

`install`은 전역 `CLAUDE.md`(`$CLAUDE_CONFIG_DIR`, 없으면 `~/.claude`)에 짧은 구역을 넣을 수 있습니다.
켜는 말, 계획과 이어받기 노트의 위치, 올리기와 출판의 허락 규칙이 들어갑니다. 쓰는 곳은
`<!-- litfamily:litclaude:start v=<버전> -->`과 `<!-- litfamily:litclaude:end -->` 사이뿐입니다. 처음 넣을
때 파일을 `CLAUDE.md.litfamily-backup-<시각>`으로 복사하고, 업데이트는 구역만 다시 쓰며, `uninstall`은
구역과 함께 넣었던 빈 줄 하나를 뺍니다. 심볼릭 링크 파일이나 짝이 깨진 표시는 고치지 않고 거부합니다.

| 언제 | 무엇을 하나 |
| --- | --- |
| 대화형 설치, 구역 없음 | 한 번 묻고, 아니요면 `agentFile: off`를 저장 |
| `install --yes` | 구역을 넣거나 새로 씀 |
| `--yes` 없는 비대화형 설치 (npm postinstall) | 파일은 그대로 두고 넣는 방법만 출력 |
| `install --no-agent-file` | 그번만 파일을 그대로 둠 |
| `config agentFile off` / `on` | 지금 구역을 빼거나 쓰고, 선택을 저장 |

`doctor`는 `AGENT_FILE: present v=<x> | stale v=<x> | absent | malformed | off`를 출력하고,
`LITCLAUDE_AGENT_FILE=on|off`는 한 번만 선택을 덮어씁니다. `lit init`은 `litclaude-ai agent-file project`를
돌려 저장소의 `AGENTS.md`에 프로젝트 구역을 넣고, `CLAUDE.md`가 없으면 `@AGENTS.md` 한 줄짜리 파일을
만듭니다.

### 커밋과 PR의 AI 표시

`config attribution <keep|off>`로 고릅니다. config.json에 `attribution`으로 저장되고 기본값은 `keep`이며,
`LITCLAUDE_ATTRIBUTION`이 한 번만 덮어씁니다. `off`는 전역 `settings.json`의 Claude Code 설정을
`"attribution": { "commit": "", "pr": "", "sessionUrl": false }`로 쓰고, 이전 값은 LitClaude의 설정 기록에
남겨 두며, 두 구역에 AI 표시 금지 줄을 넣습니다. `"attribution": false`는 Claude Code 2.1.281 이상이
필요하고 옛 버전은 파일 전체를 건너뛰므로 객체 형태를 씁니다. `keep`과 `uninstall`은 이전 값을 그대로
돌려놓습니다. 저장된 선택이 없을 때 대화형 설치가 한 번 묻고, `--yes`와 비대화형 설치는 아무것도
바꾸지 않습니다. `doctor`는 `ATTRIBUTION:`을 출력합니다.

## 결과물에 남는 표시

LitClaude 엔진이 쓰는 파일에는 LitClaude가 만들었다는 기록이 남고, 보여 주려고 만든 결과물에는
불꽃 로고와 "made with LitClaude"로 된 작은 표시도 붙습니다. 수준은 `litclaude config mark on|meta|off`로 고르고,
`doctor`가 지금 값을 `MARK:`로 보여 줍니다. 값은 `~/.litclaude/config.json`(또는 `LITCLAUDE_HOME`
아래)에 있고, `LITCLAUDE_MARK`로 한 번만 바꿀 수 있습니다.

| 결과물 | 보이지 않는 태그 (`on`, `meta`) | 보이는 표시 (`on`만) |
| --- | --- | --- |
| Word, PowerPoint | `docProps/app.xml`의 `Application`과 사용자 속성 `Generator` | 페이지는 쓴 그대로 |
| PDF (lit-docx, lit-schematic) | `Creator`와 `Producer` | 페이지는 쓴 그대로 |
| PNG, GIF, WebP | `tEXt Software`, GIF 주석, WebP XMP `CreatorTool` | 다이어그램과 커버 (아래) |
| MP4 | 컨테이너 `comment` | 영상 (아래) |
| SVG | `<metadata id="litclaude-generator">` | 다이어그램, 도면 |
| 영상 (lit-typographic-motion) | MP4와 스틸 그대로 | 마지막 장면 뒤 0.5초쯤의 소리 없는 카드, 스타일의 바탕색 |
| 커버 루프 | WebP/GIF 그대로 | 제목과 그림을 피한 구석의 고정 표시 |
| 다이어그램 (lit-diagram-drawer 내보내기) | PNG/SVG 그대로 | 내보내기가 빈자리에 두는 구석 표시 |
| P&ID, PFD 도면 (lit-schematic) | SVG/PNG/PDF 그대로 | 표제란 OWNER 칸의 한 줄 |
| README 커버 (readme-studio) | 렌더한 파일 그대로 | 커버 아래 가로줄 밑의 작은 표시 |

게이트 판정은 그대로입니다. 영상의 길이, 흐름, 글자 규칙은 영상 자체의 프레임만 보고, 깜빡임 점검과
프레임 변화 규칙은 카드까지 보며, `END-CARD`가 카드를 따로 확인합니다. 표시는 로컬 설정만 읽고
네트워크 요청을 하지 않습니다.

모든 스킬과 에이전트 파일 끝에는 저작권과 라이선스를 적은 한 줄이 있습니다. 이 줄은 파일에만 남고
Claude의 프롬프트에는 들어가지 않습니다. `doctor`는 `OFFICIAL_BUILD`(`github.com/wjgoarxiv/litclaude`의
`@litfamily/litclaude`)도 보여 주고, 실행 중인 사본의 패키지나 저장소가 다르면 경고합니다.

## 무엇이 들어 있나요

- 증거 기반 실행, 계획, 검토, 조사, handoff workflow
- `lit-loop`, `lit-plan`, `review-work`, `deep-interview`, `litresearch`,
  `litgoal`, `lit-handoff`, `lit-scientific-visualization` 등의 Claude-native
  skill
- **Claude skill**에는 `litwork`, `structural-search`, `lit-team`,
  `autoresearch`, `autoconference`도 포함됩니다. 핵심 순서는
  `lit-plan`, `start-work`, `lit-loop`입니다.
- 보조 Skill-discovery 항목인 `frontend-ui-ux`, `readme-studio`, `lit-commit`,
  `lsp-setup`, `visual-qa`는 이름을 프롬프트 첫 단어로 쓰거나(bare token)
  `$frontend-ui-ux`처럼 `$`를 붙여 부를 때 시작합니다. 문장 중간에 이름이 나오는 것만으로는
  켜지지 않습니다(anywhere-token이 아님).
- 포함된 reference pack은 `lit-code/references`, `lit-code/scripts`,
  `debugging/references`입니다.
- native `Workflow`와 experimental agent team에 대한 명시적 opt-in 안내,
  worktree 격리 안내
- **Resilient public-source research**와 SSRF, private host, authentication,
  paywall 경계를 포함한 public-source reader
- local MCP/LSP helper, 구조화된 Wikify knowledge, 안전하게 제거할 수 있는
  managed HUD

## 설치 상세

기본 설치 명령입니다.

```bash
npm exec --yes --package @litfamily/litclaude@latest -- litclaude install
```

설치를 재현하려면 registry에서 현재 package version을 조회한 뒤 고정합니다.

```bash
npm view @litfamily/litclaude@1.1.28 version
```

조회 결과가 `1.1.28`이면 exact install을 사용할 수 있습니다.

```bash
npm exec --yes --package @litfamily/litclaude@1.1.28 -- litclaude install
```

그렇지 않으면 명시적인 human publication을 기다립니다. Pin은 그 뒤에 사용합니다.
설치된 plugin은 다음 명령으로 확인합니다.

```bash
npm exec --yes --package @litfamily/litclaude@latest -- litclaude doctor
```

installer는 Claude Code plugin과 LitClaude status-line HUD를 설정합니다.
Permission mode는 직접 고릅니다.

```bash
npm exec --yes --package @litfamily/litclaude@latest -- litclaude install --permission-mode safe
npm exec --yes --package @litfamily/litclaude@latest -- litclaude install --permission-mode balanced
npm exec --yes --package @litfamily/litclaude@latest -- litclaude install --yolo
```

모드는 Claude가 묻지 않고 해도 되는 범위를 정합니다. `safe`는 권한 규칙을 하나도 더하지
않습니다. `balanced`는 제한된 읽기·검색과 일상적인 Git, npm, Node 명령을 허용하고, `yolo`는
넓은 편집·쓰기 패턴까지 허용합니다. 어느 모드든 Claude의 `permissions.allow`와
`permissions.deny`에 정해진 항목만 기록합니다. 기존 설정은 그대로 두고, LitClaude가 넣은
규칙만 기억해 두었다가 그것만 지웁니다.

다음 진입점도 쓸 수 있습니다.

```bash
npm exec --yes --package @litfamily/litclaude -- litclaude install
npm install -g @litfamily/litclaude
litclaude install
```

### 코딩 에이전트로 설치

`install --agent`는 코딩 에이전트가 따를 순서를 출력하고 끝납니다. 묻지 않고, 파일도 만들지 않고, 다른
프로그램도 실행하지 않습니다. `--help`, 첫 카드, 사람이 터미널 앞에 없는 실행에서 이 명령을 안내합니다. 이
순서는 `--yes`로 설치합니다.

- `install`과 `update`는 아이콘 글꼴이 하나도 없을 때만 스스로 넣습니다. `--icon-font`는 언제나 넣습니다.
  `LITCLAUDE_ICON_FONT_SOURCE`로 고정된 압축 파일의 로컬 사본을 지정할 수 있습니다. Windows에는 글꼴을
  넣지 않습니다. 업데이트 확인과 같은 옵트아웃(`CI`, `NO_UPDATE_NOTIFIER`, `LITCLAUDE_NO_UPDATE_CHECK`,
  `LITCLAUDE_NO_AUTO_UPDATE`)이 있으면 이 내려받기도 하지 않습니다.
- 글꼴이 없는 채로 세션이 시작되면 하루에 한 번 분리된 자식 프로세스가 설치를 시도합니다(최대 60초,
  `~/.litclaude/icon-font/`에 시도 기록 한 개). 세션 시작은 기다리지 않습니다.
- `install`, `update`, `doctor`는 `ROUND_ENDS:` 줄을 하나 출력합니다. `ready`는 터미널이 둥근 끝을 직접 그립니다. `check`는 아이콘 글꼴은 있지만 터미널이 그 글꼴을
  쓰는지는 눈으로 봐야 한다는 뜻이고, `square`는 이유와 해결 방법 하나를 알려 줍니다.

### HUD

대화형 설치는 최대 일곱 가지를 카드로 하나씩 묻습니다. 상태 줄 색상, 출력 스타일, [자동 핸드오프](#자동-핸드오프)를 쓸 컨텍스트 퍼센트(다이얼, 저장해 둔 값이 없으면 끔), Claude Code의
Co-Authored-By 줄을 남길지(기본 예), 전역 `CLAUDE.md`의 LitFamily 구역(기본 예), 스킬 팩(기본 아니요), 그리고 컴퓨터에 Tern이 있을 때만
[Tern 터미널용 카드](./reference_ko-KR.md#tern-터미널에서)(기본 아니요)이고,
아이콘 글꼴은 묻지 않고, 하나도 없을 때 설치와 업데이트가 스스로 넣습니다. 내려받기에 실패해도 설치는 실패하지 않습니다.
전에 정해 둔 것은 다시 묻지 않습니다. `--auto-handoff <퍼센트|off>`로 다이얼 질문을 미리 답할 수 있습니다. 색상 카드에서 HUD 강조색 후보를 미리 볼 수 있습니다. LitClaude HUD는
`[🔥LIT vX.Y.Z]`(트루컬러 터미널에서는 청록에서 빨강으로 이어지는 Tokyo Night 알약 위의 ` 🔥LIT vX.Y.Z `), 추론 강도가 붙은 모델(`O5.5 [high]`), `ctx ▎░░` 컨텍스트 막대, `5h ▏░ 4% ↻` 사용 한도 리셋
카운트다운(rate-limit reset countdown)으로 이뤄집니다. 강조색은 설치 전에
`LITCLAUDE_HUD_ACCENT`로 고를 수 있습니다.

`NO_COLOR`(빈 값이어도)에서는 카드를 색 없이, UTF-8이 아닌 locale에서는 ASCII로 그립니다. `CI`가
설정돼 있거나(빈 값이어도), `--yes`, `TERM=dumb`, 입출력 리디렉션, `LITCLAUDE_*_PROMPT` 변수가 있을
때는 카드 없이 평범한 줄로 출력하고, 터미널이 색을 제대로 못 보여 줄 수 있으면 색과 커서 제어도 쓰지
않습니다. `LITCLAUDE_SPINNER=1`로 자세한
진행 표시를 켜도 이 규칙은 그대로이고, `--yes`와 직접 지정한 설정도 그대로 적용됩니다.

프롬프트 위의 LIT 카드(Claude Code 2.1.287 이상)는 세션 내내 화면에 남아 있습니다. LitClaude
작업 흐름이 돌아가는 동안에는 위쪽 테두리에 그 이름을 보여 주고, 실행되는 LitFamily 스킬마다
칩을 하나씩 켭니다. 작업이 끝나면 idle 상태로 쉬면서 최근 스킬을 남겨 둡니다. 상태 줄은
모델, 컨텍스트, 사용량, Git 정보를 보여 줄 자리를 그대로 지킵니다. 어떤 작업 흐름이 켜져
있는지 기억하려고 hook이 세션마다 짧은 기록을 사용자 임시 디렉터리의 `litclaude-hud/`에
남기며, 저장소와 홈 디렉터리에는 쓰지 않습니다. 위치는 `LITCLAUDE_HUD_STATE_ROOT`로 바꿀 수
있습니다. Claude의 답은 `🔥 **LIT IGNITED · <discipline>** 🔥`로 시작하고, hook 시스템
메시지는 같은 표시를 Markdown 없이 보여 줍니다.
여러 일이 동시에 돌아가면(loop 아래에 멈춰 둔 plan, 병렬 subagent, 백그라운드 shell이나
monitor, 같은 프로젝트의 다른 세션) 카드는 thread마다 한 줄씩 단계, `▉▉░░ k/n` 게이지,
상태를 부모 아래에 들여 써서 보여 줍니다. 최대 네 줄이고 나머지는 `+N more`로 셉니다. 각 숫자를
어디서 가져오는지는 [hooks.md](hooks.md)에 있습니다.
실행 중인 plan에 `BLOCKED`나 `IMPOSSIBLE`로 표시된 채 남아 있는 줄이 있으면 카드가 숫자 옆에 그
개수를 함께 적습니다(`3/22 · 18 blocked`). 카드가 좁으면 이 개수부터 뺍니다.
다른 세션은 마지막 hook 이벤트로 구분합니다. 실행 중인 세션이 먼저, 쉬는 세션이 그다음에 나오고,
끝난 세션은 카드에서 빠집니다. 같은 프로젝트의 herdr pane에서 도는 Claude Code 세션은
`<skill> · <pane>` 이름의 레인 줄로 그립니다. 끝난 start-work는 1분 동안 ✓를 보여 준 뒤 줄이
사라집니다. 설치된 LitClaude가 이 세션이 불러온 버전보다 새로우면 카드 윗변에
`restart to <version>`이 뜹니다.

HUD 모양은 서로 다른 두 설정이 정합니다. 터미널 배경이 어두운지 밝은지, 그리고 터미널이 색을
몇 가지까지 보여 줄 수 있는지입니다.

- 배경 설정의 기본값은 `dark`입니다. 모델, 컨텍스트, 사용량, 리셋, Git 글자에 고른 강조색이
  들어가고, 사용량 퍼센트는 수준에 따라 색이 바뀌며, brand는 Tokyo Night 알약 위에 놓입니다(256색에서는 굵은 마젠타).
  배경이 밝거나 잘 모르겠다면 `LITCLAUDE_HUD_APPEARANCE=light` 또는 `unknown`으로 지정하세요.
  그러면 이 글자들과 brand는 터미널의 기본 글자색을 쓰고, 막대 모양과 구분선에만 강조색이
  들어갑니다.
- 색 깊이는 WSL의 truecolor까지 포함해 자동으로 감지합니다. 감지가 틀리면
  `LITCLAUDE_HUD_COLOR_DEPTH=truecolor|256|16|plain`으로 직접 정하세요. 이 값이 자동 감지보다
  우선합니다.
- 어두운 truecolor 터미널에서는 게이지와 brand 양 끝이 둥글게 나옵니다. 터미널이 둥근 끝을
  그릴 수 없으면 같은 그라데이션 칸만 끝 없이 그리고, 게이지에는 대괄호가 없습니다. 상태 줄, LIT 카드, 설치 프로그램이 같은 기준을 쓰고, 기준은 자동입니다. Windows Terminal 1.21 이상, VS Code,
  WezTerm, Ghostty, kitty는 둥글고, SSH로 접속했다면 끝이 없고, 다른 터미널은 Nerd Font 파일 이름이 글꼴 폴더에
  있을 때 둥급니다. 그 글꼴은 설치가 넣어 줍니다. 리셋 전에 다 쓸 속도이면 리셋 시간 뒤에 대략 언제 다 쓰는지도 나옵니다(`↻ 2h10m ! out ~1h`). `ctx` 뒤의 숫자는 Claude Code가 기준으로 삼는 자동 압축 창에서 쓴 비율과 그 창의 크기이고(`72%/400k`), `/autocompact`를 바꾸면 따라 바뀝니다.
- 색을 아예 끄려면 `NO_COLOR`를 설정하세요. 값이 빈 문자열이어도 HUD의 ANSI를 모두 끕니다.
  `TERM=dumb`에서도 다른 색상 신호나 깊이 설정과 상관없이 색 없이 나옵니다. 예전 설정인
  `LITCLAUDE_HUD_NO_COLOR=1`도 계속 됩니다.

HUD는 배경색을 강제로 바꾸지 않습니다. Claude가 사용 한도 값을 `--`로 보내면 그대로 보여 주고,
숫자를 지어내 채우지 않습니다.

## Claude Code 연결 구조

Claude Code는 세션이 시작될 때, 프롬프트를 보낼 때, 도구가 돌 때, 서브에이전트가 시작하고 끝날
때, 세션이 끝날 때마다 플러그인에 알립니다. 이 알림은 플러그인 안의 네 부분에 전달됩니다. 프로젝트
규칙을 읽어 들이는 부분, 작업 흐름을 고르는 부분, 권한을 확인하는 부분, 기록을 남기는 부분입니다.
이렇게 해서 40개 skill(핵심 30개와 확장 안내 10개)·22개 command·3개 숨김 호환 경로·11개 agent가 Claude Code 안에서
동작하고, Claude Code가 허용하거나 막는 것은 그대로 적용됩니다.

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

새로 설치한 컴퓨터에서도 모든 핵심 스킬이 작동하는 것은 패키지가 스킬마다 필요한 것을 함께 싣기
때문입니다. 확장 스킬 열 개는 wjgoarxiv-skills 플러그인이 있어야 하고, 그 전에는 안내용 스킬이 설치할지 y/N으로 묻고 예라고 하면 설치합니다. 배포 전 검사가 이를 확인합니다. 참고 자료가 필요한 스킬은 그 자료를 패키지 묶음
안에서 찾아야 하고, 자료 없이 도는 스킬은 그 이유를 허용 목록에 적어 두어야 합니다. 그래서
개발자의 checkout에만 있는 파일 때문에 설치한 컴퓨터에서 오류가 나는 일을 막습니다.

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

`/litclaude:start-work plans/<slug>.md`를 입력하는 것이 곧 승인입니다. hook이 그 계획을 바로
시작하고, 프로젝트와 plan 폴더, 계획에 적힌 `Scope roots:` 줄의 범위에 접근할 수 있게 합니다.
폴더와 `.md`, 앞의 날짜를 빼고 `/litclaude:start-work order-page`처럼 이름만 적어도 됩니다.
열린 계획이 하나뿐이면 `/litclaude:start-work`만 쳐도, `lit start work`라고 써도 시작합니다.
여러 개면 목록만 보여 주고 아무것도 시작하지 않습니다. `lit workflow`도 사용자를 기다립니다. native
`Workflow`를 먼저 제안하고, 사용자가 opt-in한 뒤에만 호출합니다. 이 경로는
`CLAUDE_CODE_DISABLE_WORKFLOWS=1`로 끌 수 있습니다. Claude Code가 모델에게 worktree 도구를 열어
주는 환경이라면 `EnterWorktree`를 쓰세요.

목표는 한 가지 원칙을 따릅니다. LitClaude는 사용자가 원할 때만 native goal을 겁니다. 계획에 `goal: native`
줄이 없으면 승인 질문은 `Approve plan and start work? (yes / yes goal / no)`이고, 바로 아래 줄에 목표가 나옵니다.
`yes`라고 답하면 start-work가 마지막 행까지 스스로 작업을 끌고 가고, `yes goal`이라고 답하면 그 목표도 함께 겁니다. 계획에 `Run charter: commit on <branch> in <repo>` 줄이 있으면 질문이
그 줄을 먼저 보여 줍니다([혼자 끝까지 가는 긴 작업](#혼자-끝까지-가는-긴-작업) 참고). `goal: native`가 있으면
`lit plan`이 계획의 `## Done when` 검사를 조건 하나로 바꾸는데, 이 조건은 언제나 ", or the latest reply starts
with WAITING-ON-USER:, or after 30 turns"로 끝나서 목표가 스스로 끝납니다. 그리고 한 번만 묻습니다.
`Approve plan, start work and set goal: /goal <condition>? (yes / edit / no)`. 답하기 전에는 프로젝트의
어떤 명령도 실행하지 않습니다. 정확히 `yes`라고 답하면 두 가지가 한 번에 일어납니다.
그 계획으로 start-work가 시작되고(`/litclaude:start-work <plan>`을 직접 입력할 때와 같은 권한), 목표가
걸립니다. 다른 작업이 이미 돌고 있거나 계획 파일이 없어서 시작이 막히면 목표도 걸지 않고
`No goal set: start-work did not start (<이유>)`라고 알려 줍니다. 목표를 걸 수 없는 계획이면
`Approve plan and start work? (yes / no)`라고 묻고 `No goal set: <이유>` 한 줄을 덧붙입니다. 그러면 LitClaude
mod가 턴이 끝날 때 `/goal <condition>`을 실행한 뒤 대화 기록에서 확인합니다. 확인이 안 되면
`Goal not confirmed. Paste: /goal <condition>`이라고 알려 줍니다. LitClaude는 자기가 건 목표만
지웁니다. 목표를 이뤘을 때, `lit cancel`을 입력했을 때, 작업이 `BLOCKED`를 알렸을 때, 진척이 멈췄을
때입니다. 사용자가 직접 건 목표는 건드리지 않고, 로컬 `litgoal` ledger가 계속 기록을 맡습니다. `lit loop`과 `lit goal`은 `/goal` 한 줄
(`READY_TO_PASTE`)을 한 번 보여 주고 바로 일을 이어 갑니다. native goal로 추적하고 싶을 때만
붙여 넣으면 됩니다. `lit plan`과 `/start-work`에는 이 줄이 없습니다. start-work는 마지막 할 일까지
스스로 이어 갑니다.

`/start-work`는 schema-3 bounded-authority start-work lifecycle을 관리합니다. 맡겨 두고 자리를
떠나도 되도록 만들었습니다. 계획 범위 밖의 접근이 필요하면 그 호출 하나만 따로 미뤄 두고(parked),
나머지 일은 계속합니다. 이 세션이 쓰는 Claude Code 폴더를 읽을 때는 멈추지 않고, 비밀 파일과
설정 파일은 묻지 않고 거절합니다. 더 움직일 것이 없으면 받은편지함 하나로 정리합니다.
허용은 선택입니다. 미뤄 둔 호출을 허용하려면 `lit approve`(또는 `lit 승인`, push·publish·tag·버전 올리기와 로컬이라고 확인되지 않은 명령은
`lit approve x`. 마지막으로 보여 준 목록의 명령만, 보여 준 그대로 실행됩니다), 거절하려면 `lit deny`(또는 `lit 거절`), 기다리는 행을 건너뛰려면 `lit skip-row`라고 답하세요. 실행을 끝내려면 프로젝트의 어느 창에서든
`lit cancel`(또는 `lit 취소`)이라고 입력하면 됩니다. 복사할 명령은 없습니다. 다음 경로도 그대로
쓸 수 있습니다.

`/litclaude:start-work resume --work-id <id> --revision <n> --boundary-id <id> --prompt-id <id> --grant-id <id>`

`stop_hook_active`가 `true`여도(막은 직후의 Stop) start-work는 지금의 계획을 다시 읽으므로, 작업이 거기서
끝나거나 받은편지함으로 정리될 수 있습니다. 지난 답을 다시 재생하지는 않고, 바뀌지 않은 같은 상태에서는 두 번까지만 막습니다.

실행 상태는 `.litclaude/start-work/`에 있고, 한 번에 한 세션만 쓰도록 잠금 폴더(`.lock`)가 지킵니다.
세션이 비정상으로 끝나 잠금이 남아도 저절로 풀립니다. 5초가 지나도 주인 기록이 없거나, 잠금을 잡은
프로세스가 끝났거나, 10분 넘게 잡혀 있으면 다음 세션이 넘겨받습니다. 도구 호출마다 판단하는 가드는
상태의 사본을 읽으므로, 잠금이 바빠도 허용되는 호출이나 `lit cancel`은 멈추지 않습니다. 단계를 보관하거나
무언가를 기록하는 호출은 잠금을 잡고 상태를 새로 읽어 다시 판단하며 최대 1.5초 기다립니다. 그래서 병렬
서브에이전트가 같은 revision을 두 번 쓰는 일이 없습니다.
그래도 잠금을 얻지 못하면 `start-work state lock timed out (held by pid <pid> for <n> s; lock <path>)`로
실패합니다. 그 프로젝트의 Claude Code 세션을 모두 닫고 메시지에 적힌 폴더를 지우면 됩니다.

이전 버전에서 두 레인이 원장을 갈라놓았다면(가드 거절에 `start-work ledger revision conflict`나
`start-work ledger contains an altered event`가 보이면) 작업을 취소하지 않고 고칠 수 있습니다. 터미널에서
`litclaude-ai start-work repair-ledger`를 실행하세요. 한 revision을 두 이벤트가 차지했으면 지금 상태
(`.litclaude/boulder.json`)에 있는 쪽을 남기고, 다른 쪽은 이유와 함께
`.litclaude/start-work/ledger.quarantine.jsonl`로 옮기며, `work.ledger_repaired` 이벤트를 남깁니다.
고치는 대상은 가드나 레인이 쓰는 기록(보관된 단계, 레인, 세션 종료, 진행과 이어 가기 줄)뿐입니다. 작업을
시작·재개·승인·거부·인수·종료하는 이벤트나 권한 부여가 얽힌 충돌은 손대지 않고 가드도 계속 거절합니다.
원장을 고쳐 쓴 흔적이 바로 그런 모양이기 때문입니다.

할 일 줄이나 그 아래 들여 쓴 줄에 `BLOCKED: <이유>`가 있으면 그 일은 사용자를 기다립니다. 진행은
그 일을 건너뛰고, 남은 일이 모두 막혀 있으면 한 번 알린 뒤 멈춥니다. 표시를 지우거나 답하면 다시
이어 갑니다. 작업 중에 세션은 `~/.claude/projects/<project>/<session>/tool-results/` 아래에 넘쳐 저장된
자기 도구 출력을 읽을 수 있고, 다른 세션의 폴더는 여전히 읽지 못합니다.

채팅에서 그림 스킬의 안내 스킬은 정확한 bare `lit-scientific-visualization` 입력으로만 시작합니다. 이름을
따옴표로 감싸거나, 문장에 섞거나, 앞에 slash를 붙이거나, 조금 다르게 쓰면 hook이 반응하지
않습니다.

공개 자료 작업에서 `lit research`, `lit search`, `lit query`, `public-read`는 열린 웹에만
머뭅니다. 로그인, 유료 벽, 자격 증명 요구를 만나면 멈추고, localhost와 사설망 주소는
거부합니다.

```bash
litclaude public-read https://example.com/article --json
```

`lit-humanizer`는 고칠 문장 안에 적힌 지시를 내용으로만 다루고, 명령으로 따르지 않습니다.
사실, 숫자, 이름, 주장, 범위, 불확실성은 그대로 두고, 사용자가 조사를 요청하지 않으면 바깥
사실을 더하지 않습니다. 새로 쓰는 글은 항상 켜진 규칙이 이끌고, 저장하기 전 검사는 작성
흔적이 뚜렷한 것만 막으며 경고는 조언으로 남깁니다. 새 코드 블록, 인용문, 내부 프로젝트 기록은
검사 대상이 아닙니다. DOCX, PPTX, PDF는 글자를 뽑아낼 수 있으면 만든 직후 다시 검사합니다.

Wikify는 검토를 거친 프로젝트 지식을 보관합니다. 새 claim은 `review-needed` 상태로 시작하고,
`save`와 `review`로 다음 상태로 옮깁니다. query는 받아들여진 관련 claim만 돌려주며, 한도는
2048-byte normal budget와 4096-byte hard limit입니다. 이 저장소는 사용자 소유의 로컬 상태이고,
서로 협조한다는 전제로 동작합니다. 같은 uid로 도는 다른 프로세스는 내용을 읽거나 바꿀 수
있으므로, 그런 프로세스에 대해서는 변조 방지도 기밀성도 보장하지 않습니다. atomic rename으로 읽는
쪽과 crash consistency를 지키고, symlink, 안전하지 않은 파일 형식, pre-existing hardlink,
관찰된 identity 변경은 거부합니다.

Package CLI form은 다음과 같습니다.

`npm exec --yes --package @litfamily/litclaude -- litclaude wikify <capture|save|review|query|config>`

Visual QA는 canonical `litfamily.design-contract/v1beta2` 계약을 기준으로 삼습니다. 기존 경로를
위해 유효한 `litfamily.design-contract/v1beta1` 문서도 명시적인 compatibility input으로
받습니다. `litfamily.evidence-manifest/v1beta1`은 다른 schema이며 바꾸지 않습니다. 프롬프트로
시작할 때와 PostToolUse 안내는 `SKILL.md` 본문 전체 대신 짧은 안내 포인터
(synthetic bounded hook pointer)만 넘깁니다. 출처 기록이 다 갖춰지지 않으면 근거는 `BLOCKED`로 남습니다.

## 모델 카탈로그 참조 갱신

LitClaude 저장소에는 생성되는 OpenAI 모델 카탈로그가 없습니다. 공유 Codex 호스트 카탈로그의
캐시 파일은 `~/.codex/models_cache.json`이며, 현재 카탈로그를 새로 읽어 출력하려면
`codex debug models`를 실행합니다 (`--bundled`를 지정하면 번들 데이터만 출력합니다).
LitClaude의 정책 참조는 `tools/check-model-routing.mjs`에 있고, 경계 검사는
`node --test test/model-routing.test.mjs`로 고정합니다. 배포하는 `SKILL.md`의 모델 안내를
바꾸면 `npm run gen:skill-resources`로 리소스 맵을 다시 만들고
`npm run check:skill-resources`로 확인합니다.

## 아이콘과 글꼴 라이선스

[Lucide 아이콘 라이선스 (ISC)](./assets/readme/Lucide-LICENSE.txt) · [JetBrains Mono 글꼴 라이선스 (OFL)](./assets/readme/JetBrainsMono-OFL.txt)
