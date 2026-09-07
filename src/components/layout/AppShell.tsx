import { useAuth } from "@/hooks/use-auth";
import { useOnline } from "@/hooks/use-online";
import { clearAllSnapshots } from "@/lib/offline";
import { BrandLockup } from "@/components/Brand";
import { BadgeChip } from "@/components/BadgeChip";
import { ThemeSwitcher } from "@/components/theme/ThemeSwitcher";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { api } from "@/convex/_generated/api";
import { timeAgo } from "@/lib/constants";
import {
  BellSimple,
  BookmarkSimple,
  Crown,
  Feather,
  Hourglass,
  House,
  CircleNotch,
  MagnifyingGlass,
  Notebook,
  SignOut,
  SquaresFour,
  UploadSimple,
  UserCircle,
} from "@phosphor-icons/react";
import { useMutation, useQuery } from "convex/react";
import { useEffect, useRef, type ReactNode } from "react";
import { NavLink, Outlet, useLocation, useNavigate } from "react-router";
import { cn } from "@/lib/utils";
import { APP_NAME } from "@/lib/constants";
import {
  playNotificationSound,
  type SoundChoice,
} from "@/lib/sounds";

const NAV = [
  { to: "/home", label: "Home", icon: House },
  { to: "/search", label: "Search", icon: MagnifyingGlass },
  { to: "/upload", label: "Upload", icon: UploadSimple },
  { to: "/library", label: "My Library", icon: BookmarkSimple },
  { to: "/profile", label: "Profile", icon: UserCircle },
];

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
  const navigate = useNavigate();
  const location = useLocation();
  const ensureSetup = useMutation(api.users.ensureSetup);
  const logLogin = useMutation(api.settings.logLogin);
  const didEnsure = useRef(false);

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

  if (!user) return null;

  // Account approval gate — admins always pass.
  const isStaff = user.role === "admin" || user.role === "superadmin";
  if (user.isApproved === false && !isStaff) {
    return (
      <main className="min-h-screen bg-background px-6 py-16 text-foreground">
        <div className="paper-card notebook-margin mx-auto max-w-lg rounded-2xl p-8 pl-10">
          <div className="flex items-center gap-3">
            <span className="flex size-11 items-center justify-center rounded-[14px_14px_6px_6px] bg-amber-100 text-amber-700 dark:bg-amber-500/15 dark:text-amber-300">
              <Hourglass className="size-6" weight="duotone" />
            </span>
            <h1 className="font-serif text-2xl font-bold">Account pending approval</h1>
          </div>
          <p className="mt-4 text-sm leading-6 text-muted-foreground">
            Welcome to {APP_NAME}! An admin needs to verify your account before
            you can browse the study hub. This usually takes a few minutes —
            check back soon.
          </p>
          <div className="mt-6 flex items-center justify-between">
            <span className="annotation text-lg text-muted-foreground">
              — the {APP_NAME} team
            </span>
            <Button variant="outline" onClick={handleSignOut}>
              <SignOut className="mr-2 size-4" weight="duotone" /> Sign out
            </Button>
          </div>
        </div>
      </main>
    );
  }

  const initialsText = initials(user.name);

  return (
    <div className="min-h-screen bg-background text-foreground">
      {/* ===== Desktop sidebar ===== */}
      <aside className="fixed inset-y-0 left-0 z-40 hidden w-60 flex-col border-r border-border bg-sidebar text-sidebar-foreground lg:flex">
        <div className="flex items-center justify-between border-b border-sidebar-border px-5 py-5">
          <BrandLockup />
          <NotificationBell />
        </div>

        <nav className="flex-1 space-y-1 overflow-y-auto px-3 py-4">
          <p className="px-3 pb-2 text-[10px] font-semibold uppercase tracking-widest text-muted-foreground">
            Academix
          </p>
          {NAV.map((item) => (
            <NavLink
              key={item.to}
              to={item.to}
              className={({ isActive }) =>
                cn(
                  "flex items-center gap-3 rounded-lg px-3 py-2 text-sm font-medium transition-colors",
                  isActive
                    ? "bg-sidebar-accent text-sidebar-accent-foreground"
                    : "text-sidebar-foreground/75 hover:bg-sidebar-accent/60 hover:text-sidebar-foreground",
                )
              }
            >                <item.icon className="size-4 text-sidebar-foreground/60" weight="regular" />
              {item.label}
            </NavLink>
          ))}
          <NavLink
            to="/banks"
            className={({ isActive }) =>
              cn(
                "flex items-center gap-3 rounded-lg px-3 py-2 text-sm font-medium transition-colors",
                isActive
                  ? "bg-sidebar-accent text-sidebar-accent-foreground"
                  : "text-sidebar-foreground/75 hover:bg-sidebar-accent/60 hover:text-sidebar-foreground",
              )
            }
          >
            <Notebook className="size-4 text-sidebar-foreground/60" weight="regular" />
            Question Banks
          </NavLink>

          <p className="px-3 pb-2 pt-6 text-[10px] font-semibold uppercase tracking-widest text-muted-foreground">
            Coming in v2
          </p>
          <NavLink
            to="/literature"
            className={({ isActive }) =>
              cn(
                "flex items-center gap-3 rounded-lg px-3 py-2 text-sm font-medium transition-colors",
                isActive
                  ? "bg-sidebar-accent text-sidebar-accent-foreground"
                  : "text-sidebar-foreground/75 hover:bg-sidebar-accent/60 hover:text-sidebar-foreground",
              )
            }
          >
            <Feather className="size-4 text-sidebar-foreground/60" weight="regular" />
            Literature Hub
            <span className="ml-auto rounded-full bg-sidebar-accent px-1.5 py-0.5 text-[9px] font-semibold text-muted-foreground">
              v2
            </span>
          </NavLink>

          {isStaff && (
            <>
              <p className="px-3 pb-2 pt-6 text-[10px] font-semibold uppercase tracking-widest text-muted-foreground">
                Administration
              </p>
              <NavLink
                to="/admin"
                className={({ isActive }) =>
                  cn(
                    "flex items-center gap-3 rounded-lg px-3 py-2 text-sm font-medium transition-colors",
                    isActive
                      ? "bg-sidebar-accent text-sidebar-accent-foreground"
                      : "text-sidebar-foreground/75 hover:bg-sidebar-accent/60 hover:text-sidebar-foreground",
                  )
                }
              >
                <SquaresFour className="size-4 text-sidebar-foreground/60" weight="regular" />
                Admin Panel
              </NavLink>
            </>
          )}
        </nav>

        <div className="border-t border-sidebar-border p-3">
          <UserMenu
            name={user.name ?? "Member"}
            email={user.email}
            badge={user.badge}
            customBadge={user.customBadge}
            role={user.role}
            isStaff={isStaff}
            onSignOut={handleSignOut}
          />
        </div>
      </aside>

      {/* ===== Mobile top bar ===== */}
      <header className="sticky top-0 z-40 flex items-center justify-between border-b border-border bg-background/90 px-4 py-3 backdrop-blur lg:hidden">
        <BrandLockup />
        <div className="flex items-center gap-1">
          <ThemeSwitcher />
          <NotificationBell />
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button variant="ghost" size="icon" className="relative">
                <Avatar className="size-8">
                  <AvatarImage src={user.image ?? undefined} />
                  <AvatarFallback className="text-xs">{initialsText}</AvatarFallback>
                </Avatar>
                {isStaff && (
                  <Crown className="absolute -right-0.5 -top-0.5 size-3.5 text-amber-500" weight="fill" />
                )}
              </Button>
            </DropdownMenuTrigger>
            <UserMenuContent
              name={user.name ?? "Member"}
              email={user.email}
              badge={user.badge}
              customBadge={user.customBadge}
              role={user.role}
              isStaff={isStaff}
              onSignOut={handleSignOut}
            />
          </DropdownMenu>
        </div>
      </header>

      {/* ===== Content ===== */}
      <div className="lg:pl-60">
        {!online && (
          <div className="border-b border-amber-500/30 bg-amber-500/10 px-4 py-2 text-center text-xs font-medium text-amber-700 dark:text-amber-300">
            You&apos;re offline — showing your latest saved Nexus data. Only
            documents you saved for offline are readable right now.
          </div>
        )}
        <main className="mx-auto w-full max-w-6xl px-4 pb-24 pt-6 sm:px-6 lg:pb-12">
          {children ?? <Outlet />}
        </main>
      </div>

      {/* ===== Mobile bottom nav ===== */}
      <nav className="fixed inset-x-0 bottom-0 z-40 border-t border-border bg-background/95 backdrop-blur lg:hidden">
        <div className="mx-auto flex max-w-md items-stretch justify-around">
          {NAV.map((item) => {
            const active =
              item.to === "/home"
                ? location.pathname === "/home"
                : location.pathname.startsWith(item.to);
            return (
              <NavLink
                key={item.to}
                to={item.to}
                className={cn(
                  "flex flex-1 flex-col items-center gap-1 py-2.5 text-[10px] font-medium",
                  active ? "text-primary" : "text-muted-foreground",
                )}
              >
                <item.icon className={cn("size-5")} weight={active ? "fill" : "regular"} />
                {item.label.replace("My ", "")}
              </NavLink>
            );
          })}
        </div>
      </nav>
    </div>
  );
}

/** Bell + PWA app badge: unread notifications for the signed-in member. */
function NotificationBell() {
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
          className="relative text-muted-foreground hover:text-foreground"
          aria-label="Notifications"
        >
          <BellSimple className="size-5" weight="regular" />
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
}: {
  name: string;
  email?: string;
  badge?: string;
  customBadge?: string;
  role?: string;
  isStaff: boolean;
  onSignOut: () => void;
}) {
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <button
          type="button"
          className="flex w-full items-center gap-3 rounded-xl px-2 py-2 text-left transition-colors hover:bg-sidebar-accent/60"
        >
          <span className="flex size-9 shrink-0 items-center justify-center rounded-full bg-sidebar-primary/10 font-semibold text-sidebar-primary">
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
      <DropdownMenuSeparator />        <DropdownMenuItem className="cursor-pointer" onClick={() => navigate("/profile")}>
        <UserCircle className="mr-2 size-4" weight="duotone" /> My profile
      </DropdownMenuItem>
      <DropdownMenuItem className="cursor-pointer" onClick={() => navigate("/library")}>
        <BookmarkSimple className="mr-2 size-4" weight="duotone" /> My library
      </DropdownMenuItem>
      {isStaff && (
        <DropdownMenuItem className="cursor-pointer" onClick={() => navigate("/admin")}>
          <SquaresFour className="mr-2 size-4" weight="duotone" /> Admin panel
        </DropdownMenuItem>
      )}
      <DropdownMenuItem className="cursor-pointer" onClick={() => navigate("/literature")}>
        <Feather className="mr-2 size-4" weight="duotone" /> Literature Hub (v2)
      </DropdownMenuItem>
      <DropdownMenuSeparator />
      <DropdownMenuItem
        className="cursor-pointer text-destructive focus:text-destructive"
        onClick={onSignOut}
      >
        <SignOut className="mr-2 size-4" weight="duotone" /> Sign out
      </DropdownMenuItem>
    </DropdownMenuContent>
  );
}