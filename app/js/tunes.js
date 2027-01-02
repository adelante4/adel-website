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
      { title: "The 3rd says what a chord is", text: "Hit the 3rd and everyone hears the chord, even without a band. Tap the notes of {F7}: the root, then its 3rd, 5th and 7th.", chord: "F7" },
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
      { title: "Say it again, lower", text: "Play an idea on {Cm7} and {F7}. Then play the same shape one step lower, on {B♭maj7} and {E♭maj7}, with the notes of the key. The chords are of another kind, but the roots move the same way, and people hear one story.", chord: "Ebmaj7" },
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
    id: "bus", name: "Night Bus", by: "Written for Sit In", about: "A minor blues in {C}", key: "Cm", band: "swing", bpm: 126, colour: "#3f6fb5", art: "bus",
    form: bars("Cm6 | Fm7 | Cm6 | Cm6 | Fm7 | Fm7 | Cm6 | Cm6 | Ab7 | G7alt | Cm6 | G7alt"),
    parts: [[0,"Line 1"],[4,"Line 2"],[8,"Line 3"]],
    head: "_ G4 C5 - Bb4 G4 Eb4 - | F4 - Ab4 - G4 - F4 - | Eb4 - - - C4 - - - | _ _ _ _ _ _ _ _ | _ Ab4 C5 - Bb4 Ab4 F4 - | Eb4 - F4 - Ab4 - C5 - | G4 - - - Eb4 - - - | _ _ _ _ _ _ _ _ | C5 - Ab4 - Eb4 - Gb4 - | F4 - D4 - B3 - Ab4 - | G4 - - - - - _ _ | _ _ B3 - D4 - F4 -",
    licks: [
      { name: "The minor sixth", from: 0, line: "C4 Eb4 G4 A4 C5 A4 G4 Eb4 | F4 - Ab4 - C5 - _ _", why: "{A} is the 6th of {Cm6}. It makes minor sound proud and not sad." },
      { name: "Four to one", from: 5, line: "F4 Ab4 C5 Eb5 C5 Ab4 F4 D4 | Eb4 - G4 - _ _ _ _", why: "Up {Fm7}, and down one step into {E♭}, the 3rd of {Cm6}." },
      { name: "The half step down", from: 8, line: "Ab4 C5 Eb5 Gb5 Eb5 C5 Ab4 C5 | B4 - G4 F4 D4 - _ _", why: "{A♭7} sits a half step above {G7}. {C} falls to {B}, and the whole band falls with you." },
    ],
    rhythm: { name: "After one", hits: [0.5,2], why: "Let the bass have beat 1. You come right after it, and again on 3." },
    ideas: [
      { title: "A blues in minor", text: "The same 12 bars in three lines, but home is dark: {Cm6}. Line 2 goes to {Fm7}. Line 3 comes down from {A♭7} to {G7} and home.", chord: "Cm6" },
      { title: "Minor lives in the 3rd", text: "{E♭} makes {C} minor. On {Fm7} the 3rd is {A♭}. Those two notes carry the mood of the whole tune.", chord: "Cm6" },
      { title: "A chord a half step above", text: "{A♭7} pushes down into {G7}. All its notes sit a half step above a note that fits {G7}, so you can slide.", chord: "Ab7" },
      { title: "Play the same thing again", text: "A blues line says something twice and then answers it. Play one idea in line 1, the same in line 2, and an answer in line 3.", chord: "Cm6" },
    ],
  },
  {
    id: "rooms", name: "Two Rooms", by: "Written for Sit In", about: "One chord for eight bars: a modal tune in {D} minor", key: "Dm", band: "swing", bpm: 138, colour: "#2a9db0", art: "rooms", spans: [[8,24],[16,32],[8,24]],
    form: bars("Dm7 | Dm7 | Dm7 | Dm7 | Dm7 | Dm7 | Dm7 | Dm7 | Dm7 | Dm7 | Dm7 | Dm7 | Dm7 | Dm7 | Dm7 | Dm7 | Ebm7 | Ebm7 | Ebm7 | Ebm7 | Ebm7 | Ebm7 | Ebm7 | Ebm7 | Dm7 | Dm7 | Dm7 | Dm7 | Dm7 | Dm7 | Dm7 | Dm7"),
    parts: [[0,"A"],[8,"A again"],[16,"Up a half step"],[24,"Last A"]],
    head: "D4 - F4 G4 A4 - _ _ | _ _ _ _ C5 - A4 - | G4 - F4 G4 A4 - _ _ | _ _ _ _ _ _ _ _ | D5 - C5 A4 G4 - _ _ | _ _ _ _ E4 - F4 - | D4 - - - - - - - | - - _ _ _ _ _ _ | D4 - F4 G4 A4 - _ _ | _ _ _ _ C5 - A4 - | G4 - F4 G4 A4 - _ _ | _ _ _ _ _ _ _ _ | D5 - C5 A4 G4 - _ _ | _ _ _ _ E4 - F4 - | D4 - - - - - - - | - - _ _ _ _ _ _ | Eb4 - Gb4 Ab4 Bb4 - _ _ | _ _ _ _ Db5 - Bb4 - | Ab4 - Gb4 Ab4 Bb4 - _ _ | _ _ _ _ _ _ _ _ | Eb5 - Db5 Bb4 Ab4 - _ _ | _ _ _ _ F4 - Gb4 - | Eb4 - - - - - - - | - - _ _ _ _ _ _ | D4 - F4 G4 A4 - _ _ | _ _ _ _ C5 - A4 - | G4 - F4 G4 A4 - _ _ | _ _ _ _ _ _ _ _ | D5 - C5 A4 G4 - _ _ | _ _ _ _ E4 - F4 - | D4 - - - - - - - | - - _ _ _ _ _ _",
    licks: [
      { name: "Steps and a gap", from: 0, line: "D4 E4 F4 G4 A4 - C5 - | B4 - G4 - _ _ _ _", why: "{B} is the bright note of this minor sound. It is the 6th, and it is what makes the mode Dorian." },
      { name: "Through the door", from: 15, line: "A4 G4 F4 E4 D4 F4 A4 C5 | Db5 - Bb4 - Gb4 - _ _", why: "One bar before the change you still play the old chord. Then every note moves up a half step." },
      { name: "Stacked fourths", from: 8, line: "D4 G4 C5 - A4 G4 E4 - | D4 - A4 - _ _ _ _", why: "Jump by fourths instead of thirds. With only one chord, the shape of a line is the news." },
    ],
    rhythm: { name: "Wait for three", hits: [2,3.5], why: "Nothing on 1. The silence at the start of the bar is part of the rhythm." },
    ideas: [
      { title: "One chord is enough", text: "Sixteen bars of {Dm7}, eight bars of {E♭m7}, and eight of {Dm7} again. You cannot follow changes here, so you make the changes.", chord: "Dm7" },
      { title: "Seven notes for one chord", text: "{D}, {E}, {F}, {G}, {A}, {B}, {C}: all white keys from {D} to {D} on a piano. Musicians call it {D} Dorian, and every one of these notes fits.", chord: "Dm7" },
      { title: "Count in eights", text: "The hard part is to know when {E♭m7} comes. Count two groups of four bars, again and again, until you feel where eight ends.", chord: "Ebm7" },
      { title: "Build it slowly", text: "Use three notes in the first eight bars, five in the next, and the whole range after that. That is a story with one chord.", chord: "Dm7" },
    ],
  },
  {
    id: "lamp", name: "Lamp Left On", by: "Written for Sit In", about: "A ballad in {E♭}", key: "Eb", band: "ballad", bpm: 66, colour: "#d58a1c", art: "lamp",
    form: bars("Ebmaj7 | C7alt | Fm7 | Bb7 | Gm7 | C7alt | Fm7 | Bb7 | Ebmaj7 | Eb7 | Abmaj7 | Abm6 | Gm7 | C7alt | Fm7 Bb7 | Eb6"),
    parts: [[0,"First half"],[8,"Second half"]],
    head: "G4 - - - Bb4 - D5 - | Db5 - - - Bb4 - - - | Ab4 - - - C5 - Eb5 - | D5 - - - Ab4 - - - | F4 - - - Bb4 - D5 - | E4 - - - G4 - Bb4 - | Ab4 - - - G4 - F4 - | Bb4 - - - - - _ _ | G4 - - - Bb4 - D5 - | Db5 - - - G4 - - - | C5 - - - Eb5 - G5 - | F5 - - - B4 - - - | D5 - - - Bb4 - - - | E4 - G4 - Db5 - - - | C5 - Ab4 - F4 - D4 - | Eb4 - - - - - _ _",
    licks: [
      { name: "Into the four", from: 9, line: "Eb4 G4 Bb4 Db5 Bb4 G4 Eb4 Db4 | C4 - Eb4 - G4 - _ _", why: "{D♭} turns home into {E♭7}, and then falls into {C}, the 3rd of {A♭}." },
      { name: "Major turns minor", from: 10, line: "C5 - Ab4 - Eb4 - C5 - | B4 - Ab4 - F4 - _ _", why: "Over {A♭} the line starts on {C}. When the chord turns minor it starts on {C♭}, a half step lower, and that is the moment people remember." },
      { name: "The sweet pull", from: 13, line: "E4 G4 Bb4 Db5 C5 Bb4 G4 Bb4 | Ab4 - - - _ _ _ _", why: "{E} and {D♭} are not in the key. Both pull into {Fm7}." },
    ],
    rhythm: { name: "Long and light", hits: [0,3], why: "One full chord that rings, and a light one that leads to the next bar." },
    ideas: [
      { title: "Slow is hard", text: "At this tempo every note is heard. Play the melody as if you sang it: long notes, and a breath after each phrase.", chord: "Ebmaj7" },
      { title: "A 7 chord that should be minor", text: "In the key, {C} would be minor. {C7} has {E} instead of {E♭}, and that one note pulls into {Fm7}.", chord: "C7alt" },
      { title: "The four turns minor", text: "{A♭} major becomes {A♭} minor: {C} falls to {C♭}. It is the saddest half step in the book of songs.", chord: "Abm6" },
      { title: "Double time is a spice", text: "You may play twice as fast for a bar. Then go back to long notes, or nobody hears that it is a ballad.", chord: "Ebmaj7" },
    ],
  },
  {
    id: "cross", name: "Cross Street", by: "Written for Sit In", about: "Bright swing in {C}, with one surprising chord", key: "C", band: "swing", bpm: 150, colour: "#d6453d", art: "street",
    form: bars("C6 | C6 | D7#11 | D7#11 | Dm7 | G7 | C6 | C6 | C6 | C6 | D7#11 | D7#11 | Dm7 | G7 | C6 | C6 | Fmaj7 | Fmaj7 | Fmaj7 | Fmaj7 | D7 | D7 | Dm7 | G7 | C6 | C6 | D7#11 | D7#11 | Dm7 | G7 | C6 | C6"),
    parts: [[0,"A"],[8,"A again"],[16,"The bridge"],[24,"Last A"]],
    head: "E4 - G4 - C5 - B4 G4 | A4 - - - G4 - - - | F#4 - - - A4 - C5 - | E5 - D5 - - - _ _ | F4 - - - A4 - C5 - | D5 - B4 - G4 - F4 - | E4 - - - G4 - - - | - - _ _ _ _ _ _ | E4 - G4 - C5 - B4 G4 | A4 - - - G4 - - - | F#4 - - - A4 - C5 - | E5 - D5 - - - _ _ | F4 - - - A4 - C5 - | D5 - B4 - G4 - F4 - | E4 - - - G4 - - - | - - _ _ _ _ _ _ | A4 - C5 - E5 - C5 - | D5 - C5 - A4 - - - | A4 - C5 - E5 - C5 - | G4 - - - - - _ _ | F#4 - A4 - C5 - A4 - | E4 - F#4 - A4 - - - | F4 - A4 - C5 - A4 - | B4 - G4 - F4 - D4 - | E4 - G4 - C5 - B4 G4 | A4 - - - G4 - - - | F#4 - - - A4 - C5 - | E5 - D5 - - - _ _ | F4 - - - A4 - C5 - | D5 - B4 - G4 - F4 - | E4 - - - G4 - - - | - - _ _ _ _ _ _",
    licks: [
      { name: "Bright four", from: 2, line: "D4 F#4 A4 C5 E5 D5 C5 A4 | F#4 - A4 - - - _ _", why: "{F♯} is the 3rd of {D7} and it is not in the key. Lean on it: it is the colour of this tune." },
      { name: "The fall", from: 3, line: "F#4 A4 C5 A4 F#4 A4 D5 C5 | F4 - A4 - C5 - _ _", why: "{F♯} falls to {F}. That half step is the whole difference between {D7} and {Dm7}." },
      { name: "Home from five", from: 5, line: "F4 D4 B3 D4 G4 F4 D4 F4 | E4 - G4 - - - _ _", why: "{F} is the 7th of {G7}. It falls into {E}, the 3rd of {C}." },
    ],
    rhythm: { name: "Both sides of the bar", hits: [0,1.5,3.5], why: "The last hit already belongs to the next bar. That is what makes big bands drive." },
    ideas: [
      { title: "A surprise in bar three", text: "{C6} is home. Then comes {D7}, and nobody expects it. It waits two bars and turns into {Dm7}, which you know from every two-five.", chord: "D7#11" },
      { title: "One note makes the surprise", text: "{D7} has {F♯}, {Dm7} has {F}. Play the 3rd of each chord and you tell the story with two notes.", chord: "D7#11" },
      { title: "The bridge moves house", text: "Four bars of {Fmaj7}: a new home, a fourth above the old one. Play more simply there, so that people hear you moved.", chord: "Fmaj7" },
      { title: "Play the arrangement", text: "Think like a big band. A short figure from the saxophones, and an answer from the brass. You play both.", chord: "C6" },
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
  {
    id: "boxes", name: "Moving Boxes", by: "Written for Sit In", about: "Three keys in nine bars, starting in {F}", key: "F", band: "swing", bpm: 144, colour: "#8a9a2b", art: "boxes",
    form: bars("Fmaj7 | Fmaj7 | Fm7 | Bb7 | Ebmaj7 | Ebmaj7 | Ebm7 | Ab7 | Dbmaj7 | C7alt | Fm6 | C7 | Fmaj7 | Dm7 | Gm7 | C7"),
    parts: [[0,"Three keys"],[9,"The way back"]],
    head: "A4 - C5 - E4 - G4 - | F4 - - - C4 - - - | Ab4 - C5 - Eb4 - F4 - | D4 - - - F4 - - - | G4 - Bb4 - D4 - F4 - | Eb4 - - - Bb3 - - - | Gb4 - Bb4 - Db4 - Eb4 - | C4 - - - Eb4 - - - | F4 - Ab4 - C5 - - - | Bb4 - G4 - E4 - Db4 - | C4 - - - F4 - Ab4 - | G4 - - - E4 - - - | A4 - - - C5 - E5 - | D5 - - - A4 - F4 - | Bb4 - G4 - D4 - F4 - | E4 - - - C4 - _ _",
    licks: [
      { name: "Major turns into two", from: 1, line: "F4 A4 C5 E5 D5 C5 A4 C5 | Ab4 - F4 - _ _ _ _", why: "{A} falls to {A♭}. {F} was home, and now it is the first chord of a two-five into {E♭}." },
      { name: "Two-five to the next key", from: 2, line: "F4 Ab4 C5 Eb5 C5 Ab4 F4 Ab4 | D5 C5 Bb4 Ab4 G4 - _ _", why: "Up {Fm7}, and down {B♭7} from its 3rd, {D}. It ends on {G}, the 3rd of {E♭}, a little before the chord comes." },
      { name: "Turn around", from: 14, line: "G4 Bb4 D5 F5 D5 Bb4 G4 F4 | E4 G4 Bb4 C5 A4 - _ _", why: "{F} falls to {E}, the 3rd of {C7}. The line ends on {A}, the 3rd of {F}, just before the top." },
    ],
    rhythm: { name: "Three against four", hits: [0,1.5,3], why: "The hits are three eighths apart, so they pull against the beat. Keep the foot steady." },
    ideas: [
      { title: "Three keys, one trick", text: "Home turns minor, and the minor chord starts a two-five to the next home. {F} becomes {Fm7}, then {B♭7}, and you are in {E♭}. Then again, down to {D♭}.", chord: "Fmaj7" },
      { title: "Keep one finger still", text: "When the key changes, most notes stay or move a half step. Look for the nearest note and do not jump.", chord: "Fm7" },
      { title: "Same idea, next key", text: "Play a short idea in {F}, then the same one step lower in {E♭}, and lower again in {D♭}. It sounds planned, because it is.", chord: "Ebmaj7" },
      { title: "Look two bars ahead", text: "In a tune that moves, the eyes lead. While your hands play this bar, read the next chord.", chord: "Dbmaj7" },
    ],
  },
  {
    id: "house", name: "House Lights", by: "Written for Sit In", about: "Bebop in {F}: everything you learned, in one tune", key: "F", band: "swing", bpm: 168, colour: "#b5396b", art: "lights",
    form: bars("Fmaj7 | Em7b5 A7alt | Dm7 | Cm7 F7 | Bbmaj7 | Bbm6 | Am7 D7alt | Gm7 C7 | Fmaj7 | Em7b5 A7alt | Dm7 | Cm7 F7 | Bb7 | Am7 D7alt | Gm7 C7 | F6 | Cm7 | F7 | Bbmaj7 | Bbmaj7 | Ebm7 | Ab7 | Dbmaj7 | C7alt | Fmaj7 | Em7b5 A7alt | Dm7 | Cm7 F7 | Bb7 | Am7 D7alt | Gm7 C7 | F6"),
    parts: [[0,"A"],[8,"A, new ending"],[16,"The bridge"],[24,"Last A"]],
    head: "C5 - A4 - F4 - G4 A4 | Bb4 - G4 - C#5 - - - | A4 - F4 - D4 - _ _ | Eb4 - G4 - A4 - C5 - | D5 - - - Bb4 - F4 - | G4 - Db5 - - - _ _ | C5 - G4 - F#4 - A4 - | Bb4 - G4 - E4 - G4 - | C5 - A4 - F4 - G4 A4 | Bb4 - G4 - C#5 - - - | A4 - F4 - D4 - _ _ | Eb4 - G4 - A4 - C5 - | Ab4 - F4 - D4 - F4 - | G4 - E4 - F#4 - - - | G4 - Bb4 - E4 - G4 - | F4 - - - - - _ _ | G4 - - - Bb4 - C5 - | A4 - - - - - _ _ | D5 - - - A4 - Bb4 - | F4 - - - - - _ _ | Gb4 - - - Bb4 - Db5 - | C5 - - - - - _ _ | Ab4 - F4 - Db4 - Eb4 - | E4 - G4 - Bb4 - - - | C5 - A4 - F4 - G4 A4 | Bb4 - G4 - C#5 - - - | A4 - F4 - D4 - _ _ | Eb4 - G4 - A4 - C5 - | Ab4 - F4 - D4 - F4 - | G4 - E4 - F#4 - - - | G4 - Bb4 - E4 - G4 - | F4 - - - - - _ _",
    licks: [
      { name: "Minor two-five in one bar", from: 1, line: "E4 G4 Bb4 D5 C#5 Bb4 A4 G4 | F4 - A4 - D5 - _ _", why: "{D} falls to {C♯}, the 3rd of {A7}. Then {G} falls to {F}, the 3rd of {Dm7}." },
      { name: "Down the stairs", from: 3, line: "Eb5 D5 C5 Bb4 A4 G4 F4 Eb4 | D4 - F4 - A4 - _ _", why: "One scale from top to bottom. {A} comes right when {F7} comes, and {D} right when {B♭} comes." },
      { name: "Two bars, four chords", from: 6, line: "G4 E4 C4 E4 F#4 A4 C5 Eb5 | D5 Bb4 G4 D4 E4 G4 Bb4 D5", why: "Four notes for each chord, and each group starts on a note of its chord." },
    ],
    rhythm: { name: "Bebop stabs", hits: [1.5,2.5], why: "Two short hits in the middle of the bar. Leave the beginning to the soloist." },
    ideas: [
      { title: "A blues in disguise", text: "The first five bars go from {F} to {B♭}, like a blues. In between, a two-five leads into every chord.", chord: "Fmaj7" },
      { title: "Every chord has a door", text: "{Em7♭5} and {A7} are the door to {Dm7}. {Cm7} and {F7} are the door to {B♭}. Learn them in pairs and there is only half as much to know.", chord: "Em7b5" },
      { title: "The bridge visits two keys", text: "First {B♭}, then {D♭}. {C7} at the end leads back home, so make it strong.", chord: "Dbmaj7" },
      { title: "Now it is your tune", text: "Nobody at a jam session asks for more notes. They ask for time, for melody, and that you know where you are. You do.", chord: "Fmaj7" },
    ],
  },
];
export const FREE_TUNE = TUNES[0].id;
export const tuneOf = (id, own = []) => TUNES.find((t) => t.id === id) ?? own.find((t) => t.id === id) ?? null;
