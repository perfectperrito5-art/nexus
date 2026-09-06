import { v } from "convex/values";
import { mutation, query } from "./_generated/server";
import { getCurrentUser, isAdmin, logActivity } from "./helpers";

const requireAdmin = (user: { role?: string | null } | null) => {
  if (!isAdmin(user)) throw new Error("Admin access required");
};

/**
 * Admin-managed course catalogue. Courses are freeform text everywhere else
 * in the app (flexible by design), but this table is the canonical spine the
 * admin curates — and it powers the upload/profile selectors.
 */
export const listCourses = query({
  args: {},
  handler: async (ctx) => {
    const rows = await ctx.db
      .query("courses")
      .withIndex("by_active_name", (q) => q.eq("active", true))
      .collect();
    return rows.sort((a, b) => a.name.localeCompare(b.name));
  },
});

/** Admin: full list including inactive courses. */
export const adminListCourses = query({
  args: {},
  handler: async (ctx) => {
    const admin = await getCurrentUser(ctx);
    requireAdmin(admin);
    const rows = await ctx.db.query("courses").collect();
    rows.sort((a, b) => b.createdAt - a.createdAt);
    return rows;
  },
});

export const createCourse = mutation({
  args: {
    name: v.string(),
    code: v.optional(v.string()),
    department: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    const admin = await getCurrentUser(ctx);
    requireAdmin(admin);
    const name = args.name.trim().slice(0, 80);
    if (name.length < 3) throw new Error("Course name must be at least 3 characters");

    const existing = await ctx.db
      .query("courses")
      .filter((q) => q.eq(q.field("name"), name))
      .first();
    if (existing) throw new Error("That course already exists");

    const id = await ctx.db.insert("courses", {
      name,
      code: args.code?.trim().toUpperCase().slice(0, 12) || undefined,
      department: args.department?.trim().slice(0, 60) || undefined,
      active: true,
      createdBy: admin!._id,
      createdAt: Date.now(),
    });

    // Keep the flexible tag index in step so suggestions surface it.
    const tag = await ctx.db
      .query("tags")
      .withIndex("by_label", (q) => q.eq("label", name.toLowerCase()))
      .first();
    if (tag) {
      await ctx.db.patch(tag._id, { canonical: true });
    } else {
      await ctx.db.insert("tags", {
        label: name.toLowerCase(),
        kind: "course",
        canonical: true,
        usage: 0,
        createdAt: Date.now(),
      });
    }

    await logActivity(ctx, { type: "course", userId: admin!._id, meta: name });
    return await ctx.db.get(id);
  },
});

export const updateCourse = mutation({
  args: {
    id: v.id("courses"),
    name: v.optional(v.string()),
    code: v.optional(v.string()),
    department: v.optional(v.string()),
    active: v.optional(v.boolean()),
  },
  handler: async (ctx, args) => {
    const admin = await getCurrentUser(ctx);
    requireAdmin(admin);
    const course = await ctx.db.get(args.id);
    if (!course) throw new Error("Course not found");
    const patch: Record<string, unknown> = {};
    if (args.name !== undefined) {
      const name = args.name.trim().slice(0, 80);
      if (name.length < 3) throw new Error("Course name must be at least 3 characters");
      patch.name = name;
    }
    if (args.code !== undefined) {
      patch.code = args.code.trim().toUpperCase().slice(0, 12) || undefined;
    }
    if (args.department !== undefined) {
      patch.department = args.department.trim().slice(0, 60) || undefined;
    }
    if (args.active !== undefined) patch.active = args.active;
    await ctx.db.patch(args.id, patch);
    return await ctx.db.get(args.id);
  },
});

/** Deactivate (soft delete) a course — documents referencing it stay put. */
export const deactivateCourse = mutation({
  args: { id: v.id("courses") },
  handler: async (ctx, { id }) => {
    const admin = await getCurrentUser(ctx);
    requireAdmin(admin);
    const course = await ctx.db.get(id);
    if (!course) throw new Error("Course not found");
    await ctx.db.patch(id, { active: false });
  },
});

/** Reactivate a previously deactivated course. */
export const reactivateCourse = mutation({
  args: { id: v.id("courses") },
  handler: async (ctx, { id }) => {
    const admin = await getCurrentUser(ctx);
    requireAdmin(admin);
    const course = await ctx.db.get(id);
    if (!course) throw new Error("Course not found");
    await ctx.db.patch(id, { active: true });
  },
});