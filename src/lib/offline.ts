/**
 * Offline study cache. "Save for offline" downloads the document blob once
 * (while online) into the browser's Cache API. When the member opens it
 * later — with zero data — the viewer serves it straight from this cache.
 */
const DOC_CACHE = "nexus-docs-v1";

function cacheAvailable() {
  return typeof caches !== "undefined";
}

export async function cacheDocOffline(url: string): Promise<boolean> {
  if (!cacheAvailable()) return false;
  try {
    const response = await fetch(url);
    if (!response.ok) return false;
    const cache = await caches.open(DOC_CACHE);
    await cache.put(url, response);
    return true;
  } catch {
    return false;
  }
}

export async function dropDocOffline(url: string): Promise<void> {
  if (!cacheAvailable()) return;
  try {
    const cache = await caches.open(DOC_CACHE);
    await cache.delete(url);
  } catch {
    // noop
  }
}

export async function isCachedOffline(url: string): Promise<boolean> {
  if (!cacheAvailable() || !url) return false;
  try {
    const cache = await caches.open(DOC_CACHE);
    return (await cache.match(url)) !== undefined;
  } catch {
    return false;
  }
}

/** Returns an object URL for the cached blob, or null if not cached. */
export async function getCachedBlobUrl(url: string): Promise<string | null> {
  if (!cacheAvailable() || !url) return null;
  try {
    const cache = await caches.open(DOC_CACHE);
    const match = await cache.match(url);
    if (!match) return null;
    const blob = await match.blob();
    return URL.createObjectURL(blob);
  } catch {
    return null;
  }
}