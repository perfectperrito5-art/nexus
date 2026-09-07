import { v } from "convex/values";
import { mutation, query } from "./_generated/server";
import { getCurrentUser, getSettings, isAdmin, isSuperAdmin, logActivity } from "./helpers";

const requireAdmin = (user: { role?: string | null } | null) => {
  if (!isAdmin(user)) throw new Error("Admin access required");
};

/** All members with lightweight per-user counters (admin). */
export const listUsers = query({
  args: {},
  handler: async (ctx) => {
    const admin = await getCurrentUser(ctx);
    requireAdmin(admin);
    const users = await ctx.db.query("users").collect();
    const settings = await getSettings(ctx);

    const rows = await Promise.all(
      users.map(async (u) => {
        const uploads = await ctx.db
          .query("documents")
          .withIndex("by_uploadedBy", (q) => q.eq("uploadedBy", u._id))
          .collect();
        const saved = await ctx.db
          .query("savedDocs")
          .withIndex("by_user", (q) => q.eq("userId", u._id))
          .collect();
        const payment = await ctx.db
          .query("payments")
          .withIndex("by_month", (q) => q.eq("month", settings.billingMonth))
          .filter((q) => q.eq(q.field("userId"), u._id))
          .first();
        return {
          _id: u._id,
          name: u.name ?? "Member",
          email: u.email,
          image: u.image,
          role: u.role ?? "user",
          badge: u.badge,
          customBadge: u.customBadge,
          course: u.course,
          regNumber: u.regNumber,
          yearOfStudy: u.yearOfStudy,
          isApproved: u.isApproved ?? false,
          isOnboarded: u.isOnboarded ?? false,
          lastActiveAt: u.lastActiveAt ?? null,
          _creationTime: u._creationTime,
          uploads: uploads.length,
          saved: saved.length,
          paymentStatus: payment?.status ?? "unpaid",
        };
      }),
    );
    rows.sort((a, b) => b._creationTime - a._creationTime);
    return rows;
  },
});

/** All documents with uploader info (admin). */
export const listAllDocuments = query({
  args: { status: v.optional(v.union(v.literal("pending"), v.literal("approved"), v.literal("rejected"))) },
  handler: async (ctx, args) => {
    const admin = await getCurrentUser(ctx);
    requireAdmin(admin);
    let docs = await ctx.db.query("documents").collect();
    if (args.status) docs = docs.filter((d) => d.status === args.status);
    docs.sort((a, b) => b.createdAt - a.createdAt);
    return Promise.all(
      docs.map(async (d) => {
        const uploader = await ctx.db.get(d.uploadedBy);
        const storageUrl = await ctx.storage.getUrl(d.storageId);
        // Bytes gone (e.g. file deleted directly in the Convex dashboard) →
        // flagged so the panel never approves a document it cannot serve.
        return {
          ...d,
          storageUrl,
          fileMissing: !storageUrl,
          uploader: uploader
            ? { name: uploader.name ?? "Member", email: uploader.email, badge: uploader.badge }
            : null,
        };
      }),
    );
  },
});

/** Approve / reject a member account (admin). */
export const setUserApproval = mutation({
  args: { userId: v.id("users"), approved: v.boolean() },
  handler: async (ctx, args) => {
    const admin = await getCurrentUser(ctx);
    requireAdmin(admin);
    const target = await ctx.db.get(args.userId);
    if (!target) throw new Error("User not found");
    if (isSuperAdmin(target) && !args.approved) {
      throw new Error("The superadmin account cannot be removed");
    }
    await ctx.db.patch(args.userId, { isApproved: args.approved });
    await logActivity(ctx, {
      type: args.approved ? "approve" : "reject",
      userId: admin!._id,
      meta: target.name ?? target.email ?? "member",
    });
  },
});

/** Make a member an admin, or demote an admin back to member. */
export const setUserRole = mutation({
  args: {
    userId: v.id("users"),
    role: v.union(v.literal("admin"), v.literal("user")),
  },
  handler: async (ctx, args) => {
    const admin = await getCurrentUser(ctx);
    requireAdmin(admin);
    const target = await ctx.db.get(args.userId);
    if (!target) throw new Error("User not found");

    if (isSuperAdmin(target)) {
      // The superadmin's role can only be changed by themselves.
      if (target._id !== admin!._id) {
        throw new Error("Only the superadmin can change their own role");
      }
      await ctx.db.patch(target._id, { role: args.role });
      await logActivity(ctx, { type: "role", userId: admin!._id, meta: "superadmin changed own role" });
      return;
    }

    await ctx.db.patch(target._id, { role: args.role });
    await logActivity(ctx, {
      type: "role",
      userId: admin!._id,
      meta: `${target.name ?? target.email} → ${args.role}`,
    });
  },
});

/** Delete a member (admin). The superadmin can only be deleted by themselves. */
export const deleteUser = mutation({
  args: { userId: v.id("users") },
  handler: async (ctx, { userId }) => {
    const admin = await getCurrentUser(ctx);
    requireAdmin(admin);
    const target = await ctx.db.get(userId);
    if (!target) throw new Error("User not found");
    if (isSuperAdmin(target) && target._id !== admin!._id) {
      throw new Error("The superadmin can only remove themselves");
    }
    // Clean up their saved library. Their uploads stay in the system
    // (content matters more than the account) but show as "Former member".
    const saved = await ctx.db
      .query("savedDocs")
      .withIndex("by_user", (q) => q.eq("userId", userId))
      .collect();
    await Promise.all(saved.map((s) => ctx.db.delete(s._id)));
    await ctx.db.delete(userId);
    await logActivity(ctx, { type: "delete", userId: admin!._id, meta: target.name ?? target.email });
  },
});

/** Top 50 most recently active members (admin overview). */
export const topActiveMembers = query({
  args: { limit: v.optional(v.number()) },
  handler: async (ctx, args) => {
    const admin = await getCurrentUser(ctx);
    requireAdmin(admin);
    const users = await ctx.db.query("users").collect();
    return users
      .filter((u) => u.lastActiveAt)
      .sort((a, b) => (b.lastActiveAt ?? 0) - (a.lastActiveAt ?? 0))
      .slice(0, Math.min(args.limit ?? 50, 50))
      .map((u) => ({
        _id: u._id,
        name: u.name ?? "Member",
        email: u.email,
        badge: u.badge,
        customBadge: u.customBadge,
        course: u.course,
        role: u.role,
        lastActiveAt: u.lastActiveAt ?? 0,
        isApproved: u.isApproved ?? false,
      }));
  },
});