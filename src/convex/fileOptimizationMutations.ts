import { internalMutationGeneric } from "convex/server";
import { v } from "convex/values";

export const deleteStorageDoc = internalMutationGeneric({
  args: { storageId: v.id("_storage") },
  handler: async (ctx, { storageId }) => {
    await ctx.db.delete(storageId);
  },
});
