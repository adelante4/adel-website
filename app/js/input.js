// What the player plays, from wherever it comes: the microphone, a MIDI keyboard, or the screen. Browser only.
//
// Every note arrives the same way: { beat, pc, midi, dur, source }, with names as written for the player's instrument.
import { createEar } from "../../assets/js/metronome/ear.js?v=20270102d";
import { openMic } from "../../assets/js/metronome/mic.js?v=20270102d";
import { createNotes } from "./notes.js?v=20270102d";
import { mod, instrumentOf } from "./theory.js?v=20270102d";
import * as band from "./band.js?v=20270102d";

const CAL = "sitin.delay";
let ins = instrumentOf("guitar");
let mic = null; // { close, stream, node }
let ear = null;
let notes = null;
let opening = null;
let midi = null;
let mode = "screen"; // "mic" | "midi" | "screen"
const hearers = new Set(); // (note) => void
const strikers = new Set(); // (hit) => void : anything struck, for rhythms
let cal = Number(localStorage.getItem(CAL)) || 0;

export const setInstrument = (id) => {
  ins = instrumentOf(id);
  if (mic) notes = listener();
};
export const getMode = () => mode;
export const micOpen = () => mic !== null;
/** Hears notes until the returned function is called. */
export const onNote = (fn) => (hearers.add(fn), () => hearers.delete(fn));
export const onStrike = (fn) => (strikers.add(fn), () => strikers.delete(fn));
export const meter = () => (notes ? { ...notes.state, room: ear?.state.mode ?? "unknown" } : { level: -90, pitch: null, note: null, room: "unknown" });

/** How much later than its beat a sound comes back through the microphone. */
function micLag() {
  const s = ear?.state;
  const trip = s?.mode === "speakers" && s.roundTrip !== null ? s.roundTrip : cal || band.audio.outputLatency() + (mic?.inputLatency ?? 0);
  return trip + band.audio.chainDelay;
}
function tell(t, sounding, source, lag) {
  const n = { t, beat: band.beatAt(t, lag), midi: sounding, pc: mod(sounding + ins.up), source, end: null, get dur() { return this.end === null ? Math.max(0, band.beatAt(band.audio.ctx.currentTime, lag) - this.beat) : this.end - this.beat; } };
  for (const f of hearers) f(n);
  return n;
}
function listener() {
  return createNotes({
    rate: band.audio.ctx.sampleRate,
    low: ins.low,
    onNote(raw) {
      const lag = micLag();
      const n = tell(raw.t, raw.midi, "mic", lag);
      Object.defineProperty(n, "end", { get: () => (raw.end === null ? null : band.beatAt(raw.end, lag)) });
    },
  });
}
/** Opens the microphone. Gives "" when it is on, or the words to show. */
export function openMicrophone() {
  opening ??= (async () => {
    try {
      const ctx = await band.audio.resume();
      band.audio.setRecording(true);
      ear = createEar({ rate: ctx.sampleRate, hint: cal || null, onClean: (x, at) => notes?.push(x, at) });
      notes = listener();
      let stream = null;
      let node = window.__benchMic ?? null;
      if (!node) {
        if (!navigator.mediaDevices?.getUserMedia) throw new Error("This browser cannot open the microphone.");
        stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: false, noiseSuppression: false, autoGainControl: false, channelCount: 1 } }).catch((e) => {
          throw new Error(e.name === "NotAllowedError" ? "The microphone is blocked. Allow it for this page in your browser, or use the screen." : e.name === "NotFoundError" ? "No microphone was found." : "The microphone did not open.");
        });
        node = ctx.createMediaStreamSource(stream);
      }
      const open = await openMic(ctx, band.audio.output, (b) => {
        for (const n of ear.push(b.mic, b.ref, b.start)) {
          notes?.strike(n.t);
          for (const f of strikers) f({ beat: band.beatAt(n.t, micLag()), source: "mic" });
        }
        const s = ear.state;
        // Through speakers the band covers the player, so it steps back. With headphones it need not.
        band.level(s.mode === "headphones" ? 1 : 0.5);
        if (s.mode === "speakers" && s.roundTrip && Math.abs(s.roundTrip - cal) > 0.002) localStorage.setItem(CAL, String((cal = s.roundTrip)));
      }, { source: node });
      const track = stream?.getAudioTracks()[0];
      mic = { ...open, stream, node, inputLatency: track?.getSettings?.().latency ?? 0, close: () => (open.close(), stream?.getTracks().forEach((t) => t.stop())) };
      track?.addEventListener("ended", closeMicrophone);
      mode = "mic";
      band.level(0.5);
      return "";
    } catch (err) {
      band.audio.setRecording(false);
      ear = notes = null;
      return err.message;
    }
  })().finally(() => (opening = null));
  return opening;
}
export function closeMicrophone() {
  mic?.close();
  mic = ear = notes = null;
  band.audio.setRecording(false);
  band.level(1);
  if (mode === "mic") mode = "screen";
}
/** Connects MIDI keyboards. Gives "" when one is there, or the words to show. */
export async function openMidi() {
  if (!navigator.requestMIDIAccess) return "This browser has no MIDI. Chrome and Edge have it.";
  try {
    midi ??= await navigator.requestMIDIAccess();
  } catch {
    return "MIDI was not allowed.";
  }
  const held = new Map();
  const hook = () => {
    for (const port of midi.inputs.values())
      port.onmidimessage = ({ data: [kind, m, v] }) => {
        if ((kind & 0xf0) === 0x90 && v) {
          band.key(m);
          const late = band.audio.outputLatency() + band.audio.chainDelay;
          held.set(m, tell(band.audio.ctx.currentTime, m, "midi", late));
          for (const f of strikers) f({ beat: band.beatNow(), source: "midi" });
        } else if ((kind & 0xf0) === 0x80 || (kind & 0xf0) === 0x90) {
          const n = held.get(m);
          if (n) n.end = band.beatNow();
          held.delete(m);
        }
      };
  };
  hook();
  midi.onstatechange = hook;
  if (!midi.inputs.size) return "No MIDI keyboard is connected.";
  mode = "midi";
  return "";
}
export function useScreen() {
  closeMicrophone();
  mode = "screen";
}
/** A key or a fret on the screen was pressed. `sounding` is the note as it sounds. Gives a function for letting go. */
export function press(sounding) {
  band.key(sounding);
  const n = tell(band.audio.ctx.currentTime, sounding, "screen", band.audio.outputLatency() + band.audio.chainDelay);
  for (const f of strikers) f({ beat: n.beat, source: "screen" });
  return () => (n.end = band.beatNow());
}
/** A tap on the big pad. */
export function tap() {
  band.knock();
  for (const f of strikers) f({ beat: band.beatNow(), source: "screen" });
}

// ---- the record of a solo: the band and the player together ----
export function record() {
  if (!window.MediaRecorder) return null;
  const ctx = band.audio.ctx;
  const mix = ctx.createMediaStreamDestination();
  band.audio.output.connect(mix);
  mic?.node.connect(mix);
  const type = ["audio/webm;codecs=opus", "audio/mp4"].find((t) => MediaRecorder.isTypeSupported(t)) ?? "";
  const rec = new MediaRecorder(mix.stream, type ? { mimeType: type, audioBitsPerSecond: 96000 } : {});
  const parts = [];
  const from = mic?.node;
  rec.ondataavailable = (e) => e.data.size && parts.push(e.data);
  rec.start(1000);
  return () =>
    new Promise((done) => {
      rec.onstop = () => {
        try {
          band.audio.output.disconnect(mix);
          from?.disconnect(mix);
        } catch {}
        done(new Blob(parts, { type: rec.mimeType }));
      };
      if (rec.state === "inactive") done(null);
      else rec.stop();
    });
}
