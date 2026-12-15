import { v } from "convex/values";
import { internalMutation, internalQuery } from "./_generated/server";
import type { Id } from "./_generated/dataModel";

/**
 * Database side of the rescue import from the previous Nexus deployment.
 *
 * These two functions stay in Convex's default runtime (they only touch the
 * database), because the file downloader in `migrations.ts` must run in the
 * Node runtime to get the larger memory budget it needs for big PDFs.
 */

const DOC_CATEGORIES = [
  "past-paper",
  "reference-book",
  "lecture-notes",
  "question-bank",
] as const;
type DocCategory = (typeof DOC_CATEGORIES)[number];

const ALLOWED_TYPES = [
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
];

const isCategory = (value: string): value is DocCategory =>
  (DOC_CATEGORIES as readonly string[]).includes(value);

/** Identity key used to avoid importing the same file twice. */
export const documentKey = (fileName: string, courses: string[]) =>
  `${fileName.trim().toLowerCase()}::${(courses[0] ?? "").trim().toLowerCase()}`;

/** Owner account plus the keys of everything already in this library. */
export const legacyImportState = internalQuery({
  args: { ownerEmail: v.string() },
  handler: async (
    ctx,
    { ownerEmail },
  ): Promise<{
    ownerId: Id<"users"> | null;
    ownerName: string | null;
    existing: string[];
  }> => {
    const email = ownerEmail.trim().toLowerCase();
    const user = await ctx.db
      .query("users")
      .withIndex("email", (q) => q.eq("email", email))
      .first();
    const rows = await ctx.db.query("documents").collect();
    return {
      ownerId: user?._id ?? null,
      ownerName: user?.name ?? null,
      existing: rows.map((doc) =>
        documentKey(
          doc.fileName,
          Array.isArray(doc.courseIds) && doc.courseIds.length > 0
            ? doc.courseIds
            : [doc.course],
        ),
      ),
    };
  },
});

/** Store one rescued document, owned by the member who runs the import. */
export const storeLegacyDocument = internalMutation({
  args: {
    ownerId: v.id("users"),
    title: v.string(),
    description: v.string(),
    category: v.string(),
    courses: v.array(v.string()),
    yearOfStudy: v.optional(v.string()),
    fileName: v.string(),
    fileType: v.string(),
    storageId: v.id("_storage"),
    storageIds: v.array(v.id("_storage")),
    views: v.number(),
    createdAt: v.number(),
  },
  handler: async (ctx, args) => {
    if (!isCategory(args.category)) throw new Error("Unsupported category");
    if (!ALLOWED_TYPES.includes(args.fileType)) {
      throw new Error("Unsupported file type");
    }
    const courses = [
      ...new Set(args.courses.map((c) => c.trim()).filter(Boolean)),
    ].slice(0, 6);
    if (courses.length === 0) courses.push("General");

    const key = documentKey(args.fileName, courses);
    const existingRows = await ctx.db.query("documents").collect();
    const duplicate = existingRows.some(
      (doc) =>
        documentKey(
          doc.fileName,
          Array.isArray(doc.courseIds) && doc.courseIds.length > 0
            ? doc.courseIds
            : [doc.course],
        ) === key,
    );
    if (duplicate) return null;

    const allIds = [args.storageId, ...args.storageIds];
    let totalBytes = 0;
    for (const storageId of allIds) {
      const metadata = await ctx.db.system.get("_storage", storageId);
      if (!metadata || metadata.size <= 0) {
        throw new Error("A rescued file is missing from storage");
      }
      totalBytes += metadata.size;
    }

    const id = await ctx.db.insert("documents", {
      title: args.title.trim().slice(0, 120) || args.fileName.slice(0, 120),
      description: args.description.trim().slice(0, 500),
      category: args.category,
      course: courses[0],
      courseIds: courses,
      yearOfStudy: args.yearOfStudy?.trim() || undefined,
      fileName: args.fileName.slice(0, 200),
      fileType: args.fileType,
      fileSize: totalBytes,
      storageId: args.storageId,
      storageIds: allIds.length > 1 ? allIds : undefined,
      uploadedBy: args.ownerId,
      status: "approved",
      views: Math.max(0, Math.floor(args.views)),
      section: "academix",
      createdAt: args.createdAt,
    });

    await ctx.db.insert("activityLog", {
      type: "upload",
      userId: args.ownerId,
      meta: `${args.title} (rescued)`,
      createdAt: Date.now(),
    });

    return id;
  },
});

/**
 * One-off repair for multi-page photos rescued before the importer stopped
 * adding the primary file twice. It only acts when the first two pages have
 * identical byte size, then removes the second copy from storage.
 */
export const removeDuplicateSecondPage = internalMutation({
  args: { documentId: v.id("documents") },
  handler: async (ctx, { documentId }) => {
    const doc = await ctx.db.get(documentId);
    if (!doc) throw new Error("Document not found");
    const ids = doc.storageIds ?? [];
    if (ids.length < 2) throw new Error("Document has no extra pages");
    const first = await ctx.db.system.get("_storage", ids[0]);
    const second = await ctx.db.system.get("_storage", ids[1]);
    if (!first || !second) throw new Error("A stored page is missing");
    if (first.size !== second.size) {
      throw new Error("The first two pages differ in size; not removing anything");
    }
    await ctx.storage.delete(ids[1]);
    const remaining = [ids[0], ...ids.slice(2)];
    await ctx.db.patch(documentId, {
      storageIds: remaining.length > 1 ? remaining : undefined,
      fileSize: Math.max(0, doc.fileSize - second.size),
    });
    return {
      fileName: doc.fileName,
      pagesBefore: ids.length,
      pagesAfter: remaining.length,
      removedBytes: second.size,
    };
  },
});
