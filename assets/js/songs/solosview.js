// The panel Solos of a song: the recordings a person has and the written solos on it, and the transcribe page inside the panel. Browser only.
// The page inside has no Play of its own here. The buttons under the song play it, through `window.transcribe` of that page.
import { el } from "./draw.js?v=20270102d";
import { TUNES } from "../solos/data.js?v=20270102d";
import { linked, describe, links } from "../solos/core.js?v=20270102d";
import * as store from "../transcribe/store.js?v=20270102d";

const $ = (id) => document.getElementById(id);
const count = (n) => `${n} written ${n === 1 ? "solo" : "solos"}`;
const time = (s) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, "0")}`;
export const solosOf = (song) => (song ? linked(TUNES, song.id)?.solos ?? [] : []);

/** `turned()` hears that the list or a recording shows now. */
export function createSolosPanel({ turned }) {
  let song = null;
  let frame = null; // the transcribe page, loaded once for each song
  let ready = false;
  let wanted = null; // what to open as soon as the page is there
  let view = "list";
  let all = false; // the recordings of other songs show too

  const inside = () => (ready ? frame?.contentWindow?.transcribe : null);
  function work() {
    if (frame) return;
    ready = false;
    frame = el("iframe");
    frame.title = `A solo on ${song.name}`;
    frame.allow = "autoplay; fullscreen";
    frame.src = `transcribe.html?${new URLSearchParams({ embed: "1", song: song.id, name: song.name })}`;
    $("solo-work").replaceChildren(frame);
  }
  window.addEventListener("message", (e) => {
    if (e.origin !== location.origin || e.source !== frame?.contentWindow || e.data?.from !== "transcribe" || !e.data.ready) return;
    ready = true;
    if (wanted) inside().open(wanted);
    wanted = null;
  });
  function open(what) {
    turn("work");
    if (ready) inside().open(what);
    else wanted = what;
  }

  function head() {
    $("solo-back").hidden = view !== "work";
    $("side-name").classList.toggle("sr", view === "work");
  }
  function turn(to) {
    view = to;
    $("solo-list").hidden = view !== "list";
    $("solo-work").hidden = view !== "work";
    head();
    if (view === "work") work();
    else {
      inside()?.pause();
      keptRows();
    }
    turned(view);
  }

  /** The recordings of this song, the last one first. */
  async function keptRows() {
    const of = song;
    const sessions = await store.list();
    if (song !== of) return;
    const ours = sessions.filter((s) => all || s.song === song.id);
    $("solo-kept-box").hidden = !sessions.length;
    $("solo-kept-all").hidden = all || ours.length === sessions.length;
    $("solo-kept").replaceChildren(
      ...ours.map((s) => {
        const li = el("li");
        const b = el("button", "kept");
        b.type = "button";
        const gone = s.kind === "file" && !s.hasFile;
        b.append(el("b", "", s.kind === "file" ? s.name.replace(/\.[a-z0-9]{2,8}$/i, "") : s.name), el("span", "", [s.kind === "yt" ? "YouTube" : "", s.dur ? time(s.dur) : "", gone ? "open its file again" : ""].filter(Boolean).join(", ")));
        b.addEventListener("click", () => open({ session: s.id }));
        const x = el("button", "btn sq", "×");
        x.type = "button";
        x.setAttribute("aria-label", `Remove ${s.name}`);
        x.addEventListener("click", async () => {
          if (inside()?.state().id === s.id) inside().close();
          await store.remove(s.id);
          keptRows();
        });
        li.append(b, x);
        return li;
      }),
    );
  }
  function row(s) {
    const d = describe(s);
    const li = el("li", "solo");
    li.append(el("strong", "", d.who));
    for (const t of [s.tune && `Plays "${s.tune}", another tune on these changes`, d.where, d.how]) if (t) li.append(el("span", "", t));
    const p = el("p", "links");
    if (s.weimar) {
      const b = el("button", "btn", "Learn it here");
      b.type = "button";
      b.addEventListener("click", () => open({ solo: { file: s.file, midi: links(s, song.name).find((l) => l.text === "MIDI").href, who: d.who } }));
      p.append(b);
    }
    for (const l of links(s, song.name)) {
      const a = Object.assign(el("a", "", l.text), { href: l.href, target: "_blank", rel: "noopener" });
      a.setAttribute("aria-label", `${l.text}: ${s.player}, ${s.tune ?? song.name}`);
      p.append(a);
    }
    li.append(p);
    return li;
  }
  $("solo-back").addEventListener("click", () => turn("list"));
  $("solo-file").addEventListener("change", (e) => {
    if (e.target.files[0]) open({ file: e.target.files[0] });
    e.target.value = "";
  });
  const link = () => $("solo-url").value.trim() && open({ url: $("solo-url").value });
  $("solo-url-go").addEventListener("click", link);
  $("solo-url").addEventListener("keydown", (e) => e.key === "Enter" && link());
  $("solo-shelf").addEventListener("click", () => open({ collection: true }));
  $("solo-kept-all").addEventListener("click", () => {
    all = true;
    keptRows();
  });

  return {
    /** What plays a recording that is open in the panel, or null while the list shows or nothing is open. */
    get player() {
      return view === "work" && inside()?.state().loaded ? inside() : null;
    },
    /** Says on the button how many written solos there are. */
    count(next, button) {
      const n = solosOf(next).length;
      button.replaceChildren("Solos", ...(n ? [el("sup", "", String(n))] : []));
      button.setAttribute("aria-label", n ? `Solos, ${count(n)}` : "Solos");
    },
    show(next) {
      if (song === next) head();
      else {
        song = next;
        all = false;
        const written = solosOf(song);
        $("solo-note").textContent = written.length ? "" : "No free written solo on this song is known.";
        $("solo-rows").replaceChildren(...written.map(row));
        turn("list");
      }
    },
    /** The panel is closed: what plays in it stops. */
    rest() {
      inside()?.pause();
      $("solo-back").hidden = true;
      $("side-name").classList.remove("sr");
    },
    /** Another song: the recording goes, and is kept under its song. */
    leave() {
      frame?.remove();
      frame = song = wanted = null;
      ready = false;
      view = "list";
    },
  };
}
