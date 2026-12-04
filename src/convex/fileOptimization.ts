"use node";

import { actionGeneric, internalActionGeneric } from "convex/server";
import { v } from "convex/values";
import { internal } from "./_generated/api";

const MAX_RAW_UPLOAD_BYTES = 100 * 1024 * 1024;
const MAX_DOCUMENT_SIZE = 40 * 1024 * 1024;
const MAX_IMAGE_SIZE = 10 * 1024 * 1024;

type StagedUploadRow = {
  _id: string;
  userId: string;
};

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
    const user = (await ctx.runQuery(internal.fileOptimizationQueries.getCurrentUserRecord, {})) as { _id: string; isApproved?: boolean } | null;
    if (!user || user.isApproved === false) throw new Error("Approved account required");
    const staged = (await ctx.runQuery(internal.fileOptimizationQueries.getStagedUploadRow, { storageId })) as StagedUploadRow | null;
    if (!staged || staged.userId !== user._id) throw new Error("This upload is not owned by your session");
    const metadata = (await ctx.runQuery(internal.fileOptimizationQueries.readStorageMetadata, { storageId })) as { size: number; contentType: string | null } | null;
    const sourceUrl = (await ctx.runQuery(internal.fileOptimizationQueries.readStorageUrl, { storageId })) as string | null;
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
    const staged = (await ctx.runQuery(internal.fileOptimizationQueries.getStagedUploadRow, { storageId })) as StagedUploadRow | null;
    if (!staged || staged.userId !== userId) return;
    try {
      await ctx.runAction(internal.fileOptimization.removeStorageDoc, { storageId });
    } catch {
      return;
    }
    await ctx.runAction(internal.fileOptimization.removeStagedUploadDoc, { storageId });
  },
});

export const removeStorageDoc = internalActionGeneric({
  args: { storageId: v.id("_storage") },
  handler: async (ctx, { storageId }) => {
    const row = (await ctx.runQuery(internal.fileOptimizationQueries.getStagedUploadRow, { storageId })) as { _id: string } | null;
    if (!row) return;
    await ctx.runAction(internal.fileOptimization.removeStagedUploadDoc, { storageId });
  },
});

export const removeStagedUploadDoc = internalActionGeneric({
  args: { storageId: v.id("_storage") },
  handler: async (ctx, { storageId }) => {
    await ctx.runMutation(internal.fileOptimizationMutations.deleteStorageDoc, { storageId });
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
    const source = (await ctx.runAction(internal.fileOptimization.getStagedSource, { storageId })) as {
      sourceUrl: string;
      fileType: string;
      size: number;
      userId: string;
    };
    const endpoint = process.env.PRESENTATION_CONVERTER_URL?.replace(/\/$/, "");
    const token = process.env.PRESENTATION_CONVERTER_TOKEN;

    /**
     * Optimization is a bonus, never a gate: the file the member uploaded is
     * already valid on its own. Keep it when the optimizer is not configured
     * or cannot improve it, and only refuse files above the library limits.
     */
    const keepOriginal = async (reason: string): Promise<{
      storageId: string;
      fileSize: number;
      optimized: boolean;
    }> => {
      const perFileLimit = source.fileType.startsWith("image/")
        ? MAX_IMAGE_SIZE
        : MAX_DOCUMENT_SIZE;
      if (source.size > perFileLimit) {
        await ctx.runAction(internal.fileOptimization.discardStagedUpload, {
          storageId,
          userId: source.userId as any,
        });
        throw new Error("File size is too large");
      }
      console.warn("[Nexus] Storing the original upload without optimization:", reason);
      return { storageId, fileSize: source.size, optimized: false };
    };

    if (!endpoint || !token) {
      return await keepOriginal("presentation converter is not configured");
    }

    try {
      const originalResponse = await fetch(source.sourceUrl) as Response;
      if (!originalResponse.ok) throw new Error("Could not retrieve the temporary upload");
      const originalBytes = await originalResponse.arrayBuffer() as ArrayBuffer;
      if (originalBytes.byteLength !== source.size || originalBytes.byteLength > MAX_RAW_UPLOAD_BYTES) {
        throw new Error("Temporary upload size validation failed");
      }

      const extension = extensionForType[source.fileType] ?? ".bin";
      // The service expects a multipart `file` field on /v1/optimize and answers
      // 204 when it has no smaller, still-valid candidate.
      const form = new FormData();
      form.append(
        "file",
        new Blob([originalBytes], { type: source.fileType }),
        `upload${extension}`,
      );
      const convertedResponse = (await fetch(endpoint + "/v1/optimize", {
        method: "POST",
        headers: { "Authorization": "Bearer " + token },
        body: form,
      })) as Response;
      if (convertedResponse.status === 204 || convertedResponse.status === 0) {
        return await keepOriginal("the optimizer returned no file");
      }
      if (!convertedResponse.ok) {
        console.error("File optimizer rejected a candidate", convertedResponse.status);
        return await keepOriginal("the optimizer rejected the file (" + convertedResponse.status + ")");
      }

      const optimizedBytes = await convertedResponse.arrayBuffer() as ArrayBuffer;
      if (optimizedBytes.byteLength <= 0 || optimizedBytes.byteLength >= source.size) {
        return await keepOriginal("the optimizer produced no smaller file");
      }
      if (optimizedBytes.byteLength > MAX_DOCUMENT_SIZE) {
        return await keepOriginal("the optimized file is still over the library limit");
      }

      const optimizedStorageId = await ctx.storage.store(
        new Blob([optimizedBytes], { type: source.fileType }),
      );
      const attached = await ctx.runAction(internal.fileOptimization.replaceStagedUpload, {
        originalStorageId: storageId,
        optimizedStorageId,
        userId: source.userId as any,
      });
      if (!attached) {
        return await keepOriginal("the optimized file could not be attached to this upload");
      }
      return {
        storageId: optimizedStorageId,
        fileSize: optimizedBytes.byteLength,
        optimized: true,
      };
    } catch (error) {
      if (error instanceof Error && error.message === "File size is too large") {
        throw error;
      }
      console.error(
        "Upload optimization failed",
        error instanceof Error ? error.message : "Unknown processing error",
      );
      return await keepOriginal("the optimizer failed");
    }
  },
});

export const replaceStagedUpload = internalActionGeneric({
  args: {
    originalStorageId: v.id("_storage"),
    optimizedStorageId: v.id("_storage"),
    userId: v.id("users"),
  },
  handler: async (ctx, { originalStorageId, optimizedStorageId, userId }): Promise<boolean> => {
    return (await ctx.runMutation(internal.fileOptimizationMutations.transferStagedUpload, {
      originalStorageId,
      optimizedStorageId,
      userId,
    })) as boolean;
  },
});

export const lookupStagedUpload = internalActionGeneric({
  args: { storageId: v.id("_storage") },
  handler: async (ctx, { storageId }) => {
    const row = (await ctx.runQuery(internal.fileOptimizationQueries.getStagedUploadRow, { storageId })) as StagedUploadRow | null;
    return row ? { _id: row._id, userId: row.userId } : null;
  },
});
