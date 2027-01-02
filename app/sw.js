// Keeps the app on the device, so it opens and plays without a connection. The page registers it as sw.js?v=TAG, so a new
// tag installs a new worker. files.json (made by tools/app/pack.mjs) says what belongs to the app.
const TAG = new URL(self.location.href).searchParams.get("v") || "dev";
const APP = `sitin-app-${TAG}`;
const SOUNDS = "sitin-sounds";

self.addEventListener("install", (event) => event.waitUntil((async () => {
  const files = await (await fetch("files.json", { cache: "no-cache" })).json();
  const cache = await caches.open(APP);
  await cache.addAll(files.app.map((p) => new Request(/\.(js|css)$/.test(p) ? `${p}?v=${TAG}` : p, { cache: "reload" })));
  await self.skipWaiting();
})()));
self.addEventListener("activate", (event) => event.waitUntil((async () => {
  for (const k of await caches.keys()) if (k.startsWith("sitin-app-") && k !== APP) await caches.delete(k);
  await self.clients.claim();
})()));
// The page asks for the sounds after the first track, not before: they are about 16 MB.
self.addEventListener("message", (event) => {
  if (event.data !== "sounds") return;
  event.waitUntil((async () => {
    const files = await (await fetch("files.json", { cache: "no-cache" })).json();
    const cache = await caches.open(SOUNDS);
    const have = new Set((await cache.keys()).map((r) => r.url));
    for (const p of files.sounds) {
      const url = new URL(p, self.location.href).href;
      if (!have.has(url)) await cache.add(url).catch(() => {});
    }
  })());
});
self.addEventListener("fetch", (event) => {
  const url = new URL(event.request.url);
  if (event.request.method !== "GET" || url.origin !== self.location.origin) return;
  if (url.pathname.includes("/assets/audio/")) event.respondWith(first(event.request, SOUNDS));
  else if (url.searchParams.has("v")) event.respondWith(first(event.request, APP));
  else event.respondWith(fresh(event.request));
});
async function first(req, name) {
  const cache = await caches.open(name);
  const hit = await cache.match(req);
  if (hit) return hit;
  const res = await fetch(req);
  if (res.status === 200) cache.put(req, res.clone());
  return res;
}
async function fresh(req) {
  const cache = await caches.open(APP);
  try {
    const res = await fetch(req);
    if (res.status === 200) cache.put(req, res.clone());
    return res;
  } catch {
    return (await cache.match(req, { ignoreSearch: true })) ?? (req.mode === "navigate" ? await cache.match("index.html") : null) ?? Response.error();
  }
}
