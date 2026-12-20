// The suite runs with --test-force-exit, which calls process.exit() as soon as a file's tests are done.
// On macOS a pipe write is asynchronous, so the exit cut off the last results a test file had reported
// and the run stayed green with tests missing (9.215). The preload makes those writes blocking.
import { spawnSync } from "node:child_process";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import test from "node:test";
import assert from "node:assert/strict";

const PRELOAD = join(dirname(fileURLToPath(import.meta.url)), "helpers", "scrub-ambient-env.mjs");
const SIZE = 4_000_000;

for (const stream of ["stdout", "stderr"]) {
  test(`a test process that exits at once still delivers everything it wrote to ${stream}`, () => {
    const code = `process.${stream}.write("x".repeat(${SIZE})); process.exit(0);`;
    const result = spawnSync(process.execPath, ["--import", PRELOAD, "-e", code], { encoding: "utf8", maxBuffer: SIZE * 2 });
    assert.equal(result.status, 0);
    assert.equal(result[stream].length, SIZE);
  });
}
