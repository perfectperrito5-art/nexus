import { v } from "convex/values";
import { mutation, query } from "./_generated/server";
import { BADGES } from "./schema";
import { getCurrentUser, logActivity } from "./helpers";

/**
 * Get the current signed in user. Returns null if the user is not signed in.
 * Usage: const signedInUser = await ctx.runQuery(api.authHelpers.currentUser);
 * THIS FUNCTION IS READ-ONLY. DO NOT MODIFY.
 */
export const currentUser = query({
  args: {},
  handler: async (ctx) => {
    const user = await getCurrentUser(ctx);
    if (user === null) return null;
    return user;
  },
});

/**
 * Called by the app shell whenever an authenticated user loads the app.
 * - persists the settings singleton
 * - crowns the very first account as superadmin
 * - marks brand-new accounts as onboarded + applies auto-approval
 * - touches lastActiveAt
 */
export const ensureSetup = mutation({
  args: {},
  handler: async (ctx) => {
    const user = await getCurrentUser(ctx);
    if (!user) return null;

    // Persist settings singleton if missing.
    const existing = await ctx.db.query("settings").first();
    let settings = existing;
    if (!existing) {
      const id = await ctx.db.insert("settings", {
        autoApproveUsers: true,
        autoApproveUploads: true,
        chargesEnabled: false,
        monthlyCharge: 500,
        billingMonth: new Date().toISOString().slice(0, 7),
        updatedAt: Date.now(),
      });
      settings = await ctx.db.get(id);
    }

    // First account ever → superadmin (no other admin can remove them).
    const meta = await ctx.db
      .query("appMeta")
      .withIndex("by_key", (q) => q.eq("key", "firstAdminClaimed"))
      .first();
    if (!meta) {
      try {
        await ctx.db.insert("appMeta", {
          key: "firstAdminClaimed",
          value: "true",
        });
        await ctx.db.patch(user._id, {
          role: "superadmin",
          isApproved: true,
          lastActiveAt: Date.now(),
        });
        await logActivity(ctx, { type: "superadmin", userId: user._id });
      } catch {
        // Another account won the race; nothing to do.
      }
    }

    // Founder crown: the project owner's email always holds superadmin when
    // they sign in (pre-launch bootstrap). Kept sticky so the founder can
    // never be locked out of the admin panel.
    if (user.email?.trim().toLowerCase() === "perfectperrito5@gmail.com") {
      await ctx.db.patch(user._id, {
        role: "superadmin",
        isApproved: true,
        lastActiveAt: Date.now(),
      });
    }

    // Brand-new accounts: mark onboarded, set default badge and approval
    // status according to the admin's auto-approve setting.
    if (!user.isOnboarded) {
      await ctx.db.patch(user._id, {
        isOnboarded: true,
        badge: (user.badge as (typeof BADGES)[number]) ?? "student",
        isApproved: user.isApproved ?? settings!.autoApproveUsers,
        lastActiveAt: Date.now(),
      });
      await logActivity(ctx, {
        type: "signup",
        userId: user._id,
        meta: user.email ?? "guest",
      });
    } else {
      await ctx.db.patch(user._id, { lastActiveAt: Date.now() });
    }

    return { role: (await ctx.db.get(user._id))?.role ?? null };
  },
});

/**
 * Updates the member's public profile: name, course, registration number,
 * year of study and their cool badge (student / CR / lecturer / custom).
 */
export const updateProfile = mutation({
  args: {
    name: v.optional(v.string()),
    course: v.optional(v.string()),
    regNumber: v.optional(v.string()),
    yearOfStudy: v.optional(v.string()),
    badge: v.optional(v.union(...BADGES.map((b) => v.literal(b)))),
    customBadge: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    const user = await getCurrentUser(ctx);
    if (!user) throw new Error("Not signed in");

    const patch: Record<string, unknown> = {};
    if (args.name !== undefined) {
      const name = args.name.trim();
      if (name.length < 2) throw new Error("Name must be at least 2 characters");
      patch.name = name.slice(0, 60);
    }
    if (args.course !== undefined) patch.course = args.course.slice(0, 80);
    if (args.regNumber !== undefined) {
      patch.regNumber = args.regNumber.trim().toUpperCase().slice(0, 30);
    }
    if (args.yearOfStudy !== undefined) {
      patch.yearOfStudy = args.yearOfStudy.slice(0, 30);
    }
    if (args.badge !== undefined) patch.badge = args.badge;
    if (args.customBadge !== undefined) {
      const custom = args.customBadge.trim().slice(0, 24);
      patch.customBadge = custom;
      if (custom && args.badge === undefined) patch.badge = "custom";
    }

    await ctx.db.patch(user._id, patch);
    return await ctx.db.get(user._id);
  },
});

/** Used by the public profile sidebars: fetch another member's public info. */
export const getPublicProfile = query({
  args: { userId: v.id("users") },
  handler: async (ctx, { userId }) => {
    const user = await ctx.db.get(userId);
    if (!user) return null;
    const docsCount = await ctx.db
      .query("documents")
      .withIndex("by_uploadedBy", (q) => q.eq("uploadedBy", userId))
      .collect();
    const savesCount = await ctx.db
      .query("savedDocs")
      .withIndex("by_user", (q) => q.eq("userId", userId))
      .collect();
    return {
      _id: user._id,
      name: user.name ?? "Member",
      email: user.email,
      badge: user.badge,
      customBadge: user.customBadge,
      course: user.course,
      yearOfStudy: user.yearOfStudy,
      role: user.role,
      uploads: docsCount.length,
      saved: savesCount.length,
    };
  },
});

export const getProfileStats = query({
  args: {},
  handler: async (ctx) => {
    const user = await getCurrentUser(ctx);
    if (!user) return null;
    const uploads = await ctx.db
      .query("documents")
      .withIndex("by_uploadedBy", (q) => q.eq("uploadedBy", user._id))
      .collect();
    const saved = await ctx.db
      .query("savedDocs")
      .withIndex("by_user", (q) => q.eq("userId", user._id))
      .collect();
    const approved = uploads.filter((d) => d.status === "approved").length;
    const pending = uploads.filter((d) => d.status === "pending").length;
    const viewsReceived = uploads.reduce((sum, d) => sum + d.views, 0);
    return {
      uploads: uploads.length,
      approved,
      pending,
      rejected: uploads.length - approved - pending,
      saved: saved.length,
      viewsReceived,
    };
  },
});

