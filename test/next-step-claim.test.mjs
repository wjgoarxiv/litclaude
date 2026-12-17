// `go` takes the session's next-step record once. Several hook processes can reach it at the same moment, so the take must
// be exclusive: exactly one of them gets the record, on every platform. (A claim decided by deleting a file is not: on macOS
// several processes can all delete the same name and all win.)
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { existsSync, mkdtempSync, readdirSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { test } from "node:test";
import { fileURLToPath, pathToFileURL } from "node:url";

import { nextStepPath, takeNextStep, writeNextStep } from "../plugins/litclaude/lib/rewind/next-step.mjs";

const lib = pathToFileURL(join(dirname(fileURLToPath(import.meta.url)), "..", "plugins", "litclaude", "lib", "rewind", "next-step.mjs")).href;
const WORKERS = 4;
const ROUNDS = 25;

const child = (stateRoot, sessionId, start) => new Promise((resolve) => {
  const program = `
    const [lib, stateRoot, sessionId, start] = process.argv.slice(1);
    const { takeNextStep } = await import(lib);
    while (Date.now() < Number(start)) {}
    process.stdout.write(takeNextStep(stateRoot, sessionId) === null ? "0" : "1");
  `;
  const run = spawn(process.execPath, ["--input-type=module", "-e", program, lib, stateRoot, sessionId, String(start)]);
  let text = "";
  run.stdout.on("data", (chunk) => { text += chunk; });
  run.on("close", () => resolve(Number(text)));
});

test("a next-step record is taken by exactly one of several processes that reach it together", async (t) => {
  const root = mkdtempSync(join(tmpdir(), "litclaude-next-step-"));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  const bad = [];
  for (let round = 0; round < ROUNDS; round += 1) {
    const sessionId = `race-${round}`;
    writeNextStep(root, sessionId, { kind: "continue-work", target: { workId: "w" } });
    const wins = (await Promise.all(Array.from({ length: WORKERS }, () => child(root, sessionId, Date.now() + 200)))).reduce((a, b) => a + b, 0);
    if (wins !== 1) bad.push(`round ${round}: ${wins} processes got the record`);
    assert.equal(existsSync(nextStepPath(root, sessionId)), false, "the record is gone after the take");
  }
  assert.deepEqual(bad, []);
});

test("a take leaves no claim file behind, and a missing, stale or unreadable record still answers null", (t) => {
  const root = mkdtempSync(join(tmpdir(), "litclaude-next-step-"));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  assert.equal(takeNextStep(root, "none"), null);
  writeNextStep(root, "s1", { kind: "continue-work", target: null }, new Date("2026-01-01T00:00:00Z"));
  assert.equal(takeNextStep(root, "s1", Date.parse("2026-01-02T00:00:00Z")), null, "older than 30 minutes");
  writeNextStep(root, "s2", { kind: "continue-work", target: { workId: "w" } });
  const taken = takeNextStep(root, "s2");
  assert.deepEqual({ kind: taken.kind, target: taken.target }, { kind: "continue-work", target: { workId: "w" } });
  assert.ok(Number.isFinite(Date.parse(taken.at)), "the record's own time comes back, so a refused go can put it back");
  assert.equal(takeNextStep(root, "s2"), null, "taken once");
  assert.deepEqual(readdirSync(dirname(nextStepPath(root, "s2"))).filter((name) => name.includes(".taken.")), []);
});
