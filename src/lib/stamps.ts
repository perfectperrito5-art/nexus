import type { ProfileAvatarId } from "./profileAvatars";

/**
 * The library card's stamp logic — pure functions only, no React, no Convex.
 *
 * Stamps are DERIVED from the member's own history (approved uploads and
 * published question banks), never stored, so every rule about how a card
 * fills up lives here: how many cards there are, how many slots the current
 * card shows, how a stamp tilts, and what the caption under it says.
 */

/** Slots per card — one card holds twelve stamps. */
export const STAMPS_PER_CARD = 12;

/** Highest year of study the selector offers (configured here, not in the UI). */
export const MAX_YEAR = 4;

export type StampKind = "upload" | "questionBank";

export type Category =
  | "past_paper"
  | "reference_book"
  | "lecture_note"
  | "other";

export interface Stamp {
  id: string;
  kind: StampKind;
  title: string;
  category?: Category;
  /** ISO string — the approval date, in the member's own time zone. */
  approvedAt: string;
}

export interface BadgeState {
  type: "student" | "cr" | "lecturer" | "admin" | "custom";
  /** Display text: the built-in label, or the member's typed word. */
  label: string;
}

export interface ProfileCounts {
  uploads: number;
  approved: number;
  saved: number;
  questionBanks: number;
  pending: number;
}

export interface ProfileData {
  fullName: string;
  registrationNumber: string;
  programmeId: string | null;
  yearOfStudy: number | null;
  badge: BadgeState;
  avatarId: ProfileAvatarId | null;
  restrictedBadges: string[];
  counts: ProfileCounts;
  stamps: Stamp[];
  stampsSeen: number;
  contributor: boolean;
}

/** The subset of an upload row the card cares about. */
export interface UploadSource {
  _id: string;
  title: string;
  category: string;
  status: string;
  reviewedAt?: number;
  createdAt: number;
}

/** The subset of a question-bank row the card cares about. */
export interface BankSource {
  _id: string;
  title: string;
  course?: string;
  visibility: string;
  createdAt: number;
}

/** Backend document categories → the card's own vocabulary. */
const CATEGORY_MAP: Record<string, Category> = {
  "past-paper": "past_paper",
  "reference-book": "reference_book",
  "lecture-notes": "lecture_note",
  other: "other",
};

export function toCategory(value: string | undefined | null): Category {
  return (value && CATEGORY_MAP[value]) || "other";
}

export const CATEGORY_LABELS: Record<Category, string> = {
  past_paper: "Past paper",
  reference_book: "Reference book",
  lecture_note: "Lecture notes",
  other: "Other",
};

/**
 * One item = one stamp, ordered by approval date ascending.
 * Uploads count only once approved; question banks only once published.
 * A later deletion or rejection simply drops its stamp — this is recomputed
 * on every read, so nothing can go stale.
 */
export function buildStamps(
  uploads: readonly UploadSource[],
  banks: readonly BankSource[],
): Stamp[] {
  const rows: { at: number; stamp: Stamp }[] = [];

  for (const doc of uploads) {
    if (doc.status !== "approved") continue;
    const at = doc.reviewedAt ?? doc.createdAt;
    rows.push({
      at,
      stamp: {
        id: `u:${doc._id}`,
        kind: "upload",
        title: doc.title,
        category: toCategory(doc.category),
        approvedAt: new Date(at).toISOString(),
      },
    });
  }

  for (const bank of banks) {
    if (bank.visibility !== "published") continue;
    rows.push({
      at: bank.createdAt,
      stamp: {
        id: `b:${bank._id}`,
        kind: "questionBank",
        title: bank.title,
        approvedAt: new Date(bank.createdAt).toISOString(),
      },
    });
  }

  rows.sort((a, b) => a.at - b.at);
  return rows.map((r) => r.stamp);
}

export interface CardProgress {
  /** 1-based card number (12 stamps fill card 1, the 13th starts card 2). */
  cardNumber: number;
  /** How many of this card's 12 slots are filled. */
  filledOnCard: number;
  /** This card is full — the 12th stamp. */
  complete: boolean;
  /** Index of the first stamp belonging to this card. */
  start: number;
}

export function cardProgress(total: number): CardProgress {
  const safeTotal = Math.max(0, Math.floor(total));
  const cardNumber = safeTotal === 0 ? 1 : Math.ceil(safeTotal / STAMPS_PER_CARD);
  const start = (cardNumber - 1) * STAMPS_PER_CARD;
  const filledOnCard = Math.min(safeTotal - start, STAMPS_PER_CARD);
  return {
    cardNumber,
    filledOnCard,
    complete: filledOnCard === STAMPS_PER_CARD && safeTotal > 0,
    start,
  };
}

/** The stamps that belong on the card currently in view. */
export function stampsOnCard(stamps: readonly Stamp[]): Stamp[] {
  const { start, filledOnCard } = cardProgress(stamps.length);
  return stamps.slice(start, start + filledOnCard);
}

/**
 * Deterministic tilt, seeded from the stamp's own id: between -9° and +9°.
 * Same stamp → same angle on every render, so the sheet never jitters.
 */
export function stampRotation(id: string): number {
  let hash = 2166136261;
  for (let i = 0; i < id.length; i++) {
    hash ^= id.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  const unit = Math.abs(hash % 1000) / 999; // 0..1
  return Math.round((-9 + unit * 18) * 10) / 10;
}

export interface StampDateParts {
  /** 3-letter month, uppercase — "OCT". */
  month: string;
  /** Day of month — "11". */
  day: string;
}

/** Month + day of an approval, resolved in the viewer's local time zone. */
export function stampDateParts(iso: string): StampDateParts {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return { month: "JAN", day: "1" };
  const month = date.toLocaleDateString(undefined, { month: "short" });
  return {
    month: (month.slice(0, 3) || "Jan").toUpperCase(),
    day: String(date.getDate()),
  };
}

/** Text alternative for a stamp: "Upload stamp, 11 October". */
export function stampAltText(stamp: Stamp): string {
  const date = new Date(stamp.approvedAt);
  const when = Number.isNaN(date.getTime())
    ? ""
    : `, ${date.toLocaleDateString(undefined, { month: "long", day: "numeric" })}`;
  const what = stamp.kind === "upload" ? "Upload stamp" : "Question bank stamp";
  return `${what}${when}`;
}

/** Caption swap when a stamp is tapped: "{title} · {category} · {d MMM}". */
export function stampDetailText(stamp: Stamp): string {
  const date = new Date(stamp.approvedAt);
  const when = Number.isNaN(date.getTime())
    ? ""
    : ` · ${date.toLocaleDateString(undefined, { day: "numeric", month: "short" })}`;
  const cat = stamp.category
    ? ` · ${CATEGORY_LABELS[stamp.category]}`
    : stamp.kind === "questionBank"
      ? " · Question bank"
      : "";
  return `${stamp.title}${cat}${when}`;
}

export interface CaptionInput {
  total: number;
  filledOnCard: number;
  complete: boolean;
  pending: number;
}

/** The line under the stamp grid — how far the member is from card 12/12. */
export function cardCaption({
  total,
  filledOnCard,
  complete,
  pending,
}: CaptionInput): string {
  const suffix = pending > 0 ? ` ${pending} waiting for approval.` : "";
  if (total === 0) {
    return "Every approved upload earns a stamp. 12 stamps earn the Contributor badge.";
  }
  if (complete) {
    return `Card ${Math.ceil(total / STAMPS_PER_CARD)} complete. Your next stamp starts card ${
      Math.ceil(total / STAMPS_PER_CARD) + 1
    }.`;
  }
  const left = STAMPS_PER_CARD - filledOnCard;
  return `${filledOnCard} of ${STAMPS_PER_CARD} stamps. ${left} more to earn the Contributor badge.${suffix}`;
}

function plural(n: number, one: string, many: string) {
  return `${n} ${n === 1 ? one : many}`;
}

/**
 * "{uploads} uploads · {approved} approved · …" — zero segments are dropped
 * when anything else is non-zero, so the line never reads "0 uploads · ".
 * Returns null when the member has nothing yet.
 */
export function tallyText(counts: ProfileCounts): string | null {
  const segments = [
    { n: counts.uploads, text: plural(counts.uploads, "upload", "uploads") },
    { n: counts.approved, text: plural(counts.approved, "approved", "approved") },
    { n: counts.saved, text: plural(counts.saved, "saved", "saved") },
    {
      n: counts.questionBanks,
      text: plural(counts.questionBanks, "question bank", "question banks"),
    },
  ].filter((s) => s.n > 0);

  if (segments.length === 0) return null;
  return segments.map((s) => s.text).join(" · ");
}

export const EMPTY_TALLY =
  "Nothing yet. Upload a past paper to get your first stamp.";
