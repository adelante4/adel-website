// Wires the Solos page: the search, the list, and a link straight to one tune.
import { TUNES } from "./data.js?v=20261225r";
import { find, linked, chartOf, instruments, describe, links, INSTRUMENTS } from "./core.js?v=20261225r";

const $ = (id) => document.getElementById(id);
const el = (tag, cls, text) => {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  if (text) e.textContent = text;
  return e;
};
const out = (href, text) => Object.assign(el("a", "", text), { href, target: "_blank", rel: "noopener" });

function soloRow(s, tune) {
  const li = el("li", "solo");
  const d = describe(s);
  li.append(el("strong", "", d.who));
  if (s.tune) li.append(el("span", "", `Plays "${s.tune}", another tune on these changes`));
  if (d.where) li.append(el("span", "", d.where));
  if (d.how) li.append(el("span", "", d.how));
  const row = el("p", "links");
  for (const l of links(s, tune.name)) {
    const a = out(l.href, l.text);
    a.setAttribute("aria-label", `${l.text}: ${s.player}, ${s.tune ?? tune.name}`);
    row.append(a);
  }
  li.append(row);
  return li;
}

function tuneBlock(t, open) {
  const box = el("details", "tune");
  box.id = t.id;
  box.open = open;
  const head = el("summary");
  head.append(el("span", "rank", String(t.rank ?? "")), el("span", "name", t.name), el("span", "count", t.solos.length ? `${t.solos.length} ${t.solos.length === 1 ? "solo" : "solos"}` : "none yet"));
  box.append(head);
  const list = el("ul");
  list.append(...t.solos.map((s) => soloRow(s, t)));
  if (!t.solos.length) box.append(el("p", "meta", "No free transcription found yet."));
  else box.append(list);
  const band = el("p", "band");
  const a = el("a", "", "Play this tune with the band");
  a.href = `metronome.html?tune=${chartOf(t)}`;
  band.append(a);
  box.append(band);
  return box;
}

function render() {
  const query = { text: $("search").value, instrument: $("instrument").value, all: $("all").checked, mine: $("mine").checked };
  const found = find(TUNES, query);
  const n = found.reduce((a, t) => a + t.solos.length, 0);
  $("count").textContent = found.length ? `${n} ${n === 1 ? "solo" : "solos"} on ${found.length} ${found.length === 1 ? "tune" : "tunes"}` : "Nothing found. Try another name.";
  $("list").replaceChildren(...found.map((t) => tuneBlock(t, found.length <= 3)));
}

$("instrument").append(...instruments(TUNES).map((id) => Object.assign(el("option", "", INSTRUMENTS[id]), { value: id })));
for (const id of ["search", "instrument", "mine", "all"]) $(id).addEventListener("input", render);

// solos.html#top-body-and-soul opens that tune.
function openLinked() {
  const t = linked(TUNES, location.hash.slice(1));
  if (!t) return;
  $("search").value = "";
  $("instrument").value = "";
  $("mine").checked = false;
  if (!t.solos.length) $("all").checked = true;
  render();
  $(t.id).open = true;
  $(t.id).scrollIntoView({ block: "start" });
}
render();
openLinked();
window.addEventListener("hashchange", openLinked);
