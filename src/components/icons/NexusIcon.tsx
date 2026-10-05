import { cn } from "@/lib/utils";

/* ==========================================================================
   NEXUS ICON SET — drawn for Nexus, not imported.
   · 24×24 grid, 2px rounded ink throughout (stroke = currentColor, so the
     set inherits every theme's foreground automatically)
   · Brass accent parts use var(--accent) — the Forest & Champagne gold,
     remapped by all 5 themes
   · Three ink tiers per glyph: wash (duotone underlay), ink, accent
   · `active` lifts every tier one level (outline → wash → fill) so "you
     are here" states read at 20px
   · Micro-animation hooks: .nexus-ico-* classes on inner <g> groups, driven
     by a parent's hover/focus (see index.css). No ambient motion.
   ========================================================================== */

export type NexusIconName =
  | "home"
  | "search"
  | "upload"
  | "library"
  | "profile"
  | "past-paper"
  | "notes"
  | "book"
  | "question-bank"
  | "literature"
  | "shield"
  | "clock"
  | "star"
  | "bell"
  | "menu"
  | "file"
  | "save"
  | "refresh"
  | "theme";

type GlyphProps = { active?: boolean };

/* wash opacities: resting vs active.
   Kept generous — too faint and the ink vanishes against warm/dark themes. */
const W = { rest: 0.18, on: 0.32 } as const;
const W2 = { rest: 0.3, on: 0.48 } as const;
const BR = { rest: 0.85, on: 1 } as const;

function Home({ active }: GlyphProps) {
  return (
    <>
      <path
        d="M3.8 11 12 4.2 20.2 11"
        stroke="currentColor"
        strokeWidth={2}
        strokeLinecap="round"
        strokeLinejoin="round"
        fill="none"
      />
      <path
        d="M6.2 9.3V19a1.3 1.3 0 0 0 1.3 1.3h9A1.3 1.3 0 0 0 17.8 19V9.3"
        stroke="currentColor"
        strokeWidth={2}
        strokeLinecap="round"
        strokeLinejoin="round"
        fill={active ? "currentColor" : "none"}
        fillOpacity={active ? 0.14 : 0}
      />
      <path
        className="nexus-ico-door"
        d="M10.3 20.3v-3.9c0-1 .8-1.8 1.7-1.8s1.7.8 1.7 1.8v3.9"
        stroke="currentColor"
        strokeWidth={2}
        strokeLinecap="round"
      />
    </>
  );
}

function Search({ active }: GlyphProps) {
  return (
    <>
      <rect x="3.6" y="3.4" width="12.4" height="17.2" rx="2" fill="currentColor" opacity={active ? W2.on : 0.16} />
      <rect x="3.6" y="3.4" width="12.4" height="17.2" rx="2" stroke="currentColor" strokeWidth={2} fill="none" />
      <path d="M6.3 7.6h6.2M6.3 10.8h4.2" stroke="currentColor" strokeWidth={1.6} strokeLinecap="round" opacity={0.5} />
      <g className="nexus-ico-glass">
        <circle cx="14.8" cy="14.9" r="4.2" fill="var(--card)" stroke="currentColor" strokeWidth={2} />
        <path d="m17.9 18 2.5 2.5" stroke="currentColor" strokeWidth={2} strokeLinecap="round" />
      </g>
    </>
  );
}

function Upload({ active }: GlyphProps) {
  return (
    <>
      <rect x="4.4" y="3.6" width="15.2" height="13.6" rx="2" fill="currentColor" opacity={active ? W2.on : W.rest} />
      <rect x="4.4" y="3.6" width="15.2" height="13.6" rx="2" stroke="currentColor" strokeWidth={2} fill="none" />
      <path d="M7.4 8.4h5.4M7.4 11.6h3.6" stroke="currentColor" strokeWidth={1.6} strokeLinecap="round" opacity={0.5} />
      <circle cx="15.4" cy="16" r="4.6" fill="var(--card)" stroke="currentColor" strokeWidth={2} />
      <g className="nexus-ico-rise">
        <path d="M15.4 18.4v-4.6" stroke="var(--accent)" strokeWidth={1.9} strokeLinecap="round" fill="none" opacity={BR.rest} />
        <path d="m13.5 15.6 1.9-1.9 1.9 1.9" stroke="var(--accent)" strokeWidth={1.9} strokeLinecap="round" strokeLinejoin="round" fill="none" opacity={BR.rest} />
      </g>
    </>
  );
}

function Library({ active }: GlyphProps) {
  return (
    <>
      <rect x="3.8" y="3.8" width="16.4" height="16.4" rx="2.2" fill="currentColor" opacity={active ? W2.on : W.rest} />
      <rect x="3.8" y="3.8" width="16.4" height="16.4" rx="2.2" stroke="currentColor" strokeWidth={2} fill="none" />
      <path d="M3.8 12.6h16.4" stroke="currentColor" strokeWidth={1.8} strokeLinecap="round" />
      <path
        d="M7 12.6V7.3M12.8 12.6V8.2M15.7 12.6V7.1M18.4 12.6V8.7M7 19.4V14.9M12.8 19.4V15.1M15.7 19.4V14.2M18.4 19.4V15.4"
        stroke="currentColor"
        strokeWidth={2}
        strokeLinecap="round"
        fill="none"
      />
      <g className="nexus-ico-rise">
        <path d="M9.9 12.6V6.3" stroke="var(--accent)" strokeWidth={2} strokeLinecap="round" fill="none" opacity={BR.rest} />
        <path d="M9.9 19.4V13.8" stroke="var(--accent)" strokeWidth={2} strokeLinecap="round" fill="none" opacity={BR.rest} />
      </g>
    </>
  );
}

function Profile({ active }: GlyphProps) {
  return (
    <>
      <circle cx="12" cy="8.6" r="3.4" fill="currentColor" opacity={active ? W2.on : W.rest} />
      <circle cx="12" cy="8.6" r="3.4" stroke="currentColor" strokeWidth={2} fill="none" />
      <path d="M5.5 19.5c.8-3.4 3.4-5 6.5-5s5.7 1.6 6.5 5" stroke="currentColor" strokeWidth={2} strokeLinecap="round" fill="none" />
      <path d="m18.6 12.6 1 .3-.5 1" stroke="var(--accent)" strokeWidth={1.7} strokeLinecap="round" strokeLinejoin="round" fill="none" opacity={BR.rest} />
    </>
  );
}

function PastPaper({ active }: GlyphProps) {
  return (
    <>
      <rect x="3.8" y="11.2" width="12" height="8.4" rx="1.5" fill="currentColor" opacity={active ? W2.on : 0.1} stroke="currentColor" strokeWidth={1.8} />
      <rect x="6.1" y="7.8" width="12" height="8.4" rx="1.5" fill="currentColor" opacity={active ? W2.on : 0.14} stroke="currentColor" strokeWidth={1.8} />
      <rect x="8.4" y="4.4" width="12" height="8.4" rx="1.5" fill="currentColor" opacity={active ? W2.on : W2.rest} stroke="currentColor" strokeWidth={2} />
      <path d="M11.2 7.6h4.6M11.2 10.2h3.2" stroke="currentColor" strokeWidth={1.6} strokeLinecap="round" opacity={0.45} />
      <g className="nexus-ico-tick">
        <circle cx="17.8" cy="10.4" r="2" fill="var(--accent)" opacity={BR.rest} />
        <path d="m16.7 10.4 1 1 1.7-2.1" stroke="var(--card, #fff)" strokeWidth={1.4} strokeLinecap="round" strokeLinejoin="round" fill="none" />
      </g>
    </>
  );
}

function Notes({ active }: GlyphProps) {
  return (
    <>
      <rect x="3.8" y="3.5" width="12.2" height="17" rx="2" fill="currentColor" opacity={active ? W2.on : W.rest} />
      <rect x="3.8" y="3.5" width="12.2" height="17" rx="2" stroke="currentColor" strokeWidth={2} fill="none" />
      <path d="M3.8 8.2h12.2M3.8 12.6h12.2" stroke="currentColor" strokeWidth={1.5} opacity={0.4} />
      <path d="M6.9 3.5v17" stroke="currentColor" strokeWidth={1.5} opacity={0.4} />
      <g className="nexus-ico-pen">
        <path
          d="m14.2 14.6 4.2-4.2a1.35 1.35 0 0 1 1.9 1.9l-4.2 4.2-2.8.9z"
          fill="var(--accent)"
          stroke="var(--accent)"
          strokeWidth={1.7}
          strokeLinejoin="round"
          opacity={BR.rest}
        />
        <path d="m17.6 11.2 1.3 1.3" stroke="var(--card)" strokeWidth={1.4} strokeLinecap="round" opacity={0.9} />
      </g>
    </>
  );
}

function Book({ active }: GlyphProps) {
  return (
    <>
      <path
        d="M5.5 4.5h11A2 2 0 0 1 18.5 6.5v13h-11a2 2 0 0 1-2-2v-11a2 2 0 0 1 2-2z"
        fill="currentColor"
        opacity={active ? W2.on : W.rest}
      />
      <path
        d="M5.5 4.5h11A2 2 0 0 1 18.5 6.5v13h-11a2 2 0 0 1-2-2v-11a2 2 0 0 1 2-2z"
        stroke="currentColor"
        strokeWidth={2}
        strokeLinejoin="round"
        fill="none"
      />
      <path d="M5 17.5h13.5" stroke="currentColor" strokeWidth={2} strokeLinecap="round" />
      <g className="nexus-ico-ribbon">
        <path d="M9 4.5v5l1.7-1.2L12.4 9.5v-5" fill="var(--accent)" stroke="var(--accent)" strokeWidth={1.7} strokeLinejoin="round" opacity={BR.rest} />
      </g>
    </>
  );
}

function QuestionBank({ active }: GlyphProps) {
  return (
    <>
      <rect x="5" y="6.5" width="14" height="12.5" rx="2" fill="currentColor" opacity={active ? W2.on : W.rest} />
      <rect x="5" y="6.5" width="14" height="12.5" rx="2" stroke="currentColor" strokeWidth={2} fill="none" />
      <path
        d="M8 6.5V4.8A1.3 1.3 0 0 1 9.3 3.5h9.4A1.3 1.3 0 0 1 20 4.8v9.4a1.3 1.3 0 0 1-1.3 1.3H19"
        stroke="currentColor"
        strokeWidth={1.7}
        opacity={0.55}
        fill="none"
      />
      <g className="nexus-ico-q">
        <path d="M10.4 11.2c0-1.2.9-2 2-2s2 .8 2 1.9c0 1.4-2 1.6-2 2.9" stroke="var(--accent)" strokeWidth={1.9} strokeLinecap="round" fill="none" opacity={BR.rest} />
        <circle cx="12.4" cy="16.3" r="1.05" fill="var(--accent)" opacity={BR.rest} />
      </g>
    </>
  );
}

function Literature({ active }: GlyphProps) {
  return (
    <>
      <path d="M19.5 4.5c-6 0-10.5 3-12.5 9l-.7 2.3L4 19" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" fill="none" />
      <path
        d="M19.5 4.5c.5 4.5-1.5 8.5-6 10.5-2.5 1.1-4.5 1.2-6.2.8 1.7.4 3.7.3 6.2-.8 4.5-2 6.5-6 6-10.5z"
        fill="currentColor"
        opacity={active ? W2.on : 0.16}
      />
      <g className="nexus-ico-ink">
        <path d="m6.3 15.8 3.4-3.4" stroke="var(--accent)" strokeWidth={1.8} strokeLinecap="round" opacity={BR.rest} />
      </g>
    </>
  );
}

function Shield({ active }: GlyphProps) {
  return (
    <>
      <path
        d="M12 3.5 5 6v5c0 4.6 2.9 7.9 7 9.5 4.1-1.6 7-4.9 7-9.5V6z"
        fill="currentColor"
        opacity={active ? W2.on : W.rest}
      />
      <path
        d="M12 3.5 5 6v5c0 4.6 2.9 7.9 7 9.5 4.1-1.6 7-4.9 7-9.5V6z"
        stroke="currentColor"
        strokeWidth={2}
        strokeLinejoin="round"
        fill="none"
      />
      <path d="m9.2 11.8 2 2 3.6-3.9" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" fill="none" />
    </>
  );
}

function Clock({ active }: GlyphProps) {
  return (
    <>
      <circle cx="12" cy="12" r="8.2" fill="currentColor" opacity={active ? W.rest : 0.13} />
      <circle cx="12" cy="12" r="8.2" stroke="currentColor" strokeWidth={2} fill="none" />
      <g className="nexus-ico-hands">
        <path d="M12 7.6v4.9l3 1.8" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" fill="none" />
      </g>
    </>
  );
}

function Star({ active }: GlyphProps) {
  return (
    <>
      <path
        d="M12 3.8 14.4 9l5.6.5-4.2 3.7 1.2 5.5L12 15.8 7 18.7l1.2-5.5L4 9.5 9.6 9z"
        stroke="currentColor"
        strokeWidth={2}
        strokeLinejoin="round"
        fill={active ? "currentColor" : "none"}
        fillOpacity={active ? 0.25 : 0}
      />
      <path d="M12 3.8 14.4 9l5.6.5-4.2 3.7 1.2 5.5L12 15.8z" fill="currentColor" opacity={active ? 0.35 : 0.14} />
    </>
  );
}

function Bell({ active }: GlyphProps) {
  return (
    <>
      <path
        d="M12 3.4c-3.7 0-6.7 3-6.7 6.7 0 3-.6 4.7-1.4 5.9-.4.6 0 1.5.8 1.5h14.6c.8 0 1.2-.9.8-1.5-.8-1.2-1.4-2.9-1.4-5.9 0-3.7-3-6.7-6.7-6.7z"
        fill="currentColor"
        opacity={active ? W2.on : 0.15}
      />
      <path
        d="M12 3.4c-3.7 0-6.7 3-6.7 6.7 0 3-.6 4.7-1.4 5.9-.4.6 0 1.5.8 1.5h14.6c.8 0 1.2-.9.8-1.5-.8-1.2-1.4-2.9-1.4-5.9 0-3.7-3-6.7-6.7-6.7z"
        stroke="currentColor"
        strokeWidth={2}
        strokeLinejoin="round"
        fill="none"
      />
      {/* The dome's own closed edge is the bell's rim — no extra rule needed;
          the brass clapper hangs just beneath it. */}
      <g className="nexus-ico-clapper">
        <path d="M9.7 18.6a2.6 2.6 0 0 0 4.6 0" stroke="var(--accent)" strokeWidth={1.9} strokeLinecap="round" fill="none" opacity={BR.rest} />
      </g>
    </>
  );
}

function File(_props: GlyphProps) {
  return (
    <>
      <path d="M6 3.5h8.5L18.5 7.5V20.5H6z" fill="currentColor" opacity={0.15} />
      <path d="M6 3.5h8.5L18.5 7.5V20.5H6z" stroke="currentColor" strokeWidth={2} strokeLinejoin="round" fill="none" />
      <path d="M14.5 3.5v4h4" stroke="currentColor" strokeWidth={2} strokeLinejoin="round" fill="none" />
      <path d="M8.6 10.5h6.8M8.6 14h6.8M8.6 17.5h4" stroke="currentColor" strokeWidth={1.6} strokeLinecap="round" opacity={0.5} />
    </>
  );
}

function Menu(_props: GlyphProps) {
  return (
    <g className="nexus-ico-menu">
      <path d="M4 6.5h16M4 12h10.5M4 17.5h13" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" fill="none" />
    </g>
  );
}

function Save(_props: GlyphProps) {
  return (
    <>
      <path d="M4 7h16v12H4z" stroke="currentColor" strokeWidth={2} strokeLinejoin="round" fill="none" />
      <path d="M4 7l2-3h12l2 3" stroke="currentColor" strokeWidth={2} strokeLinejoin="round" fill="none" />
      <path d="M12 11v4M10 13h4" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" fill="none" />
    </>
  );
}

function Refresh(_props: GlyphProps) {
  return (
    <g className="nexus-ico-spin">
      <path
        d="M4 12a8 8 0 0 1 14-5.3M20 12a8 8 0 0 1-14 5.3M18 3v4h-4M6 21v-4h4"
        stroke="currentColor"
        strokeWidth={2}
        strokeLinecap="round"
        strokeLinejoin="round"
        fill="none"
      />
    </g>
  );
}

function Theme({ active }: GlyphProps) {
  return (
    <>
      <rect x="4" y="4.4" width="16" height="15.2" rx="3.2" fill="currentColor" opacity={active ? W2.on : W.rest} />
      {/* Left half sits darker than the right — the classic appearance swatch. */}
      <path
        d="M7.6 4.4v15.2h-.4a3.2 3.2 0 0 1-3.2-3.2V7.6a3.2 3.2 0 0 1 3.2-3.2h.4z"
        fill="currentColor"
        opacity={active ? 0.32 : 0.18}
      />
      <rect x="4" y="4.4" width="16" height="15.2" rx="3.2" stroke="currentColor" strokeWidth={2} fill="none" />
      <circle cx="15.6" cy="8.6" r="1.7" fill="var(--accent)" opacity={BR.rest} />
    </>
  );
}

const GLYPHS: Record<NexusIconName, (p: GlyphProps) => React.ReactNode> = {
  home: Home,
  search: Search,
  upload: Upload,
  library: Library,
  profile: Profile,
  "past-paper": PastPaper,
  notes: Notes,
  book: Book,
  "question-bank": QuestionBank,
  literature: Literature,
  shield: Shield,
  clock: Clock,
  star: Star,
  bell: Bell,
  menu: Menu,
  file: File,
  save: Save,
  refresh: Refresh,
  theme: Theme,
};

export function NexusIcon({
  name,
  className,
  size = 24,
  active = false,
}: {
  name: NexusIconName;
  className?: string;
  size?: number;
  /** Raises washes/fills — use for "you are here" nav states. */
  active?: boolean;
}) {
  const Glyph = GLYPHS[name];
  return (
    <svg
      viewBox="0 0 24 24"
      width={size}
      height={size}
      className={cn("nexus-icon shrink-0", className)}
      aria-hidden="true"
      focusable="false"
    >
      <Glyph active={active} />
    </svg>
  );
}
