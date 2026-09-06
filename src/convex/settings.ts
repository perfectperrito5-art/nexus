import { v } from "convex/values";
import { Id } from "./_generated/dataModel";
import { mutation, query } from "./_generated/server";
import { getCurrentUser, getSettings, isAdmin, logActivity } from "./helpers";

/** Public app settings (members need to know about charges, etc.). */
export const getPublicSettings = query({
  args: {},
  handler: async (ctx) => {
    const settings = await getSettings(ctx);
    return {
      autoApproveUsers: settings.autoApproveUsers,
      autoApproveUploads: settings.autoApproveUploads,
      chargesEnabled: settings.chargesEnabled,
      monthlyCharge: settings.monthlyCharge,
      billingMonth: settings.billingMonth,
      manualPayPhone: settings.manualPayPhone ?? null,
      paymentMode: settings.paymentMode ?? "manual",
      paymentProvider: settings.paymentProvider ?? null,
      weeklyDigestEnabled: settings.weeklyDigestEnabled ?? true,
      // Splash branding (first-run experience). Logo URLs resolve when an
      // admin uploaded one; slogans fall back to the campus defaults.
      kiutLogoUrl: settings.kiutLogo
        ? await ctx.storage.getUrl(settings.kiutLogo)
        : null,
      kiutSlogan: settings.kiutSlogan ?? "Explore the heights",
      clubLogoUrl: settings.clubLogo
        ? await ctx.storage.getUrl(settings.clubLogo)
        : null,
      clubSlogan: settings.clubSlogan ?? "Twende Kidigitali",
    };
  },
});

/** Admin-gated upload URL for splash logos (KIUT + Digital Club). */
export const generateBrandingUploadUrl = mutation({
  args: {},
  handler: async (ctx) => {
    const admin = await getCurrentUser(ctx);
    if (!isAdmin(admin)) throw new Error("Admin access required");
    return await ctx.storage.generateUploadUrl();
  },
});

/**
 * Admin updates app settings. Turning auto-approve on cascades to all
 * pending users/uploads so nothing stays stuck in limbo.
 */
export const updateSettings = mutation({
  args: {
    autoApproveUsers: v.optional(v.boolean()),
    autoApproveUploads: v.optional(v.boolean()),
    chargesEnabled: v.optional(v.boolean()),
    monthlyCharge: v.optional(v.number()),
    billingMonth: v.optional(v.string()),
    manualPayPhone: v.optional(v.string()),
    paymentMode: v.optional(
      v.union(v.literal("manual"), v.literal("automatic")),
    ),
    paymentProvider: v.optional(v.string()),
    weeklyDigestEnabled: v.optional(v.boolean()),
    kiutLogo: v.optional(v.id("_storage")),
    kiutSlogan: v.optional(v.string()),
    clubLogo: v.optional(v.id("_storage")),
    clubSlogan: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    const admin = await getCurrentUser(ctx);
    if (!isAdmin(admin)) throw new Error("Admin access required");

    const existing = await ctx.db.query("settings").first();
    let settingsId: Id<"settings">;
    if (existing) {
      settingsId = existing._id;
    } else {
      settingsId = await ctx.db.insert("settings", {
        autoApproveUsers: true,
        autoApproveUploads: true,
        chargesEnabled: false,
        monthlyCharge: 500,
        billingMonth: new Date().toISOString().slice(0, 7),
        paymentMode: "manual",
        updatedAt: Date.now(),
      });
    }

    const patch: Record<string, unknown> = { updatedAt: Date.now() };
    if (args.autoApproveUsers !== undefined) patch.autoApproveUsers = args.autoApproveUsers;
    if (args.autoApproveUploads !== undefined) patch.autoApproveUploads = args.autoApproveUploads;
    if (args.chargesEnabled !== undefined) patch.chargesEnabled = args.chargesEnabled;
    if (args.monthlyCharge !== undefined) {
      if (args.monthlyCharge < 0 || args.monthlyCharge > 1000000) {
        throw new Error("Charge must be between 0 and 1,000,000 TSH");
      }
      patch.monthlyCharge = Math.round(args.monthlyCharge);
    }
    if (args.billingMonth !== undefined) {
      if (!/^\d{4}-\d{2}$/.test(args.billingMonth)) {
        throw new Error("Billing month must look like 2026-09");
      }
      patch.billingMonth = args.billingMonth;
    }
    if (args.manualPayPhone !== undefined) {
      const phone = args.manualPayPhone.trim().replace(/[^0-9+ ]/g, "");
      if (phone && phone.length < 9) {
        throw new Error("Payment phone number looks too short");
      }
      patch.manualPayPhone = phone.slice(0, 20) || undefined;
    }
    if (args.paymentMode !== undefined) {
      patch.paymentMode = args.paymentMode;
    }
    if (args.paymentProvider !== undefined) {
      const provider = args.paymentProvider.trim().toLowerCase().slice(0, 30);
      patch.paymentProvider = provider || undefined;
    }
    if (args.weeklyDigestEnabled !== undefined) {
      patch.weeklyDigestEnabled = args.weeklyDigestEnabled;
    }
    if (args.kiutLogo !== undefined) {
      if (existing?.kiutLogo && existing.kiutLogo !== args.kiutLogo) {
        try {
          await ctx.storage.delete(existing.kiutLogo);
        } catch {
          // old logo already gone — fine
        }
      }
      patch.kiutLogo = args.kiutLogo;
    }
    if (args.kiutSlogan !== undefined) {
      patch.kiutSlogan = args.kiutSlogan.trim().slice(0, 80) || undefined;
    }
    if (args.clubLogo !== undefined) {
      if (existing?.clubLogo && existing.clubLogo !== args.clubLogo) {
        try {
          await ctx.storage.delete(existing.clubLogo);
        } catch {
          // old logo already gone — fine
        }
      }
      patch.clubLogo = args.clubLogo;
    }
    if (args.clubSlogan !== undefined) {
      patch.clubSlogan = args.clubSlogan.trim().slice(0, 80) || undefined;
    }
    await ctx.db.patch(settingsId, patch);

    // Cascade auto-approval to anything pending.
    if (args.autoApproveUsers) {
      const pendingUsers = await ctx.db
        .query("users")
        .withIndex("by_approved", (q) => q.eq("isApproved", false))
        .collect();
      await Promise.all(
        pendingUsers.map((u) => ctx.db.patch(u._id, { isApproved: true })),
      );
    }
    if (args.autoApproveUploads) {
      const pendingDocs = await ctx.db
        .query("documents")
        .withIndex("by_status_created", (q) => q.eq("status", "pending"))
        .collect();
      await Promise.all(
        pendingDocs.map((d) =>
          ctx.db.patch(d._id, { status: "approved", reviewedAt: Date.now() }),
        ),
      );
    }

    await logActivity(ctx, { type: "settings", userId: admin!._id });
    return await ctx.db.get(settingsId);
  },
});

/** Log a login (called once per browser session by the client). */
export const logLogin = mutation({
  args: {},
  handler: async (ctx) => {
    const me = await getCurrentUser(ctx);
    if (!me) return;
    await ctx.db.patch(me._id, { lastActiveAt: Date.now() });
    await logActivity(ctx, { type: "login", userId: me._id });
  },
});