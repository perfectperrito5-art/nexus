/* Nexus service worker
 * - App shell: install a verified shell before activating an update.
 * - Offline documents: preserve the separate saved-document cache.
 * - Navigations: return only clean, non-redirected responses to Chrome.
 */
const APP_CACHE = "nexus-app-v5";
const APP_CACHE_PREFIX = "nexus-app-";
const DOC_CACHE = "nexus-docs-v1";
const RECENT_PAGE_CACHE = "nexus-recent-pages-v1";
const SHELL_PATH = "/index.html";

async function fetchCleanResponse(input, init = {}) {
  // Follow hosting/CDN redirects ourselves, then fetch the final URL directly.
  // Returning a Response whose redirected flag is true from respondWith() can
  // fail Chrome navigations when the intercepted request uses redirect: manual.
  const first = await fetch(input, { ...init, redirect: "follow", cache: "no-store" });
  if (!first.redirected) return first;

  const finalUrl = new URL(first.url);
  const requestUrl = new URL(typeof input === "string" ? input : input.url, self.location.origin);

  // App-shell redirects must remain on this origin. Cross-origin document
  // redirects are allowed, but are fetched directly before being returned.
  if (requestUrl.origin === self.location.origin && finalUrl.origin !== self.location.origin) {
    throw new Error("App shell redirected outside its origin");
  }

  return fetch(finalUrl.href, {
    ...init,
    redirect: "error",
    cache: "no-store",
  });
}

function isCacheableResponse(response) {
  return Boolean(
    response &&
    response.ok &&
    !response.redirected &&
    response.type !== "opaque" &&
    response.type !== "opaqueredirect"
  );
}

async function fetchAndCache(cache, url, required = false) {
  try {
    const response = await fetchCleanResponse(url, { credentials: "same-origin" });
    if (!isCacheableResponse(response)) {
      if (required) throw new Error(`Unable to cache required app-shell resource: ${url}`);
      return;
    }
    await cache.put(url, response.clone());
  } catch (error) {
    if (required) throw error;
    // Optional icons must not prevent an otherwise valid app-shell update.
  }
}

self.addEventListener("install", (event) => {
  event.waitUntil((async () => {
    // Use a new versioned cache. The currently active worker's cache remains
    // untouched unless this complete installation succeeds.
    const cache = await caches.open(APP_CACHE);
    try {
      await fetchAndCache(cache, SHELL_PATH, true);
      await Promise.all([
        fetchAndCache(cache, "/manifest.webmanifest", true),
        fetchAndCache(cache, "/favicon.svg"),
        fetchAndCache(cache, "/icon-192.png"),
      ]);
      await self.skipWaiting();
    } catch (error) {
      // Remove only the incomplete new cache. Keep the last active shell.
      await caches.delete(APP_CACHE);
      throw error;
    }
  })());
});

self.addEventListener("activate", (event) => {
  event.waitUntil((async () => {
    const newCache = await caches.open(APP_CACHE);
    const shell = await newCache.match(SHELL_PATH);

    // Never retire a previous app shell unless the replacement is present
    // and verified. A failed update therefore cannot erase the working shell.
    if (!isCacheableResponse(shell)) return;

    const keys = await caches.keys();
    await Promise.all(keys
      .filter((key) =>
        key.startsWith(APP_CACHE_PREFIX) &&
        key !== APP_CACHE
      )
      .map((key) => caches.delete(key)));

    await self.clients.claim();
  })());
});

self.addEventListener("fetch", (event) => {
  const { request } = event;
  const url = new URL(request.url);

  if (request.method !== "GET") return;

  // Navigation: use the last verified shell first. Refresh it in the
  // background, but never replace it with a redirect or failed response.
  if (request.mode === "navigate") {
    // Register background work synchronously while the FetchEvent is active.
    const refresh = caches.open(APP_CACHE).then(async (cache) => {
      const response = await fetchCleanResponse(SHELL_PATH, {
        credentials: "same-origin",
      });
      if (isCacheableResponse(response)) {
        await cache.put(SHELL_PATH, response.clone());
      }
    }).catch(() => {
      // Keep the last known-good shell when the network or redirect fails.
    });
    event.waitUntil(refresh);

    event.respondWith((async () => {
      const cache = await caches.open(APP_CACHE);
      let shell = await cache.match(SHELL_PATH);

      if (shell && !isCacheableResponse(shell)) {
        await cache.delete(SHELL_PATH);
        shell = undefined;
      }
      if (shell) return shell;

      try {
        const response = await fetchCleanResponse(request.url, {
          credentials: "same-origin",
        });
        if (isCacheableResponse(response)) {
          await cache.put(SHELL_PATH, response.clone());
        }
        return response;
      } catch {
        const fallback = await cache.match(SHELL_PATH);
        return isCacheableResponse(fallback) ? fallback : Response.error();
      }
    })());
    return;
  }

  // Never cache or intercept Vite development modules.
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

  if (url.origin === self.location.origin) {
    // Revalidate in the background; waitUntil must be registered before any
    // asynchronous work in the FetchEvent handler.
    const revalidate = fetchCleanResponse(request).then(async (response) => {
      if (isCacheableResponse(response)) {
        const cache = await caches.open(APP_CACHE);
        await cache.put(request, response.clone());
      }
    }).catch(() => {});
    event.waitUntil(revalidate);

    event.respondWith((async () => {
      const cached = await caches.match(request);
      if (isCacheableResponse(cached)) return cached;

      try {
        const response = await fetchCleanResponse(request);
        if (isCacheableResponse(response)) {
          const cache = await caches.open(APP_CACHE);
          await cache.put(request, response.clone());
        }
        return response;
      } catch {
        return Response.error();
      }
    })());
    return;
  }

  // Cross-origin document blobs: serve an existing saved copy first. When
  // online, resolve redirects before returning or storing the response.
  event.respondWith((async () => {
    const cache = await caches.open(DOC_CACHE);
    let cached = await cache.match(request);
    if (cached && !cached.redirected) return cached;
    if (cached?.redirected) {
      await cache.delete(request);
      cached = undefined;
    }

    try {
      const response = await fetchCleanResponse(request);
      if (isCacheableResponse(response)) await cache.put(request, response.clone());
      return response;
    } catch {
      return cached || Response.error();
    }
  })());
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
