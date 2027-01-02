// The path to learn a tune: its steps, when a step is passed, and the days in a row. Pure code.
import { formPosition } from "../metronome/position.js?v=20270102b";

/** Week 1 of every tune: know the song. Each step opens in the song, at #song/step. */
export const STEPS = [
  { id: "listen", name: "Listen", does: "Hear three players play the tune." },
  { id: "melody", name: "The melody", does: "Sing it, then find it on the neck by ear." },
  { id: "form", name: "The form", does: "Hear where each part starts, with the chart hidden." },
  { id: "roots", name: "The roots", does: "Be the bass player: the root of every chord, in time." },
];
/** The weeks after this one. They are not built yet, and the page says so. */
export const LATER = ["Week 2: hear the changes", "Week 3: make it yours", "Week 4: play the gig"];

/** The tunes with a path. `records` are the ones to hear in step 1. */
export const TUNES = {
  "my-autumn-leaves": {
    name: "Autumn Leaves",
    records: [
      { id: "cannonball", who: "Cannonball Adderley with Miles Davis", record: "Somethin' Else", year: 1958, ear: "Miles plays the melody. Sing along with it." },
      { id: "evans", who: "Bill Evans Trio", record: "Portrait in Jazz", year: 1960, ear: "Piano, bass and drums answer each other. Keep your place in the form." },
      { id: "hall", who: "Jim Hall and Ron Carter", record: "Alone Together", year: 1972, ear: "Only guitar and bass. Follow the bass from root to root." },
    ],
  },
};
export const FIRST = "my-autumn-leaves";

const DAY = /^\d{4}-\d\d-\d\d$/;
const number = (day) => Math.round(Date.parse(`${day}T00:00:00Z`) / 86400000);
const isDay = (d) => typeof d === "string" && DAY.test(d) && !Number.isNaN(number(d));
const ids = new Set(STEPS.map((s) => s.id));

/** What is kept on the device, read with care: { days, tunes: { song: { passed: { step: { day, by } }, heard: [record] } } }. `by` is "ear", or "me" when the person said so. */
export function cleanPath(raw) {
  const out = { days: [], tunes: {} };
  if (!raw || typeof raw !== "object") return out;
  if (Array.isArray(raw.days)) out.days = [...new Set(raw.days.filter(isDay))].sort();
  for (const [song, t] of Object.entries(raw.tunes ?? {})) {
    if (!Object.hasOwn(TUNES, song) || !t || typeof t !== "object") continue;
    const passed = {};
    for (const [step, v] of Object.entries(t.passed ?? {})) if (ids.has(step) && isDay(v?.day)) passed[step] = { day: v.day, by: v.by === "ear" ? "ear" : "me" };
    const known = new Set(TUNES[song].records.map((r) => r.id));
    out.tunes[song] = { passed, heard: Array.isArray(t.heard) ? [...new Set(t.heard.filter((r) => known.has(r)))] : [] };
  }
  return out;
}
export const tuneOf = (path, song) => path.tunes[song] ?? { passed: {}, heard: [] };

/** The step that comes now: the first one that is not passed. Null when the week is done. */
export const nextStep = (path, song) => STEPS.find((s) => !tuneOf(path, song).passed[s.id]) ?? null;

/** A day with practice. A step that did not pass yet counts too. */
export const practised = (path, day) => ({ ...path, days: [...new Set([...path.days, day])].sort().slice(-800) });

/** A step is passed. It keeps its first day, and what the page heard counts more than a word. */
export function pass(path, song, step, day, by) {
  const t = tuneOf(path, song);
  const was = t.passed[step];
  const now = { day: was?.day ?? day, by: was?.by === "ear" ? "ear" : by };
  return practised({ ...path, tunes: { ...path.tunes, [song]: { ...t, passed: { ...t.passed, [step]: now } } } }, day);
}
/** A record is heard, or not. */
export function hear(path, song, record, on) {
  const t = tuneOf(path, song);
  return { ...path, tunes: { ...path.tunes, [song]: { ...t, heard: on ? [...new Set([...t.heard, record])] : t.heard.filter((r) => r !== record) } } };
}

/** Days off in a month that do not break the row. */
export const FREE = 2;
/**
 * Days in a row up to today: { n, free }. `n` counts the days with practice, `free` the days off that are left this month.
 * One day off more than that, and the row starts again. Today is still open.
 */
export function streak(days, day) {
  const all = new Set(days.filter(isDay).map(number));
  const month = (at) => new Date(at * 86400000).toISOString().slice(0, 7);
  const today = number(day);
  const spent = new Map(); // the days off, by month
  let n = 0;
  for (let at = Math.min(today, ...all); at <= today; at++) {
    if (all.has(at)) n++;
    else if (n && at < today) {
      const off = spent.get(month(at)) ?? 0;
      if (off < FREE) spent.set(month(at), off + 1);
      else n = 0;
    }
  }
  return { n, free: FREE - (spent.get(month(today)) ?? 0) };
}
/** The last seven days, oldest first: { letter, day, on }. */
export const week = (days, day) =>
  [6, 5, 4, 3, 2, 1, 0].map((back) => {
    const n = number(day) - back;
    return { letter: "TFSSMTW"[((n % 7) + 7) % 7], day: new Date(n * 86400000).toISOString().slice(0, 10), on: days.some((d) => isDay(d) && number(d) === n) };
  });

/** Four of five chords have their root: the step is passed. */
export const ENOUGH = 0.8;
/**
 * One time through the form, a root on each chord. For each chord the note that starts nearest to it counts, from half a
 * beat before it to just under a beat after it. In which octave does not matter. `end` is the beat where the band stopped.
 * @param {{ beat: number, midi: number }[]} notes  @param {{ form: string[][], beats: number, countIn?: number, rootOf: (chord: string) => number, end?: number }} at
 * @returns {{ chords: { bar: number, chord: string, right: boolean, played: number|null, reached: boolean }[], right: number, passed: boolean, heard: number }}
 */
export function checkRoots(notes, { form, beats, countIn = 0, rootOf, end = Infinity }) {
  const chords = formPosition(form, beats, countIn).slots.map((s) => {
    const start = (countIn + s.bar) * beats + s.start;
    const near = notes.filter((n) => n.beat >= start - 0.5 && n.beat < start + 0.9).sort((a, b) => Math.abs(a.beat - start) - Math.abs(b.beat - start))[0];
    const played = near ? ((Math.round(near.midi) % 12) + 12) % 12 : null;
    return { bar: s.bar, chord: s.chord, right: played === rootOf(s.chord), played, reached: start + 0.9 < end };
  });
  const right = chords.filter((c) => c.right).length;
  return { chords, right, passed: right >= ENOUGH * chords.length, heard: chords.filter((c) => c.played !== null).length };
}

/** "3", "3 and 5", "3, 5 and 9" */
export const listed = (all) => (all.length < 2 ? all.join("") : `${all.slice(0, -1).join(", ")} and ${all.at(-1)}`);
