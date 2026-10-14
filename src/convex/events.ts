import { v } from "convex/values";
import { internalMutation, mutation, query } from "./_generated/server";
import type { MutationCtx } from "./_generated/server";
import { internal } from "./_generated/api";
import type { Id } from "./_generated/dataModel";
import { eventKindValidator } from "./schema";
import { getCurrentUser, notifyUser } from "./helpers";

/**
 * The member's personal calendar (the back of their library card).
 *
 * Events live on a local calendar day; each carries zero or more reminders
 * as absolute timestamps. Whenever an event is saved, every still-future
 * reminder is scheduled with the Convex scheduler; the fired job re-checks
 * the event still holds that reminder (edits and deletions therefore cancel
 * nothing but can never deliver a stale notification), then lands in the
 * member's notification feed and on their devices via web push.
 */

const MAX_TITLE = 80;
const MAX_REMINDERS = 8;

const reminderArg = v.object({ at: v.number() });

/** Schedule every future reminder of an event (idempotent per timestamp). */
async function scheduleReminders(
  ctx: MutationCtx,
  eventId: Id<"events">,
  reminders: { at: number }[],
  now: number,
) {
  for (const r of reminders) {
    if (r.at <= now) continue;
    await ctx.scheduler.runAfter(r.at - now, internal.events.fireReminder, {
      eventId,
      at: r.at,
    });
  }
}

/** The signed-in member's events between two instants (inclusive range). */
export const list = query({
  args: { from: v.number(), to: v.number() },
  handler: async (ctx, { from, to }) => {
    const me = await getCurrentUser(ctx);
    if (!me) return [];
    const rows = await ctx.db
      .query("events")
      .withIndex("by_user_startsAt", (q) =>
        q.eq("userId", me._id).gte("startsAt", from).lte("startsAt", to),
      )
      .collect();
    rows.sort((a, b) => a.startsAt - b.startsAt);
    return rows;
  },
});

export const create = mutation({
  args: {
    title: v.string(),
    kind: eventKindValidator,
    day: v.string(), // "YYYY-MM-DD" in the member's own time zone
    startsAt: v.number(),
    allDay: v.boolean(),
    reminders: v.array(reminderArg),
  },
  handler: async (ctx, args) => {
    const me = await getCurrentUser(ctx);
    if (!me) throw new Error("Sign in to plan your days");

    const title = args.title.trim().slice(0, MAX_TITLE);
    if (!title) throw new Error("Give the activity a name");

    const now = Date.now();
    const reminders = dedupe(args.reminders)
      .sort((a, b) => a.at - b.at)
      .slice(0, MAX_REMINDERS);

    const eventId = await ctx.db.insert("events", {
      userId: me._id,
      title,
      kind: args.kind,
      day: args.day,
      startsAt: args.startsAt,
      allDay: args.allDay,
      reminders,
      createdAt: now,
      updatedAt: now,
    });
    await scheduleReminders(ctx, eventId, reminders, now);
    return eventId;
  },
});

export const update = mutation({
  args: {
    id: v.id("events"),
    title: v.string(),
    kind: eventKindValidator,
    day: v.string(),
    startsAt: v.number(),
    allDay: v.boolean(),
    reminders: v.array(reminderArg),
  },
  handler: async (ctx, args) => {
    const me = await getCurrentUser(ctx);
    if (!me) throw new Error("Sign in to plan your days");

    const existing = await ctx.db.get(args.id);
    if (!existing || existing.userId !== me._id)
      throw new Error("Activity not found");

    const title = args.title.trim().slice(0, MAX_TITLE);
    if (!title) throw new Error("Give the activity a name");

    const now = Date.now();
    const reminders = dedupe(args.reminders)
      .sort((a, b) => a.at - b.at)
      .slice(0, MAX_REMINDERS);

    await ctx.db.patch(args.id, {
      title,
      kind: args.kind,
      day: args.day,
      startsAt: args.startsAt,
      allDay: args.allDay,
      reminders,
      updatedAt: now,
    });
    // Old scheduled jobs are harmless: fireReminder verifies the event
    // still carries this exact timestamp before delivering anything.
    await scheduleReminders(ctx, args.id, reminders, now);
  },
});

export const remove = mutation({
  args: { id: v.id("events") },
  handler: async (ctx, { id }) => {
    const me = await getCurrentUser(ctx);
    if (!me) return;
    const existing = await ctx.db.get(id);
    if (!existing || existing.userId !== me._id) return;
    await ctx.db.delete(id);
  },
});

/** Scheduler target: deliver one reminder, unless it has gone stale. */
export const fireReminder = internalMutation({
  args: { eventId: v.id("events"), at: v.number() },
  handler: async (ctx, { eventId, at }) => {
    const event = await ctx.db.get(eventId);
    if (!event) return; // deleted since it was scheduled
    if (!event.reminders.some((r) => r.at === at)) return; // edited away
    await notifyUser(ctx, {
      userId: event.userId,
      kind: "reminder",
      title: `${capitalise(event.kind)} reminder`,
      body: event.title,
      link: "/profile",
    });
  },
});

function dedupe(reminders: { at: number }[]): { at: number }[] {
  const seen = new Set<number>();
  const out: { at: number }[] = [];
  for (const r of reminders) {
    if (!Number.isFinite(r.at) || seen.has(r.at)) continue;
    seen.add(r.at);
    out.push({ at: Math.round(r.at) });
  }
  return out;
}

function capitalise(word: string) {
  return word.charAt(0).toUpperCase() + word.slice(1);
}

