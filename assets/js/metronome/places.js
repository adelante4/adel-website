// Finds the places in a tune where a lick fits, and plans when the page calls for one. Pure code.
//
// A lick is { id, name, over, beats, notes }: `over` is a small form such as [["Dm7"], ["G7"]], and each note has its
// `beat` from the first bar line. A place is a spot in the tune with the same kinds of chords, the same distance apart,
// in any key. A call is a place that the plan picked for one chorus. Beats count from the top of the form.
import { parseChord, transposeChord, formatChord } from "./chords.js?v=20261225a";
import { classOf, analyze } from "./analysis.js?v=20261225a";
import { flattenForm, formPosition } from "./position.js?v=20261225a";
import { onGuitar } from "./fretboard.js?v=20261225a";

const pc = (n) => ((n % 12) + 12) % 12;
/** The nearest way to another key, from 5 semitones down to 6 up. */
const near = (n) => (pc(n) > 6 ? pc(n) - 12 : pc(n));

/** The chords of a form in order. A chord that goes on over the bar line is one entry. */
export function chordRuns(form, beats) {
  const out = [];
  for (const s of flattenForm(form, beats)) {
    const c = parseChord(s.chord);
    if (!c) continue;
    const last = out[out.length - 1];
    if (last && last.chord === s.chord) last.span += s.span;
    else {
      const kind = c.quality === "sus4" ? "sus" : classOf(c.quality);
      out.push({ chord: s.chord, root: c.root, quality: c.quality, kind, altered: c.quality === "7alt", beat: s.bar * beats + s.start, span: s.span });
    }
  }
  return out;
}

/** The length of a lick in beats, counted in whole bars. */
export const lickSpan = (lick) => lick.over.length * lick.beats;

/** The key of a lick: ii-V in C is in C, and one chord is in the key of its root. */
export function keyOf(lick) {
  const runs = chordRuns(lick.over, lick.beats);
  const last = runs[runs.length - 1];
  return pc(runs.length > 1 && (last.kind === "dom" || last.kind === "sus") ? last.root + 5 : last.root);
}

/** Every place in the form where the lick fits: [{lickId, beat, span, shift, chords}], `shift` in semitones from the lick as saved. */
export function placesFor(lick, form, beats) {
  if (lick.beats !== beats) return [];
  const runs = chordRuns(form, beats);
  const own = chordRuns(lick.over, beats);
  const span = lickSpan(lick);
  const n = own.length;
  const out = [];
  const push = (i, beat, shift) => out.push({ lickId: lick.id, beat, span, shift: near(shift), chords: runs.slice(i, i + n).map((r) => r.chord) });
  if (n === 1) {
    const c = own[0];
    const scan = (shiftTo) =>
      runs.forEach((r, i) => {
        // A plain line has a 9th and a 13th that clash with an altered dominant.
        const shift = r.altered && !c.altered ? null : shiftTo(r);
        if (shift === null) return;
        // A long chord has room for the lick more than once.
        for (let b = r.beat; b + span <= r.beat + r.span; b += Math.max(span, 2 * beats)) push(i, b, shift);
      });
    scan((r) => (r.kind === c.kind ? r.root - c.root : null));
    // The ii and the V of one key share a scale, so a Dm7 line also works on G7 and on Gsus4.
    const five = (k) => k === "dom" || k === "sus";
    if (!out.length) {
      scan((r) => {
        if (c.kind === "min" && five(r.kind)) return r.root - 5 - c.root;
        if (five(c.kind) && r.kind === "min") return r.root + 5 - c.root;
        return five(c.kind) && five(r.kind) ? r.root - c.root : null;
      });
    }
    return out;
  }
  for (let i = 0; i + n <= runs.length; i++) {
    const shift = runs[i].root - own[0].root;
    if (!own.every((c, k) => runs[i + k].kind === c.kind && pc(runs[i + k].root - c.root - shift) === 0)) continue;
    // The last chord must come at about the same moment as in the lick, and the lick must have room to end.
    const start = runs[i].beat;
    const last = runs[i + n - 1];
    const arrive = last.beat - start;
    if (arrive < span && arrive >= (span * (n - 1)) / n / 2 && last.beat + last.span - start >= span) push(i, start, shift);
  }
  return out;
}

/**
 * Plans the calls chorus by chorus: a function from the chorus number to its calls. `density` is 1, 2 or "all" calls
 * in a chorus. Places you had less often come first, then keys where `used(lickId, shift)` is low.
 */
export function planCalls(places, density, beats, used = () => 0) {
  const gap = density === "all" ? 0 : 2 * beats;
  const want = density === "all" ? places.length : density;
  const times = new Map(places.map((p) => [p, 0]));
  const done = [];
  const next = (chorus) => {
    const order = [...places].sort((a, b) => times.get(a) - times.get(b) || used(a.lickId, a.shift) - used(b.lickId, b.shift) || a.beat - b.beat || (a.lickId < b.lickId ? -1 : 1));
    const picked = [];
    for (const p of order) {
      if (picked.length >= want) break;
      if (picked.every((q) => p.beat >= q.beat + q.span + gap || q.beat >= p.beat + p.span + gap)) picked.push(p);
    }
    for (const p of picked) times.set(p, times.get(p) + 1);
    return picked.sort((a, b) => a.beat - b.beat).map((p) => ({ ...p, chorus }));
  };
  return (chorus) => {
    while (done.length <= chorus) done.push(next(done.length));
    return done[chorus];
  };
}

/** The call you play now, or the next one. `total` is the length of the form in beats. */
export function callAt(plan, total, beat) {
  const c = Math.max(0, Math.floor(beat / total));
  for (let k = c; k < c + 3; k++) {
    for (const call of plan(k)) {
      const start = k * total + call.beat;
      if (beat < start + call.span) return { call, start, now: beat >= start };
    }
  }
  return null;
}

/** When to knock before a call: the two beats before it. Beats from the top of the first chorus, in [from, to). */
export function knocksIn(plan, total, from, to) {
  const out = [];
  for (let k = Math.max(0, Math.floor(from / total)); k <= Math.floor((to + 2) / total); k++) {
    for (const call of plan(k)) for (const b of [k * total + call.beat - 2, k * total + call.beat - 1]) if (b >= from && b < to) out.push(b);
  }
  return out;
}

/** The chord under each note of a lick. A note a touch before a change belongs to the next chord. */
export function chordsUnder(lick) {
  const where = formPosition(lick.over, lick.beats);
  const end = lickSpan(lick) - 0.01;
  return lick.notes.map((n) => where.at(Math.min(end, Math.max(0, n.beat + 0.2))).slot.chord);
}

/**
 * A phrase from a take as a lick: `notes` are [{midi, beat}] with the beats of the take, count-in included. The lick
 * starts at a bar line, and a pick-up in the last beat of a bar belongs to the bar after it.
 * @returns {{notes:object[], over:string[][]}|null}
 */
export function phraseFrom(notes, form, beats, countIn = 0) {
  if (notes.length < 2) return null;
  const where = formPosition(form, beats, countIn);
  const end = notes[notes.length - 1].beat;
  let bar = Math.max(countIn, Math.floor(notes[0].beat / beats + 0.05));
  if (notes[0].beat - bar * beats >= beats - 1.1 && end >= (bar + 1) * beats + 0.5) bar++;
  const last = Math.max(bar, Math.floor(end / beats + 0.02));
  const over = [];
  for (let b = bar; b <= last; b++) over.push(where.ofBar(b).slots.map((s) => s.chord));
  return {
    over,
    notes: notes.map((n, i) => ({ midi: n.midi, beat: n.beat - bar * beats, dur: Math.min(1, Math.max(0.1, ((notes[i + 1]?.beat ?? n.beat + 1) - n.beat) * 0.9)) })),
  };
}

/** A lick moved to another key. The line stays on the neck, and each note keeps its rhythm. */
export function moveLick(lick, shift) {
  if (!shift) return lick;
  return {
    ...lick,
    over: lick.over.map((bar) => bar.map((c) => transposeChord(c, shift))),
    notes: onGuitar(lick.notes.map((n) => ({ ...n, midi: n.midi + shift, string: undefined }))),
  };
}

/** Whether the notes of these chords read better with flats. */
export const flatsFor = (over) => analyze(over).flats;

/** The bars that follow a lick while you rest: a ii-V goes home, and any other line stays on its last chord. */
function restChord(over, beats) {
  const runs = chordRuns(over, beats);
  const last = runs[runs.length - 1];
  if (runs.length < 2 || last.kind !== "dom") return last.chord;
  return formatChord({ root: last.root + 5, quality: runs[0].kind === "hdim" ? "m7" : "maj7" });
}

/** One practice unit: the lick, then at least one bar of rest, in 2, 4, 8 or 16 bars. */
function unit(lick) {
  const n = [2, 4, 8, 16].find((x) => x > lick.over.length) ?? lick.over.length + 1;
  const rest = restChord(lick.over, lick.beats);
  return [...lick.over, ...Array.from({ length: n - lick.over.length }, () => [rest])];
}

/** The keys in fourths, as jazz tunes move. */
export const CYCLE = [0, 5, 10, 3, 8, 1, 6, 11, 4, 9, 2, 7];

/** A small form to practise a lick in one key: the lick, a rest, and again. */
export function practiceForm(lick, key = keyOf(lick)) {
  const one = unit(moveLick(lick, near(key - keyOf(lick))));
  return one.length === 2 ? [...one, ...one.map((b) => [...b])] : one;
}

/** One form through all twelve keys in fourths, from the key of the lick. Null when it does not fit in `most` bars. */
export function allKeysForm(lick, most = 64) {
  const one = unit(lick);
  if (one.length * 12 > most) return null;
  return CYCLE.flatMap((up) => one.map((bar) => bar.map((c) => transposeChord(c, up))));
}
