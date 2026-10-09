import { BadgeChip } from "@/components/BadgeChip";
import { Button } from "@/components/ui/button";
import { Empty, EmptyDescription, EmptyHeader, EmptyMedia, EmptyTitle } from "@/components/ui/empty";
import { Skeleton } from "@/components/ui/skeleton";
import { api } from "@/convex/_generated/api";
import { usePersistentQuery } from "@/hooks/use-persistent-query";
import { timeAgo } from "@/lib/constants";
import { isBankCachedOffline } from "@/lib/offline";
import { shareNexus } from "@/lib/share";
import { BookmarkSimple } from "@phosphor-icons/react/dist/csr/BookmarkSimple";
import { CheckCircle } from "@phosphor-icons/react/dist/csr/CheckCircle";
import { GraduationCap } from "@phosphor-icons/react/dist/csr/GraduationCap";
import { PenNib } from "@phosphor-icons/react/dist/csr/PenNib";
import { Plus } from "@phosphor-icons/react/dist/csr/Plus";
import { MagnifyingGlass } from "@phosphor-icons/react/dist/csr/MagnifyingGlass";
import { ShareNetwork } from "@phosphor-icons/react/dist/csr/ShareNetwork";
import { Sparkle } from "@phosphor-icons/react/dist/csr/Sparkle";
import { WifiSlash } from "@phosphor-icons/react/dist/csr/WifiSlash";
import { XCircle } from "@phosphor-icons/react/dist/csr/XCircle";
import { useEffect, useState } from "react";
import { useNavigate } from "react-router";
import { toast } from "sonner";

/** Same field chrome as the free-text input, so all four filters read as one row. */
const SELECT_CLASS =
  "h-10 min-w-0 rounded-xl border border-input bg-background px-3 text-sm outline-none transition-colors focus:border-ring focus:ring-2 focus:ring-ring/30";

export default function QuestionBanks() {
  const navigate = useNavigate();
  const [q, setQ] = useState("");
  const [course, setCourse] = useState("");
  const [module, setModule] = useState("");
  const [creatorId, setCreatorId] = useState("");

  const filters = {
    q: q.trim() || undefined,
    course: course || undefined,
    module: module || undefined,
    creatorId: creatorId || undefined,
  };

  const banks = usePersistentQuery(
    api.questionBanks.listBanks,
    filters,
    "banks:browse",
  );

  // Filter facets, recomputed server-side against every *other* active filter
  // (arc consistency): each dropdown only offers values that still have a
  // matching bank, so no combination can dead-end.
  const facets = usePersistentQuery(
    api.questionBanks.bankFilterOptions,
    filters,
    "banks:facets",
  );

  // Drop a selection that the other filters just made impossible.
  useEffect(() => {
    if (!facets) return;
    if (course && !facets.courses.includes(course)) setCourse("");
    if (module && !facets.modules.includes(module)) setModule("");
    if (creatorId && !facets.creators.some((c) => c.id === creatorId)) setCreatorId("");
  }, [facets, course, module, creatorId]);

  const hasFilters = q !== "" || course !== "" || module !== "" || creatorId !== "";

  const clearFilters = () => {
    setQ("");
    setCourse("");
    setModule("");
    setCreatorId("");
  };

  const handleShare = async (
    e: React.MouseEvent,
    bank: { _id: string; title: string },
  ) => {
    e.stopPropagation();
    const res = await shareNexus(bank.title, `/bank/${bank._id}`);
    if (res === "shared") {
      toast.success("Shared : friends need a Nexus account to open it");
    } else if (res === "copied") {
      toast.success("Link copied", {
        description: "Friends need a Nexus account to view it.",
      });
    } else {
      toast.error("Could not share right now");
    }
  };

  return (
    <div className="flex flex-col gap-6">
      <header className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="annotation text-xl text-muted-foreground">
            Become the lecturer your course needs
          </p>
          <h1 className="font-serif text-3xl font-bold tracking-tight">Question banks</h1>
          <p className="mt-1 max-w-2xl text-sm leading-6 text-muted-foreground">
            Revision papers written by fellow students and lecturers : multiple
            choice, true/false, fill-in-the-blank, short answers and essays.
          </p>
        </div>
        <Button onClick={() => navigate("/bank/new")}>
          <Plus className="mr-2 size-4" /> Create a question bank
        </Button>
      </header>

      {/* Search + filters. Each dropdown's options are arc-consistent with the
          rest, so narrowing by creator also narrows the modules on offer. */}
      <div className="flex flex-col gap-2">
        <div className="flex flex-wrap items-center gap-2">
          <div className="flex min-w-52 flex-1 items-center gap-2 rounded-xl border border-input bg-background px-3 py-2 shadow-sm transition-colors focus-within:border-ring focus-within:ring-2 focus-within:ring-ring/30">
            <MagnifyingGlass className="size-4 shrink-0 text-muted-foreground" />
            <input
              value={q}
              onChange={(e) => setQ(e.target.value)}
              placeholder="Search banks, courses, modules…"
              className="w-full bg-transparent text-sm outline-none placeholder:text-muted-foreground"
            />
          </div>
          <select
            value={creatorId}
            onChange={(e) => setCreatorId(e.target.value)}
            aria-label="Filter by creator"
            className={SELECT_CLASS}
          >
            <option value="">All creators</option>
            {(facets?.creators ?? []).map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
          </select>
          <select
            value={module}
            onChange={(e) => setModule(e.target.value)}
            aria-label="Filter by module"
            className={SELECT_CLASS}
          >
            <option value="">All modules</option>
            {(facets?.modules ?? []).map((m) => (
              <option key={m} value={m}>
                {m}
              </option>
            ))}
          </select>
          <select
            value={course}
            onChange={(e) => setCourse(e.target.value)}
            aria-label="Filter by course"
            className={SELECT_CLASS}
          >
            <option value="">All courses</option>
            {(facets?.courses ?? []).map((c) => (
              <option key={c} value={c}>
                {c}
              </option>
            ))}
          </select>
          {hasFilters && (
            <Button variant="ghost" size="sm" onClick={clearFilters}>
              <XCircle className="mr-1.5 size-4" /> Clear
            </Button>
          )}
        </div>
      </div>

      {/* Grid */}
      {!banks ? (
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-3">
          {Array.from({ length: 6 }).map((_, i) => (
            <div key={i} className="paper-card p-4">
              <div className="flex items-center gap-2">
                <Skeleton className="size-7 rounded-full" />
                <Skeleton className="h-5 w-28" />
              </div>
              <Skeleton className="mt-3 h-5 w-4/5" />
              <Skeleton className="mt-2 h-4 w-2/3" />
              <div className="mt-4 flex items-center justify-between">
                <Skeleton className="h-3 w-20" />
                <Skeleton className="h-6 w-16 rounded-full" />
              </div>
              <div className="mt-3 space-y-2">
                <Skeleton className="h-3 w-full" />
                <Skeleton className="h-3 w-5/6" />
              </div>
            </div>
          ))}
        </div>
      ) : banks.length === 0 ? (
        <Empty className="paper-card paper-card-dashed">
          <EmptyMedia variant="icon" className="!size-auto rounded-none bg-transparent">
            <GraduationCap className="!size-10 text-primary" weight="duotone" />
          </EmptyMedia>
          <EmptyHeader>
            <EmptyTitle>
              {hasFilters ? "No banks match those filters" : "No question banks yet"}
            </EmptyTitle>
            <EmptyDescription>
              {hasFilters
                ? "Try widening the search : clear a filter or two and look again."
                : "Revision questions are the fastest way to prepare for the Exam."}
            </EmptyDescription>
          </EmptyHeader>
          {hasFilters ? (
            <Button variant="outline" onClick={clearFilters}>
              <XCircle className="mr-2 size-4" /> Clear filters
            </Button>
          ) : (
            <Button onClick={() => navigate("/bank/new")}>
              <PenNib className="mr-2 size-4" /> Create the first one
            </Button>
          )}
        </Empty>
      ) : (
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {banks.map((bank) => {
            const offline = isBankCachedOffline(bank._id);
            return (
              <div
                key={bank._id}
                role="button"
                tabIndex={0}
                onClick={() => navigate(`/bank/${bank._id}`)}
                onKeyDown={(e) => {
                  if (e.key === "Enter" || e.key === " ") {
                    e.preventDefault();
                    navigate(`/bank/${bank._id}`);
                  }
                }}
                className="paper-card group relative flex cursor-pointer flex-col gap-3 p-4 text-left transition-transform hover:-translate-y-0.5"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="inline-flex items-center gap-1.5 rounded-full bg-primary/10 px-2.5 py-1 text-[11px] font-semibold text-primary">
                    <Sparkle className="size-3" /> {bank.course}
                  </span>
                  <div className="flex min-w-0 items-center gap-1">
                    {bank.module && (
                      <span className="truncate text-[11px] text-muted-foreground">
                        {bank.module}
                      </span>
                    )}
                    <Button
                      variant="ghost"
                      size="icon"
                      className="size-7 shrink-0 text-muted-foreground opacity-0 transition-opacity hover:text-primary focus-visible:opacity-100 group-hover:opacity-100"
                      onClick={(e) => handleShare(e, bank)}
                      aria-label={`Share ${bank.title}`}
                    >
                      <ShareNetwork className="size-3.5" />
                    </Button>
                  </div>
                </div>
                <div>
                  <h3 className="line-clamp-2 font-serif text-lg font-semibold leading-snug group-hover:text-primary">
                    {bank.title}
                  </h3>
                  {bank.description && (
                    <p className="mt-1 line-clamp-2 text-sm leading-5 text-muted-foreground">
                      {bank.description}
                    </p>
                  )}
                </div>
                <div className="mt-auto flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-muted-foreground">
                  <span className="flex items-center gap-1">
                    <CheckCircle className="size-3" /> {bank.questionCount} questions
                  </span>
                  <span className="flex items-center gap-1">
                    <BookmarkSimple className="size-3" /> {bank.saveCount}
                  </span>
                  <span>{bank.views}</span>
                  {offline && (
                    <span className="inline-flex items-center gap-1 rounded-full bg-emerald-100 px-2 py-0.5 text-[11px] font-semibold text-emerald-800 dark:bg-emerald-500/15 dark:text-emerald-300">
                      <WifiSlash className="size-3" /> Offline
                    </span>
                  )}
                </div>
                <div className="flex items-center justify-between border-t border-border/60 pt-2.5 text-xs text-muted-foreground">
                  <span className="flex items-center gap-1.5">
                    {bank.creator?.name ?? "Member"}
                    {bank.creator && (
                      <BadgeChip badge={bank.creator.badge} customBadge={bank.creator.customBadge} />
                    )}
                  </span>
                  <span>{timeAgo(bank.createdAt)}</span>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {banks !== undefined && banks.length > 0 && (
        <p className="flex items-center gap-2 text-xs text-muted-foreground">
          Tip: open a bank to save it for offline : quiz yourself anytime, even
          with zero data.
        </p>
      )}
    </div>
  );
}
