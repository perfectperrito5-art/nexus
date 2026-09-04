import { v } from "convex/values";
import { mutation, query } from "./_generated/server";
import { getCurrentUser, isAdmin, logActivity } from "./helpers";

const MAX_QUOTE = 2000;
const MAX_NOTE = 2000;

/**
 * All annotations a member can see on an approved document. Everyone can see
 * everyone's highlights/comments — it's a shared study hub — but only the
 * author (or an admin) can edit or delete one.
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
    rows.sort((a, b) => a.createdAt - b.createdAt);

    const me = await getCurrentUser(ctx);
    const withOwner = await Promise.all(
      rows.map(async (a) => {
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
    kind: v.union(v.literal("highlight"), v.literal("comment")),
    color: v.optional(v.string()),
    page: v.number(),
    quote: v.optional(v.string()),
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
    if (args.kind === "highlight" && !quote) {
      throw new Error("Select some text to highlight first");
    }
    if (args.kind === "comment" && !note) {
      throw new Error("Write a note before adding a comment");
    }
    if (args.kind === "highlight" && args.color) {
      if (!/^#[0-9a-fA-F]{6}$/.test(args.color)) {
        throw new Error("Invalid highlight color");
      }
    }

    const now = Date.now();
    const id = await ctx.db.insert("annotations", {
      documentId: args.documentId,
      userId: me._id,
      kind: args.kind,
      color: args.kind === "highlight" ? args.color ?? "#fde047" : undefined,
      page: args.page,
      quote: args.kind === "highlight" ? quote : undefined,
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
    color: v.optional(v.string()),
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
    if (args.color !== undefined && ann.kind === "highlight") {
      if (!/^#[0-9a-fA-F]{6}$/.test(args.color)) throw new Error("Invalid color");
      patch.color = args.color;
    }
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