// Wires the Solos page: the search, the list, and a link straight to one tune.
import { TUNES } from "./data.js?v=20270101c";
import { find, linked, address, asked, chartOf, instruments, describe, links, INSTRUMENTS } from "./core.js?v=20270101c";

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
  // The address names the tune that a person opens, so it can be shared.
  head.addEventListener("click", () => {
    if (!box.open) keep(`#${t.id}`);
    else if (location.hash === `#${t.id}`) keep("");
  });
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

const query = () => ({ text: $("search").value, instrument: $("instrument").value, all: $("all").checked, mine: $("mine").checked });
function setQuery({ text, instrument, all, mine }) {
  $("search").value = text;
  $("instrument").value = instrument;
  $("all").checked = all;
  $("mine").checked = mine;
}
// Writes the filters and the open tune into the address. A browser allows only so many changes in a row, so it waits for the typing to stop.
let wait = 0;
let tune = location.hash;
function keep(hash) {
  tune = hash;
  clearTimeout(wait);
  wait = setTimeout(() => history.replaceState(null, "", `${location.pathname}${address(query())}${tune}`), 250);
}

function render() {
  const found = find(TUNES, query());
  const n = found.reduce((a, t) => a + t.solos.length, 0);
  $("count").textContent = found.length ? `${n} ${n === 1 ? "solo" : "solos"} on ${found.length} ${found.length === 1 ? "tune" : "tunes"}` : "Nothing found. Try another name.";
  $("list").replaceChildren(...found.map((t) => tuneBlock(t, found.length <= 3)));
}

$("instrument").append(...instruments(TUNES).map((id) => Object.assign(el("option", "", INSTRUMENTS[id]), { value: id })));
for (const id of ["search", "instrument", "mine", "all"]) $(id).addEventListener("input", () => { render(); keep(""); });

// solos.html#top-body-and-soul opens that tune. The filters stay only when they show it.
function openLinked() {
  const t = linked(TUNES, location.hash.slice(1));
  if (!t) return;
  if (!find(TUNES, query()).some((x) => x.id === t.id)) setQuery({ text: "", instrument: "", all: !t.solos.length, mine: false });
  render();
  $(t.id).open = true;
  $(t.id).scrollIntoView({ block: "start" });
}
setQuery(asked(location.search));
render();
openLinked();
window.addEventListener("hashchange", openLinked);
