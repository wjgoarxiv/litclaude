// 1.1.0 lightened descriptions and hid duplicate commands from the model; it removed no id. The fixture lists the
// skill, command and agent ids the previous release shipped; the plugin must still ship those, plus the commands
// added since and minus the one the user retired (lit-recap, 2026-12-26).
import assert from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";

const root = fileURLToPath(new URL("..", import.meta.url));
const plugin = join(root, "plugins", "litclaude");
const fixture = JSON.parse(readFileSync(join(root, "test", "fixtures", "id-sets-pre-1.1.json"), "utf8"));
const markdownIds = (dir) => readdirSync(join(plugin, dir)).filter((f) => f.endsWith(".md")).map((f) => f.slice(0, -3)).sort();

test("every skill, command and agent id of the previous release still ships", () => {
  assert.deepEqual(readdirSync(join(plugin, "skills"), { withFileTypes: true }).filter((d) => d.isDirectory()).map((d) => d.name).sort(), fixture.skills);
  assert.deepEqual(markdownIds("commands"), [...fixture.commands.filter((id) => id !== "lit-recap"), "lit-now"].sort());
  assert.deepEqual(markdownIds("agents"), fixture.agents);
});
