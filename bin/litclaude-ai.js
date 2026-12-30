#!/usr/bin/env node

import { spawnSync } from "node:child_process";
import {
  cpSync,
  existsSync,
  mkdirSync,
  readFileSync,
  rmSync,
  symlinkSync,
  writeFileSync,
} from "node:fs";
import { cp, mkdir, rm } from "node:fs/promises";
import { homedir } from "node:os";
import { dirname, join, resolve, sep } from "node:path";
import { createInterface } from "node:readline/promises";
import { fileURLToPath } from "node:url";
import {
  canonicalSkillFiles,
  canonicalSkillIds,
  canonicalSkillResourceFiles,
} from "../plugins/litclaude/lib/canonical-skill-catalog.mjs";
import {
  HUD_ACCENT_THEMES,
  ansi16CodeForAccent,
  hudColorDepth,
  litBrandPrefix,
  normalizeHudAccent,
  normalizeHudAppearance,
  themeForAccent,
} from "../plugins/litclaude/lib/hud-accent-palette.mjs";
import { readPublicSource } from "../plugins/litclaude/lib/public-source-reader/reader.mjs";
import { shellFreeCommand } from "../plugins/litclaude/lib/npm-invocation.mjs";
import { MOD_CHOICES } from "../plugins/litclaude/lib/mod/settings.mjs";
import { MARK_MODES, readMarkMode, writeMarkMode } from "../plugins/litclaude/lib/mark.mjs";
import { RECEIPT_GATE_MODES, VERIFY_NUDGE_MODES, readReceiptGateMode, readVerifyNudgeMode, writeReceiptGateMode, writeVerifyNudgeMode } from "../plugins/litclaude/lib/receipt-gate.mjs";
import {
  AGENT_FILE_ID,
  AGENT_FILE_MODES,
  agentFileBody,
  agentFileState,
  applyAgentFile,
  readAgentFileMode,
  writeAgentFileMode,
} from "../plugins/litclaude/lib/agent-file/apply.mjs";
import { agentFileLine, runAgentFileCli } from "../plugins/litclaude/lib/agent-file/cli.mjs";
import {
  ATTRIBUTION_MODES,
  applyAttribution,
  readAttributionMode,
  restoreAttribution,
  storedAttributionMode,
  writeAttributionMode,
} from "../plugins/litclaude/lib/agent-file/attribution.mjs";
import { applySpinnerVerbs, readSpinnerMode, removeSpinnerVerbs, SPINNER_MODES, writeSpinnerMode } from "../plugins/litclaude/lib/spinner-verbs.mjs";
import { officialBuildLines } from "../plugins/litclaude/lib/official-build.mjs";
import { extensionLeftovers, extensionsNoticeLines, packSkillCount, packWords, sameNameSkills } from "../plugins/litclaude/lib/extensions-notice.mjs";
import { FAMILIES as EXTENSION_FAMILIES, askYesNo, extensionsDoctorLine, readExtensionsState, runExtensionsCli } from "./extensions.mjs";
import { verifyBundledSkillsIntegrity } from "../plugins/litclaude/lib/bundled-skills-integrity.mjs";
import { verifyCanonicalRuntimeClosures } from "../plugins/litclaude/lib/canonical-runtime-closures.mjs";
import { verifyCanonicalSkillResources } from "../plugins/litclaude/lib/skill-resource-integrity.mjs";
import { runStartWorkContinuationCli } from "../plugins/litclaude/lib/start-work-continuation.mjs";
import { runStartWorkCli } from "../plugins/litclaude/lib/start-work-cli.mjs";
import { AUTONOMY_MODES, readAutonomyMode, writeAutonomyMode } from "../plugins/litclaude/lib/start-work-zero-touch.mjs";
import { runLitgoalCli } from "../plugins/litclaude/lib/litgoal/cli.mjs";
import { runWorkflowCheckCli } from "../plugins/litclaude/lib/workflow-check.mjs";
import { runWorkflowStageCli } from "../plugins/litclaude/lib/workflow-stage.mjs";
import { runRewindCli } from "../plugins/litclaude/lib/rewind/collect.mjs";
import { runSessionsCli } from "../plugins/litclaude/lib/session-state.mjs";
import { runWikifyKnowledgeCli } from "../plugins/litclaude/lib/wikify-knowledge-cli.mjs";
import { runWhyCli } from "../plugins/litclaude/lib/route-why-cli.mjs";
import { askRegistryFresh, automaticUpdateDoctorLines, automaticUpdateRoot, installedPluginVersion, registryFallbackLine, runAutomaticUpdate, shouldAskRegistryFresh, updateVersionLine } from "../plugins/litclaude/lib/automatic-update.mjs";
import { autoHandoffDoctorLines, parsePercent, readUserHandoffDefault, writeUserHandoffDefault } from "../plugins/litclaude/lib/auto-handoff.mjs";
import { DISCUSSIONS_URL, inviteMessage, recordInvite, shareLine } from "../plugins/litclaude/lib/invite.mjs";
import { formatPruneReport, pruneReport } from "../plugins/litclaude/lib/prune.mjs";
import { resolveProjectStateRoot } from "../plugins/litclaude/lib/project-state-root.mjs";
import { compareStableSemver, runUpdateNotifier } from "./update-notifier.mjs";
import { assertInstallPath, assertOwnedTree, assertOwnedPluginTree, assertCurrentPointer, assertOwnedRegistrations, migrateLegacyVendorPaths, planModifiedLegacySkill, preserveModifiedLegacySkill, registeredPluginInstallation, writeOwnershipReceipt, removeEmptyDirectory, clearOwnedTree } from "./install-ownership.mjs";
import { createInstallUi, richTerminal, wrap } from "./install-ui.mjs";
import { colorMode, supportsBlocks } from "./litfamily-banner.mjs";
import { textWidth } from "../plugins/litclaude/lib/mod/layout.mjs";
import { xterm256Hex } from "../plugins/litclaude/lib/mod/settings.mjs";
import { forgetNerdFont, glyphSettingHere, nerdFontInstalled, roundCapsHere, storedGlyphs } from "../plugins/litclaude/lib/round-caps.mjs";
import { SIZES, pickSize, synthwaveRows } from "../plugins/litclaude/lib/synthwave-mark.mjs";
import {
  ICON_FONT,
  iconFontStatus,
  installIconFont,
  loadIconFontArchive,
  planIconFontInstall,
  terminalFontHint,
  uninstallIconFont,
  windowsIconFontInstructions,
} from "./icon-font.mjs";
import { AGENT_COMMAND, AGENT_POINTER, agentGuide, asksForAgentGuide, questionTitle } from "./agent-guide.mjs";
import { roundEndsLine } from "./round-ends.mjs";
import { TERN_ADDS, runTernCli, ternCardStep, ternOnDisk, uninstallTernCard } from "./tern-card.mjs";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const packageJson = JSON.parse(readFileSync(join(root, "package.json"), "utf8"));
const version = packageJson.version;

// The Tern lines show only where a Tern is.
const usage = (tern = ternOnDisk({ env: process.env })) => `Usage: litclaude-ai [--dry-run] <install|doctor|config|invite|prune|path|run|update|uninstall|extensions${tern ? "|tern" : ""}|agent-file|litgoal|wikify|workflow-check|workflow-stage|rewind|sessions|start-work|start-work-next|public-read|why> [...args]
       litclaude-ai --version

Are you an agent? Run: ${AGENT_COMMAND}

Commands:
  install       Register the packaged LitClaude plugin in Claude Code.
  doctor        Validate the installed LitClaude plugin path.
  config [<option> <value>]
                Show or change the LIT card and look options (motion, glyphs, band, notify, club, look) in
                pluginConfigs, the same values /config edits. Works for the
                desktop app too, which shows no editor for them.
                \`config mark <on|meta|off>\` sets whether engine outputs carry
                LitClaude's marks; it is kept in LitClaude's own config.json.
                \`config agentFile <on|off>\` adds or removes the short LitFamily
                block in the global CLAUDE.md; your own text there is never touched.
                \`config attribution <keep|off>\` keeps or hides Claude Code's
                Co-Authored-By and pull request line (keep is the default).
                \`config spinner <on|off>\` shows fire words (Igniting, Kindling, ...)
                while Claude works (on is the default; your own list is never touched).
                \`config receiptGate <off|shadow|enforce>\` sets what Stop does when
                code changed after the last passing check (shadow warns, the default).
                \`config verifyNudge <on|off>\` makes Stop ask once for a check after
                a code edit with none since, in any session (off is the default).
                \`config autonomy <zero-touch|ask>\` picks how a start-work run guards:
                zero-touch (the default) snapshots the project, refuses only a short
                denylist and ends with a report; ask parks what it cannot check.
                \`config autoHandoff <percent|off>\` saves the context percent (1 to 99)
                at which LitClaude writes a handoff note, for every project; a
                choice typed in a project with lit-handoff auto still wins there.
  agent-file project [--dir <path>]
                Write the LitFamily project block into the repo's AGENTS.md, and a
                CLAUDE.md that imports it when the repo has none (what \`lit init\` runs).
  invite [@<github-id>] [--json]
                Record who invited you (the same as typing \`lit invite @<id>\`);
                the LIT card gets its club look. Saved in ~/.litclaude/invite.json
                on this machine only; nothing is sent. Without an id, print the
                line to share with friends.
  prune [--json] [--root <dir>]
                The \`lit prune\` report: tokens per agent-facing file (CLAUDE.md,
                AGENTS.md, rules), lines that restate the code or could be a test
                or lint, and an ablation-style A/B/C check for the rest. Read-only.
  path         Print the installed Claude plugin path.
  run -- ...    Run Claude Code after the global plugin install.
  litgoal       Manage litgoal runtime state and evidence.
  wikify        Manage user-owned local knowledge with cooperative writers; same uid is not a tamper-proof or confidential boundary.
  workflow-check Verify Dynamic workflow, /goal, and subagent delegation readiness.
  start-work    Manage schema-3 bounded-authority lifecycle state.
  start-work-next Print the next active start-work continuation directive.
  workflow-stage <family> <stage> [--n N --total M --unit U --verdict name=pass --session ID]
                Record where a review, loop, iteration or crucible run stands, for
                the LIT card's workflow map (.litclaude/workflow-stack/<session>.json).
  rewind [--brief [--lang ko|en] | --json] [--here] [--since 7d] [--max 12]
                Draw the lit now board: what recent sessions in this project's
                worktrees asked, did and wait on, with plan gauges and one next step.
  sessions      List this project's per-session state folders (session, last seen, owned
                start-work, LitClaude goal). Read-only.
  public-read   Read a public http(s) source with FetchAttempt/FetchVerdict JSON.
  why "<prompt>" Show which workflow a prompt routes to, the rule that chose it and
                the runner-up. Shows at most 80 characters of the prompt.
  update        Reinstall this package version and refresh the Claude plugin registry.
  uninstall     Remove LitClaude-managed install state.
  extensions <list|check|install|update|remove|prune-backups|prune-versions>
                Manage the LitFamily extensions (decks, documents, sheets, figures,
                design, video-covers, 3dscenes) through Claude Code's own plugin commands. list and
                check only read; install, update and remove print the claude
                plugin lines they would run, ask y/N in a terminal, and run them
                with --yes. install stops
                at a skill of your own with an extension's name and prints the line
                that moves it aside. --from <path> uses a local wjgoarxiv-skills
                clone. \`litclaude-ai extensions --help\` shows every option.${tern ? `
  tern <install|remove|status>
                Add, take out or look for the LIT card in the Tern terminal, with
                the state of the focused Claude chat. install and remove ask y/N
                in a terminal and do it with --yes; a plugin of yours stays as it is.` : ""}

Public read options:
  --json        Emit a machine-readable JSON result.

Update options:
  --no-auto-update
                Skip LitClaude's foreground automatic install for this command.
                LITCLAUDE_NO_AUTO_UPDATE provides the same opt-out for a session.

Install options:
  --permission-mode <safe|balanced|yolo>
                Mutates global Claude settings permissions.allow/deny.
                safe adds no rules; balanced adds bounded routine rules;
                yolo adds broader edit/write and command rules. Existing
                entries are preserved, and uninstall or a mode change removes
                only LitClaude-inserted entries. Planner/read-only agent
                safeguards are never weakened.
  --yolo        Shorthand for --permission-mode yolo.
  --yes         Accept today's shipped defaults for every question (HUD accent,
                output style) and run without prompts. Model
                selection stays host-owned: Claude Code picks its own models, so
                the installer never asks for a model or reasoning effort.
  --icon-font   Install the symbols-only Nerd Font (Symbols Nerd Font Mono, MIT)
                into your user font folder even when an icon font is here or a
                background-download opt-out (CI, NO_UPDATE_NOTIFIER, ...) is set.
                Without it, install and update add the font by themselves when no
                icon font is here (macOS and Linux; Windows Terminal and VS Code
                draw round ends themselves), so the LIT band and the status line
                draw round ends. Downloaded from the pinned Nerd Fonts release and
                refused unless its SHA-256 matches; an offline copy of that archive
                can be named with LITCLAUDE_ICON_FONT_SOURCE. A run that cannot add
                the font still installs LitClaude and says why.
  --auto-handoff <percent|off>
                Save the context percent (1 to 99) at which LitClaude writes a handoff
                note, for every project, or off. The install card asks it otherwise.
  --agent       Print the install guide for coding agents and do nothing else.

`;

const dryRunAfterCommand = new Set(["install", "update", "uninstall", "doctor"]);
const dryRunTrueValues = new Set(["true", "1", "yes"]);

// `--dry-run` and `--dry-run=true` mean a dry run. Any other value is refused here, before any
// command runs: a mistyped dry run must never fall through to the real action.
const isDryRunFlag = (arg) => {
  if (arg === "--dry-run") return true;
  if (typeof arg !== "string" || !arg.startsWith("--dry-run=")) return false;
  if (dryRunTrueValues.has(arg.slice("--dry-run=".length).toLowerCase())) return true;
  process.stderr.write(`Unsupported value in ${arg}: use --dry-run (or --dry-run=true) for a dry run, or leave the flag out to run for real\n`);
  process.exit(64);
};

const parseArgs = (argv) => {
  const args = [];
  let noAutoUpdate = false;
  let invalidOption;
  for (const arg of argv) {
    if (arg === "--no-auto-update") {
      noAutoUpdate = true;
      continue;
    }
    if (arg.startsWith("--no-auto-update=")) {
      invalidOption = arg;
    }
    args.push(arg);
  }
  const wantsVersion = args[0] === "--version" || args[0] === "-v";
  if (wantsVersion) return { dryRun: false, command: "version", rest: [], noAutoUpdate, invalidOption };
  let dryRun = isDryRunFlag(args[0]);
  if (dryRun) args.shift();
  let rest = args.slice(1);
  // The managed commands also take --dry-run after the subcommand (`install --dry-run`).
  if (dryRunAfterCommand.has(args[0]) && rest.some(isDryRunFlag)) {
    dryRun = true;
    rest = rest.filter((arg) => !isDryRunFlag(arg));
  }
  return { dryRun, command: args[0], rest, noAutoUpdate, invalidOption };
};

const litHome = () => resolve(process.env.LITCLAUDE_HOME ?? join(homedir(), ".litclaude"));
const claudeHome = () => resolve(process.env.CLAUDE_CONFIG_DIR ?? process.env.CLAUDE_HOME ?? join(homedir(), ".claude"));
const updateNotifierCachePath = (home = litHome()) => join(home, "update-notifier", "latest.json");
const versionRoot = (home = litHome()) => join(home, "litclaude-ai", version);
const currentRoot = (home = litHome()) => join(home, "current");
const pluginPathForRoot = (installRoot) => join(installRoot, "plugins", "litclaude");
const claudePluginRoot = (home = claudeHome()) => join(home, "plugins", "cache", "litclaude-ai", "litclaude", version);
const installedPluginsPath = (home = claudeHome()) => join(home, "plugins", "installed_plugins.json");
const knownMarketplacesPath = (home = claudeHome()) => join(home, "plugins", "known_marketplaces.json");
const claudeSettingsPath = (home = claudeHome()) => join(home, "settings.json");
const pluginKey = "litclaude@litclaude-ai";
const marketplaceName = "litclaude-ai";
const intendedPluginPath = (home = claudeHome()) => claudePluginRoot(home);
const marketplaceRoot = (home = litHome()) => join(home, "marketplaces", marketplaceName);
const marketplacePluginPath = (home = litHome()) => join(marketplaceRoot(home), "plugins", "litclaude");
const sourcePluginPath = () => join(root, "plugins", "litclaude");
const litClaudeSettingsKey = "litclaude";
const knownExternalLspPlugins = {
  "typescript-lsp@claude-plugins-official": ["typescript-language-server"],
  "rust-analyzer-lsp@claude-plugins-official": ["rust-analyzer"],
  "pyright-lsp@claude-plugins-official": ["pyright-langserver", "pyright"],
  "gopls-lsp@claude-plugins-official": ["gopls"],
};
const spinnerFrames = ["⠋", "⠙", "⠹", "⠸", "⠼", "⠴", "⠦", "⠧", "⠇", "⠏"];
const hudAccentThemes = HUD_ACCENT_THEMES;
const OUTPUT_STYLE_OPTIONS = [
  { id: "off", label: "None / keep current" },
  { id: "asd-ste100", label: "ASD-STE100 (English)" },
  { id: "asd-ste100-ko", label: "ASD-STE100 (한국어)" },
  { id: "eli5", label: "ELI5 (English)" },
  { id: "eli5-ko", label: "ELI5 (한국어)" },
];
const OUTPUT_STYLE_DETAILS = {
  "asd-ste100": "short, active, controlled English",
  "asd-ste100-ko": "the same rules in Korean",
  "eli5": "small words, only what you need",
  "eli5-ko": "the same, in Korean",
};
// Claude Code knows a plugin's style as `<plugin>:<name>`; without the prefix it finds no style and says nothing.
const OUTPUT_STYLE_PREFIX = "litclaude:";
const OUTPUT_STYLE_NAMES = {
  "asd-ste100": `${OUTPUT_STYLE_PREFIX}LitClaude — ASD-STE100`,
  "asd-ste100-ko": `${OUTPUT_STYLE_PREFIX}LitClaude — ASD-STE100 (한국어)`,
  "eli5": `${OUTPUT_STYLE_PREFIX}LitClaude — ELI5`,
  "eli5-ko": `${OUTPUT_STYLE_PREFIX}LitClaude — ELI5 (한국어)`,
};
// Older installs recorded the bare name; the same style with its prefix is still LitClaude's.
const ownsOutputStyle = (current, writtenName) =>
  Boolean(writtenName) && (current === writtenName || current === `${OUTPUT_STYLE_PREFIX}${writtenName}`);
const permissionModes = new Set(["safe", "balanced", "yolo"]);
const permissionOwnershipDescription =
  "preserves pre-existing entries; removes only LitClaude-inserted entries on mode change or uninstall";

const parsePermissionMode = (value) => {
  if (!permissionModes.has(value)) fail("--permission-mode must be one of safe, balanced, yolo", 64);
  return value;
};

// A percent from 1 to 99 or `off`: the number, null for off, undefined for anything else.
const parseAutoHandoffChoice = (raw) => {
  const text = typeof raw === "string" ? raw.trim().toLowerCase() : "";
  if (text === "off") return null;
  return parsePercent(text) ?? undefined;
};

const parseInstallOptions = (rest, existingPermissionMode = "safe") => {
  const preservedMode = permissionModes.has(existingPermissionMode) ? existingPermissionMode : "safe";
  let permissionMode = parsePermissionMode(process.env.LITCLAUDE_PERMISSION_MODE || preservedMode);
  let permissionExplicit = Boolean(process.env.LITCLAUDE_PERMISSION_MODE);
  let assumeYes = false;
  let iconFont = false;
  let round = false;
  let agentFile = true;
  let autoHandoff;

  for (let index = 0; index < rest.length; index += 1) {
    const arg = rest[index];
    if (arg === "--permission-mode") {
      const value = rest[index + 1];
      if (!value) fail("--permission-mode requires a value", 64);
      permissionMode = parsePermissionMode(value);
      permissionExplicit = true;
      index += 1;
      continue;
    }
    if (arg === "--yolo") {
      permissionMode = "yolo";
      permissionExplicit = true;
      continue;
    }
    if (arg === "--permission-prompt" || arg === "--select-permissions") {
      permissionExplicit = true;
      continue;
    }
    if (arg === "--no-permission-prompt") {
      continue;
    }
    if (arg === "--yes") {
      assumeYes = true;
      continue;
    }
    if (arg === "--icon-font") {
      iconFont = true;
      continue;
    }
    // Older command lines still say --round (the font, added by the install itself now) and --glyphs auto
    // (the only choice left): both are taken and change nothing the install does not already do.
    if (arg === "--round") {
      round = true;
      continue;
    }
    if (arg === "--glyphs") {
      if (rest[index + 1] !== "auto") fail("--glyphs takes only auto: round ends follow the terminal and the icon font", 64);
      index += 1;
      continue;
    }
    if (arg === "--no-agent-file") {
      agentFile = false;
      continue;
    }
    if (arg === "--auto-handoff") {
      autoHandoff = parseAutoHandoffChoice(rest[index + 1]);
      if (autoHandoff === undefined) fail("--auto-handoff must be a whole number from 1 to 99, or off", 64);
      index += 1;
      continue;
    }
    fail(`Unknown install option: ${arg}`, 64);
  }

  return { permissionMode, permissionExplicit, assumeYes, iconFont, round, agentFile, autoHandoff };
};

// Claude Code ignores permissionMode in plugin agent frontmatter, so the planner stays
// read-only through its tools list. Settings written by earlier installs carry the old text.
const plannerSafeguard = "lit-planner stays read-only through its tools list (no Write, Edit, MultiEdit or Bash)";
const legacyPlannerSafeguard = "lit-planner remains permissionMode: plan";

const permissionProfile = (mode) => {
  switch (mode) {
    case "balanced":
      return {
        mode,
        description: `global Claude settings permissions.allow/deny: adds bounded routine allow rules and dangerous-shell denies; ${permissionOwnershipDescription}`,
        routineAutomation: true,
        dangerousShellDenyPreserved: true,
        plannerSafeguard,
      };
    case "yolo":
      return {
        mode,
        description: `global Claude settings permissions.allow/deny: adds broader edit/write and command allow rules plus dangerous-shell denies; ${permissionOwnershipDescription}`,
        routineAutomation: true,
        dangerousShellDenyPreserved: true,
        plannerSafeguard,
      };
    case "safe":
    default:
      return {
        mode: "safe",
        description: `global Claude settings permissions.allow/deny: adds no rules; ${permissionOwnershipDescription}`,
        routineAutomation: false,
        dangerousShellDenyPreserved: true,
        plannerSafeguard,
      };
  }
};

const printUsage = () => {
  process.stderr.write(usage());
};

const fail = (message, status = 1) => {
  process.stderr.write(`${message}\n`);
  process.exit(status);
};

// A piped stdout is asynchronous on macOS, so process.exit() straight after a large write drops
// the queued tail (a 400 KB report arrived as 64 KiB). Exit once both streams have flushed.
const exitAfterFlush = (status) => {
  process.exitCode = status;
  let pending = 2;
  const flushed = () => {
    pending -= 1;
    if (pending === 0) process.exit(status);
  };
  process.stdout.write("", flushed);
  process.stderr.write("", flushed);
};

const shouldAnimateInstall = () => {
  if (process.env.LITCLAUDE_SPINNER === "1") return true;
  if (process.env.LITCLAUDE_SPINNER === "0") return false;
  return Boolean(process.stdout.isTTY && !Object.hasOwn(process.env, "CI"));
};

const shouldColorInstall = () => supportsBlocks() && colorMode() !== "none";

const installStepTheme = (label) => {
  if (/registry|HUD/iu.test(label)) return { code: 215, tag: "registry" };
  if (/plugin/iu.test(label)) return { code: 141, tag: "plugin" };
  if (/marketplace/iu.test(label)) return { code: 111, tag: "market" };
  if (/cache/iu.test(label)) return { code: 179, tag: "cache" };
  return { code: 81, tag: "setup" };
};

const color256 = (code, text) => shouldColorInstall() ? `\x1b[38;5;${code}m${text}\x1b[0m` : text;
const bold = (text) => shouldColorInstall() ? `\x1b[1m${text}\x1b[0m` : text;

const formatInstallStep = (label) => {
  const theme = installStepTheme(label);
  return `${color256(theme.code, theme.tag)} ${bold(label)}`;
};

// Shared LitFamily banner frame (plans/references/installer-choice-contract.md):
// the Synthwave mark plus the existing install plan frame.
const FAMILY_RULE = `  ${"━".repeat(46)}`;
// The banner keeps its short tagline; package.json carries the longer npm search description.
const BANNER_TAGLINE = "Claude Code-native workflow distribution.";
const trueColorSupported = () => /truecolor|24bit/iu.test(process.env.COLORTERM ?? "");
const brandOrange = (text, color = shouldColorInstall()) => {
  if (!color) return text;
  return trueColorSupported() ? `\x1b[38;2;255;99;55m${text}\x1b[0m` : `\x1b[38;5;203m${text}\x1b[0m`;
};
const planYellow = (text, color = shouldColorInstall()) => {
  if (!color) return text;
  return trueColorSupported() ? `\x1b[38;2;250;204;21m${text}\x1b[0m` : `\x1b[38;5;220m${text}\x1b[0m`;
};
const INSTALL_STAGES = [
  ["01", "Plugin", "copy the packaged plugin payload"],
  ["02", "Market", "write the local marketplace"],
  ["03", "Registry", "enable plugin, HUD, permissions"],
  ["04", "Cache", "refresh the compatibility pointer"],
  ["05", "Verify", "confirm every installed surface"],
];
// Human-facing Synthwave mark: the size follows the terminal width; no colour gives the glyph-only scene.
// A pipe (agents, CI logs) gets the one plain line, so tool output never carries rows of art.
const terminalColumns = () => process.stdout.columns || Number.parseInt(process.env.COLUMNS ?? "", 10) || 80;
const renderLitClaudeWordmark = ({ color = shouldColorInstall(), cols = terminalColumns() } = {}) => {
  if (!supportsBlocks() || !process.stdout.isTTY) return synthwaveRows({ mode: "plain" }).concat(`litclaude v${version}`);
  const rows = synthwaveRows({ cols, mode: color ? colorMode() : "mono" });
  const versionLine = `litclaude v${version}`;
  const markWidth = SIZES.find((size) => size.name === pickSize(cols))?.minCols ?? versionLine.length;
  return rows.concat(`${" ".repeat(Math.max(0, Math.floor((markWidth - versionLine.length) / 2)))}${versionLine}`);
};

// TERM=dumb or a locale that names a non-UTF-8 charset gets ASCII stand-ins for the frame glyphs.
// An unset locale keeps the frame: Windows Terminal and minimal containers draw it fine.
const FRAME_ASCII = Object.freeze({ "━": "=", "─": "-", "│": "|", "╭": "+", "╰": "+", "·": "-", "—": "-", "✓": "ok", "✗": "x" });
const asciiTerminal = () => {
  const locale = process.env.LC_ALL || process.env.LC_CTYPE || process.env.LANG || "";
  return process.env.TERM === "dumb" || (locale !== "" && !/utf-?8/iu.test(locale));
};
const asciiFrame = (text) => asciiTerminal()
  ? text.replace(/[━─│╭╰·—✓✗]/gu, (glyph) => FRAME_ASCII[glyph]).replace(/[⠀-⣿]/gu, "-")
  : text;

const familyBanner = (options) => asciiFrame(familyBannerRows(options));

const personAtTerminal = () => Boolean(process.stdin.isTTY && process.stdout.isTTY && !Object.hasOwn(process.env, "CI"));

const familyBannerRows = ({ color = shouldColorInstall() } = {}) => [
  brandOrange(FAMILY_RULE, color),
  ...(personAtTerminal() ? [] : [AGENT_POINTER]),
  "",
  ...renderLitClaudeWordmark({ color }),
  `       ${BANNER_TAGLINE}`,
  "",
  brandOrange(FAMILY_RULE, color),
  "  ╭─ INSTALL PLAN",
  ...INSTALL_STAGES.map(([number, name, description]) => `  │ ${planYellow(number, color)} · ${name.padEnd(10)}${description}`),
  "  ╰─ Model selection: host-owned · unrelated Claude settings preserved",
  "",
].join("\n");

const printCommandBanner = (parsed) => {
  if (["install", "update", "workflow-stage", "rewind", "sessions", "why"].includes(parsed.command)) return;
  if (parsed.rest.some((arg) => arg === "--json" || arg.startsWith("--json="))) return;
  const color = shouldColorInstall();
  process.stdout.write(asciiFrame(`${renderLitClaudeWordmark({ color }).join("\n")}\n`));
};

// The cards an interactive install draws (bin/install-ui.mjs), or null: pipes, CI, --yes, TERM=dumb and
// the *_PROMPT hooks keep the plain prompts and lines. `installNotes` holds what the plain run prints as
// KEY: lines, for the summary card.
let installUi = null;
const installNotes = [];
const say = (line) => {
  if (installUi) installNotes.push(line);
  else process.stdout.write(`${line}\n`);
};

const createInstallProgress = () => {
  if (installUi) return createCardProgress();
  const animated = shouldAnimateInstall();
  let frameIndex = 0;
  // Explicit spinner mode keeps structured progress, but cannot enable terminal escapes.
  const live = animated && shouldColorInstall();

  const write = (chunk) => process.stdout.write(asciiFrame(chunk));

  const clearLiveLine = () => {
    if (live) write("\r\x1b[2K");
  };

  return {
    prepare({ claudeTarget, litTarget }) {
      if (!animated) {
        write(`\n${familyBanner({ color: false })}`);
        write(`INSTALL_STEP: Installing LitClaude ${version}\n`);
        return;
      }
      write(`\n${familyBanner()}\n`);
      write(
        `\n╭─ PREPARING INSTALL\n` +
        `│ Package       LitClaude ${version}\n` +
        `│ Action        Installing LitClaude ${version}\n` +
        `│ Claude state  ${claudeTarget}\n` +
        `│ Local state   ${litTarget}\n` +
        `│ Progress      5 persistent stages with a final verification\n` +
        `╰─ Existing unrelated Claude settings are preserved\n\n`,
      );
    },
    async run({ number, title, label, purpose, target }, work) {
      if (!animated) {
        write(`INSTALL_STEP: ${label}\n`);
        return work();
      }

      write(
        `${String(number).padStart(2, "0")} / 05  ${title}\n` +
        `     ${purpose}\n` +
        `     target  ${target}\n`,
      );

      const renderSpinner = () => {
        const frame = spinnerFrames[frameIndex % spinnerFrames.length];
        frameIndex += 1;
        const line = `  ${color256(81, frame)} ${formatInstallStep(label)}`;
        write(live ? `\r\x1b[2K${line}` : `${line}\n`);
      };
      renderSpinner();
      const timer = live ? setInterval(renderSpinner, 80) : undefined;

      try {
        const result = await work();
        if (timer) clearInterval(timer);
        clearLiveLine();
        write(`  ${color256(119, "✓")} ${bold(label)}\n\n`);
        return result;
      } catch (error) {
        if (timer) clearInterval(timer);
        clearLiveLine();
        write(
          `  ${color256(203, "✗")} ${bold(`${label} failed`)}\n\n` +
          `╭─ INSTALL STOPPED\n` +
          `│ Stage         ${String(number).padStart(2, "0")} / 05 · ${title}\n` +
          `│ Reason        ${error instanceof Error ? error.message : String(error)}\n` +
          `│ Next          Resolve the reason above, then rerun litclaude install\n` +
          `╰─ Exit without reporting success\n`,
        );
        throw error;
      }
    },
    receipt(rows) {
      if (!animated) return;
      write("\n╭─ INSTALL RECEIPT\n");
      for (const [key, value] of rows) {
        write(`│ ${key.padEnd(13)} ${value}\n`);
      }
      write("╰─ Installation complete\n\n");
    },
  };
};

const createCardProgress = () => {
  let card;
  return {
    prepare() {
      card = installUi.progress({
        tag: "LIT",
        title: `Installing LitClaude ${version}`,
        steps: INSTALL_STAGES.map(([, name, text]) => ({ name, text })),
      });
    },
    async run({ number, title, label }, work) {
      try {
        return await card.run(number - 1, work);
      } catch (error) {
        installUi.panel({
          tag: "LIT",
          title: "INSTALL STOPPED",
          tone: "bad",
          sections: [{ rows: [
            { mark: "fail", label: "Stage", value: `${String(number).padStart(2, "0")} / 05 · ${title} (${label} failed)` },
            { mark: "fail", label: "Reason", value: error instanceof Error ? error.message : String(error) },
            { mark: "note", label: "Next", value: "Resolve the reason above, then rerun litclaude install" },
            { mark: "note", value: "Exit without reporting success" },
          ] }],
        });
        throw error;
      }
    },
    receipt() {
      card.finish("Install steps", "5 of 5 checked");
    },
  };
};

// The same answer the status line gets (lib/mod/round.mjs).
const installerRoundCaps = async () => normalizeHudAppearance(process.env.LITCLAUDE_HUD_APPEARANCE) === "dark"
  && roundCapsHere({ settings: readClaudeSettings() });

const homeRelative = (path) => (path.startsWith(`${homedir()}${sep}`) ? `~${path.slice(homedir().length)}` : path);

// The opening of a card install: the mark, then where the files go.
const writeInstallOpening = () => {
  const where = `Installs into ${homeRelative(claudeHome())} and ${homeRelative(litHome())}. Other Claude settings stay as is.`;
  // A short window gets a smaller mark, so the first card and the mark are on screen together.
  const height = process.stdout.rows || 24;
  const cols = Math.min(terminalColumns(), height >= 48 ? Infinity : height >= 34 ? 75 : 43);
  const mark = renderLitClaudeWordmark({ cols });
  // The mark stands over the middle of the cards.
  const width = Math.max(...mark.map((row) => textWidth(row.replace(/\x1b\[[0-9;]*m/gu, ""))));
  const indent = " ".repeat(Math.max(0, 1 + Math.floor((installUi.cardWidth() - width) / 2)));
  process.stdout.write(asciiFrame(`\n${mark.map((row) => indent + row).join("\n")}\n`));
  process.stdout.write(`\n${wrap(where, installUi.cardWidth()).map((line) => ` ${installUi.paint(line, { dim: true })}\n`).join("")}`);
};

const currentExists = (home = claudeHome()) => existsSync(claudePluginRoot(home));

const readInstalledPlugins = (home = claudeHome()) => {
  const registryPath = installedPluginsPath(home);
  if (!existsSync(registryPath)) return { version: 2, plugins: {} };
  const parsed = JSON.parse(readFileSync(registryPath, "utf8"));
  return {
    ...parsed,
    version: parsed.version ?? 2,
    plugins: parsed.plugins ?? {},
  };
};

const writeInstalledPlugins = (registry, home = claudeHome()) => {
  const registryPath = installedPluginsPath(home);
  mkdirSync(dirname(registryPath), { recursive: true });
  writeFileSync(registryPath, `${JSON.stringify(registry, null, 2)}\n`);
};

const readClaudeSettings = (home = claudeHome()) => {
  const settingsPath = claudeSettingsPath(home);
  if (!existsSync(settingsPath)) return {};
  return JSON.parse(readFileSync(settingsPath, "utf8"));
};

const writeClaudeSettings = (settings, home = claudeHome()) => {
  const settingsPath = claudeSettingsPath(home);
  mkdirSync(dirname(settingsPath), { recursive: true });
  writeFileSync(settingsPath, `${JSON.stringify(settings, null, 2)}\n`);
};

const PREVIEW_TRACK = "#2a2340";
const hexSgr = (hex, kind = 38) => `\x1b[${kind};2;${[1, 3, 5].map((i) => Number.parseInt(hex.slice(i, i + 2), 16)).join(";")}m`;
// The status line's round gauge and colours, as bin/litclaude-hud.js draws them.
const previewGauge = (percent, width, [from, to], caps = true) => {
  const eighths = Math.max(percent > 0 ? 1 : 0, Math.round((percent * width * 8) / 100));
  const mix = (t) => `#${[1, 3, 5].map((i) => [from, to].map((hex) => Number.parseInt(hex.slice(i, i + 2), 16))).map(([a, b]) => Math.round(a + (b - a) * t).toString(16).padStart(2, "0")).join("")}`;
  const cellsDrawn = Array.from({ length: width }, (_, i) => `${hexSgr(mix(i / (width - 1)))}${" ▏▎▍▌▋▊▉█"[Math.max(0, Math.min(8, eighths - i * 8))]}`);
  const start = caps ? `${hexSgr(percent > 0 ? from : PREVIEW_TRACK)}\ue0b6${hexSgr(PREVIEW_TRACK, 48)}` : hexSgr(PREVIEW_TRACK, 48);
  return `${start}${cellsDrawn.join("")}\x1b[0m${caps ? `${hexSgr(eighths >= width * 8 ? to : PREVIEW_TRACK)}\ue0b4\x1b[0m` : ""}`;
};
// With `caps` false the same gradient cells, without the ends: a dark truecolor terminal that cannot draw them.
const roundAccentViews = (theme, caps = true) => {
  const tint = (text) => `\x1b[38;5;${theme.code}m${text}\x1b[0m`;
  const line = (hex) => ` ${hexSgr(hex)}│\x1b[0m `;
  const brand = litBrandPrefix(version, { depth: "truecolor", roundCaps: caps });
  const gauge = previewGauge(18, 3, ["#b48cff", xterm256Hex(theme.code)], caps);
  const context = `${tint("ctx")} ${gauge} ${tint("18%/1m")}`;
  const five = `${tint("5h")} ${previewGauge(4, 2, ["#2fd6a0", "#6bf0c8"], caps)}${caps ? "" : " "}${hexSgr("#2fd6a0")}4%\x1b[0m`;
  const full = `${brand} ${tint("|")} ${tint("O4.8")}${line("#ff2d95")}${context}${line("#ff66bb")}${five}`;
  return [`${full}  ${theme.mood.replace(" default", "'s own")}`, full, `${brand}${line("#ff2d95")}${context}${line("#ff66bb")}${five}`, `${brand}${line("#ff2d95")}${tint("ctx")} ${gauge} ${tint("18%")}`, context, gauge];
};

// The same preview at falling widths, for the colour card's rows.
const hudAccentViews = (theme) => {
  const { depth, ascii, round } = installUi;
  const plain = depth === "plain";
  if (round) return roundAccentViews(theme);
  // The status line's own rule: gradient cells on a dark truecolor terminal, with or without the ends.
  if (depth === "truecolor" && !ascii && normalizeHudAppearance(process.env.LITCLAUDE_HUD_APPEARANCE) === "dark" && glyphSettingHere({ settings: readClaudeSettings() }) !== "basic") return roundAccentViews(theme, false);
  const tint = (text) => plain ? text : depth === "16" ? `\x1b[${ansi16CodeForAccent(theme.name)}m${text}\x1b[0m` : `\x1b[38;5;${theme.code}m${text}\x1b[0m`;
  const brand = ascii ? `[LIT v${version}]` : litBrandPrefix(version, { noColor: plain, depth, appearance: normalizeHudAppearance(process.env.LITCLAUDE_HUD_APPEARANCE) });
  const bar = `${tint(ascii ? "#" : "▌")}${ascii ? "--" : "░░"}`;
  const line = ascii ? " | " : " │ ";
  const five = ascii ? "#-" : "▏░";
  const full = `${brand} | O4.8${line}ctx ${bar} 18%/1m${line}5h ${five} 4%`;
  return [`${full}  ${theme.mood.replace(" default", "'s own")}`, full, `${brand}${line}ctx ${bar} 18%/1m${line}5h ${five} 4%`, `${brand}${line}ctx ${bar} 18%`, `ctx ${bar} 18%/1m`, bar];
};

const hudAccentPreview = (theme) => {
  const color = shouldColorInstall();
  const depth = color ? hudColorDepth(process.env) : "plain";
  const appearance = normalizeHudAppearance(process.env.LITCLAUDE_HUD_APPEARANCE);
  const brand = litBrandPrefix(version, {
    noColor: !color,
    depth,
    appearance,
  });
  const accent = !color || depth === "plain"
    ? ""
    : depth === "16"
      ? `\x1b[${ansi16CodeForAccent(theme.name)}m`
      : `\x1b[38;5;${theme.code}m`;
  const mark = `${accent}▌${accent ? "\x1b[0m" : ""}`;
  const metrics = ` | O4.8 │ ctx ${mark}░░ 18%/1m │ 5h ▏░ 4%`;
  return `${brand}${metrics}`;
};

const shouldPromptHudAccent = () => {
  if (process.env.LITCLAUDE_HUD_ACCENT_PROMPT === "1") return true;
  if (process.env.LITCLAUDE_HUD_ACCENT_PROMPT === "0") return false;
  return Boolean(process.stdin.isTTY && process.stdout.isTTY && !Object.hasOwn(process.env, "CI"));
};

const chooseHudAccent = async (existingAccent = "cyan", { tag, stored = false } = {}) => {
  const preservedAccent = normalizeHudAccent(existingAccent);
  const envAccent = process.env.LITCLAUDE_HUD_ACCENT;
  if (envAccent && process.env.LITCLAUDE_HUD_ACCENT_PROMPT !== "1") {
    return normalizeHudAccent(envAccent);
  }
  if (!shouldPromptHudAccent()) return envAccent ? normalizeHudAccent(envAccent) : preservedAccent;

  if (installUi) {
    installUi.setAccent(preservedAccent);
    return installUi.choose({
      tag,
      title: questionTitle("accent"),
      note: `Sets the accent colour of the status line; press Enter to keep ${preservedAccent}.`,
      choices: hudAccentThemes.map((theme, index) => ({ id: theme.name, label: theme.name, key: String((index + 1) % 10), color: theme.name, views: hudAccentViews(theme) })),
      initial: preservedAccent,
      initialTag: stored ? "current" : "default",
      onHighlight: installUi.setAccent,
    });
  }

  process.stdout.write("Choose LitClaude HUD brand color:\n");
  for (const [index, theme] of hudAccentThemes.entries()) {
    process.stdout.write(`  ${index + 1}) ${theme.name.padEnd(8)} ${hudAccentPreview(theme)}  ${theme.mood}\n`);
  }

  const rl = createInterface({ input: process.stdin, output: process.stdout, terminal: shouldColorInstall() });
  try {
    const answer = await rl.question(`Color 1-10 or name [${preservedAccent}]: `);
    const trimmed = answer.trim().toLowerCase();
    const byIndex = hudAccentThemes[Number.parseInt(trimmed, 10) - 1]?.name;
    const selected = byIndex ?? (trimmed ? normalizeHudAccent(trimmed) : preservedAccent);
    if (trimmed && selected === "cyan" && trimmed !== "cyan" && byIndex === undefined) {
      process.stdout.write("HUD_COLOR_WARNING: unknown color; using cyan\n");
    }
    process.stdout.write(`HUD_COLOR_SELECTED: ${selected} ${hudAccentPreview(themeForAccent(selected))}\n`);
    return selected;
  } finally {
    rl.close();
  }
};

const normalizeOutputStyle = (value) => {
  if (!value) return "off";
  const v = String(value).trim().toLowerCase();
  const match = OUTPUT_STYLE_OPTIONS.find((opt) => opt.id === v);
  return match ? match.id : "off";
};

const shouldPromptOutputStyle = () => {
  if (process.env.LITCLAUDE_OUTPUT_STYLE_PROMPT === "1") return true;
  if (process.env.LITCLAUDE_OUTPUT_STYLE_PROMPT === "0") return false;
  return Boolean(process.stdin.isTTY && process.stdout.isTTY && !Object.hasOwn(process.env, "CI"));
};

const chooseOutputStyle = async (existingChoice = "off", { tag, stored = false } = {}) => {
  const preserved = normalizeOutputStyle(existingChoice);
  const envStyle = process.env.LITCLAUDE_OUTPUT_STYLE;
  if (envStyle && process.env.LITCLAUDE_OUTPUT_STYLE_PROMPT !== "1") {
    return normalizeOutputStyle(envStyle);
  }
  if (!shouldPromptOutputStyle()) return envStyle ? normalizeOutputStyle(envStyle) : preserved;

  if (installUi) {
    return installUi.choose({
      tag,
      title: questionTitle("style"),
      note: "Sets how Claude words its replies; None leaves the style you use now alone.",
      choices: OUTPUT_STYLE_OPTIONS.map(({ id, label }, index) => ({ id, label, key: String(index), detail: OUTPUT_STYLE_DETAILS[id] })),
      initial: preserved,
      initialTag: stored ? "current" : "default",
    });
  }

  process.stdout.write("Choose LitClaude output style:\n");
  for (const [index, option] of OUTPUT_STYLE_OPTIONS.entries()) {
    process.stdout.write(`  ${index}) ${option.label}\n`);
  }

  const preservedLabel = OUTPUT_STYLE_OPTIONS.find((opt) => opt.id === preserved)?.label ?? preserved;
  const rl = createInterface({ input: process.stdin, output: process.stdout, terminal: shouldColorInstall() });
  try {
    const answer = await rl.question(`Style 0-4 [${preservedLabel}]: `);
    const trimmed = answer.trim();
    const byIndex = OUTPUT_STYLE_OPTIONS[Number.parseInt(trimmed, 10)]?.id;
    const selected = byIndex !== undefined ? byIndex : (trimmed ? normalizeOutputStyle(trimmed) : preserved);
    const isExplicitOff = trimmed.toLowerCase() === "off" || trimmed.toLowerCase() === "none";
    if (trimmed && byIndex === undefined && selected === "off" && !isExplicitOff) {
      process.stdout.write("OUTPUT_STYLE_WARNING: unknown style; using 'off'\n");
    }
    process.stdout.write(`OUTPUT_STYLE_SELECTED: ${selected}\n`);
    return selected;
  } finally {
    rl.close();
  }
};

// The same opt-outs that stop the update check stop the font download that comes with an install or update,
// since it too is a download nobody asked for by name. `--icon-font`, `--round` and a local archive named by
// LITCLAUDE_ICON_FONT_SOURCE (no network) go ahead. The automatic update's own child never downloads.
const FONT_DOWNLOAD_OPT_OUTS = ["CI", "NO_UPDATE_NOTIFIER", "LITCLAUDE_NO_UPDATE_CHECK", "LITCLAUDE_NO_AUTO_UPDATE", "LITCLAUDE_AUTO_UPDATE_ACTIVE"];
const fontDownloadOptOut = () => (process.env.LITCLAUDE_ICON_FONT_SOURCE?.trim() ? undefined : FONT_DOWNLOAD_OPT_OUTS.find((name) => Object.hasOwn(process.env, name)));

const iconFontPaths = () => ({ platform: process.platform, env: process.env, home: homedir(), litHome: litHome() });

// Resolves to why the font is not there, for the ROUND_ENDS line; undefined when all went well. A failure of
// the font the install adds by itself (`automatic`) is left to that line; the one asked for by name also says so here.
const runIconFontInstall = async ({ automatic = false } = {}) => {
  const where = iconFontPaths();
  if (!planIconFontInstall(where).supported) {
    say(`ICON_FONT_SKIPPED: ${windowsIconFontInstructions()}`);
    return undefined;
  }
  try {
    const archive = await loadIconFontArchive({ env: process.env });
    const result = installIconFont({ ...where, archive });
    for (const path of result.installed) say(`ICON_FONT_INSTALLED: ${path}`);
    for (const path of result.present) say(`ICON_FONT_PRESENT: ${path}`);
    for (const { path, reason } of result.skipped) say(`ICON_FONT_LEFT_ALONE: ${path} (${reason})`);
    if (result.fontCache) say(`ICON_FONT_CACHE: ${result.fontCache}`);
    say(`ICON_FONT_HINT: ${terminalFontHint(process.env)}`);
    return undefined;
  } catch (error) {
    if (automatic) return error.message;
    if (installUi) say(`ICON_FONT_FAILED: ${error.message}`);
    else process.stderr.write(`ICON_FONT_FAILED: ${error.message}\n`);
    return error.message;
  }
};

// Whether any of the two places that draw round ends is on: the status line, the LIT card.
const roundSurface = (settings) => {
  if (ownsHudStatusLine(settings, settings[litClaudeSettingsKey] ?? {})) return "on";
  if (modOptionsOf(settings).band === "off") return "off";
  return settings.enabledPlugins?.[pluginKey] === false ? "disabled" : "on";
};

const roundEnds = async (fontProblem) => {
  const settings = readClaudeSettings();
  return roundEndsLine({
    env: process.env,
    platform: process.platform,
    surface: roundSurface(settings),
    saved: storedGlyphs(settings),
    fontHere: await nerdFontInstalled(),
    fontProblem,
    tty: Boolean(process.stdout.isTTY),
  });
};

const iconFontDoctorLine = () => {
  const status = iconFontStatus(iconFontPaths());
  if (!status.supported) return "ICON_FONT: not managed on this platform (optional; see litclaude-ai install --help)";
  if (status.present) return `ICON_FONT: present (${status.path}, ${status.managed ? "installed by LitClaude" : "not installed by LitClaude"})`;
  return "ICON_FONT: not installed (install and update add it by themselves; litclaude-ai install --icon-font adds it now)";
};

const hudCommandForPlugin = (pluginPath, accent = "cyan") =>
  `LITCLAUDE_HUD_ACCENT=${normalizeHudAccent(accent)} node "${join(pluginPath, "bin", "litclaude-hud.js")}"`;

const readKnownMarketplaces = (home = claudeHome()) => {
  const path = knownMarketplacesPath(home);
  if (!existsSync(path)) return {};
  return JSON.parse(readFileSync(path, "utf8"));
};

const writeKnownMarketplaces = (knownMarketplaces, home = claudeHome()) => {
  const path = knownMarketplacesPath(home);
  mkdirSync(dirname(path), { recursive: true });
  writeFileSync(path, `${JSON.stringify(knownMarketplaces, null, 2)}\n`);
};

const marketplaceSource = (marketplacePath) => ({
  source: "directory",
  path: marketplacePath,
});

const writeLocalMarketplace = (home = litHome()) => {
  const rootPath = marketplaceRoot(home);
  const targetPlugin = marketplacePluginPath(home);
  rmSync(rootPath, { recursive: true, force: true });
  mkdirSync(dirname(targetPlugin), { recursive: true });
  cpSync(sourcePluginPath(), targetPlugin, { recursive: true });
  const marketplaceManifestPath = join(rootPath, ".claude-plugin", "marketplace.json");
  mkdirSync(dirname(marketplaceManifestPath), { recursive: true });
  writeFileSync(
    marketplaceManifestPath,
    `${JSON.stringify(
      {
        $schema: "https://anthropic.com/claude-code/marketplace.schema.json",
        name: marketplaceName,
        description: "Local LitClaude npm-installed marketplace.",
        owner: {
          name: "LitClaude contributors",
        },
        plugins: [
          {
            name: "litclaude",
            displayName: "LitClaude",
            version,
            description: packageJson.description,
            author: {
              name: "LitClaude contributors",
            },
            source: "./plugins/litclaude",
            category: "development",
            homepage: "https://github.com/wjgoarxiv/litclaude",
          },
        ],
      },
      null,
      2,
    )}\n`,
  );
  writeOwnershipReceipt(rootPath, "marketplace", version);
  return rootPath;
};

const registerMarketplace = (marketplacePath, home = claudeHome()) => {
  const settings = readClaudeSettings(home);
  settings.enabledPlugins = settings.enabledPlugins ?? {};
  settings.enabledPlugins[pluginKey] = true;
  settings.extraKnownMarketplaces = settings.extraKnownMarketplaces ?? {};
  settings.extraKnownMarketplaces[marketplaceName] = {
    source: marketplaceSource(marketplacePath),
  };
  writeClaudeSettings(settings, home);

  const knownMarketplaces = readKnownMarketplaces(home);
  knownMarketplaces[marketplaceName] = {
    source: marketplaceSource(marketplacePath),
    installLocation: marketplacePath,
    lastUpdated: new Date().toISOString(),
  };
  writeKnownMarketplaces(knownMarketplaces, home);
};

// The LIT card's options live in settings.json `pluginConfigs`, which the terminal and the desktop
// app both read; the desktop app has no editor for them, so install writes each default the user
// has not set and records which ones it wrote. Uninstall removes only those still at that value.
const modOptionDefaults = () => Object.fromEntries(Object.keys(MOD_CHOICES).map((key) => [key, MOD_CHOICES[key][0]]));
const modOptionsOf = (settings) => ({ ...modOptionDefaults(), ...(settings.pluginConfigs?.[pluginKey]?.options ?? {}) });
const modOptionsLine = (settings) => {
  const options = modOptionsOf(settings);
  return Object.keys(MOD_CHOICES).map((key) => `${key} ${options[key]}`).join(" · ");
};

const writeModOptions = (settings, options) => {
  settings.pluginConfigs = settings.pluginConfigs ?? {};
  const entry = settings.pluginConfigs[pluginKey] ?? {};
  settings.pluginConfigs[pluginKey] = { ...entry, options: { ...(entry.options ?? {}), ...options } };
};

const installModOptions = (home = claudeHome()) => {
  const settings = readClaudeSettings(home);
  const present = settings.pluginConfigs?.[pluginKey]?.options ?? {};
  const existingLitClaude = settings[litClaudeSettingsKey] ?? {};
  const written = { ...(existingLitClaude.modOptionsWritten ?? {}) };
  const missing = Object.fromEntries(Object.entries(modOptionDefaults()).filter(([key]) => present[key] === undefined));
  if (Object.keys(missing).length === 0) return;
  writeModOptions(settings, missing);
  settings[litClaudeSettingsKey] = { ...existingLitClaude, modOptionsWritten: { ...written, ...missing } };
  writeClaudeSettings(settings, home);
};

const uninstallModOptions = (home = claudeHome()) => {
  if (!existsSync(claudeSettingsPath(home))) return;
  const settings = readClaudeSettings(home);
  const litClaude = settings[litClaudeSettingsKey];
  if (!litClaude?.modOptionsWritten) return;
  const entry = settings.pluginConfigs?.[pluginKey];
  if (entry?.options) {
    const options = { ...entry.options };
    for (const [key, value] of Object.entries(litClaude.modOptionsWritten)) if (options[key] === value) delete options[key];
    const rest = { ...entry };
    if (Object.keys(options).length > 0) rest.options = options;
    else delete rest.options;
    if (Object.keys(rest).length > 0) settings.pluginConfigs[pluginKey] = rest;
    else delete settings.pluginConfigs[pluginKey];
    if (Object.keys(settings.pluginConfigs).length === 0) delete settings.pluginConfigs;
  }
  const remainingLitClaude = { ...litClaude };
  delete remainingLitClaude.modOptionsWritten;
  if (Object.keys(remainingLitClaude).length > 0) settings[litClaudeSettingsKey] = remainingLitClaude;
  else delete settings[litClaudeSettingsKey];
  writeClaudeSettings(settings, home);
};

// The LitFamily block in the global CLAUDE.md (lib/agent-file). An install adds it on a Yes or --yes
// and refreshes one already there; a non-interactive install without --yes only says how to add it.
const agentFilePath = (home = claudeHome()) => join(home, "CLAUDE.md");
const writeAgentFile = (action, dryRun = false) => applyAgentFile({
  path: agentFilePath(),
  id: AGENT_FILE_ID,
  version,
  body: agentFileBody("global", { attribution: readAttributionMode({ litHome: litHome() }) }),
  action,
  dryRun,
});

// Rewrites the block in place when it is already there, so it follows the attribution choice.
const refreshAgentFile = () => {
  if (readAgentFileMode({ litHome: litHome() }) === "off" || agentFileState({ path: agentFilePath(), version }) === "absent") return null;
  return writeAgentFile("install");
};

// Runs `change(settings, record)` on Claude Code's settings and LitClaude's own entry in them, and saves a difference.
const changeSettings = (change, home = claudeHome()) => {
  const settings = readClaudeSettings(home);
  const before = JSON.stringify(settings);
  const record = { ...(settings[litClaudeSettingsKey] ?? {}) };
  const result = change(settings, record);
  if (Object.keys(record).length > 0) settings[litClaudeSettingsKey] = record;
  else delete settings[litClaudeSettingsKey];
  if (JSON.stringify(settings) !== before) writeClaudeSettings(settings, home);
  return result;
};

// Claude Code's own `attribution` setting: `off` hides it, `keep` puts back what LitClaude replaced.
const setAttribution = (mode, home) => changeSettings((settings, record) => (mode === "off" ? applyAttribution(settings, record) : (restoreAttribution(settings, record), "restored")), home);

// Claude Code's own `spinnerVerbs` setting, as the saved `spinner` choice says.
const spinnerLine = (state) => `SPINNER: ${state === "user" ? "your own spinnerVerbs in settings.json were left as they are" : `${state} (fire words while Claude works; change: litclaude-ai config spinner <on|off>)`}`;
const setSpinner = (home) => spinnerLine(changeSettings(readSpinnerMode(litHome()) === "off" ? removeSpinnerVerbs : applySpinnerVerbs, home));
const spinnerState = (home = claudeHome()) => {
  const settings = readClaudeSettings(home);
  return applySpinnerVerbs(settings, { ...(settings[litClaudeSettingsKey] ?? {}) }) === "user" ? "user" : readSpinnerMode(litHome());
};

const ATTRIBUTION_QUESTION = "Keep Claude Code's Co-Authored-By line in commits and pull requests? [Y/n] ";

const shouldPromptAttribution = () => {
  if (process.env.LITCLAUDE_ATTRIBUTION_PROMPT === "1") return true;
  if (process.env.LITCLAUDE_ATTRIBUTION_PROMPT === "0") return false;
  return Boolean(process.stdin.isTTY && process.stdout.isTTY && !Object.hasOwn(process.env, "CI"));
};

// An install changes attribution only when the user chose `off`, now or before; --yes and a
// non-interactive install leave Claude Code's default alone.
const installAttribution = async ({ assumeYes, tag }) => {
  let mode = storedAttributionMode(litHome());
  if (installUi && mode === undefined) {
    const keep = await installUi.confirm({
      tag,
      title: questionTitle("attribution"),
      note: "Yes keeps Claude Code's Co-Authored-By line in commits and pull requests; No hides it.",
      initial: true,
      foldYes: "keep",
      foldNo: "off",
    });
    mode = keep ? "keep" : "off";
    writeAttributionMode(litHome(), mode);
  } else if (mode === undefined && !assumeYes && shouldPromptAttribution()) {
    const rl = createInterface({ input: process.stdin, output: process.stdout, terminal: shouldColorInstall() });
    try {
      mode = /^\s*n/iu.test(await rl.question(ATTRIBUTION_QUESTION)) ? "off" : "keep";
    } finally {
      rl.close();
    }
    writeAttributionMode(litHome(), mode);
  }
  const result = readAttributionMode({ litHome: litHome() }) === "off" ? setAttribution("off") : null;
  const note = result === "user-changed" ? "; your own attribution setting in settings.json was left as it is" : "";
  say(`ATTRIBUTION: ${readAttributionMode({ litHome: litHome() })}${note} (change: litclaude-ai config attribution <keep|off>)`);
};
// The skill pack: the LitFamily extension plugins. At the end of an install or update in a terminal it is offered
// with one y/N (default No); a No is remembered in LitClaude's own home so the next update does not ask. The
// install's own --yes is not consent to it, and a run with no person at the terminal prints one line.
const EXTENSIONS_OFFER_FILE = "extensions-offer.json";
const PACK_LATER = "litclaude-ai extensions install --all";
// What the offer says it adds: only the plugins still missing, counted from the catalogue; the Blender clause only
// when the 3D family is among them.
const packAdds = (missing) => `It adds ${packSkillCount(missing)} skills (${packWords(missing)}) to Claude Code from github.com/wjgoarxiv/wjgoarxiv-skills.${missing.includes("3dscenes") ? " Rendering 3D needs Blender, which it does not install." : ""}`;
const packQuestion = (missing) => `Install the LitFamily skill pack now? ${packAdds(missing)} [y/N] `;

const shouldPromptExtensions = () => {
  if (process.env.LITCLAUDE_EXTENSIONS_PROMPT === "1") return true;
  if (process.env.LITCLAUDE_EXTENSIONS_PROMPT === "0") return false;
  return Boolean(process.stdin.isTTY && process.stdout.isTTY && !Object.hasOwn(process.env, "CI"));
};

const extensionsDeclined = () => {
  try {
    return JSON.parse(readFileSync(join(litHome(), EXTENSIONS_OFFER_FILE), "utf8")).answer === "no";
  } catch {
    return false;
  }
};

// The plugins the offer would install: not installed here and not blocked by a same-name skill of the user's
// own (the notice names those with their move line; the offer never moves or deletes one). Null: nothing to offer.
const extensionPackOffer = (home = claudeHome()) => {
  let state;
  try {
    state = readExtensionsState({ claudeHome: home, cwd: process.cwd(), home: process.env.HOME || homedir() });
  } catch {
    return null;
  }
  const blocked = new Set(state.sameName.map((row) => row.plugin));
  const missing = EXTENSION_FAMILIES.filter((family) => !state.installed[family] && !blocked.has(family));
  return missing.length === 0 ? null : { missing, declined: extensionsDeclined() };
};

const offerExtensionPack = async ({ offer, assumeYes, tag }) => {
  if (!offer) return;
  if (offer.declined) {
    say(`EXTENSIONS: not installed (you said no before; add them any time: ${PACK_LATER})`);
    return;
  }
  if (assumeYes || !shouldPromptExtensions()) {
    say(`EXTENSIONS: not installed; add the skill pack with: ${PACK_LATER}`);
    return;
  }
  const yes = installUi
    ? await installUi.confirm({
      tag,
      title: questionTitle("extensions"),
      note: `${packAdds(offer.missing)} No, or Enter, skips it.`,
      initial: false,
      foldYes: "install",
      foldNo: "later",
    })
    : await askYesNo(packQuestion(offer.missing));
  if (!yes) {
    try {
      mkdirSync(litHome(), { recursive: true });
      writeFileSync(join(litHome(), EXTENSIONS_OFFER_FILE), `${JSON.stringify({ answer: "no", version })}\n`);
    } catch {
      // Not remembered: the next update asks again, which is the safe side.
    }
    say(`EXTENSIONS: skipped; add them later: ${PACK_LATER}`);
    return;
  }
  const args = ["install", ...offer.missing, "--yes"];
  let status;
  if (installUi) {
    // The cards own the screen: a progress card while it runs, then only the host's error lines in the summary.
    const errors = [];
    const sink = { write: (text) => errors.push(...String(text).split("\n").map((line) => line.trim()).filter(Boolean)) };
    const card = installUi.progress({ tag: "LIT", title: "Skill pack", steps: [{ name: "Pack", text: "add the shelf, then install each plugin" }] });
    status = await card.run(0, () => runExtensionsCli(args, { ...extensionsContext(), stdout: { write: () => true }, stderr: sink }));
    card.finish("Skill pack", status === 0 ? "installed" : "not installed; the summary says why", status === 0);
    for (const line of errors) say(`EXTENSIONS_LOG: ${line}`);
  } else {
    status = await runExtensionsCli(args, extensionsContext());
  }
  say(status === 0
    ? `EXTENSIONS: installed ${offer.missing.join(", ")}; they load after /reload-plugins or in a new session`
    : `EXTENSIONS_FAILED: the skill pack was not installed, or only in part; the error is above. Try again: ${PACK_LATER}`);
};

// The LIT card for the Tern terminal, asked once like the skill pack (bin/tern-card.mjs).
const finishTernCard = async (step, tag) => {
  const yes = step.ask && (installUi
    ? await installUi.confirm({ tag, title: "LIT card in Tern", note: `${TERN_ADDS} No, or Enter, skips it.`, initial: false, foldYes: "add", foldNo: "later" })
    : await askYesNo(`Add the LIT card to Tern now? ${TERN_ADDS} [y/N] `));
  const line = step.finish(yes);
  if (line) say(line);
};

// The automatic handoff dial. The value is kept for every project in LitClaude's own config.json; the card or the plain
// question starts at the value in force, so an Enter changes nothing. A run with no person, --yes and --dry-run never ask.
const AUTO_HANDOFF_NOTE = "When the chat fills up, LIT writes a handoff note so nothing is lost. At how much context?";
const AUTO_HANDOFF_SUGGEST = 40;
const autoHandoffQuestion = (current) => `Auto handoff: at what context percent should LIT write a handoff note? A number from 1 to 99, or off [${current ?? "off"}]: `;

const shouldPromptAutoHandoff = () => {
  if (process.env.LITCLAUDE_AUTO_HANDOFF_PROMPT === "1") return true;
  if (process.env.LITCLAUDE_AUTO_HANDOFF_PROMPT === "0") return false;
  return Boolean(process.stdin.isTTY && process.stdout.isTTY && !Object.hasOwn(process.env, "CI"));
};

const savedAutoHandoff = () => {
  const saved = readUserHandoffDefault(process.env);
  return saved.state === "on" ? saved.percent : null;
};

const autoHandoffText = (value) => (value === null ? "off" : `${value}%`);

// Claude Code's own compaction percent, when this environment sets one.
const hostCompactPercent = () => (process.env.CLAUDE_AUTOCOMPACT_PCT_OVERRIDE === undefined ? null : parsePercent(process.env.CLAUDE_AUTOCOMPACT_PCT_OVERRIDE, { max: 100 }));

const chooseAutoHandoff = async ({ tag }) => {
  const current = savedAutoHandoff();
  if (installUi) {
    return installUi.dial({
      tag,
      title: questionTitle("autoHandoff"),
      note: AUTO_HANDOFF_NOTE,
      initial: current,
      suggest: AUTO_HANDOFF_SUGGEST,
      extra: (value) => (value === null ? [] : [`LIT writes the note and asks you to run /compact. A project can let LIT compact too: lit-handoff auto on ${value} compact.`]),
      warn: (value) => {
        const host = hostCompactPercent();
        return value !== null && host !== null && value >= host ? `Claude Code compacts at ${host}% here (CLAUDE_AUTOCOMPACT_PCT_OVERRIDE). Pick a lower number, or it compacts before the note is written.` : null;
      },
    });
  }
  const rl = createInterface({ input: process.stdin, output: process.stdout, terminal: shouldColorInstall() });
  try {
    const answer = (await rl.question(autoHandoffQuestion(current))).trim().replace(/%$/u, "");
    if (answer === "") return current;
    const chosen = parseAutoHandoffChoice(answer);
    if (chosen === undefined) {
      process.stdout.write(`AUTO_HANDOFF_WARNING: ${answer} is not a number from 1 to 99 or off; keeping ${autoHandoffText(current)}\n`);
      return current;
    }
    return chosen;
  } finally {
    rl.close();
  }
};

// Saves what the card, the question or --auto-handoff chose (a percent, null for off, undefined for nothing chosen).
// An untouched off, with nothing saved before, writes nothing: it is what already happens.
const saveAutoHandoff = (value) => {
  const saved = readUserHandoffDefault(process.env);
  const line = (shown) => `AUTO_HANDOFF: ${autoHandoffText(shown)} for every project (change: litclaude-ai config autoHandoff <percent|off>)`;
  if (value === undefined) {
    if (saved.state === "on" || saved.state === "off") say(line(saved.state === "on" ? saved.percent : null));
    return;
  }
  const unchanged = value === null ? saved.state === "off" || saved.state === "none" : saved.state === "on" && saved.percent === value;
  if (!unchanged) {
    try {
      writeUserHandoffDefault(litHome(), value === null ? "off" : value);
    } catch (error) {
      say(`AUTO_HANDOFF_FAILED: ${error.message}; the setting was not saved`);
      return;
    }
  }
  say(line(value));
};

const AGENT_FILE_QUESTION = "Add the short LitFamily block to your global CLAUDE.md? Your own text stays as it is. [Y/n] ";

const shouldPromptAgentFile = () => {
  if (process.env.LITCLAUDE_AGENT_FILE_PROMPT === "1") return true;
  if (process.env.LITCLAUDE_AGENT_FILE_PROMPT === "0") return false;
  return Boolean(process.stdin.isTTY && process.stdout.isTTY && !Object.hasOwn(process.env, "CI"));
};

const installAgentFile = async ({ assumeYes, agentFile, tag }) => {
  const path = agentFilePath();
  if (!agentFile || readAgentFileMode({ litHome: litHome() }) === "off") {
    say(`AGENT_FILE: off (${path} left as it is; turn on: litclaude-ai config agentFile on)`);
    return;
  }
  const state = agentFileState({ path, version });
  // A linked, non-file or non-UTF-8 CLAUDE.md is never written, so asking about it would only mislead.
  if (["symlink", "not-file", "not-utf8"].includes(state)) {
    say(`AGENT_FILE: ${state} ${path}; left as it is`);
    return;
  }
  if (state === "absent" && !assumeYes) {
    if (!shouldPromptAgentFile()) {
      say(`AGENT_FILE: skipped (add the LitFamily block to ${path}: litclaude-ai config agentFile on)`);
      return;
    }
    let yes;
    if (installUi) {
      yes = await installUi.confirm({
        tag,
        title: questionTitle("agentFile"),
        note: `Adds a short LitFamily block to ${homeRelative(path)}; your own text there stays as it is, and No leaves the file alone.`,
        initial: true,
        foldYes: "add",
        foldNo: "off",
      });
    } else {
      const rl = createInterface({ input: process.stdin, output: process.stdout, terminal: shouldColorInstall() });
      try {
        yes = !/^\s*n/iu.test(await rl.question(AGENT_FILE_QUESTION));
      } finally {
        rl.close();
      }
    }
    if (!yes) {
      writeAgentFileMode(litHome(), "off");
      say("AGENT_FILE: off (turn on later: litclaude-ai config agentFile on)");
      return;
    }
  }
  say(`${agentFileLine(writeAgentFile("install"))}`);
};

// `config` prints the options; `config <option> <value>` sets one. A value the user sets is theirs,
// so it leaves the install record and uninstall keeps it.
const configModOptions = (rest, home = claudeHome()) => {
  if (rest.length === 0) {
    const options = modOptionsOf(readClaudeSettings(home));
    for (const key of Object.keys(MOD_CHOICES)) process.stdout.write(`${key.padEnd(7)} ${options[key].padEnd(7)} (${MOD_CHOICES[key].join(", ")})\n`);
    process.stdout.write(`${"mark".padEnd(7)} ${readMarkMode({ litHome: litHome() }).padEnd(7)} (${MARK_MODES.join(", ")})\n`);
    process.stdout.write(`agentFile ${readAgentFileMode({ litHome: litHome() }).padEnd(5)} (${AGENT_FILE_MODES.join(", ")})\n`);
    process.stdout.write(`attribution ${readAttributionMode({ litHome: litHome() }).padEnd(4)} (${ATTRIBUTION_MODES.join(", ")})\n`);
    process.stdout.write(`${"spinner".padEnd(7)} ${readSpinnerMode(litHome()).padEnd(7)} (${SPINNER_MODES.join(", ")})\n`);
    process.stdout.write(`receiptGate ${readReceiptGateMode({ litHome: litHome() }).padEnd(7)} (${RECEIPT_GATE_MODES.join(", ")})\n`);
    process.stdout.write(`verifyNudge ${readVerifyNudgeMode({ litHome: litHome() }).padEnd(7)} (${VERIFY_NUDGE_MODES.join(", ")})\n`);
    process.stdout.write(`autonomy ${readAutonomyMode({ litHome: litHome() }).padEnd(10)} (${AUTONOMY_MODES.join(", ")})\n`);
    const savedHandoff = readUserHandoffDefault(process.env);
    process.stdout.write(`autoHandoff ${(savedHandoff.state === "on" ? String(savedHandoff.percent) : savedHandoff.state === "off" ? "off" : "unset").padEnd(5)} (1-99, off)\n`);
    process.stdout.write("Change one with: litclaude-ai config <option> <value>. New Claude Code sessions, terminal or desktop app, pick it up.\n");
    return;
  }
  const [key, raw] = rest;
  // `mark` is an engine setting kept in LitClaude's own config.json, not a card option in Claude's settings.
  if (key === "mark") {
    const value = String(raw ?? "").trim().toLowerCase();
    if (!MARK_MODES.includes(value) || rest.length > 2) fail(`mark takes one of: ${MARK_MODES.join(", ")}`, 64);
    try {
      writeMarkMode(litHome(), value);
    } catch (error) {
      fail(error.message);
    }
    process.stdout.write(`MARK: ${value}\n`);
    return;
  }
  // `agentFile` is kept in config.json too, and acts at once: off removes the block, on writes it.
  if (key === "agentFile") {
    const value = String(raw ?? "").trim().toLowerCase();
    if (!AGENT_FILE_MODES.includes(value) || rest.length > 2) fail(`agentFile takes one of: ${AGENT_FILE_MODES.join(", ")}`, 64);
    try {
      writeAgentFileMode(litHome(), value);
    } catch (error) {
      fail(error.message);
    }
    process.stdout.write(`AGENT_FILE: ${value}\n${agentFileLine(writeAgentFile(value === "off" ? "uninstall" : "install"))}\n`);
    return;
  }
  // `receiptGate` is read by the Stop hook from config.json: off, shadow (warn) or enforce (block).
  if (key === "receiptGate") {
    const value = String(raw ?? "").trim().toLowerCase();
    if (!RECEIPT_GATE_MODES.includes(value) || rest.length > 2) fail(`receiptGate takes one of: ${RECEIPT_GATE_MODES.join(", ")}`, 64);
    try {
      writeReceiptGateMode(litHome(), value);
    } catch (error) {
      fail(error.message);
    }
    process.stdout.write(`RECEIPT_GATE: ${value}\n`);
    return;
  }
  // `verifyNudge` is read by the Stop hook from config.json: on blocks once after an edit with no check since.
  if (key === "verifyNudge") {
    const value = String(raw ?? "").trim().toLowerCase();
    if (!VERIFY_NUDGE_MODES.includes(value) || rest.length > 2) fail(`verifyNudge takes one of: ${VERIFY_NUDGE_MODES.join(", ")}`, 64);
    try {
      writeVerifyNudgeMode(litHome(), value);
    } catch (error) {
      fail(error.message);
    }
    process.stdout.write(`VERIFY_NUDGE: ${value}\n`);
    return;
  }
  // `autonomy` is read when a start-work run starts: zero-touch (snapshot, denylist, answer-free end) or ask (parking).
  if (key === "autonomy") {
    const value = String(raw ?? "").trim().toLowerCase();
    if (!AUTONOMY_MODES.includes(value) || rest.length > 2) fail(`autonomy takes one of: ${AUTONOMY_MODES.join(", ")}`, 64);
    try {
      writeAutonomyMode(litHome(), value);
    } catch (error) {
      fail(error.message);
    }
    process.stdout.write(`AUTONOMY: ${value}\n`);
    return;
  }
  // `autoHandoff` is the install default for every project; a choice typed in a project still wins there.
  if (key === "autoHandoff") {
    const value = parseAutoHandoffChoice(raw);
    if (value === undefined || rest.length > 2) fail("autoHandoff takes a whole number from 1 to 99, or off", 64);
    try {
      writeUserHandoffDefault(litHome(), value === null ? "off" : value);
    } catch (error) {
      fail(error.message);
    }
    process.stdout.write(`AUTO_HANDOFF: ${autoHandoffText(value)} for every project\n`);
    return;
  }
  // `attribution` sets Claude Code's own setting and the block line together.
  if (key === "attribution") {
    const value = String(raw ?? "").trim().toLowerCase();
    if (!ATTRIBUTION_MODES.includes(value) || rest.length > 2) fail(`attribution takes one of: ${ATTRIBUTION_MODES.join(", ")}`, 64);
    try {
      writeAttributionMode(litHome(), value);
    } catch (error) {
      fail(error.message);
    }
    setAttribution(value, home);
    const block = refreshAgentFile();
    process.stdout.write(`ATTRIBUTION: ${value}\n${block ? `${agentFileLine(block)}\n` : ""}`);
    return;
  }
  // `spinner` writes or removes Claude Code's own `spinnerVerbs` setting.
  if (key === "spinner") {
    const value = String(raw ?? "").trim().toLowerCase();
    if (!SPINNER_MODES.includes(value) || rest.length > 2) fail(`spinner takes one of: ${SPINNER_MODES.join(", ")}`, 64);
    try {
      writeSpinnerMode(litHome(), value);
    } catch (error) {
      fail(error.message);
    }
    process.stdout.write(`${setSpinner(home)}\n`);
    return;
  }
  if (!Object.hasOwn(MOD_CHOICES, key)) fail(`Unknown option: ${key}. Options: ${[...Object.keys(MOD_CHOICES), "mark", "agentFile", "attribution", "spinner", "receiptGate", "verifyNudge", "autonomy", "autoHandoff"].join(", ")}`, 64);
  const value = String(raw ?? "").trim().toLowerCase();
  if (!MOD_CHOICES[key].includes(value) || rest.length > 2) fail(`${key} takes one of: ${MOD_CHOICES[key].join(", ")}`, 64);
  process.stdout.write(`MOD_OPTIONS: ${modOptionsLine(setModOption(key, value, home))}\n`);
};

const setModOption = (key, value, home) => {
  const settings = readClaudeSettings(home);
  writeModOptions(settings, { [key]: value });
  const litClaude = settings[litClaudeSettingsKey];
  if (litClaude?.modOptionsWritten && Object.hasOwn(litClaude.modOptionsWritten, key)) {
    const written = { ...litClaude.modOptionsWritten };
    delete written[key];
    settings[litClaudeSettingsKey] = { ...litClaude, modOptionsWritten: written };
  }
  writeClaudeSettings(settings, home);
  return settings;
};

// `invite @<id>` records who invited this machine (lib/invite.mjs) and unlocks the card's club look;
// bare `invite` prints the line to share. Nothing is sent anywhere. An invalid id exits 2.
const runInvite = (rest) => {
  const json = rest.includes("--json");
  const args = rest.filter((arg) => arg !== "--json");
  if (args.length > 1) fail("invite takes one GitHub id: litclaude-ai invite @<github-id>", 2);
  if (args.length === 0) {
    process.stdout.write(json ? `${JSON.stringify({ status: "share", line: shareLine(), discussions: DISCUSSIONS_URL })}\n` : `${shareLine()}\n`);
    return;
  }
  const result = recordInvite(args[0]);
  if (json) process.stdout.write(`${JSON.stringify(result)}\n`);
  if (result.status === "invalid") fail(json ? "" : inviteMessage(result), 2);
  if (result.status === "failed") fail(json ? "" : inviteMessage(result), 1);
  if (!json) process.stdout.write(`${inviteMessage(result)}\n`);
};

// `prune [--json] [--root <dir>]` prints the `lit prune` report (lib/prune.mjs); it reads and writes nothing.
const runPrune = (rest) => {
  const json = rest.includes("--json");
  const args = rest.filter((arg) => arg !== "--json");
  const rootAt = args.indexOf("--root");
  const cwd = rootAt === -1 ? process.cwd() : args[rootAt + 1];
  if ((rootAt !== -1 && !cwd) || args.length !== (rootAt === -1 ? 0 : 2)) fail("usage: litclaude-ai prune [--json] [--root <dir>]", 2);
  const report = pruneReport({ cwd });
  process.stdout.write(json ? `${JSON.stringify(report, null, 2)}\n` : `${formatPruneReport(report)}\n`);
};

const ownsHudStatusLine = (settings, ownership) =>
  settings.statusLine?.type === "command" && settings.statusLine.command === ownership.statusLineCommand &&
  Object.keys(settings.statusLine).every((key) => key === "type" || key === "command");

const installHudStatusLine = (pluginPath, home = claudeHome(), accent = "cyan") => {
  const settings = readClaudeSettings(home);
  const hudAccent = normalizeHudAccent(accent);
  const command = hudCommandForPlugin(pluginPath, hudAccent);
  const existingLitClaude = settings[litClaudeSettingsKey] ?? {};
  const now = new Date().toISOString();
  if (existingLitClaude.statusLineManaged === true && !ownsHudStatusLine(settings, existingLitClaude)) {
    say("HUD_WARNING: statusLine changed by user; leaving it untouched");
    return;
  }
  const previousStatusLine =
    existingLitClaude.statusLineManaged === true
      ? existingLitClaude.previousStatusLine
      : settings.statusLine;

  settings.statusLine = {
    type: "command",
    command,
  };
  settings[litClaudeSettingsKey] = {
    ...existingLitClaude,
    statusLineManaged: true,
    statusLineCommand: command,
    statusLineVersion: version,
    hudAccent,
    statusLineInstalledAt: existingLitClaude.statusLineInstalledAt ?? now,
    statusLineUpdatedAt: now,
    previousStatusLine: previousStatusLine ?? null,
  };
  writeClaudeSettings(settings, home);
};

const installOutputStyle = (choice, home = claudeHome()) => {
  if (choice === "off") return;
  const writtenName = OUTPUT_STYLE_NAMES[choice] ?? null;
  if (!writtenName) return;

  const settings = readClaudeSettings(home);
  const existingLitClaude = settings[litClaudeSettingsKey] ?? {};
  const previousWrittenName = existingLitClaude.outputStyleWrittenName ?? null;

  const currentOutputStyle = settings.outputStyle;
  if (currentOutputStyle === undefined || ownsOutputStyle(currentOutputStyle, previousWrittenName)) {
    settings.outputStyle = writtenName;
  } else {
    say(`Note: outputStyle was changed outside LitClaude (currently "${currentOutputStyle}"). Switch it via /config if you want LitClaude's style.`);
  }

  settings[litClaudeSettingsKey] = {
    ...existingLitClaude,
    outputStyleChoice: choice,
    outputStyleWrittenName: writtenName,
  };
  writeClaudeSettings(settings, home);
};

const uninstallHudStatusLine = (home = claudeHome()) => {
  const settingsPath = claudeSettingsPath(home);
  if (!existsSync(settingsPath)) return;

  const settings = readClaudeSettings(home);
  const litClaude = settings[litClaudeSettingsKey];
  if (!litClaude) return;

  if (litClaude.statusLineManaged === true) {
    if (ownsHudStatusLine(settings, litClaude)) {
      if (litClaude.previousStatusLine) {
        settings.statusLine = litClaude.previousStatusLine;
      } else {
        delete settings.statusLine;
      }
    } else if (settings.statusLine?.command) {
      process.stdout.write("HUD_WARNING: statusLine changed by user; leaving it untouched\n");
    }
  }

  const remainingLitClaude = { ...litClaude };
  for (const key of [
    "statusLineManaged",
    "statusLineCommand",
    "statusLineVersion",
    "hudAccent",
    "statusLineInstalledAt",
    "statusLineUpdatedAt",
    "previousStatusLine",
  ]) {
    delete remainingLitClaude[key];
  }

  if (Object.keys(remainingLitClaude).length > 0) {
    settings[litClaudeSettingsKey] = remainingLitClaude;
  } else {
    delete settings[litClaudeSettingsKey];
  }
  writeClaudeSettings(settings, home);
};

const uninstallOutputStyle = (home = claudeHome()) => {
  const settingsPath = claudeSettingsPath(home);
  if (!existsSync(settingsPath)) return;
  const settings = readClaudeSettings(home);
  const litClaude = settings[litClaudeSettingsKey];
  if (!litClaude) return;

  const writtenName = litClaude.outputStyleWrittenName ?? null;
  if (ownsOutputStyle(settings.outputStyle, writtenName)) {
    delete settings.outputStyle;
  } else if (writtenName && settings.outputStyle !== undefined) {
    process.stdout.write("OUTPUT_STYLE_WARNING: outputStyle changed by user; leaving it untouched\n");
  }

  const remainingLitClaude = { ...litClaude };
  for (const key of ["outputStyleChoice", "outputStyleWrittenName"]) {
    delete remainingLitClaude[key];
  }
  if (Object.keys(remainingLitClaude).length > 0) settings[litClaudeSettingsKey] = remainingLitClaude;
  else delete settings[litClaudeSettingsKey];
  writeClaudeSettings(settings, home);
};

const uninstallPermissionRules = (home = claudeHome()) => {
  const settingsPath = claudeSettingsPath(home);
  if (!existsSync(settingsPath)) return;
  const settings = readClaudeSettings(home);
  const litClaude = settings[litClaudeSettingsKey];
  if (!litClaude) return;

  const written = litClaude.permissionRulesWritten ?? { allow: [], deny: [] };
  if (settings.permissions && typeof settings.permissions === "object") {
    const permissions = { ...settings.permissions };
    for (const key of ["allow", "deny"]) {
      if (!Array.isArray(permissions[key])) continue;
      const remaining = permissions[key].filter((rule) => !(written[key] ?? []).includes(rule));
      if (remaining.length > 0) permissions[key] = remaining;
      else delete permissions[key];
    }
    if (Object.keys(permissions).length > 0) settings.permissions = permissions;
    else delete settings.permissions;
  }

  const remainingLitClaude = { ...litClaude };
  for (const key of ["permissionPreference", "permissionMode", "permissionUpdatedAt", "permissionRulesWritten"]) {
    delete remainingLitClaude[key];
  }
  if (Object.keys(remainingLitClaude).length > 0) settings[litClaudeSettingsKey] = remainingLitClaude;
  else delete settings[litClaudeSettingsKey];
  writeClaudeSettings(settings, home);
};

const unregisterMarketplace = (home = claudeHome()) => {
  const settingsPath = claudeSettingsPath(home);
  if (existsSync(settingsPath)) {
    const settings = readClaudeSettings(home);
    if (settings.enabledPlugins) delete settings.enabledPlugins[pluginKey];
    if (settings.extraKnownMarketplaces) delete settings.extraKnownMarketplaces[marketplaceName];
    writeClaudeSettings(settings, home);
  }

  const knownPath = knownMarketplacesPath(home);
  if (existsSync(knownPath)) {
    const knownMarketplaces = readKnownMarketplaces(home);
    delete knownMarketplaces[marketplaceName];
    writeKnownMarketplaces(knownMarketplaces, home);
  }
};

// Shell patterns that stay denied in every mode. `permissionProfile` already claims
// dangerousShellDenyPreserved for all three, so yolo keeps them too.
const dangerousShellDeny = [
  "Bash(rm -rf:*)",
  "Bash(rm -fr:*)",
  "Bash(sudo:*)",
  "Bash(chmod -R:*)",
  "Bash(chown -R:*)",
  "Bash(dd:*)",
  "Bash(mkfs:*)",
];

// The rules each mode actually writes into Claude Code's own permission surface. Until now the three modes
// were recorded but never enforced anywhere, so they had one behaviour between them.
const permissionRulesFor = (mode) => {
  switch (mode) {
    case "balanced":
      return {
        allow: ["Read", "Grep", "Glob", "Bash(git status:*)", "Bash(git diff:*)", "Bash(git log:*)", "Bash(npm test:*)", "Bash(node --test:*)"],
        deny: dangerousShellDeny,
      };
    case "yolo":
      return {
        allow: ["Read", "Grep", "Glob", "Edit", "Write", "Bash(git:*)", "Bash(npm:*)", "Bash(node:*)"],
        deny: dangerousShellDeny,
      };
    default:
      return { allow: [], deny: [] };
  }
};

const permissionIntegrityFailures = (settings) => {
  const failures = [];
  const litClaude = settings?.[litClaudeSettingsKey];
  if (!litClaude || typeof litClaude !== "object" || Array.isArray(litClaude)) {
    return ["litclaude permission metadata is missing or malformed"];
  }
  const mode = litClaude.permissionMode;
  if (!permissionModes.has(mode)) failures.push("permissionMode must be safe, balanced, or yolo");
  const expectedProfile = permissionModes.has(mode) ? permissionProfile(mode) : null;
  const actualProfile = litClaude.permissionPreference;
  const profileMatches = expectedProfile !== null
    && actualProfile
    && typeof actualProfile === "object"
    && !Array.isArray(actualProfile)
    && Object.keys(actualProfile).length === Object.keys(expectedProfile).length
    && Object.entries(expectedProfile).every(([key, value]) => actualProfile[key] === value
      || (key === "plannerSafeguard" && actualProfile[key] === legacyPlannerSafeguard));
  if (
    !profileMatches
  ) failures.push("permissionPreference does not match permissionMode");
  if (
    typeof litClaude.permissionUpdatedAt !== "string"
    || !/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/u.test(litClaude.permissionUpdatedAt)
  ) failures.push("permissionUpdatedAt must be a canonical UTC timestamp");

  const written = litClaude.permissionRulesWritten;
  const desired = permissionModes.has(mode) ? permissionRulesFor(mode) : { allow: [], deny: [] };
  const permissions = settings.permissions;
  if (permissions !== undefined && (permissions === null || typeof permissions !== "object" || Array.isArray(permissions))) {
    failures.push("permissions must be an object");
  }
  for (const key of ["allow", "deny"]) {
    const owned = written?.[key];
    const active = permissions?.[key] ?? [];
    if (!Array.isArray(owned) || owned.some((rule) => typeof rule !== "string")) {
      failures.push(`permissionRulesWritten.${key} must be an array of strings`);
      continue;
    }
    if (!Array.isArray(active) || active.some((rule) => typeof rule !== "string")) {
      failures.push(`permissions.${key} must be an array of strings`);
      continue;
    }
    if (new Set(owned).size !== owned.length) failures.push(`permissionRulesWritten.${key} must not contain duplicates`);
    for (const rule of owned) {
      if (!desired[key].includes(rule)) failures.push(`permissionRulesWritten.${key} contains rule outside ${mode} mode: ${rule}`);
      if (!active.includes(rule)) failures.push(`owned ${key} rule is missing from global settings: ${rule}`);
    }
    for (const rule of desired[key]) {
      if (!active.includes(rule)) failures.push(`${mode} mode ${key} rule is missing from global settings: ${rule}`);
    }
  }
  return failures;
};

// Merge without clobbering, and retract only what a previous install wrote. Tracking our own entries is what
// lets a user narrow the mode later without us deleting rules they added by hand.
const applyPermissionRules = (settings, mode) => {
  const rules = permissionRulesFor(mode);
  const previous = settings[litClaudeSettingsKey]?.permissionRulesWritten ?? { allow: [], deny: [] };
  const existing = settings.permissions ?? {};
  const rebuild = (current, ours, desired) => {
    const kept = (Array.isArray(current) ? current : []).filter((rule) => !ours.includes(rule));
    const inserted = desired.filter((rule) => !kept.includes(rule));
    return { combined: [...new Set([...kept, ...inserted])], inserted };
  };
  const allow = rebuild(existing.allow, previous.allow ?? [], rules.allow);
  const deny = rebuild(existing.deny, previous.deny ?? [], rules.deny);
  if (allow.combined.length || deny.combined.length || existing.allow || existing.deny) {
    settings.permissions = { ...existing, allow: allow.combined, deny: deny.combined };
  }
  return { allow: allow.inserted, deny: deny.inserted };
};

const recordPermissionConfiguration = (mode, home = claudeHome()) => {
  const settings = readClaudeSettings(home);
  const existingLitClaude = settings[litClaudeSettingsKey] ?? {};
  const rules = applyPermissionRules(settings, mode);
  settings[litClaudeSettingsKey] = {
    ...existingLitClaude,
    permissionPreference: permissionProfile(mode),
    permissionMode: mode,
    permissionRulesWritten: rules,
    permissionUpdatedAt: new Date().toISOString(),
  };
  writeClaudeSettings(settings, home);
};

const registerClaudePlugin = (installRoot, marketplacePath, home = claudeHome(), hudAccent = "cyan", permissionMode = "safe") => {
  const registry = readInstalledPlugins(home);
  const now = new Date().toISOString();
  const existing = registry.plugins[pluginKey]?.[0] ?? {};
  registry.plugins[pluginKey] = [
    {
      scope: "user",
      installPath: installRoot,
      version,
      installedAt: existing.installedAt ?? now,
      lastUpdated: now,
      installedBy: "litclaude-ai",
      enabled: true,
    },
  ];
  writeInstalledPlugins(registry, home);
  registerMarketplace(marketplacePath, home);
  installHudStatusLine(installRoot, home, hudAccent);
  installModOptions(home);
  recordPermissionConfiguration(permissionMode, home);
};

const unregisterClaudePlugin = (home = claudeHome()) => {
  const registryPath = installedPluginsPath(home);
  if (!existsSync(registryPath)) return;
  const registry = readInstalledPlugins(home);
  delete registry.plugins[pluginKey];
  writeInstalledPlugins(registry, home);
};

const requireInstalledPluginPath = (home = claudeHome()) => {
  if (!currentExists(home)) {
    fail("LitClaude is not installed. Run `litclaude install` first.");
  }
  const path = intendedPluginPath(home);
  if (!existsSync(join(path, ".claude-plugin", "plugin.json"))) {
    fail("LitClaude install is incomplete. Run `litclaude install` again.");
  }
  return path;
};

// claude and the language servers are npm .cmd shims on Windows; they run unwrapped, never through
// cmd.exe. A spawn that could not start comes back as { error }, like spawnSync's own.
const spawnTool = (name, args, options) => {
  let invocation;
  try {
    invocation = shellFreeCommand(name, args);
  } catch (error) {
    return { status: null, stdout: "", stderr: "", error };
  }
  return spawnSync(invocation.command, invocation.args, options);
};

const commandExists = (command) => {
  const result = spawnTool(command, ["--version"], {
    encoding: "utf8",
    stdio: "ignore",
  });
  return !result.error;
};

const escapeRegex = (value) => value.replace(/[.*+?^${}()|[\]\\]/gu, "\\$&");
const exactInventoryToken = (value) =>
  new RegExp(`(?<![A-Za-z0-9_-])${escapeRegex(value)}(?![A-Za-z0-9_-])`, "u");

const assertCurrentPluginDetails = (detailsOutput) => {
  const missing = [];
  const inventorySections = new Map();
  let currentInventory;
  for (const rawLine of detailsOutput.replace(/\u001b\[[0-?]*[ -/]*[@-~]/gu, "").split("\n")) {
    const header = rawLine.trim().match(/^([A-Za-z][A-Za-z -]+)\s*\(\d+\)/u);
    if (header) currentInventory = header[1].trim().toLowerCase();
    if (currentInventory) {
      inventorySections.set(currentInventory, `${inventorySections.get(currentInventory) ?? ""}\n${rawLine}`);
    }
  }
  const skillsInventory = inventorySections.get("skills") ?? "";

  let versionFix = null;
  if (!new RegExp(`\\b${escapeRegex(version)}\\b`, "u").test(detailsOutput)) {
    missing.push(`expected version ${version}`);
    const installedVersion = /LitClaude\s*\(litclaude\)\s+v?(\d+\.\d+\.\d+)/iu.exec(detailsOutput)?.[1] ?? installedPluginVersion(claudeHome());
    if (installedVersion && installedVersion !== version) {
      versionFix = updateVersionLine({ ranVersion: version, installedVersion }).replace(/^UPDATE_VERSIONS: (.)/u, (_, first) => first.toUpperCase());
    }
  }

  const agentsMatch = detailsOutput.match(/Agents\s+\((\d+)\)/u);
  if (!agentsMatch || Number(agentsMatch[1]) < 1 || !/\blit-planner\b/u.test(detailsOutput)) {
    missing.push("expected nonzero Agents inventory with lit-planner");
  }

  const missingSkills = canonicalSkillIds.filter(
    (skillId) => !exactInventoryToken(skillId).test(skillsInventory),
  );
  if (missingSkills.length > 0) {
    missing.push(`expected canonical skills: ${missingSkills.join(", ")}`);
  }

  if (missing.length > 0) {
    fail(`Claude plugin details did not show current LitClaude agent inventory: ${missing.join("; ")}. ${versionFix ?? "Re-run litclaude install in the intended CLAUDE_CONFIG_DIR."}`);
  }
};

const printLspDiagnostics = (pluginPath, registry) => {
  const lspPath = join(pluginPath, ".lsp.json");
  const config = JSON.parse(readFileSync(lspPath, "utf8"));
  const litClaudeServers = Object.keys(config);
  process.stdout.write(`LITCLAUDE_LSP_SERVERS: ${litClaudeServers.join(", ") || "none"}\n`);

  for (const server of litClaudeServers) {
    const declared = config[server]?.command;
    const command = typeof declared === "string" ? declared : declared?.[0];
    if (command && !commandExists(command)) {
      process.stdout.write(`LITCLAUDE_LSP_WARNING: ${server} requires ${command}; use Skill(lsp-setup) to install and verify it, or remove that server from .lsp.json\n`);
    }
  }

  const externalWarnings = [];
  for (const [key, commands] of Object.entries(knownExternalLspPlugins)) {
    if (!registry.plugins[key]?.length) continue;
    if (commands.some(commandExists)) continue;
    externalWarnings.push({ key, command: commands[0] });
    process.stdout.write(`EXTERNAL_LSP_WARNING: ${key} requires ${commands[0]}\n`);
  }

  if (externalWarnings.length > 0) {
    process.stdout.write("These warnings are not emitted by LitClaude's .lsp.json; they come from other installed Claude Code LSP plugins.\n");
  }
};

const resetCurrentPointer = (home, target) => {
  const current = currentRoot(home);
  rmSync(current, { recursive: true, force: true });
  try {
    symlinkSync(target, current, "dir");
  } catch {
    mkdirSync(current, { recursive: true });
    cpSync(target, current, { recursive: true });
  }
};

const verifyInstalledPayload = ({ home, litClaudeHome, targetPlugin }) => {
  for (const relativePath of [
    ".claude-plugin/plugin.json",
    "hooks/hooks.json",
    "hooks/lit-mod.mjs",
    "hooks/lit-band-client.mjs",
    "bin/litclaude-hook.js",
    "bin/litclaude-guard.js",
    "lib/start-work-lifecycle.mjs",
    "lib/start-work-cli.mjs",
    ...canonicalSkillResourceFiles,
    "commands/start-work.md",
    "commands/lit-handoff.md",
    "vendor/handoff/SKILL.md",
    "commands/lit-scientific-visualization.md",
    "commands/autoresearch.md",
    "commands/autoconference.md",
    "commands/wikify.md",
    "vendor/canonical-runtime-closures.json",
  ]) {
    if (!existsSync(join(targetPlugin, relativePath))) {
      throw new Error(`installed plugin is missing ${relativePath}`);
    }
  }
  const integrity = verifyBundledSkillsIntegrity(targetPlugin);
  if (integrity.status !== "PASS") {
    throw new Error(`installed bundled-skill integrity verification failed: ${JSON.stringify(integrity)}`);
  }
  const resourceIntegrity = verifyCanonicalSkillResources(targetPlugin);
  if (resourceIntegrity.status !== "PASS") {
    throw new Error(`SKILL_RESOURCE_INTEGRITY_FAIL ${JSON.stringify(resourceIntegrity.failures)}`);
  }
  const runtimeClosures = verifyCanonicalRuntimeClosures(targetPlugin);
  if (runtimeClosures.status !== "PASS") {
    throw new Error(`CANONICAL_RUNTIME_CLOSURES_FAIL ${JSON.stringify(runtimeClosures.failures)}`);
  }
  if (!readInstalledPlugins(home).plugins[pluginKey]?.length) {
    throw new Error(`Claude registry is missing ${pluginKey}`);
  }
  if (!existsSync(currentRoot(litClaudeHome))) {
    throw new Error("LitClaude compatibility pointer was not created");
  }
};

const preflightInstallOwnership = ({ preserveModifiedSkill = false } = {}) => {
  const home = claudeHome(), lit = litHome();
  assertInstallPath(home, installedPluginsPath(home), { file: true });
  const registry = readInstalledPlugins(home);
  const registration = preserveModifiedSkill
    ? registeredPluginInstallation({
      registry, pluginKey, pluginParent: dirname(claudePluginRoot(home)), home, version,
    })
    : null;
  const activeVersion = registration?.version ?? version;
  const activePlugin = registration?.installPath ?? claudePluginRoot(home);
  let marketplaceVersion = null;
  const trees = [
    [home, claudePluginRoot(home), "plugin"],
    [lit, marketplaceRoot(lit), "marketplace"],
    [lit, versionRoot(lit), "compatibility"],
  ];
  for (const [boundary, path, kind] of trees) {
    assertInstallPath(boundary, path);
    if (!(preserveModifiedSkill && kind === "plugin" && path === activePlugin)) {
      const ownedVersion = assertOwnedTree(path, kind, version, { allowPreviousVersion: kind === "marketplace" });
      if (kind === "marketplace") marketplaceVersion = ownedVersion;
    }
  }
  if (registration && activeVersion !== version) {
    const activeCompatibility = join(lit, "litclaude-ai", activeVersion);
    assertInstallPath(lit, activeCompatibility);
    assertOwnedTree(activeCompatibility, "compatibility", activeVersion, { requirePresent: true });
  }
  const preservation = preserveModifiedSkill
    ? planModifiedLegacySkill({
      activePlugin,
      marketplacePlugin: marketplacePluginPath(lit),
      compatibilityPlugin: pluginPathForRoot(join(lit, "litclaude-ai", activeVersion)),
      version,
      installedVersion: activeVersion,
      marketplaceVersion,
    })
    : null;
  if (preserveModifiedSkill && !preservation) {
    assertOwnedPluginTree(claudePluginRoot(home), version, pluginPathForRoot(versionRoot(lit)));
  }
  assertCurrentPointer(lit, currentRoot(lit), versionRoot(lit), version, { expectedVersion: registration?.version });
  for (const path of [claudeSettingsPath(home), installedPluginsPath(home), knownMarketplacesPath(home)]) {
    assertInstallPath(home, path, { file: true });
  }
  assertOwnedRegistrations({
    registry, settings: readClaudeSettings(home), marketplaces: readKnownMarketplaces(home),
    pluginKey, marketplaceName, marketplacePath: marketplaceRoot(lit), pluginParent: dirname(claudePluginRoot(home)), home, version,
    modifiedPluginRoot: preservation?.activePlugin, modifiedPluginVersion: preservation?.version,
    compatibilityParent: join(lit, "litclaude-ai"),
  });
  assertInstallPath(lit, dirname(updateNotifierCachePath(lit)));
  assertInstallPath(lit, updateNotifierCachePath(lit), { file: true });
  return preservation;
};

const SUMMARY_NOTES = [
  [/^HUD_WARNING: /u, "Status line", "warn"],
  [/^Note: (?=outputStyle)/u, "Output style", "warn"],
  [/^ICON_FONT_(?:FAILED|LEFT_ALONE|SKIPPED): /u, "Icon font", "warn"],
  [/^ICON_FONT_(?:INSTALLED|PRESENT): /u, "Icon font", "done"],
  [/^ICON_FONT_(?:CACHE|HINT): /u, "Icon font", "note"],
  [/^ATTRIBUTION: /u, "Co-Authored-By", "done"],
  [/^AUTO_HANDOFF_FAILED: /u, "Auto handoff", "warn"],
  [/^AUTO_HANDOFF: /u, "Auto handoff", "done"],
  [/^SPINNER: /u, "Spinner words", "done"],
  [/^AGENT_FILE: (?=symlink|not-file|not-utf8)/u, "CLAUDE.md", "warn"],
  [/^AGENT_FILE: /u, "CLAUDE.md", "done"],
  [/^EXTENSIONS_FAILED: /u, "Skill pack", "warn"],
  [/^EXTENSIONS: (?=installed)/u, "Skill pack", "done"],
  [/^EXTENSIONS: /u, "Skill pack", "note"],
  [/^EXTENSIONS_LOG: /u, "Skill pack", "warn"],
  [/^TERN_CARD_FAILED: /u, "LIT card in Tern", "warn"],
  [/^TERN_CARD: (?=in Tern)/u, "LIT card in Tern", "done"],
  [/^TERN_CARD: /u, "LIT card in Tern", "note"],
];

// The closing card: what is installed, the settings it runs with, what to do next. Every fact the plain
// run prints is here, and a warning is never left out or shortened.
const writeInstallSummary = ({ home, hudAccent, hudManaged, permissionMode, localMarketplace, outputStyleChoice, preservedPath, ends }) => {
  const notes = installNotes.map((line) => {
    const [pattern, label, mark] = SUMMARY_NOTES.find(([candidate]) => candidate.test(line)) ?? [/^/u, "Note", "warn"];
    return { mark: /left as (?:it is|they are)|user-changed|your own attribution/u.test(line) && mark === "done" ? "note" : mark, label, value: line.replace(pattern, "").replaceAll(`${homedir()}${sep}`, `~${sep}`) };
  });
  const answered = (label) => notes.some((note) => note.label === label);
  installUi.setAccent(hudAccent);
  installUi.panel({
    tag: "LIT",
    title: `LitClaude ${version} is installed`,
    sections: [
      { head: "Installed", rows: [
        { label: "Plugin", value: pluginKey },
        { label: "Plugin path", value: homeRelative(intendedPluginPath(home)) },
        { label: "Marketplace", value: homeRelative(localMarketplace) },
        hudManaged
          ? { label: "Status line", value: `LitClaude status line, ${hudAccent}` }
          : { mark: "note", label: "Status line", value: "your own status-line setting was kept" },
        ...(outputStyleChoice === "off" || answered("Output style") ? [] : [{ label: "Output style", value: OUTPUT_STYLE_NAMES[outputStyleChoice] }]),
        ...notes,
        ...["Co-Authored-By", "CLAUDE.md"].filter((label) => !answered(label)).map((label) => ({ mark: "warn", label, value: "not answered; left as it was" })),
        ...(preservedPath ? [{ mark: "warn", label: "Kept skill", value: `PRESERVED_MODIFIED_SKILL lit-korean at ${preservedPath}` }] : []),
      ] },
      { head: "Settings", rows: [
        { mark: "note", label: "Permissions", value: `${permissionMode} — ${permissionProfile(permissionMode).description}` },
        { mark: "note", label: "Card options", value: `${modOptionsLine(readClaudeSettings(home))} (change: litclaude-ai config <option> <value>)` },
        { mark: "note", label: "Models", value: "host-owned (Claude Code exposes no native route surface)" },
      ] },
      { head: "Next", rows: [
        { mark: "note", label: "Terminal", value: "quit Claude Code if it is open; launch with: claude" },
        { mark: "note", label: "Desktop app", value: "ready — the Code tab reads these same settings; open a new session there" },
      ] },
    ],
  });
  const leftovers = extensionLeftovers({
    claudeHome: home,
    litHome: litHome(),
    cacheHome: process.env.XDG_CACHE_HOME || join(homedir(), ".cache"),
    currentVersion: version,
  });
  const sameName = sameNameSkills({ claudeHome: home, cwd: process.cwd() });
  // Prose is wrapped to the window; command lines stay whole, without a border, so they can be copied.
  const width = Math.min(installUi.cols() - 2, 100);
  const [heading, ...lines] = extensionsNoticeLines({ leftovers, sameName });
  const blocks = [];
  for (const line of lines) {
    const prose = /^ {2}\S/u.test(line);
    if (prose && blocks.at(-1)?.prose) blocks.at(-1).text += line.slice(1);
    else blocks.push({ prose, text: line });
  }
  process.stdout.write(` ${installUi.heading(heading)}\n`);
  for (const { prose, text } of blocks) process.stdout.write(`${prose ? wrap(text, width - 2).map((row) => `   ${row}`).join("\n") : ` ${text}`}\n`);
  process.stdout.write("\n");
  process.stdout.write(`INSTALL_PASS: LitClaude ${version} installed\n${ends}\n`);
};

// What the font step does in this run. `--icon-font` always installs. Otherwise the install adds the pinned font
// by itself when no icon font is here, on macOS and Linux (Windows Terminal and VS Code draw the ends themselves),
// unless a download opt-out is set; `--round`, the older name of that step, ignores the opt-outs.
const fontStep = async ({ iconFont, round }) => {
  const plan = planIconFontInstall(iconFontPaths());
  if (iconFont) return { wants: true, plan };
  if (!plan.supported || await nerdFontInstalled()) return { wants: false, plan };
  const optOut = round ? undefined : fontDownloadOptOut();
  return { wants: optOut === undefined, plan, optOut };
};

const install = async ({ dryRun, rest }) => {
  const home = claudeHome();
  const litClaudeHome = litHome();
  const existingLitClaude = readClaudeSettings(home)[litClaudeSettingsKey] ?? {};
  const { permissionMode, permissionExplicit, assumeYes, iconFont, round, agentFile, autoHandoff } = parseInstallOptions(rest, existingLitClaude.permissionMode);
  const existingHudAccent = normalizeHudAccent(existingLitClaude.hudAccent);
  const existingOutputStyle = existingLitClaude.outputStyleChoice ?? "off";
  const requestedHudAccent = process.env.LITCLAUDE_HUD_ACCENT
    ? normalizeHudAccent(process.env.LITCLAUDE_HUD_ACCENT)
    : existingHudAccent;
  const targetPlugin = claudePluginRoot(home);
  const sourcePlugin = sourcePluginPath();
  const targetMarketplace = marketplaceRoot(litClaudeHome);

  if (dryRun) {
    process.stdout.write(`${familyBanner({ color: false })}\n`);
    process.stdout.write(`DRY_RUN: install LitClaude ${version}\n`);
    process.stdout.write("Model selection: host-owned (Claude Code exposes no native route surface)\n");
    process.stdout.write(`Would copy: ${sourcePlugin} -> ${targetPlugin}\n`);
    process.stdout.write(`Would create local marketplace: ${targetMarketplace}\n`);
    process.stdout.write(`Would register Claude plugin: ${pluginKey}\n`);
    process.stdout.write(`Would set Claude statusLine HUD: ${hudCommandForPlugin(targetPlugin, requestedHudAccent)}\n`);
    const permissionSource = permissionExplicit
      ? "explicit"
      : permissionModes.has(existingLitClaude.permissionMode) ? "preserved" : "default";
    process.stdout.write(`Would mutate global Claude settings permissions.allow/deny: ${permissionMode} (${permissionSource})\n`);
    process.stdout.write(`Permission profile: ${permissionProfile(permissionMode).description}\n`);
    const font = await fontStep({ iconFont, round });
    if (iconFont && !font.plan.supported) {
      process.stdout.write(`Would skip icon font: ${windowsIconFontInstructions()}\n`);
    } else if (!font.plan.supported) {
      process.stdout.write("Icon font: none on Windows; Windows Terminal and VS Code draw the round ends themselves\n");
    } else if (font.plan.problem && (font.wants || iconFont)) {
      process.stdout.write(`Would skip icon font: ${font.plan.problem}\n`);
    } else if (font.wants) {
      process.stdout.write(`Would install icon font: ${ICON_FONT.files.map(({ name }) => name).join(" and ")} (${ICON_FONT.family} ${ICON_FONT.release}) into ${font.plan.dir} from ${ICON_FONT.url} (SHA-256 ${ICON_FONT.archiveSha256})\n`);
    } else if (font.optOut) {
      process.stdout.write(`Icon font: not added while ${font.optOut} is set (pass --icon-font to add it)\n`);
    } else {
      process.stdout.write("Icon font: already here, so nothing would be added\n");
    }
    process.stdout.write(`Spinner words: ${spinnerState(home) === "on" ? `would write fire words to spinnerVerbs in ${claudeSettingsPath(home)}` : "left as they are"}\n`);
    if (autoHandoff !== undefined) process.stdout.write(`Would save the automatic handoff default: ${autoHandoffText(autoHandoff)} (${join(litClaudeHome, "config.json")})\n`);
    else if (!assumeYes && shouldPromptAutoHandoff()) process.stdout.write(`Would ask: Auto handoff (now ${autoHandoffText(savedAutoHandoff())}; --auto-handoff <percent|off> skips the question)\n`);
    process.stdout.write(!agentFile || readAgentFileMode({ litHome: litClaudeHome }) === "off"
      ? `Agent file: off (${agentFilePath(home)} left as it is)\n`
      : `Would add the LitFamily block to ${agentFilePath(home)} (asks first; --yes adds it, --no-agent-file skips)\n`);
    process.stdout.write("Launch with: claude\n");
    return;
  }

  if (!existsSync(sourcePlugin)) {
    fail(`Packaged LitClaude plugin payload is missing: ${sourcePlugin}`);
  }

  if (!assumeYes && richTerminal({ stdin: process.stdin, stdout: process.stdout, env: process.env })) {
    installUi = createInstallUi({ stdin: process.stdin, stdout: process.stdout, env: process.env, round: await installerRoundCaps(), animate: shouldAnimateInstall(), hint: AGENT_POINTER });
    installUi.setAccent(requestedHudAccent);
  }
  const progress = createInstallProgress();
  const packOffer = extensionPackOffer(home);
  const ternCard = ternCardStep({ env: process.env, litHome: litClaudeHome, assumeYes });
  // Which questions this run will ask, so each card can say `LIT 2/5`.
  const asks = [
    ["accent", !process.env.LITCLAUDE_HUD_ACCENT],
    ["style", !process.env.LITCLAUDE_OUTPUT_STYLE],
    ["autoHandoff", autoHandoff === undefined],
    ["attribution", storedAttributionMode(litClaudeHome) === undefined],
    ["agentFile", agentFile && readAgentFileMode({ litHome: litClaudeHome }) !== "off" && agentFileState({ path: agentFilePath(home), version }) === "absent"],
    ["extensions", Boolean(packOffer && !packOffer.declined && shouldPromptExtensions())],
    ["tern", ternCard.ask],
  ].filter(([, asked]) => asked).map(([name]) => name);
  const tag = (name) => `LIT ${asks.indexOf(name) + 1}/${asks.length}`;
  if (installUi) writeInstallOpening();

  const hudAccent = assumeYes
    ? (process.env.LITCLAUDE_HUD_ACCENT ? normalizeHudAccent(process.env.LITCLAUDE_HUD_ACCENT) : existingHudAccent)
    : await chooseHudAccent(existingHudAccent, { tag: tag("accent"), stored: existingLitClaude.hudAccent !== undefined });
  const outputStyleChoice = assumeYes
    ? normalizeOutputStyle(process.env.LITCLAUDE_OUTPUT_STYLE ?? existingOutputStyle)
    : await chooseOutputStyle(existingOutputStyle, { tag: tag("style"), stored: existingLitClaude.outputStyleChoice !== undefined });
  const wantsIconFont = (await fontStep({ iconFont, round })).wants;
  // The flag, else the card or the question; nothing chosen (--yes, no person) leaves the saved default as it is.
  const autoHandoffChoice = autoHandoff !== undefined
    ? autoHandoff
    : assumeYes || !shouldPromptAutoHandoff() ? undefined : await chooseAutoHandoff({ tag: tag("autoHandoff") });
  let fontProblem;
  const preservation = preflightInstallOwnership({ preserveModifiedSkill: true });
  const preservedPath = preserveModifiedLegacySkill(preservation, litClaudeHome);
  const targetCompatibility = versionRoot(litClaudeHome);
  migrateLegacyVendorPaths(targetPlugin, targetPlugin, "plugin", version);
  migrateLegacyVendorPaths(targetMarketplace, marketplacePluginPath(litClaudeHome), "marketplace", version);
  migrateLegacyVendorPaths(targetCompatibility, pluginPathForRoot(targetCompatibility), "compatibility", version);
  progress.prepare({ claudeTarget: home, litTarget: litClaudeHome });
  await progress.run(
    {
      number: 1,
      title: "PLUGIN PAYLOAD",
      label: "Plugin payload copied",
      purpose: "Copy the packaged hooks, skills, agents, MCP, and LSP surfaces",
      target: targetPlugin,
    },
    async () => {
      clearOwnedTree(targetPlugin);
      await mkdir(dirname(targetPlugin), { recursive: true });
      await cp(sourcePlugin, targetPlugin, { recursive: true });
      writeOwnershipReceipt(targetPlugin, "plugin", version);
    },
  );
  const localMarketplace = await progress.run(
    {
      number: 2,
      title: "LOCAL MARKETPLACE",
      label: "Marketplace metadata written",
      purpose: "Create a local Claude marketplace without a GitHub login",
      target: targetMarketplace,
    },
    () => writeLocalMarketplace(litClaudeHome),
  );
  await progress.run(
    {
      number: 3,
      title: "CLAUDE REGISTRY",
      label: "Claude plugin and HUD enabled",
      purpose: "Enable the plugin and HUD, then update global Claude settings permissions.allow/deny",
      target: claudeSettingsPath(home),
    },
    () => {
      registerClaudePlugin(targetPlugin, localMarketplace, home, hudAccent, permissionMode);
      installOutputStyle(outputStyleChoice, home);
    },
  );

  const litRoot = versionRoot(litClaudeHome);
  await progress.run(
    {
      number: 4,
      title: "COMPATIBILITY CACHE",
      label: "Compatibility pointer refreshed",
      purpose: "Refresh the versioned fallback used by LitClaude helper commands",
      target: currentRoot(litClaudeHome),
    },
    async () => {
      await rm(litRoot, { recursive: true, force: true });
      await mkdir(dirname(pluginPathForRoot(litRoot)), { recursive: true });
      await cp(sourcePlugin, pluginPathForRoot(litRoot), { recursive: true });
      writeOwnershipReceipt(litRoot, "compatibility", version);
      resetCurrentPointer(litClaudeHome, litRoot);
    },
  );
  await progress.run(
    {
      number: 5,
      title: "INSTALL VERIFICATION",
      label: "Installed surfaces verified",
      purpose: "Confirm the payload, Claude registry, and compatibility pointer",
      target: targetPlugin,
    },
    () => verifyInstalledPayload({ home, litClaudeHome, targetPlugin }),
  );

  const finalSettings = readClaudeSettings(home);
  const hudManaged = ownsHudStatusLine(finalSettings, finalSettings[litClaudeSettingsKey] ?? {});
  progress.receipt([
    ["Status", "Ready for Claude Code"],
    ["Version", version],
    ["Model route", "host-owned (Claude Code picks models)"],
    ["Plugin", pluginKey],
    ["Plugin path", intendedPluginPath(home)],
    ["HUD", hudManaged ? `${hudAccent} accent` : "user setting preserved"],
    ["Permissions", `${permissionMode}; global settings allow/deny; ownership-safe removal`],
    ["Launch", "claude"],
  ]);
  if (installUi) {
    const details = { home, hudAccent, hudManaged, permissionMode, localMarketplace, outputStyleChoice, preservedPath };
    try {
      if (wantsIconFont) {
        const card = installUi.progress({ tag: "LIT", title: "Icon font", steps: [{ name: "Font", text: "download, check and install" }] });
        fontProblem = await card.run(0, () => runIconFontInstall({ automatic: !iconFont }));
        const ok = fontProblem === undefined && !installNotes.some((line) => /^ICON_FONT_(?:FAILED|LEFT_ALONE|SKIPPED)/u.test(line));
        card.finish("Icon font files", ok ? "installed" : "not installed; the summary says why", ok);
      }
      saveAutoHandoff(autoHandoffChoice);
      await installAttribution({ assumeYes, tag: tag("attribution") });
      say(setSpinner(home));
      await installAgentFile({ assumeYes, agentFile, tag: tag("agentFile") });
      await offerExtensionPack({ offer: packOffer, assumeYes, tag: tag("extensions") });
      await finishTernCard(ternCard, tag("tern"));
    } finally {
      // The install itself is done by now, so it is reported even when a late question was stopped.
      if (wantsIconFont) forgetNerdFont();
      writeInstallSummary({ ...details, ends: await roundEnds(fontProblem) });
      if (preservedPath) process.stderr.write(`INSTALL_WARNING: PRESERVED_MODIFIED_SKILL lit-korean at ${preservedPath}\n`);
    }
    return;
  }
  process.stdout.write("Model selection: host-owned (Claude Code exposes no native route surface)\n");
  process.stdout.write(`INSTALL_PASS: LitClaude ${version} installed\n`);
  process.stdout.write(`Claude plugin: ${pluginKey}\n`);
  process.stdout.write(`Marketplace: ${localMarketplace}\n`);
  process.stdout.write(`Plugin path: ${intendedPluginPath(home)}\n`);
  process.stdout.write(hudManaged ? `HUD: LitClaude statusLine installed (${hudAccent})\n` : "HUD: user statusLine setting preserved\n");
  process.stdout.write(asciiFrame(`Global Claude settings permissions.allow/deny: ${permissionMode} — ${permissionProfile(permissionMode).description}\n`));
  process.stdout.write(asciiFrame(`MOD_OPTIONS: ${modOptionsLine(readClaudeSettings(home))} (change: litclaude-ai config <option> <value>)\n`));
  process.stdout.write(asciiFrame("DESKTOP_APP: ready — the Claude desktop app's Code tab reads these same settings; open a new session there\n"));
  if (wantsIconFont) fontProblem = await runIconFontInstall({ automatic: !iconFont });
  if (wantsIconFont) forgetNerdFont();
  saveAutoHandoff(autoHandoffChoice);
  await installAttribution({ assumeYes });
  say(setSpinner(home));
  await installAgentFile({ assumeYes, agentFile });
  const leftovers = extensionLeftovers({
    claudeHome: home,
    litHome: litClaudeHome,
    cacheHome: process.env.XDG_CACHE_HOME || join(homedir(), ".cache"),
    currentVersion: version,
  });
  const sameName = sameNameSkills({ claudeHome: home, cwd: process.cwd() });
  process.stdout.write(`\n${extensionsNoticeLines({ leftovers, sameName }).join("\n")}\n\n`);
  await offerExtensionPack({ offer: packOffer, assumeYes });
  await finishTernCard(ternCard);
  process.stdout.write("RESTART: quit Claude Code if it is open, then start it again so the plugin loads.\n");
  process.stdout.write("Launch with: claude\n");
  process.stdout.write(`${await roundEnds(fontProblem)}\n`);
  if (preservedPath) process.stderr.write(`INSTALL_WARNING: PRESERVED_MODIFIED_SKILL lit-korean at ${preservedPath}\n`);
};

const extensionsContext = () => ({
  env: process.env,
  cwd: process.cwd(),
  claudeHome: claudeHome(),
  litHome: litHome(),
  cacheHome: process.env.XDG_CACHE_HOME || join(homedir(), ".cache"),
  currentVersion: version,
});

// Automatic handoff is stored per project, so the doctor reads the project it was run in.
const writeAutoHandoffDoctorLines = () => {
  for (const line of autoHandoffDoctorLines({ env: process.env, stateRoot: resolveProjectStateRoot(process.cwd()) })) {
    process.stdout.write(`${line}\n`);
  }
};

const doctor = async ({ dryRun }) => {
  if (dryRun) {
    const pluginPath = intendedPluginPath();
    process.stdout.write("DRY_RUN: doctor LitClaude install\n");
    for (const line of officialBuildLines(packageJson)) process.stdout.write(`${line}\n`);
    process.stdout.write(`Would check plugin files under: ${pluginPath}\n`);
    process.stdout.write(`Would run: claude plugin validate ${pluginPath}\n`);
    process.stdout.write(`Would check Claude plugin registry: ${pluginKey}\n`);
    process.stdout.write(`Would check Claude statusLine HUD: ${hudCommandForPlugin(pluginPath)}\n`);
    process.stdout.write("Would check global Claude settings permissions.allow/deny and LitClaude ownership-safe removal metadata\n");
    process.stdout.write(`Would inspect automatic-update receipt/journal under: ${join(automaticUpdateRoot(litHome()), "receipt.json")}\n`);
    for (const line of automaticUpdateDoctorLines({ env: process.env, litHome: litHome(), claudeHome: claudeHome() })) process.stdout.write(`${line}\n`);
    process.stdout.write("Would verify the bundled handoff snapshot hashes\n");
    process.stdout.write("Would verify three canonical runtime closures\n");
    process.stdout.write(`${extensionsDoctorLine(extensionsContext())}\n`);
    writeAutoHandoffDoctorLines();
    process.stdout.write(`${iconFontDoctorLine()}\n`);
    return;
  }

  const pluginPath = requireInstalledPluginPath();
  const registry = readInstalledPlugins();
  const registryEntry = registry.plugins[pluginKey]?.[0];
  if (!registryEntry) fail(`LitClaude is missing from Claude plugin registry: ${pluginKey}`);
  const requiredFiles = [
    ".claude-plugin/plugin.json",
    ".mcp.json",
    ".lsp.json",
    "hooks/hooks.json",
    "hooks/lit-mod.mjs",
    "hooks/lit-band-client.mjs",
    "bin/litclaude-hook.js",
    "bin/litclaude-guard.js",
    "bin/litclaude-mcp.js",
    "lib/start-work-lifecycle.mjs",
    "lib/start-work-cli.mjs",
    "commands/start-work.md",
    "commands/lit-handoff.md",
    "vendor/handoff/SKILL.md",
    "vendor/handoff/evals/evals.json",
    "vendor/handoff/examples/HANDOFF-example-generic-auth-refactor.md",
    "vendor/handoff/templates/HANDOFF.md",
    "commands/lit-scientific-visualization.md",
    "vendor/provenance/022_handoff.md",
    "vendor/licenses/022_handoff-MIT.txt",
    "commands/autoresearch.md",
    "commands/autoconference.md",
    "commands/wikify.md",
    "vendor/canonical-runtime-closures.json",
  ];

  for (const file of requiredFiles) {
    const path = join(pluginPath, file);
    if (!existsSync(path)) fail(`LitClaude install is missing ${file}. Run \`litclaude install\` again.`);
  }
  for (const file of canonicalSkillFiles) {
    const path = join(pluginPath, file);
    if (!existsSync(path)) {
      fail(`DOCTOR_FAIL: LitClaude install is missing ${file}. Run \`litclaude install\` again.`);
    }
  }
  process.stdout.write("SKILL_CATALOG_PASS\n");
  const resourceIntegrity = verifyCanonicalSkillResources(pluginPath);
  if (resourceIntegrity.status !== "PASS") {
    fail(`SKILL_RESOURCE_INTEGRITY_FAIL ${JSON.stringify(resourceIntegrity.failures)}`);
  }
  process.stdout.write(`SKILL_RESOURCE_INTEGRITY_PASS: ${resourceIntegrity.checked} resources\n`);
  const runtimeClosures = verifyCanonicalRuntimeClosures(pluginPath);
  if (runtimeClosures.status !== "PASS") {
    fail(`CANONICAL_RUNTIME_CLOSURES_FAIL ${JSON.stringify(runtimeClosures.failures)}`);
  }
  process.stdout.write(`CANONICAL_RUNTIME_CLOSURES_PASS: ${runtimeClosures.families.map(({ id, checked }) => `${id}=${checked}`).join(" ")}\n`);

  printLspDiagnostics(pluginPath, registry);

  const bundledSkills = verifyBundledSkillsIntegrity(pluginPath);
  if (bundledSkills.status !== "PASS") {
    process.stderr.write(`BUNDLED_SKILLS_INTEGRITY_FAIL: ${JSON.stringify(bundledSkills)}\n`);
    fail("LitClaude bundled-skills payload is incomplete or hash-invalid. Run `litclaude install` again.");
  }
  process.stdout.write("BUNDLED_SKILLS_INTEGRITY_PASS: handoff=4/4\n");
  process.stdout.write("BUNDLED_SKILLS_PAYLOAD_PASS\n");

  writeAutoHandoffDoctorLines();
  process.stdout.write(`${iconFontDoctorLine()}\n`);
  process.stdout.write(`MOD_OPTIONS: ${modOptionsLine(readClaudeSettings())}\n`);
  process.stdout.write(`MARK: ${readMarkMode({ litHome: litHome() })} (change: litclaude-ai config mark <on|meta|off>)\n`);
  const agentFileMode = readAgentFileMode({ litHome: litHome() });
  process.stdout.write(`AGENT_FILE: ${agentFileMode === "off" ? "off" : agentFileState({ path: agentFilePath(), version })} (${agentFilePath()}; change: litclaude-ai config agentFile <on|off>)\n`);
  process.stdout.write(`ATTRIBUTION: ${readAttributionMode({ litHome: litHome() })} (change: litclaude-ai config attribution <keep|off>)\n`);
  process.stdout.write(`${spinnerLine(spinnerState())}\n`);
  process.stdout.write(`${extensionsDoctorLine(extensionsContext())}\n`);
  for (const line of officialBuildLines(packageJson)) process.stdout.write(`${line}\n`);

  const claude = spawnTool("claude", ["--version"], { encoding: "utf8" });
  if (claude.error) {
    process.stdout.write(`CLAUDE_WARNING: ${claude.error.code === "ENOENT" ? "claude executable not found in PATH" : claude.error.message}\n`);
  } else {
    process.stdout.write(`CLAUDE_VERSION: ${(claude.stdout || claude.stderr).trim()}\n`);
    const validation = spawnTool("claude", ["plugin", "validate", pluginPath], { encoding: "utf8" });
    if (validation.status !== 0) {
      if (validation.stdout) process.stderr.write(validation.stdout);
      if (validation.stderr) process.stderr.write(validation.stderr);
      fail("Claude plugin validation failed.");
    }
    process.stdout.write("CLAUDE_PLUGIN_VALIDATE_PASS\n");
    const details = spawnTool("claude", ["plugin", "details", pluginKey], { encoding: "utf8" });
    if (details.status !== 0) {
      if (details.stdout) process.stderr.write(details.stdout);
      if (details.stderr) process.stderr.write(details.stderr);
      fail("Claude plugin details failed.");
    }
    assertCurrentPluginDetails(`${details.stdout}\n${details.stderr}`);
    process.stdout.write("CLAUDE_PLUGIN_DETAILS_PASS\n");
  }

  process.stdout.write(`Plugin path: ${pluginPath}\n`);
  const automaticReceiptPath = join(automaticUpdateRoot(litHome()), "receipt.json");
  if (existsSync(automaticReceiptPath)) {
    process.stdout.write(`AUTOMATIC_UPDATE_RECEIPT: ${automaticReceiptPath}\n`);
  }
  for (const line of automaticUpdateDoctorLines({ env: process.env, litHome: litHome(), claudeHome: claudeHome() })) process.stdout.write(`${line}\n`);
  const settings = readClaudeSettings();
  const permissionFailures = permissionIntegrityFailures(settings);
  if (permissionFailures.length > 0) {
    fail(`PERMISSION_INTEGRITY_FAIL ${JSON.stringify(permissionFailures)}`);
  }
  process.stdout.write("PERMISSION_INTEGRITY_PASS\n");
  const permissionMode = settings[litClaudeSettingsKey]?.permissionMode ?? "safe";
  process.stdout.write(`PERMISSION_MODE: ${permissionMode}\n`);
  process.stdout.write("PERMISSION_SETTINGS_SCOPE: global Claude settings permissions.allow/deny\n");
  process.stdout.write("PERMISSION_OWNERSHIP: preserves pre-existing entries; removes only LitClaude-inserted entries\n");
  process.stdout.write(`PERMISSION_PROFILE: ${permissionProfile(permissionMode).description}\n`);
  if (settings.statusLine?.command === hudCommandForPlugin(pluginPath, settings[litClaudeSettingsKey]?.hudAccent)) {
    process.stdout.write("HUD_STATUSLINE_PASS\n");
  } else {
    process.stdout.write("HUD_STATUSLINE_WARNING: LitClaude HUD is not the active Claude statusLine\n");
  }
  process.stdout.write("Launch with: claude\n");
  process.stdout.write(`${await roundEnds()}\n`);
  process.stdout.write("DOCTOR_PASS\n");
};

const printPath = () => {
  process.stdout.write(`${requireInstalledPluginPath()}\n`);
};

const printVersion = () => {
  process.stdout.write(`${version}\n`);
};

const runPublicRead = async ({ rest }) => {
  const args = [...rest];
  const json = args.includes("--json");
  const filtered = args.filter((arg) => arg !== "--json");
  const input = filtered.join(" ").trim();
  if (!input) fail("public-read requires a URL or query", 64);

  const result = await readPublicSource(input);

  if (json) {
    process.stdout.write(`${JSON.stringify(result, null, 2)}\n`);
  } else if (result.ok) {
    process.stdout.write(`PUBLIC_READ_PASS: ${result.resolvedUrl}\n`);
    if (result.metadata?.title) process.stdout.write(`# ${result.metadata.title}\n\n`);
    process.stdout.write(`${result.contentText}\n`);
  } else {
    process.stdout.write(`PUBLIC_READ_STOP: ${result.status} ${result.stopReason}\n${result.message}\n`);
  }

  if (result.ok) return 0;
  if (result.status === "invalid-input") return 64;
  return 2;
};

const runClaude = ({ dryRun, rest }) => {
  const separatorIndex = rest.indexOf("--");
  const claudeArgs = separatorIndex === -1 ? rest : rest.slice(separatorIndex + 1);
  if (!dryRun) requireInstalledPluginPath();
  const command = ["claude", ...claudeArgs];

  if (dryRun) {
    process.stdout.write(command.join(" "));
    process.stdout.write("\n");
    return;
  }

  const result = spawnTool(command[0], command.slice(1), { stdio: "inherit" });
  if (result.error) fail(`failed to start claude: ${result.error.message}`);
  exitAfterFlush(result.status ?? 1);
};

const ICON_FONT_GONE = "ICON_FONT_NOTE: other products that used this font may now draw square ends";

const uninstall = ({ dryRun }) => {
  const home = litHome();
  const pluginCacheRoot = join(claudeHome(), "plugins", "cache", "litclaude-ai");
  const updateNotifierRoot = dirname(updateNotifierCachePath(home));
  if (dryRun) {
    process.stdout.write(`DRY_RUN: remove checked ${versionRoot(home)}, ${currentRoot(home)}, ${marketplaceRoot(home)}, ${claudePluginRoot()}, ${pluginKey}, and its marketplace/settings entries; preserve unrelated versions/cache entries and nonempty ${updateNotifierRoot}\n`);
    const fonts = uninstallIconFont({ litHome: home, dryRun: true });
    for (const path of fonts.removed) process.stdout.write(`Would remove icon font file: ${path}\n`);
    for (const { path, reason } of fonts.kept) process.stdout.write(`Would keep icon font file: ${path} (${reason})\n`);
    if (fonts.removed.length > 0) process.stdout.write(`${ICON_FONT_GONE}\n`);
    for (const line of uninstallTernCard({ env: process.env, litHome: home, dryRun })) process.stdout.write(`${line}\n`);
    process.stdout.write(`Would remove the LitFamily block from ${agentFilePath()} (your own text stays)\n`);
    return;
  }
  // Before the LitClaude home goes: the manifest there says which font files LitClaude wrote.
  const fonts = uninstallIconFont({ litHome: home });
  for (const path of fonts.removed) process.stdout.write(`ICON_FONT_REMOVED: ${path}\n`);
  for (const { path, reason } of fonts.kept) process.stdout.write(`ICON_FONT_KEPT: ${path} (${reason})\n`);
  if (fonts.removed.length > 0) process.stdout.write(`${ICON_FONT_GONE}\n`);
  for (const line of uninstallTernCard({ env: process.env, litHome: home })) process.stdout.write(`${line}\n`);
  rmSync(currentRoot(home), { recursive: true, force: true });
  rmSync(versionRoot(home), { recursive: true, force: true });
  removeEmptyDirectory(join(home, "litclaude-ai"));
  rmSync(marketplaceRoot(home), { recursive: true, force: true });
  // Notifier files predate ownership receipts; retain their bytes and foreign entries.
  removeEmptyDirectory(updateNotifierRoot);
  // Before LitClaude's settings record goes: it holds the attribution value to put back.
  setAttribution("keep");
  changeSettings(removeSpinnerVerbs);
  unregisterClaudePlugin();
  unregisterMarketplace();
  uninstallHudStatusLine();
  uninstallOutputStyle();
  uninstallPermissionRules();
  uninstallModOptions();
  rmSync(claudePluginRoot(), { recursive: true, force: true });
  removeEmptyDirectory(dirname(claudePluginRoot()));
  removeEmptyDirectory(pluginCacheRoot);
  process.stdout.write(`${agentFileLine(writeAgentFile("uninstall"))}\n`);
  process.stdout.write("UNINSTALL_PASS\n");
};

const emitAutomaticUpdateResult = (result) => {
  if (!result || result.status === "gated" || result.status === "no-candidate" || result.status === "current" || result.status === "stale-cache" || result.status === "locked") return;
  if (result.status === "installed") {
    process.stdout.write(`AUTO_UPDATE_PASS: LitClaude ${result.targetVersion} installed\n`);
    if (result.receiptPath) process.stdout.write(`AUTO_UPDATE_RECEIPT: ${result.receiptPath}\n`);
    return;
  }
  const label = result.status === "rolled-back"
    ? "ROLLBACK"
    : result.status === "rollback-failed" ? "UNKNOWN_STATE" : "STOPPED";
  process.stderr.write(`AUTO_UPDATE_${label}: automatic update did not replace the current install\n`);
  if (result.receiptPath) process.stderr.write(`AUTO_UPDATE_RECEIPT: ${result.receiptPath}\n`);
};

const runEligibleAutomaticUpdate = (parsed) => {
  if (!["install", "update", "doctor"].includes(parsed.command)) return { status: "gated" };
  // The automatic install runs unseen and on a short clock: it adds no font (its child sets
  // LITCLAUDE_AUTO_UPDATE_ACTIVE, which stops the download). The next typed install or update, or a session
  // start, adds the font.
  // Validate install/update flags before any automatic side effect. This keeps
  // malformed or ambiguous requests fail-closed rather than forwarding them to npm.
  if (parsed.command === "install" || parsed.command === "update") {
    const existing = readClaudeSettings()[litClaudeSettingsKey] ?? {};
    parseInstallOptions(parsed.rest, existing.permissionMode);
  }
  const result = runAutomaticUpdate({
    surface: "management",
    command: parsed.command,
    rest: parsed.rest,
    dryRun: parsed.dryRun,
    currentVersion: version,
    cachePath: updateNotifierCachePath(),
    litHome: litHome(),
    claudeHome: claudeHome(),
    env: process.env,
    stdin: process.stdin,
    stdout: process.stdout,
    stderr: process.stderr,
    noAutoUpdate: parsed.noAutoUpdate,
    cwd: process.cwd(),
  });
  emitAutomaticUpdateResult(result);
  return result;
};

const main = async () => {
  if (asksForAgentGuide(process.argv.slice(2))) {
    process.stdout.write(agentGuide());
    return;
  }
  const parsed = parseArgs(process.argv.slice(2));
  const { command } = parsed;

  if (!command) {
    printUsage();
    exitAfterFlush(64);
    return;
  }
  if (parsed.invalidOption) fail(`Unknown update option: ${parsed.invalidOption}`, 64);

  if (["--help", "-h", "help"].includes(command)) {
    printCommandBanner(parsed);
    process.stdout.write(`${usage()}\n`);
    return;
  }

  // Unknown flags on the managed commands stop here, before the ownership preflight, the
  // automatic update or the command itself can change anything.
  if (command === "install" || command === "update") parseInstallOptions(parsed.rest);
  if ((command === "uninstall" || command === "doctor") && parsed.rest.length > 0) {
    fail(`Unknown ${command} option: ${parsed.rest[0]}`, 64);
  }

  // `npx` without a version can run an old global copy; it must not replace a newer install.
  const installedVersion = command === "install" || command === "update" ? installedPluginVersion(claudeHome()) : null;
  if (installedVersion && compareStableSemver(installedVersion, version) > 0) {
    fail(`This copy is LitClaude ${version}, older than the installed ${installedVersion}. Nothing was changed. (INSTALL_OWNERSHIP_CONFLICT)\nGet the newest with: npx --yes @litfamily/litclaude@latest install\nTo go back to ${version} on purpose, first run: npx --yes @litfamily/litclaude@${installedVersion} uninstall`, 1);
  }

  if (!parsed.dryRun && ["install", "update", "uninstall"].includes(command)) {
    preflightInstallOwnership({ preserveModifiedSkill: ["install", "update"].includes(parsed.command) });
  }
  let registryAnswer = null;
  if (shouldAskRegistryFresh({ command, rest: parsed.rest, dryRun: parsed.dryRun, noAutoUpdate: parsed.noAutoUpdate })) {
    registryAnswer = await askRegistryFresh({ cachePath: updateNotifierCachePath(), currentVersion: version });
  }
  const closeUpdate = () => {
    if (!registryAnswer) return;
    const latestFromCache = !registryAnswer.answered && registryAnswer.fromCache;
    const latestVersion = registryAnswer.answered ? registryAnswer.latestVersion : latestFromCache ? registryAnswer.fallbackVersion : null;
    process.stdout.write(`${updateVersionLine({ ranVersion: version, installedVersion: installedPluginVersion(claudeHome()), latestVersion, latestFromCache })}\n`);
  };
  const automaticUpdate = runEligibleAutomaticUpdate(parsed);
  if (registryAnswer && !registryAnswer.answered) {
    process.stderr.write(`${registryFallbackLine({ answer: registryAnswer, installed: automaticUpdate.status === "installed", ranVersion: version })}\n`);
  }
  if (automaticUpdate.status === "rollback-failed") {
    fail("AUTO_UPDATE_UNKNOWN_STATE: automatic update rollback failed; run `litclaude doctor` before using the install", 1);
  }
  if (automaticUpdate.status === "installed") {
    // The automatic transaction already ran the exact-version install and its
    // post-install doctor. Do not immediately re-run the old package's command.
    closeUpdate();
    return;
  }

  printCommandBanner(parsed);

  switch (command) {
    case "install":
    case "update":
      await install(parsed);
      break;
    case "doctor":
      await doctor(parsed);
      break;
    case "config":
      configModOptions(parsed.rest);
      break;
    case "prune":
      runPrune(parsed.rest);
      break;
    case "invite":
      runInvite(parsed.rest);
      break;
    case "path":
      printPath(parsed);
      break;
    case "version":
      printVersion();
      break;
    case "run":
      runClaude(parsed);
      break;
    case "litgoal":
      exitAfterFlush(runLitgoalCli(parsed.rest));
      break;
    case "wikify":
      exitAfterFlush(runWikifyKnowledgeCli(parsed.rest, undefined, process.cwd()));
      break;
    case "workflow-check":
      exitAfterFlush(runWorkflowCheckCli(root, version, parsed.rest));
      break;
    case "workflow-stage":
      exitAfterFlush(runWorkflowStageCli(parsed.rest, process.cwd()));
      break;
    case "rewind":
      exitAfterFlush(runRewindCli(parsed.rest, process.cwd()));
      break;
    case "sessions":
      exitAfterFlush(runSessionsCli(parsed.rest, process.cwd()));
      break;
    case "public-read":
      exitAfterFlush(await runPublicRead(parsed));
      break;
    case "start-work-next":
      exitAfterFlush(runStartWorkContinuationCli(root, parsed.rest));
      break;
    case "start-work":
      exitAfterFlush(runStartWorkCli(parsed.rest, undefined, process.cwd()));
      break;
    case "uninstall":
      uninstall(parsed);
      break;
    case "agent-file":
      exitAfterFlush(runAgentFileCli(parsed.rest, { dryRun: parsed.dryRun }));
      break;
    case "why":
      exitAfterFlush(runWhyCli(parsed.rest));
      break;
    case "extensions":
      exitAfterFlush(await runExtensionsCli(parsed.dryRun ? [...parsed.rest, "--dry-run"] : parsed.rest, extensionsContext()));
      break;
    case "tern":
      exitAfterFlush(await runTernCli(parsed.dryRun ? [...parsed.rest, "--dry-run"] : parsed.rest, { env: process.env, litHome: litHome() }));
      break;
    default:
      printUsage();
      fail(`Unknown command: ${command}`, 64);
  }

  closeUpdate();
  if (command === "install" || command === "update" || command === "doctor") {
    runUpdateNotifier({
      ...parsed,
      currentVersion: version,
      cachePath: updateNotifierCachePath(),
    });
  }
};

main().catch((error) => fail(error.message));
