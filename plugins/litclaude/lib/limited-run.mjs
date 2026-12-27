// The Windows half of `runLimited` in start-work-lifecycle.mjs. Windows finds the children of a program only while that
// program still runs, and spawnSync ends it first. So this process starts the program described on its standard input,
// ends the whole tree at the limit, and says on descriptor 3 how it went. The program writes straight to the caller's
// output, so a server it leaves behind is not waited for here and is not ended.
import { spawn, spawnSync } from "node:child_process";
import { randomUUID } from "node:crypto";
import { readFileSync, writeSync } from "node:fs";
import { join } from "node:path";

const { command, args, cwd, shell, sh, timeout } = JSON.parse(readFileSync(0, "utf8"));
const mark = randomUUID();
const tell = (said) => {
  writeSync(3, JSON.stringify(said));
  process.exit(0);
};
// By its full path: a bare name would first be looked up in the project's folder.
const taskkill = join(process.env.SystemRoot ?? "C:\\Windows", "System32", "taskkill.exe");
// All of the ending together stays inside the time the caller waits past the limit (LIMIT_GRACE_MS there).
const ENDING_MS = 8_000;
// What Git's sh starts through another of its own programs (`npm test`, `bash x.sh; …`) hangs from no living parent, so
// taskkill does not reach it. Git's sh names the Windows process of everything that inherited this run's mark.
const MARKED = '/usr/bin/cat $(/usr/bin/grep -lsF "$1" /proc/[0-9]*/environ | /usr/bin/sed s/environ/winpid/)';
const endAll = () => {
  const until = performance.now() + ENDING_MS;
  const quietly = (file, words) => spawnSync(file, words, {
    encoding: "utf8", windowsHide: true, timeout: Math.max(1, Math.ceil(until - performance.now())), stdio: ["ignore", "pipe", "ignore"],
  });
  const endTrees = (pids) => quietly(taskkill, [...pids.flatMap((pid) => ["/pid", String(pid)]), "/t", "/f"]);
  endTrees([child.pid]);
  child.kill("SIGKILL");
  // A shell can start its next program while it is being ended, so the list is read again.
  for (let round = 0; sh && round < 3 && performance.now() < until; round += 1) {
    const marked = quietly(sh, ["-c", MARKED, "sh", mark]).stdout?.match(/\d+/gu);
    if (!marked) return;
    endTrees(marked);
  }
};
let timedOut = false;
const child = spawn(command, args, { cwd, shell, env: { ...process.env, LITCLAUDE_LIMITED_RUN: mark }, stdio: ["ignore", "inherit", "inherit"], windowsHide: true });
child.on("error", ({ code }) => tell({ status: null, signal: null, error: code }));
child.on("exit", (status, signal) => tell(timedOut ? { status: null, signal: "SIGKILL", error: "ETIMEDOUT" } : { status, signal }));
setTimeout(() => {
  timedOut = true;
  endAll();
}, timeout);
