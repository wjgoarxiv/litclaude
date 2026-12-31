// How long the user's own work took on this computer, for the "usually 4-8 min" of the LIT card in Tern: the newest
// seconds of each workflow, and of a plan's row, in `<litHome>/tern/times.json`. Names and seconds only.
import { existsSync } from "node:fs";
import { dirname, join } from "node:path";

import { readJson, withLock, writeJson } from "./tern-pane-file.mjs";

const NEWEST = 20;
const ENOUGH = 5; // fewer say nothing about the next one
const SHORT = 10; // seconds; an answer that quick is not worth a guess
const LONG = 6 * 60 * 60; // a chat left alone at a question of its host
const KIND = /^[a-z][a-z-]{0,40}$/u;

const timesPath = (panePath) => join(dirname(panePath), "times.json");

const kindsOf = (path) => {
  const kinds = readJson(path)?.kinds;
  return kinds && typeof kinds === "object" ? Object.fromEntries(Object.entries(kinds).filter(([kind, all]) => KIND.test(kind) && Array.isArray(all) && all.every(Number.isFinite))) : {};
};

export const noteTime = (panePath, kind, took) => {
  if (!KIND.test(kind) || !(took >= SHORT && took <= LONG) || !existsSync(dirname(panePath))) return;
  const path = timesPath(panePath);
  withLock(path, () => {
    const kinds = kindsOf(path);
    writeJson(path, { version: 1, kinds: { ...kinds, [kind]: [...(kinds[kind] ?? []), Math.round(took)].slice(-NEWEST) } });
  });
};

/** From when to when the middle half of the known times lies, in seconds, or null while too few are known. */
export const usualTime = (panePath, kind) => {
  const all = [...(kindsOf(timesPath(panePath))[kind] ?? [])].sort((a, b) => a - b);
  return all.length < ENOUGH ? null : [all[Math.floor((all.length - 1) / 4)], all[Math.ceil(((all.length - 1) * 3) / 4)]];
};
