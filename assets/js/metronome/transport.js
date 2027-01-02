// The transport keeps beats and audio-clock seconds in step.
//
// It holds an anchor: "beat B happens at audio time T". Pulling asks "which clicks fall
// between the last pull and now plus a little lookahead?" and returns them with their
// audio-clock times. Nothing here touches Web Audio, so tests can drive it with a fake clock.
//
// A smooth tempo change (retempo) moves the anchor to the first beat not yet handed out,
// so the beat that was already queued keeps its time and the next one follows at the new tempo.
import { compileTimeline, timeAtBeat, beatAtTime, bpmAtBeat } from "./timeline.js?v=20270102c";
import { generateEvents } from "./pattern.js?v=20270102c";
import { ladderMap } from "./overlay.js?v=20270102c";
import { generateHarmony } from "./comping.js?v=20270102c";
import { generateGroove, grooveSounds, bandFeel, swingBeat } from "./groove.js?v=20270102c";
import { generateBass } from "./bassline.js?v=20270102c";
import { balanceOf } from "./instruments.js?v=20270102c";

/**
 * What the transport pulled, made ready to play: one list in which every event names its layer
 * (`part`: "click", "chords", "bass" or "groove", the same keys as the mix) and its sound. A click
 * also names its bus: "count" for a count-in bar while the click is off (the count-in is always
 * heard), "main" otherwise. A part of the band has a `level`, its place in the balance of that band. Live playback and export both play this list.
 */
export function routeEvents(pulled, setup) {
  const { pattern, practice, harmony, bass, groove, mix } = setup;
  const clickOff = mix?.click === 0;
  return [
    // A knock before a lick is always heard, like the count-in.
    ...(pulled.knocks ?? []).map((e) => ({ ...e, part: "click", kind: "accent", gain: 0.9, sound: "woodblock", bus: "count" })),
    ...pulled.clicks.map((e) => ({ ...e, part: "click", sound: pattern.sound, bus: clickOff && e.bar < practice.countIn ? "count" : "main" })),
    ...pulled.chords.map((e) => ({ ...e, part: "chords", sound: harmony.sound, level: balanceOf(groove?.kit, "chords") })),
    ...pulled.bass.map((e) => ({ ...e, part: "bass", sound: bass.sound, level: balanceOf(groove?.kit, "bass") })),
    ...pulled.drums.map((e) => ({ ...e, part: "groove", style: groove.style, kit: groove.kit, level: balanceOf(groove.kit, "groove") })),
  ];
}

/**
 * What the band plays from one beat to another: chords, bass and drums, each event with its time and length in seconds.
 * `timeOf(beat)` gives the time of a beat, so the band can follow any clock, also a player who drifts.
 */
export function bandEvents({ pattern, practice, harmony, groove, bass }, from, to, timeOf) {
  const at = (e) => ({ ...e, time: timeOf(e.beat) });
  const held = (e) => ({ ...at(e), seconds: timeOf(e.beat + e.dur) - timeOf(e.beat) });
  // The band swings together: keys and bass follow the drums' feel, or the swing control when it is set.
  const feel = bandFeel(groove, pattern);
  const swung = (e) => ({ ...e, beat: swingBeat(e.beat, feel) });
  const chords = harmony?.on ? generateHarmony(harmony, pattern, practice, from, to).map(swung).map(held) : [];
  const bassNotes = bass?.on ? generateBass(bass, harmony, pattern, practice, from, to).map(swung).map(held) : [];
  // Pocket: the bass sits a touch behind the beat, the ride a touch on top. Small, in seconds.
  const pocket = groove?.pocket !== false && groove?.style !== "off";
  const late = (e, ms) => (pocket ? { ...e, time: Math.max(0, e.time + ms / 1000) } : e);
  const DRUM_POCKET = { ride: -5, snare: 5, ghost: 5, foot: 3 };
  const drums = groove && groove.style !== "off"
    ? generateGroove(groove, pattern, practice, from, to).map(at).map((e) => late(e, DRUM_POCKET[e.voice] ?? 0))
    : [];
  return { chords: chords.map((e) => late(e, 4)), bass: bassNotes.map((e) => late(e, 10)), drums };
}

/** Events worth scheduling at audio time `now`: one more than `late` seconds old is dropped, one just late plays now. */
export function dueEvents(events, now, late = 0.03) {
  return events.filter((e) => e.time >= now - late).map((e) => (e.time < now ? { ...e, time: now } : e));
}

/**
 * @param {() => {pattern: import("./pattern.js").Pattern, practice: import("./overlay.js").Practice}} getConfig
 * @param {(from:number, to:number) => number[]} [getKnocks]  beats where the page knocks to call for a lick
 */
export function createTransport(getConfig, getKnocks = null) {
  let tl = null;
  let anchor = null; // { ctxTime, beat }
  let cursor = 0; // beats before this have been handed out

  function build() {
    const { pattern, practice } = getConfig();
    const map = practice.ladder
      ? ladderMap(practice.ladder, pattern.bpm, pattern.beats, practice.countIn)
      : [];
    tl = compileTimeline(pattern.bpm, map);
  }
  const ctxTimeOfBeat = (beat) => anchor.ctxTime + timeAtBeat(tl, beat) - timeAtBeat(tl, anchor.beat);
  const beatAtCtx = (t) => beatAtTime(tl, timeAtBeat(tl, anchor.beat) + (t - anchor.ctxTime));

  return {
    get running() {
      return anchor !== null;
    },
    start(nowCtx, lead = 0.08) {
      build();
      anchor = { ctxTime: nowCtx + lead, beat: 0 };
      cursor = 0;
    },
    stop() {
      anchor = null;
    },
    /** When a beat sounds, on the audio clock. */
    timeOf: (beat) => ctxTimeOfBeat(beat),
    /** Apply a tempo change without a gap or a jump. */
    retempo() {
      if (!anchor) return;
      const t = ctxTimeOfBeat(cursor);
      build();
      anchor = { ctxTime: t, beat: cursor };
    },
    /** Everything due before nowCtx + lookahead that has not been handed out yet. */
    pullAll(nowCtx, lookahead) {
      const none = { clicks: [], chords: [], bass: [], drums: [] };
      if (!anchor) return none;
      const horizon = beatAtCtx(nowCtx + lookahead);
      if (horizon <= cursor) return none;
      const { pattern, practice, harmony, groove, bass, mix } = getConfig();
      const at = (e) => ({ ...e, time: ctxTimeOfBeat(e.beat) });
      // While the drums play, the click steps aside. It returns in count-in bars and in the
      // bars where trade fours takes the drums out.
      const quiet = mix?.autoMute ? (bar) => grooveSounds(groove, pattern, practice, bar) : () => false;
      const clicks = generateEvents(pattern, practice, cursor, horizon)
        .filter((e) => !quiet(e.bar))
        .map(at);
      const band = bandEvents({ pattern, practice, harmony, groove, bass }, cursor, horizon, ctxTimeOfBeat);
      const knocks = getKnocks ? getKnocks(cursor, horizon).map((beat) => at({ beat })) : [];
      cursor = horizon;
      return { clicks, ...band, knocks };
    },
    /** Clicks only. */
    pull(nowCtx, lookahead) {
      return this.pullAll(nowCtx, lookahead).clicks;
    },
    /** Playhead in beats at an audio-clock time (negative before the first beat). */
    beatAt(nowCtx) {
      return anchor ? beatAtCtx(nowCtx) : 0;
    },
    /** Tempo in force at a beat, which differs from the setting while a ladder runs. */
    bpmAt(beat) {
      return tl ? bpmAtBeat(tl, Math.max(0, beat)) : getConfig().pattern.bpm;
    },
  };
}
