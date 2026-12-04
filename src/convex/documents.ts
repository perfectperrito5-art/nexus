import { v } from "convex/values";
import { mutation, query } from "./_generated/server";
import { api, internal } from "./_generated/api";
import { docCategoryValidator } from "./schema";
import type { Id } from "./_generated/dataModel";
import { MutationCtx } from "./_generated/server";
import { normalizeStudyYear, resolveDocumentYear } from "./year";
import { matchesMemberYear } from "./year";
import {
  getCurrentUser,
  getSettings,
  isAdmin,
  logActivity,
  notifyUser,
} from "./helpers";

const MAX_DOCUMENT_SIZE = 40 * 1024 * 1024;
const MAX_RAW_UPLOAD_SIZE = 100 * 1024 * 1024;
const MAX_IMAGE_SIZE = 10 * 1024 * 1024;
const MAX_IMAGE_COUNT = 20;
const MAX_IMAGE_BATCH_SIZE = 100 * 1024 * 1024;
const isPowerPointType = (fileType: string) =>
  fileType === "application/vnd.openxmlformats-officedocument.presentationml.presentation" ||
  fileType === "application/vnd.ms-powerpoint";

/** Internal converter diagnostics must never leave public document queries. */
function withoutPresentationConversionError<T extends { presentationConversionError?: string }>(
  document: T,
): Omit<T, "presentationConversionError"> {
  const safeDocument = { ...document };
  delete safeDocument.presentationConversionError;
  return safeDocument;
}
const ALLOWED_TYPES = [
  "application/pdf",
  "application/msword",
  "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
  "application/vnd.ms-powerpoint",
  "application/vnd.openxmlformats-officedocument.presentationml.presentation",
  "text/plain",
  "text/markdown",
  "text/html",
  // Photos of past papers / notes — multi-photo uploads become pages.
  "image/jpeg",
  "image/png",
  "image/webp",
  "image/gif",
  "image/bmp",
  "image/heic",
  "image/heif",
];

/** All courses a document belongs to (courseIds, falling back to course). */
const docCourses = (doc: { course: string; courseIds?: string[] | null }): string[] => {
  const ids = Array.isArray(doc.courseIds) ? doc.courseIds : [];
  const all = [...ids];
  if (doc.course && !all.some((c) => c.toLowerCase() === doc.course.toLowerCase())) {
    all.push(doc.course);
  }
  return all.map((c) => c.trim()).filter(Boolean);
};

/** Case-insensitive "is this document tagged for that course?" */
const matchesCourse = (doc: { course: string; courseIds?: string[] | null }, target: string) => {
  const t = target.toLowerCase();
  return docCourses(doc).some((c) => c.toLowerCase() === t);
};

/** Members (excluding `excludeId`) who study any of the given courses, deduped. */
async function sameCourseUsers(
  ctx: MutationCtx,
  courses: string[],
  excludeId: string,
) {
  const lowered = courses.map((c) => c.toLowerCase());
  const users = await ctx.db.query("users").collect();
  const seen = new Set<string>();
  return users
    .filter((u) => {
      if (!u.course) return false;
      const c = u.course.toLowerCase();
      if (!lowered.includes(c)) return false;
      if (u._id === excludeId || seen.has(u._id)) return false;
      seen.add(u._id);
      return true;
    })
    .slice(0, 25);
}

/** Gives the client a one-time URL to upload a file into Convex storage. */
export const generateUploadUrl = mutation({
  args: {},
  handler: async (ctx) => {
    const user = await getCurrentUser(ctx);
    if (!user) throw new Error("Not signed in");
    if (user.isApproved === false) throw new Error("Account not approved yet");
    // Sweep abandoned staged blobs older than 24 hours when this member next uploads.
    const now = Date.now();
    const staged = await ctx.db
      .query("stagedUploads")
      .withIndex("by_user", (q) => q.eq("userId", user._id))
      .collect();
    for (const row of staged) {
      if (now - row.createdAt < 24 * 60 * 60 * 1000) continue;
      try {
        await ctx.storage.delete(row.storageId);
        await ctx.db.delete(row._id);
      } catch {
        // Keep the row so a later upload attempt can retry cleanup.
      }
    }
    return await ctx.storage.generateUploadUrl();
  },
});

/** Register an uploaded blob as belonging to this user's in-progress upload. */
export const registerStagedUpload = mutation({
  args: { storageId: v.id("_storage") },
  handler: async (ctx, { storageId }) => {
    const user = await getCurrentUser(ctx);
    if (!user) throw new Error("Not signed in");
    const metadata = await ctx.db.system.get("_storage", storageId);
    if (!metadata || metadata.size <= 0) throw new Error("Uploaded file is missing or empty");
    // Only accept recently created blobs here; an old document's storage ID
    // cannot be re-registered as a new upload and later removed by cleanup.
    if (Date.now() - metadata._creationTime > 10 * 60 * 1000) {
      throw new Error("This upload has expired. Please select the file again.");
    }
    // Temporary originals may exceed the final library limit. They are only
    // eligible for the authenticated optimization action and are deleted or
    // replaced before a document row can be created.
    if (metadata.size > MAX_RAW_UPLOAD_SIZE) throw new Error("File size is too large to process");
    if (metadata.contentType && !ALLOWED_TYPES.includes(metadata.contentType)) throw new Error("Unsupported uploaded file type");
    const existing = await ctx.db.query("stagedUploads").withIndex("by_storage", (q) => q.eq("storageId", storageId)).first();
    if (existing) {
      if (existing.userId !== user._id) throw new Error("This upload belongs to another user");
      return existing._id;
    }
    return await ctx.db.insert("stagedUploads", { storageId, userId: user._id, createdAt: Date.now() });
  },
});

/** Delete only this user's staged files; published document files are not eligible. */
export const cleanupStagedUploads = mutation({
  args: { storageIds: v.array(v.id("_storage")) },
  handler: async (ctx, { storageIds }) => {
    const user = await getCurrentUser(ctx);
    if (!user) throw new Error("Not signed in");
    // A storage ID may already be attached to a document (for example, if a
    // request was retried after the document mutation committed). Never delete
    // bytes that any document still references.
    const documents = await ctx.db.query("documents").collect();
    const referenced = new Set<string>();
    for (const doc of documents) {
      referenced.add(doc.storageId);
      for (const pageId of doc.storageIds ?? []) referenced.add(pageId);
      if (doc.presentationPdfStorageId) referenced.add(doc.presentationPdfStorageId);
    }
    for (const storageId of storageIds.slice(0, MAX_IMAGE_COUNT)) {
      const staged = await ctx.db.query("stagedUploads").withIndex("by_storage", (q) => q.eq("storageId", storageId)).first();
      if (!staged || staged.userId !== user._id) continue;
      if (referenced.has(storageId)) {
        await ctx.db.delete(staged._id);
        continue;
      }
      try {
        await ctx.storage.delete(storageId);
        await ctx.db.delete(staged._id);
      } catch {
        // Retain the staging record if storage deletion failed, for later cleanup.
      }
    }
  },
});
/**
 * Creates a document row for a file the member already uploaded to Convex
 * storage. Status depends on the admin's auto-approve setting.
 */
export const createDocument = mutation({
  args: {
    title: v.string(),
    description: v.string(),
    category: docCategoryValidator,
    course: v.optional(v.string()),
    courses: v.optional(v.array(v.string())),
    yearOfStudy: v.optional(v.string()),
    fileName: v.string(),
    fileType: v.string(),
    fileSize: v.number(),
    storageId: v.id("_storage"),
    storageIds: v.optional(v.array(v.id("_storage"))),
  },
  handler: async (ctx, args) => {
    const user = await getCurrentUser(ctx);
    if (!user) throw new Error("Not signed in");
    if (user.isApproved === false) throw new Error("Account not approved yet");

    const title = args.title.trim();
    if (title.length < 3) throw new Error("Title must be at least 3 characters");
    if (args.fileSize <= 0) throw new Error("File looks empty");
    if (!ALLOWED_TYPES.includes(args.fileType)) {
      throw new Error("Only PDF, Word, PowerPoint, text and photo files are allowed");
    }
    const extraIds = args.storageIds ?? [];
    const allStorageIds = [args.storageId, ...extraIds];
    if (new Set(allStorageIds).size !== allStorageIds.length) throw new Error("The upload contains duplicate file pages");
    const isImageDocument = args.fileType.startsWith("image/");
    if (isImageDocument && allStorageIds.length > MAX_IMAGE_COUNT) throw new Error("A past paper can contain at most 20 images");
    if (!isImageDocument && allStorageIds.length !== 1) throw new Error("Only image documents can contain multiple pages");

    // Verify actual Convex storage metadata, not client-declared sizes.
    const storageDetails = await Promise.all(allStorageIds.map(async (storageId) => {
      const [metadata, staged] = await Promise.all([
        ctx.db.system.get("_storage", storageId),
        ctx.db.query("stagedUploads").withIndex("by_storage", (q) => q.eq("storageId", storageId)).first(),
      ]);
      return { metadata, staged };
    }));
    const stagedRows: Array<{ _id: Id<"stagedUploads"> }> = [];
    let actualTotalBytes = 0;
    for (const { metadata, staged } of storageDetails) {
      if (!metadata) throw new Error("An uploaded file is missing from storage");
      if (metadata.size <= 0) throw new Error("An uploaded file is empty");
      if (!staged || staged.userId !== user._id) throw new Error("An uploaded file is not owned by this upload session");
      stagedRows.push(staged);
      actualTotalBytes += metadata.size;
      if (isImageDocument) {
        if (metadata.size > MAX_IMAGE_SIZE) throw new Error("Each image must be 10 MB or smaller");
        if (metadata.contentType && !metadata.contentType.startsWith("image/")) throw new Error("Every page in a photo document must be an image");
        if (metadata.contentType && !ALLOWED_TYPES.includes(metadata.contentType)) throw new Error("One of the image formats is not supported");
      } else {
        if (metadata.size > MAX_DOCUMENT_SIZE) throw new Error("Documents must be 40 MB or smaller");
        if (metadata.contentType && metadata.contentType !== args.fileType) throw new Error("The uploaded file type does not match its document type");
      }
    }
    const totalLimit = isImageDocument ? MAX_IMAGE_BATCH_SIZE : MAX_DOCUMENT_SIZE;
    if (actualTotalBytes > totalLimit) throw new Error(isImageDocument ? "The combined image selection must be 100 MB or smaller" : "Documents must be 40 MB or smaller");
    if (args.fileSize !== actualTotalBytes) throw new Error("The submitted file size does not match the stored files");

    // A file can serve several programmes — collect every course it's tagged
    // for; the first one is the primary (used as the card's main course).
    const rawCourses = [
      ...(args.courses ?? []),
      ...(args.course ? [args.course] : []),
    ];
    const courseList = [...new Set(rawCourses.map((c) => c.trim()).filter(Boolean))]
      .map((c) => c.slice(0, 80))
      .slice(0, 6);
    if (courseList.length === 0) {
      throw new Error("Pick at least one course for this file");
    }

    const settings = await getSettings(ctx);
    const status = settings.autoApproveUploads ? "approved" : "pending";

    const id = await ctx.db.insert("documents", {
      title: title.slice(0, 120),
      description: args.description.trim().slice(0, 500),
      category: args.category,
      course: courseList[0],
      courseIds: courseList,
      yearOfStudy: normalizeStudyYear(args.yearOfStudy),
      fileName: args.fileName.slice(0, 200),
      fileType: args.fileType,
      fileSize: args.fileSize,
      storageId: args.storageId,
      storageIds:
        extraIds.length > 0
          ? [args.storageId, ...extraIds].filter(
              (id, i, arr) => arr.indexOf(id) === i,
            )
          : undefined,
      uploadedBy: user._id,
      status,
      views: 0,
      section: "academix",
      createdAt: Date.now(),
      ...(status === "approved" && isPowerPointType(args.fileType)
        ? { presentationConversionStatus: "queued" as const, presentationConversionUpdatedAt: Date.now() }
        : {}),
    });

    // The document now owns the uploaded blobs; remove temporary staging rows.
    await Promise.all(stagedRows.map((row) => ctx.db.delete(row._id)));

    if (status === "approved" && (args.fileType === "application/vnd.openxmlformats-officedocument.presentationml.presentation" || args.fileType === "application/vnd.ms-powerpoint")) {
      await ctx.scheduler.runAfter(0, internal.presentationConversion.convertPresentation, { documentId: id });
    }

    // Keep the flexible tag index warm so course suggestions improve.
    for (const c of courseList) {
      await ctx.runMutation(api.tags.addTag, { label: c, kind: "course" });
    }

    // Keep the year in the tag index too, so upload suggestions can offer it
    // next time and search stays consistent with the shelves.
    const filedYear =
      normalizeStudyYear(args.yearOfStudy) ?? user.yearOfStudy ?? undefined;
    if (filedYear) {
      await ctx.runMutation(api.tags.addTag, {
        label: filedYear,
        kind: "year",
      });
    }

    await logActivity(ctx, {
      type: "upload",
      userId: user._id,
      meta: `${title} (${status})`,
    });

    // Rhythm layer: tell the uploader what happened, and alert members who
    // study the same course about fresh content (capped fan-out).
    if (status === "approved") {
      await notifyUser(ctx, {
        userId: user._id,
        kind: "approval",
        title: "Your upload is live in Academics",
        body: title,
        link: `/doc/${id}`,
      });
      const sameCourse = await sameCourseUsers(ctx, courseList, user._id);
      await Promise.all(
        sameCourse.map((u) =>
          notifyUser(ctx, {
            userId: u._id,
            kind: "new-content",
            title: `New ${categoryLabel(args.category)} for ${courseList[0]}`,
            body: title,
            link: `/doc/${id}`,
          }),
        ),
      );
    }

    return await ctx.db.get(id);
  },
});

/** Detail view for the reader: doc + storage URL + uploader + saved state. */
export const getDocument = query({
  args: { id: v.id("documents") },
  handler: async (ctx, { id }) => {
    const doc = await ctx.db.get(id);
    if (!doc || doc.status !== "approved") return null;

    const uploader = await ctx.db.get(doc.uploadedBy);
    const storageUrl = await ctx.storage.getUrl(doc.storageId);
    // If the bytes are gone (e.g. the file was deleted directly in the
    // Convex dashboard), the document must not appear anywhere in Nexus.
    if (!storageUrl) return null;
    // Every page of a photo document (single-photo docs just have the one).
    const pageIds =
      Array.isArray(doc.storageIds) && doc.storageIds.length > 0
        ? doc.storageIds
        : [doc.storageId];
    const pageUrls = (
      await Promise.all(pageIds.map((s) => ctx.storage.getUrl(s)))
    ).filter((u): u is string => !!u);

    let savedByMe = false;
    const me = await getCurrentUser(ctx);
    if (me) {
      const saved = await ctx.db
        .query("savedDocs")
        .withIndex("by_document", (q) => q.eq("documentId", id))
        .filter((q) => q.eq(q.field("userId"), me._id))
        .first();
      savedByMe = saved !== null;
    }

    const presentationHasIssue = isPowerPointType(doc.fileType)
      ? Boolean(await ctx.db.query("presentationIssues")
          .withIndex("by_document", (q) => q.eq("documentId", id))
          .first())
      : false;

    return {
      ...withoutPresentationConversionError(doc),
      // Never expose the original PowerPoint storage URL unless an admin explicitly enabled
      // original-file download for this exact document. PPTs are read through the generated PDF.
      storageUrl: isPowerPointType(doc.fileType) ? null : storageUrl,
      canDownloadOriginalPresentation:
        isPowerPointType(doc.fileType) && doc.allowOriginalPresentationDownload && presentationHasIssue,
      presentationHasIssue,
      presentationPdfUrl: doc.presentationPdfStorageId ? await ctx.storage.getUrl(doc.presentationPdfStorageId) : null,
      pageUrls: isPowerPointType(doc.fileType) ? [] : pageUrls,
      savedByMe,
      uploader: uploader
        ? {
            _id: uploader._id,
            name: uploader.name ?? "Member",
            badge: uploader.badge,
            customBadge: uploader.customBadge,
            course: uploader.course,
            role: uploader.role,
          }
        : null,
    };
  },
});

/** Records an open (traffic) and touches the reader's lastActiveAt. */
export const recordView = mutation({
  args: { id: v.id("documents") },
  handler: async (ctx, { id }) => {
    const doc = await ctx.db.get(id);
    if (!doc || doc.status !== "approved") return;
    await ctx.db.patch(id, { views: (doc.views ?? 0) + 1 });
    const me = await getCurrentUser(ctx);
    if (me) {
      await ctx.db.patch(me._id, { lastActiveAt: Date.now() });
      // meta = document id (stable key for 7-day trending counts).
      await logActivity(ctx, { type: "view", userId: me._id, meta: doc._id });
    }
  },
});

const SORT_OPTIONS = ["recent", "popular", "most-saved"] as const;

/**
 * Browse/search Academics. Only approved documents are visible to members.
 */
export const listDocuments = query({
  args: {
    q: v.optional(v.string()),
    category: v.optional(docCategoryValidator),
    course: v.optional(v.string()),
    sort: v.optional(v.union(...SORT_OPTIONS.map((s) => v.literal(s)))),
    limit: v.optional(v.number()),
  },
  handler: async (ctx, args) => {
    const limit = Math.min(args.limit ?? 60, 100);
    const q = (args.q ?? "").trim().toLowerCase();

    let docs = await ctx.db
      .query("documents")
      .withIndex("by_section_status", (idx) =>
        idx.eq("section", "academix").eq("status", "approved"),
      )
      .collect();

    if (args.category) docs = docs.filter((d) => d.category === args.category);
    if (args.course) docs = docs.filter((d) => matchesCourse(d, args.course!));
    if (q) {
      docs = docs.filter(
        (d) =>
          d.title.toLowerCase().includes(q) ||
          d.description.toLowerCase().includes(q) ||
          d.course.toLowerCase().includes(q) ||
          docCourses(d).some((c) => c.toLowerCase().includes(q)) ||
          d.fileName.toLowerCase().includes(q),
      );
    }

    const sort = args.sort ?? "recent";
    docs.sort((a, b) => {
      if (sort === "popular") return (b.views ?? 0) - (a.views ?? 0);
      if (sort === "most-saved") {
        // Saved counts are computed below; a first pass on recency keeps the
        // ordering stable before the second pass in the client.
        return b.createdAt - a.createdAt;
      }
      return b.createdAt - a.createdAt;
    });
    docs = docs.slice(0, limit);

    // Attach uploader info + saved counts.
    const rows = await Promise.all(
      docs.map(async (d) => {
        const uploader = await ctx.db.get(d.uploadedBy);
        const saves = await ctx.db
          .query("savedDocs")
          .withIndex("by_document", (q) => q.eq("documentId", d._id))
          .collect();
        const storageUrl = await ctx.storage.getUrl(d.storageId);
        // Skip documents whose bytes are gone (deleted via the dashboard).
        if (!storageUrl) return null;
        return {
          ...withoutPresentationConversionError(d),
          storageUrl: isPowerPointType(d.fileType) ? null : storageUrl,
          saveCount: saves.length,
          uploader: uploader
            ? {
                name: uploader.name ?? "Member",
                badge: uploader.badge,
                customBadge: uploader.customBadge,
                course: uploader.course,
              }
            : null,
        };
      }),
    );
    const visible = rows.filter(
      (r): r is NonNullable<(typeof rows)[number]> => r !== null,
    );

    if (sort === "most-saved") {
      visible.sort((a, b) => b.saveCount - a.saveCount);
    }
    return visible;
  },
});

/**
 * New this week: the freshest uploads aimed at the member's own course and
 * year. Scoped like `listForYou` but purely chronological — this shelf answers
 * "what landed for me lately", not "what's popular".
 *
 * Strict, like `listForYou`: course, then year, no fallbacks — a thin year
 * shows an empty shelf instead of other courses' uploads.
 */
export const listNewForMember = query({
  args: { limit: v.optional(v.number()) },
  handler: async (ctx, args) => {
    const me = await getCurrentUser(ctx);
    const limit = Math.min(args.limit ?? 6, 12);
    const docs = await ctx.db
      .query("documents")
      .withIndex("by_section_status", (idx) =>
        idx.eq("section", "academix").eq("status", "approved"),
      )
      .collect();

    const uploaderIds = Array.from(new Set(docs.map((d) => d.uploadedBy)));
    const uploaderYears = new Map<string, string | null | undefined>();
    const uploaderRows = await Promise.all(uploaderIds.map((id) => ctx.db.get(id)));
    uploaderRows.forEach((u) => {
      if (u) uploaderYears.set(u._id, u.yearOfStudy);
    });
    const yearOf = (d: (typeof docs)[number]) =>
      resolveDocumentYear(
        d.yearOfStudy,
        uploaderYears.get(d.uploadedBy),
        d.title,
        d.description,
      );

    // Strict scoping: course first, then year of study. Neither step falls
    // back — a course or year with no uploads shows an empty shelf rather
    // than borrowing another course's files. (Trending stays campus-wide.)
    // A document with no declared year remains a wildcard inside its course:
    // unknown is not the same as "a different year".
    let pool = docs;
    if (me?.course) {
      pool = docs.filter((d) => matchesCourse(d, me.course!));
    }
    if (me?.yearOfStudy) {
      pool = pool.filter((d) => matchesMemberYear(yearOf(d), me.yearOfStudy));
    }

    pool.sort((a, b) => b.createdAt - a.createdAt);
    const rows = await Promise.all(
      pool.slice(0, limit).map(async (d) => {
        const uploader = await ctx.db.get(d.uploadedBy);
        const saves = await ctx.db
          .query("savedDocs")
          .withIndex("by_document", (q) => q.eq("documentId", d._id))
          .collect();
        const storageUrl = await ctx.storage.getUrl(d.storageId);
        if (!storageUrl) return null;
        return {
          ...withoutPresentationConversionError(d),
          storageUrl: isPowerPointType(d.fileType) ? null : storageUrl,
          saveCount: saves.length,
          uploader: uploader
            ? {
                name: uploader.name ?? "Member",
                badge: uploader.badge,
                customBadge: uploader.customBadge,
              }
            : null,
        };
      }),
    );
    return rows.filter(
      (r): r is NonNullable<(typeof rows)[number]> => r !== null,
    );
  },
});

const categoryLabel = (c: string) => {
  if (c === "past-paper") return "past paper";
  if (c === "lecture-notes") return "lecture notes";
  if (c === "reference-book") return "reference book";
  return "document";
};

/**
 * Trending this week: campus-wide, ignoring course and year entirely — the
 * point of this shelf is to show what the whole cohort is studying right now.
 *
 * Engagement is views *plus* saves, not views alone. Views come from the
 * activity log (keyed by document id); saves are counted from savedDocs, which
 * carries its own timestamp — the activity log records a save by title, not by
 * id, so it cannot be joined reliably. A save is weighted double: someone
 * choosing to keep a file for offline study is a stronger signal than someone
 * who merely opened it.
 */
export const listTrending = query({
  args: { limit: v.optional(v.number()) },
  handler: async (ctx, args) => {
    const limit = Math.min(args.limit ?? 6, 12);
    const weekAgo = Date.now() - 7 * 86400000;
    const docs = await ctx.db
      .query("documents")
      .withIndex("by_section_status", (idx) =>
        idx.eq("section", "academix").eq("status", "approved"),
      )
      .collect();
    const views = await ctx.db
      .query("activityLog")
      .withIndex("by_type_created", (idx) => idx.eq("type", "view"))
      .collect();
    const recentViews = views.filter((v) => v.createdAt >= weekAgo && v.meta);
    const counts = new Map<string, number>();
    for (const v of recentViews) {
      if (v.meta) counts.set(v.meta, (counts.get(v.meta) ?? 0) + 1);
    }

    // Saves this week, counted per document from the savedDocs table.
    const saves = await ctx.db
      .query("savedDocs")
      .withIndex("by_user")
      .collect();
    const saveCounts = new Map<string, number>();
    for (const s of saves) {
      if (s.savedAt >= weekAgo) {
        saveCounts.set(s.documentId, (saveCounts.get(s.documentId) ?? 0) + 1);
      }
    }

    const scored = docs
      .map((d) => ({
        doc: d,
        score: (counts.get(d._id) ?? 0) + (saveCounts.get(d._id) ?? 0) * 2,
      }))
      .filter((x) => x.score > 0)
      .sort((a, b) => b.score - a.score)
      .slice(0, limit);
    const rows = await Promise.all(
      scored.map(async ({ doc }) => {
        const uploader = await ctx.db.get(doc.uploadedBy);
        const saves = await ctx.db
          .query("savedDocs")
          .withIndex("by_document", (q) => q.eq("documentId", doc._id))
          .collect();
        const storageUrl = await ctx.storage.getUrl(doc.storageId);
        // Skip documents whose bytes are gone (deleted via the dashboard).
        if (!storageUrl) return null;
        return {
          ...withoutPresentationConversionError(doc),
          storageUrl: isPowerPointType(doc.fileType) ? null : storageUrl,
          saveCount: saves.length,
          uploader: uploader
            ? {
                name: uploader.name ?? "Member",
                badge: uploader.badge,
                customBadge: uploader.customBadge,
              }
            : null,
        };
      }),
    );
    return rows.filter(
      (r): r is NonNullable<(typeof rows)[number]> => r !== null,
    );
  },
});

/**
 * For you: the most-saved documents in the member's own course AND year of
 * study.
 *
 * Scoping is strict and never falls back: course first, then year. A course
 * with no uploads yet — or a year with none — shows an empty shelf instead of
 * borrowing another course's material; only Trending is campus-wide. A
 * document with no declared year stays a wildcard inside its course.
 */
export const listForYou = query({
  args: { limit: v.optional(v.number()) },
  handler: async (ctx, args) => {
    const me = await getCurrentUser(ctx);
    const limit = Math.min(args.limit ?? 6, 12);
    const docs = await ctx.db
      .query("documents")
      .withIndex("by_section_status", (idx) =>
        idx.eq("section", "academix").eq("status", "approved"),
      )
      .collect();

    // Year is resolved per document (explicit -> uploader -> title/description),
    // so the uploader rows are read once up front rather than per candidate.
    const uploaderIds = Array.from(new Set(docs.map((d) => d.uploadedBy)));
    const uploaderYears = new Map<string, string | null | undefined>();
    const uploaderRows = await Promise.all(uploaderIds.map((id) => ctx.db.get(id)));
    uploaderRows.forEach((u) => {
      if (u) uploaderYears.set(u._id, u.yearOfStudy);
    });
    const yearOf = (d: (typeof docs)[number]) =>
      resolveDocumentYear(
        d.yearOfStudy,
        uploaderYears.get(d.uploadedBy),
        d.title,
        d.description,
      );

    // Strict scoping: course first, then year of study. Neither step falls
    // back — a course or year with no uploads shows an empty shelf rather
    // than borrowing another course's files. (Trending stays campus-wide.)
    // A document with no declared year remains a wildcard inside its course:
    // unknown is not the same as "a different year".
    let pool = docs;
    if (me?.course) {
      pool = docs.filter((d) => matchesCourse(d, me.course!));
    }
    if (me?.yearOfStudy) {
      pool = pool.filter((d) => matchesMemberYear(yearOf(d), me.yearOfStudy));
    }
    const rows = await Promise.all(
      pool.map(async (d) => {
        const saves = await ctx.db
          .query("savedDocs")
          .withIndex("by_document", (q) => q.eq("documentId", d._id))
          .collect();
        return { d, saveCount: saves.length };
      }),
    );
    rows.sort((a, b) => b.saveCount - a.saveCount);
    const picked = await Promise.all(
      rows.slice(0, limit).map(async ({ d, saveCount }) => {
        const uploader = await ctx.db.get(d.uploadedBy);
        const storageUrl = await ctx.storage.getUrl(d.storageId);
        // Skip documents whose bytes are gone (deleted via the dashboard).
        if (!storageUrl) return null;
        return {
          ...withoutPresentationConversionError(d),
          storageUrl: isPowerPointType(d.fileType) ? null : storageUrl,
          saveCount,
          uploader: uploader
            ? {
                name: uploader.name ?? "Member",
                badge: uploader.badge,
                customBadge: uploader.customBadge,
              }
            : null,
        };
      }),
    );
    return picked.filter(
      (r): r is NonNullable<(typeof picked)[number]> => r !== null,
    );
  },
});

/** The member's own uploads, all statuses. Rows whose bytes are gone
 * (file deleted directly in the Convex dashboard) are flagged with
 * fileMissing so the uploader sees exactly what happened — and can
 * remove the dead row — instead of hitting a broken reader. */
export const myUploads = query({
  args: {},
  handler: async (ctx) => {
    const me = await getCurrentUser(ctx);
    if (!me) return [];
    const docs = await ctx.db
      .query("documents")
      .withIndex("by_uploadedBy", (q) => q.eq("uploadedBy", me._id))
      .collect();
    docs.sort((a, b) => b.createdAt - a.createdAt);
    return Promise.all(
      docs.map(async (d) => {
        const storageUrl = await ctx.storage.getUrl(d.storageId);
        return {
          ...withoutPresentationConversionError(d),
          storageUrl: isPowerPointType(d.fileType) ? null : storageUrl,
          fileMissing: !storageUrl,
        };
      }),
    );
  },
});

const requireAdmin = (user: { role?: string | null } | null) => {
  if (!isAdmin(user)) throw new Error("Admin access required");
};

/** Approve or reject a pending upload (admin). */
export const reviewDocument = mutation({
  args: {
    id: v.id("documents"),
    status: v.union(v.literal("approved"), v.literal("rejected")),
    reason: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    const admin = await getCurrentUser(ctx);
    requireAdmin(admin);
    const doc = await ctx.db.get(args.id);
    if (!doc) throw new Error("Document not found");

    // Never approve a file whose bytes are gone (e.g. the blob was deleted
    // directly in the Convex dashboard) — it would go live unreadable.
    if (args.status === "approved" && !(await ctx.storage.getUrl(doc.storageId))) {
      throw new Error(
        "The file's data is missing : it was likely deleted from the database directly. Remove it and ask the uploader to upload again.",
      );
    }

    await ctx.db.patch(args.id, {
      status: args.status,
      ...(args.status === "approved" && isPowerPointType(doc.fileType) && doc.presentationConversionStatus !== "ready"
        ? { presentationConversionStatus: "queued" as const, presentationConversionUpdatedAt: Date.now() }
        : {}),
      reviewedBy: admin!._id,
      reviewedAt: Date.now(),
      rejectReason: args.status === "rejected" ? args.reason : undefined,
    });
    if (args.status === "approved" && (doc.fileType === "application/vnd.openxmlformats-officedocument.presentationml.presentation" || doc.fileType === "application/vnd.ms-powerpoint") && doc.presentationConversionStatus !== "ready") {
      await ctx.scheduler.runAfter(0, internal.presentationConversion.convertPresentation, { documentId: args.id });
    }

    await logActivity(ctx, {
      type: args.status,
      userId: admin!._id,
      meta: doc.title,
    });

    // Tell the uploader what happened to their material.
    const uploader = await ctx.db.get(doc.uploadedBy);
    if (uploader) {
      if (args.status === "approved") {
        await notifyUser(ctx, {
          userId: uploader._id,
          kind: "approval",
          title: "Your upload is live in Academics",
          body: doc.title,
          link: `/doc/${doc._id}`,
        });
        // Alert members of the same course about the fresh content.
        const sameCourse = await sameCourseUsers(
          ctx,
          docCourses(doc),
          uploader._id,
        );
        await Promise.all(
          sameCourse.map((u) =>
            notifyUser(ctx, {
              userId: u._id,
              kind: "new-content",
              title: `New ${categoryLabel(doc.category)} for ${doc.course}`,
              body: doc.title,
              link: `/doc/${doc._id}`,
            }),
          ),
        );
      } else {
        await notifyUser(ctx, {
          userId: uploader._id,
          kind: "approval",
          title: "Your upload was not approved",
          body: args.reason
            ? `${doc.title} : ${args.reason}`
            : doc.title,
          link: "/upload",
        });
      }
    }

    return await ctx.db.get(args.id);
  },
});

/**
 * Permanently remove a document and everything that points at it. Only the
 * uploader or an admin may delete a file — the uploader can always remove
 * their own material, even once it's live; admins can remove anything.
 *
 * Self-healing: if the row was already deleted elsewhere (e.g. directly in
 * the Convex dashboard) this does NOT throw — it sweeps up any leftover
 * references instead, so Nexus and the database can never disagree.
 */
export const deleteDocument = mutation({
  args: { id: v.id("documents") },
  handler: async (ctx, { id }) => {
    const me = await getCurrentUser(ctx);
    if (!me) throw new Error("Not signed in");
    const doc = await ctx.db.get(id);

    if (!doc) {
      // Row already gone — purge whatever still points at it and finish.
      await purgeDocumentReferences(ctx, id, null);
      return;
    }

    const ownerOrAdmin = doc.uploadedBy === me._id || isAdmin(me);
    if (!ownerOrAdmin) {
      throw new Error("Only the uploader or an admin can delete this file");
    }

    await ctx.db.delete(id);
    await purgeDocumentReferences(ctx, id, doc);
  },
});

/** Removes every reference to a document: library saves, study annotations,
 * reading progress — and (best-effort) the stored bytes. A blob that was
 * already deleted must never roll the cleanup back. */
async function purgeDocumentReferences(
  ctx: MutationCtx,
  id: Id<"documents">,
  doc: { storageId: Id<"_storage">; storageIds?: Id<"_storage">[]; presentationPdfStorageId?: Id<"_storage"> } | null,
) {
  const saved = await ctx.db
    .query("savedDocs")
    .withIndex("by_document", (q) => q.eq("documentId", id))
    .collect();
  await Promise.all(saved.map((s) => ctx.db.delete(s._id)));

  const annotations = await ctx.db
    .query("annotations")
    .withIndex("by_document", (q) => q.eq("documentId", id))
    .collect();
  await Promise.all(annotations.map((a) => ctx.db.delete(a._id)));

  const progress = await ctx.db
    .query("readingProgress")
    .withIndex("by_document", (q) => q.eq("documentId", id))
    .collect();
  await Promise.all(progress.map((p) => ctx.db.delete(p._id)));

  if (!doc) return;
  // Remove every stored page (photo documents keep one storage id per page).
  const allIds =
    Array.isArray(doc.storageIds) && doc.storageIds.length > 0
      ? [doc.storageId, ...doc.storageIds].filter(
          (sid, i, arr) => arr.indexOf(sid) === i,
        )
      : [doc.storageId];
  if (doc.presentationPdfStorageId) allIds.push(doc.presentationPdfStorageId);
  for (const sid of allIds) {
    try {
      await ctx.storage.delete(sid);
    } catch {
      // Already gone (e.g. deleted via the dashboard) — keep cleaning up.
    }
  }
}