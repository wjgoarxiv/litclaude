// The working core of each skill a `lit` plan can name as a companion: the few steps that decide the outcome,
// inlined into the skill plan so the model has them without a load step (a skill that is only named is
// easily skipped). The full skill stays the source for depth; a core never replaces it.
// Factual wording on purpose: Claude Code's hooks guide warns that imperative out-of-band text can read as
// prompt injection. Each core stays under CORE_MAX_BYTES; test/skill-plan-invoke.test.mjs pins both limits.
export const CORE_MAX_BYTES = 900;
export const CORES_MAX_BYTES = 2400;

export const SKILL_CORES = Object.freeze({
  debugging: [
    "1. Reproduce the failure with the smallest command that shows it, and keep that command.",
    "2. Write down at least three causes that would explain it, each with the observation that would tell them apart.",
    "3. Observe runtime values (print, debugger, test output) instead of reasoning from the code alone; drop the causes the observations rule out.",
    "4. The cause is confirmed when changing it turns the failure on and off.",
    "5. Add a test that fails before the fix, make the smallest fix, run the reproduction and the nearby tests again.",
    "6. Remove every print and temporary file added while debugging.",
  ].join("\n"),
  refactor: [
    "1. Before moving code, run the tests that cover it; add a characterization test when the current output is not pinned.",
    "2. Keep every public name, signature and output the same; callers outside the change must not notice it.",
    "3. Move in small steps (extract, rename, inline) and run the same tests after each step.",
    "4. The refactor is done when the tests that passed before still pass and the diff changes structure only.",
  ].join("\n"),
  "review-work": [
    "1. Read the whole diff and the code around it before judging.",
    "2. Look at five things: scope (does it do only what was asked), tests and evidence, packaging, security, and whether the real surface works.",
    "3. Report findings first, most severe first, each with file:line, what goes wrong and when.",
    "4. A finding is real only when the failing input or state can be named; otherwise it is a question.",
    "5. Fixes come after the findings and only when asked.",
  ].join("\n"),
  litresearch: [
    "1. Split the question into a few sub-questions and note which source type answers each (code, official docs, papers, web).",
    "2. Prefer primary sources: official docs, source code at a pinned version, the paper itself.",
    "3. Follow each strong lead one step further to its origin; a claim seen only in a summary stays unverified.",
    "4. Check claims that sources disagree on before using them.",
    "5. Answer with the recommendation first, then the evidence, with a link or file:line for each material claim.",
  ].join("\n"),
  "structural-search": [
    "1. Search by syntax (ast-grep patterns, language server references) when text search would match comments, strings or look-alikes.",
    "2. Start with one exact pattern, check a few hits by hand, then widen.",
    "3. For a rewrite, preview the matches before applying, then run the tests.",
  ].join("\n"),
  "lit-humanizer": [
    "1. Keep the writer's meaning, facts, numbers, names and stated uncertainty exactly.",
    "2. Remove template scaffolding: status labels, stacked disclaimers, chatbot closers, filler transitions.",
    "3. Say what something is before its caveat, and give each caveat once.",
    "4. Match the writer's register and language; read the result aloud in your head for rhythm.",
  ].join("\n"),
  "lit-crucible": [
    "1. Before planning, restate the goal, scope, non-goals and the evidence that would prove it done.",
    "2. Look for the risks a first plan misses: data loss, hidden coupling, compatibility, rollback, security.",
    "3. For each risk name the check that would catch it (a test, a dry run, a backup).",
    "4. Keep only constraints backed by a file, a command or the user's words, and carry them into the plan.",
  ].join("\n"),
});

/** The inlined cores for a plan's companions, in plan order, within the total byte budget. */
export const coresFor = (ids) => {
  const out = [];
  let used = 0;
  for (const id of ids) {
    const core = SKILL_CORES[id];
    if (!core) continue;
    const block = `Core of ${id}:\n${core}`;
    const size = Buffer.byteLength(block, "utf8");
    if (used + size > CORES_MAX_BYTES) break;
    out.push(block);
    used += size;
  }
  return out;
};
