import { BadgeChip } from "@/components/BadgeChip";
import { NexusIcon } from "@/components/icons/NexusIcon";
import { Button } from "@/components/ui/button";
import { Empty, EmptyDescription, EmptyHeader, EmptyMedia, EmptyTitle } from "@/components/ui/empty";
import { Skeleton } from "@/components/ui/skeleton";
import { api } from "@/convex/_generated/api";
import { useAuth } from "@/hooks/use-auth";
import { usePersistentQuery } from "@/hooks/use-persistent-query";
import { useOnline } from "@/hooks/use-online";
import { useCourseCodes } from "@/hooks/use-course-codes";
import { categoryMeta, formatBytes, timeAgo } from "@/lib/constants";
import { areDocUrlsCached, dropDocUrls } from "@/lib/offline";
import { useMutation } from "convex/react";
import { motion } from "framer-motion";
import { BookmarkSimple } from "@phosphor-icons/react/dist/csr/BookmarkSimple";
import { CloudArrowDown } from "@phosphor-icons/react/dist/csr/CloudArrowDown";
import { ArrowSquareOut } from "@phosphor-icons/react/dist/csr/ArrowSquareOut";
import { Books } from "@phosphor-icons/react/dist/csr/Books";
import { CircleNotch } from "@phosphor-icons/react/dist/csr/CircleNotch";
import { WifiSlash } from "@phosphor-icons/react/dist/csr/WifiSlash";
import { Trash } from "@phosphor-icons/react/dist/csr/Trash";
import { useEffect, useState } from "react";
import { useNavigate } from "react-router";
import { toast } from "sonner";

export default function LibraryPage() {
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
    if (!library) {
      setChecking(false);
      return;
    }

    setChecking(library.length > 0);
    setOffline(new Set());

    (async () => {
      // Check visible shelf entries first, then continue in small background
      // batches. The list itself is already rendered from its local snapshot;
      // cache discovery must never hold the whole shelf behind a spinner.
      const batchSize = 8;
      for (let i = 0; i < library.length; i += batchSize) {
        const batch = library.slice(i, i + batchSize);
        const results = await Promise.all(
          batch.map(async (doc) => {
            const urls = doc.presentationPdfUrl
              ? [doc.presentationPdfUrl]
              : Array.isArray(doc.pageUrls) && doc.pageUrls.length > 0
                ? doc.pageUrls
                : doc.storageUrl
                  ? [doc.storageUrl]
                  : [];
            return urls.length > 0 && (await areDocUrlsCached(urls)) ? doc._id : null;
          }),
        );
        if (!alive) return;

        const cachedIds = results.filter((id): id is string => id !== null);
        if (cachedIds.length > 0) {
          setOffline((current) => new Set([...current, ...cachedIds]));
        }

        // Stop showing the checking indicator after the first visible batch;
        // the remaining entries are verified without blocking interaction.
        if (i === 0) setChecking(false);
        if (i + batchSize < library.length) {
          await new Promise((resolve) => window.setTimeout(resolve, 40));
        }
      }
      if (alive) setChecking(false);
    })();

    return () => {
      alive = false;
    };
  }, [library]);

  const handleUnsave = async (docId: string, urls: string[]) => {
    if (!online) {
      toast.error("You need a connection to remove saved files");
      return;
    }
    await unsaveDocument({ documentId: docId as never });
    await dropDocUrls(urls);
    setOffline((prev) => {
      const next = new Set(prev);
      next.delete(docId);
      return next;
    });
    toast.success("Removed from your library");
  };

  return (
    <div className="flex flex-col gap-6">
      <header>
        <p className="annotation text-xl text-muted-foreground">Saved for later</p>
        <h1 className="font-serif text-3xl font-bold tracking-tight">My Books</h1>
        {/*<p className="mt-1 text-sm leading-6 text-muted-foreground">
          Your personal study shelf : When Online, Save a file offline once : and read it anytime, even with zero megabytes left.
        </p>*/}
      </header>

      {!library ? (
        <div className="flex flex-col gap-4">
          {Array.from({ length: 4 }).map((_, i) => (
            <div key={i} className="paper-card flex flex-col gap-4 p-4 sm:flex-row sm:items-center">
              <Skeleton className="size-7 shrink-0 rounded-lg" />
              <div className="min-w-0 flex-1">
                <Skeleton className="h-5 w-2/3" />
                <Skeleton className="mt-2 h-4 w-1/2" />
                <Skeleton className="mt-2 h-4 w-1/3" />
              </div>
              <Skeleton className="h-8 w-40 rounded-lg" />
            </div>
          ))}
        </div>
      ) : library.length === 0 ? (
        <Empty className="paper-card paper-card-dashed">
          <EmptyMedia variant="icon" className="!size-auto rounded-none bg-transparent">
            <Books className="!size-10 text-primary" weight="duotone" />
          </EmptyMedia>
          <EmptyHeader>
            <EmptyTitle>Your shelf is empty</EmptyTitle>
            <EmptyDescription>
              All your Academics live here : ready to be learnt.
            </EmptyDescription>
          </EmptyHeader>
          <Button onClick={() => navigate("/search")}>
            <BookmarkSimple className="mr-2 size-4" /> Find something to study
          </Button>
        </Empty>
      ) : (
        <div className="flex flex-col gap-4">
          {library.map((doc, i) => {
            const meta = categoryMeta(doc.category);
            const offlineUrls = doc.presentationPdfUrl
              ? [doc.presentationPdfUrl]
              : Array.isArray(doc.pageUrls) && doc.pageUrls.length > 0
                ? doc.pageUrls
                : doc.storageUrl
                  ? [doc.storageUrl]
                  : [];
            const isOffline = offline.has(doc._id);
            return (
              <motion.div
                key={doc._id}
                initial={{ opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ delay: i * 0.04 }}
                className="paper-card arch-hover flex flex-col gap-4 p-4 sm:flex-row sm:items-center sm:px-5 sm:py-4 lg:px-6"
              >
                <span
                  className="nexus-ico-host inline-block shrink-0"
                  style={{ color: meta.color }}
                >
                  <NexusIcon name={meta.nexusIcon} size={28} />
                </span>

                <div className="min-w-0 flex-1">
                  <p className="line-clamp-1 font-serif text-base font-semibold">{doc.title}</p>
                  <div className="mt-1.5 flex flex-wrap items-center gap-2">
                    {doc.uploader && (
                      <span className="text-xs text-muted-foreground">
                        by <span className="font-medium text-foreground">{doc.uploader.name}</span>
                      </span>
                    )}
                    {doc.uploader && <BadgeChip badge={doc.uploader.badge} />}
                    {isOffline ? (
                      <span className="inline-flex items-center gap-1 rounded-full bg-emerald-100 px-2 py-0.5 text-[11px] font-semibold text-emerald-800 dark:bg-emerald-500/15 dark:text-emerald-300">
                        <WifiSlash className="size-3" /> Available offline
                      </span>
                    ) : (
                      <span className="inline-flex items-center gap-1 rounded-full bg-muted px-2 py-0.5 text-[11px] font-medium text-muted-foreground">
                        <CloudArrowDown className="size-3" /> Not cached on this device · open to prepare
                      </span>
                    )}
                  </div>
                  <p className="mt-0.5 line-clamp-1 text-xs text-muted-foreground">
                    {courseLabels(
                      (doc as { courseIds?: string[] }).courseIds?.length
                        ? (doc as { courseIds: string[] }).courseIds
                        : [doc.course],
                    ).join(" · ")}{" "}
                    · {formatBytes(doc.fileSize)} · saved {timeAgo(doc.savedAt)}
                  </p>
                
                </div>

                <div className="flex shrink-0 flex-wrap items-center gap-2">
                  <Button size="sm" onClick={() => navigate(`/doc/${doc._id}`)}>
                    <ArrowSquareOut className="mr-1.5 size-3.5" /> Open
                  </Button>
                  <Button
                    variant="ghost"
                    size="icon"
                    className="text-muted-foreground hover:text-destructive"
                    onClick={() => handleUnsave(doc._id, offlineUrls)}
                  >
                    <Trash className="size-4" />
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