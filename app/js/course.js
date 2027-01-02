// The course: what each track of a tune asks, and the practice that is made from what is due. Pure code.
//
// A track is a list of steps. The names and chords in a step are written for the player's instrument; notes to sound
// (midi) are as they sound. Chance comes in as `r`, so a track asks other things each time and tests can repeat one.
import { chordOf, toneOf, written, writtenKey, usesFlats, readLine, barsIn, nameOf, pretty, mod, stack, instrumentOf, DEGREE_WORDS, KIND_WORDS } from "./theory.js?v=20270102d";
import { flattenForm } from "../../assets/js/metronome/position.js?v=20270102d";
import { parseChord, transposeChord } from "../../assets/js/metronome/chords.js?v=20270102d";

const pick = (r, list) => list[Math.floor(r() * list.length)];
export function shuffled(r, list) {
  const a = [...list];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(r() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}
const unique = (list) => [...new Set(list)];

/** The side and the week of each track. Side A is knowing the tune, side B is playing it. */
export const TRACKS = [
  { id: "meet", name: "Meet the tune", week: 0 },
  { id: "melody", name: "The melody", week: 0 },
  { id: "roots", name: "Be the bass player", week: 0 },
  { id: "thirds", name: "The 3rds", week: 1 },
  { id: "sevenths", name: "The 7ths", week: 1 },
  { id: "time", name: "Comping rhythm", week: 1 },
  { id: "line", name: "Your first line", week: 2 },
  { id: "voices", name: "One voice through it all", week: 2 },
  { id: "aim", name: "Solo with an aim", week: 2 },
  { id: "trade", name: "Trade with the band", week: 3 },
  { id: "blind", name: "Without the names", week: 3 },
  { id: "gig", name: "The gig", week: 3 },
];
export const WEEKS = ["Know the song", "Hear the changes", "Make it yours", "Play the gig"];
/** The track list of one tune, with the names of its own lines. A tune that the player added has no melody here. */
export const tracksOf = (tune, instrument = "piano") => TRACKS.map((t) => ({ ...t, key: `${tune.id}/${t.id}`, name: t.id === "melody" && !tune.head ? "Chord by chord" : t.id === "line" && tune.licks?.length ? said(tune.licks[0].name, { ins: instrumentOf(instrument), flats: usesFlats(writtenKey(tune.key, instrumentOf(instrument).up)) }) : t.id === "time" && tune.rhythm ? tune.rhythm.name : t.name }));

const IDEAS = [
  { title: "Roots are the map", text: "Know the root of every chord and you always know where you are, even when the band plays something wild." },
  { title: "The 3rd says what a chord is", text: "Hit the 3rd and everyone hears the chord, even without a band. Then the 7th: it wants to move." },
  { title: "Land on time", text: "A line sounds right when it lands on a note of the new chord. What happens before matters less." },
  { title: "Leave room", text: "Play a short idea, then wait as long as it was. Your next idea sounds like an answer." },
];
const RHYTHM = { name: "The Charleston", hits: [0, 1.5], why: "One long, one short. Most piano players in a jazz band start here." };

/** A chord with the signs that the player typed. An altered 7 chord, or one with ♯5, has a raised 5th. */
function typedAs(one, kind) {
  const up = /^7/.test(kind) && /alt|♯5|#5/.test(kind);
  const tones = one.tones.map((t) => (up && t.degree === "5" && mod(t.pc - one.root) === 7 ? { ...t, degree: "♯5", pc: mod(t.pc + 1), semis: 8, name: /♭/.test(t.name) ? t.name[0] : /♯/.test(t.name) ? pretty(nameOf(t.pc + 1, false)) : `${t.name}♯` } : t));
  return { ...one, kind, label: one.name + kind, tones };
}
/** Everything a step needs to know about a tune and the one who plays it. */
function viewOf(tune, { instrument = "guitar", pace = 0.75, names = true, level = "some", seen = [] } = {}) {
  const ins = instrumentOf(instrument);
  const flats = usesFlats(writtenKey(tune.key, ins.up));
  const form = written(tune.form, ins.up);
  const chord = (c) => {
    // A tune that the player typed keeps the signs they typed: the app shows "7♭9" and teaches the 3rd and the 7th of it.
    const own = tune.kinds?.[ins.up ? transposeChord(c, -ins.up) : c];
    const one = chordOf(c, flats);
    return own === undefined ? one : typedAs(one, own);
  };
  /** The chord at a place of the form, in the signs that the player typed there. */
  const at = ({ chord: c, bar, k = 0 }) => {
    const typed = tune.typed?.[bar]?.[k];
    const one = chordOf(c, flats);
    return typed === undefined ? one : typedAs(one, typed);
  };
  return { tune, ins, flats, form, pace, names, level, seen, at, chord, bpm: (share = 1) => Math.round(Math.max(44, Math.min(260, tune.bpm * pace * share))) };
}
/** Chords of some bars, each with where it starts. Written for the player; `sounds` is what the band plays. */
function slotsOf(v, from, to) {
  const sounding = flattenForm(v.tune.form.slice(from, to), 4);
  return flattenForm(v.form.slice(from, to), 4).map((s, i) => ({ ...s, sounds: sounding[i].chord, full: from + s.bar }));
}
const WHICH = { root: "root", third: "3rd", seventh: "7th" };
const classOf = (q) => ({ 9: "7", 13: "7", "7alt": "7", "7#11": "7", m9: "m7", maj: "6", m: "m6" })[q] ?? q;

// ---- questions ----
/** The notes that a chord name adds above the 7th, "C7♭9" adds D♭. Names follow the letters. */
export function above(c) {
  const letters = "CDEFGAB";
  const whole = [0, 2, 4, 5, 7, 9, 11];
  return [...String(c.kind).replace(/6\/9/, "9").matchAll(/([♭♯b#]?)(9|11|13)/g)].map(([, sign, n]) => {
    const k = { 9: 1, 11: 3, 13: 5 }[n];
    const letter = letters[(letters.indexOf(c.name[0]) + k) % 7];
    const want = c.root + [2, 5, 9][[1, 3, 5].indexOf(k)] + (/[♭b]/.test(sign) ? -1 : sign ? 1 : 0);
    const off = mod(want - whole[letters.indexOf(letter)] + 6) - 6;
    return Math.abs(off) < 2 ? `${letter}${["♭", "", "♯"][off + 1]}` : pretty(nameOf(want, off < 0));
  });
}
function askTone(v, r, text, which) {
  const c = v.chord(text);
  const t = toneOf(text, which, v.flats);
  const i = { third: 3, seventh: 7 }[which];
  // A new player gets the way to the answer too, not the answer alone.
  const count = i && v.level === "new" && t.degree !== "6" && t.degree !== 6 ? ` Count the letters from ${c.name}: ${Array.from({ length: i }, (_, k) => `${"CDEFGAB"[("CDEFGAB".indexOf(c.name[0]) + k) % 7]} ${k + 1}`).join(", ")}.` : "";
  const near = [1, -1, 2, -2, 5].map((d) => pretty(nameOf(t.pc + d, v.flats)));
  const others = unique([...shuffled(r, c.tones.filter((x) => x !== t).map((x) => x.name)).slice(0, 2), ...shuffled(r, near)]).filter((n) => n !== t.name && n !== pretty(nameOf(t.pc, !v.flats))).slice(0, 3);
  return { t: "quiz", skill: `${which}:${classOf(c.quality)}`, q: `What is the ${DEGREE_WORDS[t.degree]} of ${c.label}?`, options: shuffled(r, [t.name, ...others]), answer: t.name, why: `${c.label} is ${[...c.tones.map((x) => x.name), ...above(c)].join(", ")}.${count}`, sound: { notes: stack(transposeChord(text, -v.ins.up)) } };
}
/** The kinds of chords that a player tells apart by ear: two for a start, then more. The tune does not give the answer away. */
const EARS = { new: ["7", "m7"], some: ["7", "m7", "maj7"], plays: ["7", "m7", "maj7", "m7b5", "dim7"] };
function askKind(v, r, text) {
  const pool = v.level === "new" && v.seen.some((s) => s.startsWith("seventh")) ? EARS.some : EARS[v.level] ?? EARS.some;
  const q = pick(r, pool);
  const was = parseChord(text);
  text = `${nameOf(was.root)}${q}`;
  const wrong = shuffled(r, pool.filter((k) => k !== q)).slice(0, 3);
  const notes = stack(transposeChord(text, -v.ins.up), 52);
  return { t: "quiz", ear: true, skill: "ear:kind", q: "A chord on its own, not from this tune. Which kind is it?", options: shuffled(r, [q, ...wrong].map((k) => KIND_WORDS[k])).slice(0, 4), answer: KIND_WORDS[q], why: `${{ 7: "It has an edge. ", m7: "Dark and soft. ", maj7: "Bright and at rest. " }[q] ?? ""}That was ${v.chord(text).label}, ${/^[aeiou]/.test(KIND_WORDS[q]) ? "an" : "a"} ${KIND_WORDS[q]} chord.`, sound: { chord: notes } };
}
function askDegree(v, r, text) {
  const c = v.chord(text);
  const notes = stack(transposeChord(text, -v.ins.up), 52);
  const i = Math.floor(r() * c.tones.length);
  return { t: "quiz", ear: true, skill: "ear:tone", q: "A chord, then one of its notes. Which one?", options: c.tones.map((t) => DEGREE_WORDS[t.degree]), answer: DEGREE_WORDS[c.tones[i].degree], why: `${c.label}, and then ${c.tones[i].name}, its ${DEGREE_WORDS[c.tones[i].degree]}.`, the: true, sound: { chord: notes, then: notes[i] + 12 } };
}
function askNext(v, r) {
  const slots = slotsOf(v, 0, v.form.length);
  const n = slots.length;
  // A tune goes round, so the last chord leads to the first.
  const all = slots.map((a, i) => ({ z: slots[(i + n - 1) % n], a, b: slots[(i + 1) % n], i }));
  const same = (x, y) => x.z.chord === y.z.chord && x.a.chord === y.a.chord;
  const changes = all.filter((x) => x.i > 0 && x.i < n - 1 && x.a.chord !== x.b.chord);
  // Only a question with one answer: wherever these two chords come, the same chord follows. Else the bar is named.
  const sure = changes.filter((x) => all.every((y) => !same(x, y) || y.b.chord === x.b.chord));
  const bySound = sure.length && r() < 0.5;
  const { z, a, b } = pick(r, bySound ? sure : changes);
  const name = (s) => v.at(s).label;
  const others = unique(slots.map(name)).filter((x) => x !== name(b) && x !== name(a));
  while (others.length < 2) others.push(...["C7", "Am7", "D7", "Fmaj7"].filter((x) => x !== name(b) && x !== name(a) && !others.includes(x)).slice(0, 2 - others.length));
  const where = b.bar === a.bar ? `Bar ${a.bar + 1} starts on ${name(a)}. Which chord is its second?` : `Bar ${a.bar + 1} ${a.start ? "ends" : "is"} on ${name(a)}. What is in bar ${b.bar + 1}?`.replace("is on", "is");
  return { t: "quiz", skill: `form:${v.tune.id}`, q: bySound ? `${name(z)}, then ${name(a)}. What comes next?` : where, options: shuffled(r, [name(b), ...shuffled(r, others).slice(0, 3)]), answer: name(b), why: `${name(b)} is in bar ${b.bar + 1}.`, sound: { chords: [a.sounds, b.sounds] } };
}

// ---- steps ----
/** Words with notes in braces, "{A♭} slides into {A}", with the names as this player reads them. `by` moves them first. */
export function said(text, { ins, flats }, by = 0) {
  return text.replace(/\{([^}]+)\}/g, (_, n) => {
    const plain = n.replace("♭5", "b5").replace(/♭/g, "b").replace(/♯/g, "#");
    if (/^[A-G][b#]?$/.test(plain)) {
      if (!(ins.up + by)) return pretty(plain);
      return pretty(nameOf(readLine(`${plain}4`)[0].midi + ins.up + by, plain[1] ? plain[1] === "b" : flats));
    }
    return chordOf(transposeChord(plain, ins.up + by), flats).label;
  });
}
/** One line on what a tune is, in the player's key. */
export const aboutOf = (tune, instrument) => (tune.about ? `${said(tune.about, viewOf(tune, { instrument }))}${instrumentOf(instrument).up ? `, concert ${pretty(tune.key.replace("m", ""))}${/m$/.test(tune.key) ? " minor" : ""}` : ""}` : `${tune.form.length} bars, your own chart`);
/** The notes of a chord to tap, when the words are about that chord and the player has met its notes. */
const shows = (v, idea) => idea.chord && idea.text.includes(`{${chordOf(idea.chord).label}}`) && (v.level !== "new" || /3rd/.test(idea.text) || v.seen.some((s) => s.startsWith("third")));
const card = (v, idea, extra = {}) => ({ t: "card", title: said(idea.title, v), text: said(idea.text, v), ...(shows(v, idea) ? { chord: transposeChord(idea.chord, v.ins.up), sounds: idea.chord } : { chord: "", sounds: "" }), flats: v.flats, ...extra });
/** The words of music, each explained once, before the first question that needs it. For a player who is new to them. */
function word(v, id) {
  if (v.level !== "new") return null;
  const first = v.chord(v.form[0][0]);
  const by = v.ins.pad === "keys" ? (v.ins.id === "piano" ? "keys" : "half steps") : "frets";
  const one = v.ins.pad === "keys" ? (v.ins.id === "piano" ? "key" : "half step") : "fret";
  const scale = (n) => {
    const from = "CDEFGAB".indexOf(first.name[0]);
    return Array.from({ length: n }, (_, i) => "CDEFGAB"[(from + i) % 7]);
  };
  const t = first.tones;
  const step = { t: "card", chord: "", flats: v.flats, sounds: "" };
  return {
    bar: { ...step, title: "A bar is four beats", text: `Count 1, 2, 3, 4: that is one bar. Each box of the chart is one bar, and the name in the box is the chord that the band plays there. ${v.tune.name} has ${v.form.length} bars. Then it starts again from the top.` },
    root: { ...step, title: "The root gives a chord its name", text: `${first.label} is built on the note ${t[0].name}, so ${t[0].name} is its root. Play the root and you fit, always. ${v.ins.pad === "keys" ? "Here it is on the keys" : `Here is every ${t[0].name} in the first frets`}. High or low does not matter. The sign ♭ means one ${one} lower, and ♯ means one ${one} higher.`, places: [t[0].pc], say: t[0].name },
    third: { ...step, title: "Count to three: the 3rd", text: `Count the letters up from the root: ${scale(3).map((l, i) => `${l} is ${i + 1}`).join(", ")}. The letter gets you close, and the ${by} make it exact: ${t[1].semis} ${by} above ${t[0].name} is ${t[1].name}. That is the 3rd of ${first.label}. The pale marks are the root, the strong ones the 3rd.`, places: [t[1].pc], roots: [t[0].pc], say: t[1].name },
    minor: { ...step, title: "Major and minor", text: `One note makes the difference. With the 3rd 4 ${by} above the root a chord is major, and it sounds open. With 3 ${by} it is minor, and it sounds dark. A small m in the name, as in Cm7, means minor. Tap both.`, pair: [["maj", "major"], ["m", "minor"]].map(([q, name]) => ({ name, notes: stack(`${nameOf(mod(chordOf(v.form[0][0]).root - v.ins.up))}${q}`, 52) })) },
    seventh: { ...step, title: t.at(-1).degree === "7" ? "The 7th sits just under the root" : "The 6th, the fourth note of the chord", text: t.at(-1).degree === "7" ? `Count seven letters up from ${first.name}, or go the short way: ${12 - t[3].semis} ${by} down from the root. The 7th of ${first.label} is ${t[3].name}. That is how it is in 7 and m7 chords. In a maj7 chord the 7th is one higher, just under the root.` : `Count six letters up from ${first.name}. The 6th of ${first.label} is ${t.at(-1).name}. Other chords have a 7th there, ${v.ins.pad === "keys" ? "a little higher" : "one or two frets higher"}.`, places: [t.at(-1).pc], roots: [t[0].pc], say: t.at(-1).name },
    kinds: { ...step, title: "Two sounds to know", text: `Tap both and listen. A 7 chord, like F7, has an edge. In most tunes it pushes on to the next chord, and in a blues it can also be home. Its full name is dominant 7. A minor 7 chord, like Fm7, is darker and softer. The next question plays one of them.`, pair: [["7", "dominant 7"], ["m7", "minor 7"]].map(([q, name]) => ({ name, notes: stack(`${nameOf(mod(chordOf(v.form[0][0]).root - v.ins.up))}${q}`, 52) })) },
  }[id];
}
/** The notes for a first solo: five that can be played over the whole tune. In a blues they are the minor ones, which rub and belong. Null for a tune that changes its key. */
export function safeNotes(tune) {
  const c = parseChord(tune.key) ?? { root: 0, quality: "maj" };
  const minor = /^m(?!aj)/.test(c.quality);
  const kinds = tune.form.flat().map((x) => parseChord(x)).filter(Boolean);
  const blues = tune.form.length === 12 && !minor && kinds[0]?.quality === "7";
  // A major chord a whole step under the home chord means that the tune moves to another key.
  if (kinds.some((k) => /^maj7$/.test(k.quality) && mod(k.root - c.root) === 10)) return null;
  const steps = blues || minor ? [0, 3, 5, 7, 10] : [0, 2, 4, 7, 9];
  return { home: c.root, pcs: steps.map((s) => mod(c.root + s)), steps };
}
function safe(v) {
  const s = v.level === "plays" ? null : safeNotes(v.tune);
  if (!s) return [];
  const home = chordOf(`${nameOf(s.home + v.ins.up, v.flats)}7`, v.flats);
  const minor = chordOf(`${nameOf(s.home + v.ins.up, v.flats)}m7`, v.flats);
  const first = toneOf(v.form[0][0], "third", v.flats);
  const name = (k) => [...(s.steps.includes(4) ? home.tones : minor.tones)].find((t) => t.semis === k)?.name ?? pretty(nameOf(s.home + k + v.ins.up, v.flats));
  const blues = s.steps.includes(3) && !/m$/.test(v.tune.key);
  const tune = { t: "card", title: "Five notes to start with", text: `${s.steps.map(name).join(", ")}. You can play them over the whole tune. ${blues ? "They are the sound of the blues, and a little rub against the chord belongs to it." : "On some chords one of them rubs a little. Your ear tells you, and the next note is never far."} An idea is two or three of these notes. Play it, wait, and play it again.`, chord: "", flats: v.flats, sounds: "", places: [], roots: s.pcs.map((p) => mod(p + v.ins.up)) };
  const one = v.at({ chord: v.form[0][0], bar: 0 }).label;
  v.safe = tune.roots;
  return [tune, { ...tune, title: "And one note to aim for", text: `When a new chord comes, its 3rd sounds best. While the band plays, that note is the strong one and it moves with the chords. On ${one} it is ${first.name}.`, places: [first.pc] }];
}
/** The first idea of a beginner, to copy before they make their own: the home note, the next one, and back. Then a rest. */
function idea(v) {
  const s = safeNotes(v.tune);
  if (v.level !== "new" || !s) return null;
  const [a, b] = s.steps.map((k) => `${nameOf(s.home + k)}${s.home + k > 11 ? 5 : 4}`);
  return { ...lineStep(v, `${a} - ${b} - ${a} - _ _ | _ _ _ _ _ _ _ _`, 0, { title: "An idea to copy: two notes, then a rest", skill: "solo", share: 0.85 }), hint: true, lead: true };
}
/** Finds a tone of some chords, one after the other, in the player's own time. */
function find(v, r, which, chords, n = 4) {
  const list = [];
  for (const c of shuffled(r, unique(chords))) if (!list.some((x) => x === c)) list.push(c);
  return { t: "find", skill: `play:${which}`, which, guided: v.level !== "new" ? 0 : v.seen.includes(`play:${which}`) ? 2 : n, prompts: list.slice(0, n).map((c) => ({ chord: c, label: v.chord(c).label, tone: toneOf(c, which, v.flats), sounds: transposeChord(c, -v.ins.up) })) };
}
/** One note for each chord, with the band. */
function along(v, which, [from, to], { share = 1, names = v.names, title = "" } = {}) {
  const slots = slotsOf(v, from, to);
  return {
    t: "along", skill: `play:${which}`, which, title: title || `Play the ${WHICH[which]} of each chord`, bars: to - from, from, form: v.tune.form.slice(from, to), bpm: v.bpm(share), band: v.tune.band, tune: v.tune.id, names,
    mute: which === "root" ? "bass" : "",
    slots: slots.map((s) => ({ bar: s.bar, start: s.bar * 4 + s.start, span: s.span, chord: v.at({ ...s, bar: s.full }).label, root: v.chord(s.chord).name, kind: v.at({ ...s, bar: s.full }).kind, want: toneOf(s.chord, which, v.flats).name, pcs: [toneOf(s.chord, which, v.flats).pc] })),
  };
}
/** The name of a note as its chord spells it, so that the 3rd of a minor chord is a flat also in a key with sharps. */
function inChord(slots, n, pc, v) {
  const s = slots.findLast((x) => x.at <= n.beat + 0.01) ?? slots[0];
  return v.chord(s.chord).tones.find((t) => t.pc === pc)?.name ?? pretty(nameOf(pc, v.flats));
}
const lineStep = (v, line, from, { title, why: words = "", skill, share = 0.9 }) => {
  const why = said(words, v);
  const count = barsIn(line);
  const form = Array.from({ length: count }, (_, i) => v.tune.form[(from + i) % v.tune.form.length]);
  const slots = flattenForm(written(form, v.ins.up), 4).map((x) => ({ ...x, at: x.bar * 4 + x.start }));
  return { t: "echo", skill, title: said(title, v), why, form, chords: written(form, v.ins.up).map((b) => b.map((c) => v.chord(c).label)), bars: count, bpm: v.bpm(share), band: v.tune.band, notes: readLine(line).map((n) => ({ ...n, midi: n.midi + v.ins.at, pc: mod(n.midi + v.ins.up), staff: n.midi + v.ins.at + v.ins.staff, name: inChord(slots, n, mod(n.midi + v.ins.up), v) })), clef: v.ins.clef ?? "treble" };
};
/** The melody in pieces of two bars. A piece with fewer than two notes joins the next one. */
export function pieces(head) {
  const bars = head.split("|").map((b) => b.trim());
  const out = [];
  for (let i = 0; i < bars.length; ) {
    let n = 2;
    while (i + n < bars.length && readLine(bars.slice(i, i + n).join("|")).length < 3) n++;
    out.push({ from: i, line: bars.slice(i, i + n).join(" | ") });
    i += n;
  }
  return out;
}
/** The melody for a player who never played by ear: three notes, then the bar, then the phrase, then the next ones. */
function firstPhrases(v, r) {
  const all = pieces(v.tune.head).filter((p, i, a) => a.findIndex((x) => x.line === p.line) === i);
  const step = (line, from, title, lead = false) => ({ ...lineStep(v, line, from, { title, skill: `line:${v.tune.id}`, share: 0.85 }), hint: true, lead });
  // The first three notes: everything after them is a rest.
  let left = 3;
  const words = all[0].line.split("|").map((b) => b.trim().split(/\s+/).map((w) => (/^[A-G]/.test(w) ? (left-- > 0 ? w : "_") : left < 0 ? "_" : w)).join(" "));
  const bars = words.findLastIndex((b) => /[A-G]/.test(b)) + 1;
  return [step(words.slice(0, bars).join(" | "), all[0].from, "Three notes: play them back", true), step(all[0].line, all[0].from, "Now the whole phrase", true), askNext(v, r), ...all.slice(1, 3).map((p, i) => step(p.line, p.from, i ? "And one more, by ear" : "The next phrase", !i))];
}
const rhythm = (v, one, { share = 0.95 } = {}) => ({ t: "rhythm", skill: "time:comp", title: one.name, why: one.why, hits: one.hits, bars: 4, form: [0, 1, 2, 3].map((i) => v.tune.form[i % v.tune.form.length]), bpm: v.bpm(share), band: v.tune.band });
const order = (v, r, at) => {
  // Four bars that are all the same are no puzzle: take the next four that have at least two kinds.
  const four = (from) => v.form.slice(from, from + 4).map((b, i) => b.map((c, k) => v.at({ chord: c, bar: from + i, k }).label).join("  "));
  const starts = Array.from({ length: Math.floor(v.form.length / 4) }, (_, i) => (at + i * 4) % (Math.floor(v.form.length / 4) * 4));
  const from = starts.find((f) => new Set(four(f)).size > 1) ?? at;
  const labels = four(from);
  if (new Set(labels).size < 2) return askNext(v, r);
  return { t: "order", skill: `form:${v.tune.id}`, q: `Put bars ${from + 1} to ${from + 4} in order`, answer: labels, from, tiles: shuffled(r, labels), form: v.tune.form.slice(from, from + 4), bpm: v.bpm(1.1), band: v.tune.band };
};
const solo = (v, [from, to], { title, goal = "", text, choruses = 1, trade = 0, take = false, share = 1, safe: lit = null }) => {
  const one = slotsOf(v, from, to);
  const long = (to - from) * 4;
  // While trading, the app plays the band's bars: the melody of those bars, or a line that belongs there.
  const calls = [];
  for (let at = 0; trade && at < (to - from) * choruses; at += 2 * trade) {
    const bar = from + (at % (to - from));
    const text = v.tune.head ? v.tune.head.split("|").slice(bar, bar + trade).join("|") : turn(v.tune)[calls.length % turn(v.tune).length]?.line;
    if (text) calls.push({ at: at * 4, notes: readLine(text).filter((n) => n.beat < trade * 4).map((n) => ({ ...n, midi: n.midi + v.ins.at })) });
  }
  return {
    calls,
    t: "solo", skill: "solo", title, text, goal, lit, trade, take, tune: v.tune.id, name: v.tune.name, form: v.tune.form.slice(from, to), bars: to - from, choruses, bpm: v.bpm(share), band: v.tune.band,
    slots: Array.from({ length: choruses }, (_, k) => one.map((s) => ({ bar: s.bar, start: k * long + s.bar * 4 + s.start, span: s.span, chord: v.at({ ...s, bar: s.full }).label, root: v.chord(s.chord).name, kind: v.at({ ...s, bar: s.full }).kind, want: toneOf(s.chord, "third", v.flats).name, tones: v.chord(s.chord).tones.map((t) => t.pc), names: v.chord(s.chord).tones.map((t) => t.name) }))).flat(),
  };
};
const listen = (v) => ({ t: "listen", title: v.tune.name, written: v.ins.up ? v.ins.name.toLowerCase().replace(/^(\w+) or (\w+) sax$/, "$1 and $2 sax") : "", form: v.tune.form, shown: v.form.map((b, bar) => b.map((c, k) => ({ label: v.at({ chord: c, bar, k }).label, root: v.chord(c).name, kind: v.at({ chord: c, bar, k }).kind }))), head: v.tune.head ? readLine(v.tune.head).map((n) => ({ ...n, midi: n.midi + 0 })) : null, parts: v.tune.parts ?? [], bpm: v.bpm(1), band: v.tune.band });

/** A part of the form for practice: whole lines of four, not more than `most` bars. */
function span(tune, at, most = 8) {
  // A tune that stays on one chord for long names the places where something happens.
  if (tune.spans && most === 8) return tune.spans[at % tune.spans.length];
  const n = tune.form.length;
  if (n <= 12) return [0, n];
  const from = (at * most) % n;
  return [from, Math.min(n, from + most)];
}
const turn = (tune) => (tune.licks?.length ? tune.licks : findLicks(tune));

/** The steps of one track. */
export function trackSteps(tune, id, player, r) {
  const v = viewOf(tune, player);
  const ideas = tune.ideas ?? IDEAS;
  const all = v.form.flat();
  const whole = [0, v.form.length];
  const licks = turn(tune);
  const pro = v.level === "plays";
  const fresh = v.level === "new";
  const mixed = shuffled(r, unique(all));
  const some = (n, make) => Array.from({ length: n }, (_, i) => make(mixed[i % mixed.length]));
  const lick = (i, title = "") => (licks[i] ? lineStep(v, licks[i].line, licks[i].from, { title: title || licks[i].name, why: licks[i].why, skill: `line:${tune.id}` }) : null);
  const list = {
    meet: () => [listen(v), word(v, "bar"), card(v, ideas[0]), word(v, "root"), ...(fresh ? some(1, (c) => askTone(v, r, c, "root")) : []), order(v, r, 0), fresh ? askNext(v, r) : null, find(v, r, pro ? "seventh" : fresh ? "root" : "third", all, 3), word(v, "kinds"), askKind(v, r, pick(r, all)), ...(v.form.length > 8 ? [order(v, r, 8)] : []), askNext(v, r)].filter(Boolean),
    melody: () => (tune.head && v.level === "new" ? firstPhrases(v, r) : tune.head ? pieces(tune.head).slice(0, 6).filter((p, i, a) => a.findIndex((x) => x.line === p.line) === i).slice(0, 5).flatMap((p, i, a) => [lineStep(v, p.line, p.from, { title: `Phrase ${i + 1} of ${a.length}: play it back`, skill: `line:${tune.id}`, share: 0.85 }), ...(i === 1 ? [askKind(v, r, pick(r, all))] : [])]) : [card(v, IDEAS[2]), word(v, "root"), find(v, r, "root", all, 4), word(v, "third"), find(v, r, "third", all, 4), word(v, "seventh"), find(v, r, "seventh", all, 4), ...some(2, (c) => askDegree(v, r, c))].filter(Boolean)),
    roots: () => [...(fresh ? [askNext(v, r), ...some(1, (c) => askTone(v, r, c, "root")), find(v, r, "root", all, 4)] : []), along(v, "root", span(tune, 0), { share: fresh ? 0.85 : 1, names: v.names && fresh }), askNext(v, r), askKind(v, r, pick(r, all)), along(v, "root", whole.at(1) > 16 ? span(tune, 1, 16) : whole, { title: "The roots again", names: v.names && fresh })],
    thirds: () => [word(v, "third"), word(v, "minor"), card(v, ideas[1]), ...some(pro ? 2 : 3, (c) => askTone(v, r, c, "third")), find(v, r, "third", all, 4), askKind(v, r, pick(r, all)), along(v, "third", span(tune, 0), { share: 0.85 }), v.level === "new" ? askKind(v, r, pick(r, all)) : askDegree(v, r, pick(r, all)), along(v, "third", span(tune, 1), { names: v.names && !pro })].filter(Boolean),
    sevenths: () => [word(v, "seventh"), ...some(pro ? 2 : 3, (c) => askTone(v, r, c, "seventh")), find(v, r, "seventh", all, 4), askDegree(v, r, pick(r, all)), along(v, "seventh", span(tune, 0), { share: 0.85 }), askKind(v, r, pick(r, all)), along(v, "seventh", span(tune, 1), { names: v.names && !pro })].filter(Boolean),
    time: () => [rhythm(v, tune.rhythm ?? RHYTHM, { share: 0.9 }), askKind(v, r, pick(r, all)), rhythm(v, { name: "On 2 and 4", hits: [1, 3], why: "The hi-hat closes on 2 and 4. Hit with it." }), askNext(v, r), rhythm(v, tune.rhythm ?? RHYTHM, { share: 1.05 })],
    line: () => [card(v, ideas[2]), lick(0), askTone(v, r, pick(r, all), "third"), lick(1), askDegree(v, r, pick(r, all)), lick(0, `${licks[0]?.name ?? ""}, once more`)].filter(Boolean),
    voices: () => [...(pro ? [askDegree(v, r, pick(r, all)), askNext(v, r)] : [askTone(v, r, pick(r, all), "third"), askTone(v, r, pick(r, all), "seventh")]), { ...guide(v, span(tune, 0), 0.9) }, askKind(v, r, pick(r, all)), v.ins.id === "piano" ? shell(v, span(tune, 1), 0.9) : { ...guide(v, span(tune, 1), 1), names: false }],
    aim: () => [v.seen.some((x) => x.startsWith("third")) ? null : word(v, "third"), ...safe(v), card(v, ideas[3]), (pro ? askDegree(v, r, pick(r, all)) : askTone(v, r, pick(r, all), "third")), idea(v), solo(v, span(tune, 0), { title: "Solo, and land on the 3rds", goal: "thirds", text: fresh ? "Play the idea you just copied, or one of your own. Then wait. When the strong light moves, go to it." : "Play two or three notes, then wait. When a new chord comes, be on its 3rd.", safe: v.safe }), fresh && licks[2] ? { ...lick(2), hint: true, lead: true } : lick(2), solo(v, span(tune, 1), { title: "Solo, and leave room", goal: "space", text: "Play a short idea, then rest as long as it was.", safe: v.safe })].filter(Boolean),
    trade: () => [lick(1), lick(2), solo(v, span(tune, 0), { title: "Trade fours", text: "Four bars for you, four bars for the band. Answer what you hear.", trade: 4, choruses: 2 }), askDegree(v, r, pick(r, all)), rhythm(v, tune.rhythm ?? RHYTHM)].filter(Boolean),
    blind: () => [askNext(v, r), askNext(v, r), along(v, "root", span(tune, 0), { names: false }), along(v, "third", span(tune, 1), { names: false }), ...some(2, (c) => askTone(v, r, c, "seventh")), along(v, "third", span(tune, 2), { names: false, share: 1.05 })],
    gig: () => [solo(v, whole, { title: `The gig: ${tune.name}`, text: whole[1] > 16 ? "One time through the whole tune. Start with the melody if you like, then play your solo." : "Three times through the tune. The melody, your solo, and the melody again, or all solo.", choruses: whole[1] > 16 ? 1 : 3, take: true })],
  }[id];
  // The same question twice in one track is no question.
  const asked = new Set();
  return (list ? list() : []).filter((s) => s.t !== "quiz" || s.ear || (!asked.has(s.q) && asked.add(s.q)));
}
/** A voice that moves as little as it can: on each chord its 3rd or its 7th, whichever is nearer. */
function guide(v, range, share) {
  const step = along(v, "third", range, { share, title: "One voice: 3rd or 7th, whichever is near" });
  let at = null;
  slotsOf(v, ...range).forEach((s, i) => {
    const pair = [toneOf(s.chord, "third", v.flats), toneOf(s.chord, "seventh", v.flats)];
    const far = (t) => (at === null ? 0 : Math.min(mod(t.pc - at), mod(at - t.pc)));
    const t = far(pair[1]) < far(pair[0]) ? pair[1] : pair[0];
    at = t.pc;
    Object.assign(step.slots[i], { want: t.name, pcs: pair.map((x) => x.pc) });
  });
  return { ...step, skill: "play:voice", which: "voice" };
}

/** What the left hand of a pianist plays: the 3rd and the 7th together. */
function shell(v, range, share) {
  const step = along(v, "third", range, { share, title: "Two notes at once: the 3rd and the 7th" });
  slotsOf(v, ...range).forEach((s, i) => {
    const pair = [toneOf(s.chord, "third", v.flats), toneOf(s.chord, "seventh", v.flats)];
    Object.assign(step.slots[i], { want: pair.map((x) => x.name).join(" "), pcs: pair.map((x) => x.pc) });
  });
  return { ...step, skill: "play:voice", which: "voice", both: true, mute: "chords" };
}

/** Lines for a tune that the player added: a two-five wherever the tune has one, else a walk up each chord. In C, moved to the place. */
const STOCK = [
  { kinds: ["m7", "7", "maj"], root: 2, name: "Two, five, one", line: "D4 F4 A4 C5 B4 A4 G4 F4 | E4 - G4 - _ _ _ _", split: true, why: "The 7th of the first chord falls a half step into the 3rd of the next." },
  { kinds: ["m7", "7"], root: 2, name: "Two to five", line: "D4 E4 F4 A4 C5 A4 F4 A4 | B4 A4 G4 F4 D4 - _ _", why: "Up the minor chord, and down the 5 chord from its 3rd." },
  { kinds: ["m7b5", "7"], root: 2, name: "Minor two-five", line: "D4 F4 Ab4 C5 Ab4 F4 D4 F4 | B4 Ab4 G4 F4 D4 - _ _", why: "{A♭} runs through both chords, and it makes the sound dark." },
];
const family = (q) => (q === "m7b5" ? "m7b5" : /^(7|9|13)/.test(q) ? "7" : /^m(7|9)/.test(q) ? "m7" : /^(maj|6)/.test(q) ? "maj" : q);
const moved = (line, by) => line.replace(/([A-G][#b]?)(\d)/g, (_, n, o) => {
  const midi = readLine(n + o)[0].midi + by;
  return `${nameOf(midi)}${Math.floor(midi / 12) - 1}`;
});
export function findLicks(tune) {
  const out = [];
  const bars = tune.form;
  bars.forEach((bar, i) => {
    const next = bars[(i + 1) % bars.length];
    if (bar.length !== 1 || out.length > 5) return;
    const a = parseChord(bar[0]);
    const b = parseChord(next[0]);
    if (!a || !b) return;
    for (const s of STOCK) {
      if (s.split || family(a.quality) !== s.kinds[0] || family(b.quality) !== s.kinds[1] || mod(b.root - a.root) !== 5) continue;
      const by = mod(a.root - s.root + 5) - 5;
      if (!out.some((x) => x.name === s.name && x.by === by)) out.push({ name: s.name, from: i, by, line: moved(s.line, by), why: s.why.replace(/\{([^}]+)\}/g, (_, n) => `{${pretty(nameOf(readLine(`${n.replace("♭", "b")}4`)[0].midi + by))}}`) });
    }
  });
  for (let i = 0; i < bars.length && out.length < 3; i++) {
    const c = chordOf(bars[i][0]);
    if (bars[i].length !== 1 || out.some((x) => x.from === i) || c.tones.length < 4) continue;
    const base = 55 + mod(c.root - 55);
    const n = (k) => `${nameOf(base + c.tones[k].semis)}${Math.floor((base + c.tones[k].semis) / 12) - 1}`;
    out.push({ name: `Up ${c.label}`, from: i, line: `${n(0)} ${n(1)} ${n(2)} ${n(3)} ${n(2)} - _ _ | _ _ _ _ _ _ _ _`, why: "The four notes of the chord, and a rest to hear them." });
  }
  return out;
}

// ---- practice from what is due ----
export const AREAS = [
  { id: "root", name: "Roots", test: /^(root:|play:root)/ },
  { id: "third", name: "3rds", test: /^(third:|play:third|play:voice)/ },
  { id: "seventh", name: "7ths", test: /^(seventh:|play:seventh)/ },
  { id: "ear", name: "Ear", test: /^ear:/ },
  { id: "time", name: "Time", test: /^time:/ },
  { id: "tunes", name: "Forms and lines", test: /^(form:|line:)/ },
  { id: "solo", name: "Solos", test: /^solo/ },
];
/** True when a question is about something that the player has met. A player who knows jazz has met the 3rd and the 7th before. */
export function mayAsk(id, { level = "some", seen = [] }) {
  if (level !== "new") return true;
  const met = (x) => seen.some((s) => s.startsWith(`${x}:`) || s === `play:${x}`);
  if (/^(third:|play:third)/.test(id)) return met("third");
  if (/^(seventh:|play:seventh|play:voice|ear:tone)/.test(id)) return met("seventh");
  return id !== "solo" || seen.includes("solo");
}
/** A practice of about eight steps for the skills that are due, on the tunes the player knows. */
export function reviewSteps(dueIds, tunes, player, r, count = 8) {
  const steps = [];
  const any = () => viewOf(pick(r, tunes), player);
  const seen = player.seen ?? [];
  // Only what was taught comes back. Before the first track that is the ear, the time and the roots.
  const wanted = dueIds.length ? dueIds : shuffled(r, seen);
  const taught = wanted.filter((id) => mayAsk(id, player));
  const asked = taught.length ? taught : ["ear:kind", "time:comp", "play:root"];
  const make = (id) => {
    const [a, b] = id.split(":");
    let v = any();
    if (["root", "third", "seventh"].includes(a)) {
      const has = tunes.map((t) => viewOf(t, player)).flatMap((x) => x.form.flat().filter((c) => classOf(parseChord(c)?.quality) === b).map((c) => [x, c]));
      const [x, c] = has.length ? pick(r, has) : [v, pick(r, v.form.flat())];
      return askTone(x, r, c, a);
    }
    if (a === "ear") return b === "tone" ? askDegree(v, r, pick(r, v.form.flat())) : askKind(v, r, pick(r, v.form.flat()));
    if (a === "time") return rhythm(v, v.tune.rhythm ?? RHYTHM);
    if (a === "form" || a === "line") {
      const t = tunes.find((x) => x.id === b);
      if (t) v = viewOf(t, player);
      if (a === "form") return r() < 0.5 ? askNext(v, r) : order(v, r, 4 * Math.floor((r() * Math.floor(v.form.length / 4))));
      const l = pick(r, turn(v.tune));
      return l ? lineStep(v, l.line, l.from, { title: l.name, why: l.why, skill: id }) : askNext(v, r);
    }
    if (a === "play") {
      if (r() < 0.5 || b === "voice") return b === "voice" ? guide(v, span(v.tune, 0), 1) : find(v, r, b, v.form.flat(), 4);
      return along(v, b, span(v.tune, Math.floor(r() * 4)), {});
    }
    return solo(v, span(v.tune, 0), { title: "Solo, and land on the 3rds", goal: "thirds", text: "Play a short idea. When a new chord comes, be on its 3rd." });
  };
  for (let i = 0; steps.length < count && i < 30; i++) {
    const s = make(asked[i % asked.length]);
    if (!steps.some((x) => x.t === s.t && x.q && x.q === s.q && !x.ear)) steps.push(s);
  }
  return steps;
}
/** One kind of drill, for a player who wants just that. */
export const DRILLS = [
  { id: "ear", name: "Ear", text: "Chords and their notes by ear", ids: ["ear:kind", "ear:tone"] },
  { id: "notes", name: "Notes", text: "Roots, 3rds and 7ths, fast", ids: ["play:root", "third:7", "seventh:7", "root:m7", "root:7", "third:m7", "play:third", "play:seventh", "third:maj7", "seventh:m7"] },
  { id: "time", name: "Time", text: "Rhythms with the band", ids: ["time:comp"] },
  { id: "lines", name: "Lines", text: "Phrases from your tunes, by ear", ids: ["line"] },
];
export function drillSteps(id, tunes, player, r, count = 8) {
  const d = DRILLS.find((x) => x.id === id);
  const ids = id === "lines" ? shuffled(r, tunes).map((t) => `line:${t.id}`) : d.ids;
  return reviewSteps(ids, tunes, player, r, id === "time" ? 4 : id === "lines" ? 5 : count);
}
/** Play a tune with the band, as long as you like. */
export function jamStep(tune, player, { choruses = 3, bpm = 0 } = {}) {
  const v = viewOf(tune, player);
  const s = solo(v, [0, v.form.length], { title: tune.name, text: "", choruses, take: true });
  return bpm ? { ...s, bpm } : s;
}
/** About how many minutes a track takes. */
export function minutesFor(steps) {
  const sec = steps.reduce((n, s) => n + ({ card: 15, quiz: 9, order: 20, find: 20, listen: 45 }[s.t] ?? ((s.bars * (s.t === "echo" ? 4 : s.t === "rhythm" ? 2.5 : s.choruses ?? 1) + 2) * 4 * 60) / s.bpm + 8), 0);
  return Math.max(1, Math.round(sec / 60));
}
