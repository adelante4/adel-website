// The band under a solo: reads the bar lines and chords kept for a solo, and says what piano, bass and drums play and when. Pure code.
// The bar lines follow the player on the record, so the band speeds up and slows down with the solo.
import { bandEvents, routeEvents } from "../metronome/transport.js?v=20261225u";
import { flattenForm } from "../metronome/position.js?v=20261225u";
import { grooveMeter } from "../metronome/groove.js?v=20261225u";
import { transposeChord } from "../metronome/chords.js?v=20261225u";

/** The ways the band can play. `straight` makes the eighths even. */
export const FEELS = [
  { id: "swing", name: "Swing", groove: "jazz", kit: "bebop", bass: "walking", comp: "mixed" },
  { id: "two", name: "Swing, bass in two", groove: "jazz", kit: "bebop", bass: "twofeel", comp: "mixed" },
  { id: "ballad", name: "Ballad", groove: "brushes", kit: "rusty", bass: "ballad", comp: "on1" },
  { id: "even", name: "Even eighths", groove: "jazz", kit: "bebop", bass: "twofeel", comp: "charleston", straight: true },
  { id: "bossa", name: "Bossa", groove: "bossa", kit: "hands", bass: "bossa", comp: "bossa" },
  { id: "funk", name: "Funk", groove: "funk", kit: "swirly", bass: "funk", comp: "push" },
  { id: "waltz", name: "Waltz", groove: "waltz", kit: "bebop", bass: "twofeel", comp: "charleston" },
  { id: "five", name: "Five", groove: "five4", kit: "bebop", bass: "walking", comp: "charleston" },
];
export const SOUNDS = { keys: "upright", bass: "doublebass" };
const fits = (beats) => (f) => grooveMeter(f.groove)[0] === beats;
/** The feels that a meter has. A meter with no drum pattern of its own gets piano and bass only. */
export const feelsFor = (beats) => (FEELS.some(fits(beats)) ? FEELS.filter(fits(beats)) : [{ ...FEELS[0], name: "Piano and bass", groove: "off" }]);
export const feelOf = (chart, id) => { const all = feelsFor(chart.beats); return all.find((f) => f.id === id) ?? all.find((f) => f.id === chart.feel) ?? all[0]; };

/**
 * The chart of a solo from what is kept in changes.json, on the clock of the page. Null when the notes run at another speed than
 * the file that the bar lines were made for. `solo` is what readSolo gives.
 * Gives { title, player, beats, feel, bpm, bars: [{ t, n, chords }], end }. A chord is null where nothing is played.
 */
export function chartOf(kept, solo) {
  if (!kept || !solo.notes.length || Math.abs(solo.span * 1000 - kept.span) > Math.max(60, kept.span * 0.003)) return null;
  let t = solo.notes[0].t + kept.from / 1000, chords = [null];
  const long = kept.bars.split(" ").map(Number);
  const bars = kept.chords.split("|").map((text, i) => {
    const [, n, names] = /^(?:(\d+):)?(.*)$/.exec(text);
    chords = names ? names.split(" ").map((c) => (c === "-" ? null : c)) : chords.slice(-1);
    const bar = { t, n: Number(n ?? kept.beats), chords };
    t += long[i] / 1000;
    return bar;
  });
  const beats = bars.reduce((s, b) => s + b.n, 0);
  return { title: kept.title, player: kept.player, beats: kept.beats, feel: kept.feel, bars, end: t, bpm: (beats * 60) / (t - bars[0].t) };
}

/** The time of a beat, counted from the first bar with the same number of beats in every bar. A short bar ends early. */
export function clockOf(chart) {
  const { bars, beats, end } = chart;
  return (beat) => {
    const i = Math.max(0, Math.min(bars.length - 1, Math.floor(beat / beats))), b = bars[i], next = bars[i + 1]?.t ?? end;
    const into = (beat - i * beats) / b.n, last = i === bars.length - 1;
    return b.t + (next - b.t) * (last ? into : Math.min(1, into));
  };
}

/** What the band plays under the whole solo: [{ t, len, part, ... }] in order, ready for audio.play. Same chart, same music. */
export function backing(chart, feelId) {
  const feel = feelOf(chart, feelId), { bars, beats } = chart;
  // A silent bar still needs a chord to count on: the one that comes next.
  let next = bars.flatMap((b) => b.chords).findLast(Boolean) ?? "C";
  const form = [...bars].reverse().map((b) => [...b.chords].reverse().map((c) => (next = c ?? next)).reverse()).reverse();
  const silent = flattenForm(bars.map((b) => b.chords), beats).map((s) => s.chord === null);
  const setup = {
    pattern: { bpm: chart.bpm, beats, den: 4, swing: feel.straight ? 0.501 : 0.5, humanize: 0.15, seed: 7 }, // 0.5 leaves the swing to the drums
    practice: { gap: null, trade: 0, countIn: 1, ladder: null },
    harmony: { on: true, form, comp: feel.comp, sound: SOUNDS.keys },
    bass: { on: true, style: feel.bass, sound: SOUNDS.bass },
    groove: { style: feel.groove, kit: feel.kit, intensity: 0.4, fills: true, pocket: true },
  };
  // The band counts one silent bar in, so a first note that comes a touch early is not lost.
  const clock = clockOf(chart), band = bandEvents(setup, beats * 0.9, (bars.length + 1) * beats, (beat) => clock(beat - beats));
  const heard = (e) => { const beat = e.beat - beats, i = Math.max(0, Math.floor(beat / beats + 1e-9)); return i < bars.length && beat - i * beats < bars[i].n; };
  const played = { clicks: [], chords: band.chords.filter((e) => !silent[e.slot]), bass: band.bass.filter((e) => !silent[e.slot]), drums: band.drums };
  return routeEvents(played, setup).filter((e) => heard(e) && e.time > 0).map(({ time, seconds, ...e }) => ({ ...e, t: time, len: seconds ?? 0.5 })).sort((x, y) => x.t - y.t);
}

/** The chord changes as { t, name }, moved by a number of semitones. "" stands for no chord. */
export function changes(chart, semis = 0) {
  const clock = clockOf(chart), slots = flattenForm(chart.bars.map((b) => b.chords), chart.beats), out = [];
  for (const s of slots) {
    const name = s.chord ? transposeChord(s.chord, semis).replace(/maj$/, "") : "";
    if (name !== (out.at(-1)?.name ?? "")) out.push({ t: clock(s.bar * chart.beats + s.start), name });
  }
  return out;
}
/** The chord at a time and the next one, from the list that changes() gives. */
export function chordAt(list, t) {
  let i = -1;
  while (i + 1 < list.length && list[i + 1].t <= t + 1e-4) i++;
  return { now: list[i]?.name ?? "", next: list.slice(i + 1).find((c) => c.name)?.name ?? "" };
}
