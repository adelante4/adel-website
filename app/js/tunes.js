// The tunes of the course. Everything here is free to sell: the melody of the Saints is a traditional one, the other
// melodies and all lines are written for this app. Chords are common progressions. Pure data.
//
// A line has eight places to a bar: a note, "-" to hold it, "_" to rest. Notes sound as written here (concert pitch).
// `ideas` are the theory of a tune, one for each week. `from` is the bar of the form (0 = the first) where a line belongs.

const bars = (s) => s.split("|").map((b) => b.trim().split(/\s+/));

export const TUNES = [
  {
    id: "porch", name: "Porch Light", by: "Written for Sit In", about: "A blues in {F} with three chords", key: "F", band: "swing", bpm: 120, colour: "#f2b705", art: "moon",
    form: bars("F7 | F7 | F7 | F7 | Bb7 | Bb7 | F7 | F7 | C7 | Bb7 | F7 | C7"),
    parts: [[0, "Line 1"], [4, "Line 2"], [8, "Line 3"]],
    head: "_ F4 A4 C5 - A4 C5 - | D5 - C5 - - - _ _ | _ F4 A4 C5 - A4 C5 - | Eb5 - C5 - - - _ _ | _ F4 Ab4 Bb4 - Ab4 Bb4 - | D5 - Bb4 - - - _ _ | _ F4 A4 C5 - A4 C5 - | D5 - C5 - - - _ _ | E5 - D5 C5 - Bb4 G4 - | D5 - C5 Bb4 - Ab4 F4 - | F4 - A4 C5 - A4 F4 - | G4 - - - _ _ _ _",
    licks: [
      { name: "The blue third", from: 0, line: "F4 G4 Ab4 A4 C5 - _ _ | _ _ _ _ _ _ _ _", why: "{A♭} slides into {A}. Minor to major, a half step apart: that rub is the sound of the blues." },
      { name: "Up to the four", from: 4, line: "F4 G4 Ab4 Bb4 D5 - _ _ | _ _ _ _ _ _ _ _", why: "It lands on {D}, the 3rd of {B♭7}. A line sounds right when it lands on a note of the new chord." },
      { name: "The way home", from: 11, line: "E4 G4 Bb4 C5 A4 - _ _ | _ _ _ _ _ _ _ _", why: "Up the {C7} chord, then one step into {A}, the 3rd of {F7}." },
    ],
    rhythm: { name: "The Charleston", hits: [0, 1.5], why: "One long, one short. Most piano players in a jazz band start here." },
    ideas: [
      { title: "The blues is 12 bars", text: "Three lines of four bars. Line 1 stays home on {F7}, line 2 goes away to {B♭7} and comes back, line 3 walks home from {C7}.", chord: "F7" },
      { title: "The 3rd says what a chord is", text: "Move only the 3rd and a major chord turns minor. Hit it and everyone hears the chord, even without a band.", chord: "F7" },
      { title: "Two notes change", text: "From {F7} to {B♭7}, {A} falls to {A♭} and {E♭} falls to {D}. Two half steps, and the ear hears a new chord.", chord: "Bb7" },
      { title: "Leave room", text: "Play a short idea, then wait as long as it was. The band fills the gap and your next idea sounds like an answer.", chord: "F7" },
    ],
  },
  {
    id: "saints", name: "When the Saints", by: "Traditional", about: "The first tune at every street parade, in {B♭}", key: "Bb", band: "swing", bpm: 144, colour: "#1f9d74", art: "sun",
    form: bars("Bb6 | Bb6 | Bb6 | Bb6 | Bb6 | Bb6 | F7 | F7 | Bb6 | Bb7 | Eb6 | Ebm6 | Bb6 | F7 | Bb6 | Bb6"),
    parts: [[0, "First half"], [8, "Second half"]],
    head: "F4 - - - - - - - | _ _ Bb3 - D4 - Eb4 - | F4 - - - - - - - | _ _ Bb3 - D4 - Eb4 - | F4 - - - D4 - - - | Bb3 - - - D4 - - - | C4 - - - - - - - | _ _ D4 - D4 - C4 - | Bb3 - - - - - Bb3 - | D4 - - - F4 - F4 - | Eb4 - - - - - - - | _ _ _ _ D4 - Eb4 - | F4 - - - D4 - - - | Bb3 - - - C4 - - - | Bb3 - - - - - - - | _ _ Bb3 - D4 - Eb4 -",
    licks: [
      { name: "Step up to the 3rd", from: 0, line: "Bb3 C4 C#4 D4 F4 - _ _ | _ _ _ _ _ _ _ _", why: "{C♯} is not in the key. It is a step on the way to {D}, and it goes by quickly." },
      { name: "Turn the corner", from: 9, line: "Bb4 Ab4 F4 D4 F4 D4 Eb4 - | G4 - - - _ _ _ _", why: "{B♭} becomes {B♭7} when {A♭} comes in. {A♭} wants to go somewhere, and the next chord is where." },
      { name: "Five to one", from: 13, line: "C4 Eb4 F4 A4 C5 Bb4 A4 G4 | F4 - D4 - Bb3 - _ _", why: "Up {F7} and down the scale, home on {B♭}." },
    ],
    rhythm: { name: "Two and four", hits: [1, 3], why: "Clap on 2 and 4, not on 1 and 3. It is the first thing a jazz crowd learns." },
    ideas: [
      { title: "Learn it by ear", text: "Players learned this tune in the street, not from paper. Sing a phrase, then find it. If you can sing it, your hands can find it.", chord: "Bb6" },
      { title: "Home and away", text: "{B♭6} is home. {F7} is the door back to it: its 3rd, {A}, sits a half step under {B♭} and leans up.", chord: "F7" },
      { title: "One note opens a door", text: "Add {A♭} to {B♭} and it is {B♭7}, which points at {E♭}. Then {E♭} turns minor: {G} falls to {G♭}, and the sun goes behind a cloud.", chord: "Ebm6" },
      { title: "Dress up the melody", text: "Nobody asks for new notes yet. Play the melody, shift a note early, repeat one, leave one out. That is already improvising.", chord: "Bb6" },
    ],
  },
  {
    id: "booth", name: "Corner Booth", by: "Written for Sit In", about: "A jazz blues in {B♭}, with the chords that bebop added", key: "Bb", band: "swing", bpm: 132, colour: "#e4572e", art: "booth",
    form: bars("Bb7 | Eb7 | Bb7 | Bb7 | Eb7 | Edim7 | Bb7 | G7alt | Cm7 | F7 | Bb7 G7alt | Cm7 F7"),
    parts: [[0, "Line 1"], [4, "Line 2"], [8, "Line 3"]],
    head: "F4 - D4 F4 Ab4 - G4 F4 | G4 - Eb4 G4 Bb4 - _ _ | F4 - D4 F4 Ab4 - G4 F4 | D4 - Bb3 - _ _ _ _ | G4 - Eb4 G4 Db5 - C5 Bb4 | G4 - E4 G4 Db5 - _ _ | D5 - Bb4 - F4 - D4 - | _ B3 D4 F4 Ab4 - G4 F4 | Eb4 - G4 - Bb4 - G4 - | A4 - C5 - Eb5 - C5 - | D5 - Bb4 - B4 - G4 - | C5 - G4 - A4 - F4 -",
    licks: [
      { name: "Two, five, one", from: 8, line: "C4 Eb4 G4 Bb4 A4 - _ _ | _ _ _ _ _ _ _ _", why: "Up {Cm7}, then {B♭} falls a half step into {A}. That one step is the move from the 2 chord to the 5 chord." },
      { name: "The dark door", from: 7, line: "F4 D4 B3 D4 Ab4 G4 F4 D4 | Eb4 - G4 - _ _ _ _", why: "{B} is not in the key. It is the 3rd of {G7} and leans up into {C}. {A♭} leans the other way, down into {G}." },
      { name: "Around the corner", from: 10, line: "Bb4 F4 D4 F4 B4 G4 F4 D4 | Eb4 G4 C5 G4 A4 - _ _", why: "Four notes for each chord. This turn back to the top is called a turnaround." },
    ],
    rhythm: { name: "Push", hits: [0, 2.5], why: "The second hit comes before beat 4, and it pulls the music forward." },
    ideas: [
      { title: "A blues with more chords", text: "A blues has 12 bars in three lines. Bebop players added chords to it: here line 2 climbs through {Edim7}, and line 3 goes {Cm7}, {F7}, {B♭}, a two-five-one.", chord: "Cm7" },
      { title: "Two-five-one", text: "Count up the key: {C} is note 2, {F} is note 5, {B♭} is note 1. Jazz moves home like this more than any other way.", chord: "F7" },
      { title: "The 7th falls into the 3rd", text: "{B♭} is the 7th of {Cm7}. It falls a half step to {A}, the 3rd of {F7}. Follow that one voice and you hear the whole progression.", chord: "Cm7" },
      { title: "A chord from outside", text: "{G7} has a {B}, and the key has none. It is there to push into {Cm7}. When you see it, play its 3rd.", chord: "G7alt" },
    ],
  },
  {
    id: "september", name: "Late September", by: "Written for Sit In", about: "Falling fifths in {G} minor, the changes of many autumn tunes", key: "Gm", band: "swing", bpm: 126, colour: "#c2562d", art: "leaves",
    form: bars("Cm7 | F7 | Bbmaj7 | Ebmaj7 | Am7b5 | D7alt | Gm6 | Gm6 | Cm7 | F7 | Bbmaj7 | Ebmaj7 | Am7b5 | D7alt | Gm6 | Gm6 | Am7b5 | D7alt | Gm6 | Gm6 | Cm7 | F7 | Bbmaj7 | Ebmaj7 | Am7b5 | D7alt | Gm7 C7 | Fm7 Bb7 | Ebmaj7 | D7alt | Gm6 | Gm6"),
    parts: [[0, "A"], [8, "A again"], [16, "B"], [24, "C"]],
    head: "G4 - Eb4 - _ C4 D4 Eb4 | A4 - - - F4 - - - | F4 - D4 - _ Bb3 C4 D4 | G4 - - - - - _ _ | Eb4 - C4 - _ A3 Bb3 C4 | F#4 - - - D4 - - - | D4 - Bb3 - _ G3 A3 Bb3 | D4 - - - - - _ _ | G4 - Eb4 - _ C4 D4 Eb4 | A4 - - - F4 - - - | F4 - D4 - _ Bb3 C4 D4 | G4 - - - - - _ _ | Eb4 - C4 - _ A3 Bb3 C4 | F#4 - - - D4 - - - | G4 - - - - - - - | - - _ _ _ _ _ _ | _ C5 - A4 - G4 Eb4 - | F#4 - A4 - C5 - - - | Bb4 - G4 - D4 - - - | - - _ _ _ _ _ _ | _ Eb5 - C5 - Bb4 G4 - | A4 - C5 - Eb5 - - - | D5 - Bb4 - F4 - - - | G4 - - - _ _ _ _ | Eb5 - C5 - A4 - G4 - | F#4 - - - A4 - - - | Bb4 - G4 - E4 - G4 - | Ab4 - F4 - D4 - F4 - | G4 - - - Bb4 - - - | A4 - F#4 - D4 - - - | G4 - - - - - - - | - - - - _ _ _ _",
    licks: [
      { name: "Home to {B♭}", from: 0, line: "C4 D4 Eb4 G4 Bb4 G4 Eb4 G4 | A4 G4 F4 Eb4 D4 - _ _", why: "A two-five line into {B♭}. It lands on {D} a little early, before the chord does." },
      { name: "Home to {G} minor", from: 4, line: "A3 C4 Eb4 G4 Eb4 C4 A3 C4 | F#4 A4 C5 Eb5 D5 - _ _", why: "{F♯} is the 3rd of {D7} and the one note from outside the key. It leads into {G}." },
      { name: "The long way down", from: 5, line: "F#4 A4 C5 Eb5 D5 C5 A4 F#4 | G4 - Bb4 - D4 - _ _", why: "Up {D7} to {E♭}, the dark 9th, and down again into {G} minor." },
    ],
    rhythm: { name: "On the and", hits: [1.5, 3.5], why: "Both hits are off the beat. Keep your foot on the beat and let the hits fall between." },
    ideas: [
      { title: "Every chord falls a fifth", text: "{C}, {F}, {B♭}, {E♭}, {A}, {D}, {G}. Each root is five scale steps under the last one. Learn this road once and you meet it in hundreds of tunes.", chord: "Cm7" },
      { title: "Two homes", text: "The first four bars come home to {B♭} major, the next four to {G} minor. Same notes, two moods. Hear which home you are in.", chord: "Gm6" },
      { title: "A minor two-five", text: "{Am7♭5} has a flat 5th, {E♭}. {D7} has {F♯}. Those two notes make the minor side dark, so play them on purpose.", chord: "Am7b5" },
      { title: "Say it again, lower", text: "These chords repeat one step down. Play an idea on {Cm7} and {F7}, then the same idea lower on {B♭} and {E♭}. Your solo tells one story.", chord: "Ebmaj7" },
    ],
  },
  {
    id: "ferry", name: "Slow Ferry", by: "Written for Sit In", about: "A bossa in {C} that takes the back door home", key: "C", band: "bossa", bpm: 124, colour: "#1d7fa6", art: "ferry",
    form: bars("Cmaj7 | Cmaj7 | Dm7 | G7 | Cmaj7 | Cmaj7 | Em7b5 | A7alt | Dm7 | Dm7 | Fm7 | Bb7 | Em7 | A7alt | Dm7 | G7"),
    parts: [[0, "First half"], [8, "Second half"]],
    head: "E4 - - G4 - - B4 - | A4 - G4 - - - _ _ | F4 - - A4 - - C5 - | B4 - A4 - - - _ _ | E4 - - G4 - - B4 - | B4 - G4 - - - _ _ | Bb4 - - G4 - - E4 - | C#5 - - A4 - - G4 - | F4 - - - A4 - - - | C5 - - - - - _ _ | Ab4 - - C5 - - Eb5 - | D5 - Bb4 - - - _ _ | B4 - - G4 - - E4 - | G4 - - E4 - - C#4 - | D4 - F4 - A4 - C5 - | B4 - - - _ _ _ _",
    licks: [
      { name: "Two-five in even time", from: 2, line: "A4 - F4 D4 - F4 A4 - | B4 - G4 F4 - D4 _ _", why: "Bossa eighths are even, not swung. Long and short notes make the line dance." },
      { name: "The back door", from: 10, line: "Ab4 - C5 Eb5 - C5 Ab4 - | D5 - Bb4 Ab4 - F4 _ _", why: "{Fm7} and {B♭7} come from {C} minor. {A♭} and {B♭} step home into {C} major through the back door." },
      { name: "The bright third", from: 7, line: "C#5 - A4 G4 - E4 C#4 - | D4 - F4 - A4 - _ _", why: "{C♯} is the 3rd of {A7}. It steps up into {Dm7}." },
    ],
    rhythm: { name: "The bossa hand", hits: [0, 1.5, 3], why: "Three hits that lean over the bar, played softly and evenly." },
    ideas: [
      { title: "Even eighths", text: "In swing the second eighth is late. In bossa both are the same length. Play quietly and let the bass carry you.", chord: "Cmaj7" },
      { title: "Major 7, not 7", text: "{Cmaj7} has a {B}: still, warm, at home. {G7} has an {F}: it wants to move. One half step makes the difference.", chord: "Cmaj7" },
      { title: "The back door", text: "{B♭7} to {C} should not work, yet it does. {A♭} falls to {G} and {F} falls to {E}. Play those two notes and you hear why.", chord: "Bb7" },
      { title: "Sing the 9th", text: "Add a {D} over {Cmaj7} or an {E} over {Dm7}. The 9th floats: it belongs, but it does not say where home is.", chord: "Dm7" },
    ],
  },
  {
    id: "flights", name: "Two Flights Up", by: "Written for Sit In", about: "Rhythm changes in {B♭}, the test of every jam session", key: "Bb", band: "swing", bpm: 160, colour: "#6a4fc8", art: "stairs",
    form: bars("Bb6 G7alt | Cm7 F7 | Bb6 G7alt | Cm7 F7 | Bb7 | Eb6 Ebm6 | Cm7 F7 | Bb6 | Bb6 G7alt | Cm7 F7 | Bb6 G7alt | Cm7 F7 | Bb7 | Eb6 Ebm6 | Cm7 F7 | Bb6 | D7 | D7 | G7 | G7 | C7 | C7 | F7 | F7 | Bb6 G7alt | Cm7 F7 | Bb6 G7alt | Cm7 F7 | Bb7 | Eb6 Ebm6 | Cm7 F7 | Bb6"),
    parts: [[0, "A"], [8, "A again"], [16, "The bridge"], [24, "Last A"]],
    head: ((A) => `${A} | ${A} | F#4 - - - A4 - - - | C5 - - - _ _ _ _ | F4 - - - B4 - - - | D5 - - - _ _ _ _ | E4 - - - G4 - - - | Bb4 - - - _ _ _ _ | Eb4 - - - A4 - - - | C5 - - - _ _ _ _ | ${A}`)("D4 F4 _ G4 - F4 _ _ | Eb4 G4 _ A4 - F4 _ _ | D4 F4 _ G4 - F4 _ _ | Eb4 G4 _ C5 - A4 _ _ | Bb4 - Ab4 F4 - D4 _ _ | Eb4 - G4 - Gb4 - Eb4 - | G4 - Eb4 - A4 - C5 - | Bb4 - - - _ _ _ _"),
    licks: [
      { name: "Four chords, two bars", from: 0, line: "Bb3 D4 F4 G4 B4 G4 F4 D4 | Eb4 G4 Bb4 G4 A4 F4 Eb4 C4", why: "Four notes to a chord. Play it slowly until your hand knows where each chord starts." },
      { name: "The bridge is long", from: 16, line: "F#4 A4 C5 A4 F#4 D4 E4 F#4 | A4 - C5 - - - _ _", why: "Two whole bars of {D7}. After the busy A, slow down and sing." },
      { name: "Sun and cloud", from: 4, line: "Bb4 Ab4 F4 D4 F4 D4 Bb3 D4 | Eb4 G4 Bb4 G4 Gb4 Eb4 C4 -", why: "{G} turns into {G♭} when {E♭6} turns into {E♭m6}. One note tells the story." },
    ],
    rhythm: { name: "Four short stabs", hits: [0, 1.5, 2.5, 3.5], why: "Busy comping for a fast tune. Keep them short." },
    ideas: [
      { title: "32 bars, two ideas", text: "A, A, bridge, A. The A part is busy, the bridge is wide open. Hundreds of bebop tunes use this same form.", chord: "Bb6" },
      { title: "Two chords in a bar", text: "You have two beats for each chord. Pick one note for each, the 3rd, and the line plays itself.", chord: "G7alt" },
      { title: "The bridge walks home", text: "{D7}, {G7}, {C7}, {F7}. Each one pushes into the next, two bars at a time, until the last {F7} throws you back to the top.", chord: "D7" },
      { title: "Fast is relaxed", text: "At high tempo think in two bars, not in beats. Play less, breathe, and land on time.", chord: "Bb6" },
    ],
  },
];
export const FREE_TUNE = TUNES[0].id;
export const tuneOf = (id, own = []) => TUNES.find((t) => t.id === id) ?? own.find((t) => t.id === id) ?? null;
