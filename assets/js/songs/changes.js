// Changes that a person makes to a chart, kept in the key of the chart, so the key can still move. Pure code.
import { transposeChord } from "../metronome/chords.js?v=20270101g";

const same = (a, b) => a.length === b.length && a.every((c, i) => c === b[i]);
const moved = (form, by) => form.map((bar) => bar.map((c) => transposeChord(c, by)));

/**
 * The chart after an edit. `next` are the bars as the page shows them, `shift` semitones above the chart. Bars at the
 * start and at the end that did not change stay as they are written, also the chords that only an iReal chart has.
 */
export function editChart({ form, full }, next, shift = 0) {
  const shown = moved(form, shift);
  const most = Math.min(shown.length, next.length);
  let head = 0;
  while (head < most && same(shown[head], next[head])) head++;
  let tail = 0;
  while (tail < most - head && same(shown[shown.length - 1 - tail], next[next.length - 1 - tail])) tail++;
  const fresh = moved(next.slice(head, next.length - tail), (12 - shift) % 12);
  const join = (rows) => [...rows.slice(0, head), ...fresh, ...rows.slice(rows.length - tail)].map((bar) => [...bar]);
  return { form: join(form), full: full ? join(full) : null };
}

/** True when the chart is the one the song came with. */
export const isWritten = (a, b) => a.form.length === b.form.length && a.form.every((bar, i) => same(bar, b.form[i]));
