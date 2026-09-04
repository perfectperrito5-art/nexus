import {
  getDataSnapshot,
  pruneDataSnapshots,
  saveDataSnapshot,
} from "@/lib/offline";
import { useOnline } from "@/hooks/use-online";
import { useQuery } from "convex/react";
import type {
  FunctionArgs,
  FunctionReference,
  FunctionReturnType,
} from "convex/server";
import { useEffect, useState } from "react";

/**
 * A reactive Convex query that also remembers its last result on this
 * device. While the browser is offline (or the query is still resolving)
 * the hook serves the most recent snapshot for *exactly these arguments*,
 * so the app always shows what the member last saw — without ever flashing
 * results that belong to a different query (e.g. an older search term).
 * Live data keeps flowing through Convex as usual.
 */
export function usePersistentQuery<
  Q extends FunctionReference<"query", "public", any, any>,
>(
  query: Q,
  args: FunctionArgs<Q> | "skip",
  snapKey: string,
): FunctionReturnType<Q> | undefined {
  const live = useQuery(query, args) as FunctionReturnType<Q> | undefined;
  const online = useOnline();
  // Include the serialized args so a snapshot is only ever reused for the
  // query it was saved from.
  const fullKey =
    args === "skip" ? snapKey : `${snapKey}::${JSON.stringify(args ?? {})}`;

  // Snapshot + the key it belongs to. Guarding by key means a freshly
  // changed query never shows another query's cached data even for the one
  // render before the key-sync effect runs.
  const [snap, setSnap] = useState<{ k: string; v: FunctionReturnType<Q> | null }>(
    () => ({ k: fullKey, v: getDataSnapshot<FunctionReturnType<Q>>(fullKey) }),
  );

  // Refresh the snapshot if the key ever changes (per-user keys, doc ids,
  // search filters…).
  useEffect(() => {
    setSnap({ k: fullKey, v: getDataSnapshot<FunctionReturnType<Q>>(fullKey) });
  }, [fullKey]);

  // Persist live results as they arrive, so the snapshot is always current.
  useEffect(() => {
    if (live !== undefined) {
      saveDataSnapshot(fullKey, live);
      // Search pages create a snapshot per filter combination — keep the
      // family bounded so localStorage never fills up.
      pruneDataSnapshots(snapKey, fullKey, 12);
      setSnap({ k: fullKey, v: live });
    }
  }, [live, fullKey]);

  if (live !== undefined) return live;
  const stored = snap.k === fullKey ? snap.v : null;
  if (stored !== null) return stored;
  // Offline with no matching snapshot: fall back to the caller's broad key
  // (e.g. "search-results") so there is still something to browse.
  if (!online) return getDataSnapshot<FunctionReturnType<Q>>(snapKey) ?? undefined;
  return undefined;
}
