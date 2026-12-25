// The styles of the post "twinkle" as music: one solo of eight bars for each, and the band that belongs to it. No audio here.
import { comp, inBass, makeLead, parseLine, readChords, rideBeats, voice, walkBass } from "./twinkle-tune.js";

const range = (n) => [...Array(n).keys()];

// --- What a band is made of. A slot is an eighth, a bar has 8. ---

const chordAt = (list, slot) => {
  let end = 0;
  return list.findIndex((c) => (end += c.beats * 2) > slot);
};
// The piano (or a harp) plays its chord on these slots. Two patterns take turns.
function stabs(list, patterns, { sound = "upright", gain = 0.16, len = 1 } = {}) {
  const shapes = voice(list);
  const bars = list.reduce((sum, c) => sum + c.beats, 0) / 4;
  return range(bars).flatMap((bar) => patterns[bar % patterns.length].flatMap((slot) => shapes[chordAt(list, bar * 8 + slot)].map((midi) => ({ at: bar * 8 + slot, midi, len, sound, gain }))));
}
// The bass plays the root (1) or the fifth (5) on these slots: [slot, step, length]. A slot of 7 may look at the next chord ("next").
function bass(list, patterns, { sound = "doublebass", gain = 0.65 } = {}) {
  const bars = list.reduce((sum, c) => sum + c.beats, 0) / 4;
  return range(bars).flatMap((bar) => patterns[bar % patterns.length].map(([slot, step, len]) => {
    const at = bar * 8 + slot;
    const c = list[chordAt(list, step === "next" ? (bar * 8 + 8) % (bars * 8) : at)];
    const root = inBass(24 + c.pc);
    return { at, midi: step === 5 ? (root > 42 ? root - 5 : root + 7) : root, len, sound, gain };
  }));
}
// Drums: a file, how loud, and the slots of one or two bars.
const drums = (bars, parts, length = 1) => parts.flatMap(([file, gain, slots]) => range(bars / length).flatMap((i) => slots.map((slot) => ({ at: i * 8 * length + slot, sound: file, gain, raw: slot % 1 !== 0 }))));
const under = (text, sound, gain) => parseLine(text).notes.map((n) => ({ ...n, sound, gain, second: true, kind: "under", name: "" }));

const swingBand = (list) => [...comp(list), ...walkBass(list), ...rideBeats(32)];

// --- The styles: tempo, chords, and the solo bar by bar with the trick it uses ("" is no trick, only the way home) ---

const STYLES = {
  // Two beats: bass, chord, bass, chord. A low horn plays its own line around the trumpet.
  neworleans: {
    bpm: 176, lead: ["trumpet", 0.95], chords: "C6 | C7 | F6 | C6 | F6 | C6 A7 | D7 G7 | C6",
    solo: [
      ["bluenote", "C5! - C5! Eb5* E5 - G5 _"],
      ["space", "G5!* - G5!* Bb5* G5!* - E5* _"],
      ["arpeggio", "A5! F5* A5!* C6* - A5!* F5 D5"],
      ["bluenote", "Eb5* E5 G5! - - - _ _"],
      ["arpeggio", "F5!* - F5!* A5* C6* - D6 C6"],
      ["halfstep", "G5 D#5* E5! - C#5 E5! G5 E5!"],
      ["arpeggio", "D5!* - F#5* A5* G5 F5 D5! B4"],
      ["", "C5! E5 G5 E5 C5! - _ _"],
    ],
    band: (list) => [
      ...under("E4 - - - G4 - - - | Bb4 - - - A4 - G4 - | F4 - A4 - C4 - D4 - | E4 - - - G4 F4 E4 - | D4 - F4 - A4 - - - | G4 - - - G4 - E4 - | F#4 - - - F4 - D4 - | E4 - G4 - E4 - _ _", "horn", 0.5),
      ...bass(list, [[[0, 1, 1.8], [4, 5, 1.8]], [[0, 1, 1.8], [4, 1, 1.8]]]), ...stabs(list, [[2, 6]], { gain: 0.24, len: 0.8 }),
      ...drums(8, [["bebop/kick-1-2.mp3", 0.81, [0, 4]], ["bebop/snare-0-1.mp3", 0.65, [2, 6]], ["bebop/snare-0-1.mp3", 0.32, [3, 7]]]),
    ],
  },
  // One piano. The left hand jumps between a low note and a chord.
  stride: {
    bpm: 184, lead: ["upright", 0.48], chords: "C6 | C7 | F6 | C6 | F6 F#° | C6 A7 | D7 G7 | C6",
    solo: [
      ["three", "C6!* G5 E5 C6!* G5 E5 C6!* G5"],
      ["three", "Bb5* G5! E5 Bb5* G5! E5 Bb5* G5!"],
      ["halfstep", "A5! C6 G#5* A5! F5 A5! D5 F5"],
      ["chromatic", "E5 - F5* F#5* G5! - - _"],
      ["diminished", "F5! A5 C6 A5 F#5* A5* C6* Eb6*"],
      ["arpeggio", "E6!* C6* G5* E5!* G5* E5!* C#5* E5!*"],
      ["arpeggio", "D5!* F#5* A5* C6* B5* G5* F5* D5!*"],
      ["", "C5! E5 G5 A5 G5 E5 C5! -"],
    ],
    band: (list) => [...bass(list, [[[0, 1, 1.6], [4, 5, 1.6]]], { sound: "upright", gain: 0.6 }), ...stabs(list, [[2, 6]], { gain: 0.24, len: 0.9 })],
  },
  // Four beats: a bass note and a short chord on every beat. The solo is a riff with a lot of air.
  swing: {
    bpm: 178, lead: ["vibes", 0.6], chords: "C6 | Gm7 C7 | F6 | C6 | F6 F#° | C6 A7 | Dm7 G7 | C6",
    solo: [
      ["space", "_ _ A5* C6!* - A5* G5* -"],
      ["space", "_ _ A5* Bb5* - A5* G5!* -"],
      ["space", "A5! - - - _ _ C5 D5"],
      ["bluenote", "Eb5* E5 - G5! - - E5 C5"],
      ["diminished", "F5! A5 C6 A5 F#5* A5* C6* Eb6*"],
      ["arpeggio", "E6!* C6* A5* G5* E5!* - C#5 E5!"],
      ["halfstep", "D5! - C#5* D5! F5 G5 A5 B5"],
      ["", "G5 - E5 C5! - - _ _"],
    ],
    band: (list) => [...stabs(list, [[0, 2, 4, 6]], { gain: 0.12, len: 0.8 }), ...walkBass(list), ...rideBeats(32)],
  },
  // No drums. Short chords on every beat, harder on two and four.
  gypsy: {
    bpm: 204, lead: ["harp", 0.72], chords: "C6 | Cmaj7 C#° | Dm7 | G7 | Fm6 | C6 A7 | Dm7 G7 | C6",
    solo: [
      ["arpeggio", "C5!* E5* G5* A5* C6!* - G5 E5"],
      ["diminished", "G5! - E5 G5! Bb5* C#6* E6* C#6*"],
      ["enclosure", "D6 - Bb5* G#5* A5! - F5 D5"],
      ["diminished", "F5* Ab5* B5* D6* F6* D6 B5 G5!"],
      ["arpeggio", "F5!* Ab5* C6* D6* C6 Ab5 F5! D5"],
      ["enclosure", "F5* D#5* E5! G5 C#5 E5! G5 A5"],
      ["chromatic", "D6!* Db6* C6* B5* Bb5* A5* Ab5* G5*"],
      ["", "E5 G5 C6! - E6 - C6! _"],
    ],
    band: (list) => [...bass(list, [[[0, 1, 1.8], [4, 5, 1.8]]]), ...stabs(list, [[0, 4]], { gain: 0.14, len: 0.7 }), ...stabs(list, [[2, 6]], { gain: 0.24, len: 0.5 })],
  },
  bebop: {
    bpm: 206, lead: ["upright", 0.38], chords: "C6 | Gm7 C7 | Fmaj7 | Em7 A7b9 | Dm7 G7 | Cmaj7 A7 | Dm7 G7b9 | C6",
    solo: [
      ["enclosure", "C5! E5 G5 E5 F5* D#5* E5 C5!"],
      ["third", "Bb4* D5* F5* A5* G5! E5 C5 Bb4"],
      ["halfstep", "A4! C5 E5 G#5* A5! G5 F5 D#5*"],
      ["flatnine", "E5 G5! B5 G5! C#5* E5* G5!* Bb5*"],
      ["triplet", "A5 G5 (F5!* A5* C6*) B5 G5 F5! D5"],
      ["chromatic", "E5! G5 B5 G5 A5 Ab5* G5* F#5*"],
      ["flatnine", "F5 D5! A4 C5 B4* D5!* F5* Ab5*"],
      ["enclosure", "G5 E5 D5* B4* C5! - _ _"],
    ],
    band: (list) => [...stabs(list, [[3, 6], [1]], { gain: 0.18, len: 0.8 }), ...walkBass(list), ...rideBeats(32), ...drums(8, [["bebop/kick-1-2.mp3", 0.45, [11]], ["bebop/snare-0-1.mp3", 0.36, [6, 15]]], 2)],
  },
  // Even eighths. The clave (2 and 3 hits in two bars) holds it together, and the bass comes before the beat.
  afrocuban: {
    bpm: 190, lead: ["trumpet", 0.95], chords: "C7 | C7 | F7 | C7 | F7 | C7 | G7 | C7",
    solo: [
      ["early", "C5! - C5! E5 - G5 - G5*"],
      ["early", "- - Bb5 - G5! - E5 A5*"],
      ["early", "- - A5! C6 Eb6 - C6 G5*"],
      ["bluenote", "- - Eb5* E5 G5! - Bb5 F5"],
      ["space", "- - - A5* C6* - A5* E5*"],
      ["space", "- - - G5* Bb5* - G5* D5*"],
      ["space", "- - - F5* A5* - F5* C5*"],
      ["", "- - C5! E5 G5 - C6! -"],
    ],
    band: (list) => [
      ...bass(list, [[[3, 5, 2.6], [6, "next", 4.6]]]), ...stabs(list, [[0, 2, 3, 5, 7], [1, 3, 4, 6, 7]], { gain: 0.17, len: 0.7 }),
      ...drums(8, [["hands/rim-1-1.wav", 0.9, [2, 4, 8, 11, 14]], ["hands/ride-0-1.wav", 0.36, [0, 2, 4, 6, 8, 10, 12, 14]], ["hands/hat-0-1.wav", 0.4, range(16)], ["hands/snare-1-1.wav", 0.58, [2, 10]], ["hands/kick-1-1.wav", 0.76, [6, 7, 14, 15]]], 2),
    ],
  },
  // No piano. Two horns, a bass and brushes.
  cool: {
    bpm: 150, lead: ["trumpet", 0.95], chords: "Cmaj7 | Em7 A7 | Dm7 | G7 | Dm7 G7 | Em7 Eb7 | Dm7 G7 | C6",
    solo: [
      ["arpeggio", "_ _ C5!* D5 E5* G5* B5* -"],
      ["space", "- - A5 G5! - E5 - _"],
      ["third", "F5* A5!* C6* E6* D6 - C6 A5!"],
      ["space", "G5! - - - _ _ _ E5"],
      ["guide", "F5! E5 D5 C5* B4* - D5 F5!*"],
      ["tritone", "E5!* - G5 B5 Bb5* G5* Eb5* Db5*"],
      ["guide", "D5! F5 A5 C6* B5* - G5 F5*"],
      ["", "E5 - D5 - C5! - - -"],
    ],
    band: (list) => [
      ...under("E4 - - - - - G4 - | G4 - - - C#4 - - - | F4 - - - A4 - - - | B3 - - - D4 - F4 - | A4 - - - G4 - - - | G4 - - - G4 - - - | F4 - - - F4 - - - | E4 - - - - - - -", "horn", 0.55),
      ...walkBass(list),
      ...drums(8, [["rusty/brush-0-1.mp3", 0.88, [0, 2, 4, 6]], ["rusty/brush-1-1.mp3", 0.75, [2, 6]], ["bebop/foot-1-1.mp3", 0.66, [2, 6]]]),
    ],
  },
  // The piano answers the trumpet with two chords, like an amen. The snare is on two and four.
  hardbop: {
    bpm: 140, lead: ["trumpet", 1], chords: "C7 | C7 | F7 | C7 | F7 F#° | C7 A7 | Dm7 G7b9 | C7",
    solo: [
      ["bluenote", "C5! C5! Eb5* C5! - - _ _"],
      ["space", "G5!* G5!* Bb5* G5!* - _ _ _"],
      ["bluenote", "A5! G5 F5 Eb5* F5 - C5 D5"],
      ["bluenote", "Eb5* E5 - G5! - _ _ _"],
      ["triplet", "(F5!* A5* C6*) Eb6 D6 C6 A5 F#5 A5"],
      ["giant", "G5 E5! D5 C5 A4* B4* C#5* E5!*"],
      ["flatnine", "D5! F5 A5 F5 B4* D5!* F5* Ab5*"],
      ["bluenote", "G5 F#5* F5* Eb5* C5! - _ _"],
    ],
    band: (list) => [
      ...stabs(list, [[0, 4]], { gain: 0.1, len: 1.4 }),
      ...[14, 30, 62].flatMap((at) => [...[57, 60, 65, 69].map((midi) => ({ at, midi, len: 0.9, sound: "upright", gain: 0.3 })), ...[55, 60, 64, 70].map((midi) => ({ at: at + 1, midi, len: 1, sound: "upright", gain: 0.3 }))]),
      ...walkBass(list), ...rideBeats(32), ...drums(8, [["bebop/snare-0-1.mp3", 0.54, [2, 6]]]),
    ],
  },
  // One scale for a long time. In the middle everything moves up a half step, like in So What.
  modal: {
    bpm: 138, lead: ["trumpet", 1], chords: "Cm7 | Cm7 | Cm7 | Cm7 | Dbm7 | Dbm7 | Cm7 | Cm7", cells: [["C minor", 16], ["Db minor", 8], ["C minor", 8]],
    solo: [
      ["space", "C5! - - - _ _ Eb5 F5"],
      ["fourths", "G5! - D5* G5!* C6* - _ _"],
      ["space", "_ _ A5! - - G5 F5 D5"],
      ["fourths", "G5! - - _ A4* D5* G5* C6*"],
      ["outside", "Db6* - B5* Ab5* - Gb5* E5* -"],
      ["fourths", "_ Eb5* Ab5* Db6* - B5 Ab5 Gb5"],
      ["space", "F5 - D5! - _ _ C5 D5"],
      ["", "Eb5 D5 C5! - - - - -"],
    ],
    band: (list) => [
      ...[0, 0, 0, 0, 1, 1, 0, 0].flatMap((up, bar) => [[4, 50, 3], [7, 48, 1]].flatMap(([slot, low, len]) => (low === 50 ? [50, 55, 60, 65, 69] : [48, 53, 58, 63, 67]).map((n) => ({ at: bar * 8 + slot, midi: n + up, len, sound: "upright", gain: 0.16 })))),
      ...walkBass(list), ...rideBeats(32, 0.8),
    ],
  },
  // No chords. The bass keeps a beat but no key, and Twinkle comes back in whatever key it wants.
  free: {
    bpm: 196, lead: ["trumpet", 1], chords: "C6 | C6 | C6 | C6 | C6 | C6 | C6 | C6", cells: [["no chords", 32]],
    solo: [
      ["space", "C5!* C5!* G5* G5* A5* A5* G5* -"],
      ["space", "_ D5* D5* A5* A5* B5* B5* A5*"],
      ["outside", "- _ Eb5* Eb5* Bb5* - C6* Bb5*"],
      ["chromatic", "- - A5* Ab5* G5!* F#5* - _"],
      ["outside", "F#5* F#5* C#6* C#6* - D#6* C#6* -"],
      ["space", "_ B5 Bb5 E5! - - _ _"],
      ["fourths", "D5!* G5* C6* - F5* Bb5* Eb6* -"],
      ["", "B5 - C6! - - - _ _"],
    ],
    band: () => [
      ...[36, 38, 41, 40, 43, 42, 45, 48, 46, 44, 41, 39, 37, 40, 42, 47, 45, 43, 38, 36, 41, 44, 46, 50, 49, 47, 42, 40, 38, 43, 41, 37].map((midi, b) => ({ at: b * 2, midi, len: 1.9, sound: "doublebass", gain: 0.65 })),
      ...rideBeats(32), ...drums(8, [["bebop/snare-0-1.mp3", 0.42, [3, 6, 13]], ["bebop/kick-1-2.mp3", 0.48, [5, 9, 15]]], 2),
    ],
  },
  // A bass line you can dance to, even eighths, and the blues.
  soul: {
    bpm: 152, lead: ["trumpet", 0.92], chords: "C7 | C7 | F7 | C7 | F7 | C7 | G7 F7 | C7",
    solo: [
      ["bluenote", "C5! - Eb5* C5! - Bb4 C5! -"],
      ["space", "G5!* - F5* G5!* - Bb5* G5!* -"],
      ["arpeggio", "A5!* - C6* A5!* - F5* Eb5* C5*"],
      ["bluenote", "Eb5* E5 G5! - - - _ _"],
      ["space", "F5!* F5!* F5!* - Eb5* F5!* - _"],
      ["space", "E5!* E5!* E5!* - D5* E5!* - _"],
      ["bluenote", "D5! F5 D5! B4 C5 Eb5* F5 F#5*"],
      ["bluenote", "G5 F5 Eb5* C5! - - _ _"],
    ],
    band: (list) => [
      ...bass(list, [[[0, 1, 1.6], [3, 1, 0.8], [4, 5, 1.6], [6, 1, 0.8], [7, 5, 0.8]]], { sound: "fingerbass", gain: 0.7 }), ...stabs(list, [[2, 5], [2, 5, 7]], { sound: "fmpiano", gain: 0.2, len: 0.7 }),
      ...drums(8, [["bebop/ride-1-1.mp3", 0.49, range(8)], ["bebop/snare-1-1.mp3", 0.68, [2, 7]], ["bebop/kick-1-2.mp3", 0.95, [0, 3, 5]]]),
    ],
  },
  // Quiet and even. The guitar part comes before the beat, and the rim plays the pattern everybody knows.
  bossa: {
    bpm: 136, lead: ["vibes", 0.55], chords: "Cmaj7 | Gm7 C7 | Fmaj7 | Fm7 Bb7 | Dm7 G7 | Em7 A7 | Dm7 Db7 | C6",
    solo: [
      ["space", "C5! - - E5 - - B5 -"],
      ["space", "- - A5 G5! - - - _"],
      ["third", "A5!* - C6* E6* - - G6* -"],
      ["backdoor", "Eb6* - C6* Ab5* F5* - D5* C5"],
      ["guide", "F5! - - C5* B4* - - F5!*"],
      ["guide", "E5!* - - G5 - - A5 C#5"],
      ["tritone", "D5! - - A5 Ab5* - F5* Db5*"],
      ["", "C5! - - - - - _ _"],
    ],
    band: (list) => [
      ...bass(list, [[[0, 1, 2.8], [3, 1, 0.9], [4, 5, 2.8], [7, 5, 0.9]]], { gain: 0.55 }), ...stabs(list, [[0, 3, 6], [2, 5]], { sound: "harp", gain: 0.24, len: 1.2 }),
      ...drums(8, [["bebop/rim-0-1.mp3", 1.04, [0, 3, 6, 10, 13]], ["bebop/hat-0-1.mp3", 0.42, range(16)], ["bebop/kick-0-1.mp3", 1.04, [0, 3, 4, 7, 8, 11, 12, 15]]], 2),
    ],
  },
  // One low note under everything, a bass pattern that never stops, and a small phrase that climbs through the keys.
  spiritual: {
    bpm: 118, lead: ["trumpet", 0.95], chords: "Cm7 | Cm7 | Cm7 | Cm7 | Cm7 | Cm7 | Cm7 | Cm7", cells: [["C minor", 32]],
    solo: [
      ["space", "C5!* - - Eb5* F5* - - -"],
      ["space", "G5!* - - Bb5* C6* - - -"],
      ["fourths", "A4* D5* G5* C6* - - A5! -"],
      ["space", "G5! - F5 Eb5 F5 - _ _"],
      ["outside", "F5!* Ab5* Bb5* F#5* A5* B5* G5* Bb5*"],
      ["outside", "C6* Ab5* B5* C#6* A5* C6* D6* -"],
      ["fourths", "F6* C6* G5* D5!* - - _ _"],
      ["", "C5! - - - - - - -"],
    ],
    band: () => [
      ...range(4).flatMap((i) => [48, 55, 36].map((midi) => ({ at: i * 16, midi, len: 16, sound: "strings", gain: 0.2 }))),
      ...range(8).flatMap((bar) => [[0, 36, 2.8], [3, 39, 1.8], [5, 36, 0.9], [6, 41, 1.8]].map(([at, midi, len]) => ({ at: bar * 8 + at, midi, len, sound: "doublebass", gain: 0.62 }))),
      ...drums(8, [["hands/kick-1-1.wav", 0.83, [0]], ["hands/kick-0-1.wav", 0.65, [3]], ["hands/snare-1-1.wav", 0.58, [6]], ["hands/hat-0-1.wav", 0.36, range(8)]]),
      { at: 0, sound: "bebop/crash-0-1.mp3", gain: 0.35 }, { at: 32, sound: "bebop/crash-0-1.mp3", gain: 0.35 },
    ],
  },
  // Almost every chord has the note of Twinkle in it, but the chords don't belong to one key.
  postbop: {
    bpm: 180, lead: ["trumpet", 1.1], chords: "Abmaj7 | Ebmaj7 | Bm7 E9sus | Em7 A7 | Dbmaj7 | Amaj7 | Bbmaj7 G7alt | C6",
    solo: [
      ["third", "C5!* Eb5* G5* Bb5* - - G5 F5"],
      ["third", "G5!* Bb5* D6* F6* - D6 C6 Bb5"],
      ["fourths", "A5!* E5* B4* E5 F#5 B5 A5! F#5"],
      ["swap", "G5! B5 D6 B5 Bb5* G5* Eb5* Db5*"],
      ["fourths", "C5* F5!* Bb5* Eb6* - C6 Ab5 F5!"],
      ["arpeggio", "E5!* G#5* B5* C#6* - B5 G#5 E5!"],
      ["altered", "D5! F5 A5 C6 Bb5* Ab5* Eb5* Db5*"],
      ["enclosure", "E5 G5 D6* B5* C6! - _ _"],
    ],
    band: swingBand,
  },
  // Jazz with Indian music, in the spirit of the Mahavishnu Orchestra. One drone and the notes of the raga Ahir Bhairav
  // (C Db E F G A Bb). A bar has 16 fast notes, counted 5 + 5 + 6. At the end a phrase comes three times and lands on C (a tihai).
  fusion: {
    bpm: 112, lead: ["clavisynth", 0.5], drive: true, chords: "C7 | C7 | C7 | C7 | C7 | C7 | C7 | C7", cells: [["drone on C", 32]],
    solo: [
      ["", "C5! - - Db5* [E5* Db5* C5! Bb4*] C5! -", "The raga"],
      ["", "G5! - - A5* [Bb5* A5* G5! F5*] G5! -", "The raga"],
      ["double", "[A5! Bb5* A5! G5*] [F5* G5* A5! Bb5*] C6* - A5! -"],
      ["double", "G5! - - - [G5! F5* E5* Db5*] [E5* F5* G5! A5*]"],
      ["three", "[F5! G5* A5* G5*] [E5* F5! G5* A5*] [Bb5* G5* F5! A5*] [C6* Bb5* A5* G5*]", "Count 5, 5, 6"],
      ["three", "[E5! F5* G5* F5*] [Db5* E5! F5* G5*] [A5* F5* E5! G5*] [Bb5* A5* G5* F5*]", "Count 5, 5, 6"],
      ["space", "[F5* E5* Db5* Bb4*] [C5* - F5* E5*] [Db5* Bb4* C5* -] [F5* E5* Db5* Bb4*]", "Three times, then land"],
      ["", "C5! - - - - - _ _"],
    ],
    band: () => {
      const all = (bars, slots, make) => bars.flatMap((bar) => slots.map((s) => ({ raw: true, ...make(s), at: bar * 8 + (Array.isArray(s) ? s[0] : s) })));
      const riff = all([0, 1, 2, 3, 4, 5], [[0, 36], [1.5, 43], [2.5, 36], [4, 46], [5, 36], [6.5, 37], [7.5, 34]], ([, midi]) => ({ midi, len: 0.9, sound: "growlybass", gain: 0.72 }));
      // In bar 7 the whole band waits and lands with the phrase.
      const lands = [2, 5].map((slot) => ({ at: 48 + slot, midi: 36, len: 0.9, raw: true, sound: "growlybass", gain: 0.8 }));
      const hit = (file, gain) => () => ({ sound: `swirly/${file}.mp3`, gain });
      const groove = [0, 1, 2, 3, 4, 5];
      return [
        ...riff, ...lands, { at: 56, midi: 36, len: 6, sound: "growlybass", gain: 0.8 },
        // The drone: long strings, and a harp that plucks G C C C like a tanpura.
        ...range(4).flatMap((i) => [48, 55].map((midi) => ({ at: i * 16, midi, len: 16, sound: "strings", gain: 0.24 }))),
        ...range(32).map((b) => ({ at: b * 2, midi: [55, 60, 60, 48][b % 4], len: 4, sound: "harp", gain: 0.2 })),
        ...all(groove, range(16).map((i) => i / 2), hit("hat-1-1", 0.34)), ...all(groove, [0, 2.5, 5], hit("kick-2-1", 1)),
        ...all(groove, [1.5, 4, 6.5], hit("snare-2-1", 0.75)), ...all(groove, [3.5, 7.5], hit("ghost-0-1", 0.58)),
        ...all([6], [2, 5], hit("kick-2-1", 1.1)), ...all([6], [2, 5], hit("snare-2-1", 0.85)),
        ...all([7], [0], hit("kick-2-1", 1.1)), ...all([0, 7], [0], hit("crash-0-1", 0.68)),
        ...all([7], [4, 4.5, 5], hit("tom1-1-1", 0.85)), ...all([7], [5.5, 6], hit("tom2-1-1", 0.85)), ...all([7], [6.5, 7, 7.5], hit("tom3-1-1", 0.85)),
      ];
    },
  },
};
export const STYLE_IDS = Object.keys(STYLES);
/** The trick of each bar of a style. */
export const tricksOfStyle = (id) => STYLES[id].solo.map(([trick]) => trick);
/** The words over a bar, where the name of the trick is not enough. */
export const labelsOfStyle = (id) => STYLES[id].solo.map(([, , label]) => label);
/** The solo and the chords of a style as text. */
export const textOfStyle = (id) => ({ line: STYLES[id].solo.map(([, notes]) => notes).join(" | "), chords: STYLES[id].chords });
export function makeStyle(id) {
  const { bpm, lead: [sound, gain], drive = false, chords, cells, band } = STYLES[id];
  const list = readChords(chords);
  return {
    beats: 32, bpm,
    chords: cells ?? list.map((c) => [c.symbol, c.beats, c.pc === 0 && ["C6", "Cmaj7"].includes(c.symbol)]),
    events: [...makeLead(textOfStyle(id).line, sound, gain).map((e) => ({ ...e, drive })), ...band(list)],
  };
}
