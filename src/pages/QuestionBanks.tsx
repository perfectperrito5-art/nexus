import { BadgeChip } from "@/components/BadgeChip";
import { Button } from "@/components/ui/button";
import { Empty, EmptyDescription, EmptyHeader, EmptyMedia, EmptyTitle } from "@/components/ui/empty";
import { Skeleton } from "@/components/ui/skeleton";
import { api } from "@/convex/_generated/api";
import { usePersistentQuery } from "@/hooks/use-persistent-query";
import { timeAgo } from "@/lib/constants";
import { BookmarkSimple } from "@phosphor-icons/react/dist/csr/BookmarkSimple";
import { CheckCircle } from "@phosphor-icons/react/dist/csr/CheckCircle";
import { Eye } from "@phosphor-icons/react/dist/csr/Eye";
import { GraduationCap } from "@phosphor-icons/react/dist/csr/GraduationCap";
import { PenNib } from "@phosphor-icons/react/dist/csr/PenNib";
import { Plus } from "@phosphor-icons/react/dist/csr/Plus";
import { MagnifyingGlass } from "@phosphor-icons/react/dist/csr/MagnifyingGlass";
import { Sparkle } from "@phosphor-icons/react/dist/csr/Sparkle";
import { useState } from "react";
import { useNavigate } from "react-router";

export default function QuestionBanks() {
  const navigate = useNavigate();
  const [q, setQ] = useState("");
  const [course, setCourse] = useState("");

  const banks = usePersistentQuery(
    api.questionBanks.listBanks,
    { q: q.trim() || undefined, course: course || undefined },
    "banks:browse",
  );

  return (
    <div className="flex flex-col gap-6">
      <header className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="annotation text-xl text-muted-foreground">
            Become the lecturer your course needs
          </p>
          <h1 className="font-serif text-3xl font-bold tracking-tight">Question banks</h1>
          <p className="mt-1 max-w-2xl text-sm leading-6 text-muted-foreground">
            Revision papers written by fellow students and lecturers — multiple
            choice, true/false, fill-in-the-blank, short answers and essays.
            Quiz yourself, then author your own for the course.
          </p>
        </div>
        <Button onClick={() => navigate("/bank/new")}>
          <Plus className="mr-2 size-4" /> Create a question bank
        </Button>
      </header>

      {/* MagnifyingGlass */}
      <div className="flex flex-wrap items-center gap-2">
        <div className="flex min-w-52 flex-1 items-center gap-2 rounded-xl border border-input bg-background px-3 py-2 shadow-sm transition-colors focus-within:border-ring focus-within:ring-2 focus-within:ring-ring/30">
          <MagnifyingGlass className="size-4 shrink-0 text-muted-foreground" />
          <input
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder="MagnifyingGlass banks, courses, modules…"
            className="w-full bg-transparent text-sm outline-none placeholder:text-muted-foreground"
          />
        </div>
        <input
          value={course}
          onChange={(e) => setCourse(e.target.value)}
          placeholder="Filter by course…"
          className="h-10 rounded-xl border border-input bg-background px-3 text-sm outline-none transition-colors focus:border-ring focus:ring-2 focus:ring-ring/30"
        />
      </div>

      {/* Grid */}
      {!banks ? (
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-3">
          {Array.from({ length: 6 }).map((_, i) => (
            <div key={i} className="paper-card rounded-xl p-4">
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
        <Empty className="paper-card rounded-2xl">
          <EmptyMedia variant="icon" className="!size-auto rounded-none bg-transparent">
            <GraduationCap className="!size-10 text-primary" weight="duotone" />
          </EmptyMedia>
          <EmptyHeader>
            <EmptyTitle>No question banks yet</EmptyTitle>
            <EmptyDescription>
              Revision questions are the fastest way to prepare — write the
              first bank for your course and watch classmates benefit.
            </EmptyDescription>
          </EmptyHeader>
          <Button onClick={() => navigate("/bank/new")}>
            <PenNib className="mr-2 size-4" /> Create the first one
          </Button>
        </Empty>
      ) : (
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {banks.map((bank) => (
            <button
              key={bank._id}
              onClick={() => navigate(`/bank/${bank._id}`)}
              className="paper-card group flex flex-col gap-3 rounded-xl p-4 text-left transition-transform hover:-translate-y-0.5"
            >
              <div className="flex items-center justify-between gap-2">
                <span className="inline-flex items-center gap-1.5 rounded-full bg-primary/10 px-2.5 py-1 text-[11px] font-semibold text-primary">
                  <Sparkle className="size-3" /> {bank.course}
                </span>
                {bank.module && (
                  <span className="truncate text-[11px] text-muted-foreground">{bank.module}</span>
                )}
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
                <span className="flex items-center gap-1">
                  <Eye className="size-3" /> {bank.views}
                </span>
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
            </button>
          ))}
        </div>
      )}

      {banks !== undefined && banks.length > 0 && (
        <p className="flex items-center gap-2 text-xs text-muted-foreground">
          Tip: question banks never leave Nexus — quiz yourself here, anytime.
        </p>
      )}
    </div>
  );
}