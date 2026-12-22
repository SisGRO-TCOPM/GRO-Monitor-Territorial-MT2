
/* GRO Monitor Territorial MT2 - Service Worker */

const CACHE_NAME = "gro-monitor-mt2-v7";

const APP_FILES = [
  "./",
  "./index.html",
  "./style.css",
  "./app.js",
  "./auth.js",
  "./supabase-config.js",
  "./manifest.webmanifest",
  "./icon.svg"
];

const EXTERNAL_FILES = [
  "https://unpkg.com/leaflet@1.9.4/dist/leaflet.css",
  "https://unpkg.com/leaflet@1.9.4/dist/leaflet.js",
  "https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2"
];

self.addEventListener("install", (event) => {
  event.waitUntil((async () => {
    const cache = await caches.open(CACHE_NAME);

    for (const file of [...APP_FILES, ...EXTERNAL_FILES]) {
      try {
        const response = await fetch(file, {
          cache: "no-cache"
        });

        if (response.ok) {
          await cache.put(file, response);
        }
      } catch (error) {
        console.warn(
          "Não foi possível armazenar:",
          file,
          error
        );
      }
    }

    await self.skipWaiting();
  })());
});

self.addEventListener("activate", (event) => {
  event.waitUntil((async () => {
    const keys = await caches.keys();

    await Promise.all(
      keys
        .filter((key) =>
          key.startsWith("gro-monitor-") &&
          key !== CACHE_NAME
        )
        .map((key) => caches.delete(key))
    );

    await self.clients.claim();
  })());
});

self.addEventListener("fetch", (event) => {
  const request = event.request;

  if (request.method !== "GET") return;

  const url = new URL(request.url);

  const isAppFile =
    url.origin === self.location.origin;

  const isExternalLibrary =
    url.hostname === "unpkg.com" ||
    url.hostname === "cdn.jsdelivr.net";

  if (!isAppFile && !isExternalLibrary) return;

  event.respondWith((async () => {
    const cache = await caches.open(CACHE_NAME);

    try {
      const response = await fetch(request);

      if (response.ok) {
        await cache.put(request, response.clone());
      }

      return response;

    } catch (error) {
      const cached = await cache.match(request, {
        ignoreSearch: true
      });

      if (cached) return cached;

      return Response.error();
    }
  })());
});
