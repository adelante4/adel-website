// Starts the app: which page is open, and the pages themselves. Browser only.
import { h, icon, sheet } from "./dom.js?v=20270102d";
import { sleeveBox, cat, colourOf } from "./art.js?v=20270102d";
import { createStore, tapes } from "./store.js?v=20270102d";
import { TUNES, tuneOf } from "./tunes.js?v=20270102d";
import { tracksOf, trackSteps, aboutOf, said, WEEKS, AREAS, DRILLS, reviewSteps, drillSteps, jamStep, minutesFor } from "./course.js?v=20270102d";
import { GOALS, LEVELS, streak, week, today, rank, xpOf, daysBetween, dayBack, due, proven, isDone, known, clean, fresh, RANKS } from "./state.js?v=20270102d";
import { INSTRUMENTS, instrumentOf, readLine } from "./theory.js?v=20270102d";
import { readChart, nameKey } from "./addtune.js?v=20270102d";
import { transposeChord } from "../../assets/js/metronome/chords.js?v=20270102d";
import { readLicence, planOf, mayOpen } from "./licence.js?v=20270102d";
import { NAME, SELLING, CHECKOUT, PRICE, TRIAL_DAYS } from "./config.js?v=20270102d";
import { chart } from "./askview.js?v=20270102d";
import { run } from "./runner.js?v=20270102d";
import * as band from "./band.js?v=20270102d";
import * as input from "./input.js?v=20270102d";

const root = document.getElementById("app");
const store = createStore();
let licence = null;
const plan = () => planOf(store.get(), licence, today());
const go = (hash) => (location.hash === hash ? draw() : (location.hash = hash));
const player = (tune) => {
  const s = store.get();
  return { level: s.profile?.level, seen: Object.keys(s.skills), instrument: s.profile?.instrument, pace: tune ? s.pace[tune.id] ?? LEVELS.find((l) => l.id === s.profile?.level)?.pace : LEVELS.find((l) => l.id === s.profile?.level)?.pace, names: s.settings.names };
};
const tunes = () => [...TUNES, ...store.get().own];
const now = () => {
  const t = tuneOf(store.get().current, store.get().own) ?? TUNES[0];
  return mayOpen(plan(), t.id) ? t : TUNES[0];
};
const date = (day) => new Date(`${day}T12:00:00`).toLocaleDateString(undefined, { day: "numeric", month: "long", year: "numeric" });
const doneIn = (tune) => tracksOf(tune).filter((t) => isDone(store.get(), t.key)).length;
const nextTrack = (tune) => tracksOf(tune, store.get().profile?.instrument).find((t) => !isDone(store.get(), t.key)) ?? null;
const knownTunes = () => {
  const list = tunes().filter((t) => doneIn(t) > 0);
  return list.length ? list : [now()];
};

// ---- the frame ----
const TABS = [["learn", "Learn", "learn"], ["practise", "Practise", "practise"], ["tunes", "Tunes", "tunes"], ["you", "You", "you"]];
function frame(tab, ...kids) {
  const s = store.get();
  const run = streak(s.days, today());
  root.replaceChildren(
    h("div.shell", {},
      h("nav.tabs", { "aria-label": "Main" }, h("a.brand", { href: "#learn" }, NAME), TABS.map(([id, name, i]) => h("a", { href: `#${id}`, "aria-current": tab === id ? "page" : null }, icon(i), h("span", {}, name)))),
      h("main.page", { tabindex: "-1" }, store.failed ? h("p.warn", {}, "Your progress cannot be saved in this browser. Private windows often block it.") : null, kids)),
  );
  root.dataset.run = run.n;
  scrollTo(0, 0);
}

// ---- learn ----
function learn() {
  const s = store.get();
  const tune = now();
  const list = tracksOf(tune, s.profile.instrument);
  const next = nextTrack(tune);
  const done = doneIn(tune);
  const row = streak(s.days, today());
  const day = s.days[today()] ?? { sec: 0, xp: 0 };
  const played = Object.keys(s.days).filter((d) => s.days[d].xp > 0).sort();
  const total = played.length;
  const away = total ? daysBetween(played.at(-1), today()) : 0;
  const min = day.sec ? Math.max(1, Math.round(day.sec / 60)) : 0;
  const open = mayOpen(plan(), tune.id);
  frame("learn",
    h("section.day", { "aria-label": "Today" },
      h("div.week", {}, week(s.days, today()).map((d, i) => h(`i${d.on ? ".on" : ""}${i === 6 ? ".now" : ""}`, { title: d.day }, d.letter))),
      h("p", {}, h("b", {}, row.n > 1 ? `${row.n} days in a row` : row.today ? "First day done" : row.n ? "1 day in a row" : total ? "Start a new run today" : "Your first day"), h("span", {}, `${min} of ${s.profile.goal} min today`))),
    plan().plan === "trial" ? h("button.install", { onclick: offer }, h("span", {}, h("b", {}, `Everything is open for ${plan().left} more ${plan().left === 1 ? "day" : "days"}`), h("small", {}, `Until ${date(dayBack(s.trial, -TRIAL_DAYS))}. Then ${TUNES[0].name} stays free.`)), icon("next")) : null,
    plan().plan === "free" && s.trial ? h("button.install", { onclick: offer }, h("span", {}, h("b", {}, "Your seven days are over"), h("small", {}, `${TUNES[0].name}, your own charts and all your progress stay. The full course opens the rest.`)), icon("next")) : null,
    away > 3 ? h("p.back", {}, h("b", {}, "Good to have you back."), ` Everything you earned is still here: ${total} ${total === 1 ? "day" : "days"} of practice and ${xpOf(s)} points.`) : null,
    h("section.tune-head", { style: `--c:${colourOf(tune)}` },
      sleeveBox(tune, done / list.length),
      h("div", {}, h("h1", {}, tune.name), h("p", {}, aboutOf(tune, s.profile.instrument)),
        !open ? h("button.primary", { onclick: offer }, "Open this tune") : next ? h("a.primary.play", { href: `#track/${next.key}` }, icon("play"), done || Object.keys(s.tracks).some((k) => k.startsWith(`${tune.id}/`)) ? "Continue" : "Start", h("small", {}, next.name)) : h("a.primary.play", { href: `#jam/${tune.id}` }, icon("play"), "Play it", h("small", {}, "You know this tune")),
        next ? null : h("a.second", { href: "#tunes" }, "Pick the next tune"))),
    due(s, today()).length >= 3 && (total > 1 || away > 3) ? h("a.due", { href: "#run/review" }, h("span", {}, h("b", {}, away > 3 ? "Start with something short" : "Keep it fresh"), h("small", {}, "4 minutes with things you learned")), icon("next")) : null,
    SELLING && plan().plan === "free" && !s.trial && Object.values(s.tracks).filter((t) => t.stars).length > 1 ? h("button.install", { onclick: offer }, h("span", {}, h("b", {}, "Eleven more tunes"), h("small", {}, `Try them all for ${TRIAL_DAYS} days, no card needed.`)), icon("next")) : null,
    installHint(),
    [0, 1, 2, 3].map((w) => {
      const all = list.filter((t) => t.week === w);
      const left = all.filter((t) => !isDone(s, t.key));
      return h("section.side", {}, h("h2", {}, `Week ${w + 1}: ${WEEKS[w]}`),
        h("ol.tracks", { start: list.indexOf(all[0]) + 1 }, all.map((t) => trackRow(t, list.indexOf(t) + 1, t.key === next?.key, open))),
        left.length && w < 3 && open ? h("button.quiet", { onclick: () => skip(tune, all, w) }, "I know this, skip the week") : null);
    }),
  );
}
// An app on the home screen keeps its progress: a browser may clear the data of a page that is not visited for a week.
let prompt = null;
addEventListener("beforeinstallprompt", (e) => {
  e.preventDefault();
  prompt = e;
});
function installHint() {
  const s = store.get();
  if (!Object.keys(s.tracks).length) return null;
  navigator.serviceWorker?.controller?.postMessage("sounds");
  const inApp = matchMedia("(display-mode: standalone)").matches || navigator.standalone;
  const phone = /iPhone|iPad|Android/.test(navigator.userAgent) || (navigator.maxTouchPoints > 1 && /Mac/.test(navigator.userAgent));
  if (!s.settings.reminded && (inApp || s.settings.hinted || !(prompt || phone))) {
    const over = () => (store.set({ ...store.get(), settings: { ...store.get().settings, reminded: true } }), draw());
    return h("div.install", {}, h("span", {}, h("b", {}, "Pick a time to play"), h("small", {}, "An entry in your calendar, every day at 6 in the evening. You can change the time there.")), h("button.second", { onclick: () => (remind(), over()) }, "Add it"), h("button.round", { "aria-label": "Not now", onclick: over }, icon("close")));
  }
  if (inApp || s.settings.hinted || !(prompt || phone)) return null;
  const done = () => (store.set({ ...store.get(), settings: { ...store.get().settings, hinted: true } }), draw());
  return h("div.install", {}, h("span", {}, h("b", {}, "Put the app on your home screen"), h("small", {}, "It opens without a connection, and your browser does not clear your progress.")),
    h("button.second", { onclick: async () => {
      if (prompt) return void (await prompt.prompt(), done());
      const ios = /iPhone|iPad|Mac/.test(navigator.userAgent);
      sheet("On your home screen", (close) => h("div.picks", {}, h("p", {}, ios ? "Tap the share button of Safari, then \"Add to Home Screen\"." : "Open the menu of your browser, then \"Add to Home screen\" or \"Install app\"."), h("button.primary", { onclick: () => (close(), done()) }, "Done")));
    } }, "Show me"), h("button.round", { "aria-label": "Not now", onclick: done }, icon("close")));
}
function trackRow(t, n, isNext, open) {
  const s = store.get().tracks[t.key];
  return h(`li${isNext ? ".next" : ""}`, {}, h("a", { href: open ? `#track/${t.key}` : null, onclick: open ? null : offer, "aria-label": `${t.name}${s?.stars ? `, ${s.stars} of 3 stars` : isNext ? ", next" : ""}` },
    h("span.n", {}, String(n)), h("span.name", {}, t.name),
    !open ? icon("lock") : isNext ? h("span.go", {}, icon("play")) : s?.stars ? h("span.stars.small", {}, [1, 2, 3].map((i) => h(`span${i <= s.stars ? ".on" : ""}`, {}, icon("star")))) : s?.own ? h("small.known", {}, "Known") : null));
}
function skip(tune, all, w) {
  sheet(`Skip week ${w + 1}?`, (close) => h("div.picks", {}, h("p", {}, "These tracks are marked as known, without stars. You can still play them any time."), h("button.primary", { onclick: () => (store.set(known(store.get(), all.map((t) => t.key), today())), close(), draw()) }, "Skip this week"), h("button.second", { onclick: close }, "Cancel")));
}

// ---- a track, a practice, a jam ----
let running = null;
function runTrack(tuneId, id) {
  const tune = tuneOf(tuneId, store.get().own);
  const list = tune ? tracksOf(tune, store.get().profile.instrument) : [];
  const t = list.find((x) => x.id === id);
  if (!t) return go("#learn");
  if (!mayOpen(plan(), tune.id)) return go("#learn"), offer();
  if (store.get().current !== tune.id) store.set({ ...store.get(), current: tune.id });
  band.warm(tune.band);
  const after = list[list.indexOf(t) + 1];
  running = run(root, { title: t.name, steps: trackSteps(tune, id, player(tune), Math.random), track: t.key, tune: tune.id, store, prize: () => h("div.prize", {}, sleeveBox(tune, doneIn(tune) / 12), h("p", {}, `${doneIn(tune)} of 12 tracks on this record`)), leave: (next) => ((running = null), next ? next() : go("#learn")), after: after ? { name: after.name, go: () => go(`#track/${after.key}`) } : null });
}
function runPractice(id) {
  const s = store.get();
  const steps = id === "review" ? reviewSteps(due(s, today()), knownTunes(), player(), Math.random) : DRILLS.some((d) => d.id === id) ? drillSteps(id, knownTunes(), player(), Math.random) : null;
  if (!steps) return go("#practise");
  band.warm();
  running = run(root, { title: id === "review" ? "Refresh" : DRILLS.find((d) => d.id === id).name, steps, store, leave: (next) => ((running = null), next ? next() : go("#practise")) });
}
function runJam(id) {
  const tune = tuneOf(id, store.get().own);
  if (!tune || !mayOpen(plan(), tune.id)) return go("#practise"), tune && offer();
  band.warm(tune.band);
  running = run(root, { title: tune.name, steps: [jamStep(tune, player(tune), { choruses: tune.form.length > 16 ? 2 : 4 })], store, leave: (next) => ((running = null), next ? next() : go("#practise")) });
}

// ---- practise ----
function practise() {
  const s = store.get();
  const list = due(s, today());
  const row = (href, title, text) => h("a.row-link", { href }, h("span", {}, h("b", {}, title), h("small", {}, text)), icon("next"));
  frame("practise", h("h1", {}, "Practise"),
    h("a.hero", { href: "#run/review" }, h("span", {}, h("b", {}, "Refresh"), h("small", {}, list.length ? `${list.length} ${list.length === 1 ? "thing" : "things"} to keep fresh. About 4 minutes.` : Object.keys(s.skills).length ? "A mix of what you learned. About 4 minutes." : "A short mix of notes, ears and time.")), h("span.go", {}, icon("play"))),
    h("section", {}, h("h2", {}, "One thing at a time"), h("div.rows", {}, DRILLS.map((d) => row(`#run/${d.id}`, d.name, d.text)))),
    h("section", {}, h("h2", {}, "Play with the band"), h("div.rows", {}, knownTunes().map((t) => row(`#jam/${t.id}`, t.name, mayOpen(plan(), t.id) ? `${t.form.length > 16 ? 2 : 4} times through, and it is recorded` : "Part of the full course")))));
}

// ---- tunes ----
function shelf() {
  const s = store.get();
  const p = plan();
  const item = (t) => {
    const done = doneIn(t);
    const open = mayOpen(p, t.id);
    return h("button.record", { onclick: () => look2(t) }, sleeveBox(t, done / 12), h("b", {}, t.name), h("small", {}, done === 12 ? "You know it" : done ? `${done} of 12 tracks` : aboutOf(t, s.profile.instrument)), open ? null : h("small.locked", {}, icon("lock"), "Full course"));
  };
  frame("tunes", h("h1", {}, "Tunes"),
    h("section", {}, h("h2", {}, "The course"), h("p.lead", {}, `${TUNES.length} tunes, about a month for each. Each one teaches what the next one needs.`), h("div.shelf", {}, TUNES.map(item))),
    h("section", {}, h("h2", {}, "Your own tunes"), h("p.lead", {}, "Add the chords of any tune and get the same twelve tracks for it."), h("div.shelf", {}, s.own.map(item), h("button.record.add", { onclick: () => (mayOpen(p, "add") ? addTune() : offer()) }, h("span.plus", {}, icon("plus")), h("b", {}, "Add a tune")))),
    s.own.length ? h("button.quiet", { onclick: removeTune }, "Remove a tune") : null);
}
/** A look at a tune before it becomes the one to learn. */
function look2(t) {
  const learnIt = () => (store.set({ ...store.get(), current: t.id }), go("#learn"));
  if (t.id === now().id) return go("#learn");
  sheet(t.name, (close) => {
    const play = h("button.second", { onclick: async () => {
      if (band.playing()) return void (band.stop(), (play.textContent = "Hear it"));
      play.textContent = "Stop";
      await band.play({ form: t.form, bpm: t.bpm, band: t.band, lines: t.head ? [{ at: 0, notes: readLine(t.head) }] : [], onEnd: () => (play.textContent = "Hear it") });
    } }, "Hear it");
    return h("div.picks", {}, h("p", {}, `${aboutOf(t, store.get().profile.instrument)}.`), t.ideas ? h("ul.learns", {}, t.ideas.map((x) => h("li", {}, said(x.title, { ins: instrumentOf(store.get().profile.instrument), flats: !/♯|#/.test(t.key) })))) : null, h("div.look", {}, chart(trackSteps(t, "meet", player(t), Math.random)[0].shown, { small: true }).el), play, !mayOpen(plan(), t.id) ? h("button.primary", { onclick: () => (band.stop(), close(), offer()) }, "See the full course") : h("button.primary", { onclick: () => (band.stop(), close(), learnIt()) }, doneIn(t) ? "Go on with this tune" : "Learn this tune"));
  }).addEventListener("close", () => band.stop());
}
function addTune() {
  sheet("Add a tune", (close) => {
    const ins = instrumentOf(store.get().profile.instrument);
    const pitch = ins.up ? h("select", { id: "t-pitch" }, h("option", { value: "written" }, `Written for my ${ins.name.toLowerCase().replace(/ or .*/, "")}`), h("option", { value: "concert" }, "Concert pitch, like a piano reads them")) : null;
    const name = h("input", { id: "t-name", autocomplete: "off", maxlength: 60 });
    const text = h("textarea", { id: "t-chords", rows: 6, spellcheck: "false", placeholder: "Dm7 | G7 | Cmaj7 | A7" });
    const style = h("select", { id: "t-band" }, [["swing", "Swing"], ["bossa", "Bossa"], ["ballad", "Ballad"]].map(([v, n]) => h("option", { value: v }, n)));
    const said = h("p.warn.lines", { role: "status" });
    const save = () => {
      const r = readChart(text.value);
      const as = pitch?.value === "written" && !/ireal/i.test(text.value);
      const back = (c) => (as ? transposeChord(c, -ins.up) : c);
      if (r.error) return void (said.textContent = r.error);
      const t = { id: `own-${Date.now().toString(36)}`, name: name.value.trim() || r.name || "My tune", key: back(r.key ?? nameKey(r.form)), band: r.band ?? style.value, bpm: r.bpm || { swing: 130, bossa: 124, ballad: 66 }[style.value], typed: r.typed, form: r.form.map((b) => b.map(back)), kinds: Object.fromEntries(Object.entries(r.kinds ?? {}).map(([c, k]) => [back(c), k])) };
      store.set({ ...store.get(), own: [...store.get().own, t], current: t.id });
      close();
      go("#learn");
    };
    return h("div.form", {}, h("label", { for: "t-name" }, "Name"), name, h("label", { for: "t-chords" }, "Chords with a line | between the bars, or an iReal Pro link"), text, pitch ? h("label", { for: "t-pitch" }, "These chords are") : null, pitch, h("label", { for: "t-band" }, "Band"), style, said, h("button.primary", { onclick: save }, "Add this tune"));
  });
}
function removeTune() {
  sheet("Remove a tune", (close) => h("div.picks", {}, store.get().own.map((t) => h("button.second", { onclick: () => {
    const s = store.get();
    store.set({ ...s, own: s.own.filter((x) => x.id !== t.id), current: s.current === t.id ? "" : s.current });
    close();
    draw();
  } }, `Remove ${t.name}`))));
}

// ---- you ----
function you() {
  const s = store.get();
  const day = today();
  const xp = xpOf(s);
  const r = rank(xp);
  const row = streak(s.days, day);
  const total = Object.values(s.days).reduce((n, d) => n + d.sec, 0);
  const areas = AREAS.map((a) => {
    const all = Object.entries(s.skills).filter(([id]) => a.test.test(id));
    return { ...a, n: all.length, now: all.length ? all.reduce((n, [, v]) => n + proven(v, day), 0) / all.length : null };
  });
  const learned = tunes().filter((t) => doneIn(t) === 12);
  const days = Array.from({ length: 35 }, (_, i) => new Date(Date.parse(`${day}T00:00:00Z`) - (34 - i) * 86400000).toISOString().slice(0, 10));
  frame("you", h("div.you-top", {}, h("h1", {}, r.name), h("button.second", { onclick: settings }, icon("gear"), "Settings")),
    h("div.meter", { role: "img", "aria-label": `${xp} points${r.next ? `, ${r.left} to ${r.next}` : ""}` }, h("i", { style: `width:${r.next ? ((xp - r.from) / (r.to - r.from)) * 100 : 100}%` })),
    h("p.lead", {}, r.next ? `${xp} points. ${r.left} more to ${r.next}.` : `${xp} points.`),
    h("dl.facts", {},
      h("div", {}, h("dt", {}, "Days in a row"), h("dd", {}, String(row.n))),
      h("div", {}, h("dt", {}, "Practised"), h("dd", {}, total < 3600 ? `${Math.round(total / 60)} min` : `${(total / 3600).toFixed(1)} h`)),
      h("div", {}, h("dt", {}, "Tunes you know"), h("dd", {}, String(learned.length)))),
    h("section", {}, h("h2", {}, "The last five weeks"), h("div.cal", { role: "img", "aria-label": `${days.filter((d) => s.days[d]?.xp).length} days with practice in five weeks` }, days.map((d) => h("i", { title: d, "data-l": !s.days[d]?.xp ? 0 : s.days[d].sec < 300 ? 1 : s.days[d].sec < (s.profile.goal || 10) * 60 ? 2 : 3 }))), h("p.note", {}, `You can miss two days a month and keep your days in a row. ${row.rest ? `${row.rest} left this month.` : ""}${row.best > row.n ? ` Your best is ${row.best} ${row.best === 1 ? "day" : "days"}.` : ""}`)),
    h("section", {}, h("h2", {}, "What you know"), areas.some((a) => a.n) ? h("div.areas", {}, areas.map((a) => h("div.area", {}, h("span", {}, a.name), h("div.meter", {}, h("i", { style: `width:${Math.round((a.now ?? 0) * 100)}%` })), h("b", {}, a.now === null ? "" : `${Math.round(a.now * 100)}%`)))) : h("p.lead", {}, "After your first track you see here which skills are strong and which ones fade."), areas.some((a) => a.n) ? h("p.note", {}, "What you do not use fades a little. One short practice brings it back.") : null),
    h("section", {}, h("h2", {}, "Your solos"), s.takes.length ? h("ul.takes", {}, [...s.takes].reverse().slice(0, 12).map(takeRow)) : h("p.lead", {}, "When you play the gig of a tune, the recording is kept here. In a year you will want to hear the first one.")));
}
function takeRow(t) {
  const b = h("button.round", { "aria-label": `Play the take of ${t.name}`, disabled: !t.sound, onclick: async () => {
    const blob = await tapes.get(t.id).catch(() => null);
    if (!blob) return void (b.disabled = true);
    const a = h("audio", { controls: true, autoplay: true, src: URL.createObjectURL(blob) });
    b.replaceWith(a);
  } }, icon("play"));
  return h("li", {}, b, h("span", {}, h("b", {}, t.name), h("small", {}, `${new Date(`${t.day}T12:00:00`).toLocaleDateString(undefined, { day: "numeric", month: "short", year: "numeric" })}, ${t.bpm} beats a minute, ${Math.round(t.inside * 100)}% on the chord`)), h("button.round", { "aria-label": `Delete the take of ${t.name}`, onclick: () => {
    tapes.drop(t.id).catch(() => {});
    store.set({ ...store.get(), takes: store.get().takes.filter((x) => x.id !== t.id) });
    draw();
  } }, icon("close")));
}

// ---- settings ----
function settings() {
  const s = () => store.get();
  const put = (part) => store.set({ ...s(), ...part });
  const choose = (id, label, options, value, set) => [h("label", { for: id }, label), (() => {
    const e = h("select", { id, onchange: () => (set(e.value), look(), draw()) }, options.map(([v, n]) => h("option", { value: v, selected: String(v) === String(value) }, n)));
    return e;
  })()];
  const check = (id, label, value, set) => h("label.check", { for: id }, h("input", { type: "checkbox", id, checked: value, onchange: (e) => set(e.target.checked) }), label);
  sheet("Settings", (close) => h("div.form", {},
    choose("s-ins", "Instrument", INSTRUMENTS.map((i) => [i.id, i.name]), s().profile.instrument, (v) => (put({ profile: { ...s().profile, instrument: v } }), input.setInstrument(v))),
    choose("s-level", "Level", LEVELS.map((l) => [l.id, l.name]), s().profile.level, (v) => put({ profile: { ...s().profile, level: v }, pace: {} })),
    choose("s-goal", "Goal for a day", GOALS.map((g) => [g, `${g} minutes`]), s().profile.goal, (v) => put({ profile: { ...s().profile, goal: Number(v) } })),
    choose("s-in", "How you play", [["", "Ask me"], ["mic", "Microphone"], ["midi", "MIDI keyboard"], ["screen", "On the screen"]], s().settings.input, (v) => put({ settings: { ...s().settings, input: v } })),
    choose("s-theme", "Colours", [["", "Like the device"], ["light", "Light"], ["dark", "Dark"]], s().settings.theme, (v) => put({ settings: { ...s().settings, theme: v } })),
    check("s-free", "Hands free: start and go on without a tap, and ask only what I can play", s().settings.free, (v) => put({ settings: { ...s().settings, free: v } })),
    check("s-big", "Larger text", s().settings.big, (v) => (put({ settings: { ...s().settings, big: v } }), look())),
    check("s-staff", "Show phrases on a staff", s().settings.staff, (v) => put({ settings: { ...s().settings, staff: v } })),
    check("s-names", "Show the names of the notes while the band plays", s().settings.names, (v) => put({ settings: { ...s().settings, names: v } })),
    check("s-sounds", "Play a sound for right and wrong", s().settings.sounds, (v) => (put({ settings: { ...s().settings, sounds: v } }), band.setQuiet(!v))),
    h("h3", {}, "A reminder"), h("button.second", { onclick: remind }, "Add practice to my calendar"),
    h("h3", {}, "Your progress"), h("p", {}, "It is kept on this device only. Save a copy before you change phones."),
    h("div.pair", {}, h("button.second", { onclick: saveCopy }, "Save a copy"), h("button.second", { onclick: () => openCopy(close) }, "Open a copy")),
    SELLING ? h("button.second", { onclick: offer }, "Your plan") : null,
    h("p.note", {}, h("a", { href: "about.html" }, "About"), h("a", { href: "privacy.html" }, "Privacy"), h("a", { href: "terms.html" }, "Terms"))));
}
function download(name, blob) {
  const a = h("a", { href: URL.createObjectURL(blob), download: name });
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 5000);
}
function saveCopy(e) {
  const name = `sit-in-${today()}.json`;
  download(name, new Blob([JSON.stringify(store.get())], { type: "application/json" }));
  e.target.replaceWith(h("p", { role: "status" }, `Saved as ${name} in your downloads.`));
}
function openCopy(close) {
  const pick = h("input", { type: "file", accept: ".json,application/json", onchange: async () => {
    try {
      const raw = JSON.parse(await pick.files[0].text());
      if (raw?.v !== 1 || !raw.profile) throw new Error();
      store.set(clean(raw));
      close();
      start();
    } catch {
      sheet("This file does not open", () => h("p", {}, "It is not a copy from this app."));
    }
  } });
  pick.click();
}
/** A calendar entry that comes back every day. It needs no server and no permission. */
function remind() {
  const d = today().replaceAll("-", "");
  download("practice.ics", new Blob([["BEGIN:VCALENDAR", "VERSION:2.0", "PRODID:-//Sit In//EN", "BEGIN:VEVENT", `UID:sit-in-${Date.now()}@practice`, `DTSTAMP:${d}T000000Z`, `DTSTART:${d}T180000`, "DURATION:PT10M", "RRULE:FREQ=DAILY", "SUMMARY:Play with the band", `DESCRIPTION:${location.origin}${location.pathname}`, "BEGIN:VALARM", "ACTION:DISPLAY", "DESCRIPTION:Play with the band", "TRIGGER:PT0M", "END:VALARM", "END:VEVENT", "END:VCALENDAR"].join("\r\n")], { type: "text/calendar" }));
}

// ---- the full course ----
const started = () => sheet("Your seven days have started", (close) => h("div.picks", {}, h("p", {}, `Every tune is open until ${date(dayBack(store.get().trial, -TRIAL_DAYS))}. Nothing is charged, and nothing has to be cancelled.`), h("button.primary", { onclick: close }, "Play")));
function offer() {
  const s = store.get();
  const p = plan();
  sheet("The full course", (close) => {
    const key = h("input", { id: "key", autocomplete: "off" });
    const said = h("p.warn", { role: "status" });
    return h("div.form", {},
      h("ul.list", {}, [`${TUNES.length} tunes with twelve tracks each`, "Your own tunes, as many as you like", "Your gig of every tune, recorded"].map((x) => h("li", {}, icon("check"), x))),
      p.plan === "full" ? h("p", {}, licence.until ? `You have it until ${date(licence.until)}. Thank you.` : "You have it, without an end. Thank you.") : p.plan === "trial" ? h("p", {}, `${p.left} days left to try everything.`) : !s.trial ? h("button.primary", { onclick: () => (store.set({ ...s, trial: today() }), close(), draw(), started()) }, `Try everything for ${TRIAL_DAYS} days, no card needed`) : null,
      p.plan === "free" ? h("p.note", {}, `${TUNES[0].name} and your practice stay free.`) : null,
      CHECKOUT.year && p.plan !== "full" ? h("div.pair", {}, h("a.second.buy", { href: CHECKOUT.year, target: "_blank", rel: "noopener" }, h("b", {}, PRICE.year), "for a year"), h("a.second.buy", { href: CHECKOUT.life, target: "_blank", rel: "noopener" }, h("b", {}, PRICE.life), "once, without an end")) : null,
      CHECKOUT.year && p.plan !== "full" ? h("p.note", {}, "Tax is included. A year ends by itself and does not renew. The key comes by mail right after you pay, and you have 14 days to get your money back. ", h("a", { href: "terms.html" }, "Terms"), h("a", { href: "privacy.html" }, "Privacy")) : null,
      p.plan === "full" ? null : h("label", { for: "key" }, "Licence key"), p.plan === "full" ? null : key, said,
      p.plan === "full" ? null : h("button.second", { onclick: async () => {
        const l = await readLicence(key.value);
        if (!l) return void (said.textContent = "This key does not fit. Copy all of it from the mail.");
        licence = l;
        store.set({ ...store.get(), licence: key.value.trim() });
        close();
        draw();
        offer();
      } }, "Use this key"));
  });
}

// ---- the first start ----
function hello() {
  const got = { instrument: "", level: "", goal: 10 };
  let at = 0;
  const pages = [
    () => [cat("play"), h("h1", {}, "Learn jazz with a band that listens"), h("p.lead", {}, "Ten minutes a day. You play, the band plays, and the app tells you what to work on."), h("button.primary", { onclick: step }, "Get started"), h("button.quiet", { onclick: () => openCopy(() => {}) }, "I have a saved copy")],
    () => [h("h1", {}, "What do you play?"), h("div.options.two", {}, INSTRUMENTS.map((i) => h("button.option", { onclick: () => ((got.instrument = i.id), step()) }, h("span", {}, i.name))))],
    () => [h("h1", {}, "How much jazz do you know?"), h("div.options", {}, LEVELS.map((l) => h("button.option", { onclick: () => ((got.level = l.id), step()) }, h("span", {}, h("b", {}, l.name), h("small", {}, l.more)))))],
    () => [h("h1", {}, "How long do you want to practise each day?"), h("div.options", {}, GOALS.map((g) => h("button.option", { onclick: () => ((got.goal = g), finish()) }, h("span", {}, h("b", {}, `${g} minutes`), h("small", {}, { 5: "A small habit", 10: "A track and a little more", 20: "Serious", 30: "Ready for the stage" }[g])))))],
  ];
  const show = () => {
    root.replaceChildren(h("div.hello", {}, at ? h("button.round", { "aria-label": "Back", onclick: () => (at--, show()) }, icon("back")) : null, h("main.hello-in", {}, pages[at]())));
    scrollTo(0, 0);
  };
  const step = () => (at++, show());
  const finish = () => {
    const first = got.level === "plays" ? "booth" : TUNES[0].id;
    store.set({ ...store.get(), profile: { ...got, since: today() }, current: mayOpen(plan(), first) ? first : TUNES[0].id });
    if (["alto", "tenor", "trumpet", "clarinet", "trombone", "flute"].includes(got.instrument)) store.set({ ...store.get(), settings: { ...store.get().settings, staff: true } });
    // Who plays standards knows what a 3rd is: the first tune opens where it is played.
    if (got.level === "plays") store.set(known(store.get(), tracksOf(tuneOf(store.get().current, []), got.instrument).filter((t) => t.week < 2).map((t) => t.key), today()));
    input.setInstrument(got.instrument);
    navigator.storage?.persist?.().catch(() => {});
    go(got.level === "plays" ? "#learn" : `#track/${store.get().current}/meet`);
  };
  show();
}

// ---- which page ----
function draw() {
  if (running) {
    const r = running;
    running = null;
    r.close(() => {});
  }
  if (!store.get().profile) return hello();
  const [page, a, b] = location.hash.slice(1).split("/");
  if (page === "track") return runTrack(a, b);
  if (page === "run") return runPractice(a);
  if (page === "jam") return runJam(a);
  ({ practise, tunes: shelf, you })[page]?.() ?? (["practise", "tunes", "you"].includes(page) ? null : learn());
}
const look = () => (document.documentElement.classList.toggle("big", store.get().settings.big), store.get().settings.theme ? (document.documentElement.dataset.theme = store.get().settings.theme) : delete document.documentElement.dataset.theme);
async function start() {
  look();
  band.setQuiet(!store.get().settings.sounds);
  input.setInstrument(store.get().profile?.instrument ?? "guitar");
  licence = SELLING && store.get().licence ? await readLicence(store.get().licence) : null;
  draw();
}
addEventListener("hashchange", draw);
start();
if ("serviceWorker" in navigator && (!/^(localhost|127\.)/.test(location.hostname) || new URLSearchParams(location.search).has("offline"))) navigator.serviceWorker.register(`sw.js?v=${new URL(import.meta.url).searchParams.get("v")}`).catch(() => {});
