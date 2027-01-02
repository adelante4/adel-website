// The section "A whole collection": opens a zip or a folder of MIDI solos, keeps it on this device, lists and searches it.
import { isZip, openZip, readCollection, findSolos, gridOf } from "./collection.js?v=20270102c";
import { makeZip } from "../metronome/zip.js?v=20270102c";
import * as store from "./store.js?v=20270102c";

const PAGE = 30;
const $ = (id) => document.getElementById(id);
const count = (n) => `${n} solo${n === 1 ? "" : "s"}`;
const make = (tag, props, ...inside) => { const el = Object.assign(document.createElement(tag), props); el.append(...inside); return el; };

/** `open(file, grid)` plays a solo. `known()` gives the names of the Weimar solos. */
export function createCollections({ open, known, added = () => {} }) {
  let all = [], shown = PAGE, busy = false;
  const files = new Map(); // what each zip holds, read once
  const say = (text = "", err = false) => { $("colStatus").textContent = text; $("colStatus").classList.toggle("err", err); };

  function render() {
    const have = all.length > 0, box = $("colList"), names = $("colNames");
    $("colFind").hidden = !have; $("colGet").open = !have;
    names.textContent = ""; box.textContent = "";
    for (const c of all) {
      const del = make("button", { type: "button", textContent: "\u00d7", onclick: async () => { all = all.filter((k) => k !== c); files.delete(c.id); render(); say(); await store.removeCollection(c.id, all); } });
      del.setAttribute("aria-label", `Remove ${c.name}`);
      names.append(make("span", { className: "sess" }, make("span", { textContent: `${c.name} \u00b7 ${count(c.items.length)}` }), del));
    }
    const items = all.flatMap((c) => c.items.map((k) => ({ ...k, from: c })));
    const found = findSolos(items, $("colSearch").value, $("colTunes").checked);
    if (all.length > 1) found.sort((x, y) => x.title.localeCompare(y.title) || x.player.localeCompare(y.player));
    $("colCount").textContent = count(found.length);
    for (const k of found.slice(0, shown)) {
      const what = make("button", { className: "solo-row", type: "button", onclick: () => play(k) }, make("strong", { textContent: k.title }), make("span", { textContent: [k.player, k.year, k.record].filter(Boolean).join(", ") }));
      box.append(make("li", {}, what));
    }
    $("colMore").hidden = found.length <= shown;
  }

  async function inside(c) {
    if (!files.has(c.id)) {
      const blob = c.blob ?? (await store.getFile(c.id));
      if (!blob) throw new Error(`${c.name} is not on this device any more. Open its zip file again.`);
      files.set(c.id, new Map((await openZip(blob)).map((f) => [f.name, f])));
    }
    return files.get(c.id);
  }
  async function play(k) {
    if (busy) return;
    busy = true; say(`Opening ${k.title} ...`);
    try {
      const zip = await inside(k.from), bytes = await zip.get(k.file).read();
      const grid = k.beats ? gridOf(new TextDecoder().decode(await zip.get(k.beats).read()), k) : null;
      await open(new File([bytes], `${[k.title, k.player, k.year].filter(Boolean).join(", ")}.mid`, { type: "audio/midi" }), grid);
      say();
      if (!document.body.classList.contains("embed")) $("title").scrollIntoView({ block: "center" }); // in a song it would move the song too
    } catch (e) { say(e.message, true); }
    busy = false;
  }

  /** Adds a zip file. A collection that is there already is replaced. */
  async function add(file) {
    if (busy) return;
    busy = true; say(`Reading ${file.name} ...`);
    try {
      if (!isZip(new Uint8Array(await file.slice(0, 32).arrayBuffer()))) throw new Error("This is not a zip file.");
      const inZip = await openZip(file);
      const { name, items } = await readCollection(inZip, file.name, await known(), (n, of) => say(`Reading ${n} of ${of} solos ...`));
      const c = { id: `c:${name}`, name, items, blob: file };
      all = [...all.filter((k) => k.id !== c.id), c]; files.delete(c.id); shown = PAGE;
      render();
      added();
      say((await store.putCollection(c.id, file, all)) ? "" : "Opened. The browser has no room to keep it, so open it again next time.");
    } catch (e) { say(e.message, true); }
    busy = false;
  }
  // A folder, for example a zip that the computer has unpacked: only what the page needs goes into a zip of its own.
  async function addFolder(list) {
    const want = [...list].filter((f) => /\.midi?$|(^|\/)(metadata\.json|beats\.csv)$/i.test(f.webkitRelativePath || f.name));
    if (!want.length) return say("There are no MIDI files in this folder.", true);
    say("Reading the folder ...");
    const parts = await Promise.all(want.map(async (f) => ({ name: f.webkitRelativePath || f.name, data: new Uint8Array(await f.arrayBuffer()) })));
    await add(new File([makeZip(parts)], `${want[0].webkitRelativePath.split("/")[0] || "Folder"}.zip`));
  }

  $("colZip").onchange = (e) => { const f = e.target.files[0]; if (f) add(f); e.target.value = ""; };
  $("colFolder").onchange = async (e) => { const list = [...e.target.files]; e.target.value = ""; if (list.length) await addFolder(list); };
  $("colSearch").oninput = $("colTunes").onchange = () => { shown = PAGE; render(); };
  $("colMore").onclick = () => { shown += PAGE; render(); };
  const bare = (path) => path.split("/").pop().replace(/\.midi?$/i, "").replace(/_FINAL$/, "").toLowerCase();
  const loaded = store.collections().then((kept) => { all = [...kept, ...all.filter((c) => !kept.some((k) => k.id === c.id))]; render(); });
  return {
    add,
    /** Opens the solo with this file name, when a collection has it. Answers whether it does. */
    async openNamed(file) {
      await loaded;
      for (const c of all) {
        const k = c.items.find((x) => bare(x.file) === bare(file));
        if (k) { busy = false; await play({ ...k, from: c }); return true; }
      }
      return false;
    },
  };
}
