import { BadgeChip } from "@/components/BadgeChip";
import { DocumentCard } from "@/components/DocumentCard";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { api } from "@/convex/_generated/api";
import { useAuth } from "@/hooks/use-auth";
import { usePersistentQuery } from "@/hooks/use-persistent-query";
import { useCourseCodes } from "@/hooks/use-course-codes";
import { CATEGORIES, timeAgo } from "@/lib/constants";
import { useQuery } from "convex/react";
import { motion } from "framer-motion";
import {
  ArrowRight,
  BookOpen,
  Books,
  Clock,
  Feather,
  Flame,
  GraduationCap,
  Hourglass,
  MagnifyingGlass,
  Notebook,
  Sparkle,
  TrendUp,
  X,
} from "@phosphor-icons/react";
import { useEffect, useMemo, useState } from "react";
import { useNavigate } from "react-router";

const DIGEST_KEY = "nexus:digest:seen";

function readDigestLastSeen(): number | null {
  try {
    const raw = localStorage.getItem(DIGEST_KEY);
    if (!raw) return null;
    const times = JSON.parse(raw) as number[];
    const last = times[times.length - 1];
    return typeof last === "number" ? last : null;
  } catch {
    return null;
  }
}

function markDigestSeen() {
  try {
    const raw = localStorage.getItem(DIGEST_KEY);
    const times = (raw ? (JSON.parse(raw) as number[]) : []).filter(
      (t) => Date.now() - t < 30 * 86400000,
    );
    times.push(Date.now());
    localStorage.setItem(DIGEST_KEY, JSON.stringify(times.slice(-6)));
  } catch {
    // ignore
  }
}

export default function Home() {
  const { user } = useAuth();
  const navigate = useNavigate();
  const [query, setQuery] = useState("");
  const [digestDismissed, setDigestDismissed] = useState(false);

  const recent = usePersistentQuery(
    api.documents.listDocuments,
    { limit: 12, sort: "recent" },
    "home-recent",
  );
  const forYou = usePersistentQuery(
    api.documents.listForYou,
    { limit: 3 },
    `home-foryou:${user?.course?.toLowerCase() ?? "all"}`,
  );
  const trending = usePersistentQuery(
    api.documents.listTrending,
    { limit: 3 },
    "home-trending",
  );
  const myRecent = usePersistentQuery(
    api.progress.myRecent,
    { limit: 2 },
    `home-progress:${user?._id ?? "none"}`,
  );
  const { labels: courseLabels } = useCourseCodes();
  const banks = usePersistentQuery(
    api.questionBanks.listBanks,
    { limit: 3 },
    "home-banks",
  );
  const settings = useQuery(api.settings.getPublicSettings);
  const isStaff = user?.role === "admin" || user?.role === "superadmin";

  const [digestDue] = useState(() => {
    const seenAt = readDigestLastSeen();
    return seenAt === null || Date.now() - seenAt >= 3 * 86400000;
  });

  const [weekThreshold] = useState(() => Date.now() - 7 * 86400000);
  const newThisWeek = useMemo(
    () => (recent ?? []).filter((d) => d.createdAt >= weekThreshold),
    [recent, weekThreshold],
  );
  const myCourse = user?.course?.toLowerCase();
  const myCourseNew = myCourse
    ? newThisWeek.filter(
        (d) =>
          d.course.toLowerCase() === myCourse ||
          (d.courseIds ?? []).some((c) => c.toLowerCase() === myCourse),
      )
    : [];
  const showDigest =
    !digestDismissed &&
    settings?.weeklyDigestEnabled === true &&
    newThisWeek.length > 0 &&
    digestDue;
  useEffect(() => {
    if (showDigest) markDigestSeen();
  }, [showDigest]);

  const greeting = (() => {
    const h = new Date().getHours();
    if (h < 5) return "Burning the midnight oil";
    if (h < 12) return "Good morning";
    if (h < 17) return "Good afternoon";
    return "Good evening";
  })();

  return (
    <div className="flex flex-col gap-8">
      {/* ===== Welcome hero ===== */}
      <section className="paper-card notebook-margin relative overflow-hidden px-6 py-8 sm:px-8">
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
            </p>
            <div className="mt-4 flex flex-wrap items-center gap-2">
              <BadgeChip badge={user?.badge} customBadge={user?.customBadge} role={user?.role} />
              {user?.course && (
                <span className="pill border border-border bg-muted px-2.5 py-0.5 text-[11px] font-medium text-muted-foreground">
                  {user.course}
                </span>
              )}
              {user?.regNumber && (
                <span className="pill border border-border bg-muted px-2.5 py-0.5 text-[11px] font-medium text-muted-foreground">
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
              className="flex items-center gap-2 rounded-[12px_12px_5px_5px] border border-input bg-background px-3 py-2 shadow-sm transition-colors focus-within:border-ring focus-within:ring-2 focus-within:ring-ring/30"
            >
              <MagnifyingGlass className="size-4 shrink-0 text-muted-foreground" />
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
              <Sparkle className="mr-2 size-4" weight="duotone" />
              Upload a file
            </Button>
          </div>
        </div>
      </section>

      {/* ===== Weekly digest ===== */}
      {showDigest && (
        <motion.section
          initial={{ opacity: 0, y: 8 }}
          animate={{ opacity: 1, y: 0 }}
          className="arch-card relative overflow-hidden border-primary/20 bg-gradient-to-br from-primary/10 via-background to-background p-5"
        >
          <button
            type="button"
            onClick={() => setDigestDismissed(true)}
            className="absolute right-3 top-3 rounded-lg p-1 text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
            aria-label="Dismiss digest"
          >
            <X className="size-4" />
          </button>
          <div className="chapter-header mb-3">
            <span className="chapter-kicker">This week in your courses</span>
          </div>
          <h2 className="font-serif text-xl font-bold tracking-tight">
            {myCourseNew.length > 0
              ? `${newThisWeek.length} new materials hit Academix — ${myCourseNew.length} for ${user?.course}.`
              : `${newThisWeek.length} new materials landed in Academix this week.`}
          </h2>
          <p className="mt-1 max-w-2xl text-sm leading-6 text-muted-foreground">
            {myCourseNew.length > 0
              ? `Start with "${myCourseNew[0].title}" — fresh for your course, readable online, savable offline.`
              : "Browse what's fresh below — past papers, notes and books uploaded by fellow members."}
          </p>
          <div className="mt-3 flex flex-wrap gap-2">
            <Button size="sm" onClick={() => navigate("/search?sort=recent")}>
              See what's new <ArrowRight className="ml-1.5 size-3.5" />
            </Button>
            {myCourseNew.length > 0 && (
              <Button
                size="sm"
                variant="outline"
                onClick={() =>
                  navigate(`/search?course=${encodeURIComponent(user?.course ?? "")}`)
                }
              >
                Browse {user?.course}
              </Button>
            )}
          </div>
        </motion.section>
      )}

      {/* ===== Continue reading + Question banks — 2-col bento ===== */}
      {(myRecent?.length ?? 0) > 0 || (banks && banks.length > 0) ? (
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-5">
          {/* Continue reading — 3 cols */}
          {myRecent && myRecent.length > 0 && (
            <section className="lg:col-span-3">
              <div className="chapter-header mb-4">
                <span className="chapter-kicker">Pick up where you left off</span>
                <h2 className="chapter-title">Continue reading</h2>
                <div className="chapter-rule" />
              </div>
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                {myRecent.map((row, i) => (
                  <motion.button
                    key={row.doc._id}
                    initial={{ opacity: 0, y: 10 }}
                    animate={{ opacity: 1, y: 0 }}
                    transition={{ delay: i * 0.04 }}
                    onClick={() =>
                      navigate(
                        `/doc/${row.doc._id}${row.page > 1 ? `?page=${row.page}` : ""}`,
                      )
                    }
                    className="arch-card-sm group flex flex-col gap-2 p-4 text-left transition-all hover:-translate-y-0.5"
                  >
                    <span className="pill inline-flex w-fit items-center gap-1 bg-primary/10 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider text-primary">
                      {row.page > 0 ? `Page ${row.page}` : "Reading"}
                    </span>
                    <h3 className="line-clamp-2 font-serif text-sm font-semibold leading-snug group-hover:text-primary">
                      {row.doc.title}
                    </h3>
                    <p className="mt-auto line-clamp-1 text-[11px] font-semibold text-primary">
                      {courseLabels(
                        (row.doc as { courseIds?: string[] }).courseIds?.length
                          ? (row.doc as { courseIds: string[] }).courseIds
                          : [row.doc.course],
                      ).join(" · ")}
                    </p>
                    <span className="text-[10px] text-muted-foreground/70">
                      {timeAgo(row.updatedAt)}
                    </span>
                  </motion.button>
                ))}
              </div>
            </section>
          )}

          {/* Question banks — 2 cols */}
          {banks && banks.length > 0 && (
            <section className="lg:col-span-2">
              <div className="chapter-header mb-4">
                <span className="chapter-kicker">Test yourself</span>
                <h2 className="chapter-title">Question banks</h2>
                <div className="chapter-rule" />
              </div>
              <div className="arch-card flex flex-col gap-3 p-4">
                {banks.map((b) => (
                  <button
                    key={b._id}
                    onClick={() => navigate(`/bank/${b._id}`)}
                    className="flex items-center gap-3 rounded-[10px_10px_4px_4px] border border-border bg-background/50 px-3 py-2.5 text-left text-sm font-medium transition-colors hover:border-ring"
                  >
                    <Notebook className="size-4 shrink-0 text-accent" weight="duotone" />
                    <span className="line-clamp-1">{b.title.length > 28 ? `${b.title.slice(0, 28)}…` : b.title}</span>
                  </button>
                ))}
                <Button onClick={() => navigate("/banks")} variant="outline" size="sm" className="mt-1">
                  Browse all banks
                </Button>
              </div>
            </section>
          )}
        </div>
      ) : null}

      {/* ===== Browse Academix — categories ===== */}
      <section>
        <div className="chapter-header mb-4">
          <span className="chapter-kicker">Study material types</span>
          <h2 className="chapter-title">Browse Academix</h2>
          <div className="chapter-rule" />
        </div>
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
          {CATEGORIES.map((c, i) => (
            <motion.button
              key={c.value}
              initial={{ opacity: 0, y: 12 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: i * 0.05 }}
              onClick={() => navigate(`/search?category=${c.value}`)}
              className="arch-card-sm group flex flex-col items-start gap-2 p-4 text-left transition-all hover:-translate-y-0.5"
            >
              <span
                className="flex size-9 items-center justify-center rounded-[10px_10px_4px_4px]"
                style={{
                  backgroundColor: `color-mix(in srgb, ${c.color} 14%, transparent)`,
                  color: c.color,
                }}
              >
                <c.icon className="size-5" weight="duotone" />
              </span>
              <span className="font-serif text-base font-semibold leading-tight">{c.label}</span>
              <span className="text-xs text-muted-foreground">{c.hint}</span>
            </motion.button>
          ))}
        </div>
      </section>

      {/* ===== For you + Trending — side by side ===== */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        {/* For you */}
        {forYou && forYou.length > 0 && (
          <section>
            <div className="chapter-header mb-4">
              <span className="chapter-kicker">
                {user?.course ? `In ${user.course}` : "Across campus"}</span>
              <h2 className="chapter-title">Most saved</h2>
              <div className="chapter-rule" />
            </div>
            <div className="flex flex-col gap-3">
              {forYou.map((doc) => (
                <DocumentCard key={doc._id} doc={doc} />
              ))}
            </div>
            <button
              onClick={() => navigate("/search?sort=most-saved")}
              className="mt-3 flex items-center gap-1 text-sm font-medium text-primary hover:underline"
            >
              More <ArrowRight className="size-4" />
            </button>
          </section>
        )}

        {/* Trending */}
        {trending && trending.length > 0 && (
          <section>
            <div className="chapter-header mb-4">
              <span className="chapter-kicker">Hot this week</span>
              <h2 className="chapter-title">Trending</h2>
              <div className="chapter-rule" />
            </div>
            <div className="flex flex-col gap-3">
              {trending.map((doc) => (
                <DocumentCard key={doc._id} doc={doc} />
              ))}
            </div>
            <button
              onClick={() => navigate("/search?sort=popular")}
              className="mt-3 flex items-center gap-1 text-sm font-medium text-primary hover:underline"
            >
              More <ArrowRight className="size-4" />
            </button>
          </section>
        )}
      </div>

      {/* ===== New this week ===== */}
      <section>
        <div className="chapter-header mb-4">
          <span className="chapter-kicker">Fresh from the hub</span>
          <h2 className="chapter-title">New this week</h2>
          <div className="chapter-rule" />
        </div>
        <p className="mb-4 text-sm text-muted-foreground">
          {newThisWeek.length} uploads this week
          {myCourseNew.length > 0 ? `, ${myCourseNew.length} in your course` : ""}.
        </p>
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
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {newThisWeek.slice(0, 3).map((doc) => (
              <DocumentCard key={doc._id} doc={doc} />
            ))}
            {newThisWeek.length === 0 &&
              recent.slice(0, 3).map((doc) => <DocumentCard key={doc._id} doc={doc} />)}
          </div>
        )}
      </section>

      {/* ===== Literature Hub teaser ===== */}
      <section className="arch-card relative overflow-hidden border-dashed p-6 sm:p-8">
        <div className="flex flex-col items-start gap-5 sm:flex-row sm:items-center">
          <span className="flex size-12 shrink-0 items-center justify-center rounded-[14px_14px_6px_6px] bg-primary/10 text-primary">
            <Feather className="size-6" weight="duotone" />
          </span>
          <div className="flex-1">
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="font-serif text-xl font-bold tracking-tight">Literature Hub</h2>
              <span className="pill bg-accent/20 px-2 py-0.5 text-[10px] font-bold uppercase tracking-widest text-accent">
                Coming in v2
              </span>
            </div>
            <p className="mt-1 text-sm leading-6 text-muted-foreground">
              Poetry, quotations, novels and stories — the creative wing of Nexus.
              It's being designed right now, so for v1 all your study energy
              lives in Academix.
            </p>
          </div>
          <Button variant="outline" onClick={() => navigate("/literature")}>
            Preview <ArrowRight className="ml-2 size-4" />
          </Button>
        </div>
      </section>

      {/* ===== Admin shortcut ===== */}
      {isStaff && (
        <section className="arch-card-sm flex flex-col gap-3 border-border bg-muted/50 p-5 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-center gap-3">
            <Hourglass className="size-5 text-muted-foreground" weight="duotone" />
            <div>
              <p className="text-sm font-semibold">Admin workspace</p>
              <p className="text-xs text-muted-foreground">
                Approvals, growth charts, members, finance & settings.
              </p>
            </div>
          </div>
          <Button onClick={() => navigate("/admin")}>
            Open admin panel <ArrowRight className="ml-2 size-4" />
          </Button>
        </section>
      )}
    </div>
  );
}

function DocGridSkeleton() {
  return (
    <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
      {Array.from({ length: 3 }).map((_, i) => (
        <div key={i} className="arch-card-sm p-4">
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
    <div className="arch-card flex flex-col items-center gap-3 border-dashed px-6 py-12 text-center">
      <h3 className="font-serif text-lg font-semibold">{title}</h3>
      <p className="max-w-sm text-sm text-muted-foreground">{body}</p>
      <Button onClick={onAction} className="mt-2">
        {actionLabel}
      </Button>
    </div>
  );
}
