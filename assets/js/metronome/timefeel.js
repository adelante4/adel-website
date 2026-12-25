// Time feel: what the notes of a take say about where you sit against the band. Pure code.
//
// The measures here are the ones used in the research on recorded jazz solos, so a take can be read the same way:
//   - Downbeat delay and offbeat delay. A "downbeat" is the first eighth of a beat, an "offbeat" the second.
//     On records, soloists tend to place downbeats a little after the rhythm section and offbeats with it
//     (Friberg & Sundström 2002; Nelias et al. 2022: about 30 ms, or 9% of a beat, at medium tempos, and less
//     as the tempo rises). Delaying both alike did not raise swing ratings in the Nelias experiment.
//   - Swing ratio (beat-upbeat ratio, Benadon 2006): the long eighth divided by the short one, taken from each
//     downbeat-offbeat pair. Most recorded soloists are below 1.5:1 (Nelias et al. 2022); drummers go from
//     about 3.5:1 at slow tempos to 1:1 at fast ones (Friberg & Sundström 2002).
//   - Spread: how far single notes scatter around your own average. This is consistency, apart from placement.
// Added for practice: which beat of the bar is early or late, drift over the take, what happens in bars where
// the band is silent, the loudness of offbeats against downbeats, and how the take is paced (phrases and rests).
//
// Every average comes with its uncertainty. A statement is only marked `sure` when the average is at least twice
// its standard error away from zero and there are enough notes, so a report does not teach from noise.
//
// Notes next to each other are not independent: everybody's timing wanders, and a note is late when the one before
// it was. Drummers who play to a click move by about 14 ms this way. So a habit (a lean, a slide, a drift, an early
// beat) must come back phrase after phrase or bar after bar. Those are the things that are counted, not the notes.
import { barPlays } from "./overlay.js?v=20261225m";

const mean = (a) => a.reduce((s, x) => s + x, 0) / a.length;
const median = (a) => {
  const s = [...a].sort((x, y) => x - y);
  const m = s.length >> 1;
  return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2;
};

/** Mean, spread and standard error, after dropping values far from the middle (3 scaled median deviations). */
export function summarize(values, minN = 6) {
  if (!values.length) return { n: 0, mean: 0, sd: 0, se: Infinity, sure: false, outliers: 0 };
  const med = median(values);
  const mad = median(values.map((v) => Math.abs(v - med))) * 1.4826;
  const kept = mad > 0 ? values.filter((v) => Math.abs(v - med) <= 3 * mad + 1e-9) : values;
  const m = mean(kept);
  const sd = kept.length > 1 ? Math.sqrt(kept.reduce((s, v) => s + (v - m) ** 2, 0) / (kept.length - 1)) : 0;
  const se = kept.length > 1 ? sd / Math.sqrt(kept.length) : Infinity;
  return { n: kept.length, mean: m, sd, se, low: m - 1.96 * se, high: m + 1.96 * se, sure: kept.length >= minN && Math.abs(m) > 2 * se, outliers: values.length - kept.length };
}

/** How many standard errors a mean of a few values must be from zero, by the t distribution. z is the limit for many. */
function limit(df, z = 2.58) {
  if (df < 2) return Infinity;
  return z + (z ** 3 + z) / (4 * df) + (5 * z ** 5 + 16 * z ** 3 + 3 * z) / (96 * df * df);
}

/** Is this a habit: does the same thing come back in enough phrases or bars, by chance less than once in a hundred? */
function habit(values, atLeast, minN = 4) {
  const n = values.length;
  if (n < minN) return { n, mean: n ? mean(values) : 0, sure: false };
  const m = mean(values);
  const se = Math.sqrt(values.reduce((s, v) => s + (v - m) ** 2, 0) / (n - 1) / n);
  return { n, mean: m, sure: Math.abs(m) >= atLeast && Math.abs(m) > limit(n - 1) * se };
}

/** Least-squares slope of y against x, with its standard error. */
function slope(xs, ys, minN = 8) {
  const n = xs.length;
  if (n < minN) return { n, slope: 0, se: Infinity, sure: false };
  const mx = mean(xs);
  const my = mean(ys);
  let sxx = 0;
  let sxy = 0;
  for (let i = 0; i < n; i++) {
    sxx += (xs[i] - mx) ** 2;
    sxy += (xs[i] - mx) * (ys[i] - my);
  }
  if (sxx < 1e-12) return { n, slope: 0, se: Infinity, sure: false };
  const b = sxy / sxx;
  let rss = 0;
  for (let i = 0; i < n; i++) rss += (ys[i] - my - b * (xs[i] - mx)) ** 2;
  const se = Math.sqrt(rss / (n - 2) / sxx);
  return { n, slope: b, se, sure: Math.abs(b) > 2 * se };
}

/** Which eighth of which beat a position is, or null when it is neither (a triplet's middle note, a sixteenth). */
function eighthAt(beat, feel) {
  const swung = feel >= 0.56;
  const near = Math.round(beat);
  if (Math.abs(beat - near) <= 0.18) return { kind: "down", whole: near };
  const whole = Math.floor(beat);
  const f = beat - whole;
  return f >= (swung ? 0.45 : 0.4) && f <= (swung ? 0.82 : 0.6) ? { kind: "up", whole } : null;
}

// The lines a phrase may follow: up to WIDEST of a beat either way, in steps of STEP.
const STEP = 0.02;
const WIDEST = 0.3;
/** How far a phrase may wander, in ms, when nobody means it to. */
const WANDER = 60;
const LINES = Array.from({ length: 2 * Math.round(WIDEST / STEP) + 1 }, (_, i) => i * STEP - WIDEST);

/**
 * Read each note against the line of its phrase.
 *
 * Against the bare grid, a swung offbeat that is a sixth of a beat late is as close to the next downbeat as to its
 * own place. But a lean grows over several notes, so the notes around it tell which one it is. For each phrase
 * this finds the most likely line (a Viterbi search over LINES). A line pays for notes that are far from any
 * eighth, for moving fast, and for starting away from the grid. Then every note is read with the line taken out.
 *
 * The line is only used when it explains the phrase clearly better than the grid. Without that, a loose or a busy
 * phrase would get a line drawn through its noise. Phrases of fewer than `minNotes` notes are read on the grid.
 *
 * @returns {{n:object, at:{kind:string, whole:number}|null}[]}
 */
function readNotes(notes, { feel, msPerBeat, from = 0, rest = 1.5, minNotes = 6 }) {
  // A little before the count-in ends still counts: a first note may be early.
  const sorted = notes.filter((n) => n.beat >= from - WIDEST).sort((a, b) => a.beat - b.beat);
  // Your own long eighth, from neighbouring notes. A pair that leans together keeps its length.
  const pairs = [];
  for (let i = 0; i + 1 < sorted.length; i++) {
    const a = eighthAt(sorted[i].beat, feel);
    const b = eighthAt(sorted[i + 1].beat, feel);
    if (a && b && a.kind === "down" && b.kind === "up" && a.whole === b.whole) pairs.push(sorted[i + 1].beat - sorted[i].beat);
  }
  const own = pairs.length >= 6 ? median(pairs) - feel : 0;
  const phrases = [];
  for (const n of sorted) {
    const cur = phrases[phrases.length - 1];
    if (cur && n.beat - cur[cur.length - 1].beat < rest) cur.push(n);
    else phrases.push([n]);
  }
  return phrases.flatMap((phrase) => {
    const line = phrase.length >= minNotes ? followLine(phrase, { feel, own, msPerBeat }) : phrase.map(() => 0);
    return phrase.map((n, i) => ({ n, at: eighthAt(n.beat - line[i], feel) }));
  });
}

/** The most likely line through one phrase, in beats at each note, late is positive. All zero when the grid does. */
function followLine(phrase, { feel, own, msPerBeat }) {
  const wrap = (x) => x - Math.round(x);
  const back = [];
  let cost = null;
  let bare = 0; // what the grid itself costs
  phrase.forEach((n, i) => {
    const ms = msPerBeat(n.beat);
    const loose = Math.max(0.035, 12 / ms); // how far a note may be from the line, in beats
    const seen = LINES.map((l) => {
      if (n.precise === false) return 0;
      const x = n.beat - l;
      const d = Math.min(Math.abs(wrap(x + own / 2)), Math.abs(wrap(x - feel - own / 2)));
      return Math.min((d / loose) ** 2, 6); // capped: a triplet or a slip does not pull the line
    });
    bare += seen[LINES.length >> 1];
    if (!i) {
      cost = LINES.map((l, k) => seen[k] + (l / 0.08) ** 2);
      return;
    }
    const gap = Math.max(0.25, n.beat - phrase[i - 1].beat);
    const pace = 0.04 * Math.sqrt(gap); // how far the line may move by the next note, in beats
    const from = [];
    cost = LINES.map((l, k) => {
      let best = Infinity;
      LINES.forEach((m, j) => {
        const c = cost[j] + ((l - m) / pace) ** 2;
        if (c < best) {
          best = c;
          from[k] = j;
        }
      });
      return best + seen[k] + (l / 0.3) ** 2;
    });
    back.push(from);
  });
  const least = Math.min(...cost);
  // About three misplaced notes' worth, and more in a long phrase, where noise adds up.
  if (bare - least < Math.max(14, 1.2 * phrase.length)) return phrase.map(() => 0);
  let k = cost.indexOf(least);
  const line = [LINES[k]];
  for (let i = back.length - 1; i >= 0; i--) line.unshift(LINES[(k = back[i][k])]);
  return line;
}

/**
 * @param {{beat:number, level?:number, precise?:boolean}[]} notes  beat is counted from the start, bar 0 beat 0
 *   is 0, and already corrected for latency
 * @param {{beats:number, feel:number, msPerBeat:(beat:number)=>number, practice:object, bpmAt?:(beat:number)=>number}} ctx
 *   feel: where the band puts the offbeat inside the beat (0.5 straight, 0.667 triplet swing)
 */
export function analyzeTiming(notes, ctx) {
  const { beats, feel, msPerBeat, practice } = ctx;
  const swung = feel >= 0.56;
  const rows = [];
  for (const { n, at } of readNotes(notes, { feel, msPerBeat, from: practice.countIn * beats })) {
    const ms = msPerBeat(n.beat);
    // The beat the note belongs to: the one it was meant for, even when a wide lean carries it past the next one.
    const whole = at ? at.whole : Math.floor(n.beat);
    const whichBar = Math.floor(whole / beats);
    if (whichBar < practice.countIn) continue;
    const kind = at ? at.kind : "other";
    const grid = whole + (kind === "down" ? 0 : feel);
    const plays = barPlays(practice, whichBar);
    rows.push({ beat: n.beat, grid, whole, bar: whichBar, kind, slot: at ? ((whole % beats) + beats) % beats : 0, ms: at ? (n.beat - grid) * ms : 0, perBeat: ms, level: n.level ?? null, precise: n.precise !== false, withBand: plays.click || plays.groove || plays.harmony });
  }
  const timed = rows.filter((r) => r.kind !== "other" && r.precise);
  const withBand = timed.filter((r) => r.withBand);
  const down = withBand.filter((r) => r.kind === "down");
  const up = withBand.filter((r) => r.kind === "up");
  const sDown = summarize(down.map((r) => r.ms));
  const sUp = summarize(up.map((r) => r.ms));
  const sAll = summarize(withBand.map((r) => r.ms));
  const typicalMs = withBand.length ? median(withBand.map((r) => r.perBeat)) : 0;

  // Each beat of the bar against your own average: "beat 4 is early" means early for you. It is sure when the beat is
  // also off against the notes around it, bar after bar, so a phrase that leans does not accuse a beat.
  const local = againstNeighbours(withBand, sDown.mean, sUp.mean);
  const byBeat = [];
  for (let b = 0; b < beats; b++) {
    const s = summarize(down.filter((r) => r.slot === b).map((r) => r.ms - sDown.mean), 8);
    const near = habit(local.filter((x) => x.slot === b).map((x) => x.ms), 5, 8);
    byBeat.push({ beat: b + 1, ...s, near: near.mean, sure: near.sure && Math.abs(s.mean) >= 5 && s.mean * near.mean > 0 });
  }

  // Swing: every downbeat note followed by an offbeat note in the same beat.
  const pairs = [];
  const levelGaps = [];
  const sorted = [...rows].sort((a, b) => a.beat - b.beat);
  for (let i = 0; i + 1 < sorted.length; i++) {
    const a = sorted[i];
    const b = sorted[i + 1];
    if (a.kind !== "down" || b.kind !== "up" || !a.withBand) continue;
    if (b.whole !== a.whole) continue;
    const share = b.beat - a.beat;
    if (share <= 0.2 || share >= 0.9) continue;
    if (a.precise && b.precise) pairs.push(share);
    if (a.level !== null && b.level !== null) levelGaps.push(b.level - a.level);
  }
  const sShare = summarize(pairs, 6);
  const ratio = (x) => x / (1 - x);
  const swing = {
    n: sShare.n,
    share: sShare.mean,
    ratio: sShare.n ? ratio(sShare.mean) : null,
    low: sShare.n > 1 ? ratio(sShare.low) : null,
    high: sShare.n > 1 ? ratio(sShare.high) : null,
    band: ratio(feel),
    enough: sShare.n >= 6,
  };
  // Offbeats louder or softer than the downbeats before them, in dB.
  const accent = summarize(levelGaps, 8);

  // Drift over the take, in ms per minute of playing. Four bars make one point.
  const perBeatMin = typicalMs ? 60000 / typicalMs : 0;
  const parts = new Map();
  for (const r of down) {
    const k = Math.floor((r.bar - practice.countIn) / 4);
    if (!parts.has(k)) parts.set(k, []);
    parts.get(k).push(r);
  }
  const blocks = [...parts.values()].filter((p) => p.length >= 4);
  const dr = slope(blocks.map((p) => mean(p.map((r) => r.beat))), blocks.map((p) => mean(p.map((r) => r.ms))), 5);
  const drift = { ...dr, sure: dr.n >= 5 && Math.abs(dr.slope) > limit(dr.n - 2) * dr.se, msPerMinute: dr.slope * perBeatMin };

  // Bars where the band is silent (the gap trainer): how far you have moved by each silent bar.
  let silence = null;
  if (practice.gap) {
    const { audible, silent } = practice.gap;
    const quiet = timed.filter((r) => !r.withBand && r.kind === "down");
    const byBar = [];
    for (let k = 0; k < silent; k++) {
      const s = summarize(quiet.filter((r) => (r.bar - practice.countIn) % (audible + silent) === audible + k).map((r) => r.ms - sDown.mean), 4);
      byBar.push({ bar: k + 1, ...s });
    }
    const all = summarize(quiet.map((r) => r.ms - sDown.mean), 6);
    const sl = slope(quiet.map((r) => ((r.bar - practice.countIn) % (audible + silent)) - audible + (r.grid / beats - Math.floor(r.grid / beats))), quiet.map((r) => r.ms));
    silence = { n: quiet.length, byBar, shift: all, msPerBar: sl.slope, sure: sl.sure };
  }

  // Tempo by tempo (the ladder).
  let byTempo = [];
  if (ctx.bpmAt) {
    const groups = new Map();
    for (const r of withBand) {
      const bpm = Math.round(ctx.bpmAt(r.beat));
      if (!groups.has(bpm)) groups.set(bpm, []);
      groups.get(bpm).push(r.ms);
    }
    byTempo = [...groups.entries()].sort((a, b) => a[0] - b[0]).map(([bpm, v]) => ({ bpm, ...summarize(v, 8) }));
  }

  const line = analyzeLine(rows, { sDown, sUp, sAll, beats, perBeat: typicalMs });

  return {
    notes: rows.length,
    timed: withBand.length,
    other: rows.filter((r) => r.kind === "other").length,
    unplaced: rows.filter((r) => r.kind !== "other" && !r.precise).length,
    msPerBeat: typicalMs,
    swung,
    all: sAll,
    down: { ...sDown, percent: typicalMs ? (sDown.mean / typicalMs) * 100 : 0 },
    up: { ...sUp, percent: typicalMs ? (sUp.mean / typicalMs) * 100 : 0 },
    byBeat,
    swing,
    accent,
    drift,
    silence,
    byTempo,
    line,
    points: withBand.map((r) => ({ beat: r.beat, bar: r.bar, kind: r.kind, slot: r.slot, ms: r.ms })),
  };
}

/** The value at 0 of the least-squares curve a + bx + cx² through some points. Null when they do not fix one. */
function curve(points) {
  const sum = (f) => points.reduce((s, [x, y]) => s + f(x, y), 0);
  const [n, s1, s2, s3, s4] = [0, 1, 2, 3, 4].map((k) => sum((x) => x ** k));
  const [t0, t1, t2] = [0, 1, 2].map((k) => sum((x, y) => x ** k * y));
  const det = n * (s2 * s4 - s3 * s3) - s1 * (s1 * s4 - s3 * s2) + s2 * (s1 * s3 - s2 * s2);
  if (points.length < 5 || Math.abs(det) < 1e-6) return null;
  return (t0 * (s2 * s4 - s3 * s3) - s1 * (t1 * s4 - s3 * t2) + s2 * (t1 * s3 - s2 * t2)) / det;
}

/** Each downbeat against a curve through the other notes within two beats, on both sides of it, in ms. */
function againstNeighbours(rows, down, up) {
  const all = [...rows].sort((a, b) => a.beat - b.beat).map((r) => ({ r, e: r.ms - (r.kind === "down" ? down : up) }));
  const out = [];
  all.forEach((x, i) => {
    if (x.r.kind !== "down") return;
    const near = [];
    for (let j = i - 1; j >= 0 && x.r.whole - all[j].r.whole <= 2; j--) near.push(all[j]);
    const before = near.length;
    for (let j = i + 1; j < all.length && all[j].r.whole - x.r.whole <= 2; j++) near.push(all[j]);
    if (before < 2 || near.length - before < 2) return;
    const fit = curve(near.map((y) => [y.r.grid - x.r.grid, y.e]));
    if (fit !== null) out.push({ slot: x.r.slot, ms: x.e - fit });
  });
  return out;
}

/**
 * The line of each phrase: where your timing goes within a phrase, apart from the scatter of single notes.
 *
 * A soloist may let a phrase lean behind the band and bring it home by the end. That is rubato: the melody moves
 * against a steady rhythm section and returns to it (Ashley 2002). Around one fixed average it looks like spread,
 * and the leans pull the average late. So each phrase is followed with a local average over about a beat and a
 * half either side, and the timing is split three ways:
 *   - control: how far single notes scatter around your own line;
 *   - leans: phrases that move away from home and come back by their last notes;
 *   - slides: phrases that move away and are still away at their end.
 * `home` is where phrases start, and `home.down` / `home.up` are your placement with the line taken out.
 */
function analyzeLine(rows, { sDown, sUp, sAll, beats, perBeat, rest = 1.5, reach = 1.5, minNotes = 8 }) {
  const none = { enough: false, phrases: [], leans: 0, slides: 0, leansSure: false, slidesSure: false, leanMs: 0, control: summarize([]), home: { level: 0, down: summarize([]), up: summarize([]) } };
  const sorted = [...rows].sort((a, b) => a.beat - b.beat);
  const ref = (r) => (r.kind === "down" ? (sDown.n >= 6 ? sDown.mean : sAll.mean) : sUp.n >= 6 ? sUp.mean : sAll.mean);
  // Phrases, split at rests as in analyzePacing; only notes timed against the band are followed.
  const groups = [];
  let cur = null;
  let last = -Infinity;
  for (const r of sorted) {
    if (r.beat - last >= rest || !cur) groups.push((cur = []));
    last = r.beat;
    if (r.kind !== "other" && r.precise && r.withBand) cur.push({ r, e: r.ms - ref(r) });
  }
  const timed = groups.reduce((s, g) => s + g.length, 0);
  if (timed < 24) return none;

  // The line at each note: a straight-line fit to the notes within `reach` beats, so a phrase that is still
  // leaning further does not show up as scatter. Each note's distance from it is scaled up for the note's own
  // pull on the fit (its leverage).
  const residuals = [];
  for (const g of groups) {
    const all = g.reduce((s, x) => s + x.e, 0) / (g.length || 1);
    for (const x of g) {
      const near = g.filter((y) => Math.abs(y.r.beat - x.r.beat) <= reach);
      const k = near.length;
      if (k < 4) {
        x.line = all;
        continue;
      }
      const mx = near.reduce((s, y) => s + y.r.beat, 0) / k;
      const my = near.reduce((s, y) => s + y.e, 0) / k;
      const sxx = near.reduce((s, y) => s + (y.r.beat - mx) ** 2, 0);
      const b = sxx > 1e-9 ? near.reduce((s, y) => s + (y.r.beat - mx) * (y.e - my), 0) / sxx : 0;
      const dx = x.r.beat - mx;
      x.line = my + b * dx;
      const h = 1 / k + (sxx > 1e-9 ? dx ** 2 / sxx : 0);
      if (h < 0.9) residuals.push((x.e - x.line) / Math.sqrt(1 - h));
    }
  }
  const control = summarize(residuals);
  // The first or last two notes of a phrase: any wider and the edge already reaches into the lean.
  const edgeNotes = (g, first) => (first ? g.slice(0, 2) : g.slice(-2)).map((x) => x.e);
  const edge = (g, first) => median(edgeNotes(g, first));
  const long = groups.filter((g) => g.length >= minNotes);
  if (long.length < 3) return { ...none, control };
  // A lean must stand clear of the noise in a local fit, and of a few ms that nobody hears.
  const threshold = Math.max(15, 0.04 * perBeat, (3 * control.sd) / Math.sqrt(5));
  const classify = (home) =>
    long.map((g) => {
      let peak = 0;
      for (const x of g) if (Math.abs(x.line - home) > Math.abs(peak)) peak = x.line - home;
      const end = edge(g, false) - home;
      const kind = Math.abs(peak) < threshold ? "steady" : Math.abs(end) < Math.max(threshold, 0.35 * Math.abs(peak)) ? "lean" : "slide";
      return { start: g[0].r.beat, bar: Math.floor(g[0].r.beat / beats), notes: g.length, kind, peak, end, g };
    });
  // Home: first from where phrases start. Then, once the phrases are read, from every note that is at home:
  // all of a steady phrase, both ends of a lean, the start of a slide. A lean gives only its outermost notes: in a
  // wide one the second note is already well away.
  let home = median(long.map((g) => edge(g, true)));
  for (let pass = 0; pass < 2; pass++) {
    const at = classify(home).flatMap((p) => (p.kind === "steady" ? p.g.map((x) => x.e) : p.kind === "lean" ? [p.g[0].e, p.g[p.g.length - 1].e] : edgeNotes(p.g, true)));
    home = median(at);
  }
  const phrases = classify(home).map(({ g, ...p }) => p);
  const leaning = phrases.filter((p) => p.kind === "lean");
  const sliding = phrases.filter((p) => p.kind === "slide");
  // One phrase that leans can be wandering time. It is a habit when the phrases do the same on average, or when they
  // go further than time wanders by itself.
  const far = Math.max(WANDER, 0.1 * perBeat);
  const middle = habit(long.map((g) => mean(g.slice(Math.floor(g.length / 3), Math.ceil((2 * g.length) / 3)).map((x) => x.e)) - (edge(g, true) + edge(g, false)) / 2), 10);
  const away = habit(long.map((g) => edge(g, false) - edge(g, true)), 10);
  const often = (list, size) => list.filter((p) => Math.abs(p[size]) >= far).length >= Math.max(2, phrases.length / 4);
  const deshaped = (kind) => groups.flat().filter((x) => x.r.kind === kind).map((x) => x.r.ms - (x.line - home));
  return {
    enough: true,
    phrases,
    leans: leaning.length,
    slides: sliding.length,
    leansSure: middle.sure || often(leaning, "peak"),
    slidesSure: away.sure || often(sliding, "end"),
    leanMs: leaning.length ? median(leaning.map((p) => p.peak)) : 0,
    threshold,
    control,
    home: { level: home, down: summarize(deshaped("down")), up: summarize(deshaped("up")) },
  };
}

/**
 * How the take is paced: phrases and the rests between them.
 * A phrase ends when nothing is played for `rest` beats (one and a half by default).
 */
export function analyzePacing(notes, { beats, countIn = 0, rest = 1.5, totalBeats = null } = {}) {
  const list = notes.filter((n) => n.beat >= countIn * beats).sort((a, b) => a.beat - b.beat);
  if (list.length < 2) return { phrases: [], count: 0 };
  const phrases = [];
  let start = list[0].beat;
  let last = start;
  let count = 1;
  const close = () => phrases.push({ start, end: last, notes: count, length: last - start + 0.5 });
  for (let i = 1; i < list.length; i++) {
    const b = list[i].beat;
    if (b - last >= rest) {
      close();
      start = b;
      count = 0;
    }
    last = b;
    count++;
  }
  close();
  const from = countIn * beats;
  const span = (totalBeats ?? last) - from;
  const playing = phrases.reduce((s, p) => s + p.length, 0);
  // Where phrases begin and end, in eighths of the bar (0 is beat 1, 1 is the "and" of 1, ...).
  const eighth = (b) => ((Math.round((b - Math.floor(b / beats) * beats) * 2) % (beats * 2)) + beats * 2) % (beats * 2);
  const starts = new Array(beats * 2).fill(0);
  const ends = new Array(beats * 2).fill(0);
  for (const p of phrases) {
    starts[eighth(p.start)]++;
    ends[eighth(p.end)]++;
  }
  const lengths = phrases.map((p) => p.length);
  return {
    phrases,
    count: phrases.length,
    restShare: span > 0 ? Math.max(0, 1 - playing / span) : 0,
    medianLength: median(lengths),
    longest: Math.max(...lengths),
    starts,
    ends,
    startOnOne: starts[0] / phrases.length,
    startOnBeat: starts.filter((_, i) => i % 2 === 0).reduce((s, x) => s + x, 0) / phrases.length,
    endOnOffbeat: ends.filter((_, i) => i % 2 === 1).reduce((s, x) => s + x, 0) / phrases.length,
    notesPerBeat: playing > 0 ? list.length / playing : 0,
  };
}
