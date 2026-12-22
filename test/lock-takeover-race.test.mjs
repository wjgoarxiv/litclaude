// Two callers can judge the same abandoned start-work lock. The quicker one removes it and a new holder makes its own;
// the slower one still acts on the old judgement. Each case forces that moment through `node:fs`.
import assert from "node:assert/strict";
import fs from "node:fs";
import { syncBuiltinESMExports } from "node:module";
import { tmpdir } from "node:os";
import { basename, dirname, join } from "node:path";
import { describe, it } from "node:test";

import { acquireStartWorkLock } from "../plugins/litclaude/lib/start-work-lifecycle.mjs";

const real = { ...fs };
const longAgo = new Date(Date.now() - 60 * 60 * 1000);

const plant = (lockDir, owner) => {
  real.mkdirSync(lockDir, { recursive: true });
  if (owner) real.writeFileSync(join(lockDir, "owner.json"), `${JSON.stringify(owner)}\n`);
};

// Runs `acquire` with `name` patched so that `swap` happens once, just before the first call `when` accepts.
const withSwap = (name, when, swap, acquire) => {
  let swapped = false;
  fs[name] = (...args) => {
    if (!swapped && when(...args)) {
      swapped = true;
      swap();
    }
    return real[name](...args);
  };
  syncBuiltinESMExports();
  try {
    acquire();
  } finally {
    fs[name] = real[name];
    syncBuiltinESMExports();
  }
  assert.ok(swapped, "the hand-over happened");
};

const withLock = (fn) => {
  const root = real.mkdtempSync(join(tmpdir(), "litclaude-lock-race-"));
  try {
    fn(root, join(root, ".litclaude", "start-work", ".lock"));
  } finally {
    real.rmSync(root, { recursive: true, force: true });
  }
};

const litter = (lockDir) => real.readdirSync(dirname(lockDir)).filter((name) => name.includes(".stale."));

describe("an abandoned start-work lock is taken over once", () => {
  it("leaves a new holder's folder alone while it has no owner record yet", () => withLock((root, lockDir) => {
    plant(lockDir);
    real.utimesSync(lockDir, longAgo, longAgo);
    let fresh;
    withSwap("writeFileSync", (path) => String(path).endsWith(".takeover"), () => {
      real.renameSync(lockDir, `${lockDir}-old`);
      plant(lockDir);
      fresh = real.lstatSync(lockDir).ino;
    }, () => assert.throws(() => acquireStartWorkLock(root, { timeoutMs: 100 }), /timed out/u));
    assert.equal(real.lstatSync(lockDir).ino, fresh);
    assert.deepEqual(litter(lockDir), []);
  }));

  it("does not clear a contender's claim that is still being written", () => withLock((root, lockDir) => {
    plant(lockDir, { nonce: "dead-owner", pid: 999_999, acquired_at_ms: 0 });
    const claim = `${lockDir}.takeover`;
    real.writeFileSync(claim, "");
    assert.throws(() => acquireStartWorkLock(root, { timeoutMs: 100 }), /timed out/u);
    assert.equal(real.existsSync(claim), true);
    real.utimesSync(claim, longAgo, longAgo);
    assert.ok(acquireStartWorkLock(root, { timeoutMs: 300 }).nonce, "a claim left empty long ago is cleared");
  }));

  it("never removes the folder a new holder made while this one was slow to write its owner record", () => withLock((root, lockDir) => {
    const next = { nonce: "next-holder", pid: process.pid, acquired_at_ms: Date.now() };
    withSwap("writeFileSync", (path) => basename(String(path)) === "owner.json", () => {
      real.rmSync(lockDir, { recursive: true });
      plant(lockDir, next);
    }, () => assert.throws(() => acquireStartWorkLock(root, { timeoutMs: 100 }), /timed out/u));
    assert.equal(JSON.parse(real.readFileSync(join(lockDir, "owner.json"), "utf8")).nonce, next.nonce);
  }));

  it("takes a dead holder's lock over where the file system reports the change time as the birth time", () => withLock((root, lockDir) => {
    plant(lockDir, { nonce: "dead-owner", pid: 999_999, acquired_at_ms: 0 });
    fs.lstatSync = (...args) => {
      const stats = real.lstatSync(...args);
      if (stats) stats.birthtimeMs = stats.ctimeMs;
      return stats;
    };
    syncBuiltinESMExports();
    try {
      assert.ok(acquireStartWorkLock(root, { timeoutMs: 300 }).nonce);
    } finally {
      fs.lstatSync = real.lstatSync;
      syncBuiltinESMExports();
    }
    assert.deepEqual(real.readdirSync(dirname(lockDir)), [basename(lockDir)], "no claim and no moved folder stays behind");
  }));

  it("removes its own claim only, never one another contender made meanwhile", () => withLock((root, lockDir) => {
    plant(lockDir, { nonce: "dead-owner", pid: 999_999, acquired_at_ms: 0 });
    const claim = `${lockDir}.takeover`;
    withSwap("renameSync", (from) => String(from) === lockDir, () => real.writeFileSync(claim, "another contender\n"),
      () => assert.ok(acquireStartWorkLock(root, { timeoutMs: 300 }).nonce));
    assert.equal(real.readFileSync(claim, "utf8"), "another contender\n");
  }));

  it("goes on when its own claim is gone after the takeover", () => withLock((root, lockDir) => {
    plant(lockDir, { nonce: "dead-owner", pid: 999_999, acquired_at_ms: 0 });
    withSwap("renameSync", (from) => String(from) === lockDir, () => real.rmSync(`${lockDir}.takeover`),
      () => assert.ok(acquireStartWorkLock(root, { timeoutMs: 0 }).nonce));
  }));

  it("keeps the claim of a live process that is slow, whatever stale window the caller passed", () => withLock((root, lockDir) => {
    plant(lockDir, { nonce: "dead-owner", pid: 999_999, acquired_at_ms: 0 });
    const claim = `${lockDir}.takeover`;
    const threeSecondsAgo = new Date(Date.now() - 3000);
    real.writeFileSync(claim, `${process.pid} other\n`);
    real.utimesSync(claim, threeSecondsAgo, threeSecondsAgo);
    assert.throws(() => acquireStartWorkLock(root, { timeoutMs: 100, staleMs: 1000 }), /timed out/u);
    assert.equal(real.existsSync(claim), true);
  }));
});
