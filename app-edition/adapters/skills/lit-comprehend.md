## In the Claude app

- Chat and Duet: explain the work in this conversation and the files the user shared, then write the one-file explainer in the code sandbox and hand it over as a download. The checker (scripts/verify-explainer.mjs, path relative to this SKILL.md) runs in the sandbox when node is there; otherwise check its list by hand and say so.
- Cowork: with a folder, read the real diff and plan files there, and save the explainer outside the project tree or in a folder the user names. Never save it inside the repository's tracked files.
- Not here: no litgoal or start-work ledgers on disk, and no home-folder output path. Scope comes from the user's words or from what the conversation built.
