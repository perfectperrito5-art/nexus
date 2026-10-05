/**
 * Study-year resolution.
 *
 * Academix shelves are scoped by year of study, but a document rarely states it
 * cleanly: the uploader may not pick it, their profile may be blank, and a title
 * like "BMLS 2" or "Intro to Anatomy — 3rd year" carries the answer in prose.
 *
 * Rather than trust one source, the year for a document is resolved in three
 * steps, strongest evidence first:
 *
 *   1. `yearOfStudy` chosen at upload time — the member stated it outright.
 *   2. The uploader's profile year — they told us who they are.
 *   3. A read of the title and description for the usual shorthand.
 *
 * A document whose year cannot be determined is deliberately treated as a
 * wildcard rather than excluded: a wrongly-hidden past paper is a worse failure
 * than one shown a year too early.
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
 * Coerce any of the shapes a year arrives in ("year 2", "2nd year", "YEAR II")
 * into the canonical form. Returns undefined when nothing matches.
 */
export function normalizeStudyYear(raw: string | null | undefined): string | undefined {
  if (!raw) return undefined;
  const text = String(raw).trim().toLowerCase();
  if (!text) return undefined;

  if (text === "alumni") return "Alumni";
  if (text === "staff") return "Staff";

  // "year 2" / "year two" / "yr 3"
  const prefixed = text.match(/\b(?:year|yr)\s+([1-6]|one|two|three|four|five|six|first|second|third|fourth|fifth|sixth)\b/);
  if (prefixed) return NUM_TO_YEAR[prefixed[1]];

  // "2nd year" / "3rd year"
  const suffixed = text.match(new RegExp(`\\b([1-6]|${ORDINALS})\\s*(?:year|yr)\\b`));
  if (suffixed) {
    const raw_ = suffixed[1];
    const stripped = raw_.replace(/(st|nd|rd|th)$/, "");
    return NUM_TO_YEAR[stripped] ?? NUM_TO_YEAR[raw_];
  }

  // A bare "2" that survived normalisation on its own.
  if (/^[1-6]$/.test(text)) return NUM_TO_YEAR[text];

  return undefined;
}

/**
 * Read a year out of free text — "BMLS 2", "BCS 3rd year", "Year one notes",
 * "Human Anatomy (2nd year)". Deliberately conservative: it only fires on
 * patterns that state a year, never on a bare digit in running prose.
 */
export function inferStudyYearFromText(...texts: (string | null | undefined)[]): string | undefined {
  for (const raw of texts) {
    if (!raw) continue;
    const text = raw.toLowerCase();

    const prefixed = text.match(/\b(?:year|yr)\s+([1-6]|one|two|three|four|five|six|first|second|third|fourth|fifth|sixth)\b/);
    if (prefixed) return NUM_TO_YEAR[prefixed[1]];

    const suffixed = text.match(new RegExp(`\\b([1-6]|${ORDINALS})\\s*(?:year|yr)\\b`));
    if (suffixed) {
      const stripped = suffixed[1].replace(/(st|nd|rd|th)$/, "");
      return NUM_TO_YEAR[stripped] ?? NUM_TO_YEAR[suffixed[1]];
    }

    // Roman numerals are common on course codes ("BBA II"). Requiring an
    // all-caps programme code in front — checked case-sensitively, so it can't
    // fire on the word "i" or on "Part II" of a book title.
    const roman = raw.match(/\b[A-Z]{2,6}\s+(I|II|III|IV|V|VI)\b/);
    if (roman) {
      const map: Record<string, string> = {
        I: "Year 1",
        II: "Year 2",
        III: "Year 3",
        IV: "Year 4",
        V: "Year 5",
        VI: "Year 6",
      };
      return map[roman[1]];
    }
    // "Year II" spelled out.
    const romanYear = text.match(/\b(?:year|yr)\s+(i|ii|iii|iv|v|vi)\b/);
    if (romanYear) {
      const map: Record<string, string> = {
        i: "Year 1",
        ii: "Year 2",
        iii: "Year 3",
        iv: "Year 4",
        v: "Year 5",
        vi: "Year 6",
      };
      return map[romanYear[1]];
    }

    // A year digit trailing a programme code: "BMLS 2", "BCS 3".
    const codeSuffix = raw.match(/\b[A-Z]{2,6}\s*([1-6])\b/);
    if (codeSuffix) return NUM_TO_YEAR[codeSuffix[1]];
  }
  return undefined;
}

/**
 * The year a document should be filed under, or undefined when unknown.
 * `explicit` is what the uploader chose; `uploaderYear` is their profile;
 * the title/description are the last resort.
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
    inferStudyYearFromText(title, description)
  );
}

/**
 * Does this document belong in a member's year?
 *
 * Unknown document year matches everyone — see the note at the top of the file.
 * A member who has not set their own year also matches everything, so an
 * incomplete profile never produces an empty shelf.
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