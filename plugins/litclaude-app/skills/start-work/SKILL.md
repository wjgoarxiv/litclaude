---
name: start-work
description: "Run an approved plan row by row, tick each row and show each check's output. Use when the message says lit start work and a plan exists in the conversation or the shared folder."
---

## In the Claude app

- Chat and Duet: the plan is the text in the conversation. Work its rows in order, run each row's check, show the output, then post the plan again with that row ticked. A plan that does not exist yet is written first, and the user says go before row 1.
- Cowork: the plan can be a file in the shared folder; tick rows by editing it. Independent rows can go to lit-executor agents. Commits happen only with a git folder, a plan line that allows them and the user's yes in this conversation.
- Not here: no guard checks the calls, no run state is kept, no steps are parked for later and no turn is forced to continue. Ask the user before every step that leaves the conversation or the folder, and wait for the answer.

# Start Work

Use this skill when the user wants an approved plan carried out. The plan is the source of truth: its checkboxes are the progress record, and you keep that record honest by ticking a row only after its check has run and you have shown the output.

litgoal sets and keeps the finish line; lit-loop and start-work run toward it. When a goal ledger exists, the plan's rows are the steps toward its criteria, and the ledger stays the record of whether the finish line was reached.

## How approval works here

The app has no guard that checks calls, no run state that is kept for you, and no step that stops a turn from ending. Three things replace them.

1. **The user's word starts the run.** A message that names a plan (pasted in the conversation, or a file in the Cowork folder) and asks you to run it is the approval to do the plan's rows. If no plan is visible, say so and ask for it; do not invent one. If the user gave only a brief, write a short plan in the reply (an objective line, one `- [ ] N. title` row per deliverable in order, and a `## Done when` check), ask "start?", and wait for the go before row 1.
2. **You are the only check on your own calls.** Before any step that leaves the conversation or the Cowork folder, ask the user and wait for the answer. That covers a push, a publish, a tag, a version bump, a registry write, a message or email sent, a post, a deletion outside the folder, a purchase, a payment, a login, anything that touches credentials, and any call to a service the plan does not name. Local work inside the conversation's code sandbox or the folder named in the plan needs no question.
3. **Secrets and settings are off limits.** Do not read or write key files, environment files, password stores, tokens, or the user's app and tool settings. If a row needs one, mark the row `BLOCKED: <reason>` and move on.

## Commits

A commit happens only when all three are true: the folder is a git repository, the plan has a line `Run charter: commit on <branch> in <repo>` (or the user told you this turn to commit), and the user said yes to committing in this conversation. Then show `git status --short` and `git diff --stat` first, stage files by name, write the message in the repository's own style with no attribution lines, and show `git log -1 --oneline` afterwards. Never amend, skip checks, or commit on a different branch. A push, tag, publish or version bump is always the user's explicit say, asked for as its own step.

## The rows

The open top-level checkboxes (`- [ ] 1. title`) are the work. Nested acceptance lines are not tasks. How to do the rows, in what order and grouping, is your call, except that a row waits for the rows it depends on.

For each row:

1. Say which row you are on, in one line.
2. Do the row. Keep to the files and actions it names; unrelated changes in the folder belong to someone else.
3. Run its acceptance check, or the default check when it has none: the deliverable works the way a person would use it, and its own tests pass.
4. Show the check's real output, trimmed to the lines that matter. A claim with no output is not a result.
5. Tick the row. In chat, post the plan again with the row ticked. In Cowork, edit the plan file in place.
6. Clean up what the row created for testing, and say so.

A row you cannot do without the user, or that keeps failing the same way, gets a `BLOCKED: <reason>` line under it, and you go on to the next row. A row nothing the user could say would unblock gets `IMPOSSIBLE: <reason>`. Tell the user which rows are waiting and what each one needs, then stop when only such rows remain.

A reviewer is worth its cost when a row is marked risky or touches security, accounts, secrets, data migrations or a release surface. In Cowork, use review-work or a verifier agent that did not write the change. In chat, do a separate review pass and say it was done by the same model.

## Parallel work

In Cowork, independent rows that touch different files can go to lit-executor agents. Start a child assignment with `TASK:` and give it `DELIVERABLE`, `SCOPE`, `VERIFY` (the exact check and where to put its result) and a scratch folder of its own. Claim a child ran only after the tool returned, and read its deliverable yourself before ticking the row. In chat and Duet agents are ignored, so do the rows one after another and say so.

## After a break

When the conversation is resumed, the plan and the ticks say where the run stands. In Cowork, also read `git status --short` when the folder is a repository. Files you did not make belong to someone else; leave them alone.

## Finishing

When every top-level row is ticked, run the plan's full check once with no skipped tests and no new expected-failure markers, and run its `## Done when` check. Show both outputs. Fix any gap they reveal and run them again. Then say in the final reply what changed, what is still waiting on the user, and whether a commit, tag, publish or version bump happened (none did unless one did).

## Stop rules

- Stop when the plan is malformed or contradicts the current state of the folder. Record the contradiction and the next step you would take, and ask. A plain checklist is not malformed; it gets the default check per row.
- Do not claim an agent, a tool or a sandbox capability works until the call succeeded.
- Do not redesign or rescope the plan unless fresh evidence shows a blocker or stale state. Show the evidence and the change you propose, and wait for the user's word.
- Do not stop to ask about work that needs no question. Ask only at the boundaries listed above.
