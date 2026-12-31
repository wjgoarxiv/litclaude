<p align="center"><picture><source media="(prefers-reduced-motion: reduce)" srcset="./docs/assets/cover-motion-still.webp" /><img src="./docs/assets/cover-motion.webp" width="100%" alt="LitFamily 모션 커버: 노을빛 터미널 화면입니다. LitClaude의 모서리가 둥근 LIT 카드가 단계 지도, 작업 게이지, 스킬 알약, 레인, 컨텍스트 게이지와 함께 화면을 두르고, 가운데는 픽셀 글자 LITFAMILY와 줄무늬 해가 채우며, 여덟 제품 이름 줄에서 LITCLAUDE가 켜지고, 아래에서는 Claude Code 프롬프트에 요청이 입력됩니다." /></picture></p>

<h1 align="center">LitClaude</h1>
<p align="center"><strong>Keep the work lit.</strong></p>
<p align="center">LitClaude는 Claude Code에 붙이는 추가 기능입니다. Claude가 "다 됐어요"라고 말하기 전에 자기 작업을 직접 확인하게 하고, 다음 세션이 이어서 시작할 수 있도록 기록을 남기게 합니다.</p>

<p align="center">
<a href="https://www.npmjs.com/package/@litfamily/litclaude"><img src="https://img.shields.io/npm/v/@litfamily/litclaude?color=FF6337&amp;label=npm" alt="npm 버전" /></a>
<a href="https://www.npmjs.com/package/@litfamily/litclaude"><img src="https://img.shields.io/npm/dm/@litfamily/litclaude?color=D7F75B" alt="월간 npm 다운로드 수" /></a>
<a href="./LICENSE"><img src="https://img.shields.io/badge/license-MIT-blue" alt="MIT 라이선스" /></a>
<a href="https://github.com/wjgoarxiv/litclaude/stargazers"><img src="https://img.shields.io/github/stars/wjgoarxiv/litclaude?style=flat" alt="GitHub 스타" /></a>
</p>

Claude에게 기능을 하나 부탁하면 코드를 쓰고 끝났다고 말합니다. 그런데 다음 날 보니 테스트는 한 번도 돌지 않았습니다. 새 세션을 열면 프로젝트 설명을 처음부터 다시 해야 합니다.

LitClaude를 쓰면 같은 요청에 `lit`만 붙이면 됩니다. Claude는 먼저 이 작업에서 "끝났다"가 무슨 뜻인지 적고, 실패하는 테스트를 추가해 통과시킨 뒤, 무엇을 확인했고 무엇을 확인하지 못했는지 알려 줍니다. 작업을 멈출 때 `handoff`라고 치면 Claude가 기록을 남기고, 다음 세션이 그 기록을 읽고 이어서 합니다.

<p align="center"><a href="#설치">설치</a> &nbsp; <a href="#빠른-시작">빠른 시작</a> &nbsp; <a href="#이런-화면을-봅니다">화면 예시</a> &nbsp; <a href="./docs/guide_ko-KR.md"><img src="./docs/assets/readme/lucide-book-open.svg" width="16" alt="" /> 안내서</a> &nbsp; <a href="./docs/skills_ko-KR.md">스킬</a> &nbsp; <a href="./docs/guide_ko-KR.md#안전"><img src="./docs/assets/readme/lucide-shield-check.svg" width="16" alt="" /> 안전</a> &nbsp; <a href="./README.md">English</a></p>

<!-- demo-gif --><p align="center"><img src="./docs/assets/demo-ko.webp" width="960" alt="Claude Code에서 LitClaude로 요청 하나를 처리하는 무음 반복 영상이며, 여덟 단계마다 자막이 붙습니다. 프롬프트 &quot;lit --shout 플래그가 대문자로 출력되게 고치고, 테스트도 같이 만들어 줘&quot;를 보내면 답변이 LIT IGNITED · lit-loop로 시작하고, 작업 줄에는 Igniting, Stoking 같은 불 단어가 나옵니다. 프롬프트 위의 LIT 카드는 PIN, RED, GREEN, VERIFY, REVIEW, RECORD 지도를 기준 0/1로 그리고, 그 아래에서 lit-executor, qa-runner, lit-verifier 세 레인이 돕니다. 새 npm test가 먼저 실패해 지도가 RED로 바뀌고, 고친 뒤에는 2/2로 통과하며 node greet.js --shout Ada가 HELLO, ADA!를 출력합니다. 카드는 COMPLETE · goal met · 1/1 criteria와 DONE ✓로 끝납니다." /></p>

위 영상은 요청 하나가 끝나기까지의 한 판입니다. `lit`과 요청을 입력하면 훅이 경로를 알려 주고, 프롬프트 위의 LIT 카드가 작업 지도를 밝힙니다. Claude가 확인할 수 있는 기준 하나를 정하고, 도우미 레인 세 개가 나란히 일하고, 새 테스트가 먼저 실패한 뒤 통과하며, 카드는 COMPLETE로 끝납니다.

<p align="center"><sub>카드, 훅이 찍는 글, 상태줄은 LitClaude가 직접 만든 출력이고, 그 주변의 Claude Code 채팅 화면은 다시 그린 것입니다.</sub></p>

## 설치

Node.js와 npm, 그리고 Claude Code가 있으면 됩니다. 아무 터미널에서나 한 번만 실행하세요.

```bash
npx @litfamily/litclaude@latest install
```

설치하면서 짧은 질문을 최대 여섯 개 합니다. 상태 줄 색상, 출력 스타일, 자동 인계 메모를 쓸 컨텍스트 비율,
Co-Authored-By 줄, `CLAUDE.md`에 넣을 짧은 LitFamily 구역, 스킬 팩입니다. Enter를 누르면 표시된 기본값으로 넘어갑니다([설치 화면 보기](./docs/guide_ko-KR.md#화면에-나오는-모습)). 아이콘 글꼴이 하나도 없으면 상태 줄과 LIT 카드의 둥근 끝을 그리는 작은 글꼴을 묻지 않고 함께 넣습니다. 끝나면 Claude Code를 종료했다가 다시
시작하세요. 그래야 플러그인이 올라옵니다.

먼저 보고 싶다면 `npx @litfamily/litclaude@latest --dry-run install`을 쓰세요. 바꿀 것을 모두 보여 주고 아무것도 바꾸지 않습니다.
어느 폴더에 쓰는지는 [설치가 쓰는 곳](./docs/reference_ko-KR.md#설치가-쓰는-곳)에 있고,
[마켓플레이스로 설치하기](./docs/reference_ko-KR.md#마켓플레이스에서-플러그인만)와
[Claude 앱, Duet에서 쓰기](./docs/reference_ko-KR.md#claude-앱이나-duet에서)도 참고 문서에 있습니다.

코딩 에이전트에게 맡기고 싶다면 아래 프롬프트를 붙여 넣으세요. 무엇이 바뀌는지 먼저 보여 주고, 좋다고 답할 때까지 기다립니다.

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

## 빠른 시작

프로젝트에서 Claude Code를 열고 평소처럼 부탁하세요. 앞이나 끝에 `lit`만 붙이면 됩니다.

```text
lit src/dates.js의 날짜 파싱 버그를 테스트와 함께 고쳐줘
```

답은 `🔥 LIT IGNITED · lit-loop 🔥`로 시작합니다. 프로젝트에 테스트 명령이 있으면 "테스트가 통과하고 이 일이 끝나는 것"을
목표로 삼을지 먼저 묻고, `yes`나 `no`로 답하면 됩니다. 그다음 실패하는 테스트를 쓰고, 버그를 고치고, 테스트를 다시 돌린 뒤
무엇을 확인했고 무엇을 확인하지 못했는지 알려 줍니다.

하루를 마칠 때는 `handoff`라고 치세요. 다음에 돌아왔을 때나 흐름을 놓쳤을 때 `lit now`를 치면 지금 어디까지
왔고 내가 할 일이 무엇인지 알려 줍니다.
설치할 때 자동 핸드오프 비율을 골라 두었다면, 컨텍스트가 그만큼 찼을 때 Claude가 그 기록을 알아서 남기고 `/compact`를 실행하라고
알려 줍니다([자동 핸드오프](./docs/reference_ko-KR.md#자동-핸드오프)).

`lit`을 붙이지 않은 요청은 평소의 Claude Code 그대로 처리됩니다.

## 이렇게 입력합니다

대부분은 `lit <할 일>`이면 충분합니다. 큰 일은 한 단계씩 나아가세요. 각 단계가 남긴 파일을 다음 단계가 읽습니다.

| 하고 싶은 일 | 입력 | 얻는 것 |
| --- | --- | --- |
| 일을 끝내고 확인까지 | `lit <할 일>` | 실패하는 테스트, 수정, 확인, 짧은 보고 |
| 만들기 전에 계획부터 | `lit plan <할 일>` | 글로 쓴 계획. `yes`라고 답하기 전에는 아무것도 고치지 않습니다 |
| 돌리기 전에 계획 시험하기 | `lit crucible` | 계획이 어디서 무너질 수 있는지, 어디서 내 답을 기다릴지, 언제 멈춰야 하는지. 실행 중에는 `CONTINUE`, `FIX`, `STOP` 중 하나로 답합니다 |
| 계획을 혼자 돌게 두기 | 그 계획에 `yes` | 계획 전체를 처리한 뒤 보고서 하나 |
| 막연한 생각 정리하기 | `/litclaude:deep-interview <아이디어>` | 목표가 분명해질 때까지 이어지는 질문 |
| 한 일을 검토받기 | `/litclaude:review-work` | 다섯 갈래의 검토, 문제부터 |
| 궁금한 것 조사하기 | `/litclaude:litresearch <질문>` | 출처가 달린 답 |
| 오늘은 여기까지 | `handoff` | 결정한 것과 다음 할 일을 적은 파일 |
| 지금 상황 보기 | `lit now` | 끝난 일, 돌아가는 일, 지금 내가 할 일. 새 세션에서는 최근 세션들을 모은 카드 |

[그림으로 보는 모든 스킬](./docs/skills_ko-KR.md) · [모든 명령과 설정](./docs/reference_ko-KR.md#명령과-설정)

## 이런 화면을 봅니다

여기 그림은 모두 지어낸 프로젝트를 두고 LitClaude 코드가 직접 그린 것입니다.

**일하는 동안에는** 프롬프트 곁의 LIT 카드가 지금 단계, 옆에서 도는 도우미, 컨텍스트가 얼마나 찼는지를 보여 줍니다.
Claude Code의 진행 표시도 함께 타오릅니다: `🔥 KINDLING…`, `🔥 FANNING THE FLAMES…`.

<table>
<tr><td colspan="2" valign="top"><img src="./docs/assets/showcase/card-threads.webp" width="820" alt="LIT 카드. 실행 중인 lit-loop, 그 아래 GREEN 2/5에서 막힌 start-work, 도는 도우미 레인 셋(executor 3/6, librarian-researcher 1/4, lit-verifier 1/3), start-work와 lit-loop 스킬 알약, 컨텍스트 23%, 5h 31%, 1w 58%, 브랜치 main이 있고 오른쪽에 픽셀 노을이 있다." /><br /><b>LIT card</b> · 도우미 셋과 함께 도는 실행</td></tr>
<tr><td colspan="2" valign="top"><img src="./docs/assets/showcase/statusline.webp" width="820" alt="상태 줄. 릴리스 번호가 붙은 LIT 알약, O5.5 [xhigh], ctx 23%/1m, 2h13m 뒤 초기화되는 5h 31%, 1w 58% ↻ 3d5h ! out ~3d, git main이 있고 그 아래에 마지막 프롬프트가 있다." /><br /><b>상태 줄</b> · 컨텍스트와 사용량을 한눈에</td></tr>
</table>

**긴 작업이 끝나면** 보고서 하나가 나옵니다. 끝낸 것, 막힌 것과 그 이유, 건너뛴 것, 파일을 되돌리는 명령이 들어 있습니다.

<table>
<tr><td colspan="2" valign="top"><img src="./docs/assets/showcase/end-report.webp" width="820" alt="무터치 실행의 끝 목록. start-work가 스스로 끝났고 답을 기다리는 것이 없다; 끝난 줄: 1. First task (전체 2줄 중 1줄); 막힌 줄: 2. Second task (needs the release token); 뛰지 않은 단계 1개 git push origin main; 되돌리는 줄 litclaude-ai start-work restore work-pics가 있다." /><br /><b>start-work</b> · 무터치 실행의 끝 목록</td></tr>
</table>

[더 많은 화면: 목표 질문, 여섯 줄 카드, 옮겨 온 스킬과 그 증거](./docs/reference_ko-KR.md#더-많은-화면)

### Tern 터미널을 쓴다면

[Tern](https://docs.stencil.so/tern/)은 `claude`를 자체 채팅창으로 여는 터미널입니다. 그 창에는 Claude Code 화면이 나오지 않기 때문에, LitClaude가
채팅 입력칸 위에 LIT 카드를, 아래에 상태 줄을 넣어 줍니다. Tern의 옆쪽 탭 아래에는 모든 Claude 채팅과 helper, 그리고 나를 기다리는 채팅을 보여 주는 목록이 나옵니다. 컴퓨터에 Tern이 있으면(macOS, Linux, Windows) 설치할 때 넣을지 한 번 묻습니다.
나중에 직접 넣거나 뺄 수도 있습니다.

```bash
npx @litfamily/litclaude@latest tern install   # 넣기
npx @litfamily/litclaude@latest tern remove    # 빼기
```

Windows용 Tern에서 WSL을 쓰고 WSL 안에도 Tern을 설치했다면, WSL에서 첫 번째 명령을 실행하세요. Windows용 Tern에도 카드가 함께 들어가고, 그 뒤에 여는 WSL
탭부터 보입니다. WSL 안에 Tern이 없다면 `claude`는 일반 터미널처럼 돌고 카드와 상태 줄도 평소처럼 나옵니다. [Tern에서 카드가 보여 주는 것](./docs/reference_ko-KR.md#tern-터미널에서)

## 자리를 비워도 이어집니다

`lit plan <할 일>`로 계획을 쓰고 `yes`라고 답하세요. LitClaude가 프로젝트 파일의 사본을 먼저 저장하고, Claude는 아무것도 묻지 않고
계획을 끝까지 처리합니다. push, 배포, 태그, 버전 올리기, 비밀 정보 읽기, 프로젝트 밖 삭제는 하지 않습니다. 그런 단계는
건너뛰고, 직접 실행할 수 있게 보고서에 적어 둡니다. 한 줄이 계속 실패하면 다시 시도하기 전에 `lit crucible` 점검(계속, 수정, 중단)을
돌리라는 안내가 Claude에게 갑니다.

결과가 마음에 들지 않으면 보고서 마지막 줄을 실행해 저장해 둔 파일로 되돌리세요. 이 보호 장치는 명령을 글로 읽고 판단하므로 샌드박스처럼
완전히 막아 주지는 못합니다. [실행이 움직이는 방식과, 물어보며 하는 실행](./docs/reference_ko-KR.md#혼자-끝까지-가는-긴-작업)

## 확장

발표자료, 워드 보고서, 엑셀, 그림, 웹 화면, 짧은 영상, 3D 장면은 [wjgoarxiv-skills](https://github.com/wjgoarxiv/wjgoarxiv-skills)에 있는
플러그인 일곱 개가 만듭니다. 미리 준비할 것은 없습니다. 발표자료를 부탁하면 Claude가 플러그인을 설치할지 한 번 묻고, `y`라고
답하면 설치한 뒤 바로 만듭니다. 3D 장면 플러그인은 이렇게 묻지 않습니다. 설치 프로그램의 스킬 팩 질문이나
`npx @litfamily/litclaude extensions install 3dscenes`로 더합니다.

<table>
<tr><td width="25%" valign="top"><img src="./docs/assets/showcase/deck-newsroom.webp" width="200" alt="뉴스룸 스타일 10장 덱의 한눈 보기. 검은 마스트헤드 띠, 주황색 데이터 계열, 막대·선 차트와 큰 숫자가 보인다." /><br /><b>lit-pptx</b> · 발표자료</td><td width="25%" valign="top"><img src="./docs/assets/showcase/docx-report.webp" width="200" alt="한국어 운영 결과 보고서 세 쪽. 첫 쪽에 핵심 수치 세 개와 승인 요청 상자가 있고, 이어지는 쪽에는 괘선 표와 번호 붙은 절이 있다." /><br /><b>lit-docx</b> · 워드 보고서</td><td width="25%" valign="top"><img src="./docs/assets/showcase/pid-reactor-feed.webp" width="200" alt="반응기 원료 공급 계통 P&amp;ID. 원료 탱크 TK-101, 펌프 P-101, 가열기 E-101, 교반 반응기 R-101이 실제 생김새로 그려져 있고, 제어 밸브 TV-201과 LV-101, 안전 밸브 PSV-101, 오른쪽 범례와 아래 표제란이 있다." /><br /><b>lit-schematic</b> · P&amp;ID, 팩의 예시</td><td width="25%" valign="top"><img src="./docs/assets/showcase/ui-dashboard.webp" width="200" alt="Coldline 운영 대시보드. 정시율 91.7%, 온도 이탈 5건, 운행 트럭, 배송 완료의 수치 카드 네 장과 지금 표시가 있는 계획 대비 배송 막대 차트, 온도 이탈 목록이 있다." /><br /><b>frontend-ui-ux</b> · 대시보드 페이지</td></tr>
<tr><td colspan="4" valign="top"><img src="./docs/assets/showcase/3d-lab-rig.webp" width="820" alt="실험대 위 가스 하이드레이트 실험 장치의 실사 렌더. 빨간 가스 실린더, 시린지 펌프, 가스 크로마토그래프, 유리 항온수조 속 관찰 셀이 있고, 바닥의 냉각기가 검은 호스 두 개로 수조에 이어진다." /><br /><b>3d-plant</b> · 하이드레이트 실험 장치의 P&amp;ID를 3D로 만들어 렌더링한 그림, 팩의 예시</td></tr>
</table>

| 플러그인 | 만드는 것 |
| --- | --- |
| `decks` | 파워포인트 발표자료 |
| `documents` | 워드 보고서, 제안서, 원고 |
| `sheets` | 수식이 살아 있는 엑셀 파일 |
| `figures` | 다이어그램, P&ID와 단면도, 논문용 그림 |
| `design` | 웹 화면, 다 만든 화면의 시각 검사 |
| `video-covers` | 짧은 영상과 README 커버 |
| `3dscenes` | 3D 장면 (렌더링에는 Blender가 필요하고, 이 팩은 Blender를 설치하지 않습니다) |

[직접 설치하기, 업데이트, 제거](./docs/reference_ko-KR.md#확장)

## 점검, 업데이트, 제거

```bash
npx @litfamily/litclaude@latest doctor      # 모두 제자리에 있는지 확인
npx @litfamily/litclaude@latest update      # 최신 버전을 지금 받기
npx @litfamily/litclaude@latest uninstall   # LitClaude가 넣은 것 빼기
```

문제가 없으면 `doctor`가 `DOCTOR_PASS`로 끝납니다. LitClaude가 하루에 한 번 새 버전을 찾아보므로 `update`를 직접 칠 일은 드뭅니다.

## 더 알아보기

| 문서 | 내용 |
| --- | --- |
| [안내서](./docs/guide_ko-KR.md) | 모든 설치 옵션, 보게 될 화면, 일하는 방식별 설명, 안전 |
| [참고 문서](./docs/reference_ko-KR.md) | LIT 카드, 자동 핸드오프, 긴 작업, 작동 방식, 모든 명령과 설정 |
| [모든 스킬](./docs/skills_ko-KR.md) | 스킬마다 한 줄과 그림 하나 |
| [Hook](./docs/hooks.md), [agent](./docs/agents.md), [개인정보](./docs/privacy.md) | 무엇이 돌고, 누가 돌리고, 무엇이 밖으로 나가는지 (영어) |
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
주시고, [행동 강령](./CODE_OF_CONDUCT.md)은 모든 참여자에게 적용됩니다. LitClaude는 [MIT 라이선스](./LICENSE)로 배포하며, LitClaude와
LitFamily라는 이름과 로고는 [상표 정책](./TRADEMARK.md)을 따로 따릅니다. 포크는 자기 이름을 달면 얼마든지 환영합니다.
