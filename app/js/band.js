// The band and every other sound of the app: one audio engine, shared with the metronome of the site. Browser only.
//
// Beats are counted from the first bar after the count-in, so beat 0 is the first chord.
import { createAudio } from "../../assets/js/metronome/audio.js?v=20270102d";
import { createTransport, routeEvents, dueEvents } from "../../assets/js/metronome/transport.js?v=20270102d";
import { defaultState } from "../../assets/js/metronome/share.js?v=20270102d";
import { applyBand } from "../../assets/js/metronome/edits.js?v=20270102d";
import { BAND_STYLES } from "../../assets/js/metronome/bands.js?v=20270102d";
import { bandFeel, swingBeat } from "../../assets/js/metronome/groove.js?v=20270102d";
import { voiceChord, parseChord } from "../../assets/js/metronome/chords.js?v=20270102d";
import { rootMidi } from "../../assets/js/metronome/bassline.js?v=20270102d";

export const audio = createAudio();
const KEYS = "grand";
let setup = defaultState();
const transport = createTransport(() => setup);
let now = null; // what plays: { run, timer, end, lead, lines, onEnd }
let asked = 0;
let soft = 1;
/** The band plays at this share of its level from the next start on. Softer when a microphone hears it through speakers. */
export const level = (share) => (soft = share);

function setupFor({ form, bpm, band = "swing", mute = "", click = 0, countIn = 1 }) {
  const { setup: s } = applyBand(defaultState(), BAND_STYLES.find((b) => b.id === band) ?? BAND_STYLES.find((b) => b.id === "swing"));
  s.harmony.form = form.map((b) => [...b]);
  s.pattern.bpm = bpm;
  s.pattern.sound = "woodblock";
  s.practice = { ...s.practice, countIn };
  s.groove.intensity = 0.5;
  s.groove.fills = false;
  s.mix = { ...s.mix, click, chords: mute === "chords" || mute === "all" ? 0 : 0.7, bass: mute === "bass" || mute === "all" ? 0 : 0.75, groove: mute === "all" ? 0 : 0.7 };
  for (const part of ["chords", "bass", "groove"]) s.mix[part] *= soft;
  return s;
}
/** Loads the sounds of a band before it is needed. */
export function warm(band = "swing") {
  const s = setupFor({ form: [["C6"]], bpm: 100, band });
  return Promise.all([audio.preload("woodblock"), audio.preloadBand({ keys: s.harmony.sound, bass: s.bass.sound, kit: s.groove.kit }), audio.preloadBand({ keys: KEYS })]).catch(() => {});
}

/** Seconds from the time of a sound to when a person hears it. */
const heardLate = () => audio.outputLatency() + audio.chainDelay;
/** The beat that a person hears now. Before the first bar it is negative. */
export const beatNow = () => (now ? transport.beatAt(audio.ctx.currentTime - heardLate()) - now.lead : -Infinity);
/** The beat at a time of the audio clock. `lag`: how much later than the beat its sound arrives there. */
export const beatAt = (t, lag) => (now ? transport.beatAt(t - lag) - now.lead : -Infinity);
export const playing = () => now !== null;

/**
 * Starts the band. `lines`: [{ at, notes: [{ beat, dur, midi }], gain }] plays notes on top, swung like the band.
 * `silent(beat)`: bars without a part, as in trading: gives the names of the parts that rest.
 * @returns {Promise<boolean>} false when something else was started or stopped meanwhile
 */
export async function play({ form, bpm, band, mute, click = 0, countIn = 1, choruses = 1, lines = [], silent = null, ending = true, onEnd = null }) {
  stop();
  const mine = ++asked;
  setup = setupFor({ form, bpm, band, mute, click, countIn });
  await audio.resume();
  await Promise.race([warm(band), new Promise((r) => setTimeout(r, 4000))]);
  if (mine !== asked) return false;
  const lead = countIn * setup.pattern.beats;
  const end = lead + form.length * setup.pattern.beats * choruses;
  const run = audio.createRun(setup.mix);
  const feel = bandFeel(setup.groove, setup.pattern);
  const waiting = lines.flatMap((l) => l.notes.map((n) => ({ beat: lead + swingBeat(l.at + n.beat, feel), until: lead + swingBeat(l.at + n.beat + n.dur, feel), midi: n.midi, gain: l.gain ?? 0.9 }))).sort((a, b) => a.beat - b.beat);
  transport.start(audio.ctx.currentTime, 0.12);
  const tick = () => {
    const t = audio.ctx.currentTime;
    if (audio.ctx.state === "suspended") audio.ctx.resume().catch(() => {});
    const ahead = document.hidden ? 1.1 : 0.22;
    const pulled = routeEvents(transport.pullAll(t, ahead), setup).filter((e) => e.beat < end - 0.01 && !silent?.(e.beat - lead)?.includes(e.part));
    audio.play(run, dueEvents(pulled, t));
    const reach = transport.beatAt(t + ahead);
    while (waiting.length && waiting[0].beat < reach) {
      const n = waiting.shift();
      const at = transport.timeOf(n.beat);
      if (at > t - 0.05) audio.chord(run, Math.max(at, t), [n.midi], Math.max(0.12, (transport.timeOf(n.until) - at) * 0.92), n.gain, KEYS);
    }
    if (ending && !now.ended && reach >= end) {
      // The last chord, so that a chorus ends and does not just stop.
      now.ended = true;
      const at = transport.timeOf(end);
      const first = setup.harmony.form[0][0];
      audio.play(run, [
        { part: "chords", time: at, notes: voicing(first), seconds: 1.6, gain: 0.6, sound: setup.harmony.sound },
        ...(mute === "bass" ? [] : [{ part: "bass", time: at, midi: lowRoot(first), seconds: 1.4, gain: 0.8, sound: setup.bass.sound }]),
      ]);
    }
    if (transport.beatAt(t - heardLate()) >= end + (ending ? 1.5 : 0.1)) {
      const over = now.onEnd;
      halt(ending);
      over?.();
    }
  };
  now = { run, lead, onEnd, feel, timer: setInterval(tick, 25), ended: false };
  hold(true);
  tick();
  return true;
}
function halt(ring) {
  if (!now) return;
  clearInterval(now.timer);
  transport.stop();
  if (ring) now.run.end(2500);
  else now.run.stop();
  now = null;
  hold(false);
}
/** Stops the band at once. Nothing that waited for its end is told. */
export function stop() {
  asked++;
  halt(false);
}
/** Where an eighth falls with the feel of the band that plays, in beats. */
export const swung = (beat) => swingBeat(beat, now?.feel ?? 0.5);

// The screen stays on while the band plays.
let lock = null;
async function hold(on) {
  try {
    if (on) lock ??= await navigator.wakeLock?.request("screen");
    else {
      await lock?.release();
      lock = null;
    }
  } catch {
    lock = null;
  }
}

// ---- sounds without the band ----
const voicing = (text) => [...voiceChord(text)].sort((a, b) => a - b);
const lowRoot = (text) => rootMidi(parseChord(text)?.root ?? 0);
let solo = null;
async function single(seconds, sound) {
  await audio.resume();
  await Promise.race([audio.preloadBand({ keys: KEYS }), new Promise((r) => setTimeout(r, 2500))]);
  solo?.stop();
  const run = (solo = audio.createRun({ click: 0.5, chords: 0.8, bass: 0.7, groove: 0 }));
  sound(run, audio.ctx.currentTime + 0.04);
  setTimeout(() => solo === run && (run.end(1500), (solo = null)), seconds * 1000);
}
export const hush = () => (solo?.stop(), (solo = null));
/** What a question sounds like: notes one by one, a chord, a chord and then one note, or a few chords in a row. */
export function sound({ notes, chord, then, chords }) {
  if (chords) return single(chords.length * 1.1 + 1, (run, t) => chords.forEach((c, i) => (audio.chord(run, t + i * 1.1, voicing(c), 1, 0.7, KEYS), audio.bass(run, t + i * 1.1, lowRoot(c), 1, 0.7, "doublebass"))));
  if (chord) return single(3, (run, t) => {
    audio.chord(run, t, chord, 1.5, 0.8, KEYS);
    if (then) audio.chord(run, t + 1.6, [then], 1.3, 0.9, KEYS);
  });
  return single(3, (run, t) => (notes.forEach((m, i) => audio.chord(run, t + i * 0.26, [m], 0.5, 0.8, KEYS)), audio.chord(run, t + notes.length * 0.26 + 0.1, notes, 1.2, 0.7, KEYS)));
}
/** One note, when a key or a fret on the screen is pressed. It sounds over the band, and at once. */
export function key(midi) {
  audio.resume();
  const run = now?.run ?? (solo ??= audio.createRun({ click: 0.5, chords: 0.8, bass: 0.7, groove: 0 }));
  audio.chord(run, audio.ctx.currentTime, [midi], 0.7, 0.95, KEYS);
}
let quiet = false;
export const setQuiet = (q) => (quiet = q);
/** A short sound of the app itself: right, wrong, or the end of a track. */
export function chime(kind) {
  if (quiet) return;
  const say = { right: [[0, 76], [0.08, 81]], wrong: [[0, 51], [0.01, 52]], done: [[0, 65], [0.11, 69], [0.22, 72], [0.33, 76], [0.5, 79]] }[kind];
  audio.resume();
  const run = now?.run ?? audio.createRun({ click: 0, chords: 0.5, bass: 0, groove: 0 });
  const t = audio.ctx.currentTime + 0.01;
  for (const [at, m] of say) audio.chord(run, t + at, [m], kind === "done" ? 0.9 : 0.25, 0.5, "rhodes");
  if (!now) run.end(2500);
}
export const knock = () => {
  audio.resume();
  const run = now?.run ?? audio.createRun({ click: 0.7, chords: 0, bass: 0, groove: 0 });
  audio.click(run, audio.ctx.currentTime, "beat", 0.8, "woodblock", run.countOut);
  if (!now) run.end(600);
};
