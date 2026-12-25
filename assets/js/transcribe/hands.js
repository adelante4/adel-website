// The two hands on the neck: which string, fret and finger plays each note, and where the fingertips and the pick are at any moment. Pure code.
// Lengths are in metres from the bridge. String 0 is the high E.

export const OPEN = [64, 59, 55, 50, 45, 40];
export const STRING_NAMES = ["high E", "B", "G", "D", "A", "low E"];
export const TOP_FRET = 15;

export const clamp = (x, a, b) => Math.min(b, Math.max(a, x));
export const ease = (x) => (x <= 0 ? 0 : x >= 1 ? 1 : x * x * (3 - 2 * x));
// How many numbers in a sorted list are at or below x.
export const upper = (a, x) => { let l = 0, h = a.length; while (l < h) { const m = (l + h) >> 1; if (a[m] <= x) l = m + 1; else h = m; } return l; };

// Every place on the neck that sounds a note.
export const placesOf = (midi) => OPEN.map((o, s) => ({ s, f: midi - o })).filter((k) => k.f >= 0 && k.f <= TOP_FRET);

const finger = (f, p) => (f === 0 ? 0 : clamp(f - p + 1, 1, 4));

/**
 * The fingering: the cheapest way through all notes over string, fret and hand position. A hand that moves costs the most, the more so
 * when there is little time. `locks` holds the strings that the player chose: { note number: string }. A note with a string of its
 * own (`s`, from a tab) is played there, unless the player chose another.
 * Gives { s, f, p, k, on, off, hold } for each note: string, fret, hand position, finger (0 is an open string), start, end, and until when the finger stays down.
 */
export function fingering(notes, locks = {}) {
  if (!notes.length) return [];
  const rows = notes.map((n, i) => {
    const all = placesOf(n.midi), own = all.filter((k) => k.s === (locks[i] ?? n.s)), out = []; // the player's choice, else the tab's
    for (const { s, f } of own.length ? own : all) {
      if (f === 0) { for (let p = 1; p <= TOP_FRET - 2; p++) out.push({ s, f, p, k: 0, cost: 1.4 + 0.1 * p }); continue; }
      for (let p = Math.max(1, f - 4); p <= f + 1; p++) out.push({ s, f, p, k: finger(f, p), cost: (f < p ? 1.6 : f - p === 4 ? 0.9 : 0) + 0.12 * Math.max(0, 3 - p) + 0.15 * Math.max(0, p - 9) });
    }
    return out;
  });
  let costs = rows[0].map((y) => y.cost);
  const from = [null];
  for (let t = 1; t < rows.length; t++) {
    const gap = Math.max(0.03, notes[t].t - notes[t - 1].t), back = [];
    costs = rows[t].map((y, j) => {
      let best = Infinity;
      rows[t - 1].forEach((x, i) => {
        const dp = Math.abs(y.p - x.p), ds = Math.abs(y.s - x.s);
        let c = costs[i] + y.cost + (dp ? (1.2 + 0.7 * dp) * clamp(0.2 / gap, 0.15, 1.5) : 0) + 0.12 * ds + (ds > 1 && gap < 0.2 ? 0.5 * (ds - 1) : 0);
        // The same finger on another fret has to jump; on the next string it has to roll.
        if (x.k && x.k === y.k) { if (x.f !== y.f) c += 1.5 * Math.min(1.5, 0.15 / gap); else if (ds && gap < 0.2) c += 0.35; }
        if (c < best) { best = c; back[j] = i; }
      });
      return best;
    });
    from.push(back);
  }
  const way = [];
  let j = costs.indexOf(Math.min(...costs));
  for (let t = rows.length - 1; t >= 0; t--) { const { s, f, p, k } = rows[t][j]; way[t] = { s, f, p, k, on: notes[t].t }; j = from[t]?.[j]; }
  way.forEach((g, i) => {
    const next = way[i + 1];
    g.off = Math.min(g.on + Math.max(notes[i].len, 0.06), next ? next.on : Infinity);
    // The same finger elsewhere, or a hand that moves two frets or more: the note ends early to make way.
    const again = next && next.k === g.k && (next.f !== g.f || next.s !== g.s), leap = next && g.k && Math.abs(next.p - g.p) > 1;
    if (again || leap) g.off = Math.min(g.off, Math.max(g.on + 0.5 * (next.on - g.on), next.on - (leap ? 0.17 : 0.11)));
  });
  // A finger stays down while higher fingers play the same string.
  way.forEach((g, i) => {
    g.hold = g.off;
    for (let n = i + 1; n < way.length && n < i + 4; n++) {
      const x = way[n];
      if (!g.k || x.s !== g.s || x.p !== g.p || x.k <= g.k || x.f <= g.f || x.on - g.on > 0.9 || x.on - way[n - 1].off > 0.12) break;
      g.hold = x.off;
    }
  });
  return way;
}

// ---- the neck ----
export const SCALE = 0.648;
export const fretAt = (n) => SCALE * 2 ** (-n / 12);
// Where a finger presses: just behind the fret. Also between two frets, for a hand on the move.
const press = (f) => fretAt(f) + 0.36 * (fretAt(f - 1) - fretAt(f));
export const pressAt = (f) => { if (f <= 0) return SCALE; const a = Math.floor(f); return press(a) + (press(a + 1) - press(a)) * (f - a); };
export const gapAt = (x) => 0.0104 - (0.0034 * x) / SCALE;
export const stringAt = (s, x) => (s - 2.5) * gapAt(x);

/** The motion of both hands. The hands move at the speed of a hand, not of the music, so each question also takes the playing speed. */
export function motion(way) {
  const on = way.map((g) => g.on);
  const byFinger = [1, 2, 3, 4].map((k) => way.filter((g) => g.k === k)), starts = byFinger.map((l) => l.map((g) => g.on));
  let d = 1;
  const strokes = on.map((t, i) => (d = i && t - on[i - 1] < 0.45 ? -d : 1)); // alternate picking, a downstroke after a rest

  // The hand position (in frets) and the string it is over.
  function handAt(t, rate) {
    const i = upper(on, t) - 1, over = (j) => ((way[j - 1] || way[j]).s + way[j].s + (way[j + 1] || way[j]).s) / 3 - 2.5;
    if (i < 0) return [way[0].p, way[0].s - 2.5];
    if (i >= way.length - 1) return [way[i].p, over(i)];
    const gap = way[i + 1].on - way[i].on, w = Math.min(0.34 * rate, gap * 0.95), u = ease((t - way[i + 1].on + w) / w);
    return [way[i].p + (way[i + 1].p - way[i].p) * u, over(i) + (over(i + 1) - over(i)) * u];
  }
  return {
    on,
    /** Each fingertip as [x, y, how far down 0 to 1, sounding, idle share 0 to 1, how firmly it holds the hand in place 0 to 1]. An idle finger is over its own fret and the string of the hand. */
    tips(t, rate) {
      const [p, y] = handAt(t, rate);
      const o = byFinger.map((list, k) => {
        const rx = pressAt(p + k), ry = y * gapAt(rx) - 0.002, i = upper(starts[k], t) - 1, last = list[i], next = list[i + 1];
        let wa = 0, wb = 0, A = [rx, ry], B = A, sounding = false, held = 0, pin = 0;
        if (last) { const x = pressAt(last.f); A = [x, stringAt(last.s, x)]; sounding = t < last.off; held = t < last.hold ? 1 : 0; pin = held || 1 - ease((t - last.hold) / (0.07 * rate)); wa = held || 1 - ease((t - last.hold) / (0.17 * rate)); }
        if (next) { const x = pressAt(next.f), w = clamp(next.on - (last ? last.hold : 0), 0.033 * rate, 0.18 * rate); B = [x, stringAt(next.s, x)]; wb = held ? 0 : ease((t - next.on + w) / w); }
        if (wa + wb > 1) wa = 1 - wb;
        const z = 1 - wa - wb, down = Math.max(held, wb > 0.6 ? ease((wb - 0.6) / 0.4) : 0, wa > 0.5 && !held ? ease((wa - 0.5) / 0.5) : 0);
        return [A[0] * wa + B[0] * wb + rx * z, A[1] * wa + B[1] * wb + ry * z, down, sounding, z, Math.max(pin, wb > 0.5 ? ease((wb - 0.5) / 0.5) : 0)];
      });
      return { p, y, o };
    },
    /** Where across the strings an idle finger (0 to 3) is. */
    over(t, rate, k) { const [p, y] = handAt(t, rate); return y * gapAt(pressAt(p + k)) - 0.002; },
    /** The pick as [y, how close to the strings 0 to 1]. */
    pick(t, rate) {
      const i = upper(on, t), a = i ? i - 1 : 0, b = Math.min(i, way.length - 1), Y = (j) => stringAt(way[j].s, 0.15), s = 0.0045;
      if (!i) return [Y(0) + s, 1];
      const gap = i < way.length ? on[b] - on[a] : 1, h = Math.min(0.03 * rate, gap * 0.3);
      if (t < on[a] + h) return [Y(a) + strokes[a] * s * (1 - 2 * (0.5 + 0.5 * ease((t - on[a]) / h))), 1];
      if (i >= way.length) return [Y(a) - strokes[a] * s, 0];
      const y0 = Y(a) - strokes[a] * s, y1 = Y(b) + strokes[b] * s, w = Math.min(0.25 * rate, gap - 2 * h), u = ease((t - (on[b] - h - w)) / w);
      if (t > on[b] - h) return [Y(b) + strokes[b] * s * (1 - ease((t - on[b] + h) / h)), 1];
      return [y0 + (y1 - y0) * u, 1 - 0.8 * Math.sin(Math.PI * u) * (Math.abs(y1 - y0) > 0.012 ? 1 : 0.3)];
    },
  };
}
