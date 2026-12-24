// The versions of "Twinkle, Twinkle, Little Star" (traditional) in the post "twinkle": lines, chords and bands. No audio here.

// Where an eighth falls, in beats, when the first of two takes `split` percent of the beat.
export function place(at, split) {
  const beat = Math.floor(at / 2);
  const rest = at - beat * 2;
  const s = split / 100;
  return beat + (rest < 1 ? rest * s : s + (rest - 1) * (1 - s));
}

// Lines in eighths. A number is a note, 0 holds the note before it, null is a rest.
const _ = null;
export const LINES = {
  plain: [72, 0, 72, 0, 79, 0, 79, 0, 81, 0, 81, 0, 79, 0, 0, 0, 77, 0, 77, 0, 76, 0, 76, 0, 74, 0, 74, 0, 72, 0, 0, 0],
  many: [72, 71, 72, 76, 79, 78, 79, 83, 81, 80, 81, 84, 79, 80, 79, 75, 77, 76, 77, 74, 76, 79, 76, 73, 74, 75, 74, 73, 72, 71, 72, _],
  neworleans: [72, 0, 72, 72, 79, 0, 79, 79, 81, 0, 81, 81, 79, 0, 0, _, 77, 0, 77, 77, 76, 0, 76, 76, 74, 0, 74, 76, 72, 0, 0, _],
  swing: [72, _, 72, 76, 79, 0, _, 79, 81, 0, _, 84, 79, 0, 0, _, 77, _, 77, 79, 76, 0, _, 76, 74, 0, 76, 74, 72, 0, 0, _],
  hardbop: [72, 0, 75, 72, 79, 0, 78, 77, 81, 0, 79, 81, 79, 0, _, _, 77, 0, 78, 77, 75, 0, 77, 75, 74, 0, _, 75, 72, 0, _, _],
  modal: [72, 0, _, 72, 79, 0, 0, 0, _, _, 81, 0, 79, 0, 0, 0, 78, 0, _, 78, 76, 0, 0, 0, _, _, 74, 75, 72, 0, 0, 0],
};

function line(notes, sound, gain) {
  const out = [];
  notes.forEach((midi, at) => {
    if (midi) out.push({ at, midi, len: 1, sound, gain, lead: true });
    else if (midi === 0) out.at(-1).len++;
  });
  return out;
}
const chord = (at, tones, len, gain, sound = "upright") => tones.map((midi) => ({ at, midi, len, sound, gain }));
const drum = (at, file, gain) => ({ at, sound: file, gain });
const range = (n) => [...Array(n).keys()];
const walk = (notes, gain = 0.7) => notes.map((midi, i) => ({ at: i * 2, midi, len: 1.9, sound: "doublebass", gain }));

const RIDE = "bebop/ride-1-1.mp3";
const FOOT = "bebop/foot-1-1.mp3";
// The usual ride pattern, with the foot on the second and fourth beat.
const ride = (beats, loud = 1) => range(beats).flatMap((b) => [
  drum(b * 2, RIDE, (b % 2 ? 0.45 : 0.36) * loud),
  ...(b % 2 ? [drum(b * 2, FOOT, 0.35), drum(b * 2 + 1, RIDE, 0.25 * loud)] : []),
]);

// Name, bass note, the notes above it. Each lasts two beats.
const PLAIN = [
  ["C", 48, [55, 60, 64]], ["C", 48, [55, 60, 64]], ["F", 41, [57, 60, 65]], ["C", 48, [55, 60, 64]],
  ["F", 41, [57, 60, 65]], ["C", 48, [55, 60, 64]], ["G7", 43, [53, 59, 62]], ["C", 48, [55, 60, 64]],
];
const JAZZ = [
  ["Am9", 45, [55, 59, 64]], ["Em7", 40, [55, 59, 62]], ["F#ø", 42, [57, 60, 64]], ["Fm9", 41, [56, 60, 63]],
  ["Bb13", 46, [56, 62, 67]], ["A7b9", 45, [55, 58, 61]], ["Ab7", 44, [54, 60, 63]], ["C6", 48, [55, 57, 64]],
];
const DANCE = [
  ["C6", 48, [55, 57, 64]], ["C7", 48, [55, 58, 64]], ["F6", 41, [57, 60, 62]], ["C6", 48, [55, 57, 64]],
  ["Dm7", 50, [53, 57, 60]], ["A7", 45, [55, 57, 61]], ["G7", 43, [53, 57, 59]], ["C6", 48, [55, 57, 64]],
];
const CHURCH = [
  ["Cm7", 48, [58, 63, 67]], ["Cm7", 48, [58, 63, 67]], ["F7", 41, [57, 63, 67]], ["Cm7", 48, [58, 63, 67]],
  ["Fm7", 41, [56, 60, 63]], ["Cm7", 48, [58, 63, 67]], ["G7", 43, [59, 65, 70]], ["Cm7", 48, [58, 63, 67]],
];
const names = (list) => list.map(([name]) => [name, 2, /^C(6|7)?$/.test(name) && name !== "C7"]);
const pads = (list, gain, len) => list.flatMap(([, , tones], i) => chord(i * 4, tones, len, gain));
const roots = (list) => list.map(([, bass], i) => ({ at: i * 4, midi: bass, len: 3.8, sound: "upright", gain: 0.45 }));
// The bass walks: the root, then a half step above the next root.
const steps = (list) => walk(list.flatMap(([, bass], i) => [bass, list[(i + 1) % list.length][1] + 1]));
const four = { beats: 16, bpm: 132 };

const MAKE = {
  plain: () => ({ ...four, chords: names(PLAIN), events: [...line(LINES.plain, "upright", 0.8), ...pads(PLAIN, 0.28, 3.8), ...roots(PLAIN)] }),
  chords: () => ({ ...four, chords: names(JAZZ), events: [...line(LINES.plain, "upright", 0.8), ...pads(JAZZ, 0.28, 3.8), ...roots(JAZZ)] }),
  notes: () => ({ ...four, chords: names(JAZZ), events: [...line(LINES.many, "upright", 0.8), ...pads(JAZZ, 0.28, 3.8), ...roots(JAZZ)] }),
  band: () => ({ ...four, chords: names(JAZZ), events: [...line(LINES.many, "upright", 0.8), ...pads(JAZZ, 0.18, 1.8), ...steps(JAZZ), ...ride(16)] }),

  // Two beats: bass, chord, bass, chord. The snare plays on the chord. A low horn plays its own line around the tune.
  neworleans: () => ({
    beats: 16, bpm: 176, chords: names(DANCE),
    events: [
      ...line(LINES.neworleans, "trumpet", 0.6),
      ...[[1, 52, 2], [3, 54, 1], [5, 55, 2], [7, 58, 1], [9, 57, 2], [11, 53, 1], [13, 52, 1], [14, 55, 1], [15, 57, 1], [17, 53, 2], [19, 50, 1], [21, 49, 2], [23, 52, 1], [25, 53, 2], [27, 55, 1], [29, 52, 1], [30, 55, 1]]
        .map(([at, midi, len]) => ({ at, midi, len, sound: "horn", gain: 0.4 })),
      ...DANCE.flatMap(([, bass, tones], i) => [
        { at: i * 4, midi: bass, len: 1.8, sound: "doublebass", gain: 0.75 },
        ...chord(i * 4 + 2, tones, 0.8, 0.3),
        drum(i * 4, "bebop/kick-1-2.mp3", 0.5),
        drum(i * 4 + 2, "bebop/snare-0-1.mp3", 0.4),
        drum(i * 4 + 3, "bebop/snare-0-1.mp3", 0.2),
      ]),
    ],
  }),
  // Four beats: a bass note and a short chord on every beat.
  swing: () => ({
    beats: 16, bpm: 178, chords: names(DANCE),
    events: [
      ...line(LINES.swing, "vibes", 0.6),
      ...DANCE.flatMap(([, , tones], i) => [0, 2].flatMap((k) => chord(i * 4 + k, tones, 0.9, 0.14))),
      ...walk([48, 52, 55, 58, 41, 45, 48, 43, 50, 53, 45, 49, 43, 47, 48, 43]),
      ...ride(16),
    ],
  }),
  bebop: () => ({
    beats: 16, bpm: 200, chords: names(JAZZ),
    events: [
      ...line(LINES.many, "upright", 0.75),
      ...JAZZ.flatMap(([, , tones], i) => (i % 2 ? chord(i * 4 + 1, tones, 0.8, 0.2) : chord(i * 4 + 3, tones, 0.8, 0.2))),
      ...steps(JAZZ),
      ...ride(16),
      drum(11, "bebop/kick-1-2.mp3", 0.3), drum(27, "bebop/snare-0-1.mp3", 0.25),
    ],
  }),
  // The piano answers the trumpet with two chords, like an amen. The snare is on the second and fourth beat.
  hardbop: () => ({
    beats: 16, bpm: 144, chords: names(CHURCH),
    events: [
      ...line(LINES.hardbop, "trumpet", 0.6),
      ...pads(CHURCH, 0.12, 1.5),
      ...[14, 30].flatMap((at) => [...chord(at, [57, 60, 65, 69], 0.9, 0.32), ...chord(at + 1, [55, 60, 63, 67], 1, 0.32)]),
      ...walk([48, 51, 55, 54, 41, 45, 48, 49, 41, 44, 48, 46, 43, 47, 48, 43]),
      ...ride(16),
      ...range(8).map((i) => drum(i * 4 + 2, "bebop/snare-0-1.mp3", 0.35)),
    ],
  }),
  // The form of So What made small: one bar in four moves up a half step.
  modal: () => ({
    beats: 16, bpm: 138, chords: [["C minor", 8, false], ["Db minor", 4, false], ["C minor", 4, false]],
    events: [
      ...line(LINES.modal, "trumpet", 0.5),
      ...[0, 0, 1, 0].flatMap((up, bar) => [
        ...chord(bar * 8 + 4, [50, 55, 60, 65, 69].map((n) => n + up), 3, 0.17),
        ...chord(bar * 8 + 7, [48, 53, 58, 63, 67].map((n) => n + up), 1, 0.17),
      ]),
      ...walk([36, 43, 46, 48, 50, 48, 46, 43, 37, 44, 47, 49, 48, 46, 43, 38]),
      ...ride(16, 0.8),
    ],
  }),
  // One low note under everything. The first four notes of the tune go through all twelve keys, one bar each.
  spiritual: () => {
    const keys = [["C", 0], ["F", 5], ["Bb", -2], ["Eb", 3], ["Ab", -4], ["Db", 1], ["Gb", 6], ["B", -1], ["E", 4], ["A", -3], ["D", 2], ["G", -5]];
    return {
      beats: 48, bpm: 112, chords: keys.map(([name]) => [name, 4, name === "C"]),
      events: [
        ...keys.flatMap(([, up], bar) => line([72, 0, 72, 0, 79, 0, 79, 0], "harp", 0.95).map((e) => ({ ...e, at: e.at + bar * 8, midi: e.midi + up }))),
        ...range(6).flatMap((i) => [...chord(i * 16, [48, 55], 16, 0.2, "strings"), ...chord(i * 16, [36], 16, 0.25, "strings")]),
        ...range(12).flatMap((bar) => [[0, 36, 2.8], [3, 43, 1.8], [5, 36, 0.9], [6, 46, 1.8]].map(([at, midi, len]) => ({ at: bar * 8 + at, midi, len, sound: "doublebass", gain: 0.6 }))),
        ...range(12).flatMap((bar) => [
          drum(bar * 8, "hands/kick-1-1.wav", 0.5), drum(bar * 8 + 3, "hands/kick-0-1.wav", 0.4), drum(bar * 8 + 6, "hands/snare-1-1.wav", 0.35),
          ...range(8).map((k) => drum(bar * 8 + k, "hands/hat-0-1.wav", k % 2 ? 0.16 : 0.26)),
        ]),
        ...range(3).map((i) => drum(i * 32, "bebop/crash-0-1.mp3", 0.2)),
      ],
    };
  },
};
export const makeStyle = (id) => MAKE[id]();
