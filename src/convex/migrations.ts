import { v } from "convex/values";
import {
  internalAction,
  internalMutation,
  internalQuery,
} from "./_generated/server";
import { internal } from "./_generated/api";
import type { Id } from "./_generated/dataModel";

/**
 * One-way rescue of the library from the previous Nexus deployment
 * (kiutstudyhub.freebuff.app / colorful-bullfrog-422) into this one.
 *
 * The old site's sign-in is dead, but its public reader queries and its file
 * bytes are still served anonymously, so the import never needs the old
 * account: it reads `documents:listDocuments` over the HTTP API, downloads
 * each file (and every extra photo page) from `/api/storage/<id>`, stores the
 * bytes here, and writes a document row owned by the member whose email is
 * given. Re-running is safe: anything already imported is skipped.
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

const MAX_DOCUMENT_SIZE = 40 * 1024 * 1024;
const MAX_IMAGE_SIZE = 10 * 1024 * 1024;
const MAX_IMAGE_COUNT = 20;

type ImportPreview = {
  dryRun: true;
  owner: string;
  totalInPreviousLibrary: number;
  alreadyHere: number;
  wouldImport: string[];
  remainingAfterThisRun: number;
};

type ImportOutcome = {
  owner: string;
  imported: string[];
  skipped: string[];
  failed: Array<{ fileName: string; reason: string }>;
  remaining: number;
};

type LegacyDocument = {
  _id: string;
  title?: string;
  description?: string;
  category?: string;
  course?: string;
  courseIds?: string[];
  yearOfStudy?: string;
  fileName?: string;
  fileType?: string;
  fileSize?: number;
  storageId?: string;
  storageUrl?: string | null;
  storageIds?: string[];
  views?: number;
  createdAt?: number;
};

const isCategory = (value: string): value is DocCategory =>
  (DOC_CATEGORIES as readonly string[]).includes(value);

const normaliseBase = (raw: string): string => {
  const trimmed = raw.trim().replace(/\/+$/, "");
  if (!/^https:\/\/[a-z0-9.-]+$/i.test(trimmed)) {
    throw new Error(
      "Pass the previous deployment's HTTPS host, for example https://colorful-bullfrog-422.convex.cloud",
    );
  }
  return trimmed;
};

const legacyQuery = async (
  base: string,
  path: string,
  args: Record<string, unknown>,
): Promise<unknown> => {
  const response = await fetch(`${base}/api/query`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ path, args, format: "json" }),
    signal: AbortSignal.timeout(60_000),
  });
  if (!response.ok) {
    throw new Error(`The previous deployment answered ${response.status}.`);
  }
  const payload = (await response.json()) as {
    status?: string;
    value?: unknown;
    errorMessage?: string;
  };
  if (payload.status !== "success") {
    throw new Error(
      `The previous deployment refused ${path}: ${
        payload.errorMessage ?? "unknown response"
      }`,
    );
  }
  return payload.value;
};

/** Identity key used to avoid importing the same file twice. */
const documentKey = (fileName: string, courses: string[]) =>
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
 * Run from the project on your own machine (it has the deployment's admin
 * auth), for example:
 *
 *   npx convex run migrations:importPreviousLibrary \
 *     '{"legacyDeploymentUrl":"https://colorful-bullfrog-422.convex.cloud","ownerEmail":"you@example.com","limit":3}'
 *
 * Repeat with `limit` until `remaining` is 0. Pass `"dryRun":true` first to see
 * what would be copied without writing anything.
 */
export const importPreviousLibrary = internalAction({
  args: {
    legacyDeploymentUrl: v.string(),
    ownerEmail: v.string(),
    limit: v.optional(v.number()),
    dryRun: v.optional(v.boolean()),
  },
  handler: async (ctx, args): Promise<ImportOutcome | ImportPreview> => {
    const base = normaliseBase(args.legacyDeploymentUrl);
    const state = await ctx.runQuery(internal.migrations.legacyImportState, {
      ownerEmail: args.ownerEmail,
    });
    if (!state.ownerId) {
      throw new Error(
        `No Nexus account uses ${args.ownerEmail}. Sign in to Nexus once, then run the import again.`,
      );
    }

    const payloadDocs = (await legacyQuery(
      base,
      "documents:listDocuments",
      { limit: 100 },
    )) as LegacyDocument[] | null;
    if (!Array.isArray(payloadDocs)) {
      throw new Error(
        "The previous deployment did not return its library.",
      );
    }

    const seen = new Set(state.existing);
    const candidates = payloadDocs.filter((doc) => {
      if (!doc.storageId || !doc.fileName || !doc.fileType) return false;
      if (!isCategory(doc.category ?? "")) return false;
      if (!ALLOWED_TYPES.includes(doc.fileType)) return false;
      const courses = [
        ...(doc.courseIds ?? []),
        ...(doc.course ? [doc.course] : []),
      ];
      if (courses.length === 0) return false;
      const key = documentKey(doc.fileName, courses);
      if (seen.has(key)) return false;
      seen.add(key);
      return true;
    });

    const batchSize = Math.min(Math.max(args.limit ?? 3, 1), 10);
    const batch = candidates.slice(0, batchSize);
    const remaining = Math.max(0, candidates.length - batch.length);

    if (args.dryRun) {
      return {
        dryRun: true,
        owner: state.ownerName ?? args.ownerEmail,
        totalInPreviousLibrary: payloadDocs.length,
        alreadyHere: state.existing.length,
        wouldImport: batch.map((doc) => doc.fileName ?? "untitled"),
        remainingAfterThisRun: remaining,
      };
    }

    const imported: string[] = [];
    const skipped: string[] = [];
    const failed: Array<{ fileName: string; reason: string }> = [];

    for (const doc of batch) {
      const fileName = doc.fileName ?? "untitled";
      const fileType = doc.fileType ?? "";
      const isImage = fileType.startsWith("image/");
      const expected = doc.fileSize ?? 0;

      const stored: Id<"_storage">[] = [];
      try {
        // The previous deployment serves files under UUID paths, not the
        // storage ids stored on the row, so use the URLs it hands out: the
        // document's own `storageUrl` plus every extra page from
        // `getDocument`. (PowerPoint reads through a generated PDF, which this
        // import does not need: none of the rescued files are presentations.)
        const urls: string[] = [];
        const primary =
          typeof doc.storageUrl === "string" &&
          doc.storageUrl.startsWith("https://")
            ? doc.storageUrl
            : null;
        if (!primary) {
          throw new Error("the previous deployment has no readable file URL");
        }
        urls.push(primary);
        if ((doc.storageIds ?? []).length > 0) {
          const detail = (await legacyQuery(base, "documents:getDocument", {
            id: doc._id,
          })) as { pageUrls?: string[] } | null;
          const pageUrls = (detail?.pageUrls ?? []).filter(
            (url): url is string =>
              typeof url === "string" && url.startsWith("https://"),
          );
          if (pageUrls.length === 0) {
            throw new Error("its extra photo pages could not be located");
          }
          urls.push(...pageUrls);
        }

        if (isImage && urls.length > MAX_IMAGE_COUNT) {
          skipped.push(`${fileName} (more than ${MAX_IMAGE_COUNT} pages)`);
          continue;
        }
        if (!isImage && expected > MAX_DOCUMENT_SIZE) {
          skipped.push(`${fileName} (over the 40 MB limit)`);
          continue;
        }

        for (const url of urls) {
          const fileResponse = await fetch(url, {
            signal: AbortSignal.timeout(120_000),
          });
          if (!fileResponse.ok) {
            throw new Error(`file download answered ${fileResponse.status}`);
          }
          const bytes = await fileResponse.arrayBuffer();
          if (bytes.byteLength === 0) throw new Error("file was empty");
          if (isImage && bytes.byteLength > MAX_IMAGE_SIZE) {
            throw new Error("an image is over the 10 MB limit");
          }
          stored.push(
            await ctx.storage.store(
              new Blob([bytes], { type: fileType || "application/octet-stream" }),
            ),
          );
        }

        const courses = [
          ...(doc.courseIds ?? []),
          ...(doc.course ? [doc.course] : []),
        ];
        const inserted = await ctx.runMutation(
          internal.migrations.storeLegacyDocument,
          {
            ownerId: state.ownerId,
            title: doc.title ?? fileName,
            description: doc.description ?? "",
            category: doc.category as string,
            courses,
            yearOfStudy: doc.yearOfStudy,
            fileName,
            fileType,
            storageId: stored[0],
            storageIds: stored.slice(1),
            views: doc.views ?? 0,
            createdAt: doc.createdAt ?? Date.now(),
          },
        );
        if (inserted === null) {
          skipped.push(fileName);
          for (const id of stored) {
            await ctx.storage.delete(id).catch(() => undefined);
          }
        } else {
          imported.push(fileName);
        }
      } catch (error) {
        for (const id of stored) {
          await ctx.storage.delete(id).catch(() => undefined);
        }
        failed.push({
          fileName,
          reason: error instanceof Error ? error.message : String(error),
        });
      }
    }

    return {
      owner: state.ownerName ?? args.ownerEmail,
      imported,
      skipped,
      failed,
      remaining,
    };
  },
});
