// Plays a solo that is notes, not a recording: a sampled electric guitar, one note after the other. It has the same controls as the
// audio engine (engine.js), so loops, speed, pitch and the practice aids work the same. A slower speed moves the notes apart; the guitar keeps its sound.
// It also keeps the band under the solo in step (backing.js).
import { placeOf, due } from "./solo.js?v=20261225x";
import { clamp, fingering, OPEN, TOP_FRET } from "./hands.js?v=20261225x";
import { recording, touch } from "./touch.js?v=20261225x";
import { createBacking } from "./backing.js?v=20261225x";

const DIR = "assets/transcribe/guitar/", V = "?v=20261225x";
const AHEAD = 1.3; // seconds of notes handed to the sound card at a time, enough for a page in the background
const SLUR = 0.012; // a slurred note begins this far into the recording, behind the pick

// The samples of a list of notes, loaded once and kept. Each one gives its buffer and where the pick is in it.
const kept = new Map();
function sample(ctx, open, fret) {
  const key = `${open}-${fret}`;
  if (!kept.has(key)) {
    const load = fetch(`${DIR}${key}.mp3${V}`).then((r) => { if (!r.ok) throw new Error("The guitar sound did not load."); return r.arrayBuffer(); }).then((b) => ctx.decodeAudioData(b)).then((buffer) => {
      const x = buffer.getChannelData(0);
      let top = 0, i = 0;
      for (const v of x) top = Math.max(top, Math.abs(v));
      while (i < x.length && Math.abs(x[i]) < top * 0.1) i++; // an MP3 can begin with silence
      return { buffer, from: Math.max(0, i / buffer.sampleRate - 0.002) };
    });
    load.catch(() => kept.delete(key));
    kept.set(key, load);
  }
  return kept.get(key);
}

// A room around the guitar, the same each time: a few early echoes, then a tail in which the lows last longest.
function room(ctx) {
  const input = ctx.createGain(), send = ctx.createBiquadFilter(), wet = ctx.createConvolver(), level = ctx.createGain(), out = ctx.createGain();
  const rate = ctx.sampleRate, n = Math.round(rate * 1.4), ir = ctx.createBuffer(2, n, rate);
  let r = 7;
  for (let c = 0; c < 2; c++) {
    const d = ir.getChannelData(c), start = Math.round(rate * 0.012), up = rate * 0.02;
    let a = 0, b = 0, low = 0;
    for (let i = start; i < n; i++) {
      r = (r * 16807) % 2147483647;
      const x = r / 1073741823.5 - 1, t = i / rate;
      a += (x - a) * 0.35; b += (x - b) * 0.09; low += (b - low) * 0.012; // under 7 kHz, under 650 Hz, and the rumble to take away
      d[i] = Math.min(1, (i - start) / up) ** 2 * ((a - b) * 10 ** (-3 * t / 0.7) + 1.6 * (b - low) * 10 ** (-3 * t / 1.15));
    }
    for (const [t, g] of [[0.007 + 0.0013 * c, 4], [0.0131 - 0.0011 * c, 3.2], [0.0197 + 0.002 * c, 2.3], [0.0283 - 0.0017 * c, 1.8]]) d[Math.round(t * rate)] += g;
    let sum = 0;
    for (const v of d) sum += v * v;
    for (let i = 0; i < n; i++) d[i] /= Math.sqrt(sum);
  }
  wet.normalize = false; wet.buffer = ir;
  send.type = "highpass"; send.frequency.value = 150; send.Q.value = 0.5;
  level.gain.value = 0.28;
  out.gain.value = 0.8; // leaves room for the band under the limiter
  input.connect(out); input.connect(send).connect(wet).connect(level).connect(out);
  return { input, out };
}

// One note: when it starts, how long it is held, how far the recording moves (in semitones), and its touch (touch.js).
function pluck(ctx, to, s, { at, seconds, shift, gain, ring, slur }) {
  const src = ctx.createBufferSource(), g = ctx.createGain();
  src.buffer = s.buffer; src.playbackRate.value = 2 ** (shift / 12);
  g.gain.setValueAtTime(0, at); g.gain.linearRampToValueAtTime(gain, at + (slur ? 0.006 : 0.001)); // a hard edge would click
  const end = at + Math.max(seconds, 0.01);
  g.gain.setValueAtTime(gain, end); g.gain.setTargetAtTime(0, end, ring);
  src.connect(g).connect(to);
  src.start(at, s.from + (slur ? SLUR : 0)); src.stop(end + 7 * ring);
  return { src, g, at };
}
// The whole solo as one row of samples, added up in code: an OfflineAudioContext takes seconds for a solo with hundreds of notes.
function mixdown(rate, dur, plucks) {
  const out = new Float32Array(Math.ceil(dur * rate));
  for (const { at, seconds, gain, ring, shift, buffer, from } of plucks) {
    const x = buffer.getChannelData(0), step = (2 ** (shift / 12) * buffer.sampleRate) / rate, start = Math.round(at * rate), hold = seconds * rate, first = from * buffer.sampleRate;
    const n = Math.min(out.length - start, Math.round(hold + 6 * ring * rate), Math.floor((x.length - 1 - first) / step));
    for (let i = 0, v = gain; i < n; i++) {
      if (i > hold) v *= 1 - 1 / (ring * rate);
      const p = first + i * step, k = Math.floor(p);
      out[start + i] += v * (x[k] + (x[k + 1] - x[k]) * (p - k));
    }
  }
  return out;
}
/** The player for one solo. `engine` lends its audio context. Gives the player and the solo as sound, for the waveform and the note hint. */
export async function createNotesPlayer(engine, solo) {
  const { ctx } = engine, { notes, dur } = solo, way = fingering(notes.map((n) => ({ ...n, midi: clamp(n.midi, OPEN[5], OPEN[0] + TOP_FRET) }))), feel = touch(notes, way); // a note off the neck still sounds
  const pick = (n, i, pitch) => recording(n.midi + pitch, way[i].s, feel[i].again);
  const load = (pitch) => Promise.all(notes.map((n, i) => { const p = pick(n, i, pitch); return sample(ctx, p.open, p.fret); }));

  let set = await load(0);
  const channels = [mixdown(ctx.sampleRate, dur, notes.map((n, i) => ({ at: n.t, seconds: feel[i].hold, gain: feel[i].gain, ring: feel[i].ring, shift: pick(n, i, 0).shift, ...set[i] })))];

  const amp = room(ctx), own = ctx.createGain(), volume = ctx.createGain(), limit = ctx.createDynamicsCompressor();
  limit.threshold.value = -4; limit.ratio.value = 12; limit.attack.value = 0.002; limit.release.value = 0.1;
  amp.out.connect(own).connect(volume).connect(limit).connect(ctx.destination);

  let mix = { chords: 0.6, bass: 0.6, groove: 0.6 };
  let backing = null; // the band, made when it is first asked for

  let playing = false, pos = 0, rate = 1, pitch = 0, loop = null;
  let u0 = 0, t0 = 0, sent = 0, voices = [], timer = null, wish = 0; // playing time u0 is at t0 on the clock of the sound card
  const inLoop = () => (loop && u0 < loop.b ? loop : null);
  const playingTime = () => u0 + Math.max(0, ctx.currentTime - t0) * rate;
  const time = () => (playing ? Math.min(dur, placeOf(playingTime(), inLoop())) : pos);

  // Takes back the notes that have not begun. `all` also ends the ones that ring.
  function hush(all) {
    const now = ctx.currentTime;
    backing?.hush();
    voices = voices.filter((v) => {
      if (v.at > now) { v.src.stop(); v.g.disconnect(); return false; }
      if (all) { v.g.gain.cancelScheduledValues(now); v.g.gain.setTargetAtTime(0, now, 0.015); v.src.stop(now + 0.12); return false; }
      return true;
    });
  }
  function send() {
    if (!playing) return;
    const to = playingTime() + AHEAD * rate;
    if (to <= sent) return;
    for (const k of due(notes, inLoop(), sent, to)) {
      const n = notes[k.i], f = feel[k.i], cut = k.len < n.len; // the end of a loop cuts a note short
      voices.push(pluck(ctx, amp.input, set[k.i], { at: Math.max(ctx.currentTime, t0 + (k.u - u0) / rate), seconds: (cut ? k.len : f.hold) / rate, shift: pick(n, k.i, pitch).shift, gain: f.gain, ring: f.ring, slur: f.slur }));
    }
    if (backing) backing.play(due(backing.events, inLoop(), sent, to).map((k) => ({ ...backing.events[k.i], time: t0 + (k.u - u0) / rate, seconds: k.len / rate })), pitch);
    sent = to;
    voices = voices.slice(-40);
  }
  // Goes on from a place in the solo. With `again` the notes that ring stop and a short moment passes, as when a player starts.
  function from(t, again) {
    hush(again);
    u0 = sent = t; t0 = ctx.currentTime + (again ? 0.05 : 0);
    send();
  }

  const api = {
    kind: "notes", seamless: true, rates: null, solo,
    get rate() { return ctx.sampleRate; },
    get dur() { return dur; },
    get playing() { return playing; },
    time,
    async play() {
      if (playing) return;
      const mine = ++wish;
      if (ctx.state !== "running") await ctx.resume();
      if (mine !== wish) return; // paused while the sound card woke up
      playing = true; from(pos, true);
      clearInterval(timer); timer = setInterval(send, 50);
    },
    pause() { wish++; if (!playing) return; pos = time(); playing = false; clearInterval(timer); hush(true); },
    seek(t) { pos = Math.max(0, Math.min(dur, t)); if (playing) from(pos, true); },
    setRate(r) { const t = time(); rate = r; if (playing) from(t, false); },
    async setPitch(p) {
      if (p === pitch && set) return;
      const next = await load(p), t = time();
      pitch = p; set = next;
      if (playing) from(t, false);
    },
    setLoop(l) { const t = time(); loop = l ? { a: l.a, b: l.b } : null; if (playing) from(t, false); },
    setMode() {}, setBand() {}, // one guitar: no sides and no band to pull apart
    setVolume(v) { volume.gain.setTargetAtTime(v, ctx.currentTime, 0.01); },
    /** The band under the solo: a list of events from band.js, or an empty list for none. It joins when its sounds are loaded. */
    async setBacking(list) {
      if (!backing) { if (!list.length) return; backing = createBacking(ctx, volume); backing.setMix(mix); }
      if (await backing.set(list) && playing) from(time(), false);
    },
    /** Levels from 0 to 1: the solo, the piano, the bass and the drums. */
    setMix(m) { mix = { chords: m.chords, bass: m.bass, groove: m.groove }; own.gain.setTargetAtTime(m.solo, ctx.currentTime, 0.01); backing?.setMix(mix); },
    destroy() { api.pause(); setTimeout(() => limit.disconnect(), 300); },
  };
  return { player: api, channels };
}
