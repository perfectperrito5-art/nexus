import { v } from "convex/values";
import { mutation, query } from "./_generated/server";
import { paymentStatusValidator } from "./schema";
import {
  getCurrentUser,
  getSettings,
  isAdmin,
  logActivity,
  notifyUser,
} from "./helpers";

/**
 * The member's subscription state for the current billing month.
 * When charges are disabled this returns chargesEnabled:false and the UI
 * never shows payments at all.
 */
export const mySubscription = query({
  args: {},
  handler: async (ctx) => {
    const me = await getCurrentUser(ctx);
    const settings = await getSettings(ctx);
    const mode: "manual" | "automatic" = settings.paymentMode ?? "manual";
    const provider = settings.paymentProvider ?? null;
    // Until a real gateway is configured, automatic mode behaves as manual.
    const effectiveMode: "manual" | "automatic" =
      mode === "automatic" && !provider ? "manual" : mode;
    if (!me) {
      return {
        chargesEnabled: settings.chargesEnabled,
        month: settings.billingMonth,
        amount: settings.monthlyCharge,
        manualPayPhone: settings.manualPayPhone ?? null,
        paymentMode: effectiveMode,
        paymentProvider: provider,
        record: null,
      };
    }
    const record = await ctx.db
      .query("payments")
      .withIndex("by_month", (q) => q.eq("month", settings.billingMonth))
      .filter((q) => q.eq(q.field("userId"), me._id))
      .first();
    return {
      chargesEnabled: settings.chargesEnabled,
      month: settings.billingMonth,
      amount: settings.monthlyCharge,
      manualPayPhone: settings.manualPayPhone ?? null,
      paymentMode: effectiveMode,
      paymentProvider: provider,
      record: record
        ? {
            status: record.status,
            paidAt: record.paidAt,
            method: record.method,
            note: record.note,
          }
        : null,
    };
  },
});

/**
 * The member says they have paid for this month (e.g. via mobile money to
 * the admin). Creates a pending record the admin confirms. This is the
 * v1 manual flow — a real gateway integration is a later step.
 */
export const requestAccess = mutation({
  args: { note: v.optional(v.string()) },
  handler: async (ctx, args) => {
    const me = await getCurrentUser(ctx);
    if (!me) throw new Error("Not signed in");
    const settings = await getSettings(ctx);
    if (!settings.chargesEnabled) return null;

    // If a real gateway is configured, payments happen online instead of this
    // manual confirmation flow (wired at integration time).
    if (
      settings.paymentMode === "automatic" &&
      settings.paymentProvider &&
      settings.paymentProvider !== "manual"
    ) {
      throw new Error(
        "Online payment is being set up — please try again in a moment.",
      );
    }

    const month = settings.billingMonth;
    const existing = await ctx.db
      .query("payments")
      .withIndex("by_month", (q) => q.eq("month", month))
      .filter((q) => q.eq(q.field("userId"), me._id))
      .first();
    if (existing) {
      if (existing.status === "pending") throw new Error("Request already sent — admin is confirming it");
      if (existing.status === "paid") throw new Error("You already have access this month");
      await ctx.db.patch(existing._id, { status: "pending", note: args.note ?? "", createdAt: Date.now() });
      return await ctx.db.get(existing._id);
    }

    const id = await ctx.db.insert("payments", {
      userId: me._id,
      month,
      amount: settings.monthlyCharge,
      status: "pending",
      method: "manual",
      note: args.note ?? "",
      createdAt: Date.now(),
    });
    await logActivity(ctx, { type: "pay", userId: me._id, meta: `${month} pending` });
    return await ctx.db.get(id);
  },
});

/** Admin: set a member's payment status for a month (paid / unpaid / waived). */
export const adminSetPayment = mutation({
  args: {
    userId: v.id("users"),
    month: v.string(),
    status: paymentStatusValidator,
    note: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    const admin = await getCurrentUser(ctx);
    if (!isAdmin(admin)) throw new Error("Admin access required");
    if (!/^\d{4}-\d{2}$/.test(args.month)) throw new Error("Invalid month");

    const settings = await getSettings(ctx);
    const existing = await ctx.db
      .query("payments")
      .withIndex("by_month", (q) => q.eq("month", args.month))
      .filter((q) => q.eq(q.field("userId"), args.userId))
      .first();
    if (existing) {
      await ctx.db.patch(existing._id, {
        status: args.status,
        note: args.note ?? existing.note,
        paidAt: args.status === "paid" ? Date.now() : undefined,
        createdAt: Date.now(),
      });
    } else {
      await ctx.db.insert("payments", {
        userId: args.userId,
        month: args.month,
        amount: settings.monthlyCharge,
        status: args.status,
        method: "manual",
        note: args.note,
        paidAt: args.status === "paid" ? Date.now() : undefined,
        createdAt: Date.now(),
      });
    }
    await logActivity(ctx, { type: "pay", userId: admin!._id, meta: `${args.month} ${args.status}` });

    // Tell the member their payment status changed.
    const target = await ctx.db.get(args.userId);
    if (target) {
      const label =
        args.status === "paid"
          ? "Payment confirmed — full access unlocked 🎉"
          : args.status === "waived"
            ? "Your monthly charge was waived"
            : "Payment status updated";
      await notifyUser(ctx, {
        userId: args.userId,
        kind: "payment",
        title: label,
        body: args.month,
        link: "/home",
      });
    }
  },
});

/** Admin: finance overview for a billing month + month-by-month history. */
export const financeSummary = query({
  args: { month: v.optional(v.string()) },
  handler: async (ctx, args) => {
    const admin = await getCurrentUser(ctx);
    if (!isAdmin(admin)) return null;

    const settings = await getSettings(ctx);
    const month = args.month ?? settings.billingMonth;

    const members = await ctx.db
      .query("users")
      .withIndex("by_approved", (q) => q.eq("isApproved", true))
      .collect();
    const payments = await ctx.db
      .query("payments")
      .withIndex("by_month", (q) => q.eq("month", month))
      .collect();

    const byUser = new Map(payments.map((p) => [p.userId, p]));
    const rows = await Promise.all(
      members.map(async (u) => {
        const record = byUser.get(u._id);
        return {
          userId: u._id,
          name: u.name ?? "Member",
          email: u.email,
          badge: u.badge,
          status: record?.status ?? "unpaid",
          amount: record?.amount ?? settings.monthlyCharge,
          paidAt: record?.paidAt ?? null,
          note: record?.note ?? null,
        };
      }),
    );
    rows.sort((a, b) => {
      const order = { paid: 0, pending: 1, waived: 2, unpaid: 3 } as const;
      return order[a.status as keyof typeof order] - order[b.status as keyof typeof order];
    });

    const paid = payments.filter((p) => p.status === "paid");
    const revenue = paid.reduce((s, p) => s + (p.amount ?? 0), 0);

    // Month-by-month history.
    const allPayments = await ctx.db.query("payments").collect();
    const byMonth = new Map<string, { paid: number; revenue: number; total: number }>();
    for (const p of allPayments) {
      const entry = byMonth.get(p.month) ?? { paid: 0, revenue: 0, total: 0 };
      entry.total += 1;
      if (p.status === "paid") {
        entry.paid += 1;
        entry.revenue += p.amount ?? 0;
      }
      byMonth.set(p.month, entry);
    }
    const history = [...byMonth.entries()]
      .map(([m, v]) => ({ month: m, ...v }))
      .sort((a, b) => (a.month < b.month ? 1 : -1));

    return {
      month,
      amount: settings.monthlyCharge,
      members: members.length,
      expected: members.length * settings.monthlyCharge,
      paidCount: paid.length,
      pendingCount: payments.filter((p) => p.status === "pending").length,
      waivedCount: payments.filter((p) => p.status === "waived").length,
      unpaidCount: members.length - paid.length,
      revenue,
      rows,
      history,
    };
  },
});