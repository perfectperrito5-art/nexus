import { v } from "convex/values";
import { Doc, Id } from "./_generated/dataModel";
import { mutation, query, type QueryCtx } from "./_generated/server";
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

/* ==================== Directory search & facets ==================== */

/**
 * Everything a member might half-remember about a bank, flattened into one
 * lowercased haystack: the bank's own words *and* its author's name.
 */
function bankSearchText(
  b: Doc<"questionBanks">,
  creatorName: string,
) {
  return [b.title, b.description, b.course, b.module ?? "", b.year ?? "", creatorName]
    .join("\n")
    .toLowerCase();
}

/** Every whitespace-separated word the member typed must appear in the haystack. */
function matchesSearch(hay: string, tokens: string[]) {
  return tokens.every((t) => hay.includes(t));
}

/** Creator + question rows for a set of banks, read once per handler run. */
async function loadBankFacts(ctx: QueryCtx, rows: Doc<"questionBanks">[]) {
  return Promise.all(
    rows.map(async (b) => {
      const [creator, questions] = await Promise.all([
        ctx.db.get(b.createdBy),
        ctx.db
          .query("questions")
          .withIndex("by_bank", (q) => q.eq("bankId", b._id))
          .collect(),
      ]);
      return { b, creator, questions };
    }),
  );
}

/**
 * Browse published banks (plus the member's own, any visibility).
 *
 * `q` is the live as-you-type search: each word must appear somewhere in the
 * bank's title, description, course, module, year *or its author's name*, so
 * a half-remembered uploader or course still finds the bank. `type` narrows
 * to banks containing at least one question of that type, and `sort` orders
 * by newest first or by saves.
 */
export const listBanks = query({
  args: {
    q: v.optional(v.string()),
    type: v.optional(v.string()),
    course: v.optional(v.string()),
    sort: v.optional(v.union(v.literal("recent"), v.literal("popular"), v.literal("saved"))),
    limit: v.optional(v.number()),
  },
  handler: async (ctx, args) => {
    const me = await getCurrentUser(ctx);
    const limit = Math.min(args.limit ?? 40, 60);
    const tokens = (args.q ?? "").trim().toLowerCase().split(/\s+/).filter(Boolean);
    const filterType = args.type ?? "";
    const courseFilter = (args.course ?? "").trim().toLowerCase();
    const sort = args.sort ?? "recent";

    let rows = await ctx.db.query("questionBanks").collect();
    rows = rows.filter(
      (b) => b.visibility === "published" || (me !== null && b.createdBy === me._id),
    );
    if (courseFilter) {
      rows = rows.filter((b) => b.course.toLowerCase().includes(courseFilter));
    }

    let facts = await loadBankFacts(ctx, rows);
    if (tokens.length > 0) {
      facts = facts.filter((f) =>
        matchesSearch(bankSearchText(f.b, f.creator?.name ?? ""), tokens),
      );
    }
    if (filterType) {
      facts = facts.filter((f) => f.questions.some((q) => q.type === filterType));
    }

    // Saves order "Most saved" and fill the card's save count, so they're
    // read for the matching rows only.
    const withSaves = await Promise.all(
      facts.map(async (f) => ({
        ...f,
        saves: await ctx.db
          .query("savedBanks")
          .withIndex("by_bank", (q) => q.eq("bankId", f.b._id))
          .collect(),
      })),
    );

    withSaves.sort((a, b) => {
      if (sort === "saved") {
        return b.saves.length - a.saves.length || b.b.createdAt - a.b.createdAt;
      }
      if (sort === "popular") {
        return (b.b.views ?? 0) - (a.b.views ?? 0) || b.b.createdAt - a.b.createdAt;
      }
      return b.b.createdAt - a.b.createdAt;
    });

    return withSaves.slice(0, limit).map(({ b, creator, questions, saves }) => ({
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
    }));
  },
});

/**
 * TYPE facets for the banks directory, computed with arc consistency.
 *
 * Each chip offers only question types that still exist among the banks
 * matching every *other* active filter (today: the live search text), so a
 * chip can never be a guaranteed-empty choice — tapping it always lands on at
 * least one bank. The facet deliberately skips `type` itself (a faceted
 * dimension never filters itself), which is also why the currently selected
 * chip can safely be kept on screen so it can be tapped off again.
 */
export const bankFilterOptions = query({
  args: {
    q: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    const me = await getCurrentUser(ctx);
    const tokens = (args.q ?? "").trim().toLowerCase().split(/\s+/).filter(Boolean);

    let rows = await ctx.db.query("questionBanks").collect();
    rows = rows.filter(
      (b) => b.visibility === "published" || (me !== null && b.createdBy === me._id),
    );

    const facts = await loadBankFacts(ctx, rows);

    // Arc consistency: a bank qualifies for the facet when it satisfies every
    // other active filter — here, the search text.
    const matching =
      tokens.length > 0
        ? facts.filter((f) =>
            matchesSearch(bankSearchText(f.b, f.creator?.name ?? ""), tokens),
          )
        : facts;

    const types = new Set<string>();
    for (const f of matching) {
      for (const question of f.questions) types.add(question.type);
    }

    return { types: [...types].sort() };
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