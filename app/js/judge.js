// Says how it went: a note for each chord, a rhythm, a phrase played back, a solo. Pure code.
//
// A note is { beat, pc, dur }: where it starts (in beats from the first bar after the count-in), its name, and how long it
// sounds. An octave never matters. Every score runs from 0 to 1.
import { mod } from "./theory.js?v=20270102d";

const median = (a) => (a.length ? [...a].sort((x, y) => x - y)[a.length >> 1] : 0);

/** How early and how late a note may start and still belong to its chord, in beats. Fast tunes give a little more. */
const EARLY = 0.55;
const lateFor = (span, bpm) => Math.min(span - 0.35, Math.max(1.1, (0.75 * bpm) / 60));

/**
 * One asked note for each chord. `slots`: [{ start, span, pcs }], in beats; any of `pcs` is right.
 * A player who misses may correct the note at once, but three other notes before the right one are a guess.
 * @returns {{ marks: ("right"|"wrong"|"missed")[], offs: (number|null)[], score: number, heard: number }}
 */
export function judgeAlong(notes, slots, bpm = 120, both = false) {
  const offs = [];
  const marks = slots.map((s) => {
    const mine = notes.filter((n) => n.beat >= s.start - EARLY && n.beat < s.start + lateFor(s.span, bpm));
    if (both) {
      // Two notes at once: each of them has to be there.
      const at = s.pcs.map((pc) => mine.findIndex((n) => mod(n.pc) === pc));
      offs.push(at.includes(-1) ? null : mine[Math.max(...at)].beat - s.start);
      return !mine.length ? "missed" : at.includes(-1) || Math.max(...at) > 3 ? "wrong" : "right";
    }
    const at = mine.findIndex((n) => s.pcs.includes(mod(n.pc)));
    offs.push(at < 0 ? null : mine[at].beat - s.start);
    return !mine.length ? "missed" : at >= 0 && at < 3 ? "right" : "wrong";
  });
  return { marks, offs, score: marks.filter((m) => m === "right").length / Math.max(1, slots.length), heard: marks.filter((m) => m !== "missed").length };
}

/**
 * A rhythm. Every device and every player is a little late or early by the same amount, so that amount is taken out first,
 * up to 120 ms. Then each hit must be near its place.
 */
export function judgeRhythm(taps, hits, bpm) {
  const beat = 60 / bpm;
  const near = hits.map((h) => taps.reduce((b, t) => (Math.abs(t - h) < Math.abs(b - h) ? t : b), Infinity) - h).filter((d) => Math.abs(d) < 0.45);
  const shift = Math.max(-0.12 / beat, Math.min(0.12 / beat, median(near)));
  const room = Math.min(0.3, Math.max(0.1 / beat, 0.17));
  const used = new Set();
  const marks = hits.map((h) => {
    let best = -1;
    taps.forEach((t, i) => {
      if (!used.has(i) && Math.abs(t - shift - h) <= room && (best < 0 || Math.abs(t - shift - h) < Math.abs(taps[best] - shift - h))) best = i;
    });
    if (best >= 0) used.add(best);
    return best >= 0 ? "right" : "missed";
  });
  const right = used.size;
  const extra = taps.length - used.size;
  const off = taps.filter((_, i) => used.has(i)).map((t) => hits.reduce((b, h) => (Math.abs(t - h) < Math.abs(t - b) ? h : b)) - t);
  return { marks, extra, score: Math.max(0, right / Math.max(1, hits.length) - (0.5 * extra) / Math.max(1, hits.length)), early: median(off) * beat };
}

/** The longest run of `want` that `got` holds in order, as the places in `want` that were hit. */
function common(got, want) {
  const t = Array.from({ length: got.length + 1 }, () => new Int16Array(want.length + 1));
  for (let i = 1; i <= got.length; i++) for (let j = 1; j <= want.length; j++) t[i][j] = got[i - 1] === want[j - 1] ? t[i - 1][j - 1] + 1 : Math.max(t[i - 1][j], t[i][j - 1]);
  const hit = new Set();
  for (let i = got.length, j = want.length; i && j; ) {
    if (got[i - 1] === want[j - 1] && t[i][j] === t[i - 1][j - 1] + 1) hit.add(--j), i--;
    else if (t[i - 1][j] >= t[i][j - 1]) i--;
    else j--;
  }
  return hit;
}
const folded = (pcs) => pcs.map(mod).filter((p, i, a) => i === 0 || p !== a[i - 1]);

/** A phrase played back: the right notes in the right order. A note that is struck twice counts once, on both sides. */
export function judgeEcho(played, phrase) {
  const want = folded(phrase);
  const got = folded(played);
  const hit = common(got, want);
  const extra = Math.max(0, got.length - hit.size);
  // The marks go back to the notes of the phrase, repeats included.
  let k = -1;
  const marks = phrase.map((p, i) => {
    if (i === 0 || mod(p) !== mod(phrase[i - 1])) k++;
    return hit.has(k) ? "right" : got.length ? "wrong" : "missed";
  });
  return { marks, extra, score: Math.max(0, (hit.size - 0.35 * extra) / Math.max(1, want.length)), heard: got.length };
}

/**
 * A solo. What counts is where a player lands when the chord changes, and the space between phrases.
 * `slots`: [{ start, span, tones: [pc of 1, 3, 5, 7] }]. `total`: length in beats.
 */
export function judgeSolo(notes, slots, total) {
  const landed = slots.map((s, i) => {
    // A chord that only goes on is no change. After four bars it counts again, for tunes that stay on one chord.
    const from = slots.slice(0, i).findLastIndex((x) => x.chord !== s.chord) + 1;
    if (s.chord && (s.start - slots[from].start) % 16) return undefined;
    const on = notes.find((n) => n.beat >= s.start - 0.4 && n.beat < s.start + 0.6) ?? notes.find((n) => n.beat < s.start && n.beat + n.dur > s.start + 0.3);
    if (!on) return null;
    const at = s.tones.map(mod).indexOf(mod(on.pc));
    return { tone: at, third: at === 1, inside: at >= 0 };
  });
  const met = landed.filter((x) => x !== undefined).length;
  const played = landed.filter(Boolean);
  const phrases = notes.reduce((n, x, i) => n + (i === 0 || x.beat - (notes[i - 1].beat + Math.min(notes[i - 1].dur, 2)) >= 1.5 ? 1 : 0), 0);
  const sound = Math.min(total, notes.reduce((t, n, i) => t + Math.min(n.dur, i + 1 < notes.length ? Math.max(0, notes[i + 1].beat - n.beat) : n.dur), 0));
  const busy = new Set();
  for (const n of notes) for (let b = Math.floor(n.beat); b <= n.beat + Math.min(n.dur, 2) - 0.25; b++) if (b >= 0 && b < total) busy.add(b);
  return { notes: notes.length, landed, inside: played.length ? played.filter((x) => x.inside).length / played.length : 0, changes: met, thirds: played.filter((x) => x.third).length, met: played.length, phrases, space: 1 - busy.size / Math.max(1, total), sound };
}

/**
 * What to say about a solo: { ok: true | "mid" | false, good (the head), next, score, missed (slots to look at) }.
 * It is honest: the head says how the goal went, and a solo that missed most chords is not called a good one.
 */
export function soloWords(r, goal = "", slots = []) {
  if (r.notes < 4) return { ok: false, good: "I heard almost nothing", next: "Play a little louder, or tap the notes on the screen.", score: 0, missed: [] };
  const all = Math.max(1, r.changes);
  const pct = Math.round(r.inside * 100);
  const missed = slots.filter((_, i) => r.landed[i] && (goal === "thirds" ? !r.landed[i].third : !r.landed[i].inside));
  const grade = (score) => (score >= 0.8 ? true : score >= 0.5 ? "mid" : false);
  if (goal === "thirds") {
    const score = Math.min(1, r.thirds / all / 0.7);
    return { ok: grade(score), good: `${r.thirds} of ${all} chord changes met on the 3rd`, next: r.thirds === all ? "Everyone hears the chords change in your line." : score >= 0.8 ? "Most of the changes can be heard in your line." : "Play less between the chords, and have the next 3rd ready before the chord comes.", score, missed };
  }
  // Notes at random meet a chord about one time in three. That is worth nothing here.
  const inside = Math.max(0, Math.min(1, (r.inside - 0.35) / 0.4));
  const there = Math.min(1, r.met / all / 0.4);
  if (goal === "space") {
    const room = Math.min(1, r.space / 0.3) * Math.min(1, r.phrases / 3);
    const score = Math.min(room, 0.4 + 0.6 * inside);
    return { ok: grade(score), good: room >= 0.8 ? `${r.phrases} phrases with room between them` : "Almost no rest between your ideas", next: room < 0.8 ? "Play for two bars, then rest for two bars. Count them." : inside < 0.5 ? `Only ${pct}% of the chord changes met on a note of the chord. The red ones got away.` : "Your ideas have time to be heard.", score, missed };
  }
  const score = inside * there;
  const good = `${pct}% of the chord changes met on a note of the chord`;
  const next = there < 1 ? "You were silent at most of the chord changes. Play through a few of them." : r.inside < 0.55 ? "Play less, and aim for one note: the 3rd, right when the chord changes." : r.space < 0.15 ? "Next time rest for two bars after every idea." : r.thirds < r.met * 0.25 ? "Next time land on a 3rd when the chord changes. It says the most about a chord." : "Next time take one idea and play it three times, a little different each time.";
  return { ok: grade(score), good, next, score, missed };
}
