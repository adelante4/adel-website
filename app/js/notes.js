// Turns sound into notes for any instrument: plucked, struck, blown, bowed or sung. Pure code.
//
// The ear of the metronome (ear.js) finds plucks to the millisecond, but a saxophone that slurs has no pluck. So this
// reads the pitch all the time, and a note begins when a new pitch holds, or when the ear hears the same one struck again.
import { detectPitch, hzToMidi } from "../../assets/js/metronome/pitch.js?v=20270102d";

/**
 * @param {{ rate: number, low?: number, onNote: (n: { t: number, midi: number, end: number|null }) => void }} o
 *   `low`: the lowest note of the instrument (midi). `onNote` gets a note when it begins; its `end` is filled in later.
 */
export function createNotes({ rate, low = 40, onNote }) {
  const size = low < 38 ? 4096 : 2048;
  const hop = 512;
  const fmin = 440 * 2 ** ((Math.max(24, low - 2) - 69) / 12);
  let buf = new Float32Array(0);
  let at = 0; // the frame of buf[0] on the audio clock
  let cand = null; // a pitch that may become a note: { midi, since, n }
  let note = null; // the note that sounds: { t, midi, end }
  let quiet = 0;
  let floor = 1e-7;
  let struck = []; // starts that the ear heard
  let level = 0;
  let pitch = null;

  function frame(t) {
    let e = 0;
    for (let i = size - 1024; i < size; i++) e += buf[i] ** 2;
    e /= 1024;
    floor = Math.min(floor * 1.002, Math.max(1e-8, e));
    level = 10 * Math.log10(e + 1e-12);
    const loud = e > Math.max(2e-6, floor * 12);
    const p = loud ? detectPitch(buf, rate, { start: 0, length: size, fmin, fmax: 1700 }) : null;
    const clear = p && p.clarity > 0.82;
    pitch = clear ? hzToMidi(p.hz) : null;
    if (!clear) {
      cand = null;
      if (note && ++quiet > 5) (note.end = t), (note = null);
      return;
    }
    quiet = 0;
    const m = Math.round(pitch);
    if (note && m === note.midi) {
      cand = null;
      const again = struck.find((s) => s > note.t + 0.11 && s <= t);
      if (again) begin(m, again);
      return;
    }
    if (cand && cand.midi === m) cand.n++;
    else cand = { midi: m, since: t - size / rate / 2, n: 1 };
    // A jump of an octave is often the detector and not the player, so it must hold longer.
    const need = note && Math.abs(m - note.midi) % 12 === 0 ? 8 : 4;
    if (cand.n >= need) {
      const near = struck.filter((s) => Math.abs(s - cand.since) < 0.09).at(-1);
      begin(m, near ?? cand.since);
    }
  }
  function begin(midi, t) {
    if (note) note.end = Math.max(note.t, t);
    struck = struck.filter((s) => s > t + 0.02);
    note = { t, midi, end: null };
    cand = null;
    onNote(note);
  }

  return {
    /** A piece of sound, and the audio-clock frame of its first sample. */
    push(x, start) {
      if (!buf.length || Math.abs(at + buf.length - start) > 64) {
        buf = new Float32Array(0);
        at = start;
      }
      const all = new Float32Array(buf.length + x.length);
      all.set(buf);
      all.set(x, buf.length);
      buf = all;
      while (buf.length >= size) {
        frame((at + size) / rate);
        buf = buf.slice(hop);
        at += hop;
      }
    },
    /** The ear heard something struck at this time. */
    strike(t) {
      struck.push(t);
      if (struck.length > 12) struck.shift();
    },
    get state() {
      return { level, pitch, note: note?.midi ?? null };
    },
  };
}
