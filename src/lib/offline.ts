/**
 * Offline study cache. Saving a document to the Library automatically
 * downloads its complete content (while online) into the browser's Cache API.
 * When the member opens it later — with zero data — the viewer serves it here.
 */
const DOC_CACHE = "nexus-docs-v1";
const RECENT_PAGE_CACHE = "nexus-recent-pages-v1";
const MAX_RECENT_PAGES_PER_USER = 24;
const MAX_RECENT_PAGE_BYTES_PER_USER = 48 * 1024 * 1024;
const MAX_SINGLE_RECENT_PAGE_BYTES = 48 * 1024 * 1024;

function cacheAvailable() {
  return typeof caches !== "undefined";
}

async function recentPageCacheKey(userId: string, url: string): Promise<Request> {
  let hash: string;
  try {
    const bytes = new TextEncoder().encode(url);
    const digest = await crypto.subtle.digest("SHA-256", bytes);
    hash = Array.from(new Uint8Array(digest), (byte) => byte.toString(16).padStart(2, "0")).join("");
  } catch {
    // FNV-1a fallback for browsers without SubtleCrypto.
    let value = 2166136261;
    for (let i = 0; i < url.length; i++) {
      value ^= url.charCodeAt(i);
      value = Math.imul(value, 16777619);
    }
    hash = (value >>> 0).toString(16);
  }
  return new Request(
    `${location.origin}/__nexus_recent__/${encodeURIComponent(userId)}/${hash}`,
  );
}

/**
 * Keep recently viewed page bytes separately from explicit offline saves.
 * Entries are isolated per account and bounded, so simply reading documents
 * cannot grow browser storage without limit.
 */
export async function cacheRecentDocPage(
  userId: string,
  url: string,
  blob: Blob,
): Promise<void> {
  if (!cacheAvailable() || !userId || !url || blob.size > MAX_SINGLE_RECENT_PAGE_BYTES) return;
  try {
    const cache = await caches.open(RECENT_PAGE_CACHE);
    const key = await recentPageCacheKey(userId, url);
    // Reinsert to refresh insertion order, which is used for oldest-first eviction.
    await cache.delete(key);
    await cache.put(key, new Response(blob, {
      headers: {
        "Content-Type": blob.type || "application/octet-stream",
        "X-Nexus-Cache-Bytes": String(blob.size),
      },
    }));
    const prefix = `${location.origin}/__nexus_recent__/${encodeURIComponent(userId)}/`;
    const keys = (await cache.keys()).filter((request) => request.url.startsWith(prefix));
    let totalBytes = 0;
    const sizes = await Promise.all(keys.map(async (request) => {
      const response = await cache.match(request);
      return Number(response?.headers.get("X-Nexus-Cache-Bytes") ?? 0);
    }));
    totalBytes = sizes.reduce((sum, size) => sum + size, 0);
    let removeCount = 0;
    while (
      removeCount < keys.length &&
      (keys.length - removeCount > MAX_RECENT_PAGES_PER_USER ||
        totalBytes > MAX_RECENT_PAGE_BYTES_PER_USER)
    ) {
      totalBytes -= sizes[removeCount] ?? 0;
      await cache.delete(keys[removeCount]);
      removeCount++;
    }
  } catch {
    // Automatic page caching is best-effort and must never interrupt reading.
  }
}

/** Read a recently visited page without requiring the network. */
export async function isRecentDocPageCached(
  userId: string,
  url: string,
): Promise<boolean> {
  if (!cacheAvailable() || !userId || !url) return false;
  try {
    const cache = await caches.open(RECENT_PAGE_CACHE);
    const key = await recentPageCacheKey(userId, url);
    return (await cache.match(key)) !== undefined;
  } catch {
    return false;
  }
}

export async function getRecentDocPageBlob(
  userId: string,
  url: string,
): Promise<Blob | null> {
  if (!cacheAvailable() || !userId || !url) return null;
  try {
    const cache = await caches.open(RECENT_PAGE_CACHE);
    const key = await recentPageCacheKey(userId, url);
    const response = await cache.match(key);
    if (!response) return null;
    const blob = await response.blob();
    // Refresh insertion order so a page read offline is less likely to be evicted.
    await cache.delete(key);
    await cache.put(key, new Response(blob, {
      headers: {
        "Content-Type": blob.type || "application/octet-stream",
        "X-Nexus-Cache-Bytes": String(blob.size),
      },
    }));
    return blob;
  } catch {
    return null;
  }
}

export async function cacheDocOffline(url: string): Promise<boolean> {
  if (!cacheAvailable()) return false;
  try {
    const response = await fetch(url);
    if (!response.ok || response.redirected || response.type === "opaque" || response.type === "opaqueredirect") return false;
    const cache = await caches.open(DOC_CACHE);
    await cache.put(url, response);
    return true;
  } catch {
    return false;
  }
}

// Coalesce concurrent requests to cache the same complete document. This
// prevents repeated opens and save transitions from downloading duplicate blobs.
const pendingDocCacheJobs = new Map<string, Promise<boolean>>();

/** Cache every page of a document (photo documents have several blobs). */
export function cacheDocUrls(urls: string[]): Promise<boolean> {
  const uniqueUrls = Array.from(new Set(urls.filter(Boolean)));
  if (!cacheAvailable() || uniqueUrls.length === 0) return Promise.resolve(false);

  const jobKey = [...uniqueUrls].sort().join("\n");
  const pending = pendingDocCacheJobs.get(jobKey);
  if (pending) return pending;

  const job = (async () => {
    try {
      const cache = await caches.open(DOC_CACHE);
      // Bounded concurrency avoids opening dozens of simultaneous requests
      // for scanned documents and keeps the reader responsive.
      const concurrency = 3;
      let complete = true;
      for (let i = 0; i < uniqueUrls.length; i += concurrency) {
        const batch = uniqueUrls.slice(i, i + concurrency);
        await Promise.all(
          batch.map(async (url) => {
            if (await cache.match(url)) return;
            const response = await fetch(url);
            if (response.ok && !response.redirected && response.type !== "opaque" && response.type !== "opaqueredirect") {
              await cache.put(url, response);
            } else {
              complete = false;
            }
          }),
        );
      }
      return complete;
    } catch {
      return false;
    }
  })();

  pendingDocCacheJobs.set(jobKey, job);
  void job.finally(() => {
    if (pendingDocCacheJobs.get(jobKey) === job) pendingDocCacheJobs.delete(jobKey);
  }).catch(() => {
    // The caller receives the original promise result.
  });
  return job;
}

/** Check that every required page is present before marking a document offline-ready. */
export async function areDocUrlsCached(urls: string[]): Promise<boolean> {
  if (!cacheAvailable() || urls.length === 0) return false;
  try {
    const cache = await caches.open(DOC_CACHE);
    // Avoid issuing hundreds of Cache.match operations at once for large scans.
    const batchSize = 12;
    for (let i = 0; i < urls.length; i += batchSize) {
      const batch = urls.slice(i, i + batchSize);
      const results = await Promise.all(batch.map((url) => cache.match(url)));
      if (!results.every(Boolean)) return false;
    }
    return true;
  } catch {
    return false;
  }
}

/** Remove every cached page belonging to a document. */
export async function dropDocUrls(urls: string[]): Promise<void> {
  if (!cacheAvailable() || urls.length === 0) return;
  try {
    // Wait for any in-flight save of this document before deleting. Otherwise
    // a late download could repopulate the cache after the user removes it.
    const targets = new Set(urls);
    const pending = Array.from(pendingDocCacheJobs.entries())
      .filter(([key]) => key.split("\n").some((url) => targets.has(url)))
      .map(([, job]) => job.catch(() => false));
    await Promise.all(pending);
    const cache = await caches.open(DOC_CACHE);
    await Promise.all(urls.map((url) => cache.delete(url)));
  } catch {
    // Best-effort cleanup; stale cache entries can be reclaimed later.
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

/* =====================================================================
 * Question banks — offline copies.
 *
 * Banks are pure data (no blobs), so "Save for offline" writes the bank's
 * whole payload — title, questions, answers — under its own key. Opening a
 * saved bank with no connection reads it straight back, the same way a
 * cached document reads back from the Cache API above.
 * ===================================================================== */

const BANK_OFFLINE_PREFIX = "nexus:bank-offline:v1:";

/** Persist a bank's full payload so it can be read with zero data. */
export function saveBankOffline(bankId: string, value: unknown): boolean {
  const s = storage();
  if (!s) return false;
  try {
    s.setItem(BANK_OFFLINE_PREFIX + bankId, JSON.stringify(value));
    return true;
  } catch {
    return false;
  }
}

/** Remove a bank's offline copy. */
export function dropBankOffline(bankId: string): void {
  const s = storage();
  if (!s) return;
  try {
    s.removeItem(BANK_OFFLINE_PREFIX + bankId);
  } catch {
    // ignore
  }
}

/** Is this bank saved for offline on this device? */
export function isBankCachedOffline(bankId: string): boolean {
  const s = storage();
  if (!s || !bankId) return false;
  try {
    return s.getItem(BANK_OFFLINE_PREFIX + bankId) !== null;
  } catch {
    return false;
  }
}

/** Read a bank's offline copy, or null when it was never saved. */
export function getBankOffline<T>(bankId: string): T | null {
  const s = storage();
  if (!s || !bankId) return null;
  try {
    const raw = s.getItem(BANK_OFFLINE_PREFIX + bankId);
    return raw ? (JSON.parse(raw) as T) : null;
  } catch {
    return null;
  }
}

/* =====================================================================
 * Latest-data snapshots.
 *
 * The app is Convex-backed, so without a connection nothing renders. To
 * let members "enter Nexus" with zero data and still see what they last
 * saw online, every key page writes a small JSON snapshot of its query
 * results to localStorage as they arrive. When the device is offline the
 * pages read those snapshots instead of waiting on the (unreachable)
 * server. Documents themselves are never snapshotted — only metadata —
 * and are only readable offline when the member saved them to their Library
 * (Cache API above).
 * ===================================================================== */

const SNAP_PREFIX = "nexus:snap:v1:";
const LAST_USER_KEY = "nexus:snap:v1:last-user-id";

function storage() {
  try {
    return typeof localStorage !== "undefined" ? localStorage : null;
  } catch {
    return null;
  }
}

// Reuse serialization when Convex returns the same object instance, and avoid
// synchronous localStorage writes when a snapshot's contents have not changed.
const snapshotJsonByObject = new WeakMap<object, string>();
const snapshotJsonByKey = new Map<string, string>();
// Cache parsed snapshots in memory so offline React renders do not repeatedly
// parse the same localStorage payload on the main thread.
const snapshotValueByKey = new Map<string, unknown>();

/** Persist a snapshot of live query data (best-effort, size-capped).
 * Returns true only when the stored snapshot changed. */
export function saveDataSnapshot(key: string, value: unknown): boolean {
  const s = storage();
  if (!s) return false;
  try {
    let raw: string;
    if (value !== null && typeof value === "object") {
      raw = snapshotJsonByObject.get(value as object) ?? "";
      if (!raw) {
        const serialized = JSON.stringify(value);
        if (serialized === undefined) return false;
        raw = serialized;
        snapshotJsonByObject.set(value as object, raw);
      }
    } else {
      const serialized = JSON.stringify(value);
      if (serialized === undefined) return false;
      raw = serialized;
    }
    if (raw.length > 800_000) return false; // keep snapshots tiny; skip huge payloads

    const known = snapshotJsonByKey.get(key);
    if (known === raw) {
      snapshotValueByKey.set(key, value);
      return false;
    }
    const storageKey = SNAP_PREFIX + key;
    const existing = s.getItem(storageKey);
    if (existing === raw) {
      snapshotJsonByKey.set(key, raw);
      snapshotValueByKey.set(key, value);
      return false;
    }

    s.setItem(storageKey, raw);
    snapshotJsonByKey.set(key, raw);
    snapshotValueByKey.set(key, value);
    return true;
  } catch {
    // storage full/unavailable — snapshots are best-effort
    return false;
  }
}

/** Read a previously saved snapshot, or null when absent. */
export function getDataSnapshot<T>(key: string): T | null {
  if (snapshotValueByKey.has(key)) {
    return snapshotValueByKey.get(key) as T;
  }
  const s = storage();
  if (!s) return null;
  try {
    const raw = s.getItem(SNAP_PREFIX + key);
    if (!raw) return null;
    const value = JSON.parse(raw) as T;
    snapshotValueByKey.set(key, value);
    snapshotJsonByKey.set(key, raw);
    return value;
  } catch {
    return null;
  }
}

/** Remove snapshots, optionally limited to a key prefix (e.g. a user id). */
export function clearDataSnapshots(keyPrefix = ""): void {
  const s = storage();
  if (!s) return;
  try {
    const doomed: string[] = [];
    for (let i = 0; i < s.length; i++) {
      const k = s.key(i);
      if (k && k.startsWith(SNAP_PREFIX + keyPrefix)) doomed.push(k);
    }
    doomed.forEach((k) => {
      s.removeItem(k);
      const logicalKey = k.slice(SNAP_PREFIX.length);
      snapshotJsonByKey.delete(logicalKey);
      snapshotValueByKey.delete(logicalKey);
    });
  } catch {
    // ignore
  }
}

/**
 * Keep a logical snapshot family (e.g. one Search result set per filter
 * combination) from growing forever: delete every key under `keyPrefix`
 * except `keepKey`, keeping at most `maxTotal` entries total.
 */
export function pruneDataSnapshots(
  keyPrefix: string,
  keepKey: string,
  maxTotal: number,
): void {
  const s = storage();
  if (!s) return;
  try {
    const fullPrefix = SNAP_PREFIX + keyPrefix;
    const all: string[] = [];
    for (let i = 0; i < s.length; i++) {
      const k = s.key(i);
      if (k && k.startsWith(fullPrefix)) all.push(k);
    }
    const doomed = all
      .filter((k) => k !== keepKey)
      .sort() // oldest first by lexical key suffix is arbitrary, but stable
      .slice(0, Math.max(all.length - maxTotal, 0));
    doomed.forEach((k) => {
      s.removeItem(k);
      const logicalKey = k.slice(SNAP_PREFIX.length);
      snapshotJsonByKey.delete(logicalKey);
      snapshotValueByKey.delete(logicalKey);
    });
  } catch {
    // ignore
  }
}

/** Remember who was signed in last, so offline boots can restore them. */
export function saveLastUserId(id: string): void {
  const s = storage();
  if (!s) return;
  try {
    s.setItem(LAST_USER_KEY, id);
  } catch {
    // ignore
  }
}

export function getLastUserId(): string | null {
  const s = storage();
  if (!s) return null;
  try {
    return s.getItem(LAST_USER_KEY);
  } catch {
    return null;
  }
}

/** Wipe every snapshot (called on sign-out for privacy). */
export function clearAllSnapshots(): void {
  clearDataSnapshots();
  const s = storage();
  if (!s) return;
  try {
    s.removeItem(LAST_USER_KEY);
  } catch {
    // ignore
  }
}