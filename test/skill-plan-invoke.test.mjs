// Real invocation: a `lit` plan inlines the working core of each companion, asks for one decision line
// (`Skills: <id> use | <id> skip: <reason>`), and holds the first file write until every planned companion is
// decided. Reads are never held, and the hold lets go after two denies so it cannot deadlock.
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { after, describe, it } from "node:test";
import { fileURLToPath } from "node:url";
import { CORE_MAX_BYTES, CORES_MAX_BYTES, SKILL_CORES, coresFor } from "../plugins/litclaude/lib/skill-cores.mjs";
import { evaluateSkillPlanStop, evaluateSkillPlanWrite, recordSkillPlanTurn, turnSkillActivity } from "../plugins/litclaude/lib/skill-plan-gate.mjs";
import { buildSkillPlan, skillPlanContext } from "../plugins/litclaude/lib/skill-plan.mjs";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const plugin = join(root, "plugins", "litclaude");
const scratch = mkdtempSync(join(tmpdir(), "litclaude-skill-invoke-"));
after(() => rmSync(scratch, { recursive: true, force: true }));

let n = 0;
const project = () => {
  const dir = join(scratch, `p${++n}`);
  mkdirSync(dir, { recursive: true });
  return dir;
};
const at = (ms) => new Date(ms).toISOString();
const assistant = (ms, content) => JSON.stringify({ type: "assistant", timestamp: at(ms), message: { role: "assistant", content } });
const transcript = (dir, lines) => {
  const path = join(dir, "t.jsonl");
  writeFileSync(path, `${lines.join("\n")}\n`);
  return path;
};
const sid = (name) => `${name}-${process.pid}-${Date.now()}`;
const debugPlan = () => buildSkillPlan({ primary: "debugging", companions: [], installed: new Set(), loopBase: true });

const runHook = (event, input, cwd, home) => spawnSync(process.execPath, [join(plugin, "bin", "litclaude-hook.js"), event], {
  input: JSON.stringify(input), cwd, encoding: "utf8",
  env: { PATH: process.env.PATH, HOME: home, LITCLAUDE_HOME: join(home, ".litclaude"), CLAUDE_PLUGIN_ROOT: plugin },
});
const contextOf = (r) => {
  try { return JSON.parse(r.stdout).hookSpecificOutput?.additionalContext ?? ""; } catch { return ""; }
};

describe("skill cores", () => {
  it("each core stays small and the inlined set stays within its budget", () => {
    for (const [id, core] of Object.entries(SKILL_CORES)) assert.ok(Buffer.byteLength(core) <= CORE_MAX_BYTES, `${id} core is too long`);
    const all = coresFor(Object.keys(SKILL_CORES));
    assert.ok(Buffer.byteLength(all.join("\n")) <= CORES_MAX_BYTES);
    assert.ok(all.length >= 2);
  });

  it("has no imperative system framing", () => {
    for (const core of Object.values(SKILL_CORES)) assert.doesNotMatch(core, /\b(MUST|ALWAYS|NEVER|IMPORTANT|SYSTEM)\b/u);
  });
});

describe("plan context asks for one decision line and carries the cores", () => {
  it("a lit-loop plan with one companion inlines its core and the Skills: line", () => {
    const text = skillPlanContext(debugPlan());
    assert.match(text, /Core of debugging:\n1\. Reproduce/u);
    assert.match(text, /`Skills: debugging use`/u);
    assert.match(text, /Before the first file change/u);
    assert.doesNotMatch(text, /at turn end LitClaude stops once/u);
  });

  it("a user-named `lit +debug` plan carries the same core and Skills: line", () => {
    const forced = { skills: ["lit-loop", "debugging"], unknown: [] };
    const text = skillPlanContext(buildSkillPlan({ primary: "lit-loop", forced, installed: new Set(), loopBase: true }));
    assert.match(text, /keep it exactly/u);
    assert.match(text, /Core of debugging:\n1\. Reproduce/u);
    assert.match(text, /`Skills: debugging use`/u);
  });

  it("the real hook injects the core for `lit … debug it`, and plain prompts gain nothing", () => {
    const home = mkdtempSync(join(scratch, "home-"));
    const cwd = project();
    const lit = contextOf(runHook("user-prompt-submit", { hook_event_name: "UserPromptSubmit", prompt: "lit the invoice total is wrong, debug it and fix it", cwd, session_id: sid("inv-1"), transcript_path: join(cwd, "t.jsonl") }, cwd, home));
    assert.match(lit, /Core of debugging:/u);
    assert.match(lit, /Skills: /u);
    const plain = contextOf(runHook("user-prompt-submit", { hook_event_name: "UserPromptSubmit", prompt: "the invoice total is wrong, debug it", cwd, session_id: sid("inv-2"), transcript_path: join(cwd, "t.jsonl") }, cwd, home));
    assert.doesNotMatch(plain, /Core of /u);
  });
});

describe("decision line parsing", () => {
  it("reads `use` and `skip` from a Skills: line, with or without the plugin prefix", () => {
    const text = assistant(1100, [{ type: "text", text: "Skills: debugging use | litclaude:refactor skip: nothing to restructure" }]);
    const { decided, skipped } = turnSkillActivity(text, 1000);
    assert.deepEqual([...decided].sort(), ["debugging", "refactor"]);
    assert.deepEqual([...skipped], ["refactor"]);
  });
});

describe("first-write gate", () => {
  const arm = (cwd, sessionId) => recordSkillPlanTurn(cwd, { sessionId, plan: debugPlan(), now: 1000 });
  const write = { tool_name: "Write", tool_input: { file_path: "x.py", content: "x" } };

  it("lets the first undecided write through with a reminder that names the skill, and is quiet after a Skills: line", () => {
    const cwd = project();
    arm(cwd, "w1");
    const empty = transcript(cwd, [assistant(1100, [{ type: "text", text: "Looking around first." }])]);
    const first = evaluateSkillPlanWrite({ cwd, sessionId: "w1", transcriptPath: empty, ...write, now: 2000 });
    assert.equal(first.action, "remind");
    assert.match(first.reason, /`Skills: debugging use`/u);
    assert.match(first.reason, /went through/u);
    const decided = transcript(cwd, [assistant(1100, [{ type: "text", text: "Skills: debugging use" }])]);
    assert.equal(evaluateSkillPlanWrite({ cwd, sessionId: "w1", transcriptPath: decided, ...write, now: 2100 }).action, "allow");
  });

  it("a Skill call or a SKIP line also settles it", () => {
    const cwd = project();
    arm(cwd, "w2");
    const loaded = transcript(cwd, [assistant(1100, [{ type: "tool_use", name: "Skill", input: { skill: "litclaude:debugging" } }])]);
    assert.equal(evaluateSkillPlanWrite({ cwd, sessionId: "w2", transcriptPath: loaded, ...write, now: 2000 }).action, "allow");
    const cwd2 = project();
    arm(cwd2, "w3");
    const skipped = transcript(cwd2, [assistant(1100, [{ type: "text", text: "SKIP debugging: the cause is already known" }])]);
    assert.equal(evaluateSkillPlanWrite({ cwd: cwd2, sessionId: "w3", transcriptPath: skipped, ...write, now: 2000 }).action, "allow");
  });

  it("never blocks, and reminds once per turn", () => {
    const cwd = project();
    arm(cwd, "w4");
    const empty = transcript(cwd, [assistant(1100, [{ type: "text", text: "..." }])]);
    const call = (now) => evaluateSkillPlanWrite({ cwd, sessionId: "w4", transcriptPath: empty, ...write, now }).action;
    assert.deepEqual([call(2000), call(2100), call(2200)], ["remind", "allow", "allow"]);
  });

  it("quoted `>` in a read-only command is not a write", () => {
    const cwd = project();
    arm(cwd, "w6");
    const empty = transcript(cwd, [assistant(1100, [{ type: "text", text: "..." }])]);
    for (const command of ['grep -rn "=>" src', 'git log --format="%h -> %s"']) {
      assert.equal(evaluateSkillPlanWrite({ cwd, sessionId: "w6", transcriptPath: empty, tool_name: "Bash", tool_input: { command }, now: 2000 }).action, "allow", command);
    }
    assert.equal(evaluateSkillPlanWrite({ cwd, sessionId: "w6", transcriptPath: empty, tool_name: "Bash", tool_input: { command: 'echo "x" > out.txt' }, now: 2000 }).action, "remind");
  });

  it("a coreless companion gets no reminder, and a `Skills: … use` line does not settle it at Stop", () => {
    const cwd = project();
    const plan = buildSkillPlan({ primary: "lit-loop", forced: { skills: ["lit-loop", "lit-commit"], unknown: [] }, installed: new Set(), loopBase: true });
    recordSkillPlanTurn(cwd, { sessionId: "w7", plan, now: 1000 });
    const used = transcript(cwd, [assistant(1100, [{ type: "text", text: "Skills: lit-commit use" }])]);
    assert.equal(evaluateSkillPlanWrite({ cwd, sessionId: "w7", transcriptPath: used, ...write, now: 2000 }).action, "allow");
    assert.equal(evaluateSkillPlanStop({ cwd, sessionId: "w7", transcriptPath: used, now: 2100 }).action, "block");
  });

  it("never holds reads, searches or read-only Bash, and never holds a session without a plan", () => {
    const cwd = project();
    arm(cwd, "w5");
    const empty = transcript(cwd, [assistant(1100, [{ type: "text", text: "..." }])]);
    for (const [tool_name, tool_input] of [["Read", { file_path: "x" }], ["Grep", { pattern: "x" }], ["Bash", { command: "pytest -q" }], ["Bash", { command: "git status" }]]) {
      assert.equal(evaluateSkillPlanWrite({ cwd, sessionId: "w5", transcriptPath: empty, tool_name, tool_input, now: 2000 }).action, "allow", tool_name);
    }
    assert.equal(evaluateSkillPlanWrite({ cwd, sessionId: "none", transcriptPath: empty, ...write, now: 2000 }).action, "allow");
  });

  it("counts an editing Bash call such as sed -i or a redirect into a file as a first change", () => {
    const cwd = project();
    arm(cwd, "w6");
    const empty = transcript(cwd, [assistant(1100, [{ type: "text", text: "..." }])]);
    assert.equal(evaluateSkillPlanWrite({ cwd, sessionId: "w6", transcriptPath: empty, tool_name: "Bash", tool_input: { command: "sed -i 's/a/b/' x.py" }, now: 2000 }).action, "remind");
  });

  it("the real hooks: `lit … debug it` arms the reminder; the guard lets the Write run and adds the line once", () => {
    const home = mkdtempSync(join(scratch, "home-"));
    const cwd = project();
    const t = join(cwd, "t.jsonl");
    writeFileSync(t, "");
    const session = sid("e2e-1");
    runHook("user-prompt-submit", { hook_event_name: "UserPromptSubmit", prompt: "lit the invoice total is wrong, debug it and fix it", cwd, session_id: session, transcript_path: t }, cwd, home);
    const guard = () => {
      const r = spawnSync(process.execPath, [join(plugin, "bin", "litclaude-guard.js"), "pre-tool-use"], {
        input: JSON.stringify({ hook_event_name: "PreToolUse", tool_name: "Write", tool_input: { file_path: join(cwd, "x.py"), content: "x = 1\n" }, cwd, session_id: session, transcript_path: t }),
        cwd, encoding: "utf8", env: { PATH: process.env.PATH, HOME: home, LITCLAUDE_HOME: join(home, ".litclaude"), CLAUDE_PLUGIN_ROOT: plugin },
      });
      if (!r.stdout.trim()) return { decision: "allow", context: "" };
      const out = JSON.parse(r.stdout).hookSpecificOutput ?? {};
      return { decision: out.permissionDecision ?? "allow", context: out.additionalContext ?? "" };
    };
    const first = guard();
    assert.equal(first.decision, "allow");
    assert.match(first.context, /`Skills: debugging use`/u);
    assert.doesNotMatch(guard().context, /Skills: debugging use/u);
  });

  it("the Stop backstop counts a `use` decision as settled", () => {
    const cwd = project();
    arm(cwd, "w7");
    const decided = transcript(cwd, [assistant(1100, [{ type: "text", text: "Skills: debugging use" }])]);
    assert.equal(evaluateSkillPlanStop({ cwd, sessionId: "w7", transcriptPath: decided, now: 3000 }).action, "allow");
  });
});
