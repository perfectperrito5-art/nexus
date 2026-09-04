import type { ReactNode } from "react";

/** An annotation as returned by the Convex API (with owner info). */
export interface StudyAnnotation {
  _id: string;
  kind: "highlight" | "comment";
  color?: string;
  page: number;
  quote?: string;
  note?: string;
  createdAt: number;
  updatedAt: number;
  ownerName?: string;
  mine?: boolean;
}

export const HIGHLIGHT_COLORS = [
  { value: "#fde047", label: "Yellow" },
  { value: "#6ee7b7", label: "Mint" },
  { value: "#93c5fd", label: "Sky" },
  { value: "#f9a8d4", label: "Pink" },
];

export interface HighlightRange {
  start: number;
  end: number;
  color: string;
  id: string;
}

/** Turn a hex color into a soft translucent background. */
export function softBg(hex: string, alpha = 0.55) {
  const h = hex.replace("#", "");
  if (!/^[0-9a-fA-F]{6}$/.test(h)) return `rgba(253, 224, 71, ${alpha})`;
  const r = parseInt(h.slice(0, 2), 16);
  const g = parseInt(h.slice(2, 4), 16);
  const b = parseInt(h.slice(4, 6), 16);
  return `rgba(${r}, ${g}, ${b}, ${alpha})`;
}

/**
 * Find where a quoted selection occurs in the full document text. No
 * whitespace normalization — the selection text and the layer text are the
 * same bytes, so a plain case-insensitive scan is exact for inline quotes.
 */
export function findQuoteRanges(
  fullText: string,
  quote: string,
  limit = 12,
): { start: number; end: number }[] {
  const q = quote.trim();
  if (!q) return [];
  const lower = fullText.toLowerCase();
  const needle = q.toLowerCase();
  const ranges: { start: number; end: number }[] = [];
  let idx = lower.indexOf(needle);
  while (idx !== -1 && ranges.length < limit) {
    ranges.push({ start: idx, end: idx + q.length });
    idx = lower.indexOf(needle, idx + 1);
  }
  return ranges;
}

/** All highlight ranges for a piece of plain text, merged across annotations. */
export function highlightRangesForText(
  text: string,
  highlights: { id: string; color: string; quote: string }[],
): HighlightRange[] {
  const out: HighlightRange[] = [];
  for (const h of highlights) {
    for (const r of findQuoteRanges(text, h.quote)) {
      out.push({ ...r, color: h.color, id: h.id });
    }
  }
  return out.sort((a, b) => a.start - b.start || b.end - a.end);
}

/** Render plain text with <mark> highlights for the given ranges. */
export function renderHighlightedText(
  text: string,
  ranges: HighlightRange[],
): ReactNode[] {
  const parts: ReactNode[] = [];
  let cursor = 0;
  for (const r of ranges) {
    if (r.end <= cursor || r.start >= text.length) continue;
    if (r.start > cursor) parts.push(text.slice(cursor, r.start));
    parts.push(
      <mark
        key={r.id + r.start}
        className="nexus-mark"
        style={{ background: softBg(r.color) }}
      >
        {text.slice(Math.max(cursor, r.start), r.end)}
      </mark>,
    );
    cursor = Math.max(cursor, r.end);
  }
  if (cursor < text.length) parts.push(text.slice(cursor));
  return parts;
}