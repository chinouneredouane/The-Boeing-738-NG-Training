// 737 NG FCTM — offline service worker.
// Bump VERSION whenever any app file changes so installed copies update.
const VERSION = "fctm-v2";
const FILES = ["./", "./index.html", "./sw.js", "./manifest.webmanifest", "./icon-180.png", "./icon-192.png", "./icon-512.png"];

async function precache() {
  const cache = await caches.open(VERSION);
  // cache: "reload" bypasses the HTTP cache so a fresh copy is stored
  await Promise.all(FILES.map(async f => {
    const res = await fetch(new Request(f, { cache: "reload" }));
    if (!res.ok) throw new Error(f + " " + res.status);
    await cache.put(f, res);
  }));
}

self.addEventListener("install", e => { e.waitUntil(precache()); });

self.addEventListener("activate", e => {
  e.waitUntil((async () => {
    const keys = await caches.keys();
    await Promise.all(keys.filter(k => k !== VERSION).map(k => caches.delete(k)));
    await self.clients.claim();
  })());
});

self.addEventListener("message", e => {
  if (e.data && e.data.type === "skip") self.skipWaiting();
  if (e.data && e.data.type === "precache") {
    precache().then(() => e.ports[0] && e.ports[0].postMessage({ ok: true }))
              .catch(() => e.ports[0] && e.ports[0].postMessage({ ok: false }));
  }
});

self.addEventListener("fetch", e => {
  const req = e.request;
  if (req.method !== "GET" || new URL(req.url).origin !== location.origin) return;
  // Pages: always answer from the saved app (works in airplane mode).
  if (req.mode === "navigate") {
    e.respondWith(caches.match("./index.html").then(hit => hit || fetch(req)));
    return;
  }
  // Other files: cache first, refresh in the background when online.
  e.respondWith(caches.match(req, { ignoreSearch: true }).then(hit => {
    const net = fetch(req).then(res => {
      if (res.ok) { const copy = res.clone(); caches.open(VERSION).then(c => c.put(req, copy)); }
      return res;
    }).catch(() => hit);
    return hit || net;
  }));
});
