import { v } from "convex/values";
import { internalMutation, internalQuery } from "./_generated/server";
import { getCurrentUser } from "./helpers";

const MAX_RAW_UPLOAD_BYTES = 100 * 1024 * 1024;
const ALLOWED_TYPES = new Set([
  "application/pdf",
  "application/msword",
  "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
  "application/vnd.ms-powerpoint",
  "application/vnd.openxmlformats-officedocument.presentationml.presentation",
  "text/plain",
  "text/markdown",
  "text/html",
  "image/jpeg",
  "image/png",
  "image/webp",
  "image/gif",
  "image/bmp",
  "image/heic",
  "image/heif",
]);

export const getStagedSource = internalQuery({
  args: { storageId: v.id("_storage") },
  handler: async (ctx, { storageId }) => {
    const user = await getCurrentUser(ctx);
    if (!user || user.isApproved === false) throw new Error("Approved account required");
    const staged = await ctx.db
      .query("stagedUploads")
      .withIndex("by_storage", (q) => q.eq("storageId", storageId))
      .first();
    if (!staged || staged.userId !== user._id) throw new Error("This upload is not owned by your session");
    const metadata = await ctx.db.system.get("_storage", storageId);
    const sourceUrl = await ctx.storage.getUrl(storageId);
    if (!metadata || !sourceUrl || metadata.size <= 0) throw new Error("The uploaded file is missing");
    if (metadata.size > MAX_RAW_UPLOAD_BYTES) throw new Error("File size is too large");
    const fileType = metadata.contentType ?? "";
    if (!ALLOWED_TYPES.has(fileType)) throw new Error("Unsupported file type");
    return {
      sourceUrl,
      fileType,
      size: metadata.size,
      userId: user._id,
    };
  },
});

export const replaceStagedUpload = internalMutation({
  args: {
    originalStorageId: v.id("_storage"),
    optimizedStorageId: v.id("_storage"),
    userId: v.id("users"),
  },
  handler: async (ctx, args) => {
    const original = await ctx.db
      .query("stagedUploads")
      .withIndex("by_storage", (q) => q.eq("storageId", args.originalStorageId))
      .first();
    if (!original || original.userId !== args.userId) {
      await ctx.storage.delete(args.optimizedStorageId).catch(() => undefined);
      throw new Error("Upload session expired");
    }
    const metadata = await ctx.db.system.get("_storage", args.optimizedStorageId);
    if (!metadata || metadata.size <= 0) {
      await ctx.storage.delete(args.optimizedStorageId).catch(() => undefined);
      throw new Error("Optimized file could not be stored");
    }
    const replacement = await ctx.db.insert("stagedUploads", {
      storageId: args.optimizedStorageId,
      userId: args.userId,
      createdAt: Date.now(),
    });
    try {
      await ctx.storage.delete(args.originalStorageId);
    } catch {
      await ctx.db.delete(replacement);
      await ctx.storage.delete(args.optimizedStorageId).catch(() => undefined);
      throw new Error("Could not safely replace the temporary original");
    }
    await ctx.db.delete(original._id);
  },
});

export const discardStagedUpload = internalMutation({
  args: { storageId: v.id("_storage"), userId: v.id("users") },
  handler: async (ctx, { storageId, userId }) => {
    const staged = await ctx.db
      .query("stagedUploads")
      .withIndex("by_storage", (q) => q.eq("storageId", storageId))
      .first();
    if (!staged || staged.userId !== userId) return;
    try {
      await ctx.storage.delete(storageId);
    } catch {
      // Keep the staging row so the normal expiry sweep can retry deletion.
      return;
    }
    await ctx.db.delete(staged._id);
  },
});

