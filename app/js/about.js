// Fills in the price and the seller on the pages about the app, and plays the band. Browser only.
import { SELLING, PRICE, TRIAL_DAYS, CHECKOUT, SELLER, SHOP } from "./config.js?v=20270102c";

const put = (id, ...kids) => document.getElementById(id)?.replaceChildren(...kids);
const p = (text, cls = "") => Object.assign(document.createElement("p"), { textContent: text, className: cls });
if (SELLING) {
  const buy = (href, text) => Object.assign(document.createElement("a"), { className: "second", href, textContent: text });
  const row = Object.assign(document.createElement("div"), { className: "buys" });
  row.append(buy(CHECKOUT.year, `${PRICE.year} for a year`), buy(CHECKOUT.life, `${PRICE.life} once, without an end`));
  put("prices", p(`The first tune stays free. You can try everything for ${TRIAL_DAYS} days first, and no card is asked for.`), row,
    p(`${SHOP || "A shop"} takes the payment and sends you a key by mail right away. You put the key into the app, on all devices that you own. Tax is included.`),
    p("A year ends by itself and does not renew. The price paid once covers all later versions of this app. Within 14 days you get your money back, wherever you live."));
  put("shop", `${SHOP || "A shop"} handles the payment under its own privacy policy. The app itself never sees your payment data. It checks your licence key on your device.`);
} else put("prices", p("Nothing yet. The app is not on sale, and all twelve tunes are open.", "price"));
put("seller", ...(SELLER ? SELLER.split("\n").map((l) => p(l)) : [p("This is a preview. The name and the address of the seller go here before the first sale.")]));

// The band, before anybody has to decide anything. Its code and sounds load only when somebody wants to hear it.
const hear = document.getElementById("hear");
hear?.addEventListener("click", async () => {
  const [band, { TUNES }, { readLine }] = await Promise.all([import("./band.js?v=20270102c"), import("./tunes.js?v=20270102c"), import("./theory.js?v=20270102c")]);
  const say = (on) => (hear.textContent = on ? "Stop the band" : "Hear the band");
  if (band.playing()) return void (band.stop(), say(false));
  const t = TUNES.find((x) => x.id === "booth");
  say(true);
  await band.play({ form: t.form, bpm: t.bpm, band: t.band, lines: [{ at: 0, notes: readLine(t.head) }], onEnd: () => say(false) });
});
