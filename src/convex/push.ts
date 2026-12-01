"use node";
import { v } from "convex/values";
import { action } from "./_generated/server";
import { internal } from "./_generated/api";
import webpush from "web-push";

const vapidPublicKey = process.env.VAPID_PUBLIC_KEY ?? "";
const vapidPrivateKey = process.env.VAPID_PRIVATE_KEY ?? "";
const vapidSubject = process.env.VAPID_SUBJECT ?? "mailto:nexus@kiut.ac.tz";

/**
 * Fan-out: deliver a notification to every device of one member.
 * Called from the client right after an in-app notification is created,
 * so mutations stay pure and push failures never block the main flow.
 */
export const deliverToUser = action({
  args: {
    userId: v.id("users"),
    title: v.string(),
    body: v.optional(v.string()),
    link: v.optional(v.string()),
  },
  handler: async (ctx, { userId, title, body, link }) => {
    if (!vapidPublicKey || !vapidPrivateKey) return; // push not configured — stay silent
    webpush.setVapidDetails(vapidSubject, vapidPublicKey, vapidPrivateKey);

    const subs = await ctx.runQuery(internal.pushSubscriptions.listForUser, { userId });
    if (subs.length === 0) return;

    const payload = JSON.stringify({ title, body, link });
    await Promise.all(
      subs.map(async (sub: { endpoint: string; p256dh: string; auth: string }) => {
        try {
          await webpush.sendNotification(
            {
              endpoint: sub.endpoint,
              keys: { p256dh: sub.p256dh, auth: sub.auth },
            },
            payload,
            { TTL: 60 * 60 * 24 * 3 }, // 3 days
          );
        } catch (err) {
          const status =
            typeof err === "object" && err !== null && "statusCode" in err
              ? (err as { statusCode: number }).statusCode
              : 0;
          // Gone / not found → device unsubscribed or browser purged it.
          if (status === 404 || status === 410) {
            await ctx.runMutation(internal.pushSubscriptions.removeEndpoint, {
              endpoint: sub.endpoint,
            });
          }
          // Other failures: keep the subscription — may recover next time.
        }
      }),
    );
  },
});
