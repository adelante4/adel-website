// Who may open what. A licence is a short signed text, checked on the device, so it works without a connection.
import { SELLING, LICENCE_KEY, TRIAL_DAYS } from "./config.js?v=20270102c";
import { FREE_TUNE } from "./tunes.js?v=20270102c";
import { daysBetween } from "./state.js?v=20270102c";

const bytes = (b64) => Uint8Array.from(atob(b64.replace(/-/g, "+").replace(/_/g, "/")), (c) => c.charCodeAt(0));
/** Reads "payload.signature". Gives { until } (a day, or "" for always), or null when it is not signed by the shop. */
export async function readLicence(text, key = LICENCE_KEY) {
  try {
    const [body, sign] = text.trim().split(".");
    const pub = await crypto.subtle.importKey("jwk", key, { name: "ECDSA", namedCurve: "P-256" }, false, ["verify"]);
    if (!(await crypto.subtle.verify({ name: "ECDSA", hash: "SHA-256" }, pub, bytes(sign), new TextEncoder().encode(body)))) return null;
    const { until = "" } = JSON.parse(new TextDecoder().decode(bytes(body)));
    return { until };
  } catch {
    return null;
  }
}
/** What this player has: "open" (nothing is sold yet), "full", "trial" or "free". */
export function planOf(state, licence, day, selling = SELLING) {
  if (!selling) return { plan: "open", left: 0 };
  if (licence && (!licence.until || licence.until >= day)) return { plan: "full", left: 0 };
  const left = state.trial ? TRIAL_DAYS - daysBetween(state.trial, day) : 0;
  return left > 0 ? { plan: "trial", left } : { plan: "free", left: 0 };
}
/** The first tune and the charts that a player added stay open. `tune` "add" asks whether a new chart may be added. */
export const mayOpen = (plan, tune) => plan.plan !== "free" || tune === FREE_TUNE || tune.startsWith("own-");
