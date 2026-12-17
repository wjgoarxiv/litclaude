// Dogfood 2026-12-13: a bench run's guard refused `docker ps`, `ps aux | grep` and `find -newermt`,
// three commands that only look, and each refusal took a slot in a list the user then had to answer.
import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { parseReaders } from "../plugins/litclaude/lib/start-work-readers.mjs";

const passes = (command) => assert.ok(parseReaders(command), `should pass: ${command}`);
const refused = (command) => assert.equal(parseReaders(command), null, `should refuse: ${command}`);

describe("plain looking commands pass the guard", () => {
  it("docker ps and docker images, with their listing flags", () => {
    passes("docker ps");
    passes("docker ps -a");
    passes("docker ps --format \"{{.Names}} {{.Status}}\"");
    passes("docker ps -a --filter name=bench --no-trunc");
    passes("docker images -q");
  });

  it("every other docker verb, or an operand, is refused", () => {
    refused("docker run alpine");
    refused("docker rm bench");
    refused("docker exec bench sh");
    refused("docker logs bench");
    refused("docker inspect bench");
    refused("docker ps bench");
  });

  it("ps lists processes, piped to grep", () => {
    passes("ps aux");
    passes("ps ax");
    passes("ps -ax -o pid,command");
    passes("ps -p 123,456");
    passes("ps aux | grep -c \"[h]arbor\"");
  });

  it("ps forms that print each process's environment are refused", () => {
    refused("ps auxe");
    refused("ps -e");
    refused("ps -E");
    refused("ps eww");
    refused("ps -o pid -e");
  });

  it("find -newermt takes a time, and -newerXY a file", () => {
    passes("find .litclaude/bench -newermt \"2026-12-13 15:58\" -type f");
    passes("find . -newerct 2026-12-13 -name x");
    assert.deepEqual(parseReaders("find src -newermm ref.txt")[0].targets, ["src", "ref.txt"]);
    refused("find . -newermt \"$(date)\"");
    refused("find . -newermm -delete");
  });
});
