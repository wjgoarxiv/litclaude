// The icon font installer lives in the plugin payload (plugins/litclaude/lib/icon-font.mjs) so the session-start
// step of an installed plugin can run it without this package. The installer, doctor and tests import it from here.
export * from "../plugins/litclaude/lib/icon-font.mjs";
