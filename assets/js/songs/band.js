// Plays the band under a song on the Songs page: start, stop, and where in the song the sound is now.
import { createAudio } from "../metronome/audio.js?v=20270101d";
import { createTransport, routeEvents, dueEvents } from "../metronome/transport.js?v=20270101d";
import { formPosition } from "../metronome/position.js?v=20270101d";

const AHEAD = 0.2; // seconds of sound queued ahead
const AHEAD_HIDDEN = 1.1; // a hidden tab runs its timers slowly

/**
 * @param {() => object} getSetup the setup to play. It is read all the time, so a change is heard at once.
 * @param {{ follow: (at: object|null) => void, state: (playing: boolean) => void, loading: (on: boolean) => void }} page
 */
export function createBand(getSetup, page) {
  const audio = createAudio();
  const transport = createTransport(getSetup);
  let run = null;
  let timer = 0;
  let raf = 0;
  let asked = 0; // a start that waits for its sounds is dropped when Stop comes first

  function warm() {
    const s = getSetup();
    return audio.preloadBand({ keys: s.harmony.on ? s.harmony.sound : null, bass: s.bass.on ? s.bass.sound : null, kit: s.groove.style !== "off" ? s.groove.kit : null });
  }
  function tick() {
    if (!run) return;
    if (audio.ctx.state === "suspended") audio.ctx.resume().catch(() => {});
    const now = audio.ctx.currentTime;
    audio.play(run, dueEvents(routeEvents(transport.pullAll(now, document.hidden ? AHEAD_HIDDEN : AHEAD), getSetup()), now));
  }
  function frame() {
    if (!run) return;
    const s = getSetup();
    const beat = transport.beatAt(audio.ctx.currentTime - audio.outputLatency() - audio.chainDelay);
    page.follow(formPosition(s.harmony.form, s.pattern.beats, s.practice.countIn).at(beat));
    raf = requestAnimationFrame(frame);
  }
  function halt() {
    asked++;
    clearInterval(timer);
    cancelAnimationFrame(raf);
    transport.stop();
    run?.stop();
    run = null;
  }
  return {
    get playing() {
      return run !== null;
    },
    async start() {
      halt();
      const mine = asked;
      page.state(true);
      const slow = setTimeout(() => page.loading(true), 250);
      try {
        await audio.resume();
        // The sounds load first, but a slow connection never holds the start for long.
        await Promise.race([Promise.all([audio.preload(getSetup().pattern.sound), warm()]), new Promise((r) => setTimeout(r, 2500))]);
      } finally {
        clearTimeout(slow);
        page.loading(false);
      }
      if (mine !== asked) return;
      const s = getSetup();
      run = audio.createRun(s.mix);
      run.setDust(s.groove.dust, s.mix.groove);
      transport.start(audio.ctx.currentTime, 0.08);
      timer = setInterval(tick, 25);
      tick();
      raf = requestAnimationFrame(frame);
    },
    stop() {
      halt();
      page.follow(null);
      page.state(false);
    },
    /** After a change of the setup while the band plays: new sounds load, and the tempo changes without a jump. */
    changed({ tempo = false } = {}) {
      if (!run) return;
      const s = getSetup();
      run.setMix(s.mix);
      run.setDust(s.groove.dust, s.mix.groove);
      warm().catch(() => {});
      if (tempo) transport.retempo();
    },
  };
}
