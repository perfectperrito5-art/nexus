import { authTables } from "@convex-dev/auth/server";
import { defineSchema, defineTable } from "convex/server";
import { Infer, v } from "convex/values";

// default user roles. can add / remove based on the project as needed
export const ROLES = {
  ADMIN: "admin",
  USER: "user",
  SUPERADMIN: "superadmin",
} as const;

export const roleValidator = v.union(
  v.literal(ROLES.ADMIN),
  v.literal(ROLES.USER),
  v.literal(ROLES.SUPERADMIN),
);
export type Role = Infer<typeof roleValidator>;

// Badges a user can carry (shown across the app as cool chips).
export const BADGES = ["student", "cr", "lecturer", "alumni", "custom"] as const;
export const badgeValidator = v.union(...BADGES.map((b) => v.literal(b)));
export type Badge = Infer<typeof badgeValidator>;

// Document categories (Academics side of Nexus).
export const DOC_CATEGORIES = [
  "past-paper",
  "reference-book",
  "lecture-notes",
  "question-bank",
] as const;
export const docCategoryValidator = v.union(
  ...DOC_CATEGORIES.map((c) => v.literal(c)),
);

// Sections of Nexus. Literature Hub ships in a later version but its
// container (and data shape) already exists.
export const SECTIONS = ["academix", "literature"] as const;
export const sectionValidator = v.union(...SECTIONS.map((s) => v.literal(s)));

export const DOC_STATUS = ["pending", "approved", "rejected"] as const;
export const docStatusValidator = v.union(
  ...DOC_STATUS.map((s) => v.literal(s)),
);

export const PAYMENT_STATUS = ["pending", "paid", "unpaid", "waived"] as const;
export const paymentStatusValidator = v.union(
  ...PAYMENT_STATUS.map((s) => v.literal(s)),
);

// Question bank question types.
export const QUESTION_TYPES = [
  "mcq",
  "true-false",
  "fill-blank",
  "short-answer",
  "essay",
] as const;
export const questionTypeValidator = v.union(
  ...QUESTION_TYPES.map((t) => v.literal(t)),
);

// How visible a question bank is.
export const BANK_VISIBILITY = ["private", "shared", "published"] as const;
export const bankVisibilityValidator = v.union(
  ...BANK_VISIBILITY.map((t) => v.literal(t)),
);

// Personal calendar activity kinds (the icon the member picks).
export const EVENT_KINDS = ["study", "lesson", "rest", "nap", "exam"] as const;
export const eventKindValidator = v.union(
  ...EVENT_KINDS.map((k) => v.literal(k)),
);
export type EventKind = Infer<typeof eventKindValidator>;

const schema = defineSchema(
  {
    // default auth tables using convex auth.
    ...authTables,

    // the users table is the default users table that is brought in by the authTables
    users: defineTable({
      name: v.optional(v.string()), // name of the user. do not remove
      image: v.optional(v.string()), // image of the user. do not remove
      email: v.optional(v.string()), // email of the user. do not remove
      emailVerificationTime: v.optional(v.number()), // email verification time. do not remove
      isAnonymous: v.optional(v.boolean()), // is the user anonymous. do not remove

      role: v.optional(roleValidator), // admin / user / superadmin
      // Legacy marker retained temporarily so existing guest records can be
      // rejected safely without deleting their historical uploads or activity.
      isGuest: v.optional(v.boolean()),

      // Nexus profile fields
      badge: v.optional(badgeValidator), // student | cr | lecturer | alumni | custom
      customBadge: v.optional(v.string()), // custom badge text (when badge === "custom")
      course: v.optional(v.string()), // e.g. BSc Computer Science (full name)
      courseCode: v.optional(v.string()), // short code shown on the card, e.g. BCS
      regNumber: v.optional(v.string()), // registration / student number
      yearOfStudy: v.optional(v.string()), // e.g. Year 2
      isApproved: v.optional(v.boolean()), // admin-gated account approval
      isOnboarded: v.optional(v.boolean()), // profile setup completed
      lastActiveAt: v.optional(v.number()), // for "top active members"
      // Notification sound preference (played when a new notification lands).
      soundEnabled: v.optional(v.boolean()),
      soundChoice: v.optional(v.string()), // "chime" | "pop" | "bell"
      avatarId: v.optional(v.string()), // selected static Nexus profile illustration
    })
      .index("email", ["email"]) // do not remove or modify
      .index("by_approved", ["isApproved"])
      .index("by_lastActive", ["lastActiveAt"]),

    // Temporary ownership records for uploaded files not yet attached to a document.
    // These let Nexus safely remove partial uploads without exposing arbitrary storage deletion.
    stagedUploads: defineTable({
      storageId: v.id("_storage"),
      userId: v.id("users"),
      createdAt: v.number(),
    })
      .index("by_storage", ["storageId"])
      .index("by_user", ["userId"])
      .index("by_created", ["createdAt"]),

    // Academic files uploaded by members (past papers, reference books, lecture notes)
    documents: defineTable({
      title: v.string(),
      description: v.string(),
      category: docCategoryValidator,
      course: v.string(), // primary course (first of courseIds)
      courseIds: v.optional(v.array(v.string())), // every course this file is tagged with
      // Year of study this material is pitched at. Optional and permissive on
      // purpose: a document with no year stays visible to everyone, so an
      // incomplete record never hides study material.
      yearOfStudy: v.optional(v.string()),
      fileName: v.string(),
      fileType: v.string(), // mime type
      fileSize: v.number(), // bytes
      storageId: v.id("_storage"),
      storageIds: v.optional(v.array(v.id("_storage"))), // extra pages for multi-photo documents
      // Generated reading copy for PowerPoint presentations; original remains untouched.
      presentationPdfStorageId: v.optional(v.id("_storage")),
      presentationPdfSize: v.optional(v.number()),
      presentationConversionStatus: v.optional(v.union(v.literal("queued"), v.literal("processing"), v.literal("ready"), v.literal("failed"))),
      presentationConversionUpdatedAt: v.optional(v.number()),
      presentationConversionError: v.optional(v.string()),
      allowOriginalPresentationDownload: v.optional(v.boolean()),
      uploadedBy: v.id("users"),
      status: docStatusValidator,
      rejectReason: v.optional(v.string()),
      reviewedBy: v.optional(v.id("users")),
      reviewedAt: v.optional(v.number()),
      views: v.number(),
      section: sectionValidator, // academix today, literature in v2
      createdAt: v.number(),
    })
      .index("by_status_created", ["status", "createdAt"])
      .index("by_uploadedBy", ["uploadedBy"])
      .index("by_course", ["course"])
      .index("by_category", ["category"])
      .index("by_section_status", ["section", "status"]),

    // Admin-visible incidents limited to PowerPoint conversion/reader failures.
    presentationIssues: defineTable({
      documentId: v.id("documents"),
      reporterId: v.optional(v.id("users")),
      source: v.union(v.literal("conversion"), v.literal("reader"), v.literal("manual")),
      status: v.union(v.literal("open"), v.literal("investigating"), v.literal("resolved")),
      errorDetail: v.string(),
      occurrences: v.number(),
      createdAt: v.number(),
      updatedAt: v.number(),
    })
      .index("by_document_status", ["documentId", "status"])
      .index("by_document", ["documentId"])
      .index("by_status_updated", ["status", "updatedAt"]),

    // Short-lived, one-use grants for admin-authorized original PPT/PPTX downloads.
    // The HTTP endpoint rechecks the current per-document permission before serving bytes.
    presentationDownloadGrants: defineTable({
      token: v.string(),
      documentId: v.id("documents"),
      userId: v.id("users"),
      expiresAt: v.number(),
      createdAt: v.number(),
    })
      .index("by_token", ["token"])
      .index("by_user_document", ["userId", "documentId"]),

    // A member's personal library (saved for later / offline study)
    savedDocs: defineTable({
      userId: v.id("users"),
      documentId: v.id("documents"),
      savedAt: v.number(),
    })
      .index("by_user", ["userId"])
      .index("by_document", ["documentId"]),

    // In-app study notes anchored to a document
    // (page 0 for text files, 1-based PDF page numbers). Legacy highlight
    // fields remain optional so existing records stay schema-compatible.
    annotations: defineTable({
      documentId: v.id("documents"),
      userId: v.id("users"),
      kind: v.union(v.literal("highlight"), v.literal("comment")),
      color: v.optional(v.string()), // e.g. "#fde047" for highlights
      page: v.number(), // 0 for text docs, 1-based page for PDFs
      quote: v.optional(v.string()), // the selected text (highlights)
      // Text documents: stable character offsets in the extracted text.
      anchorStart: v.optional(v.number()),
      anchorEnd: v.optional(v.number()),
      // Private by default; only explicit opt-in makes an annotation visible to others.
      isShared: v.optional(v.boolean()),
      note: v.optional(v.string()), // the member's written note
      createdAt: v.number(),
      updatedAt: v.number(),
    })
      .index("by_document", ["documentId"])
      .index("by_user_document", ["userId", "documentId"]),

    // Monthly access payments (TSH). Real gateway integration comes later;
    // for now the admin confirms manually (mobile-money style).
    payments: defineTable({
      userId: v.id("users"),
      month: v.string(), // "YYYY-MM"
      amount: v.number(), // TSH
      status: paymentStatusValidator,
      method: v.optional(v.string()), // e.g. "manual" | "mpesa" (future)
      paidAt: v.optional(v.number()),
      note: v.optional(v.string()),
      createdAt: v.number(),
    })
      .index("by_month", ["month"])
      .index("by_user", ["userId"])
      .index("by_month_status", ["month", "status"]),

    // App-wide settings (single document, id "settings" by convention)
    settings: defineTable({
      autoApproveUsers: v.boolean(),
      autoApproveUploads: v.boolean(),
      chargesEnabled: v.boolean(),
      monthlyCharge: v.number(), // TSH per month
      billingMonth: v.string(), // "YYYY-MM"
      manualPayPhone: v.optional(v.string()), // mobile-money number for the manual payment flow
      // Hybrid payments: "manual" = admin confirms each payment (live today),
      // "automatic" = a mobile-money gateway (Azam / Selcom) verifies payments
      // instantly. Until paymentProvider is set, automatic falls back to manual.
      paymentMode: v.optional(
        v.union(v.literal("manual"), v.literal("automatic")),
      ),
      paymentProvider: v.optional(v.string()), // e.g. "azam" | "selcom" (set at integration time)
      // Rhythm layer: the admin can switch the weekly digest on/off without
      // touching code. Members only ever see it while it's enabled.
      weeklyDigestEnabled: v.optional(v.boolean()),
      // Splash branding: first-run experience is KIUT + Digital Club. The
      // admin can swap the logos and slogans here; members see the defaults
      // until then.
      kiutLogo: v.optional(v.id("_storage")),
      kiutSlogan: v.optional(v.string()),
      clubLogo: v.optional(v.id("_storage")),
      clubSlogan: v.optional(v.string()),
      updatedAt: v.number(),
    }),

    // Chronological feed of what happens in the app (signups, logins,
    // uploads, views, admin actions) — powers the admin progression charts.
    activityLog: defineTable({
      type: v.string(), // signup | login | upload | view | save | approve | reject | pay
      userId: v.optional(v.id("users")),
      meta: v.optional(v.string()),
      createdAt: v.number(),
    })
      .index("by_type_created", ["type", "createdAt"])
      .index("by_user", ["userId"]),

    // App metadata (e.g. firstAdminClaimed — used to crown the very first
    // account as superadmin, who no other admin can remove).
    appMeta: defineTable({
      key: v.string(),
      value: v.string(),
    }).index("by_key", ["key"]),

    /* ================================================================
     * Admin-managed course catalogue. Courses are the canonical spine of
     * Academics; documents and question banks reference them by name (a
     * flexible string), so new programmes can appear organically — but the
     * admin keeps the official list tidy here.
     * ================================================================ */
    courses: defineTable({
      name: v.string(), // e.g. "BSc Computer Science"
      code: v.optional(v.string()), // e.g. "BCS" (short code)
      department: v.optional(v.string()), // e.g. "School of Computing"
      active: v.boolean(),
      createdBy: v.id("users"),
      createdAt: v.number(),
    }).index("by_active_name", ["active", "name"]),

    /* Flexible tagging. Any member can add a tag (course / module / year)
     * when uploading or authoring; admins can promote tags to "canonical"
     * so they surface first in suggestions. Search is fuzzy (lowercase
     * substring), so "CSC2201", "csc 2201" and "CSC 2201" still find each
     * other without any admin curation. */
    tags: defineTable({
      label: v.string(), // lowercased, trimmed
      kind: v.union(v.literal("course"), v.literal("module"), v.literal("year")),
      canonical: v.boolean(), // admin-curated → shows first in suggestions
      usage: v.number(), // how many times members have used this tag
      createdAt: v.number(),
    })
      .index("by_kind_usage", ["kind", "usage"])
      .index("by_label", ["label"]),

    /* "Continue where you left off": last-read position per member/doc. */
    readingProgress: defineTable({
      userId: v.id("users"),
      documentId: v.id("documents"),
      page: v.number(), // 0 for text docs, 1-based page for PDFs
      updatedAt: v.number(),
    })
      .index("by_user_updated", ["userId", "updatedAt"])
      .index("by_user_document", ["userId", "documentId"])
      .index("by_document", ["documentId"]),

    /* Achievements the admin designs for the campus. Badges are created and
     * awarded by admins (and revocable), then displayed on member profiles.
     *
     * A badge is either purely hand-awarded, or it is earned automatically:
     * when the admin sets both an activity (e.g. "upload") and a goal count
     * (e.g. 10), the member's card fills itself from live activity and shows
     * progress as "N / goal". Activity ids live in convex/activities.ts, so
     * new natures can be added there without touching this schema.
     */
    badges: defineTable({
      name: v.string(),
      emoji: v.string(), // e.g. "🏆"
      description: v.string(),
      criteria: v.string(), // what a member did to earn it
      color: v.string(), // css color used for the badge chip
      active: v.boolean(),
      createdBy: v.id("users"),
      createdAt: v.number(),
      // The activity this badge counts (an id from STAMP_ACTIVITIES) and how
      // many times it must happen to earn the badge. No goal = hand-awarded.
      stampActivity: v.optional(v.string()),
      stampGoal: v.optional(v.number()),
    }).index("by_active", ["active"]),

    userBadges: defineTable({
      userId: v.id("users"),
      badgeId: v.id("badges"),
      awardedBy: v.id("users"),
      awardedAt: v.number(),
    }).index("by_user", ["userId"]).index("by_badge", ["badgeId"]),

    /* ================================================================
     * Question banks — peer-authored study tools. Any student or lecturer
     * can build one (MCQ, True/False, fill-in-blank, short answer, essay),
     * style it with a font + paper background, then keep it private, share
     * a link, or publish it for the whole course. The author "becomes a
     * lecturer" for their peers.
     * ================================================================ */
    questionBanks: defineTable({
      title: v.string(),
      description: v.string(),
      course: v.string(), // flexible text tag
      module: v.optional(v.string()), // flexible text tag
      year: v.optional(v.string()), // flexible text tag
      font: v.string(), // id of the chosen reader font
      background: v.string(), // id of the chosen paper background
      visibility: bankVisibilityValidator, // private | shared | published
      createdBy: v.id("users"),
      views: v.number(),
      createdAt: v.number(),
      updatedAt: v.number(),
    })
      .index("by_visibility_created", ["visibility", "createdAt"])
      .index("by_createdBy", ["createdBy"])
      .index("by_course", ["course"]),

    questions: defineTable({
      bankId: v.id("questionBanks"),
      type: questionTypeValidator,
      prompt: v.string(),
      // mcq → 4 options; correctIndex marks the answer
      options: v.optional(v.array(v.string())),
      correctIndex: v.optional(v.number()),
      // true-false → "true" | "false"; fill-blank → the missing word(s)
      answer: v.optional(v.string()),
      // short-answer → model answer; essay → guiding points
      modelAnswer: v.optional(v.string()),
      guidingPoints: v.optional(v.string()),
      order: v.number(),
      createdAt: v.number(),
    })
      .index("by_bank", ["bankId", "order"]),

    // A member's personal question-bank shelf.
    savedBanks: defineTable({
      userId: v.id("users"),
      bankId: v.id("questionBanks"),
      savedAt: v.number(),
    })
      .index("by_user", ["userId"])
      .index("by_bank", ["bankId"]),

    /* In-app notification feed. Powers the bell + PWA app badge; sources are
     * fresh content for your course, upload approvals, payments, badges. */
    // Feedback is private by default; only feature ideas appear on the public board.
    feedback: defineTable({
      userId: v.id("users"),
      category: v.union(v.literal("bug"), v.literal("idea"), v.literal("content"), v.literal("review")),
      title: v.string(),
      description: v.string(),
      visibility: v.union(v.literal("public"), v.literal("private")),
      status: v.union(v.literal("received"), v.literal("reviewing"), v.literal("planned"), v.literal("in-progress"), v.literal("completed"), v.literal("not-planned")),
      rating: v.optional(v.number()),
      pagePath: v.optional(v.string()),
      voteCount: v.number(),
      createdAt: v.number(),
      updatedAt: v.number(),
    })
      .index("by_visibility_created", ["visibility", "createdAt"])
      .index("by_user_created", ["userId", "createdAt"]),

    feedbackVotes: defineTable({
      feedbackId: v.id("feedback"),
      userId: v.id("users"),
      createdAt: v.number(),
    })
      .index("by_feedback", ["feedbackId"])
      .index("by_user_feedback", ["userId", "feedbackId"]),

    notifications: defineTable({
      userId: v.id("users"),
      kind: v.string(), // new-content | approval | payment | badge | system
      title: v.string(),
      body: v.optional(v.string()),
      link: v.optional(v.string()),
      read: v.boolean(),
      createdAt: v.number(),
    })
      .index("by_user_created", ["userId", "createdAt"])
      .index("by_user_read", ["userId", "read"]),

    /* The member's personal calendar, printed on the back of their library
     * card. Each event sits on a local calendar day; reminders are absolute
     * timestamps the server fires as in-app + push notifications. An
     * all-day event keeps midnight as startsAt; a timed event stores the
     * exact minute. */
    events: defineTable({
      userId: v.id("users"),
      title: v.string(),
      kind: eventKindValidator,
      day: v.string(), // "YYYY-MM-DD" in the member's own time zone
      startsAt: v.number(), // epoch ms (local midnight for all-day)
      allDay: v.boolean(),
      reminders: v.array(v.object({ at: v.number() })), // absolute fire times
      createdAt: v.number(),
      updatedAt: v.number(),
    }).index("by_user_startsAt", ["userId", "startsAt"]),

    /* Web Push subscriptions — one row per device that allowed OS-level
     * notifications. Endpoint is the browser's push service URL; keys hold
     * the per-device p256dh/auth secrets for payload encryption. */
    pushSubscriptions: defineTable({
      userId: v.id("users"),
      endpoint: v.string(),
      p256dh: v.string(),
      auth: v.string(),
      userAgent: v.optional(v.string()),
      createdAt: v.number(),
    })
      .index("by_user", ["userId"])
      .index("by_endpoint", ["endpoint"]),
  },
  {
    schemaValidation: false,
  },
);

export default schema;