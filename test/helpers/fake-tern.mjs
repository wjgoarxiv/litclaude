// Stands in for the `tern plugin` commands LitClaude calls: one plugins folder, a log of the calls, FAKE_TERN_FAIL.
import { appendFileSync, cpSync, existsSync, mkdirSync, readFileSync, rmSync } from "node:fs";
import { join } from "node:path";

const [group, verb, target] = process.argv.slice(2);
const plugins = join(process.env.TERN_CONFIG_DIR, "plugins");
appendFileSync(process.env.FAKE_TERN_LOG, `${process.argv.slice(2).map((arg) => (arg.startsWith("/") ? "<dir>" : arg)).join(" ")}\n`);
const stop = (message) => {
  process.stderr.write(`tern plugin: ${message}\n`);
  process.exit(1);
};
if (group !== "plugin") stop("not faked");
if (verb === "dir") process.stdout.write(`${JSON.stringify({ dir: plugins })}\n`);
else if (process.env.FAKE_TERN_FAIL) stop("the disk is full");
else if (verb === "install") {
  const to = join(plugins, /^id = "(.+)"$/mu.exec(readFileSync(join(target, "plugin.toml"), "utf8"))[1]);
  if (existsSync(to) && !process.argv.includes("--force")) stop("already installed");
  rmSync(to, { recursive: true, force: true });
  mkdirSync(plugins, { recursive: true });
  cpSync(target, to, { recursive: true });
} else if (verb === "remove") rmSync(join(plugins, target), { recursive: true });
else stop("not faked");
