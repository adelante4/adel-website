// How a guitarist plays a row of notes: how long each one is held, how it ends, which ones are slurred and how loud each one is. Pure code.
import { clamp, OPEN } from "./hands.js?v=20261225x";

const JOINED = 0.09; // seconds: a smaller hole between two notes is a breath of the file, not a rest
const TOGETHER = 0.02; // seconds: notes closer than this are one chord
const RING = 0.07, CUT = 0.014; // how fast a note dies: when the finger lifts, and when the same string plays the next note

/** The recorded guitar: every string up to this fret, one recording each. */
export const LAST = 22;
const exists = (open, fret) => fret >= 0 && fret <= LAST && !(open === 40 && fret === 9);

/**
 * Which recording plays a note on a string (0 is the high E), and by how many semitones it moves.
 * `again` takes the fret next to it, so a repeated note does not sound like a machine.
 */
export function recording(midi, s, again = false) {
  const open = OPEN[s], f = clamp(Math.round(midi) - open, 0, LAST), near = [f, f + 1, f - 1, f + 2, f - 2].filter((k) => exists(open, k));
  const fret = near[again ? 1 : 0];
  return { open, fret, shift: midi - open - fret };
}

/**
 * The touch of each note. `way` is the fingering of the notes (hands.js).
 * Gives { hold, ring, slur, gain, again }: seconds until the note begins to die, how fast it dies, whether the left hand sounds it without the pick,
 * its level, and whether it repeats the note before it and needs the other recording.
 */
export function touch(notes, way) {
  const mid = [...notes].map((n) => n.midi).sort((a, b) => a - b)[notes.length >> 1];
  let slurred = false, again = false;
  return notes.map((n, i) => {
    const last = notes[i - 1];
    let after = i + 1;
    while (after < notes.length && notes[after].t - n.t < TOGETHER) after++; // the notes of a chord do not end each other
    const gap = after < notes.length ? notes[after].t - n.t : Infinity, joined = gap - n.len < JOINED;
    // In a fast line every second note at most is a hammer-on or pull-off: same string, within the reach of the hand.
    slurred = !slurred && !!last && n.t - last.t >= TOGETHER && n.t - last.t < 0.17 && way[i].s === way[i - 1].s && last.midi !== n.midi && Math.abs(last.midi - n.midi) <= 4 && way[i].k > 0;
    again = !again && last?.midi === n.midi;
    return {
      again,
      hold: joined ? gap : n.len,
      ring: joined && way[after].s === way[i].s ? CUT : RING,
      slur: slurred,
      gain: (0.45 + 0.55 * (n.vel / 110) ** 1.3) * (slurred ? 0.82 : 1) * 10 ** (clamp((mid - n.midi) / 12, -2, 2) * 0.04),
    };
  });
}
