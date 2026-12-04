import { DocumentCard } from "@/components/DocumentCard";
import { DocRowSkeleton } from "@/components/skeletons";
import { Button } from "@/components/ui/button";
import { Empty, EmptyDescription, EmptyHeader, EmptyMedia, EmptyTitle } from "@/components/ui/empty";
import { api } from "@/convex/_generated/api";
import { useAuth } from "@/hooks/use-auth";
import { usePersistentQuery } from "@/hooks/use-persistent-query";
import { useOnline } from "@/hooks/use-online";
import { timeAgo } from "@/lib/constants";
import { areDocUrlsCached, dropDocUrls } from "@/lib/offline";
import type { DocumentRow } from "@/lib/types";
import { useMutation } from "convex/react";
import { motion } from "framer-motion";
import { BookmarkSimple } from "@phosphor-icons/react/dist/csr/BookmarkSimple";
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

        const cachedIds = results.filter((id) => id !== null);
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
            <DocRowSkeleton key={i} />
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
              >
                <DocumentCard
                  doc={doc as DocumentRow}
                  variant="row"
                  // Only the good news is a chip: a per-row "not cached" pill
                  // read as an error on every shelf entry. The footnote below
                  // covers discovery instead.
                  aside={
                    isOffline ? (
                      <span className="inline-flex items-center gap-1 rounded-full bg-emerald-100 px-2 py-0.5 text-[11px] font-semibold text-emerald-800 dark:bg-emerald-500/15 dark:text-emerald-300">
                        <WifiSlash className="size-3" /> Available offline
                      </span>
                    ) : null
                  }
                  metaSuffix={<>saved {timeAgo(doc.savedAt)}</>}
                  actions={
                    <>
                      <Button size="sm" onClick={() => navigate(`/doc/${doc._id}`)}>
                        <ArrowSquareOut className="mr-1.5 size-3.5" /> Open
                      </Button>
                      <Button
                        variant="ghost"
                        size="icon"
                        className="text-muted-foreground hover:text-destructive"
                        aria-label={`Remove ${doc.title} from your library`}
                        onClick={() => handleUnsave(doc._id, offlineUrls)}
                      >
                        <Trash className="size-4" />
                      </Button>
                    </>
                  }
                />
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
