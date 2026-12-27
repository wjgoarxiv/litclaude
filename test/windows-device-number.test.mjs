// Node 22.15 on Windows gives device 0 from `lstat` and the volume's real number from `fstat` for the same file. Every read
// that compares the two must still accept the file. A child process plays that Node: win32, and device 0 for a path.
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";
import { sameDevice } from "../plugins/litclaude/lib/secure-path-read.mjs";

const lib = (name) => JSON.stringify(new URL(`../plugins/litclaude/lib/${name}`, import.meta.url).href);
const asOldWindowsNode = (dir, platform, body) => {
  const script = `
    import fs from "node:fs";
    import { syncBuiltinESMExports } from "node:module";
    Object.defineProperty(process, "platform", { value: ${JSON.stringify(platform)} });
    const real = fs.lstatSync;
    fs.lstatSync = (...args) => { const stat = real(...args); if (stat) stat.dev = 0; return stat; };
    syncBuiltinESMExports();
    ${body}`;
  const result = spawnSync(process.execPath, ["--input-type=module", "-e", script], { cwd: dir, encoding: "utf8" });
  assert.equal(result.status, 0, result.stderr);
  return JSON.parse(result.stdout);
};
const inFolder = (fn) => {
  const dir = mkdtempSync(join(tmpdir(), "litclaude-device-"));
  try { return fn(dir); } finally { rmSync(dir, { recursive: true, force: true }); }
};
const readBody = `
  const { readRegularStable } = await import(${lib("secure-path-read.mjs")});
  const read = readRegularStable(process.cwd(), process.cwd() + "/plan.md", undefined, { maxBytes: 1000 });
  console.log(JSON.stringify({ failure: read.failure ?? null, text: read.bytes?.toString() ?? null }));`;

test("a file whose path stat names no device is read on Windows, and refused elsewhere", () => inFolder((dir) => {
  writeFileSync(join(dir, "plan.md"), "- [ ] 1. Row\n");
  assert.deepEqual(asOldWindowsNode(dir, "win32", readBody), { failure: null, text: "- [ ] 1. Row\n" });
  assert.notEqual(asOldWindowsNode(dir, "linux", readBody).failure, null);
}));

test("the owner lock is taken, read and given back on such a Node", () => inFolder((dir) => {
  const seen = asOldWindowsNode(dir, "win32", `
    const { acquireOwnerLock, readOwnerLock, releaseOwnerLock } = await import(${lib("owner-lock.mjs")});
    const lock = process.cwd() + "/state.lock";
    const owner = acquireOwnerLock(lock, { timeoutMs: 300 });
    console.log(JSON.stringify({ read: readOwnerLock(lock)?.nonce === owner.nonce, released: Boolean(releaseOwnerLock(lock, owner)) }));`);
  assert.deepEqual(seen, { read: true, released: true });
}));

test("a plan is scaffolded, and found again by the next run, on such a Node", () => inFolder((dir) => {
  const preload = `data:text/javascript,${encodeURIComponent(`
    import fs from "node:fs";
    import { syncBuiltinESMExports } from "node:module";
    Object.defineProperty(process, "platform", { value: "win32" });
    const sync = fs.lstatSync;
    const later = fs.promises.lstat;
    fs.lstatSync = (...args) => { const stat = sync(...args); if (stat) stat.dev = 0; return stat; };
    fs.promises.lstat = async (...args) => Object.assign(await later(...args), { dev: 0 });
    syncBuiltinESMExports();`)}`;
  const script = fileURLToPath(new URL("../plugins/litclaude/scripts/scaffold-plan.mjs", import.meta.url));
  for (const round of ["first", "second"]) {
    const result = spawnSync(process.execPath, ["--import", preload, script, "sample"], { cwd: dir, encoding: "utf8" });
    assert.equal(result.status, 0, `${round}: ${result.stderr}`);
  }
}));

test("two known device numbers still have to match", () => {
  assert.equal(sameDevice(0, 7, "win32"), true);
  assert.equal(sameDevice(7n, 0n, "win32"), true);
  assert.equal(sameDevice(7, 8, "win32"), false);
  assert.equal(sameDevice(0, 7, "linux"), false);
  assert.equal(sameDevice(undefined, 7, "win32"), false);
});
