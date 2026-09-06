import { v } from "convex/values";
import { mutation, query } from "./_generated/server";
import { api } from "./_generated/api";
import { docCategoryValidator } from "./schema";
import {
  getCurrentUser,
  getSettings,
  isAdmin,
  logActivity,
  notifyUser,
} from "./helpers";

const MAX_FILE_SIZE = 30 * 1024 * 1024; // 30 MB
const ALLOWED_TYPES = [
  "application/pdf",
  "application/msword",
  "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
  "application/vnd.ms-powerpoint",
  "application/vnd.openxmlformats-officedocument.presentationml.presentation",
  "text/plain",
  "text/markdown",
];

/** Gives the client a one-time URL to upload a file into Convex storage. */
export const generateUploadUrl = mutation({
  args: {},
  handler: async (ctx) => {
    const user = await getCurrentUser(ctx);
    if (!user) throw new Error("Not signed in");
    if (user.isApproved === false) throw new Error("Account not approved yet");
    return await ctx.storage.generateUploadUrl();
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
    course: v.string(),
    fileName: v.string(),
    fileType: v.string(),
    fileSize: v.number(),
    storageId: v.id("_storage"),
  },
  handler: async (ctx, args) => {
    const user = await getCurrentUser(ctx);
    if (!user) throw new Error("Not signed in");
    if (user.isApproved === false) throw new Error("Account not approved yet");

    const title = args.title.trim();
    if (title.length < 3) throw new Error("Title must be at least 3 characters");
    if (args.fileSize <= 0) throw new Error("File looks empty");
    if (args.fileSize > MAX_FILE_SIZE) throw new Error("File exceeds the 30 MB limit");
    if (!ALLOWED_TYPES.includes(args.fileType)) {
      throw new Error("Only PDF, Word, PowerPoint and text files are allowed");
    }

    const settings = await getSettings(ctx);
    const status = settings.autoApproveUploads ? "approved" : "pending";

    const id = await ctx.db.insert("documents", {
      title: title.slice(0, 120),
      description: args.description.trim().slice(0, 500),
      category: args.category,
      course: args.course.slice(0, 80),
      fileName: args.fileName.slice(0, 200),
      fileType: args.fileType,
      fileSize: args.fileSize,
      storageId: args.storageId,
      uploadedBy: user._id,
      status,
      views: 0,
      section: "academix",
      createdAt: Date.now(),
    });

    // Keep the flexible tag index warm so course suggestions improve.
    await ctx.runMutation(api.tags.addTag, {
      label: args.course.slice(0, 80),
      kind: "course",
    });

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
        title: "Your upload is live in Academix",
        body: title,
        link: `/doc/${id}`,
      });
      const sameCourse = await ctx.db
        .query("users")
        .filter((q) =>
          q.and(
            q.eq(q.field("course"), args.course),
            q.neq(q.field("_id"), user._id),
          ),
        )
        .collect();
      await Promise.all(
        sameCourse.slice(0, 25).map((u) =>
          notifyUser(ctx, {
            userId: u._id,
            kind: "new-content",
            title: `New ${categoryLabel(args.category)} for ${args.course}`,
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

    return {
      ...doc,
      storageUrl,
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
 * Browse/search Academix. Only approved documents are visible to members.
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
    if (args.course) docs = docs.filter((d) => d.course === args.course);
    if (q) {
      docs = docs.filter(
        (d) =>
          d.title.toLowerCase().includes(q) ||
          d.description.toLowerCase().includes(q) ||
          d.course.toLowerCase().includes(q) ||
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
        return {
          ...d,
          storageUrl,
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

    if (sort === "most-saved") {
      rows.sort((a, b) => b.saveCount - a.saveCount);
    }
    return rows;
  },
});

const categoryLabel = (c: string) => {
  if (c === "past-paper") return "past paper";
  if (c === "lecture-notes") return "lecture notes";
  if (c === "reference-book") return "reference book";
  return "document";
};

/**
 * Trending this week: documents with the most views in the last 7 days
 * (counted from the activity log, keyed by document id).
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
    const scored = docs
      .map((d) => ({ doc: d, score: counts.get(d._id) ?? 0 }))
      .filter((x) => x.score > 0)
      .sort((a, b) => b.score - a.score)
      .slice(0, limit);
    return Promise.all(
      scored.map(async ({ doc }) => {
        const uploader = await ctx.db.get(doc.uploadedBy);
        const saves = await ctx.db
          .query("savedDocs")
          .withIndex("by_document", (q) => q.eq("documentId", doc._id))
          .collect();
        const storageUrl = await ctx.storage.getUrl(doc.storageId);
        return {
          ...doc,
          storageUrl,
          saveCount: saves.length,
          uploader: uploader
            ? { name: uploader.name ?? "Member", badge: uploader.badge }
            : null,
        };
      }),
    );
  },
});

/**
 * For you: the most-saved documents in the member's own course (falls back
 * to campus-wide most-saved when the member hasn't set a course yet).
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
    let pool = docs;
    if (me?.course) {
      const mine = docs.filter(
        (d) => d.course.toLowerCase() === me.course!.toLowerCase(),
      );
      if (mine.length > 0) pool = mine;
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
    return Promise.all(
      rows.slice(0, limit).map(async ({ d, saveCount }) => {
        const uploader = await ctx.db.get(d.uploadedBy);
        const storageUrl = await ctx.storage.getUrl(d.storageId);
        return {
          ...d,
          storageUrl,
          saveCount,
          uploader: uploader
            ? { name: uploader.name ?? "Member", badge: uploader.badge }
            : null,
        };
      }),
    );
  },
});

/** The member's own uploads, all statuses. */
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
      docs.map(async (d) => ({
        ...d,
        storageUrl: await ctx.storage.getUrl(d.storageId),
      })),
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

    await ctx.db.patch(args.id, {
      status: args.status,
      reviewedBy: admin!._id,
      reviewedAt: Date.now(),
      rejectReason: args.status === "rejected" ? args.reason : undefined,
    });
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
          title: "Your upload is live in Academix",
          body: doc.title,
          link: `/doc/${doc._id}`,
        });
        // Alert members of the same course about the fresh content.
        const sameCourse = await ctx.db
          .query("users")
          .filter((q) =>
            q.and(
              q.eq(q.field("course"), doc.course),
              q.neq(q.field("_id"), uploader._id),
            ),
          )
          .collect();
        await Promise.all(
          sameCourse.slice(0, 25).map((u) =>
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
            ? `${doc.title} — ${args.reason}`
            : doc.title,
          link: "/upload",
        });
      }
    }

    return await ctx.db.get(args.id);
  },
});

/**
 * Permanently remove a document. Only the uploader or an admin may delete a
 * file — nobody else can. The uploader can always remove their own material,
 * even once it's live; admins can remove anything.
 */
export const deleteDocument = mutation({
  args: { id: v.id("documents") },
  handler: async (ctx, { id }) => {
    const me = await getCurrentUser(ctx);
    if (!me) throw new Error("Not signed in");
    const doc = await ctx.db.get(id);
    if (!doc) throw new Error("Document not found");

    const ownerOrAdmin = doc.uploadedBy === me._id || isAdmin(me);
    if (!ownerOrAdmin) {
      throw new Error("Only the uploader or an admin can delete this file");
    }

    await ctx.db.delete(id);
    // Clean up saved references + study annotations.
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
    await ctx.storage.delete(doc.storageId);
  },
});