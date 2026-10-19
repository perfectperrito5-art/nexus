import { v } from "convex/values";
import { mutation, query } from "./_generated/server";
import { getCurrentUser, isAdmin, notifyUser } from "./helpers";

const statusValidator = v.union(
  v.literal("received"),
  v.literal("reviewing"),
  v.literal("planned"),
  v.literal("in-progress"),
  v.literal("completed"),
  v.literal("not-planned"),
);

/** Public board: only feature ideas are visible to the wider community. */
export const listIdeas = query({
  args: {},
  handler: async (ctx) => {
    const rows = await ctx.db
      .query("feedback")
      .withIndex("by_visibility_created", (q) => q.eq("visibility", "public"))
      .order("desc")
      .take(60);
    const ideas = rows.filter((row) => row.category === "idea");
    // Public ideas don't expose the author's identity by default.
    return ideas.map((idea) => ({ ...idea, authorName: "Nexus member" }));
  },
});

/** IDs this member has already supported; one indexed read for clear vote state. */
export const myVotes = query({
  args: {},
  handler: async (ctx) => {
    const me = await getCurrentUser(ctx);
    if (!me) return [];
    const votes = await ctx.db
      .query("feedbackVotes")
      .withIndex("by_user_feedback", (q) => q.eq("userId", me._id))
      .collect();
    return votes.map((vote) => vote.feedbackId);
  },
});

/** A member sees only their own submissions, including private reports. */
export const mySubmissions = query({
  args: {},
  handler: async (ctx) => {
    const me = await getCurrentUser(ctx);
    if (!me) return [];
    return await ctx.db
      .query("feedback")
      .withIndex("by_user_created", (q) => q.eq("userId", me._id))
      .order("desc")
      .take(50);
  },
});

/** Staff inbox; private reports are never returned to ordinary members. */
export const adminList = query({
  args: {},
  handler: async (ctx) => {
    const me = await getCurrentUser(ctx);
    if (!isAdmin(me)) throw new Error("Admin access required");
    const rows = await ctx.db.query("feedback").order("desc").take(100);
    return Promise.all(
      rows.map(async (item) => {
        const author = await ctx.db.get(item.userId);
        return { ...item, authorName: author?.name ?? "Former member" };
      }),
    );
  },
});

export const submit = mutation({
  args: {
    category: v.union(
      v.literal("bug"),
      v.literal("idea"),
      v.literal("content"),
      v.literal("review"),
    ),
    title: v.string(),
    description: v.string(),
    rating: v.optional(v.number()),
    pagePath: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    const me = await getCurrentUser(ctx);
    if (!me) throw new Error("Sign in to send feedback");

    let title = args.title.trim();
    const description = args.description.trim();

    if (args.category === "review") {
      if (!args.rating || !Number.isInteger(args.rating) || args.rating < 1 || args.rating > 5) {
        throw new Error("Choose a rating from 1 to 5");
      }
      // A star-only rating is valid. Keep a stable internal title for the
      // submissions list while leaving the optional comment empty.
      if (!title && !description) title = "Nexus rating";
      else if (!title) title = "Nexus review";
      if (title.length > 100 || description.length > 2000) {
        throw new Error("Your rating note is too long");
      }
    } else {
      if (title.length < 4 || title.length > 100) {
        throw new Error("Title must be between 4 and 100 characters");
      }
      if (description.length < 8 || description.length > 2000) {
        throw new Error("Description must be between 8 and 2,000 characters");
      }
    }

    const now = Date.now();
    const id = await ctx.db.insert("feedback", {
      userId: me._id,
      category: args.category,
      title,
      description,
      visibility: args.category === "idea" ? "public" : "private",
      status: "received",
      rating: args.category === "review" ? args.rating : undefined,
      pagePath: args.pagePath?.slice(0, 160),
      voteCount: 0,
      createdAt: now,
      updatedAt: now,
    });
    return id;
  },
});

export const toggleVote = mutation({
  args: { feedbackId: v.id("feedback") },
  handler: async (ctx, { feedbackId }) => {
    const me = await getCurrentUser(ctx);
    if (!me) throw new Error("Sign in to support an idea");
    const idea = await ctx.db.get(feedbackId);
    if (!idea || idea.visibility !== "public" || idea.category !== "idea") {
      throw new Error("This idea is not available");
    }
    if (idea.userId === me._id) throw new Error("You cannot vote for your own idea");

    const existing = await ctx.db
      .query("feedbackVotes")
      .withIndex("by_user_feedback", (q) =>
        q.eq("userId", me._id).eq("feedbackId", feedbackId),
      )
      .first();

    if (existing) {
      await ctx.db.delete(existing._id);
      await ctx.db.patch(feedbackId, {
        voteCount: Math.max(0, idea.voteCount - 1),
        updatedAt: Date.now(),
      });
      return { voted: false };
    }

    await ctx.db.insert("feedbackVotes", {
      feedbackId,
      userId: me._id,
      createdAt: Date.now(),
    });
    await ctx.db.patch(feedbackId, {
      voteCount: idea.voteCount + 1,
      updatedAt: Date.now(),
    });
    return { voted: true };
  },
});

export const updateStatus = mutation({
  args: { feedbackId: v.id("feedback"), status: statusValidator },
  handler: async (ctx, { feedbackId, status }) => {
    const admin = await getCurrentUser(ctx);
    if (!isAdmin(admin)) throw new Error("Admin access required");
    const item = await ctx.db.get(feedbackId);
    if (!item) throw new Error("Feedback not found");
    if (item.status === status) return item;

    await ctx.db.patch(feedbackId, { status, updatedAt: Date.now() });
    await notifyUser(ctx, {
      userId: item.userId,
      kind: "system",
      title: "Your Nexus feedback was updated",
      body: `“${item.title}” is now marked: ${status.replace(/-/g, " ")}.`,
      link: "/feedback",
    });
    return await ctx.db.get(feedbackId);
  },
});
