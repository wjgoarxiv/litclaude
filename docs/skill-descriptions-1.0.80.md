# LitClaude pre-1.1 skill descriptions

The full descriptions before 1.1.0 shortened them to trigger-first lines. Kept for reference.

## autoconference

"Run a budgeted multi-agent research conference: several agents present, question and debate one question, then return a judged conclusion (core, analyze, debate, plan, resume, ship, survey modes). Use when asked for an agent debate or conference with a cost cap; 에이전트끼리 토론, 찬반 토론, 학회처럼. Not for one-pass research (litresearch) or parallel implementation (lit-team)."

## autoresearch

"Run a bounded experiment loop under an approved budget: one change per iteration, judged against a declared metric, benchmark or evaluator, then kept or reverted. Use when a score, loss or latency must improve through repeated measured attempts; 점수 올리는 실험 반복, 한 번에 하나씩 바꿔가며 측정. Not for a literature survey (litresearch) or a single eval run."

## browser-drive

"Drive a real browser to navigate, fill, click and extract when the answer only exists in a running page; probes the external driver first and names a blocker rather than substituting a fetch. Use for 'open it in the browser', 'click through', 'fill the form'; 실제 브라우저로, 직접 채워보고, 클릭해서. Not for checking a built interface at several sizes (visual-qa) or summarising a URL."

## comment-checker

"Comment hygiene: remove stale, noisy or narrating comments and keep the ones that carry intent. Use when asked to prune, clean up or check comments or TODOs in code; 주석 정리, 주석 점검, 쓸모없는 주석 제거. Not for writing new docstrings, replying to review comments, or AI bloat in code itself (lit-burnoff)."

## debugging

"Systematic debugging: reproduce, localize, explain the root cause, patch minimally, and verify the real failing surface. Runs a hypothesis-driven loop: form at least 3 hypotheses, investigate, escalate to an oracle triple after 2 failed rounds, confirm the root cause, lock it with a failing test, fix minimally, QA the real surface, scrub artifacts. The actual HOW lives in `references/`; open them. Use for 'debug this', 'why is X not working', 'hanging', 'attach a debugger', 'reverse engineer', 'pwndbg', 'gdb', 'lldb', 'node inspect', 'pdb', 'dlv', 'rust-gdb', 'set a breakpoint', 'trace this bug', 'reproduce and fix', 'silent failure', 'HTTP 200 but empty', 'inspect the binary', 'playwright'; 디버깅해줘, 왜 안 돼, 에러 원인 찾아줘, 버그 잡아줘, 멈춰버려. Not for explaining how a debugger works, writing a bug-report template, or reviewing a diff (review-work)."

## deep-interview

"Socratic interview that turns a vague idea into an execution-ready spec, asking one question at a time until an ambiguity score says it is clear enough to build. Use before planning when the request is broad or underspecified, or the user says 'not sure what I want', 'interview me', 'ask me'; 뭘 만들지 모르겠어, 막연해, 질문하면서 정리해줘. Not for generating options (lit-brainstorm) or attacking a settled plan (lit-crucible)."

## lit-adhd

"After a break, a six-line verdict card for this repo: what changed since your last look, the one thing to do now and exactly what to type, why, what waits next. `lit adhd 자세히` shows the full board; `lit adhd recap [session]` is the session recap (alias: lit-rewind). Use for 'I'm back, where were we'; 자리 비운 사이에 뭐 바뀌었어, 다녀왔는데 지금 상황. Not for a continuation file for the next session (lit-handoff)."

## lit-brainstorm

"Open-ended idea generation: diverge into genuinely different options through several lenses, cluster and score them against stated criteria, converge on a short list with trade-offs, then hand the pick to deep-interview or lit-plan; never implements. Use for 'give me options', 'name this', 'what could we do', 'brainstorm'; 아이디어 좀 내줘, 후보 뽑아줘, 같이 고민해줘. Not for hundreds of ideas from many agents (ultra-brainstorm)."

## lit-burnoff

"lit-burnoff: cleanup workflow for AI-generated bloat, vague wording, fake certainty, overbroad abstractions and unsupported claims across a bounded set of LitClaude files. Locks behaviour with regression/characterization tests FIRST, then runs a categorized, risk-ordered cleanup, then verifies with quality gates and a critical review. Covers 10 slop categories including performance equivalences, needless abstraction and oversized modules. Use when the user asks to 'remove slop', 'clean AI code', 'deslop', or clean up AI-generated patterns from recent changes; 프로젝트 전체 AI 슬롭 정리, AI가 만든 코드 냄새 제거, 장황한 코드 여러 파일 정리. Not for a single file (lit-burnoff-file) or prose (lit-humanizer)."

## lit-burnoff-file

"Remove AI-generated code smells (bloat, needless helpers, vague abstractions, fake certainty) from a SINGLE file while preserving behaviour. Use for 'deslop this file', 'make parser.py less AI-looking'; 이 파일 슬롭 제거, 이 파일 AI 냄새 지워줘. Not for several files or a whole repo (lit-burnoff) or prose (lit-humanizer)."

## lit-code

"lit-code: strict implementation discipline: TDD, typed boundaries, parse-once input, small files and real integration checks. Use when the user asks for code built test-first, with strict types or small modules; 타입 안전하게, 테스트 먼저, 파일 작게, any 없이 코드 짜줘. Not for a quick one-off script, a bug fix (debugging) or a behaviour-preserving restructure (refactor)."

## lit-commit

"lit-commit: commits and git-history work: atomic commits, staging, commit-message style, rebase, squash, fixup/autosquash, blame, bisect, reflog, git log -S/-G, and who wrote or added a line. Use when a task needs a commit or a history question; 커밋해줘, 커밋 메시지 써줘, 누가 언제 추가했는지 git blame. Not for ordinary code edits, explaining git concepts, or reviewing a diff (review-work)."

## lit-comprehend

"Build a self-contained explainer that makes agent-written work understandable: intuition before code, a walk through the change in conceptual order, a micro-world when useful, and a quiz. Use when the user cannot follow a change and wants to understand it ('walk me through', 'help me understand', 'with a quiz'); 이해가 안 돼, 퀴즈까지 포함해서 설명서. Not for a one-line answer, a merge verdict (review-work) or a status card (lit-adhd)."

## lit-crucible

"lit-crucible: adversarial pre-planning: clarifies the brief, pressure-tests risks through independent lanes and hands the surviving constraints to /litclaude:lit-plan, without implementation. Use for 'pressure-test this plan', 'poke holes', 'red-team the design', 'what could kill it'; 허점 찾아줘, 반대 입장에서 공격해 봐, 리스크부터 검증. Not for a settled decision that only needs a plan (lit-plan) or a code review (review-work)."

## lit-hijack

"Port the know-how in someone else's published work (posts, articles, threads, repos, gists, PDFs, transcripts) into your own skill or system, clean-room: provenance, a licence gate, a source-free spec, a separate implementer and parity proof on the real surface. Use for 'hijack this', 'port this technique into my skill'; 포팅해줘, 클린룸으로 다시 구현. Not for a referenced survey (litresearch) or forking a repo."

## lit-humanizer

"Rewrite a Korean or English draft so it reads in the writer's own voice instead of templated model prose, keeping meaning, facts, numbers and uncertainty. Use when asked to polish or de-template a paragraph, email, report or message, or make it sound less AI-written; 내 말투로 다듬어줘, 번역투 빼줘, 자연스럽게 고쳐줘. Not for spelling-only fixes, translation, or AI bloat in code (lit-burnoff)."

## lit-init

"lit-init: initialize a hierarchical AGENTS.md knowledge base for a repository: a root AGENTS.md plus complexity-scored subdirectory files. Use when the user wants to bootstrap or refresh project knowledge for Claude Code, onboard a codebase, generate AGENTS.md/CLAUDE.md guidance, or map an unfamiliar or newly inherited repo ('I just inherited this repo', 'get oriented'); 인수인계받은 프로젝트, 구조 파악해서 AGENTS.md 만들어줘, 에이전트용 안내 파일. Adapted for the Claude Code host: discovery via background explore subagents and the LSP tool, parallel generation via Dynamic workflow. Not for a README (readme-studio) or a language-server setup (lsp-setup)."

## lit-loop

"Evidence-bound LitClaude execution loop that keeps going until the success criteria hold: goal, workflow and worktree bootstrap, RED->GREEN tests, manual QA artifacts, cleanup receipts and continuation. Use for 'keep iterating until it passes', 'loop until CI is clean', 'work on it overnight'; 계속 진행해줘, 통과할 때까지 반복. Not for executing a checked plan file (start-work) or a one-shot change."

## lit-team

"lit-team: Type lit team <goal>; this session becomes the orchestrator and runs the team for you. It picks the distribution (subagents, a Workflow fan-out, herdr panes or git worktrees), writes member briefs into a durable team packet, launches, watches and wakes members, merges and re-verifies their work, and returns one report. Use for team mode or a goal with two or more independent slices; 팀으로 나눠서, 동시에 진행, 워크트리 나눠서 각자 작업. Not for a single one-shot delegation or idea generation (ultra-brainstorm)."

## litgoal

"Set and keep the finish line: durable LitClaude goal state with explicit success criteria, evidence ledgers, checkpoints and status across sessions. Use for 'set a goal', 'goal status', 'add a success criterion'; 목표 설정, 목표 상태 어때, 목표에 기준 추가. Not for brainstorming what the goal should be (lit-brainstorm) or a goal-setting feature in an app."

## litresearch

"Research a question across sources: decompose a research, search or query demand into atomic sub-questions, fan out parallel retrieval swarms via the Workflow tool and litclaude: subagents, chase every lead to primary sources, verify contested claims with code runs or adversarial review, and return a source-grounded synthesis or recommendation with natural references. Includes resilient public-source retrieval lanes with validator-first evidence checks and route traces. Use on an explicit research demand: investigate, survey, find all, map prior art, compare approaches across, landscape, 'with sources', 'deep research', 'litresearch', 'lit search', 'lit query'; 선행 연구 조사, 최신 동향 서베이, 출처 포함해서 정리, 리서치해줘. Not for ordinary Q&A, a one-fact lookup, a single read or search, debugging, single-file edits, or a measured experiment loop (autoresearch)."

## litwork

"LitClaude delivery discipline for shipping verified work end to end: triage, a durable notepad, one step per atomic unit, PIN -> RED -> GREEN -> SURFACE -> CLEAN per criterion, with a real manual-QA artifact and a cleanup receipt; tests alone never prove done. Use when the user types `litwork` or asks to ship, implement or finish something with proof; 끝까지 마무리해줘, 실제 화면에서도 확인, 증거 남기고. Not for read-only reviews (review-work) or explanations."

## lsp

"Use the configured language server for diagnostics, definitions, references, safe renames and post-edit checks. Use for 'find all references to X', 'rename this symbol', 'any type errors after this edit'; 심볼 참조 찾기, 정의 어디 있어, 타입 에러 진단해줘. Not for installing or configuring a server (lsp-setup) or text grep."

## lsp-setup

"Configure a Language Server (LSP) for a specific language so Claude Code tooling (diagnostics, go-to-definition, find-references, rename) works in LitClaude. Use when you need to set up or install a language server, fix 'no LSP server configured' / 'server not installed', choose between servers (basedpyright vs pyright vs ruff), or add a language to plugins/litclaude/.lsp.json; 언어 서버 설치, LSP 설정해줘, gopls 세팅. Routes by file extension to references/<language>/README.md for the server choice, per-OS install commands, the .lsp.json config snippet and troubleshooting. Ships scripts: detect-lsp.ts (scan a project for languages and report each server's install/config status against .lsp.json) and verify-lsp.ts (real diagnostics roundtrip). Covers typescript, python, go, rust, c/c++, java, kotlin, c#/razor, swift, ruby, php, dart, elixir, zig, lua, bash, yaml, terraform, haskell, julia. Not for using an already configured server (lsp)."

## refactor

"Behaviour-preserving refactor: characterize first, split safely, preserve public contracts, and verify through tests plus the real surface. Use for 'refactor', 'split this god class', 'restructure without changing behaviour'; 리팩터링, 기능 바뀌지 않게 파일 나눠줘, 구조만 정리. Not for a new feature, deleting comments (comment-checker) or AI bloat (lit-burnoff)."

## review-work

"Review a patch, diff, branch or plan in named lanes (scope, tests and evidence, package, security, real-surface readiness) and report findings first with file:line references; fixes come after. Use when asked whether changes are correct, risky or safe to merge; 리뷰해줘, 머지해도 되는지, PR 위험한 데 있는지. Not for proofreading prose (lit-humanizer) or pressure-testing an idea (lit-crucible)."

## structural-search

"Search or rewrite source by syntax shape rather than bytes: locate calls, declarations, imports and control flow by tree structure, then preview and apply codemods; verifies the engine before trusting it. Use when a text search would over- or under-match ('every call to X with ...', 'match by syntax'); 구조적으로 찾아서 바꿔줘, if 문 안의 if 찾아줘. Not for references to a symbol (lsp) or plain string search."

## ultra-brainstorm

"Wide ideation at scale: asks how many cheap idea agents to launch (100 or more), shows the cost first, fans them out, has reducers cluster and a judge score the ideas, then shows the sorted top list; never implements. Use for 'hundreds of ideas', 'a swarm of idea agents'; 에이전트 많이 풀어서 아이디어 대량으로. Not for a handful of options (lit-brainstorm)."

## wikify

"Maintain a task-local Claude Code wiki and reviewed product-local knowledge: capture, link, query and review notes with inert sources and explicit locality. Use for 'add this to our knowledge wiki', 'build a wiki from my notes'; 위키로 정리, 지식 위키에서 찾아줘. Not for Wikipedia lookups or AGENTS.md guidance (lit-init)."

## Same-name stubs (shortened in 1.1.0)

### frontend-ui-ux

"Moved: frontend-ui-ux builds and inspects web interfaces (pages, screens, dashboards, design systems; polish, audit, harden), now in the `design` plugin of the wjgoarxiv-skills marketplace. Use to build, design or restyle a UI; 화면 디자인, 랜딩 페이지, 대시보드 UI. Loads Skill(design:frontend-ui-ux) when installed, else gives the install line. Not for checking a built page (visual-qa)."

### visual-qa

"Moved: visual-qa checks an interface that is already built (states at several viewport sizes, screenshots, an evidence manifest, named blockers) and now ships as the `design` plugin of the wjgoarxiv-skills marketplace. Use for 'check my page at mobile and desktop', 'screenshot what is broken'; 모바일에서 깨지는지 스크린샷으로 확인, 시각적으로 검수. Loads Skill(design:visual-qa) when installed; otherwise gives the install line. Not for building or restyling (frontend-ui-ux)."

### lit-diagram-drawer

"Moved: lit-diagram-drawer draws conceptual diagrams (architecture, workflow, system map, data model, timeline) and now ships as the `figures` plugin of the wjgoarxiv-skills marketplace. Use for 'draw an architecture diagram', 'flowchart'; 다이어그램, 구성도, 도식, 개념도 그려줘. Loads Skill(figures:lit-diagram-drawer) when installed; otherwise gives the install line. Not for equipment drawings (lit-schematic) or data plots (lit-scientific-visualization)."

### lit-schematic

"Moved: lit-schematic draws physical schematics (P&ID, PFD, BFD, equipment layout, apparatus figure, isometric cutaway) and now ships as the `figures` plugin of the wjgoarxiv-skills marketplace. Use for 'draw a P&ID', 'apparatus figure'; 공정도, 계장도, 모식도, 장치도 그려줘. Loads Skill(figures:lit-schematic) when installed; otherwise gives the install line. Not for conceptual diagrams (lit-diagram-drawer) or data plots (lit-scientific-visualization)."

### lit-scientific-visualization

"Moved: lit-scientific-visualization makes publication plots of measured data and now ships as the `figures` plugin of the wjgoarxiv-skills marketplace. Use for 'plot this data', 'publication figure'; 그래프 그려줘, 논문용 그림. Loads Skill(figures:lit-scientific-visualization) when installed; otherwise gives the install line. Not for conceptual diagrams (lit-diagram-drawer) or equipment drawings (lit-schematic)."

### lit-docx

"Moved: lit-docx builds finished Word documents (report, memo, proposal, manuscript) and now ships as the `documents` plugin of the wjgoarxiv-skills marketplace. Use for 'write a report as a Word file', '.docx'; 보고서, 기획서, 제안서 작성, 워드로 정리. Loads Skill(documents:lit-docx) when installed; otherwise gives the install line. Not for slides (lit-pptx) or spreadsheets (lit-xlsx)."

### lit-pptx

"Moved: lit-pptx builds finished PowerPoint decks (.pptx, slides, keynote-style talks) and now ships as the `decks` plugin of the wjgoarxiv-skills marketplace. Use for 'make a deck', 'slides for my talk'; 발표자료, 슬라이드, PPT 만들어줘. Loads Skill(decks:lit-pptx) when installed; otherwise gives the install line. Not for a Word report (lit-docx) or a single diagram (lit-diagram-drawer)."

### lit-xlsx

"Pointer: lit-xlsx builds Excel workbooks with live formulas (models, budgets, report tables, KPI dashboards) and ships as the `sheets` plugin of the wjgoarxiv-skills marketplace. Use for 'make an xlsx report', 'excel', 'spreadsheet'; 엑셀로 정리해줘, 스프레드시트, 표 계산. Loads Skill(sheets:lit-xlsx) when installed; otherwise gives the install line. Not for Word reports (lit-docx) or slides (lit-pptx)."

### lit-typographic-motion

"Moved: lit-typographic-motion directs short films (kinetic type, lyric videos, title sequences, cover loops), now in the `video-covers` plugin of wjgoarxiv-skills. Use for kinetic type videos and README cover loops; 모션 그래픽, 가사 영상, 루프 커버 영상. Loads Skill(video-covers:lit-typographic-motion) when installed, else gives the install line. Not for edits."

### readme-studio

"Moved: readme-studio builds factual project READMEs with inspected covers, outlined typography and local motion, and now ships as the `video-covers` plugin of the wjgoarxiv-skills marketplace. Use for 'write a README with a cover', 'redo the README'; README 커버 만들어줘, 공개 전에 README 정리. Loads Skill(video-covers:readme-studio) when installed; otherwise gives the install line. Not for a one-line README fix or a landing page (frontend-ui-ux)."
