// Hotfix 9.213 (2026-12-20): an `update` the user types is never held back by the 24 hour back-off a failed
// background install leaves; only the background auto-update waits. The doctor never advises a version older than
// the one installed.
import assert from "node:assert/strict";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, it } from "node:test";

import { automaticUpdateDoctorLines, runAutomaticUpdate } from "../plugins/litclaude/lib/automatic-update.mjs";

const GENERATION = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
const tty = { isTTY: true, write() {} };
const now = Date.parse("2026-10-11T00:00:00.000Z");

const failedTargetHome = () => {
  const home = mkdtempSync(join(tmpdir(), "litclaude-typed-update-"));
  const litHome = join(home, "lit");
  const claudeHome = join(home, "claude");
  mkdirSync(join(litHome, "update-notifier", "automatic"), { recursive: true });
  const stamp = new Date(now - 1_000).toISOString();
  writeFileSync(join(litHome, "update-notifier", "latest.json"), `${JSON.stringify({ schema: 3, packageName: "@litfamily/litclaude", latestVersion: "9.9.9", checkedAt: stamp, attemptedAt: stamp, generation: GENERATION })}\n`);
  writeFileSync(join(litHome, "update-notifier", "automatic", "receipt.json"), `${JSON.stringify({
    schema: 1, generation: GENERATION, status: "rolled-back", packageName: "@litfamily/litclaude", fromVersion: "0.3.40", targetVersion: "9.9.9", finishedAt: new Date(now - 60 * 60 * 1_000).toISOString(),
  })}\n`);
  return { home, litHome, claudeHome };
};

const run = ({ litHome, claudeHome }, surface, spawned) => runAutomaticUpdate({
  surface,
  command: surface === "management" ? "update" : undefined,
  currentVersion: "0.3.40",
  cachePath: join(litHome, "update-notifier", "latest.json"),
  litHome,
  claudeHome,
  env: { LITCLAUDE_HOME: litHome, CLAUDE_CONFIG_DIR: claudeHome },
  stdin: tty, stdout: tty, stderr: tty,
  input: { hook_event_name: "SessionStart", session_id: "session-test" },
  now,
  spawn: (command, args) => {
    spawned.push(args.find((arg) => arg.startsWith("@litfamily/litclaude@")));
    return { status: 1, stdout: "", stderr: "" };
  },
  spawnRefresh: () => true,
});

describe("a typed update after a failed background install", () => {
  it("is tried, while the background auto-update still backs off", () => {
    const paths = failedTargetHome();
    try {
      const background = [];
      assert.equal(run(paths, "session-start", background).status, "backoff");
      assert.deepEqual(background, [], "the background install waits out its 24 hours");
      const typed = [];
      const result = run(paths, "management", typed);
      assert.notEqual(result.status, "backoff", "a typed update is not held back");
      assert.deepEqual(typed, ["@litfamily/litclaude@9.9.9"], "a typed update installs the target");
    } finally {
      rmSync(paths.home, { recursive: true, force: true });
    }
  });
});

describe("the doctor never advises a version older than the installed one", () => {
  it("drops the next-session line once a newer plugin was installed by hand", () => {
    const paths = failedTargetHome();
    try {
      const registry = join(paths.claudeHome, "plugins");
      mkdirSync(registry, { recursive: true });
      writeFileSync(join(paths.litHome, "update-notifier", "automatic", "receipt.json"), `${JSON.stringify({
        schema: 1, generation: GENERATION, status: "installed", packageName: "@litfamily/litclaude", fromVersion: "0.3.40", targetVersion: "9.9.0", finishedAt: new Date(now - 60 * 60 * 1_000).toISOString(),
      })}\n`);
      writeFileSync(join(registry, "installed_plugins.json"), JSON.stringify({ plugins: { "litclaude@litclaude-ai": [{ version: "9.9.5" }] } }));
      const lines = automaticUpdateDoctorLines({ env: { LITCLAUDE_HOME: paths.litHome, CLAUDE_CONFIG_DIR: paths.claudeHome }, litHome: paths.litHome, claudeHome: paths.claudeHome, now }).join("\n");
      assert.doesNotMatch(lines, /9\.9\.0|takes effect|running 0\.3\.40/u);
      assert.match(lines, /AUTO_UPDATE: 9\.9\.9 is available/u);
    } finally {
      rmSync(paths.home, { recursive: true, force: true });
    }
  });
});
