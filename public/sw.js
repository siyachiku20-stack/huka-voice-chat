const CACHE_NAME = "huka-pwa-static-v1";
const STATIC_FILES = [
  "/manifest.webmanifest",
  "/assets/launchericon-192x192.png",
  "/assets/launchericon-512x512.png"
];

self.addEventListener("install", event => {
  event.waitUntil(
    caches.open(CACHE_NAME)
      .then(cache => cache.addAll(STATIC_FILES))
      .then(() => self.skipWaiting())
  );
});

self.addEventListener("activate", event => {
  event.waitUntil(
    caches.keys()
      .then(names => Promise.all(
        names
          .filter(name => name.startsWith("huka-pwa-static-") && name !== CACHE_NAME)
          .map(name => caches.delete(name))
      ))
      .then(() => self.clients.claim())
  );
});

self.addEventListener("fetch", event => {
  const request = event.request;
  if (request.method !== "GET") return;

  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return;
  if (!STATIC_FILES.includes(url.pathname)) return;

  event.respondWith(
    caches.match(request).then(cached => cached || fetch(request))
  );
});
