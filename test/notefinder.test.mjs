// Notes from a recording: the pieces for the model, notes from its answer, the solo among a band's notes, and the draft that the player corrects.
import { test } from "node:test";
import assert from "node:assert/strict";
import { RATE, KEYS, LOWEST, PIECE, piecesOf, rowsOf, piece, keep, rowTime, heard, notesIn, soloLine, soloIn, keyAt, putFound, fixNote, addNote, playedOn } from "../assets/js/transcribe/notefinder.js";
import { readMidi, writeMidi } from "../assets/js/transcribe/solo.js";
import { restore } from "../assets/js/transcribe/core.js";

const near = (a, b, tol = 1e-3) => assert.ok(Math.abs(a - b) <= tol, `${a} is not ${b}`);
const ROW = 256 / RATE; // one row of the answer is 256 samples
/** An answer of the model, made by hand: each note sounds on its key from row a to row b, and starts at row a. */
function answer(rows, notes) {
  const sounds = new Float32Array(rows * KEYS), starts = new Float32Array(rows * KEYS);
  for (const { a, b, midi, sure = 0.8, start = 0.9 } of notes) {
    for (let r = a; r < b; r++) sounds[r * KEYS + midi - LOWEST] = sure;
    starts[a * KEYS + midi - LOWEST] = start;
  }
  return { sounds, starts, rows };
}

test("a recording is cut into pieces that overlap, and the answer is joined without the edges", () => {
  // Two seconds less one row go into the model. The first piece starts 15 rows before the recording, in silence.
  assert.equal(PIECE, 2 * 22050 - 256);
  const x = Float32Array.from({ length: 100000 }, (_, i) => i + 1);
  const first = piece(x, 0), second = piece(x, 1);
  assert.equal(first.length, PIECE); assert.equal(first[15 * 256 - 1], 0); assert.equal(first[15 * 256], 1);
  // Each piece gives 172 rows, of which the 142 in the middle count: the next piece starts 142 rows less 188 samples later.
  assert.equal(second[0], 1 + PIECE - 30 * 256 - 15 * 256);
  assert.equal(piecesOf(100000), 3);
  assert.equal(piece(x, 2).at(-1), 0); // silence after the end
  assert.equal(rowsOf(22050), 86); // 86 rows for a second
  const whole = new Float32Array(200 * KEYS), given = Float32Array.from({ length: 172 * KEYS }, (_, i) => Math.floor(i / KEYS));
  keep(whole, given, 0); keep(whole, given, 1);
  assert.equal(whole[0], 15); assert.equal(whole[141 * KEYS], 156); assert.equal(whole[142 * KEYS], 15); assert.equal(whole[199 * KEYS + 87], 15 + 57);
  // Row 142 is the first of the second piece: 36164 samples in, not 142 rows of 256.
  near(rowTime(0), 0); near(rowTime(10), 10 * ROW); near(rowTime(142), 36164 / RATE); near(rowTime(150), (36164 + 8 * 256) / RATE);
});

test("the page listens to the side that the player hears, at the rate of the model", () => {
  const n = 44100, left = Float32Array.from({ length: n }, () => 0.5), right = Float32Array.from({ length: n }, () => -0.1);
  assert.equal(heard([left, right], 44100).length, 22050);
  near(heard([left, right], 44100)[100], 0.2); near(heard([left, right], 44100, "left")[100], 0.5); near(heard([left, right], 44100, "right")[100], -0.1);
  near(heard([left, right], 44100, "side")[100], 0.3); near(heard([left], 44100, "mono")[100], 0.5);
  // A tone of 441 Hz keeps its pitch: 50 samples a wave at 22050 Hz.
  const tone = heard([Float32Array.from({ length: 48000 }, (_, i) => Math.sin((2 * Math.PI * 441 * i) / 48000))], 48000);
  let ups = 0;
  for (let i = 1; i < 22050; i++) if (tone[i - 1] < 0 && tone[i] >= 0) ups++;
  assert.ok(Math.abs(ups - 441) <= 1, `${ups} waves`);
});

test("notes come from where the model hears a start and how long the key sounds", () => {
  const got = notesIn(...Object.values(answer(400, [{ a: 20, b: 60, midi: 60 }, { a: 60, b: 100, midi: 62 }, { a: 100, b: 103, midi: 64 }, { a: 200, b: 300, midi: 67, start: 0.2 }])));
  // The note of 3 rows is too short to be one. The last one has no clear start in the model's answer, but the key gets loud at once, and that counts.
  assert.deepEqual(got.map((n) => n.midi), [60, 62, 67]);
  near(got[0].t, 20 * ROW); near(got[0].len, 40 * ROW); near(got[1].t, 60 * ROW); near(got[2].t, 200 * ROW, 2 * ROW); near(got[0].amp, 0.8);
  // The same key twice in a row: two notes, cut where the second starts.
  const twice = notesIn(...Object.values(answer(300, [{ a: 20, b: 60, midi: 60 }, { a: 60, b: 120, midi: 60 }])));
  assert.deepEqual(twice.map((n) => [Math.round(n.t / ROW), Math.round(n.len / ROW)]), [[20, 40], [60, 60]]);
  // A note that fades for a moment and comes back a little is still one note. Notes outside the range asked for are left out.
  const gap = answer(300, [{ a: 20, b: 50, midi: 60 }, { a: 20, b: 90, midi: 30 }]);
  for (let r = 50; r < 90; r++) gap.sounds[r * KEYS + 60 - LOWEST] = r < 55 ? 0.2 : 0.45;
  const held = notesIn(gap.sounds, gap.starts, gap.rows, { lo: 40, hi: 80 });
  assert.equal(held.length, 1); near(held[0].len, 70 * ROW, 2 * ROW);
  assert.deepEqual(notesIn(new Float32Array(100 * KEYS), new Float32Array(100 * KEYS), 100), []);
});

test("the solo is picked out of the notes of a band", () => {
  const at = (beat) => beat * 0.25, band = [], solo = [62, 65, 69, 72, 71, 67, 64, 62, 60, 64, 67, 71].map((midi, i) => ({ t: at(i) + 0.01, len: 0.22, midi, amp: 0.7 }));
  for (let bar = 0; bar < 3; bar++) {
    for (const midi of [53, 57, 60, 64]) band.push({ t: at(bar * 4), len: 0.9, midi, amp: 0.5 }); // the piano's chord, all its notes at once
    for (let q = 0; q < 4; q++) band.push({ t: at(bar * 4 + q), len: 0.24, midi: 36 + ((bar + q) % 5), amp: 0.75 }); // the bass, loud but below the range
  }
  const ghosts = solo.slice(0, 6).map((n) => ({ ...n, midi: n.midi + 12, amp: 0.45 })); // the octave above, which the model also hears
  const line = soloLine([...band, ...solo, ...ghosts]);
  assert.deepEqual(line.map((n) => n.midi), solo.map((n) => n.midi));
  line.forEach((n, i) => { near(n.t, solo[i].t); assert.ok(n.vel >= 40 && n.vel <= 120); });
  // One note at a time: a note ends where the next one starts.
  const long = soloLine([{ t: 0, len: 2, midi: 60, amp: 0.7 }, { t: 0.5, len: 0.4, midi: 64, amp: 0.7 }]);
  near(long[0].len, 0.5);
  // Of two notes that start together the surer one stays. A quiet note alone is left out.
  assert.deepEqual(soloLine([{ t: 1, len: 0.3, midi: 60, amp: 0.55 }, { t: 1.01, len: 0.3, midi: 65, amp: 0.8 }, { t: 2, len: 0.3, midi: 62, amp: 0.3 }]).map((n) => n.midi), [65]);
  // The range of the instrument: a trumpet does not play the bass's notes.
  const low = { t: 0, len: 0.3, midi: 45, amp: 0.8 };
  assert.equal(soloLine([low], playedOn("trumpet")).length, 0); assert.equal(soloLine([low], playedOn("guitar")).length, 1); assert.equal(playedOn("nothing").id, "any");
  // From the model's answer to the line in one step, moved to where the piece of the recording starts.
  const whole = soloIn(answer(300, [{ a: 20, b: 60, midi: 60 }, { a: 60, b: 100, midi: 64 }, { a: 20, b: 100, midi: 30 }]), "any", 10);
  assert.deepEqual(whole.map((n) => n.midi), [60, 64]); near(whole[0].t, 10 + 20 * ROW);
});

test("the key at the playhead is the one that the model is surest of", () => {
  const a = answer(300, [{ a: 100, b: 140, midi: 69, sure: 0.8 }, { a: 100, b: 140, midi: 81, sure: 0.5 }, { a: 100, b: 140, midi: 33, sure: 0.9 }]);
  assert.deepEqual(keyAt(a, 100 * ROW), { midi: 69, sure: a.sounds[100 * KEYS + 69 - LOWEST] }); // the bass is below every instrument here
  assert.equal(keyAt(a, 100 * ROW, "trombone").midi, 69); assert.equal(keyAt(a, 0.2).midi, null); assert.equal(keyAt(a, 99).midi, null);
});

test("the draft: found again in a loop, a note changed, taken out and added", () => {
  const draft = [0, 1, 2, 3, 4].map((i) => ({ t: i, len: 0.5, midi: 60 + i, vel: 90 }));
  // Finding again from 1 to 3 replaces only what starts there.
  const again = putFound(draft, [{ t: 1.5, len: 0.2, midi: 70, vel: 80 }, { t: 3.5, len: 0.2, midi: 99, vel: 80 }], 1, 3);
  assert.deepEqual(again.map((n) => n.midi), [60, 70, 63, 64]);
  assert.deepEqual(putFound(null, draft, 0, 9), draft);
  // The strings that the player chose stay with their notes: { note: string }.
  const locks = { 1: 2, 3: 4 };
  const up = fixNote(draft, locks, 1, 62);
  assert.deepEqual(up.notes.map((n) => n.midi), [60, 62, 62, 63, 64]); assert.deepEqual(up.locks, { 3: 4 }); // its own choice of string goes with the old pitch
  const out = fixNote(draft, locks, 1, null);
  assert.deepEqual(out.notes.map((n) => n.midi), [60, 62, 63, 64]); assert.deepEqual(out.locks, { 2: 4 });
  assert.equal(fixNote(draft, locks, 0, 500).notes[0].midi, 108); assert.equal(fixNote(draft, locks, 9, 60).notes, draft);
  const added = addNote(draft, locks, 1.25, 72);
  assert.equal(added.i, 2); assert.deepEqual(added.notes.map((n) => n.midi), [60, 61, 72, 62, 63, 64]); assert.deepEqual(added.locks, { 1: 2, 4: 4 });
  near(added.notes[1].len, 0.25); near(added.notes[2].len, 0.5); // the note before stops, the new one lasts half a second at most
  near(addNote(draft, {}, 1.9, 72).notes[2].len, 0.1); assert.equal(addNote(draft, {}, 9, 72).i, 5); assert.equal(addNote([], {}, 1, 72).notes.length, 1);
});

test("a draft is saved as a MIDI file that keeps the time of each note", () => {
  const notes = [{ t: 0.5, len: 0.25, midi: 62, vel: 80 }, { t: 0.75, len: 0.25, midi: 62, vel: 90 }, { t: 1.2345, len: 0.1, midi: 70, vel: 100 }, { t: 61.001, len: 2, midi: 45, vel: 127 }];
  const bytes = writeMidi(notes, "Draft: Körper");
  // "MThd", a header of 6 bytes, format 0, one track, 480 ticks to a quarter note; then the track.
  assert.deepEqual([...bytes.slice(0, 14)], [0x4d, 0x54, 0x68, 0x64, 0, 0, 0, 6, 0, 0, 0, 1, 1, 0xe0]);
  assert.equal(new TextDecoder().decode(bytes.slice(14, 18)), "MTrk");
  assert.equal(new DataView(bytes.buffer).getUint32(18), bytes.length - 22);
  const back = readMidi(bytes).tracks[0];
  assert.equal(back.name, "Draft: Körper");
  assert.equal(back.notes.length, notes.length);
  back.notes.forEach((n, i) => { near(n.t, notes[i].t, 0.0006); near(n.len, notes[i].len, 0.0011); assert.equal(n.midi, notes[i].midi); assert.equal(n.vel, notes[i].vel); });
  assert.equal(readMidi(writeMidi([], "Empty")).tracks.flatMap((t) => t.notes).length, 0);
});

test("a session keeps the draft and what sounds", () => {
  const s = restore({ draft: [{ t: 2, len: 0.5, midi: 64, vel: 70 }, { t: 1, len: 0.5, midi: 60 }, { t: "x", len: 1, midi: 60 }, { t: 3, len: 0, midi: 60 }, null], sound: "both", playedOn: "tenor" });
  assert.deepEqual(s.draft, [{ t: 1, len: 0.5, midi: 60, vel: 90 }, { t: 2, len: 0.5, midi: 64, vel: 70 }]);
  assert.equal(s.sound, "both"); assert.equal(s.playedOn, "tenor");
  // No draft: the record sounds. A broken draft is no draft.
  assert.equal(restore({ sound: "notes" }).sound, "record"); assert.equal(restore({ draft: "x" }).draft, null); assert.equal(restore(null).draft, null);
});
