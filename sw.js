/* OpenSense / "במחשבה שנייה" — Service Worker (PWA)
   - Forces immediate updates (skipWaiting + clients.claim)
   - Cleans old caches on activate
   - Navigation: network-first (so updates show up), fallback to cache/offline
   - Assets: cache-first for speed
*/

const CACHE_NAME = "opensense-cache-v16"; // <-- bump this on every release
const APP_SHELL = [
  "./",
  "./index.html",
  "./styles.css",
  "./app.js",
  "./lifeWheel.js",
  "./secondThoughtCoreV2.js",
  "./manifest.json",
  "./logo.png",
  "./amaticsc.ttf"
];

// Install: pre-cache app shell and activate immediately
self.addEventListener("install", (event) => {
  event.waitUntil((async () => {
    const cache = await caches.open(CACHE_NAME);
    await cache.addAll(APP_SHELL.map(url => new Request(url, { cache: "reload" })));
    await self.skipWaiting();
  })());
});

// Activate: delete old caches + take control immediately
self.addEventListener("activate", (event) => {
  event.waitUntil((async () => {
    const keys = await caches.keys();
    await Promise.all(keys.map((k) => (k.startsWith("opensense-cache-") && k !== CACHE_NAME ? caches.delete(k) : null)));
    await self.clients.claim();
  })());
});

// Optional: allow the page to trigger an update
self.addEventListener("message", (event) => {
  if (event && event.data === "SKIP_WAITING") self.skipWaiting();
});

// Fetch strategy
self.addEventListener("fetch", (event) => {
  const req = event.request;

  // Only handle GET
  if (req.method !== "GET") return;

  const url = new URL(req.url);

  // Ignore cross-origin requests
  if (url.origin !== self.location.origin) return;

  // Navigation requests: network-first (so new app.js/styles/index show up)
  const isNav = req.mode === "navigate" || (req.headers.get("accept") || "").includes("text/html");
  if (isNav) {
    event.respondWith((async () => {
      try {
        const fresh = await fetch(req);
        const cache = await caches.open(CACHE_NAME);
        cache.put(req, fresh.clone());
        return fresh;
      } catch {
        const cache = await caches.open(CACHE_NAME);
        const cached = await cache.match(req);
        return cached || cache.match("./index.html");
      }
    })());
    return;
  }

  // Assets: cache-first, then network
  event.respondWith((async () => {
    const cache = await caches.open(CACHE_NAME);
    const cached = await cache.match(req);
    if (cached) return cached;

    try {
      const fresh = await fetch(req);
      cache.put(req, fresh.clone());
      return fresh;
    } catch {
      return cached;
    }
  })());
});
