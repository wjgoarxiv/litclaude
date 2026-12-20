// The fire words Claude Code shows while it works, in place of its own ("Pondering…"), through its native
// `spinnerVerbs` setting. Only a list LitClaude wrote is ever changed or removed: `record` (LitClaude's
// settings entry) keeps a copy of it, so a list the user set, before or after, stays theirs.

import { readLitConfigKey, writeLitConfigKey } from "./mark.mjs";

export const SPINNER_MODES = Object.freeze(["on", "off"]);
export const FIRE_VERBS = Object.freeze([
  "Igniting", "Kindling", "Sparking", "Smoldering", "Blazing", "Burning", "Combusting", "Flaring", "Flaming",
  "Flickering", "Stoking", "Glowing", "Crackling", "Scorching", "Searing", "Charring", "Torching", "Roasting",
  "Incinerating", "Preheating", "Superheating", "Autoigniting", "Deflagrating", "Oxidizing", "Pyrolyzing",
  "Catching fire", "Fanning the flames", "Feeding the fire", "Striking a match", "Lighting the fuse",
  "Raking the embers", "Burning bright",
].map((verb) => `🔥 ${verb.toUpperCase()}`));

export const readSpinnerMode = (litHome) => (readLitConfigKey(litHome, "spinner") === "off" ? "off" : "on");
export const writeSpinnerMode = (litHome, mode) => writeLitConfigKey(litHome, "spinner", mode);

const isOurs = (settings, record) => record.spinnerVerbs !== undefined && JSON.stringify(settings.spinnerVerbs) === JSON.stringify(record.spinnerVerbs);

/** Writes the fire words; `user` when `settings` holds a list LitClaude did not write, which is left alone. */
export const applySpinnerVerbs = (settings, record) => {
  if (settings.spinnerVerbs !== undefined && !isOurs(settings, record)) return "user";
  settings.spinnerVerbs = { mode: "replace", verbs: [...FIRE_VERBS] };
  record.spinnerVerbs = structuredClone(settings.spinnerVerbs);
  return "on";
};

export const removeSpinnerVerbs = (settings, record) => {
  if (isOurs(settings, record)) delete settings.spinnerVerbs;
  delete record.spinnerVerbs;
  return "off";
};
