import { DocumentCard } from "@/components/DocumentCard";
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
import { FileSearch, Search as SearchIcon, SlidersHorizontal } from "lucide-react";
import { useQuery } from "convex/react";
import { useMemo } from "react";
import { useNavigate, useSearchParams } from "react-router";
import { cn } from "@/lib/utils";

type Sort = "recent" | "popular" | "most-saved";

const SORTS: { value: Sort; label: string }[] = [
  { value: "recent", label: "Most recent" },
  { value: "popular", label: "Most viewed" },
  { value: "most-saved", label: "Most saved" },
];

export default function Search() {
  const navigate = useNavigate();
  const [params, setParams] = useSearchParams();
  const q = params.get("q") ?? "";
  const category = (params.get("category") ?? "") as DocCategory | "";
  const course = params.get("course") ?? "";
  const sort = (params.get("sort") ?? "recent") as Sort;

  const docs = usePersistentQuery(
    api.documents.listDocuments,
    {
      q: q || undefined,
      category: category || undefined,
      course: course || undefined,
      sort,
      limit: 60,
    },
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

  return (
    <div className="flex flex-col gap-6">
      <header>
        <p className="annotation text-xl text-muted-foreground">Academix</p>
        <h1 className="font-serif text-3xl font-bold tracking-tight">Search the hub</h1>
        <p className="mt-1 text-sm text-muted-foreground">
          Every approved past paper, lecture note and reference book at KIUT.
        </p>
      </header>

      {/* Search bar */}
      <form
        onSubmit={(e) => {
          e.preventDefault();
          const value = new FormData(e.currentTarget).get("q") as string;
          update({ q: value.trim() });
        }}
        className="flex items-center gap-2"
      >
        <div className="relative flex-1">
          <SearchIcon className="absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
          <Input
            name="q"
            defaultValue={q}
            placeholder="Try “DBMS past paper” or “Calculus notes”…"
            className="pl-9"
          />
        </div>
        <Button type="submit">Search</Button>
      </form>

      {/* Filters */}
      <div className="flex flex-col gap-3">
        <div className="flex flex-wrap items-center gap-1.5">
          <span className="mr-1 flex items-center gap-1.5 text-xs font-semibold uppercase tracking-widest text-muted-foreground">
            <SlidersHorizontal className="size-3.5" /> Type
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

      {/* Results */}
      {!docs ? (
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-3">
          {Array.from({ length: 6 }).map((_, i) => (
            <div key={i} className="paper-card rounded-xl p-4">
              <Skeleton className="h-5 w-24" />
              <Skeleton className="mt-3 h-4 w-full" />
              <Skeleton className="mt-2 h-4 w-2/3" />
            </div>
          ))}
        </div>
      ) : docs.length === 0 ? (
        <div className="paper-card flex flex-col items-center gap-3 rounded-xl border-dashed px-6 py-16 text-center">
          <FileSearch className="size-10 text-muted-foreground" />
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
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-3">
            {docs.map((doc) => (
              <DocumentCard key={doc._id} doc={doc} />
            ))}
          </div>
        </>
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