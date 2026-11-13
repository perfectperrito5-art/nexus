import { v } from "convex/values";
import { internalMutation, mutation, query, MutationCtx } from "./_generated/server";
import { getCurrentUser, isAdmin, notifyUser } from "./helpers";

const PPT_TYPES = [
  "application/vnd.openxmlformats-officedocument.presentationml.presentation",
  "application/vnd.ms-powerpoint",
];
const issueStatus = v.union(v.literal("open"), v.literal("investigating"), v.literal("resolved"));
async function notifyStaff(ctx: MutationCtx, title: string, body: string) {
  const users = await ctx.db.query("users").collect();
  const staff = users.filter((user) => isAdmin(user));
  await Promise.all(staff.map((user) => notifyUser(ctx, {
    userId: user._id,
    kind: "system",
    title,
    body,
    link: "/admin",
  })));
}

/** Internal automatic alert when conversion fails. Reuses an open issue to avoid alert spam. */
export const recordAutomaticFailure = internalMutation({
  args: { documentId: v.id("documents"), errorDetail: v.string() },
  handler: async (ctx, args) => {
    const doc = await ctx.db.get(args.documentId);
    if (!doc || doc.status !== "approved" || !PPT_TYPES.includes(doc.fileType)) return;
    const existing = await ctx.db.query("presentationIssues")
      .withIndex("by_document_status", (q) => q.eq("documentId", args.documentId).eq("status", "open"))
      .first();
    const now = Date.now();
    if (existing) {
      await ctx.db.patch(existing._id, {
        errorDetail: args.errorDetail.slice(0, 1200),
        occurrences: existing.occurrences + 1,
        updatedAt: now,
      });
      return;
    }
    await ctx.db.insert("presentationIssues", {
      documentId: args.documentId,
      source: "conversion",
      status: "open",
      errorDetail: args.errorDetail.slice(0, 1200),
      occurrences: 1,
      createdAt: now,
      updatedAt: now,
    });
    await notifyStaff(ctx, "PowerPoint conversion failed", doc.title);
  },
});

/** Student report or client-detected reader failure. Only approved PowerPoint documents qualify. */
export const reportFromReader = mutation({
  args: {
    documentId: v.id("documents"),
    source: v.union(v.literal("reader"), v.literal("manual")),
  },
  handler: async (ctx, args) => {
    const user = await getCurrentUser(ctx);
    if (!user || user.isApproved === false) throw new Error("Approved account required");
    const doc = await ctx.db.get(args.documentId);
    if (!doc || doc.status !== "approved" || !PPT_TYPES.includes(doc.fileType)) {
      throw new Error("Approved PowerPoint presentation not found");
    }
    const detail = args.source === "manual"
      ? "A member reported that this PowerPoint presentation does not open."
      : "The Nexus reader reported that this PowerPoint presentation could not be displayed.";
    const existing = await ctx.db.query("presentationIssues")
      .withIndex("by_document_status", (q) => q.eq("documentId", args.documentId).eq("status", "open"))
      .first();
    const now = Date.now();
    if (existing) {
      // Coalesce repeated client reports for the same document. A report is
      // accepted at most once per minute while an incident remains open.
      if (now - existing.updatedAt < 60_000) return existing._id;
      await ctx.db.patch(existing._id, {
        reporterId: existing.reporterId ?? user._id,
        errorDetail: detail,
        occurrences: existing.occurrences + 1,
        updatedAt: now,
      });
      return existing._id;
    }
    const id = await ctx.db.insert("presentationIssues", {
      documentId: args.documentId,
      reporterId: user._id,
      source: args.source,
      status: "open",
      errorDetail: detail,
      occurrences: 1,
      createdAt: now,
      updatedAt: now,
    });
    await notifyStaff(
      ctx,
      args.source === "manual" ? "Student reported a PowerPoint problem" : "PowerPoint reader problem detected",
      doc.title,
    );
    return id;
  },
});

/** Create a short-lived, one-use download grant after checking current admin permission. */
export const createDownloadGrant = mutation({
  args: { documentId: v.id("documents") },
  handler: async (ctx, { documentId }) => {
    const user = await getCurrentUser(ctx);
    if (!user || user.isApproved === false) throw new Error("Approved account required");
    const doc = await ctx.db.get(documentId);
    if (!doc || doc.status !== "approved" || !PPT_TYPES.includes(doc.fileType)) {
      throw new Error("Approved PowerPoint presentation not found");
    }
    if (!doc.allowOriginalPresentationDownload) throw new Error("Original download is not enabled by an administrator");
    const issue = await ctx.db.query("presentationIssues")
      .withIndex("by_document", (q) => q.eq("documentId", documentId))
      .first();
    if (!issue) throw new Error("Original download is only available for reported presentation failures");

    const token = crypto.randomUUID();
    const now = Date.now();
    await ctx.db.insert("presentationDownloadGrants", {
      token,
      documentId,
      userId: user._id,
      expiresAt: now + 2 * 60 * 1000,
      createdAt: now,
    });
    return token;
  },
});

/** Consume and validate a download grant immediately before serving the original file. */
export const consumeDownloadGrant = internalMutation({
  args: { token: v.string() },
  handler: async (ctx, { token }) => {
    const grant = await ctx.db.query("presentationDownloadGrants")
      .withIndex("by_token", (q) => q.eq("token", token))
      .first();
    if (!grant) return null;
    await ctx.db.delete(grant._id);
    if (grant.expiresAt < Date.now()) return null;

    const doc = await ctx.db.get(grant.documentId);
    if (!doc || doc.status !== "approved" || !PPT_TYPES.includes(doc.fileType) || !doc.allowOriginalPresentationDownload) {
      return null;
    }
    const issue = await ctx.db.query("presentationIssues")
      .withIndex("by_document", (q) => q.eq("documentId", doc._id))
      .first();
    if (!issue) return null;
    const url = await ctx.storage.getUrl(doc.storageId);
    if (!url) return null;
    return { url, fileName: doc.fileName, fileType: doc.fileType };
  },
});

/** Admin inbox for PowerPoint incidents. */
export const adminList = query({
  args: {},
  handler: async (ctx) => {
    const admin = await getCurrentUser(ctx);
    if (!isAdmin(admin)) throw new Error("Admin access required");
    const rows = await ctx.db.query("presentationIssues").order("desc").take(100);
    return Promise.all(rows.map(async (issue) => {
      const doc = await ctx.db.get(issue.documentId);
      const reporter = issue.reporterId ? await ctx.db.get(issue.reporterId) : null;
      return {
        ...issue,
        documentTitle: doc?.title ?? "Deleted presentation",
        fileName: doc?.fileName ?? "",
        conversionStatus: doc?.presentationConversionStatus ?? "unknown",
        allowOriginalDownload: doc?.allowOriginalPresentationDownload ?? false,
        reporterName: reporter?.name ?? (issue.source === "conversion" ? "Automatic monitor" : "Former member"),
      };
    }));
  },
});

export const updateIssueStatus = mutation({
  args: { issueId: v.id("presentationIssues"), status: issueStatus },
  handler: async (ctx, args) => {
    const admin = await getCurrentUser(ctx);
    if (!isAdmin(admin)) throw new Error("Admin access required");
    const issue = await ctx.db.get(args.issueId);
    if (!issue) throw new Error("Presentation issue not found");
    await ctx.db.patch(args.issueId, { status: args.status, updatedAt: Date.now() });
    return true;
  },
});

/** Download permission is per document and can only be changed by an admin. */
export const setOriginalDownload = mutation({
  args: { documentId: v.id("documents"), enabled: v.boolean() },
  handler: async (ctx, args) => {
    const admin = await getCurrentUser(ctx);
    if (!isAdmin(admin)) throw new Error("Admin access required");
    const doc = await ctx.db.get(args.documentId);
    if (!doc || !PPT_TYPES.includes(doc.fileType)) throw new Error("PowerPoint presentation not found");
    if (args.enabled) {
      const hasIncident = await ctx.db.query("presentationIssues")
        .withIndex("by_document", (q) => q.eq("documentId", args.documentId))
        .first();
      if (!hasIncident) throw new Error("Original downloads can only be enabled for a reported PowerPoint failure");
    }
    await ctx.db.patch(args.documentId, { allowOriginalPresentationDownload: args.enabled });
    return args.enabled;
  },
});
