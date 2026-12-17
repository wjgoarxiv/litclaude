# LitClaude App privacy policy

LitClaude App collects, stores and sends no data. It is a set of written instructions (skills, commands and agent
descriptions) that Claude reads inside your own Claude account. It has no server, no analytics, no telemetry and no
network calls of its own, and its authors receive nothing about you or your conversations.

In Cowork it also runs two small hooks inside your Cowork session. One reads the message you send to pick the
matching skill; the other adds a fixed note when a session starts. They write no files, keep nothing, start no
programs and send nothing anywhere. Chat and Duet do not run them. The files in `hooks/lib` are an unchanged copy of
the Claude Code matcher; some of their functions read settings or write a note file, but the two hooks never call
them.

What you type and what Claude produces while a LitClaude skill is in use are handled by Claude under your account's
own terms and privacy settings, exactly as in any other conversation.

Questions: open an issue at https://github.com/wjgoarxiv/litclaude/issues.

LitClaude App 개인정보 처리방침: LitClaude App은 어떤 데이터도 모으거나 저장하거나 보내지 않습니다. 서버, 분석,
원격 측정, 자체 네트워크 호출이 없으며, 만든 사람은 사용자나 대화에 관한 어떤 정보도 받지 않습니다. Cowork에서만
작은 훅 두 개가 돌며, 보낸 메시지를 읽어 맞는 스킬을 고르거나 고정된 안내를 붙일 뿐 파일을 쓰거나 무엇을 보내지 않습니다.
`hooks/lib`는 Claude Code 매처를 그대로 복사한 것이고, 그 안의 설정 읽기·파일 쓰기 함수는 이 훅들이 부르지 않습니다.
