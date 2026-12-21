import assert from "node:assert/strict";
import { mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { spawnSync } from "node:child_process";
import test from "node:test";
import { fileURLToPath } from "node:url";
import { nerdFontInstalled } from "../plugins/litclaude/lib/round-caps.mjs";

// The percent saved for every project lives in the product home; a developer's own must not reach these cases.
const EMPTY_HOME = mkdtempSync(join(tmpdir(), "litclaude-empty-home-"));
process.on("exit", () => rmSync(EMPTY_HOME, { recursive: true, force: true }));
process.env.LITCLAUDE_HOME = EMPTY_HOME;

const root = fileURLToPath(new URL("..", import.meta.url));
const hudPath = join(root, "plugins", "litclaude", "bin", "litclaude-hud.js");
const packageJson = JSON.parse(await import("node:fs/promises").then(({ readFile }) => readFile(new URL("../package.json", import.meta.url), "utf8")));
const stripAnsi = (value) => value.replace(/\x1b\[[0-9;]*m/gu, "");
const colorEnv = { ...process.env };
for (const key of ["NO_COLOR", "CI", "COLORTERM", "WT_SESSION", "TERM_PROGRAM", "WSL_DISTRO_NAME", "WSL_INTEROP", "LITCLAUDE_HUD_APPEARANCE", "LITCLAUDE_HUD_COLOR_DEPTH"]) delete colorEnv[key];
colorEnv.TERM = "xterm-256color";
// The icon font on the test machine must not change what these tests draw.
colorEnv.LITCLAUDE_HUD_GLYPHS = "basic";
colorEnv.LITCLAUDE_HUD_STATE_ROOT = mkdtempSync(join(tmpdir(), "litclaude-hud-state-"));

test("LitClaude HUD renders a branded pretty status line from Claude status input", () => {
  const tmp = mkdtempSync(join(tmpdir(), "litclaude-hud-test-"));

  try {
    const transcript = join(tmp, "transcript.jsonl");
    writeFileSync(
      transcript,
      [
        JSON.stringify({ type: "user", message: { content: "Make the HUD prettier." } }),
        JSON.stringify({
          type: "assistant",
          message: {
            usage: {
              input_tokens: 90000,
              cache_read_input_tokens: 0,
              cache_creation_input_tokens: 0,
              output_tokens: 1200,
            },
          },
        }),
      ].join("\n"),
    );

    const status = {
      model: { display_name: "Opus 4.8 (1M context)" },
      cwd: root,
      transcript_path: transcript,
      context_window: { context_window_size: 1000000 },
    };
    const result = spawnSync(process.execPath, [hudPath], {
      cwd: root,
      encoding: "utf8",
      input: `${JSON.stringify(status)}\n`,
      env: {
        ...colorEnv,
        LITCLAUDE_HUD_TEST_USAGE: "5h=4,1w=35,reset1=2026-06-06T07:00:00Z",
        LITCLAUDE_HUD_NO_COLOR: "1",
        LITCLAUDE_VERSION: packageJson.version,
      },
    });

    assert.equal(result.status, 0, result.stderr);
    assert.match(result.stdout, new RegExp(`^\\[🔥LIT v${packageJson.version.replaceAll(".", "\\.")}\\] \\| O4\\.8 │ ctx `, "u"));
    assert.match(result.stdout, /9%\/1m/u);
    assert.match(result.stdout, /5h [▏▎▍▌▋▊▉█░]+ 4%/u);
    assert.match(result.stdout, /1w [▏▎▍▌▋▊▉█░]+ 35%/u);
    assert.doesNotMatch(stripAnsi(result.stdout), /[▏▎▍▌▋▊▉█░]\]|\[[▏▎▍▌▋▊▉█░]/u, "no gauge has brackets");
    assert.match(result.stdout, /git /u);
    assert.match(result.stdout, /└─ Make the HUD prettier\./u);
  } finally {
    rmSync(tmp, { recursive: true, force: true });
  }
});

test("LitClaude HUD keeps the compact layout: short brand, effort beside the model, 1m window, tight usage", () => {
  const tmp = mkdtempSync(join(tmpdir(), "litclaude-hud-compact-"));
  const render = (extra) => {
    const env = { ...colorEnv, LITCLAUDE_HUD_TEST_USAGE: "5h=1,1w=3", LITCLAUDE_HUD_NO_COLOR: "1", LITCLAUDE_VERSION: "9.8.7" };
    const status = {
      model: { display_name: "Opus 5.5 (1M context)" },
      cwd: tmp,
      context_window: { context_window_size: 1000000, used_percentage: 10 },
      rate_limits: {
        five_hour: { resets_at: Math.floor(Date.now() / 1000) + (4 * 60 + 51) * 60 + 30 },
        seven_day: { resets_at: Math.floor(Date.now() / 1000) + (6 * 24 + 17) * 3600 + 1800 },
      },
      ...extra,
    };
    const result = spawnSync(process.execPath, [hudPath], { cwd: tmp, encoding: "utf8", input: `${JSON.stringify(status)}\n`, env });
    assert.equal(result.status, 0, result.stderr);
    return result.stdout.split("\n")[0];
  };
  try {
    assert.equal(render({ effort: { level: "high" } }), "[🔥LIT v9.8.7] | O5.5 [high] │ ctx ▎░░ 10%/1m │ 5h ▏░ 1% ↻ 4h51m │ 1w ▏░ 3% ↻ 6d17h");
    for (const level of ["low", "medium", "xhigh", "max"]) {
      assert.match(render({ effort: { level } }), new RegExp(`^\\[🔥LIT v9\\.8\\.7\\] \\| O5\\.5 \\[${level}\\] │ ctx `, "u"));
    }
    // A model without the effort parameter gets no bracket, and an odd value is not echoed.
    assert.match(render({}), /^\[🔥LIT v9\.8\.7\] \| O5\.5 │ ctx /u);
    assert.match(render({ effort: { level: "\u001b[31mevil" } }), /^\[🔥LIT v9\.8\.7\] \| O5\.5 │ ctx /u);
    assert.match(render({ context_window: { context_window_size: 200000, used_percentage: 10 } }), /ctx ▎░░ 10%\/200k │/u);
  } finally {
    rmSync(tmp, { recursive: true, force: true });
  }
});

test("LitClaude HUD renders the neon brand prefix (256-color fallback) when color is enabled", () => {
  const result = spawnSync(process.execPath, [hudPath], {
    cwd: root,
    encoding: "utf8",
    input: `${JSON.stringify({ model: { display_name: "Opus 4.8" }, cwd: root })}\n`,
    env: {
      ...colorEnv,
      LITCLAUDE_HUD_NO_COLOR: "",
      COLORTERM: "",
      WT_SESSION: "",
      TERM_PROGRAM: "",
      TERM: "",
      LITCLAUDE_HUD_APPEARANCE: "dark",
      LITCLAUDE_HUD_COLOR_DEPTH: "256",
      LITCLAUDE_VERSION: packageJson.version,
    },
  });

  assert.equal(result.status, 0, result.stderr);
  assert.match(result.stdout, new RegExp(`^\\x1b\\[0m\\x1b\\[1m\\x1b\\[38;5;201m\\[🔥LIT v${packageJson.version.replaceAll(".", "\\.")}\\]\\x1b\\[0m`, "u"));
});

test("LitClaude HUD renders a truecolor neon gradient brand when COLORTERM=truecolor", () => {
  const result = spawnSync(process.execPath, [hudPath], {
    cwd: root,
    encoding: "utf8",
    input: `${JSON.stringify({ model: { display_name: "Opus 4.8" }, cwd: root })}\n`,
    env: {
      ...colorEnv,
      LITCLAUDE_HUD_NO_COLOR: "",
      COLORTERM: "truecolor",
      LITCLAUDE_HUD_APPEARANCE: "dark",
      LITCLAUDE_VERSION: packageJson.version,
    },
  });

  assert.equal(result.status, 0, result.stderr);
  // Tokyo Night pill: bold tone-on-tone ink on a background running from #7dcfff to #f7768e
  assert.match(result.stdout, /^\x1b\[0m\x1b\[1m\x1b\[38;2;\d+;\d+;\d+m\x1b\[48;2;125;207;255m /u);
  assert.match(result.stdout, /\x1b\[48;2;247;118;142m \x1b\[0m/u);
});

test("LitClaude HUD renders the truecolor gradient in Windows Terminal/WSL2 (WT_SESSION, no COLORTERM)", () => {
  const result = spawnSync(process.execPath, [hudPath], {
    cwd: root,
    encoding: "utf8",
    input: `${JSON.stringify({ model: { display_name: "Opus 4.8" }, cwd: root })}\n`,
    env: {
      ...colorEnv,
      LITCLAUDE_HUD_NO_COLOR: "",
      // Windows Terminal does not export COLORTERM into the WSL2 shell; it
      // advertises 24-bit support via WT_SESSION. The gradient must still render.
      COLORTERM: "",
      WT_SESSION: "1d3f7c0a-0000-0000-0000-000000000000",
      LITCLAUDE_HUD_APPEARANCE: "dark",
      LITCLAUDE_VERSION: packageJson.version,
    },
  });

  assert.equal(result.status, 0, result.stderr);
  assert.match(result.stdout, /^\x1b\[0m\x1b\[1m\x1b\[38;2;\d+;\d+;\d+m\x1b\[48;2;125;207;255m /u);
  assert.match(result.stdout, /\x1b\[48;2;247;118;142m \x1b\[0m/u);
});

test("LitClaude HUD renders the truecolor gradient in WSL2 even when Claude drops WT_SESSION", () => {
  const result = spawnSync(process.execPath, [hudPath], {
    cwd: root,
    encoding: "utf8",
    input: `${JSON.stringify({ model: { display_name: "Opus 4.8" }, cwd: root })}\n`,
    env: {
      ...colorEnv,
      LITCLAUDE_HUD_NO_COLOR: "",
      COLORTERM: "",
      WT_SESSION: "",
      TERM_PROGRAM: "",
      TERM: "xterm-256color",
      WSL_DISTRO_NAME: "Ubuntu",
      WSL_INTEROP: "/run/WSL/123_interop",
      LITCLAUDE_HUD_APPEARANCE: "dark",
      LITCLAUDE_VERSION: packageJson.version,
    },
  });

  assert.equal(result.status, 0, result.stderr);
  assert.match(result.stdout, /^\x1b\[0m\x1b\[1m\x1b\[38;2;\d+;\d+;\d+m\x1b\[48;2;125;207;255m /u);
  assert.match(result.stdout, /\x1b\[48;2;247;118;142m \x1b\[0m/u);
  assert.doesNotMatch(result.stdout, /^\x1b\[0m\x1b\[1m\x1b\[38;5;201m/u);
});

test("LitClaude HUD keeps the neon brand accent-independent while accent themes the body", () => {
  const result = spawnSync(process.execPath, [hudPath], {
    cwd: root,
    encoding: "utf8",
    input: `${JSON.stringify({ model: { display_name: "Opus 4.8" }, cwd: root })}\n`,
    env: {
      ...colorEnv,
      LITCLAUDE_HUD_NO_COLOR: "",
      COLORTERM: "",
      WT_SESSION: "",
      TERM_PROGRAM: "",
      TERM: "",
      LITCLAUDE_HUD_ACCENT: "rose",
      LITCLAUDE_HUD_APPEARANCE: "dark",
      LITCLAUDE_HUD_COLOR_DEPTH: "256",
      LITCLAUDE_VERSION: packageJson.version,
    },
  });

  assert.equal(result.status, 0, result.stderr);
  // brand prefix is the fixed neon (201), NOT the rose accent...
  assert.match(result.stdout, new RegExp(`^\\x1b\\[0m\\x1b\\[1m\\x1b\\[38;5;201m\\[🔥LIT v${packageJson.version.replaceAll(".", "\\.")}\\]\\x1b\\[0m`, "u"));
  // ...but the configured rose accent (198) still themes the HUD body.
  assert.match(result.stdout, /\x1b\[38;5;198m/u);
});

test("LitClaude HUD applies the configured accent to optional separators and gauges", () => {
  const result = spawnSync(process.execPath, [hudPath], {
    cwd: root,
    encoding: "utf8",
    input: `${JSON.stringify({
      model: { display_name: "Opus 4.8" },
      cwd: root,
      context_window: { context_window_size: 1000000, used_percentage: 0 },
    })}\n`,
    env: {
      ...colorEnv,
      LITCLAUDE_HUD_NO_COLOR: "",
      LITCLAUDE_HUD_ACCENT: "rose",
      LITCLAUDE_HUD_TEST_USAGE: "",
      CLAUDE_HUD_TEST_USAGE: "",
      COLORTERM: "",
      LITCLAUDE_HUD_APPEARANCE: "dark",
      LITCLAUDE_HUD_COLOR_DEPTH: "256",
      LITCLAUDE_VERSION: packageJson.version,
    },
  });

  assert.equal(result.status, 0, result.stderr);
  assert.equal((result.stdout.match(/\x1b\[38;5;198m/gu) ?? []).length >= 5, true);
  assert.match(stripAnsi(result.stdout), /ctx [▏▎▍▌▋▊▉█░]{3} 0%\/1m/u);
  assert.match(stripAnsi(result.stdout), /5h ░░ --%/u);
  assert.match(stripAnsi(result.stdout), /1w ░░ --%/u);
});

test("LitClaude HUD falls back to cyan for malformed accent input", () => {
  const result = spawnSync(process.execPath, [hudPath], {
    cwd: root,
    encoding: "utf8",
    input: `${JSON.stringify({ model: { display_name: "Opus 4.8" }, cwd: root })}\n`,
    env: {
      ...colorEnv,
      LITCLAUDE_HUD_NO_COLOR: "",
      COLORTERM: "",
      WT_SESSION: "",
      TERM_PROGRAM: "",
      TERM: "",
      LITCLAUDE_HUD_ACCENT: "not-a-theme",
      LITCLAUDE_HUD_APPEARANCE: "dark",
      LITCLAUDE_HUD_COLOR_DEPTH: "256",
      LITCLAUDE_VERSION: packageJson.version,
    },
  });

  assert.equal(result.status, 0, result.stderr);
  // brand prefix stays the fixed neon (201); malformed accent falls the body back to cyan (81).
  assert.match(result.stdout, new RegExp(`^\\x1b\\[0m\\x1b\\[1m\\x1b\\[38;5;201m\\[🔥LIT v${packageJson.version.replaceAll(".", "\\.")}\\]\\x1b\\[0m`, "u"));
  assert.match(result.stdout, /\x1b\[38;5;81m/u);
});

test("LitClaude HUD keeps the neon brand prefix on fallback output", () => {
  const result = spawnSync(process.execPath, [hudPath], {
    cwd: root,
    encoding: "utf8",
    input: "{not-json}\n",
    env: {
      ...colorEnv,
      LITCLAUDE_HUD_NO_COLOR: "1",
      LITCLAUDE_VERSION: packageJson.version,
    },
  });

  assert.equal(result.status, 0, result.stderr);
  assert.match(result.stdout, new RegExp(`^\\[🔥LIT v${packageJson.version.replaceAll(".", "\\.")}\\] \\| HUD unavailable:`, "u"));
});

test("LitClaude HUD reads Claude Code rate_limits from status stdin", () => {
  const result = spawnSync(process.execPath, [hudPath], {
    cwd: root,
    encoding: "utf8",
    input: `${JSON.stringify({
      model: { display_name: "Opus 4.8" },
      cwd: root,
      context_window: { context_window_size: 1000000, used_percentage: 9 },
      rate_limits: {
        five_hour: { used_percentage: 23.5 },
        seven_day: { used_percentage: 67.4, resets_at: "2026-06-06T07:00:00Z" },
      },
    })}\n`,
    env: {
      ...colorEnv,
      LITCLAUDE_HUD_NO_COLOR: "1",
      LITCLAUDE_HUD_TEST_USAGE: "",
      CLAUDE_HUD_TEST_USAGE: "",
      LITCLAUDE_VERSION: packageJson.version,
    },
  });

  assert.equal(result.status, 0, result.stderr);
  assert.match(result.stdout, /ctx [▏▎▍▌▋▊▉█░]{3} 9%\/1m/u);
  assert.match(result.stdout, /5h [▏▎▍▌▋▊▉█░]+ 24%/u);
  assert.match(result.stdout, /1w [▏▎▍▌▋▊▉█░]+ 67% ↻/u);
  assert.doesNotMatch(result.stdout, /23\.5%|67\.4%/u);
});

test("LitClaude HUD shows low non-zero usage as visible partial bars with separated reset text", () => {
  const nowSeconds = Math.floor(Date.now() / 1000);
  const result = spawnSync(process.execPath, [hudPath], {
    cwd: root,
    encoding: "utf8",
    input: `${JSON.stringify({
      model: { display_name: "Opus 4.8" },
      cwd: root,
      context_window: { context_window_size: 1000000, used_percentage: 4 },
      rate_limits: {
        five_hour: { used_percentage: 1, resets_at: nowSeconds + 4 * 60 * 60 + 37 * 60 },
        seven_day: { used_percentage: 7, resets_at: nowSeconds + 4 * 24 * 60 * 60 + 4 * 60 * 60 },
      },
    })}\n`,
    env: {
      ...colorEnv,
      LITCLAUDE_HUD_NO_COLOR: "1",
      LITCLAUDE_HUD_TEST_USAGE: "",
      CLAUDE_HUD_TEST_USAGE: "",
      LITCLAUDE_VERSION: packageJson.version,
    },
  });

  assert.equal(result.status, 0, result.stderr);
  assert.match(result.stdout, /5h [▏▎▍▌▋▊▉█][░]+ 1% ↻ 4h3[56]m/u);
  assert.match(result.stdout, /1w [▏▎▍▌▋▊▉█][░]+ 7% ↻ 4d3?h/u);
});

test("LitClaude HUD renders compact bracketed bars for constrained status width", () => {
  const result = spawnSync(process.execPath, [hudPath], {
    cwd: root,
    encoding: "utf8",
    input: `${JSON.stringify({
      model: { display_name: "Opus 4.8" },
      cwd: root,
      context_window: { context_window_size: 1000000, used_percentage: 4 },
    })}\n`,
    env: {
      ...colorEnv,
      LITCLAUDE_HUD_NO_COLOR: "1",
      LITCLAUDE_HUD_TEST_USAGE: "",
      CLAUDE_HUD_TEST_USAGE: "",
      LITCLAUDE_VERSION: packageJson.version,
    },
  });

  assert.equal(result.status, 0, result.stderr);
  assert.match(result.stdout, /ctx [▏▎▍▌▋▊▉█░]{3} 4%\/1m/u);
  assert.match(result.stdout, /5h ░░ --%/u);
  assert.match(result.stdout, /1w ░░ --%/u);
  assert.doesNotMatch(result.stdout, /ctx [▏▎▍▌▋▊▉█░]{6} 4%\/1m/u);
});

test("LitClaude HUD renders reset countdowns from Claude Code epoch seconds", () => {
  const nowSeconds = Math.floor(Date.now() / 1000);
  const result = spawnSync(process.execPath, [hudPath], {
    cwd: root,
    encoding: "utf8",
    input: `${JSON.stringify({
      model: { display_name: "Opus 4.8" },
      cwd: root,
      context_window: { context_window_size: 1000000, used_percentage: 9 },
      rate_limits: {
        five_hour: { used_percentage: 7, resets_at: nowSeconds + 2 * 60 * 60 + 15 * 60 },
        seven_day: { used_percentage: 44, resets_at: nowSeconds + 3 * 24 * 60 * 60 + 6 * 60 * 60 },
      },
    })}\n`,
    env: {
      ...colorEnv,
      LITCLAUDE_HUD_NO_COLOR: "1",
      LITCLAUDE_HUD_TEST_USAGE: "",
      CLAUDE_HUD_TEST_USAGE: "",
      LITCLAUDE_VERSION: packageJson.version,
    },
  });

  assert.equal(result.status, 0, result.stderr);
  assert.match(result.stdout, /5h [▏▎▍▌▋▊▉█░]+ 7% ↻ 2h1[34]m/u);
  assert.match(result.stdout, /1w [▏▎▍▌▋▊▉█░]+ 44% ↻ 3d5?h/u);
});

test("LitClaude HUD rounds noisy percentage values before display", () => {
  const result = spawnSync(process.execPath, [hudPath], {
    cwd: root,
    encoding: "utf8",
    input: `${JSON.stringify({
      model: { display_name: "Opus 4.8 (1M context)" },
      cwd: root,
      context_window: { context_window_size: 1000000, used_percentage: 42.8000000001 },
      rate_limits: {
        five_hour: { used_percentage: 7.000000000000001 },
        seven_day: { used_percentage: 24.4 },
      },
    })}\n`,
    env: {
      ...colorEnv,
      LITCLAUDE_HUD_NO_COLOR: "1",
      LITCLAUDE_HUD_TEST_USAGE: "",
      CLAUDE_HUD_TEST_USAGE: "",
      LITCLAUDE_VERSION: packageJson.version,
    },
  });

  assert.equal(result.status, 0, result.stderr);
  assert.match(result.stdout, /ctx [▏▎▍▌▋▊▉█░]{3} 43%\/1m/u);
  assert.match(result.stdout, /5h [▏▎▍▌▋▊▉█░]+ 7%/u);
  assert.match(result.stdout, /1w [▏▎▍▌▋▊▉█░]+ 24%/u);
  assert.doesNotMatch(result.stdout, /42\.8000000001%|7\.000000000000001%|24\.4%/u);
});

test("LitClaude HUD ignores local command stdout transcript entries", () => {
  const tmp = mkdtempSync(join(tmpdir(), "litclaude-hud-test-"));

  try {
    const transcript = join(tmp, "transcript.jsonl");
    writeFileSync(
      transcript,
      [
        JSON.stringify({ type: "user", message: { content: "Use the routing fix." } }),
        JSON.stringify({
          type: "user",
          message: {
            content: "<local-command-stdout>Set model to Opus 4.8 (1M context) (default) and saved as your default for new session...",
          },
        }),
      ].join("\n"),
    );

    const result = spawnSync(process.execPath, [hudPath], {
      cwd: root,
      encoding: "utf8",
      input: `${JSON.stringify({
        model: { display_name: "Opus 4.8" },
        cwd: root,
        transcript_path: transcript,
      })}\n`,
      env: {
        ...colorEnv,
        LITCLAUDE_HUD_NO_COLOR: "1",
        LITCLAUDE_HUD_TEST_USAGE: "",
        CLAUDE_HUD_TEST_USAGE: "",
        LITCLAUDE_VERSION: packageJson.version,
      },
    });

    assert.equal(result.status, 0, result.stderr);
    assert.match(result.stdout, /└─ Use the routing fix\./u);
    assert.doesNotMatch(result.stdout, /<local-command-stdout>|Set model to Opus/u);
  } finally {
    rmSync(tmp, { recursive: true, force: true });
  }
});

test("LitClaude HUD ignores Claude command XML transcript entries", () => {
  const tmp = mkdtempSync(join(tmpdir(), "litclaude-hud-test-"));

  try {
    const transcript = join(tmp, "transcript.jsonl");
    writeFileSync(
      transcript,
      [
        JSON.stringify({ type: "user", message: { content: "Continue with the release checklist." } }),
        JSON.stringify({
          type: "user",
          message: {
            content: "<command-name>/exit</command-name> <command-message>exit</command-message> <command-args></command-args>",
          },
        }),
      ].join("\n"),
    );

    const result = spawnSync(process.execPath, [hudPath], {
      cwd: root,
      encoding: "utf8",
      input: `${JSON.stringify({
        model: { display_name: "Opus 4.8" },
        cwd: root,
        transcript_path: transcript,
      })}\n`,
      env: {
        ...colorEnv,
        LITCLAUDE_HUD_NO_COLOR: "1",
        LITCLAUDE_HUD_TEST_USAGE: "",
        CLAUDE_HUD_TEST_USAGE: "",
        LITCLAUDE_VERSION: packageJson.version,
      },
    });

    assert.equal(result.status, 0, result.stderr);
    assert.match(result.stdout, /└─ Continue with the release checklist\./u);
    assert.doesNotMatch(result.stdout, /<command-name>|<command-message>|<command-args>|\/exit/u);
  } finally {
    rmSync(tmp, { recursive: true, force: true });
  }
});

test("LitClaude HUD skips loaded skill bodies and compaction summaries in the prompt row", () => {
  const tmp = mkdtempSync(join(tmpdir(), "litclaude-hud-test-"));

  try {
    const transcript = join(tmp, "transcript.jsonl");
    writeFileSync(
      transcript,
      [
        JSON.stringify({ type: "user", message: { content: "lit add a --shout flag that prints the greeting in capitals" } }),
        JSON.stringify({
          type: "user",
          isMeta: true,
          sourceToolUseID: "toolu_skill",
          message: { content: [{ type: "text", text: "## #contract.activation ```yaml contract_schema_version: litclaude.llm-contract.v1" }] },
        }),
        JSON.stringify({ type: "user", isCompactSummary: true, message: { content: "This session is being continued from a previous conversation." } }),
      ].join("\n"),
    );

    const result = spawnSync(process.execPath, [hudPath], {
      cwd: root,
      encoding: "utf8",
      input: `${JSON.stringify({
        model: { display_name: "Opus 4.8" },
        cwd: root,
        transcript_path: transcript,
      })}\n`,
      env: {
        ...colorEnv,
        LITCLAUDE_HUD_NO_COLOR: "1",
        LITCLAUDE_HUD_TEST_USAGE: "",
        CLAUDE_HUD_TEST_USAGE: "",
        LITCLAUDE_VERSION: packageJson.version,
      },
    });

    assert.equal(result.status, 0, result.stderr);
    assert.match(result.stdout, /└─ lit add a --shout flag/u);
    assert.doesNotMatch(result.stdout, /contract\.activation|continued from a previous conversation/u);
  } finally {
    rmSync(tmp, { recursive: true, force: true });
  }
});

test("LitClaude HUD keeps 5h and 1w placeholders visible when rate limits are absent", () => {
  const result = spawnSync(process.execPath, [hudPath], {
    cwd: root,
    encoding: "utf8",
    input: `${JSON.stringify({ model: { display_name: "Opus 4.8" }, cwd: root })}\n`,
    env: {
      ...colorEnv,
      LITCLAUDE_HUD_NO_COLOR: "1",
      LITCLAUDE_HUD_TEST_USAGE: "",
      CLAUDE_HUD_TEST_USAGE: "",
      LITCLAUDE_VERSION: packageJson.version,
    },
  });

  assert.equal(result.status, 0, result.stderr);
  assert.match(result.stdout, /5h ░░ --%/u);
  assert.match(result.stdout, /1w ░░ --%/u);
});

test("LitClaude HUD keeps compact no-color line within constrained status width", () => {
  const result = spawnSync(process.execPath, [hudPath], {
    cwd: root,
    encoding: "utf8",
    input: `${JSON.stringify({
      model: { display_name: "Opus 4.8" },
      context_window: { context_window_size: 1000000, used_percentage: 0 },
    })}\n`,
    env: {
      ...colorEnv,
      LITCLAUDE_HUD_NO_COLOR: "1",
      LITCLAUDE_HUD_TEST_USAGE: "",
      CLAUDE_HUD_TEST_USAGE: "",
      LITCLAUDE_VERSION: packageJson.version,
    },
  });

  const firstLine = result.stdout.trim().split(/\n/u)[0];
  assert.equal(result.status, 0, result.stderr);
  assert.match(firstLine, /ctx ░░░ 0%\/1m/u);
  assert.match(firstLine, /5h ░░ --%/u);
  assert.match(firstLine, /1w ░░ --%/u);
  assert.equal([...firstLine].length <= 85, true, firstLine);
});

const runReadabilityFixture = (overrides = {}) => {
  const env = { ...colorEnv };
  for (const key of [
    "NO_COLOR",
    "LITCLAUDE_HUD_NO_COLOR",
    "COLORTERM",
    "WT_SESSION",
    "TERM_PROGRAM",
    "TERM",
    "WSL_DISTRO_NAME",
    "WSL_INTEROP",
    "LITCLAUDE_HUD_APPEARANCE",
    "LITCLAUDE_HUD_COLOR_DEPTH",
  ]) delete env[key];
  Object.assign(env, {
    LITCLAUDE_HUD_TEST_USAGE: "",
    CLAUDE_HUD_TEST_USAGE: "",
    LITCLAUDE_VERSION: packageJson.version,
    ...overrides,
  });
  return spawnSync(process.execPath, [hudPath], {
    cwd: root,
    encoding: "utf8",
    input: `${JSON.stringify({
      model: { display_name: "Opus 4.8" },
      cwd: root,
      context_window: { context_window_size: 1000000, used_percentage: 18 },
      rate_limits: {
        five_hour: { used_percentage: 4 },
        seven_day: { used_percentage: 35 },
      },
    })}\n`,
    env,
  });
};

const essentialHudTokens = ["O4.8", "ctx", "18%/1m", "5h", "4%", "1w", "35%", "git"];
const sgrStateBefore = (value, offset) => {
  let foreground = "default";
  let dim = false;
  for (const match of value.slice(0, offset).matchAll(/\x1b\[([0-9;]*)m/gu)) {
    const params = match[1] ? match[1].split(";").map(Number) : [0];
    for (let index = 0; index < params.length; index += 1) {
      const code = params[index];
      if (code === 0) {
        foreground = "default";
        dim = false;
      } else if (code === 39) {
        foreground = "default";
      } else if (code === 2) {
        dim = true;
      } else if (code === 22) {
        dim = false;
      } else if ((code >= 30 && code <= 37) || (code >= 90 && code <= 97)) {
        foreground = "colored";
      } else if (code === 38) {
        const mode = params[index + 1];
        if (mode === 5) {
          foreground = "colored";
          index += 2;
        } else if (mode === 2) {
          foreground = "colored";
          index += 4;
        }
      }
    }
  }
  return { foreground, dim };
};

const assertDefaultForeground = (value, tokens = essentialHudTokens) => {
  const plain = stripAnsi(value);
  for (const token of tokens) {
    assert.equal(plain.includes(token), true, `missing HUD token: ${token}`);
    const offset = value.indexOf(token);
    const state = sgrStateBefore(value, offset);
    assert.deepEqual(state, { foreground: "default", dim: false }, `colored HUD token: ${token}`);
  }
};

test("LitClaude HUD foreground oracle distinguishes active color from reset/default state", () => {
  assert.throws(() => assertDefaultForeground("\x1b[38;5;81mO4.8", ["O4.8"]), /colored HUD token/u);
  assert.throws(() => assertDefaultForeground("\x1b[2mO4.8", ["O4.8"]), /colored HUD token/u);
  assert.doesNotThrow(() => assertDefaultForeground("\x1b[38;5;81maccent\x1b[0mO4.8", ["O4.8"]));
  assert.doesNotThrow(() => assertDefaultForeground("\x1b[38;5;81maccent\x1b[39mO4.8", ["O4.8"]));
  assert.doesNotThrow(() => assertDefaultForeground("\x1b[38;5;81m\x1b[2maccent\x1b[0mO4.8", ["O4.8"]));
});

test("LitClaude HUD keeps essential text on the terminal default foreground for light appearances", () => {
  const result = runReadabilityFixture({
    COLORTERM: "truecolor",
    LITCLAUDE_HUD_APPEARANCE: "light",
  });

  assert.equal(result.status, 0, result.stderr);
  assert.match(result.stdout, /O4\.8.*ctx.*18%\/1m.*5h.*4%.*1w.*35%/u);
  assertDefaultForeground(result.stdout);
});

const assertColoredTokens = (value, tokens = essentialHudTokens) => {
  for (const token of tokens) {
    const offset = value.indexOf(token);
    assert.equal(offset >= 0, true, `missing HUD token: ${token}`);
    assert.equal(sgrStateBefore(value, offset).foreground, "colored", `uncolored HUD token: ${token}`);
  }
};

for (const [label, overrides] of [["dark appearances", { LITCLAUDE_HUD_APPEARANCE: "dark" }], ["an unset appearance", {}]]) {
  test(`LitClaude HUD keeps the colored status text and neon brand for ${label}`, () => {
    const result = runReadabilityFixture({ COLORTERM: "truecolor", ...overrides });

    assert.equal(result.status, 0, result.stderr);
    assert.match(stripAnsi(result.stdout), /O4\.8.*ctx.*18%\/1m.*5h.*4%.*1w.*35%/u);
    assertColoredTokens(result.stdout);
    assert.match(result.stdout, /\x1b\[38;2;/u);
  });
}

test("LitClaude HUD defaults essential text to the terminal foreground for unknown appearances", () => {
  const result = runReadabilityFixture({
    COLORTERM: "truecolor",
    LITCLAUDE_HUD_APPEARANCE: "unknown",
  });

  assert.equal(result.status, 0, result.stderr);
  assert.match(result.stdout, /O4\.8.*ctx.*18%\/1m.*5h.*4%.*1w.*35%/u);
  assertDefaultForeground(result.stdout);
  const brand = `[🔥LIT v${packageJson.version}]`;
  const brandOffset = result.stdout.indexOf(brand);
  assert.equal(brandOffset >= 0, true, "missing HUD brand");
  assert.deepEqual(sgrStateBefore(result.stdout, brandOffset), { foreground: "default", dim: false });
});

test("LitClaude HUD explicit 16-color depth takes precedence over truecolor capability", () => {
  const result = runReadabilityFixture({
    COLORTERM: "truecolor",
    LITCLAUDE_HUD_APPEARANCE: "dark",
    LITCLAUDE_HUD_COLOR_DEPTH: "16",
  });

  assert.equal(result.status, 0, result.stderr);
  assert.doesNotMatch(result.stdout, /\x1b\[38;2;/u);
  assert.doesNotMatch(result.stdout, /\x1b\[38;5;/u);
  assert.match(stripAnsi(result.stdout), /O4\.8.*ctx.*18%\/1m.*5h.*4%.*1w.*35%/u);
});

test("LitClaude HUD explicit 256-color depth suppresses truecolor escapes", () => {
  const result = runReadabilityFixture({
    COLORTERM: "truecolor",
    LITCLAUDE_HUD_APPEARANCE: "dark",
    LITCLAUDE_HUD_COLOR_DEPTH: "256",
  });

  assert.equal(result.status, 0, result.stderr);
  assert.doesNotMatch(result.stdout, /\x1b\[38;2;/u);
  assert.match(result.stdout, /\x1b\[38;5;/u);
});

test("LitClaude HUD treats TERM=dumb as plain even when COLORTERM advertises truecolor", () => {
  const result = runReadabilityFixture({
    COLORTERM: "truecolor",
    TERM: "dumb",
    LITCLAUDE_HUD_APPEARANCE: "dark",
  });

  assert.equal(result.status, 0, result.stderr);
  assert.equal(result.stdout.includes("\x1b"), false, result.stdout);
  assert.match(result.stdout, /O4\.8.*ctx.*18%\/1m.*5h.*4%.*1w.*35%/u);
});

test("LitClaude HUD treats an empty NO_COLOR presence as a no-color request", () => {
  const result = runReadabilityFixture({
    NO_COLOR: "",
    COLORTERM: "truecolor",
  });

  assert.equal(result.status, 0, result.stderr);
  assert.equal(result.stdout.includes("\x1b"), false, result.stdout);
});

const runPlainHud = (status) => spawnSync(process.execPath, [hudPath], {
  cwd: root,
  encoding: "utf8",
  input: `${JSON.stringify(status)}\n`,
  env: { ...colorEnv, LITCLAUDE_HUD_NO_COLOR: "1", LITCLAUDE_HUD_TEST_USAGE: "", CLAUDE_HUD_TEST_USAGE: "", LITCLAUDE_VERSION: packageJson.version },
});

test("LitClaude HUD shows an unknown context instead of inventing one", () => {
  const result = runPlainHud({ model: { display_name: "Opus 4.8" }, context_window: { context_window_size: 200000 } });

  assert.equal(result.status, 0, result.stderr);
  const firstLine = result.stdout.split(/\n/u)[0];
  assert.match(firstLine, /│ ctx \?\/200k │/u);
  assert.doesNotMatch(firstLine, /ctx [▏▎▍▌▋▊▉█░]/u, "no bar may suggest a measured value");
});

test("LitClaude HUD measures context from a transcript larger than the bounded-read limit", () => {
  const tmp = mkdtempSync(join(tmpdir(), "litclaude-hud-long-"));
  try {
    const transcript = join(tmp, "transcript.jsonl");
    const filler = `${JSON.stringify({ type: "user", message: { content: "x".repeat(64 * 1024) } })}\n`;
    writeFileSync(transcript, [
      filler.repeat(12 * 16),
      JSON.stringify({ type: "assistant", message: { usage: { input_tokens: 150000, cache_read_input_tokens: 0, cache_creation_input_tokens: 0, output_tokens: 1 } } }),
      "",
    ].join(""));
    const result = runPlainHud({ model: { display_name: "Opus 4.8" }, transcript_path: transcript, context_window: { context_window_size: 200000 } });

    assert.equal(result.status, 0, result.stderr);
    assert.match(result.stdout.split(/\n/u)[0], /ctx [▏▎▍▌▋▊▉█░]{3} 75%\/200k/u);
  } finally {
    rmSync(tmp, { recursive: true, force: true });
  }
});

test("LitClaude HUD reuses its context measurement while the transcript is unchanged", () => {
  const tmp = mkdtempSync(join(tmpdir(), "litclaude-hud-cache-"));
  const stateRoot = join(tmp, "hud-state");
  try {
    const transcript = join(tmp, "transcript.jsonl");
    const filler = `${JSON.stringify({ type: "user", message: { content: "x".repeat(64 * 1024) } })}\n`;
    writeFileSync(transcript, `${filler.repeat(12 * 16)}${JSON.stringify({ type: "assistant", message: { usage: { input_tokens: 150000, cache_read_input_tokens: 0, cache_creation_input_tokens: 0, output_tokens: 1 } } })}\n`);
    const render = () => spawnSync(process.execPath, [hudPath], {
      cwd: root,
      encoding: "utf8",
      input: `${JSON.stringify({ model: { display_name: "Opus 4.8" }, session_id: "cache-session", transcript_path: transcript, context_window: { context_window_size: 200000 } })}\n`,
      env: { ...colorEnv, LITCLAUDE_HUD_STATE_ROOT: stateRoot, LITCLAUDE_HUD_NO_COLOR: "1", LITCLAUDE_HUD_TEST_USAGE: "", CLAUDE_HUD_TEST_USAGE: "", LITCLAUDE_VERSION: packageJson.version },
    });

    const first = render();
    assert.equal(first.status, 0, first.stderr);
    assert.match(first.stdout, /75%\/200k/u);
    const [cacheFile] = readdirSync(stateRoot).filter((name) => name.startsWith("usage-"));
    assert.ok(cacheFile, "the HUD keeps its measurement in its state folder");
    const cachePath = join(stateRoot, cacheFile);
    writeFileSync(cachePath, JSON.stringify({ ...JSON.parse(readFileSync(cachePath, "utf8")), tokens: 20000 }));
    const second = render();
    assert.match(second.stdout, /10%\/200k/u, "an unchanged transcript is answered from the cache");
  } finally {
    rmSync(tmp, { recursive: true, force: true });
  }
});

test("LitClaude HUD keeps the last typed prompt when a background task notification arrives", () => {
  const tmp = mkdtempSync(join(tmpdir(), "litclaude-hud-test-"));
  try {
    const transcript = join(tmp, "transcript.jsonl");
    writeFileSync(transcript, [
      JSON.stringify({ type: "user", origin: { kind: "human" }, promptSource: "typed", message: { content: "Start the dev server." } }),
      JSON.stringify({
        type: "user",
        origin: { kind: "task-notification", producer: "session-task" },
        promptSource: "system",
        message: { content: "<task-notification>\n<task-id>b1pqvzjmk</task-id>\n<status>completed</status>\n</task-notification>" },
      }),
      JSON.stringify({ type: "user", message: { content: "<task-notification>\n<task-id>older</task-id>\n</task-notification>" } }),
    ].join("\n"));
    const result = spawnSync(process.execPath, [hudPath], {
      cwd: root,
      encoding: "utf8",
      input: `${JSON.stringify({ model: { display_name: "Opus 4.8" }, cwd: root, transcript_path: transcript })}\n`,
      env: { ...colorEnv, LITCLAUDE_HUD_NO_COLOR: "1", LITCLAUDE_HUD_TEST_USAGE: "", CLAUDE_HUD_TEST_USAGE: "", LITCLAUDE_VERSION: packageJson.version },
    });
    assert.equal(result.status, 0, result.stderr);
    assert.match(result.stdout, /└─ Start the dev server\./u);
    assert.doesNotMatch(result.stdout, /task-notification|task-id/u);
  } finally {
    rmSync(tmp, { recursive: true, force: true });
  }
});

const hudLine = (env, status = {}) => spawnSync(process.execPath, [hudPath], {
  cwd: tmpdir(),
  encoding: "utf8",
  input: `${JSON.stringify({ model: { display_name: "Opus 5.5" }, context_window: { context_window_size: 1000000, used_percentage: 42 }, ...status })}\n`,
  env: { ...colorEnv, LITCLAUDE_VERSION: "9.9.9", LITCLAUDE_HUD_APPEARANCE: "dark", LITCLAUDE_HUD_TEST_USAGE: "5h=63,1w=31", ...env },
}).stdout.split("\n")[0];

// A fixture home with or without a Nerd Font's file name, so the fonts of the test machine never decide.
const systemFont = await nerdFontInstalled({ HOME: "/nonexistent", XDG_DATA_HOME: "/nonexistent" });
const fixtureHomes = [];
process.on("exit", () => fixtureHomes.forEach((home) => rmSync(home, { recursive: true, force: true })));
const fixtureHome = (font, saved) => {
  const home = mkdtempSync(join(tmpdir(), "litclaude-hud-font-"));
  fixtureHomes.push(home);
  for (const folder of ["Library/Fonts", ".local/share/fonts"]) {
    mkdirSync(join(home, folder), { recursive: true });
    if (font) writeFileSync(join(home, folder, "SymbolsNerdFontMono-Regular.ttf"), "fixture");
  }
  if (saved !== undefined) {
    mkdirSync(join(home, ".claude"), { recursive: true });
    writeFileSync(join(home, ".claude/settings.json"), JSON.stringify({ pluginConfigs: { "litclaude@litclaude-ai": { options: { glyphs: saved } } } }));
  }
  return { LITCLAUDE_HUD_GLYPHS: "auto", HOME: home, XDG_DATA_HOME: join(home, ".local/share"), CLAUDE_CONFIG_DIR: join(home, ".claude"), LITCLAUDE_HUD_STATE_ROOT: join(home, "state") };
};
const CELLS = "[▏▎▍▌▋▊▉█░ ]";
const TRACK_BACKGROUND = "\x1b[48;2;42;35;64m";

test("auto: round ends only where a font or the terminal draws them, else the same gradient cells with no ends and no brackets", (t) => {
  if (systemFont) return t.skip("a Nerd Font is installed system-wide here");
  const truecolor = { COLORTERM: "truecolor" };
  const bare = fixtureHome(false);
  const noFont = hudLine({ ...truecolor, ...bare });
  const flat = stripAnsi(noFont);
  assert.match(flat, new RegExp(`ctx ${CELLS}{3} 42%/1m`, "u"), "(d) cells, no brackets");
  assert.match(flat, new RegExp(`5h ${CELLS}{2} 63%`, "u"));
  assert.match(flat, new RegExp(`1w ${CELLS}{2} 31%`, "u"));
  assert.doesNotMatch(flat, /[\ue0b4\ue0b6]|(?:ctx|5h|1w) \[/u, "(d) no cap glyph and no bracket before a gauge");
  assert.match(flat, /^ 🔥LIT v9\.9\.9 +\|/u, "with no font the badge is a plain colour pill, no caps");
  assert.ok(noFont.includes(TRACK_BACKGROUND), "the fallback keeps the gradient track");

  const fonted = fixtureHome(true);
  const rounded = stripAnsi(hudLine({ ...truecolor, ...fonted }));
  assert.match(rounded, /^\ue0b6🔥LIT v9\.9\.9\ue0b4 \|/u, "(e) a font here: the badge is round");
  const ctx = new RegExp(`ctx \ue0b6(${CELLS}{3})\ue0b4 42%/1m`, "u").exec(rounded);
  const usage = new RegExp(`5h \ue0b6(${CELLS}{2})\ue0b463%`, "u").exec(rounded);
  assert.ok(ctx && usage, `(e) a font here: the gauges are round: ${JSON.stringify(rounded)}`);
  assert.equal(ctx[1], new RegExp(`ctx (${CELLS}{3}) 42%`, "u").exec(flat)[1], "round ends add no cell");
  assert.equal(usage[1], new RegExp(`5h (${CELLS}{2}) 63%`, "u").exec(flat)[1]);

  assert.match(stripAnsi(hudLine({ ...truecolor, TERM_PROGRAM: "ghostty", ...bare })), /^\ue0b6🔥LIT/u, "a terminal that draws the caps itself");
  assert.match(stripAnsi(hudLine({ WT_SESSION: "x", ...bare })), /\ue0b6/u, "Windows Terminal draws the caps itself");
  assert.doesNotMatch(stripAnsi(hudLine({ ...truecolor, ...fixtureHome(true), SSH_CONNECTION: "x" })), /\ue0b6/u, "over SSH the fonts here are not the ones on screen");
  for (const env of [{ ...truecolor, LITCLAUDE_HUD_APPEARANCE: "light" }, { LITCLAUDE_HUD_COLOR_DEPTH: "256" }, { ...truecolor, NO_COLOR: "1" }]) {
    const drawn = hudLine({ TERM_PROGRAM: "ghostty", ...env, ...fonted });
    assert.doesNotMatch(drawn, /[\ue0b4\ue0b6]|(?:ctx|5h|1w) (?:\x1b\[[0-9;]*m)*\[/u, JSON.stringify(env));
  }
});

test("a saved round or square is read as auto, and the environment escape square draws plain cells", (t) => {
  if (systemFont) return t.skip("a Nerd Font is installed system-wide here");
  const truecolor = { COLORTERM: "truecolor" };
  for (const saved of ["round", "square"]) {
    assert.doesNotMatch(stripAnsi(hudLine({ ...truecolor, ...fixtureHome(false, saved) })), /[\ue0b4\ue0b6]|(?:ctx|5h|1w) \[/u, `(c) saved ${saved}, no font: no ends, no brackets`);
    assert.match(stripAnsi(hudLine({ ...truecolor, ...fixtureHome(true, saved) })), /ctx \ue0b6/u, `(c) saved ${saved}, a font here: round, as auto`);
  }
  const fonted = fixtureHome(true);
  for (const word of ["square", "basic"]) {
    const plain = hudLine({ ...truecolor, ...fonted, LITCLAUDE_HUD_GLYPHS: word });
    assert.doesNotMatch(stripAnsi(plain), /[\ue0b4\ue0b6]|(?:ctx|5h|1w) \[/u, `(f) ${word}`);
    assert.match(stripAnsi(plain), new RegExp(`ctx ${CELLS}{3} 42%/1m`, "u"), `(f) ${word}: plain cells`);
    assert.equal(plain.includes(TRACK_BACKGROUND), false, `(f) ${word}: no gradient track`);
  }
});

test("a window that runs out before its reset at this pace says about when, after the reset", () => {
  const reset = (hours) => Math.floor(Date.now() / 1000) + hours * 3600 + 30;
  const limits = (pct, hours) => ({ rate_limits: { five_hour: { used_percentage: pct, resets_at: reset(hours) }, seven_day: { used_percentage: 10, resets_at: reset(84) } } });
  const env = { LITCLAUDE_HUD_TEST_USAGE: "" };
  assert.match(stripAnsi(hudLine(env, limits(80, 3))), /80% ↻ 3h0m ! out ~30m/u, "two hours in, 80% gone");
  assert.match(stripAnsi(hudLine(env, limits(30, 3))), /30% ↻ 3h0m/u, "30% in two hours lasts");
  assert.match(stripAnsi(hudLine(env, limits(9, 4.8))), /9% ↻ /u, "too early to tell");
});
