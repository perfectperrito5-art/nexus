import { internalQueryGeneric } from "convex/server";
import { v } from "convex/values";
import { getCurrentUser } from "./helpers";

export const getCurrentUserRecord = internalQueryGeneric({
  args: {},
  handler: async (ctx) => {
    return await getCurrentUser(ctx);
  },
});

export const getStagedUploadRow = internalQueryGeneric({
  args: { storageId: v.id("_storage") },
  handler: async (ctx, { storageId }) => {
    const row = await ctx.db
      .query("stagedUploads")
      .withIndex("by_storage", (q) => q.eq("storageId", storageId))
      .first();
    return row ? { _id: row._id, userId: row.userId } : null;
  },
});

export const readStorageMetadata = internalQueryGeneric({
  args: { storageId: v.id("_storage") },
  handler: async (ctx, { storageId }) => {
    return await ctx.storage.getMetadata(storageId);
  },
});

export const readStorageUrl = internalQueryGeneric({
  args: { storageId: v.id("_storage") },
  handler: async (ctx, { storageId }) => {
    return await ctx.storage.getUrl(storageId);
  },
});
