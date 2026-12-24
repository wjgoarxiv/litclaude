import { resolveProjectStateRoot } from "./project-state-root.mjs";
import {
  acceptedStartWorkMutation,
  cancelStartWork,
  completeStartWork,
  finalizeStartWorkLane,
  handleStartWorkPreToolUse,
  initializeStartWork,
  pauseStartWork,
  readStartWorkStatus,
  recordStartWorkProgress,
  repairStartWorkLedger,
  StartWorkLifecycleError,
} from "./start-work-lifecycle.mjs";
import { restoreSnapshot, SnapshotError } from "./start-work-snapshot.mjs";

const helpText = `Usage: litclaude-ai start-work <command> [...args]

Commands:
  init       Initialize schema-3 bounded-authority state for an approved plan.
  status     Read and reconcile the durable lifecycle state.
  progress   Record fenced-checkbox-safe top-level plan progress.
  pre-tool-use Classify one Claude PreToolUse JSON input against active authority.
  pause      Pause only at a new non-forbidden authority boundary.
  cancel     Cancel the active work as a terminal transition.
  complete   Complete active verified work; open plan tasks keep it running.
  lane-finalize Close a helper lane that never stopped (owner session only).
  repair-ledger Settle a ledger that parallel lanes split (two events at one revision): the losing
             bookkeeping event moves to ledger.quarantine.jsonl. Refuses when authority is involved.
  restore <work-id> [--exact]
             Write back the project files a zero-touch run's start snapshot holds, where they differ;
             --exact also takes away files made since, but not a copy that kept an older date. Whatever
             is written over or taken away is moved to .litclaude/restored-over/ first. The last 5 runs
             are kept.

Resume is intentionally not a generic CLI mutation. A user must submit exactly:
  /litclaude:start-work resume --work-id <id> --revision <n> --boundary-id <id> --prompt-id <id> --grant-id <id>
Claude Code's UserPromptSubmit hook validates and applies that trusted grant.
`;

class StartWorkCliError extends Error {
  constructor(message, status = 64) {
    super(message);
    this.name = "StartWorkCliError";
    this.status = status;
  }
}

const values = (args, flag) => {
  const output = [];
  for (let index = 0; index < args.length; index += 1) {
    if (args[index] !== flag) continue;
    const value = args[index + 1];
    if (!value || value.startsWith("--")) throw new StartWorkCliError(`${flag} requires a value`);
    output.push(value);
    index += 1;
  }
  return output;
};

const value = (args, flag) => values(args, flag).at(-1);
const required = (args, flag) => value(args, flag) ?? (() => { throw new StartWorkCliError(`missing ${flag.slice(2)}`); })();
const integer = (args, flag) => {
  const raw = required(args, flag);
  if (!/^\d+$/u.test(raw)) throw new StartWorkCliError(`invalid ${flag.slice(2)}`);
  return Number.parseInt(raw, 10);
};

const MUTATION_FLAGS = ["--work-id", "--session-id", "--expected-revision", "--idempotency-key"];

// Every flag the command still lacks, in one error, with the values the active run would accept now.
const assertFlagsPresent = (root, args, flags) => {
  const missing = flags.filter((flag) => value(args, flag) === undefined);
  if (!missing.length) return;
  const accepted = acceptedStartWorkMutation(root);
  const hint = accepted
    ? `; the active run accepts --work-id ${accepted.workId} --session-id ${accepted.sessionId} --expected-revision ${accepted.revision}, with any new --idempotency-key`
    : "";
  throw new StartWorkCliError(`missing ${missing.join(", ")}${hint}`);
};

const commonMutation = (root, args, extraFlags = []) => {
  assertFlagsPresent(root, args, [...MUTATION_FLAGS, ...extraFlags]);
  return {
    workId: required(args, "--work-id"),
    sessionId: required(args, "--session-id"),
    expectedRevision: integer(args, "--expected-revision"),
    idempotencyKey: required(args, "--idempotency-key"),
  };
};

const optionsByCommand = {
  init: new Set(["--plan", "--work-id", "--session-id", "--worktree", "--authority-root", "--grant", "--idempotency-key", "--root", "--json"]),
  status: new Set(["--root", "--json"]),
  progress: new Set(["--work-id", "--session-id", "--expected-revision", "--idempotency-key", "--root", "--json"]),
  "pre-tool-use": new Set(["--input-json", "--root", "--json"]),
  pause: new Set(["--work-id", "--session-id", "--expected-revision", "--idempotency-key", "--action", "--target-root", "--root", "--json"]),
  cancel: new Set(["--work-id", "--session-id", "--expected-revision", "--idempotency-key", "--root", "--json"]),
  complete: new Set(["--work-id", "--session-id", "--expected-revision", "--idempotency-key", "--root", "--json"]),
  "lane-finalize": new Set(["--work-id", "--lane", "--session-id", "--root", "--json"]),
  "repair-ledger": new Set(["--root", "--json"]),
};

// `restore <work-id> [--exact]`: the work id is positional, and `--exact` takes no value.
const restoreArgs = (args) => {
  const [workId, ...rest] = args;
  if (!workId || workId.startsWith("--")) throw new StartWorkCliError("restore needs a work id: litclaude-ai start-work restore <work-id> [--exact]");
  let exact = false;
  for (let index = 0; index < rest.length; index += 1) {
    if (rest[index] === "--exact") exact = true;
    else if (rest[index] === "--root" && rest[index + 1] && !rest[index + 1].startsWith("--")) index += 1;
    else if (rest[index] !== "--json") throw new StartWorkCliError(`unknown start-work option: ${rest[index]}`);
  }
  return { workId, exact };
};

const assertExactOptions = (command, args) => {
  if (command === "resume") return;
  if (command === "restore") {
    restoreArgs(args);
    return;
  }
  const allowed = optionsByCommand[command];
  if (!allowed) return;
  for (let index = 0; index < args.length; index += 1) {
    const flag = args[index];
    if (!allowed.has(flag)) throw new StartWorkCliError(`unknown start-work option: ${flag}`);
    if (flag === "--json") continue;
    const option = args[index + 1];
    if (!option || option.startsWith("--")) throw new StartWorkCliError(`${flag} requires a value`);
    index += 1;
  }
};

const execute = (root, command, args) => {
  switch (command) {
    case "init":
      return initializeStartWork(root, {
        plan: required(args, "--plan"),
        workId: required(args, "--work-id"),
        sessionId: required(args, "--session-id"),
        worktree: value(args, "--worktree") ?? null,
        authorityRoot: value(args, "--authority-root"),
        grants: values(args, "--grant"),
        idempotencyKey: required(args, "--idempotency-key"),
      });
    case "status":
      return readStartWorkStatus(root);
    case "progress":
      return recordStartWorkProgress(root, commonMutation(root, args));
    case "pre-tool-use": {
      let input;
      try {
        input = JSON.parse(required(args, "--input-json"));
      } catch {
        throw new StartWorkCliError("input-json must be valid JSON");
      }
      return handleStartWorkPreToolUse(root, input);
    }
    case "pause":
      return pauseStartWork(root, {
        ...commonMutation(root, args, ["--action", "--target-root"]),
        action: required(args, "--action"),
        targetRoot: required(args, "--target-root"),
      });
    case "cancel":
      return cancelStartWork(root, commonMutation(root, args));
    case "complete":
      return completeStartWork(root, commonMutation(root, args));
    case "lane-finalize":
      return finalizeStartWorkLane(root, {
        workId: required(args, "--work-id"),
        lane: required(args, "--lane"),
        sessionId: required(args, "--session-id"),
      });
    case "repair-ledger":
      return repairStartWorkLedger(root);
    case "restore": {
      const { workId, exact } = restoreArgs(args);
      try {
        return { operation: "restore", ...restoreSnapshot(root, workId, { exact }) };
      } catch (error) {
        if (error instanceof SnapshotError) throw new StartWorkCliError(error.message, 66);
        throw error;
      }
    }
    case "resume":
      throw new StartWorkCliError("resume requires the exact trusted explicit UserPromptSubmit route; no generic agent-callable resume bypass exists", 77);
    default:
      throw new StartWorkCliError(`Unknown start-work command: ${command ?? "(missing)"}`);
  }
};

const emitError = (io, error, command) => {
  const status = Number.isInteger(error.status) ? error.status : 1;
  io.stdout.write(`${JSON.stringify({
    ok: false,
    operation: command ?? null,
    error: {
      name: error.name || "StartWorkRuntimeError",
      message: error.message || "start-work runtime error",
      exitCode: status,
    },
  }, null, 2)}\n`);
  return status;
};

export const runStartWorkCli = (argv, io = { stdout: process.stdout, stderr: process.stderr }, defaultRoot = resolveProjectStateRoot()) => {
  const [command, ...args] = argv;
  if (!command || command === "--help" || command === "-h") {
    io.stdout.write(helpText);
    return command ? 0 : 64;
  }
  try {
    assertExactOptions(command, args);
    const root = resolveProjectStateRoot(value(args, "--root") ?? defaultRoot);
    const result = execute(root, command, args);
    io.stdout.write(`${JSON.stringify(result, null, 2)}\n`);
    return 0;
  } catch (error) {
    if (error instanceof StartWorkCliError || error instanceof StartWorkLifecycleError) {
      return emitError(io, error, command);
    }
    return emitError(io, new StartWorkCliError("start-work runtime error", 1), command);
  }
};
