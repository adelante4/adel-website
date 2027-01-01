// "Practice for X minutes" in Chops: which drills come up, for how long, and when a drill comes back. Pure: no page, no sound.
//
// The log is { "halfstep.0": { day: "2027-01-01", level: 2 } }: a drill, the day it was last practiced, and how often in a row it went well.
import { DRILLS, PER_TRICK } from "./practice-drills.js";

export const MINUTES = [5, 10, 20, 30];
/** Days until a drill comes back, by level. "Not yet" is level 0. */
export const GAPS = [1, 2, 4, 8, 16, 32];

const DAY = /^\d{4}-\d\d-\d\d$/;
const number = (day) => Math.round(Date.parse(`${day}T00:00:00Z`) / 86400000);
export const daysBetween = (from, to) => number(to) - number(from);
export const keyOf = (id, i) => `${id}.${i}`;

/** What is kept on the device, read with care. */
export function cleanLog(raw) {
  const out = {};
  if (!raw || typeof raw !== "object") return out;
  for (const [key, v] of Object.entries(raw)) {
    const [id, i] = key.split(".");
    if (!Object.hasOwn(DRILLS, id) || !["0", "1", "2"].includes(i) || !DAY.test(v?.day) || Number.isNaN(number(v.day))) continue;
    out[key] = { day: v.day, level: Math.min(GAPS.length - 1, Math.max(0, Math.floor(Number(v.level)) || 0)) };
  }
  return out;
}

/** The log after a drill. Good moves it up a level, so it stays away longer. A second time on one day moves nothing up. */
export function logged(log, { id, i }, good, day) {
  const before = log[keyOf(id, i)];
  const level = !good ? 0 : !before ? 1 : before.day === day ? Math.max(1, before.level) : Math.min(GAPS.length - 1, before.level + 1);
  return { ...log, [keyOf(id, i)]: { day, level } };
}

/** The drills that should come back today, the one that waits longest first. A tick from before the log counts as level 1. */
export function dueOn(day, log, done) {
  const out = [];
  for (const id of Object.keys(DRILLS)) for (let i = 0; i < PER_TRICK; i++) {
    const tick = done[id]?.[i];
    const entry = log[keyOf(id, i)] ?? (tick ? { day: tick === true ? "2026-12-26" : tick, level: 1 } : null);
    if (!entry) continue;
    const late = daysBetween(entry.day, day) - GAPS[entry.level];
    if (late >= 0) out.push({ id, i, late });
  }
  return out.sort((a, b) => b.late - a.late);
}

// What a session is made of, and the minutes for each step.
const SHAPES = {
  5: [["again", 2], ["new", 3]],
  10: [["again", 3], ["new", 4], ["other", 3]],
  20: [["warmup", 3], ["again", 4], ["new", 5], ["other", 4], ["song", 4]],
  30: [["warmup", 4], ["again", 5], ["new", 6], ["other", 5], ["again", 5], ["song", 5]],
};
export const WHY = { again: "It's time for this one again", new: "New", other: "Something else, to mix it up", warmup: "To warm up", song: "Now a song" };
const partOf = (id) => DRILLS[id].part ?? "trick";
// The first key has to be there before the twelve keys, and the twelve keys before the song.
const nextOf = (id, seen, fine) => {
  const i = [0, 1, 2].find((k) => !seen(id, k));
  return i === undefined || (i && !fine(id, i - 1)) ? null : i;
};

/**
 * The drills for a session: [{ id, i, minutes, why }]. No exercise comes twice.
 *   path  the ids in the order the book teaches them
 */
export function plan(minutes, { done = {}, log = {}, path, day }) {
  const seen = (id, i) => Boolean(done[id]?.[i] || log[keyOf(id, i)]);
  const fine = (id, i) => Boolean(done[id]?.[i] || log[keyOf(id, i)]?.level);
  const used = new Set();
  const due = dueOn(day, log, done);
  const fresh = (ok) => { for (const id of path) { const i = used.has(id) || !ok(id) ? null : nextOf(id, seen, fine); if (i !== null) return { id, i }; } return null; };
  // When everything of a kind is done, the one that was practiced longest ago comes again.
  const oldest = (ok, i = 0) => path.filter((id) => !used.has(id) && ok(id)).map((id) => ({ id, i, day: log[keyOf(id, i)]?.day ?? "" })).sort((a, b) => (a.day < b.day ? -1 : a.day > b.day ? 1 : 0))[0];
  const find = {
    again: () => due.find((d) => !used.has(d.id)),
    new: () => fresh((id) => partOf(id) === "trick" || partOf(id) === "notes"),
    other: () => fresh((id) => ["comping", "ears"].includes(partOf(id))) ?? oldest((id) => ["comping", "ears"].includes(partOf(id))),
    warmup: () => fresh((id) => partOf(id) === "warmup") ?? oldest((id) => partOf(id) === "warmup"),
    // The song of an exercise that is in the fingers already, or else the song of an exercise in Songs, the one that waited longest.
    song: () => {
      const id = path.find((x) => !used.has(x) && fine(x, 0) && !seen(x, 2));
      return id ? { id, i: 2 } : oldest((x) => partOf(x) === "songs", 2);
    },
  };
  return SHAPES[minutes].map(([kind, time]) => {
    const hit = find[kind]();
    const step = hit ?? fresh(() => true) ?? oldest(() => true);
    used.add(step.id);
    return { id: step.id, i: step.i, minutes: time, why: hit ? kind : seen(step.id, step.i) ? "again" : "new" };
  });
}

/** The days with practice, kept short. */
export const withDay = (days, day) => [...new Set([...days, day])].sort().slice(-400);
export const cleanDays = (raw) => (Array.isArray(raw) ? [...new Set(raw.filter((d) => DAY.test(d) && !Number.isNaN(number(d))))].sort() : []);
/** Days in a row up to today. Today is still open, so yesterday keeps the row alive. */
export function inARow(days, day) {
  const all = new Set(days.map(number));
  let at = number(day);
  if (!all.has(at)) at--;
  let n = 0;
  while (all.has(at)) { n++; at--; }
  return n;
}
/** The last seven days, oldest first: { letter, on }. */
export const week = (days, day) => [6, 5, 4, 3, 2, 1, 0].map((back) => {
  const n = number(day) - back;
  return { letter: "TFSSMTW"[((n % 7) + 7) % 7], on: days.some((d) => number(d) === n) };
});
export const clock = (seconds) => `${Math.floor(Math.max(0, seconds) / 60)}:${String(Math.max(0, seconds) % 60).padStart(2, "0")}`;
