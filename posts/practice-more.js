// The drills of Chops that are not tricks of the cookbook: warm-ups, comping, ears and songs, and two more ways to pick notes.
// Pure: no page, no sound. The same form as DRILLS in practice-drills.js, and these fields:
//   name     what it is called
//   say      the words of the three drills, where the usual ones don't fit (null keeps the usual one)
//   ear      the notes start hidden
//   comping  the exercise is chords, and the piano of the band stays out
//   floor    the lowest note the shape can have on a guitar, so no key goes under it
//   more     more links for the third drill: [words, address]

export const MORE_SRC = {
  scaleChords: ["This boring scale exercise will save you years (Jens Larsen)", "https://jenslarsen.nl/this-boring-scale-exercise-will-save-you-years-but-most-skip-this/"],
  handbook: ["Jamey Aebersold, Jazz Handbook (free PDF)", "https://www.jazzbooks.com/mm5/download/FQBK-handbook.pdf"],
  countdown: ["Jazz exercise: Countdown (Premier Guitar)", "https://www.premierguitar.com/articles/jazz-exercise-countdown-1"],
  fourNotes: ["Four notes, 24 orders (Best Saxophone Website Ever)", "https://www.bestsaxophonewebsiteever.com/?p=6810"],
  scaleStudy: ["Basic scale study (jazzguitar.be)", "https://www.jazzguitar.be/courses/lessons/basic-scale-study/"],
  flow: ["Flow studies for jazz improvisation (Rob Ewing)", "https://robewing.substack.com/p/flow-studies-for-jazz-improvisation"],
  bergonzi: ["Jerry Bergonzi, Inside Improvisation, Vol. 2: Pentatonics", "https://jazzbooks.com/jazz/product/P2"],
  pentatonics: ["Pentatonics for jazz guitar (Jazz Guitar Lessons)", "https://www.jazzguitarlessons.net/blog/jazz-guitar-pentatonics"],
  triadPairs: ["Triad pairs (Premier Guitar)", "https://www.premierguitar.com/triad-pairs"],
  triadPairsGuitar: ["Triad pairs on guitar (Jazz Guitar Licks)", "https://www.jazz-guitar-licks.com/blog/lessons/triad-pairs-on-guitar.html"],
  firstYear: ["Ten things for your first year (Jens Larsen)", "https://jenslarsen.nl/dont-waste-your-first-year-master-these-10-things-first-jazz-guitar/"],
  chordExercises: ["Jazz chord exercises (jazzguitar.be)", "https://www.jazzguitar.be/blog/jazz-chord-exercises/"],
  drop2: ["Drop 2 chords (Premier Guitar)", "https://www.premierguitar.com/lessons/jazz/jazz-drop-2-chord-lesson"],
  compingRhythms: ["The 7 comping rhythms that really matter (Jens Larsen)", "https://jenslarsen.nl/jazz-chords-the-7-comping-rhythms-that-really-matter/"],
  chordRhythms: ["Ten chord rhythms (jazzguitar.be)", "https://jazzguitar.be/blog/jazz-guitar-chord-rhythms"],
  earSing: ["Ear training exercises (Learn Jazz Standards)", "https://www.learnjazzstandards.com/blog/ear-training-exercises/"],
  purpose: ["Transcribe with a purpose (Jazzadvice)", "https://www.jazzadvice.com/lessons/transcribe-with-a-purpose/"],
  secrets: ["Three things to know before you transcribe a solo (Jazzadvice)", "https://www.jazzadvice.com/lessons/the-3-secrets-to-transcribing-jazz-solos/"],
  melodyIdeas: ["Use the melody for solo ideas (Learn Jazz Standards)", "https://www.learnjazzstandards.com/blog/learning-jazz/jazz-advice/use-melody-jazz-standard-develop-solo-ideas/"],
  embellish: ["Change a melody in 13 steps (Exploring Jazz Improvisation, a free book)", "https://open.maricopa.edu/exploringjazzimprovisationbook1ed2/chapter/solar-melodic-embellishment-approach/"],
  goodrick: ["Mick Goodrick, The Advancing Guitarist: a review (Jazz Guitar Lessons)", "https://www.jazzguitarlessons.net/blog/book-review-mick-goodrick-s-the-advancing-guitarist"],
};

const ii_V_I = "Dm7 | G7 | Cmaj7 | Cmaj7";
const ROUND = "Dm7 | G7 | Cmaj7 | A7";
// Root, 7th and 3rd, as a guitar plays them: the root on the A or the low E string, the other two on the D and G strings.
const D = "D3 F3* C4*";
const G = "G2 F3* B3*";
const C = "C3 E3* B3*";
const A = "A2 G3* C#4*";

export const MORE = {
  // Warm-up
  scale: { part: "warmup", name: "The scale as chords", chords: "Cmaj7 | Cmaj7 | Cmaj7 | Cmaj7", bpm: 66,
    line: "(C4* E4* G4*) (D4* F4* A4*) (E4* G4* B4*) (F4* A4* C5*) | (G4* B4* D5*) (A4* C5* E5*) (B4* D5* F5*) C5 - | [C4* E4* G4* B4*] [D4* F4* A4* C5*] [E4* G4* B4* D5*] [F4* A4* C5* E5*] | [G4* B4* D5* F5*] [A4* C5* E5* G5*] [B4* D5* F5* A5*] C5 -",
    goal: "You have every chord of a key under your fingers, without leaving the scale.", one: "Walk up the scale and build a chord on every note. First with three notes, then with four. If it's too fast, play the scale in thirds first: C E, D F, E G.",
    tune: ["top-autumn-leaves", "Autumn Leaves", "Almost every chord in it comes from one scale. Play each one up from its root, and don't leave your position."], src: ["scaleChords", "handbook"] },
  cells: { part: "warmup", name: "1-2-3-5, mixed up", chords: ii_V_I, bpm: 100,
    line: "A4* F4* E4* D4* F4* A4* D4* E4* | D5* B4* A4* G4* B4* D5* G4* A4* | G4* E4* D4* C4* E4* G4* C4* D4* | E4 - - - _ _ _ _",
    goal: "Four notes give you something to play on any chord.", one: "The four notes of Giant steps in a new order: 5-3-2-1, then 3-5-1-2. There are 24 orders, so make your own after this.",
    tune: ["top-all-the-things-you-are", "All the Things You Are", "One chord per bar. Play 5-3-2-1 on every chord, then change the order."], src: ["countdown", "fourNotes"] },
  endless: { part: "warmup", name: "Don't stop", chords: ROUND, bpm: 84,
    line: "D4* E4 F4 G4 A4 B4 C5 A4 | B4* C5 D5 B4 A4 G4 F4 D4 | E4* F4 G4 A4 B4 C5 D5 B4 | C#5* Bb4 A4 G4 F4 E4 D4 C#4",
    goal: "You never run out of notes, and you hear every chord come.", one: "Eighth notes without a rest. When the chord changes you go to the nearest note of the new chord, never a jump. It isn't music yet, it's a map.",
    tune: ["top-perdido", "Perdido", "One chorus without stopping. Go so slow that you never have to stop."], src: ["scaleStudy", "flow"] },

  // Notes
  pentatonic: { part: "notes", name: "Five notes", chords: ii_V_I,
    line: "D4* F4* G4* A4* C5* A4* G4* F4* | C5* D5* C5* A4* G4* F4* D4* F4* | E4* G4* A4* B4* D5* B4* A4* G4* | E4* - - - _ _ _ _",
    goal: "The first scale you ever learned works over a 2-5-1.", one: "D minor pentatonic over Dm7 and G7. Then the same shape two frets higher, E minor, over Cmaj7.",
    tune: ["my-so-what", "So What", "D minor pentatonic for 16 bars, a half step up for 8, and back."], src: ["bergonzi", "pentatonics"] },
  triadpair: { part: "notes", name: "Two triads", chords: "Dm7 | Dm7 | Dm7 | Dm7",
    line: "F4* A4* C5* G4* B4* D5* A4* C5* | F5* B4* D5* G5* A5* F5* C5* G5* | D5* B4* F5* C5* A4* D5* B4* G4* | F4 - - - _ _ _ _",
    goal: "You sound modern with two chords a child can play.", one: "F major, then G major, then F again, over Dm7. Always three notes, so the group also moves against the beat.",
    tune: ["my-maiden-voyage", "Maiden Voyage", "On the first chord play C and D major triads. Move the pair with every new chord."], src: ["triadPairs", "triadPairsGuitar"] },

  // Comping
  shells: { part: "comping", name: "Three notes are enough", comping: true, floor: 40, chords: ROUND, bpm: 100,
    line: `{${D}} - - - {${D}} - - - | {${G}} - - - {${G}} - - - | {${C}} - - - {${C}} - - - | {${A}} - - - {${A}} - - -`,
    goal: "You can play the chords of any song with three fingers.", one: "Root, 7th and 3rd, that's all. The roots are on the two low strings, and the red notes stay on the same two strings.",
    say: [null, "The same shapes in every key, a fourth up each time. Only the fret changes, so say the root out loud.", null],
    tune: ["top-all-of-me", "All of Me", "Two chords in a bar don't come before bar 31, so you have time to find each shape."], src: ["shells", "firstYear"] },
  nearest: { part: "comping", name: "The nearest shape", comping: true, floor: 50, chords: "Dm7 G7 | Cmaj7 | Dm7 G7 | Cmaj7", bpm: 88,
    line: "{F3 C4 D4 A4} - - - {F3 B3* D4 G4*} - - - | {E3* B3 C4* G4} - - - - - _ _ | {A3 D4 F4 C5} - - - {G3* D4 F4 B4*} - - - | {G3 C4* E4* B4} - - - - - _ _",
    goal: "Your hand hardly moves and the chords still change.", one: "Two voices move at every change and the other two wait. First near the nut, then the same 2-5-1 from the next shape up. All on the four thin strings.",
    say: [null, "Move both shapes up a fourth each time. When you run out of neck, go down.", null],
    tune: ["top-autumn-leaves", "Autumn Leaves", "Start with any shape, and for every new chord look for the nearest one."], src: ["chordExercises", "drop2"] },
  charleston: { part: "comping", name: "Charleston", comping: true, floor: 40, chords: ROUND,
    line: [D, G, C, A].map((c) => `{${c}} - _ {${c}} _ _ _ _`).join(" | "),
    goal: "You play one rhythm for a whole song and the band feels good.", one: "A long chord on 1 and a short one on the \"and\" of 2. Then nothing, and the nothing is half of it.",
    tune: ["top-satin-doll", "Satin Doll", "Only this rhythm from the first bar to the last. It gets better when you stop wanting to change it."], src: ["compingRhythms", "chordRhythms"] },
  shifted: { part: "comping", name: "Move the Charleston", comping: true, floor: 40, chords: ROUND, bpm: 100,
    line: [D, G, C, A].map((c, i) => [...Array(i).fill("_"), `{${c}}`, "-", "_", `{${c}}`, ...Array(4 - i).fill("_")].join(" ")).join(" | "),
    goal: "You can start a rhythm anywhere in the bar and you don't get lost.", one: "The same two chords, and in every bar they start half a beat later: on 1, on the \"and\" of 1, on 2, on the \"and\" of 2. Tap your foot on 1.",
    tune: ["top-take-the-a-train", "Take the A Train", "Pick one of the four places and stay there for a whole chorus. Then the next one."], src: ["compingRhythms", "chordRhythms"] },

  // Ears
  singthirds: { part: "ears", name: "Sing the 3rds", ear: true, chords: ROUND, bpm: 92,
    line: "F4* - - - - - - - | B3* - - - - - - - | E4* - - - - - - - | C#4* - - - - - - -",
    goal: "You hear the 3rd of a chord before you play it.", one: "Press Band only and sing the 3rd of every chord. Then press Listen and check. The notes are hidden, so no cheating.",
    say: [null, "Press 12 keys. You hear the four notes, and then you sing them with the band. Any octave is fine.", null],
    tune: ["top-autumn-leaves", "Autumn Leaves", "Sing the 3rd of every chord for one chorus, and only then play them."], src: ["earSing", "handbook"] },
  blind: { part: "ears", name: "Play it back blind", ear: true, chords: ii_V_I, bpm: 92,
    line: "F4* - A4* - G4* F4* D4* - | B3* - D4* - G4* - - - | E4* - G4* E4* C4* - - - | _ _ _ _ _ _ _ _",
    goal: "You hear a line once or twice and your fingers find it.", one: "The notes are hidden. Press Answer, listen, and play it back. Press Show notes only when you think you have it.",
    say: [null, "The same line in every key, still hidden. The first note is the hard one, so sing it first.", null],
    tune: ["top-summertime", "Summertime", "You know how it goes. Find the melody with your ear, no paper. Then do it to the whole book: Hide notes works on every exercise."], src: ["purpose", "handbook"] },
  record: { part: "ears", name: "Four bars from a record", ear: true, chords: ii_V_I, bpm: 104,
    line: "_ A4* C5* E5* D5* C5* A4* F4* | Ab4* - F4* D4* B3* - _ _ | C4* - E4* G4* - - _ _ | _ _ _ _ _ _ _ _",
    goal: "You steal a phrase from a record, and it's yours.", one: "Start with a phrase from this page. Listen until you can sing it, and don't touch your instrument before that. Then play what you sing.",
    say: [null, "A stolen phrase counts when you have it in every key. This one first.", "Now a real one. Pick a solo, loop four bars in Transcribe, slow it down, sing it, play it."],
    tune: ["top-out-of-nowhere", "Out of Nowhere", "Put your four bars into the song."], more: [["Loop it in Transcribe", "transcribe.html"]], src: ["secrets", "purpose"] },

  // Songs
  melody: { part: "songs", name: "The melody first", chords: "C6 | Cmaj7 | Fmaj7 | Cmaj7", bpm: 100,
    line: "C5! - - - _ C5! - F#5* | G5! - - - _ G5! - G#5* | A5! - - - _ A5! - F#5* | G5! - - - - - _ _",
    goal: "People recognize the song, and it's still you.", one: "It's Twinkle. First play it straight. Then like here: the second note of a bar comes late, and a half step slides into the next bar.",
    tune: ["top-all-of-me", "All of Me", "Three choruses: the melody straight, the melody late, the melody with half steps into the long notes. No solo."], src: ["melodyIdeas", "embellish"] },
  onejob: { part: "songs", name: "One chorus, one job", chords: ROUND, bpm: 108,
    line: "F4* - _ F4* - - F4* - | _ B4* - - B4* B4* - - | E4* E4* - _ E4* - - _ | _ _ C#5* - - C#5* - -",
    goal: "You can hold one idea for a whole chorus.", one: "Here the job is: only the 3rd of each chord. You have one note, so the rhythm has to do everything.",
    tune: ["my-blue-monk", "Blue Monk", "First chorus only 3rds. Second chorus play two bars, rest two bars. Third chorus everything on one string."], src: ["goodrick", "pacing"] },
};
