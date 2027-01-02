// Makes the key pair of the shop, and licence keys signed with it. The app checks them without a connection.
//
//   node tools/app/licence.mjs pair ~/sit-in-private.json      writes the private half there and prints the public half for app/js/config.js
//   node tools/app/licence.mjs sign ~/sit-in-private.json 20   prints 20 keys without an end
//   node tools/app/licence.mjs sign ~/sit-in-private.json 20 2028-01-31   20 keys that end on that day
// The private half never goes into the repository. Who has it can make keys.
import { readFileSync, writeFileSync, existsSync } from "node:fs";
import { webcrypto as crypto, randomUUID } from "node:crypto";
import { fileURLToPath } from "node:url";

const KIND = { name: "ECDSA", namedCurve: "P-256" };
const b64 = (bytes) => Buffer.from(bytes).toString("base64url");
export async function pair() {
  const p = await crypto.subtle.generateKey(KIND, true, ["sign", "verify"]);
  const { kty, crv, x, y } = await crypto.subtle.exportKey("jwk", p.publicKey);
  return { secret: await crypto.subtle.exportKey("jwk", p.privateKey), open: { kty, crv, x, y } };
}
export async function sign(secret, until = "") {
  const key = await crypto.subtle.importKey("jwk", secret, KIND, false, ["sign"]);
  const body = b64(Buffer.from(JSON.stringify({ id: randomUUID().slice(0, 8), until })));
  return `${body}.${b64(await crypto.subtle.sign({ name: "ECDSA", hash: "SHA-256" }, key, Buffer.from(body)))}`;
}
if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const [what, file, n = "1", until = ""] = process.argv.slice(2);
  if (what === "pair" && file) {
    if (existsSync(file)) throw new Error(`${file} exists. A new pair would make every sold key worthless.`);
    const p = await pair();
    writeFileSync(file, JSON.stringify(p.secret), { mode: 0o600 });
    console.log(`export const LICENCE_KEY = ${JSON.stringify(p.open)};`);
  } else if (what === "sign" && file) {
    if (until && !/^\d{4}-\d\d-\d\d$/.test(until)) throw new Error("Write the day as 2028-01-31.");
    const secret = JSON.parse(readFileSync(file, "utf8"));
    for (let i = 0; i < Number(n); i++) console.log(await sign(secret, until));
  } else console.log("pair FILE | sign FILE [HOW MANY] [LAST DAY]");
}
