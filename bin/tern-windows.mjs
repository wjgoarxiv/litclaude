// Tern for Windows, seen from inside WSL. Its window draws the chats that run in a WSL tab, but it reads the plugins of
// Windows, so a card that is only in the Linux Tern never shows there. Everywhere else windowsTern says null after one look.
import { spawnSync } from "node:child_process";
import { existsSync, readFileSync, readdirSync } from "node:fs";
import { dirname, join } from "node:path";

const KERNEL = "/proc/sys/kernel/osrelease";
const USERS = "/mnt/c/Users";

const inWsl = () => {
  try {
    return /microsoft/iu.test(readFileSync(KERNEL, "utf8"));
  } catch {
    return false;
  }
};

const programFile = (env, users) => {
  const onPath = (env.PATH ?? "").split(":").filter(Boolean).map((folder) => join(folder, "tern.exe")).find((file) => existsSync(file));
  if (onPath) return onPath;
  // An update that runs by itself may have a short PATH. With more than one it is not clear whose window this is.
  try {
    const own = readdirSync(users).map((user) => join(users, user, "AppData/Local/Programs/Tern/tern.exe")).filter((file) => existsSync(file));
    return own.length === 1 ? own[0] : null;
  } catch {
    return null;
  }
};

/** `{ command, cwd, plugins, pathOf }`: `plugins` as Linux sees the folder, `pathOf` a Linux path as Windows sees it. */
export const windowsTern = ({ env, platform = process.platform, wsl = platform === "linux" && inWsl(), users = USERS }) => {
  const command = wsl ? programFile(env, users) : null;
  if (!command) return null;
  const cwd = dirname(command);
  const ask = (program, args) => {
    const result = spawnSync(program, args, { cwd, encoding: "utf8", env, stdio: ["ignore", "pipe", "ignore"], timeout: 20_000 });
    if (result.status !== 0) throw new Error(`${program} gave no answer`);
    return result.stdout.trim();
  };
  try {
    const { dir } = JSON.parse(ask(command, ["plugin", "dir", "--json"]));
    const plugins = ask("wslpath", ["-u", dir]);
    return { command, cwd, plugins, pathOf: (path) => ask("wslpath", ["-w", path]).replaceAll("\\", "/") };
  } catch {
    return null;
  }
};
