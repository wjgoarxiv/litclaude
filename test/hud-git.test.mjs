import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { existsSync, mkdirSync, mkdtempSync, readdirSync, rmSync, statSync, utimesSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import { hudGitStatus, hudGitLockPath } from "../plugins/litclaude/lib/hud-git.mjs";

// The status line is redrawn many times a minute. On a slow file system (a Windows drive read
// from WSL, a very large repository) one `git status` took 30 to 45 seconds and the redraws piled
// up. These tests pin the four limits that stop that: a cache, one run at a time, a time limit
// per git call, and no file-by-file listing of untracked folders.

const sandbox = () => {
  const root = mkdtempSync(join(tmpdir(), "litclaude-hud-git-"));
  const cwd = join(root, "repo");
  mkdirSync(cwd);
  return { root, cwd, env: { LITCLAUDE_HUD_STATE_ROOT: join(root, "state") } };
};

const timedOut = () => Object.assign(new Error("spawnSync git ETIMEDOUT"), { code: "ETIMEDOUT" });

const fakeGit = ({ branch = "main", status = "", upstream = true, counts = "0\t0", slowStatus = false, slowSync = false } = {}) => {
  const calls = [];
  const run = (args, timeoutMs) => {
    calls.push({ args, timeoutMs });
    if (args.includes("branch")) return `${branch}\n`;
    if (args.includes("status")) {
      if (slowStatus) throw timedOut();
      return status;
    }
    if (args.includes("rev-parse")) {
      if (!upstream) throw new Error("no upstream");
      return "origin/main\n";
    }
    if (args.includes("rev-list")) {
      if (slowSync) throw timedOut();
      return `${counts}\n`;
    }
    throw new Error(`unexpected git call: ${args.join(" ")}`);
  };
  return { calls, run };
};

test("the text keeps its shape: branch, changed count, and the sync mark", () => {
  const box = sandbox();
  try {
    const clean = fakeGit();
    assert.equal(hudGitStatus(box.cwd, { env: box.env, run: clean.run }), "main ✓");
    const other = sandbox();
    try {
      const dirty = fakeGit({ branch: "feat/x", status: " M a.js\n?? new/\n", counts: "2\t1" });
      assert.equal(hudGitStatus(other.cwd, { env: other.env, run: dirty.run }), "feat/x +2 ↑2↓1");
    } finally {
      rmSync(other.root, { recursive: true, force: true });
    }
  } finally {
    rmSync(box.root, { recursive: true, force: true });
  }
});

test("a second redraw inside the cache time reads the cache and starts no git process", () => {
  const box = sandbox();
  try {
    const git = fakeGit({ status: " M a.js\n" });
    let clock = 1_000_000;
    const first = hudGitStatus(box.cwd, { env: box.env, run: git.run, now: () => clock });
    const callsAfterFirst = git.calls.length;
    clock += 3_000;
    const second = hudGitStatus(box.cwd, { env: box.env, run: git.run, now: () => clock });
    assert.equal(second, first);
    assert.equal(git.calls.length, callsAfterFirst, "no new git call inside the cache time");
    clock += 60_000;
    hudGitStatus(box.cwd, { env: box.env, run: git.run, now: () => clock });
    assert.ok(git.calls.length > callsAfterFirst, "the cache expires and git runs again");
  } finally {
    rmSync(box.root, { recursive: true, force: true });
  }
});

test("every git call carries a time limit, and status does not list untracked folders file by file", () => {
  const box = sandbox();
  try {
    const git = fakeGit();
    hudGitStatus(box.cwd, { env: box.env, run: git.run, timeoutMs: 1500, statusTimeoutMs: 4000, budgetMs: 5000 });
    assert.equal(git.calls.length, 4);
    for (const call of git.calls) {
      const limit = call.args.includes("status") ? 4000 : 1500;
      assert.ok(call.timeoutMs >= 1 && call.timeoutMs <= limit, `${call.args.join(" ")}: ${call.timeoutMs}`);
    }
    const status = git.calls.find((call) => call.args.includes("status")).args;
    assert.ok(!status.includes("-uall"), "no -uall");
    assert.ok(status.includes("--untracked-files=normal"));
    assert.ok(status.includes("--no-optional-locks"));
  } finally {
    rmSync(box.root, { recursive: true, force: true });
  }
});

test("the whole collection shares one budget, so four slow calls cannot add up", () => {
  const box = sandbox();
  try {
    const seen = [];
    const started = Date.now();
    const run = (args, timeoutMs) => {
      seen.push(timeoutMs);
      // Each call uses up its whole allowance, like a git that answers at the last moment.
      const until = Date.now() + Math.min(timeoutMs, 40);
      while (Date.now() < until);
      if (args.includes("branch")) return "main\n";
      if (args.includes("status")) return "";
      if (args.includes("rev-parse")) return "origin/main\n";
      return "0\t0\n";
    };
    hudGitStatus(box.cwd, { env: box.env, run, timeoutMs: 40, statusTimeoutMs: 40, budgetMs: 100 });
    assert.equal(seen.length, 4);
    assert.ok(seen[3] <= 40 && seen[3] < seen[0] + 1, `the last call gets what is left: ${seen.join(", ")}`);
    assert.ok(seen[0] + seen[1] + seen[2] + seen[3] <= 100 + 3 || seen[3] === 1, `allowances fit the budget: ${seen.join(", ")}`);
    assert.ok(Date.now() - started < 1_000);
  } finally {
    rmSync(box.root, { recursive: true, force: true });
  }
});

test("a sync check that runs out of time leaves the mark out and never claims in sync", () => {
  const box = sandbox();
  try {
    const git = fakeGit({ status: " M a.js\n", slowSync: true });
    assert.equal(hudGitStatus(box.cwd, { env: box.env, run: git.run }), "main +1");
  } finally {
    rmSync(box.root, { recursive: true, force: true });
  }
});

test("a repository that keeps running out of time is asked after one minute, then less and less often, up to five", () => {
  const box = sandbox();
  try {
    const git = fakeGit({ slowStatus: true });
    let clock = 7_000_000;
    const tick = (ms) => {
      clock += ms;
      const before = git.calls.length;
      hudGitStatus(box.cwd, { env: box.env, run: git.run, now: () => clock });
      return git.calls.length > before;
    };
    assert.equal(tick(0), true);
    assert.equal(tick(59_000), false);
    assert.equal(tick(2_000), true, "second try after one minute");
    assert.equal(tick(119_000), false);
    assert.equal(tick(2_000), true, "third try after two more");
    assert.equal(tick(239_000), false);
    assert.equal(tick(2_000), true);
    assert.equal(tick(299_000), false);
    assert.equal(tick(2_000), true, "never longer than five minutes");
  } finally {
    rmSync(box.root, { recursive: true, force: true });
  }
});

test("a cached text with a control character, or a state folder owned by another account, is not used", { skip: process.platform === "win32" }, () => {
  const box = sandbox();
  try {
    const git = fakeGit();
    let clock = 2_000_000;
    hudGitStatus(box.cwd, { env: box.env, run: git.run, now: () => clock });
    const state = box.env.LITCLAUDE_HUD_STATE_ROOT;
    assert.equal(statSync(state).mode & 0o077, 0, "the state folder is private to the account");
    const file = join(state, readdirSync(state).find((name) => name.endsWith(".json")));
    writeFileSync(file, JSON.stringify({ cwd: box.cwd, text: "main \u001b[31mX", at: clock, ttlMs: 60_000 }));
    const calls = git.calls.length;
    assert.equal(hudGitStatus(box.cwd, { env: box.env, run: git.run, now: () => clock }), "main ✓");
    assert.ok(git.calls.length > calls, "the planted record is dropped and git is asked");
  } finally {
    rmSync(box.root, { recursive: true, force: true });
  }
});

test("the real git reports a timeout with the code this module looks for", () => {
  const box = sandbox();
  try {
    const error = (() => {
      try {
        execFileSync(process.execPath, ["-e", "setTimeout(() => {}, 5000)"], { timeout: 50, killSignal: "SIGKILL", stdio: "ignore" });
        return null;
      } catch (caught) {
        return caught;
      }
    })();
    assert.equal(error?.code, "ETIMEDOUT");
  } finally {
    rmSync(box.root, { recursive: true, force: true });
  }
});

test("a status that runs out of time shows the branch alone and is not retried on the next redraws", () => {
  const box = sandbox();
  try {
    const git = fakeGit({ branch: "main", slowStatus: true });
    let clock = 5_000_000;
    assert.equal(hudGitStatus(box.cwd, { env: box.env, run: git.run, now: () => clock }), "main");
    assert.ok(!git.calls.some((call) => call.args.includes("rev-list")), "no further git work after a timeout");
    const calls = git.calls.length;
    clock += 30_000;
    assert.equal(hudGitStatus(box.cwd, { env: box.env, run: git.run, now: () => clock }), "main");
    assert.equal(git.calls.length, calls, "a slow repository is left alone for minutes, not seconds");
    clock += 10 * 60_000;
    hudGitStatus(box.cwd, { env: box.env, run: git.run, now: () => clock });
    assert.ok(git.calls.length > calls, "it is tried again later");
  } finally {
    rmSync(box.root, { recursive: true, force: true });
  }
});

test("while another redraw is collecting, this one returns the last text and starts no git process", () => {
  const box = sandbox();
  try {
    const git = fakeGit({ status: " M a.js\n" });
    let clock = 9_000_000;
    const first = hudGitStatus(box.cwd, { env: box.env, run: git.run, now: () => clock });
    const calls = git.calls.length;
    clock += 60_000;
    const lock = hudGitLockPath(box.cwd, box.env);
    writeFileSync(lock, "busy");
    assert.equal(hudGitStatus(box.cwd, { env: box.env, run: git.run, now: () => clock }), first);
    assert.equal(git.calls.length, calls, "the lock holder is the only one that runs git");
    // A lock left by a killed process is taken over after a while.
    const old = new Date(Date.now() - 10 * 60_000);
    utimesSync(lock, old, old);
    hudGitStatus(box.cwd, { env: box.env, run: git.run, now: () => clock });
    assert.ok(git.calls.length > calls, "a stale lock does not block for ever");
    assert.equal(existsSync(lock), false, "the lock is released after a run");
  } finally {
    rmSync(box.root, { recursive: true, force: true });
  }
});

test("a branch lookup that runs out of time is also left alone for minutes", () => {
  const box = sandbox();
  try {
    let calls = 0;
    const run = () => {
      calls += 1;
      throw timedOut();
    };
    let clock = 3_000_000;
    assert.equal(hudGitStatus(box.cwd, { env: box.env, run, now: () => clock }), "");
    clock += 30_000;
    assert.equal(hudGitStatus(box.cwd, { env: box.env, run, now: () => clock }), "");
    assert.equal(calls, 1);
  } finally {
    rmSync(box.root, { recursive: true, force: true });
  }
});

test("the lock is released when git fails, and a folder that is no repository shows nothing", () => {
  const box = sandbox();
  try {
    const run = () => {
      throw new Error("fatal: not a git repository");
    };
    assert.equal(hudGitStatus(box.cwd, { env: box.env, run }), "");
    assert.equal(existsSync(hudGitLockPath(box.cwd, box.env)), false);
    assert.equal(hudGitStatus("", { env: box.env, run }), "");
    assert.equal(hudGitStatus(join(box.root, "missing"), { env: box.env, run }), "");
  } finally {
    rmSync(box.root, { recursive: true, force: true });
  }
});

test("with the real git: a new folder with many files counts once, and the cache file stays outside the repository", () => {
  const box = sandbox();
  try {
    const git = (...args) => execFileSync("git", ["-C", box.cwd, ...args], { stdio: ["ignore", "pipe", "ignore"], encoding: "utf8" });
    git("init", "-q", "-b", "main");
    mkdirSync(join(box.cwd, "new"));
    for (let i = 0; i < 25; i += 1) writeFileSync(join(box.cwd, "new", `f${i}.txt`), "x");
    assert.equal(hudGitStatus(box.cwd, { env: box.env, timeoutMs: 10_000, statusTimeoutMs: 10_000, budgetMs: 30_000 }), "main +1 ✓");
    assert.deepEqual(readdirSync(box.cwd).sort(), [".git", "new"], "nothing is written into the repository");
    assert.equal(git("status", "--porcelain").trim(), "?? new/");
  } finally {
    rmSync(box.root, { recursive: true, force: true });
  }
});
