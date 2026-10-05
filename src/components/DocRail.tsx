import { useCallback, useEffect, useRef, useState } from "react";
import { NexusIcon } from "@/components/icons/NexusIcon";

/**
 * A shelf, not a carousel.
 *
 * Nexus shows more documents than fit on a row, so Home lists them
 * horizontally instead of stacking four near-identical grids. Nothing is
 * hidden behind a "next" button and nothing auto-advances: the rail simply
 * scrolls, the next card peeks in from the edge, and pointer devices get
 * arrows that exist only while there is somewhere left to go.
 *
 * Touch users swipe and never see the arrows (they are `hidden sm:flex`),
 * because a scrollbar-shaped affordance under a finger is noise.
 */
export function DocRail({
  label,
  children,
}: {
  label: string;
  children: React.ReactNode;
}) {
  const ref = useRef<HTMLDivElement | null>(null);
  const [atStart, setAtStart] = useState(true);
  const [atEnd, setAtEnd] = useState(true);

  // A rail that fits entirely is a grid wearing a costume: it must not fade
  // its content or show an arrow that does nothing.
  const measure = useCallback(() => {
    const el = ref.current;
    if (!el) return;
    const max = el.scrollWidth - el.clientWidth;
    const x = el.scrollLeft;
    setAtStart(x <= 1);
    setAtEnd(x >= max - 1);
  }, []);

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    measure();
    el.addEventListener("scroll", measure, { passive: true });
    // Card content (titles of differing length) changes scrollWidth without
    // changing the container's own box, so the children are observed too.
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    for (const child of Array.from(el.children)) ro.observe(child);
    return () => {
      el.removeEventListener("scroll", measure);
      ro.disconnect();
    };
  }, [measure]);

  // Re-measure after every commit: a rail can gain or lose items when its
  // query resolves or when the viewport crosses the arrow breakpoint.
  useEffect(measure);

  const nudge = (dir: 1 | -1) => {
    const el = ref.current;
    if (!el) return;
    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    el.scrollBy({
      left: dir * el.clientWidth * 0.82,
      behavior: reduce ? "auto" : "smooth",
    });
  };

  const edge = atStart ? (atEnd ? "none" : "end") : atEnd ? "start" : "both";
  const scrollable = !atStart || !atEnd;

  return (
    <div className="relative">
      <div
        ref={ref}
        data-edge={edge}
        role="group"
        aria-label={label}
        tabIndex={0}
        className="doc-rail focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/50"
      >
        {children}
      </div>

      {scrollable && (
        <>
          <RailArrow
            dir={-1}
            disabled={atStart}
            onClick={() => nudge(-1)}
            className="left-1"
          />
          <RailArrow
            dir={1}
            disabled={atEnd}
            onClick={() => nudge(1)}
            className="right-1"
          />
        </>
      )}
    </div>
  );
}

function RailArrow({
  dir,
  disabled,
  onClick,
  className,
}: {
  dir: 1 | -1;
  disabled: boolean;
  onClick: () => void;
  className: string;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      aria-label={dir === -1 ? "Scroll back" : "Scroll forward"}
      className={`paper-card absolute top-1/2 hidden size-9 -translate-y-1/2 items-center justify-center text-foreground/70 shadow-lg transition-[opacity,transform] hover:text-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/50 disabled:pointer-events-none disabled:opacity-0 sm:flex ${className}`}
    >
      {/* Rotate the same glyph rather than importing a mirrored pair — the
          arrow stays optically identical at both ends. */}
      <span style={{ display: "block", rotate: dir === -1 ? "180deg" : undefined }}>
        <NexusIcon name="arrow-right" size={18} />
      </span>
    </button>
  );
}
