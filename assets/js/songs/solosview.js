// The panel Solos of a song: the written solos on it, and the transcribe page inside the panel, for this song. Browser only.
import { el } from "./draw.js?v=20270101k";
import { TUNES } from "../solos/data.js?v=20270101k";
import { linked, describe, links } from "../solos/core.js?v=20270101k";

const $ = (id) => document.getElementById(id);
const count = (n) => `${n} written ${n === 1 ? "solo" : "solos"}`;
export const solosOf = (song) => (song ? linked(TUNES, song.id)?.solos ?? [] : []);

export function createSolosPanel({ box, stopBand }) {
  let song = null;
  let frame = null; // the transcribe page, loaded once for each song
  let ready = false;
  let wanted = null; // a solo to open as soon as the page is there
  let view = "list";

  const send = (what) => ready && frame?.contentWindow?.postMessage({ from: "songs", ...what }, location.origin);
  function work() {
    if (frame) return;
    ready = false;
    frame = el("iframe");
    frame.title = `Transcribe ${song.name}`;
    frame.allow = "autoplay; fullscreen";
    frame.src = `transcribe.html?${new URLSearchParams({ embed: "1", song: song.id, name: song.name })}`;
    $("solo-work").replaceChildren(frame);
  }
  window.addEventListener("message", (e) => {
    if (e.origin !== location.origin || e.source !== frame?.contentWindow || e.data?.from !== "transcribe") return;
    if (e.data.ready) {
      ready = true;
      if (wanted) send({ open: wanted });
      wanted = null;
    }
  });

  function turn(to) {
    view = to;
    $("solo-list").hidden = view !== "list";
    $("solo-work").hidden = view !== "work";
    for (const b of box.querySelectorAll("[data-solos]")) b.setAttribute("aria-pressed", String(b.dataset.solos === view));
    if (view === "work") {
      stopBand();
      work();
    } else send({ pause: true });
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
      b.addEventListener("click", () => {
        wanted = { file: s.file, midi: links(s, song.name).find((l) => l.text === "MIDI").href, who: d.who };
        turn("work");
        if (!ready) return;
        send({ open: wanted });
        wanted = null;
      });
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
  box.addEventListener("click", (e) => e.target.dataset.solos && turn(e.target.dataset.solos));

  return {
    /** Says on the button how many written solos there are. */
    count(next, button) {
      const n = solosOf(next).length;
      button.replaceChildren("Solos", ...(n ? [el("sup", "", String(n))] : []));
      button.setAttribute("aria-label", n ? `Solos, ${count(n)}` : "Solos");
    },
    show(next) {
      if (song !== next) {
        song = next;
        const all = solosOf(song);
        $("solo-note").textContent = all.length ? "" : "No free written solo on this song is known. Open a recording under Transcribe and write one down.";
        $("solo-rows").replaceChildren(...all.map(row));
        view = all.length ? "list" : "work";
      }
      turn(view);
    },
    /** The panel is closed: what plays in it stops. */
    rest: () => send({ pause: true }),
    /** Another song: the recording goes, and is kept under its song. */
    leave() {
      frame?.remove();
      frame = song = wanted = null;
      ready = false;
    },
  };
}
