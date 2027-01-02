// Small helpers for building the page. Browser only.

/** h("button.primary", { onclick }, "Start") */
export function h(what, attrs = {}, ...kids) {
  const [tag, ...classes] = what.split(".");
  const e = document.createElement(tag || "div");
  if (classes.length) e.className = classes.join(" ");
  for (const [k, v] of Object.entries(attrs ?? {})) {
    if (v === null || v === undefined || v === false) continue;
    if (k.startsWith("on")) e.addEventListener(k.slice(2), v);
    else if (k === "style") e.style.cssText = v;
    else e.setAttribute(k, v === true ? "" : v);
  }
  if (tag === "button" && !e.type) e.type = "button";
  if (tag === "button" && !attrs?.type) e.type = "button";
  e.append(...kids.flat(9).filter((x) => x !== null && x !== undefined && x !== false && x !== ""));
  return e;
}
const NS = "http://www.w3.org/2000/svg";
export function s(tag, attrs = {}, ...kids) {
  const e = document.createElementNS(NS, tag);
  for (const [k, v] of Object.entries(attrs)) e.setAttribute(k, v);
  e.append(...kids.flat().filter((x) => x !== null && x !== undefined));
  return e;
}
const PATHS = {
  close: "M5 5l14 14M19 5L5 19",
  back: "M14 5l-7 7 7 7",
  next: "M10 5l7 7-7 7",
  play: "M7 4.5v15l12-7.5z",
  stop: "M6 6h12v12H6z",
  learn: "M12 3a9 9 0 100 18 9 9 0 000-18zM12 9.5a2.5 2.5 0 100 5 2.5 2.5 0 000-5z",
  practise: "M9 20l3-16 3 16zM12 14l6-7",
  tunes: "M4 4v16M8.5 4v16M13 4v16M17 4.5l3.5 15",
  you: "M4 20v-6M10 20V9M16 20v-9M21 20V4",
  mic: "M12 3a3 3 0 00-3 3v5a3 3 0 006 0V6a3 3 0 00-3-3zM5.5 11a6.5 6.5 0 0013 0M12 17.5V21",
  midi: "M4 6h16v12H4zM8 6v7M12 6v7M16 6v7",
  screen: "M7 3h10v18H7zM11 18h2",
  check: "M5 12.5l4.5 4.5L19 7.5",
  star: "M12 3.5l2.6 5.5 6 .8-4.4 4.200 1.100 6L12 17l-5.300 3 1.100-6L3.400 9.800l6-.8z",
  sound: "M4 9.500v5h3.500L12 18.500v-13L7.500 9.500zM15.500 9a4 4 0 010 6M18 6.500a7.500 7.500 0 010 11",
  lock: "M6 11h12v9H6zM8.500 11V8a3.500 3.500 0 017 0v3",
  gear: "M4 7h9M17 7h3M4 17h3M11 17h9M15 4.500v5M9 14.500v5",
  plus: "M12 5v14M5 12h14",
  minus: "M5 12h14",
};
/** An icon in the colour of the text. */
export const icon = (name, filled = ["play", "stop", "star"].includes(name)) =>
  s("svg", { viewBox: "0 0 24 24", class: `icon${filled ? " filled" : ""}`, "aria-hidden": "true" }, s("path", { d: PATHS[name] }));

/** A sheet over the page. `make(close)` gives what is in it. */
export function sheet(title, make) {
  const d = h("dialog.sheet", { "aria-label": title });
  const close = () => d.close();
  d.append(h("div.sheet-in", {}, h("div.sheet-top", {}, h("h2", {}, title), h("button.round", { onclick: close, "aria-label": "Close" }, icon("close"))), make(close)));
  d.addEventListener("close", () => d.remove());
  d.addEventListener("click", (e) => e.target === d && close());
  document.body.append(d);
  d.showModal();
  return d;
}
/** A chord symbol: its root, and the kind a little smaller. */
export const chordText = (root, kind) => h("span.sym", {}, root, kind ? h("small", {}, kind) : null);
