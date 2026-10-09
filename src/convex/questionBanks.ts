import { v } from "convex/values";
import { Id } from "./_generated/dataModel";
import { mutation, query } from "./_generated/server";
import {
  bankVisibilityValidator,
  questionTypeValidator,
} from "./schema";
import { getCurrentUser, isAdmin, logActivity } from "./helpers";
import { api } from "./_generated/api";

const MAX_QUESTIONS = 100;

/* ============================ Authoring ============================ */

export const createBank = mutation({
  args: {
    title: v.string(),
    description: v.string(),
    course: v.string(),
    module: v.optional(v.string()),
    year: v.optional(v.string()),
    font: v.string(),
    background: v.string(),
    visibility: bankVisibilityValidator,
  },
  handler: async (ctx, args) => {
    const me = await getCurrentUser(ctx);
    if (!me) throw new Error("Not signed in");
    if (me.isApproved === false) throw new Error("Account not approved yet");

    const title = args.title.trim().slice(0, 120);
    if (title.length < 3) throw new Error("Title must be at least 3 characters");
    const course = args.course.trim().slice(0, 80);
    if (!course) throw new Error("Which course is this for?");

    const id = await ctx.db.insert("questionBanks", {
      title,
      description: args.description.trim().slice(0, 500),
      course,
      module: args.module?.trim().slice(0, 60) || undefined,
      year: args.year?.trim().slice(0, 30) || undefined,
      font: args.font,
      background: args.background,
      visibility: args.visibility,
      createdBy: me._id,
      views: 0,
      createdAt: Date.now(),
      updatedAt: Date.now(),
    });

    // Keep the flexible tag index warm so suggestions improve for everyone.
    await ctx.runMutation(api.tags.addTag, { label: course, kind: "course" });
    if (args.module?.trim()) {
      await ctx.runMutation(api.tags.addTag, { label: args.module, kind: "module" });
    }
    if (args.year?.trim()) {
      await ctx.runMutation(api.tags.addTag, { label: args.year, kind: "year" });
    }

    await logActivity(ctx, {
      type: "bank",
      userId: me._id,
      meta: `${title} (${course})`,
    });
    return await ctx.db.get(id);
  },
});

export const updateBank = mutation({
  args: {
    id: v.id("questionBanks"),
    title: v.optional(v.string()),
    description: v.optional(v.string()),
    course: v.optional(v.string()),
    module: v.optional(v.string()),
    year: v.optional(v.string()),
    font: v.optional(v.string()),
    background: v.optional(v.string()),
    visibility: v.optional(bankVisibilityValidator),
  },
  handler: async (ctx, args) => {
    const me = await getCurrentUser(ctx);
    if (!me) throw new Error("Not signed in");
    const bank = await ctx.db.get(args.id);
    if (!bank) throw new Error("Question bank not found");
    if (bank.createdBy !== me._id && !isAdmin(me)) {
      throw new Error("Only the author can edit this question bank");
    }
    const patch: Record<string, unknown> = { updatedAt: Date.now() };
    if (args.title !== undefined) {
      const title = args.title.trim().slice(0, 120);
      if (title.length < 3) throw new Error("Title must be at least 3 characters");
      patch.title = title;
    }
    if (args.description !== undefined) patch.description = args.description.trim().slice(0, 500);
    if (args.course !== undefined) {
      const course = args.course.trim().slice(0, 80);
      if (!course) throw new Error("Which course is this for?");
      patch.course = course;
      await ctx.runMutation(api.tags.addTag, { label: course, kind: "course" });
    }
    if (args.module !== undefined) {
      const module = args.module.trim().slice(0, 60) || undefined;
      patch.module = module;
      if (module) {
        await ctx.runMutation(api.tags.addTag, { label: module, kind: "module" });
      }
    }
    if (args.year !== undefined) {
      const year = args.year.trim().slice(0, 30) || undefined;
      patch.year = year;
      if (year) {
        await ctx.runMutation(api.tags.addTag, { label: year, kind: "year" });
      }
    }
    if (args.font !== undefined) patch.font = args.font;
    if (args.background !== undefined) patch.background = args.background;
    if (args.visibility !== undefined) patch.visibility = args.visibility;
    await ctx.db.patch(args.id, patch);
    return await ctx.db.get(args.id);
  },
});

export const deleteBank = mutation({
  args: { id: v.id("questionBanks") },
  handler: async (ctx, { id }) => {
    const me = await getCurrentUser(ctx);
    if (!me) throw new Error("Not signed in");
    const bank = await ctx.db.get(id);
    if (!bank) throw new Error("Question bank not found");
    if (bank.createdBy !== me._id && !isAdmin(me)) {
      throw new Error("Only the author can delete this question bank");
    }
    const questions = await ctx.db
      .query("questions")
      .withIndex("by_bank", (q) => q.eq("bankId", id))
      .collect();
    await Promise.all(questions.map((q) => ctx.db.delete(q._id)));
    const saves = await ctx.db
      .query("savedBanks")
      .withIndex("by_bank", (q) => q.eq("bankId", id))
      .collect();
    await Promise.all(saves.map((s) => ctx.db.delete(s._id)));
    await ctx.db.delete(id);
  },
});

/* ============================ Questions ============================ */

export const addQuestion = mutation({
  args: {
    bankId: v.id("questionBanks"),
    type: questionTypeValidator,
    prompt: v.string(),
    options: v.optional(v.array(v.string())),
    correctIndex: v.optional(v.number()),
    answer: v.optional(v.string()),
    modelAnswer: v.optional(v.string()),
    guidingPoints: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    const me = await getCurrentUser(ctx);
    if (!me) throw new Error("Not signed in");
    const bank = await ctx.db.get(args.bankId);
    if (!bank) throw new Error("Question bank not found");
    if (bank.createdBy !== me._id && !isAdmin(me)) {
      throw new Error("Only the author can add questions");
    }
    const prompt = args.prompt.trim().slice(0, 2000);
    if (!prompt) throw new Error("Question text cannot be empty");

    const existing = await ctx.db
      .query("questions")
      .withIndex("by_bank", (q) => q.eq("bankId", args.bankId))
      .collect();
    if (existing.length >= MAX_QUESTIONS) {
      throw new Error(`A question bank holds at most ${MAX_QUESTIONS} questions`);
    }

    const id = await ctx.db.insert("questions", {
      bankId: args.bankId,
      type: args.type,
      prompt,
      options:
        args.type === "mcq"
          ? (args.options ?? []).map((o) => o.trim().slice(0, 500)).filter(Boolean).slice(0, 6)
          : undefined,
      correctIndex:
        args.type === "mcq" && args.correctIndex !== undefined
          ? Math.max(0, Math.floor(args.correctIndex))
          : undefined,
      answer: args.answer?.trim().slice(0, 1000) || undefined,
      modelAnswer: args.modelAnswer?.trim().slice(0, 2000) || undefined,
      guidingPoints: args.guidingPoints?.trim().slice(0, 2000) || undefined,
      order: existing.length,
      createdAt: Date.now(),
    });
    await ctx.db.patch(args.bankId, { updatedAt: Date.now() });
    return await ctx.db.get(id);
  },
});

export const updateQuestion = mutation({
  args: {
    id: v.id("questions"),
    prompt: v.optional(v.string()),
    options: v.optional(v.array(v.string())),
    correctIndex: v.optional(v.number()),
    answer: v.optional(v.string()),
    modelAnswer: v.optional(v.string()),
    guidingPoints: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    const me = await getCurrentUser(ctx);
    if (!me) throw new Error("Not signed in");
    const q = await ctx.db.get(args.id);
    if (!q) throw new Error("Question not found");
    const bank = await ctx.db.get(q.bankId);
    if (!bank || (bank.createdBy !== me._id && !isAdmin(me))) {
      throw new Error("Only the author can edit questions");
    }
    const patch: Record<string, unknown> = {};
    if (args.prompt !== undefined) {
      const prompt = args.prompt.trim().slice(0, 2000);
      if (!prompt) throw new Error("Question text cannot be empty");
      patch.prompt = prompt;
    }
    if (args.options !== undefined) {
      patch.options = args.options
        .map((o) => o.trim().slice(0, 500))
        .filter(Boolean)
        .slice(0, 6);
    }
    if (args.correctIndex !== undefined) patch.correctIndex = Math.max(0, Math.floor(args.correctIndex));
    if (args.answer !== undefined) patch.answer = args.answer.trim().slice(0, 1000) || undefined;
    if (args.modelAnswer !== undefined) patch.modelAnswer = args.modelAnswer.trim().slice(0, 2000) || undefined;
    if (args.guidingPoints !== undefined) {
      patch.guidingPoints = args.guidingPoints.trim().slice(0, 2000) || undefined;
    }
    await ctx.db.patch(args.id, patch);
    await ctx.db.patch(bank._id, { updatedAt: Date.now() });
    return await ctx.db.get(args.id);
  },
});

export const deleteQuestion = mutation({
  args: { id: v.id("questions") },
  handler: async (ctx, { id }) => {
    const me = await getCurrentUser(ctx);
    if (!me) throw new Error("Not signed in");
    const q = await ctx.db.get(id);
    if (!q) throw new Error("Question not found");
    const bank = await ctx.db.get(q.bankId);
    if (!bank || (bank.createdBy !== me._id && !isAdmin(me))) {
      throw new Error("Only the author can delete questions");
    }
    await ctx.db.delete(id);
    // Renumber the rest so ordering stays dense.
    const rest = await ctx.db
      .query("questions")
      .withIndex("by_bank", (idx) => idx.eq("bankId", q.bankId))
      .collect();
    rest
      .sort((a, b) => a.order - b.order)
      .forEach((item, i) => void ctx.db.patch(item._id, { order: i }));
    await ctx.db.patch(bank._id, { updatedAt: Date.now() });
  },
});

export const reorderQuestions = mutation({
  args: { bankId: v.id("questionBanks"), orderedIds: v.array(v.id("questions")) },
  handler: async (ctx, args) => {
    const me = await getCurrentUser(ctx);
    if (!me) throw new Error("Not signed in");
    const bank = await ctx.db.get(args.bankId);
    if (!bank || (bank.createdBy !== me._id && !isAdmin(me))) {
      throw new Error("Only the author can reorder questions");
    }
    await Promise.all(
      args.orderedIds.map((qid, i) => ctx.db.patch(qid, { order: i })),
    );
    await ctx.db.patch(args.bankId, { updatedAt: Date.now() });
  },
});

/* ============================ Reading ============================ */

export const getBank = query({
  args: { id: v.id("questionBanks") },
  handler: async (ctx, { id }) => {
    const bank = await ctx.db.get(id);
    if (!bank) return null;
    const me = await getCurrentUser(ctx);
    const isAuthor = me !== null && bank.createdBy === me._id;
    const isStaff = me !== null && isAdmin(me);
    // Non-authors can only see published or (any) banks they're allowed to.
    if (!isAuthor && !isStaff && bank.visibility === "private") return null;

    const questions = await ctx.db
      .query("questions")
      .withIndex("by_bank", (q) => q.eq("bankId", id))
      .collect();
    questions.sort((a, b) => a.order - b.order);

    const creator = await ctx.db.get(bank.createdBy);
    const saves = await ctx.db
      .query("savedBanks")
      .withIndex("by_bank", (q) => q.eq("bankId", id))
      .collect();

    let savedByMe = false;
    if (me) {
      const mine = saves.find((s) => s.userId === me._id);
      savedByMe = mine !== undefined;
    }

    return {
      ...bank,
      questions: questions.map((q) => ({ ...q })),
      saveCount: saves.length,
      savedByMe,
      creator: creator
        ? {
            _id: creator._id,
            name: creator.name ?? "Member",
            badge: creator.badge,
            customBadge: creator.customBadge,
            course: creator.course,
          }
        : null,
    };
  },
});

export const recordBankView = mutation({
  args: { id: v.id("questionBanks") },
  handler: async (ctx, { id }) => {
    const bank = await ctx.db.get(id);
    if (!bank) return;
    await ctx.db.patch(id, { views: (bank.views ?? 0) + 1 });
    const me = await getCurrentUser(ctx);
    if (me) {
      await ctx.db.patch(me._id, { lastActiveAt: Date.now() });
    }
  },
});

/** Browse published banks. Also returns the member's own (any visibility). */
export const listBanks = query({
  args: {
    q: v.optional(v.string()),
    course: v.optional(v.string()),
    module: v.optional(v.string()),
    creatorId: v.optional(v.string()),
    limit: v.optional(v.number()),
  },
  handler: async (ctx, args) => {
    const me = await getCurrentUser(ctx);
    const limit = Math.min(args.limit ?? 40, 60);
    const q = (args.q ?? "").trim().toLowerCase();
    const filterCourse = args.course?.trim().toLowerCase() ?? "";
    const filterModule = args.module?.trim().toLowerCase() ?? "";
    const filterCreator = args.creatorId ?? "";
    let rows = await ctx.db.query("questionBanks").collect();
    rows = rows.filter(
      (b) => b.visibility === "published" || (me !== null && b.createdBy === me._id),
    );
    if (filterCourse) {
      rows = rows.filter((b) => b.course.toLowerCase() === filterCourse);
    }
    if (filterModule) {
      rows = rows.filter((b) => (b.module ?? "").toLowerCase() === filterModule);
    }
    if (filterCreator) {
      rows = rows.filter((b) => b.createdBy === filterCreator);
    }
    if (q) {
      rows = rows.filter(
        (b) =>
          b.title.toLowerCase().includes(q) ||
          b.course.toLowerCase().includes(q) ||
          (b.module ?? "").toLowerCase().includes(q),
      );
    }
    rows.sort((a, b) => b.createdAt - a.createdAt);
    rows = rows.slice(0, limit);

    return Promise.all(
      rows.map(async (b) => {
        const [creator, questions, saves] = await Promise.all([
          ctx.db.get(b.createdBy),
          ctx.db
            .query("questions")
            .withIndex("by_bank", (q) => q.eq("bankId", b._id))
            .collect(),
          ctx.db
            .query("savedBanks")
            .withIndex("by_bank", (q) => q.eq("bankId", b._id))
            .collect(),
        ]);
        return {
          ...b,
          questionCount: questions.length,
          saveCount: saves.length,
          creator: creator
            ? {
                _id: creator._id,
                name: creator.name ?? "Member",
                badge: creator.badge,
                customBadge: creator.customBadge,
                course: creator.course,
              }
            : null,
        };
      }),
    );
  },
});

/**
 * Filter facets for the banks directory, computed with arc consistency.
 *
 * Each facet lists only the values that still exist among the banks matching
 * every *other* active filter — so picking a creator narrows the module list to
 * modules that creator actually used (and vice-versa), and no combination of
 * filters can ever lead to a guaranteed-empty result.
 */
export const bankFilterOptions = query({
  args: {
    q: v.optional(v.string()),
    course: v.optional(v.string()),
    module: v.optional(v.string()),
    creatorId: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    const me = await getCurrentUser(ctx);
    const q = (args.q ?? "").trim().toLowerCase();
    const filterCourse = args.course?.trim().toLowerCase() ?? "";
    const filterModule = args.module?.trim().toLowerCase() ?? "";
    const filterCreator = args.creatorId ?? "";

    let rows = await ctx.db.query("questionBanks").collect();
    rows = rows.filter(
      (b) => b.visibility === "published" || (me !== null && b.createdBy === me._id),
    );
    if (q) {
      rows = rows.filter(
        (b) =>
          b.title.toLowerCase().includes(q) ||
          b.course.toLowerCase().includes(q) ||
          (b.module ?? "").toLowerCase().includes(q),
      );
    }

    // A bank qualifies for a facet when it satisfies every filter but that one.
    const matches = (b: (typeof rows)[number], skip: "course" | "module" | "creator") => {
      if (skip !== "course" && filterCourse && b.course.toLowerCase() !== filterCourse) return false;
      if (skip !== "module" && filterModule && (b.module ?? "").toLowerCase() !== filterModule) return false;
      if (skip !== "creator" && filterCreator && b.createdBy !== filterCreator) return false;
      return true;
    };

    const courses = new Set<string>();
    const modules = new Set<string>();
    const creatorIds = new Set<Id<"users">>();
    for (const b of rows) {
      if (matches(b, "course")) courses.add(b.course);
      if (matches(b, "module") && b.module) modules.add(b.module);
      if (matches(b, "creator")) creatorIds.add(b.createdBy);
    }

    const creators = (
      await Promise.all(
        [...creatorIds].map(async (id) => {
          const u = await ctx.db.get(id);
          return { id: id as string, name: u?.name ?? "Member" };
        }),
      )
    ).sort((a, b) => a.name.localeCompare(b.name) || a.id.localeCompare(b.id));

    return {
      courses: [...courses].sort((a, b) => a.localeCompare(b)),
      modules: [...modules].sort((a, b) => a.localeCompare(b)),
      creators,
    };
  },
});

/** The member's own question banks (any visibility). */
export const myBanks = query({
  args: {},
  handler: async (ctx) => {
    const me = await getCurrentUser(ctx);
    if (!me) return [];
    const rows = await ctx.db
      .query("questionBanks")
      .withIndex("by_createdBy", (q) => q.eq("createdBy", me._id))
      .collect();
    rows.sort((a, b) => b.updatedAt - a.updatedAt);
    return Promise.all(
      rows.map(async (b) => {
        const questions = await ctx.db
          .query("questions")
          .withIndex("by_bank", (q) => q.eq("bankId", b._id))
          .collect();
        const saves = await ctx.db
          .query("savedBanks")
          .withIndex("by_bank", (q) => q.eq("bankId", b._id))
          .collect();
        return { ...b, questionCount: questions.length, saveCount: saves.length };
      }),
    );
  },
});

export const saveBank = mutation({
  args: { bankId: v.id("questionBanks") },
  handler: async (ctx, { bankId }) => {
    const me = await getCurrentUser(ctx);
    if (!me) throw new Error("Not signed in");
    const bank = await ctx.db.get(bankId);
    if (!bank) throw new Error("Question bank not found");
    const existing = await ctx.db
      .query("savedBanks")
      .withIndex("by_bank", (q) => q.eq("bankId", bankId))
      .filter((q) => q.eq(q.field("userId"), me._id))
      .first();
    if (existing) return existing;
    return await ctx.db.insert("savedBanks", {
      userId: me._id,
      bankId,
      savedAt: Date.now(),
    });
  },
});

export const unsaveBank = mutation({
  args: { bankId: v.id("questionBanks") },
  handler: async (ctx, { bankId }) => {
    const me = await getCurrentUser(ctx);
    if (!me) throw new Error("Not signed in");
    const existing = await ctx.db
      .query("savedBanks")
      .withIndex("by_bank", (q) => q.eq("bankId", bankId))
      .filter((q) => q.eq(q.field("userId"), me._id))
      .first();
    if (existing) await ctx.db.delete(existing._id);
  },
});

/** The member's saved question-bank shelf. */
export const mySavedBanks = query({
  args: {},
  handler: async (ctx) => {
    const me = await getCurrentUser(ctx);
    if (!me) return [];
    const saved = await ctx.db
      .query("savedBanks")
      .withIndex("by_user", (q) => q.eq("userId", me._id))
      .collect();
    saved.sort((a, b) => b.savedAt - a.savedAt);
    return Promise.all(
      saved.map(async (s) => {
        const bank = await ctx.db.get(s.bankId);
        if (!bank) return null;
        const questions = await ctx.db
          .query("questions")
          .withIndex("by_bank", (q) => q.eq("bankId", bank._id))
          .collect();
        return {
          ...bank,
          savedAt: s.savedAt,
          questionCount: questions.length,
        };
      }),
    ).then((rows) => rows.filter((r) => r !== null) as NonNullable<(typeof rows)[number]>[]);
  },
});