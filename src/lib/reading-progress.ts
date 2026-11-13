/**
 * Local-first reading progress.
 *
 * IndexedDB keeps the small amount of state needed to resume reading even
 * when the browser closes before Convex receives the latest position.
 * Convex remains the cross-device source of truth.
 */
const DB_NAME = "nexus-reading-memory";
const DB_VERSION = 1;
const STORE_NAME = "positions";
const FALLBACK_PREFIX = "nexus:reading-position:v1:";

export interface ReadingPosition {
  userId: string;
  documentId: string;
  page: number;
  updatedAt: number;
  syncedAt?: number;
}

function storageKey(userId: string, documentId: string) {
  return `${userId}:${documentId}`;
}

function openDatabase(): Promise<IDBDatabase | null> {
  if (typeof indexedDB === "undefined") return Promise.resolve(null);
  return new Promise((resolve) => {
    try {
      const request = indexedDB.open(DB_NAME, DB_VERSION);
      request.onupgradeneeded = () => {
        const db = request.result;
        if (!db.objectStoreNames.contains(STORE_NAME)) {
          const store = db.createObjectStore(STORE_NAME, { keyPath: "key" });
          store.createIndex("by_user_updated", ["userId", "updatedAt"]);
        }
      };
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => resolve(null);
      request.onblocked = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
}

function fallbackWrite(position: ReadingPosition): boolean {
  try {
    localStorage.setItem(
      FALLBACK_PREFIX + storageKey(position.userId, position.documentId),
      JSON.stringify(position),
    );
    return true;
  } catch {
    return false;
  }
}

export async function saveLocalReadingPosition(
  position: ReadingPosition,
): Promise<boolean> {
  const normalized = { ...position, page: Math.max(0, Math.floor(position.page)) };
  const db = await openDatabase();
  if (!db) return fallbackWrite(normalized);

  return new Promise((resolve) => {
    try {
      const tx = db.transaction(STORE_NAME, "readwrite");
      tx.objectStore(STORE_NAME).put({
        ...normalized,
        key: storageKey(normalized.userId, normalized.documentId),
      });
      tx.oncomplete = () => {
        db.close();
        resolve(true);
      };
      tx.onerror = tx.onabort = () => {
        db.close();
        resolve(fallbackWrite(normalized));
      };
    } catch {
      db.close();
      resolve(fallbackWrite(normalized));
    }
  });
}

export async function getLocalReadingPosition(
  userId: string,
  documentId: string,
): Promise<ReadingPosition | null> {
  const db = await openDatabase();
  if (db) {
    const value = await new Promise<ReadingPosition | null>((resolve) => {
      try {
        const tx = db.transaction(STORE_NAME, "readonly");
        const request = tx.objectStore(STORE_NAME).get(storageKey(userId, documentId));
        request.onsuccess = () => resolve(request.result ?? null);
        request.onerror = () => resolve(null);
        tx.oncomplete = () => db.close();
      } catch {
        db.close();
        resolve(null);
      }
    });
    if (value) return value;
  }

  try {
    const raw = localStorage.getItem(
      FALLBACK_PREFIX + storageKey(userId, documentId),
    );
    return raw ? (JSON.parse(raw) as ReadingPosition) : null;
  } catch {
    return null;
  }
}

export async function getPendingReadingPositions(
  userId: string,
): Promise<ReadingPosition[]> {
  const db = await openDatabase();
  if (db) {
    const values = await new Promise<ReadingPosition[]>((resolve) => {
      try {
        const tx = db.transaction(STORE_NAME, "readonly");
        const request = tx.objectStore(STORE_NAME).getAll();
        request.onsuccess = () =>
          resolve(
            (request.result as Array<ReadingPosition & { key: string }>).filter(
              (row) => row.userId === userId && !row.syncedAt,
            ),
          );
        request.onerror = () => resolve([]);
        tx.oncomplete = () => db.close();
      } catch {
        db.close();
        resolve([]);
      }
    });
    if (values.length) return values;
  }

  try {
    const rows: ReadingPosition[] = [];
    for (let i = 0; i < localStorage.length; i++) {
      const key = localStorage.key(i);
      if (!key?.startsWith(FALLBACK_PREFIX)) continue;
      const row = JSON.parse(localStorage.getItem(key) ?? "null") as ReadingPosition | null;
      if (row?.userId === userId && !row.syncedAt) rows.push(row);
    }
    return rows;
  } catch {
    return [];
  }
}

export async function markReadingPositionSynced(
  userId: string,
  documentId: string,
  syncedAt = Date.now(),
  expectedPage?: number,
): Promise<void> {
  const db = await openDatabase();
  if (db) {
    await new Promise<void>((resolve) => {
      try {
        const tx = db.transaction(STORE_NAME, "readwrite");
        const store = tx.objectStore(STORE_NAME);
        const key = storageKey(userId, documentId);
        const request = store.get(key);
        request.onsuccess = () => {
          if (
            request.result &&
            (expectedPage === undefined || request.result.page === expectedPage)
          ) {
            store.put({ ...request.result, syncedAt });
          }
        };
        tx.oncomplete = () => {
          db.close();
          resolve();
        };
        tx.onerror = tx.onabort = () => {
          db.close();
          resolve();
        };
      } catch {
        db.close();
        resolve();
      }
    });
  }

  try {
    const key = FALLBACK_PREFIX + storageKey(userId, documentId);
    const raw = localStorage.getItem(key);
    if (raw) {
      const row = JSON.parse(raw) as ReadingPosition;
      if (expectedPage === undefined || row.page === expectedPage) {
        localStorage.setItem(key, JSON.stringify({ ...row, syncedAt }));
      }
    }
  } catch {
    // Local progress remains available even if sync metadata cannot be written.
  }
}
