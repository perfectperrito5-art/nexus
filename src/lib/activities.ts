/**
 * Stamp activities — the "natures" an achievement badge can be built on.
 *
 * This is the single source of truth for which activities exist. Add a new
 * entry here (a streak, a login, anything) and it automatically appears in the
 * admin badge builder and on member cards. Badges reference an activity by its
 * `id`, so an id must stay stable once a badge points at it. The actual
 * counting lives in `src/convex/activities.ts` (server-side).
 */
export type StampActivity = {
  id: string;
  label: string; // shown in the admin picker + the member's tally row
  hint: string; // one-line explanation for the admin
};

export const STAMP_ACTIVITIES: StampActivity[] = [
  { id: "upload", label: "Uploads", hint: "Every file the member uploads" },
  { id: "approval", label: "Approved", hint: "Uploads an admin approved" },
  { id: "bank", label: "Question banks", hint: "Banks the member authors" },
  { id: "save", label: "Saved", hint: "Documents the member saves" },
];

export const isStampActivity = (id: string) =>
  STAMP_ACTIVITIES.some((a) => a.id === id);
