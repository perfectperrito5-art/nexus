import { query } from "./_generated/server";
import { getCurrentUser, getSettings, isAdmin } from "./helpers";

const requireAdmin = (user: { role?: string | null } | null) => {
  if (!isAdmin(user)) throw new Error("Admin access required");
};

/**
 * Storage vs revenue (admin). Keeps the library in Convex storage today;
 * this quietly tells the admin when the file bytes start eating real
 * margin so they can plan cheap external object storage (R2 / B2) before
 * students notice anything.
 */
export const getStorageHealth = query({
  args: {},
  handler: async (ctx) => {
    const admin = await getCurrentUser(ctx);
    requireAdmin(admin);

    const docs = await ctx.db.query("documents").collect();
    const settings = await getSettings(ctx);
    const payments = await ctx.db
      .query("payments")
      .withIndex("by_month", (q) => q.eq("month", settings.billingMonth))
      .collect();

    const totalBytes = docs.reduce((s, d) => s + (d.fileSize ?? 0) + (d.presentationPdfSize ?? 0), 0);
    const documentCount = docs.length;

    // Convex bills roughly $0.25/GB-month. The estimate is deliberately
    // conservative so the flag trends early, not late.
    const monthlyUsd = (totalBytes / 1024 ** 3) * 0.25;

    const revenueTsh = payments
      .filter((p) => p.status === "paid")
      .reduce((s, p) => s + (p.amount ?? 0), 0);
    const revenueUsd = revenueTsh / 2500; // ≈ 500 TSH per US dollar

    const ratio = revenueUsd > 0 ? monthlyUsd / revenueUsd : null;
    const verdict =
      ratio === null ? "none" : ratio >= 0.1 ? "switch" : ratio >= 0.05 ? "watch" : "healthy";

    return {
      totalBytes,
      documentCount,
      monthlyUsd,
      revenueTsh,
      ratio: ratio === null ? null : Math.round(ratio * 100) / 100,
      verdict,
    };
  },
});