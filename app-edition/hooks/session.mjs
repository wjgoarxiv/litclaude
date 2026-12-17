// Cowork session hook of the LitClaude App edition (SessionStart): one short note on how lit words and replies work.
// It reads nothing but stdin, writes no files and sends nothing anywhere.
const note = [
  "LitClaude App is installed. A message that starts with lit plus a word (lit plan, lit review, lit brainstorm and the rest in lit-loop's table) loads that skill; any other lit task runs lit-loop.",
  "Reply in the user's language. Lead with the result, any real risk and what the user must do; keep commands, test counts and paths for when they ask. Never hide a failure.",
].join("\n");

try {
  process.stdout.write(`${JSON.stringify({ hookSpecificOutput: { hookEventName: "SessionStart", additionalContext: note } })}\n`);
} catch {
  // Nothing to do: the session starts without the note.
}
