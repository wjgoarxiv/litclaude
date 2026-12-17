## In the Claude app

This skill cleans exactly one file, so it needs the file itself and a way to tell that behaviour stayed the same.

- Chat and Duet: the user pastes or attaches the one file. Return the cleaned file and the change report in the reply, and say plainly that behaviour was not run when you had no way to run their tests.
- Cowork: with a project folder, edit the named file in place, run the tests that cover it before and after, and show both results. Ask which file when more than one is named.
- Not here: Claude Code's hooks. Nothing blocks a risky edit for you, so keep to the skill's safety rules and skip any change you cannot justify from the file alone.
