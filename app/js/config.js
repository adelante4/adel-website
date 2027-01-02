// What is for sale, and where. Until `SELLING` is true everything is open and the app says so.
export const NAME = "Sit In";
export const SELLING = false;
/** The addresses of the shop's two checkouts. A shop that is the merchant of record also handles the tax. */
export const CHECKOUT = { year: "", life: "" };
export const PRICE = { year: "€59", life: "€129" };
export const TRIAL_DAYS = 7;
/** The public half of the key that signs licences. tools/app/licence.mjs makes both halves. */
export const LICENCE_KEY = null;
/** The shop that takes the money, by name. */
export const SHOP = "";
/** Name, address and mail of the one who sells it, one line each. The law asks for it on the terms and the privacy page. */
export const SELLER = "";
