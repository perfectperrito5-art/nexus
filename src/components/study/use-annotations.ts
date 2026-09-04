import { api } from "@/convex/_generated/api";
import { useOnline } from "@/hooks/use-online";
import { useMutation, useQuery } from "convex/react";
import { useCallback } from "react";
import type { StudyAnnotation } from "./annotations";

export function useAnnotations(documentId: string) {
  const online = useOnline();
  const annotations = useQuery(api.annotations.listForDocument, {
    documentId: documentId as never,
  });
  const add = useMutation(api.annotations.addAnnotation);
  const update = useMutation(api.annotations.updateAnnotation);
  const remove = useMutation(api.annotations.deleteAnnotation);

  const addHighlight = useCallback(
    async (args: { page: number; quote: string; color: string }) => {
      return await add({
        documentId: documentId as never,
        kind: "highlight",
        page: args.page,
        quote: args.quote,
        color: args.color,
      });
    },
    [add, documentId],
  );

  const addComment = useCallback(
    async (args: { page: number; note: string; quote?: string }) => {
      return await add({
        documentId: documentId as never,
        kind: "comment",
        page: args.page,
        note: args.note,
        quote: args.quote,
      });
    },
    [add, documentId],
  );

  const deleteAnnotation = useCallback(
    async (id: string) => {
      await remove({ id: id as never });
    },
    [remove],
  );

  return {
    annotations: (annotations ?? []) as StudyAnnotation[],
    // Offline the query can't resolve; treat notes as loaded so the reader
    // isn't stuck behind a spinner (annotations sync again when online).
    loaded: annotations !== undefined || !online,
    addHighlight,
    addComment,
    updateAnnotation: update,
    deleteAnnotation,
  };
}