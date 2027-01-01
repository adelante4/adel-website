// The drills of Chops, the post "practice": one exercise for every trick of the post "twinkle" and for the drills in
// practice-more.js, as music, with its words, a tune to use it in, and where teachers explain it. Pure: no page, no sound.
//
// An exercise is four bars in C, written like the lines in twinkle-tune.js. "*" marks the notes of the trick.
import { midiOf, parseLine } from "./twinkle-tune.js";
import { WORDS } from "./twinkle-tricks.js";
import { MORE, MORE_SRC } from "./practice-more.js";

const REST = "_ _ _ _ _ _ _ _";
const ii_V_I = "Dm7 | G7 | Cmaj7 | Cmaj7";

// Where teachers and players explain how to practice. One address for each, so a link is fixed in one place.
const SRC = {
  ...MORE_SRC,
  shells: ["Shell voicings (Jazz Guitar Lessons)", "https://www.jazzguitarlessons.net/blog/shell-voicings-jazz-guitar"],
  arps: ["Jazz guitar arpeggios (jazzguitar.be)", "https://www.jazzguitar.be/blog/guitar-arpeggios/"],
  keys: ["3 steps to freedom in all 12 keys (Jazzadvice)", "https://www.jazzadvice.com/lessons/3-steps-to-freedom-in-all-12-keys/"],
  aebersold: ["Jamey Aebersold, Vol. 3: The ii/V7/I Progression", "https://www.jazzbooks.com/jazz/product/V03DS"],
  ligon: ["Bert Ligon, Connecting Chords with Linear Harmony", "https://www.jwpepper.com/Connecting-Chords-with-Linear-Harmony/5481239.item"],
  halfdim: ["How to not suck at half-diminished chords (Jazzadvice)", "https://www.jazzadvice.com/lessons/how-to-not-suck-at-half-diminished-chords/"],
  minor: ["How to improvise on minor ii-V (Jazz Guitar Lessons)", "https://www.jazzguitarlessons.net/blog/how-to-improvise-on-minor-ii-v-progressions"],
  secondary: ["Secondary dominants (Learn Jazz Standards)", "https://www.learnjazzstandards.com/blog/secondary-dominants/"],
  secondarySolo: ["How to improvise over secondary dominants (Hub Guitar)", "https://hubguitar.com/improv/dealing-with-secondary-dominants"],
  tritoneWorkout: ["ii-V-I with tritone sub, a workout in 12 keys (Learn Jazz Standards)", "https://learnjazzstandards.com/blog/ii-v-i-with-tritone-sub-chord-progression-workout"],
  tritoneArps: ["Tritone sub patterns: arpeggios (Matt Warnock, Guitar World)", "https://www.guitarworld.com/lessons/lessons-jazz-guitar-corner-tritone-sub-patterns-part-1-arpeggios"],
  turnaround: ["Turnaround tactics (Premier Guitar)", "https://www.premierguitar.com/lessons/beyond-blues-turnaround-tactics"],
  turnarounds: ["Five must-know jazz turnarounds (Guitar World)", "https://www.guitarworld.com/lessons/jazz-guitar-corner-five-must-know-jazz-guitar-turnarounds"],
  barry: ["Notes on the method of Barry Harris (F. Galliano)", "https://irfu.cea.fr/Pisp/frederic.galliano/Zique/barry_harris.html"],
  dimChords: ["How does that work? Diminished chords (You'll Hear It)", "https://youllhearit.com/how-does-that-work-diminished-chords-youll-hear-it"],
  backdoor: ["The backdoor progression (Learn Jazz Standards)", "https://www.learnjazzstandards.com/blog/learning-jazz/jazz-theory/backdoor-progression/"],
  backdoorWiki: ["Backdoor progression (Wikipedia)", "https://en.wikipedia.org/wiki/Backdoor_progression"],
  cliche: ["Line clich\u00e9s (The Jazz Piano Site)", "https://www.thejazzpianosite.com/jazz-piano-lessons/jazz-chord-progressions/line-cliches/"],
  coker: ["Jerry Coker, Elements of the Jazz Language", "https://www.alfred.com/elements-of-the-jazz-language-for-the-developing-improvisor/p/00-SB300CD/"],
  sus: ["How to improv over sus chords (You'll Hear It)", "https://youllhearit.com/episodes/how-to-improv-over-sus-chords"],
  susAnton: ["Sus chords (Anton Schwartz)", "https://antonjazz.com/sus-chords/"],
  blues: ["How to improvise on a jazz blues (Jazz Guitar Lessons)", "https://www.jazzguitarlessons.net/blog/jazz-guitar-blues-improvisation-soloing"],
  bluesBook: ["The blues (Exploring Jazz Improvisation, a free book)", "https://open.maricopa.edu/exploringjazzimprovisationbook1ed2/chapter/37/"],
  giant: ["How to improvise over Giant Steps (Learn Jazz Standards)", "https://www.learnjazzstandards.com/blog/learning-jazz/jazz-advice/play-giant-steps/"],
  digital: ["Digital patterns, jazz by numbers (David Valdez)", "https://davidvaldez.blogspot.com/2005/08/digital-patterns-jazz-by-numbers.html"],
  arpBlowout: ["Jazz chops: arpeggio blowout (Premier Guitar)", "https://www.premierguitar.com/jazz-chops-arpeggio-blowout"],
  ninths: ["9th arpeggios (Matt Warnock, Guitar World)", "https://www.guitarworld.com/lessons/jazz-guitar-corner-expand-your-melodic-colors-9th-arpeggios"],
  guide: ["How to use guide tones (Learn Jazz Standards)", "https://www.learnjazzstandards.com/blog/learning-jazz/jazz-theory/use-guide-tones-navigate-chord-changes/"],
  guidePremier: ["All about guide tones (Premier Guitar)", "https://www.premierguitar.com/lessons/jazz/all-about-guide-tones"],
  chromatic: ["How to add chromatic notes (jazzguitar.be)", "https://jazzguitar.be/blog/chromaticism-how-to-add-chromatic-notes"],
  enclosure: ["How to effectively use enclosure (Jazzadvice)", "https://www.jazzadvice.com/lessons/how-to-effectively-use-enclosure/"],
  enclosurePiano: ["Chord enclosures, an exercise (Piano With Jonny)", "https://pianowithjonny.com/piano-lessons/chord-enclosures-jazz-piano-improv-exercise/"],
  barryModel: ["Barry Harris half-step practice model (Jazz Guitar Lessons)", "https://www.jazzguitarlessons.net/blog/barry-harris-bebop-scales-practice-model"],
  bebop: ["The bebop scale (jazzguitar.be)", "https://www.jazzguitar.be/blog/bebop-scale/"],
  baker: ["David Baker, How to Play Bebop, Vol. 1", "https://www.alfred.com/products/how-to-play-bebop-volume-1-00-2746"],
  vToI: ["How to play V7 to I like a pro (Jazzadvice)", "https://www.jazzadvice.com/lessons/how-to-improvise-v7-to-i-like-a-pro/"],
  flatnine: ["The b9 diminished substitution (Fundamental Changes)", "https://www.fundamental-changes.com/the-b9-diminished-substitution-in-jazz-guitar-soloing/"],
  dimScale: ["The dominant diminished scale (jazzguitar.be)", "https://jazzguitar.be/blog/dominant-diminished-scale"],
  sevenFlatNine: ["One quick trick to solo over 7b9 chords (Matt Warnock, Guitar World)", "https://www.guitarworld.com/lessons/jazz-guitar-corner-one-quick-trick-solo-over-7b9-chords"],
  altered: ["Keys to the altered scale (Jazzadvice)", "https://www.jazzadvice.com/lessons/keys-to-the-altered-scale/"],
  alteredGuitar: ["The altered scale (jazzguitar.be)", "https://www.jazzguitar.be/blog/altered-scale/"],
  wholetone: ["A whole-tone primer (Premier Guitar)", "https://www.premierguitar.com/lessons/digging-deeper-a-whole-tone-primer"],
  wholetoneToday: ["How to use the whole tone scale (Jazz Guitar Today)", "https://jazzguitartoday.com/2022/09/how-to-use-the-whole-note-scale/"],
  quartal: ["Quartal harmony 101 (Premier Guitar)", "https://www.premierguitar.com/jazz-boot-camp-quartal-harmony-101"],
  fourths: ["Fourths as a building block (Guitar World)", "https://www.guitarworld.com/lessons/building-chords-and-melodies-fourth-intervals"],
  outside: ["Side-slipping (The Jazz Piano Site)", "https://www.thejazzpianosite.com/jazz-piano-lessons/jazz-improvisation/side-slipping/"],
  outsideWiki: ["Outside (Wikipedia)", "https://en.wikipedia.org/wiki/Outside_(jazz)"],
  galper: ["Hal Galper, Understanding forward motion", "https://halgalper.com/articles/understandingforwardmotion/"],
  pacing: ["Pacing your solos: play two bars, rest two (No Treble)", "https://www.notreble.com/buzz/2011/12/05/pacing-your-solos-a-guide-to-improvisation/"],
  motif: ["Improvisation with motivic development (Jazz Guitar Lessons)", "https://www.jazzguitarlessons.net/blog/jazz-guitar-improvisation-motivic-development"],
  blueNote: ["Blue note (Wikipedia)", "https://en.wikipedia.org/wiki/Blue_note"],
  rhythm: ["Rhythmic exercises (Exploring Jazz Improvisation, a free book)", "https://open.maricopa.edu/exploringjazzimprovisationbook1ed2/chapter/part-3-rhythmic-exercises/"],
  hemiola: ["How to play hemiola rhythms (Damian Erskine, No Treble)", "https://www.notreble.com/buzz/2018/06/13/how-to-play-hemiola-rhythms/"],
  double: ["Double time with 16th notes (Piano With Jonny)", "https://pianowithjonny.com/piano-lessons/double-time-jazz-improv-with-16th-notes/"],
  quote: ["Clich\u00e9s and quoting (The Jazz Piano Site)", "https://www.thejazzpianosite.com/jazz-piano-lessons/jazz-improvisation/cliches-quoting/"],
  quoteBass: ["How to use melodic quotes in your solos (No Treble)", "https://www.notreble.com/buzz/2016/10/11/advanced-bass-how-to-use-melodic-quotes-in-your-solos/"],
};

/**
 * One drill for each trick, by the id in WORDS.
 *   goal    how you know that you have it
 *   one     what the exercise does, for the first drill
 *   tune    [id in the metronome's library, name, where to look]
 *   solos   false when Solos has no solo on the tune
 *   src     keys of SRC
 */
export const DRILLS = {
  // Chords
  sevenths: { chords: "Cmaj7 | Am7 | Dm7 | G7", line: "C4* E4* G4* B4* - - _ _ | A3* C4* E4* G4* - - _ _ | D4* F4* A4* C5* - - _ _ | G3* B3* D4* F4* - - _ _",
    goal: "You find the 7th of any chord without counting.", one: "Every chord from the bottom to the 7th: 1, 3, 5, 7. After that play only 3 and 7, that's the whole chord already.",
    tune: ["top-all-the-things-you-are", "All the Things You Are", "It has almost every kind of chord, one per bar."], src: ["shells", "arps"] },
  twofive: { chords: ii_V_I, line: "D4 F4 A4 C5 E5 D5 C5* - | B4* A4 G4 F4 D4 E4 F4* - | E4* G4 B4 D5 C5 - - - | _ _ _ _ _ _ _ _",
    goal: "You hear a 2-5-1 coming and your fingers are already there.", one: "One line through the three chords. Watch the last note of a bar, it falls a step into the 3rd of the next chord.",
    tune: ["top-how-high-the-moon", "How High the Moon", "It's a 2-5-1 that goes down a whole step, three times."], src: ["keys", "aebersold"] },
  minortwofive: { chords: "D\u00f8 | G7b9 | Cm6 | Cm6", line: "D4 F4 Ab4* C5 Eb5 D5 C5 Ab4* | B4 D5 F5 Ab5* G5 F5 Eb5 D5 | C5 G4 Eb4 C4 - - _ _ | _ _ _ _ _ _ _ _",
    goal: "You see an \u00f8 and you don't panic.", one: "The same walk in minor. Ab is the note to hear, it's the flat 5 of the first chord and the flat 9 of the second.",
    tune: ["my-softly", "Softly, as in a Morning Sunrise", "There is a dark 2-5-1 every two bars."], src: ["halfdim", "minor"] },
  dominants: { chords: "Cmaj7 A7 | Dm7 B7 | Em7 A7 | Dm7 G7", line: "E4 - - - C#4* - - - | D4 - - - D#4* - - - | E4 - - - C#4* - - - | D4 - - - B3* - - -",
    goal: "You can name the new note in every 7 chord, and you play it.", one: "One note per chord. On a 7 chord it's the 3rd, the note that isn't in the key, and it goes up a half step into the next chord.",
    tune: ["top-all-of-me", "All of Me", "E7, A7 and D7 push the song forward, two bars each."], src: ["secondary", "secondarySolo"] },
  tritone: { chords: "Dm7 | Db7 | Cmaj7 | Cmaj7", line: "D4 F4 A4 C5 - A4 F4 A4 | Ab4* F4* Db4* B3* Db4* F4* Ab4* B4* | C5 G4 E4 G4 C4 - - - | _ _ _ _ _ _ _ _",
    goal: "You play Db7 where the chart says G7, and you land on C.", one: "Db7 note by note, down and up again. The last note is B, and it goes a half step up into C.",
    tune: ["top-satin-doll", "Satin Doll", "Bar 6, Abm7 Db7 falls a half step into C."], src: ["tritoneWorkout", "tritoneArps"] },
  turnaround: { chords: "C6 A7 | Dm7 G7 | C6 A7 | Dm7 G7", bpm: 104, line: "C4 E4 G4 A4 G4* E4* C#4* A3* | D4 F4 A4 C5 B4* G4* F4* D4* | E4 G4 A4 C5 C#5* A4* G4* E4* | F4 A4 C5 D5 B4* G4* F4* D4*",
    goal: "You get through two chords in a bar without thinking.", one: "Four notes per chord, up one and down the next. Two chords in a bar is fast, so start slow.",
    tune: ["top-i-got-rhythm", "I Got Rhythm", "The first four bars are this, two times."], src: ["turnaround", "turnarounds"] },
  diminished: { chords: "Cmaj7 C#\u00b0 | Dm7 D#\u00b0 | Em7 A7 | Dm7 G7", bpm: 104, line: "E4 G4 B4 G4 E4* G4* Bb4* C#5* | D5 A4 F4 A4 F#4* A4* C5* D#5* | E5 B4 G4 E4 C#4 E4 G4 Bb4 | A4 F4 D4 F4 B3 D4 F4 D4",
    goal: "You hear the \u00b0 as a stair and not as a strange chord.", one: "C#\u00b0 is A7 without its root, so it wants to go to Dm. Play its four notes up and land on the next chord.",
    tune: ["top-memories-of-you", "Memories of You", "The first two bars are exactly this."], src: ["barry", "dimChords"] },
  backdoor: { chords: "Cmaj7 | Fm7 Bb7 | Cmaj7 | Cmaj7", line: "E4 G4 B4 G4 E4 - _ _ | F4 Ab4* C5 Eb5 D5 Bb4 Ab4* F4* | E4* G4 C5 - - - _ _ | _ _ _ _ _ _ _ _",
    goal: "You come home from Bb7 and it sounds like you wanted that.", one: "Two notes do the work. Ab wants to fall to G, and F falls to E.",
    tune: ["top-just-friends", "Just Friends", "Bars 3 and 4, Cm7 F7 goes home to G."], src: ["backdoor", "backdoorWiki"] },
  cliche: { chords: "Cm | Cm | Cm7 | Cm6", bpm: 100, line: "C5* - - - - - - - | B4* - - - - - - - | Bb4* - - - - - - - | A4* - - - G4 - - -",
    goal: "You can sing the falling voice while the chord stays.", one: "Only the voice that moves: C, B, Bb, A. Sing it first. Then play around it and hit each note when its bar comes.",
    tune: ["top-my-funny-valentine", "My Funny Valentine", "The first four bars. The chart only says Cm, you add the voice."], src: ["cliche", "coker"] },
  sus: { chords: "G9sus | G9sus | G7 | Cmaj7", line: "D4* F4* A4* C5* - - _ _ | F4* A4* C5* E5* D5 - _ _ | D5 B4 G4 F4 E4 D4 B3 D4 | C4 - - - - - _ _",
    goal: "You stay on a sus chord and you don't feel like you have to leave.", one: "Over the G in the bass you play Dm7 and Fmaj7. That's the sus sound. G7 lets you go home.",
    tune: ["my-maiden-voyage", "Maiden Voyage", "It has only sus chords, four bars each."], src: ["sus", "susAnton"] },
  blues: { chords: "C7 | F7 | C7 | C7", line: "E4* - - - Bb4* - - - | Eb4* - - - A4* - - - | E4* - - - Bb4* - - - | E4 G4 Bb4 C5 Bb4 G4 E4 C4",
    goal: "You hear the two notes that change when the chord changes.", one: "Only the 3rd and the 7th. From C7 to F7 both slide down a half step, E to Eb and Bb to A.",
    tune: ["my-blue-monk", "Blue Monk", "A plain blues with twelve bars."], src: ["blues", "bluesBook"] },
  giant: { chords: "Cmaj7 Eb7 | Abmaj7 B7 | Emaj7 G7 | Cmaj7", bpm: 92, line: "C4* D4* E4* G4* Eb4* F4* G4* Bb4* | Ab4* Bb4* C5* Eb5* B4* C#5* D#5* F#5* | E4* F#4* G#4* B4* G4* A4* B4* D5* | C5 - - - - - _ _",
    goal: "You play 1-2-3-5 on any chord at once.", one: "1, 2, 3, 5 on every chord. It's three keys in three bars, so start very slow.",
    tune: ["giant-steps", "Giant Steps", "The first three bars are the ones from the exercise, in another key."], solos: false, src: ["giant", "digital"] },

  // Notes
  arpeggio: { chords: "Dm7 | G7 | Cmaj7 | A7", line: "D4* F4* A4* C5* D5* C5* A4* F4* | G4* B4* D5* F5* D5* B4* G4* F4* | E4* G4* B4* C5* B4* G4* E4* C4* | C#4* E4* G4* A4* G4* E4* C#4* E4*",
    goal: "You play any chord from any of its notes, up and down.", one: "Up the chord and down again without a stop. When the chord changes you take the nearest note of the new one.",
    tune: ["top-out-of-nowhere", "Out of Nowhere", "Two bars per chord, so you have time to turn around."], src: ["arps", "arpBlowout"] },
  third: { chords: ii_V_I, line: "F4* A4* C5* E5* - - _ _ | B3* D4* F4* A4* - - _ _ | E4* G4* B4* D5* C5 - - - | _ _ _ _ _ _ _ _",
    goal: "You start on the 3rd without looking for it.", one: "Skip the root: 3, 5, 7, 9 on every chord. The 9 on top is the jazz in it.",
    tune: ["top-there-will-never-be-another-you", "There Will Never Be Another You", "Start every bar on the 3rd of its chord."], src: ["ninths", "arps"] },
  guide: { chords: "Dm7 | G7 | Cmaj7 | A7", line: "F4 - - - C5* - - - | B4* - - - F4* - - - | E4* - - - - - - - | G4* - - - - - - -",
    goal: "You play alone and people still hear the chords change.", one: "Long notes only. The 7th of a chord falls into the 3rd of the next one: C to B, F to E, G to F.",
    tune: ["top-autumn-leaves", "Autumn Leaves", "The chords go around in fourths, so the line almost plays itself."], src: ["guide", "guidePremier"] },
  halfstep: { chords: "Cmaj7 | Cmaj7 | Dm7 | G7", line: "_ B3* C4 D#4* E4 F#4* G4 A#4* | B4 - _ A#4* B4 F#4* G4 C#4* | D4 E4* F4 G#4* A4 B4* C5 A#4* | B4 F#4* G4 E4* F4 C#4* D4 -",
    goal: "You slide into any chord note from below without thinking.", one: "Every chord note gets the note right below it first. The chord note is on the beat and the wrong one before it.",
    tune: ["top-perdido", "Perdido", "Slide into the first note of every bar."], src: ["chromatic", "barry"] },
  enclosure: { chords: "Cmaj7 | Cmaj7 | Dm7 | G7", line: "_ _ D4* B3* C4 - F4* D#4* | E4 - A4* F#4* G4 - _ _ | _ _ E4* C#4* D4 - G4* E4* | F4 - C5* A#4* B4 - - -",
    goal: "You can go around any chord note and land on the beat.", one: "One above, one below, then the note you mean. First the root, then the 3rd and the 5th.",
    tune: ["top-but-not-for-me", "But Not for Me", "Go around the first note of every second bar."], src: ["enclosure", "enclosurePiano"] },
  chromatic: { chords: ii_V_I, line: "D4 F4 A4 C5 B4* Bb4* A4 Ab4* | G4 B4 D5 F5 E5 Eb5* D5 Db5* | C5 - G4 Ab4* A4 Bb4* B4 - | _ _ _ _ _ _ _ _",
    goal: "You glue two chords together with half steps.", one: "Up the chord, and then down in half steps into a note of the next chord.",
    tune: ["top-indiana", "Indiana", "Use it in the last two beats before a new chord."], src: ["barryModel", "ligon"] },
  bebop: { chords: "G7 | Cmaj7 | G7 | Cmaj7", line: "G5 F#5* F5 E5 D5 C5 B4 A4 | G4 - - - _ _ _ _ | B4 A4 G4 F#4* F4 E4 D4 C4 | B3 C4 E4 G4 - - _ _",
    goal: "Your scale lands on a chord note on every beat.", one: "Down the scale with one extra note between G and F. Listen where the beats fall: G, F, D, B.",
    tune: ["top-honeysuckle-rose", "Honeysuckle Rose", "Run down the scale on every 7 chord."], src: ["bebop", "baker"] },
  bluenote: { chords: "C7 | F7 | C7 | C7", line: "Eb4* E4 G4 A4 C5 A4 G4 E4 | Eb4* - C4 Eb4* F4 F#4* G4 - | Bb4* G4 F#4* F4 Eb4* E4 C4 - | _ _ _ _ _ _ _ _",
    goal: "You bend a line between major and minor when you want to.", one: "Slide from Eb into E. On F7 the Eb is a normal chord note, so it can stay.",
    tune: ["top-st-louis-blues", "St. Louis Blues", "It is a blues, so the blue notes are at home."], src: ["blues", "blueNote"] },
  flatnine: { chords: "Dm7 G7b9 | Cmaj7 | Dm7 G7b9 | Cmaj7", line: "F4 E4 D4 C4 B3* D4* F4* Ab4* | G4 - E4 - C4 - _ _ | A4 G4 F4 E4 D4* F4* Ab4* B4* | C5 - G4 - E4 - _ _",
    goal: "You find the flat 9 from the 3rd of any 7 chord.", one: "From the 3rd of G7 up to Ab: B, D, F, Ab. The Ab falls to G when C comes.",
    tune: ["top-what-is-this-thing-called-love", "What Is This Thing Called Love", "Every 7 chord in it can take a flat 9."], src: ["vToI", "flatnine"] },
  diminished_scale: { chords: "G7b9 | Cmaj7 | G7b9 | Cmaj7", line: "G4* Ab4* Bb4* B4* C#5* D5* E5* F5* | E5 - C5 - G4 - _ _ | F5* E5* D5* C#5* B4* Bb4* Ab4* G4* | E4 - G4 - C5 - _ _",
    goal: "You run the scale over a 7 chord and you get out of it in time.", one: "Half step, whole step, all the way up over G7. Then down again. Both times you land on a note of C.",
    tune: ["top-caravan", "Caravan", "Twelve bars on one 7 chord with a flat 9."], src: ["dimScale", "sevenFlatNine"] },
  altered: { chords: "Dm7 | G7alt | Cmaj7 | Cmaj7", line: "D4 F4 A4 C5 - A4 F4 A4 | Ab4* Bb4* B4 Db5* Eb5* B4 Bb4* Ab4* | G4 - E4 - C4 - - - | _ _ _ _ _ _ _ _",
    goal: "You know where each bent note wants to go.", one: "Five notes of Ab minor over G7, up and down. The last Ab falls a half step into G.",
    tune: ["top-stella-by-starlight", "Stella by Starlight", "Take the 7 chords that go to a minor chord."], src: ["altered", "alteredGuitar"] },
  wholetone: { chords: "Dm7 | G7#5 | Cmaj7 | Cmaj7", line: "D4 F4 A4 C5 - - _ _ | B4* C#5* D#5* F5* D#5* C#5* B4* A4* | G4 - E4 - C4 - - - | _ _ _ _ _ _ _ _",
    goal: "You can float for one bar and wake up on the right note.", one: "Only whole steps over G7. It has no home, so the landing on G is the important part.",
    tune: ["top-take-the-a-train", "Take the A Train", "Bars 3 and 4, the D7 with the sharp note."], src: ["wholetone", "wholetoneToday"] },
  swap: { chords: ii_V_I, line: "F4 A4 C5 E5 D5 C5 A4 F4 | Ab4* F4* Db4* B3* Db4* Eb4* F4* Ab4* | G4 - E4 - C4 - - - | _ _ _ _ _ _ _ _",
    goal: "You play Db7 in your head while the band plays G7.", one: "The band stays on G7 and you play the notes of Db7. Then a half step down into G.",
    tune: ["top-night-in-tunisia", "A Night in Tunisia", "The song itself goes Eb7 to Dm. Play that Eb7 over other 7 chords too."], src: ["tritoneArps", "vToI"] },
  fourths: { chords: "Dm7 | Dm7 | Dm7 | Dm7", line: "D4* G4* C5* - E4* A4* D5* - | G4* C5* F5* - A4* D5* G5* - | G5 E5 D5 C5 A4 G4 E4 D4 | - - - - _ _ _ _",
    goal: "You jump in fourths as easy as you walk in steps.", one: "Three notes a fourth apart, then the same from the next note of the scale. The way down is a normal scale.",
    tune: ["my-maiden-voyage", "Maiden Voyage", "Fourths are the sound of its chords."], src: ["quartal", "fourths"] },
  outside: { chords: "Dm7 | Dm7 | Dm7 | Dm7", line: "D4 F4 G4 A4 C5 A4 G4 F4 | Eb4* Gb4* Ab4* Bb4* Db5* Bb4* Ab4* Gb4* | D4 F4 G4 A4 C5 A4 F4 D4 | - - - - _ _ _ _",
    goal: "You leave the key on purpose and you come back on purpose.", one: "One bar in D minor, the same bar a half step up, and back. Play the wrong bar as sure as the right one.",
    tune: ["my-so-what", "So What", "16 bars of Dm7. Go out in bar 3 and be back in bar 4."], src: ["outside", "outsideWiki"] },

  // Rhythm
  early: { chords: "Dm7 | G7 | Cmaj7 | A7", line: "F4 - A4 - C5 - _ B4* | - - D5 - F5 - _ E5* | - - C5 - G4 - _ C#5* | - - E5 - G5 - _ _",
    goal: "You are on the new chord before the band is.", one: "The 3rd of the next chord comes half a beat too early, and you hold it over the bar line.",
    tune: ["top-night-and-day", "Night and Day", "Come in early on every new bar."], src: ["galper", "rhythm"] },
  space: { chords: "Dm7 | G7 | Cmaj7 | A7", line: "_ A4* G4* F4* - - _ _ | _ D5* C5* B4* - - _ _ | _ G4* F4* E4* - - _ _ | _ E5* D5* C#5* - - _ _",
    goal: "You can stop, and the solo gets better.", one: "Three notes, then wait. On the next chord the same shape again: 5, 4, 3.",
    tune: ["top-summertime", "Summertime", "Play two bars and rest two bars, for the whole song."], src: ["pacing", "motif"] },
  triplet: { chords: ii_V_I, line: "D4 C#4 (D4* F4* A4*) C5 B4 A4 G4 | F4 D4 (B3* D4* F4*) A4 G4 F4 D4 | E4 D4 (C4* E4* G4*) B4 A4 G4 E4 | C4 - - - _ _ _ _",
    goal: "A triplet doesn't make you lose the beat.", one: "Two eighths, a triplet up the chord, and eighths down again. Say \"tri-po-let\" while you play.",
    tune: ["top-there-is-no-greater-love", "There Is No Greater Love", "One triplet in every bar, on beat 2."], src: ["rhythm", "arps"] },
  three: { chords: ii_V_I, line: "C5* A4 F4 C5* A4 F4 C5* A4 | G4 B4* G4 F4 B4* G4 F4 B4* | G4 E4 B4* G4 E4 B4* G4 E4 | C5 - - - _ _ _ _",
    goal: "You keep a group of three going and you still know where 1 is.", one: "A group of three notes, again and again. The top note moves away from the beat and you are back on 1 in bar 4. Tap your foot on 1.",
    tune: ["top-pennies-from-heaven", "Pennies from Heaven", "Three bars of threes, then land."], src: ["hemiola", "rhythm"] },
  double: { chords: ii_V_I, bpm: 96, line: "D4 - F4 - [A4* B4* C5* D5*] [E5* D5* C5* A4*] | B4 - G4 - [F4* G4* A4* B4*] [D5* C5* B4* A4*] | G4 - E4 - C4 - - - | _ _ _ _ _ _ _ _",
    goal: "You switch to twice as fast and back, and the tempo stays.", one: "Two slow notes, then twice as fast for two beats. The band doesn't change, only you.",
    tune: ["top-body-and-soul", "Body and Soul", "A slow song, so there is room for a fast run."], src: ["double", "rhythm"] },
  quote: { chords: "C6 | Cmaj7 | F6 | C6", line: "_ _ C4* - E4* - F4* - | G4* - - - - - _ _ | _ _ C4* - E4* - F4* - | G4* - - - - - _ _",
    goal: "You have a few melodies ready that fit over common chords.", one: "A piece of When the Saints Go Marching In. Learn which chord it starts on, then it fits in many songs.",
    tune: ["top-i-got-rhythm", "I Got Rhythm", "The first two bars are a good place for a quote."], src: ["quote", "quoteBass"] },
};
Object.assign(DRILLS, MORE);
for (const d of Object.values(DRILLS)) d.bpm ??= 116;

/** What a drill is called. A trick has the name it has in the cookbook. */
export const nameOf = (id) => DRILLS[id].name ?? WORDS[id].name;

/** The ten to start with: picked from the ones that come up most in the songs and solos of the cookbook, the easy ones first. */
export const FIRST = ["sevenths", "arpeggio", "guide", "twofive", "halfstep", "enclosure", "chromatic", "dominants", "bluenote", "minortwofive"];

export const sourcesOf = (id) => DRILLS[id].src.map((key) => SRC[key]);

// --- Keys ---

const FLAT = ["C", "Db", "D", "Eb", "E", "F", "Gb", "G", "Ab", "A", "Bb", "B"];
const LETTER = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 };
const pcOf = (name) => (LETTER[name[0]] + (name[1] === "#" ? 1 : name[1] === "b" ? -1 : 0) + 12) % 12;
/** The twelve keys in fourths, as half steps from C. No key is more than a tritone away, so a line stays in its range. */
export const SHIFTS = [0, 5, -2, 3, -4, 1, -6, -1, 4, -3, 2, -5];

/** The keys for one drill. A chord shape has a lowest note on a guitar, so a key that goes under it moves an octave up. */
export function shiftsOf(id) {
  const { line, floor } = DRILLS[id];
  if (!floor) return SHIFTS;
  const low = Math.min(...parseLine(line).notes.map((n) => n.midi));
  return SHIFTS.map((n) => (low + n < floor ? n + 12 : n));
}

/** A line moved by n half steps. */
export function moveLine(line, n) {
  if (!n) return line;
  return line.replace(/[A-G][#b]?\d/g, (name) => {
    const midi = midiOf(name) + n;
    return FLAT[midi % 12] + (Math.floor(midi / 12) - 1);
  });
}
/** Chords moved by n half steps. */
export function moveChords(chords, n) {
  if (!n) return chords;
  return chords.replace(/[A-G][#b]?(?=[^\s|]*)/g, (root, at, all) => (at && /[^\s|/]/.test(all[at - 1]) ? root : FLAT[(pcOf(root) + n + 12) % 12]));
}

const bars = (text) => text.split(" | ");
const rests = (n) => Array(n).fill(REST).join(" | ");

/**
 * What the player plays for one drill, as { line, chords, bpm } for makeTune.
 *   listen  the exercise
 *   answer  the exercise, then the same bars for you
 *   keys    listen and answer in all twelve keys, a fourth up each time
 *   alone   only the band
 */
export function versionOf(id, kind) {
  const { line, chords, bpm, comping = false } = DRILLS[id];
  const n = bars(chords).length;
  if (kind === "listen") return { line, chords, bpm, comping };
  if (kind === "alone") return { line: rests(n), chords, bpm, comping };
  const round = (shift) => ({ line: `${moveLine(line, shift)} | ${rests(n)}`, chords: `${moveChords(chords, shift)} | ${moveChords(chords, shift)}` });
  const rounds = (kind === "keys" ? shiftsOf(id) : [0]).map(round);
  return { line: rounds.map((r) => r.line).join(" | "), chords: rounds.map((r) => r.chords).join(" | "), bpm, comping };
}

// --- The other pages ---

// The names the metronome has for the kinds of chord in an exercise.
const BAND_KIND = { "": "maj", "7b9": "7alt", "7#5": "7alt", "9sus": "sus4", "\u00f8": "m7b5", "\u00b0": "dim7" };
const bandChord = (symbol) => {
  const [, root, kind] = symbol.match(/^([A-G][#b]?)([^/]*)/);
  return root + (BAND_KIND[kind] ?? kind);
};
const bandBars = (chords) => bars(chords).map((bar) => bar.trim().split(/\s+/).map(bandChord));
const pack = (data) => btoa(JSON.stringify(data)).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");

/** The setup of the metronome for a drill: its chords in all twelve keys, with piano, a walking bass and drums. You are the piano in a comping drill. */
export function bandSetup(id) {
  const { chords, bpm, comping = false } = DRILLS[id];
  return { v: 1, p: { bpm }, r: { countIn: 1 }, h: { on: !comping, form: SHIFTS.flatMap((n) => bandBars(moveChords(chords, n))) }, b: { on: true }, g: { style: "jazz", kit: "bebop" } };
}
/** The address that opens the metronome with that setup. It is a share link, as share.js reads it. */
export const bandLink = (id) => `metronome.html#p=${pack(bandSetup(id))}`;

/** The exercise as a lick for the lick book: { name, over, beats, bpm, notes }. */
export function lickOf(id) {
  const { line, chords, bpm } = DRILLS[id];
  const round = (x) => Math.round(x * 1000) / 1000;
  return { name: nameOf(id), over: bandBars(chords), beats: 4, bpm, notes: parseLine(line).notes.map((n) => ({ beat: round(n.at / 2), dur: round(n.len / 2), midi: n.midi })) };
}
/** The address that adds the exercise to the lick book of the metronome, as lickFromLink in book.js reads it. Chords are not a lick: null. */
export const lickLink = (id) => (DRILLS[id].comping ? null : `metronome.html?lick=${pack(lickOf(id))}`);

export const tuneLink = (id) => `metronome.html?tune=${DRILLS[id].tune[0]}`;
/** The page of Solos for the tune, or null when it has no solo on it. */
export const solosLink = (id) => (DRILLS[id].solos === false ? null : `solos.html#${DRILLS[id].tune[0]}`);

// --- What you did ---

export const PER_TRICK = 3;
/** The share of all drills that are done, in percent, from { id: ["2027-01-01", false, true] }: the day it was ticked, or true for an old tick. */
export function progress(done, ids = Object.keys(DRILLS)) {
  const count = ids.reduce((sum, id) => sum + (done[id] ?? []).slice(0, PER_TRICK).filter(Boolean).length, 0);
  const all = ids.length * PER_TRICK;
  return { count, all, percent: Math.round((100 * count) / all) };
}
/** The first trick in the order that still has a drill to do, or null. */
export const nextUp = (done, order) => order.find((id) => (done[id] ?? []).slice(0, PER_TRICK).filter(Boolean).length < PER_TRICK) ?? null;
const isDay = (x) => typeof x === "string" && /^\d{4}-\d\d-\d\d$/.test(x);
/** What is kept on the device, read with care: only known drills, three each, with the day, true or false. */
export function cleanDone(raw) {
  const out = {};
  if (!raw || typeof raw !== "object") return out;
  for (const id of Object.keys(DRILLS)) if (Array.isArray(raw[id])) out[id] = Array.from({ length: PER_TRICK }, (_, i) => isDay(raw[id][i]) ? raw[id][i] : raw[id][i] === true);
  return out;
}
