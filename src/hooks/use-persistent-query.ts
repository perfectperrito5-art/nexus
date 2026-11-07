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

type QueryRef = FunctionReference<"query", "public">;

interface Snapshot<Q extends QueryRef> {
  k: string;
  v: FunctionReturnType<Q> | null;
}

/**
 * A reactive Convex query that also remembers its last result on this
 * device. While the browser is offline (or the query is still resolving)
 * the hook serves the most recent snapshot for *exactly these arguments*,
 * so the app always shows what the member last saw — without ever flashing
 * results that belong to a different query (e.g. an older search term).
 * Live data keeps flowing through Convex as usual.
 */
export function usePersistentQuery<Q extends QueryRef>(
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

  // In-memory snapshot + the key it belongs to. Guarding by key means a
  // freshly changed query never shows another query's cached data, not even
  // for the one render before the key sync would have run in an effect.
  const [snap, setSnap] = useState<Snapshot<Q>>(() => ({
    k: fullKey,
    v: getDataSnapshot<FunctionReturnType<Q>>(fullKey),
  }));

  // Keep the in-memory snapshot in step with the live result and with key
  // changes (per-user keys, doc ids, search filters…). This runs during
  // render and is guarded by equality, so it converges immediately — the
  // pattern React recommends for state derived from props/query results
  // instead of setting state synchronously inside an effect.
  if (live !== undefined) {
    if (snap.k !== fullKey || snap.v !== live) {
      setSnap({ k: fullKey, v: live });
    }
  } else if (snap.k !== fullKey) {
    setSnap({ k: fullKey, v: getDataSnapshot<FunctionReturnType<Q>>(fullKey) });
  }

  // Persist live results to the snapshot store as they arrive so the
  // snapshot is always current (external storage writes only — no state
  // updates here). Search pages create a snapshot per filter combination,
  // so keep each family bounded and localStorage never fills up.
  useEffect(() => {
    if (live !== undefined) {
      // Snapshot pruning is only needed when data actually changed on disk.
      // This avoids repeated localStorage key scans on identical reactive updates.
      if (saveDataSnapshot(fullKey, live)) {
        pruneDataSnapshots(snapKey, fullKey, 12);
      }
    }
  }, [live, fullKey, snapKey]);

  if (live !== undefined) return live;
  const stored = snap.k === fullKey ? snap.v : null;
  if (stored !== null) return stored;
  // Offline with no matching snapshot in state: read the freshest copy from
  // the snapshot store — exact args first, then the caller's broad key
  // (e.g. "search-results") so there is still something to browse.
  if (!online) {
    return (
      getDataSnapshot<FunctionReturnType<Q>>(fullKey) ??
      getDataSnapshot<FunctionReturnType<Q>>(snapKey) ??
      undefined
    );
  }
  return undefined;
}
