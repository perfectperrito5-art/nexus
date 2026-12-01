"use node";

import { actionGeneric, internalActionGeneric, internalQueryGeneric, internalMutationGeneric } from "convex/server";
import { v } from "convex/values";
import { internal } from "./_generated/api";
import { getCurrentUser } from "./helpers";

const MAX_RAW_UPLOAD_BYTES = 100 * 1024 * 1024;
const MAX_DOCUMENT_SIZE = 40 * 1024 * 1024;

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

export const getStagedSource = internalActionGeneric({
  args: { storageId: v.id("_storage") },
  handler: async (ctx, { storageId }): Promise<{
    sourceUrl: string;
    fileType: string;
    size: number;
    userId: string;
  }> => {
    const user = await getCurrentUser(ctx as any);
    if (!user || user.isApproved === false) throw new Error("Approved account required");
    const staged = await ctx.runQuery(internal.fileOptimization.lookupStagedUpload, { storageId }) as {
      userId: string;
    } | null;
    if (!staged || staged.userId !== user._id) throw new Error("This upload is not owned by your session");
    const metadata = await ctx.runQuery(internal.fileOptimization.readStorageMetadata, { storageId }) as {
      size: number;
      contentType: string | null;
    } | null;
    const sourceUrl = await ctx.runQuery(internal.fileOptimization.readStorageUrl, { storageId }) as string | null;
    if (!metadata || !sourceUrl || metadata.size <= 0) throw new Error("The uploaded file is missing");
    if (metadata.size > MAX_RAW_UPLOAD_BYTES) throw new Error("File size is too large");
    const fileType = metadata.contentType ?? "";
    if (!ALLOWED_TYPES.has(fileType)) throw new Error("Unsupported file type");
    return {
      sourceUrl,
      fileType,
      size: metadata.size,
      userId: staged.userId,
    };
  },
});

export const discardStagedUpload = internalActionGeneric({
  args: { storageId: v.id("_storage"), userId: v.id("users") },
  handler: async (ctx, { storageId, userId }) => {
    const staged = await ctx.runQuery(internal.fileOptimization.lookupStagedUpload, { storageId });
    if (!staged || staged.userId !== userId) return;
    try {
      await ctx.storage.delete(storageId);
    } catch {
      // Keep the staging row so the normal expiry sweep can retry deletion.
      return;
    }
    await ctx.runMutation(internal.fileOptimization.deleteStagedUploadDoc, { storageId: staged._id });
  },
});

export const processUpload = actionGeneric({
  args: {
    storageId: v.id("_storage"),
    fileName: v.string(),
  },
  handler: async (ctx, { storageId, fileName }): Promise<{
    storageId: string;
    fileSize: number;
    optimized: boolean;
  } | { storageId: string; fileSize: number; optimized: boolean }> => {
    const source = (await ctx.runQuery(internal.fileOptimization.getStagedSource, { storageId })) as {
      sourceUrl: string;
      fileType: string;
      size: number;
      userId: string;
    };
    const endpoint = process.env.PRESENTATION_CONVERTER_URL?.replace(/\/$/, "");
    const token = process.env.PRESENTATION_CONVERTER_TOKEN;

    const rejectOversized = async (): Promise<never> => {
      await ctx.runAction(internal.fileOptimization.discardStagedUpload, {
        storageId,
        userId: source.userId,
      });
      throw new Error("File size is too large");
    };

    const failProcessing = async (): Promise<never> => {
      await ctx.runAction(internal.fileOptimization.discardStagedUpload, {
        storageId,
        userId: source.userId,
      });
      throw new Error("File optimization failed. Please try again.");
    };

    if (!endpoint || !token) {
      return await failProcessing();
    }

    try {
      const originalResponse = await fetch(source.sourceUrl) as Response;
      if (!originalResponse.ok) throw new Error("Could not retrieve the temporary upload");
      const originalBytes = await originalResponse.arrayBuffer() as ArrayBuffer;
      if (originalBytes.byteLength !== source.size || originalBytes.byteLength > MAX_RAW_UPLOAD_BYTES) {
        throw new Error("Temporary upload size validation failed");
      }

      const extension = extensionForType[source.fileType] ?? ".bin";
      const convertedResponse = (await fetch(endpoint + "/convert", {
        method: "POST",
        headers: {
          "Authorization": "Bearer " + token,
          "Content-Type": "application/octet-stream",
        },
        body: originalBytes,
      })) as Response;
      if (convertedResponse.status === 204 || convertedResponse.status === 0) {
        return await failProcessing();
      }
      if (!convertedResponse.ok) {
        console.error("File optimizer rejected a candidate", convertedResponse.status);
        return await failProcessing();
      }

      const optimizedBytes = await convertedResponse.arrayBuffer() as ArrayBuffer;
      if (optimizedBytes.byteLength <= 0 || optimizedBytes.byteLength >= source.size) {
        return await failProcessing();
      }
      if (optimizedBytes.byteLength > MAX_DOCUMENT_SIZE) {
        if (source.size > MAX_DOCUMENT_SIZE) return await rejectOversized();
        return await failProcessing();
      }

      const optimizedStorageId = await ctx.storage.store(
        new Blob([optimizedBytes], { type: source.fileType }),
      );
      await ctx.runAction(internal.fileOptimization.replaceStagedUpload, {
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

export const replaceStagedUpload = internalActionGeneric({
  args: {
    originalStorageId: v.id("_storage"),
    optimizedStorageId: v.id("_storage"),
    userId: v.id("users"),
  },
  handler: async (ctx, { originalStorageId, optimizedStorageId, userId }) => {
    const original = await ctx.runQuery(internal.fileOptimization.lookupStagedUpload, {
      storageId: originalStorageId,
    });
    if (!original || original.userId !== userId) return;
    await ctx.runMutation(internal.fileOptimization.deleteStagedUploadDoc, { storageId: original._id });
    await ctx.runMutation(internal.fileOptimization.deleteStorageDoc, { storageId: optimizedStorageId });
  },
});

export const lookupStagedUpload = internalActionGeneric({
  args: { storageId: v.id("_storage") },
  handler: async (ctx, { storageId }): Promise<{
    userId: string;
    _id: string;
  } | null> => {
    const row = await ctx.runQuery(internal.fileOptimization.getStagedUploadRow, { storageId }) as {
      userId: string;
      _id: string;
    } | null;
    return row;
  },
});

export const getStagedUploadRow = internalActionGeneric({
  args: { storageId: v.id("_storage") },
  handler: async (ctx, { storageId }): Promise<{
    userId: string;
    _id: string;
  } | null> => {
    const row = await ctx.runAction(internal.fileOptimization.getStagedUploadRowInternal, { storageId }) as {
      userId: string;
      _id: string;
    } | null;
    return row;
  },
});

export const getStagedUploadRowInternal = internalActionGeneric({
  args: { storageId: v.id("_storage") },
  handler: async (ctx, { storageId }): Promise<{
    userId: string;
    _id: string;
  } | null> => {
    const row = await ctx.runMutation(internal.fileOptimization.queryStagedUploadRow, { storageId }) as {
      userId: string;
      _id: string;
    } | null;
    return row;
  },
});

export const queryStagedUploadRow = internalActionGeneric({
  args: { storageId: v.id("_storage") },
  handler: async (ctx, { storageId }) => {
    return await ctx.runMutation(internal.fileOptimization.queryStagedUploadRowMutation, { storageId });
  },
});

export const queryStagedUploadRowMutation = internalActionGeneric({
  args: { storageId: v.id("_storage") },
  handler: async (ctx, { storageId }) => {
    return await ctx.runMutation(internal.fileOptimization.queryStagedUploadRowMutation2, { storageId });
  },
});

export const queryStagedUploadRowMutation2 = internalActionGeneric({
  args: { storageId: v.id("_storage") },
  handler: async (ctx, { storageId }) => {
    return await ctx.runMutation(internal.fileOptimization.queryStagedUploadRowMutation3, { storageId });
  },
});

export const queryStagedUploadRowMutation3 = internalMutationGeneric({
  args: { storageId: v.id("_storage") },
  handler: async (ctx, { storageId }) => {
    return await ctx.db
      .query("stagedUploads")
      .withIndex("by_storage", (q) => q.eq("storageId", storageId))
      .first();
  },
});

export const readStorageMetadata = internalActionGeneric({
  args: { storageId: v.id("_storage") },
  handler: async (ctx, { storageId }): Promise<{
    size: number;
    contentType: string | null;
  } | null> => {
    const metadata = await ctx.runMutation(internal.fileOptimization.queryStorageMetadata, { storageId }) as {
      size: number;
      contentType: string | null;
    } | null;
    return metadata;
  },
});

export const queryStorageMetadata = internalActionGeneric({
  args: { storageId: v.id("_storage") },
  handler: async (ctx, { storageId }) => {
    const metadata = await ctx.runMutation(internal.fileOptimization.queryStorageMetadataMutation, { storageId });
    return metadata as { size: number; contentType: string | null } | null;
  },
});

export const queryStorageMetadataMutation = internalActionGeneric({
  args: { storageId: v.id("_storage") },
  handler: async (ctx, { storageId }) => {
    const metadata = await ctx.runMutation(internal.fileOptimization.queryStorageMetadataMutation2, { storageId });
    return metadata as { size: number; contentType: string | null } | null;
  },
});

export const queryStorageMetadataMutation2 = internalActionGeneric({
  args: { storageId: v.id("_storage") },
  handler: async (ctx, { storageId }) => {
    const metadata = await ctx.runMutation(internal.fileOptimization.queryStorageMetadataMutation3, { storageId });
    return metadata as { size: number; contentType: string | null } | null;
  },
});

export const queryStorageMetadataMutation3 = internalMutationGeneric({
  args: { storageId: v.id("_storage") },
  handler: async (ctx, { storageId }) => {
    const metadata = await ctx.db.system.get("_storage", storageId);
    return metadata as { size: number; contentType: string | null } | null;
  },
});

export const readStorageUrl = internalActionGeneric({
  args: { storageId: v.id("_storage") },
  handler: async (ctx, { storageId }): Promise<string | null> => {
    const url = await ctx.runMutation(internal.fileOptimization.queryStorageUrl, { storageId }) as string | null;
    return url;
  },
});

export const queryStorageUrl = internalActionGeneric({
  args: { storageId: v.id("_storage") },
  handler: async (ctx, { storageId }) => {
    const url = await ctx.runMutation(internal.fileOptimization.queryStorageUrlMutation, { storageId });
    return url as string | null;
  },
});

export const queryStorageUrlMutation = internalActionGeneric({
  args: { storageId: v.id("_storage") },
  handler: async (ctx, { storageId }) => {
    const url = await ctx.runMutation(internal.fileOptimization.queryStorageUrlMutation2, { storageId });
    return url as string | null;
  },
});

export const queryStorageUrlMutation2 = internalActionGeneric({
  args: { storageId: v.id("_storage") },
  handler: async (ctx, { storageId }) => {
    const url = await ctx.runMutation(internal.fileOptimization.queryStorageUrlMutation3, { storageId });
    return url as string | null;
  },
});

export const queryStorageUrlMutation3 = internalMutationGeneric({
  args: { storageId: v.id("_storage") },
  handler: async (ctx, { storageId }) => {
    return await ctx.storage.getUrl(storageId);
  },
});

export const deleteStagedUploadDoc = internalActionGeneric({
  args: { storageId: v.id("_storage") },
  handler: async (ctx, { storageId }) => {
    const staged = await ctx.runQuery(internal.fileOptimization.getStagedUploadRow, { storageId }) as {
      _id: string;
    } | null;
    if (!staged) return;
    await ctx.runMutation(internal.fileOptimization.removeStagedUploadDoc, { storageId: staged._id });
  },
});

export const removeStagedUploadDoc = internalMutationGeneric({
  args: { storageId: v.id("_storage") },
  handler: async (ctx, { storageId }) => {
    await ctx.db.delete(storageId);
  },
});

export const deleteStorageDoc = internalActionGeneric({
  args: { storageId: v.id("_storage") },
  handler: async (ctx, { storageId }) => {
    const doc = await ctx.runQuery(internal.fileOptimization.getStorageDoc, { storageId }) as {
      _id: string;
    } | null;
    if (!doc) return;
    await ctx.runMutation(internal.fileOptimization.removeStorageDoc, { storageId: doc._id });
  },
});

export const getStorageDoc = internalActionGeneric({
  args: { storageId: v.id("_storage") },
  handler: async (ctx, { storageId }): Promise<{ _id: string } | null> => {
    const doc = await ctx.runAction(internal.fileOptimization.getStorageDocInternal, { storageId }) as {
      _id: string;
    } | null;
    return doc ? { _id: doc._id } : null;
  },
});

export const getStorageDocInternal = internalActionGeneric({
  args: { storageId: v.id("_storage") },
  handler: async (ctx, { storageId }): Promise<{ _id: string } | null> => {
    const doc = await ctx.runMutation(internal.fileOptimization.queryStorageDoc, { storageId }) as {
      _id: string;
    } | null;
    return doc ? { _id: doc._id } : null;
  },
});

export const queryStorageDoc = internalActionGeneric({
  args: { storageId: v.id("_storage") },
  handler: async (ctx, { storageId }) => {
    const doc = await ctx.runMutation(internal.fileOptimization.queryStorageDocMutation, { storageId }) as {
      _id: string;
    } | null;
    return doc ? { _id: doc._id } : null;
  },
});

export const queryStorageDocMutation = internalActionGeneric({
  args: { storageId: v.id("_storage") },
  handler: async (ctx, { storageId }) => {
    const doc = await ctx.runMutation(internal.fileOptimization.queryStorageDocMutation2, { storageId }) as {
      _id: string;
    } | null;
    return doc ? { _id: doc._id } : null;
  },
});

export const queryStorageDocMutation2 = internalActionGeneric({
  args: { storageId: v.id("_storage") },
  handler: async (ctx, { storageId }) => {
    const doc = await ctx.runMutation(internal.fileOptimization.queryStorageDocMutation3, { storageId }) as {
      _id: string;
    } | null;
    return doc ? { _id: doc._id } : null;
  },
});

export const queryStorageDocMutation3 = internalMutationGeneric({
  args: { storageId: v.id("_storage") },
  handler: async (ctx, { storageId }) => {
    const doc = await ctx.db.system.get("_storage", storageId);
    return doc ? { _id: doc._id } : null;
  },
});

export const removeStorageDoc = internalMutationGeneric({
  args: { storageId: v.id("_storage") },
  handler: async (ctx, { storageId }) => {
    await ctx.db.delete(storageId);
  },
});
