// Fills in the price and the seller on the pages about the app. Browser only.
import { SELLING, PRICE, TRIAL_DAYS, CHECKOUT, SELLER } from "./config.js?v=20270102c";

const put = (id, ...html) => document.getElementById(id)?.replaceChildren(...html);
const p = (text, cls = "") => Object.assign(document.createElement("p"), { textContent: text, className: cls });
if (SELLING) {
  const buy = Object.assign(document.createElement("a"), { className: "primary", href: CHECKOUT, textContent: "Buy the full course" });
  put("prices", p(`${PRICE.year} a year, or ${PRICE.life} once and it is yours.`, "price"), p(`The first tune stays free. You can try everything for ${TRIAL_DAYS} days without paying, and no card is asked for. A year ends by itself: it does not renew. Tax is included.`), buy);
} else put("prices", p("Nothing yet. The app is not on sale, and all twelve tunes are open.", "price"));
if (SELLING) put("shop", "A shop handles the payment under its own privacy policy. The app itself never sees your payment data. It checks your licence key on your device.");
put("seller", ...(SELLER ? SELLER.split("\n").map((l) => p(l)) : [p("This is a preview. The name and the address of the seller go here before the first sale.")]));
