import { usePersistentQuery } from "@/hooks/use-persistent-query";
import { api } from "@/convex/_generated/api";
import { useAuth } from "@/hooks/use-auth";
import { useMemo } from "react";

/**
 * Rotating search placeholders tailored to the signed-in member:
 *
 *  1. Generic — what Nexus holds (past papers, notes, books)
 *  2. The two most recent uploads in the member's own course
 *  3. The two most-viewed materials among the member's coursemates
 *     (highest `views` counter among course-tagged docs)
 *
 * Falls back to the generic set when the member has no course yet or the
 * data hasn't landed — the input never shows an empty placeholder.
 */
export function useSearchPlaceholders(): string[] {
  const { user } = useAuth();
  const course = user?.course;

  const recent = usePersistentQuery(
    api.documents.listDocuments,
    { limit: 30, sort: "recent" },
    "placeholders-recent",
  );

  return useMemo(() => {
    const generic = [
      "Search past papers, lecturer notes, reference books…",
      "Try a course code — “BCS 2201”, “DBMS past paper”…",
      "What are you studying today?",
    ];

    const mine = course ? course.toLowerCase() : null;
    const inMyCourse = (d: { course: string; courseIds?: string[] }) => {
      if (!mine) return true; // no course set → everything counts as related
      return (
        d.course?.toLowerCase() === mine ||
        (d.courseIds ?? []).some((x) => x.toLowerCase() === mine)
      );
    };

    const related = (recent ?? []).filter(inMyCourse);

    // 2 most recent course-related uploads.
    const fresh = related.slice(0, 2).map((d) => d.title);

    // 2 most-viewed course-related materials (peers' reading signals).
    const mostViewed = [...related]
      .sort((a, b) => (b.views ?? 0) - (a.views ?? 0))
      .filter((d) => (d.views ?? 0) > 0)
      .filter((d) => !fresh.includes(d.title))
      .slice(0, 2)
      .map((d) => d.title);

    const extras: string[] = [];
    for (const t of fresh) {
      if (t) extras.push(`${trim(t)} — just uploaded`);
    }
    for (const t of mostViewed) {
      if (t) extras.push(`${trim(t)} — your coursemates are reading this`);
    }

    return [...generic, ...extras];
  }, [recent, course]);
}

/** Titles rotate in an input — keep them short enough to read at a glance. */
function trim(t: string): string {
  return t.length > 38 ? `${t.slice(0, 36).trimEnd()}…` : t;
}
