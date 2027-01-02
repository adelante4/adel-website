// What the app remembers, and the rules for days, points and levels. Pure code: the day comes from outside.

export const KEY = "sitin.v1";
const DAY = /^\d{4}-\d\d-\d\d$/;
const serial = (day) => Math.round(Date.parse(`${day}T00:00:00Z`) / 86400000);
const isDay = (d) => typeof d === "string" && DAY.test(d) && !Number.isNaN(serial(d));
export const dayBack = (day, n) => new Date((serial(day) - n) * 86400000).toISOString().slice(0, 10);
export const daysBetween = (a, b) => serial(b) - serial(a);
/** Today, by the clock of the person, as "2027-01-02". */
export const today = (now = new Date()) => `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}-${String(now.getDate()).padStart(2, "0")}`;

export const GOALS = [5, 10, 20, 30];
export const LEVELS = [
  { id: "new", name: "I am new to jazz", more: "I can play some notes and maybe a few chords.", pace: 0.6 },
  { id: "some", name: "I know some jazz", more: "I can read a chord chart but I get lost when I solo.", pace: 0.75 },
  { id: "plays", name: "I play standards", more: "I solo over changes and want to do it better.", pace: 0.9 },
];

export function fresh() {
  return { v: 1, profile: null, days: {}, tracks: {}, skills: {}, pace: {}, own: [], current: "", takes: [], licence: "", trial: "", settings: { input: "", free: false, hinted: false, reminded: false, staff: null, big: false, names: true, sounds: true, theme: "" } };
}
const num = (x, lo, hi, or) => (typeof x === "number" && Number.isFinite(x) ? Math.max(lo, Math.min(hi, x)) : or);
const obj = (x) => (x && typeof x === "object" && !Array.isArray(x) ? x : {});
const str = (x, max = 80) => (typeof x === "string" ? x.slice(0, max) : "");

/** What is kept on the device, read with care: a damaged part is left out and the rest stays. */
export function clean(raw) {
  const out = fresh();
  const r = obj(raw);
  const p = obj(r.profile);
  if (p.instrument) out.profile = { instrument: str(p.instrument), level: LEVELS.some((l) => l.id === p.level) ? p.level : "some", goal: GOALS.includes(p.goal) ? p.goal : 10, since: isDay(p.since) ? p.since : today() };
  for (const [d, v] of Object.entries(obj(r.days))) if (isDay(d)) out.days[d] = { xp: num(v?.xp, 0, 1e5, 0), sec: num(v?.sec, 0, 86400, 0), tracks: num(v?.tracks, 0, 500, 0) };
  for (const [id, v] of Object.entries(obj(r.tracks))) if (v) out.tracks[str(id)] = { stars: Math.round(num(v.stars, 0, 3, 0)), best: num(v.best, 0, 1, 0), times: num(v.times, 0, 1e5, 1), last: isDay(v.last) ? v.last : today(), own: v.own === true };
  for (const [id, v] of Object.entries(obj(r.skills))) if (v) out.skills[str(id)] = { h: num(v.h, 0.5, 120, 1), last: isDay(v.last) ? v.last : today(), n: num(v.n, 0, 1e6, 0), avg: num(v.avg, 0, 1, 0) };
  for (const [id, v] of Object.entries(obj(r.pace))) out.pace[str(id)] = num(v, 0.4, 1.2, 0.75);
  if (Array.isArray(r.own)) out.own = r.own.filter((t) => t && str(t.id) && Array.isArray(t.form) && t.form.length && t.form.every((b) => Array.isArray(b) && b.every((c) => typeof c === "string"))).slice(0, 200).map((t) => ({ id: str(t.id), name: str(t.name) || "My tune", key: str(t.key, 4) || "C", band: str(t.band) || "swing", bpm: num(t.bpm, 40, 320, 120), kinds: Object.fromEntries(Object.entries(obj(t.kinds)).filter(([, k]) => typeof k === "string").slice(0, 64).map(([c, k]) => [str(c, 10), str(k, 12)])), typed: Array.isArray(t.typed) ? t.typed.slice(0, 64).map((b) => (Array.isArray(b) ? b.slice(0, 2).map((k) => str(k, 12)) : [])) : undefined, form: t.form.slice(0, 64).map((b) => b.slice(0, 2).map((c) => str(c, 10))) }));
  out.current = str(r.current);
  if (Array.isArray(r.takes)) out.takes = r.takes.filter((t) => t && str(t.id) && isDay(t.day)).slice(-60).map((t) => ({ id: str(t.id), tune: str(t.tune), name: str(t.name), day: t.day, sec: num(t.sec, 0, 3600, 0), sound: t.sound === true, inside: num(t.inside, 0, 1, 0), bpm: num(t.bpm, 0, 400, 0) }));
  out.licence = str(r.licence, 600);
  out.trial = isDay(r.trial) ? r.trial : "";
  const s = obj(r.settings);
  out.settings = { input: ["mic", "midi", "screen"].includes(s.input) ? s.input : "", free: s.free === true, hinted: s.hinted === true, reminded: s.reminded === true, staff: typeof s.staff === "boolean" ? s.staff : null, big: s.big === true, names: s.names !== false, sounds: s.sounds !== false, theme: ["light", "dark"].includes(s.theme) ? s.theme : "" };
  return out;
}

/** Practice is done: it goes to the day. */
export function practised(state, day, { xp = 0, sec = 0, track = false }) {
  const d = state.days[day] ?? { xp: 0, sec: 0, tracks: 0 };
  return { ...state, days: { ...state.days, [day]: { xp: d.xp + xp, sec: d.sec + sec, tracks: d.tracks + (track ? 1 : 0) } } };
}

export const starsFor = (score) => (score >= 0.95 ? 3 : score >= 0.8 ? 2 : score >= 0.5 ? 1 : 0);
/** Points of a track: for finishing it, and more for playing it well. Points only come from practice. */
export const pointsFor = (score) => 10 + Math.round(20 * score);

/** A track is over. Stars never go down. `least`: the stars for playing it to the end, 1 in the first week of a tune. */
export function finished(state, id, score, day, least = 0) {
  const was = state.tracks[id] ?? { stars: 0, best: 0, times: 0 };
  const stars = Math.max(least, starsFor(score));
  return { ...state, tracks: { ...state.tracks, [id]: { stars: Math.max(was.stars, stars), best: Math.max(was.best, score), times: was.times + 1, last: day, own: was.own ?? false } } };
}
/** The player says "I know this": the track is done without stars. */
export const known = (state, ids, day) => ({ ...state, tracks: { ...Object.fromEntries(ids.filter((id) => !state.tracks[id]).map((id) => [id, { stars: 0, best: 0, times: 0, last: day, own: true }])), ...state.tracks } });
export const isDone = (state, id) => Boolean(state.tracks[id] && (state.tracks[id].stars > 0 || state.tracks[id].own));

/** Two days off in a month keep the run alive. Life happens, and a run that breaks makes people quit. */
export const REST = 2;
/** Days in a row up to today: { n, rest (days off left this month), today (is there practice today) }. */
export function streak(days, day) {
  const on = new Set(Object.entries(days).filter(([, v]) => v.xp > 0).map(([d]) => serial(d)));
  const now = serial(day);
  const month = (at) => new Date(at * 86400000).toISOString().slice(0, 7);
  const spent = {};
  let n = 0;
  let best = 0;
  if (on.size) {
    for (let at = Math.min(...on); at <= now; at++) {
      if (on.has(at)) best = Math.max(best, ++n);
      else if (n && at < now) {
        const m = month(at);
        if ((spent[m] ?? 0) < REST) spent[m] = (spent[m] ?? 0) + 1;
        else {
          n = 0;
        }
      }
    }
  }
  return { n, best, rest: REST - (spent[month(now)] ?? 0), today: on.has(now) };
}
/** The last seven days, oldest first. */
export const week = (days, day) =>
  [6, 5, 4, 3, 2, 1, 0].map((back) => {
    const d = dayBack(day, back);
    return { day: d, letter: "SMTWTFS"[new Date(`${d}T00:00:00Z`).getUTCDay()], on: (days[d]?.xp ?? 0) > 0, sec: days[d]?.sec ?? 0 };
  });

/** Levels, named like the life of a player. */
export const RANKS = [
  [0, "Listener"], [60, "First rehearsal"], [200, "Sitting in"], [500, "Regular"], [1000, "Sideplayer"], [2000, "Soloist"], [4000, "Bandleader"], [8000, "Local legend"],
];
export const xpOf = (state) => Object.values(state.days).reduce((n, d) => n + d.xp, 0);
export function rank(xp) {
  const i = RANKS.findLastIndex(([from]) => xp >= from);
  const next = RANKS[i + 1] ?? null;
  return { name: RANKS[i][1], from: RANKS[i][0], next: next?.[1] ?? "", to: next?.[0] ?? RANKS[i][0], left: next ? next[0] - xp : 0 };
}

// ---- what sticks ----
/** A skill was used. It sticks longer after a good time and comes back tomorrow after a bad one. */
export function used(state, id, score, day) {
  const was = state.skills[id];
  const good = score >= 0.8;
  const gap = was ? daysBetween(was.last, day) : 0;
  const h = !was ? (good ? 2 : 1) : good ? (gap > 0 ? Math.min(60, was.h * 2) : was.h) : Math.max(1, was.h / 2);
  return { ...state, skills: { ...state.skills, [id]: { h, last: day, n: (was?.n ?? 0) + 1, avg: was ? was.avg * 0.7 + score * 0.3 : score } } };
}
/** How well a skill sits today, 0 to 1: how good it was, faded by the days since. */
export const strength = (s, day) => s.avg * 2 ** (-Math.max(0, daysBetween(s.last, day) - s.h) / (4 * s.h));
/** What the page of the player shows: a skill is full only when it held for some days, not after one good evening. */
export const proven = (s, day) => strength(s, day) * Math.min(1, 0.35 + s.h / 16);
/** Skills that are due, the weakest first. */
export const due = (state, day) =>
  Object.entries(state.skills).filter(([, s]) => daysBetween(s.last, day) >= s.h || (s.avg < 0.6 && daysBetween(s.last, day) >= 1)).sort((a, b) => strength(a[1], day) - strength(b[1], day)).map(([id]) => id);

/** The tempo of a tune moves with the player: up after a good run, down after a hard one. A share of the tune's own tempo. */
export const paceOf = (state, tune) => state.pace[tune] ?? LEVELS.find((l) => l.id === state.profile?.level)?.pace ?? 0.75;
export function paced(state, tune, score) {
  const p = paceOf(state, tune);
  const next = score >= 0.9 ? p + 0.05 : score < 0.5 ? p - 0.1 : p;
  return { ...state, pace: { ...state.pace, [tune]: Math.round(Math.max(0.45, Math.min(1.1, next)) * 100) / 100 } };
}
