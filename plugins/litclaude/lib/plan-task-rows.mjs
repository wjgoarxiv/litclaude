/** Return source lines that are outside Markdown code fences, preserving line indexes. */
export const planLinesOutsideFences = (text) => {
  const visible = [];
  let fence = null;
  const lines = text.split(/\r?\n/u);
  for (let index = 0; index < lines.length; index += 1) {
    const line = lines[index];
    const fenceMatch = /^ {0,3}(`{3,}|~{3,})(.*)$/u.exec(line);
    if (!fence && fenceMatch) {
      fence = { marker: fenceMatch[1][0], length: fenceMatch[1].length };
      continue;
    }
    if (
      fence
      && fenceMatch
      && fenceMatch[1][0] === fence.marker
      && fenceMatch[1].length >= fence.length
      && fenceMatch[2].trim() === ""
    ) {
      fence = null;
      continue;
    }
    if (!fence) visible.push({ line, index });
  }
  return visible;
};

// A task waits on the user when its line holds `BLOCKED:` outside inline code, or an indented body
// line under it starts with `BLOCKED:` or has it right after a finished sentence ("Committed abc. BLOCKED: …").
// A mention such as `BLOCKED:` in backticks, one inside a sentence, or one after "e.g." or "(notes)" is not a marker.
// `IMPOSSIBLE: <reason>` marks the same way and also says no answer from the user can unblock it.
const blockedLine = (line) => /\b(?:BLOCKED|IMPOSSIBLE):/u.test(line.replace(/`[^`]*`/gu, ""));
const blockedBodyLine = (line) => {
  const visible = line.replace(/`[^`]*`/gu, "");
  return /^[ \t]+(?:[-*][ \t]+)?(?:BLOCKED|IMPOSSIBLE):/u.test(visible) || /^[ \t]+\S.*?(?<!\b(?:e\.g|i\.e|etc|cf|vs))(?:[.;!?]|\.\))[ \t]+(?:BLOCKED|IMPOSSIBLE):/u.test(visible);
};
const impossibleReason = (line) => /\bIMPOSSIBLE:[ \t]*(.*)$/u.exec(line.replace(/`[^`]*`/gu, ""))?.[1]?.trim() || null;

/** Parse the exact column-zero checkbox grammar consumed by start-work. */
export const parsePlanTaskRows = (text) => {
  const visible = planLinesOutsideFences(text);
  return visible.flatMap(({ line, index }, at) => {
    const match = /^- \[([ xX])\]\s+(.+?)\s*$/u.exec(line);
    if (!match) return [];
    let blocked = blockedLine(match[2]);
    let impossible = impossibleReason(match[2]);
    for (let next = at + 1; !(blocked && impossible) && next < visible.length && /^(?:[ \t]|$)/u.test(visible[next].line); next += 1) {
      if (!blockedBodyLine(visible[next].line)) continue;
      blocked = true;
      impossible ??= impossibleReason(visible[next].line);
    }
    return [{ checked: match[1].toLowerCase() === "x", text: match[2], line, index, ...(blocked ? { blocked } : {}), ...(impossible ? { impossible } : {}) }];
  });
};
