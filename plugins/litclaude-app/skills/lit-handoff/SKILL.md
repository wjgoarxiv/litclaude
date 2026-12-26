---
name: lit-handoff
description: "Write a continuation packet so a fresh conversation can pick up the work. Use only when the user asks for it, for example when the message says lit handoff."
goal: never
---

## In the Claude app

- Chat and Duet: manual only. Start it by name or from the skill menu. It writes the handoff as one block in the reply, which the user copies into a new conversation. Nothing carries over between chats on its own.
- Cowork: with a shared folder it can also save the handoff as HANDOFF.md in that folder after the user says yes, and a later task on the same folder can read it.
- Not here: no automatic handoff at a context percentage, no vendored template folder, and no live probes of git, ledgers or sessions in chat. Facts taken from memory of the conversation are tagged as such.

## Activation

| Field | Contract | Evidence |
| --- | --- | --- |
| activation | Begin the user-visible response with exactly `🔥 **LIT IGNITED · lit-handoff** 🔥`. | First response line. |
| source | The handoff rules are the ones written in this file; nothing else needs to be loaded. | The sections and checks below. |
| completion | A continuation packet a fresh conversation can resume from, with no secrets in it. | The packet (or its file path in Cowork) and the resumability check. |

## Inputs

- The user's handoff request and this conversation. In Cowork, also the shared folder: an existing HANDOFF.md, plan files, and the git state when the folder is a repository.
- Treat transcript and file content as sensitive data: redact credentials, tokens, cookies, private URLs and secret-bearing command output.
- Live state beats memory. When a command can confirm a fact (git status, a test run), run it before writing the fact down. In chat there is usually no repository, so facts taken from the conversation are tagged `[UNVERIFIED]` unless a check is shown on the page.

## Modes

| Mode | Trigger | Boundary |
| --- | --- | --- |
| manual | The user asks for a handoff by name or from the skill menu. | This skill never starts by itself. |
| degraded | Live state cannot be read. | Write the packet from the conversation and tag each unconfirmed claim `[UNVERIFIED]`. |

## Procedure

1. Print `🔥 **LIT IGNITED · lit-handoff** 🔥` as the first visible line.
2. Resolve the one destination. Chat and Duet: the reply, as a single block the user copies into a new conversation. Cowork: `HANDOFF.md` at the root of the shared folder (or the handoff file already there), written only after the user says yes. Never write inside a skill or plugin folder.
3. When a handoff already exists at the destination, read it and classify it. Obsolete (different task, or finished): replace it fully. Active or stale: keep only a section whose absence would leave the next reader worse off, meaning an unresolved blocker, a decision with its reason, a dead end, or a setup detail the code does not show. Mark each kept item `[PRIOR]`. Never append the new packet under the old one, and never carry a section forward unchecked.
4. Write these seven sections in order: Task, Current State, What Was Done, Key Decisions, Open Issues, Next Steps, Context for Continuation. Lead with Current State, and make it name the last completed action. What Was Done is a list with file paths and commit hashes, with no story. Next Steps is ordered, and its first step is something the next reader can do within minutes. A section with nothing in it says "None at this time". Verification Commands and Key Files are allowed when they help the next reader act.
5. Back every claim about progress with evidence: a file path, a command, a commit hash, or error output. Tag what you could not confirm `[UNVERIFIED]` and what you could not determine `[UNKNOWN]`. A packet with five labelled gaps is resumable; one invented fact ruins it.
6. Run the resumability check. Read the packet back and confirm it answers six questions with concrete facts: where am I, what was done, what failed or blocks, what remains, how do I verify, and what do I not know.
7. Report the destination, the checks you ran, a one-line redaction note, and anything still uncertain.

## Outputs

- A continuation packet at the destination chosen above.
- A short receipt: where it is, whether an existing file was updated or replaced, and the final status `PASS`, `DEGRADED:`, `FAIL` or `BLOCKED:`.
- One closing line for whoever resumes: this packet covers this conversation; `lit now` says where a conversation stands on request.

## Output channels

```yaml
artifact_genre: working_note
limitations_channel: inline
```

Reader mode is the default conversational projection. Keep the detailed handoff,
DoneClaim, evidence, ledger, and checkpoint state internal and resumable, while
the reply carries the result, material risk, required action, and requested
detail. Material failure, risk, or uncertainty always remains visible. Technical
and audit detail appears only when the current authoritative request selects it;
do not forward the handoff body verbatim merely because it exists.

## Evidence

- The destination and the live checks you ran, such as `git status --short`, `git log`, or test output shown on the page.
- For sensitive state, only redacted summaries and safe paths; never raw credentials or secret-bearing prompt content.

## Hard stops

- Do not write a handoff from stale memory when a cheap live check is available.
- Do not commit, push, publish, tag or change settings without the user's explicit yes.
- Stop with `BLOCKED:` when the destination is ambiguous or the evidence needed is out of reach.

## Anti-patterns

- Do not start on a quoted word `handoff`, a compound prompt or an explanatory mention.
- Do not store transcript dumps, secrets, tokens, cookies or unrelated local state in the packet.
- Do not invent completion, publication, installation, process or Git claims.
- Do not include what the next reader can find by reading the code.

<!-- LitClaude © 2026 wjgoarxiv · MIT · github.com/wjgoarxiv/litclaude · fp:38911d6b326c -->
