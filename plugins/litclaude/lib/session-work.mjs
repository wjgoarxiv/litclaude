// Has this session been asked for anything but its own status? `lit now` answers about the session when it has, and
// shows the cross-session card when it is fresh. The host's transcript decides, because it outlives what the hook could
// remember itself: compaction appends to it, a resumed or forked session starts with the old records, and /clear
// opens a new one. The first piece of work is near the top, so a long session costs one short read.
import { closeSync, openSync, readSync } from "node:fs";
import { StringDecoder } from "node:string_decoder";

const CHUNK_BYTES = 64 * 1024;
const MAX_BYTES = 4 * 1024 * 1024;

const promptOf = (content) => {
  const text = typeof content === "string" ? content : (Array.isArray(content) ? content : []).filter((part) => part?.type === "text").map((part) => part.text).join("\n");
  const command = /<command-name>([^<]*)<\/command-name>/u.exec(text)?.[1].trim();
  return command ? { text: command, command: true } : { text: text.trim(), command: false };
};

/** `isStatusAsk(text)` names the prompts that are no work. True also when the transcript cannot settle it. */
export const sessionHasWork = (transcriptPath, isStatusAsk) => {
  if (typeof transcriptPath !== "string" || transcriptPath === "") return true;
  // Whose reply comes next: a status answer is no work, any other reply is.
  let afterStatus = false;
  const isWork = (line) => {
    let record;
    try {
      record = JSON.parse(line);
    } catch {
      return false;
    }
    if (record?.isCompactSummary === true || record?.subtype === "compact_boundary") return true;
    if (record?.isSidechain === true || record?.isMeta === true) return false;
    if (record?.type === "assistant") return !afterStatus && record.message?.model !== "<synthetic>";
    if (record?.type !== "user") return false;
    const content = record.message?.content;
    if (Array.isArray(content) && content.some((part) => part?.type === "tool_result")) return false;
    const { text, command } = promptOf(content);
    // Tags and brackets the host writes itself: a local command's output, a shell line, an interruption.
    if (!command && /^(?:<(?:local-command|bash-|system-reminder|task-notification)|\[Request interrupted)/u.test(text)) return false;
    afterStatus = isStatusAsk(text);
    // A command alone may be /model or /clear; it counts once a reply follows.
    return !afterStatus && !command;
  };
  let fd;
  try {
    fd = openSync(transcriptPath, "r");
    const decoder = new StringDecoder("utf8");
    const chunk = Buffer.alloc(CHUNK_BYTES);
    let rest = "";
    for (let total = 0; total < MAX_BYTES;) {
      const read = readSync(fd, chunk, 0, chunk.length, null);
      if (read === 0) return rest !== "" && isWork(rest);
      total += read;
      const lines = (rest + decoder.write(chunk.subarray(0, read))).split("\n");
      rest = lines.pop();
      if (lines.some(isWork)) return true;
    }
    return true;
  } catch (error) {
    // The host creates the file with the first message, so a missing one is a session that has just begun.
    return error?.code !== "ENOENT";
  } finally {
    if (fd !== undefined) closeSync(fd);
  }
};
