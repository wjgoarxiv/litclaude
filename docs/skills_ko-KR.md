# LitClaude 스킬

[README](../README_ko-KR.md) · [안내서](./guide_ko-KR.md) · [English](./skills.md)

LitClaude 핵심에는 직접 시작하는 스킬 30개와 알아서 도는 스킬 3개가 있습니다. 모두 플러그인에 들어
있어서 따로 설치할 것이 없습니다. 스킬 열 개는 LitFamily 확장입니다. wjgoarxiv-skills 마켓플레이스의
작은 플러그인 여섯 개에 있고, LitClaude에는 같은 이름의 안내용 스킬이 하나씩 있습니다. 확장이
설치되어 있으면 안내용 스킬이 요청을 그쪽으로 넘기고, 없으면 설치할지 y/N으로 한 번 묻고 예라고 하면 설치합니다. 줄마다 스킬이 주는
결과를 그림으로 보여 주고, 시작하는 프롬프트나 명령, 얻는 것을 적었습니다.

## 핵심 스킬

스킬마다 한 줄입니다. 어떤 모습인지, 어떻게 시작하는지, 무엇을 얻는지 보여줍니다.

<table>
<tr><th>이렇게 됩니다</th><th>스킬</th><th>얻는 것</th></tr>
<tr>
<td><img src="./assets/skills/lit-loop.webp" width="240" alt="요청 끝에 lit만 붙이세요. 목표를 먼저 고정하고, 실패하는 테스트부터 쓰고, 실제 화면을 확인한 뒤 기록을 남깁니다." /></td>
<td><code>lit-loop</code><br /><sub><code>lit</code></sub></td>
<td>요청 끝에 <code>lit</code>만 붙이세요. 목표를 먼저 고정하고, 실패하는 테스트부터 쓰고, 실제 화면을 확인한 뒤 기록을 남깁니다.</td>
</tr>
<tr>
<td><img src="./assets/skills/litwork.webp" width="240" alt="증거와 함께 끝냅니다. 기준마다 실패 테스트부터 정리까지 노트에 남습니다." /></td>
<td><code>litwork</code><br /><sub><code>litwork &lt;task&gt;</code></sub></td>
<td>증거와 함께 끝냅니다. 기준마다 실패 테스트부터 정리까지 노트에 남습니다.</td>
</tr>
<tr>
<td><img src="./assets/skills/lit-plan.webp" width="240" alt="start-work가 그대로 실행할 수 있는 번호 붙은 작업 목록이 파일로 나옵니다. 코드는 아직 건드리지 않습니다." /></td>
<td><code>lit-plan</code><br /><sub><code>lit plan &lt;what&gt;</code></sub></td>
<td><code>start-work</code>가 그대로 실행할 수 있는 번호 붙은 작업 목록이 파일로 나옵니다. 코드는 아직 건드리지 않습니다.</td>
</tr>
<tr>
<td><img src="./assets/skills/start-work.webp" width="240" alt="계획을 한 줄씩 실행합니다. 다섯 관문을 모두 통과해야 체크 표시가 붙습니다." /></td>
<td><code>start-work</code><br /><sub><code>start-work &lt;plan&gt;</code></sub></td>
<td>계획을 한 줄씩 실행합니다. 다섯 관문을 모두 통과해야 체크 표시가 붙습니다.</td>
</tr>
<tr>
<td><img src="./assets/skills/review-work.webp" width="240" alt="계획 검토는 일을 시작하기 전에 계획을 살피고, 작업 검토는 끝난 변경을 다섯 갈래로 따로 읽습니다. 발견한 문제부터 보고합니다." /></td>
<td><code>review-work</code><br /><sub><code>lit review &lt;scope&gt;</code></sub></td>
<td>계획 검토는 일을 시작하기 전에 계획을 살피고, 작업 검토는 끝난 변경을 다섯 갈래로 따로 읽습니다. 발견한 문제부터 보고합니다.</td>
</tr>
<tr>
<td><img src="./assets/skills/litgoal.webp" width="240" alt="끝낼 선을 정하고 지킵니다. 목표 하나와 확인 가능한 기준을 디스크에 남기면 lit-loop와 start-work가 그 선을 향해 일합니다." /></td>
<td><code>litgoal</code><br /><sub><code>lit goal &lt;outcome&gt;</code></sub></td>
<td>끝낼 선을 정하고 지킵니다. 목표 하나와 확인 가능한 기준을 디스크에 남기면 <code>lit-loop</code>와 <code>start-work</code>가 그 선을 향해 일합니다.</td>
</tr>
<tr>
<td><img src="./assets/skills/lit-adhd.webp" width="240" alt="lit now는 이 세션의 상황과 지금 내가 할 일을 알려 주고, 새 세션에서는 최근 세션들을 모은 카드를 보여 줍니다. lit adhd(또는 lit-rewind)가 그 카드이고, 여섯 줄짜리 한국어입니다(--en이면 영어). lit adhd 자세히는 전체 보드를 열고, lit adhd recap은 끝낸 일과 기다리는 일, 다음 한 걸음을 지도로 그립니다." /></td>
<td><code>lit-adhd</code><br /><sub><code>lit now</code> · <code>lit adhd</code></sub></td>
<td><code>lit now</code>는 이 세션의 상황과 지금 내가 할 일을 알려 주고, 새 세션에서는 최근 세션들을 모은 카드를 보여 줍니다. <code>lit adhd</code>(또는 <code>lit-rewind</code>)가 그 카드이고, 여섯 줄짜리 한국어입니다(<code>--en</code>이면 영어). <code>lit adhd 자세히</code>는 전체 보드를 열고, <code>lit adhd recap</code>은 끝낸 일과 기다리는 일, 다음 한 걸음을 지도로 그립니다.</td>
</tr>
<tr>
<td><img src="./assets/skills/lit-handoff.webp" width="240" alt="handoff라고 치면 다음 세션이 읽고 이어갈 인수인계 파일이 생깁니다." /></td>
<td><code>lit-handoff</code><br /><sub><code>handoff</code></sub></td>
<td><code>handoff</code>라고 치면 다음 세션이 읽고 이어갈 인수인계 파일이 생깁니다.</td>
</tr>
<tr>
<td><img src="./assets/skills/lit-brainstorm.webp" width="240" alt="서로 다른 선택지를 많이 내고, 정한 기준으로 점수를 매겨 고를 수 있는 짧은 목록으로 줄입니다. 고른 뒤에는 deep-interview나 lit-plan으로 넘깁니다." /></td>
<td><code>lit-brainstorm</code><br /><sub><code>lit brainstorm &lt;topic&gt;</code></sub></td>
<td>서로 다른 선택지를 많이 내고, 정한 기준으로 점수를 매겨 고를 수 있는 짧은 목록으로 줄입니다. 고른 뒤에는 deep-interview나 lit-plan으로 넘깁니다.</td>
</tr>
<tr>
<td><img src="./assets/skills/ultra-brainstorm.webp" width="240" alt="얼마나 크게 할지 한 번 묻습니다(아이디어 에이전트 30·100·300개, 토큰 비용과 함께). 그다음 Workflow가 아이디어를 모아 묶고, 심사 에이전트가 점수를 매긴 상위 10개를 보여 줍니다. 고르거나 합치거나 더 넓힐 수 있습니다." /></td>
<td><code>ultra-brainstorm</code><br /><sub><code>lit ultra-brainstorm &lt;topic&gt;</code></sub></td>
<td>얼마나 크게 할지 한 번 묻습니다(아이디어 에이전트 30·100·300개, 토큰 비용과 함께). 그다음 Workflow가 아이디어를 모아 묶고, 심사 에이전트가 점수를 매긴 상위 10개를 보여 줍니다. 고르거나 합치거나 더 넓힐 수 있습니다.</td>
</tr>
<tr>
<td><img src="./assets/skills/deep-interview.webp" width="240" alt="한 번에 한 질문씩 물어 아이디어를 만들 수 있을 만큼 분명하게 다듬습니다. 남은 모호함은 게이지로 보입니다." /></td>
<td><code>deep-interview</code><br /><sub><code>deep-interview &lt;idea&gt;</code></sub></td>
<td>한 번에 한 질문씩 물어 아이디어를 만들 수 있을 만큼 분명하게 다듬습니다. 남은 모호함은 게이지로 보입니다.</td>
</tr>
<tr>
<td><img src="./assets/skills/litresearch.webp" width="240" alt="조사 질문을 잘게 나누고 여러 검색을 동시에 돌려, 단서를 끝까지 따라간 뒤 출처와 함께 답합니다." /></td>
<td><code>litresearch</code><br /><sub><code>lit research &lt;question&gt;</code> · <code>lit search</code></sub></td>
<td>조사 질문을 잘게 나누고 여러 검색을 동시에 돌려, 단서를 끝까지 따라간 뒤 출처와 함께 답합니다.</td>
</tr>
<tr>
<td><img src="./assets/skills/lit-hijack.webp" width="240" alt="다른 사람의 글, 저장소, PDF에서 기법을 가져와 내 스킬에 옮깁니다. 출처를 기록하고 라이선스를 확인하며, 원문 없이 쓴 명세로 만들고 전후를 비교해 증명합니다." /></td>
<td><code>lit-hijack</code><br /><sub><code>lit hijack &lt;sources&gt;</code></sub></td>
<td>다른 사람의 글, 저장소, PDF에서 기법을 가져와 내 스킬에 옮깁니다. 출처를 기록하고 라이선스를 확인하며, 원문 없이 쓴 명세로 만들고 전후를 비교해 증명합니다.</td>
</tr>
<tr>
<td><img src="./assets/skills/lit-crucible.webp" width="240" alt="계획 전에 요구사항을 반박해 봅니다. 반박을 견딘 위험만 계획으로 넘어갑니다." /></td>
<td><code>lit-crucible</code><br /><sub><code>lit-crucible &lt;brief&gt;</code></sub></td>
<td>계획 전에 요구사항을 반박해 봅니다. 반박을 견딘 위험만 계획으로 넘어갑니다.</td>
</tr>
<tr>
<td><img src="./assets/skills/lit-init.webp" width="240" alt="저장소를 훑어 루트 AGENTS.md와, 필요한 폴더에만 짧은 안내서를 만듭니다." /></td>
<td><code>lit-init</code><br /><sub><code>lit-init</code></sub></td>
<td>저장소를 훑어 루트 AGENTS.md와, 필요한 폴더에만 짧은 안내서를 만듭니다.</td>
</tr>
<tr>
<td><img src="./assets/skills/lit-comprehend.webp" width="240" alt="에이전트가 쓴 작업을 이해하도록 돕는 설명 페이지입니다. 직관, 흐름 설명, 짧은 퀴즈 순서입니다." /></td>
<td><code>lit-comprehend</code><br /><sub><code>lit-comprehend &lt;target&gt;</code></sub></td>
<td>에이전트가 쓴 작업을 이해하도록 돕는 설명 페이지입니다. 직관, 흐름 설명, 짧은 퀴즈 순서입니다.</td>
</tr>
<tr>
<td><img src="./assets/skills/lit-humanizer.webp" width="240" alt="딱딱한 AI 문장을 한국어나 영어로 다시 씁니다. 사실과 단서는 남기고 군더더기는 뺍니다." /></td>
<td><code>lit-humanizer</code><br /><sub><code>lit-humanizer &lt;text&gt;</code></sub></td>
<td>딱딱한 AI 문장을 한국어나 영어로 다시 씁니다. 사실과 단서는 남기고 군더더기는 뺍니다.</td>
</tr>
<tr>
<td><img src="./assets/skills/browser-drive.webp" width="240" alt="브라우저 드라이버를 먼저 확인한 뒤 실제 페이지를 조작합니다. 드라이버가 없으면 그렇다고 말합니다." /></td>
<td><code>browser-drive</code><br /><sub><code>browser-drive &lt;task&gt;</code></sub></td>
<td>브라우저 드라이버를 먼저 확인한 뒤 실제 페이지를 조작합니다. 드라이버가 없으면 그렇다고 말합니다.</td>
</tr>
<tr>
<td><img src="./assets/skills/structural-search.webp" width="240" alt="글자 대신 문법 구조로 코드를 찾고, 바꾸기 전에 결과를 미리 보여줍니다." /></td>
<td><code>structural-search</code><br /><sub><code>structural-search &lt;pattern&gt;</code></sub></td>
<td>글자 대신 문법 구조로 코드를 찾고, 바꾸기 전에 결과를 미리 보여줍니다.</td>
</tr>
<tr>
<td><img src="./assets/skills/lit-team.webp" width="240" alt="lit team과 목표를 적으면 이 세션이 오케스트레이터가 됩니다. 일을 나누고, 팀원을 띄우고, 지켜보고, 결과를 합쳐 다시 확인한 뒤 무슨 일이 있었는지 알려 줍니다." /></td>
<td><code>lit-team</code><br /><sub><code>lit team &lt;goal&gt;</code></sub></td>
<td><code>lit team</code>과 목표를 적으면 이 세션이 오케스트레이터가 됩니다. 일을 나누고, 팀원을 띄우고, 지켜보고, 결과를 합쳐 다시 확인한 뒤 무슨 일이 있었는지 알려 줍니다.</td>
</tr>
<tr>
<td><img src="./assets/skills/autoresearch.webp" width="240" alt="승인된 예산 안에서 실험을 반복합니다. 한 번에 하나만 바꾸고, 결과에 따라 남기거나 되돌립니다." /></td>
<td><code>autoresearch</code><br /><sub><code>autoresearch &lt;mode&gt;</code></sub></td>
<td>승인된 예산 안에서 실험을 반복합니다. 한 번에 하나만 바꾸고, 결과에 따라 남기거나 되돌립니다.</td>
</tr>
<tr>
<td><img src="./assets/skills/autoconference.webp" width="240" alt="예산을 정한 연구 회의입니다. 연구자와 리뷰어가 따로 일하고, 종합에는 반대 의견도 남깁니다." /></td>
<td><code>autoconference</code><br /><sub><code>autoconference &lt;mode&gt;</code></sub></td>
<td>예산을 정한 연구 회의입니다. 연구자와 리뷰어가 따로 일하고, 종합에는 반대 의견도 남깁니다.</td>
</tr>
<tr>
<td><img src="./assets/skills/wikify.webp" width="240" alt="검토를 거친 프로젝트 지식을 디스크에 두고, 나중 질문에 출처와 함께 답합니다." /></td>
<td><code>wikify</code><br /><sub><code>litclaude wikify capture|save|review|query|config</code></sub></td>
<td>검토를 거친 프로젝트 지식을 디스크에 두고, 나중 질문에 출처와 함께 답합니다.</td>
</tr>
<tr>
<td><img src="./assets/skills/debugging.webp" width="240" alt="버그를 재현하고, 가설을 세 개 이상 세워 확인한 뒤, 확인된 원인만 고칩니다." /></td>
<td><code>debugging</code><br /><sub><code>debugging &lt;symptom&gt;</code></sub></td>
<td>버그를 재현하고, 가설을 세 개 이상 세워 확인한 뒤, 확인된 원인만 고칩니다.</td>
</tr>
<tr>
<td><img src="./assets/skills/refactor.webp" width="240" alt="동작을 테스트로 고정한 채 코드 구조를 바꿉니다. 단계마다 확인합니다." /></td>
<td><code>refactor</code><br /><sub><code>refactor &lt;target&gt;</code></sub></td>
<td>동작을 테스트로 고정한 채 코드 구조를 바꿉니다. 단계마다 확인합니다.</td>
</tr>
<tr>
<td><img src="./assets/skills/lit-burnoff.webp" width="240" alt="테스트로 동작을 먼저 묶어 두고, 변경분에 붙은 AI식 군더더기를 걷어냅니다." /></td>
<td><code>lit-burnoff</code><br /><sub><code>lit-burnoff &lt;scope&gt;</code></sub></td>
<td>테스트로 동작을 먼저 묶어 두고, 변경분에 붙은 AI식 군더더기를 걷어냅니다.</td>
</tr>
<tr>
<td><img src="./assets/skills/lit-burnoff-file.webp" width="240" alt="파일 하나만 정리합니다. 설명조 주석과 과한 방어 코드를 줄이고 중첩을 펴줍니다." /></td>
<td><code>lit-burnoff-file</code><br /><sub><code>lit-burnoff-file &lt;path&gt;</code></sub></td>
<td>파일 하나만 정리합니다. 설명조 주석과 과한 방어 코드를 줄이고 중첩을 펴줍니다.</td>
</tr>
<tr>
<td><img src="./assets/skills/lit-code.webp" width="240" alt="엄격한 구현 규칙입니다. 테스트 먼저, 경계에서 타입 확인, 작은 파일." /></td>
<td><code>lit-code</code><br /><sub><code>lit-code &lt;task&gt;</code></sub></td>
<td>엄격한 구현 규칙입니다. 테스트 먼저, 경계에서 타입 확인, 작은 파일.</td>
</tr>
<tr>
<td><img src="./assets/skills/lit-commit.webp" width="240" alt="변경을 저장소 스타일에 맞는 작은 커밋으로 나눕니다. 관계없는 작업은 건드리지 않습니다." /></td>
<td><code>lit-commit</code><br /><sub><code>lit-commit</code></sub></td>
<td>변경을 저장소 스타일에 맞는 작은 커밋으로 나눕니다. 관계없는 작업은 건드리지 않습니다.</td>
</tr>
<tr>
<td><img src="./assets/skills/lsp-setup.webp" width="240" alt="사용하는 언어의 언어 서버를 설치하고, 진단이 실제로 도는지 확인합니다." /></td>
<td><code>lsp-setup</code><br /><sub><code>lsp-setup &lt;language&gt;</code></sub></td>
<td>사용하는 언어의 언어 서버를 설치하고, 진단이 실제로 도는지 확인합니다.</td>
</tr>
<tr>
<td><img src="./assets/skills/automatic-checks.webp" width="240" alt="알아서 돌아갑니다. 프로젝트 규칙을 읽고, 수정 뒤에는 진단을 요청하고 새 주석을 검토합니다." /></td>
<td><code>rules</code> · <code>lsp</code> · <code>comment-checker</code><br /><sub>자동 실행</sub></td>
<td>알아서 돌아갑니다. 프로젝트 규칙을 읽고, 수정 뒤에는 진단을 요청하고 새 주석을 검토합니다.</td>
</tr>
</table>

## 확장

확장 스킬은 플러그인 일곱 개에 나뉘어 있습니다. 하는 일에 필요한 것만 하나씩 LitClaude 곁에 설치하면
됩니다. 내 터미널에서 `npx @litfamily/litclaude extensions list`를 실행하면 모두와 설치 여부가 나옵니다.
일곱 번째 `3dscenes`(3D 장면: `3d-director`, `3d-build`, `3d-lookdev`, `3d-assets`, `3d-web`, `3d-review`,
`3d-plant`)는 안내용 스킬도 갤러리 행도 없습니다. `extensions install 3dscenes`나 설치 프로그램의 스킬 팩으로 더하세요.
3D 렌더링에는 Blender가 필요하고, 이 팩은 Blender를 설치하지 않습니다.
플러그인마다 적힌 설치 명령은 설치 계획을 먼저 보여 주고, 같은 이름의 내 스킬이 있으면 멈추며, 그다음
`Install now? [y/N]`으로 묻습니다. `--yes`를 붙이면 묻지 않고 설치합니다.

### decks

편집할 수 있는 PowerPoint 발표 자료.

```bash
npx @litfamily/litclaude extensions install decks
```

<table>
<tr><th>이렇게 됩니다</th><th>스킬</th><th>얻는 것</th></tr>
<tr>
<td><img src="./assets/skills/lit-pptx.webp" width="240" alt="decks 확장에 있습니다. lit으로 발표자료를 요청하면 원본 차트와 글꼴이 들어간 편집 가능한 PowerPoint 파일이 나옵니다. 슬라이드마다 배치 검사를 통과하고, 렌더링된 화면으로 다시 확인합니다." /></td>
<td><code>lit-pptx</code><br /><sub><code>/litclaude:lit-pptx &lt;request&gt;</code> · <code>decks:lit-pptx</code></sub></td>
<td><code>decks</code> 확장에 있습니다. <code>lit</code>으로 발표자료를 요청하면 원본 차트와 글꼴이 들어간 편집 가능한 PowerPoint 파일이 나옵니다. 슬라이드마다 배치 검사를 통과하고, 렌더링된 화면으로 다시 확인합니다.</td>
</tr>
</table>

### documents

서식을 갖춘 Word 문서.

```bash
npx @litfamily/litclaude extensions install documents
```

<table>
<tr><th>이렇게 됩니다</th><th>스킬</th><th>얻는 것</th></tr>
<tr>
<td><img src="./assets/skills/lit-docx.webp" width="240" alt="documents 확장에 있습니다. lit으로 보고서를 요청하면 서식을 갖춘 Word 파일과 원고 Markdown이 나옵니다. 한국어는 Pretendard로 조판하고, 페이지를 렌더링해 읽어 본 뒤 넘깁니다." /></td>
<td><code>lit-docx</code><br /><sub><code>/litclaude:lit-docx &lt;request&gt;</code> · <code>documents:lit-docx</code></sub></td>
<td><code>documents</code> 확장에 있습니다. <code>lit</code>으로 보고서를 요청하면 서식을 갖춘 Word 파일과 원고 Markdown이 나옵니다. 한국어는 Pretendard로 조판하고, 페이지를 렌더링해 읽어 본 뒤 넘깁니다.</td>
</tr>
</table>

### sheets

수식이 살아 있는 Excel 통합 문서.

```bash
npx @litfamily/litclaude extensions install sheets
```

<table>
<tr><th>이렇게 됩니다</th><th>스킬</th><th>얻는 것</th></tr>
<tr>
<td><img src="./assets/skills/lit-xlsx.webp" width="240" alt="sheets 확장에 있습니다. lit으로 예산표, 재무 모델, 대시보드를 요청하면 숫자가 수식으로 계산되는 Excel 파일이 나옵니다. LibreOffice로 다시 계산하고, 수식 오류를 점검하고, 시트마다 렌더링해 읽어 본 뒤 넘깁니다." /></td>
<td><code>lit-xlsx</code><br /><sub><code>/litclaude:lit-xlsx &lt;request&gt;</code> · <code>sheets:lit-xlsx</code></sub></td>
<td><code>sheets</code> 확장에 있습니다. <code>lit</code>으로 예산표, 재무 모델, 대시보드를 요청하면 숫자가 수식으로 계산되는 Excel 파일이 나옵니다. LibreOffice로 다시 계산하고, 수식 오류를 점검하고, 시트마다 렌더링해 읽어 본 뒤 넘깁니다.</td>
</tr>
</table>

### figures

다이어그램, 장치 모식도, 논문용 그림.

```bash
npx @litfamily/litclaude extensions install figures
```

<table>
<tr><th>이렇게 됩니다</th><th>스킬</th><th>얻는 것</th></tr>
<tr>
<td><img src="./assets/skills/lit-diagram-drawer.webp" width="240" alt="figures 확장에 있습니다. 슬라이드와 문서에 넣을 다이어그램을 편집 가능한 형태로 그리고, 검사한 뒤 PNG와 SVG로 내보냅니다." /></td>
<td><code>lit-diagram-drawer</code><br /><sub><code>/litclaude:lit-diagram-drawer &lt;brief&gt;</code> · <code>figures:lit-diagram-drawer</code></sub></td>
<td><code>figures</code> 확장에 있습니다. 슬라이드와 문서에 넣을 다이어그램을 편집 가능한 형태로 그리고, 검사한 뒤 PNG와 SVG로 내보냅니다.</td>
</tr>
<tr>
<td><img src="./assets/skills/lit-schematic.webp" width="240" alt="figures 확장에 있습니다. 실제 장비의 P&amp;ID, 실험 장치 그림, 아이소메트릭 컷어웨이를 그리고, QA 게이트로 검사한 뒤 SVG, PDF, 600 dpi PNG로 내보냅니다." /></td>
<td><code>lit-schematic</code><br /><sub><code>/litclaude:lit-schematic &lt;brief&gt;</code> · <code>figures:lit-schematic</code></sub></td>
<td><code>figures</code> 확장에 있습니다. 실제 장비의 P&amp;ID, 실험 장치 그림, 아이소메트릭 컷어웨이를 그리고, QA 게이트로 검사한 뒤 SVG, PDF, 600 dpi PNG로 내보냅니다.</td>
</tr>
<tr>
<td><img src="./assets/skills/lit-scientific-visualization.webp" width="240" alt="figures 확장에 있습니다. 학술지 규격 그림을 벡터와 600 DPI로 내보냅니다. 그래프 종류는 데이터 성격에 맞춰 고릅니다." /></td>
<td><code>lit-scientific-visualization</code><br /><sub><code>lit-scientific-visualization</code> · <code>figures:lit-scientific-visualization</code></sub></td>
<td><code>figures</code> 확장에 있습니다. 학술지 규격 그림을 벡터와 600 DPI로 내보냅니다. 그래프 종류는 데이터 성격에 맞춰 고릅니다.</td>
</tr>
</table>

### design

웹 인터페이스를 만들고 실제 화면에서 검사하기.

```bash
npx @litfamily/litclaude extensions install design
```

<table>
<tr><th>이렇게 됩니다</th><th>스킬</th><th>얻는 것</th></tr>
<tr>
<td><img src="./assets/skills/frontend-ui-ux.webp" width="240" alt="design 확장에 있습니다. 실제로 동작하는 화면을 만들고, 측정 프로브로 일곱 가지 보기를 렌더링합니다. 320·390·768·1440px, 다크 모드, 모션 줄이기, 200% 확대입니다." /></td>
<td><code>frontend-ui-ux</code><br /><sub><code>frontend-ui-ux build &lt;target&gt;</code> · <code>design:frontend-ui-ux</code></sub></td>
<td><code>design</code> 확장에 있습니다. 실제로 동작하는 화면을 만들고, 측정 프로브로 일곱 가지 보기를 렌더링합니다. 320·390·768·1440px, 다크 모드, 모션 줄이기, 200% 확대입니다.</td>
</tr>
<tr>
<td><img src="./assets/skills/visual-qa.webp" width="240" alt="design 확장에 있습니다. 실제 화면을 폭별로 확인해 결과를 정직하게 돌려줍니다. 막히면 무엇이 막았는지 정확히 알려줍니다." /></td>
<td><code>visual-qa</code><br /><sub><code>visual-qa &lt;target&gt;</code> · <code>design:visual-qa</code></sub></td>
<td><code>design</code> 확장에 있습니다. 실제 화면을 폭별로 확인해 결과를 정직하게 돌려줍니다. 막히면 무엇이 막았는지 정확히 알려줍니다.</td>
</tr>
</table>

### video-covers

README 표지와 짧은 영상.

```bash
npx @litfamily/litclaude extensions install video-covers
```

<table>
<tr><th>이렇게 됩니다</th><th>스킬</th><th>얻는 것</th></tr>
<tr>
<td><img src="./assets/skills/readme-studio.webp" width="240" alt="video-covers 확장에 있습니다. 사실에 맞는 README와 움직이는 커버를 만들고, 휴대폰과 데스크톱 폭, 라이트와 다크 모드에서 확인합니다." /></td>
<td><code>readme-studio</code><br /><sub><code>readme-studio &lt;scope&gt;</code> · <code>video-covers:readme-studio</code></sub></td>
<td><code>video-covers</code> 확장에 있습니다. 사실에 맞는 README와 움직이는 커버를 만들고, 휴대폰과 데스크톱 폭, 라이트와 다크 모드에서 확인합니다.</td>
</tr>
<tr>
<td><img src="./assets/skills/lit-typographic-motion.webp" width="240" alt="video-covers 확장에 있습니다. lit으로 영상을 요청하면 정해진 규칙으로 네 가지 하우스 스타일 중 하나를 고르고, 전체 렌더 전에 스토리보드부터 보여 줍니다. 장면을 그리거나 글자를 움직이고 사운드를 입힌 뒤, 깜빡임, 가독성, 레이아웃, 소리를 검사하고 영상을 넘깁니다." /></td>
<td><code>lit-typographic-motion</code><br /><sub><code>/litclaude:lit-typographic-motion &lt;request&gt;</code> · <code>video-covers:lit-typographic-motion</code></sub></td>
<td><code>video-covers</code> 확장에 있습니다. <code>lit</code>으로 영상을 요청하면 정해진 규칙으로 네 가지 하우스 스타일 중 하나를 고르고, 전체 렌더 전에 스토리보드부터 보여 줍니다. 장면을 그리거나 글자를 움직이고 사운드를 입힌 뒤, 깜빡임, 가독성, 레이아웃, 소리를 검사하고 영상을 넘깁니다.</td>
</tr>
</table>

직접 설치하려면 아래 두 줄을 쓰고, 설치 뒤 Claude Code에서 `/reload-plugins`를 한 번 입력합니다.

```bash
claude plugin marketplace add wjgoarxiv/wjgoarxiv-skills
claude plugin install design@wjgoarxiv-skills
```

frontend-ui-ux 안내용 스킬에는 인터페이스 프로브가 남아 있어서, `design` 확장이 없어도 lit 워크플로가 만든 웹 페이지를 검사합니다.
