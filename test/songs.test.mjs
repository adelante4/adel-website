// The Songs page: the list, the search, the songs from iReal Pro, and how a chord is written.
import test from "node:test";
import assert from "node:assert/strict";
import { allSongs, search, addSongs, cleanStore, cleanAdded, bandFor, bandLink, plain } from "../assets/js/songs/library.js";
import { symbol, keyAt } from "../assets/js/songs/symbols.js";
import { parseIReal, unscramble } from "../assets/js/songs/ireal.js";
import { decodeShare } from "../assets/js/metronome/share.js";

const song = (title, music, { key = "C", style = "Medium Swing", tempo = 0 } = {}) => `${title}=Nobody Known==${style}=${key}=n=1r34LbKcu7${unscramble(music)}=Jazz-Medium Swing=${tempo}=3`;
const link = (...songs) => "irealb://" + encodeURIComponent([...songs, "My list"].join("==="));
const read = (...songs) => parseIReal(link(...songs)).songs;
const write = (t, ...a) => { const s = symbol(t, ...a); return s.root + s.kind + (s.bass && `/${s.bass}`); };

test("the list holds every tune once, in alphabetical order, with its key", () => {
  const all = allSongs();
  assert.ok(all.length > 110);
  assert.equal(new Set(all.map((s) => s.id)).size, all.length);
  assert.equal(new Set(all.map((s) => plain(s.name))).size, all.length);
  assert.deepEqual(all.filter((s) => !/^[A-G][#b]?m?$/.test(s.key)), []);
  const names = all.map((s) => plain(s.name));
  assert.deepEqual(names, [...names].sort((a, b) => a.localeCompare(b)));
  assert.equal(all.find((s) => s.name === "Autumn Leaves").group, "mine");
  assert.equal(all.find((s) => s.name === "Body and Soul").key, "Db");
});

test("the search takes words in any order, without accents or signs, and starts with the best title", () => {
  const all = allSongs();
  const find = (t) => search(all, t).map((s) => s.name);
  assert.deepEqual(find("body"), ["Body and Soul"]);
  assert.ok(find("round midnight").includes("'Round Midnight"));
  assert.deepEqual(find("manha"), ["Manhã de Carnaval"]);
  assert.deepEqual(find("soul body"), ["Body and Soul"]);
  assert.match(find("all")[0], /^All/);
  assert.deepEqual(find("zzz"), []);
  assert.deepEqual(find("  "), []);
});

test("songs from iReal Pro keep their chords as written, and their tempo", () => {
  const [s] = read(song("Tune One", "[T44C^7 D-7 E-7 A7b9|Bb-7/Eb|G7susZ", { tempo: 142 }));
  assert.deepEqual(s.full, [["C^7", "D-7", "E-7", "A7b9"], ["Bb-7/Eb"], ["G7sus"]]);
  assert.deepEqual(s.form, [["Cmaj7", "Em7"], ["Bbm7"], ["Gsus4"]]);
  assert.deepEqual(read(song("Small print", "[T44sD-7,G7l|G7susZ"))[0].full, [["D-7", "G7"], ["G7sus"]]);
  assert.equal(s.bpm, 142);
  assert.equal(read(song("No style", "C^7Z", { tempo: 90 }).replace("Jazz-Medium Swing", ""))[0].bpm, 90);
  assert.equal(read(song("Two", "C^7|D-7Z"))[0].bpm, 0);
});

test("a song that is added shows in the list, and one with a known title takes its place", () => {
  const first = addSongs([], read(song("Ipanema Girl, The", "F^7|G7Z", { key: "F" }), song("Autumn Leaves", "A-7/D|D7b9|G^7|C^7Z", { key: "E-" })));
  assert.deepEqual([first.fresh, first.again], [2, 0]);
  const all = allSongs(first.added);
  const old = allSongs().find((s) => s.name === "Autumn Leaves");
  const now = all.filter((s) => s.name === "Autumn Leaves");
  assert.equal(now.length, 1);
  assert.deepEqual([now[0].id, now[0].key, now[0].full[0]], [old.id, "Em", ["A-7/D"]]);
  assert.equal(all.find((s) => s.name === "The Ipanema Girl").group, "added");
  const again = addSongs(first.added, read(song("Autumn Leaves", "C-7|F7Z", { key: "G-" })));
  assert.deepEqual([again.fresh, again.again, again.added.length], [0, 1, 2]);
  assert.equal(search(all, "nobody known").length, 2); // the composer is searched too
});

test("a title in another script gets an address of its own", () => {
  const { added } = addSongs([], read(song("گل سنگم", "C-7|F7Z"), song("枯葉", "D-7|G7Z")));
  assert.equal(added.length, 2);
  assert.equal(new Set(added.map((a) => a.id)).size, 2);
  assert.ok(added.every((a) => /^[\w-]+$/.test(a.id)));
});

test("saved songs come back the same, and broken ones are dropped", () => {
  const { added } = addSongs([], read(song("Tune One", "C^7 D-7|G7Z"), song("Waltz", "[T34C^7|G7Z")));
  assert.deepEqual(cleanStore(JSON.parse(JSON.stringify({ added, recent: ["a", 3], shift: { a: 2, b: 99, c: "x" } }))), { added, recent: ["a"], shift: { a: 2 } });
  assert.deepEqual(cleanStore(null), { added: [], recent: [], shift: {} });
  assert.deepEqual(cleanAdded([null, {}, { id: "a<b", name: "x", form: [["C7"]] }, { id: "ok", name: "", form: [["C7"]] }]), []);
  const [odd] = cleanAdded([{ id: "ok", name: "X", form: [["C7"]], full: [["<img>"]] }]);
  assert.equal(odd.full, null);
});

test("chords are written short", () => {
  const want = { Cmaj7: "CΔ7", "C^7": "CΔ7", Bbm7: "B♭–7", "Bb-7": "B♭–7", "F#h7": "F♯ø7", Am7b5: "Aø7", Edim7: "E°7", Gsus4: "G7sus", G7sus: "G7sus", D7alt: "D7alt", "G7b9": "G7♭9", "A-^7": "A–Δ7", "C7/E": "C7/E", C: "C", Cmaj: "C" };
  for (const [from, to] of Object.entries(want)) assert.equal(write(from), to, from);
  assert.equal(symbol("N.C."), null);
});

test("a moved chart is spelled in its new key", () => {
  // ii-V-I and the chords that lead to them, from Dm7 G7 C in C.
  const in_ = (key, list, by) => list.map((c) => write(c, by, keyAt(key, by))).join(" ");
  assert.equal(in_("C", ["D-7", "G7", "C^7"], 1), "E♭–7 A♭7 D♭Δ7");
  assert.equal(in_("C", ["D-7", "G7", "C^7"], 6), "A♭–7 D♭7 G♭Δ7");
  assert.equal(in_("C", ["D-7", "G7", "C^7", "A-7"], 4), "F♯–7 B7 EΔ7 C♯–7");
  assert.equal(in_("C", ["F-7", "Bb7"], 7), "C–7 F7");
  assert.equal(in_("C", ["Eb7", "C#o7"], 7), "B♭7 G♯°7");
  assert.equal(in_("C", ["C^7/E"], 5), "FΔ7/A");
  assert.deepEqual([keyAt("Dm", 1).name, keyAt("F#m").name, keyAt("C", 6).name, keyAt("C", 11).name], ["E♭m", "F♯m", "G♭", "B"]);
  // The page's own charts know only F#. In a key with flats it is G flat, but a diminished chord that leads to G
  // stays F sharp, and so does the minor chord in the bridge of Body and Soul, which is in D.
  assert.deepEqual([write("F#7", 0, keyAt("Db"), true), write("F#dim7", 0, keyAt("F"), true), write("F#m7", 0, keyAt("Db"), true)], ["G♭7", "F♯°7", "F♯–7"]);
});

test("the band fits the style and the meter, and the link holds the chart in its key", () => {
  const of = (style, t = "T44") => bandFor(addSongs([], read(song("X", `[${t}C^7|G7Z`, { style }))).added[0]).id;
  assert.deepEqual([of("Medium Swing"), of("Bossa Nova"), of("Ballad"), of("Medium Swing", "T34"), of("Even 8ths"), of("Funk"), of("Swing", "T54")], ["swing", "bossa", "ballad", "waltz", "bossa", "funk", "five4"]);
  const setup = (s, by) => decodeShare(bandLink(s, by).split("#p=")[1]);
  const s = setup(addSongs([], read(song("X", "[T44C^7 A7b9|D-7 G7Z", { tempo: 150 }))).added[0], 2);
  assert.deepEqual(s.harmony.form, [["Dmaj7", "B7alt"], ["Em7", "A7"]]);
  assert.deepEqual([s.pattern.bpm, s.harmony.on, s.bass.on, s.groove.style], [150, true, true, "jazz"]);
  const waltz = setup(addSongs([], read(song("X", "[T34C^7|G7Z"))).added[0]);
  assert.deepEqual([waltz.pattern.beats, waltz.groove.style], [3, "waltz"]);
  const six = setup(addSongs([], read(song("X", "[T68C^7|G7Z"))).added[0]);
  assert.deepEqual([six.pattern.beats, six.pattern.den, six.groove.style], [6, 8, "off"]);
  for (const x of allSongs()) assert.deepEqual(setup(x).harmony.form.length, x.form.length, x.name);
});
