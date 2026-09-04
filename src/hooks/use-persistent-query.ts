import { getDataSnapshot, saveDataSnapshot } from "@/lib/offline";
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
 * device. While the browser is offline (or the query hasn't resolved yet),
 * the hook serves the most recent snapshot so the app still shows the
 * member's latest data. Live data keeps flowing through Convex as usual.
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
  const [snapshot, setSnapshot] = useState<FunctionReturnType<Q> | null>(
    () => getDataSnapshot<FunctionReturnType<Q>>(snapKey),
  );

  // Refresh the snapshot if the key ever changes (per-user keys, doc ids…).
  useEffect(() => {
    setSnapshot(getDataSnapshot<FunctionReturnType<Q>>(snapKey));
  }, [snapKey]);

  // Persist live results as they arrive, so the snapshot is always current.
  useEffect(() => {
    if (live !== undefined) {
      saveDataSnapshot(snapKey, live);
      setSnapshot(live);
    }
  }, [live, snapKey]);

  if (!online) return snapshot ?? undefined;
  return live;
}