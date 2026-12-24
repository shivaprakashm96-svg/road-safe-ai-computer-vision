// RoadSafe AI PWA service worker (v1)
// Strategy: stale-while-revalidate for static assets (offline-capable),
// network-only for API calls and HTML pages (always fresh data).

const VERSION = "roadsafe-v2";
const STATIC = [
  "/static/css/style.css",
  "/static/js/i18n.js",
  "/static/js/app.js",
  "/static/js/dashboard.js",
  "/static/js/weather.js",
  "/static/js/map.js",
  "/static/js/camera.js",
  "/static/js/history.js",
  "/static/js/reports.js",
  "/static/js/predict.js",
  "/static/manifest.webmanifest",
  "/static/icons/icon-192.png",
  "/static/icons/icon-512.png",
];

self.addEventListener("install", e => {
  e.waitUntil(caches.open(VERSION).then(c => c.addAll(STATIC)).then(() => self.skipWaiting()));
});

self.addEventListener("activate", e => {
  e.waitUntil((async () => {
    const keys = await caches.keys();
    await Promise.all(keys.filter(k => k !== VERSION).map(k => caches.delete(k)));
    await self.clients.claim();
  })());
});

self.addEventListener("fetch", e => {
  const url = new URL(e.request.url);
  if (e.request.method !== "GET") return;
  if (url.pathname.startsWith("/api/")) return;                    // never cache API
  if (url.pathname.startsWith("/static/")) {
    e.respondWith((async () => {
      const cache = await caches.open(VERSION);
      const hit = await cache.match(e.request);
      const fetchP = fetch(e.request).then(r => {
        if (r.ok) cache.put(e.request, r.clone());
        return r;
      }).catch(() => hit);
      return hit || fetchP;
    })());
    return;
  }
  if (url.pathname === "/" || url.pathname.startsWith("/inspection/") ||
      url.pathname.startsWith("/track") || url.pathname.startsWith("/public") ||
      url.pathname.startsWith("/report") || url.pathname.startsWith("/print")) {
    e.respondWith(fetch(e.request).catch(() => caches.match("/"))); // offline fallback to shell
    return;
  }
});
