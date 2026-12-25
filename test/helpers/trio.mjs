// A made-up piano trio solo, laid out as in the Jazz Trio Database: a piano in two hands, the beats, and the facts. The music is invented.
import { midiFile } from "./midi.mjs";

// The changes of Autumn Leaves in G minor, bar by bar, from any fake book: chord tones from the root up, as pitch classes.
const II = [0, 3, 7, 10], M = [0, 4, 7, 11], H = [0, 3, 6, 10];
const on = (root, tones) => tones.map((t) => (root + t) % 12);
const D7 = on(2, [0, 4, 7, 10]), Cm = on(0, II), F7 = on(5, [0, 4, 7, 10]), Bb = on(10, M), Eb = on(3, M), Am = on(9, H), Gm = on(7, II);
const A = [Cm, F7, Bb, Eb, Am, D7, Gm, Gm];
export const LEAVES = [...A, ...A, Am, D7, Gm, Gm, Cm, F7, Bb, Eb, Am, D7, Gm, [Gm[0], Gm[1], Gm[2]], Am, D7, Gm, Gm];

/** One solo of `bars` bars at `beat` seconds a beat, from bar `first` of the form (0 is the first), `up` semitones above G minor. */
export function trioSolo({ bars = 40, beat = 0.5, first = 0, up = 0, start = 0.4 } = {}) {
  const notes = [], line = [], tick = (t) => Math.round(t * 960), low = (pc, from) => from + ((pc - from) % 12 + 12) % 12;
  const beats = [",beats,piano,bass,drums,metre_auto"];
  for (let b = 0; b < bars; b++) {
    const chord = LEAVES[(first + b) % 32].map((p) => (p + up) % 12), t0 = start + b * 4 * beat;
    for (let k = 0; k < 4; k++) {
      beats.push(`${b * 4 + k},${(t0 + k * beat).toFixed(2)},,,,${k + 1}.0`);
      const midi = low(chord[[0, 1, 2, 3][(k + b) % 4] % chord.length], 67);
      notes.push([tick(t0 + k * beat), tick(beat * 0.9), midi, 84]); line.push(midi);
    }
    // The left hand: third and seventh, between two notes of the melody.
    for (const p of chord.slice(1)) notes.push([tick(t0 + 1.5 * beat), tick(beat * 0.4), low(p, 48), 60]);
  }
  return { midi: Buffer.from(midiFile({ tracks: [{ name: "", channel: 0, notes }] })), beats: beats.join("\n") + "\n", line };
}
/** The files of one solo in the zip. NaN is in the real files too, although JSON does not have it. */
export const trioFiles = (id, title, player, year, solo) => ({
  [`trio/${id}/metadata.json`]: `{"track_name": "${title}", "album_name": "Invented", "recording_year": "${year}", "pianist": "${player}", "time_signature": 4, "rating_mix": NaN}`,
  [`trio/${id}/beats.csv`]: solo.beats,
  [`trio/${id}/piano_midi.mid`]: solo.midi,
});
