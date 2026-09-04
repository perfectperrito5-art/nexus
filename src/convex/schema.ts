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

// Document categories (Academix side of Nexus).
export const DOC_CATEGORIES = [
  "past-paper",
  "reference-book",
  "lecture-notes",
  "other",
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

      // Nexus profile fields
      badge: v.optional(badgeValidator), // student | cr | lecturer | alumni | custom
      customBadge: v.optional(v.string()), // custom badge text (when badge === "custom")
      course: v.optional(v.string()), // e.g. BSc Computer Science
      regNumber: v.optional(v.string()), // registration / student number
      yearOfStudy: v.optional(v.string()), // e.g. Year 2
      isApproved: v.optional(v.boolean()), // admin-gated account approval
      isOnboarded: v.optional(v.boolean()), // profile setup completed
      lastActiveAt: v.optional(v.number()), // for "top active members"
    })
      .index("email", ["email"]) // do not remove or modify
      .index("by_approved", ["isApproved"])
      .index("by_lastActive", ["lastActiveAt"]),

    // Academic files uploaded by members (past papers, reference books, lecture notes)
    documents: defineTable({
      title: v.string(),
      description: v.string(),
      category: docCategoryValidator,
      course: v.string(),
      fileName: v.string(),
      fileType: v.string(), // mime type
      fileSize: v.number(), // bytes
      storageId: v.id("_storage"),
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

    // A member's personal library (saved for later / offline study)
    savedDocs: defineTable({
      userId: v.id("users"),
      documentId: v.id("documents"),
      savedAt: v.number(),
    })
      .index("by_user", ["userId"])
      .index("by_document", ["documentId"]),

    // In-app study notes: highlights + comments anchored to a document
    // (page 0 for text files, 1-based PDF page numbers). Rendered inline in
    // the Nexus reader — no downloads, notes live with the study session.
    annotations: defineTable({
      documentId: v.id("documents"),
      userId: v.id("users"),
      kind: v.union(v.literal("highlight"), v.literal("comment")),
      color: v.optional(v.string()), // e.g. "#fde047" for highlights
      page: v.number(), // 0 for text docs, 1-based page for PDFs
      quote: v.optional(v.string()), // the selected text (highlights)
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
  },
  {
    schemaValidation: false,
  },
);

export default schema;