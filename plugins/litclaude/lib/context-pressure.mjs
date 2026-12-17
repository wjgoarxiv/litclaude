import { closeSync, constants, fstatSync, lstatSync, openSync, readSync } from "node:fs";

// Only the end of the transcript is read: that is where a long session's last compaction or limit error is.
const MAX_TRANSCRIPT_BYTES = 256 * 1024;

const limitErrors = ["prompt is too long", "context_length_exceeded", "context_too_large", "context window", "input exceeds the context"];

// A record the host wrote about itself: a compaction, or an API error about the context limit. The
// same words in a prompt, a reply or a tool result say nothing about this session.
const isPressureRecord = (line) => {
  let record;
  try {
    record = JSON.parse(line);
  } catch {
    return false;
  }
  if (record?.type === "system" && record.subtype === "compact_boundary") return true;
  if (record?.isApiErrorMessage !== true) return false;
  const text = JSON.stringify(record.message ?? "").toLowerCase();
  return limitErrors.some((marker) => text.includes(marker));
};

export const transcriptHasContextPressure = (transcriptPath) => {
  if (typeof transcriptPath !== "string" || transcriptPath.length === 0) return false;
  let fd;
  try {
    const pathStats = lstatSync(transcriptPath);
    if (!pathStats.isFile() || pathStats.isSymbolicLink()) return false;
    fd = openSync(transcriptPath, constants.O_RDONLY | constants.O_NOFOLLOW);
    const openedStats = fstatSync(fd);
    if (!openedStats.isFile()) return false;
    const tail = Buffer.alloc(Math.min(openedStats.size, MAX_TRANSCRIPT_BYTES));
    const read = readSync(fd, tail, 0, tail.length, openedStats.size - tail.length);
    return tail.toString("utf8", 0, read).split("\n").some(isPressureRecord);
  } catch {
    return false;
  } finally {
    if (fd !== undefined) closeSync(fd);
  }
};
