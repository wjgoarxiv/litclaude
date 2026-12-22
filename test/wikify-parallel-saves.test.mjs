// Several sessions or lanes can save a note at the same moment, also the very first one in a project. Every save has to
// wait its turn: none is refused and none is lost.
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { mkdtempSync, readFileSync, realpathSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test from "node:test";

const moduleUrl = new URL("../plugins/litclaude/lib/wikify-knowledge.mjs", import.meta.url).href;
const saver = `
const { captureKnowledgeEvent } = await import(${JSON.stringify(moduleUrl)});
const [root, id, at, count] = process.argv.slice(1);
while (Date.now() < Number(at)) { /* start together */ }
for (let n = 0; n < Number(count); n += 1) {
  const receipt = captureKnowledgeEvent(root, { kind: "fact", text: \`note \${id}-\${n}\`, provenance: { ref: "test" }, evidence: { ref: "docs/a.md" } });
  if (!receipt.written) throw new Error(JSON.stringify(receipt));
}`;

const save = (root, id, at, count) => new Promise((resolve) => {
  const child = spawn(process.execPath, ["--input-type=module", "-e", saver, root, String(id), String(at), String(count)], { stdio: ["ignore", "ignore", "pipe"] });
  let stderr = "";
  child.stderr.on("data", (chunk) => { stderr += chunk; });
  child.on("close", (status) => resolve({ status, stderr }));
});

const round = async (count) => {
  const root = realpathSync(mkdtempSync(join(tmpdir(), "litclaude-parallel-saves-")));
  try {
    const at = Date.now() + 500;
    const results = await Promise.all([0, 1, 2, 3].map((id) => save(root, id, at, count)));
    for (const result of results) assert.equal(result.status, 0, result.stderr);
    const saved = readFileSync(join(root, ".litclaude", "knowledge", "claims.jsonl"), "utf8").trim().split("\n").map((line) => JSON.parse(line).text);
    assert.deepEqual(saved.sort(), [0, 1, 2, 3].flatMap((id) => Array.from({ length: count }, (_, n) => `note ${id}-${n}`)).sort());
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
};

test("four savers can write the first notes of a project together", async () => {
  for (let n = 0; n < 6; n += 1) await round(1);
});

test("four savers that keep writing all get their turn", () => round(25));
