import { v } from "convex/values";
import { mutation, query } from "./_generated/server";
import {
  getCurrentUser,
  isAdmin,
  logActivity,
  notifyUser,
} from "./helpers";
import {
  STAMP_ACTIVITIES,
  countActivity,
  isStampActivity,
} from "./activities";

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
     * Card: the activity this badge counts and how many times it must happen.
     * When both are set the member's card fills itself from live activity
     * instead of waiting for a hand-award. Absent goal = hand-awarded only.
     */
    stampActivity: v.optional(v.string()),
    stampGoal: v.optional(v.number()),
  },
  handler: async (ctx, args) => {
    const admin = await getCurrentUser(ctx);
    requireAdmin(admin);
    const name = args.name.trim().slice(0, 40);
    if (name.length < 2) throw new Error("Badge name must be at least 2 characters");
    // Only an automatic badge needs both an activity and a goal; one without
    // the other is treated as hand-awarded so half-set badges never misfire.
    const automatic =
      args.stampActivity !== undefined &&
      args.stampGoal !== undefined &&
      args.stampGoal > 0;
    if (automatic && !isStampActivity(args.stampActivity!)) {
      throw new Error("Unknown stamp activity");
    }
    const id = await ctx.db.insert("badges", {
      name,
      emoji: args.emoji.trim().slice(0, 8) || "🏅",
      description: args.description.trim().slice(0, 200),
      criteria: args.criteria.trim().slice(0, 200),
      color: /^#[0-9a-fA-F]{6}$/.test(args.color.trim()) ? args.color.trim() : "#b45309",
      active: true,
      createdBy: admin!._id,
      createdAt: Date.now(),
      ...(automatic
        ? { stampActivity: args.stampActivity, stampGoal: Math.floor(args.stampGoal!) }
        : {}),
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

/**
 * The member's stamp sheet: every active automatic badge with live progress
 * (count / goal), plus a tally of each activity for the row below the card.
 * Progress is computed on read, so numbers are always current and there is
 * nothing to sync when a badge's goal or activity changes.
 */
export const myStampSheet = query({
  args: {},
  handler: async (ctx) => {
    const me = await getCurrentUser(ctx);
    const badges = (await ctx.db.query("badges").collect()).filter(
      (b) => b.active && b.stampGoal !== undefined && b.stampActivity,
    );
    if (!me) {
      return {
        cards: [],
        tally: STAMP_ACTIVITIES.map((a) => ({ ...a, count: 0 })),
      };
    }
    const tally = await Promise.all(
      STAMP_ACTIVITIES.map(async (a) => ({
        ...a,
        count: await countActivity(ctx, me._id, a.id),
      })),
    );
    const counts = new Map(tally.map((t) => [t.id, t.count]));
    const cards = badges
      .map((b) => {
        const goal = b.stampGoal!;
        const raw = counts.get(b.stampActivity!) ?? 0;
        return {
          badge: b,
          activity: b.stampActivity!,
          goal,
          count: Math.min(raw, goal),
          earned: raw >= goal,
        };
      })
      .sort((a, b) => a.goal - b.goal);
    return { cards, tally };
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