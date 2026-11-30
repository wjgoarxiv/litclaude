// The humanizer scanner skips internal files (plans, evidence, ledgers, handoff files, the product's own dot folders).
// It must read that from the project root down: a project that merely lives under such a folder is still scanned.
import assert from "node:assert/strict";
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { describe, it } from "node:test";
import { fileURLToPath } from "node:url";

import { evaluateDeliverableHedgeGuard } from "../plugins/litclaude/lib/deliverable-hedge-guard.mjs";
import { parseRules, scanNegationClusters, scanText } from "../plugins/litclaude/skills/lit-humanizer/scripts/core.mjs";

const skillRoot = join(dirname(fileURLToPath(import.meta.url)), "..", "plugins", "litclaude", "skills", "lit-humanizer");
const rules = parseRules(readFileSync(join(skillRoot, "rules.json"), "utf8"));
const rule = rules.find((candidate) => candidate.id === "en-bold-deliverable-label");
const TEXT = "**Evidence:** private";
const NEGATIONS = "It is not a plan, is not a ledger and is not a record.";

const hits = (file) => scanText(TEXT, [rule], file).length;

const makeTree = (t, ...below) => {
  const base = mkdtempSync(join(tmpdir(), "litclaude-internal-"));
  t.after(() => rmSync(base, { recursive: true, force: true }));
  const root = join(base, ...below);
  mkdirSync(root, { recursive: true });
  return root;
};

describe("internal-path skip reads the path inside the project", () => {
  it("scans docs/ of a project that lives under plans/, a dot folder and evidence/", (t) => {
    const project = makeTree(t, "plans", ".litscratch", "evidence", "proj");
    mkdirSync(join(project, ".git"));
    assert.ok(hits(join(project, "docs", "a.md")) >= 1, "docs/ is scanned");
    assert.ok(hits(join(project, "README.md")) >= 1, "a root file is scanned");
    assert.ok(scanNegationClusters(NEGATIONS, join(project, "docs", "a.md")).length >= 1, "the negation scan reads it the same way");
  });

  it("still skips plans/, evidence/, a ledger folder, handoff files and the product's dot folders inside the project", (t) => {
    const project = makeTree(t, "plans", ".litscratch", "evidence", "proj");
    mkdirSync(join(project, ".git"));
    for (const inside of [["plans", "x.md"], ["evidence", "r.md"], ["ledgers", "l.md"], [".litclaude", "state.md"], [".hermes", "n.md"], ["docs", "HANDOFF.md"], ["docs", "HANDOFF_x.md"]]) {
      assert.equal(hits(join(project, ...inside)), 0, inside.join("/"));
    }
    assert.equal(scanNegationClusters(NEGATIONS, join(project, "plans", "x.md")).length, 0);
  });

  it("finds the project root at the nearest .git, and a .git file (a linked worktree) counts too", (t) => {
    const outer = makeTree(t, "plans", "outer");
    mkdirSync(join(outer, ".git"));
    const inner = join(outer, "docs", "inner");
    mkdirSync(inner, { recursive: true });
    writeFileSync(join(inner, ".git"), "gitdir: ../../.git/worktrees/inner\n");
    assert.ok(hits(join(inner, "docs", "a.md")) >= 1, "inner project, nearest .git");
    assert.equal(hits(join(inner, "plans", "a.md")), 0);
  });

  it("the pre-write guard blocks a deliverable in a project under plans/ and still ignores the project's own plans/", (t) => {
    const project = makeTree(t, "plans", ".litscratch", "evidence", "proj");
    mkdirSync(join(project, ".git"));
    const guard = (relative) => evaluateDeliverableHedgeGuard({
      input: { cwd: project, tool_name: "Write", tool_input: { file_path: join(project, relative), content: TEXT } },
      pluginRoot: join(skillRoot, "..", ".."),
    });
    assert.equal(guard("report.md").status, "block");
    assert.equal(guard(join("plans", "report.md")).status, "clean");
  });

  it("keeps the old reading when no .git sits above the file, and for a relative path", (t) => {
    const loose = makeTree(t, "plans", "loose");
    assert.equal(hits(join(loose, "docs", "a.md")), 0, "the whole path counts, plans/ included");
    const open = makeTree(t, "notes", "loose");
    assert.ok(hits(join(open, "docs", "a.md")) >= 1);
    assert.equal(hits("plans/x.md"), 0);
    assert.ok(hits("docs/a.md") >= 1);
    assert.ok(hits("<stdin>") >= 1);
  });
});
