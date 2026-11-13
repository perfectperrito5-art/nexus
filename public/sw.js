/* Nexus service worker
 * - App shell: precache + stale-while-revalidate for same-origin assets
 * - Offline documents: serves blobs the user saved from the "nexus-docs"
 *   cache (written client-side when a member taps "Save for offline")
 * - Navigations: network-first with cache fallback so the app still opens
 *   without data.
 */
const APP_CACHE = "nexus-app-v2";
const DOC_CACHE = "nexus-docs-v1";
const RECENT_PAGE_CACHE = "nexus-recent-pages-v1";

self.addEventListener("install", (event) => {
  event.waitUntil(
    caches
      .open(APP_CACHE)
      .then((cache) =>
        cache.addAll([
          "/",
          "/index.html",
          "/manifest.webmanifest",
          "/favicon.svg",
          "/icon-192.png",
        ]),
      )
      .then(() => self.skipWaiting()),
  );
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(
          keys
            .filter((k) => k !== APP_CACHE && k !== DOC_CACHE && k !== RECENT_PAGE_CACHE)
            .map((k) => caches.delete(k)),
        ),
      )
      .then(() => self.clients.claim()),
  );
});

self.addEventListener("fetch", (event) => {
  const { request } = event;
  const url = new URL(request.url);

  // Page navigations: try the network, fall back to the cached shell.
  if (request.mode === "navigate") {
    event.respondWith(
      fetch(request)
        .then((response) => {
          const copy = response.clone();
          caches.open(APP_CACHE).then((cache) => cache.put("/index.html", copy));
          return response;
        })
        .catch(() => caches.match("/index.html")),
    );
    return;
  }

  if (request.method !== "GET") return;

  // Never cache or intercept Vite's development modules. These URLs are
  // generated dynamically by the dev server; stale service-worker responses
  // can turn optimizer restarts (504s) into a blank app.
  if (
    url.origin === self.location.origin &&
    (
      url.pathname.startsWith("/node_modules/.vite/") ||
      url.pathname.startsWith("/@vite/") ||
      url.pathname.startsWith("/@id/") ||
      url.pathname.startsWith("/@fs/") ||
      url.pathname.startsWith("/src/")
    )
  ) {
    return;
  }

  // Same-origin assets (JS, CSS, images): stale-while-revalidate.
  if (url.origin === self.location.origin) {
    event.respondWith(
      caches.match(request).then((cached) => {
        const network = fetch(request)
          .then((response) => {
            if (response.ok) {
              const copy = response.clone();
              caches.open(APP_CACHE).then((cache) => cache.put(request, copy));
            }
            return response;
          })
          .catch(() => cached);
        return cached || network;
      }),
    );
    return;
  }

  // Cross-origin document blobs (Convex storage): offline cache first,
  // then network.
  event.respondWith(
    caches
      .open(DOC_CACHE)
      .then((cache) =>
        cache.match(request).then((cached) => cached || fetch(request)),
      ),
  );
});

/* ===== Web Push — OS-level notifications when Nexus is closed ===== */

self.addEventListener("push", (event) => {
  let data = {};
  try {
    data = event.data ? event.data.json() : {};
  } catch {
    data = { title: "Nexus", body: event.data ? event.data.text() : "" };
  }
  const title = data.title || "Nexus";
  const options = {
    body: data.body || "",
    icon: "/icon-192.png",
    badge: "/icon-192.png",
    tag: data.link || "nexus",
    data: { link: data.link || "/" },
  };
  event.waitUntil(self.registration.showNotification(title, options));
});

self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  const target = event.notification.data?.link || "/";
  event.waitUntil(
    self.clients.matchAll({ type: "window", includeUncontrolled: true }).then((clients) => {
      // Focus an open Nexus window if one exists; otherwise open a new one.
      for (const client of clients) {
        if ("focus" in client) {
          client.postMessage({ type: "nexus:navigate", link: target });
          return client.focus();
        }
      }
      return self.clients.openWindow(target);
    }),
  );
});