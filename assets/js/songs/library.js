// The songs of the Songs page: one list from every source, the search, and the songs that a person adds. Pure code.
import { TOP_100 } from "../metronome/top100.js?v=20270102d";
import { STANDARDS, MY_STANDARDS } from "../metronome/standards.js?v=20270102d";
import { analyze } from "../metronome/analysis.js?v=20270102d";
import { defaultState, normalizeHarmony, decodeShare, encodeShare } from "../metronome/share.js?v=20270102d";
import { applyBand, loadChart, setMeter } from "../metronome/edits.js?v=20270102d";
import { BAND_STYLES } from "../metronome/bands.js?v=20270102d";
import { SCALE_IDS } from "../metronome/scales.js?v=20270102d";
import { clampBpm } from "../metronome/tempo.js?v=20270102d";
import { transposeChord, parseChord, PRESETS } from "../metronome/chords.js?v=20270102d";

/** Letters and digits only, so "round midnight" finds "'Round Midnight". Letters of any script stay. */
export const plain = (s) => s.toLowerCase().normalize("NFD").replace(/\p{M}/gu, "").replace(/&/g, " and ").replace(/[^\p{L}\p{N} ]/gu, "").replace(/ +/g, " ").trim();

// Two sources can write one title in two ways: "Girl From Ipanema, The" and "The Girl from Ipanema".
const ALIAS = { "cherokee indian love song": "cherokee", "i got rhythm changes": "i got rhythm" };
const same = (title) => {
  const k = plain(title.replace(/\([^)]*\)/g, " ")).replace(/\b(the|a|an)\b/g, " ").replace(/ +/g, " ").trim() || plain(title);
  return ALIAS[k] ?? k;
};
const turned = (title) => title.replace(/^(.*), (The|A|An)$/i, "$2 $1");

/** "3. Autumn Leaves (Gm, 32)" to its name and its key. */
function named(text) {
  const m = /^(?:\d+\. )?(.*?)(?: \(([^()]*)\))?$/.exec(text);
  const key = /^[A-G][#b]?m?(?=,|$)/.exec(m[2] ?? "")?.[0] ?? "";
  return { name: m[1], key };
}

const ownSongs = (() => {
  const out = PRESETS.map((t) => ({ id: `basic-${t.id}`, name: t.name, key: analyze(t.form).key.name, beats: 4, den: 4, form: t.form, full: null, style: "", bpm: 0, by: "", group: "basic", cut: false }));
  const seen = new Set();
  const take = (list, group) => {
    for (const t of list) {
      const { name, key } = named(t.name);
      if (seen.has(same(name))) continue;
      seen.add(same(name));
      out.push({ id: t.id, name, key: key || analyze(t.form).key.name, beats: t.beats ?? 4, den: 4, form: t.form, full: null, style: "", bpm: 0, by: "", group, cut: /first 64/.test(t.name) });
    }
  };
  take(MY_STANDARDS, "mine");
  take(TOP_100, "more");
  take(STANDARDS, "more");
  return out;
})();

/** Everything the page can show, in alphabetical order. A song that a person adds replaces the one with the same title. */
export function allSongs(added = [], saved = []) {
  const byTitle = new Map(ownSongs.map((s) => [same(s.name), s]));
  for (const a of added) {
    const old = byTitle.get(same(a.name));
    byTitle.set(same(a.name), { ...a, id: old?.id ?? a.id, name: old?.name ?? a.name, group: old?.group ?? "added" });
  }
  const own = saved.map((p) => ({ id: p.id, name: p.name, key: analyze(p.form).key.name, beats: p.beats, den: 4, form: p.form, full: null, style: "", bpm: 0, by: "", group: "saved", cut: false }));
  return [...byTitle.values(), ...own].sort((a, b) => plain(a.name).localeCompare(plain(b.name)));
}

/** The song on this page for a tune of the library: the same tune can be there under another id. */
export function songFor(id, songs) {
  const t = [...MY_STANDARDS, ...TOP_100, ...STANDARDS].find((x) => x.id === id);
  return songs.find((s) => s.id === id) ?? (t && songs.find((s) => same(s.name) === same(named(t.name).name))) ?? null;
}

/** The songs that hold every word of the search. Titles that start with it come first. */
export function search(songs, text) {
  const words = plain(text).split(" ").filter(Boolean);
  if (!words.length) return [];
  const start = words.join(" ");
  const rank = (s) => (plain(s.name).startsWith(start) ? 0 : ` ${plain(s.name)}`.includes(` ${start}`) ? 1 : 2);
  return songs.filter((s) => { const t = plain(`${s.name} ${s.by}`); return words.every((w) => t.includes(w)); }).sort((a, b) => rank(a) - rank(b));
}

const CHORD = /^[A-G][^\s|]{0,14}$/;
const line = (x, max) => (typeof x === "string" ? x.trim().slice(0, max) : "");

/** Drops anything in the saved songs that is not a usable song. */
export function cleanAdded(raw) {
  if (!Array.isArray(raw)) return [];
  return raw.flatMap((r) => {
    if (!r || !line(r.name, 80) || !/^[\w-]{1,120}$/.test(r.id) || !Array.isArray(r.form) || !r.form.length) return [];
    const form = normalizeHarmony({ form: r.form }).form;
    const good = Array.isArray(r.full) && r.full.length === form.length && r.full.every((b) => Array.isArray(b) && b.length > 0 && b.length <= 4 && b.every((c) => typeof c === "string" && CHORD.test(c)));
    return [{
      id: r.id, name: line(r.name, 80), by: line(r.by, 80), key: /^[A-G][#b]?m?$/.test(r.key) ? r.key : analyze(form).key.name, style: line(r.style, 60),
      beats: Number.isInteger(r.beats) && r.beats > 0 && r.beats <= 16 ? r.beats : 4, den: r.den === 8 ? 8 : 4, bpm: r.bpm >= 30 && r.bpm <= 400 ? Math.round(r.bpm) : 0,
      form, full: good ? r.full : null, cut: r.cut === true,
    }];
  });
}

const slug = (name) => plain(name).normalize("NFD").replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 60);
/** A name for the address, the same every time, also for a title in another script. */
function idOf(name) {
  const s = slug(name);
  let h = 7;
  for (const c of same(name)) h = (Math.imul(h, 31) + c.codePointAt(0)) >>> 0;
  return `ir-${s ? `${s}-` : ""}${h.toString(36)}`;
}

/** Puts the songs of an iReal Pro link with the ones added before. A song with the same title is replaced. */
export function addSongs(added, songs) {
  const out = new Map(added.map((a) => [same(a.name), a]));
  const before = new Set([...out.keys()]);
  const now = new Set();
  for (const s of songs) {
    const name = turned(s.title);
    const [beats, den] = s.den === 2 ? [s.beats * 2, 4] : [s.beats, s.den]; // cut time is counted in four
    now.add(same(name));
    const key = s.key.replace(/-$/, "m");
    out.set(same(name), ...cleanAdded([{ id: idOf(name), name, by: s.composer, key, style: s.style, beats, den, bpm: s.bpm, form: s.form, full: s.full, cut: s.truncated }]));
  }
  return { added: [...out.values()].filter(Boolean), fresh: [...now].filter((k) => !before.has(k)).length, again: [...now].filter((k) => before.has(k)).length };
}

const object = (x) => (x && typeof x === "object" && !Array.isArray(x) ? x : {});
const level = (x, d) => (typeof x === "number" && x >= 0 && x <= 1 ? x : d);

/** What a person chose for one song: its whole setup without the chords, the band it came from, a chart changed by hand, and a scale for a chord ("G7") or for a kind of chord ("*7"). */
function cleanChoice(raw) {
  const r = object(raw);
  const out = {};
  if (Number.isFinite(r.bpm)) out.bpm = clampBpm(r.bpm);
  if (BAND_STYLES.some((b) => b.id === r.band)) out.band = r.band;
  if (typeof r.setup === "string" && decodeShare(r.setup)) out.setup = r.setup;
  if (typeof r.groove === "string") out.groove = line(r.groove, 20);
  if (object(r.chart).form) {
    const [c] = cleanAdded([{ id: "chart", name: "chart", form: r.chart.form, full: r.chart.full }]);
    if (c) out.chart = { form: c.form, full: c.full };
  }
  const scales = Object.entries(object(r.scales)).filter(([c, id]) => (c[0] === "*" || parseChord(c)) && SCALE_IDS.includes(id));
  if (scales.length) out.scales = Object.fromEntries(scales);
  return out;
}

/** The jazz bands had the upright piano before store version 2. A setup kept since then gets the grand piano that they have now. */
function withGrand(choice) {
  const s = choice.setup && decodeShare(choice.setup);
  if (!s || s.harmony.sound !== "upright" || s.groove.kit !== "bebop") return choice;
  s.harmony.sound = "grand";
  return { ...choice, setup: encodeShare(s) };
}

/** What the page remembers: the songs added, the ones opened last, the key and the choices of each song, and the mix of the band. */
export function cleanStore(raw) {
  const r = object(raw);
  const on = object(r.on);
  const mix = object(r.mix);
  const now = r.version === 2 ? (c) => c : withGrand;
  const ids = (list) => (Array.isArray(list) ? list.filter((x) => typeof x === "string").slice(0, 12) : []);
  return {
    version: 2,
    added: cleanAdded(r.added),
    recent: ids(r.recent),
    shift: Object.fromEntries(Object.entries(object(r.shift)).filter(([, n]) => Number.isInteger(n) && n > 0 && n < 12)),
    songs: Object.fromEntries(Object.entries(object(r.songs)).map(([id, c]) => [id, now(cleanChoice(c))]).filter(([, c]) => Object.keys(c).length)),
    on: { chords: on.chords !== false, bass: on.bass !== false, drums: on.drums !== false },
    mix: { chords: level(mix.chords, 0.7), bass: level(mix.bass, 0.7), groove: level(mix.groove, 0.7) },
    view: VIEWS.includes(r.view) ? r.view : "arpeggio",
  };
}
/** A setup and the chords that go with it. */
export const withForm = (setup, form) => ({ ...setup, harmony: { ...setup.harmony, form: form.map((bar) => [...bar]) } });
export const VIEWS = ["arpeggio", "scale", "guide", "voicing", "function"];

/** The band that fits a song, by the style on its chart and its meter. */
export function bandFor(song) {
  const s = song.style.toLowerCase();
  const id = song.beats === 3 && song.den === 4 ? "waltz" : song.beats === 5 && song.den === 4 ? "five4" : /bossa|samba|latin|afro|cuban|cha cha|mambo|calypso|even 8/.test(s) ? "bossa" : /ballad|slow/.test(s) ? "ballad" : /funk|r ?& ?b|soul|rock|pop/.test(s) ? "funk" : /shuffle/.test(s) ? "shuffle" : "swing";
  return BAND_STYLES.find((b) => b.id === id);
}

/** The bands that can play a song: the ones in its meter. */
export const bandsOf = (song) => BAND_STYLES.filter((b) => b.meter[0] === song.beats && b.meter[1] === song.den);

/** The setup in which the band plays a song the first time: its chords in a key, a band that fits it, and its tempo. */
export function bandSetup(song, { shift = 0, band = "", bpm = 0 } = {}) {
  const form = song.form.map((bar) => bar.map((c) => transposeChord(c, shift)));
  const style = bandsOf(song).find((b) => b.id === band) ?? bandFor(song);
  let { setup } = applyBand(defaultState(), style);
  setup = loadChart(setup, { form, beats: style.meter[1] === 4 ? style.meter[0] : 0 }).setup;
  if (song.beats !== style.meter[0] || song.den !== style.meter[1]) {
    setup = setMeter(setup, `${song.beats}/${song.den}`)?.setup ?? setup;
    setup.groove.style = "off"; // no groove for this meter: piano and bass
  }
  if (bpm || (song.bpm && !band)) setup.pattern.bpm = clampBpm(bpm || song.bpm);
  return setup;
}
