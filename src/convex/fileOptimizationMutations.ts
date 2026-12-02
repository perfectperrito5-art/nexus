import { internalMutationGeneric } from "convex/server";
import { v } from "convex/values";

export const deleteStorageDoc = internalMutationGeneric({
  args: { storageId: v.id("_storage") },
  handler: async (ctx, { storageId }) => {
    const row = await ctx.db.query("stagedUploads").withIndex("by_storage", (q: any) => q.eq("storageId", storageId)).first();
    if (row) await ctx.db.delete(row._id);
  },
});
