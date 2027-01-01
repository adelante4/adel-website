// The tricks of the post "twinkle" as music: lines in words, chords by name, and the band that plays them. No audio here.
//
// A line is a text with one bar between two "|". One token is an eighth: a note (F#5), "-" holds, "_" rests.
// "(a b c)" is three notes in one beat, "[a b c d]" is four, "{a b c}" is a chord: its notes start together. "!" marks a note of Twinkle, "*" marks the trick.

const LETTER = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 };
const ALTER = { "#": 1, b: -1 };
export function midiOf(name) {
  const [, letter, alter, octave] = name.match(/^([A-G])([#b]?)(\d)$/);
  return LETTER[letter] + (ALTER[alter] ?? 0) + 12 * (Number(octave) + 1);
}

export function parseLine(text) {
  const out = [];
  let at = 0;
  const add = (token, len, raw) => {
    const [, name, mark] = token.match(/^([A-G][#b]?\d)([!*]*)$/);
    out.push({ at, len, raw, midi: midiOf(name), name: name.slice(0, -1), kind: mark.includes("*") ? "trick" : mark ? "tune" : "line", tune: mark.includes("!") });
  };
  // A hold makes the last note longer, or every note of the last chord.
  const longer = (n) => { const last = out.at(-1).at; for (let i = out.length - 1; i >= 0 && out[i].at === last; i--) out[i].len += n; };
  const holds = (n) => { longer(n); at += n; };
  for (const [token] of text.replaceAll("|", " ").matchAll(/\{[^}]*\}|[([][^)\]]*[)\]]|\S+/g)) {
    if (token === "-") holds(1);
    else if (token === "_") at += 1;
    else if (token[0] === "{") { for (const t of token.slice(1, -1).trim().split(/\s+/)) add(t, 1, false); at += 1; }
    else if (/^[([]/.test(token)) {
      const inside = token.slice(1, -1).trim().split(/\s+/);
      const len = 2 / inside.length;
      const from = at;
      inside.forEach((t, i) => { at = from + i * len; if (t === "-") out.at(-1).len += len; else if (t !== "_") add(t, len, true); });
      at = from + 2;
    } else { add(token, 1, false); at += 1; }
  }
  return { notes: out, length: at };
}

// The tune, one note for every two beats.
const HALVES = "C5 C5 | G5 G5 | A5 A5 | G5 - | F5 F5 | E5 E5 | D5 D5 | C5 -";
const spread = (halves) => halves.split(" ").map((t) => (t === "|" ? t : t === "-" ? "- - - -" : `${t}! - - -`)).join(" ");
export const TUNE = spread(HALVES);
const LAST = TUNE.split(" | ").slice(4).join(" | ");

// --- Chords ---

// Above the root, in half steps: the notes the piano plays, and the notes a bass may walk on.
const KINDS = {
  "": [[0, 4, 7], [0, 4, 7]],
  6: [[4, 7, 9, 14], [0, 4, 7, 9]],
  maj7: [[4, 7, 11, 14], [0, 4, 7, 9]],
  m: [[3, 7, 12], [0, 3, 7]],
  m7: [[3, 7, 10, 14], [0, 3, 7, 10]],
  m6: [[3, 7, 9, 14], [0, 3, 7, 9]],
  7: [[4, 9, 10, 14], [0, 4, 7, 10]],
  "7b9": [[4, 7, 10, 13], [0, 4, 7, 10]],
  "7alt": [[4, 8, 10, 15], [0, 4, 8, 10]],
  "7#5": [[4, 8, 10, 14], [0, 4, 8, 10]],
  "9sus": [[5, 9, 10, 14], [0, 5, 7, 10]],
  "ø": [[3, 6, 10, 12], [0, 3, 6, 10]],
  "°": [[3, 6, 9, 12], [0, 3, 6, 9]],
};
const LOW = 52;
const HIGH = 68;
export function readChord(symbol) {
  const [, root, alter, kind, under] = symbol.match(/^([A-G])([#b]?)([^/]*)(?:\/([A-G][#b]?))?$/);
  const pc = (LETTER[root] + (ALTER[alter] ?? 0) + 12) % 12;
  if (!KINDS[kind]) throw new Error(`No chord ${symbol}`);
  const [piano, walk] = KINDS[kind];
  return { symbol, pc, bass: under ? midiOf(`${under}2`) % 12 : pc, pedal: Boolean(under), tones: piano.map((n) => (n + pc) % 12), walk: walk.map((n) => (n + pc) % 12) };
}
/** "C6 | Dm7 G7" as a list of chords with their length in beats. */
export function readChords(text) {
  return text.split("|").flatMap((bar) => {
    const inside = bar.trim().split(/\s+/);
    return inside.map((c) => ({ ...readChord(c), beats: 4 / inside.length }));
  });
}
// The piano moves as little as it can from one chord to the next.
export function voice(chords) {
  let before = null;
  return chords.map(({ tones }) => {
    const all = tones.map((_, i) => {
      const order = [...tones.slice(i), ...tones.slice(0, i)];
      const notes = [];
      let last = LOW - 1;
      for (const pc of order) {
        do last++; while (last % 12 !== pc);
        notes.push(last);
      }
      return notes;
    }).filter((v) => v.at(-1) <= HIGH + 3);
    const middle = (v) => v.reduce((a, b) => a + b, 0) / v.length;
    const far = (v) => (before ? v.reduce((sum, n) => sum + Math.min(...before.map((m) => Math.abs(m - n))), 0) + Math.abs(middle(v) - middle(before)) : Math.abs(middle(v) - 60));
    before = all.reduce((a, b) => (far(b) < far(a) ? b : a));
    return before;
  });
}

const near = (pc, to) => {
  const d = (((pc - to) % 12) + 12) % 12;
  return to + (d > 6 ? d - 12 : d);
};
export const inBass = (n) => (n < 36 ? n + 12 : n > 53 ? n - 12 : n);
// The bass walks: the root on the first beat, notes of the chord, and a half step into the next root.
export function walkBass(chords) {
  const out = [];
  let at = 0;
  let last = 45;
  chords.forEach((c, i) => {
    const next = chords[(i + 1) % chords.length];
    const root = inBass(near(c.bass, last));
    const goal = near(next.bass, root);
    const line = [root];
    for (let b = 1; b < c.beats; b++) {
      if (c.pedal) line.push(root);
      else if (b === c.beats - 1) line.push(goal > line.at(-1) ? goal - 1 : goal + 1);
      else {
        const choices = [-12, 0, 12].flatMap((o) => c.walk.map((pc) => near(pc, root) + o)).filter((n) => n >= 34 && n <= 55 && n !== line.at(-1));
        const want = root + (b === 1 ? 4 : 7) * (root > 45 ? -1 : 1);
        line.push(choices.reduce((a, n) => (Math.abs(n - want) < Math.abs(a - want) ? n : a)));
      }
    }
    line.forEach((midi, b) => out.push({ at: (at + b) * 2, midi: inBass(midi), len: 1.9, sound: "doublebass", gain: 0.6 }));
    last = line.at(-1);
    at += c.beats;
  });
  return out;
}

const drum = (at, file, gain) => ({ at, sound: `bebop/${file}`, gain });
const rideBeat = (b) => [
  drum(b * 2, "ride-1-1.mp3", b % 2 ? 0.4 : 0.32),
  ...(b % 2 ? [drum(b * 2, "foot-1-1.mp3", 0.32), drum(b * 2 + 1, "ride-1-1.mp3", 0.22)] : []),
];
// Short chords, sometimes on the beat and sometimes just before the next one.
const HITS = [[0, 3], [1, 6], [0, 5], [3, 6]];
export function comp(chords) {
  const shapes = voice(chords);
  const beats = chords.reduce((sum, c) => sum + c.beats, 0);
  const at = (slot) => {
    let end = 0;
    return chords.findIndex((c) => (end += c.beats * 2) > slot);
  };
  const out = [];
  for (let bar = 0; bar < beats / 4; bar++) {
    const inBar = chords.filter((_, i) => { const s = chords.slice(0, i).reduce((x, c) => x + c.beats, 0); return s >= bar * 4 && s < bar * 4 + 4; }).length;
    const hits = inBar > 1 ? (bar % 2 ? [0, 4] : [0, 5]) : HITS[bar % HITS.length];
    for (const h of hits) for (const midi of shapes[at(bar * 8 + h)]) out.push({ at: bar * 8 + h, midi, len: h === hits[1] ? 1.2 : 2.2, sound: "upright", gain: 0.15 });
  }
  return out;
}
/** The ride pattern for a number of beats. */
export const rideBeats = (beats, loud = 1) => [...Array(beats).keys()].flatMap(rideBeat).map((e) => ({ ...e, gain: e.gain * loud }));
/** The solo: a top note is a little louder, a note between two beats a little softer. */
export function makeLead(line, sound, gain) {
  const { notes } = parseLine(line);
  return notes.map((n, i) => {
    const top = n.midi > (notes[i - 1]?.midi ?? 0) && n.midi >= (notes[i + 1]?.midi ?? 0);
    return { ...n, sound, gain: gain * (top ? 1.12 : n.at % 2 ? 0.88 : 1), lead: true };
  });
}
// Where an eighth falls, in beats, when the first of two takes `split` percent of the beat.
export function place(at, split) {
  const beat = Math.floor(at / 2);
  const rest = at - beat * 2;
  const s = split / 100;
  return beat + (rest < 1 ? rest * s : s + (rest - 1) * (1 - s));
}
const isHome = (c) => c.pc === 0 && ["C", "C6", "Cmaj7"].includes(c.symbol);

/**
 * One version of the tune, ready to play: beats, tempo, chords and events.
 * comping: the line is the chords of the player, on the piano, and the piano of the band stays out.
 */
export function makeTune({ line, chords, bpm = 144, inner = "", plainBand = false, comping = false }) {
  const list = readChords(chords);
  const beats = list.reduce((sum, c) => sum + c.beats, 0);
  const lead = comping ? parseLine(line).notes.map((n) => ({ ...n, sound: "upright", gain: 0.3, lead: true })) : makeLead(line, "vibes", 0.56);
  const second = inner ? parseLine(inner).notes.map((n) => ({ ...n, kind: "trick", sound: "horn", gain: 0.5, second: true })) : [];
  const shapes = voice(list);
  let at = 0;
  const pads = list.flatMap((c, i) => {
    const start = at;
    at += c.beats * 2;
    return [...shapes[i].map((midi) => ({ at: start, midi, len: c.beats * 2 - 0.2, sound: "upright", gain: 0.2 })), { at: start, midi: inBass(near(c.bass, 43)), len: c.beats * 2 - 0.2, sound: "upright", gain: 0.45 }];
  });
  return {
    beats, bpm,
    chords: list.map((c) => [c.symbol, c.beats, isHome(c)]),
    events: [...lead, ...second, ...(plainBand ? pads : [...(comping ? [] : comp(list)), ...walkBass(list), ...rideBeats(beats)])],
  };
}

// --- The tricks ---

const PLAIN = "C | C | F | C | F | C | G | C";
const SEVENTHS = "C6 | Cmaj7 | Fmaj7 | Cmaj7 | F6 | Cmaj7 | G7 | C6";
const TWOFIVES = "C6 | Gm7 C7 | Fmaj7 | Cmaj7 | F6 | Cmaj7 | Dm7 G7 | C6";
const DOMINANTS = "C6 | C7 | Fmaj7 B7 | Em7 A7 | Dm7 G7 | Cmaj7 A7 | Dm7 G7 | C6";
const tune = (chords, more = {}) => ({ line: TUNE, chords, ...more });

export const CHORD_TRICKS = [
  { id: "sevenths", before: tune(PLAIN, { plainBand: true }), after: tune(SEVENTHS, { plainBand: true }) },
  { id: "twofive", before: tune(SEVENTHS), after: tune(TWOFIVES) },
  { id: "minortwofive", before: tune(TWOFIVES), after: tune("C6 | Cmaj7 | F#ø B7b9 | Em7 | F6 | Eø A7b9 | Dm7 G7 | C6") },
  { id: "dominants", before: tune(TWOFIVES), after: tune(DOMINANTS) },
  { id: "tritone", before: tune(DOMINANTS), after: tune("C6 | C7 | Fmaj7 F7 | Em7 Eb7 | Dm7 Db7 | Cmaj7 A7 | Dm7 G7 | C6") },
  { id: "turnaround", before: tune(SEVENTHS), after: tune("C6 Am7 | Dm7 G7 | Em7 A7 | Dm7 G7 | F6 | C6 A7 | Dm7 G7 | C6") },
  { id: "diminished", before: tune("C6 | Cmaj7 | Dm7 | Em7 | F6 | Cmaj7 A7 | Dm7 G7 | C6"), after: tune("C6 | Cmaj7 C#° | Dm7 D#° | Em7 | F6 | Cmaj7 A7 | Dm7 G7 | C6") },
  { id: "backdoor", before: tune("C6 | C7 | Fmaj7 | Cmaj7 | F6 | Cmaj7 | Dm7 G7 | C6"), after: tune("C6 | C7 | Fmaj7 | Cmaj7 | Fm7 Bb7 | Cmaj7 | Dm7 G7 | C6") },
  { id: "cliche", before: tune("C | C7 | F | C6 | F6 | Cmaj7 | Dm7 G7 | C6"), after: tune("C Cmaj7 | C7 | F | Fm6 C6 | F6 | Cmaj7 | Dm7 G7 | C6", { inner: "C4* - - - B3* - - - | Bb3* - - - - - - - | A3* - - - - - - - | Ab3* - - - G3* - - - | _ _ _ _ _ _ _ _ | _ _ _ _ _ _ _ _ | _ _ _ _ _ _ _ _ | _ _ _ _ _ _ _ _" }) },
  { id: "sus", before: tune(TWOFIVES), after: tune("C6 | Gm7 C7 | Fmaj7 | Cmaj7 | Fmaj7/G | Cmaj7/G | G9sus | C6") },
  { id: "blues", before: tune(SEVENTHS), after: tune("C7 | C7 | F7 | C7 | F7 | C7 | G7 F7 | C7") },
  { id: "giant", before: tune(SEVENTHS), after: { bpm: 152, chords: "C6 Eb7 | Abmaj7 B7 | Emaj7 G7 | C6 | F6 | Cmaj7 A7 | Dm7 G7 | C6", line: `C5!* D5* E5* G5* Eb5* F5* G5* Bb5* | Ab5* Bb5* C6* Eb6* B4* C#5* D#5* F#5* | E5* F#5* G#5* B5* G5* A5* B5* D6* | C6 - G5! - - - _ _ | ${LAST}` } },
];

const CHANGES = "Dm7 G7 | Cmaj7 A7 | Dm7 G7 | C6";
const LONG = "G7 | Cmaj7 | G7 | C6";
const line = (text, chords = CHANGES, more = {}) => ({ line: text, chords, ...more });
const solo = (id, text, chords = CHANGES, before = LAST, under = chords) => ({ id, before: line(before, under), after: line(text, chords) });

// The most used one is first.
export const NOTE_TRICKS = [
  solo("halfstep", "F5! G#5* A5 C#6* D6 A#5* B5 D#5* | E5! F#5* G5 G#5* A5 D#5* E5! C#5* | D5! E5* F5 A#5* B5 F#5* G5 B4* | C5! D#5* E5 F#5* G5 - _ _"),
  solo("enclosure", "F5! A5 C6* A#5* B5 G5 F5* D#5* | E5! G5 B5* G#5* A5 G5 E5* C#5* | D5! F5 C6* A#5* B5 G5 D5* B4* | C5! - - - _ _ _ _"),
  solo("chromatic", "F5! A5 C6 E6 D6 Db6* C6* B5 | E5! G5 B5 G5 A5 Ab5* G5* F#5* | F5 A5 D5! A5 B5 Bb5* A5* Ab5* | G5 F#5* F5* E5 C5! - _ _"),
  solo("bluenote", "F5! - Eb5* C5 Eb5* F5! F#5* G5 | Eb5* E5! - C5 G5 F#5* F5 Eb5* | D5! F5 D5! C5 Bb4* G4 Bb4* B4 | C5! - Eb5* C5 _ _ _ _", "F7 | C7 | G7 | C7"),
  solo("altered", "F5! Ab5* B5 Eb6* Db6* B5 Bb5* Ab5* | G5 E5! C5 D5 E5! G5 B5 A5 | Bb5* Ab5* F5 Eb5* Db5* B4 Bb4* Ab4* | G4 B4 C5! - - - _ _", "G7alt | Cmaj7 | G7alt | C6", LAST, LONG),
  solo("arpeggio", "D5* F5!* A5* C6* B5* G5* F5!* D5* | C5* E5!* G5* B5* A5* G5* E5!* C#5* | D5!* F5* A5* C6* B5* G5* F5* D5!* | C5! - E5* G5* C6* - _ _"),
  solo("guide", "F5! A5 D6 C6* B5* A5 G5 F5!* | E5!* G5 C5 B4 C#5 E5! A5 G5* | F5* E5 D5! C5* B4* D5! G5 F5* | E5* - C5! - - - _ _"),
  solo("bebop", "G5 F#5* F5! E5 D5 F5 A5 B5 | C6 B5 A5 Ab5* G5 F5 E5! C5 | G5 F#5* F5 E5 D5! C5 B4 D5 | C5! - - - _ _ _ _", LONG,
    "G5 F5! E5 D5 C5 B4 A4 G4 | C6 B5 A5 G5 F5 E5! D5 C5 | G5 F5 E5 D5! C5 B4 A4 G4 | C5! - - - _ _ _ _"),
  solo("third", "F5!* A5* C6* E6* D6 B5 G5 F5! | E5!* G5* B5* D6* C#6 A5 G5 E5! | F5* A5* C6* E6* D6! B5 G5 F5 | E5* G5* B5* D6* C6! - _ _"),
  solo("diminished", "F5! Ab5* B5 D6 C#6* Bb5* G5 F5 | E5! G5 C6 B5 G5 E5! D5 C5 | D5! E5* F5 G5 Ab5* Bb5* B5 C#6* | D6 B5 C6! - - - _ _", "G7b9 | Cmaj7 | G7b9 | C6", LAST, LONG),
  solo("fourths", "D5* G5* C6* A5 F5! C5* G5* D5 | E5!* A5* D6* B5 G5 D5* A5* E5! | D5!* G5* C6* F6* D6! A5 G5 E5 | C5! G5 D6 G5 C6! - _ _", "Dm7 | Cmaj7 | G9sus | C6"),
  solo("wholetone", "F5!* G5* A5* B5* C#6* D#6* C#6* B5* | G5 E5! C5 E5! G5 B5 A5 G5 | F5* Eb5* C#5* B4* A4* B4* C#5* Eb5* | E5 - C5! - - - _ _", "G7#5 | Cmaj7 | G7#5 | C6", LAST, LONG),
  solo("flatnine", "F5! E5 D5 C5 B4* D5* F5!* Ab5* | G5 E5! C5 B4 C#5* E5!* G5* Bb5* | A5 F5 D5! C5 B4* D5!* F5* Ab5* | G5 E5 D5 B4 C5! - _ _"),
  solo("swap", "F5! A5 C6 A5 Ab5* F5!* Db5* B4* | C5 E5! G5 B5 Bb5* G5* Eb5* Db5* | D5! F5 A5 C6 B5* Ab5* F5* Db5* | C5! - - - _ _ _ _"),
  solo("outside", "F5! D5 E5 F5! A5 G5 F5 E5 | F#5* D#5* F5* F#5* A#5* G#5* F#5* D#5* | D5! B4 C5 D5! F5 E5 D5! B4 | C5! - - - _ _ _ _", "Dm7 | Dm7 | G7 | C6"),
];

export const RHYTHM_TRICKS = [
  solo("early", "F5! - - F5* - - - E5* | - - - E5* - - - D5* | - - - D5* - - - C5* | - - - - _ _ _ _"),
  solo("space", "_ A5* G5* F5!* - - _ _ | _ G5* F5* E5!* - - _ _ | _ F5* E5* D5!* - - _ _ | _ D5* B4* C5!* - - _ _"),
  solo("triplet", "F5! E5 (F5* A5* C6*) E6 D6 B5 G5 | E5! D#5 (E5* G5* B5*) D6 C#6 A5 G5 | F5 E5 (D5* F5* A5*) C6 B5 G5 F5 | E5 B4 C5! - - - _ _"),
  solo("three", "C6* A5 F5! C6* A5 F5! B5* G5 | E5! B5* G5 E5! B5* G5 E5! A5* | F5 D5! A5* F5 D5! B5* G5 D5! | C5! - - - _ _ _ _"),
  solo("double", "F5! - - - [F5* G5* A5* B5*] [C6* B5* A5* F5*] | E5! - - - [C#5* D5* E5* F5*] [G5* A5* Bb5* G5*] | F5 - D5! - [C6* B5* A5* G5*] [F5* E5* D5* B4*] | C5! - - - _ _ _ _"),
  { id: "quote", before: line(TUNE.split(" | ").slice(0, 4).join(" | "), "C6 | Cmaj7 | F6 | C6"), after: line("_ _ C5!* - E5* - F5* - | G5!* - - - - - _ _ | A5! - C5* - E5* - F5* - | G5!* - - - - - _ _", "C6 | Cmaj7 | F6 | C6") },
];

// One solo over the whole song, bar by bar: what it uses, the chords, the notes.
const SOLO = [
  ["Half step below", "C6", "C5! D#5* E5 F#5* G5 E5 C5! A4*"],
  ["Start on the third", "Gm7 C7", "Bb4* D5* F5* A5* G5! E5 Bb4 G#4"],
  ["Arpeggio", "Fmaj7", "A4!* C5* E5* G5* A5! - _ _"],
  ["Flat nine", "Em7 A7b9", "G5! E5 D5 B4 C#5* E5* G5!* Bb5*"],
  ["Tritone swap", "Dm7 G7", "A5 C6 A5 F5! Ab5* F5!* Db5* B4*"],
  ["Go around it", "Cmaj7 A7", "C5 E5! B5* G#5* A5 G5 E5* C#5*"],
  ["Walk in half steps", "Dm7 G7", "D5! F5 A5 C6 B5 Bb5* A5* Ab5*"],
  ["Home", "C6", "G5 E5 C5! - - - _ _"],
  ["Say it again", "Em7 A7", "_ B5* A5* G5!* - - _ _"],
  ["Say it again", "Dm7 G7", "_ A5* G5* F5!* - - _ _"],
  ["Say it again", "Cmaj7 A7", "_ G5* F5* E5!* - - C#5 E5"],
  ["Triplet", "Dm7 G7", "D5! C#5 (D5!* F5* A5*) C6 B5 G5 F5"],
  ["Tritone swap", "Em7 Eb7", "G5! B5 D6 B5 Bb5* G5!* Eb5* Db5*"],
  ["Tritone swap", "Dm7 Db7", "D5 F5! A5 C6 B5* Ab5* F5!* Db5*"],
  ["Diminished", "Cmaj7 C#°", "C5 E5! G5 C6 Bb5* G5* E5!* C#5*"],
  ["Double time", "Dm7 G7", "D5! - F5 - [A5* B5* C6* D6*] [C6* B5* A5* F5*]"],
  ["Blue note", "C6", "Eb5* E5 C5! A4 C5! Eb5* E5 C5"],
  ["Arpeggio", "Gm7 Gb7", "D5* G5!* Bb5* D6* C#6* Bb5* Gb5* E5*"],
  ["Leave space", "Fmaj7", "F5 A5! - - _ _ _ _"],
  ["1 2 3 5", "Em7 A7", "E5* F#5* G5!* B5* A5* B5* C#6* E6*"],
  ["Back door", "Fm7 Bb7", "Eb6* C6* Ab5* F5!* D5* F5!* Ab5* C6*"],
  ["Flat nine", "Cmaj7 A7b9", "B5 G5 E5! C5 C#5* E5!* G5* Bb5*"],
  ["Whole tone", "Dm7 G7#5", "A5 F5 D5! A4 B4* C#5* Eb5* F5*"],
  ["Go around it", "C6", "E5 G5 D6* B5* C6! - - -"],
];
export const SOLO_NAMES = SOLO.map(([name]) => name);
const MIDDLE = "G5 G5 | F5 F5 | E5 E5 | D5 - | G5 G5 | F5 F5 | E5 E5 | D5 -";
export const SOLO_TUNE = `${TUNE} | ${spread(MIDDLE)} | ${TUNE}`;
export const FULL = {
  before: { line: SOLO_TUNE, chords: `${PLAIN} | C | F | C | G | C | F | C | G | ${PLAIN}`, bpm: 144, plainBand: true },
  after: { line: SOLO.map(([, , notes]) => notes).join(" | "), chords: SOLO.map(([, chords]) => chords).join(" | "), bpm: 152 },
};
