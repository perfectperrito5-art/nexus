import { api } from "@/convex/_generated/api";
import { usePersistentQuery } from "@/hooks/use-persistent-query";
import { useOnline } from "@/hooks/use-online";
import { useMutation } from "convex/react";
import { useCallback, useMemo } from "react";
import type { StudyAnnotation } from "./annotations";

/** Stable empty list — never recreate it, or memoized readers re-render. */
const EMPTY: StudyAnnotation[] = [];

export function useAnnotations(documentId: string) {
  const online = useOnline();
  // Snapshot-backed: while offline the member still sees the notes and
  // highlights they last had synced on this device.
  const annotations = usePersistentQuery(
    api.annotations.listForDocument,
    { documentId: documentId as never },
    `ann:${documentId}`,
  );
  const add = useMutation(api.annotations.addAnnotation);
  const update = useMutation(api.annotations.updateAnnotation);
  const remove = useMutation(api.annotations.deleteAnnotation);

  const addHighlight = useCallback(
    async (args: { page: number; quote: string; color: string; anchorStart?: number; anchorEnd?: number }) => {
      if (!online) return; // needs a connection — silently skip while offline
      return await add({
        documentId: documentId as never,
        kind: "highlight",
        page: args.page,
        quote: args.quote,
        color: args.color,
        anchorStart: args.anchorStart,
        anchorEnd: args.anchorEnd,
      });
    },
    [add, documentId, online],
  );

  const addComment = useCallback(
    async (args: { page: number; note: string; quote?: string }) => {
      if (!online) return;
      return await add({
        documentId: documentId as never,
        kind: "comment",
        page: args.page,
        note: args.note,
        quote: args.quote,
      });
    },
    [add, documentId, online],
  );

  const setAnnotationSharing = useCallback(
    async (id: string, isShared: boolean) => {
      if (!online) return;
      await update({ id: id as never, isShared });
    },
    [update, online],
  );

  const deleteAnnotation = useCallback(
    async (id: string) => {
      if (!online) return;
      await remove({ id: id as never });
    },
    [remove, online],
  );

  // Cached annotation snapshots may predate the private-by-default policy.
  // Apply the visibility filter locally too, so stale offline snapshots cannot
  // reveal other members' old private records.
  const visibleAnnotations = useMemo(
    () => ((annotations ?? EMPTY) as StudyAnnotation[]).filter((a) => a.mine || a.isShared === true),
    [annotations],
  );

  return {
    annotations: visibleAnnotations,
    // Offline the query can't resolve live data; treat notes as loaded so
    // the reader isn't stuck behind a spinner (they sync again when online).
    loaded: annotations !== undefined || !online,
    online,
    addHighlight,
    addComment,
    updateAnnotation: update,
    setAnnotationSharing,
    deleteAnnotation,
  };
}
