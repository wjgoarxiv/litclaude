// An update the user types asks the npm registry once unless an opt-out is set. The shard runner's preload
// sets the opt-out only in the test process, so a spawned CLI gets it from here. On a computer with Tern the
// installer asks about it too (test/tern-card.test.mjs does so on purpose), so every other test runs without one.
export const cliEnv = (env) => ({ LITCLAUDE_TERN_APP: "/nonexistent/tern", ...env, LITCLAUDE_NO_UPDATE_CHECK: "1" });
