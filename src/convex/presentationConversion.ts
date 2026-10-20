import { v } from "convex/values";
import { internalAction, internalMutation, internalQuery, mutation } from "./_generated/server";
import { getCurrentUser, isAdmin } from "./helpers";
import { internal } from "./_generated/api";

const PPTX =
  "application/vnd.openxmlformats-officedocument.presentationml.presentation";
const PPT = "application/vnd.ms-powerpoint";


/** Queue conversion for legacy approved presentations or let admins retry failures. */
export const requestPresentationConversion = mutation({
  args: { documentId: v.id("documents") },
  handler: async (ctx, { documentId }) => {
    const user = await getCurrentUser(ctx);
    if (!user || user.isApproved === false) throw new Error("Approved account required");
    const doc = await ctx.db.get(documentId);
    if (!doc || doc.status !== "approved" || ![PPTX, PPT].includes(doc.fileType)) {
      throw new Error("Approved PowerPoint presentation not found");
    }
    if (doc.presentationConversionStatus === "ready" ||
        doc.presentationConversionStatus === "queued" ||
        doc.presentationConversionStatus === "processing") return;
    if (doc.presentationConversionStatus === "failed" && !isAdmin(user)) {
      throw new Error("Only an administrator can retry a failed conversion");
    }
    await ctx.db.patch(documentId, {
      presentationConversionStatus: "queued",
      presentationConversionUpdatedAt: Date.now(),
      presentationConversionError: undefined,
    });
    await ctx.scheduler.runAfter(0, internal.presentationConversion.convertPresentation, {
      documentId,
    });
  },
});

export const getSource = internalQuery({
  args: { documentId: v.id("documents") },
  handler: async (ctx, { documentId }) => {
    const doc = await ctx.db.get(documentId);
    if (!doc || doc.status !== "approved" || ![PPTX, PPT].includes(doc.fileType)) {
      return null;
    }
    const sourceUrl = await ctx.storage.getUrl(doc.storageId);
    if (!sourceUrl) return null;
    return {
      sourceUrl,
      fileName: doc.fileName,
      fileType: doc.fileType,
      existingPdfStorageId: doc.presentationPdfStorageId,
    };
  },
});

export const markStatus = internalMutation({
  args: {
    documentId: v.id("documents"),
    status: v.union(v.literal("processing"), v.literal("ready"), v.literal("failed")),
    pdfStorageId: v.optional(v.id("_storage")),
    pdfSize: v.optional(v.number()),
    errorDetail: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    const doc = await ctx.db.get(args.documentId);
    if (!doc) return;
    await ctx.db.patch(args.documentId, {
      presentationConversionStatus: args.status,
      presentationConversionUpdatedAt: Date.now(),
      presentationConversionError: args.status === "failed"
        ? (args.errorDetail ?? "The conversion service failed without providing details").slice(0, 1200)
        : undefined,
      ...(args.pdfStorageId ? { presentationPdfStorageId: args.pdfStorageId } : {}),
      ...(args.pdfSize !== undefined ? { presentationPdfSize: args.pdfSize } : {}),
    });
    if (args.status === "failed") {
      await ctx.runMutation(internal.presentationIssues.recordAutomaticFailure, {
        documentId: args.documentId,
        errorDetail: args.errorDetail ?? "The conversion service failed without providing details",
      });
    }
  },
});

export const convertPresentation = internalAction({
  args: { documentId: v.id("documents") },
  handler: async (ctx, { documentId }) => {
    const source = await ctx.runQuery(internal.presentationConversion.getSource, {
      documentId,
    });
    if (!source) return;

    const endpoint = process.env.PRESENTATION_CONVERTER_URL?.replace(/\/$/, "");
    const token = process.env.PRESENTATION_CONVERTER_TOKEN;
    if (!endpoint || !token) {
      await ctx.runMutation(internal.presentationConversion.markStatus, {
        documentId,
        status: "failed",
        errorDetail: "Presentation converter is not configured. Check PRESENTATION_CONVERTER_URL and PRESENTATION_CONVERTER_TOKEN.",
      });
      console.error("Presentation converter is not configured");
      return;
    }

    await ctx.runMutation(internal.presentationConversion.markStatus, {
      documentId,
      status: "processing",
    });

    try {
      const sourceResponse = await fetch(source.sourceUrl);
      if (!sourceResponse.ok) throw new Error("Could not read source presentation");
      const sourceBytes = await sourceResponse.arrayBuffer();
      if (sourceBytes.byteLength === 0 || sourceBytes.byteLength > 30 * 1024 * 1024) {
        throw new Error("Source presentation size is outside the supported range");
      }

      const form = new FormData();
      let fileName = source.fileName.replace(/[\\/]/g, "_").slice(0, 180) || "presentation";
      const mime = source.fileType === PPT ? PPT : PPTX;
      const extension = mime === PPT ? ".ppt" : ".pptx";
      fileName = fileName.replace(/\.pptx?$/i, "") + extension;
      form.append("file", new Blob([sourceBytes], { type: mime }), fileName);

      const response = await fetch(`${endpoint}/v1/convert`, {
        method: "POST",
        headers: { Authorization: `Bearer ${token}` },
        body: form,
        signal: AbortSignal.timeout(120_000),
      });
      if (!response.ok) {
        const detail = await response.text().catch(() => "");
        throw new Error(`Converter returned ${response.status}: ${detail.slice(0, 160)}`);
      }
      const pdfBytes = await response.arrayBuffer();
      if (pdfBytes.byteLength < 5 || pdfBytes.byteLength > 100 * 1024 * 1024) {
        throw new Error("Converted PDF size is outside the supported range");
      }
      const signature = new Uint8Array(pdfBytes.slice(0, 5));
      if (String.fromCharCode(...signature) !== "%PDF-") {
        throw new Error("Converter response is not a PDF");
      }

      const pdfStorageId = await ctx.storage.store(
        new Blob([pdfBytes], { type: "application/pdf" }),
      );
      await ctx.runMutation(internal.presentationConversion.markStatus, {
        documentId,
        status: "ready",
        pdfStorageId,
        pdfSize: pdfBytes.byteLength,
      });

      if (source.existingPdfStorageId) {
        await ctx.storage.delete(source.existingPdfStorageId).catch(() => undefined);
      }
    } catch (error) {
      console.error(
        "Presentation conversion failed",
        error instanceof Error ? error.message : String(error),
      );
      await ctx.runMutation(internal.presentationConversion.markStatus, {
        documentId,
        status: "failed",
        errorDetail: error instanceof Error ? error.message : String(error),
      });
    }
  },
});
