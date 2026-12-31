// Preloaded by `npm test` (node --test --import). The automatic handoff variables are opt-in
// through the shell, and a developer who has turned them on would otherwise switch the Stop hook
// on in every fixture that copies process.env. SessionStart fixtures that copy process.env run
// against the real product home, where a stale version cache would start a real registry
// request; tests of the update path remove this variable themselves.
import { mkdtempSync, realpathSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

// 9.160: the suite left hundreds of folders in the system temp dir (a fixture that never removed its
// own, and the `litclaude-<work id>` scratch folder every started run gets). TMPDIR points at one
// folder per suite, removed on exit, so whatever a test or a hook it spawns with this environment
// makes in the temp dir goes with it. Child test processes inherit the folder instead of nesting.
if (!process.env.LITCLAUDE_TEST_TMPDIR) {
  const suiteTmp = realpathSync(mkdtempSync(join(tmpdir(), "litclaude-suite-")));
  process.env.TMPDIR = suiteTmp;
  process.env.LITCLAUDE_TEST_TMPDIR = suiteTmp;
  process.on("exit", () => rmSync(suiteTmp, { recursive: true, force: true }));
}

// 9.215: --test-force-exit ends a test process while its last results still sit in an asynchronous pipe
// write (macOS), so tests vanished from a green run. Blocking writes are finished before the exit.
for (const stream of [process.stdout, process.stderr]) stream._handle?.setBlocking?.(true);

for (const name of Object.keys(process.env)) {
  if (name.startsWith("LITCLAUDE_AUTO_HANDOFF")) delete process.env[name];
}
process.env.LITCLAUDE_NO_UPDATE_CHECK ??= "1";
// A suite run inside a herdr pane would stamp that pane on every fixture session's liveness
// record, turning other-session rows into herdr lane rows; tests that need a pane set it themselves.
delete process.env.HERDR_PANE_ID;
// In a chat inside the Tern app the hook leaves the picture to Tern's card, and a terminal that draws round ends
// itself changes the status line and the installer's summary. In such a chat the automatic handoff also
// reads another size of the context. Tests of either set these variables themselves.
for (const name of Object.keys(process.env)) {
  if (name.startsWith("TERN_") || ["TERM_PROGRAM", "WT_SESSION", "KITTY_WINDOW_ID", "CLAUDE_CODE_ENTRYPOINT"].includes(name)) delete process.env[name];
}
// The engines read the `mark` setting from the developer's own LitClaude config; the suite tests the shipped
// default (`on`) instead, and tests of other modes set LITCLAUDE_MARK themselves.
process.env.LITCLAUDE_MARK = "on";
// The prompt hook remembers, per session id, which discipline it already activated. Tests reuse
// fixed session ids, so each test process gets its own record directory and a rerun starts clean.
if (!process.env.LITCLAUDE_ACTIVATION_STATE_ROOT) {
  const activationRoot = mkdtempSync(join(tmpdir(), "litclaude-activation-"));
  process.env.LITCLAUDE_ACTIVATION_STATE_ROOT = activationRoot;
  process.on("exit", () => rmSync(activationRoot, { recursive: true, force: true }));
}
