import { DocumentCard } from "@/components/DocumentCard";
import { DocCardSkeleton } from "@/components/skeletons";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Skeleton } from "@/components/ui/skeleton";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { api } from "@/convex/_generated/api";
import { usePersistentQuery } from "@/hooks/use-persistent-query";
import { CATEGORIES, COURSES, type DocCategory } from "@/lib/constants";
import { FileMagnifyingGlass } from "@phosphor-icons/react/dist/csr/FileMagnifyingGlass";
import { ClockCounterClockwise } from "@phosphor-icons/react/dist/csr/ClockCounterClockwise";
import { MagnifyingGlass } from "@phosphor-icons/react/dist/csr/MagnifyingGlass";
import { FadersHorizontal } from "@phosphor-icons/react/dist/csr/FadersHorizontal";
import { X } from "@phosphor-icons/react/dist/csr/X"; // MagnifyingGlass still used in history chips
import { useQuery } from "convex/react";
import { useEffect, useMemo, useState } from "react";
import { useNavigate, useSearchParams } from "react-router";
import { NexusIcon } from "@/components/icons/NexusIcon";
import { useSearchPlaceholders } from "@/hooks/use-search-placeholders";
import { RotatingPlaceholder } from "@/components/ui/rotating-placeholder";
import { cn } from "@/lib/utils";

type Sort = "recent" | "popular" | "most-saved";

const SORTS: { value: Sort; label: string }[] = [
  { value: "recent", label: "Most recent" },
  { value: "popular", label: "Most viewed" },
  { value: "most-saved", label: "Most saved" },
];

/* ===================== Previous searches (history) ===================== */

const HISTORY_KEY = "nexus:search-history:v1";
const HISTORY_MAX = 12; // room to grow well past five

interface SearchHistoryItem {
  q: string;
  category: string;
  course: string;
  at: number;
}

const historyKeyOf = (h: Pick<SearchHistoryItem, "q" | "category" | "course">) =>
  `${h.q.toLowerCase()}|${h.category}|${h.course}`;

function loadHistory(): SearchHistoryItem[] {
  try {
    const raw = localStorage.getItem(HISTORY_KEY);
    const parsed: unknown = raw ? JSON.parse(raw) : [];
    return Array.isArray(parsed) ? (parsed as SearchHistoryItem[]).slice(0, HISTORY_MAX) : [];
  } catch {
    return [];
  }
}

function saveHistory(items: SearchHistoryItem[]) {
  try {
    localStorage.setItem(HISTORY_KEY, JSON.stringify(items));
  } catch {
    // storage unavailable — history is best-effort
  }
}

export default function SearchPage() {
  const navigate = useNavigate();
  const placeholders = useSearchPlaceholders();
  const [params, setParams] = useSearchParams();
  const q = params.get("q") ?? "";
  const category = (params.get("category") ?? "") as DocCategory | "";
  const course = params.get("course") ?? "";
  const sort = (params.get("sort") ?? "recent") as Sort;

  // The listings below are the member's *search results* — they only load
  // while an actual search/filter is active. With nothing typed, the page
  // shows the previous-search history instead of stale documents.
  const hasActiveSearch = !!(q.trim() || category || course);
  const docs = usePersistentQuery(
    api.documents.listDocuments,
    hasActiveSearch
      ? {
          q: q || undefined,
          category: category || undefined,
          course: course || undefined,
          sort,
          limit: 60,
        }
      : "skip",
    "search-results",
  );

  // Admin catalogue first, classic defaults after (flexible by design).
  const adminCourses = useQuery(api.courses.listCourses);
  const allCourses = useMemo(() => {
    const fromAdmin = (adminCourses ?? []).map((c) => c.name);
    const merged = [...fromAdmin];
    for (const c of COURSES) if (!merged.includes(c)) merged.push(c);
    return merged;
  }, [adminCourses]);

  const update = (patch: Record<string, string>) => {
    const next = new URLSearchParams(params);
    for (const [k, v] of Object.entries(patch)) {
      if (v) next.set(k, v);
      else next.delete(k);
    }
    setParams(next, { replace: true });
  };

  // Remember each search as it happens (most recent first, deduped).
  const [history, setHistory] = useState<SearchHistoryItem[]>(loadHistory);
  const searchKey = hasActiveSearch ? historyKeyOf({ q, category, course }) : null;
  const [syncedSearchKey, setSyncedSearchKey] = useState<string | null>(searchKey);
  if (searchKey && searchKey !== syncedSearchKey) {
    // Guarded render-phase adjustment — the project's sanctioned pattern.
    setSyncedSearchKey(searchKey);
    setHistory((prev) => {
      if (prev[0] && historyKeyOf(prev[0]) === searchKey) return prev;
      const rest = prev.filter((h) => historyKeyOf(h) !== searchKey);
      return [
        { q: q.trim(), category, course, at: Date.now() },
        ...rest,
      ].slice(0, HISTORY_MAX);
    });
  }
  // Persist to the device (external write only — no state churn).
  useEffect(() => {
    saveHistory(history);
  }, [history]);

  const removeHistoryItem = (item: SearchHistoryItem) => {
    setHistory((prev) => prev.filter((h) => historyKeyOf(h) !== historyKeyOf(item)));
  };
  const clearHistory = () => setHistory([]);

  return (
    <div className="flex flex-col gap-6">
      <header>
        <p className="annotation text-xl text-muted-foreground">Academix</p>
        <h1 className="font-serif text-3xl font-bold tracking-tight">Search the hub</h1>
        <p className="mt-1 text-sm text-muted-foreground">
          Every approved past paper, lecture note and reference book at KIUT.
        </p>
      </header>

      {/* MagnifyingGlass bar */}
      <form
        onSubmit={(e) => {
          e.preventDefault();
          const value = new FormData(e.currentTarget).get("q") as string;
          update({ q: value.trim() });
        }}
        className="flex items-center gap-2"
      >
        <div className="nexus-ico-host relative flex-1">
          <NexusIcon name="search" size={18} className="absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground" />
          <SearchInput initial={q} placeholders={placeholders} />
        </div>
        <Button type="submit">Search</Button>
      </form>

      {/* Filters */}
      <div className="flex flex-col gap-3">
        <div className="flex flex-wrap items-center gap-1.5">
          <span className="mr-1 flex items-center gap-1.5 text-xs font-semibold uppercase tracking-widest text-muted-foreground">
            <FadersHorizontal className="size-3.5" /> Type
          </span>
          <FilterChip active={!category} label="All" onClick={() => update({ category: "" })} />
          {CATEGORIES.map((c) => (
            <FilterChip
              key={c.value}
              active={category === c.value}
              label={c.label}
              onClick={() => update({ category: c.value })}
            />
          ))}
        </div>
        <div className="flex flex-wrap items-center gap-3">
          <Select
            value={course || "__all"}
            onValueChange={(v) => update({ course: v === "__all" ? "" : v })}
          >
            <SelectTrigger className="w-full sm:w-64">
              <SelectValue placeholder="All programmes" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="__all">All programmes</SelectItem>
              {allCourses.map((c) => (
                <SelectItem key={c} value={c}>
                  {c}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          <Select value={sort} onValueChange={(v) => update({ sort: v })}>
            <SelectTrigger className="w-full sm:w-44">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {SORTS.map((s) => (
                <SelectItem key={s.value} value={s.value}>
                  {s.label}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          {(q || category || course) && (
            <Button variant="ghost" size="sm" onClick={() => update({ q: "", category: "", course: "" })}>
              Clear filters
            </Button>
          )}
        </div>
      </div>

      {/* Previous searches — the member's own history, one tap to re-run */}
      {history.length > 0 && (
        <section>
          <div className="mb-2 flex items-center justify-between">
            <p className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-widest text-muted-foreground">
              <ClockCounterClockwise className="size-3.5" /> Previous searches
            </p>
            <button
              type="button"
              onClick={clearHistory}
              className="text-xs font-medium text-muted-foreground transition-colors hover:text-foreground"
            >
              Clear
            </button>
          </div>
          <div className="flex flex-wrap gap-2">
            {history.map((h) => {
              const cat = CATEGORIES.find((c) => c.value === h.category)?.label;
              return (
                <span
                  key={historyKeyOf(h)}
                  className="inline-flex items-center overflow-hidden rounded-full border border-border bg-card text-xs"
                >
                  <button
                    type="button"
                    onClick={() =>
                      update({ q: h.q, category: h.category, course: h.course })
                    }
                    className="flex items-center gap-1.5 px-3 py-1.5 transition-colors hover:bg-muted"
                  >
                    <MagnifyingGlass className="size-3 text-muted-foreground" />
                    <span className="font-medium text-foreground">{h.q || "All documents"}</span>
                    {cat && <span className="text-muted-foreground">· {cat}</span>}
                    {h.course && <span className="text-muted-foreground">· {h.course}</span>}
                  </button>
                  <button
                    type="button"
                    aria-label={`Remove “${h.q || "All documents"}” from history`}
                    onClick={() => removeHistoryItem(h)}
                    className="px-2 py-1.5 text-muted-foreground transition-colors hover:text-destructive"
                  >
                    <X className="size-3" />
                  </button>
                </span>
              );
            })}
          </div>
        </section>
      )}

      {/* Results — only the documents the member actually searched for */}
      {!hasActiveSearch ? (
        <div className="paper-card flex flex-col items-center gap-3 rounded-xl border-dashed px-6 py-14 text-center">
          <FileMagnifyingGlass className="size-10 text-muted-foreground" />
          <h2 className="font-serif text-xl font-semibold">Search the hub</h2>
          <p className="max-w-sm text-sm leading-6 text-muted-foreground">
            Type above — a course code, a book description, a lecturer&apos;s name —  Your searches are kept under “Previous searches” so you can return to them in one tap.
          </p>
        </div>
      ) : !docs ? (
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-3 2xl:grid-cols-4">
          {Array.from({ length: 8 }).map((_, i) => (
            <DocCardSkeleton key={i} />
          ))}
        </div>
      ) : docs.length === 0 ? (
        <div className="paper-card flex flex-col items-center gap-3 rounded-xl border-dashed px-6 py-16 text-center">
          <FileMagnifyingGlass className="size-10 text-muted-foreground" />
          <h2 className="font-serif text-xl font-semibold">Nothing found</h2>
          <p className="max-w-sm text-sm leading-6 text-muted-foreground">
            No approved documents match your search yet. Try different keywords,
            or be the hero and upload it yourself.
          </p>
          <Button onClick={() => navigate("/upload")} className="mt-2">
            Upload it
          </Button>
        </div>
      ) : (
        <>
          <p className="text-sm text-muted-foreground">
            {docs.length} document{docs.length === 1 ? "" : "s"} found
          </p>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-3 2xl:grid-cols-4">
            {docs.map((doc) => (
              <DocumentCard key={doc._id} doc={doc} />
            ))}
          </div>
        </>
      )}
    </div>
  );
}

/**
 * The search text box. `initial` is the live URL query: picking a chip from
 * "Previous searches" (or navigating Back/Forward) rewrites the URL, and the
 * box mirrors it. Tracking the last mirrored URL value keeps typing safe:
 * the URL legitimately differs from the box while typing (results refresh
 * on submit), so syncing on that difference would wipe every keystroke.
 */
function SearchInput({
  initial,
  placeholders,
}: {
  initial: string;
  placeholders: string[];
}) {
  const [typed, setTyped] = useState(initial);
  const [mirrored, setMirrored] = useState(initial);
  if (mirrored !== initial) {
    // Guarded render-phase adjustment — the project's sanctioned pattern for
    // state derived from props (same as syncedSearchKey in this file).
    setMirrored(initial);
    setTyped(initial);
  }
  return (
    <div className="relative flex-1">
      <Input
        name="q"
        value={typed}
        onChange={(e) => setTyped(e.target.value)}
        placeholder=" "
        aria-label={placeholders[0]}
        className="peer pl-9"
      />
      {/* Rotating personalized placeholder — hidden while typing. */}
      {!typed && (
        <RotatingPlaceholder
          placeholders={placeholders}
          className="pointer-events-none absolute inset-y-0 left-9 right-10 flex items-center overflow-hidden"
        />
      )}
    </div>
  );
}

function FilterChip({
  active,
  label,
  onClick,
}: {
  active: boolean;
  label: string;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={cn(
        "rounded-full border px-3 py-1.5 text-xs font-medium transition-colors",
        active
          ? "border-primary bg-primary text-primary-foreground"
          : "border-border bg-card text-muted-foreground hover:border-ring hover:text-foreground",
      )}
    >
      {label}
    </button>
  );
}