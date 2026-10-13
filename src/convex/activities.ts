import { Id } from "./_generated/dataModel";
import { QueryCtx } from "./_generated/server";

// The registry lives in a client-safe module so both the admin UI and member
// cards can read it; the server only adds the live counting below.
export { STAMP_ACTIVITIES, isStampActivity } from "../lib/activities";
export type { StampActivity } from "../lib/activities";

/**
 * Counts how many times a member has performed an activity. Each activity
 * reads from its own source table, so the number is always live (no syncing,
 * no stale counters). Unknown ids count as zero so a badge never throws.
 */
export const countActivity = async (
  ctx: QueryCtx,
  userId: Id<"users">,
  activity: string,
): Promise<number> => {
  switch (activity) {
    case "upload": {
      const docs = await ctx.db
        .query("documents")
        .withIndex("by_uploadedBy", (q) => q.eq("uploadedBy", userId))
        .collect();
      return docs.length;
    }
    case "approval": {
      const docs = await ctx.db
        .query("documents")
        .withIndex("by_uploadedBy", (q) => q.eq("uploadedBy", userId))
        .collect();
      return docs.filter((d) => d.status === "approved").length;
    }
    case "bank": {
      const banks = await ctx.db
        .query("questionBanks")
        .withIndex("by_createdBy", (q) => q.eq("createdBy", userId))
        .collect();
      return banks.length;
    }
    case "save": {
      const saved = await ctx.db
        .query("savedDocs")
        .withIndex("by_user", (q) => q.eq("userId", userId))
        .collect();
      return saved.length;
    }
    default:
      return 0;
  }
};
