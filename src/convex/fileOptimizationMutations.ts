import { v } from "convex/values";
import { internalMutationGeneric } from "convex/server";

export const deleteStorageDoc = internalMutationGeneric({
  args: { storageId: v.id("_storage") },
  handler: async (ctx, { storageId }) => {
    const row = await ctx.db.query("stagedUploads").withIndex("by_storage", (q: any) => q.eq("storageId", storageId)).first();
    if (row) await ctx.db.delete(row._id);
  },
});

/**
 * Hand the caller's staging record over to the optimized blob and drop the
 * original one. The optimized bytes must be attached to the same upload the
 * member started, otherwise createDocument cannot prove they own the file.
 * Returns false when the upload is no longer staged for this user, so the
 * caller can fall back to the file the member actually uploaded.
 */
export const transferStagedUpload = internalMutationGeneric({
  args: {
    originalStorageId: v.id("_storage"),
    optimizedStorageId: v.id("_storage"),
    userId: v.id("users"),
  },
  handler: async (ctx, { originalStorageId, optimizedStorageId, userId }) => {
    const original = await ctx.db
      .query("stagedUploads")
      .withIndex("by_storage", (q) => q.eq("storageId", originalStorageId))
      .first();
    if (!original || original.userId !== userId) return false;
    const optimized = await ctx.db.system.get("_storage", optimizedStorageId);
    if (!optimized || optimized.size <= 0) return false;
    await ctx.db.insert("stagedUploads", {
      storageId: optimizedStorageId,
      userId,
      createdAt: Date.now(),
    });
    await ctx.db.delete(original._id);
    try {
      await ctx.storage.delete(originalStorageId);
    } catch {
      // Leftover bytes are swept by the next upload's staged cleanup.
    }
    return true;
  },
});
