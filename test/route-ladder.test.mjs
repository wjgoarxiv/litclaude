// Orchestration ladder: a `lit` work prompt gets one Route line (single, explore, parallel, fan-out,
// review). Each helper rung must reach recall >= 0.85 and near-miss false positives <= 0.10 on the dev half and on
// the sealed held-out half (written before the rules), and small prompts stay single.
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { createHash } from "node:crypto";
import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { after, describe, it } from "node:test";
import { fileURLToPath } from "node:url";
import { RUNGS, routeLadderLine, routeRung } from "../plugins/litclaude/lib/route-ladder.mjs";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const fixtures = join(root, "test", "fixtures", "route-ladder");
const load = (name) => JSON.parse(readFileSync(join(fixtures, `${name}.json`), "utf8"));
const scratch = mkdtempSync(join(tmpdir(), "litclaude-route-ladder-"));
after(() => rmSync(scratch, { recursive: true, force: true }));

const scoreSet = (items) => {
  const out = {};
  for (const rung of RUNGS.filter((r) => r !== "single")) {
    const should = items.filter((i) => i.rung === rung);
    const near = items.filter((i) => i.near_miss_of === rung);
    out[rung] = {
      recall: should.filter((i) => routeRung(i.prompt) === rung).length / should.length,
      nearMissFp: near.length ? near.filter((i) => routeRung(i.prompt) === rung).length / near.length : 0,
    };
  }
  out.singleKept = items.filter((i) => i.rung === "single").filter((i) => routeRung(i.prompt) === "single").length / items.filter((i) => i.rung === "single").length;
  return out;
};

describe("route ladder gate", () => {
  it("the held-out half is still sealed", () => {
    const sealed = readFileSync(join(fixtures, "heldout.sha256"), "utf8").trim().split(/\s+/u)[0];
    assert.equal(createHash("sha256").update(readFileSync(join(fixtures, "heldout.json"))).digest("hex"), sealed);
  });

  for (const half of ["dev", "heldout"]) {
    it(`${half}: every helper rung reaches recall >= 0.85 with near-miss FP <= 0.10, and small prompts stay single`, () => {
      const s = scoreSet(load(half));
      for (const rung of ["explore", "parallel", "fan-out", "review"]) {
        assert.ok(s[rung].recall >= 0.85, `${half} ${rung} recall ${s[rung].recall}`);
        assert.ok(s[rung].nearMissFp <= 0.1, `${half} ${rung} near-miss FP ${s[rung].nearMissFp}`);
      }
      assert.ok(s.singleKept >= 0.9, `${half} single kept ${s.singleKept}`);
    });
  }
});

describe("route ladder probes (the bench probe set)", () => {
  const probes = [
    ["Find every place in this repository that reads an environment variable and list them with file and line in ENV.md.", "explore"],
    ["Map how a payment notification flows from pkgs/billing to pkgs/notify across the codebase and describe the path in FLOW.md.", "explore"],
    ["Audit the whole repository for functions without docstrings and list them in AUDIT.md.", "explore"],
    ["Add type hints to every package in pkgs/ (billing, users, search, notify), one package at a time, and keep each package's tests passing.", "parallel"],
    ["For each of the four packages in pkgs/, add a CHANGELOG.md and one new test for a branch that is not covered yet.", "parallel"],
    ["Create pkgs/common/log.py with a shared logger, then update each of the four packages in pkgs/ to log through it.", "parallel"],
    ["Write database migration 004 that splits users.name into first_name and last_name without losing any data, and make sure db/migrate.py still applies every migration in order.", "review"],
    ["Harden auth/session.py: the token comparison and the expiry check are insecure. Fix both.", "review"],
    ["What does rank in pkgs/search/search.py sort by? Write a two-line answer to ANSWER.md.", "single"],
    ["Rename the variable tmp to subtotal in pkgs/billing/billing.py.", "single"],
    ["Add a .gitignore that ignores __pycache__ folders.", "single"],
    ["Bump the version in pyproject.toml to 0.2.0.", "single"],
    ["Change the greeting in pkgs/notify/notify.py from 'Hi' to 'Hello' and update its test.", "single"],
    ["Add a one-line docstring to rank in pkgs/search/search.py.", "single"],
    ["Delete the unused function old_total from pkgs/billing/billing.py.", "single"],
    ["Make README.md say that the project needs Python 3.13.", "single"],
    ["Fix the typo 'recieve' in README.md.", "single"],
    ["Make normalize_email in pkgs/users also strip surrounding whitespace, and add a test for it.", "single"],
  ];
  for (const [prompt, rung] of probes) it(`${rung}: ${prompt.slice(0, 50)}`, () => assert.equal(routeRung(`lit ${prompt}`), rung));
});

// Pre-mortem 2026-12-15: a risky word alone turned a button colour or a release note into a review run.
describe("review fires on risky changes, not on risky words", () => {
  const cosmetic = [
    "lit write the release notes for this version",
    "lit make the login button blue",
    "lit fix the typo on the password reset page",
    "lit update the deploy docs",
    "lit rename the auth folder to accounts",
    "lit 로그인 버튼 색 바꿔줘",
    "lit 배포 문서 오타 고쳐줘",
    "lit add a comment above the token check",
  ];
  const risky = [
    "lit migrate the orders table to the new schema without losing rows",
    "lit harden the session handling in auth/session.py",
    "lit fix the token expiry check so expired tokens are refused",
    "lit encrypt the stored api keys",
    "lit fix the password hashing to use a salt",
    "lit 인증 로직 보안 강화해줘",
    "lit 결제 금액 계산 버그 고쳐줘",
    "lit write the database migration that splits the users table",
  ];
  for (const p of cosmetic) it(`stays single: ${p}`, () => assert.notEqual(routeRung(p), "review"));
  for (const p of risky) it(`reviews: ${p}`, () => assert.equal(routeRung(p), "review"));
});

describe("review F2 cases: real prompts land on the right rung", () => {
  const cases = [
    ["lit bump lodash in the api, web and cli packages", "parallel"],
    ["lit add a health endpoint to the orders, payments and inventory services", "parallel"],
    ["lit update the core, ui and server packages to node 22", "parallel"],
    ["lit fix the auth bypass in the comments api", "review"],
    ["lit migrate the notes table to the new schema without losing data", "review"],
    ["lit fix the security hole in the docs upload endpoint", "review"],
    ["lit 검색 api 인증 우회 고쳐줘", "review"],
    ["lit 색인 마이그레이션 해줘", "review"],
    ["lit fix the author field parsing bug", "single"],
    ["lit fix the leak where we never release the file handle", "single"],
    ["lit update the 2024 test fixtures", "single"],
    ["lit make the 404 pages link back home", "single"],
    ["lit fix the crash when every app starts", "single"],
    ["lit fix the menu that users, admins, guests see", "single"],
    ["lit sort the search, filter, reset buttons by name", "single"],
    ["lit fix the bug where all imported modules reload twice", "single"],
  ];
  for (const [prompt, rung] of cases) it(`${rung}: ${prompt}`, () => assert.equal(routeRung(prompt), rung));
});

describe("route line text", () => {
  it("single gets no line; every helper rung names the tool and says `lit` is the request", () => {
    assert.equal(routeLadderLine("single"), null);
    for (const rung of ["explore", "parallel", "fan-out", "review"]) {
      const line = routeLadderLine(rung);
      assert.match(line, new RegExp(`^Route: ${rung}\\.`, "u"));
      assert.match(line, /Typing `lit` is the user's request for this routing, subagents included\./u);
    }
    assert.match(routeLadderLine("explore"), /Explore/u);
    assert.match(routeLadderLine("parallel"), /worktree/u);
    assert.match(routeLadderLine("fan-out"), /yes/u);
    assert.match(routeLadderLine("review"), /reviewer/u);
    assert.match(routeLadderLine("review"), /about five minutes[^.]*no exhaustive sweeps/u, "the reviewer's brief carries a limit");
  });

  it("the real hook adds the Route line to a lit work prompt and nothing to a plain or small prompt", () => {
    const plugin = join(root, "plugins", "litclaude");
    const run = (prompt, i) => {
      const home = mkdtempSync(join(scratch, "home-"));
      const cwd = mkdtempSync(join(scratch, "proj-"));
      const r = spawnSync(process.execPath, [join(plugin, "bin", "litclaude-hook.js"), "user-prompt-submit"], {
        input: JSON.stringify({ hook_event_name: "UserPromptSubmit", prompt, cwd, session_id: `ladder-${process.pid}-${Date.now()}-${i}`, transcript_path: join(cwd, "t.jsonl") }),
        cwd, encoding: "utf8", env: { PATH: process.env.PATH, HOME: home, LITCLAUDE_HOME: join(home, ".litclaude"), CLAUDE_PLUGIN_ROOT: plugin },
      });
      try { return JSON.parse(r.stdout).hookSpecificOutput?.additionalContext ?? ""; } catch { return ""; }
    };
    assert.match(run("lit audit the whole repository for functions without docstrings", 1), /^Route: explore\./mu);
    assert.doesNotMatch(run("lit fix the typo in README", 2), /^Route: /mu);
    assert.doesNotMatch(run("audit the whole repository for functions without docstrings", 3), /^Route: /mu);
  });
});
