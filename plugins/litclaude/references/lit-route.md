# LitClaude `lit` route: details on demand

The `lit` prompt hook sends a short form of these rules and points here. Read this file before you propose a
native goal, a Dynamic workflow or a subagent lane. `${CLAUDE_PLUGIN_ROOT}` below is the plugin folder that holds
this `references/` folder; the Bash tool leaves it unset, so write its absolute path.

## Multi-step, risky or long work (lit-loop)

A small task skips this section: do it directly, run its own check once, and load no other skill. Bigger work
follows the full loop. Define checkable success criteria before coding, use RED->GREEN tests, pair tests with real-surface evidence, checkpoint progress, and stop only when verified done or BLOCKED.

## Native goal (lit-loop, litwork, native workflow, lit-hijack)

Native goal: LitClaude can set /goal for this run. Run your own RED check as ordinary work: the script only prints and runs no check. Once your own RED check has failed and one check the project already has proves the objective, run `node "${CLAUDE_PLUGIN_ROOT}/scripts/goal-propose.mjs" --loop --check "<check>" <objective>` and, once the work is done in this turn (the question never replaces it), end your reply once with what it prints: the question, then its answer guide; only the user's exact `yes` on the next prompt lets the LitClaude mod run /goal when that turn ends. When the work is already finished, ask no goal question. If it prints `No goal set: <reason>`, or no single check proves the objective, go on without a goal and keep the durable `litgoal` ledger authoritative. Never type or send /goal yourself. Only a check the project already has counts: never write a file or a check to set a goal, and a read-only request gets none.

## Dynamic workflow (every `lit` work route)

Dynamic workflow: propose one for broad, risky, parallel, or long-running work; call the Workflow tool only after the user opts in or the session already permits it.

## Subagent delegation (routes that hand work to child agents)

Subagent delegation: pass the namespaced id as the Agent/Task subagent_type, not the bare name (litclaude:lit-planner plans, litclaude:lit-executor implements, litclaude:lit-verifier verifies, litclaude:qa-runner runs QA, litclaude:quality-reviewer reviews, litclaude:librarian-researcher researches). Start each child assignment with TASK: plus DELIVERABLE, SCOPE and VERIFY; wait for each completion notice and fall back only after a missing deliverable, an acknowledgement-only reply or a BLOCKED: report.
