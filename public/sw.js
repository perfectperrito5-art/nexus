/* Nexus service worker
 * - App shell: precache + stale-while-revalidate for same-origin assets
 * (Bump APP_CACHE whenever a release must replace the shell already cached
 * on members' devices; activate deletes the previous shell and assets.)
 * - Offline documents: serves blobs saved automatically when a member adds
 *   a document to their Library (stored in the "nexus-docs" cache)
 * - Navigations: cache-first with bounded background shell revalidation.
 */
const APP_CACHE = "nexus-app-v3";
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

  // App navigation is cache-first: a slow or captive connection must
  // never hold the student in front of a blank page. Revalidate only when
  // a cached shell exists, and register the background work synchronously.
  if (request.mode === "navigate") {
    const refreshShell = caches.open(APP_CACHE).then(async (cache) => {
      const cachedShell = await cache.match("/index.html");
      if (!cachedShell) return;
      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), 2_500);
      try {
        const response = await fetch("/index.html", {
          cache: "no-store",
          signal: controller.signal,
        }).catch(() => undefined);
        if (response.ok) await cache.put("/index.html", response);
      } catch {
        // Keep the last known good shell when the network is unavailable.
      } finally {
        clearTimeout(timeout);
      }
    });
    event.waitUntil(refreshShell);

    event.respondWith(
      caches.open(APP_CACHE).then(async (cache) => {
        const cachedShell = await cache.match("/index.html");
        if (cachedShell) return cachedShell;

        // First-ever visit has no offline shell yet; use the network once
        // and seed the cache for subsequent offline launches.
        const response = await fetch(request);
        if (response.ok) await cache.put("/index.html", response.clone());
        return response;
      }).catch(async () => {
        const fallback = await caches.match("/index.html");
        return fallback || Response.error();
      }),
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