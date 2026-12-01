"use node";

import { v } from "convex/values";
import { action, internalMutation, internalQuery } from "./_generated/server";
import { internal } from "./_generated/api";
import { getCurrentUser } from "./helpers";
import type { Id } from "./_generated/dataModel";

const MAX_RAW_UPLOAD_BYTES = 100 * 1024 * 1024;
const MAX_DOCUMENT_SIZE = 40 * 1024 * 1024;
const MAX_IMAGE_SIZE = 10 * 1024 * 1024;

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

const extensionForType: Record<string, string> = {
  "application/pdf": ".pdf",
  "application/msword": ".doc",
  "application/vnd.openxmlformats-officedocument.wordprocessingml.document": ".docx",
  "application/vnd.ms-powerpoint": ".ppt",
  "application/vnd.openxmlformats-officedocument.presentationml.presentation": ".pptx",
  "text/plain": ".txt",
  "text/markdown": ".md",
  "text/html": ".html",
  "image/jpeg": ".jpg",
  "image/png": ".png",
  "image/webp": ".webp",
  "image/gif": ".gif",
  "image/bmp": ".bmp",
  "image/heic": ".heic",
  "image/heif": ".heif",
};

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

/**
 * Optimize a temporary Convex upload before it can be attached to a document.
 * The worker returns 204 when no safe, smaller same-format representation exists.
 */
export const processUpload = action({
  args: {
    storageId: v.id("_storage"),
    fileName: v.string(),
  },
  handler: async (ctx, { storageId, fileName }): Promise<{
    storageId: Id<"_storage">;
    fileSize: number;
    optimized: boolean;
  }> => {
    const source = await ctx.runQuery(internal.fileOptimization.getStagedSource, { storageId });
    const finalLimit = source.fileType.startsWith("image/") ? MAX_IMAGE_SIZE : MAX_DOCUMENT_SIZE;
    const endpoint = process.env.PRESENTATION_CONVERTER_URL?.replace(/\/$/, "");
    const token = process.env.PRESENTATION_CONVERTER_TOKEN;

    const rejectOversized = async (): Promise<never> => {
      await ctx.runMutation(internal.fileOptimization.discardStagedUpload, {
        storageId,
        userId: source.userId,
      });
      throw new Error("File size is too large");
    };

    const failProcessing = async (): Promise<never> => {
      await ctx.runMutation(internal.fileOptimization.discardStagedUpload, {
        storageId,
        userId: source.userId,
      });
      throw new Error("File optimization failed. Please try again.");
    };

    if (!endpoint || !token) {
      return await failProcessing();
    }

    try {
      const originalResponse = await fetch(source.sourceUrl);
      if (!originalResponse.ok) throw new Error("Could not retrieve the temporary upload");
      const originalBytes = await originalResponse.arrayBuffer();
      if (originalBytes.byteLength !== source.size || originalBytes.byteLength > MAX_RAW_UPLOAD_BYTES) {
        throw new Error("Temporary upload size validation failed");
      }

      const extension = extensionForType[source.fileType];
      if (!extension) throw new Error("Unsupported file type");
      const safeName = fileName.replace(/[\\/\r\n]/g, "_").slice(0, 160) || "upload";
      const baseName = safeName.replace(/\.[^.]+$/, "");
      const form = new FormData();
      form.append(
        "file",
        new Blob([originalBytes], { type: source.fileType }),
        baseName + extension,
      );

      const response = await fetch(`${endpoint}/v1/optimize`, {
        method: "POST",
        headers: { Authorization: `Bearer ${token}` },
        body: form,
        signal: AbortSignal.timeout(150_000),
      });

      if (response.status === 413) {
        if (source.size > finalLimit) return await rejectOversized();
        return await failProcessing();
      }
      if (response.status === 204) {
        if (source.size > finalLimit) return await rejectOversized();
        return { storageId, fileSize: source.size, optimized: false };
      }
      if (!response.ok) {
        console.error("File optimizer rejected a candidate", response.status);
        return await failProcessing();
      }

      const optimizedBytes = await response.arrayBuffer();
      if (optimizedBytes.byteLength <= 0 || optimizedBytes.byteLength >= source.size) {
        return await failProcessing();
      }
      if (optimizedBytes.byteLength > finalLimit) {
        if (source.size > finalLimit) return await rejectOversized();
        return await failProcessing();
      }

      const optimizedStorageId = await ctx.storage.store(
        new Blob([optimizedBytes], { type: source.fileType }),
      );
      await ctx.runMutation(internal.fileOptimization.replaceStagedUpload, {
        originalStorageId: storageId,
        optimizedStorageId,
        userId: source.userId,
      });
      return {
        storageId: optimizedStorageId,
        fileSize: optimizedBytes.byteLength,
        optimized: true,
      };
    } catch (error) {
      if (
        error instanceof Error &&
        (error.message === "File size is too large" ||
          error.message === "File optimization failed. Please try again.")
      ) {
        throw error;
      }
      console.error(
        "Upload optimization failed",
        error instanceof Error ? error.message : "Unknown processing error",
      );
      return await failProcessing();
    }
  },
});
