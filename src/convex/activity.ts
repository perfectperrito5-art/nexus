import { v } from "convex/values";
import { mutation, query } from "./_generated/server";
import { getCurrentUser, getSettings, isAdmin } from "./helpers";

const requireAdmin = (user: { role?: string | null } | null) => {
  if (!isAdmin(user)) throw new Error("Admin access required");
};

/** Admin: headline numbers + 14-day series for the overview charts. */
export const adminStats = query({
  args: {},
  handler: async (ctx) => {
    const admin = await getCurrentUser(ctx);
    requireAdmin(admin);

    const users = await ctx.db.query("users").collect();
    const docs = await ctx.db.query("documents").collect();
    const saved = await ctx.db.query("savedDocs").collect();
    const log = await ctx.db.query("activityLog").collect();
    const settings = await getSettings(ctx);
    const payments = await ctx.db
      .query("payments")
      .withIndex("by_month", (q) => q.eq("month", settings.billingMonth))
      .collect();

    const approvedUsers = users.filter((u) => u.isApproved).length;
    const pendingUsers = users.filter((u) => !u.isApproved).length;
    const approvedDocs = docs.filter((d) => d.status === "approved").length;
    const pendingDocs = docs.filter((d) => d.status === "pending").length;
    const totalViews = docs.reduce((s, d) => s + (d.views ?? 0), 0);
    const paidCount = payments.filter((p) => p.status === "paid").length;
    const revenue = payments
      .filter((p) => p.status === "paid")
      .reduce((s, p) => s + (p.amount ?? 0), 0);

    // 14-day series.
    const days: { day: string; signups: number; logins: number; uploads: number; views: number }[] = [];
    const now = Date.now();
    for (let i = 13; i >= 0; i--) {
      const d = new Date(now - i * 86400000);
      const start = new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime();
      const end = start + 86400000;
      const bucket = {
        day: d.toLocaleDateString("en-US", { month: "short", day: "numeric" }),
        signups: 0,
        logins: 0,
        uploads: 0,
        views: 0,
      };
      for (const e of log) {
        if (e.createdAt >= start && e.createdAt < end) {
          if (e.type === "signup") bucket.signups += 1;
          else if (e.type === "login") bucket.logins += 1;
          else if (e.type === "upload") bucket.uploads += 1;
          else if (e.type === "view") bucket.views += 1;
        }
      }
      days.push(bucket);
    }

    // Course contribution (docs + views per course).
    const courseMap = new Map<string, { docs: number; views: number; uploaders: Set<string> }>();
    for (const d of docs) {
      if (d.status !== "approved") continue;
      const entry = courseMap.get(d.course) ?? { docs: 0, views: 0, uploaders: new Set<string>() };
      entry.docs += 1;
      entry.views += d.views ?? 0;
      entry.uploaders.add(d.uploadedBy);
      courseMap.set(d.course, entry);
    }
    const courseContribution = [...courseMap.entries()]
      .map(([course, v]) => ({ course, docs: v.docs, views: v.views, uploaders: v.uploaders.size }))
      .sort((a, b) => b.docs - a.docs)
      .slice(0, 10);

    return {
      totals: {
        users: users.length,
        approvedUsers,
        pendingUsers,
        documents: docs.length,
        approvedDocs,
        pendingDocs,
        saves: saved.length,
        views: totalViews,
        paidCount,
        pendingPayments: payments.filter((p) => p.status === "pending").length,
        revenue,
        expected: approvedUsers * settings.monthlyCharge,
        chargesEnabled: settings.chargesEnabled,
        monthlyCharge: settings.monthlyCharge,
        billingMonth: settings.billingMonth,
      },
      series: days,
      courseContribution,
    };
  },
});

/** Admin: manually trigger a "view" log for testing charts. */
export const pingActivity = mutation({
  args: { type: v.optional(v.string()) },
  handler: async (ctx, args) => {
    const admin = await getCurrentUser(ctx);
    requireAdmin(admin);
    await ctx.db.insert("activityLog", {
      type: args.type ?? "login",
      userId: admin!._id,
      createdAt: Date.now(),
    });
  },
});