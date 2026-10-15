/**
 * Study-year resolution.
 *
 * Academics shelves are scoped by year of study, so a document needs a year.
 * Resolution runs strongest-evidence-first; this order is the contract:
 *
 *   1. `yearOfStudy` chosen at upload time — the member said so outright.
 *   2. The uploader's profile year — they declared their own year.
 *   3. `guessYearFromText(title, description, uploaderYear)` — a LAST RESORT,
 *      engaged only when both stated sources produced nothing.
 *
 * The guess reads only what a person actually typed: explicit year phrasing
 * ("3rd year", "year 2") or a year token anchored to a known programme
 * ("BMLS 2", "BBA II", "BSc Computer Science 2"). It stays narrow on purpose.
 * Module codes are not programme codes ("CSC 3" matches nothing), semester
 * and term tokens are refused ("1st semester" is not Year 1), and a digit
 * run ("BBA 2024") never yields a year. A wrongly filed past paper is worse
 * than an unfiled one, so when in doubt the guess returns nothing.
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

const ROMAN_TO_YEAR: Record<string, string> = {
  i: "Year 1",
  ii: "Year 2",
  iii: "Year 3",
  iv: "Year 4",
  v: "Year 5",
  vi: "Year 6",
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
  if (roman) return ROMAN_TO_YEAR[roman[1]];

  // A bare "2" that survived normalisation on its own.
  if (/^[1-6]$/.test(text)) return NUM_TO_YEAR[text];

  return undefined;
}

/**
 * A year token anchored to a programme, the way members actually type it:
 * "BMLS 2", "BBA II", "BSc Computer Science 2", "Diploma in IT 3".
 *
 * The code must come from this known list — that is precisely why "CSC 3"
 * (a module code) matches nothing. The optional words after the code are the
 * programme name (up to three, so "BSc Computer Science" is consumed before
 * the year); the token must follow immediately, and a year/semester/edition
 * word after it disqualifies the match: "BSc 1st semester" and "BBA 1 year"
 * are durations, not years of study.
 */
const PROGRAMME_YEAR = new RegExp(
  String.raw`\b(?:bsc|bba|bmls|llb|mbchb|bachelor|diploma)(?:\s+[a-z][a-z-]+){0,3}[\s(]*` +
    String.raw`(?<year>[1-6](?:st|nd|rd|th)?|vi|iv|iii|ii|i|v)\b` +
    String.raw`(?!\s*[-\u2013\u2014]?\s*(?:years?|yrs?|semesters?|sems?|terms?|parts?|sessions?|editions?)\b)`,
  "i",
);

/**
 * Guess a document's year of study from what its uploader typed.
 *
 * LAST RESORT: `resolveDocumentYear` consults this only after the upload-time
 * choice and the uploader's profile year have both failed. Each field is read
 * in order of strength — the title first, then the description — and within a
 * field, stated phrasing ("3rd year") beats an anchored token ("BMLS 2").
 * `uploaderYear`, when given, is the final fallback for callers that have not
 * applied the profile year themselves.
 *
 * Returns undefined whenever the text says nothing about a year: an honest
 * "unknown" keeps the document a wildcard instead of filing it wrongly.
 */
export function guessYearFromText(
  title: string | null | undefined,
  description: string | null | undefined,
  uploaderYear?: string | null,
): string | undefined {
  for (const field of [title, description]) {
    if (!field) continue;

    // Stated phrasing: "3rd year", "year 2", "YEAR II".
    const stated = normalizeStudyYear(field);
    if (stated) return stated;

    // Anchored token: "BMLS 2", "BBA II", "BSc Computer Science 2".
    const token = field.match(PROGRAMME_YEAR)?.groups?.year;
    if (token) {
      const year =
        NUM_TO_YEAR[token.toLowerCase().replace(/(st|nd|rd|th)$/, "")] ??
        ROMAN_TO_YEAR[token.toLowerCase()];
      if (year) return year;
    }
  }
  return normalizeStudyYear(uploaderYear);
}

/**
 * The year a document is filed under, or undefined when nobody has said.
 *
 * Order: the upload-time choice, then the uploader's own year, and only when
 * both are silent the text guess (title first, then description). See the
 * file header for why each source is trusted the way it is.
 */
export function resolveDocumentYear(
  explicit: string | null | undefined,
  uploaderYear: string | null | undefined,
  title?: string | null,
  description?: string | null,
): string | undefined {
  return (
    normalizeStudyYear(explicit) ??
    normalizeStudyYear(uploaderYear) ??
    guessYearFromText(title, description, uploaderYear)
  );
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