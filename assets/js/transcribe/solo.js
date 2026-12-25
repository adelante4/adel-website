// A solo as notes: reads a MIDI file, keeps one line, splits it into phrases, and says which notes are due. Pure code.
// A note is { t, len, midi, vel }: seconds, seconds, note number, 1 to 127.

import { TOP_FRET } from "./hands.js?v=20261225y";

const LEAD = 0.5; // silence before the first note
const TAIL = 2; // the last note rings out
const LOW = 40, HIGH = 79; // low E to the 15th fret of the high E string

const text = (b) => new TextDecoder().decode(b);
// True for a MIDI file: it holds notes and no sound.
export const isMidi = (b) => b.length > 14 && text(b.subarray(0, 4)) === "MThd";

// ---- MIDI ----
// The tracks of a MIDI file, with times in seconds, and its bar lines. Each track that plays on several channels is split by channel.
export function readMidi(bytes) {
  if (!isMidi(bytes)) throw new Error("This is not a MIDI file.");
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const division = view.getUint16(12);
  let at = 8 + view.getUint32(4);
  const tempos = [], meters = [], lines = [];
  while (at + 8 <= bytes.length) {
    const id = text(bytes.subarray(at, at + 4)), end = Math.min(bytes.length, at + 8 + view.getUint32(at + 4));
    let p = at + 8, tick = 0, status = 0, name = "";
    at = end;
    if (id !== "MTrk") continue;
    const vlq = () => { let v = 0, b; do { b = bytes[p++]; v = v * 128 + (b & 127); } while (b & 128 && p < end); return v; };
    const open = new Map(), byChannel = new Map();
    const close = (key) => { const n = open.get(key)?.shift(); if (n) n.end = tick; };
    while (p < end) {
      tick += vlq();
      if (p >= end) break;
      if (bytes[p] & 128) status = bytes[p++];
      if (status === 0xff) {
        const type = bytes[p++], n = vlq(), d = bytes.subarray(p, p + n);
        p += n;
        if (type === 3 && !name) name = text(d).trim();
        if (type === 0x51 && n === 3) tempos.push({ tick, us: (d[0] << 16) | (d[1] << 8) | d[2] });
        if (type === 0x58 && n >= 2) meters.push({ tick, beats: d[0], unit: 2 ** d[1] });
        if (type === 0x2f) break;
      } else if (status === 0xf0 || status === 0xf7) p += vlq();
      else {
        const kind = status >> 4, channel = status & 15, a = bytes[p++], b = kind === 12 || kind === 13 ? 0 : bytes[p++];
        const key = channel * 128 + a;
        if (kind === 9 && b > 0) {
          const n = { tick, end: null, midi: a, vel: b };
          if (!open.has(key)) open.set(key, []);
          open.get(key).push(n);
          if (!byChannel.has(channel)) byChannel.set(channel, []);
          byChannel.get(channel).push(n);
        } else if (kind === 8 || kind === 9) close(key);
      }
    }
    for (const list of open.values()) for (const n of list) n.end ??= tick;
    for (const [channel, notes] of byChannel) lines.push({ name, channel, drums: channel === 9, notes });
  }

  // Ticks to seconds, through the changes of tempo.
  tempos.sort((x, y) => x.tick - y.tick);
  // Some programs write more than 32767 ticks a beat, which looks like film time. Film time only has these four speeds.
  const smpte = [24, 25, 29, 30].includes(256 - (division >> 8)), perSecond = smpte ? (256 - (division >> 8)) * (division & 255) : 0;
  const map = [{ tick: 0, sec: 0, per: smpte ? 1 / perSecond : 0.5 / division }];
  if (!smpte) for (const k of tempos) { const m = map[map.length - 1]; map.push({ tick: k.tick, sec: m.sec + (k.tick - m.tick) * m.per, per: k.us / 1e6 / division }); }
  const seconds = (tick) => { let i = map.length - 1; while (i && map[i].tick > tick) i--; return map[i].sec + (tick - map[i].tick) * map[i].per; };

  const last = Math.max(0, ...lines.flatMap((l) => l.notes.map((n) => n.end)));
  const bars = [], first = [...meters].sort((x, y) => x.tick - y.tick);
  if (!smpte) {
    if (!first.length || first[0].tick > 0) first.unshift({ tick: 0, beats: 4, unit: 4 });
    first.forEach((m, i) => {
      const long = (division * 4 * m.beats) / m.unit, to = first[i + 1]?.tick ?? last;
      if (long > 0) for (let k = m.tick; k < to && bars.length < 5000; k += long) bars.push(seconds(k));
    });
  }
  return {
    tracks: lines.map((l) => ({ name: l.name, channel: l.channel, drums: l.drums, notes: l.notes.map((n) => ({ t: seconds(n.tick), len: Math.max(0.03, seconds(n.end) - seconds(n.tick)), midi: n.midi, vel: n.vel, beat: smpte ? null : n.tick / division })) })),
    bars, beats: first[0]?.beats ?? 4,
  };
}

// True when the notes sit on the beats, halves, thirds and quarters of the file. A solo taken from a record often does not, and then the file's bars mean nothing.
export function onGrid(notes) {
  if (notes.length < 4 || notes.some((n) => n.beat == null)) return false;
  const near = notes.filter((n) => { const f = n.beat - Math.floor(n.beat); return [0, 1 / 4, 1 / 3, 1 / 2, 2 / 3, 3 / 4, 1].some((g) => Math.abs(f - g) < 0.03); });
  return near.length / notes.length >= 0.75;
}

// One line of single notes: of notes that start together the top one stays, and each note ends when the next begins.
export function oneLine(notes) {
  const sorted = [...notes].sort((x, y) => x.t - y.t || y.midi - x.midi), out = [];
  for (const n of sorted) {
    const p = out[out.length - 1];
    if (p && n.t - p.t < 0.025) { if (n.midi > p.midi) out[out.length - 1] = { ...n, t: p.t }; }
    else out.push({ ...n });
  }
  out.forEach((n, i) => { if (out[i + 1]) n.len = Math.min(n.len, out[i + 1].t - n.t); });
  return out;
}

// The melody in the playing of two hands. The left hand's chords do not belong to it: the line takes high notes, goes on in small steps,
// and leaves a chord between two notes of the melody alone. Each note ends when the next begins.
export function topLine(notes) {
  const all = [...notes].sort((x, y) => x.t - y.t || y.midi - x.midi), n = all.length;
  if (!n) return [];
  // The middle between the hands, near each note: halfway from the low to the high notes of the four seconds around it.
  let a = 0, b = 0;
  const worth = all.map((x) => {
    while (all[a].t < x.t - 2) a++;
    while (b < n && all[b].t <= x.t + 2) b++;
    const near = all.slice(a, b).map((y) => y.midi).sort((p, q) => p - q);
    const middle = Math.min(67, Math.max(57, (near[Math.floor(near.length * 0.1)] + near[Math.floor(near.length * 0.9)]) / 2));
    const covered = all.slice(a, b).some((y) => y.midi > x.midi && y.t < x.t + 0.03 && y.t + y.len > x.t + 0.03);
    const alone = !all.slice(a, b).some((y) => y !== x && Math.abs(y.t - x.t) < 0.03); // the left hand rarely plays one note
    return Math.max(-1, Math.min(1, (x.midi - middle) / 6)) + (alone ? 1.2 : 0) - (covered ? 0.4 : 0);
  });
  // The best path from note to note. A leap costs, less after a rest.
  const best = new Array(n), from = new Array(n).fill(-1);
  for (let i = 0; i < n; i++) {
    best[i] = worth[i];
    for (let j = i - 1, seen = 0; j >= 0 && seen < 24; j--) {
      const gap = all[i].t - all[j].t;
      if (gap < 0.03) continue;
      seen++;
      const leap = Math.max(0, Math.abs(all[i].midi - all[j].midi) - 5) * 0.1 * (gap > 0.6 ? 0.4 : 1);
      if (best[j] - leap + worth[i] > best[i]) { best[i] = best[j] - leap + worth[i]; from[i] = j; }
    }
  }
  const out = [];
  for (let i = best.indexOf(Math.max(...best)); i >= 0; i = from[i]) out.unshift({ ...all[i] });
  out.forEach((x, i) => { if (out[i + 1]) x.len = Math.min(x.len, out[i + 1].t - x.t); });
  return out;
}

// The track that is most likely the solo: named like one, else the one that is most a single line with many notes. -1 when there is none.
export function soloTrack(tracks) {
  const score = (k) => {
    if (k.drums || !k.notes.length) return -1;
    const named = /solo|melod|lead|sax|trumpet|horn|clarinet|flute|trombone|guitar/i.test(k.name) && !/bass/i.test(k.name) ? 1 : 0;
    const mean = k.notes.reduce((s, n) => s + n.midi, 0) / k.notes.length;
    return named + (oneLine(k.notes).length / k.notes.length) * 2 + Math.min(1, k.notes.length / 100) * 0.5 - (mean < 48 ? 1.5 : 0);
  };
  const all = tracks.map(score), top = Math.max(-1, ...all);
  return top < 0 ? -1 : all.indexOf(top);
}

// Brings the notes into the range of the neck: the whole line by octaves when that is enough, else also single notes.
// A line that is written as a tab stays where it is, and only the notes off the neck move: an octave for all would lose every place.
export function onNeck(notes) {
  const out = (by) => notes.filter((n) => n.midi + by < LOW || n.midi + by > HIGH).length;
  const tab = notes.filter((n) => n.s != null).length > notes.length / 2;
  const by = tab ? 0 : [0, -12, 12, -24, 24, -36, 36].reduce((best, k) => (out(k) < out(best) ? k : best), 0);
  let moved = 0;
  const fit = notes.map((n) => {
    let midi = n.midi + by;
    while (midi < LOW) midi += 12;
    while (midi > HIGH) midi -= 12;
    if (midi !== n.midi + by) moved++;
    if (midi === n.midi) return { ...n };
    const { s, f, ...rest } = n; // a note that moves leaves its place in the tab behind
    return { ...rest, midi };
  });
  return { notes: fit, by, moved };
}

// Phrases: the line cut at its rests. A rest counts from 0.45 s, and a cut leaves at least four notes on each side.
export function phrases(notes, rest = 0.45) {
  if (!notes.length) return [];
  const starts = [0];
  notes.forEach((n, i) => {
    const p = notes[i - 1];
    if (p && n.t - p.t - p.len >= rest && i - starts[starts.length - 1] >= 4 && notes.length - i >= 4) starts.push(i);
  });
  return starts.map((s, k) => {
    const next = notes[starts[k + 1]], end = notes[(starts[k + 1] ?? notes.length) - 1];
    return { a: Math.max(0, notes[s].t - 0.1), b: Math.min(next ? next.t - 0.1 : Infinity, end.t + end.len + 0.6), label: `Phrase ${k + 1}` };
  });
}

// A short name for a line of notes, made from its pitches in order. The notes cannot be read back from it.
export function idOf(notes) {
  let h = 0xcbf29ce484222325n;
  for (const n of [...notes].sort((x, y) => x.t - y.t || x.midi - y.midi)) h = BigInt.asUintN(64, (h ^ BigInt(n.midi)) * 0x100000001b3n);
  return h.toString(36);
}

// Reads the solo in a MIDI file. `track` picks a track; without it the page chooses.
export const readSolo = (bytes, track = null) => soloFrom(readMidi(bytes), track);

// The solo in what readMidi or readTab gives. A note keeps the string and fret that a tab wrote for it, as `s` and `f`.
export function soloFrom({ tracks, bars, beats, grid = false }, track = null) {
  const picked = tracks[track] && !tracks[track].drums && tracks[track].notes.length ? track : soloTrack(tracks);
  if (picked < 0) throw new Error("There are no notes in this file.");
  const raw = tracks[picked].notes, tops = oneLine(raw);
  const line = tops.length < raw.length * 0.92 ? topLine(raw) : tops; // chords all the way: a piano, or a guitar that plays both
  const fit = onNeck(line), last = line[line.length - 1];
  // A long silence before the first note goes away. A tab starts at the bar line before its first note, so the band has its beat 1.
  const from = grid ? bars.findLast((t) => t <= line[0].t + 1e-6) ?? line[0].t : line[0].t;
  const by = grid || from > LEAD * 2 ? LEAD - from : 0, dur = last.t + last.len + by + TAIL;
  // A place above the last fret of the page's neck is not kept.
  const notes = fit.notes.map(({ t, len, midi, vel, s, f }) => ({ t: t + by, len, midi, vel, ...(s != null && f <= TOP_FRET ? { s, f } : {}) }));
  return {
    id: idOf(raw), span: last.t - line[0].t, notes, dur, beats, shift: by, phrases: phrases(notes),
    bars: grid || onGrid(raw) ? bars.map((t) => t + by).filter((t) => t >= -1e-6 && t < dur).map((t) => Math.max(0, t)) : [],
    tracks: tracks.map((k, i) => ({ i, name: k.name || `Track ${i + 1}`, count: k.notes.length, drums: k.drums })).filter((k) => !k.drums && k.count), track: picked,
    left: raw.length - line.length, octaves: fit.by / 12, moved: fit.moved, written: notes.filter((n) => n.s != null).length,
  };
}

// ---- MIDI out ----
/** A line of notes as a MIDI file: one track at 120 BPM, 960 ticks a second, so each note keeps its time to the millisecond. */
export function writeMidi(notes, name = "Solo") {
  const TICKS = 960, vlq = (n) => { const b = [n & 127]; while ((n >>= 7)) b.unshift((n & 127) | 128); return b; };
  const u32 = (n) => [(n >>> 24) & 255, (n >>> 16) & 255, (n >>> 8) & 255, n & 255];
  const title = [...new TextEncoder().encode(name)].slice(0, 120);
  // A note ends before another one starts at the same tick.
  const events = notes.flatMap((n) => { const on = Math.max(0, Math.round(n.t * TICKS)), off = Math.max(on + 1, Math.round((n.t + n.len) * TICKS)), vel = Math.max(1, Math.min(127, Math.round(n.vel ?? 90))); return [{ at: on, order: 1, bytes: [0x90, n.midi, vel] }, { at: off, order: 0, bytes: [0x80, n.midi, 0] }]; })
    .sort((a, b) => a.at - b.at || a.order - b.order);
  const body = [0, 0xff, 3, title.length, ...title, 0, 0xff, 0x51, 3, 0x07, 0xa1, 0x20, 0, 0xff, 0x58, 4, 4, 2, 24, 8];
  let last = 0;
  for (const e of events) { body.push(...vlq(e.at - last), ...e.bytes); last = e.at; }
  body.push(0, 0xff, 0x2f, 0);
  return new Uint8Array([0x4d, 0x54, 0x68, 0x64, ...u32(6), 0, 0, 0, 1, (TICKS / 2) >> 8, (TICKS / 2) & 255, 0x4d, 0x54, 0x72, 0x6b, ...u32(body.length), ...body]);
}

// ---- which notes are due ----
// Playing time runs on without end; a loop folds it back into the solo.
export function placeOf(u, loop) {
  return loop && loop.b > loop.a && u >= loop.b ? loop.a + ((u - loop.a) % (loop.b - loop.a)) : u;
}

// The notes that start from playing time u0 up to u1, round the loop. `u` is when each one starts, `len` stops at the end of the loop.
// Start inside or before the loop: a start behind its end plays on without it.
export function due(notes, loop, u0, u1) {
  const out = [];
  const add = (from, to, shift, end) => {
    for (const [i, n] of notes.entries()) if (n.t >= from && n.t < to) out.push({ i, u: n.t + shift, len: Math.min(n.len, end - n.t) });
  };
  if (!loop || !(loop.b > loop.a)) { add(u0, u1, 0, Infinity); return out; }
  const long = loop.b - loop.a;
  if (u0 < loop.b) add(u0, Math.min(u1, loop.b), 0, loop.b);
  for (let k = Math.max(1, Math.floor((u0 - loop.a) / long)); loop.a + k * long < u1; k++) add(Math.max(loop.a, u0 - k * long), Math.min(loop.b, u1 - k * long), k * long, loop.b);
  return out;
}
