import { getSafeErrorMessage } from "@/lib/errors";
import { useCallback, useMemo } from "react";
import { useMutation } from "convex/react";
import type { FunctionArgs } from "convex/server";
import { api } from "@/convex/_generated/api";
import { useAuth } from "@/hooks/use-auth";
import { useOnline } from "@/hooks/use-online";
import { usePersistentQuery } from "@/hooks/use-persistent-query";
import { COURSES } from "@/lib/constants";
import { buildStamps, type BadgeState, type ProfileData } from "@/lib/stamps";
import { isProfileAvatarId } from "@/lib/profileAvatars";

/**
 * Everything the library card needs, read straight from the existing
 * Convex API layer — no second backend, no stamp table. Approved uploads
 * and published question banks are turned into stamps here; the counts,
 * the editable identity fields and the earned Contributor badge come from
 * the same queries the rest of the app already uses.
 *
 * Each query is read through `usePersistentQuery`, so an offline (PWA)
 * visit still renders the member's last known card instead of a spinner.
 */

/** The fields the front of the card edits. */
export interface ProfileDraft {
  fullName: string;
  registrationNumber: string;
  /** "Not sure yet" is null. */
  programmeId: string | null;
  yearOfStudy: number | null;
  badge: BadgeState;
}

/**
 * The backend's badge table has no "admin" badge (staff are recognised by
 * role), so Admin is offered on the stamp but held back as restricted
 * until the backend can grant it. A future `restrictedBadges` field from
 * the server overrides this default.
 */
const DEFAULT_RESTRICTED = ["admin"];

function labelForBadge(user: {
  badge?: string | null;
  customBadge?: string | null;
}): string {
  const kind = user.badge ?? "student";
  if (kind === "custom" && user.customBadge) return user.customBadge;
  switch (kind) {
    case "cr":
      return "CR";
    case "lecturer":
      return "Lecturer";
    case "alumni":
      return "Alumni";
    case "custom":
      return "Custom";
    default:
      return "Student";
  }
}

function badgeTypeFor(user: { badge?: string | null }): BadgeState["type"] {
  const kind = user.badge ?? "student";
  switch (kind) {
    case "cr":
      return "cr";
    case "lecturer":
      return "lecturer";
    case "custom":
      return "custom";
    case "admin":
      return "admin";
    default:
      return "student";
  }
}

/** "Year 2" → 2, anything unparseable → null. */
function yearNumber(value?: string | null): number | null {
  if (!value) return null;
  const match = /^Year\s+(\d+)$/i.exec(value.trim());
  if (!match) return null;
  const n = Number(match[1]);
  return Number.isFinite(n) && n > 0 ? n : null;
}

export function useProfile() {
  const { user } = useAuth();
  const online = useOnline();
  const updateProfile = useMutation(api.users.updateProfile);

  const stats = usePersistentQuery(api.users.getProfileStats, {}, "profile:stats");
  const uploads = usePersistentQuery(api.documents.myUploads, {}, "profile:uploads");
  const banks = usePersistentQuery(api.questionBanks.myBanks, {}, "profile:banks");
  const courses = usePersistentQuery(api.courses.listCourses, {}, "profile:courses");
  const awards = usePersistentQuery(api.badges.myBadges, {}, "profile:badges");

  // `== null` catches both "still resolving" (undefined) and queries that
  // legitimately return null while signed out, so a half-resolved session
  // never renders a half-built card.
  const loading =
    !user ||
    stats == null ||
    uploads == null ||
    banks == null ||
    courses == null;

  const programmes = useMemo(() => {
    const fromBackend =
      courses?.map((c) => ({ value: c.name, label: c.name })) ?? [];
    // A brand-new backend has no catalogue yet — the shipped KIUT list keeps
    // the selector usable until the admin fills the table.
    const source = fromBackend.length
      ? fromBackend
      : COURSES.map((c) => ({ value: c as string, label: c as string }));
    return [{ value: "", label: "Not sure yet" }, ...source];
  }, [courses]);

  const data = useMemo<ProfileData | null>(() => {
    // The explicit null checks narrow the query types (TS can't see
    // through the `loading` boolean computed above).
    if (loading || !user || stats == null || uploads == null || banks == null)
      return null;
    try {
      const stamps = buildStamps(uploads, banks);
      const contributor = (awards ?? []).some((a) =>
        /contributor/i.test(a.badge.name),
      );
      const restricted =
        ((user as unknown as { restrictedBadges?: string[] }).restrictedBadges ??
          DEFAULT_RESTRICTED) ?? [];

      return {
        fullName: user.name ?? "",
        registrationNumber: user.regNumber ?? "",
        programmeId: user.course || null,
        yearOfStudy: yearNumber(user.yearOfStudy),
        badge: {
          type: badgeTypeFor(user),
          label: labelForBadge(user),
        },
        avatarId: isProfileAvatarId(user.avatarId) ? user.avatarId : null,
        restrictedBadges: restricted,
        counts: {
          uploads: stats.uploads,
          approved: stats.approved,
          saved: stats.saved,
          questionBanks: banks.length,
          pending: stats.pending,
        },
        stamps,
        stampsSeen: 0, // no per-device seen tracking since the calendar replaced the stamp sheet
        contributor,
      };
    } catch {
      return null;
    }
  }, [loading, user, uploads, banks, stats, awards]);

  /**
   * Save the card's identity fields. Returns null on success or the
   * message to toast on failure — offline never half-sends anything.
   */
  const saveProfile = useCallback(
    async (draft: ProfileDraft): Promise<string | null> => {
      if (!online) return "You're offline";
      const name = draft.fullName.trim();
      if (name.length < 2) return "Name must be at least 2 characters";
      try {
        await updateProfile({
          name,
          course: draft.programmeId ?? "",
          regNumber: draft.registrationNumber.trim(),
          yearOfStudy: draft.yearOfStudy ? `Year ${draft.yearOfStudy}` : "",
          ...(draft.badge.type === "admin"
            ? {}
            : { badge: draft.badge.type as Exclude<BadgeState["type"], "admin"> }),
          ...(draft.badge.type === "custom"
            ? { customBadge: draft.badge.label.slice(0, 12) }
            : {}),
        });
        return null;
      } catch (err) {
        return getSafeErrorMessage(err, "Couldn't save your profile card. Please try again.");
      }
    },
    [online, updateProfile],
  );

  /**
   * Quick patches (notification sound, badge stamp) save straight away —
   * no Save button. Typed against the backend's own args, so an
   * unsupported field can never be typed in by accident.
   */
  const savePreference = useCallback(
    async (
      patch: Partial<FunctionArgs<typeof api.users.updateProfile>>,
    ): Promise<string | null> => {
      if (!online) return "You're offline";
      try {
        await updateProfile(patch);
        return null;
      } catch (err) {
        return getSafeErrorMessage(err, "Couldn't save that profile change. Please try again.");
      }
    },
    [online, updateProfile],
  );

  return {
    user,
    data,
    programmes,
    loading,
    online,
    saveProfile,
    savePreference,
    soundEnabled: user?.soundEnabled !== false,
    soundChoice: (user?.soundChoice as string | undefined) ?? "chime",
  };
}
