## In the Claude app

- Chat and Duet: the run folder lives in the code sandbox and lasts one conversation. The helper script runs there with a path relative to this SKILL.md (scripts/hijack.mjs). It captures public pages only when the sandbox allows network; otherwise the user pastes or uploads the sources. Deliver the finished spec and the new skill text as files in the reply.
- Cowork: the run folder can sit in the shared folder after the user says yes, and the build step can use a git worktree of the target when the folder is a repository. Lanes run as agents when they are callable.
- Not here: no prompt route injects anything for you, and no claude -p runs for parity. Prove parity by running old and new skill text on the same held-out prompt in two fresh conversations or tasks and saving both outputs.
