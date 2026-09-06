import { BadgeChip } from "@/components/BadgeChip";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { AnnotationsPanel } from "@/components/study/AnnotationsPanel";
import { PaywallCard } from "@/components/study/PaywallCard";
import { PdfReader } from "@/components/study/PdfReader";
import { TextReader } from "@/components/study/TextReader";
import { useAnnotations } from "@/components/study/use-annotations";
import { api } from "@/convex/_generated/api";
import { useAuth } from "@/hooks/use-auth";
import { useOnline } from "@/hooks/use-online";
import { usePersistentQuery } from "@/hooks/use-persistent-query";
import { useCourseCodes } from "@/hooks/use-course-codes";
import { categoryMeta, formatBytes, timeAgo } from "@/lib/constants";
import {
  cacheDocOffline,
  getCachedBlobUrl,
  getDataSnapshot,
  isCachedOffline,
} from "@/lib/offline";
import { useMutation } from "convex/react";
import {
  AlertCircle,
  ArrowLeft,
  BookMarked,
  DownloadCloud,
  Eye,
  FileText,
  Loader2,
  Share2,
  WifiOff,
} from "lucide-react";
import { useEffect, useMemo, useRef, useState } from "react";
import { useNavigate, useParams, useSearchParams } from "react-router";
import { toast } from "sonner";
import { shareNexus } from "@/lib/share";

const PREVIEWABLE = new Set([
  "application/pdf",
  "text/plain",
  "text/markdown",
]);

const DOC_CACHE = "nexus-docs-v1";

/** Grab the document bytes, preferring the member's offline cache. */
async function fetchDocBlob(storageUrl: string): Promise<Blob> {
  if (typeof caches !== "undefined") {
    try {
      const cache = await caches.open(DOC_CACHE);
      const cached = await cache.match(storageUrl);
      if (cached) return await cached.blob();
    } catch {
      // fall through to the network
    }
  }
  const res = await fetch(storageUrl);
  if (!res.ok) throw new Error("Could not load the document");
  return await res.blob();
}

export default function DocumentViewer() {
  const { id } = useParams<{ id: string }>();
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();
  const initialPage = Math.max(1, parseInt(searchParams.get("page") ?? "1", 10) || 1);
  const { user } = useAuth();
  const online = useOnline();
  const docRaw = usePersistentQuery(api.documents.getDocument, { id: id as never }, `doc:${id}`);
  // Offline fallback: if the member opens a file straight from My Library
  // (without ever viewing it online), rebuild its page from the library
  // snapshot so the cached blob can still be read. The lookup runs once per
  // (member, document) pair via a guarded render-phase adjustment — state
  // derived from the query result, without setting state inside an effect.
  const [fallbackDoc, setFallbackDoc] = useState<NonNullable<typeof docRaw> | null>(null);
  const [fallbackKey, setFallbackKey] = useState<string | null>(null);
  const wantFallback = !docRaw && !online && !!id && !!user?._id;
  const fallbackKeyNow = wantFallback && id && user?._id ? `${user._id}::${id}` : null;
  if (fallbackKeyNow !== fallbackKey) {
    setFallbackKey(fallbackKeyNow);
    if (fallbackKeyNow && user?._id) {
      const rows = getDataSnapshot<Array<Record<string, unknown>>>(`library:${user._id}`);
      const row = rows?.find((r) => r._id === id);
      setFallbackDoc(row ? (row as unknown as NonNullable<typeof docRaw>) : null);
    } else {
      setFallbackDoc(null);
    }
  }
  const doc = docRaw ?? fallbackDoc;
  const subscription = usePersistentQuery(
    api.payments.mySubscription,
    {},
    `subscription:${user?._id ?? "none"}`,
  );
  const recordView = useMutation(api.documents.recordView);
  const saveDocument = useMutation(api.saved.saveDocument);
  const unsaveDocument = useMutation(api.saved.unsaveDocument);
  const requestAccess = useMutation(api.payments.requestAccess);
  const { labels: courseLabels } = useCourseCodes();

  const [blob, setBlob] = useState<Blob | null>(null);
  const [blobLoading, setBlobLoading] = useState(false);
  const [isOffline, setIsOffline] = useState(false);
  const didRecord = useRef<string | null>(null);

  // Record the open once per document (skip while offline — it needs a connection).
  useEffect(() => {
    if (doc && online && didRecord.current !== doc._id) {
      didRecord.current = doc._id;
      void recordView({ id: doc._id });
    }
  }, [doc, online, recordView]);

  // Load the document bytes (cache-first so offline saves are honoured).
  const previewable = doc != null && PREVIEWABLE.has(doc.fileType);

  // Drop the previous file's bytes the instant the target file changes — a
  // guarded render-phase adjustment, so an old file's page is never shown
  // under a new file's header while the next blob is loading.
  const storageUrl = doc?.storageUrl ?? null;
  const [blobForUrl, setBlobForUrl] = useState<string | null>(storageUrl);
  if (blobForUrl !== storageUrl) {
    setBlobForUrl(storageUrl);
    setBlob(null);
    setBlobLoading(storageUrl !== null && previewable);
  }

  useEffect(() => {
    if (!doc?.storageUrl || !previewable) return;
    let alive = true;
    (async () => {
      try {
        const b = await fetchDocBlob(doc.storageUrl!);
        if (alive) setBlob(b);
      } catch (err) {
        if (alive) {
          console.error(err);
          if (!online) {
            toast.error("This file isn't saved for offline", {
              description:
                "Open it once while online and tap “Save for offline” to read it without data.",
            });
          } else {
            toast.error("Could not load the document", {
              description: "Check your connection and try again.",
            });
          }
        }
      } finally {
        if (alive) setBlobLoading(false);
      }
    })();
    return () => {
      alive = false;
    };
  }, [doc?._id, doc?.storageUrl, previewable, online]);

  // Was this file opened from the offline cache?
  useEffect(() => {
    let alive = true;
    (async () => {
      if (!doc?.storageUrl) return;
      const cached = await isCachedOffline(doc.storageUrl);
      if (alive && cached) {
        const url = await getCachedBlobUrl(doc.storageUrl);
        if (alive && url) setIsOffline(true);
      }
    })();
    return () => {
      alive = false;
    };
  }, [doc?.storageUrl]);

  const handleSaveOffline = async () => {
    if (!doc?.storageUrl) return;
    if (!online) {
      toast.error("You need a connection to save new files", {
        description: "Files already saved for offline stay readable.",
      });
      return;
    }
    toast.loading("Saving for offline…", { id: "offline-save" });
    const ok = await cacheDocOffline(doc.storageUrl);
    toast.dismiss("offline-save");
    if (ok) {
      setIsOffline(true);
      toast.success("Saved for offline — reads with zero data now.");
    } else {
      toast.error("Could not save offline", {
        description: "Check your connection and try again.",
      });
    }
  };

  const handleSave = async () => {
    if (!doc) return;
    if (!online) {
      toast.error("You need a connection to update your library");
      return;
    }
    try {
      if (doc.savedByMe) {
        await unsaveDocument({ documentId: doc._id });
        toast.success("Removed from your library");
      } else {
        await saveDocument({ documentId: doc._id });
        toast.success("Saved to your library", {
          description: "Find it anytime in My Library.",
        });
      }
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Could not update your library");
    }
  };

  const handleShare = async () => {
    if (!doc) return;
    const res = await shareNexus(doc.title, `/doc/${doc._id}`);
    if (res === "shared") {
      toast.success("Shared — friends need a Nexus account to open it");
    } else if (res === "copied") {
      toast.success("Link copied", {
        description: "Friends need a Nexus account to view it.",
      });
    }
  };

  // Monthly pass gate — only when the admin enabled charges.
  const paywall = useMemo(() => {
    if (!subscription?.chargesEnabled) return null;
    if (!user) return null;
    const isStaff = user.role === "admin" || user.role === "superadmin";
    if (isStaff) return null;
    if (doc?.uploader?._id === user._id) return null;
    const status = subscription.record?.status;
    if (status === "paid" || status === "waived") return null;
    return {
      amount: subscription.amount,
      month: subscription.month,
      phone: subscription.manualPayPhone,
      status: (status ?? "none") as "none" | "pending" | "paid",
    };
  }, [subscription, user, doc]);

  if (!doc) {
    return (
      <div className="flex flex-col gap-4">
        <BackButton />
        {doc === undefined && online ? (
          <div className="paper-card rounded-2xl p-6">
            <Skeleton className="h-8 w-2/3" />
            <Skeleton className="mt-3 h-4 w-1/3" />
            <Skeleton className="mt-6 h-[60vh] w-full" />
          </div>
        ) : (
          <div className="paper-card flex flex-col items-center gap-3 rounded-2xl px-6 py-16 text-center">
            <AlertCircle className="size-10 text-muted-foreground" />
            <h1 className="font-serif text-2xl font-bold">
              {online ? "Document not available" : "Not saved for offline"}
            </h1>
            <p className="max-w-sm text-sm text-muted-foreground">
              {online
                ? "It may have been removed, or it's still waiting for admin approval."
                : "You're offline and this file isn't in your offline saves. Go online once, open it, and tap “Save for offline” to read it anywhere."}
            </p>
            <Button onClick={() => navigate(online ? "/search" : "/library")} className="mt-2">
              {online ? "Back to the hub" : "Go to My Library"}
            </Button>
          </div>
        )}
      </div>
    );
  }

  const meta = categoryMeta(doc.category);
  const Icon = meta.icon;
  const courseCodes = courseLabels(
    (doc as { courseIds?: string[] }).courseIds?.length
      ? (doc as { courseIds: string[] }).courseIds
      : [doc.course],
  );

  return (
    <div className="flex flex-col gap-5">
      <BackButton />

      {/* Header */}
      <div className="flex flex-col gap-4 lg:flex-row lg:items-start lg:justify-between">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <span
              className="inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-[11px] font-semibold"
              style={{
                backgroundColor: `color-mix(in srgb, ${meta.color} 12%, transparent)`,
                color: meta.color,
              }}
            >
              <Icon className="size-3" /> {meta.label}
            </span>
            {isOffline && (
              <span className="inline-flex items-center gap-1 rounded-full bg-emerald-100 px-2.5 py-1 text-[11px] font-semibold text-emerald-800 dark:bg-emerald-500/15 dark:text-emerald-300">
                <WifiOff className="size-3" /> Reading from offline cache
              </span>
            )}
          </div>
          <h1 className="mt-2 font-serif text-2xl font-bold tracking-tight sm:text-3xl">
            {doc.title}
          </h1>
          <div className="mt-1.5 flex flex-wrap gap-1">
            {courseCodes.map((code) => (
              <span
                key={code}
                className="rounded-md bg-primary/10 px-1.5 py-0.5 text-[10px] font-bold uppercase tracking-wider text-primary"
              >
                {code}
              </span>
            ))}
          </div>
          <p className="mt-2 max-w-2xl text-sm leading-6 text-muted-foreground">
            {doc.description || "No description added by the uploader."}
          </p>
          <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-1.5 text-xs text-muted-foreground">
            <span className="flex items-center gap-1">
              <Eye className="size-3.5" /> {doc.views} views
            </span>
            <span className="flex items-center gap-1">
              <FileText className="size-3.5" /> {formatBytes(doc.fileSize)}
            </span>
            <span>{timeAgo(doc.createdAt)}</span>
            {doc.uploader && (
              <span className="flex items-center gap-1.5">
                by{" "}
                <span className="font-medium text-foreground">{doc.uploader.name}</span>
                <BadgeChip
                  badge={doc.uploader.badge}
                  customBadge={doc.uploader.customBadge}
                  role={doc.uploader.role}
                />
              </span>
            )}
          </div>
        </div>

        <div className="flex shrink-0 flex-wrap gap-2">
          <Button variant={doc.savedByMe ? "secondary" : "default"} onClick={handleSave}>
            <BookMarked className="mr-2 size-4" />
            {doc.savedByMe ? "Saved" : "Save to library"}
          </Button>
          <Button variant="outline" onClick={handleShare}>
            <Share2 className="mr-2 size-4" /> Share
          </Button>
          {doc.storageUrl && (
            <Button variant="outline" onClick={handleSaveOffline} disabled={isOffline}>
              {isOffline ? (
                <>
                  <WifiOff className="mr-2 size-4" /> Offline saved
                </>
              ) : (
                <>
                  <DownloadCloud className="mr-2 size-4" /> Save for offline
                </>
              )}
            </Button>
          )}
        </div>
      </div>

      {/* Paywall gate */}
      {paywall ? (
        <PaywallCard
          amount={paywall.amount}
          month={paywall.month}
          phone={paywall.phone}
          status={paywall.status}
          onRequest={async () => {
            await requestAccess({});
          }}
        />
      ) : previewable ? (
        <ReaderArea
          documentId={doc._id}
          fileType={doc.fileType}
          blob={blob}
          loading={blobLoading}
          online={online}
          initialPage={doc.fileType === "application/pdf" ? initialPage : 0}
        />
      ) : (
        <div className="paper-card flex flex-col items-center gap-3 rounded-2xl px-6 py-16 text-center">
          <FileText className="size-10 text-muted-foreground" />
          <h2 className="font-serif text-xl font-bold">Preview not supported in the browser</h2>
          <p className="max-w-md text-sm leading-6 text-muted-foreground">
            This is a{" "}
            {doc.fileType.includes("word") ? "Word" : "PowerPoint"} document, which browsers
            can&apos;t display inline yet. Nexus never downloads files — in-app conversion for
            Office documents is coming in a later version.
          </p>
          <div className="mt-1 flex gap-2">
            <Button onClick={handleSave}>
              <BookMarked className="mr-2 size-4" />
              {doc.savedByMe ? "Saved to library" : "Save to library"}
            </Button>
            {doc.storageUrl && (
              <Button variant="outline" onClick={handleSaveOffline} disabled={isOffline}>
                <DownloadCloud className="mr-2 size-4" />
                {isOffline ? "Offline saved" : "Save for offline"}
              </Button>
            )}
          </div>
        </div>
      )}
    </div>
  );
}

/** The study reader + annotations panel for a previewable document. */
function ReaderArea({
  documentId,
  fileType,
  blob,
  loading,
  online,
  initialPage = 1,
}: {
  documentId: string;
  fileType: string;
  blob: Blob | null;
  loading: boolean;
  online: boolean;
  initialPage?: number;
}) {
  const { annotations, addComment, deleteAnnotation } = useAnnotations(documentId);
  const isPdf = fileType === "application/pdf";
  const [pdfPage, setPdfPage] = useState(isPdf ? Math.max(1, initialPage) : 0);
  const [jump, setJump] = useState<{ page: number; nonce: number } | null>(null);
  const saveProgress = useMutation(api.progress.saveProgress);
  const progressTimer = useRef<number | undefined>(undefined);

  // Remember where the member stopped, so Home can offer “Continue reading”.
  useEffect(() => {
    window.clearTimeout(progressTimer.current);
    progressTimer.current = window.setTimeout(() => {
      void saveProgress({ documentId: documentId as never, page: pdfPage });
    }, 1200);
    return () => window.clearTimeout(progressTimer.current);
  }, [pdfPage, documentId, saveProgress]);

  return (
    <div className="grid gap-4 lg:grid-cols-[1fr_300px]">
      <div>
        {blob ? (
          isPdf ? (
            <PdfReader
              documentId={documentId}
              blob={blob}
              page={pdfPage}
              onPageChange={setPdfPage}
              jumpSignal={jump}
            />
          ) : (
            <TextReader documentId={documentId} blob={blob} />
          )
        ) : loading ? (
          <div className="paper-card flex h-72 items-center justify-center rounded-2xl">
            <Loader2 className="size-5 animate-spin text-muted-foreground" />
            <span className="ml-2 text-sm text-muted-foreground">Preparing the document…</span>
          </div>
        ) : (
          <div className="paper-card flex h-72 items-center justify-center rounded-2xl text-sm text-muted-foreground">
            <AlertCircle className="mr-2 size-4" /> Could not load the document
          </div>
        )}
      </div>
      <AnnotationsPanel
        annotations={annotations}
        currentPage={isPdf ? pdfPage : 0}
        offline={!online}
        onJump={
          isPdf ? (page) => setJump((j) => ({ page, nonce: (j?.nonce ?? 0) + 1 })) : undefined
        }
        onDelete={deleteAnnotation}
        onAddNote={async (note, page) => {
          await addComment({ page, note });
        }}
      />
    </div>
  );
}

function BackButton() {
  const navigate = useNavigate();
  return (
    <button
      onClick={() => navigate(-1)}
      className="flex w-fit items-center gap-1.5 text-sm font-medium text-muted-foreground transition-colors hover:text-foreground"
    >
      <ArrowLeft className="size-4" /> Back
    </button>
  );
}