## In the Claude app

A refactor must keep behaviour the same, so the first thing to settle is how you will know that. The phases stay in order on every surface.

- Chat and Duet: work on the code the user pastes or attaches, in small steps, each shown as a before and after. Without a test runner, ask for the tests or write characterization tests as code blocks, and say which commands the user should run between steps.
- Cowork: with a project folder, edit files in small steps and run the project's tests and type checks after each step. The structural-search skill helps find every use of a shape in the folder. Commit only when the user asks.
- Not here: Claude Code's LSP tools for rename, references and diagnostics. Use search and careful reading to find every call site, and list them before you change a symbol.
