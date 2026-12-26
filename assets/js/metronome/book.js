// The lick book: the licks you saved, how each one goes in each key, and what to practise today. Pure code, plus
// loading and saving on this device.
//
// A lick is { id, name, over, beats, bpm, notes: [{ beat, dur, midi, string? }], due, gap, ease, step, keys, use }.
//   over   its chords, bar by bar, like a form
//   due, gap, ease, step   when to play it again (spaced repetition): the day, the days between, and the rung
//   keys   for each key (0 to 11): [times it came out, times you tried, fastest tempo it came out at]
//   use    whether the page calls for it when the band plays
// The book is { licks, days, calls, knock }: `days` are the days you practised, `calls` how often the page calls for a lick.
import { textToForm, formToText } from "./mine.js?v=20261226a";
import { keyOf, CYCLE } from "./places.js?v=20261226a";

const STORE = "adelLickBook";
export const CALLS = [0, 1, 2, "all"];
export const MAX_NOTES = 64;
const pc = (n) => ((n % 12) + 12) % 12;
const clamp = (x, lo, hi) => Math.min(hi, Math.max(lo, x));
const number = (x, fallback) => (Number.isFinite(x) ? x : fallback);

// ---- days ----
export const localDay = (d = new Date()) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
export function addDays(day, n) {
  const [y, m, d] = day.split("-").map(Number);
  return localDay(new Date(y, m - 1, d + n, 12));
}
const isDay = (x) => typeof x === "string" && /^\d{4}-\d\d-\d\d$/.test(x);

/** Days in a row. One missed day in each seven days does not break the row. */
export function streak(days, today) {
  const done = new Set(days);
  let count = 0;
  let sinceMiss = 7;
  for (let d = done.has(today) ? today : addDays(today, -1); ; d = addDays(d, -1)) {
    if (done.has(d)) {
      count++;
      sinceMiss++;
    } else if (sinceMiss >= 7 && done.has(addDays(d, -1))) sinceMiss = 0;
    else return count;
  }
}

// ---- the data ----
export const emptyBook = () => ({ licks: [], days: [], calls: 2, knock: true });

function cleanLick(raw, today) {
  if (!raw || typeof raw.id !== "string" || !Array.isArray(raw.over) || !Array.isArray(raw.notes)) return null;
  const over = textToForm(formToText(raw.over.filter((b) => Array.isArray(b) && b.length)));
  if (!("form" in over)) return null;
  const notes = raw.notes
    .filter((n) => n && Number.isFinite(n.midi) && Number.isFinite(n.beat))
    .slice(0, MAX_NOTES)
    .map((n) => ({ beat: n.beat, dur: clamp(number(n.dur, 0.5), 0.05, 16), midi: Math.round(n.midi), ...(Number.isInteger(n.string) ? { string: clamp(n.string, 0, 5) } : {}) }));
  if (notes.length < 2) return null;
  const keys = {};
  for (const [k, v] of Object.entries(raw.keys ?? {})) {
    if (Number(k) >= 0 && Number(k) < 12 && Array.isArray(v)) keys[Number(k)] = [0, 1, 2].map((i) => Math.max(0, Math.round(number(v[i], 0))));
  }
  return {
    id: raw.id,
    name: String(raw.name ?? "Lick").slice(0, 60),
    over: over.form,
    beats: clamp(Math.round(number(raw.beats, 4)), 2, 12),
    bpm: clamp(Math.round(number(raw.bpm, 120)), 40, 300),
    notes,
    due: isDay(raw.due) ? raw.due : today,
    gap: Math.max(0, Math.round(number(raw.gap, 0))),
    ease: clamp(number(raw.ease, 2.3), 1.3, 3.5),
    step: Math.max(0, Math.round(number(raw.step, 0))),
    keys,
    use: raw.use !== false,
  };
}

/** Drops anything that is not usable, so an old or broken save never stops the page. */
export function cleanBook(raw, today = localDay()) {
  const book = emptyBook();
  if (!raw || typeof raw !== "object") return book;
  if (Array.isArray(raw.licks)) book.licks = raw.licks.map((l) => cleanLick(l, today)).filter(Boolean);
  if (Array.isArray(raw.days)) book.days = [...new Set(raw.days.filter(isDay))].sort().slice(-400);
  if (CALLS.includes(raw.calls)) book.calls = raw.calls;
  if (typeof raw.knock === "boolean") book.knock = raw.knock;
  return book;
}

export function loadBook() {
  try {
    return cleanBook(JSON.parse(localStorage.getItem(STORE) ?? "null"));
  } catch {
    return emptyBook();
  }
}

export function storeBook(book) {
  try {
    localStorage.setItem(STORE, JSON.stringify(book));
    return true;
  } catch {
    return false;
  }
}

/** A name nobody uses yet: "Lick 3". */
export function freeName(book) {
  const taken = new Set(book.licks.map((l) => l.name));
  let n = book.licks.length + 1;
  while (taken.has(`Lick ${n}`)) n++;
  return `Lick ${n}`;
}

/** The book with one more lick. It is due today. */
export function withLick(book, { name, over, beats = 4, bpm = 120, notes }, today = localDay()) {
  const id = `lick-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;
  const lick = cleanLick({ id, name: name?.trim() || freeName(book), over, beats, bpm, notes, due: today }, today);
  return lick ? { ...book, licks: [...book.licks, lick] } : book;
}

// ---- a lick from another page ----
const sameNotes = (a, b) => a.length === b.length && a.every((n, i) => n.midi === b[i].midi && Math.abs(n.beat - b[i].beat) < 0.01);
/** The lick of the book that has this name and these notes, if there is one. */
export const twinOf = (book, lick) => book.licks.find((l) => l.name === lick.name && sameNotes(l.notes, lick.notes)) ?? null;

/** A lick as the text of a link: metronome.html?lick=... */
export function lickToLink({ name, over, beats, bpm, notes }) {
  const text = JSON.stringify({ name, over, beats, bpm, notes: notes.map(({ beat, dur, midi }) => ({ beat, dur, midi })) });
  return btoa(text).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}
/** The lick in the text of a link, as withLick takes it, or null if it cannot be read. */
export function lickFromLink(text) {
  try {
    if (typeof text !== "string" || !text || text.length > 6000) return null;
    const b64 = text.replace(/-/g, "+").replace(/_/g, "/");
    const raw = JSON.parse(atob(b64 + "=".repeat((4 - (b64.length % 4)) % 4)));
    if (!raw || typeof raw.name !== "string" || !raw.name.trim()) return null;
    const lick = cleanLick({ ...raw, id: "link" }, localDay());
    return lick && { name: lick.name, over: lick.over, beats: lick.beats, bpm: lick.bpm, notes: lick.notes };
  } catch {
    return null;
  }
}

/** The book with one lick changed: `patch` is a few fields, such as { name } or { use }. */
export const withChange = (book, id, patch) => change(book, id, (l) => cleanLick({ ...l, ...patch }, l.due) ?? l);
const change = (book, id, f) => ({ ...book, licks: book.licks.map((l) => (l.id === id ? f(l) : l)) });
export const withoutLick = (book, id) => ({ ...book, licks: book.licks.filter((l) => l.id !== id) });
export const withDay = (book, today = localDay()) => (book.days.includes(today) ? book : { ...book, days: [...book.days, today].sort().slice(-400) });

// ---- keys ----
/** The twelve keys in fourths: [{key, yes, tries, bpm}]. */
export const keyCells = (lick) =>
  CYCLE.map((key) => {
    const [yes, tries, bpm] = lick.keys[key] ?? [0, 0, 0];
    return { key, yes, tries, bpm };
  });

/** Adds what happened in one take: `yes` of `tries` came out, `shift` semitones from the key of the lick. */
export function withResult(book, { lickId, shift, yes, tries, bpm }) {
  return change(book, lickId, (l) => {
    const key = pc(keyOf(l) + shift);
    const [y, t, b] = l.keys[key] ?? [0, 0, 0];
    return { ...l, keys: { ...l.keys, [key]: [y + yes, t + tries, yes ? Math.max(b, Math.round(bpm)) : b] } };
  });
}

// ---- when to play it again ----
/** Slow first, then faster, then the other keys in fourths. */
export function rung(lick) {
  const speeds = [0.5, 0.75, 1];
  const share = speeds[lick.step] ?? 1;
  const up = lick.step < speeds.length ? 0 : (lick.step - speeds.length + 1) * 5;
  return { bpm: Math.max(40, Math.round(lick.bpm * share)), key: pc(keyOf(lick) + up), share };
}

/** The rung a take was on: in the first key a faster tempo skips the slow rungs. */
export function rungOf(lick, key, bpm) {
  if (key !== keyOf(lick)) return lick.step;
  const reached = [0.5, 0.75, 1].filter((share) => bpm >= Math.round(lick.bpm * share) - 1).length - 1;
  return Math.max(lick.step, reached);
}

/** 0 not yet: again today. 1 almost: the same rung, a little later. 2 yes: the next rung, much later. */
export function withGrade(book, id, ok, today = localDay(), step = null) {
  return change(book, id, (l) => {
    if (ok === 0) return { ...l, due: today, gap: 0, ease: Math.max(1.3, l.ease - 0.2), step: Math.max(0, l.step - 1) };
    const ease = ok === 1 ? Math.max(1.3, l.ease - 0.1) : l.ease;
    const gap = l.gap === 0 ? 1 : Math.max(l.gap + 1, Math.round(l.gap * (ok === 1 ? 1.2 : ease)));
    return { ...l, ease, gap, due: addDays(today, gap), step: ok === 2 ? Math.max(l.step, step ?? 0) + 1 : l.step };
  });
}

/**
 * What to practise now: the lick that has waited longest, at its rung. With nothing due, a key that did not come out
 * yet, and then a new key next to one you have. Null when every lick is in all keys, or the book is empty.
 * @returns {{lick:object, key:number, bpm:number, why:"due"|"again"|"new"}|null}
 */
export function nextUp(book, today = localDay()) {
  const due = book.licks.filter((l) => l.due <= today).sort((a, b) => (a.due < b.due ? -1 : a.due > b.due ? 1 : 0))[0];
  if (due) return { lick: due, ...rung(due), why: "due" };
  const rows = book.licks.map((lick) => ({ lick, cells: keyCells(lick) }));
  for (const { lick, cells } of rows) {
    const c = cells.find((x) => x.tries && !x.yes);
    if (c) return { lick, key: c.key, bpm: Math.max(40, Math.round(lick.bpm * 0.75)), why: "again" };
  }
  const own = rows.map((r) => ({ ...r, n: r.cells.filter((c) => c.yes).length })).filter((r) => r.n < 12).sort((a, b) => a.n - b.n)[0];
  if (!own) return null;
  const at = own.cells.findIndex((c, i) => !c.yes && own.cells[(i + 11) % 12].yes);
  return { lick: own.lick, key: at < 0 ? keyOf(own.lick) : own.cells[at].key, bpm: own.lick.bpm, why: "new" };
}
