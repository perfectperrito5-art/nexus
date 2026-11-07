import { v } from "convex/values";
import { mutation, query } from "./_generated/server";
import { getCurrentUser, isAdmin, logActivity } from "./helpers";

const MAX_QUOTE = 2000;
const MAX_NOTE = 2000;

/**
 * Annotation visibility is owner-only by default. Explicitly shared annotations
 * are visible to members reading the same approved document. Legacy records
 * without isShared are private.
 */
export const listForDocument = query({
  args: { documentId: v.id("documents") },
  handler: async (ctx, { documentId }) => {
    const doc = await ctx.db.get(documentId);
    if (!doc || doc.status !== "approved") return [];

    const rows = await ctx.db
      .query("annotations")
      .withIndex("by_document", (q) => q.eq("documentId", documentId))
      .collect();
    const me = await getCurrentUser(ctx);
    if (!me) return [];
    const visibleRows = rows
      .filter((a) => a.kind === "comment" && (a.userId === me._id || a.isShared === true))
      .sort((a, b) => a.createdAt - b.createdAt);
    const withOwner = await Promise.all(
      visibleRows.map(async (a) => {
        const owner = await ctx.db.get(a.userId);
        return {
          ...a,
          ownerName: owner?.name ?? "Former member",
          mine: me !== null && owner?._id === me._id,
        };
      }),
    );
    return withOwner;
  },
});

export const addAnnotation = mutation({
  args: {
    documentId: v.id("documents"),
    kind: v.literal("comment"),
    page: v.number(),
    quote: v.optional(v.string()),
    isShared: v.optional(v.boolean()),
    note: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    const me = await getCurrentUser(ctx);
    if (!me) throw new Error("Not signed in");

    const doc = await ctx.db.get(args.documentId);
    if (!doc || doc.status !== "approved") {
      throw new Error("Document not available");
    }
    if (!Number.isInteger(args.page) || args.page < 0) {
      throw new Error("Invalid page");
    }

    const quote = (args.quote ?? "").trim().slice(0, MAX_QUOTE);
    const note = (args.note ?? "").trim().slice(0, MAX_NOTE);
    if (args.kind === "comment" && !note) {
      throw new Error("Write a note before adding a comment");
    }
    const now = Date.now();
    const id = await ctx.db.insert("annotations", {
      documentId: args.documentId,
      userId: me._id,
      kind: "comment",
      page: args.page,
      quote: quote || undefined,
      isShared: args.isShared === true,
      note: note || undefined,
      createdAt: now,
      updatedAt: now,
    });
    return await ctx.db.get(id);
  },
});

export const updateAnnotation = mutation({
  args: {
    id: v.id("annotations"),
    note: v.optional(v.string()),
    isShared: v.optional(v.boolean()),
  },
  handler: async (ctx, args) => {
    const me = await getCurrentUser(ctx);
    if (!me) throw new Error("Not signed in");
    const ann = await ctx.db.get(args.id);
    if (!ann) throw new Error("Annotation not found");
    if (ann.userId !== me._id && !isAdmin(me)) {
      throw new Error("Only the author can edit this annotation");
    }

    const patch: Record<string, unknown> = { updatedAt: Date.now() };
    if (args.note !== undefined) {
      patch.note = args.note.trim().slice(0, MAX_NOTE) || undefined;
    }
    if (args.isShared !== undefined) patch.isShared = args.isShared;
    await ctx.db.patch(args.id, patch);
    return await ctx.db.get(args.id);
  },
});

export const deleteAnnotation = mutation({
  args: { id: v.id("annotations") },
  handler: async (ctx, { id }) => {
    const me = await getCurrentUser(ctx);
    if (!me) throw new Error("Not signed in");
    const ann = await ctx.db.get(id);
    if (!ann) throw new Error("Annotation not found");
    if (ann.userId !== me._id && !isAdmin(me)) {
      throw new Error("Only the author can delete this annotation");
    }
    await ctx.db.delete(id);
    await logActivity(ctx, { type: "annotation", userId: me._id, meta: "deleted" });
  },
});