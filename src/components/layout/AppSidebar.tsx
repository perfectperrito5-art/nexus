import { BrandLockup, BrandMark } from "@/components/Brand";
import { NexusIcon, type NexusIconName } from "@/components/icons/NexusIcon";
import { AnimatePresence, motion } from "framer-motion";
import { CaretLeft } from "@phosphor-icons/react/dist/csr/CaretLeft";
import { useEffect, useState, type ReactNode } from "react";
import { NavLink, useLocation } from "react-router";
import { cn } from "@/lib/utils";

const COLLAPSED = 72;
const EXPANDED = 252;
const PIN_KEY = "nexus:sidebar:pinned";

type Item = { to: string; label: string; icon: NexusIconName; badge?: string };

const STUDY: Item[] = [
  { to: "/home", label: "Home", icon: "home" },
  { to: "/search", label: "Search", icon: "search" },
  { to: "/upload", label: "Upload", icon: "upload" },
  { to: "/library", label: "My Library", icon: "library" },
  { to: "/banks", label: "Question Banks", icon: "question-bank" },
  { to: "/profile", label: "Profile", icon: "profile" },
];

const V2: Item[] = [
  { to: "/literature", label: "Literature Hub", icon: "literature", badge: "v2" },
];

/**
 * Desktop sidebar: a narrow icon rail that unfolds into full labels on
 * hover, on keyboard focus, or when pinned open. It floats above the page
 * (fixed + overlay) so the content never reflows while you move the mouse.
 */
export function AppSidebar({
  isStaff,
  userMenu,
  onPinnedChange,
  onExpandedChange,
}: {
  isStaff: boolean;
  userMenu: ReactNode;
  /** Lets the page make room when the rail is pinned open. */
  onPinnedChange?: (pinned: boolean) => void;
  /** Tells the shell whether the rail is currently open, so the avatar can
   * size itself: big icon when collapsed, full row when open. */
  onExpandedChange?: (expanded: boolean) => void;
}) {
  const [pinned, setPinned] = useState(false);
  const [hovered, setHovered] = useState(false);
  const [focused, setFocused] = useState(false);
  const location = useLocation();

  // Remember the member's preference between sessions.
  useEffect(() => {
    try {
      const saved = localStorage.getItem(PIN_KEY) === "1";
      setPinned(saved);
      onPinnedChange?.(saved);
    } catch {
      /* private mode — hover behaviour only */
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const setPinnedPersisted = (next: boolean) => {
    setPinned(next);
    onPinnedChange?.(next);
    try {
      localStorage.setItem(PIN_KEY, next ? "1" : "0");
    } catch {
      /* ignore */
    }
  };

  const expanded = pinned || hovered || focused;

  // Report expansion so the shell can size the avatar (big icon when the
  // rail is collapsed, full row when it opens).
  useEffect(() => {
    onExpandedChange?.(expanded);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [expanded]);

  // Close the rail when the pointer leaves the whole app window.
  useEffect(() => {
    const onBlur = () => setHovered(false);
    window.addEventListener("blur", onBlur);
    return () => window.removeEventListener("blur", onBlur);
  }, []);

  // Escape unpins a pinned rail.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape" && pinned) setPinnedPersisted(false);
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [pinned]);

  // Don't keep labels visible mid-navigation.
  useEffect(() => {
    if (!pinned) setHovered(false);
  }, [location.pathname, pinned]);

  const isActive = (to: string) =>
    to === "/home" ? location.pathname === "/home" : location.pathname.startsWith(to);

  return (
    <motion.aside
      initial={false}
      animate={{ width: expanded ? EXPANDED : COLLAPSED }}
      transition={{ type: "spring", stiffness: 300, damping: 32 }}
      onMouseEnter={() => setHovered(true)}
      onMouseLeave={() => setHovered(false)}
      onFocusCapture={() => setFocused(true)}
      onBlurCapture={() => setFocused(false)}
      className={cn(
        "fixed inset-y-0 left-0 z-40 hidden flex-col overflow-hidden border-r border-sidebar-border text-sidebar-foreground transition-colors duration-300 lg:flex",
        expanded
          ? "bg-[color-mix(in_srgb,var(--sidebar)_68%,transparent)] shadow-[0_0_40px_-12px_rgba(0,0,0,0.28)] backdrop-blur-xl supports-[backdrop-filter]:bg-[color-mix(in_srgb,var(--sidebar)_48%,transparent)]"
          : "bg-sidebar",
      )}
    >
      {/* Header: full lockup when open, crest when collapsed */}
      <div
        className={cn(
          "relative flex h-[76px] shrink-0 border-b border-sidebar-border",
          expanded
            ? "items-center justify-between gap-2 px-3"
            : "flex-col items-center justify-center gap-2 px-2",
        )}
      >
        <AnimatePresence mode="wait" initial={false}>
          {expanded ? (
            <motion.div
              key="lockup"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              transition={{ duration: 0.12 }}
            >
              <BrandLockup />
            </motion.div>
          ) : (
            <motion.div
              key="mark"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              transition={{ duration: 0.12 }}
            >
              <BrandMark size="sm" />
            </motion.div>
          )}
        </AnimatePresence>

        {expanded && (
          <button
            type="button"
            onClick={() => setPinnedPersisted(!pinned)}
            aria-label={pinned ? "Unpin sidebar" : "Pin sidebar open"}
            title={pinned ? "Unpin sidebar" : "Keep sidebar open"}
            className={cn(
              "flex size-8 items-center justify-center rounded-[9px_9px_5px_5px] transition-colors",
              pinned
                ? "bg-[color-mix(in_srgb,var(--sidebar-primary)_14%,transparent)] text-sidebar-foreground"
                : "text-muted-foreground hover:bg-sidebar-accent/60 hover:text-sidebar-foreground",
            )}
          >
            <motion.span animate={{ rotate: pinned ? 0 : 180 }} transition={{ duration: 0.2 }}>
              <CaretLeft className="size-4" weight="bold" />
            </motion.span>
          </button>
        )}
      </div>

      {/* Nav */}
      <nav className="flex-1 space-y-0.5 overflow-y-auto overflow-x-hidden px-3 py-4">
        <GroupLabel expanded={expanded} dense>
          Academics
        </GroupLabel>
        {STUDY.map((item) => (
          <RailLink key={item.to} item={item} expanded={expanded} active={isActive(item.to)} />
        ))}

        <GroupLabel expanded={expanded}>Community</GroupLabel>
        <RailLink
          item={{ to: "/feedback", label: "Feedback & Ideas", icon: "community" }}
          expanded={expanded}
          active={isActive("/feedback")}
        />

        <GroupLabel expanded={expanded}>Coming in v2</GroupLabel>
        {V2.map((item) => (
          <RailLink key={item.to} item={item} expanded={expanded} active={isActive(item.to)} />
        ))}

        {isStaff && (
          <>
            <GroupLabel expanded={expanded}>Administration</GroupLabel>
            <RailLink
              item={{ to: "/admin", label: "Admin Panel", icon: "shield" }}
              expanded={expanded}
              active={isActive("/admin")}
            />
          </>
        )}
      </nav>

      {/* Footer: member (theme lives in the floating cluster) */}
      <div className="border-t border-sidebar-border">
        <div
          className={cn(
            "flex items-center px-3 pb-3 pt-2",
            expanded ? "gap-2" : "flex-col",
          )}
        >
          {userMenu}
        </div>
      </div>

      {/* Pin indicator strip */}
      {pinned && (
        <span
          aria-hidden
          className="pointer-events-none absolute inset-y-0 right-0 w-0.5 bg-[color-mix(in_srgb,var(--ring)_60%,transparent)]"
        />
      )}
    </motion.aside>
  );
}

/** Section kicker: full small-caps text when open, a hairline when collapsed. */
function GroupLabel({
  children,
  expanded,
}: {
  children: ReactNode;
  expanded: boolean;
  dense?: boolean;
}) {
  // Keep a fixed-height slot in both states so labels fade in over the
  // collapsed hairline without pushing navigation rows down on hover.
  return (
    <div className="relative flex h-8 shrink-0 items-center px-2">
      {!expanded ? (
        <div aria-hidden className="mx-auto h-px w-6 bg-sidebar-border" />
      ) : (
        <motion.p
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          transition={{ duration: 0.15 }}
          className="text-[10px] font-semibold uppercase tracking-widest text-muted-foreground"
        >
          {children}
        </motion.p>
      )}
    </div>
  );
}

/** One rail row. The icon sits in a fixed box so nothing shifts on expand. */
function RailLink({
  item,
  expanded,
  active,
}: {
  item: Item;
  expanded: boolean;
  active: boolean;
}) {
  return (
    <NavLink
      to={item.to}
      title={expanded ? undefined : item.label}
      className={cn(
        "relative flex items-center gap-3 overflow-hidden rounded-[10px_10px_6px_6px] py-2 text-sm font-medium transition-colors",
        expanded ? "px-2" : "justify-center px-0",
        active
          ? "bg-[color-mix(in_srgb,var(--sidebar-primary)_12%,transparent)] text-sidebar-accent-foreground"
          : "text-sidebar-foreground/75 hover:bg-sidebar-accent/60 hover:text-sidebar-foreground",
      )}
    >
      {/* Brass notch marking the current page */}
      {active && (
        <span
          aria-hidden
          className="absolute left-0 top-1/2 h-5 w-[3px] -translate-y-1/2 rounded-r-full bg-sidebar-ring"
        />
      )}
      <span className="nexus-ico-host flex size-10 shrink-0 items-center justify-center">
        <NexusIcon name={item.icon} size={27} active={active} />
      </span>
      <AnimatePresence initial={false}>
        {expanded && (
          <motion.span
            initial={{ opacity: 0, x: -6 }}
            animate={{ opacity: 1, x: 0 }}
            exit={{ opacity: 0, x: -6 }}
            transition={{ duration: 0.14 }}
            className="flex min-w-0 flex-1 items-center gap-2 whitespace-nowrap"
          >
            {item.label}
            {item.badge && (
              <span className="rounded-full border border-sidebar-border px-1.5 py-0.5 text-[9px] font-semibold uppercase tracking-wide text-muted-foreground">
                {item.badge}
              </span>
            )}
          </motion.span>
        )}
      </AnimatePresence>
    </NavLink>
  );
}
