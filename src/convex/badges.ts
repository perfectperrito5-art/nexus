import { v } from "convex/values";
import { mutation, query } from "./_generated/server";
import {
  getCurrentUser,
  isAdmin,
  logActivity,
  notifyUser,
} from "./helpers";

const requireAdmin = (user: { role?: string | null } | null) => {
  if (!isAdmin(user)) throw new Error("Admin access required");
};

/** All active badges (shown on profiles / badge shop). */
export const listBadges = query({
  args: {},
  handler: async (ctx) => {
    const rows = await ctx.db.query("badges").collect();
    return rows
      .filter((b) => b.active)
      .sort((a, b) => a.createdAt - b.createdAt);
  },
});

/** Admin: every badge including inactive ones. */
export const adminListBadges = query({
  args: {},
  handler: async (ctx) => {
    const admin = await getCurrentUser(ctx);
    requireAdmin(admin);
    const rows = await ctx.db.query("badges").collect();
    rows.sort((a, b) => b.createdAt - a.createdAt);
    return rows;
  },
});

export const createBadge = mutation({
  args: {
    name: v.string(),
    emoji: v.string(),
    description: v.string(),
    criteria: v.string(),
    color: v.string(),
    /**
     * Card: when set alongside stampGoal, auto-fills the member's stamp card
     * from live activity instead of waiting for a hand-award.
     */
    stampGoal: v.optional(v.number()),
    stampSource: v.optional(
      v.union(
        v.literal("upload"),
        v.literal("approval"),
        v.literal("save"),
        v.literal("bank"),
        v.literal("manual"),
      ),
    ),
  },
  handler: async (ctx, args) => {
    const admin = await getCurrentUser(ctx);
    requireAdmin(admin);
    const name = args.name.trim().slice(0, 40);
    if (name.length < 2) throw new Error("Badge name must be at least 2 characters");
    const id = await ctx.db.insert("badges", {
      name,
      emoji: args.emoji.trim().slice(0, 8) || "🏅",
      description: args.description.trim().slice(0, 200),
      criteria: args.criteria.trim().slice(0, 200),
      color: /^#[0-9a-fA-F]{6}$/.test(args.color.trim()) ? args.color.trim() : "#b45309",
      active: true,
      createdBy: admin!._id,
      createdAt: Date.now(),
      ...(args.stampGoal !== undefined ? { stampGoal: args.stampGoal } : {}),
      ...(args.stampSource !== undefined ? { stampSource: args.stampSource } : {}),
    });
    await logActivity(ctx, { type: "badge", userId: admin!._id, meta: name });
    return await ctx.db.get(id);
  },
});

/** Toggle a badge's visibility (hide without deleting history). */
export const setBadgeActive = mutation({
  args: { id: v.id("badges"), active: v.boolean() },
  handler: async (ctx, args) => {
    const admin = await getCurrentUser(ctx);
    requireAdmin(admin);
    const badge = await ctx.db.get(args.id);
    if (!badge) throw new Error("Badge not found");
    await ctx.db.patch(args.id, { active: args.active });
  },
});

export const awardBadge = mutation({
  args: {
    userId: v.id("users"),
    badgeId: v.id("badges"),
  },
  handler: async (ctx, args) => {
    const admin = await getCurrentUser(ctx);
    requireAdmin(admin);
    const badge = await ctx.db.get(args.badgeId);
    const target = await ctx.db.get(args.userId);
    if (!badge || !target) throw new Error("Badge or member not found");

    const existing = await ctx.db
      .query("userBadges")
      .withIndex("by_user", (q) => q.eq("userId", args.userId))
      .filter((q) => q.eq(q.field("badgeId"), args.badgeId))
      .first();
    if (existing) throw new Error("This member already has that badge");

    const id = await ctx.db.insert("userBadges", {
      userId: args.userId,
      badgeId: args.badgeId,
      awardedBy: admin!._id,
      awardedAt: Date.now(),
    });
    await notifyUser(ctx, {
      userId: args.userId,
      kind: "badge",
      title: `You earned a badge: ${badge.emoji} ${badge.name}`,
      body: badge.description,
      link: "/profile",
    });
    await logActivity(ctx, {
      type: "badge",
      userId: admin!._id,
      meta: `${badge.name} → ${target.name ?? target.email}`,
    });
    return await ctx.db.get(id);
  },
});

/** Revoke a badge from a member (misuse, or a mistaken award). */
export const revokeBadge = mutation({
  args: { userBadgeId: v.id("userBadges") },
  handler: async (ctx, args) => {
    const admin = await getCurrentUser(ctx);
    requireAdmin(admin);
    await ctx.db.delete(args.userBadgeId);
  },
});

/** The badges the signed-in member has earned. */
export const myBadges = query({
  args: {},
  handler: async (ctx) => {
    const me = await getCurrentUser(ctx);
    if (!me) return [];
    const awards = await ctx.db
      .query("userBadges")
      .withIndex("by_user", (q) => q.eq("userId", me._id))
      .collect();
    awards.sort((a, b) => b.awardedAt - a.awardedAt);
    const out = await Promise.all(
      awards.map(async (a) => {
        const badge = await ctx.db.get(a.badgeId);
        if (!badge) return null;
        return {
          badge: { ...badge },
          awardedAt: a.awardedAt,
        };
      }),
    );
    return out.filter((r) => r !== null) as NonNullable<(typeof out)[number]>[];
  },
});

/** Admin: every award (who has which badge), newest first. */
export const adminListAwards = query({
  args: {},
  handler: async (ctx) => {
    const admin = await getCurrentUser(ctx);
    requireAdmin(admin);
    const awards = await ctx.db.query("userBadges").collect();
    awards.sort((a, b) => b.awardedAt - a.awardedAt);
    return Promise.all(
      awards.map(async (a) => {
        const [badge, user, by] = await Promise.all([
          ctx.db.get(a.badgeId),
          ctx.db.get(a.userId),
          ctx.db.get(a.awardedBy),
        ]);
        return {
          _id: a._id,
          awardedAt: a.awardedAt,
          badge: badge ? { name: badge.name, emoji: badge.emoji } : null,
          user: user ? { name: user.name ?? "Member", email: user.email } : null,
          by: by ? { name: by.name ?? "Admin" } : null,
        };
      }),
    );
  },
});