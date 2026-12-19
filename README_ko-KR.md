<p align="center"><picture><source media="(prefers-reduced-motion: reduce)" srcset="./docs/assets/cover-motion-still.webp" /><img src="./docs/assets/cover-motion.webp" width="100%" alt="LitFamily 모션 커버: 노을빛 터미널 화면입니다. LitClaude의 모서리가 둥근 LIT 카드가 단계 지도, 작업 게이지, 스킬 알약, 레인, 컨텍스트 게이지와 함께 화면을 두르고, 가운데는 픽셀 글자 LITFAMILY와 줄무늬 해가 채우며, 일곱 제품 이름 줄에서 LITCLAUDE가 켜지고, 아래에서는 Claude Code 프롬프트에 요청이 입력됩니다." /></picture></p>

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

<!-- demo-gif --><p align="center"><img src="./docs/assets/demo-ko.webp" width="960" alt="Claude Code에서 LitClaude로 요청 하나를 처리하는 무음 반복 영상입니다. 프롬프트 &quot;lit fix the --shout flag so it prints capitals, with a test&quot;를 보내면 훅이 LIT 마크와 LIT IGNITED · lit-loop로 답합니다. 프롬프트 위의 LIT 카드는 PIN, RED, GREEN, VERIFY, REVIEW, RECORD 지도를 그리고 기준은 0/1입니다. 서브에이전트 세 레인이 그 아래에 나타나고 줄무늬 해가 빛의 바다 위에 섭니다. 첫 npm test가 실패하면 지도가 RED로 바뀌고, 고친 뒤에는 통과해 GREEN, VERIFY, REVIEW가 체크됩니다. 카드는 COMPLETE · goal met · 1/1 criteria를 보인 뒤 DONE ✓에 머뭅니다." /></p>

위 영상은 요청 하나가 끝나기까지의 한 판입니다. `lit`과 요청을 입력하면 훅이 경로를 알려 주고, 프롬프트 위의 LIT 카드가 작업 지도를 밝힙니다. Claude가 확인할 수 있는 기준 하나를 정하고, 도우미 레인 세 개가 나란히 일하고, 새 테스트가 먼저 실패한 뒤 통과하며, 카드는 COMPLETE로 끝납니다.

<p align="center"><sub>카드, 훅이 찍는 글, 상태줄은 LitClaude가 직접 만든 출력이고, 그 주변의 Claude Code 채팅 화면은 다시 그린 것입니다.</sub></p>

## 두 가지 사용법

**간단하게.** 평소처럼 요청을 쓰고, 앞이나 끝에 `lit`을 붙입니다.

```text
src/dates.js의 날짜 파싱 버그 고쳐줘 lit
```

Claude가 목표를 정하고, 실패하는 테스트를 쓰고, 버그를 고치고, 결과를 확인한 뒤 확인한 내용을 알려 줍니다. 대부분의 작업은 이것으로 충분합니다.

`lit`을 끝에 붙여도 앞에 붙인 것과 똑같이 움직입니다. 프로젝트에 테스트 명령이 있으면 Claude는 먼저 `lit` 앞에 쓴 말을 Claude Code의 목표로 삼을지
한 번 묻고, `yes`, `edit`, `no` 중 하나로 답하면 됩니다. `lit-loop`와 `litwork`도 앞뒤 어디에 두든 같은 흐름을 시작합니다. `lit continue`는 하던 일을
이어 갈 뿐 새로 묻지 않습니다.

**본격적으로.** 큰 작업은 한 단계씩 나아갑니다. 각 단계가 남긴 파일을 다음 단계가 읽고, 필요 없는 단계는 건너뛰면 됩니다.

| 단계 | 입력 | 하는 일 |
| --- | --- | --- |
| 1. 넓게 보기 | `/litclaude:lit-brainstorm <질문>` | 선택지를 많이 낸 뒤 점수를 매겨 몇 개로 추립니다 |
| 2. 구체화 | `/litclaude:deep-interview <아이디어>` | 목표가 분명해질 때까지 Claude가 질문합니다 |
| 3. 계획 | `lit-crucible <접근법>` 또는 `/litclaude:lit-plan <작업>` | crucible은 접근법의 약점을 먼저 찌른 뒤 계획으로 넘기고, lit-plan은 단계를 쓰고 승인을 기다립니다 |
| 4. 실행 | 계획에 `yes`, 또는 `/litclaude:lit-loop <작업>` | 테스트와 확인을 거치며 작업합니다 |
| 5. 검토 | `/litclaude:review-work` | 다섯 갈래로 검토하고 발견한 문제부터 알려 줍니다 |
| 6. 넘겨주기 | `handoff` | 결정과 다음 할 일을 파일로 남깁니다 |

**`lit` 없이.** 아무 일도 일어나지 않습니다. 평범한 요청은 워크플로를 시작하지 않고, LitClaude도 아무것도 덧붙이지 않습니다. 예외는
하나입니다. 다이어그램, 측정 데이터 그래프, 키네틱 타이포 영상, 만든 화면의 시각 검사, 위키를 분명히 요청하면 그 스킬이 "없음"과 함께
후보로 올라가고, 맞는지는 Claude가 판단합니다. 확장 플러그인에 있는 스킬은 그 플러그인을 설치했을 때만 후보에 오릅니다. 짧은 몇 가지는 항상 켜져
있어서 그대로 적용됩니다. 세션 시작의 규칙 메모와 독자용 계약, Claude가 쓰는 독자용 글에 대한 검사, 그리고 start-work 실행이 열려 있는 동안의 실행 가드입니다.

설치는 한 줄입니다. 그다음 프로젝트에서 Claude Code를 실행하세요(처음 써 보는 전체 과정은 [빠른 시작](#빠른-시작)에 있습니다).

```bash
npx @litfamily/litclaude@latest install
```

## 어디서 시작할까요

| 하고 싶은 일 | 할 일 | 바로 가기 |
| --- | --- | --- |
| 작업 하나로 써 보기 | 설치하고 `lit`을 입력한 뒤 작업 맡기기 | [빠른 시작](#빠른-시작) |
| 어떤 화면이 뜨는지 보기 | LitClaude가 그리는 카드, 상태 줄, 실행 끝 목록 보기 | [이런 화면을 봅니다](#이런-화면을-봅니다) |
| 발표자료, 문서, 그림, 영상 만들기 | 맞는 확장 플러그인 설치 | [확장](#확장) |
| 설치가 무엇을 건드리는지 알기 | 설치 다섯 단계 읽기 | [설치가 쓰는 곳](#설치가-쓰는-곳) |
| 알맞은 작업 흐름 고르기 | 할 일과 프롬프트 찾기 | [무엇을 할 수 있나요](#무엇을-할-수-있나요) |
| 긴 세션 버티기 | 자동 핸드오프 켜기 | [자동 핸드오프](#자동-핸드오프) |
| 계획을 맡겨 두고, 필요하면 되돌리기 | `yes`로 승인하고, 저장해 둔 사본에서 복원 | [혼자 끝까지 가는 긴 작업](#혼자-끝까지-가는-긴-작업) |
| 명령이나 설정 찾아보기 | 표 두 개 읽기 | [명령과 설정](#명령과-설정) |
| 점검, 업데이트, 제거 | `doctor`, `update`, `uninstall` 실행 | [요구 사항, 업데이트, 제거](#요구-사항-업데이트-제거) |

## 빠른 시작

Node.js와 npm, 그리고 Claude Code가 있으면 됩니다. 처음 써 보는 과정은 다섯 단계입니다.

1. 아무 터미널에서나 한 번 설치하고(무엇을 묻고 어디에 쓰는지는 [설치](#설치)에 있습니다), 프로젝트 폴더에서 평소처럼 Claude Code를 실행합니다. 프로젝트 폴더에서 실행하세요.

   ```bash
   npx @litfamily/litclaude@latest install
   claude
   ```

2. 프롬프트에 `lit`만 입력합니다. 위 영상 같은 활성화 안내가 나옵니다.
3. 작은 작업 하나를 맡겨 보세요. 한 줄짜리 수정도 같은 방식입니다: `lit src/dates.js의 날짜 파싱 버그를 테스트와 함께 고쳐줘`.

   ```text
   외부 의존성 없이 HTML 파일 하나로 할 일 목록을 만들어줘.
   추가·완료·삭제 동작을 구현하고, 확인한 내용과 다음 행동을 남겨줘.
   ```

4. 결과는 직접 확인합니다. Claude의 답은 **🔥 LIT IGNITED · lit-loop 🔥**로 시작해 목표와 확인 항목을 차례로 처리하고, 무엇을 확인했고 다음에 무엇을 할지로
   끝납니다. 그다음 HTML을 직접 열어 세 동작을 하나씩 눌러 보세요. 버튼이 제대로 작동하는지는 그렇게 해 봐야 알고, Claude가 브라우저를 쓸 수 없는 환경이었다면 화면과 클릭은 아직
   확인하지 못했다고 적어 달라고 하세요.
5. 하루 작업을 마칠 때는 `handoff`를 입력하고 알려 주는 파일 경로를 적어 두세요. 다음 세션에서 같은 프로젝트를 열고, Claude에게 그 파일을 읽고 현재 상태를 확인한 뒤 다음 할
   일을 말해 달라고 하면 됩니다.

위 데모를 세 줄로 줄이면 이렇습니다. 첫 줄은 사용자가 입력하고, 둘째 줄은 LitClaude의 프롬프트 hook이 답하고, 셋째 줄은 작업이 진행되는 동안 프롬프트 위 카드가 차례로 거쳐
갑니다.

```text
lit add a --shout flag that prints the greeting in capitals, with a test
LIT IGNITED · lit-loop
PIN → RED (새 테스트 실패) → GREEN (테스트 통과) → VERIFY
```

[설치 화면, doctor, 상태 줄 그림](./docs/guide_ko-KR.md#화면에-나오는-모습)

## 왜 LitClaude인가요

고치고 싶은 버그 하나, 만들고 싶은 화면 하나, 끝내고 싶은 프로젝트 하나를 Claude Code에 맡기는 건 한 줄이면 됩니다. 어려운 건 그다음입니다. 대화가 길어지면 컨텍스트가 압축되고
세션이 끝나면 무엇을 정했고, 무엇을 확인했고, 다음에 무엇을 할지 다시 짚어야 하며, "다 됐습니다"가 모델의 말뿐인 경우도 많습니다.

LitClaude는 세션마다 따라갈 순서를 주고, 큰 변경은 `lit plan`으로 계획을 먼저 세워 승인한 뒤에 고칩니다. 세션을 돌리고 모델을 고르는 건 여전히 Claude Code이고,
LitClaude는 그 위에 일하는 방식을 더합니다. 이미 Claude Code로 실제 프로젝트를 하면서 "다 됐습니다" 전에 근거를 보고 싶고 지난 세션이 멈춘 곳에서 이어가고 싶은 분께
맞습니다.

테스트를 곁들인 기능 추가, 리팩터링, 조사처럼 한 번에 끝나지 않는 일에서 특히 도움이 됩니다. 발표자료와 워드 보고서를 만들고 딱딱한 한국어나 영어 문장을 다듬는 일도 맡으니 코드 밖에서도 쓸
수 있습니다.

## 이런 화면을 봅니다

LitClaude만으로는 발표자료나 보고서가 나오지 않습니다. LitClaude가 바꾸는 것은 Claude가 일하는 동안 세션에 보이는 화면과, 자리를 비웠다
돌아왔을 때 찾게 되는 정리입니다. 처음 네 부분의 그림은 LitClaude 코드가 실제로 낸 결과입니다. hook, 상태 줄, LIT 카드, lit-adhd
수집기를 버려도 되는 프로젝트에서 캡처했습니다. lit-hijack 부분은 Claude Code 세션에서 나온 이식 보고서와 그 증거이고, 마지막 줄은
확장 묶음에서 나왔습니다.

### 실행 지켜보기

LIT 카드는 프롬프트 아래에서 지금 도는 일을 그립니다. 여기서는 멈춘 lit-loop 아래에서 start-work가 돌고, 도우미 세 개가 각자 상태를 달고
옆에서 일합니다. 그 아래 상태 줄에는 모델, 컨텍스트가 얼마나 찼는지, 사용량 창 두 개가 보입니다. 지금 속도라면 초기화 전에 바닥날 때 주간
창이 주황색으로 바뀝니다.

<table>
<tr><td colspan="2" valign="top"><img src="./docs/assets/showcase/card-threads.webp" width="820" alt="LIT 카드. GREEN 2/5에서 멈춘 lit-loop, 그 아래 3/6으로 도는 start-work, 실행 중인 도우미 레인 lit-executor, librarian-researcher, lit-verifier, start-work, lit-loop, lit-plan 스킬 알약, 컨텍스트 23%, 5h 31%, 1w 58%, 브랜치 main이 있고 오른쪽에 픽셀 노을이 있다." /><br /><b>LIT card</b> · 도우미 셋과 함께 도는 실행</td></tr>
<tr><td colspan="2" valign="top"><img src="./docs/assets/showcase/statusline.webp" width="820" alt="상태 줄. 릴리스 번호가 붙은 LIT 알약, O5.5 [xhigh], ctx 23%/1m, 2h13m 뒤 초기화되는 5h 31%, 1w 58% ↻ 3d5h ! out ~3d, git main이 있고 그 아래에 마지막 프롬프트가 있다." /><br /><b>상태 줄</b> · 컨텍스트와 사용량을 한눈에</td></tr>
</table>

### 목표로 시작해 증거로 끝내기

`lit loop`와 할 일을 치세요. 프로젝트에 테스트 명령이 있으면 LitClaude가 한 단어로 받아들일 수 있는 목표를 내놓습니다. 테스트가 통과하고
할 일이 끝나는 것입니다. 그다음 카드가 목표의 기준을 세고, 기준이 모두 통과해야 COMPLETE가 뜹니다.

<table>
<tr><td width="50%" valign="top"><img src="./docs/assets/showcase/loop-ignition.webp" width="400" alt="lit loop make the CSV parser keep commas inside quoted fields를 친 뒤의 화면. LIT 마크, LIT IGNITED · lit-loop 줄, Set goal for this lit-loop: /goal `npm test` exits 0 and this is done … (yes / no) 질문과 yes, no가 각각 무엇을 하는지가 보인다." /><br /><b>lit-loop</b> · 목표 질문<br /><code>lit loop make the CSV parser keep commas inside quoted fields</code></td><td width="50%" valign="top"><img src="./docs/assets/showcase/card-done.webp" width="400" alt="끝난 뒤의 LIT 카드. PIN, RED, GREEN, VERIFY, REVIEW, RECORD에 모두 체크가 붙고 구석에 DONE, 그리고 COMPLETE · goal met · 5/5 criteria · npm test passed가 있다." /><br /><b>LIT card</b> · 끝은 확인된 끝</td></tr>
</table>

### 맡겨 두고 보고서 하나 읽기

`yes`로 승인한 계획은 나에게 아무것도 묻지 않고 돌아갑니다. 첫 단계 전에 LitClaude가 프로젝트 파일의 사본을 저장해 두므로 복원 지점이 생깁니다.
그다음 Claude가 로컬 단계를 전부 직접 하고, 내 컴퓨터 밖으로 나가거나 되돌릴 수 없는 짧은 목록만 거절합니다. push, 배포, 태그, 버전 올리기가 그런 일입니다.
작업이 끝나면 보고서 하나가 나옵니다. 끝낸 행, 건너뛴 일, 프로젝트를 원래대로 돌려놓는 명령 하나가 들어 있습니다. 물어보고 하는 쪽이 좋다면
`npx @litfamily/litclaude@latest config autonomy ask`로 묻는 실행을 고르세요. 그 실행에서는 그런 단계가 목록에 모여 내 답을 기다립니다. 그림은 두 목록을 보여 줍니다.

<table>
<tr><td colspan="2" valign="top"><img src="./docs/assets/showcase/inbox.webp" width="820" alt="실행 끝 목록. start-work가 답을 기다린다는 말, 기다리는 4번 줄(0.3.1로 올리고 태그 달고 배포), 따로 둔 네 단계 npm version patch, git tag v0.3.1, npm publish --access public, git push origin main --tags, 그리고 답 lit approve x, lit deny, lit skip-row, lit pause가 있다." /><br /><b>start-work</b> · 묻는 실행의 끝 목록</td></tr>
<tr><td colspan="2" valign="top"><img src="./docs/assets/showcase/end-report.webp" width="820" alt="무터치 실행의 끝 목록. start-work가 스스로 끝났고 답을 기다리는 것이 없다; 끝난 줄: 1. First task (전체 2줄 중 1줄); 막힌 줄: 2. Second task (needs the release token); 뛰지 않은 단계 1개 git push origin main; 되돌리는 줄 litclaude-ai start-work restore work-pics가 있다." /><br /><b>start-work</b> · 무터치 실행의 끝 목록</td></tr>
</table>

### 쉬었다 돌아오기

`lit adhd`는 세션, 계획, Git을 읽고 여섯 줄로 답합니다. 마지막으로 본 뒤 무엇이 바뀌었는지, 지금 할 한 가지, 그리고 칠 명령입니다. 기본은 한국어이고,
영어로 받으려면 `lit adhd --en`을 치거나 "영어로", "in English"를 붙이세요.

<table>
<tr><td width="50%" valign="top"><img src="./docs/assets/showcase/adhd-verdict-ko.webp" width="400" alt="한국어로 나온 lit adhd 카드. 09:10 이후: 1개 끝남, 1개가 너를 기다림으로 시작하고, 지금 할 일(payments-api의 release-v2 멈춘 단계 승인 또는 취소), 입력 lit approve, 이유(작업이 승인을 기다림, 안 하면 계속 멈춰 있고 잃는 것은 없음), 읽음 2/2 세션 줄이 있다." /><br /><b>lit-adhd</b> · 기본, 한국어 여섯 줄 카드<br /><code>lit adhd</code></td><td width="50%" valign="top"><img src="./docs/assets/showcase/adhd-verdict-en.webp" width="400" alt="영어로 나온 lit adhd 카드. Since 09:10: 1 finished, 1 waiting on you, Do now: in payments-api: approve or cancel the parked step of release-v2, Type: lit approve, 이유와 안 하면 생기는 일, Read 2/2 sessions가 있다." /><br /><b>lit-adhd</b> · 영어로<br /><code>lit adhd --en</code></td></tr>
</table>

### 남의 기법 배워 오기

글, 게시물, PDF, 저장소를 <code>lit hijack</code>에 주고 내 스킬 이름을 적으면 됩니다. 출처마다 어디서 왔고 라이선스가 무엇을 허락하는지 적고, 자기 말로 사양을 쓴 뒤
격리된 곳에서 구현합니다. 같은 미공개 프롬프트로 이전 스킬과 새 스킬을 돌려 보고, 마지막에 이식 보고서를 남깁니다.

<table>
<tr><td width="50%" valign="top"><img src="./docs/assets/showcase/hijack-report.webp" width="400" alt="이식 보고서. 가져온 기법 다섯 개와 비교 결과(새 스킬 2/2, 이전 스킬 0/2), 이유를 단 남긴 기법 여섯 개, 출처를 아이디어만으로 표시한 출처 표, 노출·출처 표기·재검토 절이 있다." /><br /><b>lit-hijack</b> · 이식 보고서<br /><code>lit hijack https://x.com/… into .claude/skills/promo-brief</code></td><td width="50%" valign="top"><img src="./docs/assets/showcase/hijack-ab.webp" width="400" alt="프로모 브리프 네 개를 나란히 놓은 한눈 보기. 이전 스킬 두 개, 새 스킬 두 개이며 새 브리프에는 핵심 한 줄, 실제 자료, 시간 붙은 장면, 거절 조건 절이 있다." /><br /><b>lit-hijack</b> · 이전 스킬과 새 스킬<br /><sub>같은 프롬프트로 이전 스킬 두 번, 새 스킬 두 번을 돌려 나란히 놓았습니다. 이전 브리프는 없는 제품 기능을 지어내고, 새 브리프는 대신 묻습니다.</sub></td></tr>
</table>

여기까지는 모두 LitClaude 하나로 됩니다. 발표자료, 워드 보고서, 그림, 다이어그램, 영상은 LitFamily 확장에서 나옵니다. 아래 줄의 파일 네 개는
지금 확장 묶음 [wjgoarxiv-skills](https://github.com/wjgoarxiv/wjgoarxiv-skills)에 들어 있는 스킬로 만든 것이고, 추가하는 방법은
[확장](#확장)에 있습니다.

<table>
<tr><td width="25%" valign="top"><img src="./docs/assets/showcase/deck-newsroom.webp" width="200" alt="뉴스룸 스타일 10장 덱의 한눈 보기. 검은 마스트헤드 띠, 주황색 데이터 계열, 막대·선 차트와 큰 숫자가 보인다." /><br /><b>lit-pptx</b> · 발표자료</td><td width="25%" valign="top"><img src="./docs/assets/showcase/docx-report.webp" width="200" alt="한국어 운영 결과 보고서 세 쪽. 첫 쪽에 핵심 수치 세 개와 승인 요청 상자가 있고, 이어지는 쪽에는 괘선 표와 번호 붙은 절이 있다." /><br /><b>lit-docx</b> · 워드 보고서</td><td width="25%" valign="top"><img src="./docs/assets/showcase/pid-column.webp" width="200" alt="증류탑 탑정부 P&amp;ID. 증류탑, 셸앤튜브 응축기, 환류 드럼, 환류 펌프 두 대, ISA 계기 기호가 있고 오른쪽에 범례, 아래에 표제란이 있다." /><br /><b>lit-schematic</b> · P&amp;ID</td><td width="25%" valign="top"><img src="./docs/assets/showcase/ui-dashboard.webp" width="200" alt="Coldline 운영 대시보드. 정시율 91.7%, 온도 이탈 5건, 운행 트럭, 배송 완료의 수치 카드 네 장과 지금 표시가 있는 계획 대비 배송 막대 차트, 온도 이탈 목록이 있다." /><br /><b>frontend-ui-ux</b> · 대시보드 페이지</td></tr>
</table>

## 확장

LitClaude의 핵심 기능은 그 자체로 완성되어 있고 혼자서도 잘 돌아갑니다. lit 워크플로, 계획, 리뷰, 조사, 핸드오프, 한국어 문장 다듬기가 모두 이 패키지에 들어 있고, 파일을 만드는
스킬 열 개는 확장 선반 [wjgoarxiv-skills](https://github.com/wjgoarxiv/wjgoarxiv-skills)의 Claude Code 플러그인 여섯 개로 나뉜
LitFamily 확장입니다. 쓰는 것만 LitClaude 옆에 설치하면 LitFamily를 온전히 쓸 수 있습니다. 아홉 개는 LitClaude가 예전에 싣던 그 스킬
그대로이고, 열 번째인 Excel 통합 문서 스킬 lit-xlsx는 처음부터 선반에서 시작했습니다. LitClaude에 남은 같은 이름의 안내용 스킬이 설치된
확장으로 요청을 넘깁니다. 확장이 없으면 Claude가 설치할지 y/N으로 한 번 묻고, 예라고 하면 설치한 뒤 요청을 이어서 처리합니다. 설치 명령을 직접
칠 일은 없습니다. 설치 프로그램도 끝에서 확장 묶음 전체를 y/N 하나로 권합니다(Enter는 아니요이고, 아니요는 기억합니다).

<p align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="./docs/assets/readme/diagrams/core-extensions.ko.dark.png" />
    <img src="./docs/assets/readme/diagrams/core-extensions.ko.light.png" width="900" alt="LitClaude에 들어 있는 것과 따로 더하는 것. 왼쪽은 LitClaude 핵심 스킬 33개를 다섯 묶음으로 나눈 것이다. 작업 루프(lit-loop, lit-plan, start-work, review-work, litwork, litgoal, lit-team, deep-interview, lit-brainstorm, ultra-brainstorm, lit-crucible), 코드 다루기(lit-code, debugging, refactor, lit-burnoff, lit-burnoff-file, lit-commit, structural-search, lit-init, lsp-setup), 조사와 글(litresearch, autoresearch, autoconference, lit-hijack, lit-comprehend, browser-drive, wikify, lit-humanizer), 이어서 하기(lit-handoff, lit-adhd), 알아서 도는 것(rules, lsp, comment-checker). 그 아래 카드에 에이전트 11개, 훅, LIT 카드, 상태 줄, MCP, LSP가 있다. 가운데는 LitClaude 안의 같은 이름의 안내용 스킬 열 개(frontend-ui-ux, lit-diagram-drawer, lit-docx, lit-pptx, lit-schematic, lit-scientific-visualization, lit-typographic-motion, lit-xlsx, readme-studio, visual-qa), 오른쪽은 안내용 스킬이 요청을 넘기는 wjgoarxiv-skills 확장 플러그인 여섯 개다. decks(lit-pptx), documents(lit-docx), figures(lit-diagram-drawer, lit-schematic, lit-scientific-visualization), design(frontend-ui-ux, visual-qa), video-covers(lit-typographic-motion, readme-studio), sheets(lit-xlsx). 아래 띠에는 설치 네 단계(같은 이름의 내 스킬 확인, extension-backups로 옮겨 두기, claude plugin install이 Claude Code 캐시로 복사, Claude Code의 installed_plugins.json에 기록)와 이를 실행하는 litclaude-ai extensions 명령(list, check, install, update, remove, prune-backups, 바꾸는 명령은 --yes를 붙일 때만 실행)이 있고, 플러그인이 없으면 안내용 스킬이 설치 명령을 알려 준다는 메모가 붙어 있다." />
  </picture>
</p>

왼쪽은 핵심입니다. 스킬 33개를 하는 일에 따라 묶었고, 그 곁에 에이전트, 훅, LIT 카드, 상태 줄, MCP와 LSP 서버가 있습니다. 안내용 스킬은 열 개입니다. 그림은 `sheets`
플러그인보다 먼저 그려서 가운데 칸에 아홉 개만 보이고, 열 번째인 lit-xlsx는 `sheets`로 요청을 넘깁니다. 가운데 칸은 같은 패키지에 든 그 안내용 스킬들로,
예전 이름을 그대로 갖고 있어서 발표자료를 부탁하거나 `lit-pptx`라고만 쳐도 요청이 갈 곳을 잃지 않고, 아래 띠는 설치가 거치는 네 단계와 이를 대신 실행하는
`litclaude-ai extensions` 명령을 보여 줍니다.

손으로 설치하려면 선반을 한 번 추가한 뒤 필요한 플러그인을 설치하고, `/reload-plugins`를 실행하거나 새 세션을 여세요.

```bash
claude plugin marketplace add wjgoarxiv/wjgoarxiv-skills
claude plugin install decks@wjgoarxiv-skills   # 또는 documents, sheets, figures, design, video-covers
```

| 플러그인 | 스킬 | 만드는 것 |
| --- | --- | --- |
| `decks` | lit-pptx | PowerPoint 발표자료 |
| `documents` | lit-docx | Word 보고서, 제안서, 논문 원고 |
| `sheets` | lit-xlsx | 수식이 살아 있는 Excel 통합 문서, 다시 계산하고 시트를 렌더링해 확인 |
| `figures` | lit-diagram-drawer, lit-schematic, lit-scientific-visualization | 다이어그램, P&ID와 컷어웨이, 논문 그림 |
| `design` | frontend-ui-ux, visual-qa | 웹 화면과 만든 화면의 시각 검사 |
| `video-covers` | lit-typographic-motion, readme-studio | 짧은 영상과 README 표지 |

> [!WARNING]
> 확장과 같은 이름의 내 스킬(예를 들어 예전 `lit-pptx`를 복사해 둔 것)이 있으면 `decks:lit-pptx` 옆에 함께 올라와 같은 요청을 두고 다툽니다. 처음 설치하기 전에 아래
> 첫 번째 항목대로 확인하세요.

<details>
<summary>같은 이름의 내 스킬 확인하고 옮겨 두기</summary>

Claude Code는 개인 스킬을 `~/.claude/skills`에서, 프로젝트 스킬을 `.claude/skills`에서 읽습니다. 아래 줄은 스킬 하나에 대해 그런 폴더를 보여 주고, 없으면
아무것도 출력하지 않습니다.

```bash
ls -d ~/.claude/skills/lit-pptx .claude/skills/lit-pptx 2>/dev/null
```

폴더가 나오면 그 폴더를 통째로 `~/.claude/extension-backups/` 아래 날짜 폴더로
옮기세요(프로젝트 쪽 복사본이면 그 프로젝트의 `.claude/extension-backups/`). Claude Code는 이 폴더를 읽지 않고, 내 파일은 그 안에 그대로 남습니다. 안내용
스킬마다 자기 스킬의 이동 명령을 알려 주고, 설치 프로그램의 안내도 그런 폴더를 찾으면 같은 명령을 보여 줍니다.

</details>

<details>
<summary>확장 업데이트하기</summary>

선반을 먼저 새로 받고, 그다음 플러그인을 업데이트합니다.

```bash
claude plugin marketplace update wjgoarxiv-skills
claude plugin update decks@wjgoarxiv-skills   # 또는 설치한 플러그인
```

첫 줄은 선반의 최신 목록을 받아 오고, 이 줄을 건너뛰면 둘째 줄은 지난번에 받아 둔 목록과 비교합니다. 둘째 줄은 플러그인의 버전 번호가 바뀌었을 때만 새 사본을 설치하고, 그렇지 않으면 이미
최신 버전이라고 알려 줍니다. 새 사본은 `/reload-plugins`를 실행하거나 새 세션을 열면 올라오고, LitClaude를 업데이트해도 확장 플러그인은 건드리지 않습니다.

</details>

<details>
<summary><code>litclaude-ai extensions</code>로 대신 실행하기</summary>

LitClaude의 명령은 Claude Code가 기록해 둔 설치 플러그인 목록을 읽고, 확장과 같은 이름의 내 스킬이 있는지 살핀 뒤, 위와 같은 `claude plugin` 명령을 같은 순서로
실행합니다. 무언가를 바꾸는 명령은 먼저 실행할 줄을 보여 주고, 터미널에서는 `Install now? [y/N]`(또는 Update now, Remove now)로 한 번 묻습니다. `--yes`를 붙이면 묻지 않고 실행합니다. 터미널이 아닌 실행, CI, `--dry-run`, `--json`은 기다리지 않고, `--yes` 없이는 아무것도 바꾸지 않습니다. 설치는 같은 이름의 내 스킬을 만나면 멈추고 그 폴더의 이동 명령을 알려
주며, 제거는 그런 폴더를 건드리지 않습니다.

```bash
litclaude-ai extensions list                  # 설치된 것과, 확장과 같은 이름의 내 스킬
litclaude-ai extensions check                 # 손봐야 할 것과 각각을 고치는 명령
litclaude-ai extensions install decks --yes   # 필요하면 선반을 추가하고 플러그인을 설치
litclaude-ai extensions update --yes          # 선반을 새로 받고 설치된 플러그인을 모두 업데이트
litclaude-ai extensions remove decks --yes    # Claude Code를 통해 플러그인을 제거
litclaude-ai extensions prune-backups         # extension-backups의 날짜 폴더 목록; --yes로 삭제
litclaude-ai extensions prune-versions        # 예전 LitClaude 버전 폴더 목록; --yes로 삭제
```

인터넷이 없으면 `--from <경로>`로 wjgoarxiv-skills 로컬 클론을 선반으로 쓸 수 있습니다. `litclaude-ai doctor`는 확장 상태를 한 줄로 알려 주고, 안내가
같은 이름의 폴더를 찾으면 `litclaude-ai extensions check`도 함께 알려 줍니다. 명령을 직접 실행하기 전에는 아무것도 바뀌지 않습니다.

</details>

<details>
<summary>스킬이 내장되어 있던 버전에서 업데이트하면 남는 것</summary>

설치 프로그램은 설치하거나 업데이트할 때마다 짧은 확장 안내와 스킬 팩 y/N 제안으로 끝나고, 새 버전의 첫 세션에서도 안내를 한 번 보여 줍니다. 이 스킬들이 아직 들어 있던 버전에서 업데이트했다면 같은 안내에 그
버전이 남긴 것도 나옵니다.

- **예전 버전 폴더**: `~/.claude/plugins/cache/litclaude-ai/litclaude/`와 `~/.litclaude/litclaude-ai/` 아래에 있습니다. 이전
  Claude Code 세션을 닫은 뒤 지워도 됩니다.
- **`office-runtime`과 `motion-runtime` 캐시**: `~/.cache/litclaude/` 아래에 있습니다. decks, documents, video-covers
  플러그인이 다시 쓰므로, 확장을 설치하지 않을 때만 지우세요.

</details>

## 설치

[빠른 시작](#빠른-시작)의 한 줄이 설치의 전부입니다. 처음 실행하면 npx가 패키지를 설치할지 묻는데, `y`로 답하면 됩니다. 이어서 설치 프로그램이 플러그인을 등록하고 LitClaude
상태 줄을 붙이고, 짧은 질문을 최대 여섯 개까지 카드로 하나씩 묻습니다. 상태 줄 색상, 원하면 쓸 출력 스타일, 아이콘 글꼴, Co-Authored-By 줄, `CLAUDE.md`의 LitFamily
구역, 스킬 팩이고, Enter를 누르면 표시된 기본값을 고릅니다.

새로 설치하면 권한 규칙을 하나도 더하지 않는 `safe` 권한 모드로 시작하고, 나머지 Claude 설정은 그대로 둡니다. 설치가 끝나면 플러그인이 로드되도록 Claude Code를 다시
시작하세요. 설치 방식을 바꾸는 스위치는 두 가지입니다.

- `install` 뒤에 `--yes`를 붙이면 질문 없이 기본 색상과 스타일로 진행합니다. 선택할 것 없이 바로 설치하고 싶을 때 쓰세요.
- `install` 앞에 `--dry-run`을 두면 바뀔 내용을 모두 보여 주기만 하고 아무것도 바꾸지 않습니다. 먼저 살펴보고 싶을 때 쓰세요:
  `npx @litfamily/litclaude@latest --dry-run install`.

[권한 모드, 버전 고정, 전역 설치와 나머지 스위치](./docs/guide_ko-KR.md#설치-상세)

### 설치가 쓰는 곳

Claude 설정을 건드리게 두기 전에, 설치 프로그램이 어디에 무엇을 쓰는지 알아 두면 마음이 편합니다. LitClaude 설치는 번호가 붙은 다섯 단계로 돌고 단계마다 직접 열어 볼 수 있는
폴더에 쓰며, 자기가 쓴 항목을 하나하나 기록해 두기 때문에 `uninstall`은 자기 항목만 걷어 내고 나머지 설정은 손대지 않습니다. 아무것도 바꾸기 전에 같은 목록을 먼저 보고 싶다면
`--dry-run`을 쓰면 됩니다.

<p align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="./docs/assets/readme/diagrams/install-writes.ko.dark.png" />
    <img src="./docs/assets/readme/diagrams/install-writes.ko.light.png" width="900" alt="install이 쓰는 것과 그 위치. litclaude install에서 시작해 단계가 세로로 이어지고, 단계마다 쓰는 곳으로 화살표가 간다. 1 플러그인 본체는 ~/.claude/plugins/cache/litclaude-ai/litclaude/&lt;version&gt;/에 소유 영수증과 함께 복사한다. 2 로컬 마켓플레이스는 ~/.litclaude/marketplaces/litclaude-ai/에 .claude-plugin/marketplace.json으로 쓴다. 3 Claude 등록은 ~/.claude/settings.json(enabledPlugins, statusLine, permissions)과 plugins/installed_plugins.json, known_marketplaces.json에 한다. 4 호환용 사본은 ~/.litclaude/litclaude-ai/&lt;version&gt;/에 두고 ~/.litclaude/current가 그 폴더를 가리킨다. 5 설치 확인은 네 단계를 다시 읽고 INSTALL_PASS를 보인다. 이어서 먼저 물어본 뒤 ~/.claude/CLAUDE.md에 자기 표시 사이에만, 처음에는 백업을 남기고 CLAUDE.md 블록을 더한다. 마지막은 Claude Code 다시 시작이다. 아래 카드는 --dry-run, doctor, update, uninstall을 설명한다. ~/.claude 아래는 청록, ~/.litclaude 아래는 주황으로 칠했다." />
  </picture>
</p>

<details>
<summary>다섯 단계를 글로 보기</summary>

1. 플러그인을 Claude Code의 플러그인 캐시에 복사합니다.
2. `~/.litclaude` 아래에 작은 로컬 마켓플레이스를 만들어서, GitHub 로그인 없이도 Claude Code가 플러그인을 등록할 수 있게 합니다.
3. 플러그인, 상태 줄, 권한 모드를 `~/.claude/settings.json`과 Claude Code의 플러그인 목록 두 곳에 적습니다.
4. `~/.litclaude/litclaude-ai/`에 도우미 명령이 기댈 사본을 하나 더 둡니다.
5. 마지막 단계에서 네 곳을 모두 다시 읽어 본 뒤 `INSTALL_PASS`를 찍습니다.

짧은 LitFamily 구역을 `~/.claude/CLAUDE.md`에 넣는 일은 그 뒤에, 그것도 먼저 물어본 다음에야 합니다.

</details>

### 마켓플레이스에서 플러그인만

상태 줄이나 설치 프로그램 없이 플러그인만 쓰고 싶다면 Claude Code에서 LitFamily 마켓플레이스로 추가할 수도 있습니다.

```text
/plugin marketplace add wjgoarxiv/litfamily
/plugin install litclaude@litfamily
```

두 경로로 모두 켜면 hook이 두 번 실행되니 두 방법 중 하나만 고르세요. [npm 설치와 마켓플레이스 중 고르기](./docs/migration.md#scoped-npm-migration)

### Claude 앱이나 Duet에서

Claude 앱(데스크톱과 웹)과 Duet에는 hook, 상태 줄, 명령줄이 없습니다. 그래서 따로 만든 `litclaude-app`을 씁니다.
같은 스킬을 채팅에서 돌아가는 부분만 남겨 묶은 판입니다. 가장 최근 [앱 릴리스](https://github.com/wjgoarxiv/litclaude/releases?q=app-v&expanded=true)에서
`litclaude-app` zip을 받은 뒤 Customize > Plugins > Upload plugin에서 고르면 됩니다. 올리고 나면 Duet 목록에도 나타납니다.

메시지 어디에든 `lit`을 넣으면 답이 LIT 배너로 시작하고, Claude가 일을 한 뒤 결과를 확인합니다.
오래 혼자 도는 작업(start-work, litgoal, lit-team)은 Claude Code에서만 됩니다.

### 코딩 에이전트에게 설치 맡기기

아래 프롬프트를 코딩 에이전트에 붙여 넣으면 에이전트가 환경을 확인하고, 무엇이 바뀌는지 보여 준 뒤, 사용자가 승인해야 설치를 시작합니다.
에이전트가 `npx --yes @litfamily/litclaude@latest install --agent`를 실행해 같은 단계를 직접 읽을 수도 있습니다. 이 명령은 안내만 보여 주고 아무것도 바꾸지 않습니다.

<details>
<summary>코딩 에이전트용 설치 프롬프트</summary>

블록 전체를 복사하세요.

```text
이 컴퓨터에 Claude Code 플러그인 LitClaude를 설치해 주세요.

- 공식 npm 패키지 @litfamily/litclaude만 사용하고 다른 출처는 더하지 마세요. hook 승인, 폴더 신뢰,
  로그인은 제가 합니다.
- Node.js, npm, Claude Code가 설치되어 있는지 확인한 뒤 미리 보기를 실행하세요. 아무것도 바꾸지 않습니다.
  npx --yes @litfamily/litclaude@latest --dry-run install --yes --round
  무엇이 바뀌는지 보여 주세요.
- 기본값을 모두 그대로 둘지 물어보세요. 아래 설치 명령은 기본값을 씁니다. 고를 수 있는 것은 다음과 같습니다.
  상태 줄 색상은 cyan, 출력 스타일은 None입니다. 둘 다 나중에 제 터미널에서 고를 수 있습니다.
  npx --yes @litfamily/litclaude@latest install
  아이콘 글꼴은 기본이 아니요입니다. --round는 아이콘 글꼴이 하나도 없을 때만, --icon-font는 언제나 넣습니다.
  파일은 SymbolsNerdFontMono-Regular.ttf와 라이선스이고 ~/Library/Fonts(macOS)나
  ~/.local/share/fonts(Linux)에 들어갑니다. Windows에는 글꼴을 넣지 않습니다.
  Co-Authored-By 줄은 남깁니다. 나중에 이렇게 끌 수 있습니다.
  npx --yes @litfamily/litclaude@latest config attribution off
  LitFamily 구역은 전역 CLAUDE.md에 들어갑니다. --no-agent-file을 붙이면 그 파일을 건드리지 않습니다.
  스킬 팩은 기본이 아니요입니다. --yes는 설치하지 않고, 나중에 발표자료·문서·그림을 부탁하면 y/N으로 묻습니다.
  상태 줄과 LIT 카드는 따로 지정하지 않아도 설치하면 켜집니다.
  제 답을 기다리세요.
- 제가 좋다고 하면 설치하세요.
  npx --yes @litfamily/litclaude@latest install --yes --round
  이미 설치한 LitClaude를 업데이트할 때는 위 명령 대신 이것을 실행하세요.
  npx --yes @litfamily/litclaude@latest update --yes --round
- 확인하세요.
  npx --yes @litfamily/litclaude@latest doctor
  마지막 줄은 DOCTOR_PASS여야 하고 ROUND_ENDS: 줄이 하나 나옵니다. 실패한 단계가 있으면 그 줄을 보여 주고
  멈추세요.
- 이것을 보여 주고 양 끝이 모두 둥근지 물어보세요:  LIT 
  둥글면 이렇게 저장합니다.
  npx --yes @litfamily/litclaude@latest update --yes --round --glyphs round
  네모 상자로 보이면 이것을 실행하세요.
  npx --yes @litfamily/litclaude@latest update --yes --round --glyphs square
  그리고 둥근 끝을 쓰려면 터미널 글꼴을 온전한 Nerd Font로 바꾸거나 Symbols Nerd Font Mono를 대체 글꼴로
  더해야 한다고 알려 주세요(iTerm2 Non-ASCII Font, VS Code terminal.integrated.fontFamily, kitty
  symbol_map). Terminal.app에는 대체 글꼴 설정이 없어서 온전한 Nerd Font가 필요합니다. SSH나 휴대폰으로 보고
  있다면 그대로 두세요. 어느 쪽이든 이렇게 되돌립니다.
  npx --yes @litfamily/litclaude@latest update --yes --round --glyphs auto
- 마지막으로, 플러그인이 로드되도록 Claude Code를 종료했다가 다시 시작하라고 알려 주세요. 로그인과 Claude Code가
  묻는 질문은 제가 처리합니다.
```

</details>

## LIT 카드

작업하는 동안 LitClaude는 프롬프트 바로 위에 작은 카드를 띄워 둡니다. LIT 작업 흐름에서 지금 어디쯤 있는지, Claude가 지금 무엇을 하는지, 어떤 스킬을 썼는지를 보여 주기 때문에
대화를 거슬러 올라가지 않아도 Claude가 하는 일을 따라갈 수 있습니다. 위에서부터 이렇게 읽으면 됩니다.

| 부분 | 보여 주는 것 |
| --- | --- |
| 위쪽 테두리 | 작업 흐름의 이름과 단계 |
| 첫 줄 | 그 흐름의 지도. 지나온 단계에는 체크, 지금 단계에는 불 |
| 둘째 줄 | 그 단계의 세부 내용, 오른쪽에 지금 도는 도구와 걸린 시간 |
| 셋째 줄 | 실행된 LitFamily 스킬마다 칩 하나 |
| 아래쪽 테두리 | 상태 줄의 컨텍스트, 5시간과 1주 사용량, Git 브랜치 |

<details>
<summary>지도와 둘째 줄에 나오는 것</summary>

- **지도.** 요청은 인터뷰에서 계획, 작업, 리뷰를 거쳐 완료로 갑니다. 조사는 웨이브를 하나씩 넘기고, lit-loop의 기준 하나는 PIN에서 RED와 GREEN을 지나 RECORD까지
  갑니다. 어느 흐름에도 들어맞지 않는 요청에서는 예전처럼 PLAN, WORK, REVIEW 세 단계만 보입니다.
- **둘째 줄.** 작업 개수와 다음 작업, 통과한 리뷰 레인, 인터뷰 회차 같은 것이 나옵니다. 오른쪽에는 도구 이름만 표시하고, 도구에 넘긴 내용은 표시하지 않습니다.

</details>

아직 아무것도 돌지 않을 때는 카드가 쉬면서 시작하는 방법을 알려 줍니다.

<p align="center"><img src="./docs/assets/card/idle.webp" width="960" alt="비어 있는 Claude Code 프롬프트 위의 LIT 카드. 위쪽 테두리에 LIT · ready, 오른쪽에 idle이 있고, 첫 줄의 PLAN, WORK, REVIEW는 모두 빈 원입니다. 오른쪽 빈자리에는 반쯤 잠긴 해와 별, 잔잔한 바다가 흐리게 그려져 있고, skills 줄에는 no LitFamily skill yet · type lit &lt;task&gt; to start one이라고 적혀 있으며, 아래쪽 테두리에는 5h 17%, 1w 52%와 브랜치 main이 보입니다." /></p>

`lit`을 붙여 요청하면 카드가 작업 흐름의 이름을 띄우고, 지금 단계와 요청을 맡은 스킬의 칩을 밝힙니다. 계획이 저장되거나 작업 칸에 체크가 들어가거나 리뷰어가 결과를 내면 LitClaude의
훅이 지도를 알아서 넘기므로, Claude가 단계마다 따로 알리지 않아도 카드가 따라갑니다.

<p align="center"><img src="./docs/assets/card/working.webp" width="960" alt="start-work가 한창 진행 중인 LIT 카드. 위쪽 테두리에 LIT · start-work, 오른쪽에 WORK ●가 있습니다. 지도에서는 interview와 plan이 주황과 분홍 체크로 끝나 있고, work 1/2가 채워진 하늘색 알약이며, review와 done은 아직 흐립니다. 세부 줄에는 task 1/2와 절반 찬 둥근 분홍 막대, next ▸ implement shout가 있고 오른쪽에 thinking · 0:05가 보입니다. 별 사이로 파랑, 보라, 분홍 줄무늬 해가 물결 위에 떠 있고, 테두리는 분홍에서 보라를 지나 하늘색으로 번집니다. skills 줄에는 start-work가 있고, 아래쪽 테두리에는 ctx 9%, 5h 20%, 1w 53%, 브랜치 main이 보입니다." /></p>

Claude가 일하는 동안 카드는 계속 움직이므로, LitClaude가 아직 일하는 중인지 한눈에 알 수 있습니다. 여러 일이 함께 돌면 하나하나에 줄이 생기고, `lit continue`를
입력하면 끼어들기 전에 돌던 루프가 멈췄던 진행 수에서 다시 이어집니다.

<p align="center"><img src="./docs/assets/card/threads.webp" width="960" alt="스레드 줄이 붙은 LIT 카드. 위쪽 테두리에 LIT · lit-loop || > start-work, 오른쪽에 GREEN ||가 있습니다. 지도에서는 PIN과 RED가 체크로 끝나 있고 || GREEN 2/5가 일시정지 상태이며, 세부 줄에는 start-work · back: lit continue가 있고 오른쪽에 3 lanes와 GREEN · 2:00이 보입니다. 그 아래 lit-loop work running 15m 줄이 있고, 그 밑에 └─ ! start-work GREEN 2/5 blocked이 매달려 있습니다. 갈래 줄 ┬ 3 lanes in parallel에서 executor 3/6 running, librarian-researcher 1/4 running, lit-verifier 1/3 running이 뻗어 나오고 오른쪽에 +1 more가 있습니다. 줄무늬 해와 바다는 빈자리에 서 있습니다. skills 줄에는 start-work와 lit-loop이 있고, 아래쪽 테두리에는 ctx 23%, 5h 31%, 1w 58%, 브랜치 main이 보입니다." /></p>

<details>
<summary>카드가 움직이는 방식과 스레드 줄</summary>

- **노을.** 카드 너비가 90칸 이상이면 마지막 세 줄에 반쯤 잠긴 해가 뜹니다. 햇빛이 일렁이고, 물결이 해에서 바깥으로 퍼지고, 별이 반짝이며, 가끔 별똥별이 지나갑니다. 글자가 없는 자리에만
  그리고, 알림이나 긴 줄이 자리를 쓰면 비켜 줍니다. 여러 일이 돌아 줄이 늘면 해도 아래로 내려가고, 줄이 줄면 다시 올라옵니다.
- **움직임.** Tokyo Night 색(청록에서 빨강)으로 이어지는 LIT 알약이 천천히 밝아졌다 돌아오고, 지금 단계와 스킬 칩 위로 빛이 한 번씩 지나가고, 밝은 점 하나가 지도 위에서 다음 단계 쪽으로 흘러가고, 불꽃 하나가
  위쪽 테두리를 따라 갔다가 아래쪽 테두리로 돌아옵니다.
- **위 그림의 상황.** lit-loop가 반쯤 왔을 때 `/litclaude:start-work`를 입력하고, Claude가 서브에이전트 셋을 동시에 보내고, 뒤에서는 개발 서버가 계속 돈다고
  해 봅시다. 그러면 카드가 지도 아래에 그 하나하나에 줄을 내어 주고, 서로 어떻게 엮여 있는지에 맞춰 들여 씁니다.
- **일시정지한 작업.** 끼어들기 전에 돌던 루프는 단계와 진행 수를 그대로 지닌 채 일시정지로 남고, 그 자리를 이어받은 start-work는 그 아래에 매달립니다. start-work가 끝난
  뒤 `lit continue`로 루프를 다시 이어 갑니다.
- **동시에 도는 일.** 서브에이전트와 백그라운드 작업은 갈래 줄에서 뻗어 나오고, 저마다 자기 진행을 보여 주는 작은 게이지를 답니다(전체 개수를 아직 모르는 줄에는 짧은 펄스가 흐릅니다).
  줄이 넷을 넘으면 마지막 줄이 몇 개가 더 있는지 알려 줍니다.

</details>

턴이 끝나면 카드는 다시 idle로 돌아가고 움직임도 멈춥니다. 지도는 작업이 도달한 단계를 그대로 보여 주고, 칩은 회색이 되어 최근 스킬로 남기 때문에 마지막에 무엇이 돌았는지 계속 알 수
있습니다.

<p align="center"><img src="./docs/assets/card/after.webp" width="960" alt="리뷰가 끝난 뒤의 LIT 카드. 위쪽 테두리의 LIT · review-work는 흐린 색이고 오른쪽에는 idle이 있습니다. 지도의 interview부터 work, review, done까지 모든 단계에 체크가 붙어 있고, 오른쪽에는 해가 흐리게 쉬고 있으며, 세부 줄에는 complete가 있습니다. skills 줄에는 review-work가 회색 칩으로 남아 있고, 아래쪽 테두리에는 ctx 16%, 5h 21%, 1w 53%, 브랜치 main이 보입니다." /></p>

카드는 Claude Code 2.1.287 이상의 터미널과 Claude 데스크톱 앱의 Code 탭에서 나옵니다. 앱도 같은 설정 파일을 읽기 때문에 설치 프로그램이 둘 다 준비해 두니, 설치한 뒤
앱에서 새 세션을 열면 됩니다. 앱은 카드의 글자를 고정폭이 아닌 글꼴로 그리기 때문에, 같은 줄과 움직임을 담은 그림 한 장으로 보여 줍니다. 노을도 함께 나옵니다. 해와 물에 비친 빛, 바다와 별을 매끈한 그림으로 그립니다.

<p align="center"><picture><source media="(prefers-color-scheme: dark)" srcset="./docs/assets/look/look-dark.webp" /><img src="./docs/assets/look/look-light.webp" width="960" alt="Ignition 룩을 입은 Claude 데스크톱 앱이 한 번의 작업을 반복해서 보여 줍니다. 대화 기둥 양옆 여백에 신스웨이브 노을이 펼쳐져 있습니다. 보라에서 분홍으로 이어지는 별 하늘, 산등성이, 지평선까지 뻗은 네온 바닥입니다. 쉴 때는 STATE: STANDBY가 보이고, 색은 흐리고 해는 낮습니다. 작업이 시작되면 사선이 한 번 훑고 지나가며 켜집니다. 줄무늬 해가 기둥 뒤로 떠오르고, 위쪽 레일을 따라 분홍에서 주황으로 이어지는 도화선이 타고, 기둥을 감싼 네온 틀에 불이 들어오고, 주황 기호 파티클(| / * - + ·)이 여백을 타고 올라가며, 바닥이 흐르기 시작합니다. Claude가 답을 기다리는 동안 해가 조금 내려가고, 틀은 라임색에서 시작하며 STATE: ASKING이 뜹니다. 작업이 끝나면 모서리에서 라임색 기호가 터지고 체크 표시가 켜지며 STATE: DONE이 뜬 뒤, 다시 대기 상태로 꺼집니다. LIT 카드에도 작은 노을이 있고, 대화는 내내 흐린 유리 기둥 위에서 차분하게 읽힙니다." /></picture></p>

데스크톱 앱의 배경은 신스웨이브 노을입니다. 아무것도 돌지 않을 때 쉬고, Claude가 일할 때 해가 떠올라 타오르고,
내 답을 기다릴 때 신호를 보내고, 작업이 끝나면 터집니다. 대화는 앱의 흐린 유리 기둥 위에 있어서, 움직임은 양옆 여백에만 있고 글은 차분하게 읽힙니다.

기본으로 카드는 세션 내내 떠 있고, Claude가 일하는 동안 움직입니다. 데스크톱 앱과 모바일 앱에는 LIT 상태를 따라 움직이는 배경이 깔린 Ignition 룩이 입혀집니다. `/config`의 LitClaude 항목에 있는 네 가지 설정으로 이를 바꿀 수 있습니다.

| 설정 | 값 | 이럴 때 씁니다 |
| --- | --- | --- |
| `band` | `auto`는 작업이 도는 동안에만 카드를 보이고, `off`는 숨김 | 작업 사이에는 프롬프트를 깔끔하게 두고 싶을 때 |
| `motion` | `subtle`은 잔잔하게, `off`는 멈춤 | 화면 움직임을 줄이고 싶을 때 |
| `notify` | `finish`는 작업이 끝나거나, 3분 넘게 걸린 LIT 턴이 끝나거나, 작업이 내 답을 기다리면 터미널로 알림 | 긴 작업 중에 자리를 비울 때. 직접 켜기 전까지는 꺼져 있음 |
| `look` | `still`은 앱 룩을 움직임 없이 두고, `off`는 앱 본래의 모습으로 되돌림 | 앱을 차분하게 쓰고 싶거나 앱 본래 색이 좋을 때 |

데스크톱 앱에는 이 설정을 바꾸는 화면이 없으니 터미널에서 바꾸세요.

```bash
npx @litfamily/litclaude@latest config             # 지금 설정 보기
npx @litfamily/litclaude@latest config band auto   # motion subtle, glyphs basic, notify finish, look still도 같은 방식
```

[카드가 보여 주는 모든 것](./docs/hooks.md#the-lit-band-claude-code-mod)

## Claude 앱, Cowork, Duet에서

전체 플러그인은 Claude 데스크톱 앱의 Code 탭에서도 같은 설정으로 돌아갑니다(설정을 터미널에서 바꾸는 방법은 위의 카드 절에 있습니다). Claude 앱의 채팅, Cowork, Duet은 사정이 다릅니다.
이곳들은 훅도, 상태 줄도, 명령줄도 불러오지 않으므로 카드, 실행 가드, 복원 지점, 이 문서의 모든 명령이 없습니다. 그곳을 위해 따로 만든 더 작은 판이 LitClaude App입니다.
lit-plan, lit-crucible, review-work, litresearch, debugging, lit-humanizer처럼 채팅에서 돌아가는 스킬만 담았고, 메시지 어디에든 `lit`이 있으면 답을 LIT 배너로 시작합니다.
오래 혼자 도는 작업(start-work, litgoal, lit-team)은 Claude Code에 남아 있습니다. 이 판은 따로 만들어지며, 이 패키지는 설치하지 않습니다.

## 친구 초대

LitFamily는 입소문으로 퍼지고, 초대는 누가 LitClaude를 알려 줬는지 남기는 방법입니다. 알려 준 사람의 GitHub 아이디를 프롬프트에 한 번, 그것만 입력하세요.

```text
lit invite @octocat
```

LitClaude는 Claude 턴을 시작하지 않고 바로 답하고, 이름을 내 컴퓨터의 `~/.litclaude/invite.json`에 저장하며 어디로도 아무것도 보내지 않습니다. 그때부터 쉬고
있는 카드가 클럽 룩으로 바뀝니다. 친구에게 공을 돌리고 싶다면
[LitFamily Discussions](https://github.com/wjgoarxiv/litfamily/discussions)에 "invited by @octocat"이라고 남겨 주세요.
LitFamily 페이지의 명예의 전당은 그 글을 보고 손으로 정리합니다.

<details>
<summary>클럽 룩과 다른 초대 명령</summary>

- **클럽 룩.** 테두리 전체가 금색에서 장밋빛을 지나 보라색으로 이어지고, 윗변을 따라 금빛이 천천히 지나갑니다. 오른쪽에는 금색 필에 담긴 `CLUB ✦`가, 아래쪽에는
  `invited by @octocat` 칩이 작게 붙습니다.
- **처음 초대가 그대로 남습니다.** 나중에 다른 아이디를 넣으면 기록하지 않고 그렇다고 알려 줍니다.
- **내 친구 초대하기.** `lit invite`만 입력하면 내 친구에게 보낼 문장이 나옵니다.
- **터미널에서.** `npx @litfamily/litclaude@latest invite @octocat`이 같은 일을 하고, `config club off`로 원래 카드로 돌아갈 수
  있습니다.

</details>

## 알아서 쓰는 스킬과 helper

`lit`을 입력하면 LitClaude가 묻지 않아도 두 가지를 해 줍니다. 작업에 맞는 스킬을 고르고, helper를 부를지 정합니다.

**스킬.** 훅이 맞는 스킬을 고르고 각 스킬의 핵심 단계를 Claude가 읽는 계획에 넣어 줍니다. 그래서 Claude가 스킬을 먼저 불러오지 않아도 무엇을 해야 하는지
압니다. 이렇게 단계를 함께 싣는 스킬은 일곱 개입니다. debugging, refactor, review-work, litresearch, structural-search, lit-humanizer, lit-crucible입니다. Claude는
첫 파일 수정 전에 `Skills: debugging use`처럼 한 줄을 쓰거나, 이유를 붙여 `skip`이라고 씁니다. 한 계획에는 스킬이 여덟 개까지 들어갑니다. Claude가
그 줄을 빼먹으면 첫 수정은 알림을 한 번 받고 지나갑니다. 단계가 더 필요하면 전체 스킬은 Skill 호출 한 번 거리에 있습니다. 스킬을 직접 고르려면 `lit` 뒤에
이름을 적으세요. `lit +debug 로그인 충돌 고쳐줘`, `lit +refactor +viz`처럼 쓰고, 최대 세 개입니다. `litclaude-ai why "<프롬프트>"`는 그 프롬프트가 어떤
워크플로와 스킬 계획을 받는지 보여 줍니다.

**helper.** 훅이 프롬프트를 읽고 줄을 많아야 한 줄 붙입니다. 다섯 칸짜리 사다리의 한 칸입니다.

| 칸 | 언제 | Claude가 하는 일 |
| --- | --- | --- |
| single | 작은 수정, 서로 얽힌 수정 | 혼자 한 번에 끝냅니다 |
| explore | 변경 요청 없이 저장소 전체를 읽는 일 | 읽기만 하는 탐색 helper 하나가 읽고 파일과 줄을 보고합니다 |
| parallel | 이름을 댄 여러 패키지나 서비스에 걸친 일 | 공통 기반을 먼저 하고, 그다음 단위마다 helper를 하나씩 둡니다 |
| fan-out | 비슷한 항목이 수십 개 | 크기와 비용을 알려 주고 한 번 묻고, 내가 `yes`라고 해야 시작합니다 |
| review | 위험한 변경(마이그레이션, 보안, 로그인·토큰 코드, 릴리스) | 끝났다고 하기 전에 새 검토 helper가 봅니다. 검토는 약 5분으로 제한됩니다 |

글이나 스타일을 바꾸는 일에 "릴리스 노트"나 "로그인 버튼" 같은 말이 들어 있어도 위험으로 치지 않습니다. `lit` 없는 프롬프트에는 이런 것이 전혀 붙지 않습니다.

## 자동 핸드오프

세션이 길어지면 Claude의 컨텍스트 창이 차고, Claude Code가 대화를 압축할 때 작업의 세부 내용이 요약에서 빠질 수 있습니다. 자동 핸드오프를 켜 두면 아직 여유가 있을 때
Claude가 핸드오프 파일을 쓰고, 압축이 끝난 뒤 LitClaude가 그 파일을 다시 읽어 줍니다. 그래서 세션의 나머지는 내가 남긴 기록에서 이어집니다.

압축 직전의 짧은 저장은 따로 켤 필요 없이 늘 동작합니다. `/compact`를 직접 입력했든 Claude Code가 스스로 압축하든, LitClaude가 압축 전에 `.litclaude/auto-handoff/precompact-<session>.md`를 직접 씁니다. 지금 계획, 진행 중인 행, `git status`가 들어가고, 압축이 끝나면 세션이 이 파일을 한 번 다시 읽습니다. 이 저장은 `LITCLAUDE_PRECOMPACT_HANDOFF=0`으로 끄고, 켜져 있는지는 `litclaude doctor`로 확인합니다.

Claude가 자기 말로 정리해서 쓰는 더 자세한 핸드오프는 직접 켜고 비율을 정하기 전까지 꺼져 있습니다. 프롬프트 전체로 `lit-handoff auto on 65`처럼 1부터 99 사이의 정수를 붙여 입력하면 LitClaude가 한 줄로 답하고 다른
작업은 시작하지 않습니다. 나중에 `status`로 지금 설정을 확인하고, `off`로 끄면 정해 둔 비율은 다음을 위해 남습니다.

<p align="center"><picture><source media="(prefers-color-scheme: dark)" srcset="./docs/assets/handoff/settings-dark.webp" /><img src="./docs/assets/handoff/settings-light.webp" width="686" alt="제목이 claude인 터미널 창. 프롬프트 lit-handoff auto on 65에 훅 줄 UserPromptSubmit says: Automatic handoff is on at 65%.가 붙고 Claude가 Automatic handoff is on at 65%.라고 답합니다. 이어서 lit-handoff auto status에는 다시 Automatic handoff is on at 65%.가, lit-handoff auto off에는 Automatic handoff is off.가 돌아옵니다." /></picture></p>

설정은 Claude Code를 시작한 프로젝트 폴더마다 따로 저장됩니다. 비율은 Claude Code가 스스로 압축하는 지점보다 낮게 고르세요. 압축이 먼저 일어나면 되살릴 핸드오프가 없고, 켜져
있는 동안 상태 줄에 `handoff@65%`가 보입니다.

턴이 끝날 때 컨텍스트가 정한 비율에 닿아 있으면, Stop 훅이 Claude에게 멈추기 전에 핸드오프를 쓰라고 합니다. Claude Code는 플러그인이 압축을 시작할 방법을 주지 않기 때문에,
Claude가 한 줄로 알려 주면 `/compact`는 직접 실행합니다. 압축이 끝나면 LitClaude가 방금 쓴 핸드오프를 대화에 다시 읽어 넣습니다.

<p align="center"><picture><source media="(prefers-color-scheme: dark)" srcset="./docs/assets/handoff/compact-dark.webp" /><img src="./docs/assets/handoff/compact-light.webp" width="686" alt="제목이 claude인 터미널 창. Claude가 Handoff saved. Run /compact now.로 턴을 마치고, 사용자가 /compact를 입력하면 Claude Code가 Compacted (ctrl+o to see full summary)와 Read .handoff/HANDOFF.md (44 lines)를 보여 줍니다. 아래 상태 줄에는 ctx 0%/1m │ handoff@65%가 나옵니다." /></picture></p>

Claude Code를 시작하기 전에 셸에서 켤 수도 있습니다. 두 환경 변수가 저장된 설정보다 우선하고, doctor가 지금 적용 중인 설정을 알려 줍니다.

<p align="center"><picture><source media="(prefers-color-scheme: dark)" srcset="./docs/assets/handoff/env-dark.webp" /><img src="./docs/assets/handoff/env-light.webp" width="686" alt="제목이 zsh인 터미널 창. export LITCLAUDE_AUTO_HANDOFF=1, export LITCLAUDE_AUTO_HANDOFF_PERCENT=65, npx @litfamily/litclaude@latest doctor를 차례로 입력하고, doctor 출력 가운데 Auto-handoff: on at 65%가, 마지막 줄에 DOCTOR_PASS가 보입니다." /></picture></p>

[자동 핸드오프가 단계별로 어떻게 돌아가는지](./docs/guide_ko-KR.md#자동-핸드오프)

## 혼자 끝까지 가는 긴 작업

`yes`로 승인한 계획은 모든 행에 체크가 되고 계획의 `## Done when` 확인이 통과할 때까지 한 행씩 진행한 뒤, 스스로 작업을 닫습니다.
`complete`를 입력할 필요가 없고, 막힌 단계에서 빠져나오려고 `lit cancel`을 치라는 말도 나오지 않습니다. LitClaude는 이런 실행을 두 가지 방식으로 지킬 수 있고,
첫 번째가 기본입니다.

### 묻지 않는 실행

내가 직접 시작한 실행, 곧 계획에 `yes`라고 답했거나 `/litclaude:start-work`를 입력한 실행은 처음부터 끝까지 나에게 아무것도 묻지 않습니다. 자리를 비워도 됩니다.

- **먼저 복원 지점.** 첫 단계 전에 LitClaude가 프로젝트 파일의 사본을 비공개 저장소 `.litclaude/snapshots.git`에 저장합니다. 내 git과 그 인덱스, 훅은 건드리지 않습니다.
  사본에서는 `.git`, 상태 폴더, `node_modules`, `.env*`, `*.pem`, `*.key`, `id_*` 파일, 5MB를 넘는 파일이 빠집니다. 프로젝트가 500MB를 넘거나 파일이 5만 개를 넘으면, 또는 git이 없거나
  사본을 만드는 데 20초가 넘게 걸리면 사본이 만들어지지 않습니다. 그러면 실행은 아래의 묻는 실행으로 돌아가고 이유를 한 번 알려 줍니다. 사본은 최근 다섯 번의 실행 분만 남습니다.
- **로컬 단계는 전부 실행합니다.** Claude가 파일을 고치고, 내 테스트와 스크립트를 돌리고, 평범한 `git add`와 `git status`도 기다림 없이 씁니다. 커밋에는 계획의 `Run charter:` 줄이
  필요합니다. 줄에 대한 설명은 아래 [묻는 실행](#묻는-실행)에 있고, 그 줄이 없으면 커밋은 거절됩니다.
- **짧은 목록은 거절합니다.** 거절한 단계는 건너뛰고, 나중에 승인받으려고 보관하지 않으며, 끝 보고서에 올라갑니다. Claude는 다음 행으로 넘어갑니다.
- **끝에 보고서 하나.** 끝낸 행, 이유와 함께 막힌 행, 건너뛴 단계(내가 직접 실행해 볼 수 있는 명령으로), 그리고 복원 줄이 들어 있습니다.

실행 가드가 거절하는 것을 쉬운 말로 적으면 이렇습니다.

| 거절하는 것 | 예 |
| --- | --- |
| 보내거나 배포하는 모든 일 | `git push`, 태그, `npm publish`, 버전 올리기, `gh release create`, 컨테이너나 패키지 push, `curl -d @file`, 다른 호스트로 하는 `scp`나 `rsync` |
| 비밀 정보와 자격 증명 출력 | `.env`, 키, `~/.ssh`, 설정 파일 읽기. `env`, `printenv`, `gh auth token`, `git credential`, 키체인 읽기, 코드로 `os.environ` 통째로 찍기 |
| 프로젝트 밖의 삭제와 쓰기 | 프로젝트 밖 폴더에 하는 `rm -rf`, `.git`이나 상태 폴더에 쓰기(실행 전용 임시 폴더와 호스트의 세션 폴더는 허용) |
| 되돌릴 수 없는 이력 | `git reset`, `git clean`, `git config`, 강제 브랜치 삭제, `git stash drop`, `git checkout .`, 그리고 계획의 `Run charter:` 줄이 말하지 않은 커밋을 만드는 merge, rebase, revert, cherry-pick, pull |
| 셸로 넘기는 다운로드와 `sudo` | `curl ... \| sh` |
| 가드가 속을 볼 수 없는 코드 | 프로그램을 띄우는 인라인 코드(`python -c`, `node -e`), 이번 실행이 쓴 스크립트 중 프로그램을 띄우는 것, 변수로 만든 프로그램이나 git·npm 명령어, 숨은 셸 본문(`bash -c`, `eval`, 셸로 넘기는 here-doc), 배포나 출력 명령을 감춘 `npx`·`bunx` 같은 런처, git이나 npm이 제멋대로 프로그램을 실행하게 만드는 변수(`GIT_SSH_COMMAND`, npm의 `script-shell`), push를 품은 `git -c`나 별칭, 명령줄의 프리로드나 훅(`node -r`, `--import`, `bun --preload`, `LD_PRELOAD`) |

끝까지 읽을 수 없는 단계, 이를테면 변수나 글롭으로 이름을 댄 스크립트는 실행하지 않고 따로 두며, 그 명령은 `.litclaude/boulder.json`에 남습니다. 검사는 일부러 조심스럽게 하므로, 이런 모양이 들어 있는
무해한 줄, 예를 들어 `ssh host ls && echo "npm publish"`도 거절됩니다.

**알려진 한계.** 실행 가드는 샌드박스가 아닙니다. 내 테스트를 돌리면 이번 실행이 쓴 코드가 돌아갑니다. 이번 실행이 쓴 스크립트는 그 스크립트의 글만 보고 판단하고 스크립트 사슬은 따라가지 않으므로,
자기 글 안에서 비밀 정보를 읽는 스크립트는 그래도 실행됩니다. 도구가 스스로 불러오는 파일(`pytest.ini`, `conftest.py`, 워크스페이스 패키지의 스크립트, `node_modules`)과 이번 실행이 컴파일한 프로그램도
읽지 않습니다. 복원 지점은 내 파일을 지켜 줍니다. 이미 컴퓨터 밖으로 나간 일은 되돌릴 수 없고, 그래서 위의 보내는 일을 거절합니다.

**프로젝트를 되돌리려면:**

```bash
npx @litfamily/litclaude@latest start-work restore <work-id>          # 저장해 둔 파일을 다시 쓰고, 더 새로운 파일은 그대로 둡니다
npx @litfamily/litclaude@latest start-work restore <work-id> --exact  # 실행이 만든 파일도 함께 지웁니다
```

작업 id는 끝 보고서에 나옵니다. 모르는 id이거나 사본을 만들지 못한 실행이면 평범한 오류 메시지로 답합니다.

**바꾸려면.** 설정 이름은 `autonomy`이고 값은 `zero-touch`(기본)와 `ask` 두 가지입니다. 실행이 시작될 때 읽습니다. 저장해 둔 선택이 없으면, 에이전트가 스스로 시작한 계획은 묻는 쪽으로 갑니다.

```bash
npx @litfamily/litclaude@latest config autonomy ask         # 아래의 묻는 실행
npx @litfamily/litclaude@latest config autonomy zero-touch  # 묻지 않는 실행으로 되돌리기
npx @litfamily/litclaude@latest config                      # 다른 설정과 함께 지금 값을 보여 줍니다
```

### 묻는 실행

`autonomy ask`일 때, 또는 복원 지점을 만들지 못했을 때 Claude는 확인할 수 없는 일 앞에서 멈춥니다. 세워 둔 로컬 단계와 검색 명령은 끝난 작업을 붙잡지 않습니다.
실행하지 않은 단계가 세 개 이하면 마지막 줄에 이름을 적고, 그보다 많으면 개수와 함께 `.litclaude/start-work/ledger.jsonl`을 가리킵니다. 단계 전체는 그 파일에 그대로 남습니다.
push, publish, tag, 버전 올림, 배포, 네트워크 호출, 프로젝트 밖 삭제처럼 이 컴퓨터 밖으로 나갈 수 있는 단계는 나를 기다립니다. 내가 자리에 없는 동안 작업이 멈추지 않도록 세 가지가 돕습니다.

계획이 커밋을 허락할 수 있습니다. 계획에 아래와 같은 줄이 있으면 승인 질문이 그 줄을 맨 먼저 보여 주고, 내가 `yes`라고 답하면 그
저장소의 그 브랜치에서 이름을 적은 파일의 `git add`와 `git commit -m`으로 로컬 커밋을 할 수 있습니다. amend, 다른 브랜치, push,
tag, publish, 버전 올리기는 여기에 들어가지 않습니다.

```text
Run charter: commit on feat/csv-export in /path/to/your/repo
```

내 승인이 필요한 단계는 세워 두고, 작업은 계속됩니다. LitClaude는 그 명령과 실행할 폴더를 그대로 적어 두고, Claude에게 다음 행으로
넘어가라고 알린 뒤 그 단계를 나중을 위해 보관합니다. 비밀 정보와 실제 홈 폴더를 건드리는 호출은 보관하지 않고 그대로 거절합니다.
Claude가 끝낼 수 없는 행에는 계획에 `IMPOSSIBLE: <이유>` 표시가 붙고, 작업은 그 행을 지나갑니다.

행이 다 끝나거나 더 움직일 것이 없으면, 작업은 받은편지함 하나로 정리됩니다. 아직 기다리는 행, `IMPOSSIBLE` 행, 그리고 답으로
실행할 수 있는 세워 둔 단계가 들어 있습니다. 단계는 목록마다 여덟 개까지 번호를 붙여 보여 주고, 폴더는 프로젝트 루트와 다를 때만
적습니다. 가드가 읽지 못한 명령은 개수만 한 줄로 나옵니다. 답은 한 번의 입력으로 합니다.

| 입력 | 하는 일 |
| --- | --- |
| `lit approve` | 보여 준 목록의 [B] 단계(프로젝트 안, `.git` 밖에서 하는 `cd`, `mkdir`, `touch`, `git add`, 그리고 새 경로로 하는 `cp`, `mv`)를 순서대로, 각자의 폴더에서 실행합니다. 한 단계가 실패하면 같은 요청에서 나온 다음 단계만 멈추고, 나머지는 계속 실행합니다. 30분이 지난 목록은 실행하지 않고 다시 보여 주며, 12시간 동안 다시 시도되지 않은 단계는 목록에서 사라집니다 |
| `lit approve x` | 다른 글자 없이 이것만 입력하면 목록의 [X] 단계를 실행합니다. push, publish, tag, 버전 올리기, 그리고 이 컴퓨터 안에서 되돌릴 수 있다고 확인되지 않은 모든 명령입니다 |
| `lit deny` | 세워 둔 단계를 버리고, 그 명령은 계속 거절합니다 |
| `lit clear` | 아무것도 거절하지 않고 목록만 비웁니다. 같은 단계는 나중에 다시 세워질 수 있습니다 (`lit 비우기`도 됩니다) |
| `lit skip-row` 또는 `lit skip-row 3` | 기다리는 행 모두, 또는 3번 행을 건너뛰고 그 행의 세워 둔 단계를 버립니다 |
| `lit pause`, 그다음 `lit resume` | 작업을 그 자리에 멈춰 두었다가 다시 이어 갑니다 (`lit 멈춤`, `lit 재개`도 됩니다) |

`lit pause`, `lit resume`, `lit cancel`은 두 실행 모두에서 됩니다. 다른 글자 없이 `pause`, `stop here`, `잠깐`, `멈춰`만 입력해도 멈춥니다. 나머지 답은 묻는 실행에 속합니다.

Claude Code 자체의 `/goal`은 승인 질문에 `yes goal`이라고 답하거나 계획에 `goal: native` 줄이 있을 때만 씁니다. 그때도 목표는 스스로 끝납니다. 조건이 언제나
"or the latest reply starts with WAITING-ON-USER:, or after 30 turns"로 끝나기 때문입니다.

[실행 가드가 단계별로 어떻게 돌아가는지](./docs/hooks.md#long-runs-that-finish-themselves)

## 자리를 비울 때

묻지 않는 실행은 답이 필요 없고 보고서로 끝납니다. 실행이 물을 때는 긴 작업이 나를 기다린다는 것을 알려 주는 기능이 두 가지 있습니다.

- **단계가 멈추면 알림.** 단계가 처음 세워질 때 기다리는 명령을 알려 주는 터미널 알림이 한 번 옵니다. 기본으로 켜져 있고, `/plugin` → LitClaude → configure에서 `park_ping`을 `off`(또는 `osc777`)로 바꿀 수 있습니다. 돌아와서 `lit approve`, `lit deny`, `lit skip-row` 중 하나로 답하세요. 승인은 언제나 내가 직접 합니다. tmux 안에서는 `set -g allow-passthrough on`을 추가하세요.
- **나중에 다시 확인.** CI처럼 저절로 바뀔 일을 기다리며 루프가 끝나면, Claude가 몇 분 뒤에 다시 확인해 줄지 물을 수 있습니다. 내가 좋다고 답할 때만 타이머가 생깁니다. 그 턴은 보고만 하고, 바뀐 것이 없으면 턴 자체가 돌지 않습니다. 타이머는 지금 Claude Code 세션에 속해서 세션을 닫으면 함께 사라집니다.

[알림이 동작하는 방식](./docs/hooks.md#ping-when-a-step-parks)

## 무엇을 할 수 있나요

LitClaude에는 직접 시작하는 핵심 스킬 30개와 알아서 도는 스킬 3개, 슬래시 명령 21개, 에이전트 11개, 그리고 확장 스킬로 안내하는 스킬 10개가 들어 있습니다. 평소에는 그중 몇 개만, 할 일마다 하나씩 쓰게 됩니다.

| 할 일 | 입력 | 얻는 것 |
| --- | --- | --- |
| 작업 루프 | `src/dates.js의 날짜 파싱 버그를 고치고, 고치기 전에는 실패하는 테스트도 추가해줘 lit` | 실패하는 테스트, 가장 작은 수정, 기록 |
| 계획 먼저, 그다음 구현 | `lit plan 보고서 페이지에 CSV 내보내기를 테스트와 함께 추가해줘`<br />`/litclaude:start-work <작성된 계획 파일>` | 승인한 계획을 작업 하나씩 실행 |
| 병합 전에 한 번 더 보기 | `lit review 이 브랜치의 변경 사항` | 다섯 갈래 검토, 찾은 문제부터 보고 |
| 출처가 남는 조사 | `lit research 작은 웹 앱에서 SQLite 쓰기 속도에 가장 큰 영향을 주는 설정은?` | 사실과 불확실한 부분을 나눈 답 |
| 발표자료, 보고서, 한국어 문장 다듬기 | `팀 워크숍 발표자료 만들어줘 lit`<br />`새 온보딩 흐름에 대한 두 쪽짜리 프로젝트 제안서 써줘 lit`<br />`lit-humanizer docs/intro.md` | 편집 가능한 `.pptx`나 `.docx`, 다듬은 문장 |
| P&ID, 실험 장치도, 컷어웨이 | `lit 고압 하이드레이트 반응기 루프 P&ID 그려줘`<br />`lit draw a two-panel journal figure of the experimental setup` | 검사를 거친 SVG, PDF, 600 dpi PNG |
| 읽고 탐난 기법을 내 스킬로 | `lit hijack https://x.com/… 그리고 docs/paper.pdf를 내 lit-pptx 스킬에 가져와줘` | 출처 기록과 비교 실행이 붙은 이식 |
| 아이디어를 한꺼번에 많이 | `lit ultra-brainstorm 커피 기록 CLI 이름 지어줘` | 아이디어 에이전트 30~300개가 낸 것 중 점수 매긴 상위 10개 |
| 큰 일을 팀에 맡기기 | `lit team 문서를 새 구조로 옮겨줘` | 이 세션이 팀을 굴리고 결과를 알려 줌 |
| 다음 세션으로 이어가기 | `handoff` | 이어가기 파일 |
| 어디까지 했더라? | `lit adhd`, 그다음 `go` | 지금 할 한 가지를 담은 여섯 줄 카드, 그리고 그 일 |

<details>
<summary>할 일마다 어떻게 돌아가는지</summary>

- **작업 루프.** 어떤 요청에든 `lit`을 붙이세요. Claude가 목표를 고정하고, 실패하는 테스트를 먼저 쓰고, 그 테스트를 통과하는 가장 작은 변경을 한 뒤 실제 결과를 확인하고
  프로젝트에 기록을 남깁니다.
- **계획 먼저, 그다음 구현.** 큰 변경이라면 `lit plan`이 번호 붙은 작업과 작업마다 예/아니오로 답할 수 있는 확인 항목을 담은 계획을 쓰고, 아직 아무것도 고치지 않습니다. 계획을
  읽어 보고 괜찮으면 계획 끝의 질문에 `yes`라고 답하세요. 이 한 단어로 작업이 시작됩니다. Claude Code 자체의 목표는 `yes goal`이라고 답하거나 계획에
  `goal: native` 줄이 있을 때만 걸립니다. 계획 파일과 함께 `/litclaude:start-work`를 입력해도 됩니다. 이 명령을 입력하는 것 자체가 승인이라 목표 줄을 먼저 붙여 넣을 필요가 없습니다. 실행은 나에게 아무것도 묻지 않고
  작업을 하나씩 진행하며 확인 항목을 통과한 작업에만 체크 표시를 하고, 끝에 보고서 하나를 남깁니다([혼자 끝까지 가는 긴 작업](#혼자-끝까지-가는-긴-작업)). 열린 계획이 하나뿐이면 명령만 입력해도 됩니다.
- **병합 전에 한 번 더 보기.** `lit review`는 있는 것에 맞춰 모드를 고릅니다. 아직 시작하지 않은 계획은 계획 검토, 끝난 변경은 작업 검토이고, 작업 검토는 같은 변경과 그
  근거를 서로 독립된 다섯 갈래의 검토로 읽어 찾은 문제를 먼저 보고하며 고치는 일은 따로 합니다. `lit review plan`이나 `lit review work`로 모드를 직접 고를 수
  있고, `review-plan plans/<slug>.md`는 `yes`라고 답하기 전에 계획을 먼저 검토합니다. 계획 검토는 줄마다 누가 맡는지도 봅니다. 갈래가 둘 이상인
  계획에는 의존성 표와 오케스트레이션 절이 있어야 하고, 없으면 계획 검사기가 통과시키지 않습니다.
- **출처가 남는 조사.** `lit research`는 질문을 나누어 여러 검색을 동시에 공개 자료에 보내고, 답에서 사실과 불확실한 부분을 구분합니다. 로그인이나 유료 벽을 만나면 멈춥니다.
- **발표자료, 보고서, 한국어 문장 다듬기.** 발표자료나 보고서를 부탁하면서 끝에 `lit`을 붙이면, 네이티브 차트가 들어간 편집 가능한 `.pptx`나 서식을 갖춘 `.docx`가
  나옵니다. 글꼴은 Pretendard이고, 렌더링한 페이지를 한 장씩 확인한 뒤 넘겨 줍니다. `lit-humanizer`는 딱딱한 한국어나 영어 문장을 사실은 그대로 두고 다시 씁니다.
- **P&ID, 실험 장치도, 컷어웨이.** `lit-schematic`은 실제 장비를 그립니다. ISA-5.1 태그와 배관 경로, 범례, 표제란을 갖춘 P&ID, 논문에 넣을 두 패널짜리 실험
  장치 그림, 용기 내부를 보여 주는 아이소메트릭 컷어웨이를 만들 수 있고, 그림마다 겹침, 심볼을 지나는 선, 작은 글자를 QA 게이트로 검사한 뒤 SVG와 PDF, 600 dpi PNG로
  내보내고 Claude가 이미지를 직접 열어 확인하고 나서 보고합니다. 이 스킬은 이제 wjgoarxiv-skills의 `figures` 플러그인에 들어 있고, LitClaude의
  `lit-schematic` 안내 스킬이 설치할지 y/N으로 한 번 묻습니다.
- **읽고 탐난 기법을 내 스킬로.** 스레드나 글, 저장소를 보다가 내 스킬에는 없는 요령을 발견했을 때, 남의 문장을 베끼지 않고 그 노하우만 가져오고 싶다면 `lit hijack`을 쓰세요.
  자료와 대상을 주면 자료마다 어디서 왔는지 기록하고, 라이선스를 확인해 쓸 수 없는 것은 빼고, 내 스킬에 무엇이 모자라는지 파일과 줄 번호를 근거로 찾습니다. 그다음 자기 말로 사양을 쓰고,
  `lit plan`과 start-work로 구현한 뒤, 같은 프롬프트를 이전 버전과 새 버전에 돌려 변화를 증명하고, 무엇을 가져왔고 무엇을 왜 두고 왔는지 보고서에 남깁니다.
- **다음 세션으로 이어가기.** `handoff`는 목표, 확인한 것, 남은 일을 담은 이어가기 파일을 씁니다. 자동 핸드오프를 켜면 긴 세션을 Claude Code가 압축하기 전에 이 파일을
  대신 써 둡니다. `lit-handoff auto on 60`처럼 직접 비율을 정하기 전까지는 꺼져 있습니다.
- **아이디어를 한꺼번에 많이.** `lit ultra-brainstorm <주제>`는 먼저 한 가지만 묻습니다. 아이디어 에이전트를 몇 개(30, 100, 300) 돌릴지, 크기마다 토큰이
  얼마나 드는지 함께 보여 줍니다. 그다음 Claude Code의 Workflow가 주제를 그만큼의 작은 에이전트에게 보내고, 돌아온 아이디어를 묶은 뒤 심사 에이전트가 상위 10개에
  점수를 매깁니다. 하나를 고르거나 둘을 합치거나 더 넓게 한 번 더 돌릴 수 있고, 메모는 프로젝트에 저장됩니다.
- **큰 일을 팀에 맡기기.** `lit team <목표>`를 입력하면 이 세션이 오케스트레이터가 됩니다. 목표를 조각으로 나누고, 서브에이전트·Workflow·herdr 창·worktree 중
  알맞은 방법을 고르고, 팀원마다 짧은 지시서를 써서 띄운 뒤 지켜봅니다. 다 끝나면 결과를 합쳐 다시 확인하고 알려 줍니다. 팀원은 커밋하지 않고, 저마다 따로 쓰는
  임시 폴더에서 일합니다.
- **어디까지 했더라?** 창 여러 개와 워크트리, 끼어든 일들로 하루를 보내고 나면 `lit adhd`(별칭 `lit rewind`)를 입력하세요. 이 저장소의 최근 Claude Code 세션을
  모두 읽고 여섯 줄짜리 카드로 답합니다(`--en`이면 영어). 마지막으로 본 뒤 바뀐 것, 지금 할 한 가지와 입력할 말, 얼마나 읽었는지가 들어 있습니다. `lit adhd 자세히`는
  진행 게이지가 있는 전체 보드를 열고, `lit adhd recap`은 예전 lit-recap이 하던 세션 요약을 보여 줍니다. 읽기만 하고 아무것도 바꾸지 않으며, 제안한 일이 마음에 들면 같은 세션에서 2시간 안에 `go`라고 입력하세요(`ㄱㄱ`나 `진행`도 됩니다). Claude가 그 일을 이어서 합니다.

</details>

[전체 입력 경로](./docs/guide_ko-KR.md#무엇을-입력하나요)와 [그림으로 보는 전체 스킬](./docs/skills_ko-KR.md)

## 작동 방식

LitClaude가 도는 턴마다 세 가지가 만납니다. 내가 입력한 글, Claude가 그 글을 읽기 전에 Claude Code가 돌리는 훅, 그리고 Claude가 따르는 스킬입니다. 그림은 들어오는
길과 프로젝트에 남는 것, Claude가 일하는 동안 함께 도는 훅을 차례로 따라갑니다.

<p align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="./docs/assets/readme/diagrams/lit-route.ko.dark.png" />
    <img src="./docs/assets/readme/diagrams/lit-route.ko.light.png" width="900" alt="lit를 입력하면 일어나는 일. 네 칸으로 되어 있다. 직접 입력: lit 프롬프트(lit fix the date bug), 슬래시 명령(/litclaude:start-work), 일을 멈출 때 치는 handoff. Claude Code 훅: UserPromptSubmit이 프롬프트를 읽고 워크플로를 골라 lit-loop로, lit plan이면 lit-plan으로 안내한다. Claude가 따르는 스킬: lit-loop(PIN, RED, GREEN, VERIFY, REVIEW, RECORD), lit-plan, 슬래시 명령이 바로 닿고 승인한 계획을 실행하는 start-work, 끝난 변경을 다섯 갈래(범위, 테스트, 패키지, 보안, 실제 화면)로 검토하는 review-work, 같은 훅이 연결하는 lit-handoff. 프로젝트에 남는 것: lit-loop가 목표, 과제, 증거를 기록하는 .litclaude/(안에 자기 .gitignore가 있음), lit-plan이 쓰는 plans/&lt;slug&gt;.md, lit-handoff가 쓰고 다음 세션이 읽는 핸드오프 파일. 메모 두 장은 훅은 제안만 한다는 것과 세션 사이에는 아무것도 돌지 않는다는 것을 말한다. 아래 띠에 다른 훅 SessionStart, PreToolUse, PostToolUse, Stop, SubagentStart와 SubagentStop, SessionEnd가 있다." />
  </picture>
</p>

<details>
<summary>그림을 칸별로 읽기</summary>

- **들어오는 길.** `lit`이 들어간 프롬프트는 UserPromptSubmit 훅을 지나는데, 훅이 프롬프트를 읽고 어떤 워크플로가 맞는지 Claude에게 알려 줍니다. 변경 하나라면
  lit-loop, 계획을 부탁했다면 lit-plan입니다. 슬래시 명령은 해당 스킬을 바로 열고, 일을 멈출 때 `handoff`라고 치면 같은 훅을 거쳐 lit-handoff로 갑니다.
- **프로젝트에 남는 것.** lit-loop는 목표와 과제, 증거를 `.litclaude/`에 적습니다. 이 폴더 안에는 자기 `.gitignore`가 있어서 Git에는 잡히지 않습니다.
  lit-plan은 내가 승인할 계획을 `plans/<slug>.md`에 쓰고, 세션과 세션 사이에는 아무것도 돌지 않기 때문에 핸드오프 파일이 다음 세션이 시작하는 자리가 됩니다.
- **아래 띠.** Claude가 일하는 동안 함께 도는 훅을 모았습니다. 세션을 시작할 때 프로젝트 규칙을 불러오고, 도구를 쓰기 전에 권한 범위를 확인하고, 편집이 끝나면 무엇을 확인할지 알려
  줍니다. Stop 훅은 계획과 목표가 정말 끝났는지 묻습니다.

</details>

설치 프로그램은 플러그인을 Claude Code의 플러그인 폴더에 복사하고 등록하며, 어디에 무엇을 쓰는지는 [설치가 쓰는 곳](#설치가-쓰는-곳)에 모두 적었습니다. `.litclaude/` 안의
`.gitignore`에는 `*` 한 줄만 들어 있어서, 사용자의 ignore 파일을 바꾸지 않고도 Git이 이 폴더를 건너뜁니다. [hook 자세히 보기](./docs/hooks.md)와
[네트워크로 오가는 것](./docs/privacy.md)

### 같은 흐름을 공정도로

공정도가 더 익숙하다면, 같은 흐름을 작은 플랜트로 그려 봤습니다. 도면 아래 스트림 표에는 번호 붙은 줄마다 무엇을 나르고 어디에 남는지 적어 두었습니다.

<p align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="./docs/assets/readme/schematic/lit-plant.ko.dark.png" />
    <img src="./docs/assets/readme/schematic/lit-plant.ko.png" width="900" alt="LitClaude를 플랜트로 그린 공정 흐름도. 점선으로 두른 Claude Code 세션 안에서, 프롬프트가 왼쪽으로 들어와 UserPromptSubmit이라고 적힌 조절계의 밸브를 지나 lit-loop 반응기로 간다. 갈래 하나는 lit-plan 용기로 가고, 그 계획이 내가 승인이라고 적힌 수동 밸브를 지나 재킷 달린 start-work 반응기로 들어간다. lit-loop와 start-work는 모두 다섯 단짜리 review-work 칼럼으로 보낸다. 다섯 갈래 판정이라고 적힌 분석계가 삼방 밸브를 움직여, 한쪽은 검증된 결과로 나가고 다른 쪽은 지적 사항을 start-work로 돌려보낸다. lit-loop와 start-work의 증거는 .litclaude/ 탱크로 모이고, Stop 훅이라고 적힌 수위 조절계가 lit-handoff 펌프 뒤 밸브를 움직여 핸드오프 파일을 내보낸다. 스트림 표는 1부터 7까지 lit 프롬프트, lit plan, plans/&lt;slug&gt;.md의 승인한 계획, 내 파일의 변경, 지적 사항, .litclaude/의 증거, 남겨 두는 파일의 다음 단계를 적었다." />
  </picture>
</p>

<details>
<summary>공정도 읽기</summary>

- **투입.** 프롬프트는 왼쪽에서 UserPromptSubmit 훅이 여닫는 조절 밸브를 지나 들어옵니다. 위쪽의 교반 반응기가 lit-loop입니다.
- **승인.** lit-plan은 수동 밸브를 거쳐 start-work로 이어지는데, 계획을 내가 승인하기 전에는 아무것도 돌지 않기 때문입니다.
- **검토.** 변경은 모두 review-work 칼럼으로 들어가고, 칼럼의 다섯 단이 검토 다섯 갈래입니다. 칼럼 출구의 분석계가 삼방 밸브를 움직여서, 깨끗한 작업은 검증된 결과로 내보내고
  지적 사항은 start-work로 돌려보내 다시 손보게 합니다.
- **증거와 핸드오프.** 증거는 `.litclaude/` 탱크로 모이고 Stop 훅이 그 수위를 지켜봅니다. lit-handoff 펌프가 다음 세션을 위한 핸드오프 파일을 뽑아 냅니다.

</details>

lit-loop 안쪽은 여섯 단짜리 칼럼처럼 움직입니다. 프롬프트가 아래로 들어와 PIN, RED, GREEN, VERIFY, REVIEW, RECORD를 한 단씩 거쳐 올라가고, 꼭대기에 닿은
것은 장부 드럼으로 빠져나가며, 드럼 위 계기는 일이 끝났는지 묻는 Stop 훅이고 맨 끝 밸브로 핸드오프 파일이 나갑니다. 움직임 줄이기를 켜 두었다면 멈춘 그림이 보입니다.

<p align="center">
  <picture>
    <source media="(prefers-reduced-motion: reduce) and (prefers-color-scheme: dark)" srcset="./docs/assets/readme/schematic/lit-column.ko.dark.png" />
    <source media="(prefers-reduced-motion: reduce)" srcset="./docs/assets/readme/schematic/lit-column.ko.png" />
    <source media="(prefers-color-scheme: dark)" srcset="./docs/assets/readme/schematic/lit-column-loop.ko.dark.webp" />
    <img src="./docs/assets/readme/schematic/lit-column-loop.ko.webp" width="900" alt="lit-loop 칼럼의 등각 단면도가 반복 재생된다. lit 프롬프트 투입이라고 적힌 배관을 따라 흐름 표시가 들어와, 여섯 단(PIN 목표 고정, 빨간 RED 실패하는 테스트, 초록 GREEN 가장 작은 수정, VERIFY 실제 화면 확인, REVIEW 한 번 더 검토, RECORD 증거 남김)을 지나 칼럼 위로 오르고, 위쪽 배관을 건너 .litclaude/ 장부라고 적힌 가로 드럼으로 내려간다. 드럼 위 계기에는 Stop 훅: 끝났나?, 밸브 달린 끝 출구에는 핸드오프 파일 배출이라고 적혀 있다." />
  </picture>
</p>

## 요구 사항, 업데이트, 제거

npm으로 설치했다면 관리는 명령 세 개로 합니다.

```bash
npx @litfamily/litclaude@latest doctor      # 플러그인, 상태 줄, 권한 모드 점검
npx @litfamily/litclaude@latest update      # 최신 릴리스를 지금 설치
npx @litfamily/litclaude@latest uninstall   # LitClaude가 설치한 것 제거
```

`install`, `doctor`, `--help`는 신스웨이브 LIT 마크로 시작합니다. 마크 크기는 터미널 너비에 맞춰집니다. 색을 쓸 수 없는 곳(`NO_COLOR`, CI 로그)에서는
같은 장면을 기호로만 그립니다. UTF-8을 쓰지 않는 터미널, `TERM=dumb`, 아주 좁은 창, 다른 프로그램으로 넘기는 출력에는 `LIT · claude code` 한 줄과 버전만
나옵니다. 트루컬러 터미널에서는 상태 줄도 같은 색을 씁니다. `🔥LIT v<버전>` 배지가 청록에서 빨강으로 이어지는 Tokyo Night 알약 위에 놓입니다.
어두운 배경에서는 게이지 양 끝도 둥글게 나옵니다. Nerd Font를 설치했거나, 터미널이 둥근 끝을 직접 그릴 때(Windows Terminal 1.21 이상, VS Code, WezTerm, Ghostty, kitty)입니다. 카드와 설치
프로그램도 같은 기준을 따릅니다. `install --round`는 아이콘 글꼴이 없을 때 넣어 주고, `install`, `update`, `doctor` 끝의 `ROUND_ENDS:` 줄이 어떻게 보일지 알려 줍니다. 네모 상자가 보이면
`npx --yes @litfamily/litclaude@latest update --yes --glyphs square`를 실행하세요. `--glyphs round`는 SSH에서도 둥근 끝을 쓰고, `--glyphs auto`는 원래 기준으로 돌아갑니다. 고른 값은 다음 업데이트에도 남고, `LITCLAUDE_HUD_GLYPHS`(같은 세 낱말)를
설정하면 그 값이 우선합니다. `NO_COLOR`에서는 글자만 남고 노을은 그리지 않습니다.

문제가 없으면 `doctor`는 `DOCTOR_PASS`로 끝납니다. `update`를 직접 입력할 일은 많지 않습니다. 새 Claude Code 세션은 하루 한 번까지 백그라운드에서 npm의 새
버전을 확인하고, 이후 세션이 작업을 시작하기 전에 설치합니다. `uninstall`은 LitClaude가 관리하는 플러그인, 상태 줄, 권한, 로컬 상태 항목만 지우고, 직접 수정한 설치라면
그대로 두고 [소유권 충돌 안내](./docs/migration.md#ownership-conflicts)를 알려 줍니다.

마켓플레이스로 추가한 플러그인에는 LitClaude 상태 줄이 없고, 업데이트와 제거는 Claude Code의 `/plugin` 메뉴에서 합니다. 이제 발표자료와 문서를 만드는
wjgoarxiv-skills의 `decks`·`documents` 플러그인은 처음 쓸 때 버전을 고정한 도구를 `~/.cache/litclaude/office-runtime`에 설치합니다.

LitClaude는 두 세션이 같은 파일을 동시에 쓰지 않도록 작업 상태를 작은 잠금 폴더로 지킵니다. 세션이 비정상으로 끝나 잠금이 남아도 저절로 풀립니다.
5초가 지나도 주인 기록이 없는 잠금 폴더, 프로세스가 이미 끝난 잠금, 10분 넘게 잡혀 있는 잠금은 다음 세션이 넘겨받습니다. start-work 가드는 도구 호출마다
상태의 사본을 읽고 판단하므로, 잠금이 바빠도 도구나 `lit cancel`이 멈추지 않습니다. 그래도 `state lock timed out`이 보이면 메시지에 잠금 폴더와 그
잠금을 잡은 프로세스가 적혀 있습니다. 그 프로젝트의 Claude Code 세션을 모두 닫은 뒤 적힌 폴더를 지우면 됩니다.

## 명령과 설정

LitClaude를 움직이는 말은 두 종류입니다. 첫째는 Claude Code 프롬프트에 프롬프트 전체로 입력하는 말입니다. 둘째는 터미널에서 실행하는 명령입니다.
`npx @litfamily/litclaude@latest <명령>`은 전역 설치 없이도 되고, 설치해 두었다면 `litclaude-ai`로도 답합니다.

| 프롬프트 전체로 입력 | 하는 일 |
| --- | --- |
| `lit <작업>`, `lit +debug <작업>` | 작업 루프를 시작합니다. `+이름`으로 스킬을 직접 고릅니다 |
| `lit plan <작업>`, 그다음 `yes` 또는 `go` | 계획을 쓰고, 내가 답하면 실행합니다 |
| `lit approve`, `lit approve x`, `lit deny`, `lit clear`, `lit skip-row [N]` | 묻는 실행의 목록에 답합니다 |
| `lit pause`, `lit resume`, `lit cancel` | start-work 실행을 멈추고, 풀고, 끝냅니다 |
| `lit continue` | 끊긴 루프를 이어 갑니다 |
| `lit adhd`, `handoff`, `lit-handoff auto on 65` | 쉬었다 돌아온 사람용 카드, 핸드오프 노트, 자동 핸드오프 |
| `lit prune` | 세션마다 불러오는 글에 대한 읽기 전용 보고서 |
| `lit invite @<github-id>` | 누가 초대했는지 기록합니다 |

| 터미널에서 실행 | 하는 일 |
| --- | --- |
| `config` | 아래 설정을 보여 줍니다. `config <옵션> <값>`은 하나를 바꿉니다 |
| `start-work restore <work-id> [--exact]` | 묻지 않는 실행이 시작할 때 저장한 파일을 다시 씁니다 |
| `start-work lane-finalize --work-id <id> --lane <id> --session-id <id>` | 끝나지 않은 helper를 닫습니다. 전체 줄은 실행이 직접 알려 줍니다 |
| `start-work repair-ledger` | 병렬 helper가 갈라 놓은 실행 기록을 바로잡습니다 |
| `why "<프롬프트>"` | 프롬프트가 받는 워크플로와 스킬 계획, 그리고 그 이유를 보여 줍니다 |
| `prune [--json] [--root <dir>]` | `lit prune`이 보여 주는 그 보고서 |
| `sessions` | 이 프로젝트의 세션 상태 폴더를 읽기 전용으로 나열합니다 |
| `path`, `run -- <claude 인자>` | 설치된 플러그인 폴더를 출력합니다. 설치 뒤 Claude Code를 실행합니다 |
| `doctor`, `update`, `uninstall` | 설치를 점검하고, 새로 고치고, 제거합니다 |
| `extensions list` | 설치된 LitFamily 확장 플러그인을 보여 줍니다 |

`config`가 아는 설정은 아래와 같고, `config`만 입력하면 지금 값이 나옵니다.

| 설정 | 값(맨 앞이 기본값. 따로 적은 것은 예외) | 바꾸는 것 |
| --- | --- | --- |
| `autonomy` | `zero-touch`, `ask` | start-work 실행이 스스로를 지키는 방식([긴 작업](#혼자-끝까지-가는-긴-작업)) |
| `receiptGate` | `shadow`, `off`, `enforce` | 마지막으로 통과한 확인 뒤에 코드가 바뀌었을 때 Stop이 하는 일. `shadow`는 경고만 합니다 |
| `verifyNudge` | `off`, `on` | 코드를 고친 뒤 확인이 없으면 Stop이 한 번 확인을 요청합니다 |
| `notify` | `off`, `finish` | 작업이 끝나거나, 긴 턴이 끝나거나, 작업이 내 답을 기다릴 때 알림 |
| `band`, `motion`, `look`, `club`, `glyphs` | `always`, `full`, `on`, `on`, `auto`(기본값) | 카드, 상태 줄, 데스크톱 앱의 모습 ([LIT 카드](#lit-카드) 참고) |
| `mark` | `on`, `meta`, `off` | LitClaude가 만든 파일에 표시를 남길지 |
| `agentFile` | `on`, `off` | 전역 `CLAUDE.md`의 짧은 LitFamily 구역 |
| `attribution` | `keep`, `off` | Claude Code의 Co-Authored-By 줄과 PR 줄을 두거나 숨깁니다 |

브랜드 알약과 설치 화면은 Tokyo Night 색을 쓰고, 이것은 고정입니다. `look`은 데스크톱 앱의 움직이는 배경만 바꿉니다.

## 참고

### 결과물에 남는 표시

LitClaude가 만든 파일에는 출처가 남습니다. 엔진이 쓰는 파일에는 보이지 않는 태그가, 보여 주려고 만든 결과물에는 작은 표시가 붙습니다. 설정 하나로 얼마나 붙일지 고르고, 표시는 내
컴퓨터 안에서만 붙어 어디에도 전송하지 않습니다.

<details>
<summary>무엇에 표시가 붙는지와 설정</summary>

- **보이지 않는 태그.** 엔진이 쓰는 문서, 발표자료, 그림, 영상에는 LitClaude와 버전을 적은 작은 태그가 들어갑니다. Word·PowerPoint 파일의 `Application`
  항목, PDF의 `Creator`, 이미지와 영상의 메타데이터 한 줄이며, 페이지 내용은 쓴 그대로입니다.
- **보이는 표시.** 보여 주려고 만든 결과물에는 불꽃 로고와 "made with LitClaude"로 된 작은 표시가 붙습니다. 영상은 마지막 장면 뒤 0.5초짜리 카드, 커버
  루프·다이어그램·README 커버는 구석의 조용한 표시, P&ID는 표제란의 한 줄입니다.
- **표시하지 않는 것.** 코드, 커밋, 대화 답변, 문서 페이지에는 표시가 들어가지 않습니다.

```bash
npx @litfamily/litclaude@latest config mark on     # 보이지 않는 태그와 보이는 표시 (기본값)
npx @litfamily/litclaude@latest config mark meta   # 보이지 않는 태그만
npx @litfamily/litclaude@latest config mark off    # 표시 없음
```

선택은 `~/.litclaude/config.json`에 저장되고, `LITCLAUDE_MARK=off`로 한 번만 바꿀 수도 있습니다.

</details>

### CLAUDE.md의 LitFamily 구역

Claude Code는 세션을 시작할 때마다 전역 `~/.claude/CLAUDE.md`를 읽습니다. LitClaude를 설치하면 이 파일 끝에 열 줄 정도의 짧은 LitFamily 구역을 넣을지
묻고, 여기에는 `lit`이 무슨 뜻인지, 계획과 이어받기 노트가 어디에 있는지, 허락 없이는 올리거나 출판하지 않는다는 내용이 들어갑니다.

<details>
<summary>구역을 관리하는 방식과 켜고 끄기</summary>

자세한 규칙은 지금처럼 훅이 대화마다 넣어 주므로 구역은 짧게 유지됩니다. 구역은 `<!-- litfamily:litclaude:start -->`와
`<!-- litfamily:litclaude:end -->` 표시 사이에만 있고, LitClaude는 그 사이만 씁니다. 처음 넣을 때 원래 파일을
`CLAUDE.md.litfamily-backup-<시각>`으로 복사해 두고, 업데이트할 때는 구역만 새로 쓰며, `uninstall`은 구역을 빼고 파일을 원래대로 돌려놓습니다.

```bash
npx @litfamily/litclaude@latest config agentFile off   # 구역을 빼고 계속 꺼 둠
npx @litfamily/litclaude@latest config agentFile on    # 다시 넣음
```

대화형 설치는 넣기 전에 묻고, `install --yes`는 바로 넣고, `install --no-agent-file`은 그번만 건너뜁니다. `doctor`는 상태를 `AGENT_FILE:`로
보여 줍니다. 저장소 하나에는 `lit init`이 같은 구역의 프로젝트판을 그 저장소의 `AGENTS.md`에 씁니다.

</details>

### 커밋과 PR의 작성자 표시

Claude Code는 자기가 만든 커밋에 `Co-Authored-By` 줄을, PR에는 "Generated with Claude Code" 줄을 붙입니다. 이 기록을 남기고 싶은 사람도 있고 아닌
사람도 있어서, LitClaude는 따로 고르지 않으면 그대로 두고 대화형 설치에서 한 번 묻습니다.

<details>
<summary>나중에 바꾸기</summary>

아무 터미널에서나 둘 중 하나를 실행하세요.

```bash
npx @litfamily/litclaude@latest config attribution off    # 숨김
npx @litfamily/litclaude@latest config attribution keep   # Claude Code 기본값으로 되돌림
```

`off`는 `~/.claude/settings.json`에 있는 Claude Code의 `attribution` 설정으로 두 줄을 숨기고, LitFamily 구역에도 같은 규칙을 한 줄 넣습니다.
`keep`과 `uninstall`은 LitClaude가 바꾸기 전의 값을 그대로 돌려놓습니다.

</details>

### 공식 빌드 알아보기

LitClaude는 npm에 `@litfamily/litclaude`로 올라가며,
[github.com/wjgoarxiv/litclaude](https://github.com/wjgoarxiv/litclaude)에서 빌드합니다. `doctor`는 이 둘을
`OFFICIAL_BUILD`로 보여 주고, 실행 중인 사본의 패키지 이름이나 저장소가 다르면 `OFFICIAL_BUILD_WARNING`을 덧붙입니다.

모든 스킬과 에이전트 파일 끝에는 저작권과 라이선스를 적은 한 줄이 있습니다. 이 줄을 지우거나 다른 이름으로 파는 사본을 보면
[이슈로 알려 주세요](https://github.com/wjgoarxiv/litclaude/issues).

### 더 알아보기

| 문서 | 다루는 내용 |
| --- | --- |
| [안내서](./docs/guide_ko-KR.md) | 설치 옵션, 화면에 나오는 모습, 홍보 영상, 전체 입력 경로, 자동 핸드오프, 발표자료와 문서, 상태 줄, 안전, Claude Code 연결 구조 |
| [전체 스킬](./docs/skills_ko-KR.md) | 핵심 스킬 30개, 자동 점검, 확장 스킬 10개를 한 줄씩 그림과 함께 |
| [hook](./docs/hooks.md), [에이전트](./docs/agents.md), [개인정보와 네트워크](./docs/privacy.md) | 무엇이 돌고, 누가 돌리고, 무엇이 밖으로 나가는지 |
| [이전과 소유권 충돌](./docs/migration.md), [패키지 이름 이전과 마켓플레이스 선택](./docs/migration.md#scoped-npm-migration) | 설치 방식과 패키지 이름을 옮길 때 |
| [Claude Code `/goal` 지원 범위](./docs/native-goal-surface.md), [작업 흐름 호환성 점검](./docs/workflow-compatibility-audit.md) | LitClaude가 Claude Code 자체 기능과 맞물리는 방식 |
| [개발](./docs/development_ko-KR.md) | checkout 검증 명령, 플러그인 로컬 로드, 프로젝트 지도 |
| [변경 이력](./CHANGELOG.md), [English README](./README.md) | 버전별 변경 사항과 이 페이지의 영어판 |
| [LitFamily](https://github.com/wjgoarxiv/litfamily) | 다른 코딩 에이전트를 위한 같은 방식의 도구 |

## LITFAMILY

표지는 LITFAMILY 글자 아래에 노을빛으로 그린 LitClaude의 LIT 카드를 보여 줍니다. LitFamily 제품 일곱 개는 각자 자기 호스트에서 따로 동작하니 쓰는 것 하나만 설치하면 됩니다. 표지는 브랜드 모션입니다. 이 페이지 위쪽의 데모는 요청 하나가 끝나기까지의
한 판으로, 카드, 훅이 찍는 글, 상태줄은 LitClaude가 직접 만든 출력이고 주변의 Claude Code 채팅 화면은 다시 그린 것입니다.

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
