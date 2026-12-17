## In the Claude app

A cleanup is only safe when tests lock the behaviour first, so what you can run decides how far you go.

- Chat and Duet: the scope is the files the user pastes or attaches, since there is no branch to diff. When you cannot run their tests, the skill's own rule applies: give a findings report with the slop you found and make no edits.
- Cowork: with a git folder, take the branch diff against the main branch as the scope, get a green test run first, then clean file by file and run the tests again after each file. Edit only files in the folder.
- Not here: Claude Code's hooks and its LitClaude-specific hotspot check. Nothing records the cleanup for you, so list each change and the passing test output in the reply.
