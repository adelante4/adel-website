// Plays the band under a solo, with the same sounds as the metronome's band, into the player's own volume and limiter. Browser only.
import { createAudio } from "../metronome/audio.js?v=20261226a";

/** `ctx` is the player's audio context, `out` the node to play into. */
export function createBacking(ctx, out) {
  const audio = createAudio({ context: ctx, live: true });
  audio.ensure();
  audio.output.disconnect();
  audio.output.connect(out);
  let events = [], ready = false, run = null, mix = { click: 0, chords: 0.6, bass: 0.6, groove: 0.6 }, wish = 0;

  const api = {
    get events() { return ready ? events : []; },
    /** What the band plays. Loads its sounds first; gives true when this list is the one that plays now. */
    async set(list) {
      const mine = ++wish;
      const of = (part) => list.find((e) => e.part === part);
      await audio.preloadBand({ keys: of("chords")?.sound, bass: of("bass")?.sound, kit: of("groove")?.kit });
      if (mine !== wish) return false;
      events = list; ready = true;
      return true;
    },
    setMix(m) { mix = { click: 0, ...m }; run?.setMix(mix); },
    /** Plays events at their `time` on the clock of the sound card, `pitch` semitones higher. */
    play(list, pitch) {
      if (!list.length) return;
      run ??= audio.createRun(mix);
      audio.play(run, list.map((e) => ({
        ...e, time: Math.max(ctx.currentTime, e.time - audio.chainDelay), // its own compressors hold it back
        ...(e.notes && { notes: e.notes.map((m) => m + pitch) }), ...(e.midi != null && { midi: e.midi + pitch }),
      })));
    },
    /** Ends what rings and takes back what has not begun. */
    hush() { run?.stop(); run = null; },
  };
  return api;
}
