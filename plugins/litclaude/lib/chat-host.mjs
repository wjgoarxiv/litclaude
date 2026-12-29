// Claude Code inside an app's own chat (Tern runs it through the SDK and sets this entrypoint): hooks run there, but
// the status line and the LIT card do not, and a system message is shown as plain text without colour.
export const inChatHost = (env = process.env) => env.CLAUDE_CODE_ENTRYPOINT === "sdk-ts";
