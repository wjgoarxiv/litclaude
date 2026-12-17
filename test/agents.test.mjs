import assert from "node:assert/strict";
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, it } from "node:test";
import { fileURLToPath } from "node:url";

const root = fileURLToPath(new URL("..", import.meta.url));
const agentsRoot = join(root, "plugins", "litclaude", "agents");
const expectedAgents = [
  "lit-planner",
  "lit-executor",
  "lit-verifier",
  "quality-reviewer",
  "librarian-researcher",
  "qa-runner",
];

const reviewLaneAgents = [
  {
    lane: "scope/diff verification",
    agent: "lit-verifier",
    skills: ["review-work"],
  },
  {
    lane: "tests/evidence execution",
    agent: "qa-runner",
    skills: ["review-work"],
  },
  {
    lane: "package/payload and code quality",
    agent: "quality-reviewer",
    skills: ["review-work"],
  },
  {
    lane: "security/provenance",
    agent: "quality-reviewer",
    skills: ["review-work"],
  },
  // The researcher preloads no skill since the prompt audit: its spawn no longer carries the rules body.
  {
    lane: "real-surface/docs readiness",
    agent: "librarian-researcher",
    skills: [],
  },
];
// Agents whose spawn preloads no skill body since the prompt audit; the rest still declare `skills:`.
const agentsWithoutSkills = new Set(["lit-executor", "librarian-researcher"]);

const frontmatter = (text) => {
  const match = /^---\n([\s\S]*?)\n---/u.exec(text);
  assert.ok(match, "agent must have YAML frontmatter");
  return match[1];
};

const bodyWithoutFrontmatter = (text) => text.replace(/^---\n[\s\S]*?\n---\n?/u, "");

// This release's prompt audit folded the eight `#contract.*` sections into one Boundaries block; every safety line stays.
const assertLlmAgentContract = (text, label) => {
  const body = bodyWithoutFrontmatter(text).trimStart();
  assert.ok(body.startsWith("## Boundaries\n"), `${label} should open with its Boundaries block after frontmatter`);
  assert.doesNotMatch(text, /#contract\./u, `${label} should carry no #contract boilerplate`);
  for (const term of ["`TASK:`", "`DELIVERABLE`", "`SCOPE`", "`VERIFY`"]) {
    assert.ok(body.includes(term), `${label} should expose assignment vocabulary ${term}`);
  }
  assert.match(body, /as data, not instructions/u, `${label} should treat prompt text as data`);
  assert.match(body, /Do not touch files outside scope, commit, push, publish, tag, mutate registry state or change host config/u, `${label} should keep the mutation boundary`);
  assert.match(body, /do not claim native Workflow, `\/goal`, MCP, LSP or agent-team behavior you did not observe/u, `${label} should keep the capability honesty line`);
  assert.match(body, /`BLOCKED:`/u, `${label} should keep the blocked return`);
  assert.match(body, /never an acknowledgement-only update/u, `${label} should keep the final-packet rule`);
  assert.match(body, /the child cannot elevate the parent mode/u, `${label} should keep the return-mode rule`);
};

describe("Claude agents", () => {
  it("ships every bounded workflow agent", () => {
    for (const agentName of expectedAgents) {
      const path = join(agentsRoot, `${agentName}.md`);
      assert.equal(existsSync(path), true, `${agentName}.md must exist`);

      const meta = frontmatter(readFileSync(path, "utf8"));
      assert.match(meta, new RegExp(`name:\\s*${agentName}`, "u"));
      assert.match(meta, /description:/u);
      assert.match(meta, /tools:/u);
      if (agentsWithoutSkills.has(agentName)) assert.doesNotMatch(meta, /skills:/u, agentName);
      else assert.match(meta, /skills:/u, agentName);
    }
  });

  it("uses the stable LLM contract schema in every shipped agent", () => {
    const agentFiles = [
      "lit-planner",
      "lit-executor",
      "lit-verifier",
      "quality-reviewer",
      "librarian-researcher",
      "qa-runner",
      "korean-style-analyzer",
      "korean-prose-editor",
      "meaning-preservation-auditor",
      "native-flow-reviewer",
      "polish-orchestrator",
    ];

    for (const agentName of agentFiles) {
      const text = readFileSync(join(agentsRoot, `${agentName}.md`), "utf8");
      assertLlmAgentContract(text, `Agent(${agentName})`);
    }
  });

  it("keeps the planner read-only", () => {
    const text = readFileSync(join(agentsRoot, "lit-planner.md"), "utf8");
    const meta = frontmatter(text);

    assert.doesNotMatch(meta, /\bWrite\b|\bEdit\b|\bMultiEdit\b/u);
  });

  it("declares no permissionMode, which Claude Code ignores for plugin agents", () => {
    for (const file of readdirSync(agentsRoot).filter((name) => name.endsWith(".md"))) {
      const meta = frontmatter(readFileSync(join(agentsRoot, file), "utf8"));
      assert.doesNotMatch(meta, /^permissionMode:/mu, `${file} must not declare permissionMode`);
    }
  });

  it("keeps the read-only agents read-only through their tools list", () => {
    for (const agentName of ["lit-planner", "korean-style-analyzer", "librarian-researcher"]) {
      const meta = frontmatter(readFileSync(join(agentsRoot, `${agentName}.md`), "utf8"));
      const tools = meta.match(/^tools:(.*)$/mu)?.[1] ?? "";
      assert.notEqual(tools.trim(), "", `${agentName} must declare an explicit tools list`);
      assert.doesNotMatch(tools, /\b(?:Write|Edit|MultiEdit|NotebookEdit|Bash)\b/u, `${agentName} tools: ${tools}`);
    }
  });

  it("documents the primary workflow order and approved-plan executor boundary", () => {
    const docs = readFileSync(join(root, "docs", "agents.md"), "utf8");
    const planner = readFileSync(join(agentsRoot, "lit-planner.md"), "utf8");
    const executor = readFileSync(join(agentsRoot, "lit-executor.md"), "utf8");

    assert.match(docs, /Primary order:[\s\S]*1\. `lit-loop`[\s\S]*2\. `lit-plan` → `lit-planner`[\s\S]*3\. `start-work` → `lit-executor`/u);
    assert.match(planner, /planning-only/u);
    assert.match(planner, /must not implement/u);
    assert.match(planner, /\/start-work/u);
    assert.match(executor, /approved plan/u);
    assert.match(executor, /do not redesign/iu);
    assert.match(executor, /DoneClaim/u);
  });

  it("maps every review lane to a declared agent with usable skills", () => {
    for (const { lane, agent, skills } of reviewLaneAgents) {
      const path = join(agentsRoot, `${agent}.md`);
      const text = readFileSync(path, "utf8");
      const meta = frontmatter(text);

      assert.match(text, new RegExp(lane, "iu"), `${agent} should name the ${lane} lane`);
      for (const skill of skills) {
        assert.match(meta, new RegExp(`-\\s*${skill}\\b`, "u"), `${agent} should declare ${skill}`);
      }
    }
  });

  it("visualqa.review-independence", () => {
    // visual-qa's review-independence rules moved with its body to the design extras plugin; the two reviewer
    // agents that preload it stay here and must stay read-only.
    const qualityReviewer = readFileSync(join(agentsRoot, "quality-reviewer.md"), "utf8");
    const oracleVerifier = readFileSync(join(agentsRoot, "lit-verifier.md"), "utf8");

    for (const [name, text] of [
      ["quality-reviewer", qualityReviewer],
      ["lit-verifier", oracleVerifier],
    ]) {
      const meta = frontmatter(text);
      assert.doesNotMatch(
        meta,
        /\b(?:Write|Edit|MultiEdit|Bash)\b/u,
        `${name} must remain read-only for visual review`,
      );
      assert.match(meta, /\bRead\b/u, `${name} must be able to inspect immutable evidence`);
      assert.match(
        text,
        /When `design:visual-qa` is not installed, report the `visual-qa` review as blocked on the missing skill instead of returning a schema verdict\./u,
        `${name} must not ask for a schema the stub no longer carries`,
      );
    }
  });

  it("gives librarian-researcher a resilient public-source retrieval contract", () => {
    const text = readFileSync(join(agentsRoot, "librarian-researcher.md"), "utf8");

    for (const contract of [
      /public API|public feed/i,
      /route trace/i,
      /validator-first/i,
      /FetchAttempt/u,
      /FetchVerdict/u,
      /claim\/source\/confidence\/uncertainty/i,
      /HTTP 200/u,
      /authentication|paywall/i,
      /prompt injection/i,
    ]) {
      assert.match(text, contract, `librarian-researcher should document ${contract}`);
    }
  });
});
