## In the Claude app

Debugging here works from what you can see and run in this conversation, so check first which of the two you have.

- Chat and Duet: reason from the error text, logs and code the user pastes or attaches. Run a reproduction only when the code sandbox is available, and say once when you could only read. Skip the debugger and reverse-engineering tool references (Ghidra, pwntools, pwndbg, Playwright CLI) unless the user brings their output.
- Cowork: with a project folder, read the code, run the failing command, capture its output and run it again after the fix. Keep the reproduction as a small file in the folder when the user wants it kept.
- Not here: Claude Code's hooks, status line and start-work guard. Nothing watches the fix for you, so show the passing output in the reply before you call it fixed.
