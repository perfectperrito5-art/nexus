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
import {
  BookMarked,
  Crown,
  Feather,
  FileUp,
  Home,
  Hourglass,
  LayoutDashboard,
  Library,
  Loader2,
  LogOut,
  Search,
  User,
} from "lucide-react";
import { useMutation } from "convex/react";
import { useEffect, useRef, type ReactNode } from "react";
import { NavLink, Outlet, useLocation, useNavigate } from "react-router";
import { cn } from "@/lib/utils";
import { APP_NAME } from "@/lib/constants";

const NAV = [
  { to: "/home", label: "Home", icon: Home },
  { to: "/search", label: "Search", icon: Search },
  { to: "/upload", label: "Upload", icon: FileUp },
  { to: "/library", label: "My Library", icon: Library },
  { to: "/profile", label: "Profile", icon: User },
];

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
        <Loader2 className="size-6 animate-spin text-muted-foreground" />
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
            <span className="flex size-11 items-center justify-center rounded-xl bg-amber-100 text-amber-700 dark:bg-amber-500/15 dark:text-amber-300">
              <Hourglass className="size-6" />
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
              <LogOut className="mr-2 size-4" /> Sign out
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
        <div className="border-b border-sidebar-border px-5 py-5">
          <BrandLockup />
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
            >
              <item.icon className="size-4 text-sidebar-foreground/60" />
              {item.label}
            </NavLink>
          ))}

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
            <Feather className="size-4 text-sidebar-foreground/60" />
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
                <LayoutDashboard className="size-4 text-sidebar-foreground/60" />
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
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button variant="ghost" size="icon" className="relative">
                <Avatar className="size-8">
                  <AvatarImage src={user.image ?? undefined} />
                  <AvatarFallback className="text-xs">{initialsText}</AvatarFallback>
                </Avatar>
                {isStaff && (
                  <Crown className="absolute -right-0.5 -top-0.5 size-3.5 text-amber-500" />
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
                <item.icon className={cn("size-5", active && "stroke-[2.5]")} />
                {item.label.replace("My ", "")}
              </NavLink>
            );
          })}
        </div>
      </nav>
    </div>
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
        <BookMarked className="mr-2 size-4" /> My library
      </DropdownMenuItem>
      {isStaff && (
        <DropdownMenuItem className="cursor-pointer" onClick={() => navigate("/admin")}>
          <LayoutDashboard className="mr-2 size-4" /> Admin panel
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
        <LogOut className="mr-2 size-4" /> Sign out
      </DropdownMenuItem>
    </DropdownMenuContent>
  );
}