// Web Audio side of the metronome: one context, one master chain, synthesized clicks.
//
// Clicks are made from a short oscillator burst with a quick pitch drop and an exponential
// decay, so there are no sample files to load. Each run gets its own gain node, which lets
// Stop silence clicks that are already queued.

const SOUNDS = {
  tock: {
    wave: "triangle",
    freq: { accent: 1500, beat: 1000, sub: 760 },
    decay: { accent: 0.06, beat: 0.05, sub: 0.035 },
    drop: 1.35,
  },
  wood: {
    wave: "sine",
    freq: { accent: 1900, beat: 1250, sub: 950 },
    decay: { accent: 0.035, beat: 0.03, sub: 0.022 },
    drop: 1.9,
  },
  soft: {
    wave: "sine",
    freq: { accent: 880, beat: 660, sub: 520 },
    decay: { accent: 0.1, beat: 0.085, sub: 0.06 },
    drop: 1.05,
  },
};

// Recorded hits (Versilian Community Sample Library, CC0). Each voice has three files.
import { rhodes, bass, bassSynth, deadNote, softClip, organ, pad, juno, drone, glass, supersaw, drum, makeNoise, makeImpulse, makeDust } from "./voices.js?v=20270102d";
import { createSampler } from "./sampler.js?v=20270102d";
import { KEYS, BASSES, trimOf, drumTrim, drumLevel } from "./instruments.js?v=20270102d";

const SYNTH_KEYS = new Set(["rhodes", "organ", "pad", "juno", "drone", "glass", "supersaw"]);
// Bass bus voicing; the makeup keeps the level where the per-sound trims were measured.
const BASS_MAKEUP = 0.37; // the compressor adds about 8.7 dB of its own makeup
const BASS_HARMONICS = 0.3;
const SYNTH_BASS = new Set(["round", "moog", "sub", "reese", "acid", "fmbass", "dub"]);
const SAMPLE_VOICES = ["woodblock", "claves", "log", "frame", "brake"];
const FILE = { woodblock: "wood", claves: "claves", log: "log", frame: "frame", brake: "brake" };
const KINDS = ["accent", "beat", "sub"];
const SAMPLE_DIR = new URL("../../audio/clicks/", import.meta.url);

/**
 * The last two nodes before the speakers: a compressor, then a fast limiter that keeps a full band from clipping.
 * Each one holds the sound back for a few ms, so it can see a peak before it comes.
 */
function masterChain(ctx) {
  const comp = ctx.createDynamicsCompressor();
  comp.threshold.value = -14;
  comp.ratio.value = 4;
  comp.attack.value = 0.003;
  comp.release.value = 0.15;
  const limiter = ctx.createDynamicsCompressor();
  limiter.threshold.value = -3;
  limiter.knee.value = 0;
  limiter.ratio.value = 20;
  limiter.attack.value = 0.001;
  limiter.release.value = 0.08;
  comp.connect(limiter);
  return { comp, limiter };
}

/** Seconds that masterChain holds the sound back: one tick is sent through it, in memory. */
async function measureChain(rate) {
  const ctx = new OfflineAudioContext(1, Math.round(rate * 0.1), rate);
  const { comp, limiter } = masterChain(ctx);
  const tick = ctx.createBufferSource();
  tick.buffer = ctx.createBuffer(1, 1, rate);
  tick.buffer.getChannelData(0)[0] = 0.05;
  tick.connect(comp);
  limiter.connect(ctx.destination);
  tick.start();
  const x = (await ctx.startRendering()).getChannelData(0);
  let at = 0;
  for (let i = 0; i < x.length; i++) if (Math.abs(x[i]) > Math.abs(x[at])) at = i;
  return at / rate;
}

/**
 * @param {{context?: BaseAudioContext, live?: boolean}} [options] pass an OfflineAudioContext to render to memory instead of playing.
 * `live` says that the context is one that plays, shared with another player.
 */
export function createAudio(options = {}) {
  let ctx = null;
  let master = null;
  let chainDelay = 0.012; // seconds from the time of a sound to when it leaves `output`; measured below
  let output = null; // the last node before the speakers: what a listener compares the microphone with
  let recording = false;
  let reverbIn = null;
  let noise = null;
  let dustBuf = null;
  let sampler = null;
  /** voice -> kind -> AudioBuffer, or a promise while loading */
  const buffers = new Map();

  function load(voice) {
    if (buffers.has(voice)) return buffers.get(voice);
    const done = Promise.all(
      KINDS.map(async (k) => {
        const res = await fetch(new URL(`${FILE[voice]}-${k}.wav`, SAMPLE_DIR));
        if (!res.ok) throw new Error("sample missing");
        return ctx.decodeAudioData(await res.arrayBuffer());
      }),
    ).then(
      (list) => buffers.set(voice, Object.fromEntries(KINDS.map((k, i) => [k, list[i]]))),
      () => buffers.set(voice, null), // fall back to the synthesized click
    );
    buffers.set(voice, done);
    return done;
  }

  // iPhones mute Web Audio while the ring switch is on silent. Declaring a "playback" session
  // (iOS 17+) or playing a silent <audio> element (older iOS) lets the sound through.
  let keepAlive = null;
  function unlockSilentSwitch() {
    try {
      if (navigator.audioSession) navigator.audioSession.type = recording ? "play-and-record" : "playback";
    } catch {}
    try {
      if (!keepAlive) {
        const n = 800;
        const buf = new Uint8Array(44 + n * 2);
        const v = new DataView(buf.buffer);
        const w = (o, t) => [...t].forEach((c, i) => v.setUint8(o + i, c.charCodeAt(0)));
        w(0, "RIFF"); v.setUint32(4, 36 + n * 2, true); w(8, "WAVEfmt "); v.setUint32(16, 16, true);
        v.setUint16(20, 1, true); v.setUint16(22, 1, true); v.setUint32(24, 8000, true);
        v.setUint32(28, 16000, true); v.setUint16(32, 2, true); v.setUint16(34, 16, true);
        w(36, "data"); v.setUint32(40, n * 2, true);
        keepAlive = new Audio(URL.createObjectURL(new Blob([buf], { type: "audio/wav" })));
        keepAlive.loop = true;
        keepAlive.volume = 0.01;
      }
      keepAlive.play().catch(() => {});
    } catch {}
  }

  /** A bus with a fixed trim in front of it, so each sound sits at the same loudness. */
  function via(run, bus, v) {
    if (v === 1) return run[bus];
    const key = `${bus}${v}`;
    let g = run.trims.get(key);
    if (!g) {
      g = ctx.createGain();
      g.gain.value = v;
      g.connect(run[bus]);
      run.trims.set(key, g);
    }
    return g;
  }

  function ensure() {
    if (ctx) return ctx;
    if (options.context) ctx = options.context;
    else {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) throw new Error("This browser has no Web Audio.");
      ctx = new AC({ latencyHint: "interactive" });
    }
    if (!options.context || options.live) measureChain(ctx.sampleRate).then((s) => (chainDelay = s), () => {});
    master = ctx.createGain();
    master.gain.value = 0.8;
    const { comp, limiter } = masterChain(ctx);
    master.connect(comp);
    limiter.connect(ctx.destination);
    output = limiter;
    // A small room shared by the piano and the drums.
    reverbIn = ctx.createGain();
    const room = ctx.createConvolver();
    room.buffer = makeImpulse(ctx);
    const roomOut = ctx.createGain();
    roomOut.gain.value = 0.55;
    reverbIn.connect(room);
    room.connect(roomOut);
    roomOut.connect(master);
    noise = makeNoise(ctx);
    sampler = createSampler(ctx);
    return ctx;
  }

  return {
    ensure,
    get ctx() {
      return ctx;
    },
    /** The node that feeds the speakers. */
    get output() {
      ensure();
      return output;
    },
    /** Tell the phone the microphone is in use, so it keeps playing through the speaker while recording. */
    setRecording(on) {
      recording = on;
      try {
        if (navigator.audioSession) navigator.audioSession.type = on ? "play-and-record" : "playback";
      } catch {}
    },
    /** Must be called from a click or key press the first time. */
    async resume() {
      ensure();
      unlockSilentSwitch();
      if (ctx.state !== "running") {
        // iOS can leave the context "suspended" or "interrupted"; try again before giving up.
        for (let i = 0; i < 3 && ctx.state !== "running"; i++) {
          await Promise.race([ctx.resume().catch(() => {}), new Promise((r) => setTimeout(r, 400))]);
        }
      }
      return ctx;
    },
    /** Start loading a voice's recordings. Safe to call often. Synth voices need nothing. */
    preload(sound) {
      if (!SAMPLE_VOICES.includes(sound)) return Promise.resolve();
      ensure();
      return load(sound);
    },
    /** Seconds between the time a sound is given and when it leaves `output`. The beat is heard this much late. */
    get chainDelay() {
      return chainDelay;
    },
    /** Seconds between a sound leaving `output` and reaching the speakers, as the browser reports it. */
    outputLatency() {
      return ctx ? (ctx.outputLatency || 0) + (ctx.baseLatency || 0) : 0;
    },
    /**
     * The buses for one run: click, chords and groove each have their own level, so Stop can
     * silence everything already queued and the mix can change while playing.
     */
    createRun(mix = { click: 0.7, chords: 0.7, bass: 0.7, groove: 0.7 }) {
      ensure();
      const run = ctx.createGain();
      run.connect(master);
      const clickBus = ctx.createGain();
      clickBus.connect(run);
      // Count-in clicks go here, past the click level, so the count-in is heard even when the click is off.
      const countBus = ctx.createGain();
      countBus.gain.value = 0.7;
      countBus.connect(run);
      // Piano: a soft low-pass tames the FM brightness before it reaches the mix.
      const chordBus = ctx.createGain();
      const chordTone = ctx.createBiquadFilter();
      chordTone.type = "lowpass";
      chordTone.frequency.value = 4200;
      chordBus.connect(chordTone);
      chordTone.connect(run);
      const chordSend = ctx.createGain();
      chordSend.gain.value = 0.22;
      chordTone.connect(chordSend);
      chordSend.connect(reverbIn);
      // Bass: the level control, then a gentle compressor so the notes sit even, plus a copy of the low end
      // pushed into soft clipping and filtered to the upper harmonics, so a small speaker can hear the pitch.
      const bassBus = ctx.createGain();
      const bassHp = ctx.createBiquadFilter();
      bassHp.type = "highpass";
      bassHp.frequency.value = 30;
      const bassComp = ctx.createDynamicsCompressor();
      bassComp.threshold.value = -24;
      bassComp.knee.value = 14;
      bassComp.ratio.value = 3;
      bassComp.attack.value = 0.008;
      bassComp.release.value = 0.16;
      const bassMake = ctx.createGain();
      bassMake.gain.value = BASS_MAKEUP;
      bassBus.connect(bassHp);
      bassHp.connect(bassComp);
      bassComp.connect(bassMake);
      bassMake.connect(run);
      const harmLo = ctx.createBiquadFilter();
      harmLo.type = "lowpass";
      harmLo.frequency.value = 260;
      const harmHi = ctx.createBiquadFilter();
      harmHi.type = "highpass";
      harmHi.frequency.value = 220;
      const harmGain = ctx.createGain();
      harmGain.gain.value = BASS_HARMONICS;
      bassHp.connect(harmLo);
      harmLo.connect(softClip(ctx, 9)).connect(harmHi);
      harmHi.connect(harmGain);
      harmGain.connect(bassMake);
      const grooveBus = ctx.createGain();
      grooveBus.connect(run);
      const grooveSend = ctx.createGain();
      grooveSend.gain.value = 0.12;
      grooveBus.connect(grooveSend);
      grooveSend.connect(reverbIn);
      let dust = null;
      const setMix = (m) => {
        clickBus.gain.value = m.click;
        chordBus.gain.value = m.chords;
        bassBus.gain.value = m.bass ?? 0.6;
        grooveBus.gain.value = m.groove;
        if (dust) dust.gain.value = 0.5 * m.groove;
      };
      setMix(mix);
      return {
        trims: new Map(),
        basses: [],
        out: clickBus,
        countOut: countBus,
        chords: chordBus,
        bass: bassBus,
        groove: grooveBus,
        setMix,
        /** Vinyl dust under the groove. */
        setDust(on, level = 0.8) {
          if (on && !dust) {
            dustBuf = dustBuf || makeDust(ctx);
            const src = ctx.createBufferSource();
            src.buffer = dustBuf;
            src.loop = true;
            const hp = ctx.createBiquadFilter();
            hp.type = "highpass";
            hp.frequency.value = 600;
            dust = ctx.createGain();
            dust.gain.value = 0.5 * level;
            src.connect(hp);
            hp.connect(dust);
            dust.connect(run);
            src.start();
            dust.src = src;
          } else if (!on && dust) {
            const d = dust;
            dust = null;
            d.gain.setTargetAtTime(0, ctx.currentTime, 0.05);
            setTimeout(() => {
              d.src.stop();
              d.disconnect();
            }, 400);
          }
        },
        stop() {
          const t = ctx.currentTime;
          run.gain.cancelScheduledValues(t);
          run.gain.setTargetAtTime(0, t, 0.004); // a few ms, so a note that rings does not end in a click
          this.setDust(false);
          setTimeout(() => run.disconnect(), 400);
        },
        /** Let what is already sounding finish, then free the nodes. */
        end(ms = 3000) {
          this.setDust(false);
          setTimeout(() => run.disconnect(), ms);
        },
      };
    },
    /** Start loading recordings. Safe to call often; synth voices need nothing. */
    preloadBand({ keys, bass: bassId, kit } = {}) {
      ensure();
      const jobs = [];
      if (keys && !SYNTH_KEYS.has(keys)) jobs.push(sampler.loadInstrument(keys));
      if (bassId && !SYNTH_BASS.has(bassId)) jobs.push(sampler.loadInstrument(bassId));
      if (kit && kit !== "synth") jobs.push(sampler.loadKit(kit));
      return Promise.all(jobs);
    },
    chord(run, when, notes, seconds, gain, id = "rhodes", level = 1) {
      const out = via(run, "chords", trimOf(KEYS, id) * level);
      if (id === "organ") return organ(ctx, out, when, notes, seconds, gain);
      if (id === "pad") return pad(ctx, out, when, notes, seconds, gain);
      if (id === "juno") return juno(ctx, out, when, notes, seconds, gain);
      if (id === "drone") return drone(ctx, out, when, notes, seconds, gain);
      if (id === "glass") return glass(ctx, out, when, notes, seconds, gain);
      if (id === "supersaw") return supersaw(ctx, out, when, notes, seconds, gain);
      if (id !== "rhodes") {
        // A recorded instrument plays each note on its own; the strum is a few milliseconds.
        let ok = true;
        notes.forEach((m, i) => {
          ok = sampler.note(id, out, when + i * 0.006, m, seconds, (gain * 0.9) / Math.sqrt(notes.length) * 0.65) && ok;
        });
        if (ok) return;
      }
      rhodes(ctx, out, when, notes, seconds, gain);
    },
    /**
     * One bass note. A bass plays one note at a time, so a new note cuts the one before it a hair after it starts;
     * a muted ("dead") note is a short thud on any sound; soft notes are darker than hard ones; and `art` bends
     * the pitch ("slide" up into the note, "fall" away at the end) on the recorded basses.
     */
    bass(run, when, midi, seconds, gain, id = "round", art, level = 1) {
      const trim = trimOf(BASSES, id) * level;
      const voice = ctx.createGain();
      const tone = ctx.createBiquadFilter();
      tone.type = "lowpass";
      tone.frequency.value = Math.min(9000, 500 + 8000 * Math.pow(Math.min(1, gain), 1.6));
      tone.Q.value = 0.5;
      voice.connect(tone);
      tone.connect(via(run, "bass", art === "dead" ? trimOf(BASSES, "round") * level : trim));
      // The notes that are over leave the graph, so a long session costs no more than a short one.
      run.basses = run.basses.filter((b) => b.until > ctx.currentTime || b.tone.disconnect());
      run.basses.push({ tone, until: when + seconds + 2 });
      const prev = run.lastBass;
      if (prev && prev.until > when) {
        prev.voice.gain.setValueAtTime(1, Math.max(prev.when, when - 0.004));
        prev.voice.gain.linearRampToValueAtTime(0, when + 0.02);
      }
      run.lastBass = { voice, when, until: when + (art === "dead" ? 0.1 : seconds + 0.3) };
      if (art === "dead") return deadNote(ctx, voice, when, midi, gain);
      if (SYNTH_BASS.has(id)) return bassSynth(ctx, voice, when, midi, seconds, gain, id);
      const opts = { force: gain, rel: 0.04 + seconds * 0.35, slide: art === "slide" ? 2 : 0, fall: art === "fall" ? 3 : 0 };
      if (sampler.note(id, voice, when, midi, seconds, gain * (id === "doublebass" ? 1.7 : 1.1), 1, opts)) return;
      bassSynth(ctx, voice, when, midi, seconds, gain, "round");
    },
    drum(run, when, voice, gain, style, kit = "synth", level = 1) {
      const out = via(run, "groove", drumTrim(kit, style) * level);
      if (kit !== "synth" && sampler.drum(kit, out, when, voice, gain, drumLevel(kit, voice))) return;
      drum(ctx, out, noise, when, voice, gain, kit === "synth" ? style : "");
    },
    /** Schedule routed events (transport.routeEvents) on a run. Live playback and export both come through here. */
    play(run, events) {
      for (const e of events) {
        if (e.part === "click") this.click(run, e.time, e.kind, e.gain, e.sound, e.bus === "count" ? run.countOut : run.out);
        else if (e.part === "chords") this.chord(run, e.time, e.notes, e.seconds, e.gain, e.sound, e.level);
        else if (e.part === "bass") this.bass(run, e.time, e.midi, e.seconds, e.gain, e.sound, e.art, e.level);
        else if (e.part === "groove") this.drum(run, e.time, e.voice, e.gain, e.style, e.kit, e.level);
      }
    },
    /** Schedule one click at an audio-clock time. kind is "accent", "beat" or "sub". */
    click(run, when, kind, gain, sound, dest = run.out) {
      if (SAMPLE_VOICES.includes(sound)) {
        const set = buffers.get(sound);
        if (set && !(set instanceof Promise)) {
          const src = ctx.createBufferSource();
          const env = ctx.createGain();
          src.buffer = set[kind] || set.beat;
          env.gain.value = Math.max(0.0002, gain);
          src.connect(env);
          env.connect(dest);
          src.onended = () => env.disconnect();
          src.start(when);
          return;
        }
        load(sound); // not ready yet: this click is synthesized, the next ones are recorded
        sound = "tock";
      }
      const s = SOUNDS[sound] || SOUNDS.tock;
      const f = s.freq[kind] ?? s.freq.beat;
      const decay = s.decay[kind] ?? s.decay.beat;
      const osc = ctx.createOscillator();
      const env = ctx.createGain();
      osc.type = s.wave;
      osc.frequency.setValueAtTime(f * s.drop, when);
      osc.frequency.exponentialRampToValueAtTime(f, when + 0.008);
      env.gain.setValueAtTime(0.0001, when);
      env.gain.exponentialRampToValueAtTime(Math.max(0.0002, gain * 0.9), when + 0.002);
      env.gain.exponentialRampToValueAtTime(0.0001, when + decay);
      osc.connect(env);
      env.connect(dest);
      osc.onended = () => env.disconnect();
      osc.start(when);
      osc.stop(when + decay + 0.03);
    },
  };
}
