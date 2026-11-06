import { getAuthUserId } from "@convex-dev/auth/server";
import { Id } from "./_generated/dataModel";
import { MutationCtx, QueryCtx } from "./_generated/server";
import { api } from "./_generated/api";

export type NotifyKind =
  | "new-content"
  | "approval"
  | "payment"
  | "badge"
  | "reminder"
  | "system";

/** Push an in-app notification to a member (bell + PWA badge + OS banner). */
export const notifyUser = async (
  ctx: MutationCtx,
  args: {
    userId: Id<"users">;
    kind: NotifyKind;
    title: string;
    body?: string;
    link?: string;
  },
) => {
  await ctx.db.insert("notifications", {
    userId: args.userId,
    kind: args.kind,
    title: args.title.slice(0, 120),
    body: args.body?.slice(0, 220),
    link: args.link,
    read: false,
    createdAt: Date.now(),
  });
  // Web Push fan-out: deliver to the member's devices as an OS banner.
  // Scheduled (not awaited inline) so push failures never block the caller;
  // silently no-ops when the member has no devices or push isn't configured.
  await ctx.scheduler.runAfter(0, api.push.deliverToUser, {
    userId: args.userId,
    title: args.title.slice(0, 120),
    body: args.body?.slice(0, 220),
    link: args.link,
  });
};

/**
 * Current signed-in user or null. Works in queries and mutations.
 */
export const getCurrentUser = async (ctx: QueryCtx) => {
  const userId = await getAuthUserId(ctx);
  if (userId === null) return null;
  const user = await ctx.db.get(userId);
  // Reject current anonymous identities and legacy guest records at the
  // shared backend boundary. Member queries and mutations use this helper.
  if (!user || user.isAnonymous === true || user.isGuest === true) return null;
  return user;
};

export const isAdmin = (user: { role?: string | null } | null) =>
  user !== null && (user.role === "admin" || user.role === "superadmin");

export const isSuperAdmin = (user: { role?: string | null } | null) =>
  user !== null && user.role === "superadmin";

/** Default settings used until the singleton doc is created. */
export const DEFAULT_SETTINGS = {
  autoApproveUsers: true,
  autoApproveUploads: true,
  chargesEnabled: false,
  monthlyCharge: 500,
  billingMonth: currentMonth(),
  manualPayPhone: undefined as string | undefined,
  paymentMode: "manual" as const,
  paymentProvider: undefined as string | undefined,
  weeklyDigestEnabled: true,
  // Splash branding defaults — admins can override logos + slogans.
  kiutLogo: undefined as string | undefined,
  kiutSlogan: "Explore the heights",
  clubLogo: undefined as string | undefined,
  clubSlogan: "Twende Kidigitali",
  updatedAt: Date.now(),
};

export function currentMonth(date = new Date()) {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, "0");
  return `${y}-${m}`;
}

/**
 * Reads the settings singleton. If it does not exist yet, returns the
 * defaults (the ensureSetup mutation persists it on first authenticated load).
 */
export const getSettings = async (ctx: QueryCtx) => {
  const settings = await ctx.db.query("settings").first();
  if (settings) return settings;
  return DEFAULT_SETTINGS;
};

/** Logs an activity event for the admin progression charts. */
export const logActivity = async (
  ctx: MutationCtx,
  args: {
    type: string;
    userId?: Id<"users">;
    meta?: string;
  },
) => {
  await ctx.db.insert("activityLog", {
    type: args.type,
    userId: args.userId,
    meta: args.meta,
    createdAt: Date.now(),
  });
};