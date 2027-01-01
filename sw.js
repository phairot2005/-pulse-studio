const CACHE_VERSION = "pulse-studio-v2";
const CORE_ASSETS = [
  "./",
  "./index.html",
  "./manifest.json",
  "./sw.js",
  "./cover-ru.jpg",
  "./favicon.ico"
];

self.addEventListener("install", (event) => {
  event.waitUntil(
    caches.open(CACHE_VERSION).then((cache) => cache.addAll(CORE_ASSETS).catch(() => {}))
  );
  self.skipWaiting();
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches.keys().then((keys) =>
      Promise.all(keys.filter((k) => k !== CACHE_VERSION).map((k) => caches.delete(k)))
    )
  );
  self.clients.claim();
});

self.addEventListener("message", (event) => {
  const data = event.data || {};
  if (data.type !== "SYNC_OFFLINE_PACK") return;

  const list = Array.isArray(data.urls) && data.urls.length ? data.urls : CORE_ASSETS;
  event.waitUntil((async () => {
    const cache = await caches.open(CACHE_VERSION);
    let done = 0;
    for (const rawUrl of list) {
      try {
        const req = new Request(rawUrl, { cache: "reload" });
        const res = await fetch(req);
        if (res && res.ok) {
          await cache.put(req, res);
          done++;
        }
      } catch (_) {}
    }
    const clients = await self.clients.matchAll({ includeUncontrolled: true });
    for (const client of clients) {
      client.postMessage({ type: "SYNC_DONE", done, total: list.length });
    }
  })());
});

self.addEventListener("fetch", (event) => {
  if (event.request.method !== "GET") return;
  event.respondWith(
    caches.match(event.request).then((cached) => {
      if (cached) return cached;
      return fetch(event.request).then((res) => {
        if (res && res.ok && new URL(event.request.url).origin === self.location.origin) {
          const clone = res.clone();
          caches.open(CACHE_VERSION).then((c) => c.put(event.request, clone)).catch(() => {});
        }
        return res;
      }).catch(() => cached);
    })
  );
});
