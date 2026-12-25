// The audio engine for files on the transcribe page. Signalsmith Stretch slows the audio and shifts its pitch and loops it with no gap;
// after it come the channel mix (stereo, one side, mono, centre removed), a band filter and the volume.
import SignalsmithStretch from "../vendor/signalsmith-stretch/SignalsmithStretch.mjs?v=20261225y";

// Gains from [L to L, L to R, R to L, R to R] for each channel mode.
export const MIXES = {
  stereo: [1, 0, 0, 1],
  left: [1, 1, 0, 0],
  right: [0, 0, 1, 1],
  mono: [0.5, 0.5, 0.5, 0.5],
  side: [0.5, 0.5, -0.5, -0.5],
};

export async function createEngine() {
  const ctx = new (window.AudioContext || window.webkitAudioContext)({ latencyHint: "interactive" });
  const node = await SignalsmithStretch(ctx, { numberOfInputs: 1, numberOfOutputs: 1, outputChannelCount: [2] });
  // The library's own block and interval. Its default does not split the work, and then every note sounds about 0.45 Hz sharp.
  await node.configure({ blockMs: 120, intervalMs: 30, splitComputation: true });
  // The node reads ahead of what is heard: half a block of the file, and the rest of its latency at the speed it plays.
  const ahead = 0.06, behind = (await node.latency()) - ahead;
  const lead = () => ahead + behind * p.rate;
  // The place in the file that the node reads. After each command it first reports a time without the lead; that one is skipped.
  let read = 0, sent = 0;
  node.setUpdateInterval(0.016, (t) => { if (!sent) read = t; });

  const split = ctx.createChannelSplitter(2), merge = ctx.createChannelMerger(2);
  const mix = [0, 1, 2, 3].map((i) => {
    const g = ctx.createGain();
    split.connect(g, i >> 1);
    g.connect(merge, 0, i & 1);
    return g;
  });
  const band = ["highpass", "highpass", "lowpass", "lowpass"].map((type) => Object.assign(ctx.createBiquadFilter(), { type }));
  band.forEach((f) => (f.Q.value = 0.707));
  const out = ctx.createGain();
  node.connect(split);
  [merge, ...band, out, ctx.destination].reduce((a, b) => (a.connect(b), b));

  let playing = false, pos = 0, dur = 0;
  let p = { rate: 1, semitones: 0, loopStart: 0, loopEnd: 0 };
  const send = (o) => { sent++; node.schedule(o).then(() => sent--); };

  const api = {
    ctx,
    kind: "file",
    seamless: true, // loops by itself, with no gap
    rates: null,    // any speed
    get rate() { return ctx.sampleRate; },
    get dur() { return dur; },
    get playing() { return playing; },
    time() {
      if (!playing) return pos;
      let t = read - lead();
      if (p.loopEnd > p.loopStart && read >= p.loopStart && t < p.loopStart) t += p.loopEnd - p.loopStart;
      return Math.min(dur, Math.max(0, t));
    },

    // Takes a decoded AudioBuffer. Returns its channels, for the waveform and the note hint.
    async load(buffer) {
      api.pause();
      const channels = buffer.numberOfChannels > 1 ? [buffer.getChannelData(0), buffer.getChannelData(1)] : [buffer.getChannelData(0)];
      await node.dropBuffers();
      await node.addBuffers(channels); // the node plays a single channel on both sides
      dur = buffer.duration; pos = 0;
      return channels;
    },
    // Other sound of the same length in the place of what was loaded, at the same spot: the record with notes added, or the notes alone.
    async swap(channels) {
      const was = playing;
      api.pause();
      await node.dropBuffers();
      await node.addBuffers(channels);
      if (was) await api.play();
    },
    async play() {
      if (playing || !dur) return;
      if (ctx.state !== "running") await ctx.resume();
      playing = true;
      read = pos + lead();
      send({ active: true, input: pos, ...p });
    },
    pause() {
      if (!playing) return;
      pos = api.time();
      playing = false;
      send({ active: false });
    },
    seek(t) {
      pos = Math.max(0, Math.min(dur, t));
      if (playing) { read = pos + lead(); send({ input: pos }); }
    },
    setRate(r) { const t = read - lead(); p.rate = r; read = t + lead(); if (playing) send({ rate: r }); },
    setPitch(semitones) { p.semitones = semitones; if (playing) send({ semitones }); },
    // The stretch of the file to repeat, or null for no loop.
    setLoop(loop) {
      p.loopStart = loop ? loop.a : 0; p.loopEnd = loop ? loop.b : 0;
      if (playing) send({ loopStart: p.loopStart, loopEnd: p.loopEnd });
    },
    setMode(mode) { (MIXES[mode] || MIXES.stereo).forEach((v, i) => mix[i].gain.setTargetAtTime(v, ctx.currentTime, 0.01)); },
    setBand(lo, hi) {
      band.forEach((f, i) => f.frequency.setTargetAtTime(i < 2 ? Math.max(10, lo) : Math.min(ctx.sampleRate / 2 - 100, hi), ctx.currentTime, 0.02));
    },
    setVolume(v) { out.gain.setTargetAtTime(v, ctx.currentTime, 0.01); },
    // A short reference tone, to check a note you think you hear.
    async tone(hz, seconds = 0.9) {
      if (ctx.state !== "running") await ctx.resume();
      const o = ctx.createOscillator(), g = ctx.createGain(), t = ctx.currentTime;
      o.type = "triangle"; o.frequency.value = hz;
      g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(0.25, t + 0.01); g.gain.exponentialRampToValueAtTime(0.001, t + seconds);
      o.connect(g).connect(ctx.destination); o.start(t); o.stop(t + seconds + 0.05);
    },
    decode: (arrayBuffer) => ctx.decodeAudioData(arrayBuffer),
  };
  return api;
}
