import { v } from "convex/values";
import { mutation, query } from "./_generated/server";
import { getCurrentUser, isAdmin } from "./helpers";

const KIND = v.union(v.literal("course"), v.literal("module"), v.literal("year"));

/**
 * Flexible tagging. Tags are lowercase freeform labels members type while
 * uploading or authoring question banks. The lookup is fuzzy (substring +
 * word-boundary ranking), so loose variants find each other without the
 * admin ever needing to reconcile them. Admins can still promote canonical
 * tags that surface first, and prune noise.
 */
export const searchTags = query({
  args: {
    q: v.string(),
    kind: v.optional(KIND),
    limit: v.optional(v.number()),
  },
  handler: async (ctx, args) => {
    const query = args.q.trim().toLowerCase();
    if (!query) return [];
    const rows = await ctx.db.query("tags").collect();
    const filtered = rows.filter((t) => {
      if (args.kind && t.kind !== args.kind) return false;
      return t.label.includes(query);
    });
    // Rank: canonical first, then starts-with, then substring; usage breaks ties.
    filtered.sort((a, b) => {
      const score = (t: (typeof rows)[number]) => {
        let s = 0;
        if (t.canonical) s += 4;
        if (t.label.startsWith(query)) s += 2;
        if (t.label === query) s += 2;
        return s;
      };
      return score(b) - score(a) || b.usage - a.usage;
    });
    return filtered.slice(0, Math.min(args.limit ?? 10, 20)).map((t) => ({
      label: t.label,
      kind: t.kind,
      canonical: t.canonical,
      usage: t.usage,
    }));
  },
});

/** Record a tag use (freeform). Idempotent — bumps usage on an existing tag. */
export const addTag = mutation({
  args: { label: v.string(), kind: KIND },
  handler: async (ctx, args) => {
    const me = await getCurrentUser(ctx);
    if (!me) throw new Error("Not signed in");
    const label = args.label.trim().toLowerCase().slice(0, 60);
    if (!label) return null;
    const existing = await ctx.db
      .query("tags")
      .withIndex("by_label", (q) => q.eq("label", label))
      .first();
    if (existing) {
      await ctx.db.patch(existing._id, { usage: (existing.usage ?? 0) + 1 });
      return existing._id;
    }
    return await ctx.db.insert("tags", {
      label,
      kind: args.kind,
      canonical: false,
      usage: 1,
      createdAt: Date.now(),
    });
  },
});

/** Admin: full tag index with usage, grouped for curation. */
export const adminListTags = query({
  args: {},
  handler: async (ctx) => {
    const admin = await getCurrentUser(ctx);
    if (!isAdmin(admin)) throw new Error("Admin access required");
    const rows = await ctx.db.query("tags").collect();
    rows.sort((a, b) => b.usage - a.usage || a.label.localeCompare(b.label));
    return rows;
  },
});

/** Admin: promote/demote a tag's canonical status (surface-first in picks). */
export const setTagCanonical = mutation({
  args: { id: v.id("tags"), canonical: v.boolean() },
  handler: async (ctx, args) => {
    const admin = await getCurrentUser(ctx);
    if (!isAdmin(admin)) throw new Error("Admin access required");
    const tag = await ctx.db.get(args.id);
    if (!tag) throw new Error("Tag not found");
    await ctx.db.patch(args.id, { canonical: args.canonical });
  },
});

/** Admin: remove a noisy tag. Documents keep their freeform text. */
export const deleteTag = mutation({
  args: { id: v.id("tags") },
  handler: async (ctx, { id }) => {
    const admin = await getCurrentUser(ctx);
    if (!isAdmin(admin)) throw new Error("Admin access required");
    await ctx.db.delete(id);
  },
});