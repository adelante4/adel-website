// The form game: the chart is hidden, the band plays, and you tap at the start of each section. Pure code.
import { detectForm } from "./sections.js?v=20261225y";

/** Two choruses are enough to know if you hear the form. A short form plays more often. */
export const chorusesFor = (bars) => (bars >= 24 ? 2 : bars >= 12 ? 3 : 4);

/** The moments to tap, in beats from the top. The first top is given, and the last mark is the top after the last chorus. */
export function formMarks(form, beats, choruses = chorusesFor(form.length)) {
  const found = detectForm(form);
  const inside = (found?.sections ?? []).filter((s) => s.start > 0).map((s) => ({ label: s.label, bar: s.start }));
  const out = [];
  for (let c = 0; c < choruses; c++) {
    for (const s of inside) out.push({ label: s.label, beat: (c * form.length + s.bar) * beats, chorus: c });
    out.push({ label: "Top", beat: (c + 1) * form.length * beats, chorus: c });
  }
  return out;
}

/** How far from a mark is still right, in beats: one beat, or 0.6 seconds in a fast tune. */
export const nearFor = (bpm) => Math.max(1, (0.6 * bpm) / 60);

/**
 * Matches your taps with the marks. A tap within `near` beats is right, within one bar is close, and any other tap is extra.
 * @returns {{marks:object[], extra:number, score:number}}  score from 0 to 100
 */
export function scoreForm(marks, taps, beats = 4, near = 1) {
  const reach = Math.max(beats, near);
  const free = [...taps];
  const out = marks.map((m) => {
    let best = -1;
    free.forEach((t, i) => {
      const d = Math.abs(t - m.beat);
      if (d <= reach && (best < 0 || d < Math.abs(free[best] - m.beat))) best = i;
    });
    if (best < 0) return { ...m, off: null, verdict: "missed" };
    const off = free.splice(best, 1)[0] - m.beat;
    return { ...m, off, verdict: Math.abs(off) <= near ? "right" : "close" };
  });
  const points = out.reduce((s, m) => s + (m.verdict === "right" ? 1 : m.verdict === "close" ? 0.5 : 0), 0) - free.length * 0.5;
  return { marks: out, extra: free.length, score: Math.max(0, Math.round((points / Math.max(1, marks.length)) * 100)) };
}
