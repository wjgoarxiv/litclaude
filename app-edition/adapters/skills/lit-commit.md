## In the Claude app

- Chat and Duet: there is usually no repository to touch, so this skill answers git questions from pasted output and drafts commit messages and a commit plan in the dominant style of the log the user shows. It runs no git command that changes anything.
- Cowork: with a git folder it follows the full body: read status, diff and log first, group changes into atomic commits, and commit only after the user says yes to that exact operation.
- Not here: no push, tag, publish, force-push or history rewrite without a fresh yes for that operation, and no guard that blocks such a call. Check the branch and the worktree before every write.
