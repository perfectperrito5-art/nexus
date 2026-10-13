import {
  stampAltText,
  stampDateParts,
  stampRotation,
  type Stamp as StampData,
} from "@/lib/stamps";

/**
 * One earned stamp on the card's back: a crooked rubber-stamp impression
 * showing the month + day it was approved. The tilt is seeded from the
 * stamp's id, so it never changes between renders; `dropOrder` (0-based)
 * staggers the first-time "stamp down" replay of new approvals.
 */
export function StampSlot({
  stamp,
  dropOrder,
  active,
  onToggle,
}: {
  stamp: StampData;
  /** Position in the first-time drop replay, or undefined when not replaying. */
  dropOrder?: number;
  /** This stamp's detail line is the one currently showing. */
  active: boolean;
  onToggle: () => void;
}) {
  const date = stampDateParts(stamp.approvedAt);
  const rotation = stampRotation(stamp.id);

  return (
    <button
      type="button"
      className="lc-slot"
      style={{ transform: `rotate(${rotation}deg)` }}
      data-drop={dropOrder !== undefined}
      aria-pressed={active}
      aria-label={stampAltText(stamp)}
      onClick={onToggle}
    >
      <span
        className="lc-stamp"
        style={
          dropOrder !== undefined
            ? { animationDelay: `${dropOrder * 120}ms` }
            : undefined
        }
      >
        <span className="text-[8px] font-bold uppercase leading-none tracking-[0.2em] opacity-80">
          {date.month}
        </span>
        <span className="font-serif text-base leading-none font-bold">
          {date.day}
        </span>
      </span>
    </button>
  );
}
