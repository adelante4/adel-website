// Wires the Songs page: the search, the lists, adding songs from iReal Pro, and the way to one song.
import { allSongs, search, songFor, addSongs, cleanStore, withForm } from "./library.js?v=20270102b";
import { keyAt } from "./symbols.js?v=20270102b";
import { parseIReal } from "./ireal.js?v=20270102b";
import { loadMine } from "../metronome/mine.js?v=20270102b";
import { holdScreen, releaseScreen } from "../metronome/offline.js?v=20270102b";
import { createSongView } from "./songview.js?v=20270102b";
import { toFile, fromFile } from "./backup.js?v=20270102b";
import { STEPS } from "./path.js?v=20270102b";
import { path, showToday } from "./today.js?v=20270102b";
import { desk } from "../metronome/metronome.js?v=20270102b";
import { defaultState, decodeShare, encodeShare } from "../metronome/share.js?v=20270102b";
import { TUNES } from "../solos/data.js?v=20270102b";
import { find, linked, asked, instruments, INSTRUMENTS } from "../solos/core.js?v=20270102b";
import * as recordings from "../transcribe/store.js?v=20270102b";

const KEY = "adelSongs";
const TAG = new URL(import.meta.url).searchParams.get("v") || "dev";
const $ = (id) => document.getElementById(id);
const el = (tag, cls, text) => {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  if (text) e.textContent = text;
  return e;
};

let store = cleanStore(null);
try {
  store = cleanStore(JSON.parse(localStorage.getItem(KEY)));
} catch {
  /* storage blocked or broken: start empty */
}
function save() {
  try {
    localStorage.setItem(KEY, JSON.stringify(store));
    return true;
  } catch {
    return false;
  }
}
let songs = allSongs(store.added, loadMine());

// ---- The lists ---------------------------------------------------------------------------------------

const shiftOf = (s) => store.shift[s.id] ?? 0;
const plural = (n, w) => `${n} ${w}${n === 1 ? "" : "s"}`;
/** `said` can add a line to a song and the panel that its link opens: who plays a solo on it. */
function listOf(some, said = new Map()) {
  const ul = el("ul", "list");
  for (const s of some) {
    const a = el("a");
    const line = said.get(s.id);
    a.href = `#${s.id}${line ? "/solos" : ""}`;
    a.append(el("b", "", s.name), ...(line ? [el("i", "", line)] : []), el("span", "", keyAt(s.key, shiftOf(s)).name));
    const li = el("li");
    li.append(a);
    ul.append(li);
  }
  return ul;
}

const MOST = 60;
/** Who plays a written solo on a song: the players that match, or how many there are. */
function soloists({ text = "", instrument = "" }) {
  const out = new Map();
  for (const t of find(TUNES, { text, instrument })) {
    const s = songFor(t.mine ?? t.id, songs) ?? songFor(t.id, songs);
    if (!s || !t.solos.length) continue;
    const who = [...new Set(t.solos.map((x) => x.player))];
    out.set(s.id, who.length > 2 ? `${plural(t.solos.length, "solo")}: ${who.slice(0, 2).join(", ")} and more` : who.join(", "));
  }
  return out;
}
function showFound() {
  const text = $("search").value;
  const by = $("solos-by").value;
  const mine = $("only-mine").checked;
  const typed = Boolean(text.trim() || by || mine);
  const instrument = by === "any" ? "" : by;
  const named = text.trim() ? search(songs, text) : songs;
  const plays = soloists({ text, instrument });
  const all = by ? soloists({ instrument }) : new Map();
  // First the songs with this name, then the ones on which a player with this name has a solo.
  const byName = named.filter((s) => !by || all.has(s.id));
  const names = new Set(named.map((s) => s.id));
  const byPlayer = text.trim() ? songs.filter((s) => plays.has(s.id) && !names.has(s.id)) : [];
  const found = [...byName, ...byPlayer].filter((s) => !mine || s.group === "mine" || s.group === "saved");
  const said = new Map([...byName.filter(() => by).map((s) => [s.id, all.get(s.id)]), ...byPlayer.map((s) => [s.id, plays.get(s.id)])]);
  $("lists").hidden = typed;
  const most = by || mine ? found.length : MOST;
  $("found").replaceChildren(...(typed ? [found.length ? listOf(found.slice(0, most), said) : el("p", "", "No song or player with this name. You can add a song from iReal Pro.")] : []));
  $("count").textContent = typed ? plural(found.length, "song") : "";
}
function showLists() {
  const byId = new Map(songs.map((s) => [s.id, s]));
  const part = (title, some) => (some.length ? [el("h2", "", title), listOf(some)] : []);
  $("lists").replaceChildren(
    ...part("Recent", store.recent.map((id) => byId.get(id)).filter(Boolean).slice(0, 5)),
    ...part("My progressions", songs.filter((s) => s.group === "saved")),
    ...part("My standards", songs.filter((s) => s.group === "mine")),
    ...part("All songs", songs.filter((s) => s.group !== "basic")),
    ...part("Progressions to practise", songs.filter((s) => s.group === "basic")),
  );
  $("add-remove").hidden = !store.added.length;
}

$("solos-by").append(...instruments(TUNES).map((id) => new Option(`With a solo on ${INSTRUMENTS[id]}`, id)));
for (const id of ["search", "solos-by", "only-mine"]) $(id).addEventListener("input", showFound);
$("search").addEventListener("keydown", (e) => {
  if (e.key === "Enter") $("found").querySelector("a")?.click();
});

// ---- Adding songs ------------------------------------------------------------------------------------

const count = (n) => `${n} ${n === 1 ? "song" : "songs"}`;
function add(text) {
  const { songs: read, links } = parseIReal(text);
  if (!read.length) return ($("add-note").textContent = links ? "The link holds no song that this page can read." : "There is no iReal Pro link in this text.");
  const before = store.added;
  const r = addSongs(before, read);
  store.added = r.added;
  if (!save()) {
    store.added = before;
    return ($("add-note").textContent = "These songs do not fit in the storage of this browser.");
  }
  navigator.storage?.persist?.().catch(() => {}); // ask the browser not to clear them
  songs = allSongs(store.added, loadMine());
  $("add-text").value = "";
  $("add-note").textContent = `${count(r.fresh)} added${r.again ? `, ${count(r.again)} replaced` : ""}.`;
  openAdd(false);
  showLists();
  showFound();
}
function openAdd(on) {
  $("add").hidden = !on;
  $("add-open").setAttribute("aria-expanded", String(on));
}
$("add-open").addEventListener("click", () => {
  openAdd($("add").hidden);
  $("add-note").textContent = "";
});
$("add-go").addEventListener("click", () => add($("add-text").value));
$("add-file").addEventListener("change", async (e) => {
  const [file] = e.target.files;
  e.target.value = "";
  if (file) add(await file.text());
});
let sure = false;
$("add-remove").addEventListener("click", () => {
  if (!sure) {
    sure = true;
    $("add-remove").textContent = `Remove ${count(store.added.length)} for good`;
    return;
  }
  sure = false;
  const n = store.added.length;
  store.added = [];
  save();
  songs = allSongs([], loadMine());
  $("add-remove").textContent = "Remove the songs I added";
  $("add-note").textContent = `${count(n)} removed.`;
  openAdd(false);
  showLists();
  showFound();
});

// ---- Another device --------------------------------------------------------------------------------------

$("carry-save").addEventListener("click", async () => {
  const day = new Date().toLocaleDateString("sv");
  const text = toFile((k) => localStorage.getItem(k), await recordings.list(), day);
  const a = Object.assign(el("a"), { href: URL.createObjectURL(new Blob([text], { type: "application/json" })), download: `my-songs-${day}.json` });
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  $("carry-note").textContent = "Saved. Open this file here on the other device.";
});
let carried = null;
$("carry-open").addEventListener("change", async (e) => {
  const [file] = e.target.files;
  e.target.value = "";
  if (!file) return;
  carried = fromFile(await file.text());
  $("carry-go").hidden = !carried;
  $("carry-note").textContent = carried ? `A file${carried.day ? ` from ${carried.day}` : ""}. It takes the place of the songs, setups and licks on this device.` : "This is not a file from this page.";
});
$("carry-go").addEventListener("click", async () => {
  try {
    for (const [k, v] of Object.entries(carried.kept)) localStorage.setItem(k, v);
  } catch {
    return ($("carry-note").textContent = "The file does not fit in the storage of this browser.");
  }
  const here = new Set((await recordings.list()).map((s) => s.id));
  for (const s of carried.sessions) if (!here.has(s.id)) await recordings.put(s);
  location.reload();
  return null;
});

// ---- One song ----------------------------------------------------------------------------------------

/** Pages of their own with the same panels: the click, the lick book, a new progression, and a setup from a link. */
const CLICK = { id: "metronome", kind: "metronome", name: "Metronome", key: "C", form: [["Cmaj7"]], full: null, beats: 4, den: 4, style: "", bpm: 0 };
const BOOK = { ...CLICK, id: "licks", kind: "licks", name: "My licks" };
const NEW = { ...CLICK, id: "new", kind: undefined, name: "New progression", form: [["Cmaj7"], ["Cmaj7"], ["Cmaj7"], ["Cmaj7"]] };
function pageOf(id) {
  if (id === "metronome") return CLICK;
  if (id === "licks") return BOOK;
  if (id === "new") return NEW;
  const c = id === "shared" && store.songs.shared?.chart;
  return c ? { ...NEW, id: "shared", name: "A shared setup", form: c.form } : null;
}
let extra = null; // one of those, the same object while it is open

const view = createSongView({
  store: () => store,
  save,
  path,
  go(id, panel = "") {
    history.pushState(null, "", id ? `#${id}${panel ? `/${panel === "neck" ? "play" : panel}` : ""}` : location.pathname);
    route();
  },
  songOf: (id) => songFor(id, songs),
  kept() {
    songs = allSongs(store.added, loadMine());
  },
});

/** songs.html#top-body-and-soul opens that song, and #top-body-and-soul/band with a panel open beside the chart. /play is the neck, and /listen, /melody, /form and /roots are steps of the path. #today is the path itself. Without a name the page shows the search. */
let here = null;
const back = document.querySelector("#song .back a");
let wasAt = 0;
function route() {
  const [, id = "", step = ""] = /^#([^/]*)(?:\/([a-z]+))?$/.exec(location.hash) ?? [];
  if (extra?.id !== id) extra = pageOf(id);
  const next = songs.find((s) => s.id === id) ?? extra ?? linkedSong(id);
  if (next && !here) wasAt = scrollY;
  const fresh = next !== here;
  here = next;
  const today = id === "today";
  const guided = Boolean(here) && path.has(here.id) && STEPS.some((s) => s.id === step);
  $("today-page").hidden = !today;
  for (const a of document.querySelectorAll(".menu a")) {
    if (a.getAttribute("href") === (today || guided ? "songs.html#today" : "songs.html")) a.setAttribute("aria-current", "page");
    else a.removeAttribute("aria-current");
  }
  back.textContent = guided ? "← Today" : "← Jam";
  back.href = guided ? "#today" : "songs.html";
  $("finder").hidden = Boolean(here) || today;
  $("song").hidden = !here;
  document.title = `${here ? here.name : today ? "Today" : "Jam"} | Adel Mostafavi`;
  if (here) {
    if (!extra) {
      store.recent = [here.id, ...store.recent.filter((x) => x !== here.id)].slice(0, 12);
      save();
    }
    view.show(here, step === "play" ? "neck" : here === NEW && !step ? "more" : guided ? "" : step, guided ? step : "");
    if (here === NEW && fresh) view.write();
    if (fresh || guided) scrollTo(0, 0);
    holdScreen(); // a phone on a music stand stays on
    return;
  }
  view.hide();
  releaseScreen();
  if (today) {
    showToday();
    scrollTo(0, 0);
    return;
  }
  showLists();
  showFound();
  scrollTo(0, wasAt);
  // A keyboard is at hand on a computer. On a phone it would cover the list.
  if (matchMedia("(hover: hover)").matches) $("search").focus({ preventScroll: true });
}
/** A tune of the solos list or of the top 100 can be in the list of songs under another id. */
function linkedSong(id) {
  const t = id && linked(TUNES, id);
  return (id && songFor(id, songs)) || (t && (songFor(t.mine ?? "", songs) ?? songFor(t.id, songs))) || null;
}
// The way back to the list goes without loading the page again, so the search and the place in the list stay.
back.addEventListener("click", (e) => {
  if (e.metaKey || e.ctrlKey || e.shiftKey || back.hash) return;
  e.preventDefault();
  history.pushState(null, "", location.pathname);
  route();
});

// The click starts with the setup of the old metronome page, without its band.
if (!store.songs.metronome) {
  let old = null;
  try {
    old = decodeShare(localStorage.getItem("adelMetronome") ?? "");
  } catch {
    /* storage blocked */
  }
  if (old) {
    old.harmony.on = old.bass.on = false;
    if (!old.mix.click) old.mix.click = defaultState().mix.click;
    store.songs.metronome = { setup: encodeShare(withForm(old, CLICK.form)) };
  }
}
// Links from before: a whole setup (#p=), a tune (?tune=), a lick (?lick=), and the filters of the Solos page.
{
  const q = new URLSearchParams(location.search);
  const packed = /^#p=(.+)$/.exec(location.hash);
  const to = (hash) => history.replaceState(null, "", `${location.pathname}${hash}`);
  if (packed) {
    const s = decodeShare(packed[1]);
    to("");
    if (!s) desk.notice("That shared link could not be read.");
    else if (!s.harmony.on && !s.bass.on) {
      store.songs.metronome = { setup: encodeShare(s) };
      to("#metronome");
    } else {
      store.songs.shared = { setup: encodeShare(withForm(s, [["Cmaj7"]])), chart: { form: s.harmony.form, full: null } };
      store.on = { chords: s.harmony.on, bass: s.bass.on, drums: s.groove.style !== "off" };
      delete store.shift.shared;
      to("#shared");
    }
    save();
  } else if (q.has("tune") && songFor(q.get("tune"), songs)) to(`#${songFor(q.get("tune"), songs).id}`);
  else if (q.has("lick")) {
    desk.licks.addFromLink(q.get("lick"));
    to("#licks");
  } else if (q.size) {
    const f = asked(location.search);
    $("search").value = f.text;
    $("solos-by").value = f.instrument;
    $("only-mine").checked = f.mine;
  }
}
window.addEventListener("hashchange", () => {
  if (location.hash.startsWith("#p=")) return location.reload();
  return route();
});
window.addEventListener("popstate", route);
route();
