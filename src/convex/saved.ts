import { v } from "convex/values";
import { mutation, query } from "./_generated/server";
import { getCurrentUser, logActivity } from "./helpers";

const isPowerPointType = (fileType: string) =>
  fileType === "application/vnd.openxmlformats-officedocument.presentationml.presentation" ||
  fileType === "application/vnd.ms-powerpoint";

/** Internal converter diagnostics are not part of member-facing library data. */
function withoutPresentationConversionError<T extends { presentationConversionError?: string }>(
  document: T,
): Omit<T, "presentationConversionError"> {
  const safeDocument = { ...document };
  delete safeDocument.presentationConversionError;
  return safeDocument;
}

/** Save a document into the member's personal library. */
export const saveDocument = mutation({
  args: { documentId: v.id("documents") },
  handler: async (ctx, { documentId }) => {
    const me = await getCurrentUser(ctx);
    if (!me) throw new Error("Not signed in");
    if (me.isApproved === false) throw new Error("Account not approved yet");

    const doc = await ctx.db.get(documentId);
    if (!doc || doc.status !== "approved") throw new Error("Document not available");

    const existing = await ctx.db
      .query("savedDocs")
      .withIndex("by_document", (q) => q.eq("documentId", documentId))
      .filter((q) => q.eq(q.field("userId"), me._id))
      .first();
    if (existing) return existing;

    const id = await ctx.db.insert("savedDocs", {
      userId: me._id,
      documentId,
      savedAt: Date.now(),
    });
    await logActivity(ctx, { type: "save", userId: me._id, meta: doc.title });
    return await ctx.db.get(id);
  },
});

/** Remove a document from the member's library (and offline cache). */
export const unsaveDocument = mutation({
  args: { documentId: v.id("documents") },
  handler: async (ctx, { documentId }) => {
    const me = await getCurrentUser(ctx);
    if (!me) throw new Error("Not signed in");
    const existing = await ctx.db
      .query("savedDocs")
      .withIndex("by_document", (q) => q.eq("documentId", documentId))
      .filter((q) => q.eq(q.field("userId"), me._id))
      .first();
    if (existing) {
      await ctx.db.delete(existing._id);
    }
  },
});

/** The member's library: saved docs with storage URLs and uploader info. */
export const myLibrary = query({
  args: {},
  handler: async (ctx) => {
    const me = await getCurrentUser(ctx);
    if (!me) return [];
    const saved = await ctx.db
      .query("savedDocs")
      .withIndex("by_user", (q) => q.eq("userId", me._id))
      .collect();
    saved.sort((a, b) => b.savedAt - a.savedAt);

    const rows = await Promise.all(
      saved.map(async (s) => {
        const doc = await ctx.db.get(s.documentId);
        if (!doc || doc.status !== "approved") return null;
        const uploader = await ctx.db.get(doc.uploadedBy);
        const storageUrl = await ctx.storage.getUrl(doc.storageId);
        // Bytes gone (e.g. file deleted directly in the Convex dashboard) →
        // the document must not appear in the library.
        if (!storageUrl) return null;
        // Every page of a photo document, so “save for offline” from the
        // library caches the whole document, not just the first photo.
        const pageIds =
          Array.isArray(doc.storageIds) && doc.storageIds.length > 0
            ? doc.storageIds
            : [doc.storageId];
        const pageUrls = isPowerPointType(doc.fileType) ? [] : (
          await Promise.all(pageIds.map((s) => ctx.storage.getUrl(s)))
        ).filter((u): u is string => !!u);
        const presentationHasIssue = isPowerPointType(doc.fileType)
          ? Boolean(await ctx.db.query("presentationIssues")
              .withIndex("by_document", (q) => q.eq("documentId", doc._id))
              .first())
          : false;
        // The same save count the search and shelf cards show, so a document
        // does not silently lose that fact when it is shelved in a library.
        const saves = await ctx.db
          .query("savedDocs")
          .withIndex("by_document", (q) => q.eq("documentId", doc._id))
          .collect();
        return {
          ...withoutPresentationConversionError(doc),
          storageUrl: isPowerPointType(doc.fileType) ? null : storageUrl,
          saveCount: saves.length,
          canDownloadOriginalPresentation:
            isPowerPointType(doc.fileType) && doc.allowOriginalPresentationDownload && presentationHasIssue,
          presentationPdfUrl: doc.presentationPdfStorageId ? await ctx.storage.getUrl(doc.presentationPdfStorageId) : null,
          presentationHasIssue,
          pageUrls,
          savedAt: s.savedAt,
          uploader: uploader
            ? {
                name: uploader.name ?? "Member",
                badge: uploader.badge,
                customBadge: uploader.customBadge,
              }
            : null,
        };
      }),
    );
    return rows.filter((r) => r !== null) as NonNullable<(typeof rows)[number]>[];
  },
});

/** Save count for a single document (shown on cards). */
export const saveCount = query({
  args: { documentId: v.id("documents") },
  handler: async (ctx, { documentId }) => {
    const saved = await ctx.db
      .query("savedDocs")
      .withIndex("by_document", (q) => q.eq("documentId", documentId))
      .collect();
    return saved.length;
  },
});