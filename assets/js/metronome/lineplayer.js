// Plays a line of notes, or a recording of one, while the band is stopped. One at a time. Browser only.
import { swingBeat } from "./groove.js?v=20261224c";

export function createLinePlayer({ audio, transport, notice }) {
  let stopNow = null;
  function stop() {
    if (stopNow) stopNow();
  }
  /** Runs `sound(run, t0)` and tells `onEnd` when it is over or stopped. */
  async function begin(seconds, sound, onEnd, onTime) {
    stop();
    if (transport.running) {
      notice("Stop the band to hear this.");
      onEnd?.();
      return;
    }
    const ctx = await audio.resume();
    stop();
    const run = audio.createRun({ click: 0, chords: 0.8, bass: 0, groove: 0 });
    const t0 = ctx.currentTime + 0.08;
    const end = sound(run, t0, ctx);
    const clock = onTime ? setInterval(() => onTime(ctx.currentTime - t0), 30) : null;
    const finish = () => {
      clearTimeout(timer);
      clearInterval(clock);
      stopNow = null;
      run.stop();
      end?.();
      onEnd?.();
    };
    const timer = setTimeout(finish, seconds * 1000);
    stopNow = finish;
  }
  return {
    stop,
    /** Notes as [{midi, beat, dur}]. `swing` as in the band. `onNote(i)` follows along. */
    play(notes, { bpm = 120, sound = "rhodes", swing = 0.5, onNote = null, onEnd = null } = {}) {
      const spb = 60 / bpm;
      const from = notes[0].beat;
      const at = notes.map((n) => (swingBeat(n.beat, swing) - swingBeat(from, swing)) * spb);
      const last = notes.length - 1;
      return begin(
        at[last] + 1.4,
        (run, t0) =>
          notes.forEach((n, i) => {
            const room = i < last ? at[i + 1] - at[i] : spb;
            audio.chord(run, t0 + at[i], [n.midi], Math.min(1.2, Math.max(0.12, Math.min(room, (n.dur ?? 9) * spb) * 0.95)), 0.8, sound);
          }),
        onEnd,
        onNote && ((t) => onNote(at.reduce((k, x, i) => (x <= t ? i : k), -1))),
      );
    },
    /** One chord, low to high, and then its top note again. */
    chord(notes, sound = "rhodes") {
      return begin(3.2, (run, t0) => {
        notes.forEach((m, i) => audio.chord(run, t0 + i * 0.16, [m], 2.2, 0.7, sound));
        audio.chord(run, t0 + notes.length * 0.16 + 0.5, [notes[notes.length - 1]], 1.6, 0.8, sound);
      });
    },
    /** A recording: samples at a rate. */
    recording(samples, rate, onEnd) {
      return begin(
        samples.length / rate + 0.2,
        (run, t0, ctx) => {
          const buf = ctx.createBuffer(1, samples.length, rate);
          buf.copyToChannel(samples, 0);
          const src = ctx.createBufferSource();
          src.buffer = buf;
          let peak = 0.05;
          for (const v of samples) peak = Math.max(peak, Math.abs(v));
          const g = ctx.createGain();
          g.gain.value = Math.min(8, 0.6 / peak);
          src.connect(g);
          g.connect(run.countOut);
          src.start(t0);
          return () => {
            try {
              src.stop();
            } catch {}
          };
        },
        onEnd,
      );
    },
  };
}
