import { BadgeChip } from "@/components/BadgeChip";
import { DocumentCard } from "@/components/DocumentCard";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { api } from "@/convex/_generated/api";
import { useAuth } from "@/hooks/use-auth";
import { usePersistentQuery } from "@/hooks/use-persistent-query";
import { CATEGORIES, COURSES } from "@/lib/constants";
import { motion } from "framer-motion";
import {
  ArrowRight,
  Feather,
  Flame,
  Hourglass,
  LayoutDashboard,
  Search,
  Sparkles,
} from "lucide-react";
import { useState } from "react";
import { useNavigate } from "react-router";

export default function Home() {
  const { user } = useAuth();
  const navigate = useNavigate();
  const [query, setQuery] = useState("");

  const recent = usePersistentQuery(
    api.documents.listDocuments,
    { limit: 8, sort: "recent" },
    "home-recent",
  );
  const popular = usePersistentQuery(
    api.documents.listDocuments,
    { limit: 4, sort: "popular" },
    "home-popular",
  );
  const isStaff = user?.role === "admin" || user?.role === "superadmin";

  const greeting = (() => {
    const h = new Date().getHours();
    if (h < 5) return "Burning the midnight oil";
    if (h < 12) return "Good morning";
    if (h < 17) return "Good afternoon";
    return "Good evening";
  })();

  return (
    <div className="flex flex-col gap-10">
      {/* ===== Welcome hero ===== */}
      <section className="paper-card notebook-margin relative overflow-hidden rounded-2xl px-6 py-8 sm:px-8">
        <div className="ruled pointer-events-none absolute inset-0 opacity-50" />
        <div className="relative flex flex-col gap-6 lg:flex-row lg:items-center lg:justify-between">
          <div className="max-w-xl">
            <p className="annotation text-xl text-muted-foreground">{greeting} 👋</p>
            <h1 className="mt-1 font-serif text-3xl font-bold tracking-tight sm:text-4xl">
              {user?.name ? (
                <>
                  Welcome back, <span className="text-primary">{user.name}</span>
                </>
              ) : (
                "Welcome to Nexus"
              )}
            </h1>
            <p className="mt-2 text-sm leading-6 text-muted-foreground">
              The KIUT study hub by the Digital Club — past papers, lecture notes
              and reference books, all readable online and savable offline.
              No downloads, no data worries.
            </p>
            <div className="mt-4 flex flex-wrap items-center gap-2">
              <BadgeChip badge={user?.badge} customBadge={user?.customBadge} role={user?.role} />
              {user?.course && (
                <span className="rounded-full border border-border bg-muted px-2.5 py-0.5 text-[11px] font-medium text-muted-foreground">
                  {user.course}
                </span>
              )}
              {user?.regNumber && (
                <span className="rounded-full border border-border bg-muted px-2.5 py-0.5 text-[11px] font-medium text-muted-foreground">
                  {user.regNumber}
                </span>
              )}
            </div>
          </div>

          <div className="flex flex-col gap-3 sm:flex-row lg:flex-col">
            <form
              onSubmit={(e) => {
                e.preventDefault();
                navigate(query.trim() ? `/search?q=${encodeURIComponent(query.trim())}` : "/search");
              }}
              className="flex items-center gap-2 rounded-xl border border-input bg-background px-3 py-2 shadow-sm transition-colors focus-within:border-ring focus-within:ring-2 focus-within:ring-ring/30"
            >
              <Search className="size-4 shrink-0 text-muted-foreground" />
              <input
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Search past papers, notes, books…"
                className="w-44 bg-transparent text-sm outline-none placeholder:text-muted-foreground sm:w-56"
              />
              <Button type="submit" size="sm" className="shrink-0">
                Find
              </Button>
            </form>
            <Button variant="outline" onClick={() => navigate("/upload")}>
              <Sparkles className="mr-2 size-4" />
              Upload a file
            </Button>
          </div>
        </div>
      </section>

      {/* ===== Categories ===== */}
      <section>
        <div className="mb-4 flex items-end justify-between">
          <div>
            <h2 className="font-serif text-2xl font-bold tracking-tight">Browse Academix</h2>
            <p className="text-sm text-muted-foreground">What are you studying today?</p>
          </div>
          <button
            onClick={() => navigate("/search")}
            className="flex items-center gap-1 text-sm font-medium text-primary hover:underline"
          >
            View all <ArrowRight className="size-4" />
          </button>
        </div>
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
          {CATEGORIES.map((c, i) => (
            <motion.button
              key={c.value}
              initial={{ opacity: 0, y: 12 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: i * 0.05 }}
              onClick={() => navigate(`/search?category=${c.value}`)}
              className="paper-card group flex flex-col items-start gap-2 rounded-xl p-4 text-left transition-transform hover:-translate-y-0.5"
            >
              <span
                className="flex size-9 items-center justify-center rounded-lg"
                style={{
                  backgroundColor: `color-mix(in srgb, ${c.color} 14%, transparent)`,
                  color: c.color,
                }}
              >
                <c.icon className="size-5" />
              </span>
              <span className="font-serif text-base font-semibold leading-tight">{c.label}</span>
              <span className="text-xs text-muted-foreground">{c.hint}</span>
            </motion.button>
          ))}
        </div>
      </section>

      {/* ===== Latest uploads ===== */}
      <section>
        <div className="mb-4 flex items-end justify-between">
          <div>
            <h2 className="font-serif text-2xl font-bold tracking-tight">Fresh from the hub</h2>
            <p className="text-sm text-muted-foreground">Latest uploads by members</p>
          </div>
          <button
            onClick={() => navigate("/search?sort=recent")}
            className="flex items-center gap-1 text-sm font-medium text-primary hover:underline"
          >
            More <ArrowRight className="size-4" />
          </button>
        </div>
        {!recent ? (
          <DocGridSkeleton />
        ) : recent.length === 0 ? (
          <EmptyState
            title="No documents yet"
            body="Be the first! Upload a past paper, notes or a reference book so the whole campus can study from it."
            actionLabel="Upload the first file"
            onAction={() => navigate("/upload")}
          />
        ) : (
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
            {recent.map((doc) => (
              <DocumentCard key={doc._id} doc={doc} />
            ))}
          </div>
        )}
      </section>

      {/* ===== Popular ===== */}
      {popular && popular.length > 0 && (
        <section>
          <div className="mb-4 flex items-end justify-between">
            <div className="flex items-center gap-2">
              <Flame className="size-5 text-primary" />
              <h2 className="font-serif text-2xl font-bold tracking-tight">Most viewed</h2>
            </div>
            <button
              onClick={() => navigate("/search?sort=popular")}
              className="flex items-center gap-1 text-sm font-medium text-primary hover:underline"
            >
              More <ArrowRight className="size-4" />
            </button>
          </div>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
            {popular.map((doc) => (
              <DocumentCard key={doc._id} doc={doc} />
            ))}
          </div>
        </section>
      )}

      {/* ===== Literature Hub teaser ===== */}
      <section className="paper-card relative overflow-hidden rounded-2xl border-dashed p-6 sm:p-8">
        <div className="flex flex-col items-start gap-5 sm:flex-row sm:items-center">
          <span className="flex size-12 shrink-0 items-center justify-center rounded-xl bg-primary/10 text-primary">
            <Feather className="size-6" />
          </span>
          <div className="flex-1">
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="font-serif text-xl font-bold tracking-tight">Literature Hub</h2>
              <span className="rounded-full bg-accent/20 px-2 py-0.5 text-[10px] font-bold uppercase tracking-widest text-accent">
                Coming in v2
              </span>
            </div>
            <p className="mt-1 text-sm leading-6 text-muted-foreground">
              Poetry, quotations, novels and stories — the creative wing of Nexus.
              It&apos;s being designed right now, so for v1 all your study energy
              lives in Academix.
            </p>
          </div>
          <Button variant="outline" onClick={() => navigate("/literature")}>
            See the preview <ArrowRight className="ml-2 size-4" />
          </Button>
        </div>
      </section>

      {/* ===== Admin shortcut ===== */}
      {isStaff && (
        <section className="flex flex-col gap-3 rounded-2xl border border-border bg-muted/50 p-5 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-center gap-3">
            <Hourglass className="size-5 text-muted-foreground" />
            <div>
              <p className="text-sm font-semibold">Admin workspace</p>
              <p className="text-xs text-muted-foreground">
                Approvals, growth charts, members, finance &amp; settings.
              </p>
            </div>
          </div>
          <Button onClick={() => navigate("/admin")}>
            <LayoutDashboard className="mr-2 size-4" /> Open admin panel
          </Button>
        </section>
      )}

      {/* ===== Courses strip ===== */}
      <section>
        <h2 className="mb-3 font-serif text-xl font-bold tracking-tight">Popular programmes</h2>
        <div className="flex flex-wrap gap-2">
          {COURSES.slice(0, 10).map((c) => (
            <button
              key={c}
              onClick={() => navigate(`/search?course=${encodeURIComponent(c)}`)}
              className="rounded-full border border-border bg-card px-3 py-1.5 text-xs font-medium text-muted-foreground transition-colors hover:border-ring hover:text-foreground"
            >
              {c}
            </button>
          ))}
        </div>
      </section>
    </div>
  );
}

function DocGridSkeleton() {
  return (
    <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
      {Array.from({ length: 4 }).map((_, i) => (
        <div key={i} className="paper-card rounded-xl p-4">
          <Skeleton className="h-5 w-24" />
          <Skeleton className="mt-3 h-4 w-full" />
          <Skeleton className="mt-2 h-4 w-3/4" />
          <Skeleton className="mt-4 h-3 w-1/2" />
        </div>
      ))}
    </div>
  );
}

function EmptyState({
  title,
  body,
  actionLabel,
  onAction,
}: {
  title: string;
  body: string;
  actionLabel: string;
  onAction: () => void;
}) {
  return (
    <div className="paper-card flex flex-col items-center gap-3 rounded-xl border-dashed px-6 py-12 text-center">
      <Search className="size-8 text-muted-foreground" />
      <h3 className="font-serif text-lg font-semibold">{title}</h3>
      <p className="max-w-sm text-sm text-muted-foreground">{body}</p>
      <Button onClick={onAction} className="mt-2">
        {actionLabel}
      </Button>
    </div>
  );
}