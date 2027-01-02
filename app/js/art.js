// The record sleeves and the cat. Pictures made of simple shapes. Browser only.
import { s, h } from "./dom.js?v=20270102c";

const ART = {
  moon: () => [s("circle", { cx: 206, cy: 128, r: 48, fill: "#fff" }), s("circle", { cx: 228, cy: 114, r: 42, fill: "var(--c)" }), s("path", { d: "M0 230h300v70H0z", fill: "#15171c" }), s("path", { d: "M40 230v-74l46-34 46 34v74z", fill: "#15171c" }), s("path", { d: "M74 230v-42h24v42z", fill: "var(--c)" })],
  sun: () => [s("circle", { cx: 150, cy: 300, r: 104, fill: "#fff" }), ...Array.from({ length: 9 }, (_, i) => s("path", { d: "M146 178h8v-64h-8z", fill: "#15171c", transform: `rotate(${-80 + i * 20} 150 300)` }))],
  booth: () => [s("path", { d: "M150 300V170h150v130z", fill: "#15171c" }), s("path", { d: "M170 120h130v40H170z", fill: "#fff" }), s("path", { d: "M40 190h100v12H40zM84 202h12v98H84z", fill: "#15171c" }), s("path", { d: "M70 150h40l-8 38H78z", fill: "#fff" })],
  leaves: () => [[60, 160, 20], [150, 158, -35], [236, 150, 60], [104, 236, -10], [200, 236, 25]].map(([x, y, a], i) => s("path", { d: "M0-38C24-16 24 16 0 38-24 16-24-16 0-38z", fill: i % 2 ? "#fff" : "#15171c", transform: `translate(${x} ${y}) rotate(${a})` })),
  ferry: () => [s("path", { d: "M60 176h180l-26 44H86z", fill: "#15171c" }), s("path", { d: "M96 140h96v32H96z", fill: "#fff" }), s("path", { d: "M150 104h22v32h-22z", fill: "#15171c" }), ...[238, 262, 286].map((y) => s("path", { d: `M0 ${y}q25-14 50 0t50 0 50 0 50 0 50 0 50 0`, fill: "none", stroke: "#fff", "stroke-width": 8 }))],
  stairs: () => [s("path", { d: "M0 300v-30h60v-34h60v-34h60v-34h60v-34h60v166z", fill: "#15171c" }), s("circle", { cx: 82, cy: 168, r: 30, fill: "#fff" })],
  bus: () => [s("path", { d: "M40 130h220v118H40z", fill: "#15171c" }), ...[58, 108, 158, 208].map((x) => s("path", { d: `M${x} 148h36v40h-36z`, fill: "#fff" })), ...[90, 212].map((x) => s("circle", { cx: x, cy: 250, r: 20, fill: "#15171c", stroke: "var(--c)", "stroke-width": 6 }))],
  rooms: () => [s("path", { d: "M50 300V130h84v170z", fill: "#fff" }), s("path", { d: "M166 300V106h84v194z", fill: "#15171c" }), s("circle", { cx: 120, cy: 220, r: 6, fill: "#15171c" }), s("circle", { cx: 236, cy: 208, r: 6, fill: "#fff" })],
  lamp: () => [s("path", { d: "M110 110h80l34 70H76z", fill: "#fff" }), s("path", { d: "M145 180h10v82h-10zM106 262h88v14h-88z", fill: "#15171c" }), s("path", { d: "M76 190h60l-20 20zM224 190h-60l20 20z", fill: "#15171c" })],
  street: () => [s("path", { d: "M108 100h84v200h-84zM0 168h300v64H0z", fill: "#15171c" }), ...[10, 62, 214, 266].map((x) => s("path", { d: `M${x} 196h28v8H${x}z`, fill: "#fff" })), ...[108, 142, 246, 280].map((y) => s("path", { d: `M146 ${y}h8v16h-8z`, fill: "#fff" }))],
  boxes: () => [s("path", { d: "M40 200h110v100H40z", fill: "#15171c" }), s("path", { d: "M160 176h110v124H160z", fill: "#fff" }), s("path", { d: "M78 116h96v76H78z", fill: "#fff" }), s("path", { d: "M84 200h22v34H84zM204 176h22v42h-22zM116 116h20v28h-20z", fill: "var(--c)" })],
  lights: () => [...[60, 150, 240].map((x, i) => s("path", { d: `M${x - 14} 104h28l34 150h-96z`, fill: i === 1 ? "#15171c" : "#fff" })), s("path", { d: "M0 262h300v38H0z", fill: "#15171c" }), s("path", { d: "M40 92h220v14H40z", fill: "#15171c" })],
  plain: () => [s("circle", { cx: 150, cy: 186, r: 88, fill: "#15171c" }), s("circle", { cx: 150, cy: 186, r: 30, fill: "#fff" }), s("circle", { cx: 150, cy: 186, r: 6, fill: "#15171c" })],
};
const COLOURS = ["#f2b705", "#1f9d74", "#e4572e", "#1d7fa6", "#6a4fc8", "#c9356b"];
export const colourOf = (tune) => tune.colour ?? COLOURS[[...tune.id].reduce((n, c) => n + c.charCodeAt(0), 0) % COLOURS.length];
/** The sleeve of a tune. The record slides out of it as the tune is learned: `share` runs from 0 to 1. */
export function sleeve(tune, share = 0) {
  const words = tune.name.split(" ");
  const half = Math.ceil(words.length / 2);
  const lines = tune.name.length > 13 && words.length > 1 ? [words.slice(0, half).join(" "), words.slice(half).join(" ")] : [tune.name];
  const size = Math.min(44, 470 / Math.max(...lines.map((l) => l.length)));
  const x = 172 + 60 * share;
  return s("svg", { viewBox: "0 0 384 300", class: "sleeve", role: "img", "aria-label": `Record sleeve: ${tune.name}`, style: `--c:${colourOf(tune)}` },
    share ? s("g", { class: share === 1 ? "disc gold" : "disc" }, s("circle", { cx: x, cy: 150, r: 143 }), ...[120, 98, 76].map((r) => s("circle", { cx: x, cy: 150, r, class: "groove" }))) : null,
    s("svg", { width: 300, height: 300, viewBox: "0 0 300 300" }, s("path", { d: "M0 0h300v300H0z", fill: "var(--c)" }), ...(ART[tune.art] ?? ART.plain)().flat()),
    ...lines.map((l, i) => s("text", { x: 20, y: 22 + size * 0.8 + i * size, class: "sleeve-name", "font-size": size }, l)));
}

/** The cat of the band. Moods: "calm", "glad", "hm", "play". */
export function cat(mood = "calm") {
  const eye = (x) => (mood === "glad" ? s("path", { d: `M${x - 7} 52q7-9 14 0`, class: "cat-line" }) : mood === "play" ? s("path", { d: `M${x - 7} 50q7 7 14 0`, class: "cat-line" }) : s("ellipse", { cx: x, cy: 50, rx: 4.5, ry: mood === "hm" ? 3 : 6, class: "cat-eye" }));
  return s("svg", { viewBox: "0 0 100 100", class: `cat ${mood}`, "aria-hidden": "true" },
    s("path", { d: "M18 44L16 12l22 16q12-4 24 0l22-16-2 32q6 10 6 20 0 26-38 26T12 64q0-10 6-20z", class: "cat-fur" }),
    eye(36), eye(64),
    s("path", { d: "M46 62h8l-4 5z", class: "cat-nose" }),
    s("path", { d: mood === "glad" ? "M40 70q5 8 10 0 5 8 10 0" : mood === "hm" ? "M44 74q6-4 12 0" : "M42 70q4 5 8 0 4 5 8 0", class: "cat-line" }),
    s("path", { d: "M8 30q42-26 84 0l-6 6Q50 16 14 36z", class: "cat-hat" }), s("path", { d: "M24 26q2-22 26-22t26 22Q50 12 24 26z", class: "cat-hat" }));
}
export const sleeveBox = (tune, share, cls = "") => h(`div.sleeve-box${cls ? `.${cls}` : ""}`, {}, sleeve(tune, share));
