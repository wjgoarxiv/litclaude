// Which of its three jobs lit-crucible does this turn, read from what exists and never from a guess:
//   packet     no plan to look at, or the prompt brings a brief of its own: the pre-planning packet
//   premortem  a plan with no ticked row: how it would probably fail, before it starts
//   mid-run    an active run, or a plan with ticked rows: continue, fix or stop
//   ask        the prompt points at a plan, several are open and nothing says which
//   missing    the prompt names a plan file that is not here
// The order is: a plan path in the prompt, this session's own run, the plan this session was asked to
// approve, then the only open plan.
import { readFileSync, realpathSync, statSync } from "node:fs";
import { isAbsolute, relative, resolve } from "node:path";

import { MAX_PLAN_BYTES } from "./durable-plan.mjs";
import { parsePlanTaskRows } from "./plan-task-rows.mjs";

// However the path was typed: quoted, after `@`, in brackets, absolute, or with a Korean particle right behind it.
const PLAN_PATH = /(?:^|[^\w./~-])(?!\/\/)(\/?(?:[^\s"'`()[\]*<>@:]{1,400}\/)?plans\/[A-Za-z0-9_-][A-Za-z0-9._-]{0,200}\.md)(?![A-Za-z0-9_-]|\.\w)/u;
const ROUTE_WORDS = /\$?\/?(?:litclaude:)?lit-crucible\b|\blit(?:work)?\b|\bcrucible\b|\b(?:pressure|stress)[\s-]?test\b|\bpoke\s+holes(?:\s+in)?\b|\bred[\s-]?team\b|\bdevil'?s\s+advocate\b|압박\s?테스트|허점/giu;
// Words that only point at the plan or the run, or ask how it stands. One word outside these lists makes the prompt a
// brief of its own.
const POINTING_WORD = new RegExp(`^(?:${[
  "please|the|this|that|it|its|a|an|any|my|our|me|us|we|i|you|on|for|of|at|in|to|with|about|and|or|so|now|again|still|far|first|there",
  "current|approved|active|running|plan|run|work|status|progress|track|before|go|going|start|starting|continue",
  "is|are|was|does|do|can|could|should|will|would|might|how|what|why|good|ok|okay|fine|ready|sound|safe|right|wrong|fail",
  "check|review|look|looks|judge|inspect|verify|risks?|problems?|issues?|holes?|weakness(?:es)?|pre-?mortem|mid-?run",
  "(?:이|이번|지금|현재|내|우리|좀|한번|다시|중|중간|계획|플랜|작업|진행|실행|계속|시작|상황|상태|프리모템|프리|모템|사전|부검|점검|확인|검토|리뷰|위험|리스크|문제|문제점)(?:서|을|를|은|는|이|가|에|도|중|해|해도|해줘|해주세요|하기|하면)?",
  "(?:괜찮(?:아|은지|을까|나)|어때|어떤지|어떻게|잘|되고|돼|될까|해도|이대로|전에|(?:문제)?(?:있|없)(?:어|는지|나)|맞(?:아|는지|나)|봐|봐줘|알려줘|찾아줘|해줘|해주세요)요?|을|를|은|는",
].join("|")})$`, "iu");
const MAX_POINTING = 80;
const MAX_PATH_SEARCH = 8000;

const tally = (text) => {
  const rows = parsePlanTaskRows(text);
  const ticked = rows.filter(({ checked }) => checked).length;
  return { ticked, open: rows.length - ticked };
};

/** True when the prompt names no brief of its own: bare, or only pointing at the plan or the run. */
export const pointsAtPlan = (prompt) => {
  const rest = String(prompt ?? "").replace(ROUTE_WORDS, " ").replace(/[\s.!?…,:*@()[\]<>"'`]+/gu, " ").trim();
  return rest.length <= MAX_POINTING && rest.split(" ").every((word) => word === "" || POINTING_WORD.test(word));
};

// `path` is read from `base`; the real file must lie inside `within`.
const readPlan = (cwd, path, base = cwd, within = base) => {
  try {
    const absolute = realpathSync(resolve(base, path));
    const inside = relative(within, absolute);
    if (inside.startsWith("..") || isAbsolute(inside)) return null;
    const stat = statSync(absolute);
    if (!stat.isFile() || stat.size > MAX_PLAN_BYTES) return null;
    return { plan: relative(cwd, absolute).replaceAll("\\", "/"), mtimeMs: stat.mtimeMs, ...tally(readFileSync(absolute, "utf8")) };
  } catch {
    return null;
  }
};

const judged = (found, running = false) => ({ mode: running || found.ticked > 0 ? "mid-run" : "premortem", running, ...found });

/**
 * `runPlan` is absolute; `asked` is the plan waiting for a yes, as `{ plan, cwd }`; `root` is the project root and
 * `openPlans(root)` its plans with an open row, the list start-work offers, so a plain checklist counts too.
 */
export const crucibleMode = ({ prompt, cwd: folder, root: project = folder, runPlan = null, asked = null, openPlans }) => {
  const cwd = realpathSync(folder);
  const root = realpathSync(project);
  const named = PLAN_PATH.exec(String(prompt ?? "").slice(0, MAX_PATH_SEARCH))?.[1];
  if (named) {
    const found = readPlan(cwd, named, cwd, root) ?? readPlan(cwd, named, root);
    if (found && found.ticked + found.open > 0) return judged(found, runPlan !== null && resolve(cwd, found.plan) === runPlan);
  }
  // A named plan that cannot be read is said so; another plan is never judged in its place.
  if (named) return pointsAtPlan(prompt.replace(named, " ")) ? { mode: "missing", plan: named } : { mode: "packet" };
  if (!pointsAtPlan(prompt)) return { mode: "packet" };
  if (runPlan) {
    try {
      return judged({ plan: relative(cwd, runPlan).replaceAll("\\", "/"), ...tally(readFileSync(runPlan, "utf8")) }, true);
    } catch {
      // An unreadable run plan falls through to what else is open.
    }
  }
  const waiting = asked ? readPlan(cwd, asked.plan, realpathSync(asked.cwd)) : null;
  if (waiting && waiting.open > 0) return judged(waiting);
  const open = openPlans(root).map((path) => readPlan(cwd, path, root)).filter(Boolean).sort((left, right) => right.mtimeMs - left.mtimeMs);
  if (open.length === 0) return { mode: "packet" };
  return open.length === 1 ? judged(open[0]) : { mode: "ask", plans: open.slice(0, 3).map(({ plan }) => plan), more: Math.max(0, open.length - 3) };
};
