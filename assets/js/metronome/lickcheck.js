// Finds your saved licks in what you just played, and says how each one came out. Pure code.
//
// The line you played and the lick are compared like two words: a wrong, a missing and an extra note each count as one
// error. A long lick may differ in a note or two and is still the lick. The octave is free. When the lick is right but in
// another key, the answer says how far off. Beats count from the top of the first chorus.

const pc = (n) => ((n % 12) + 12) % 12;
/** How many errors a lick of n notes may have. */
const allowed = (n) => (n < 5 ? 0 : Math.max(1, Math.floor(n * 0.2)));
const count = (hits) => hits.filter(Boolean).length;

/**
 * The part of a line that is most like the lick, `shift` semitones away.
 * @returns {{from:number, to:number, shift:number, errors:number, hits:boolean[]}|null}  `from` and `to` are places in the line
 */
export function closest(line, lick, shift) {
  const n = lick.length;
  const m = line.length;
  if (!n || !m) return null;
  const same = (i, j) => line[j - 1].midi === lick[i - 1] + shift;
  const d = Array.from({ length: n + 1 }, (_, i) => {
    const row = new Int16Array(m + 1);
    row[0] = i;
    return row;
  });
  for (let i = 1; i <= n; i++) for (let j = 1; j <= m; j++) d[i][j] = Math.min(d[i - 1][j - 1] + (same(i, j) ? 0 : 1), d[i - 1][j] + 1, d[i][j - 1] + 1);
  let end = 0;
  for (let j = 1; j <= m; j++) if (d[n][j] < d[n][end]) end = j;
  const hits = lick.map(() => false);
  let i = n;
  let j = end;
  let from = end;
  let to = -1;
  while (i > 0) {
    if (j > 0 && d[i][j] === d[i - 1][j - 1] + (same(i, j) ? 0 : 1)) {
      if (same(i, j)) {
        hits[i - 1] = true;
        from = j - 1;
        if (to < 0) to = j - 1;
      }
      i--;
      j--;
    } else if (d[i][j] === d[i - 1][j] + 1) i--;
    else j--;
  }
  return to < 0 ? null : { from, to, shift, errors: d[n][end], hits };
}
const better = (a, b) => (!a ? b : b && b.errors < a.errors ? b : a);

/**
 * How a lick came out where the page called for it.
 * `ok`: 0 not yet, 1 almost, 2 yes. `off`: semitones from the right key. `late`: beats after the right moment.
 */
export function judge(line, lick, call, start) {
  const midi = lick.notes.map((n) => n.midi);
  const of = midi.length;
  const around = line.filter((n) => n.beat > start - 2 && n.beat < start + call.span + 2.5);
  const none = { ok: 0, right: 0, of, hits: midi.map(() => false), off: 0, late: 0, silent: !around.length, from: 0, to: 0 };
  let best = null;
  for (const octave of [0, 12, -12]) best = better(best, closest(around, midi, call.shift + octave));
  let off = 0;
  if (!best || best.errors > allowed(of)) {
    // Maybe the lick is right, but in another key.
    let other = null;
    for (let s = -18; s <= 18; s++) if (pc(s - call.shift)) other = better(other, closest(around, midi, s));
    if (other && of >= 5 && other.errors <= allowed(of)) {
      best = other;
      off = pc(other.shift - call.shift);
      if (off > 6) off -= 12;
    }
  }
  if (!best) return none;
  const right = count(best.hits);
  const late = around[best.from].beat - start - lick.notes[best.hits.indexOf(true)].beat;
  // A part of a lick can also be a simple scale. It counts when most of it is there, or when it comes at the right moment.
  const part = right >= Math.max(4, of * 0.5) && best.errors <= of * 0.5 && (right >= of * 0.75 || Math.abs(late) <= 1.1);
  // Every note in the right order, with others between them: an extra pick noise, or the band in the microphone.
  const whole = of >= 8 && right === of && best.errors <= of * 0.4;
  const ok = off ? 1 : best.errors <= allowed(of) || whole ? 2 : part ? 1 : 0;
  if (!ok) return none;
  return { ok, right, of, hits: best.hits, off, late, silent: false, from: around[best.from].beat, to: around[best.to].beat };
}

/** Licks that came out where nobody called for them. Only a clear answer counts, because a scale can look like a lick. */
export function strays(line, licks, taken = []) {
  const free = line.map((n) => !taken.some((t) => t.ok > 0 && n.beat >= t.from && n.beat <= t.to));
  const out = [];
  const long = licks.filter((l) => l.notes.length >= 6).sort((a, b) => b.notes.length - a.notes.length);
  for (const lick of long) {
    const midi = lick.notes.map((n) => n.midi);
    const beats = lick.notes[midi.length - 1].beat - lick.notes[0].beat;
    if (!(beats > 0)) continue;
    for (let s = -18; s <= 18; s++) {
      let a = 0;
      while (a < line.length) {
        while (a < line.length && !free[a]) a++;
        let b = a;
        while (b < line.length && free[b]) b++;
        const part = line.slice(a, b);
        const m = closest(part, midi, s);
        if (!m || m.errors > Math.floor(midi.length / 8)) {
          a = b;
          continue;
        }
        const pace = (part[m.to].beat - part[m.from].beat) / beats;
        if (pace > 0.4 && pace < 2.5) out.push({ lickId: lick.id, shift: s, beat: part[m.from].beat - lick.notes[m.hits.indexOf(true)].beat, from: part[m.from].beat, to: part[m.to].beat });
        for (let i = m.from; i <= m.to; i++) free[a + i] = false;
      }
    }
  }
  return out.sort((a, b) => a.beat - b.beat);
}

/**
 * One take with calls. Tell it which call is due (`ask`), give it every note (`hear`), and tell it the time (`settle`):
 * an answer comes about two beats after the lick should be over.
 */
export function createCheck(lickOf) {
  const line = [];
  const answers = [];
  let waiting = [];
  let sin = 0;
  let cos = 0;
  // The guitar may be a little away from concert pitch. The offset is learned from every note.
  const inTune = () => {
    const off = Math.atan2(sin, cos) / (2 * Math.PI);
    return line.map((n) => ({ beat: n.beat, midi: n.raw === null ? null : Math.round(n.raw - off) }));
  };
  const decide = (due) => {
    waiting = waiting.filter((w) => !due.includes(w));
    if (!due.length) return [];
    const now = inTune();
    const out = due.flatMap((w) => {
      const lick = lickOf(w.call.lickId);
      return lick ? [{ ...judge(now, lick, w.call, w.start), call: w.call, start: w.start }] : [];
    });
    answers.push(...out);
    return out;
  };
  return {
    answers,
    get heard() {
      return line.length;
    },
    get line() {
      return inTune();
    },
    ask(call, start) {
      if (!waiting.some((w) => w.start === start) && !answers.some((a) => a.start === start)) waiting.push({ call, start });
    },
    hear({ beat, midi }) {
      const raw = midi ?? null;
      if (raw !== null) {
        sin += Math.sin(2 * Math.PI * raw);
        cos += Math.cos(2 * Math.PI * raw);
      }
      line.push({ beat, raw });
    },
    settle: (beat) => decide(waiting.filter((w) => w.start + w.call.span + 2.5 <= beat)),
    /** The end of the take. A call you stopped in the middle counts only when the lick came out. */
    finish(beat) {
      const over = waiting.filter((w) => w.start + w.call.span <= beat + 0.5);
      const cut = waiting.filter((w) => !over.includes(w));
      const out = decide(over);
      const extra = decide(cut).filter((a) => a.ok < 2);
      for (const a of extra) answers.splice(answers.indexOf(a), 1);
      return out;
    },
  };
}

/** One line for each lick and key. "Yes" means it came out at least half of the times. */
export function groupAnswers(answers) {
  const by = new Map();
  for (const a of answers) {
    const k = `${a.call.lickId}:${a.call.shift}`;
    if (!by.has(k)) by.set(k, []);
    by.get(k).push(a);
  }
  return [...by.values()].map((tries) => {
    const yes = tries.filter((t) => t.ok === 2).length;
    return { lickId: tries[0].call.lickId, shift: tries[0].call.shift, chords: tries[0].call.chords, tries, yes, ok: yes * 2 >= tries.length ? 2 : tries.some((t) => t.ok) ? 1 : 0 };
  });
}

/** What to tell the player about one answer. */
export function answerText(a) {
  if (a.silent) return "No notes heard here";
  if (!a.ok) return "The lick was not there";
  const notes = a.right === a.of ? "All notes" : `${a.right} of ${a.of} notes`;
  const semis = Math.abs(a.off);
  const key = a.off ? `, but ${semis} semitone${semis === 1 ? "" : "s"} too ${a.off > 0 ? "high" : "low"}` : "";
  const beats = Math.round(Math.abs(a.late));
  const when = Math.abs(a.late) >= 1.5 ? `, ${beats} beat${beats === 1 ? "" : "s"} ${a.late > 0 ? "late" : "early"}` : "";
  return notes + key + when;
}
