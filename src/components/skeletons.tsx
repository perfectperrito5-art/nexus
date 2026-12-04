import { Skeleton } from "@/components/ui/skeleton";
import { cn } from "@/lib/utils";

/** Full-page skeleton: chapter header + a grid of document cards. */
export function PageSkeleton({ cards = 6 }: { cards?: number }) {
  return (
    <div className="space-y-6">
      <div className="space-y-2">
        <Skeleton className="h-3 w-28" />
        <Skeleton className="h-8 w-64" />
      </div>
      <DocGridSkeleton cards={cards} />
    </div>
  );
}

/** Grid of document-card-shaped placeholders. */
export function DocGridSkeleton({ cards = 6 }: { cards?: number }) {
  return (
    <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-3">
      {Array.from({ length: cards }).map((_, i) => (
        <DocCardSkeleton key={i} />
      ))}
    </div>
  );
}

/** One document-card-shaped placeholder: the grid card's own silhouette (the
    category tab, title, description, catalogue line and meta), so a loading
    grid does not reflow into a different shape when the results arrive. */
export function DocCardSkeleton() {
  return (
    <div className="paper-card h-full overflow-hidden p-0">
      <div className="card-tab opacity-40" />
      <div className="flex flex-col px-4 pb-4 pt-4">
        <Skeleton className="h-5 w-4/5" />
        <Skeleton className="mt-1.5 h-4 w-full" />
        <Skeleton className="mt-1.5 h-4 w-2/3" />
        <Skeleton className="mt-3 h-3 w-1/2" />
        <Skeleton className="mt-3 h-3 w-2/3" />
      </div>
    </div>
  );
}

/** One row-card placeholder: the same silhouette as DocumentCard's `row`
    arrangement (Library and My uploads). */
export function DocRowSkeleton() {
  return (
    <div className="paper-card flex flex-col gap-3 p-4 sm:flex-row sm:items-center sm:gap-4 sm:px-5 lg:px-6">
      <Skeleton className="size-7 shrink-0 rounded-[10px]" />
      <div className="min-w-0 flex-1">
        <Skeleton className="h-5 w-2/3" />
        <Skeleton className="mt-1.5 h-3.5 w-1/2" />
        <Skeleton className="mt-2 h-3 w-1/3" />
      </div>
      <Skeleton className="h-8 w-28 rounded-[10px]" />
    </div>
  );
}

/** A profile page skeleton: avatar block + form fields. */
export function ProfileSkeleton() {
  return (
    <div className="space-y-6">
      <div className="space-y-2">
        <Skeleton className="h-3 w-24" />
        <Skeleton className="h-8 w-56" />
      </div>
      <div className="paper-card flex items-center gap-4 p-6">
        <Skeleton className="size-16 rounded-full" />
        <div className="flex-1 space-y-2">
          <Skeleton className="h-5 w-40" />
          <Skeleton className="h-3 w-56" />
        </div>
      </div>
      <div className="paper-card space-y-4 p-6">
        {Array.from({ length: 4 }).map((_, i) => (
          <div key={i} className="space-y-2">
            <Skeleton className="h-3 w-24" />
            <Skeleton className="h-10 w-full rounded-[10px_10px_6px_6px]" />
          </div>
        ))}
      </div>
    </div>
  );
}

/** Stat tiles + table rows — the admin panel's shape. */
export function AdminSkeleton() {
  return (
    <div className="space-y-6">
      <div className="space-y-2">
        <Skeleton className="h-3 w-24" />
        <Skeleton className="h-8 w-64" />
      </div>
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        {Array.from({ length: 4 }).map((_, i) => (
          <div key={i} className="paper-card p-4">
            <Skeleton className="h-3 w-16" />
            <Skeleton className="mt-3 h-7 w-12" />
          </div>
        ))}
      </div>
      <div className="paper-card space-y-3 p-4">
        {Array.from({ length: 5 }).map((_, i) => (
          <div key={i} className="flex items-center gap-3">
            <Skeleton className="size-9 rounded-full" />
            <Skeleton className="h-4 flex-1" style={{ maxWidth: `${70 - i * 8}%` }} />
          </div>
        ))}
      </div>
    </div>
  );
}

/** Viewer skeleton: large reader pane + slim metadata rail. */
export function ViewerSkeleton() {
  return (
    <div className="grid gap-4 lg:grid-cols-[1fr_300px]">
      <Skeleton className="paper-card h-72" />
      <div className="paper-card space-y-3 p-4">
        <Skeleton className="h-5 w-3/4" />
        <Skeleton className="h-3 w-full" />
        <Skeleton className="h-3 w-5/6" />
        <Skeleton className="mt-4 h-9 w-full rounded-[10px_10px_6px_6px]" />
      </div>
    </div>
  );
}

/** Centered full-page fallback with the paper-card feel. */
export function CenteredSkeleton({ className }: { className?: string }) {
  return (
    <div className={cn("flex min-h-64 items-center justify-center", className)}>
      <div className="flex flex-col items-center gap-3">
        <Skeleton className="h-3 w-32" />
        <Skeleton className="h-6 w-48" />
      </div>
    </div>
  );
}
