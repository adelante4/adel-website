// The Songs page: the list, the search, the songs from iReal Pro, and how a chord is written.
import test from "node:test";
import assert from "node:assert/strict";
import { allSongs, search, addSongs, cleanStore, cleanAdded, bandFor, bandSetup, plain, songFor } from "../assets/js/songs/library.js";
import { isNear, stepsOf, stepAt, stepAfter, barsFrom, scaleAt, pickScale } from "../assets/js/songs/steps.js";
import { layOver, barOf, playedAt, stretchOf } from "../assets/js/songs/follow.js";
import { transposeChord } from "../assets/js/metronome/chords.js";
import { editChart, isWritten } from "../assets/js/songs/changes.js";
import { byBar, verdict } from "../assets/js/songs/check.js";
import { toFile, fromFile } from "../assets/js/songs/backup.js";
import { defaultState, encodeShare, decodeShare } from "../assets/js/metronome/share.js";
import { comingNotes, neckNotes } from "../assets/js/songs/neck.js";
import { scalesFor } from "../assets/js/metronome/scales.js";
import { symbol, keyAt, signs, widthOf } from "../assets/js/songs/symbols.js";
import { parseIReal, unscramble } from "../assets/js/songs/ireal.js";
import { TUNES } from "../assets/js/solos/data.js";
import { songOf } from "../assets/js/solos/core.js";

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
  const back = cleanStore(JSON.parse(JSON.stringify({ added, recent: ["a", 3], shift: { a: 2, b: 99, c: "x" }, songs: { a: { bpm: 9999, band: "swing", scales: { G7: "altered", "*7": "mixo", X: "altered", C7: "nope" } }, b: { band: "polka" } }, on: { bass: false }, mix: { bass: 7, chords: 0.2 }, view: "x" })));
  assert.deepEqual([back.added, back.recent, back.shift], [added, ["a"], { a: 2 }]);
  assert.deepEqual([Object.keys(back.songs), back.songs.a.band, back.songs.a.scales], [["a"], "swing", { G7: "altered", "*7": "mixo" }]);
  assert.ok(back.songs.a.bpm <= 400);
  assert.deepEqual([back.on, back.mix, back.view], [{ chords: true, bass: false, drums: true }, { chords: 0.2, bass: 0.7, groove: 0.7 }, "arpeggio"]);
  assert.deepEqual([cleanStore(null).added, cleanStore(null).songs, cleanStore([]).view], [[], {}, "arpeggio"]);
  assert.deepEqual(cleanAdded([null, {}, { id: "a<b", name: "x", form: [["C7"]] }, { id: "ok", name: "", form: [["C7"]] }]), []);
  const [odd] = cleanAdded([{ id: "ok", name: "X", form: [["C7"]], full: [["<img>"]] }]);
  assert.equal(odd.full, null);
});

test("every tune on the Solos page has a song to play along with", () => {
  const ids = new Set(allSongs().map((s) => s.id));
  assert.deepEqual(TUNES.filter((t) => !ids.has(songOf(t))).map((t) => t.name), []);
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

test("the band fits the style and the meter, and it plays the chart in its key", () => {
  const of = (style, t = "T44") => bandFor(addSongs([], read(song("X", `[${t}C^7|G7Z`, { style }))).added[0]).id;
  assert.deepEqual([of("Medium Swing"), of("Bossa Nova"), of("Ballad"), of("Medium Swing", "T34"), of("Even 8ths"), of("Funk"), of("Swing", "T54")], ["swing", "bossa", "ballad", "waltz", "bossa", "funk", "five4"]);
  const setup = (s, by) => bandSetup(s, { shift: by });
  const s = setup(addSongs([], read(song("X", "[T44C^7 A7b9|D-7 G7Z", { tempo: 150 }))).added[0], 2);
  assert.deepEqual(s.harmony.form, [["Dmaj7", "B7alt"], ["Em7", "A7"]]);
  assert.deepEqual([s.pattern.bpm, s.harmony.on, s.bass.on, s.groove.style], [150, true, true, "jazz"]);
  const waltz = setup(addSongs([], read(song("X", "[T34C^7|G7Z"))).added[0]);
  assert.deepEqual([waltz.pattern.beats, waltz.groove.style], [3, "waltz"]);
  const six = setup(addSongs([], read(song("X", "[T68C^7|G7Z"))).added[0]);
  assert.deepEqual([six.pattern.beats, six.pattern.den, six.groove.style], [6, 8, "off"]);
  for (const x of allSongs()) assert.deepEqual(setup(x).harmony.form.length, x.form.length, x.name);
});

test("a chart becomes steps, with the chords as written and the beat where each one starts", () => {
  const s = addSongs([], read(song("X", "[T44C^7 A7b9 D-7 G7|E-7 A7 D-7|G7sus G7|C^7/E Z"))).added[0];
  const steps = stepsOf(s, 2);
  assert.deepEqual(steps.map((x) => [x.bar, x.start, x.span]), [[0, 0, 1], [0, 1, 1], [0, 2, 1], [0, 3, 1], [1, 0, 1], [1, 1, 1], [1, 2, 2], [2, 0, 2], [2, 2, 2], [3, 0, 4]]);
  assert.deepEqual([steps[1].text, steps[1].home, steps[1].chord], ["A7b9", "A7alt", "B7alt"]);
  assert.deepEqual([stepAt(steps, 0, 0.9), stepAt(steps, 0, 1), stepAt(steps, 1, 3.9), stepAt(steps, 3)], [0, 1, 6, 9]);
  assert.deepEqual([stepAfter(steps, 0), stepAfter(steps, 9), stepAfter(steps, 6, [0, 1]), stepAfter(steps, 8, [2, 2])], [1, 0, 0, 7]);
  // Every song of the site: the spans fill each bar.
  for (const x of allSongs()) {
    const sum = Array(x.form.length).fill(0);
    for (const st of stepsOf(x)) sum[st.bar] += st.span;
    assert.ok(sum.every((n) => n === x.beats), x.name);
  }
});

test("the band can start at any bar and stay in a part", () => {
  const form = ["a", "b", "c", "d"].map((x) => [x]);
  const play = (...how) => { const b = barsFrom(form, ...how); return [b.form.join(""), [0, 1, 2, 3, 4].map(b.barOf).join("")]; };
  assert.deepEqual(play(), ["abcd", "01230"]);
  assert.deepEqual(play(2), ["cdab", "23012"]);
  assert.deepEqual(play(2, [1, 2]), ["cb", "21212"]);
  assert.deepEqual(play(0, [1, 2]), ["bc", "12121"]);
});

test("a scale is kept for one chord or for its kind, and follows the song into another key", () => {
  const s = addSongs([], read(song("X", "[T44D-7|G7|C^7|A7 Z"))).added[0];
  const names = (picked, by = 0) => stepsOf(s, by).map((_, i, all) => scaleAt(all, i, picked)).join(" ");
  assert.equal(names({}).split(" ")[0], "dorian");
  let picked = pickScale({}, "A7", "altered", false);
  assert.match(names(picked, 5), /altered$/);
  assert.notEqual(names(picked).split(" ")[1], "altered");
  picked = pickScale(picked, "G7", "wholeTone", true);
  assert.equal(names(picked), "dorian wholeTone ionian wholeTone");
  assert.equal(names(pickScale(picked, "A7", "altered", false)), "dorian wholeTone ionian altered");
});

test("the scales to choose from hold the notes that make the chord", () => {
  // The third and the seventh of each kind, from a chord book. The blues scale breaks this rule on purpose.
  const need = { maj7: [4], "7": [4, 10], "9": [4, 10], "13": [4, 10], "7alt": [4, 10], "7#11": [4, 10], m7: [3, 10], m9: [3, 10], m: [3], m6: [3], m7b5: [3, 6, 10], dim7: [3, 6, 9], "6": [4], maj: [4] };
  for (const [q, semis] of Object.entries(need)) {
    const all = scalesFor(`D${q}`);
    assert.ok(all.length, q);
    assert.equal(new Set(all.map((x) => x.id)).size, all.length, q);
    for (const x of all) if (x.id !== "blues") for (const n of semis) assert.ok(x.semis.includes(n), `${q} ${x.name} has no ${n}`);
  }
  for (const x of allSongs()) {
    const steps = stepsOf(x);
    steps.forEach((st, i) => assert.ok(scalesFor(st.home, steps[(i + 1) % steps.length].home, st.numeral).some((c) => c.id === scaleAt(steps, i)), `${x.name} ${st.home}`));
  }
});

test("the neck shows the right notes at the right frets", () => {
  // From a guitar book: C major seven. The open strings are E A D G B E.
  const arp = neckNotes("Cmaj7", "arpeggio");
  const on = (string) => arp.filter((n) => n.string === string).map((n) => `${n.fret}:${n.label}`).join(" ");
  assert.equal(on(5), "0:3 3:5 7:7 8:R 12:3");
  assert.equal(on(1), "0:7 1:R 5:3 8:5 12:7");
  assert.deepEqual(neckNotes("G7", "guide").filter((n) => n.string === 2).map((n) => `${n.fret}:${n.label}`), ["4:3", "10:♭7"]);
  const alt = neckNotes("Db7", "scale", { scale: "altered", flats: true }).filter((n) => n.string === 4);
  assert.deepEqual(alt.map((n) => n.label).slice(0, 7), ["A", "B", "D♭", "D", "E", "F", "G"]);
  const shape = neckNotes("C7", "voicing", { shape: { strings: [3, 4], frets: [5, 5], semis: [0, 4] } });
  assert.deepEqual(shape, [{ string: 2, fret: 5, label: "R", root: true }, { string: 1, fret: 5, label: "3", root: false }]);
  assert.ok(neckNotes("Cdim7", "arpeggio").some((n) => n.label === "♭♭7"));
  assert.deepEqual(neckNotes("nonsense", "arpeggio"), []);
});

test("a changed chart is kept in the key of the chart, and what did not change stays as it is written", () => {
  const own = { form: [["Dm7"], ["G7"], ["Cmaj7"]], full: [["D-9"], ["G7b9sus"], ["C6"]] };
  // Two semitones up, the middle bar becomes two chords.
  const two = editChart(own, [["Em7"], ["A7", "Eb7"], ["Dmaj7"]], 2);
  assert.deepEqual(two.form.map((b) => b.map((c) => c.replace("C#", "Db"))), [["Dm7"], ["G7", "Db7"], ["Cmaj7"]]);
  assert.deepEqual([two.full[0], two.full[2]], [["D-9"], ["C6"]]);
  assert.equal(isWritten(two, own), false);
  assert.equal(editChart(own, [["Dm7"], ["Cmaj7"]]).full.length, 2);
  assert.ok(isWritten(editChart(two, [["Dm7"], ["G7"], ["Cmaj7"]]), own));
});

test("a solo is counted by the bar of the chart, and the sentence names the weakest bar", () => {
  const slot = (bar, root, guides) => ({ bar, root, guides });
  const rows = (bar, kinds) => kinds.map((kind) => ({ kind, slot: slot(bar, 7, [4, 10]) }));
  const all = [...rows(0, Array(6).fill("chord")), ...rows(1, ["guide", "scale", "scale", "scale"]), ...rows(2, Array(6).fill("guide"))];
  const at = byBar(all, (b) => b + 8); // the band started in bar 9
  assert.deepEqual([...at].map(([b, t]) => [b, t.n, t.share]), [[8, 6, 1], [9, 4, 0.25], [10, 6, 1]]);
  const said = verdict(all, at, () => "G7");
  assert.equal(said.text, "81% of your 16 notes are chord tones. Fewest in bar 10, over G7: 25%. Aim for B or F there.");
  assert.equal(verdict(all.slice(0, 5), at, () => "").enough, false);
});

test("the file for another device holds what was kept, and another file is refused", () => {
  const kept = { adelSongs: '{"recent":["top-misty"]}', adelLickBook: "[]", other: "secret" };
  const f = fromFile(toFile((k) => kept[k] ?? null, [{ id: "a", kind: "yt", name: "Misty", hasFile: true, song: "top-misty" }], "2027-01-01"));
  assert.deepEqual(f.kept, { adelSongs: kept.adelSongs, adelLickBook: "[]" });
  assert.deepEqual(f.sessions, [{ id: "a", kind: "yt", name: "Misty", hasFile: false, song: "top-misty" }]);
  for (const bad of ["", "{}", "[1]", '{"file":"something else","kept":{}}']) assert.equal(fromFile(bad), null);
  assert.deepEqual(fromFile('{"file":"adel-website songs","kept":{"adelSongs":"{broken","adelX":"1"}}').kept, {});
});

test("a tune of a link is found in the list, also under another id", () => {
  const all = allSongs();
  for (const id of ["top-body-and-soul", "my-autumn-leaves", "top-autumn-leaves"]) assert.ok(songFor(id, all), id);
  assert.equal(songFor("no-such-tune", all), null);
});

test("the setup and the changed chart of a song are kept", () => {
  const setup = encodeShare(defaultState());
  const s = cleanStore({ songs: { a: { setup, groove: "swing", chart: { form: [["Dm7"]], full: null } }, b: { setup: "broken!" } } });
  assert.deepEqual(s.songs, { a: { setup, groove: "swing", chart: { form: [["Dm7"]], full: null } } });
});

test("a numeral, a key and a scale get the signs of a chart, and words keep their b", () => {
  assert.deepEqual(["bVII", "V/bII", "subV", "#iv°", "iiø in Bbm", "Lydian b7", "Bebop"].map(signs), ["♭VII", "V/♭II", "subV", "♯iv°", "iiø in B♭m", "Lydian ♭7", "Bebop"]);
});

test("a longer chord is wider, and its kind counts for less than its root", () => {
  const w = (t) => widthOf(symbol(t));
  assert.ok(w("C") < w("C7") && w("C7") < w("Bb7") && w("Bb7") < w("Bb7alt") && w("Bb7") < w("Bb7/D"));
  assert.ok(w("C7") < 2 * w("C"));
});

test("rings show what the next chord adds, and nothing over a scale", () => {
  const of = (chord, view, more) => neckNotes(chord, view, more);
  const names = (list) => [...new Set(list.map((n) => n.label))].sort();
  const [g, c] = [of("G7", "arpeggio"), of("Cmaj7", "arpeggio")];
  const coming = comingNotes(g, c, "arpeggio"); // G B D F, then C E G B
  assert.deepEqual(names(coming), ["3", "R"]);
  assert.ok(coming.every((n) => !g.some((d) => d.string === n.string && d.fret === n.fret)));
  assert.deepEqual(comingNotes(c, c, "arpeggio"), []);
  assert.deepEqual(comingNotes(of("G7", "scale", { scale: "altered" }), of("Cmaj7", "scale"), "scale"), []);
});

test("the next chord is near two beats before it, or in the second half of a short chord", () => {
  assert.deepEqual([[2.5, 4], [2, 4], [2, 3], [1.5, 3], [2, 2], [1, 2], [Infinity, 4]].map(([left, span]) => isNear(left, span)), [false, true, false, true, false, true, false]);
});

// ---- a solo on the chart
const LEAVES = "Cm7|F7|Bbmaj7|Ebmaj7|Am7b5|D7|Gm|Gm".split("|");
const FORM = [...LEAVES, ...LEAVES, "Am7b5", "D7", "Gm", "Gm", "Cm7", "F7", "Bbmaj7", "Ebmaj7", "Am7b5", "D7", "Gm", "Gm", "Am7b5", "D7", "Gm", "Gm"].map((c) => [c]);
/** A solo over these bars of the form, two seconds a bar, `up` semitones higher. */
const soloOn = (order, up = 0) => ({ bars: order.map((b, i) => ({ t: i * 2, n: 4, chords: b < 0 ? [null] : [transposeChord(FORM[b][0], up)] })), end: order.length * 2 });
const run = (from, n) => Array.from({ length: n }, (_, i) => (from + i) % 32);

test("follow: a solo finds its key and its bars on the chart, also with a pickup and over two choruses", () => {
  for (const [up, from] of [[0, 0], [2, 0], [7, 31], [10, 16]]) {
    const got = layOver(soloOn(run(from, 50), up), FORM);
    assert.equal(got.key, up);
    assert.deepEqual(got.at, run(from, 50));
  }
});
test("follow: other changes and no changes light nothing", () => {
  const blues = "C7|F7|C7|C7|F7|F7|C7|A7|Dm7|G7|C7|G7".split("|").map((c) => [c]);
  assert.equal(layOver(soloOn(run(0, 48)), blues), null);
  assert.equal(layOver(null, FORM), null);
  assert.equal(layOver({ bars: [], end: 0 }, FORM), null);
  assert.equal(layOver(soloOn(Array(20).fill(-1)), FORM), null);
});
test("follow: the bar at a time, and none outside the solo", () => {
  const chart = soloOn(run(0, 4));
  assert.deepEqual(barOf(chart, 3), { i: 1, into: 0.5 });
  assert.equal(barOf(chart, -0.5), null);
  assert.equal(barOf(chart, 8), null);
});
test("follow: a tap on a bar stays in the chorus that plays, else it takes the nearest", () => {
  const at = run(31, 65); // a pickup and two choruses
  assert.equal(playedAt(at, 0, 30), 1);
  assert.equal(playedAt(at, 0, 40), 33);
  assert.equal(playedAt(at, 31, 5), 32);
  assert.equal(playedAt(run(0, 8), 20), -1);
});
test("follow: a part of the song as a stretch of the solo", () => {
  const at = run(31, 65), chart = soloOn(at);
  assert.deepEqual(stretchOf(chart, at, [8, 15], 0), { a: 18, b: 34 }); // the pickup is a time of its own, so the nearest
  assert.deepEqual(stretchOf(chart, at, [8, 15], 50), { a: 82, b: 98 });
  const short = run(12, 10);
  assert.deepEqual(stretchOf(soloOn(short), short, [8, 15]), { a: 0, b: 8 }); // it begins in the middle of this part
  assert.equal(stretchOf(soloOn(run(0, 8)), run(0, 8), [16, 23]), null);
});

test("A setup kept with the upright piano gets the grand once, and a later choice of the upright stays", () => {
  const kept = (kit, sound) => { const s = defaultState(); s.groove.kit = kit; s.groove.style = kit === "bebop" ? "jazz" : "boombap"; s.harmony.sound = sound; return { setup: encodeShare(s) }; };
  const sound = (store, id) => decodeShare(store.songs[id].setup).harmony.sound;
  const first = cleanStore({ songs: { a: kept("bebop", "upright"), b: kept("gogodze", "upright"), c: kept("bebop", "rhodes") } });
  assert.deepEqual(["a", "b", "c"].map((id) => sound(first, id)), ["grand", "upright", "rhodes"]);
  first.songs.a = kept("bebop", "upright");
  assert.equal(sound(cleanStore(JSON.parse(JSON.stringify(first))), "a"), "upright");
});
