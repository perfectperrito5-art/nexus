import { api } from "@/convex/_generated/api";
import { useQuery } from "convex/react";
import { useMemo } from "react";

export interface CourseCodeEntry {
  name: string;
  code?: string;
}

/**
 * Course codes for the whole campus (admin catalogue). Cards and readers show
 * short codes (e.g. "BCS") instead of full programme names — a lot of words
 * are disturbing at a glance, so Nexus keeps them tight.
 */
export function useCourseCodes(): {
  /** Map of lowercase course name → short code (when the admin set one). */
  codes: Record<string, string>;
  /** Best short label for a course name: admin code, derived code, or trimmed name. */
  label: (name: string) => string;
  /** Short label per course in an ordered list (deduped). */
  labels: (names: string[]) => string[];
} {
  const courses = useQuery(api.courses.listCourses);

  const codes = useMemo(() => {
    const map: Record<string, string> = {};
    for (const c of courses ?? []) {
      if (c.code) map[c.name.trim().toLowerCase()] = c.code;
    }
    return map;
  }, [courses]);

  const label = useMemo(() => {
    return (name: string) => {
      const trimmed = name.trim();
      if (!trimmed) return "";
      const code = codes[trimmed.toLowerCase()];
      if (code) return code;
      return deriveCode(trimmed);
    };
  }, [codes]);

  const labels = useMemo(() => {
    return (names: string[]) => {
      const seen = new Set<string>();
      const out: string[] = [];
      for (const n of names) {
        const l = label(n);
        const key = l.toLowerCase();
        if (!l || seen.has(key)) continue;
        seen.add(key);
        out.push(l);
      }
      return out;
    };
  }, [label]);

  return { codes, label, labels };
}

/** Fallback when the admin hasn't given a course a code: derive one from the
 *  name ("BSc Computer Science" → "BCS", "Diploma in IT" → "DIT"). */
export function deriveCode(name: string): string {
  const words = name.trim().split(/\s+/);
  const upper = words.filter((w) => /^[A-Z]/.test(w) && w.length > 1);
  if (upper.length >= 2) {
    return upper
      .map((w) => w[0])
      .join("")
      .toUpperCase()
      .slice(0, 6);
  }
  // Single meaningful word or short name — take its first letters.
  const letters = words
    .map((w) => w[0])
    .join("")
    .toUpperCase();
  return (letters || name.trim().slice(0, 4).toUpperCase()).slice(0, 6);
}