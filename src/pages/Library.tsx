import { BadgeChip } from "@/components/BadgeChip";
import { Button } from "@/components/ui/button";
import { Empty, EmptyDescription, EmptyHeader, EmptyMedia, EmptyTitle } from "@/components/ui/empty";
import { Skeleton } from "@/components/ui/skeleton";
import { api } from "@/convex/_generated/api";
import { useAuth } from "@/hooks/use-auth";
import { useOnline } from "@/hooks/use-online";
import { usePersistentQuery } from "@/hooks/use-persistent-query";
import { useCourseCodes } from "@/hooks/use-course-codes";
import { categoryMeta, formatBytes, timeAgo } from "@/lib/constants";
import { cacheDocOffline, dropDocOffline, isCachedOffline } from "@/lib/offline";
import { useMutation } from "convex/react";
import { motion } from "framer-motion";
import {
  BookmarkSimple,
  Books,
  CloudArrowDown,
  ArrowSquareOut,
  CircleNotch,
  Trash,
  WifiSlash,
} from "@phosphor-icons/react";
import { useCallback, useEffect, useState } from "react";
import { useNavigate } from "react-router";
import { toast } from "sonner";

export default function Library() {
  const { user } = useAuth();
  const online = useOnline();
  const library = usePersistentQuery(
    api.saved.myLibrary,
    {},
    `library:${user?._id ?? "none"}`,
  );
  const unsaveDocument = useMutation(api.saved.unsaveDocument);
  const { labels: courseLabels } = useCourseCodes();
  const navigate = useNavigate();

  const [offline, setOffline] = useState<Set<string>>(new Set());
  const [checking, setChecking] = useState(true);

  useEffect(() => {
    let alive = true;
    (async () => {
      if (!library) return;
      const cached: string[] = [];
      for (const doc of library) {
        if (doc.storageUrl && (await isCachedOffline(doc.storageUrl))) cached.push(doc.storageUrl);
      }
      if (alive) {
        setOffline(new Set(cached));
        setChecking(false);
      }
    })();
    return () => {
      alive = false;
    };
  }, [library]);

  const saveOffline = useCallback(
    async (url: string, title: string) => {
      if (!online) {
        toast.error("You need a connection to save new files", {
          description: "Files already saved for offline stay readable.",
        });
        return;
      }
      toast.loading(`Saving “${title}” for offline…`, { id: "offline-save" });
      const ok = await cacheDocOffline(url);
      toast.dismiss("offline-save");
      if (ok) {
        setOffline((prev) => new Set(prev).add(url));
        toast.success("Saved for offline", {
          description: "You can read it later with zero data.",
        });
      } else {
        toast.error("Could not save offline", {
          description: "Check your connection and try again.",
        });
      }
    },
    [online],
  );

  const handleUnsave = async (docId: string, url: string | null) => {
    if (!online) {
      toast.error("You need a connection to remove saved files");
      return;
    }
    await unsaveDocument({ documentId: docId as never });
    if (url) await dropDocOffline(url);
    toast.success("Removed from your library");
  };

  return (
    <div className="flex flex-col gap-6">
      <header>
        <p className="annotation text-xl text-muted-foreground">Saved for later</p>
        <h1 className="font-serif text-3xl font-bold tracking-tight">My Library</h1>
        <p className="mt-1 text-sm leading-6 text-muted-foreground">
          Your personal study shelf. Save a file offline once — on campus, on
          Wi-Fi — and read it anytime, even with zero megabytes left.
        </p>
      </header>

      {!library ? (
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-3">
          {Array.from({ length: 3 }).map((_, i) => (
            <div key={i} className="paper-card rounded-xl p-4">
              <Skeleton className="h-5 w-24" />
              <Skeleton className="mt-3 h-4 w-full" />
              <Skeleton className="mt-2 h-4 w-2/3" />
              <Skeleton className="mt-4 h-8 w-full" />
            </div>
          ))}
        </div>
      ) : library.length === 0 ? (
        <Empty className="paper-card rounded-2xl">
          <EmptyMedia variant="icon" className="!size-12 rounded-xl">
            <Books className="!size-6" weight="duotone" />
          </EmptyMedia>
          <EmptyHeader>
            <EmptyTitle>Your shelf is empty</EmptyTitle>
            <EmptyDescription>
              When you find a past paper or notes you like, hit “Save to my
              library” and it will live here — ready to be saved offline for
              those no-data days.
            </EmptyDescription>
          </EmptyHeader>
          <Button onClick={() => navigate("/search")}>
            <BookmarkSimple className="mr-2 size-4" weight="duotone" /> Find something to study
          </Button>
        </Empty>
      ) : (
        <div className="flex flex-col gap-3">
          {library.map((doc, i) => {
            const meta = categoryMeta(doc.category);
            const Icon = meta.icon;
            const isOffline = doc.storageUrl ? offline.has(doc.storageUrl) : false;
            return (
              <motion.div
                key={doc._id}
                initial={{ opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ delay: i * 0.04 }}
                className="paper-card flex flex-col gap-4 rounded-xl p-4 sm:flex-row sm:items-center"
              >
                <span
                  className="flex size-11 shrink-0 items-center justify-center rounded-xl"
                  style={{
                    backgroundColor: `color-mix(in srgb, ${meta.color} 14%, transparent)`,
                    color: meta.color,
                  }}
                >
                  <Icon className="size-5" />
                </span>

                <div className="min-w-0 flex-1">
                  <p className="line-clamp-1 font-serif text-base font-semibold">{doc.title}</p>
                  <p className="mt-0.5 line-clamp-1 text-xs text-muted-foreground">
                    {courseLabels(
                      (doc as { courseIds?: string[] }).courseIds?.length
                        ? (doc as { courseIds: string[] }).courseIds
                        : [doc.course],
                    ).join(" · ")}{" "}
                    · {formatBytes(doc.fileSize)} · saved {timeAgo(doc.savedAt)}
                  </p>
                  <div className="mt-1.5 flex flex-wrap items-center gap-2">
                    {doc.uploader && (
                      <span className="text-xs text-muted-foreground">
                        by <span className="font-medium text-foreground">{doc.uploader.name}</span>
                      </span>
                    )}
                    {doc.uploader && <BadgeChip badge={doc.uploader.badge} />}
                    {isOffline ? (
                      <span className="inline-flex items-center gap-1 rounded-full bg-emerald-100 px-2 py-0.5 text-[11px] font-semibold text-emerald-800 dark:bg-emerald-500/15 dark:text-emerald-300">
                        <WifiSlash className="size-3" weight="duotone" /> Available offline
                      </span>
                    ) : (
                      <span className="inline-flex items-center gap-1 rounded-full bg-muted px-2 py-0.5 text-[11px] font-medium text-muted-foreground">
                        <CloudArrowDown className="size-3" weight="duotone" /> Online only
                      </span>
                    )}
                  </div>
                </div>

                <div className="flex shrink-0 flex-wrap items-center gap-2">
                  {doc.storageUrl &&
                    (isOffline ? (
                      <Button variant="outline" size="sm" disabled={checking}>
                        <WifiSlash className="mr-1.5 size-3.5" weight="duotone" /> Offline saved
                      </Button>
                    ) : (
                      <Button
                        variant="outline"
                        size="sm"
                        onClick={() => saveOffline(doc.storageUrl!, doc.title)}
                      >
                        <CloudArrowDown className="mr-1.5 size-3.5" weight="duotone" /> Save offline
                      </Button>
                    ))}
                  <Button size="sm" onClick={() => navigate(`/doc/${doc._id}`)}>
                    <ArrowSquareOut className="mr-1.5 size-3.5" weight="duotone" /> Open
                  </Button>
                  <Button
                    variant="ghost"
                    size="icon"
                    className="text-muted-foreground hover:text-destructive"
                    onClick={() => handleUnsave(doc._id, doc.storageUrl)}
                  >
                    <Trash className="size-4" weight="duotone" />
                  </Button>
                </div>
              </motion.div>
            );
          })}
        </div>
      )}

      {checking && library && library.length > 0 && (
        <p className="flex items-center gap-2 text-xs text-muted-foreground">
          <CircleNotch className="size-3 animate-spin" /> Checking offline availability…
        </p>
      )}
    </div>
  );
}