## In the Claude app

The language rules and the test-first loop apply everywhere. What differs is whether you can write files and run the tests.

- Chat and Duet: write the failing test and the code as code blocks in the reply, one small unit at a time, following the matching language reference. When you cannot run them, give the exact commands for the user to run and say the result is unchecked.
- Cowork: with a project folder, write the tests and code into files, run the project's own test, type and lint commands in the code sandbox, and show their output before saying the work is done.
- Not here: Claude Code's LSP tools, hooks, MCP helpers and plugin-editing sections. Use search and careful reading in place of the LSP, and treat the plugin-surface sections as background only.
