// Wires the Songs page: the search, the lists, adding songs from iReal Pro, and the way to one song.
import { allSongs, search, addSongs, cleanStore } from "./library.js?v=20270101d";
import { keyAt } from "./symbols.js?v=20270101d";
import { parseIReal } from "./ireal.js?v=20270101d";
import { loadMine } from "../metronome/mine.js?v=20270101d";
import { holdScreen, releaseScreen } from "../metronome/offline.js?v=20270101d";
import { createSongView } from "./songview.js?v=20270101d";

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
function listOf(some) {
  const ul = el("ul", "list");
  for (const s of some) {
    const a = el("a");
    a.href = `#${s.id}`;
    a.append(el("b", "", s.name), el("span", "", keyAt(s.key, shiftOf(s)).name));
    const li = el("li");
    li.append(a);
    ul.append(li);
  }
  return ul;
}

const MOST = 60;
function showFound() {
  const text = $("search").value;
  const typed = Boolean(text.trim());
  const found = search(songs, text);
  $("lists").hidden = typed;
  $("found").replaceChildren(...(typed ? [found.length ? listOf(found.slice(0, MOST)) : el("p", "", "No song with this name. You can add it from iReal Pro.")] : []));
  $("count").textContent = typed ? `${found.length} ${found.length === 1 ? "song" : "songs"}` : "";
}
function showLists() {
  const byId = new Map(songs.map((s) => [s.id, s]));
  const part = (title, some) => (some.length ? [el("h2", "", title), listOf(some)] : []);
  $("lists").replaceChildren(
    ...part("Recent", store.recent.map((id) => byId.get(id)).filter(Boolean).slice(0, 5)),
    ...part("My progressions", songs.filter((s) => s.group === "saved")),
    ...part("My standards", songs.filter((s) => s.group === "mine")),
    ...part("All songs", songs),
  );
  $("add-remove").hidden = !store.added.length;
}

$("search").addEventListener("input", showFound);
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

// ---- One song ----------------------------------------------------------------------------------------

const view = createSongView({ store: () => store, save });

/** songs.html#top-body-and-soul opens that song, and with /play at the end the page to play along. Without a name the page shows the search. */
let here = null;
let wasAt = 0;
function route() {
  const [, id, step] = /^#([^/]*)(\/play)?$/.exec(location.hash) ?? [];
  const next = songs.find((s) => s.id === id) ?? null;
  if (next && !here) wasAt = scrollY;
  const fresh = next !== here;
  here = next;
  $("finder").hidden = Boolean(here);
  $("song").hidden = !here;
  document.title = `${here ? here.name : "Songs"} | Adel Mostafavi`;
  if (here) {
    store.recent = [here.id, ...store.recent.filter((x) => x !== here.id)].slice(0, 12);
    save();
    view.show(here, step ? "play" : "chords");
    if (fresh) scrollTo(0, 0);
    holdScreen(); // a phone on a music stand stays on
    return;
  }
  view.hide();
  releaseScreen();
  showLists();
  showFound();
  scrollTo(0, wasAt);
  // A keyboard is at hand on a computer. On a phone it would cover the list.
  if (matchMedia("(hover: hover)").matches) $("search").focus({ preventScroll: true });
}
// The way back to the list goes without loading the page again, so the search and the place in the list stay.
document.querySelector("#song .back a").addEventListener("click", (e) => {
  if (e.metaKey || e.ctrlKey || e.shiftKey) return;
  e.preventDefault();
  history.pushState(null, "", location.pathname);
  route();
});
window.addEventListener("hashchange", route);
window.addEventListener("popstate", route);
route();

navigator.serviceWorker?.register(`sw.js?v=${TAG}`).catch(() => {}); // the charts open with no connection
