import assert from "node:assert/strict";
import test from "node:test";

import { composeBand, rowText } from "../plugins/litclaude/lib/mod/frame.mjs";
import { textWidth } from "../plugins/litclaude/lib/mod/layout.mjs";
import { settledSample } from "../plugins/litclaude/lib/mod/timeline.mjs";
import { buildBandModel } from "../plugins/litclaude/lib/mod/view.mjs";

// HUD rules for the LIT card at every width the card can be asked to draw: it never overflows the terminal, every row is
// exactly as wide as the card, the corners close the frame, there is one badge, and the same holds with the basic glyph
// set that stands in for the icon font.
const NOW = 10_000_000;
const idle = { ignition: null, work: null, completedWorkIds: [], goal: null, autoloop: null, litPlan: null, probe: null, handoff: null };
const goal = {
  objective: "ship the card",
  status: "active",
  autoloop: false,
  criteria: [1, 2, 3, 4, 5].map((n) => ({ id: `C${n}`, description: `criterion ${n}`, status: n < 3 ? "pass" : "pending", attempts: 0, lastAt: null })),
  blockers: [],
  lastCheckpoint: null,
  createdAt: 1,
};
const working = { ...idle, ignition: { discipline: "lit-loop", at: NOW - 1000 }, goal };
const usage = { context: { percent: 42 }, rateLimits: [{ kind: "seven_day", percentUsed: 12 }, { kind: "five_hour", percentUsed: 31 }] };
const skills = ["lit-loop", "lit-docx", "lit-pptx"].map((id, index) => ({ id, at: NOW - 100 - index, state: "current" }));
// The looks that redraw the card's edges too: the club ring (an invited, idle card) and the rewind rainbow (lit-adhd).
const models = {
  working: buildBandModel({ snapshot: working, now: NOW, isWorking: true, usage, git: "main", skills }),
  idle: buildBandModel({ snapshot: idle, now: NOW }),
  club: buildBandModel({ snapshot: idle, now: NOW, club: true, invitedBy: "friend" }),
  rewind: buildBandModel({ snapshot: { ...idle, ignition: { discipline: "lit-rewind", at: NOW - 1000 } }, now: NOW, isWorking: true, usage, git: "main" }),
};

test("the LIT card closes its frame, fits the terminal and draws one badge at every width, in every glyph set", () => {
  const problems = [];
  for (const [name, model] of Object.entries(models)) {
    for (const glyphs of ["basic", "round", "nerd"]) {
      for (let columns = 12; columns <= 130; columns += 1) {
        const frame = composeBand(model, settledSample(model), { columns, glyphs, accent: "#5fd7ff" });
        const where = `${name}/${glyphs}/${columns}`;
        const texts = frame.rows.map(rowText);
        if (frame.width > columns) problems.push(`${where}: the card is ${frame.width} wide in a ${columns}-column terminal`);
        for (const [index, text] of texts.entries()) {
          if (textWidth(text) !== frame.width) problems.push(`${where}: row ${index} is ${textWidth(text)} cells, the card is ${frame.width}`);
        }
        const top = [...texts[0]];
        const bottom = [...texts.at(-1)];
        if (top[0] !== "╭" || top.at(-1) !== "╮") problems.push(`${where}: the top edge ends ${JSON.stringify(top[0])} ... ${JSON.stringify(top.at(-1))}`);
        if (bottom[0] !== "╰" || bottom.at(-1) !== "╯") problems.push(`${where}: the bottom edge ends ${JSON.stringify(bottom[0])} ... ${JSON.stringify(bottom.at(-1))}`);
        const badges = texts.join("\n").split("🔥").length - 1;
        if (badges !== 1) problems.push(`${where}: ${badges} badges`);
        const open = texts.slice(1, -1).filter((text) => [...text][0] !== "│" || [...text].at(-1) !== "│");
        if (open.length > 0) problems.push(`${where}: ${open.length} body row(s) without both side rules`);
      }
    }
  }
  assert.deepEqual(Object.values(models).map((model) => model.look), [null, null, "club", "rewind"], "the four models really are the four looks");
  assert.deepEqual(problems.slice(0, 12), [], `${problems.length} problem(s)`);
});
