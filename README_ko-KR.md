<p align="center"><picture><source media="(prefers-reduced-motion: reduce)" srcset="./docs/assets/cover-motion-still.webp" /><img src="./docs/assets/cover-motion.webp" width="100%" alt="LitFamily 모션 커버: 노을빛 터미널 화면입니다. LitClaude의 모서리가 둥근 LIT 카드가 단계 지도, 작업 게이지, 스킬 알약, 레인, 컨텍스트 게이지와 함께 화면을 두르고, 가운데는 픽셀 글자 LITFAMILY와 줄무늬 해가 채우며, 여덟 제품 이름 줄에서 LITCLAUDE가 켜지고, 아래에서는 Claude Code 프롬프트에 요청이 입력됩니다." /></picture></p>

<h1 align="center">LitClaude</h1>
<p align="center"><strong>Keep the work lit.</strong></p>
<p align="center">LitClaude는 Claude Code에 붙이는 추가 기능입니다. 요청 앞에 lit을 붙이면 Claude가 어디까지 하면 끝인지 먼저 정하고, 직접 테스트한 뒤, 무엇을 확인했고 무엇을 확인하지 못했는지 알려 줍니다.</p>

## 설치

```bash
npx @litfamily/litclaude@latest install
```

아무 터미널에서나 한 번만 실행하세요. Claude Code, 그리고 npm이 포함된 Node.js가 있어야 합니다.

- **먼저 살펴보기:** `npx @litfamily/litclaude@latest --dry-run install`은 바꿀 것을 모두 보여 주기만 하고, 아무것도 바꾸지 않습니다.
- **다시 빼기:** `npx @litfamily/litclaude@latest uninstall`은 LitClaude가 Claude 설정에 넣은 것을 지웁니다.

**그다음 할 일:**

1. 상태 줄 색상 같은 짧은 질문 몇 개에 답합니다. Enter를 누르면 표시된 답으로 넘어갑니다. 추가로 설치하는 두 가지는
   Enter가 **아니요**입니다. 하나는 스킬 팩이고, 다른 하나는 컴퓨터에 Tern 터미널이 있을 때만 묻는 Tern용 카드입니다.
   Enter로 넘기면 전역 `CLAUDE.md`에 짧은 LitFamily 구역이 들어갑니다. macOS와 Linux에서는 아이콘 글꼴이 하나도 없으면 작은 글꼴을 묻지 않고 넣습니다.
2. Claude Code를 종료했다가 다시 시작합니다. 그래야 플러그인이 올라옵니다. 따로 승인할 것은 없습니다.
3. 프로젝트를 열고 다음 요청 앞에 `lit`을 붙여 보세요.

[설치할 때 묻는 질문 전부](./docs/guide_ko-KR.md#hud) ·
[설치가 쓰는 폴더 전부](./docs/reference_ko-KR.md#설치가-쓰는-곳) ·
[마켓플레이스에서 플러그인만 설치하기](./docs/reference_ko-KR.md#마켓플레이스에서-플러그인만)

코딩 에이전트에게 맡겨도 됩니다. 아래 프롬프트를 붙여 넣으면 무엇이 바뀌는지 먼저 보여 주고, 좋다고 답할 때까지 기다립니다.

<details>
<summary>코딩 에이전트용 설치 프롬프트</summary>

블록 전체를 복사하세요.

```text
이 컴퓨터에 Claude Code 플러그인 LitClaude를 설치해 주세요.

- 공식 npm 패키지 @litfamily/litclaude만 사용하고 다른 출처는 더하지 마세요. 단, 아래 스킬 팩은 제가
  좋다고 할 때만 예외입니다. hook 승인, 폴더 신뢰,
  로그인은 제가 합니다.
- Node.js, npm, Claude Code가 설치되어 있는지 확인한 뒤 미리 보기를 실행하세요. 아무것도 바꾸지 않습니다.
  npx --yes @litfamily/litclaude@latest --dry-run install --yes
  무엇이 바뀌는지 보여 주세요.
- 기본값을 모두 그대로 둘지 물어보세요. 아래 설치 명령은 기본값을 씁니다. 고를 수 있는 것은 다음과 같습니다.
  상태 줄 색상은 cyan, 출력 스타일은 None입니다. 둘 다 나중에 제 터미널에서 고를 수 있습니다.
  npx --yes @litfamily/litclaude@latest install
  아이콘 글꼴은 묻지 않습니다. 설치와 업데이트가 아이콘 글꼴이 하나도 없을 때만 넣고, 내려받기에 실패해도
  설치는 실패하지 않습니다. --icon-font는 언제나 넣습니다. 파일은 SymbolsNerdFontMono-Regular.ttf와 라이선스이고 ~/Library/Fonts(macOS)나
  ~/.local/share/fonts(Linux)에 들어갑니다. Windows에는 글꼴을 넣지 않습니다.
  자동 인계는 꺼 두거나 전에 저장한 비율을 씁니다. --auto-handoff <퍼센트|off>로 모든 프로젝트에 저장합니다.
  Co-Authored-By 줄은 남깁니다. 나중에 이렇게 끌 수 있습니다.
  npx --yes @litfamily/litclaude@latest config attribution off
  LitFamily 구역은 전역 CLAUDE.md에 들어갑니다. --no-agent-file을 붙이면 그 파일을 건드리지 않습니다.
  스킬 팩은 기본이 아니요입니다. 발표자료, 문서, 엑셀 워크북, 그림, 웹 화면, 표지, 영상, 3D 장면을 만드는
  스킬 17개를 github.com/wjgoarxiv/wjgoarxiv-skills에서 가져옵니다(3D 렌더링에는 Blender가 필요하고, 이
  팩은 Blender를 설치하지 않습니다). 제가 답하지 않거나 "기본값 그대로"라고 하면 아무것도 설치하지 말고 더
  말하지도 마세요. 설치의 --yes는 스킬 팩에 대한 동의가 아닙니다.
  상태 줄과 LIT 카드는 따로 지정하지 않아도 설치하면 켜집니다.
  제 답을 기다리세요.
- 제가 좋다고 하면 설치하세요.
  npx --yes @litfamily/litclaude@latest install --yes
  이미 설치한 LitClaude를 업데이트할 때는 위 명령 대신 이것을 실행하세요.
  npx --yes @litfamily/litclaude@latest update --yes
- 확인하세요.
  npx --yes @litfamily/litclaude@latest doctor
  마지막 줄은 DOCTOR_PASS여야 하고 ROUND_ENDS: 줄이 하나 나옵니다. 실패한 단계가 있으면 그 줄을 보여 주고
  멈추세요.
- 스킬 팩에 제가 분명히 좋다고 했을 때만, 그리고 설치가 끝난 뒤에만 실행하세요.
  npx --yes @litfamily/litclaude@latest extensions install --all --yes
- 이것을 보여 주고 양 끝이 모두 둥근지 물어보세요:  LIT 
  네모 상자로 보이면, 둥근 끝을 쓰려면 터미널 글꼴을 온전한 Nerd Font로 바꾸거나 Symbols Nerd Font Mono를
  대체 글꼴로 더해야 한다고 알려 주세요(iTerm2 Non-ASCII Font, VS Code terminal.integrated.fontFamily, kitty
  symbol_map). Terminal.app에는 대체 글꼴 설정이 없어서 온전한 Nerd Font가 필요합니다. SSH나 휴대폰으로 보고
  있다면 그대로 두세요.
- 마지막으로, 플러그인이 로드되도록 Claude Code를 종료했다가 다시 시작하라고 알려 주세요. 로그인과 Claude Code가
  묻는 질문은 제가 처리합니다.
```

</details>

<p align="center">
<a href="https://www.npmjs.com/package/@litfamily/litclaude"><img src="https://img.shields.io/npm/v/@litfamily/litclaude?color=FF6337&amp;label=npm" alt="npm 버전" /></a>
<a href="https://www.npmjs.com/package/@litfamily/litclaude"><img src="https://img.shields.io/npm/dm/@litfamily/litclaude?color=D7F75B" alt="월간 npm 다운로드 수" /></a>
<a href="./LICENSE"><img src="https://img.shields.io/badge/license-MIT-blue" alt="MIT 라이선스" /></a>
<a href="https://github.com/wjgoarxiv/litclaude/stargazers"><img src="https://img.shields.io/github/stars/wjgoarxiv/litclaude?style=flat" alt="GitHub 스타" /></a>
</p>

<p align="center"><a href="#설치">설치</a> &nbsp; <a href="#빠른-시작">빠른 시작</a> &nbsp; <a href="#이런-화면을-봅니다">화면 예시</a> &nbsp; <a href="./docs/guide_ko-KR.md"><img src="./docs/assets/readme/lucide-book-open.svg" width="16" alt="" /> 안내서</a> &nbsp; <a href="./docs/skills_ko-KR.md">스킬</a> &nbsp; <a href="./docs/guide_ko-KR.md#안전"><img src="./docs/assets/readme/lucide-shield-check.svg" width="16" alt="" /> 안전</a> &nbsp; <a href="./README.md">English</a></p>

## 이런 화면을 봅니다

**쓰기 전에는** Claude에게 기능을 하나 부탁하면 코드를 쓰고 끝났다고 말합니다. 다음 날 보니 테스트는 한 번도 돌지 않았습니다.

**`lit`을 붙이면** 같은 요청이 이렇게 달라집니다. 프로젝트에 테스트 명령이 있으면 "테스트가 통과하고 이 일이 끝나는 것"을 목표로
삼을지 Claude가 먼저 묻습니다. `yes`나 `no`로 답하면 됩니다.

<p align="center"><img src="./docs/assets/showcase/loop-ignition.webp" width="820" alt="lit loop make the CSV parser keep commas inside quoted fields를 입력한 뒤의 화면. LIT 마크, LIT IGNITED · lit-loop 줄, 그리고 npm test가 통과하고 이 일이 끝나는 것을 목표로 삼을지 yes나 no로 묻는 영어 질문이 있다." /></p>

그다음 Claude는 실패하는 테스트를 쓰고, 코드를 고치고, 테스트를 다시 돌립니다. 프롬프트 곁에 뜨는 작은 창인 LIT 카드에는 끝낸 단계가
하나씩 표시됩니다. 목표로 정한 항목이 모두 통과하면 COMPLETE가 나옵니다.

<p align="center"><img src="./docs/assets/showcase/card-done.webp" width="820" alt="작업이 끝난 LIT 카드. PIN, RED, GREEN, VERIFY, REVIEW, RECORD에 모두 완료 표시가 있고 모서리에 DONE, 아래에 COMPLETE · goal met · 5/5 criteria · npm test passed가 있다." /></p>

요청 하나가 처음부터 끝까지 처리되는 모습입니다.

<!-- demo-gif --><p align="center"><img src="./docs/assets/demo-ko.webp" width="960" alt="Claude Code에서 LitClaude로 요청 하나를 처리하는 무음 반복 영상이며, 여덟 단계마다 자막이 붙습니다. 프롬프트 &quot;lit --shout 플래그가 대문자로 출력되게 고치고, 테스트도 같이 만들어 줘&quot;를 보내면 답변이 LIT IGNITED · lit-loop로 시작하고, 작업 줄에는 Igniting, Stoking 같은 불 단어가 나옵니다. 프롬프트 위의 LIT 카드는 PIN, RED, GREEN, VERIFY, REVIEW, RECORD 지도를 기준 0/1로 그리고, 그 아래에서 lit-executor, qa-runner, lit-verifier 세 레인이 돕니다. 새 npm test가 먼저 실패해 지도가 RED로 바뀌고, 고친 뒤에는 2/2로 통과하며 node greet.js --shout Ada가 HELLO, ADA!를 출력합니다. 카드는 COMPLETE · goal met · 1/1 criteria와 DONE ✓로 끝납니다." /></p>

<p align="center"><sub>영상은 예전 릴리스에서 만들었습니다. 카드, 훅이 찍는 글, 상태 줄은 LitClaude가 직접 만든 출력이고, 그 주변의 Claude Code 채팅 화면은 다시 그린 것입니다.</sub></p>

## 빠른 시작

프로젝트에서 Claude Code를 열고 평소처럼 부탁하세요. 앞이나 끝에 `lit`만 붙이면 됩니다.

```text
lit src/dates.js의 날짜 파싱 버그를 테스트와 함께 고쳐줘
```

답은 `🔥 LIT IGNITED · lit-loop 🔥`로 시작해 짧은 보고로 끝납니다. 대부분은 이것으로 충분합니다. 알아 두면 좋은 말이 몇 가지
더 있습니다.

| 입력 | 얻는 것 |
| --- | --- |
| `lit plan <할 일>` | 글로 쓴 계획. `yes`라고 답하기 전에는 아무것도 고치지 않습니다 |
| `lit review <범위>` | 다섯 갈래로 살펴본 검토. 문제부터 알려 줍니다 |
| `lit research <질문>` | 출처가 달린 답 |
| `handoff` | 결정한 것과 다음 할 일을 적은 파일 |
| `lit now` | 끝난 일, 돌아가는 일, 지금 내가 할 일 |

`lit`을 붙이지 않으면 LitClaude의 작업 흐름은 시작되지 않고, Claude Code는 평소처럼 일합니다. 예외가 하나 있습니다. "현재 상황은?"처럼
상황만 물으면 `lit now`와 같은 답이 나옵니다.

[입력할 수 있는 말 전부](./docs/guide_ko-KR.md#전체-경로-표) · [모든 명령과 설정](./docs/reference_ko-KR.md#명령과-설정)

## 이런 점이 좋습니다

### 자리를 비워도 이어집니다

`lit plan <할 일>`을 입력하고, 계획을 읽은 뒤 `yes`라고 답하세요. LitClaude가 프로젝트 파일의 사본을 저장하고, Claude가 계획을 한 줄씩
처리합니다. 그동안 LitClaude는 아무것도 묻지 않습니다. 푸시, 배포, 태그, 버전 올리기, 비밀 정보 읽기는 하지 않습니다. 그런 단계는
건너뛰고 따로 적어 둡니다.

끝나면 보고서 하나가 나옵니다. 끝낸 것, 막힌 것과 그 이유, 건너뛴 것이 들어 있습니다. 결과가 마음에 들지 않으면
`npx @litfamily/litclaude@latest start-work restore <작업 id>`로 저장해 둔 파일을 되돌리세요. 작업 id는 보고서에 나옵니다.

<p align="center"><img src="./docs/assets/showcase/end-report.webp" width="820" alt="묻지 않고 진행한 작업의 마지막 보고서. start-work가 스스로 끝났고 답을 기다리는 것이 없다. 끝낸 줄은 전체 2줄 중 1줄로 1. First task, 막힌 줄은 2. Second task (needs the release token), 건너뛴 단계는 git push origin main 하나이고, 되돌리는 줄 litclaude-ai start-work restore work-pics가 있다." /></p>

자리를 비우기 전에 세 가지를 알아 두세요. Claude Code가 원래 묻는 권한 질문은 그대로 나오고, 그 질문에 답할 때까지 작업이 멈춰 있을 수
있습니다. 사본을 저장하려면 Git이 필요합니다. Git이 없으면 위험할 수 있는 단계는 내 답을 기다립니다. 커밋은 계획에 브랜치를 적어 두었을 때만
합니다. [긴 작업이 움직이는 방식](./docs/reference_ko-KR.md#혼자-끝까지-가는-긴-작업)

### "끝났다"는 말에 확인 결과가 따라옵니다

`lit` 작업은 Claude가 확인한 것과 확인하지 못한 것을 알려 주며 끝납니다. 마지막으로 통과한 검사 뒤에 코드가 바뀌면, 그 뒤로 통과한 검사가 없다고
LitClaude가 경고합니다.

### 오늘 멈추고 내일 이어 갑니다

멈추기 전에 `handoff`라고 치세요. Claude가 결정한 것과 다음 할 일을 파일에 적고 어디에 두었는지 알려 줍니다. 다음 세션에서 그 파일을
읽어 달라고 하면 프로젝트를 처음부터 설명하지 않아도 됩니다. 흐름을 놓쳤다면 `lit now`를 치세요.

채팅이 길어졌을 때 이 기록을 알아서 남기게 할 수도 있습니다. 이 자동 인계 메모는 처음에는 꺼져 있고, 설치할 때나 나중에 비율을 정하면
켜집니다. 컨텍스트가 그만큼 차면 Claude가 메모를 쓰고 `/compact`를 실행하라고 알려 줍니다([자동 인계 메모](./docs/reference_ko-KR.md#자동-핸드오프)).

### 지금 무슨 일이 일어나는지 보입니다

LIT 카드는 지금 단계, Claude 옆에서 일하는 도우미, 컨텍스트가 얼마나 찼는지를 보여 줍니다. 그 아래 상태 줄에는 모델, 사용량, Git 브랜치가
나옵니다. 둘 다 설치하면 켜져 있습니다. 카드는 Claude Code 2.1.287 이상에서 나옵니다.

<p align="center"><img src="./docs/assets/showcase/card-threads.webp" width="820" alt="LIT 카드. 실행 중인 lit-loop, 그 아래 GREEN 2/5에서 막힌 start-work, 일하는 도우미 셋(executor 3/6, librarian-researcher 1/4, lit-verifier 1/3), start-work와 lit-loop 스킬 알약, 컨텍스트 23%, 5h 31%, 1w 58%, 브랜치 main이 있고 오른쪽에 픽셀 노을이 있다." /></p>

<p align="center"><img src="./docs/assets/showcase/statusline.webp" width="820" alt="상태 줄. 릴리스 번호가 붙은 LIT 알약, O5.5 [xhigh], ctx 23%/1m, 2h13m 뒤 초기화되는 5h 31%, 1w 58% ↻ 3d5h ! out ~3d, git main이 있고 그 아래에 마지막 프롬프트가 있다." /></p>

## 이런 일도 합니다

- **계획의 약한 곳 찾기.** `lit crucible`은 계획이 어디서 무너질 수 있는지, 언제 멈춰야 하는지 알려 줍니다.
- **막연한 생각 정리하기.** `/litclaude:deep-interview <아이디어>`는 목표가 분명해질 때까지 질문합니다.
- **도우미와 나눠서 하기.** 도우미 열하나가 코드 쓰기, 테스트, 검토, 조사, 한국어 글 다듬기를 나눠 맡습니다([도우미 목록, 영어](./docs/agents.md)).

[그림으로 보는 모든 스킬](./docs/skills_ko-KR.md)

### 확장

문서, 그림, 3D 장면은 따로 설치하는 플러그인 일곱 개가 만듭니다. [wjgoarxiv-skills](https://github.com/wjgoarxiv/wjgoarxiv-skills)에서 가져옵니다.
발표자료를 부탁하면 Claude가 플러그인을 설치할지 한 번 묻고, `y`라고 답하면 설치한 뒤 바로 만듭니다.

| 플러그인 | 만드는 것 |
| --- | --- |
| `decks` | 파워포인트 발표자료 |
| `documents` | 워드 보고서, 제안서, 원고 |
| `sheets` | 수식이 살아 있는 엑셀 파일 |
| `figures` | 다이어그램, 논문용 그림, `lit-schematic`으로 그리는 공정도 |
| `design` | 웹 화면, 다 만든 화면의 시각 검사 |
| `video-covers` | 짧은 영상과 README 커버 |
| `3dscenes` | 3D 장면. 렌더링에 필요한 Blender는 직접 설치해야 합니다 |

`3dscenes`는 Claude가 먼저 권하지 않습니다. 설치할 때 스킬 팩에 예라고 답하거나
`npx @litfamily/litclaude extensions install 3dscenes`를 실행하세요. [직접 설치하기, 업데이트, 제거](./docs/reference_ko-KR.md#확장)

<p align="center"><img src="./docs/assets/showcase/deck-newsroom.webp" width="820" alt="뉴스룸 스타일 10장 덱의 한눈 보기. 검은 마스트헤드 띠, 주황색 데이터 계열, 막대·선 차트와 큰 숫자가 보인다." /><br /><sub><code>decks</code> 플러그인으로 만든 열 장짜리 발표자료입니다.</sub></p>

### Tern 터미널을 쓴다면

[Tern](https://docs.stencil.so/tern/)은 `claude`를 자체 채팅창으로 엽니다. 그 창에는 LIT 카드와 상태 줄이 저절로 나오지 않습니다. 넣겠다고
답하면 LitClaude가 둘 다 넣어 줍니다.

```bash
npx @litfamily/litclaude@latest tern install
```

카드를 넣으면 각 채팅에는 입력창 위에 LIT 카드가, 그 아래에 상태 줄이 나옵니다. 사이드바에는 Claude 채팅이 모두 모여서 답을 기다리는 채팅, 일하는 채팅, 끝난 채팅이 한눈에 보입니다.

<p align="center"><img src="./docs/assets/showcase/tern.webp" width="820" alt="가상의 프로젝트 세 개를 연 Tern 창. 열린 채팅 bakery는 start-work 계획을 실행 중이다. 픽셀 LIT 마크와 LIT IGNITED · start-work 줄, 계획 order-page.md가 work 3/6인 LIT 카드, 다음 행 4. Message the baker와 start-work 스킬이 보이고, 입력창 아래에 local-lab, ctx 24%/200k, git order-page가 있는 상태 줄과 마지막 요청 lit start work가 있다. 탭 아래 목록에는 Which one should come first? 질문으로 기다리는 Jeju post photo, 끝난 Ingredient search, 3/6으로 일하는 Phone number check가 있다." /><br /><sub>Tern에서 연 Claude 채팅 세 개. 답은 같은 컴퓨터에서 도는 대역 모델이 냅니다.</sub></p>

`tern remove`로 다시 뺄 수 있습니다. [Tern, 휴대폰, WSL에서 보는 카드](./docs/reference_ko-KR.md#tern-터미널에서)

## 알아 둘 한계

- **Claude는 여전히 틀릴 수 있습니다.** LitClaude는 테스트하고 보고하게 만들 뿐입니다. 결과를 쓰기 전에 보고를 읽어 보세요.
- **push를 막는 보호 장치가 모든 것을 막지는 못합니다.** Claude가 혼자 계획을 해 나가는 동안 명령을 글로 읽고 판단하는 방식이라, Claude가 쓴 스크립트가 하는 일을 놓칠 수
  있습니다. 샌드박스를 대신하지 않습니다. [안전](./docs/guide_ko-KR.md#안전)
- **사본에 들어가지 않는 파일이 있습니다.** 5 MB가 넘는 파일, `node_modules`, `.env` 파일, 키 파일입니다.
- **Claude Code가 있어야 합니다.** Claude 앱의 채팅에서는 기능을 줄인 별도 빌드를 씁니다
  ([Claude 앱에서 쓰기](./docs/reference_ko-KR.md#claude-앱이나-duet에서)).
- **업데이트를 확인하러 인터넷에 접속합니다.** 하루에 한 번까지 npm에서 새 릴리스를 찾아보며, 끌 수 있습니다
  ([개인정보, 영어](./docs/privacy.md)).

## 점검, 업데이트, 제거

```bash
npx @litfamily/litclaude@latest doctor
```

`doctor`는 모두 제자리에 있는지 확인하고 `DOCTOR_PASS`로 끝납니다. 새 릴리스는 알아서 설치됩니다. 지금 바로 받으려면 `doctor` 자리에
`update`를, LitClaude를 빼려면 `uninstall`을 쓰세요. 프로젝트의 `.litclaude/` 폴더에는 내 작업 기록이 있어서 `uninstall`이 지우지 않습니다.

## 더 알아보기

| 문서 | 내용 |
| --- | --- |
| [안내서](./docs/guide_ko-KR.md) | 모든 설치 옵션, 일하는 방식별 설명, 안전 |
| [참고 문서](./docs/reference_ko-KR.md) | LIT 카드, 긴 작업, 모든 명령과 설정 |
| [모든 스킬](./docs/skills_ko-KR.md) | 스킬마다 한 줄과 그림 하나 |
| [훅](./docs/hooks.md), [도우미](./docs/agents.md), [개인정보](./docs/privacy.md) | 무엇이 돌고, 누가 돌리고, 무엇이 밖으로 나가는지 (영어) |
| [예전 설치에서 옮기기](./docs/migration.md) | 패키지 이름, 소유권 충돌, npm과 마켓플레이스 (영어) |
| [기본 `/goal`](./docs/native-goal-surface.md), [워크플로 점검](./docs/workflow-compatibility-audit.md) | Claude Code 자체 기능과 맞물리는 방식 (영어) |
| [개발](./docs/development_ko-KR.md), [릴리스 기록](./CHANGELOG.md) | LitClaude를 고치는 법과 버전별 변경 |

## LITFAMILY

LitClaude는 여덟 형제 중 하나입니다. LitFamily 제품은 저마다 자기 코딩 에이전트에 맞춰 만들었고 따로 움직이니, 쓰는 것 하나만
설치하면 됩니다. LitClaude, [LitHermes](https://github.com/wjgoarxiv/lithermes), [LitCodex](https://github.com/wjgoarxiv/litcodex),
[LitOpenCode](https://github.com/wjgoarxiv/litopencode), [LitGrok](https://github.com/wjgoarxiv/litgrok),
[LitMuse](https://github.com/wjgoarxiv/litmuse), [LitGravity](https://github.com/wjgoarxiv/litgravity), [LitPi](https://github.com/wjgoarxiv/litpi)(pi와 oh-my-pi용)가 있고,
[LitFamily 페이지](https://github.com/wjgoarxiv/litfamily)에서 나란히 볼 수 있습니다.

<p align="center"><img src="./docs/assets/readme/ascii-readme.svg" width="480" alt="LitClaude ASCII logo" /></p>

<details>
<summary>ASCII 로고 복사</summary>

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

같은 프로젝트를 두 번 설명하는 수고를 LitClaude가 덜어 줬다면, GitHub 스타 하나가 다른 Claude Code 사용자가 이 프로젝트를 찾는 데 도움이 됩니다.

기여하려면 [기여 안내](./CONTRIBUTING.md)부터 읽어 주세요. 질문은 [지원](./SUPPORT.md)으로, 보안 문제는 [보안](./SECURITY.md)에 적힌 방법으로 알려
주시고, [행동 강령](./CODE_OF_CONDUCT.md)은 모든 참여자에게 적용됩니다. LitClaude는 Anthropic이 만들거나
Anthropic과 제휴한 것이 아닌 독립 프로젝트입니다. [MIT 라이선스](./LICENSE)로 배포하며, LitClaude와 LitFamily라는 이름과 로고는 [상표 정책](./TRADEMARK.md)을 따로 따릅니다. 포크는 자기 이름을 달면 얼마든지 환영합니다.
