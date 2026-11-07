import type { ReactNode } from "react";

/** An annotation as returned by the Convex API (with owner info). */
export interface StudyAnnotation {
  _id: string;
  kind: "highlight" | "comment";
  color?: string;
  page: number;
  quote?: string;
  anchorStart?: number;
  anchorEnd?: number;
  isShared?: boolean;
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
function findQuoteRangesInLowerText(
  lowerText: string,
  quote: string,
  limit = 12,
): { start: number; end: number }[] {
  const q = quote.trim();
  const needle = q.toLowerCase();
  if (!needle) return [];
  const ranges: { start: number; end: number }[] = [];
  let idx = lowerText.indexOf(needle);
  while (idx !== -1 && ranges.length < limit) {
    ranges.push({ start: idx, end: idx + q.length });
    idx = lowerText.indexOf(needle, idx + 1);
  }
  return ranges;
}

export function findQuoteRanges(
  fullText: string,
  quote: string,
  limit = 12,
): { start: number; end: number }[] {
  return findQuoteRangesInLowerText(fullText.toLowerCase(), quote, limit);
}

/** Highlight exact saved offsets when available; legacy annotations use one quote match.
 * Lowercase the document only once rather than once for every annotation. */
export function highlightRangesForText(
  text: string,
  highlights: { id: string; color: string; quote: string; anchorStart?: number; anchorEnd?: number }[],
): HighlightRange[] {
  const out: HighlightRange[] = [];
  const lowerText = text.toLowerCase();
  for (const h of highlights) {
    if (Number.isInteger(h.anchorStart) && Number.isInteger(h.anchorEnd) && h.anchorStart! >= 0 && h.anchorEnd! > h.anchorStart! && h.anchorEnd! <= text.length) {
      out.push({ start: h.anchorStart!, end: h.anchorEnd!, color: h.color, id: h.id });
      continue;
    }
    const legacy = findQuoteRangesInLowerText(lowerText, h.quote, 1)[0];
    if (legacy) out.push({ ...legacy, color: h.color, id: h.id });
  }
  return out.sort((a, b) => a.start - b.start || b.end - a.end);
}

/** Map a DOM selection endpoint to a character offset in the reader text. */
export function getTextOffset(root: HTMLElement, node: Node, offset: number): number | null {
  if (!root.contains(node)) return null;
  try { const range = document.createRange(); range.selectNodeContents(root); range.setEnd(node, offset); return range.toString().length; }
  catch { return null; }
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