---
name: litgoal
description: "Goal ledger: one outcome, checkable criteria, evidence for each criterion, re-read before claiming done. Use when the message says lit goal, or when a goal has to be tracked across a long piece of work."
---

## In the Claude app

- Chat and Duet: the goal ledger is a markdown block kept in the conversation. Post it when the goal is set and post the updated block after every criterion changes. Re-read it in full before saying the goal is met.
- Cowork: the same ledger can also live in a file named litgoal.md in the shared folder, saved after the user says yes and re-read at the start of each task.
- Not here: no goal files the system keeps, no automatic loop that stops a session from ending, no native goal command, and no timers. The user decides when to continue.

# Litgoal

litgoal sets the finish line and keeps it honest. It binds one outcome, breaks it into criteria that anyone can check, records the evidence for each criterion, and refuses to call the goal done until every criterion has passing evidence that was re-read in this turn. lit-loop and start-work do the work toward the goal; litgoal says what done means.

In the Claude app the ledger is a markdown block that you keep. Nothing else remembers it.

- In chat and Duet the ledger lives in the conversation. Post it when you create it, post the updated block after every change, and post the whole block again before the final claim. If the conversation is getting long, repost it early so it stays near the end of the page.
- In Cowork, also save the ledger as `litgoal.md` in the shared folder after the user says yes, and read that file at the start of each task. Edit the file in place; never keep two ledgers for one goal.
- Files made in chat last one conversation. Say so once when you create the ledger, and offer the block as text the user can keep.

## The ledger

```markdown
## Goal
Objective: <one outcome in one sentence>
Non-goals and limits: <what stays untouched>
State: active | blocked | needs user decision | complete

| id | Criterion (scenario) | Real surface | Evidence expected | Status | Evidence seen |
| --- | --- | --- | --- | --- | --- |
| c1 | ... | ... | ... | pending | |

Unknowns: (kind, text, how to check it, open or closed)
Steering notes: (what changed, the evidence for it, the next action)
Checkpoint: (one line: where this stands and the next action)
```

Status is `pending`, `pass`, `fail`, `blocked` or `stale`. Replace every angle-bracket part with real text before posting.

## Binding the goal

1. Read what exists first: the user's request, a plan in the conversation, and in Cowork any `litgoal.md`, `HANDOFF.md` or plan file in the folder.
2. Bind exactly one outcome-shaped objective. If the user gives three goals, ask which one first, or make the other two non-goals.
3. Do not start work while the objective, its limits or its evidence surface is ambiguous. Ask the one question that resolves it, or record a blocker.
4. Never open a second ledger for the same objective because the old one is inconvenient. Update it, or record a steering note.

## Criteria

Each criterion has an id, a scenario, the exact evidence that would prove it, a pass or fail boundary, the failure cases worth probing, and the real surface where it is checked. Tests are supporting evidence. For anything a person will use, the criterion passes only when the thing was used the way the person uses it.

Real surfaces in the app: run the code in the code sandbox and read its output; open the produced file and read it; for a page or document, render or open it when a tool allows that; for a spreadsheet, recalculate and read the cells. When no tool can reach the surface, the criterion is `blocked`, with the reason. A criterion never passes on a claim that the check would have worked.

## Working one criterion at a time

1. Plan: re-read the criterion, the earlier evidence and the blockers.
2. Pin: when changing existing behaviour, capture how it behaves now.
3. Red: make the check fail first, or reproduce the gap.
4. Green: make the smallest change that satisfies the criterion.
5. Surface: run the real-surface check and read the output.
6. Capture: put the command or action and the observed result into the ledger row. Short quotes of real output beat summaries.
7. Clean: remove what the check created, such as temp files, test records or sample data, and say so in the row.
8. Record: set the row to `pass`, `fail` or `blocked`, then post the ledger.

Do not batch unrelated criteria. If the work shows the goal itself was wrong, write a steering note with the evidence and the next action, and tell the user; do not rewrite the criteria silently.

## Evidence freshness

A check that passed earlier proves nothing about a file that changed afterwards. When a file, input or document a passing criterion depended on changes, set that row to `stale` and run its check again. Review evidence belongs to the version that was reviewed; name that version in the row.

## Unknowns

Track unknowns as they appear, not only while planning:

| Kind | Meaning | Needs |
| --- | --- | --- |
| KK | a known fact | where it is stated |
| KU | a question you can check yourself | the check to run |
| UK | something only the user can answer | ask the user |
| UU | an unknown that surfaced mid-work | the check to run |

An open critical unknown blocks completion. A UK unknown ends the turn with a plain question to the user and the state `needs user decision`; more work cannot answer it.

## Final gate

Say the goal is complete only after all of this holds in the same turn:

1. Every criterion row is `pass` and none is `stale`; you re-read each row's evidence just now.
2. The targeted checks for the changed behaviour pass, and you can show their output.
3. Anything broad or risky had a review with no blocking finding (lit-loop's review step, or review-work).
4. Every temporary thing a check created is gone, and the ledger says so.
5. No critical unknown is open.
6. Any commit, send, publish or other step that leaves the conversation or the folder happened only because the user asked for that exact step.

Then post the final ledger with State `complete` and a two-line summary in reader mode: the result and the one risk or action that matters.

## Stop rules

Stop and show the state when all criteria pass, when the same criterion fails three times for the same cause, when five rounds on one goal still leave criteria open, when a safety boundary appears (destructive step, secret, outward step nobody approved), or when access, credentials or a decision are missing. Leftover temporary things mean `blocked`, never `pass`.

## Next time

There are no timers or stored goals in the app. End a long goal with the checkpoint line (where it stands, the next action) so the user can paste the ledger into a new conversation or, in Cowork, open `litgoal.md` and carry on.
