import { v } from "convex/values";
import { mutation, query } from "./_generated/server";
import { getCurrentUser } from "./helpers";

const isPowerPointType = (fileType: string) =>
  fileType === "application/vnd.openxmlformats-officedocument.presentationml.presentation" ||
  fileType === "application/vnd.ms-powerpoint";

/**
 * "Continue where you left off". The reader saves the last page (debounced
 * on the client), and the home screen surfaces the most recent documents.
 */
export const saveProgress = mutation({
  args: {
    documentId: v.id("documents"),
    page: v.number(),
  },
  handler: async (ctx, args) => {
    const me = await getCurrentUser(ctx);
    if (!me) return;
    const page = Math.max(0, Math.floor(args.page));
    const existing = await ctx.db
      .query("readingProgress")
      .withIndex("by_user_document", (q) =>
        q.eq("userId", me._id).eq("documentId", args.documentId),
      )
      .first();
    if (existing) {
      if (existing.page === page) return;
      await ctx.db.patch(existing._id, { page, updatedAt: Date.now() });
    } else {
      await ctx.db.insert("readingProgress", {
        userId: me._id,
        documentId: args.documentId,
        page,
        updatedAt: Date.now(),
      });
    }
  },
});

/** The member's most recent reading positions (docs still live). */
export const myRecent = query({
  args: { limit: v.optional(v.number()) },
  handler: async (ctx, args) => {
    const me = await getCurrentUser(ctx);
    if (!me) return [];
    const rows = await ctx.db
      .query("readingProgress")
      .withIndex("by_user_updated", (q) => q.eq("userId", me._id))
      .collect();
    rows.sort((a, b) => b.updatedAt - a.updatedAt);
    const slice = rows.slice(0, Math.min(args.limit ?? 6, 12));

    const out = await Promise.all(
      slice.map(async (p) => {
        const doc = await ctx.db.get(p.documentId);
        if (!doc || doc.status !== "approved") return null;
        const uploader = await ctx.db.get(doc.uploadedBy);
        const storageUrl = await ctx.storage.getUrl(doc.storageId);
        // Bytes gone (e.g. file deleted directly in the Convex dashboard) →
        // never offer “Continue reading” on an unreadable file.
        if (!storageUrl) return null;
        return {
          doc: {
            ...doc,
            storageUrl: isPowerPointType(doc.fileType) ? null : storageUrl,
            fileMissing: false,
            uploader: uploader
              ? { name: uploader.name ?? "Member", badge: uploader.badge }
              : null,
          },
          page: p.page,
          updatedAt: p.updatedAt,
        };
      }),
    );
    return out.filter((r) => r !== null) as NonNullable<(typeof out)[number]>[];
  },
});