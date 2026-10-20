import { useAuth } from "@/hooks/use-auth";
import { useOnline } from "@/hooks/use-online";
import { clearAllSnapshots } from "@/lib/offline";
import { AppSidebar } from "@/components/layout/AppSidebar";
import { BrandLockup } from "@/components/Brand";
import { BadgeChip } from "@/components/BadgeChip";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { api } from "@/convex/_generated/api";
import { NexusIcon } from "@/components/icons/NexusIcon";
import { APP_NAME, THEMES, timeAgo } from "@/lib/constants";
import { BellSimple } from "@phosphor-icons/react/dist/csr/BellSimple";
import { BookmarkSimple } from "@phosphor-icons/react/dist/csr/BookmarkSimple";
import { Feather } from "@phosphor-icons/react/dist/csr/Feather";
import { FileArrowUp } from "@phosphor-icons/react/dist/csr/FileArrowUp";
import { House } from "@phosphor-icons/react/dist/csr/House";
import { Hourglass } from "@phosphor-icons/react/dist/csr/Hourglass";
import { SquaresFour } from "@phosphor-icons/react/dist/csr/SquaresFour";
import { Books } from "@phosphor-icons/react/dist/csr/Books";
import { CircleNotch } from "@phosphor-icons/react/dist/csr/CircleNotch";
import { SignOut } from "@phosphor-icons/react/dist/csr/SignOut";
import { Notebook } from "@phosphor-icons/react/dist/csr/Notebook";
import { MagnifyingGlass } from "@phosphor-icons/react/dist/csr/MagnifyingGlass";
import { User } from "@phosphor-icons/react/dist/csr/User";
import { List } from "@phosphor-icons/react/dist/csr/List";
import { DownloadSimple } from "@phosphor-icons/react/dist/csr/DownloadSimple";
import { ChatCircleDots } from "@phosphor-icons/react/dist/csr/ChatCircleDots";
import { useTheme } from "@/components/theme/ThemeProvider";
import { useMutation, useQuery } from "convex/react";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { NavLink, Outlet, useLocation, useNavigate } from "react-router";
import { cn } from "@/lib/utils";
import {
  playNotificationSound,
  type SoundChoice,
} from "@/lib/sounds";

const NAV = [
  { to: "/home", label: "Home", icon: "home" as const },
  { to: "/search", label: "Search", icon: "search" as const },
  { to: "/upload", label: "Upload", icon: "upload" as const },
  { to: "/library", label: "My Library", icon: "library" as const },
  { to: "/profile", label: "Profile", icon: "profile" as const },
];

// Native install prompt exposed by supported Chromium browsers.
type BeforeInstallPromptEvent = Event & {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: "accepted" | "dismissed"; platform: string }>;
};

// Capture the event even when a user signs in after the browser fires it.
let pendingInstallPrompt: BeforeInstallPromptEvent | null = null;
if (typeof window !== "undefined") {
  window.addEventListener("beforeinstallprompt", (event) => {
    event.preventDefault();
    pendingInstallPrompt = event as BeforeInstallPromptEvent;
  });
}

function isNexusInstalled() {
  if (typeof window === "undefined") return false;
  const navigatorWithStandalone = navigator as Navigator & { standalone?: boolean };
  return (
    window.matchMedia("(display-mode: standalone)").matches ||
    navigatorWithStandalone.standalone === true
  );
}

function getInstallInstructions() {
  const ua = navigator.userAgent.toLowerCase();
  const isIOS = /iphone|ipad|ipod/.test(ua) ||
    (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
  const isAndroid = /android/.test(ua);

  if (isIOS) {
    return {
      title: "Install Nexus on your iPhone or iPad",
      steps: "Open this page in Safari, tap the Share button, choose “Add to Home Screen”, then tap “Add”. If the option is not visible, scroll through the Share sheet to find it.",
    };
  }
  if (isAndroid) {
    return {
      title: "Add Nexus to your home screen",
      steps: "Open Nexus in a browser that supports app installation. Open the browser menu (⋮) and choose “Install app” or “Add to Home screen”. The exact wording depends on the browser.",
    };
  }
  return {
    title: "Install Nexus on this device",
    steps: "Open your browser menu and look for “Install Nexus”, “Install page as app”, or “Create shortcut”. Chrome and Edge support desktop app installation; Firefox desktop may not offer a native PWA install option.",
  };
}

// Desktop + mobile each render their own bell; this set keeps a single
// notification from chirping twice in the same session.
const playedThisSession = new Set<string>();

function initials(name?: string | null) {
  if (!name) return "?";
  return name
    .split(/\s+/)
    .slice(0, 2)
    .map((p) => p[0])
    .join("")
    .toUpperCase();
}

export function AppShell({ children }: { children?: ReactNode }) {
  const { user, isLoading, signOut } = useAuth();
  const online = useOnline();
  const [connectionNotice, setConnectionNotice] = useState<"offline" | "online" | null>(
    () => (online ? null : "offline"),
  );
  const connectionNoticeTimer = useRef<number | undefined>(undefined);
  const previousOnline = useRef(online);

  // The notice is temporary; connectivity itself remains owned by useOnline.
  // A restored connection replaces a visible offline notice immediately.
  useEffect(() => {
    window.clearTimeout(connectionNoticeTimer.current);

    if (!online) {
      setConnectionNotice("offline");
      connectionNoticeTimer.current = window.setTimeout(
        () => setConnectionNotice(null),
        60_000,
      );
    } else if (!previousOnline.current) {
      setConnectionNotice("online");
      connectionNoticeTimer.current = window.setTimeout(
        () => setConnectionNotice(null),
        3_000,
      );
    } else {
      setConnectionNotice(null);
    }

    previousOnline.current = online;
    return () => window.clearTimeout(connectionNoticeTimer.current);
  }, [online]);

  const navigate = useNavigate();
  const location = useLocation();
  const ensureSetup = useMutation(api.users.ensureSetup);
  const logLogin = useMutation(api.settings.logLogin);
  const didEnsure = useRef(false);
  // Mirrors the sidebar's pin state so the page can make room for it.
  const [sidebarPinned, setSidebarPinned] = useState(false);
  // Mirrors whether the rail is currently open (pinned/hovered) so the
  // collapsed rail can show the large icon-only avatar.
  const [sidebarExpanded, setSidebarExpanded] = useState(false);

  // The floating top-right cluster dims gently while the page scrolls and
  // eases back to full visibility shortly after scrolling stops.
  const [clusterDim, setClusterDim] = useState(false);
  const clusterTimer = useRef<number | undefined>(undefined);
  useEffect(() => {
    const onScroll = () => {
      setClusterDim(true);
      window.clearTimeout(clusterTimer.current);
      clusterTimer.current = window.setTimeout(() => setClusterDim(false), 600);
    };
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => {
      window.removeEventListener("scroll", onScroll);
      window.clearTimeout(clusterTimer.current);
    };
  }, []);

  // Content-only zoom: pinch (trackpad/tablet) or Ctrl+scroll over the
  // content column scales just the content — the sidebar, the bell/theme
  // cluster and the mobile bars never move. No visible control: the
  // gesture itself is the feature. Double-tap / double-click bare content
  // resets to 100%.
  const [contentZoom, setContentZoom] = useState(1);
  const contentZoomRef = useRef(contentZoom);
  useEffect(() => {
    contentZoomRef.current = contentZoom;
  }, [contentZoom]);

  const zoomPendingRef = useRef<number | null>(null);
  const zoomScheduledRef = useRef(false);

  // Apply the latest pending zoom value on the next animation frame.
  // This avoids React re-render churn for every raw gesture event while
  // still keeping the content directly coupled to the user's fingers.
  const scheduleZoomApply = () => {
    if (!zoomScheduledRef.current) {
      zoomScheduledRef.current = true;
      requestAnimationFrame(() => {
        zoomScheduledRef.current = false;
        const next = zoomPendingRef.current;
        if (next !== null) {
          zoomPendingRef.current = null;
          setContentZoom(Math.min(2, Math.max(0.75, next)));
        }
      });
    }
  };

  const commitZoom = (next: number) => {
    zoomPendingRef.current = next;
    scheduleZoomApply();
  };

  const resetZoom = () => {
    commitZoom(1);
  };

  // Desktop: Ctrl+scroll over the content column.
  // Proportional to the gesture, not a fixed step per wheel event.
  useEffect(() => {
    if (window.matchMedia("(min-width: 1024px)").matches === false) return;
    const onWheel = (e: WheelEvent) => {
      if (!e.ctrlKey) return;
      // Only the content column zooms — over the sidebar the browser's
      // native page zoom still applies.
      if (!contentRef.current?.contains(e.target as Node)) return;
      e.preventDefault();
      const sensitivity = 0.0018;
      const factor = Math.exp(-e.deltaY * sensitivity);
      commitZoom(contentZoomRef.current * factor);
    };
    document.addEventListener("wheel", onWheel, { passive: false });
    return () => {
      document.removeEventListener("wheel", onWheel);
    };
  }, []);

  // Mobile: pinch-to-zoom and double-tap reset.
  const contentRef = useRef<HTMLDivElement | null>(null);
  useEffect(() => {
    const el = contentRef.current;
    if (!el) return;

    // Mobile double-tap detection for a reliable reset on touch devices.
    // `onDoubleClick` is mouse-oriented and is not a dependable proxy for a
    // touch double-tap across browsers, so we detect the gesture directly.
    type Tap = { time: number; x: number; y: number } | null;
    let firstTap: Tap = null;
    const DOUBLE_TAP_MS = 280;
    const DOUBLE_TAP_PX = 32;

    const isInteractive = (node: EventTarget | null) => {
      const t = node as HTMLElement | null;
      if (!t) return false;
      if (t.closest("button, a, input, textarea, select, [role=button]")) return true;
      // Any reader that owns its own zoom handles gestures itself.
      if (t.closest(".nexus-pdf-host, .nexus-reader-root")) return true;
      return false;
    };

    const onTouchStart = (e: TouchEvent) => {
      const t = e.target as HTMLElement;
      if (isInteractive(t)) {
        firstTap = null;
        return;
      }
      if (e.touches.length === 2) {
        // Pinch-to-zoom; don't mistake a later single-finger nuance for a
        // double-tap reset while the fingers are still down.
        firstTap = null;
        return;
      }
      if (e.touches.length === 1) {
        const p = e.touches[0];
        const now = performance.now();
        if (
          firstTap !== null &&
          now - firstTap.time <= DOUBLE_TAP_MS &&
          Math.hypot(p.clientX - firstTap.x, p.clientY - firstTap.y) <=
            DOUBLE_TAP_PX
        ) {
          resetZoom();
          firstTap = null;
          return;
        }
        firstTap = { time: now, x: p.clientX, y: p.clientY };
      }
    };

    let pinchStart: { dist: number; zoom: number } | null = null;
    const onTouchMove = (e: TouchEvent) => {
      if (e.touches.length === 2) {
        e.preventDefault();
        const [a, b] = [e.touches[0], e.touches[1]];
        const dist = Math.hypot(
          a.clientX - b.clientX,
          a.clientY - b.clientY,
        );
        if (pinchStart === null) {
          pinchStart = { dist, zoom: contentZoomRef.current };
        }
        const ratio = dist / pinchStart.dist;
        commitZoom(pinchStart.zoom * ratio);
      } else if (pinchStart !== null) {
        pinchStart = null;
      }
    };
    const onTouchEnd = () => {
      // Keep the first tap until the next touchstart so the second tap can
      // actually be compared against it; a timer window expires it naturally.
      pinchStart = null;
    };

    el.addEventListener("touchstart", onTouchStart, { passive: true });
    el.addEventListener("touchmove", onTouchMove, { passive: false });
    el.addEventListener("touchend", onTouchEnd);
    el.addEventListener("touchcancel", onTouchEnd);
    return () => {
      el.removeEventListener("touchstart", onTouchStart);
      el.removeEventListener("touchmove", onTouchMove);
      el.removeEventListener("touchend", onTouchEnd);
      el.removeEventListener("touchcancel", onTouchEnd);
    };
  }, []);

  // Zoom is a gesture over one page, not a preference. Without this a member
  // who pinch-zooms Search lands on Home still zoomed with no visible control
  // to undo it, and the layout stays in whatever reflow that scale caused.
  useEffect(() => {
    resetZoom();
  }, [location.pathname]);

  useEffect(() => {
    if (!user || didEnsure.current || !online) return;
    didEnsure.current = true;
    void ensureSetup();
    if (!window.sessionStorage.getItem("nexus-login-logged")) {
      window.sessionStorage.setItem("nexus-login-logged", "1");
      void logLogin();
    }
  }, [user, online, ensureSetup, logLogin]);

  // Navigate away first, then tear down auth in the background — this
  // unmounts the authenticated queries before the session token clears, so
  // the sign-out transition never crashes on a half-torn-down connection.
  const handleSignOut = () => {
    navigate("/");
    clearAllSnapshots();
    void signOut().catch(() => {
      /* session is cleared locally either way */
    });
  };

  if (isLoading) {
    return (
      <main className="flex min-h-screen items-center justify-center bg-background">
        <CircleNotch className="size-6 animate-spin text-muted-foreground" />
      </main>
    );
  }

  // Authenticated but no member record (stale token / wiped users table):
  // RequireAuth handles recovery; never render a blank page here.
  if (!user) {
    return (
      <main className="flex min-h-screen items-center justify-center bg-background">
        <CircleNotch className="size-6 animate-spin text-muted-foreground" />
      </main>
    );
  }

  // Account approval gate — admins always pass.
  const isStaff = user.role === "admin" || user.role === "superadmin";
  if (user.isApproved === false && !isStaff) {
    return (
      <main className="min-h-screen bg-background px-6 py-16 text-foreground">
        <div className="paper-card mx-auto max-w-lg p-8">
          <div className="flex items-center gap-3">
            <span className="flex size-11 items-center justify-center rounded-xl bg-amber-100 text-amber-700 dark:bg-amber-500/15 dark:text-amber-300">
              <Hourglass className="size-6" />
            </span>
            <h1 className="font-serif text-2xl font-bold">Account pending approval</h1>
          </div>
          <p className="mt-4 text-sm leading-6 text-muted-foreground">
            Welcome to {APP_NAME}! An admin needs to verify your account before
            you can browse the study hub. This usually takes a few minutes :             check back soon.
          </p>
          <div className="mt-6 flex items-center justify-between">
            <span className="annotation text-lg text-muted-foreground">
              the {APP_NAME} team
            </span>
            <Button variant="outline" onClick={handleSignOut}>
              <SignOut className="mr-2 size-4" /> Sign out
            </Button>
          </div>
        </div>
      </main>
    );
  }


  return (
    <div className="min-h-screen bg-background text-foreground">
      {/* ===== Desktop sidebar (hover-expanding rail) ===== */}
      <AppSidebar
        isStaff={isStaff}
        onPinnedChange={setSidebarPinned}
        onExpandedChange={setSidebarExpanded}
        userMenu={
          <UserMenu
            name={user.name ?? "Member"}
            email={user.email}
            badge={user.badge}
            customBadge={user.customBadge}
            role={user.role}
            isStaff={isStaff}
            onSignOut={handleSignOut}
            compact={!sidebarExpanded}
          />
        }
      />

      {/* ===== Desktop floating cluster: notifications + theme, top-right =====
          While the page is scrolling the cluster gently fades back (the
          user's eyes are moving : chrome steps aside), then eases back to
          full visibility ~600ms after scrolling stops. Interaction-only,
          never looping. */} 
      <div
        className={cn(
          "nexus-cluster fixed right-5 top-3.5 z-40 hidden items-center gap-1.5 transition-[opacity,filter,transform] duration-500 ease-out lg:flex",
          clusterDim && "nexus-cluster-dimmed",
        )}
      >
        <NotificationBell size={26}/>
        <AccountMenu onSignOut={handleSignOut} showFeedback={false} />
      </div>

      {/* ===== Mobile top bar ===== */}
      <header className="sticky top-0 z-40 flex items-center justify-between border-b border-border bg-background/90 px-4 py-3 backdrop-blur lg:hidden">
        <BrandLockup />
        <div className="flex items-center gap-1">
          <NotificationBell />
          <AccountMenu onSignOut={handleSignOut} />
        </div>
      </header>

      {/* ===== Content =====
          A pinned rail pushes the page over; a hovering one floats above it,
          so moving the mouse near the sidebar never reflows the content.
          The content column carries its own zoom (pinch / Ctrl+scroll);
          double-click on empty content area resets to 100%. */}
      <div
        ref={contentRef}
        onDoubleClick={(e) => {
          // Desktop reset. Keep the same eligible-content rules as the mobile
          // double-tap path so interactive elements and readers are not hijacked.
          const t = e.target as HTMLElement;
          if (t.closest("button, a, input, textarea, select, [role=button]")) return;
          if (t.closest(".nexus-pdf-host, .nexus-reader-root")) return;
          resetZoom();
        }}
        className={cn(
          "transition-[padding] duration-200 ease-out",
          sidebarPinned ? "lg:pl-[252px]" : "lg:pl-[72px]",
        )}
      >
        {connectionNotice && (
          <div
            role="status"
            aria-live="polite"
            className={cn(
              "border-b px-3 py-1.5 text-center text-[11px] font-medium transition-colors",
              connectionNotice === "offline"
                ? "border-amber-500/20 bg-amber-500/[0.07] text-amber-700 dark:text-amber-300"
                : "border-emerald-500/20 bg-emerald-500/[0.07] text-emerald-700 dark:text-emerald-300",
            )}
          >
            {connectionNotice === "offline"
              ? "Offline · showing saved data"
              : "Back online"}
          </div>
        )}
        <main
          style={{ zoom: contentZoom }}
          className="mx-auto w-full max-w-7xl px-2 pb-24 pt-6 sm:px-6 lg:pb-12 2xl:max-w-screen-2xl"
        >
          {children ?? <Outlet />}
        </main>
      </div>

      {/* ===== Mobile bottom nav ===== */}
      <nav className="fixed inset-x-0 bottom-0 z-40 rounded-t-3xl border-t border-border bg-background/95 pb-[env(safe-area-inset-bottom)] backdrop-blur lg:hidden">
        <div className="mx-auto flex w-full max-w-md items-stretch justify-around">
          {NAV.map((item) => {
            const active =
              item.to === "/home"
                ? location.pathname === "/home"
                : location.pathname.startsWith(item.to);
            return (
              <NavLink
                key={item.to}
                to={item.to}
                className={({ isActive }) =>
                  cn(
                    "flex min-w-0 flex-1 flex-col items-center justify-center gap-1 py-2.5 text-[10px] leading-tight font-medium transition-colors",
                    isActive ? "text-primary" : "text-muted-foreground",
                    )
                }
              >
                <span className="nexus-ico-host flex shrink-0 items-center justify-center">
                  <NexusIcon name={item.icon} size={29.5} active={active} />
                </span>
                {item.label.replace("My ", "")}
              </NavLink>
            );
          })}
        </div>
      </nav>
    </div>
  );
}

/** Compact account/actions menu shared by desktop and mobile top bars. */
function AccountMenu({ onSignOut, showFeedback = true }: { onSignOut: () => void; showFeedback?: boolean }) {
  const navigate = useNavigate();
  const { theme, setTheme } = useTheme();
  const [themeRowOpen, setThemeRowOpen] = useState(false);
  const [installPrompt, setInstallPrompt] = useState<BeforeInstallPromptEvent | null>(() => pendingInstallPrompt);
  const [isInstalled, setIsInstalled] = useState(isNexusInstalled);
  const [showInstallHelp, setShowInstallHelp] = useState(false);

  useEffect(() => {
    const onBeforeInstallPrompt = (event: Event) => {
      // Keep the browser's prompt available for the explicit menu-button click.
      event.preventDefault();
      pendingInstallPrompt = event as BeforeInstallPromptEvent;
      setInstallPrompt(pendingInstallPrompt);
    };
    const onAppInstalled = () => {
      setIsInstalled(true);
      pendingInstallPrompt = null;
      setInstallPrompt(null);
      setShowInstallHelp(false);
    };

    window.addEventListener("beforeinstallprompt", onBeforeInstallPrompt);
    window.addEventListener("appinstalled", onAppInstalled);
    return () => {
      window.removeEventListener("beforeinstallprompt", onBeforeInstallPrompt);
      window.removeEventListener("appinstalled", onAppInstalled);
    };
  }, []);

  const handleInstall = async () => {
    if (!installPrompt) {
      setShowInstallHelp(true);
      return;
    }

    try {
      const promptEvent = installPrompt;
      await promptEvent.prompt();
      const choice = await promptEvent.userChoice;
      pendingInstallPrompt = null;
      setInstallPrompt(null);
      if (choice.outcome === "accepted") setIsInstalled(true);
    } catch {
      // If the native prompt is unavailable or fails, provide browser guidance.
      setShowInstallHelp(true);
    }
  };

  const installHelp = getInstallInstructions();

  return (
    <>
    <DropdownMenu onOpenChange={(open) => { if (!open) setThemeRowOpen(false); }}>
      <DropdownMenuTrigger asChild>
        <Button
          variant="ghost"
          size="icon"
          aria-label="Open Nexus menu"
          title="Nexus menu"
          className="arch-sm size-9 bg-transparent shadow-none transition-transform duration-200 hover:bg-sidebar-accent/50 data-[state=open]:bg-sidebar-accent/60 data-[state=open]:text-foreground"
        >
          <List className="size-5 transition-transform duration-200" weight="bold" />
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent
        align="end"
        sideOffset={8}
        className="w-60 rounded-xl border-border/80 bg-popover/95 p-1.5 shadow-lg backdrop-blur-xl"
      >
        <DropdownMenuLabel className="px-2.5 pb-1 pt-2 text-[10px] font-semibold uppercase tracking-[0.16em] text-muted-foreground">
          Nexus
        </DropdownMenuLabel>
        <DropdownMenuItem
          onSelect={(event) => {
            event.preventDefault();
            setThemeRowOpen((open) => !open);
          }}
          aria-expanded={themeRowOpen}
          className="cursor-pointer gap-2.5 rounded-[12px_12px_7px_7px] px-2.5 py-2"
        >
          <NexusIcon name="theme" size={19} />
          <span className="flex-1">Theme</span>
          <span className="text-[10px] text-muted-foreground">{themeRowOpen ? "Hide" : "Choose"}</span>
        </DropdownMenuItem>
        {themeRowOpen && (
          <div role="group" aria-label="Choose Nexus theme" className="mx-1 mb-1 flex items-center justify-between gap-1 rounded-[13px_13px_8px_8px] border border-border/70 bg-muted/25 px-2 py-2">
            {THEMES.map((item) => (
              <button
                key={item.id}
                type="button"
                title={item.label}
                aria-label={`Use ${item.label} theme`}
                aria-pressed={theme === item.id}
                onClick={() => setTheme(item.id)}
                className={["size-8 shrink-0 rounded-[9px_9px_5px_5px] border shadow-inner transition-transform duration-150 hover:-translate-y-0.5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring", theme === item.id ? "ring-2 ring-primary ring-offset-1 ring-offset-background" : "border-border"].join(" ")}
                style={{ background: item.swatch }}
              />
            ))}
          </div>
        )}
        {!isInstalled && (
          <DropdownMenuItem
            onSelect={() => void handleInstall()}
            className="cursor-pointer gap-2.5 rounded-lg px-2.5 py-2"
          >
            <DownloadSimple className="size-[19px] text-muted-foreground" />
            <span className="flex-1">Install Nexus</span>
            {installPrompt && (
              <span className="rounded-md bg-primary/10 px-1.5 py-0.5 text-[9px] font-medium text-primary">
                Available
              </span>
            )}
          </DropdownMenuItem>
        )}
        <DropdownMenuItem
          onClick={() => navigate("/banks")}
          className="cursor-pointer gap-2.5 rounded-lg px-2.5 py-2"
        >
          <NexusIcon name="question-bank" size={19} />
          <span>Question Banks</span>
        </DropdownMenuItem>
        {showFeedback && (
          <DropdownMenuItem
            onClick={() => navigate("/feedback")}
            className="cursor-pointer gap-2.5 rounded-lg px-2.5 py-2"
          >
            <ChatCircleDots className="size-[19px] text-muted-foreground" />
            <span>Feedback & Ideas</span>
          </DropdownMenuItem>
        )}
        <DropdownMenuSeparator className="my-1.5" />
        <DropdownMenuItem
          onClick={onSignOut}
          className="cursor-pointer gap-2.5 rounded-lg px-2.5 py-2 text-destructive focus:text-destructive"
        >
          <SignOut className="size-[19px]" />
          <span>Sign out</span>
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
    <Dialog open={showInstallHelp} onOpenChange={setShowInstallHelp}>
      <DialogContent className="max-w-sm rounded-2xl">
        <DialogHeader>
          <DialogTitle>{installHelp.title}</DialogTitle>
          <DialogDescription className="text-sm leading-6">
            {installHelp.steps}
          </DialogDescription>
        </DialogHeader>
      </DialogContent>
    </Dialog>
    </>
  );
}

/** BellSimple + PWA app badge: unread notifications for the signed-in member. */
function NotificationBell({ size = 25 }: { size?: number }) {
  const navigate = useNavigate();
  const { user } = useAuth();
  const notifications = useQuery(api.notifications.myNotifications, { limit: 20 });
  const unread = useQuery(api.notifications.unreadCount);
  const markRead = useMutation(api.notifications.markRead);
  const markAllRead = useMutation(api.notifications.markAllRead);
  const lastSoundRef = useRef<string | null>(null);

  // PWA app icon badge (Android Chrome / installed PWAs). iOS ignores it
  // gracefully — the bell's own dot still shows there.
  useEffect(() => {
    const count = unread ?? 0;
    const nav = navigator as Navigator & {
      setAppBadge?: (n: number) => Promise<void>;
      clearAppBadge?: () => Promise<void>;
    };
    if (!nav.setAppBadge) return;
    if (count > 0) {
      void nav.setAppBadge(count).catch(() => {});
    } else {
      void nav.clearAppBadge?.().catch(() => {});
    }
  }, [unread]);

  // Play the member's chosen sound when a genuinely new notification lands
  // (once per notification — never on initial load or re-mounts). The last
  // alerted id is remembered on the device, so refreshes stay quiet.
  useEffect(() => {
    if (!notifications?.length || !user) return;
    const newest = notifications[0];
    const key = `nexus:sound:played:${user._id}`;
    let last = lastSoundRef.current;
    if (last === null) {
      try {
        last = window.localStorage.getItem(key);
      } catch {
        last = null;
      }
    }
    if (newest._id === last || playedThisSession.has(newest._id)) return;
    playedThisSession.add(newest._id);
    lastSoundRef.current = newest._id;
    try {
      window.localStorage.setItem(key, newest._id);
    } catch {
      // ignore
    }
    if (user.soundEnabled === false) return;
    if (document.visibilityState !== "visible") return; // the badge covered it
    playNotificationSound((user.soundChoice ?? "chime") as SoundChoice);
  }, [notifications, user]);

  const openItem = (n: { _id: string; link?: string }) => {
    if (n.link) navigate(n.link);
    void markRead({ id: n._id as never });
  };

  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button
          variant="ghost"
          size="icon"
          className="arch-sm relative bg-transparent shadow-none outline-none hover:bg-sidebar-accent/50 hover:text-foreground focus-visible:bg-transparent"
          aria-label="Notifications"
        >
          <span className="nexus-ico-host flex items-center">
            <NexusIcon name="bell" size={size} />
          </span>
          {(unread ?? 0) > 0 && (
            <span className="nexus-bell-dot absolute right-1.5 top-1.5 flex size-4 items-center justify-center rounded-full bg-primary text-[9px] font-bold text-primary-foreground">
              {Math.min(unread ?? 0, 99)}
            </span>
          )}
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-80">
        <div className="flex items-center justify-between px-2 py-1.5">
          <DropdownMenuLabel className="px-0">Notifications</DropdownMenuLabel>
          {(unread ?? 0) > 0 && (
            <button
              type="button"
              onClick={() => void markAllRead()}
              className="text-xs font-medium text-primary hover:underline"
            >
              Mark all read
            </button>
          )}
        </div>
        <DropdownMenuSeparator />
        {!notifications ? (
          <div className="px-3 py-6 text-center text-xs text-muted-foreground">Loading…</div>
        ) : notifications.length === 0 ? (
          <div className="px-3 py-6 text-center text-xs text-muted-foreground">
            Nothing yet. Fresh course content, approvals and achievements
            will land here.
          </div>
        ) : (
          <div className="max-h-80 overflow-y-auto">
            {notifications.map((n) => (
              <DropdownMenuItem
                key={n._id}
                className="cursor-pointer items-start gap-2.5 whitespace-normal py-2.5"
                onClick={() => openItem(n)}
              >
                <span
                  className={`mt-1 size-1.5 shrink-0 rounded-full ${n.read ? "bg-transparent" : "bg-primary"}`}
                />
                <span className="min-w-0 flex-1">
                  <span className={`block text-sm leading-snug ${n.read ? "text-muted-foreground" : "font-medium"}`}>
                    {n.title}
                  </span>
                  {n.body && (
                    <span className="mt-0.5 block truncate text-xs text-muted-foreground">
                      {n.body}
                    </span>
                  )}
                  <span className="mt-0.5 block text-[10px] text-muted-foreground/80">
                    {timeAgo(n.createdAt)}
                  </span>
                </span>
              </DropdownMenuItem>
            ))}
          </div>
        )}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

function UserMenu({
  name,
  email,
  badge,
  customBadge,
  role,
  isStaff,
  onSignOut,
  compact,
}: {
  name: string;
  email?: string;
  badge?: string;
  customBadge?: string;
  role?: string;
  isStaff: boolean;
  onSignOut: () => void;
  /** Collapsed rail: icon only, slightly larger. */
  compact?: boolean;
}) {
  if (compact) {
    return (
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <button
            type="button"
            aria-label="Account menu"
            title={name}
            className="arch-sm flex size-12 items-center justify-center transition-colors hover:bg-sidebar-accent/60"
          >
            <span className="arch-sm flex size-11 items-center justify-center bg-sidebar-primary/12 font-semibold text-sidebar-primary ring-1 ring-sidebar-ring/25">
              {initials(name)}
            </span>
          </button>
        </DropdownMenuTrigger>
        <UserMenuContent
          name={name}
          email={email}
          badge={badge}
          customBadge={customBadge}
          role={role}
          isStaff={isStaff}
          onSignOut={onSignOut}
        />
      </DropdownMenu>
    );
  }
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <button
          type="button"
          className="flex w-full items-center gap-3 rounded-xl px-2 py-2 text-left transition-colors hover:bg-sidebar-accent/60"
        >
          <span className="arch-xs flex size-9 shrink-0 items-center justify-center bg-sidebar-primary/10 font-semibold text-sidebar-primary">
            {initials(name)}
          </span>
          <span className="min-w-0 flex-1">
            <span className="block truncate text-sm font-semibold">{name}</span>
            <span className="block truncate text-xs text-muted-foreground">
              {email ?? "Guest account"}
            </span>
          </span>
        </button>
      </DropdownMenuTrigger>
      <UserMenuContent
        name={name}
        email={email}
        badge={badge}
        customBadge={customBadge}
        role={role}
        isStaff={isStaff}
        onSignOut={onSignOut}
      />
    </DropdownMenu>
  );
}

function UserMenuContent({
  name,
  badge,
  customBadge,
  role,
  isStaff,
  onSignOut,
}: {
  name: string;
  email?: string;
  badge?: string;
  customBadge?: string;
  role?: string;
  isStaff: boolean;
  onSignOut: () => void;
}) {
  const navigate = useNavigate();
  return (
    <DropdownMenuContent align="end" className="w-60">
      <DropdownMenuLabel className="flex flex-col gap-1">
        <span className="text-sm font-semibold">{name}</span>
        <span className="flex items-center gap-2">
          <BadgeChip badge={badge} customBadge={customBadge} role={role} />
        </span>
      </DropdownMenuLabel>
      <DropdownMenuSeparator />
      <DropdownMenuItem className="cursor-pointer" onClick={() => navigate("/profile")}>
        <User className="mr-2 size-4" /> My profile
      </DropdownMenuItem>
      <DropdownMenuItem className="cursor-pointer" onClick={() => navigate("/library")}>
        <BookmarkSimple className="mr-2 size-4" /> My library
      </DropdownMenuItem>
      {isStaff && (
        <DropdownMenuItem className="cursor-pointer" onClick={() => navigate("/admin")}>
          <SquaresFour className="mr-2 size-4" /> Admin panel
        </DropdownMenuItem>
      )}
      <DropdownMenuItem className="cursor-pointer" onClick={() => navigate("/literature")}>
        <Feather className="mr-2 size-4" /> Literature Hub (v2)
      </DropdownMenuItem>
      <DropdownMenuSeparator />
      <DropdownMenuItem
        className="cursor-pointer text-destructive focus:text-destructive"
        onClick={onSignOut}
      >
        <SignOut className="mr-2 size-4" /> Sign out
      </DropdownMenuItem>
    </DropdownMenuContent>
  );
}