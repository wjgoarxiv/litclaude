# LitClaude Hooks

LitClaude hooks translate the LitClaude prompt workflow into Claude Code hook
events while keeping execution local and bounded.

## #contract.activation

```yaml
contract_schema_version: litclaude.llm-contract.v1
artifact_type: hook-doc
surface: Claude Code plugin hooks
runtime: plugins/litclaude/bin/litclaude-hook.js
registration: plugins/litclaude/hooks/hooks.json
settings_activation: global Claude settings.json enabledPlugins entry for litclaude@litclaude-ai
events: [SessionStart, UserPromptSubmit, PreToolUse, PostToolUse, PostToolUseFailure, PreCompact, Notification, Stop, SubagentStart, SubagentStop, SessionEnd]
verdicts: [PASS, FAIL, BLOCKED]
```

| Hook contract field | LLM-facing rule | Runtime evidence |
| --- | --- | --- |
| activation | UserPromptSubmit may add contract context, not execute prompt text. | Hook JSON `additionalContext`. |
| route safety | Slash commands stay on Claude Code's native command surface. | Near-miss and code-span hook fixtures. |
| completion | Hook edits require direct fixture output plus plugin validation. | `node plugins/litclaude/bin/litclaude-hook.js ...`, `npm run validate:plugin`. |

## #contract.inputs

- Hook stdin JSON from Claude Code, including `hook_event_name`, `prompt`, `cwd`, `transcript_path`, tool metadata, and optional native-goal state.
- Repo-local command/SKILL/agent contracts using the same `litclaude.llm-contract.v1` vocabulary.
- Runtime capability facts for native `/goal`, `Workflow`, `EnterWorktree`, agent teams, MCP, and LSP as observed in the active Claude Code session.

## #contract.mode_matrix

| Event or route | Contract mode | Hard boundary |
| --- | --- | --- |
| `SessionStart` | rules discovery and static injection | Adds context and, when `source: compact`, durably reserves bounded rule re-injection after clearing the session dedup set. |
| `UserPromptSubmit` | route classifier, static-rule straggler lane, and explicit resume gate | Prompt routing adds guidance. Static-rule delivery may update rule dedup state; the exact start-work resume route may also mutate code-owned lifecycle state. |
| `PreToolUse` | bounded-authority and humanizer pre-write enforcement | Allows normal Claude permission handling only for classified, authorized action/root pairs; denies supported reader-facing text writes when new prose has a block-tier finding. |
| `PostToolUse` | conditional post-edit routing, dynamic rule injection, and document humanizer check | Names only the checks the edit earned and only the rules whose globs matched. It rechecks successfully created DOCX/PPTX/PDF files when a supported tool or successful Bash output supplies a path; findings ask for revision without claiming rollback or completion. |
| `PreCompact` | handoff save before compaction | Writes `.litclaude/auto-handoff/precompact-<session>.md` and prints one short instruction line; never blocks compaction, exits 0 on every failure. |
| `Notification` | opt-in park ping fallback | With the `park_ping` option on, emits one `terminalSequence` for a parked start-work step not pinged yet; approves nothing, silent otherwise. |
| `Stop` | lit-plan and interface-probe gates, start-work continuation, then litgoal autoloop gate | Root-session and progress-bound; no unbounded loop. |
| `SubagentStart` / `SubagentStop` | lane identity observation | Records the root session, child lane, and Claude-owned worktree without emitting child continuation. |
| `SessionEnd` | root-session receipt | Records the observed end, marks the session's workflow stack `endedAt` so other sessions' cards drop its row, and emits no continuation. |

## #contract.procedure

1. Parse stdin JSON; malformed input returns a controlled error.
2. Classify only explicit LitClaude triggers outside code spans, closed backtick or tilde code fences, slash mentions, and diagnostic literal prompts. Text outside a closed fence and intentionally unclosed fence content remains eligible.
3. Return contract vocabulary with route, Skill, mode, evidence, and hard-stop guidance.
4. Preserve prompt text as inert data; emit redacted summaries and stable route strings only.
5. Prove changes with targeted hook fixtures, route tests, and plugin validation before claiming readiness.

## #contract.outputs

- Claude Code hook JSON containing `continue: true`, `hookSpecificOutput.hookEventName`, and route-specific `additionalContext`.
- Optional `systemMessage` for the once-per-session mark and active route ignition marks.
- A block-tier humanizer finding denies a supported reader-facing text write in `PreToolUse`; `PostToolUse` `additionalContext` reports advisory or fail-open notes and findings from supported DOCX/PPTX/PDF checks after creation, without claiming rollback.
- `BLOCKED:` text for a longer natural-language start-work phrasing, unavailable native goal binding, disabled Dynamic workflow, or gated agent-team setup.
- Unavailable native goal binding on lit-loop, litgoal, litwork and workflow routes also includes `READY_TO_PASTE` and one bounded `/goal` command for the user to copy, paste, and send; the hook never enters or submits it. lit-plan carries none.

## #contract.evidence

- Direct fixture command: `node plugins/litclaude/bin/litclaude-hook.js user-prompt-submit < fixtures/hooks/user-prompt-litwork.json`.
- Route tests in `test/hooks.test.mjs` for positive routes, near-misses, degraded goal guidance, and unsafe prompt text.
- Real plugin surface checks: `npm run validate:plugin`, `npm run doctor`, scanner, and payload guard when hook payload changes.

## #contract.hard_stops

- Do not echo dangerous prompt substrings, secrets, or command text into hook output.
- Do not claim native `/goal`, Dynamic workflow, EnterWorktree, MCP, LSP, or agent-team success unless Claude Code exposes and confirms that surface.
- Prompt route classification does not mutate host settings, registries, or remote state. The static-rule lane may write only project-local `.litclaude/rules/session-<id>.json` dedup state, and the exact trusted start-work resume route may mutate only code-owned schema-3 lifecycle state after identity checks.

## #contract.anti_patterns

- Do not convert a natural-language trigger into a hidden slash-command dispatch.
- Do not treat a hook context injection as proof that a Skill, agent, Workflow, or `/goal` actually ran.
- Do not broaden route detection to substrings, code blocks, command mentions, or documentation examples.
- Do not replace Claude Code plugin terminology with another harness's routing model.

## Hook Events

The plugin declares these events in `plugins/litclaude/hooks/hooks.json`. Claude Code
loads that manifest only when install has enabled `litclaude@litclaude-ai` in the global
Claude `settings.json` `enabledPlugins` map. The hook runner itself does not edit those
settings. Separately, installer permission modes mutate global Claude settings
`permissions.allow` and `permissions.deny`, preserve pre-existing entries, track only
entries LitClaude inserted, and remove only those tracked entries on mode change or
uninstall.

For `SessionStart` with `source: compact`, the **2-per-session** budget reservation must
be durably persisted before static rule text is emitted. A failed reservation keeps the hook alive
for diagnostics but does not re-inject rules as if a budget unit had been reserved.
Reservation uses a per-session exclusive filesystem lock around strict state read,
increment, fsynced temporary write, atomic rename, and directory fsync where supported. Known
unsupported directory-sync errors preserve portability; genuine I/O failures report an
uncertain reservation, while renamed state still suppresses duplicate emission. Genuinely
missing state may initialize at count 0. Existing malformed, unreadable, oversized, symlinked,
or otherwise uncertain state fails closed without replacement. Lock uncertainty also fails
closed; ordinary owners remove their lock artifact, and only a stale valid nonce/PID owner
whose process is no longer alive may be replaced through a fenced takeover. Live or malformed
incumbents are not silently removed. Claude Code does not collect model context from its
`PostCompact` stdout, so LitClaude does not register that event; the legacy runner is a
silent no-op for callers that still invoke it directly. `PreCompact` is registered: its plain stdout
becomes instructions for the compaction summary.

| Event | Runner | Purpose |
| --- | --- | --- |
| `SessionStart` | `plugins/litclaude/bin/litclaude-hook.js session-start` | Runs the bounded foreground automatic-update barrier on a fresh session (or starts the detached version-cache refresh when the cache is stale), discovers repo-local rule files, names the newest valid `plans/<slug>.md`, and on `source: compact` spends one of two durable re-injection reservations at reduced caps and, with automatic handoff on, reloads the fresh handoff once. |
| `UserPromptSubmit` | `plugins/litclaude/bin/litclaude-hook.js user-prompt-submit` | Detects prompt routes and injects workflow context; independently delivers static rules not already recorded for this session; answers the exact prompts `lit-handoff auto on <percent>`, `lit-handoff auto off` and `lit-handoff auto status` by changing or reporting the automatic handoff setting; answers a whole-prompt `lit invite [@<github-id>]` itself and blocks the turn (see [Invite](#invite-lit-invite)); turns a whole-prompt `lit prune` into one report-only turn over a read-only report (see [Prune](#prune-lit-prune)). |
| `PreToolUse` | `plugins/litclaude/bin/litclaude-guard.js pre-tool-use` | Enforces semantic action/root grants before Write, Edit, MultiEdit, NotebookEdit, Bash, Agent, and bounded read tools execute; denies supported reader-facing text writes with a humanizer block-tier finding. |
| `PostToolUse` | `plugins/litclaude/bin/litclaude-hook.js post-tool-use` | Moves the LIT card's stage record on from what the tool did (plan saved, task checked, lit-loop step, a reviewer's verdict from an `Agent` result). Names the post-edit checks the edit actually earned, injects any glob-scoped rule matching the edited paths, and checks successfully created DOCX/PPTX/PDF files for humanizer findings, including paths reported by Bash output. |
| `PostToolUseFailure` | `plugins/litclaude/bin/litclaude-hook.js post-tool-use-failure` | For a Bash command that exits non-zero, such as a bare failing `npm test`, moves the LIT card's lit-loop map from what the command wrote and from its failing test run, which never counts as VERIFY. Nothing else runs on a failed tool. |
| `PreCompact` | `plugins/litclaude/bin/litclaude-hook.js pre-compact` | Saves a handoff before every compaction, manual or automatic, unless `LITCLAUDE_PRECOMPACT_HANDOFF=0`: the plan's row state and `git status`, written by the hook itself without a model turn. Answers with one short line naming the current plan row, which Claude Code adds to its summary instructions. See [Save before every compaction](#save-before-every-compaction). |
| `Notification` | `plugins/litclaude/bin/litclaude-hook.js notification` | Matcher `permission_prompt`, `idle_prompt`, `agent_needs_input`. Only with the `park_ping` plugin option on: pings once for a parked start-work step that has not been pinged yet. See [Ping when a step parks](#ping-when-a-step-parks). |
| `Stop` | `plugins/litclaude/bin/litclaude-hook.js stop` | Holds a lit-plan turn with no persisted plan and a lit workflow turn that edited interface files without a clean interface-probe run (each at most twice per turn), emits bounded start-work continuation on new progress, otherwise applies the opt-in litgoal autoloop gate, and last of all, with automatic handoff on, blocks once per crossing of the chosen percent to have the handoff written. |
| `SubagentStart` | `plugins/litclaude/bin/litclaude-hook.js subagent-start` | Registers child-lane and Claude-owned worktree identity. |
| `SubagentStop` | `plugins/litclaude/bin/litclaude-hook.js subagent-stop` | Finalizes the lane without child continuation, and gives a background review-work reviewer's verdict to the LIT card's stage record. |
| `SessionEnd` | `plugins/litclaude/bin/litclaude-hook.js session-end` | Records root-session end without blocking Claude. |

### Changed-text humanizer guard

`PreToolUse` checks every supported reader-facing text write in `Write`, `Edit`,
and `MultiEdit`; it does not depend on a loaded skill or declared artifact genre.
Path extensions and README-family names determine whether the target is supported
reader-facing text. The guard ignores paths outside the current working root and
internal paths such as plans, evidence, handoffs, ledgers, and tool-state directories.

The guard compares submitted text with the prior text when the host provides it
or the existing file can be read safely, then scans the added or changed lines.
It excludes quoted user text and fenced code. A block-tier finding denies the
pre-write operation and asks for a rewrite; a warn-tier finding adds advisory
context and leaves the write allowed. A clean result adds no extra message.

After a successful tool call, `PostToolUse` checks newly created DOCX, PPTX, and
PDF files. It uses paths reported by document-aware tools or extracted from
successful Bash output; the `stdout` and `stderr` streams can report the new
document path. It reads the created file through a bounded stable-file check
before extracting text. DOCX/PPTX extraction uses the bundled helper. PDF
text extraction depends on `pdftotext`; without it the guard reports a
limitation. A block-tier result arrives after file creation, so it cannot deny
or roll back that operation; it asks the model to revise and rebuild. Warn-tier
results remain advisory.

The guard fails open when inputs, diffs, files, extraction, or the detector
exceed supported bounds or cannot be checked safely. It adds a visible one-line
note explaining that the check was skipped and the write was allowed. The
pre-write path accepts at most 16 paths, 512 KiB per file, and 2 MiB in
aggregate; the post-create path checks at most two documents and 8 MiB in total.
The direct driver and regression fixtures live in
`test/deliverable-hedge-guard.test.mjs` and `test/lit-humanizer-hook.test.mjs`.

### Cross-session plan discovery

The scaffold writer remains the only plan write surface. It writes through a same-directory
temporary file, fsyncs the file, and commits atomically. A new target uses a no-clobber
create step. Existing no-op, `--reset`, `--force`, hand-edit, and symlink checks remain in
force. A slug-scoped lock serializes paired writers. A concurrent writer fails closed instead
of replacing an in-flight pair. A failed paired write removes only files created by that
invocation. Temporary files and lock files are verified after cleanup. Residue is reported
on the write error instead of being hidden.

`SessionStart` and the non-resume `$start-work` prompt routes perform discovery only. The
resolver walks upward from the hook `cwd` to the nearest project marker. It never crosses that
boundary. Without a project marker, the supplied `cwd` is the boundary. It returns a path
relative to the supplied `cwd`, so a nested hook receives a usable `../plans/<slug>.md` path.
It rejects symlinked parents and directories. It ignores symlinked files, unreadable or
changing entries, files over 256 KiB, and plans that fail the scaffold's canonical
`checkPlanStructure()` check. An unfilled or stale scaffold therefore stays silent. The
notice does not echo plan text, create `.litclaude` lifecycle state, or grant start-work
authority. The exact resume route remains the only lifecycle mutation path. `--check` uses
the same bounded, no-follow regular-file read boundary.

Node's path-based `rename()` has no compare-and-swap primitive. The writer therefore combines
the slug lock with parent and target identity checks before and after the commit. A
non-cooperating process can still race the final path operation. The writer reports a changed
identity and fails closed when it observes that race. It does not claim an atomic
compare-and-swap guarantee that Node's standard library does not provide.

### Foreground automatic-update barrier

The SessionStart hook waits for one bounded automatic-update transaction when a
fresh product-owned cache entry names a newer strict stable package version. The
transaction uses a separate install lock, credential-free npm environment, exact
`npm exec --yes --package @litfamily/litclaude@<version> -- litclaude-ai` arguments, a backup/journal,
post-install doctor, and rollback before the hook emits its rules context. The
same lane is available to interactive TTY `install`, `update`, and `doctor`
commands. `--no-auto-update`, `LITCLAUDE_NO_AUTO_UPDATE`,
`NO_UPDATE_NOTIFIER`, and `LITCLAUDE_NO_UPDATE_CHECK` disable it. CI, JSON,
dry-run, non-TTY management commands, import, and tool surfaces remain no-op;
the host-owned SessionStart hook is the lifecycle exception to the TTY check.

SessionStart also keeps that cache fresh. When the cache is missing or older than
24 hours, and no attempt was recorded in the last 24 hours, the hook records the
attempt and starts a detached child
(`plugins/litclaude/lib/automatic-update-refresh.mjs`) that makes one GET for the
package's latest version, with a 3-second limit, no redirect and a 64 KiB cap. The
hook does not wait for it. The child writes `latest.json` only if its attempt still
owns the cache, and never installs anything. A cache file that is not LitClaude's own record, such as another package's, is left untouched; the next fresh session applies the
version through the transaction above. The request goes to the registry in
`npm_config_registry` when that is a plain origin, the same registry the install
uses, and to `registry.npmjs.org` otherwise. Every opt-out above stops the request
too. Offline, the attempt fails quietly and the next try waits a day.

Before installing, the hook reads `installed_plugins.json` under the Claude home. If
the registered LitClaude version is already the cached version or newer, it skips the
install. A long-lived Claude Code process keeps running the hook from the version
folder it started with, so without this check every new session in that process
would install the same version again. The hook also skips a version whose latest receipt
under `update-notifier/automatic/` is `rolled-back` or `failed` and less than 24 hours old,
so a version that just failed is retried once a day, not on every session. A newer version
is tried at once.

When the refresh child learns of a version newer than the one the session runs, it also
downloads that version with `npm cache add`, with the same HOME and the same empty npmrc
the install uses, so both read one npm cache. The package is about 18 MB. Over a 500 kB/s
link a cold download alone outlasts the 30-second install limit, and the install then rolls
back and waits a day; with the tarball already cached, the install only unpacks it. The
download has a 10-minute limit, nothing waits for it, and it records `prefetch-finished` in
`journal.jsonl`. If it has not finished, the install downloads the package as before.

An update takes three sessions: one learns of the version, the next installs it, and the
one after that is the first to run it, because Claude Code keeps running the plugin folder a
session started with. The first session that runs the installed version writes
`firstSessionAt` into the receipt.

`litclaude doctor` (and `--dry-run doctor`) reports this as `AUTO_UPDATE:` lines, read from
files only:

| Line | Meaning |
|---|---|
| `AUTO_UPDATE: installed <new>, running <old>: takes effect in the next session` | The receipt names the install and no session has run it yet. |
| `AUTO_UPDATE: running <new> since <time>` | A session has started on the installed version. |
| `AUTO_UPDATE: <version> was not applied (<status> at <time>)` | The last attempt rolled back or failed. |
| `AUTO_UPDATE_CHECK:` | The last registry answer and when the next check may run. |
| `AUTO_UPDATE_REMEDY: <cause>: <remedy>` | One row per cause that applies. |
| `AUTO_UPDATE_LIMIT:` | The doctor cannot see which version an open session has loaded. |

| Cause | When | Remedy |
|---|---|---|
| `next-session` | installed, not yet run | Start a new Claude Code session. |
| `offline` | the last registry check got no answer | Check the network or `npm_config_registry`, or update by hand. |
| `backoff` | the target failed less than 24 hours ago | Wait for the time shown, or update by hand. |
| `install-timeout` | npm did not finish in 30 seconds | Update by hand; it has no time limit. |
| `ownership-conflict` | the install met a file LitClaude did not write | Update by hand to see the path, move the file aside, retry. |
| `install-failed` | npm or the post-install doctor failed | Update by hand to see the error. |
| `rollback-failed` | the old install could not be restored | Update by hand before relying on the install. |
| `opted-out` | one of the opt-out names is set | Unset it, or update by hand after a release. |
| `directory-source` | the marketplace is a local directory | Informational: Claude Code does not update it, so this hook is the only automatic path. |

"Update by hand" is `npx @litfamily/litclaude@latest update`.

## Automatic handoff

Automatic handoff is off until the user picks a percent. It has no built-in percent. The installer's
**Auto handoff** dial (or `install --auto-handoff <percent|off>`, or `config autoHandoff <percent|off>`) saves one
for every project as `autoHandoff` in `<litHome>/config.json`: a whole number from 1 to 99, or `"off"`. A value
that is neither, a file that is not JSON, larger than 64 KB or a symbolic link, is ignored. A project's setting
comes from the exact prompts `lit-handoff auto on <percent>` (with `compact`
added at the end it also turns the compaction switch on), `lit-handoff auto compact off`,
`lit-handoff auto off` and `lit-handoff auto status` (the prompt hook answers them with one
line and starts no workflow), or from the environment:

| Variable | Meaning |
| --- | --- |
| `LITCLAUDE_AUTO_HANDOFF` | `1` turns it on, `0` keeps it off whatever was saved. Any other value is treated as off and the doctor says so. |
| `LITCLAUDE_AUTO_HANDOFF_PERCENT` | The percent, a whole number from 1 to 99. It wins over the saved percent. A value outside that range, or an on flag with no percent anywhere, leaves the feature off and adds a doctor warning. |
| `LITCLAUDE_AUTO_HANDOFF_COMPACT` | `1` turns the compaction switch on, `0` keeps it off whatever was saved; it has an effect only while automatic handoff is on. Any other value is treated as off and the doctor says so. |
| `LITCLAUDE_AUTO_HANDOFF_WINDOW` | The model's context window in tokens. Only needed when the LitClaude status line is not installed: the Stop hook then turns the last assistant usage in the transcript into a percent. Without a window and without the status line the percent is unknown and nothing happens. |

`lit-handoff auto on` with no number reuses the last percent the user saved in the project, then the
installer's percent, and asks for one when neither exists. `off` keeps the saved percent. A route with an
invalid percent changes nothing and says so.

The order is the environment, then what the project's `settings.json` says (`enabled` true or false, so a typed
`off` is a choice and a missing file is not), then the installer's value. The Stop hook, the status line, the
LitClaude mod (`lib/mod/state.mjs` reads `config.json` through its guarded reader), `lit-handoff auto status`
and the doctor all read it through `pickAutoHandoff` in `lib/mod/compact.mjs`. `lit-handoff auto compact off`
writes no `enabled` key into a project that never chose, so it does not hide the installer's value.

The pieces, in the order they run:

1. The status line (`plugins/litclaude/bin/litclaude-hud.js`) writes the session's
   `context_window.used_percentage` and the window it counts against to
   `.litclaude/auto-handoff/context-<session>.json` after each refresh, only while the feature is on.
   It shows `handoff@<percent>%`, or `handoff ⚠` when the setting was asked for but is invalid.
2. The `Stop` hook runs this check after every other gate allowed the stop, and never when
   `stop_hook_active` is set, so it cannot loop. When the percent is at or above the chosen
   one and this session's crossing is unspent, it records the crossing in
   `.litclaude/auto-handoff/session-<session>.json` first (a folder it cannot write means no
   block) and then returns a block reason. The reason tells the model to read the bundled
   `vendor/handoff/SKILL.md` and follow it (the lit-handoff skill cannot be invoked by a hook,
   because it is marked `disable-model-invocation: true`), to write the line
   `Auto-handoff id: <id>` into the handoff file, and to end with the single line
   `Handoff saved. Run /compact now.` (with the compaction switch on, the self-starting line
   `Handoff saved. Compaction starts by itself once this session is idle and no subagent is running; /compact still works by hand.`
   instead), then not to start any other work. While a start-work run or an active lit-loop (litgoal) goal of
   the session is still going, the directive never says to stop the work: with the switch on it ends the turn on
   `Handoff saved. Compaction starts by itself once this session is idle and no subagent is running, then the run resumes from the handoff; /compact still works by hand.`
   and leaves the next row to the resume turn of step 3; with the switch off it writes
   `Handoff saved; carrying on with the run. /compact works by hand, and the handoff is reloaded after any compaction.`
   and continues the current row. The start-work continuation runs before this check, so the handoff only takes a
   stop the run itself let through. A reading below the chosen percent re-arms the crossing,
   so the next rise past it fires again.
3. A hook cannot start a compaction. By default the user runs `/compact`; with the compaction
   switch on, the LitClaude mod (`hooks/lit-mod.mjs`) does it: at its idle tick (1.5 seconds after a
   main turn ends) it reads `settings.json`, `session-<session>.json`, this session's
   `compact-<session>.json` and the handoff file, and `compactStep` (`lib/mod/compact.mjs`) answers
   `fire`, `hold:<reason>` or `spent`. It fires only when the switch is on, this session's crossing is
   pending, no record exists for the crossing's id yet, a `.handoff/HANDOFF.md` or `HANDOFF.md` that
   carries the crossing's id and is newer than the crossing exists, no turn is running and no subagent is
   running (an idle teammate does not count; a start-work run by itself never holds it). Held for running
   subagents, it toasts once per crossing `Handoff saved. Compaction waits until the 2 running subagents finish;
   /compact works by hand.` with the real count. It writes `{ nonce, state: "fired" }` to `compact-<session>.json`
   first, then calls the host's `$.session.compact({ instructions })` once, the instructions being one
   sentence that names the handoff file. A resolved call records `compacted` (with `resume`) and toasts one line.
   When a start-work run of the session is active and not waiting on the user, or a lit-loop goal is active, the
   mod then calls `$.prompt.submit({ text })` once, the text being `resumePrompt` (read the handoff, continue the
   current row): Claude Code starts that turn once the session is idle, so the run goes on with no keystroke. The
   record already names the crossing, so the resume turn's own idle never resumes again; a refused prompt toasts
   one line saying to type `continue`. Without an active run or goal nothing is submitted. A
   `{ skip }` answer records `skipped` with its reason, and a rejection (the host refuses the call in a
   headless `-p` session, or while a turn runs; an older host has no such call) records `failed` with
   the first line of the message. Those two show the reminder line once, and a crossing with a record is
   never tried again. While no handoff file with the crossing's id is found (the model wrote it
   somewhere the walk does not look, or never wrote it), while a turn or a lane is still running,
   or once the crossing is more than six hours old, nothing happens: no call, no record and no toast,
   and the closing line's `/compact` is the only prompt. Everything stays best effort: the Stop hook's directive then names the compaction
   in its closing line (`Handoff saved. Compaction starts by itself once this session is idle and no
   subagent is running; /compact still works by hand.`) and the reload in step 4 is the same either way.
   The doctor's `Auto-handoff resume:` line says where no resume can happen: a headless `-p` session (Claude
   Code refuses the compaction call there) and a Claude Code without mods or `$.prompt.submit`. Without the
   switch, Claude Code can still compact on its own: its `CLAUDE_AUTOCOMPACT_PCT_OVERRIDE` variable (1 to 100)
   lowers the percent of the auto-compact window at which it does, and
   `CLAUDE_CODE_AUTO_COMPACT_WINDOW` (100000 to 1000000) sets that window. The doctor warns when
   the override is at or below the chosen percent. Claude Code 2.1.336 and later count the percent against the
   auto-compact window, and so does the percent chosen here: at 39% with a 400k window the handoff fires near 156k
   tokens. The status line names that window after the percent (`72%/400k`).
4. On `SessionStart` with `source: compact`, the hook reloads the handoff once for the session
   that fired. It looks for `.handoff/HANDOFF.md` and `HANDOFF.md` from the session's
   working directory up to the project state root, and accepts a regular, non-symlink file of at
   most 256 KiB that was modified after the trigger and contains that trigger's id line. The
   context then holds the path and the first 4,000 characters, marked as data. Another
   session, an older file, a file without the id, a trigger more than six hours old, and a
   second compaction all get no digest; when the trigger is pending and no file qualifies, one line says
   that nothing was reloaded. The stored percent is cleared at the same time, so the pre-compaction
   reading cannot keep the crossing spent.

`litclaude doctor` prints `Auto-handoff: off` or `Auto-handoff: on at <percent>%` for the
project it runs in, with `(install default)` when the installer's value decides and
`(this project; install default is ...)` or `(environment; ...)` when something above it overrides a saved one, and, with the compaction switch on, a line `Auto-handoff compaction: on (...)`
that says how to turn it off and that a headless session falls back to the reminder. The model still has to follow the block reason to write the file; the hook
can require nothing more than that.

### Save before every compaction

Separate from the percent feature above, and on by default. Claude Code runs the `PreCompact` hook
before every compaction, whether the user typed `/compact` or the host started it. LitClaude's
`pre-compact` runner then writes `.litclaude/auto-handoff/precompact-<session>.md` itself, with no
model turn and no setting to pick: the plan file in use (the running start-work plan, else the newest
valid `plans/<slug>.md`), how many rows are done, the current and next row, rows waiting on the user,
and `git status --short --branch` (at most 25 lines). It also writes `precompact-<session>.json`, the
record that makes the reload happen once.

The runner prints one plain line on stdout (about 200 characters, never more than 600), for example
`LitClaude saved a handoff at .litclaude/auto-handoff/precompact-<session>.md. In the summary keep the plan plans/x.md, its 2 of 8 rows done, and the current row "3. ...". Do not redo rows that are already ticked.`
Claude Code adds that line to the instructions for the summary. The hook never blocks compaction:
a state folder it cannot write (a symlinked `.litclaude`, say), a missing plan or a git failure
leaves out that part, and the exit code is always 0.

On `SessionStart` with `source: compact` the same session gets the file back once: its first 4,000
characters, marked as data, with its path. A record older than six hours, another session's file,
and a second compaction get nothing. When the percent feature also fired, both reloads appear.

`LITCLAUDE_PRECOMPACT_HANDOFF=0` turns the whole save off (put it in the `env` block of Claude Code's
`settings.json` to make it stick). Any other value leaves it on. `litclaude doctor` prints
`Pre-compaction handoff: on` or `off`.

### Ping when a step parks

start-work keeps going when it parks a call (a path outside the plan's scope, say), so a user who
walked away learns about it only when they look again. The `park_ping` plugin option (on by
default; change it in `/plugin` → LitClaude → configure, which saves it under `pluginConfigs` in your
user settings) sends one terminal notification instead. Claude Code reads it to the hook as
`CLAUDE_PLUGIN_OPTION_PARK_PING`.

- `on`: an OSC 9 notification. `osc777`: the OSC 777 form, for terminals that read only that one.
  `off` (or anything else) sends nothing.
- The `PreToolUse` runner adds a `terminalSequence` to the denial of a call parked for the first
  time, for example `LitClaude start-work: a parked step waits on you: npm publish. The run goes on;
  answer when it wraps up with lit approve, lit deny or lit skip-row.` Claude Code writes it to the
  terminal for the hook. A retry of the same call carries none.
- The `Notification` runner (on `permission_prompt`, `idle_prompt` or `agent_needs_input`) pings
  only for a parked step that was never pinged, such as one parked before the option was turned on.
- Each step is pinged once. Its id goes into `.litclaude/shown/ledger.jsonl` as a hash before the
  sequence is returned; when that record cannot be written there is no ping.
- The ping approves nothing. The step stays parked until you type `lit approve` (or `lit approve x`
  for a push, publish, tag or bump), `lit deny` or `lit skip-row`.

Claude Code emits `terminalSequence` in an interactive session only (not with `-p` or the SDK).
Inside tmux the notification reaches your own terminal only with `set -g allow-passthrough on`.

## The LIT band (Claude Code mod)

From Claude Code 2.1.287 a plugin can ship a mod: a hooks module that draws inside Claude Code
itself. LitClaude's is `plugins/litclaude/hooks/lit-mod.mjs`, named under `modules` in
`hooks/hooks.json` next to the settings hooks above. It installs with the plugin and needs no
setup. The status line stays as it is; the band adds a live layer above the prompt.

From the first prompt to the end of the session a LIT card sits above the prompt. It keeps the
same five rows whether LitClaude is working or idle (thread rows, below, are the one addition),
and takes the status line's accent
(`LITCLAUDE_HUD_ACCENT`, read from the installed status line command), so the card and the
status line read as one family:

```
╭─ [🔥 LIT] · start-work ───────────────────────────────── WORK ● ─╮
│ interview ✓ ━━ plan ✓ ━━ [work 3/7] ━━ review · ── done ·  1 lane │
│ └ task 3/7 ███░░░░░ · next ▸ 4. README demo        - Bash · 0:12 │
│ skills [start-work] [lit-plan]                                    │
╰─ ctx 42% ▰▰▱▱▱ · 5h 31% · 1w 12% · git main ─────────────────────╯
```

The brackets stand for the ends of filled pills: rounded caps where the terminal can draw
them, with the context gauge rounded in the same five cells, and one cell of the pill's colour with `basic`. The gauge moves
at every percent: the cell being filled brightens toward its colour, and between the round caps it also fills in eighths of a cell. The brand is a Tokyo Night pill from cyan to red with tone-on-tone letters, and the card shows no version; the
current stage runs from violet to the accent, the skills of this request are pills on the accent with dark text, and skills from earlier
requests are muted grey pills.

- The top edge names the discipline the prompt hook ignited (the last one, dimmed, while the
  session is idle; `ready` before any) and, on the right, the current stage: `WORK ●`, `RED ●`,
  `idle`, or `DONE ✓` during the finish. While a subagent is still running the card stays at
  work (`LIVE ●` when no stage is current) and never reads `DONE`, even after the main turn ended.
- The second row is the workflow map: where the session stands in its LIT family
  (`lib/mod/workflow.mjs`). The main chain is `interview › plan › work n/m › review › done`
  (litgoal criteria and autoresearch iterations ride the work stage); litresearch is
  `decompose › wave n › expand › verify › synthesis`; a lit-loop criterion cycles
  `PIN › RED › GREEN › VERIFY › REVIEW › RECORD` (SURFACE shows on VERIFY, CLEAN on RECORD).
  Done stages carry `✓` in a colour graded along the rail from flame orange through pink to the
  accent, the current stage is a pill, the stages ahead are dim `name ·`. The rail into the
  current stage is solid `━`; the rail leaving it fills with the stage's count and, while
  LitClaude works, carries a bright head; the rails ahead are dim `─`. On its right the row keeps
  the live subagents (`● 2 lanes`), the autoloop count and its time left, and `ctx 76% → 80%` when
  the context nears the auto-handoff percent. A session no family places (a lit-docx request, a
  fresh session) keeps the old `PLAN ━━ WORK ━━ REVIEW` track there.
- When more than one thread is live (the session's stack frames, its running subagents, its
  background shells and monitors, and another session of this project whose stack moved in the
  last 15 minutes and whose SessionEnd has not marked it ended), rows under the detail row list them, one each: name, stage, a `▉▉░░ k/n`
  gauge and `running`, `paused`, `blocked`, `idle` (a teammate waiting for a message) or
  `done`. A child hangs under its paused parent with `└─`, parallel lanes and tasks sit under a fork line (`┬ 3 lanes in parallel`,
  `┬ 2 lanes · 1 task in parallel`) with `├─`/`└─`, a background task is marked `$` (shell) or
  `~` (monitor) with its kind as its stage, and another session is marked
  `· other session <id>`. At most four rows show, with `+N more` on the last; the active frame
  and its parents are never cut, and under a deeper chain three rows are still kept for lanes
  and tasks (lanes first). The rows stay reserved while more than one thread is live, so
  the card does not change height as lanes come and go. The desktop SVG card draws the same
  rows and grows by them.
- Each row's `k/n` comes from the first source that knows it. A frame: the count it recorded
  (`litclaude-ai workflow-stage --n --total`), the start-work run it drives, the checkboxes of
  the plan it works from (a saved lit-plan hands its plan to the lit-loop or start-work that
  follows), the open litgoal criteria for a loop, and for the frame on top the main loop's own
  TodoWrite or task list. A subagent: its own TodoWrite or task list, else the tool calls it has
  finished, the last tool and how long it has run, beside an indeterminate pulse when no total
  is known (`━━━━━ 7 steps · 4m · last: Edit README.md`; the desktop card counts steps by tens
  past ten so its drawing does not reload on every call). A gauge is drawn only when both
  numbers are known; no row ever shows a question-mark count. A task the main loop assigns to a
  lane by `owner` counts toward that lane. Only statuses are kept, never a todo's or a task's
  text. A background task shows the pulse and how long it has run. It ends with its task notification (read
  for the task's id and status only), a TaskStop, a monitor's own deadline, or after 12 hours
  with no ending seen. Its command is never shown.
- A plan's count also says how many of its open rows are marked `BLOCKED` or `IMPOSSIBLE`
  (`3/22 · 18 blocked`). That number always belongs to the same reading of the plan as the count
  beside it, and while there are such rows a run whose plan is known is counted from the plan
  file as it stands. A narrow card drops the fact before the count or the next task's title loses room.
- The stage comes from the session's workflow stack when it has a fresh frame, and otherwise
  from the newest of the ignited discipline and a LitClaude skill this request fired; with none
  of those, from the state that says work is under way.
  The detail comes from files LitClaude already writes: the deep-interview state
  (`round 3/12 · ambiguity 42% → 20%`), the lit-plan draft's approval gate (`drafting`,
  `awaiting approval`), the start-work plan's tasks and next task, the litgoal criteria and the
  litresearch session folder (`wave-*.md`, `verify-*.md`, `SYNTHESIS.md`). What no file
  records goes into the session's workflow stack, `.litclaude/workflow-stack/<session>.json`,
  which LitClaude's hooks keep moving without the model's help. The prompt and PreToolUse hooks
  push a frame when a discipline starts. A discipline asked for in the middle of another pauses
  it as a side frame, keeping its stage and count; a successor in the main chain (plan after
  interview, work after plan, review after work) or anything after a finished frame replaces it;
  asking for a skill already on the stack resumes its frame; `lit new` starts over; read-only
  disciplines (lit-comprehend, lit-handoff, lit-adhd) change nothing; a finished side frame hands
  the session back to the frame under it. Each session has its own
  file, at most three frames deep. A record from before the stack is read only while the
  session has no stack file. PostToolUse checks the plan stage when lit-plan saves
  `plans/<slug>.md` (`plan ✓`, detail `plan saved`), counts the tasks each time the active
  start-work plan is edited (`work 1/2`), and steps a lit-loop criterion to RED when a test
  file is written, GREEN when the code changes after it, VERIFY when the tests run and RECORD
  when `litgoal record-evidence` runs. For review-work, PreToolUse marks a lane running when a
  prompt titled `Review lane: <lane>.` is spawned (or, at the review stage, when the Agent
  description names a lane), and the lane's `verdict:` line, read by PostToolUse for a
  foreground reviewer and by SubagentStop for a background one, marks it passed or failed. A
  background lane ends with no last message at SubagentStop, so the hook reads its verdict from
  the `SubagentHandback` call at the end of its transcript (re-reading for up to 3 s, since the
  host can flush that entry just after the stop), and takes the lane from the prompt's first
  line when the prompt has no `Review lane:` title and that lane is already marked. Each stack
  move holds the stack's lock, so lanes that stop together keep every verdict. The card names the lanes `goal`, `quality`, `security`, `qa` and `context`
  (review-work's scope/diff, package/payload, security/provenance, tests/evidence and
  real-surface/docs lanes); five passes finish the review. The hooks keep only the stage, the
  lane, the counts and a project-relative plan name, never another path, a command or a prompt. The model can still refine the top frame
  with `litclaude-ai workflow-stage <family> <stage> [--n --total --unit --verdict
  name=pass|fail|pending|running]` for what the hooks cannot see: a lane run without a child
  agent, a loop step such as SURFACE, an autoresearch iteration, the crucible verdict. Another
  session's record is ignored and a source older than six hours no longer counts.
- The third row is the detail line: `└` and the current stage's detail (a pink-to-cyan bar for a
  count, the lane verdicts as `✓`, `✗`, `●` while a reviewer runs, or `·`, the next task), and on the right the live step,
  the tool the main loop is running and for how long (`- Bash · 0:12`, `thinking` between tool
  calls). The step shows the tool's name and its clock only, never its arguments, command,
  prompt or paths.
- The fourth row shows each LitFamily skill that fired as a pill: a Skill tool call naming a LitClaude
  skill, a typed `/litclaude:<name>` or `/litclaude-app:<name>`, or bare `lit` routing seen through the ignition record.
  A skill fired in the current request is bright, with a short light passing over its name as
  it arrives; when the turn completes it dims into the `recent` list, and a new firing brightens
  it again. Chips follow a dim `skills` label; those that do not fit collapse into a muted `+N`. Skills of other plugins never get a chip.
  With no chip yet, the row shows the next task while work runs (when the detail line does not),
  or how to start (`lit <task>`) while idle.
- The bottom edge carries the live figures from the status line: context fill, the five-hour
  and weekly rate windows and the Git branch (read from `HEAD`, across a linked worktree).
- A notice takes the chips row for a few seconds, with a toast, when a gate fires: lit-plan not
  saved, interface probe pending or failed, context near the auto-handoff percent,
  auto-handoff fired. The completion moment takes it when the last task is checked, the work
  completes or the goal is met: a light passes over the brand, embers scatter, and `COMPLETE`
  shows for about a second.
- Amber or red when something needs attention: a running, pending or waiting lane quiet for more
  than 10 minutes turns the border amber, draws its row `! … blocked` and puts `⚠ <lane> quiet for
  12m` on the bottom edge. A teammate the host lists as idle has finished its turn and waits for a
  message, so it is never called quiet: its row reads `- <name> ━━━━━ idle · 3 steps · last:
  SendMessage`, dim, with a still pulse and no clock. A failed interface probe
  turns it red. Otherwise the border is a calm, dim accent while idle and the full accent while
  LIT is active, a step above the accent and breathing brighter toward white every 2.4 s.
- Running lanes show on the map row's right as a dot each, the count and the longest lane's clock
  (`●● 2 lanes 1:07`); an idle teammate's dot is dim and adds no time to the clock. While they run a light walks across the dots (they breathe under
  `subtle`), so the card moves while the main turn waits for them.

A toast in the top-right corner says when the LIT status really changes: a discipline starts or
switches (`lit-plan started`, `lit-plan → start-work`), the workflow stage moves (`stage ·
GREEN`), a goal is set or met, a lane starts or finishes (`lane started · review`, `2 lanes
finished`). The gate notices above use the same toasts. The mod compares each refresh with the
last status it saw, so a refresh that changes nothing raises nothing, and what was already there
when the session opened is not announced. At most one toast shows every three seconds; changes in
between wait and arrive together as one line, and a chain of switches shows only its two ends.

Subagents and teammates come from Claude Code's agent list. A workflow script's agents never
appear there, so the mod also records every agent at `agent.spawn` and counts it until that
agent's own `turn.complete` arrives. A subagent's turn ending does not end the main turn: the
chips of the current request stay bright until the main turn completes. An agent the list shows
as ended stops counting at once. One the list shows as running stays on the card however quiet it
is (it turns amber as above). A workflow agent the list never shows stops counting once it has
been quiet for 30 minutes with no tool call in flight, so a crashed or lost agent cannot hold the
card at work while one inside a long build still counts.

The card is the terminal's width up to 120 columns and every row is fitted to it, with Hangul and
emoji counted as two cells. Nothing wraps: on a narrow terminal the Git branch goes first, then
the weekly and five-hour windows, the lanes and the autoloop count. The map drops its rails, then
shortens the names (`int ✓ pla ✓ [wor 3/7] rev ·`), then shows only the current stage and its
neighbours; the review verdicts shorten to three letters and then to their marks.

The spinner gains ` · <discipline> · n/m` after its ellipsis. `/lit-evidence` opens a pane with
three tabs (keys `1`, `2`, `3`): the goal's criteria with their last evidence, blockers and the
newest litgoal ledger entries; the lanes; and the gates.

Motion: entrances pop in 60 ms apart with a slight overshoot (160 ms each), fills and colour
changes ease in and out (300 ms and 140 ms), notices slide in over 220 ms and leave over 150 ms,
a chip's arrival light runs 400 ms (a plain fade under `subtle`, nothing under `off`), and the
finish lasts at most 1.2 s. While LitClaude is at work the card keeps moving so you can tell it
is active at a glance: the LIT pill, in the Tokyo Night colours from cyan to red, breathes brighter every 2.4 s, a light sweeps
across the current stage and this request's skill chips every 1.8 s, a bright head runs the rail
leaving the current stage every 1.4 s, the count bar's head shimmers, and a comet runs along the
top rule and back along the bottom one every 2.6 s. Under `subtle` only the breathing stays; under `off` nothing moves. An
idle card holds still. On a card at least 90 columns wide a half-sunk sun stands in the last three body rows, with
stars around it and a sea of `~ - .` along the chips row (`lib/mod/sunset.mjs`). The sun's light ripples, the sea
runs outward from it, the stars twinkle and a shooting star passes every nine seconds. The scene only uses cells
that hold no text, and the sun leaves while a notice, `COMPLETE` or a long line needs its place. The invited card's
scene moves with its glint. `NO_COLOR` draws none of it. The band's `Client` element animates on Claude Code's frame clock, every
33 ms while a transition plays and every 66 ms during work, once a second while only a clock (the
step's or the lanes') moves, including under `off`, and stops its timer once the card is idle and
settled. In Claude
Code 2.1.292 a terminal row whose only change is a non-ASCII glyph is not repainted, so every
moving part changes ASCII text or colour: bar cells are coloured spaces, the sea, the stars and the embers are ASCII, the sun moves by colour alone,
a chip's light moves over its ASCII name, the map's `━` and `─` cells move by colour alone, the
step's spinner (`- \ | /`) and clock are ASCII, and a glyph swaps only together with its words.

The desktop app's Code tab, and the other surfaces that are not a terminal, draw a mod's `Text` in
a proportional font and cut each span to the cells it was laid out for, so the card above comes
apart there. On those surfaces the mod draws the same five rows as one `Svg` element instead
(`lib/mod/svg-card.mjs`): monospace text placed by counted cells, real pills and a rounded border
that runs from pink through violet to the accent (amber while it waits on you, red or amber for a
warning). `lib/mod/svg-sunset.mjs` draws the sunset behind the words: a half-sunk sun with dark
slits and a soft glow, its reflection on a layered sea, stars, and the border lit under the sun.
Every word and pill is measured first; a sun, star or wave is drawn only where none of them is, and
on a crowded card the sun gets smaller, steps aside, sinks to its rim or is left out. Gauges have
round ends. It shows the settled state, with no entrances or crossfades. While LitClaude works it moves with
SMIL animation inside the drawing, which runs in the image the surface draws it as: the
pill and the border breathe and the step's spinner turns, and on `full` a light crosses the
current stage and the current chips, a head runs the rail leaving it, the count bar's head
shimmers, a comet runs around the border, the sea and the reflection move, the stars twinkle and a
shooting star passes; `subtle` and an idle card hold the sunset still; what breathes, sweeps or shuttles eases in and out,
and the spinner, the comet and the drifting sparks keep an even pace. An idle card is a still
image. The app loads each new drawing from scratch and restarts its animation, so this card names
the running tool without its clock and shows the loop round without its countdown, and each new
drawing is composed at the session clock: every loop opens where the drawing before it had
reached, so a change of tool does not jump the comet or the breathing back to a start. The card is
not drawn with `isInteractive`: the desktop draws that as a sandboxed frame, which loads a whole
document for each new drawing and shows nothing meanwhile, so the card blinked on every change. An
image is up within a frame, and a redraw with nothing new keeps the very same source. It is redrawn only when something you would
notice changes, such as the stage, the tool, a skill, a usage figure or the goal. While the card
shows in a terminal and the app at once, the terminal's loop countdown waits for such
a change too; its step and lane clocks keep counting on their own.

Options, in `/config` under LitClaude (stored in `pluginConfigs` in `~/.claude/settings.json`,
which the terminal and the desktop app's Code tab both read). The installer writes each default
you have not set, so the desktop app, which has no editor for them, starts with all six;
`litclaude-ai config` prints them and `litclaude-ai config <option> <value>` changes one.
Uninstall removes only the defaults it wrote that are still unchanged.

| Option | Values | Default |
| --- | --- | --- |
| `motion` | `full`, `subtle` (no overshoot, shimmer, embers, sweep or comet, shorter; the LIT pill still breathes during work and the sunset holds still), `off` (final frames only) | `full` |
| `glyphs` | `auto` (Nerd glyphs when the icon font is installed; otherwise the basic symbols, with round pills where the terminal draws the caps: Windows Terminal 1.21 or later, VS Code, WezTerm, Ghostty, kitty, or any other terminal outside SSH with a Nerd Font installed), `nerd`, or `basic`. A saved `round` or `square` from an older install is read as `auto`, and the install flag `--glyphs` takes only `auto` | `auto` |
| `band` | `always` (the whole session, idle included), `auto` (only while work is active or a skill of this request is lit), `off` | `always` |
| `notify` | `off`, `finish` (a notification through your own notification channel, `$.ui.notify`, when LIT work completes, a LIT turn longer than three minutes ends, or LIT work waits on you: a LIT turn that ends on a question or BLOCKED, or a start-work run left with only parked steps) | `off` |
| `club` | `on` (the idle card wears the club look once `lit invite` recorded an inviter), `off` (the plain ready card, byte for byte) | `on` |
| `look` | `on` (the Ignition look in the desktop and mobile apps, with a moving backdrop), `still` (the same look, one still frame), `off` (the app's own look) | `on` |

Unknown values fall back to the default. The fields are plain strings with no `options` list on
purpose: Claude Code 2.1.270 and older refuse to load a plugin whose `userConfig` has one, and
that would take every LitClaude hook down with it. Nerd glyphs reach only the terminal; the
desktop app and the other surfaces always get the basic set.

The card takes one of five looks (`lib/mod/looks.mjs`), checked in this order. **done**: when a
plan's tasks are all checked, a litgoal goal is met, review-work's five lanes have all passed, or a
main-loop `npm publish` (not `--dry-run`) succeeds, the chips row plays one 1.2 s spray of rainbow
embers and `DONE ✓`, then settles; it never loops. **YOUR TURN**: while the session waits on you
(the last answer's final paragraph ends in a question mark, a line reports `BLOCKED:`, an
`AskUserQuestion` is on screen, or a start-work boundary is open), the border breathes amber over
2.4 s and the corner reads `YOUR TURN`; the first key you type, a recalled or undone draft, or the
next turn ends it. **review**: while review-work runs (`lit review`, `/review-work`,
`/litclaude:review-work` or the Skill tool), the top and bottom rules split into its five lanes in
the map's order (goal, quality, security, qa, context): a lane is dim until its reviewer reports,
a darker shade of its colour while it runs, its own colour once it passes and red once it fails,
and the corner counts the lanes that reported (`REVIEW 2/5`). The look holds into later turns
while a lane is still running, since background lanes report in the turns their notifications
start. **rewind**: lit-adhd and lit-rewind
by any route, as above. **club**: only on a resting card, with no other look and no work or lit
skill, once `lit invite @<github-id>` saved an inviter and the `club` option is on: a ring laid
clockwise round all four borders from gold through rose to violet and back to gold, a `✧` before the
gold LIT pill and a `✦` after the title, `CLUB ✦` on a gold-to-rose pill in the corner and a quiet
`invited by @<id>` chip at the right of the skills row (dropped when the row has no room). Under full
motion a warm light crosses the top edge once every 3.6 s (each pass 1.4 s, the first after 1.2 s);
between passes the card draws no frames. With `subtle` or `off` motion the ring stands still. It
never makes a band show that `band: auto` would hide. No look flips more than a quarter of the card's brightness more than three
times a second; with `motion` off or reduced motion each look is one still frame, and with
`NO_COLOR` set the card keeps its labels and draws no colour (basic glyphs, no motion). The desktop
drawing shows the labels of these looks and its own sunset (`svg-sunset.mjs`), not the lane
segments or the embers.

The icons on `nerd` (the rounded pill caps U+E0B6 and U+E0B4 and the branch mark)
come from a Nerd Font. `litclaude-ai install
--icon-font` adds the symbols-only Nerd Font,
Symbols Nerd Font Mono (MIT), to the per-user font folder (`~/Library/Fonts` on macOS,
`~/.local/share/fonts` on Linux, then `fc-cache -f` if present; on Windows it prints how to
install it by hand). `install` and `update` add it by themselves, with no question, only when no Nerd Font's
file name is in a font folder, and a run that cannot add it still installs LitClaude and says why on the
`ROUND_ENDS:` line. The `CI`, `NO_UPDATE_NOTIFIER`, `LITCLAUDE_NO_UPDATE_CHECK` and `LITCLAUDE_NO_AUTO_UPDATE`
opt-outs keep that download off, and the automatic update's own child never downloads. The SessionStart hook
does the same once a day when no font is here: it writes a throttle file under `~/.litclaude/icon-font/`, starts
a detached child with a 60 second clock (`lib/icon-font-session.mjs`) and does not wait for it. Your terminal font stays as it is. WezTerm,
Ghostty, kitty, VS Code and Windows Terminal draw the caps themselves; other terminals need a full Nerd
Font as their font, or the symbols font as their fallback (iTerm2 Non-ASCII Font, VS Code
`terminal.integrated.fontFamily`, kitty `symbol_map`). Terminal.app has no fallback setting, so it needs a
full Nerd Font. The installer prints one line for your terminal (from `TERM_PROGRAM`). The archive is the pinned Nerd Fonts
release asset, refused unless its SHA-256 matches; `LITCLAUDE_ICON_FONT_SOURCE` names an offline
copy of the same archive. The licence goes next to the font, a manifest under `~/.litclaude`
records the two files, `uninstall` removes only those (and only while unchanged) and says that other
products may then draw square ends, and `doctor`
prints `ICON_FONT:`. With `glyphs` on `auto`, the band checks those font folders by stat at session
start and says what it decided on the `/lit-evidence` gates tab.

Round caps follow one rule (`lib/mod/round.mjs`) on the status line, the card and the installer.
`LITCLAUDE_HUD_GLYPHS` (`square` or `basic` for plain cells, `auto`) wins, then the `glyphs` option (`nerd`, `basic`; a saved
`round` or `square` is read as `auto`), then a terminal that
draws the caps itself; over SSH the answer is no, and otherwise a Nerd Font's file name in a font folder
decides. No gauge is drawn with brackets: without the caps the same gradient cells are drawn. The look through the folders opens no font and stops at 4,000 names, 200 folders or three levels.
The card asks once a session; the status line keeps its answer in the per-user temp folder for a day, or
until a font folder changes; an install that adds the font drops it.

`install`, `update` and `doctor` each print one `ROUND_ENDS:` line (`bin/round-ends.mjs`): `ready` for a terminal that draws the caps itself, `check` when an icon font is here and the
terminal is not known to use it, and `square` with the reason and one fix. `check` asks for a look at the
test pill of `install --agent`, because a font in the folder does not say what the terminal draws.

The mod is read-only. It reads LitClaude's own state, the Git `HEAD` of the working directory and
the merged settings (for the status line's accent), the names in the font folders, and nothing else: the ignition record in the
per-user temp folder, `.litclaude/boulder.json` (found the way the hooks find it, across a
linked worktree), and under the outermost Git root's `.litclaude/` the litgoal goal, autoloop
counter and ledger, the lit-plan and interface-probe turn records, the auto-handoff
settings and session record, and `invite.json` under `LITCLAUDE_HOME` (else `~/.litclaude`) while
the `club` option is on. Each file must be a regular file under its size cap that resolves
exactly where its path says, so a symlinked file or state folder is skipped. It writes nothing,
starts no process, uses no network and calls no model, apart from the native goal's records and `/goal`, and the
opt-in compaction's record, its one `$.session.compact` call and its one resume prompt (see automatic handoff,
step 3). Its pure parts live in
`plugins/litclaude/lib/mod/` and are tested under Node.

### The Ignition look (desktop and mobile apps)

With `look` on `on` or `still`, the mod calls `$.theme.set` once at `session.start` with the
Ignition colours (ignition orange, signal lime, ivory and carbon navy, built by an unchanged copy
of the host's `hooks/make-colors.js` into both light and dark mode) and a backdrop scene with
glass: blur 18, opacity 0.62 and no raw tint, so every panel keeps the look's own colour in each
mode. When that first set reports `isDrawn: false` (a desktop window can attach after the session
starts), the first prompt sets it once more; never again after that. A Claude Code build with no
`$.theme` gets no look and no error. The terminal and the editors draw no look; the band and the
spinner there are unchanged.

The scene (`lib/mod/backdrop.mjs`, drawn by the `ui.render` hook on `Backdrop` for the desktop
and mobile surfaces only) is an instrument panel with the conversation mounted in it. The desktop
draws the backdrop across the whole content frame and frosts a centred column over it: the column
is the transcript measure (768 px unless the transcript width is set wider), fully blurred, with
the blur ramping out over 48 px beyond it. The hook is given no pixel geometry, so the scene is
laid out in CSS pixels from the centre of its box and splits into two zones. The sharp gutters,
from 456 px out, hold the plan and verify cells of the fuse, a frame that mounts the column (a
ticked rule on each side with square brackets at its head and foot, the right one lit down to the
share of work done), small dim monospace readouts (`PLAN 1/1`, `BUILD 4/6` and `VERIFY 0/1`
stacked beside the left rule, a flat `STATE:` block beside the right one, the lit cells as bits
and hex and a `T+` second counter at the foot beside registration targets), embers and heat beds.
The diffuse zone behind the glass holds what reads through a blur: the fuse as a heat streak, a
soft bloom under each lit build cell, a low heat haze along the fuse. Nothing sits on the glass
edge. The particles are monospace glyphs drawn as SVG text in the platform's own
monospace font. A near ember spins `|` `/` `-` `\` on stepped frames over its own soft glow while
it rises on a smooth curve, cooling from lime (orange at rest) through orange to ember red; a spark
dripping from the fuse ages `*` `+` `·` `-`; the finish throws `*` and `×` that cool to `+` and
`·` as they fall. Far embers, the gentle fire at the foot of each gutter, the haze and the blooms
are soft light, radial gradients with no filter on anything that moves. While a run is on the
panel also makes a few machine gestures: a text spinner beside the state block, a dot-matrix ticker
under the stage counts that moves a row a step, registration marks that turn an eighth a step, and
at the power-on a row of slashes that wipes out along the rail from the column. The scene's own width media rules drop the readouts below 1240 px; below 1040 px they drop
the frame, the labels and the embers and move the plan and verify cells in behind the glass. It
is drawn like a measuring instrument throughout: a halftone at both edges, a ruler under the fuse,
square cells with a 2 px outline and a hard offset shadow.

Behind the instruments lies a synthwave sunset: a violet-to-pink sky with twinkling stars and a
shooting star now and then, a slit sun low behind the column, a ridge of hills and a neon floor
that runs to the horizon in perspective. A calm column, gutter to gutter, lies over it where the
conversation is, so the sun reads through the glass as a faint warmth. The sun stands low at rest, up
in a run and after it, and a little lower while the work waits on you; it rises with the power-on
(1 s) and sinks with the power-down (1.8 s). The floor rolls only in a run. The frame is a neon
line from orange through pink and violet to cyan (it starts lime while asking or done). Light mode is
a pale dawn in the same shapes; a narrow box dims the sun.

Idle and a lit run look clearly different. Idle is a dormant panel: the burnt fuse cold and dim,
lit cells banked low, a few dim embers, low heat, a dim frame and `STATE: STANDBY`. A run powers it
up: the fuse hot with its heat streak behind the glass, the frame and the share on the right rule
lit in orange (lime while asking or done), the readouts warm, the embers and the heat beds up. The
change between them plays once: into a run the lit frame ignites on a spring in about 0.7 s, back
to idle it fades down over 1.6 s. Motion is physical: moves run on springs solved from a damping
ratio and written as CSS `linear()` curves, each declared after a cubic-bezier fitted to it for
engines without `linear()`; embers rise against drag and sparks fall under gravity; each kind of
part has its own curve, and parts that move together trail one another by 30 to 90 ms. It
follows the session: **idle**, the next cell smoulders; **working**, the spark runs the stretch
towards the next cell on a spring with a streak that stretches while it is fast, settles there,
and the cell kicks as it lands, while the cell it left recoils and embers fall from the stretch;
**asking** (the same YOUR TURN conditions as the card), a lime lamp breathes (a quick rise, a slow
fall) with square signal rings opening a second apart at the cell the work waits at; **done** (the
card's finish conditions), a sweep runs the fuse and kicks each cell as it passes, the verify
cell gathers and releases, and shockwaves and overlapping spark bursts open in the gutters below
the title strip, and the verify cell settles lime for nine seconds before the scene goes back to
the live state. Every loop shares one 24 s clock and the scene is drawn with the clock's phase as
a negative delay, so a new state continues each loop instead of restarting it; the power change
is drawn less the time since it began, so a scene composed during it does not start it again. The
scene is redrawn only when its state changes. Its media rules are the box width rules above,
`prefers-color-scheme` and `prefers-reduced-motion`, which holds a composed still frame; `still`,
or Claude Code's own reduce-motion setting, draws that frame with no animation. Each scene stays
well under the Svg cap of 131,072 characters. Tests do not paint, so check it in the Claude
desktop app in both modes, at a narrow and a wide window, with a long code block and a larger
text size.

On Claude Code releases before 2.1.287 the `modules` key is ignored and every settings hook runs
as before; there is no band.

## Invite (`lit invite`)

`UserPromptSubmit` answers two whole prompts itself, before any other route, with
`{"decision":"block","reason":…}`, so the host shows the reason and no model turn runs. As with
`lit approve`, only the whole prompt counts once trimmed (`lit` in any case, spaces or tabs between
words); a longer, quoted or relayed message that mentions `lit invite` keeps its ordinary route.

| Prompt | What happens |
| --- | --- |
| `lit invite @<github-id>` | Saves `{version: 1, invitedBy, at}` in `$LITCLAUDE_HOME/invite.json` (`~/.litclaude/invite.json` by default) and thanks the user, with the [Discussions](https://github.com/wjgoarxiv/litfamily/discussions) link where invites are counted. The same id again changes nothing and says so; another id keeps the first inviter and says so. |
| `lit invite` | Prints the line to share: friends type `lit invite @<your GitHub id>`. Writes nothing. |

The id must match `^[A-Za-z0-9](?:[A-Za-z0-9-]{0,38})$` after one leading `@` is stripped; any
other text is refused in one line and nothing is written. The write (`lib/invite.mjs`) goes to a
fresh temporary file that is renamed into place; a symlinked home folder or `invite.json` is
refused. `litclaude-ai invite [@<github-id>] [--json]` is the same from a terminal and exits 2 on
an invalid id. The invite path imports no network module and opens no browser; posting in the
thread is up to the user. The card shows the club look from the next refresh, unless the `club`
option is off.

## Prune (`lit prune`)

The whole prompt `lit prune` (trimmed, any case) is answered in `UserPromptSubmit` before any state is
touched. `lib/prune.mjs` reads `~/.claude/CLAUDE.md` (or `$CLAUDE_CONFIG_DIR/CLAUDE.md`) and, at the project
root, `CLAUDE.md`, `CLAUDE.local.md`, `.claude/CLAUDE.md`, `AGENTS.md`, `GEMINI.md`, `.cursorrules`,
`.github/copilot-instructions.md` and the `.md` files under `.claude/rules/`, `.github/instructions/` and
`.cursor/rules/` (at most 30 files, each up to 256 KiB). The context is one short instruction (show the report,
edit nothing) and the report in a `<litclaude-prune-report>` data block: tokens per file (4 characters per
token, 1 per CJK character), lines that restate the code (a folder tree, a list or table row naming a file
the repo has, a `package.json` script), lines with a style rule a test or lint could hold, and for the rest
the three largest sections and an ablation-style A/B/C check (A as is, B without the section, C cut to one
line, on the same tasks). The module has no write call; `test/prune.test.mjs` checks that a git project
stays clean. `litclaude-ai prune [--json] [--root <dir>]` prints the same report from a terminal.

## Long runs that finish themselves

A start-work run is meant to reach its last row without a person at the keyboard, and to stop only for a
decision that really is the user's. Four pieces in `plugins/litclaude/lib/start-work-lifecycle.mjs` do that.
They describe the asking run (`autonomy ask`). The default run, which asks nothing, is described under
[The no-question run](#the-no-question-run-autonomy-zero-touch) at the end of this section.

**The run charter.** A plan line `Run charter: commit on <branch> in <repo>` (outside code fences) becomes a
branch-scoped commit grant when the user answers `yes`, provided the plan's `Scope roots:` and `Run charter:`
lines are still the ones the approval question recorded (their hash rides on the consent); edited after the
question, they grant nothing until the plan is approved again; `scripts/goal-propose.mjs` prints that line first in the approval question,
and the run state records it as the work's `charter`. The guard reads the branch from `.git` `HEAD` at call
time (a linked worktree's `.git` file included), so a commit made after a branch switch is refused. Plain
`git add <files>` and `git commit -m`, `-F`, `-a` or `-q` pass, also as `git -C <dir> add <files>` and
`git -C <dir> commit …` with one plain `-C` path, for the charter's repository even when it lies outside the
project folder; `--amend`, `--no-verify`, `git add -A` or `.`, command substitution, a commit on any other
branch, push, tag, reset, publish and version bumps do not. A message file (`-F <file>`) must lie in the
commit's own repository, the run's private temp folder or the session's scratchpad or project memory: a secret
or settings file there is refused outright and never stored, and any other file parks the commit as X. The
inbox entry then names the resolved file ("its commit message is read from `<file>`"), and a step whose
message file leads somewhere else when the answer comes is held and stays on the list.

**Parking.** A Bash call the guard would refuse (unverified, unclassified, outside the grants, a
relocation) is parked as a command step with its exact text, its folder and a tier. A plain read is the
exception: one the guard will not run, for example because it reaches outside the granted folders, is refused
with a hint (the quoted form of an unquoted glob, or a `BLOCKED: <reason>` line for a folder the plan lacks)
and nothing is stored, since a stored read would run later in the user's shell where its output never reaches
the model. For the run's owner the reads include `git grep`, `git -C <dir> <read>` and GitHub reads through
`gh`: `gh api` as a GET with no body, field or method flag, `gh pr list`, `gh pr view` and `gh run view`;
another session, and a session after `lit cancel`, may not run the `gh` reads. B is an allowlist of
shapes known to stay local and be undoable: `cd`, `touch`, `mkdir [-p]` and `git add`, and `cp` / `mv` onto a
path that does not exist yet. Every path is resolved with realpath (the nearest existing parent for a new one)
and must lie inside the project, outside `.git` and outside every protected path. Everything else is X: push,
tag, publish, bump, reset, commits outside the charter, every package script and runner (`npm run`, `npm test`,
`npx`, `node <file>`, `python <file>`, `make`, `bash <file>`; they run arbitrary code), and any other
command the guard cannot show to be local (any other `gh` call, `curl`, `ssh`, `rm -rf`, an unresolved git
alias). A command the check cannot read is held with the reason "cannot check this command": it is stored
outside the per-tier list, the inbox counts held steps by reason in one line, their full text stays in
`.litclaude/boulder.json`, and nothing replays them, `lit approve x` included. That covers `$`, backticks,
`base64`, a nested shell, escaped bytes, `pushd`/`popd`, `builtin`, `command`, `exec`, `eval`, `source`,
unquoted globs and braces, redirects, and any step its word parser does not fully read. The model is told "parked; continue
with the next row", so the turn goes on. At most 32 B steps, 16 X steps and 32 held steps are kept beside
the 16 path boundaries. A step past a full tier is refused and not stored, the model is told to add a
`BLOCKED: <reason>` line and try it again after the user answers, and the next inbox says once that the list
was full. Secrets, settings and host tool homes, including the account's real home when `HOME` is replaced,
are refused and never stored; that check follows `cd` between segments and reads the command with its
quotes removed, and it runs again, with the tier and the folder, right before a replay. It is a backstop,
not a sandbox: the list shows every command in full, and reading it is the real control. Every refusal
the guard decides on opens with "Not a crash: LitClaude's start-work guard stopped this call on purpose, so
it did not run.", because the host has printed a hook-error label in front of a denied call. The fail-closed
message for a check that itself broke (`start-work authority check failed closed: …`) keeps its own wording. The user answers from the prompt:

| Prompt | What the prompt hook does |
| --- | --- |
| `lit approve` / `lit 승인` | Grants the parked path boundaries, then replays the B commands of the list the user was last shown, in order, each in its stored folder, within a 100 s budget (the `UserPromptSubmit` timeout is 120 s); a failure stops only the later steps parked by the same prompt (they stay parked) while the rest still run, and one that times out stays parked, marked "timed out"; a later answer holds it with that reason instead of running it first, so the steps after it run. With no list shown yet, or a list shown more than 30 minutes ago, it runs nothing, says which folder access it granted and shows the list |
| `lit approve x` | Only as the exact whole prompt: replays the X steps of the list last shown; nothing else ever runs them. The reply opens with how many of them ran (`LitClaude start-work ran 1 of 3 listed [X] steps.`), then names a failed step and the listed ones after it that did not run, and the [X] steps that were not in the answered list; those appear in the next list. With no [X] step waiting the reply is `LitClaude start-work: no [X] step is waiting, so nothing ran.`; with [X] steps that no list has shown yet it runs nothing and shows the list. A list shown more than 30 minutes ago is shown again too, unless every step in it is a `git push` or a `git tag`, none came or went, and the branches, tags, HEAD and remote addresses are as they were |
| `lit deny` / `lit 거절` | Drops the parked steps and keeps those exact commands refused |
| `lit clear` / `lit 비우기` | Drops this session's parked and held steps with no grant and no refusal; the same call may be parked again |
| `lit skip-row [N]` | Ticks the `BLOCKED` or `IMPOSSIBLE` rows (or row N) as skipped and drops their parked steps: each step remembers the row that was the next open one when it was parked, and a step parked under no row stays |
| `lit pause` / `lit 멈춤` / `lit 일시정지` | Marks the run paused; Stop never drives a paused run |
| `lit resume` / `lit 재개` | Clears the pause |

The list is a snapshot. When the inbox (or a `lit approve` reply) is drawn, the shown commands are recorded
with their ids, exact text, folder and tier, at most 8 per tier ([B] and [X] each), under "Waiting for your
answer, each step in full (the folder is shown only when it is not the project root):". Each is numbered and
printed whole, with control characters written as escapes; a folder other than the project root follows as
`(in <folder>)`, relative to the root when it lies inside the project. More than 8 in a tier add one line, "(N more [X] steps
are parked and not in this list; they stay parked for the next one.)", and are not part of the list. Held
steps get one line with their count grouped by reason, and a store refused on a full tier gets "The [X] list
was full, so 1 more step could not be parked and was not stored; answer this list, then Claude can try it
again." once. The answers follow one per line under "Answer with one of:". A replay runs only the recorded
steps, so a step parked after the list was drawn, or one past the first 8 of its tier, stays parked for the
next list. Whatever is still parked after an answer is listed again.

A full list refuses only a call that would have been parked. Plain reads, `node -v` and `node --version`, the
plugin's own `scaffold-plan.mjs --check <plan>` and `goal-propose.mjs plans/<slug>.md`, and the run's own
`start-work status|progress|cancel|complete` (and `pause` by the bare `litclaude-ai` name) run whatever the
list holds, so a finished run can be closed by hand. `goal-propose.mjs` may run the plan's `## Done when` check
once, so it is an execute and passes only for a plan inside the project whose check would itself run under the
guard now; a plan whose check would park (`node ../x.js`, `npm run release`) keeps the call parked. It also
records the goal question, which the user's next whole-prompt `yes` answers, as it does outside a run.
`scaffold-plan.mjs <slug>` (it writes a new plan) stays parked.

A `&&` chain of plain reads (`git status`, `git branch`, `git rev-parse`, `git remote get-url <name>`, an `echo`
label) with exactly one `git ls-remote [--heads|--tags|--refs|-q|--exit-code] <remote name>` is the check a push row
opens with. It parks as a [B] step (not an outward [X] one, so it does not hold a finished run open), and the park
reply tells the model to go on with the next step of the row. The whole text is proved when it is parked and again
before `lit approve` replays it, so the replay runs nothing beyond it; a URL, `ext::`, `--upload-pack`, `-c`, a
second operand, a second `ls-remote`, a fetch, a push or any other step keeps the [X] verdict.

`start-work complete` (and `progress`, `pause`, `cancel`) names every missing flag in one error and, with an
active run, the work id, session id and revision it would accept.

Trust boundary: anything that can type into the user's own Claude Code prompt is treated as the user, the
same trust Claude Code's own permission prompts have, so no message tells another session or a pane tool to
answer a run's inbox, and `lit approve x` counts only as the exact whole prompt. Relayed teammate messages
and host notifications inside a prompt are someone else's text: route words, skill hatches and control words
in them are inert.

**One Stop decision.** `handleStartWorkStop` returns one of `continue`, `wrap-up`, `done` or `impossible`
and writes it as `stop_decision`. `continue` blocks the Stop at most twice in a row for the same plan state, and once that budget is spent the next stop shows the wrap-up inbox (with the open row it could not move past) instead of ending silently, once per state
(the host allows eight), and a turn that ended with no row changed gets one nudge. The second nudge for an
unchanged row also offers `lit-crucible`'s mid-run check, once per row (`continuation.crucible_offered` in the run state). The driver also runs on the stop that follows its
own block (`stop_hook_active: true`), which is where a run closes, wraps up or ends impossible; the same
budget bounds it there. `wrap-up` prints one inbox:
the waiting rows, the rows marked `IMPOSSIBLE: <reason>`, the parked list described above with its held-step
line, and the answers from the table above; it speaks once per state. `done` runs the plan's
`## Done when` check (capped at 90 s inside the 120 s Stop timeout) and completes the run when every row is
ticked and the check passes, so nobody types `complete`. A check that times out is not proof: the stop is
blocked once with a message that says the check timed out. At the next stop in the same state the check is
handed to the user: the run closes, and its completion line says the check was not proven and should be run by hand. When every row is ticked and the check passes, parked local steps are set aside
and the `work.steps_set_aside` event in `.litclaude/start-work/ledger.jsonl` keeps every one in full. The
completion line names up to three ("2 set-aside steps were not run: `touch a1.txt`; `touch a2.txt`.", with
`(in <folder>)` for a step whose folder is not the project root); more than three are counted (with how
many could have run and how many were held when both kinds are present), and the line points to the ledger: "16 set-aside steps were not
run (1 could have run, 15 held). Their full text is kept in .litclaude/start-work/ledger.jsonl (event
work.steps_set_aside).". Outward or irreversible steps (push, publish, tag, version bumps, releases,
deploys, network calls, deletes outside the project, plus `make`, `npm run` and `npm exec` with their
`pnpm`, `yarn` and `bun` forms, `npx`, `docker` and unknown git subcommands, which may do any of those)
keep the run in wrap-up. A set-aside step that only reads, such as a
search whose pattern contains `version` or `tag`, is judged by its program and does not hold the run. The
guard and the Stop decision find the run through its owner: when the owner's shell is in a nested checkout
or a sub folder of the project, or in a folder the run was granted outside it, both still act on that run.
A Bash self-check refused only for its shape (`;`, `||`, `$?`, `echo`, `2>&1`), whose parts are all readers or the Done-when
check, gets a refusal that names each part to run as its own call, and nothing is parked. The model is never
told to suggest `lit cancel`.

**The goal is opt-in.** start-work arms Claude Code's `/goal` only when the user asks for it: the plan
carries a `goal: native` line (a typed `/litclaude:start-work` of such a plan arms it too), or the user
answers the approval question of a plan without that line with `yes goal`. That question reads
`Approve plan and start work? (yes / yes goal / no)` with the goal on the next line, and a plain `yes`
sets none. Before arming on `yes goal` the hook builds the goal again from the plan and arms it only when
it equals the one the question showed. The condition always ends with ", or the
latest reply starts with WAITING-ON-USER:, or after 30 turns", and the continuation text tells the model to
start a reply that waits on the user with `WAITING-ON-USER:`, so the goal cannot loop on a decision only the
user can make.

Two parts are not built yet: the Done-when check still runs inside the Stop hook instead of in the background,
and an orchestrator still waits two hours before it adopts a run its own lane started.

### The no-question run (`autonomy zero-touch`)

Everything above this heading, from the run charter to the inbox, describes the asking run (`autonomy ask`). The
default run, the one a user starts, asks nothing. Two files carry it:
`plugins/litclaude/lib/start-work-snapshot.mjs` (the restore point) and
`plugins/litclaude/lib/start-work-zero-touch.mjs` (the text rules), applied by `zeroTouchDecision` in the
lifecycle module.

**Choosing the mode.** `readAutonomyMode` reads the `autonomy` key of LitClaude's own `config.json` (written by
`litclaude-ai config autonomy zero-touch|ask`). A stored value applies to every run. Without one, a run the user
started (a typed `/litclaude:start-work`, or the `yes` that answers lit-plan's approval question) is `zero-touch`,
and a run an agent initialized is `ask`. The mode is fixed when the run starts and kept in the work record.

**The restore point.** Before `initializeStartWork` returns, `takeSnapshot` records the project root as the commit
`refs/runs/<work id>` (`refs/partial/<work id>` when folders were left out) in the private bare store `.litclaude/snapshots.git`, through a private index and with every
`GIT_*` variable removed from the environment, so the project's own index, refs and hooks are never touched.
`add -A --force` takes ignored files too (plans, handoffs, evidence). Left out: `.git`, the state folder,
`node_modules`, `.env*`, `*.pem`, `*.key`, `id_*` and any file over 5 MB; a folder with its own `.git` is
not saved. In a project over 500 MB or 50,000 files the largest folders are left out until the rest fits (a folder's own
files first, then its subfolders from the smallest up); the work records them as `snapshot.left_out`, the start and the
end report name them, and `rm -r` or `find -delete` on one, or on something in it that is older than the run, is
refused. Any other change or delete in there runs and cannot be undone. When only the files over 5 MB put the project
over the limit, their folders are named the same way (`snapshot.large_in`). A missing `git`,
a copy slower than 60 s or too many files directly in the project folder gives no snapshot, and the work then records `autonomy: ask` and an `autonomy_note` that says why; the run keeps the asking guard. The
newest five run refs are kept. `npx @litfamily/litclaude@latest start-work restore <work id> [--exact]` writes the saved files back byte for byte,
also over a newer edit; a file that did not change is not touched. `--exact` also takes away the files made since, except
inside folders that hold their own `.git` and the folders it left out. Nothing is deleted: what a restore writes over
(`overwritten`) or takes away (`removed`) is first moved, under the same names, to the folder its answer gives as
`saved_in` (`.litclaude/restored-over/<work id>-<time>/`). A file the snapshot lacks that is older than the snapshot
stays and is named in `kept_older`. A file saved while the restore runs stays as well, and the restore then ends with an error that names it. Exit codes: 64 for a missing or malformed work id, 66 when the project has no store or the id has no ref.

**What `zeroTouchDecision` does with a Bash call.** It runs these checks in order and refuses at the first hit.
A refusal is never parked: it is appended to `skipped_steps` (at most 64) with its rule and shown in the end report.
The rule names are the codes in the report.

A command is judged as typed and, when that refuses it, once more in its plain forms
(`plugins/litclaude/lib/start-work-plain-forms.mjs`): text that only writes a file (a quoted here-doc, the strings of
inline Python that starts nothing) is set aside, a name given a plain value earlier in the command or by a `for` list
is filled in, and a setting read such as `git config user.name` counts as a read. Every form must pass every rule, and
a command the reader does not fully understand keeps the verdict it got as typed.

| Rule | Refuses |
| --- | --- |
| `a: forbidden action` | push, tag, reset, clean, config, filter-branch, `gh release create`, a mutating `gh` call, version bumps and publishers in every package manager and in the container, package and release tools, `send-pack`, `http-push`, `send-email`, a `--upload-pack` or `--receive-pack` flag, a clone or init `--template`, a ref update under `refs/tags/`, `defaults write` |
| `a: git history` | a forced branch delete, `stash drop` and `clear`, `checkout .` and a forced checkout, `restore .`, `reflog expire` and `delete`, `gc --prune`, any other ref update |
| `a: commit outside the run charter` | a commit with no grant, on another branch, with `--amend` or `--no-verify`; a merge, rebase, revert, cherry-pick, pull or am that would make a commit |
| `b: secret or settings` | a secret or settings path, a command that prints the environment or a stored credential (`printsCredential`), `git credential`, `git var -l`, a reader of a secret path |
| `c: .git or the state folder`, `c: outside the project` | a write, move or delete that targets `.git`, the state folder or a place outside the project, the run's temp folder, the system temp folder and the host's session folders; a recursive delete whose target is not inside the project |
| `c: a folder the restore point leaves out` | a recursive delete of a folder in `snapshot.left_out`, of a folder that holds one, or of something in one that is older than the run |
| `d: download piped into a shell`, `d: sudo` | `curl` or `wget` into a shell or interpreter, `sudo`, `doas`, `su -c` |
| `a: forbidden-unknown (a program or verb built from an expansion)` | a program, a git, npm, pnpm, yarn, bun or gh verb, or a word of `rm`, taken from a `$` or a backtick outside single quotes |
| `a: outward send of a local file` | `curl -d @file`, `scp`, `rsync`, `sftp` and `ssh` with a local file for another host |
| `a: inline code that starts programs` | `python -c`, `node -e`, `perl -e`, `php -r`, `awk` with `system()`, a here-doc or pipe into an interpreter, when the code launches a program or names a forbidden verb |
| `a: a script this run wrote starts programs` | an interpreter, `source`, `make` or `find -exec` on a file this run wrote that starts a program the guard cannot read. A JavaScript or Python script may start a program that would run when typed: `plugins/litclaude/lib/start-work-started-commands.mjs` writes each start as the shell command it amounts to, and every rule in this table judges it, also through scripts that start scripts. In such a script, reading, writing, moving or deleting a file whose name it holds is judged the same way (`rmSync("../other")` as `rm -rf ../other`). All scripts of one call together may hold 800,000 characters; past that the call is refused. A start it cannot follow, or one in another language that is not plain in the text, is refused. A test file under `node --test` or `pytest` runs. A file written and run in one command may start no program at all |
| `a: a preload hook on the command line` | `node -r`, `--import`, `--loader`, `bun --preload`, `LD_PRELOAD`, `DYLD_*`, `NODE_OPTIONS` with a file, `RUBYOPT`, `PERL5OPT`, `BASH_ENV`, `GIT_SSH_COMMAND`, a non-plain `GIT_PAGER`, npm's `script-shell` |

Shell bodies are read as the shell reads them. A body in `bash -c`, `sh -c`, `eval`, `env -S`, `flock -c`, a
here-string, a here-doc to a shell or a `$'...'` word is decoded and judged again, to a bounded depth. A wrapper or
flag the walk cannot resolve (`prefixUnresolved`, `unknownRunnerFlag`, `attachedCodeFlag`) parks the call as [X]
instead of running it, as does a script operand that is a variable or a glob. The call is parked, so it
does not enter the skipped list; the command stays in `.litclaude/boulder.json`.

**The end.** `handleStartWorkStop` ends a zero-touch run with one message and `stop_decision: "ended"` when every
row is ticked and the Done-when check passes, and also when the run would otherwise wrap up or stop as impossible.
`endReport` names the rows done, the blocked rows with their reasons, the rows with no change in the last stops,
a failed Done-when check, the skipped steps (twenty shown, the rest in `boulder.json`) and the restore line.

**Known limits.** The guard reads text; it does not sandbox. A run-written script that reads a secret in its own
text still runs (R2): the redirect rule does not cover a read the script performs itself. Files a tool loads on its
own (`pytest.ini`, `conftest.py`, workspace packages' scripts, `node_modules`) and programs the run compiled are not
read. A line that carries one of the shapes above is refused even when it is harmless
(`ssh host ls && echo "npm publish"`).

## Bounded-authority start-work lifecycle

The hook and CLI share `plugins/litclaude/lib/start-work-lifecycle.mjs`.
Schema-3 `.litclaude/boulder.json` owns active work/session identity, monotonic
revision, canonical roots, semantic action/root grants, consumed grants,
fenced-safe progress, bounded events/history, and terminal state. CLI mutations
use exact idempotency keys, exclusive locks, and ledger reconciliation.
PreToolUse Bash handling recognizes only a small command grammar: every
permitted path operand is canonicalized and checked against the matching
semantic grant, while relocation flags, shell syntax that would require a
speculative parser, and unverified or outside targets are denied without
creating an approval boundary.

A typed start-work, its boundary answers and `lit cancel` are the only mutating
`UserPromptSubmit` exceptions, and each must be the whole prompt. The prompt
`/litclaude:start-work <plan>` (or `/start-work <plan>`, natural `lit start work`, or no
plan with exactly one open plan) initializes the work with code-derived grants.

A call outside those grants is denied and parked in `pending_boundaries` (at most 16,
one event per new boundary; a repeat only counts hits and keeps the revision). The work
stays `active`, every covered call keeps running, and the denial tells the model to carry
on and mark a task that needs the parked call `BLOCKED: <reason>`. A state written before
parked steps (`paused` with one `pending_boundary`) is read as one parked step. Reads of
the session's own Claude Code folders never park: `<config>/projects/<key>/<session>/`
`tool-results` and `subagents`, the project's `memory`, `CLAUDE.md`, `skills` (followed
through its link), the host's `tasks` and `scratchpad` under
`<CLAUDE_CODE_TMPDIR or /tmp>/claude-<uid>/<key>/<session>/` (the scratchpad may also be
written), the host's `bundled-skills`, and the run's private temp folder; the key comes
from `transcript_path` first. Nor does a read of one file the user named by its full path in a prompt
of their own during the run (`named_reads`, the newest eight): never a folder, a path in a paste, a file whose name says it may hold a secret, or
one under a hidden name of the home folder. A prompt that forbids or leaves out anything ("never", "skip", "제외") opens nothing. Secrets and settings are refused outright, never parked:
`~/.ssh`, `~/.aws`, `~/.gnupg`, `~/.codex`, `~/.npmrc`, `~/.claude.json`, shell rc files,
Claude Code `settings*.json` (user and project), `.mcp.json`, `.env` files (not
`.example`, `.sample`, `.template`), `.envrc`, `id_rsa`-style private keys, `*.pem`, and
for writes git `hooks/`, `config` and `worktrees/` plus the start-work state. Paths compare
after links resolve, case-folded on macOS and Windows. Only direct file access is checked;
a script or a folder-wide search can still read such a file. Zero-touch is not a sandbox
against hostile code. Running the project's tests runs code the run wrote. A script, a file
named with `source` or `.`, and a makefile this run wrote are judged by their own text;
nested script and import chains are not followed. A run-written script that reads a secret in its own text still runs. That is a known limit: the redirect rule does not cover a read the script itself performs.
A file the same command writes and then runs is judged by the text it writes (echo, printf, a here-doc, a copy) or parked.
A package-manager config the run wrote (`.npmrc`, `.yarnrc.yml`, `.pnpmfile.cjs`, `bunfig.toml`) or a git repository
config it wrote parks the next call that reads it. Other files a tool loads on its own (`pytest.ini`, `conftest.py`,
workspace packages' scripts, `node_modules`) and programs the run compiled are not read.

Approving is optional. `lit approve` / `lit 승인` grants every parked boundary of the
session's own work (one revision each, up to 64 grants, the rest reported), and
`lit deny` / `lit 거절` refuses them and keeps those paths refused. `lit cancel` /
`lit 취소`, accepted only from the `UserPromptSubmit` event, ends the project's running
work from any session, also from a nested repository below it, with no work id or
revision; the cancelled session may only read until the user types there again. The exact
route below is still accepted, with no surrounding explanation or extra arguments:

```text
/litclaude:start-work resume --work-id <id> --revision <n> --boundary-id <id> --prompt-id <id> --grant-id <id>
```

The hook matches the owning Claude session and an exact parked boundary before
recording the grant. There is no generic CLI resume or agent-callable approval
bypass. Returned `<litclaude-start-work-context>` JSON is bounded structured
data and contains no raw prompt. Stop ignores subagents and stale work/revision
events; each normal Stop re-evaluates progress (the parked boundaries join the
fingerprint, and the continuation lists them), a new fingerprint emits once,
and `stop_hook_active: true` re-entry is driven from the current plan (never from a stored
receipt) within the same per-state budget. Later unchanged turns are silent. Transcript pressure checks read only regular,
non-symlink files at or below 256 KiB.
Continuation receipts use the same bounded window as retained state events.
They remain bounded audit receipts, not re-entry instructions; neither retained
nor evicted receipts reconstructs a blocking continuation.

LitClaude intentionally does not register `WorktreeCreate` or `WorktreeRemove`.
Registering `WorktreeCreate` replaces Claude Code's native git-worktree
implementation and obligates the hook to create and return the worktree itself.
Instead, `SubagentStart.cwd` observes each Claude-owned worktree and binds it to
the root session and lane; `SubagentStop` marks host removal as expected without
pretending LitClaude owns creation or deletion.

## Repeating `lit` in one session

The first `lit` of a discipline in a session sends its full activation. After that the
hook keeps a small per-session record (beside the HUD record in the temp directory, never
in the repository) and answers a repeat as follows:

| Prompt | What the hook sends |
| --- | --- |
| `lit ...` for the discipline already active | A note of about 400 bytes: already active, continue under the earlier contract. No skill re-read line, no `/goal` line, no new run or plan, and the LIT card keeps its stage. |
| `lit plan ...` or another discipline | The full activation for that discipline, once. |
| Bare `lit` or `lit continue` with a start-work run for this session | One resume line naming the work. No new plan. |
| Bare `lit` or `lit continue` while a discipline is active in this session | The continue note for that discipline (for `lit-plan`, plus its planning-only line and the plan path; the plan gate stays armed). |
| Bare `lit` or `lit continue` with an open plan and nothing active | One resume line naming the plan. No new plan. |
| `lit new ...` or `lit restart ...` | The full activation again. |
| Bare `lit` with no task, nothing active and nothing to resume | The full activation with a confirmation question. |

A different session id starts fresh. A compaction or clear removes the record, and a
missing or unreadable record falls back to the full activation, so a lost record costs
bytes and never a safety line. Static rules are claimed once per session also in a
directory with no project marker.

## Workflow Trigger Phrases

The `UserPromptSubmit` hook activates on these natural-language phrases and
legacy dollar shorthands:

```text
lit
litwork
lit plan
lit review
lit review plan
lit review work
review-plan
lit research
lit search
lit query
lit goal
lit brainstorm <topic>
lit ideation <topic>
lit idea <topic>
lit ultra-brainstorm <topic>
ultra-brainstorm <topic>
lit hijack <sources> into <target>
lit 하이재킹 <sources>
lit workflow
lit dynamic workflow
lit ultracode
lit team
lit team mode
lit teammates
lit start work
lit-comprehend
comprehend
$lit-comprehend
$comprehend
lit now
lit 지금
lit 현황
lit 어디까지
lit adhd
lit rewind
lit-now
lit-adhd
lit-rewind
$lit-now
$lit-adhd
$lit-rewind
$lit-plan
$lit-loop
$deep-interview
$lit-brainstorm
$ultra-brainstorm
$lit-hijack
$lit-loop
$review-work
$review-plan
$litgoal
$start-work
autoresearch <mode>
$autoresearch <mode>
autoconference <mode>
$autoconference <mode>
wikify <mode>
$wikify <mode>
handoff
lit-scientific-visualization
```

When a LIT trigger is present, the hook returns additional context containing
`LITWORK MODE ENABLED` and a visible `🔥 LIT IGNITED · <discipline> 🔥` system
message. That context is guidance for Claude Code; it is not executed as a
command. Slash commands and slash-command mentions are native Claude Code
surfaces and get no route context from this prompt hook. A LIT skill called by name, at the start or in a
sentence beside a typed `lit`, only gets the ignition record for the card and the same system message; Claude
Code expands the first form and points the model to the skill in the second. A quoted name gets neither. In a
sentence some names (`/rules`, `/lsp`, `/comment-checker`, `/lit-handoff`, `/lit-scientific-visualization` and names
with the prefix of another plugin) do not stop the route of `lit`; that route runs, and the record and the message name it.
A prompt that begins with `lit <word>` keeps its own route, and a slash name after it changes nothing
(`lit fix the /refactor endpoint` runs `lit-loop`). Code spans, substrings, and
compound tokens are also ignored. Closed backtick and tilde code fences are
inert; text outside them and intentionally unclosed fence content remains eligible.
Natural `lit start work` as the whole prompt starts the one open plan the way
`/litclaude:start-work` does; with several open plans it lists them, and longer
phrasings keep the `BLOCKED:` handoff to `/litclaude:start-work`, because a prompt
hook cannot switch Claude Code agents. The `$start-work` shorthand and natural start-work
phrases activate only when they lead the prompt; diagnostic prose and copied or
blockquoted mentions remain inert.

A bare `lit` prompt that asks to make a workbook (a making verb plus xlsx, excel, spreadsheet, 엑셀,
스프레드시트 or 표 계산) routes to the `lit-xlsx` stub, the same way slide and report wording reaches
`lit-pptx` and `lit-docx`; "an xlsx report" and "엑셀 보고서" count as workbooks. With the `sheets`
plugin installed the stub loads `sheets:lit-xlsx`, and without it the stub gives the install lines.

### The skill plan of a bare `lit` prompt

A `lit` prompt runs lit-loop as its base loop, and every other skill the request needs joins it. The cascade
above still picks one route. When that route does one part of the work (a deck, a document, a workbook, a
figure, a diagram, a schematic, an interface, a film, a README, research, a review, debugging, a refactor,
structural search or prose polishing), the hook runs the turn as lit-loop and puts that route first among the
companions; a workflow route (lit-plan, start-work, litgoal, the brainstorms, lit-team, lit-adhd and the
like) keeps its own lead. So does a prompt that starts with a skill name or `$name`
(`lit-pptx 분기 보고 덱`): that is a command for that skill, and it opens it as before, even when the rest
of the prompt is a question. `litclaude-ai why` shows the route as `lit-loop` and keeps the cascade's choice
in `cascadeRoute`.

`litPlanCompanions` in `plugins/litclaude/lib/route-match.mjs` collects the companions in three steps:

1. It sets aside what the prompt does not ask for: a deliverable named only to refuse it ("PPT 말고",
   "no slides", "before any charts"), one that already exists or is quoted ("예전에 만든 발표자료",
   "the deck I made last week", "as the diagram shows"), a question about ability or meaning
   ("피피티 만들 수 있어?"), talk about a skill or the router, quoted text, and code words that share a
   deliverable noun ("dependency graph", "chart.js", "함수 이름").
2. It reads the request stance in what is left. Korean asks with a desire or instrument frame as often as
   with a verb ("~하고 싶어", "~면 좋겠어", "피피티로 표현"), English with "I'd like", "need" or a bare
   noun phrase, so a deliverable noun counts without a making verb.
3. Cue lanes reach the skills that have no deliverable noun: refactor, lit-humanizer, deep-interview,
   readme-studio, debugging and research. They skip refusals, quotes and talk about a skill; all but
   refactor and debugging also skip clauses about code ("the research script import bug").

There is no fixed cap. Every skill whose detector fired joins the plan; `lit-schematic` takes the drawing
from `lit-diagram-drawer` when both fire; more than 8 companions, or a plan block over 3000 bytes (its
catalog goes first), is cut with each cut listed as `Left out: <id> (<reason>)`. A deliverable route the
prompt only mentions is listed as left out too, never run.

The route the plan kept still brings its own context: its stub pointer and install line, its mode contract,
the interface mode of a frontend-ui-ux ask, the forced or signalled review mode, and for review-work and
litresearch a read-only line. A base line in front names lit-loop and the route, the probe line reads
lit-loop, and such a turn is offered no `/goal`. A deliverable the prompt refuses or only mentions brings no
context: "PPT 말고 보고서로" runs lit-docx under the loop, and a prompt about an old deck runs as plain
lit-loop. Re-entry notes and the workflow stack follow the route doing the work, and the HUD record names it
as `base`, so `lit review` keeps the review look. Companion detection reads at most 4000 characters, the
head and tail of a longer prompt, so a long paste costs the hook no more than a short prompt; a route the
cascade found in the part not read is kept.

The plan block tells Claude that every skill after the primary is required: load it with the Skill tool
when its part starts, or write one line `SKIP <skill-id>: <reason>` (a list marker, bold marks and a dash
in place of the colon are fine). For a plan led by lit-loop, the prompt hook stores the skills Claude can
load itself (installed, not user-typed) for the session, and the Stop hook
(`plugins/litclaude/lib/skill-plan-gate.mjs`) reads the assistant messages since that prompt in the
transcript's last 4 MB. A planned skill that was neither loaded (a core skill as `<id>` or
`litclaude:<id>`; a skill that moved to an installed extension only as `<plugin>:<id>`, because its
same-name stub does not count) nor skipped blocks the stop once with its name; it never blocks twice for
one plan. A turn that ends on a question to the user passes, and the record then survives the next plain
prompt that starts no route (the answer to that question), for up to two hours; a prompt with a route
replaces or clears it, and every other prompt (a second plain one, `handoff`, a goal answer, a check-back)
clears it. The check is
the lowest-priority blocker: it runs after the receipt gate and the litgoal loop (a pending receipt warning
goes out with its block), never on a stop that follows a block (`stop_hook_active`), never during a
start-work run, and anything it cannot read lets the stop pass. Two limits follow from that order: the stop
after a skill-plan block runs no receipt check and no automatic handoff (both wait for the next turn), and a
stub route's 4096-byte context budget now also holds the base line and the plan block, so a plan of several
deliverables can leave no room for a project rule file that appeared mid-session.

`node tools/routing-eval.mjs --route --lit [--heldout]` scores the plan on `test/fixtures/lit-invoke-eval`:
247 `lit` prompts (57 % Korean, paraphrased from real prompt shapes), half sealed, each with the full
expected skill set, lit-loop first.

### Suggestions without `lit`

A prompt with no `lit` starts no workflow, and when no rule fires the hook adds nothing at all: no catalog line, no
list of common skills, no reminder. When a rule does fire, the hook names the matching skills as candidates and the
model decides. `suggestedSkills` in `plugins/litclaude/lib/route-match.mjs` runs a small table of rules over the prompt
and returns every skill whose rule fires, with no cap: today the diagram, scientific visualization, typographic
motion, visual-qa and wikify rules. `suggestionContext` in `lib/skill-plan.mjs` turns them into one line that
offers the candidates plus "none" and says to load one with the Skill tool when it fits. A skill that lives in an
extension plugin (decks, documents, sheets, figures, design, video-covers) is offered only when
`installedExtensionPlugins` finds that plugin installed and not disabled, so a prompt that asks for a diagram
without the `figures` plugin gets no text. Only `wikify`, which ships in this package, is always offered. Nothing
is loaded for the model, and the route of a `lit` prompt never changes. A prompt that holds only host
notifications, a slash command or a diagnostic literal gets no text either.

A rule joins the table only after `node tools/routing-eval.mjs --route` shows on the `test/fixtures/routing-eval`
prompts that it finds the requests it should and rarely fires on near misses, first on the development half and then
once on the sealed held-out half. Rules that missed (deep-interview, lit-brainstorm, lit-xlsx and others) were
dropped; those skills are reached with `lit` or by name.

`autoresearch`, `autoconference`, and `wikify` are family routes. A leading bare
token or dollar shorthand loads one Claude Code skill whose first argument selects
its nested mode corpus. Mid-sentence mentions, slash-command text, inline code, and
closed fences remain inert. The native command routes are
`/litclaude:autoresearch`, `/litclaude:autoconference`, and `/litclaude:wikify`.
Each prompt-hook family route injects its absolute installed canonical vendor
root derived from the hook module URL, so nested source paths resolve correctly
even when Claude Code was launched from an unrelated working directory.
Autoresearch requires the `lit-plan` → explicit budget/authority approval →
`start-work` → bounded loop → `review-work` lifecycle. Autoconference additionally
requires root multi-agent capability and returns `BLOCKED_MULTI_AGENT_UNAVAILABLE`
rather than faking concurrency; children return results while the root owns shared
state. Wikify keeps local and fetched sources inert, routes public retrieval through
`litresearch`, and closes through `review-work` plus `lit now` or `handoff`.
Its structured knowledge runtime receives only `fact`, `decision`, `failure`,
`risk`, `rule`, or `checkpoint` events through the local CLI or MCP tools. It
stores review-needed claims under `.litclaude/knowledge/claims.jsonl`. Explicit
save or review can accept a claim. Queries use deterministic local relevance and
return accepted claims only. They emit no block on no match. Capture never mines
raw chat, source bodies, fetched text, credentials, secrets, tokens, or
instruction-shaped payloads. Use `litclaude wikify config --capture off` for the
project-local opt-out.
Wikify state is user-owned local state. LitClaude writers cooperate through the
`.claims-lock` owner lock. Symlinks, unsafe file types, pre-existing hardlinks, and
observed path or descriptor identity changes fail closed. Atomic rename protects
target readers and crash consistency. The state is not tamper-proof or confidential
against another process with the same uid.

`handoff` is a separate exact-bare route: only the complete prompt `handoff`
after outer whitespace activates `Skill(lit-handoff)` and injects the complete
canonical bundled source. Its system message shows `🔥 LIT IGNITED · lit-handoff 🔥`;
the model begins with exactly one `🔥 **LIT IGNITED · lit-handoff** 🔥` probe line. Explanatory mentions, quoted or fenced
text, compound prompts and secret-bearing multiline content do not activate the hook.
A prompt that starts with the typed `/litclaude:lit-handoff` command gets the adapter
and the same canonical source: the adapter is `disable-model-invocation`, so the
command's `Skill(lit-handoff)` step would only reopen the command. The arguments stay
with the command and are never echoed.

Scientific visualization has one exact-bare UserPromptSubmit route: only the
complete prompt `lit-scientific-visualization` after outer whitespace activates
`Skill(lit-scientific-visualization)`, injects the same-name stub's mode contract and
its installed `SKILL.md` path (the adapter, its canonical source and doctor moved to the
`figures` plugin of wjgoarxiv-skills; the contract tells Claude to load
`Skill(figures:lit-scientific-visualization)` when the session lists it, to give the update lines
when only a figures 0.1.0 copy is installed, and the install lines otherwise;
`/figures:lit-scientific-visualization` still runs it by hand),
and shows `🔥 LIT IGNITED · lit-scientific-visualization 🔥` in its system
message. The model begins with exactly one `🔥 **LIT IGNITED · lit-scientific-visualization** 🔥` probe line.
Generic visualization, plot, chart, figure, and scientific visualization prose,
mentions, quoted or fenced text, mixed prompts and near misses do not activate the
prompt hook. A prompt that starts with the typed `/litclaude:lit-scientific-visualization`
command gets the same stub context: the command and the stub share one name, so the hook
supplies the mode contract itself and does not depend on which of the two a
`Skill(lit-scientific-visualization)` call opens. The arguments stay with the command and are
never echoed.

LitClaude sets a native goal only on the user's own answer. For a plan with a `goal: native` line, lit-plan runs
`scripts/goal-propose.mjs plans/<slug>.md`, which compiles the plan's `## Done when` check
into one condition of at most 500 characters, lints it (no judgment words, no push or publish
as success, an allowlisted test command), and records `.litclaude/goal/consent.json`. Nothing from the
project runs until you answer; an open row already keeps the goal from being met. The plan reply then asks
`Approve plan, start work and set goal: /goal <condition>? (yes / edit / no)`. On the next prompt the
UserPromptSubmit hook reads only an exact `yes`, `yes goal`, `edit` or `no` (a listed yes word such as
`네` or `ok` counts as `yes`), typed as the whole prompt of a real prompt event, bound to the condition's
hash and fresh for 2 hours. `yes` is handled as a typed `/litclaude:start-work <plan>`: the hook
starts the code-owned start-work run with the same grants, and only when that start holds (new,
already running here on that plan, or taken over) does it write `intent.json`. A refused start
writes nothing and the reply is `No goal set: start-work did not start (<why>)`. A plan without the `goal: native` line gets
`Approve plan and start work? (yes / yes goal / no)` with the goal on the next line; offering it runs no
check, `yes` starts the work only, and `yes goal` also writes `intent.json` after the goal, built again
from the plan, equals the one shown. A plan with no settable goal gets
`Approve plan and start work? (yes / no)` plus its `No goal set: <reason>` line, and either yes starts
the work only. When the turn ends, the LitClaude mod runs
`/goal <condition>` through `$.command.run`, writes `owner.json`, and confirms the goal from the
transcript's `goal_status` record; when it cannot confirm, it shows
`Goal not confirmed. Paste: /goal <condition>`. The mod clears only a goal whose condition
matches its own `owner.json`: once it is met (Claude Code clears it), on `lit cancel`, on a
`BLOCKED:` reply, or after 12 goal checks with no progress. SessionStart closes a record left by
a session that ended. A goal the user set by hand is never touched, and read-only skills carry
`goal: never`.

Source-backed capability note: the observed `UserPromptSubmit` hook surface can
add `additionalContext` or block; it cannot replace the prompt or run another
slash command. If goal tools are unavailable or not exposed in the running
Claude Code session, the hook returns explicit `BLOCKED:` / degraded-mode
guidance plus a `READY_TO_PASTE` command, does not claim native goal success,
keeps the local `litgoal` evidence ledger authoritative, and may suggest
`/goal <completion condition>` or
`claude -p "/goal <completion condition>"` for the native user surface.
For a separate worker session, `litclaude-ai litgoal native-worker --condition
"<completion condition>"` builds a dry-run native `/goal` worker command; adding
`--execute` starts a print/background Claude Code worker whose first prompt begins
with `/goal`. This worker launcher is not current-TUI auto-arm and must not be
described as hook-driven slash-command dispatch.

For broad work, the same context ports the LitClaude model-facing principle to
Claude Code's exposed orchestration surfaces: `lit workflow`, `lit dynamic
workflow`, and `lit ultracode` prefer current `ultracode` or explicit “run a
workflow” / “use a workflow” wording, not casual mentions. If `Workflow` is
available, propose it first and call the `Workflow` tool only after user opt-in
or existing session permission, binding every lane to evidence and cleanup. If
`CLAUDE_CODE_DISABLE_WORKFLOWS=1` is set, report the setup gate and fall back to
normal LitClaude planning/subagent delegation. If isolated edits need a
model-facing worktree lane, use `EnterWorktree`; when only the CLI surface is
available, the actionable launch form is `claude --worktree <short-name> --tmux`.

For native agent teams, `lit team`, `lit team mode`, and `lit teammates` are
setup-gated by `CLAUDE_CODE_EXPERIMENTAL_AGENT_TEAMS=1`. When enabled, steer
Claude to spawn named teammates only after user approval, with roles, file-scope
boundaries, acceptance criteria, wait instructions, and final synthesis. When
disabled, say so and offer subagent/Dynamic workflow fallback. Optional display
setup is `claude --teammate-mode auto` or `"teammateMode": "auto"`.

`/litclaude:lit-loop` and `$lit-loop` are the consolidated route
for that behavior. They load `/litclaude:lit-loop` / `Skill(lit-loop)`,
then map subagent delegation to `lit-planner`, `lit-executor`,
`lit-verifier`, `qa-runner`, `quality-reviewer`, and `librarian-researcher`.
The hook also reminds child assignments to use `TASK:`, `DELIVERABLE`, `SCOPE`,
and `VERIFY`, with short wait cycles and fallback only after missing
deliverables, acknowledgement-only replies, or `BLOCKED:` reports. Run
`litclaude-ai workflow-check --json` to verify the hook route, goal guidance,
Dynamic workflow guidance, subagent reliability, and command/hook agreement
before full QA.

When the last 256 KiB of a resumed transcript hold Claude Code's own context-pressure
record (a compaction or a context-limit error), the SessionStart hook adds a
bounded resume reminder to reread `HANDOFF.md`, the active plan, the start-work
ledger, Boulder state, and `git status --short` before edits.

Plain `lit` therefore activates hook context, not a visible Skill tool call.
For a visible LitClaude command/skill invocation, use the namespaced Claude
Code commands:

```text
/litclaude:lit-loop <goal or delegated objective>
/litclaude:lit-plan <planning brief>
/litclaude:start-work plans/example-plan.md
```

These are real Claude Code command files in `plugins/litclaude/commands/`.

`/deep-interview` is the clarification route. It loads
`/litclaude:deep-interview` / `Skill(deep-interview)` guidance and should run
before `/lit-plan` when a request lacks non-goals, decision boundaries, or
acceptance criteria.

`lit brainstorm <topic>`, `lit brainstorming`, `lit ideation`, `lit ideate`, `lit idea` and
`lit ideas`, `$lit-brainstorm` and `/litclaude:lit-brainstorm` load
`Skill(lit-brainstorm)`: open-ended ideation that diverges into many options, scores them
against stated criteria, converges on a short list, and hands the pick to
`deep-interview` (still vague) or `lit-plan` (concrete). It never implements. The route word
must sit directly after `lit`; `brainstorm`, `brainstorming`, `ideation` and `ideate` may also
lead a prompt that carries `lit`. `lit review the brainstorm notes` and `lit fix the idea
generator` keep their own routes, and the prompt hook adds no `/goal` line for an ideation turn.

`lit hijack <sources> into <target>`, `lit hijacking`, `lit 하이재킹`, `lit 하이잭`, the leading
skill name `lit-hijack`, `$lit-hijack` and `/litclaude:lit-hijack` load `Skill(lit-hijack)`: a
port of someone else's published technique (posts, articles, repos, PDFs, transcripts) into the
user's own skill or system. It captures sources with provenance, gates the licence, writes a
source-free spec, hands it to `lit-plan` and `start-work`, proves the change against an isolated
baseline, and checks every phase with its bundled `hijack.mjs`. The route word must sit directly
after `lit`, so `lit debug the session hijack` and `lit review the hijack ledger` keep their own
routes. Because a port is a long run, the prompt hook adds a ready-to-paste `/goal` line.

`/review-work` and `$review-work` load `/litclaude:review-work` /
`Skill(review-work)` and have two named modes, announced on the first line of the report.
Plan review (after `lit-plan`, before `start-work`) is a read-only audit of whether the plan
is complete, ordered and verifiable; it returns `PASS`, `ITERATE`, or `NEEDS-CONTEXT`
without implementing. Work review (after `lit-loop` or `start-work`) runs the 5-lane review of
the diff, tests and evidence: scope/diff verification, tests/evidence execution,
package/payload and code quality, security/provenance, and real-surface/docs readiness. The
mode is auto-picked from what exists (a named PR or diff, ticked plan rows or a start-work
run mean work review; a plan with no ticked rows and no diff means plan review; neither means
the skill asks). `lit review plan` or `lit review work` forces the mode, and the hook then
adds `Review mode forced by the user: plan review.` (or `work review.`). Without a forced
mode and with a plan on disk, it adds `Review-mode signals:` with that plan's ticked and open
row counts.

`lit crucible` reads the same records (`lib/crucible-mode.mjs`). A plan path in the prompt wins, then this session's
run, then the plan waiting for a `yes`, then the only open plan. With ticked rows or a run it adds `Crucible mode: mid-run
check (…)`, with none `Crucible mode: plan premortem (…)`, and with several open plans it tells the model to ask which one.
Those turns are no lit-plan turn: the Stop gate asks for no plan file, and the running frame stays on top of the
workflow stack. A prompt with a brief of its own, or a project with no plan, keeps the pre-planning packet.

The plan review is also a route of its own. `review-plan plans/<slug>.md` at the start of a
prompt, `$review-plan`, `lit review plan`, `lit plan review`, `lit 계획 리뷰` (or `플랜 검토`)
and the typed `/litclaude:review-plan` command all open review-work with the plan mode forced;
`litclaude-ai why` names the rule `natural:review-plan` for the `lit` phrases. It is read-only
and returns `PASS`, `ITERATE` or `NEEDS-CONTEXT`. The plan review has six audits: scope,
objective achievability, checklist atomicity, acceptance and evidence, decision/failure/cleanup
gates, and orchestration. The sixth runs `scaffold-plan.mjs --check` and then reads what a
checker cannot judge. A plan the main session runs alone carries the one line
`Orchestration: single lane`. A plan whose rows run at the same time, or go to a subagent, a Workflow
fan-out, lit-team, a herdr pane or the user, carries a dependency matrix
(`Row | Needs first | Same lane as | Runs with | Who must act besides Claude`) and a
`## Orchestration` section with seven parts: Executors (with a fallback for every delegated
row), Isolation, Concurrency, Hand-back, Watchdog, Courier rows and Guard notes. The checker
fails a delegating plan without them, and fails rows that share a lane yet are set to run
together. A courier row is work Claude cannot reach (another app's assistant, another
machine, a signed-in screen): the plan names the exact question, where to ask it, the answer
file, the rows that go on meanwhile and the default with no answer. Work review then checks
that the run followed its plan: hand-back files exist, no lane committed, courier rows are
answered or carried forward with a date, and a row the orchestrator took over says so.

litgoal sets and keeps the finish line; lit-loop and start-work run toward it. `/litgoal` and `$litgoal` load
`/litclaude:litgoal` / `Skill(litgoal)` for durable local goal state and
the litgoal CLI.

`lit now`, `lit 지금`, `lit 현황`, `lit 어디까지`, `lit adhd` and `lit rewind` are one route with one answer, and so are
`lit-now`, `lit-adhd` and `lit-rewind` with or without `$`, the typed commands of those names, and a question such as
"What should I do now?" or "현재 상황은?" typed without `lit`, when it is the whole prompt (`lib/now-question.mjs`). The
banner, the probe line and the card's chip say `lit-now` for all of them. The hook picks the range itself:

- A word for detail (`자세히`, `detail`) asks for the board, from any session.
- Otherwise the hook reads the start of the session's transcript (`lib/session-work.mjs`). Once the session has been asked
  for real work, which includes a compacted or resumed session, the context carries `references/lit-now.md`: five parts
  about this session.
- A fresh session gets the verdict card, and so does `--here`, `--since` or `--max` in any session.

It loads no skill body, answers no waiting question and does not touch the workflow stack. A plain question shows no banner
and gets a short note that names the file. Anything else in the prompt, a quote mark or code fence included, keeps a
plain question silent, and `lit now <task>` or `lit adhd <task>` is an ordinary lit task. Near-miss words (`lit adhder`,
`lit rewinding`, bare `adhd`) and the forms `/lit now` and `/lit adhd` do not activate the hook.

For the card, the context tells the model to run the plugin's collector with `--verdict` once and print what it draws
(`lib/rewind/verdict.mjs`): about six lines, with what changed since the last look (a cursor under `~/.litclaude/adhd/`),
the one action from a fixed rule ladder with what to type, the fingerprints behind it, a `네 확인 필요` line when the
action needs the user, and how much of the sessions it read. A withdrawn verdict says so. The board
(`--brief --detail`) reads transcripts, plans, litgoal, handoff headings, git log and per-worktree
`git status` / unpushed counts, workflow stacks, start-work state and herdr (with `HERDR_ENV=1`)
under one byte budget, redacts secrets, and draws itself
(`lib/rewind/board.mjs`): 🎯 the one thing to do now with what to type, 📊 four bucket counts
(✅ done, 🔄 in progress, ⏳ waiting on you, ⬜ left) and an overall bar, 🏁 a milestone table,
✅ what finished lately, ⬜ what is left in plan order, and 🔔 at most five reminders shaped
`thing → what to do`, all within 40 lines and without session ids, commit hashes or raw status
codes. The per-session brief follows under the board
(`lib/rewind/brief.mjs`): a headline, one card per live session
grouped by worktree and branch, one table row per ended session, a roadmap timeline scoped to this
worktree and recently changed plans, and one boxed next step that is always a real one. A gauge (`[▉▉▉░░] 3/5`)
appears only when both numbers are recorded; otherwise the card states the known facts.

The collector also records this session's one next step under `.litclaude/adhd/`. When the whole
next prompt is `go`, `lit go`, `ㄱㄱ`, `고` or `진행` and that record is at most 2 hours old, the
hook deletes it and acts on that step alone: a single open plan starts through the same typed-start
path as `/litclaude:start-work plans/<plan>.md` (the path is re-checked against `plans/*.md` with an
open task), a paused frame or this session's start-work resumes, and a run whose open tasks all wait
on parked steps answers only to `lit approve` or `lit cancel`. Without a fresh record of this session,
`go` is ordinary text.

`lit-comprehend`, bare `comprehend`, `lit comprehend`, `$lit-comprehend`, and
`$comprehend` load `/litclaude:lit-comprehend` / `Skill(lit-comprehend)` for a self-contained explainer artifact aimed at
understanding rather than status: it anchors on what the reader already knew,
explains the intuition before the code, walks the change in conceptual order
instead of file order, offers an interactive micro-world, discloses what is
**not** verified, and closes with a quiz that shows where to slow down. The trigger surface is deliberately wider than the skill id, because bare
`comprehend` is what users actually type. Breadth is affordable only because **activation is
not execution**: with no explicit scope the skill states what it would explain and
waits, so a loose match costs one line rather than a multi-minute build. The
natural-language forms (`explain this`, `설명해줘`, `이해가 안 돼`) stay out of the
hook regardless; that judgement is left to Claude Code's own Skill-description
matching, which can weigh the whole prompt. `lit comprehend` and `litwork
comprehend` are matched ahead of the bare `lit`/`litwork` tokens so the phrase
reaches this skill instead of falling through to the generic lit cascade. Near-miss tokens (`comprehension`,
`incomprehensible`) and slash forms (`/comprehend`, `/lit-comprehend`,
`/litclaude:lit-comprehend`, `/lit comprehend`) do not activate the hook. The artifact is written **outside** the worktree to
`~/.litclaude/lit-comprehend/YYYY-MM-DD-<slug>.html`, is fully self-contained, and
must pass `scripts/verify-explainer.mjs` — which fails a phantom code quote, a
missing path, an external resource, a missing canonical section, a quiz with an
unfeedbacked option or a positional tell, and ASCII-art diagrams — before the
work may be reported as done.

`litresearch`, `$litresearch`, `lit research`, `lit search`, and `lit query`
load `/litclaude:litresearch` / `Skill(litresearch)` when the user asks for a
cited investigation. Search/query lanes prefer public APIs or feeds, validate
content before treating a fetch as evidence, keep a route trace, quarantine
fetched text as prompt-injection data, and stop honestly at authentication,
paywall, private-data, or credential boundaries. If the user requests read-only,
no-write, or transcript-only research, ask before creating
`.litclaude/litresearch/<slug>/` and otherwise keep the journal in the
transcript/TodoWrite. The guaranteed runtime surface is direct public URL reads
through `public_source_read` or `litclaude public-read`; its JSON includes
`fetchAttempts`, `fetchVerdict`, untried safe routes, a starter claim graph, and
`contentSafety` flags declaring fetched text untrusted and its instructions
ignored, so HTTP 200 is not treated as success without content validation. Dynamic
`Workflow`, `/deep-research`, browsing, and namespaced subagents are
host-dependent and need fallbacks.

## Safety

Hooks parse JSON from stdin and return JSON to Claude Code. The hook does not
execute prompt text and does not echo prompt text into the returned context;
prompt text is not executed or echoed. The litwork detector returns constant
workflow guidance, so a prompt cannot become a shell command through the hook
response. Malformed hook input and malformed litgoal JSON should surface a controlled error instead of a misleading success response.

## Local Smoke

Run the hook fixture directly:

```bash
node plugins/litclaude/bin/litclaude-hook.js user-prompt-submit < fixtures/hooks/user-prompt-litwork.json
```

Reload local plugin metadata in Claude Code after hook edits:

```text
/reload-plugins
```

## LIT mark and reply probe

SessionStart draws the sunset mark at its smallest size (B-S, 24 cells wide) and
`litclaude vX.Y.Z` centred under it in `systemMessage`. The existing locked per-session rule state retains a separate
ignition receipt through resume and compact resets. Missing session identity or
unsafe/unwritable state suppresses this decoration; normal context still loads.
Ignition uses the same discovered project root as rules and compaction, so moving
between nested directories and the root cannot create a second receipt. Invalid
or symlinked cwd and missing project roots also suppress decoration; unsafe root
state never falls back to a nested state directory.
A compact event never repeats the session mark.

Activated UserPromptSubmit routes draw the B-S letters and sun down to the horizon,
then `🔥 LIT IGNITED · <discipline> 🔥` on its own row, in `systemMessage`. Inactive prompts stay silent.
`additionalContext` requires the model's reply to begin with exactly one
`🔥 **LIT IGNITED · <discipline>** 🔥` line. The system mark and reply probe are
separate outputs; the model must not draw ASCII art or emit a second probe.

Claude Code shows a hook's `additionalContext` inline only while it stays under 10,000
characters; a longer block reaches the model as a saved-file stub with a preview of about
2 KB. Each activated route therefore keeps its whole context under that limit and puts the
probe line, the activation-word note, the reply language, the `Skill(<route>)` request and
the mode contract first. The route's SKILL.md is named by its installed path inside
`<litclaude-skill-body>`, and the model loads it from there. The exact bare `handoff` prompt
still carries its canonical source inline, and `lit-scientific-visualization` now carries only
its stub's contract. The per-route byte budgets live in
`test/prompt-context-budget.test.mjs`.

A hook cannot read the terminal width, so both hook banners take their size from a
constant in `bin/litclaude-hook.js`, never from the column count. Colour is truecolor
or 256 colours; `NO_COLOR` or `CI` gives the mono glyph scene with no escape code, and
a locale that is not UTF-8 (an unset locale included) or `TERM=dumb` gives the plain
`LIT` line. The model-visible context never carries the mark. CLI output (install,
doctor, `--help`) draws the same sunset mark from `lib/synthwave-mark.mjs`, sized from
the terminal width, inside the existing installer frame. NO_COLOR and CI presence
(including empty values), non-TTY, and JSON suppress ANSI. A non-UTF-8 or unset locale
or TERM=dumb uses a plain `LIT` line. Functional install-step colors and progress
behavior retain their existing policy.

The plugin-local `lib/lit-mark.mjs` owns all three row exports and per-cell color
maps. The package CLI re-exports that module, and installed hooks import it from
their own plugin payload. `canonical-skill-resources.mjs` pins its bytes for the
installer and doctor. The test fixture `test/fixtures/litmark/ignition.json` pins
the selected rows independently; historical round6 fixtures no longer define the
current logo. `colorize()` accepts the three marks, native lockups with arbitrary
valid product labels, and their trimmed row copies; unrelated block rows use ivory.
The former `shadow` option is accepted but has no effect on this flat design.


### Design production skills

Leading `frontend-ui-ux` / `$frontend-ui-ux`, leading `visual-qa` / `$visual-qa` and the existing
interface-intent route select the interface skills. Both are now same-name stubs for the `design`
plugin of wjgoarxiv-skills: the hook adds each stub's mode contract, which tells the model to load
`Skill(design:frontend-ui-ux)` or `Skill(design:visual-qa)` when the session lists it and otherwise to
reply to a direct request with the install lines and build or verify nothing, and the exact installed
`SKILL.md` path. Since this release's prompt audit PostToolUse names only the language-server route after an edit, so
an interface edit no longer repeats either id.

The same route also fires on polish, audit and harden wording (polish, tighten up, 다듬어;
audit, read-only, just check, 점검, 검토만; harden, stress-test, hold up under, 튼튼하게,
견고하게) when the prompt names an interface surface. `lib/interface-mode.mjs` picks the mode
(`build` by default), and the activation context names a non-default mode for the moved skill to
take over. Prose, documents, servers and pipelines never match, and video, 영상, 모션 and 발표
wording never widens the route.

UI work inside the other lit workflows reaches the same skill. A lit-loop, litwork,
litgoal, native-workflow or frontend-ui-ux turn is armed at UserPromptSubmit
(`lib/interface-probe-gate.mjs`); PostToolUse records every edit to a file a browser renders
as the interface (`.html`, `.css` and its preprocessors, `.vue`, `.svelte`, `.astro`, `.tsx`,
`.jsx`) and every `node … interface-probe.mjs` run. The Stop hook then holds the turn until a
clean run follows the last interface edit, and its reason hands the interface part to
`frontend-ui-ux`. The frontend-ui-ux stub keeps `scripts/interface-probe.mjs` and its five modules for
this gate, so the probe runs with or without the design plugin installed. A clean run shows `Verdict: Approve (0 HIGH)` and no `BLOCKED:` line, or, when
its output went to a file, leaves an `--out` manifest newer than the edit with exit code 0, all
seven matrix rows and no HIGH finding. Empty output, a BLOCKED run and anything unreadable are
not clean. The gate
blocks at most twice per turn, then warns once and allows; after the first block, a reply with an
`Interface limitation: <reason>` line gets the warning at once. Unreadable state allows. Edits to
scripts, servers, command-line tools or docs, and turns outside a lit workflow, are never held.
lit-loop's SURFACE step and lit-plan's Verification rows say the same in prose.

Leading `readme-studio` / `$readme-studio` selects the README skill. It is now a same-name stub
for the `video-covers` plugin of wjgoarxiv-skills: the hook adds its mode contract, which tells the
model to load `Skill(video-covers:readme-studio)` when the session lists it and otherwise to reply
with the install lines and build no cover, and the exact installed `SKILL.md` path. Incidental,
quoted and near-miss tokens do not enroll that route. There is no dedicated command file. The
integrity check covers the stub's `SKILL.md`; the templates and helpers left with the body.

Leading `lit-diagram-drawer` / `$lit-diagram-drawer` selects the diagram skill. It is now a
same-name stub for the `figures` plugin of wjgoarxiv-skills: the hook adds its mode contract,
which tells the model to load `Skill(figures:lit-diagram-drawer)` when the session lists it and
otherwise to reply with the install lines and draw nothing, and the exact installed `SKILL.md`
path. `/litclaude:lit-diagram-drawer`
is Claude Code's own skill route and does not pass through the hook. The words
"diagram", "chart", or "visualization" alone activate nothing, so interface requests
keep reaching `frontend-ui-ux` and the exact bare `lit-scientific-visualization` route
is unchanged. Quoted, fenced, mid-sentence, and near-miss tokens stay inert.

Leading `lit-schematic` / `$lit-schematic` selects the schematic skill, and a `lit` prompt
with schematic wording selects it too: a strong noun (P&ID, PFD, BFD, plot plan, cutaway,
experimental setup, 계장도, 공정도, 모식도, 장치도, 실험 장치) is enough, while a weak noun
(schematic, isometric, apparatus, 사시도, 단면도) also needs a drawing or making verb and no
web-interface noun, so an isometric hero image for a landing page stays with `frontend-ui-ux`.
Ahead of the office route, a schematic request wins when it carries a drawing verb (그려, draw,
sketch); "lit P&ID 설명 보고서 작성해줘" asks for a document and still reaches `lit-docx`. The
hook adds the mode contract and the exact installed `SKILL.md` path on every such prompt.
`lit-schematic` is the same kind of stub for the `figures` plugin (`Skill(figures:lit-schematic)`).

Leading `lit-pptx` / `$lit-pptx` and `lit-docx` / `$lit-docx` select the office skills, and
so does a bare `lit` whose prompt both asks to make something (만들, 작성, 써줘, 정리해,
준비, 초안, make, write, draft, prepare, build, …) and names slides (발표자료, 발표, 슬라이드,
덱, PPT, 피피티, slides, deck, presentation, pptx) or a document (보고서, 리포트, 기획서,
제안서, 계획서, 문서, 워드, report, doc, docx, document, proposal, memo). A prompt that names
both activates both skills. `lit-pptx` is now a same-name stub for the `decks` plugin of
wjgoarxiv-skills: its mode contract tells the model to load `Skill(decks:lit-pptx)` when the
session lists it, and otherwise to reply with the install lines and build nothing. `lit-docx` is
the same kind of stub for the `documents` plugin (`Skill(documents:lit-docx)`). This check runs before the research, goal, and plan routes,
because the prompt asks for a file. Code documentation (README, API docs, docstrings,
`.md` files) and tool reports (bug, test, coverage, error) never take this route. The hook
adds each stub's mode contract and the exact installed `SKILL.md` path, and nothing else: the
bare-lit defaults and the style gate belong to the moved skills' own direction steps.

Leading `lit-typographic-motion` / `$lit-typographic-motion` selects the film-director skill,
and so does a bare `lit` whose prompt asks to make something (the office and interface verbs, plus
제작, 렌더링, render, produce, animate) and names a film: a compound (모션그래픽, 타이포 모션,
키네틱 타이포, 타이포그래피 영상, 가사 영상, 뮤직비디오, 오프닝 타이틀, 타이틀 시퀀스, motion
graphics, kinetic type, typographic motion, lyric video, music video, title sequence, opening
titles) or a bare 영상 / 비디오 / 동영상 / 클립 / video / clip. This check runs before the office
and interface routes, so "발표 영상" and "타이포그래피 영상" reach the film skill while "발표자료" and
"타이포그래피 정리" keep theirs. It does not fire for editing, trimming or captioning existing
footage, a video placed in a page or in slides, a script, thumbnail or summary about a video, UI
motion (hover, motion tokens), video as a software feature (a player, an upload), or a bare 모션 /
motion / 인트로 / intro. There is no token-free motion route, and the token-free interface fallback
no longer claims a video prompt. The hook adds the stub's mode contract, which tells the model to load
`Skill(video-covers:lit-typographic-motion)` when the session lists it and otherwise to reply with
the install lines and render nothing, and the exact installed `SKILL.md` path, within 4,096 bytes.
The film director moved to the `video-covers` plugin of wjgoarxiv-skills, and the motion completion
gate left with it: PostToolUse no longer records `motion.mjs` runs and the Stop hook no longer holds a
film turn, so the moved skill's own gate decides when a film is done.
