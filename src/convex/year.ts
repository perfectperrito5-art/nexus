/**
 * Study-year resolution.
 *
 * Academix shelves are scoped by year of study, so a document needs a year.
 * Only two sources are trusted, both of them things a person actually stated:
 *
 *   1. `yearOfStudy` chosen at upload time — the member said so outright.
 *   2. The uploader's profile year — they declared their own year.
 *
 * A third source — guessing a year out of the title or description ("BMLS 2",
 * "3rd year", "BBA II") — was built and then removed. It generalises only when
 * the programme code happens to be typed in capitals, it misfires on module
 * codes ("CSC 3"), and a wrongly filed past paper is worse than an unfiled one.
 * Guessing is not worth a member hunting for their own exam.
 *
 * A document whose year cannot be determined is deliberately a wildcard rather
 * than excluded: an extra paper shown is a far cheaper mistake than a paper
 * that vanished from someone's year.
 */

/** Canonical years, mirroring YEARS_OF_STUDY in src/lib/constants.ts. */
export const STUDY_YEARS = [
  "Year 1",
  "Year 2",
  "Year 3",
  "Year 4",
  "Year 5",
  "Alumni",
  "Staff",
] as const;

const NUM_TO_YEAR: Record<string, string> = {
  "1": "Year 1",
  one: "Year 1",
  first: "Year 1",
  "2": "Year 2",
  two: "Year 2",
  second: "Year 2",
  "3": "Year 3",
  three: "Year 3",
  third: "Year 3",
  "4": "Year 4",
  four: "Year 4",
  fourth: "Year 4",
  "5": "Year 5",
  five: "Year 5",
  fifth: "Year 5",
  "6": "Year 6",
  six: "Year 6",
  sixth: "Year 6",
};

const ORDINALS = "1st|2nd|3rd|4th|5th|6th";

/**
 * Coerce any of the shapes a year arrives in — "Year 2", "year two", "2nd year",
 * "YEAR II" — into the canonical form. Returns undefined when nothing matches,
 * which is the normal case for a member who never filled the field in.
 */
export function normalizeStudyYear(raw: string | null | undefined): string | undefined {
  if (!raw) return undefined;
  const text = String(raw).trim().toLowerCase();
  if (!text) return undefined;

  if (text === "alumni") return "Alumni";
  if (text === "staff") return "Staff";

  // "year 2" / "year two" / "yr 3"
  const prefixed = text.match(
    /\b(?:year|yr)\s+([1-6]|one|two|three|four|five|six|first|second|third|fourth|fifth|sixth)\b/,
  );
  if (prefixed) return NUM_TO_YEAR[prefixed[1]];

  // "2nd year" / "3rd year"
  const suffixed = text.match(new RegExp(`\\b([1-6]|${ORDINALS})\\s*(?:year|yr)\\b`));
  if (suffixed) {
    const stripped = suffixed[1].replace(/(st|nd|rd|th)$/, "");
    return NUM_TO_YEAR[stripped] ?? NUM_TO_YEAR[suffixed[1]];
  }

  // "Year II"
  const roman = text.match(/\b(?:year|yr)\s+(i|ii|iii|iv|v|vi)\b/);
  if (roman) {
    const map: Record<string, string> = {
      i: "Year 1",
      ii: "Year 2",
      iii: "Year 3",
      iv: "Year 4",
      v: "Year 5",
      vi: "Year 6",
    };
    return map[roman[1]];
  }

  // A bare "2" that survived normalisation on its own.
  if (/^[1-6]$/.test(text)) return NUM_TO_YEAR[text];

  return undefined;
}

/**
 * The year a document is filed under, or undefined when nobody has said.
 * The uploader's own year stands in when they did not pick one at upload.
 */
export function resolveDocumentYear(
  explicit: string | null | undefined,
  uploaderYear: string | null | undefined,
): string | undefined {
  return normalizeStudyYear(explicit) ?? normalizeStudyYear(uploaderYear);
}

/**
 * Does this document belong in a member's year?
 *
 * Unknown document year matches everyone, and so does a member who has not set
 * their own year — an incomplete profile must never produce an empty shelf.
 */
export function matchesMemberYear(
  documentYear: string | null | undefined,
  memberYear: string | null | undefined,
): boolean {
  const mine = normalizeStudyYear(memberYear);
  if (!mine) return true;
  const theirs = normalizeStudyYear(documentYear);
  if (!theirs) return true;
  return mine === theirs;
}