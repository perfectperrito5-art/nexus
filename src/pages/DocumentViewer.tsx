import { BadgeChip } from "@/components/BadgeChip";
import { NexusIcon } from "@/components/icons/NexusIcon";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { ViewerSkeleton } from "@/components/skeletons";
import { AnnotationsPanel } from "@/components/study/AnnotationsPanel";
import { ImageReader } from "@/components/study/ImageReader";
import { OfficeReader } from "@/components/study/OfficeReader";
import { PaywallCard } from "@/components/study/PaywallCard";
import { PdfReader } from "@/components/study/PdfReader";
import { PresentationReader } from "@/components/study/PresentationReader";
import NexusWatermark from "@/components/brand/NexusWatermark";
import { TextReader } from "@/components/study/TextReader";
import { useAnnotations } from "@/components/study/use-annotations";
import { api } from "@/convex/_generated/api";
import { useAuth } from "@/hooks/use-auth";
import { useOnline } from "@/hooks/use-online";
import { usePersistentQuery } from "@/hooks/use-persistent-query";
import { useCourseCodes } from "@/hooks/use-course-codes";
import { categoryMeta, formatBytes, timeAgo } from "@/lib/constants";
import {
  areDocUrlsCached,
  cacheDocUrls,
  cacheRecentDocPage,
  dropDocUrls,
  getRecentDocPageBlob,
  isRecentDocPageCached,
  getDataSnapshot,
  isCachedOffline,
} from "@/lib/offline";
import {
  getLocalReadingPosition,
  getPendingReadingPositions,
  markReadingPositionSynced,
  saveLocalReadingPosition,
} from "@/lib/reading-progress";
import { useMutation } from "convex/react";
import { WarningCircle } from "@phosphor-icons/react/dist/csr/WarningCircle";
import { ArrowLeft } from "@phosphor-icons/react/dist/csr/ArrowLeft";
import { BookmarkSimple } from "@phosphor-icons/react/dist/csr/BookmarkSimple";
import { FileText } from "@phosphor-icons/react/dist/csr/FileText";
import { ShareNetwork } from "@phosphor-icons/react/dist/csr/ShareNetwork";
import { DownloadSimple } from "@phosphor-icons/react/dist/csr/DownloadSimple";
import { WifiSlash } from "@phosphor-icons/react/dist/csr/WifiSlash";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useNavigate, useParams, useSearchParams } from "react-router";
import { toast } from "sonner";
import { shareNexus } from "@/lib/share";

const POWERPOINT_TYPES = new Set([
  "application/vnd.openxmlformats-officedocument.presentationml.presentation",
  "application/vnd.ms-powerpoint",
]);

const PREVIEWABLE = new Set([
  "application/pdf",
  "text/plain",
  "text/markdown",
  "text/html",
  "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
  "application/vnd.openxmlformats-officedocument.presentationml.presentation",
  "application/vnd.ms-powerpoint",
  "image/jpeg",
  "image/png",
  "image/webp",
  "image/gif",
  "image/bmp",
  "image/heic",
  "image/heif",
]);

const DOC_CACHE = "nexus-docs-v1";
/** How long a download may deliver nothing before it is abandoned. */
const DOC_STALL_TIMEOUT_MS = 30_000;
const pendingDocBlobRequests = new Map<string, Promise<Blob>>();

/** Fetch one page cache-first. The viewer deliberately calls this per-page
 * so a multi-photo document does not download every image before opening.
 * Concurrent current-page/prefetch requests for the same URL are coalesced. */
function fetchDocBlob(
  url: string,
  userId?: string,
  allowNetwork = true,
): Promise<Blob> {
  const requestKey = `${userId ?? "anonymous"}:${url}:${allowNetwork ? "network" : "cache-only"}`;
  const pending = pendingDocBlobRequests.get(requestKey);
  if (pending) return pending;

  const request = (async () => {
    if (typeof caches !== "undefined") {
      try {
        const cache = await caches.open(DOC_CACHE);
        const cached = await cache.match(url);
        if (cached) return await cached.blob();
      } catch {
        // Continue to the account-scoped recent-page cache.
      }
    }

    if (userId) {
      const recent = await getRecentDocPageBlob(userId, url);
      if (recent) return recent;
    }

    // Never wait on a network request when the shared connectivity monitor
    // has already established that the backend is unreachable.
    if (!allowNetwork) {
      throw new Error("This document is not saved for offline reading on this device.");
    }

    // A fixed deadline cannot work here: on a weak connection a few megabytes
    // take far longer than any sensible timeout, and cutting the request off
    // half-way is what produced the old "Could not load this document" error
    // even though the download was still making progress. Instead the body is
    // read chunk by chunk and the timer is re-armed on every chunk, so only a
    // download that stops delivering bytes for DOC_STALL_TIMEOUT_MS is given up
    // on. A slow link just takes as long as it needs.
    const controller = new AbortController();
    let stallTimer = window.setTimeout(() => controller.abort(), DOC_STALL_TIMEOUT_MS);
    const noteProgress = () => {
      window.clearTimeout(stallTimer);
      stallTimer = window.setTimeout(() => controller.abort(), DOC_STALL_TIMEOUT_MS);
    };
    try {
      const res = await fetch(url, { signal: controller.signal });
      if (!res.ok) throw new Error("Could not load the document");
      let blob: Blob;
      const reader = res.body?.getReader();
      if (reader) {
        const parts: BlobPart[] = [];
        for (;;) {
          const { done, value } = await reader.read();
          if (done) break;
          if (value) {
            parts.push(value as unknown as BlobPart);
            noteProgress();
          }
        }
        blob = new Blob(parts, { type: res.headers.get("content-type") ?? "" });
      } else {
        blob = await res.blob();
      }
      if (userId) void cacheRecentDocPage(userId, url, blob);
      return blob;
    } catch (error) {
      if (controller.signal.aborted) {
        throw new Error("The download stalled. Check your connection and try again.");
      }
      throw error;
    } finally {
      window.clearTimeout(stallTimer);
    }
  })();

  pendingDocBlobRequests.set(requestKey, request);
  void request.finally(() => {
    if (pendingDocBlobRequests.get(requestKey) === request) pendingDocBlobRequests.delete(requestKey);
  }).catch(() => {
    // The original caller handles the fetch failure.
  });
  return request;
}

export default function DocumentViewer() {
  const { id } = useParams<{ id: string }>();
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();
  const initialPage = Math.max(1, parseInt(searchParams.get("page") ?? "1", 10) || 1);
  const { user } = useAuth();
  const online = useOnline();
  const docRaw = usePersistentQuery(api.documents.getDocument, { id: id as never }, `doc:${id}`);
  // Offline fallback: if the member opens a file straight from My Books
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
  const requestPresentationConversion = useMutation(api.presentationConversion.requestPresentationConversion);
  const reportPresentationIssue = useMutation(api.presentationIssues.reportFromReader);
  const createPresentationDownloadGrant = useMutation(api.presentationIssues.createDownloadGrant);
  const { labels: courseLabels } = useCourseCodes();

  const [blobMap, setBlobMap] = useState<Record<string, Blob>>({});
  const [blobLoading, setBlobLoading] = useState(false);
  // Image/photo documents fetch the selected page first, then one page ahead.
  // PDFs and other single-file readers continue to load their single blob.
  const [requestedImagePage, setRequestedImagePage] = useState(initialPage);
  const [failedImageUrl, setFailedImageUrl] = useState<string | null>(null);
  const [isOffline, setIsOffline] = useState(false);
  const didRecord = useRef<string | null>(null);
  const conversionRequested = useRef<string | null>(null);
  const reportedPresentationIssue = useRef<string | null>(null);
  const autoCacheStarted = useRef<string | null>(null);
  const [presentationRenderFailed, setPresentationRenderFailed] = useState(false);
  const [downloading, setDownloading] = useState(false);
  // Bumped by the reader's error card so a failed download can be retried in
  // place, without reloading the whole page on a flaky connection.
  const [retryNonce, setRetryNonce] = useState(0);

  const reportReaderIssue = useCallback(() => {
    if (!online || !doc || !POWERPOINT_TYPES.has(doc.fileType) || reportedPresentationIssue.current === doc._id) return;
    reportedPresentationIssue.current = doc._id;
    void reportPresentationIssue({
      documentId: doc._id as never,
      source: "reader",
    }).catch(() => {
      reportedPresentationIssue.current = null;
    });
  }, [doc?._id, doc?.fileType, online, reportPresentationIssue]);

  useEffect(() => {
    setPresentationRenderFailed(false);
    reportedPresentationIssue.current = null;
  }, [doc?._id]);

  useEffect(() => {
    if (online && presentationRenderFailed) {
      reportReaderIssue();
    }
  }, [online, presentationRenderFailed, reportReaderIssue]);

  // Record the open once per document (skip while offline — it needs a connection).
  useEffect(() => {
    if (doc && online && didRecord.current !== doc._id) {
      didRecord.current = doc._id;
      void recordView({ id: doc._id });
    }
  }, [doc, online, recordView]);

  // Convert approved legacy presentations on first open. Admins can retry a
  // failed conversion by reopening the document after fixing the service.
  useEffect(() => {
    if (!online || !doc || !POWERPOINT_TYPES.has(doc.fileType) || doc.presentationPdfUrl) return;
    if (conversionRequested.current === doc._id) return;
    const canRetry = user?.role === "admin" || user?.role === "superadmin";
    if (doc.presentationConversionStatus === undefined ||
        (doc.presentationConversionStatus === "failed" && canRetry)) {
      conversionRequested.current = doc._id;
      void requestPresentationConversion({ documentId: doc._id as never }).catch(() => {
        console.warn("Nexus couldn't queue presentation conversion.");
      });
    }
  }, [
    online,
    doc?._id,
    doc?.fileType,
    doc?.presentationPdfUrl,
    doc?.presentationConversionStatus,
    user?.role,
    requestPresentationConversion,
  ]);

  // Alert admins if a presentation stays queued/processing for too long.
  // The backend deduplicates open incidents, so multiple readers won't spam the inbox.
  useEffect(() => {
    if (!online || !doc || !POWERPOINT_TYPES.has(doc.fileType) || doc.presentationPdfUrl) return;
    if (doc.presentationConversionStatus !== "queued" && doc.presentationConversionStatus !== "processing") return;
    const timer = window.setTimeout(() => {
      reportReaderIssue();
    }, 120_000);
    return () => window.clearTimeout(timer);
  }, [
    online,
    doc?._id,
    doc?.fileType,
    doc?.presentationPdfUrl,
    doc?.presentationConversionStatus,
    doc?.presentationConversionUpdatedAt,
    reportReaderIssue,
  ]);

  // Load the document bytes (cache-first so offline saves are honoured).
  const previewable = doc != null && PREVIEWABLE.has(doc.fileType);

  // Every page of the document (photo documents have several blobs; other
  // types just the one).
  const docUrls = useMemo(() => {
    if (!doc) return [];
    // PowerPoint is read only through the generated slide-faithful PDF copy.
    // Never fall back to the old text-extraction reader while conversion is pending.
    if (POWERPOINT_TYPES.has(doc.fileType)) {
      return doc.presentationPdfUrl ? [doc.presentationPdfUrl] : [];
    }
    const pages = Array.isArray(doc.pageUrls) ? doc.pageUrls : [];
    return pages.length > 0 ? pages : doc.storageUrl ? [doc.storageUrl] : [];
  }, [doc]);
  const urlsKey = docUrls.join("|");

  // Drop the previous file's bytes the instant the target file changes — a
  // guarded render-phase adjustment, so an old file's page is never shown
  // under a new file's header while the next blob is loading.
  const [loadedUrls, setLoadedUrls] = useState<string | null>(urlsKey);
  if (loadedUrls !== urlsKey) {
    setLoadedUrls(urlsKey);
    setBlobMap({});
    setBlobLoading(urlsKey !== "" && previewable);
    setRequestedImagePage(initialPage);
  }

  const isImageDocument = !!doc?.fileType.startsWith("image/");
  const requestedIndex = Math.min(Math.max(requestedImagePage - 1, 0), Math.max(docUrls.length - 1, 0));
  const requestedUrl = isImageDocument ? docUrls[requestedIndex] : docUrls[0];

  useEffect(() => {
    if (!requestedUrl || !previewable) {
      setBlobLoading(false);
      return;
    }
    let alive = true;
    const cacheBlobInMemory = (url: string, blob: Blob, pageIndex: number) => {
      setBlobMap((current) => {
        const next = { ...current, [url]: blob };
        if (!isImageDocument) return next;
        // Bound the reader's in-memory image bytes to the nearby page window.
        // Cache API remains the persistent offline store.
        const keep = new Set(docUrls.slice(Math.max(0, pageIndex - 1), pageIndex + 2));
        return Object.fromEntries(Object.entries(next).filter(([key]) => keep.has(key)));
      });
    };
    const load = async () => {
      const prefetchNext = () => {
        if (!isImageDocument) return;
        const nextUrl = docUrls[requestedIndex + 1];
        if (nextUrl && !blobMap[nextUrl]) {
          void fetchDocBlob(nextUrl, user?._id, online).then((nextBlob) => {
            if (alive) cacheBlobInMemory(nextUrl, nextBlob, requestedIndex);
          }).catch(() => {
            // Prefetch is best-effort; the page will retry when selected.
          });
        }
      };

      if (blobMap[requestedUrl]) {
        setBlobLoading(false);
        setFailedImageUrl(null);
        prefetchNext();
        return;
      }
      setFailedImageUrl(null);
      // Only show the full reader skeleton before the first page is available.
      // Once the image reader is mounted, it can display its own per-page loader.
      if (!isImageDocument || Object.keys(blobMap).length === 0) setBlobLoading(true);
      try {
        const blob = await fetchDocBlob(requestedUrl, user?._id, online);
        if (!alive) return;
        cacheBlobInMemory(requestedUrl, blob, requestedIndex);
        setBlobLoading(false);

        // A single adjacent-page prefetch smooths forward navigation without
        // the network/memory spike of fetching the entire photo document.
        prefetchNext();
      } catch {
        if (alive) {
          if (doc && POWERPOINT_TYPES.has(doc.fileType)) {
            setPresentationRenderFailed(true);
          }
          if (isImageDocument) {
            setFailedImageUrl(requestedUrl);
            toast.error("Could not load this page", {
              description: online
                ? "Check your connection and try the page again."
                : "This page may not be saved for offline reading.",
            });
          } else if (!online) {
            toast.error("This file isn't saved for offline", {
              description:
                "Save it to your Library while online to prepare it for offline reading.",
            });
          } else {
            toast.error("Could not load the document", {
              description: "Check your connection and try again.",
            });
          }
        }
      } finally {
        if (alive && (!isImageDocument || Object.keys(blobMap).length === 0)) {
          setBlobLoading(false);
        }
      }
    };
    void load();
    return () => {
      alive = false;
    };
    // blobMap is intentionally not a dependency: the current URL is loaded
    // once per selection, and state updates must not restart the fetch.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [requestedUrl, urlsKey, previewable, online, doc?._id, reportReaderIssue, retryNonce]);

  // Show whether the page currently being read is available locally.
  // Checking one page avoids a large burst of Cache API requests for scanned
  // documents that may contain hundreds of image pages.
  useEffect(() => {
    let alive = true;
    if (!requestedUrl) {
      setIsOffline(false);
      return;
    }
    void (async () => {
      const explicitlySaved = await isCachedOffline(requestedUrl);
      const recentlyRead =
        !explicitlySaved &&
        !!user?._id &&
        (await isRecentDocPageCached(user._id, requestedUrl));
      if (alive) setIsOffline(explicitlySaved || recentlyRead);
    })();
    return () => {
      alive = false;
    };
  }, [requestedUrl, user?._id]);

  const handleSave = async () => {
    if (!doc) return;
    if (!online) {
      toast.error("You need a connection to update your library");
      return;
    }
    try {
      if (doc.savedByMe) {
        await unsaveDocument({ documentId: doc._id });
        await dropDocUrls(docUrls);
        setIsOffline(false);
        toast.success("Removed from your library");
      } else {
        await saveDocument({ documentId: doc._id });
        toast.success("Saved to your library", {
          description: "Nexus is preparing the complete document for offline reading.",
        });
        if (docUrls.length > 0) {
          const cacheKey = `${doc._id}:${urlsKey}`;
          autoCacheStarted.current = cacheKey;
          void cacheDocUrls(docUrls).then(async (downloaded) => {
            const complete = downloaded && (await areDocUrlsCached(docUrls));
            if (complete) {
              toast.success("Offline copy ready", {
                description: "The complete Library document is now available on this device.",
              });
            } else {
              autoCacheStarted.current = null;
              toast.warning("Saved to Library; offline preparation is incomplete", {
                description: "Keep Nexus online and reopen this document to retry.",
              });
            }
          });
        }
      }
    } catch (err) {
      toast.error("Nexus couldn't update your Library. Check your connection and try again.");
    }
  };

  // Library documents are prepared automatically when opened online. This
  // also prepares older Library entries on demand without mass-downloading
  // every existing saved document after an update.
  const autoCacheKey = doc?.savedByMe && docUrls.length > 0
    ? `${doc._id}:${urlsKey}`
    : "";
  useEffect(() => {
    if (!online || !autoCacheKey || autoCacheStarted.current === autoCacheKey) return;
    autoCacheStarted.current = autoCacheKey;
    let alive = true;
    void cacheDocUrls(docUrls).then(async (downloaded) => {
      const complete = downloaded && (await areDocUrlsCached(docUrls));
      if (!alive) return;
      if (complete) {
        toast.success("Offline copy ready", {
          description: "This Library document is now available offline on this device.",
        });
      } else {
        autoCacheStarted.current = null;
        toast.warning("Saved to Library; offline preparation is incomplete", {
          description: "Keep Nexus online and reopen this document to retry.",
        });
      }
    });
    return () => {
      alive = false;
      if (autoCacheStarted.current === autoCacheKey) autoCacheStarted.current = null;
    };
  }, [autoCacheKey, docUrls, online]);

  const handleReportPresentationProblem = async () => {
    if (!doc || !POWERPOINT_TYPES.has(doc.fileType)) return;
    try {
      await reportPresentationIssue({
        documentId: doc._id as never,
        source: "manual",
      });
      toast.success("Report sent to Nexus administrators", {
        description: "They can inspect the incident and decide whether to enable access to the original file.",
      });
    } catch (error) {
      toast.error("Nexus couldn't send your report. Please try again.");
    }
  };

  const handleDownloadOriginalPresentation = async () => {
    if (!doc?.canDownloadOriginalPresentation || !POWERPOINT_TYPES.has(doc.fileType)) return;
    try {
      const token = await createPresentationDownloadGrant({ documentId: doc._id as never });
      const convexUrl = (import.meta.env.VITE_CONVEX_URL as string | undefined)?.replace(/\/$/, "");
      if (!convexUrl) throw new Error("Nexus download endpoint is not configured");
      const httpUrl = convexUrl.replace(".convex.cloud", ".convex.site");
      window.location.assign(`${httpUrl}/presentation-download?token=${encodeURIComponent(token)}`);
    } catch (error) {
      toast.error("Nexus couldn't prepare the original presentation download. Please try again.");
    }
  };

  const handleDownloadDocument = async () => {
    if (!doc || !docUrls.length || downloading || paywall) return;
    setDownloading(true);
    try {
      const safeTitle = doc.title.trim().replace(/[\\/:*?"<>|]+/g, "-").replace(/\s+/g, " ").slice(0, 90) || "Nexus document";
      const extensionByType: Record<string, string> = {
        "application/pdf": "pdf",
        "text/plain": "txt",
        "text/markdown": "md",
        "text/html": "html",
        "application/vnd.openxmlformats-officedocument.wordprocessingml.document": "docx",
        "image/jpeg": "jpg",
        "image/png": "png",
        "image/webp": "webp",
        "image/gif": "gif",
        "image/bmp": "bmp",
        "image/heic": "heic",
        "image/heif": "heif",
      };
      const extension = POWERPOINT_TYPES.has(doc.fileType)
        ? "pdf"
        : extensionByType[doc.fileType] ?? "file";

      // Multi-photo uploads are stored as separate page images. Download each
      // page as its own file rather than silently omitting pages or changing
      // the uploaded originals through an in-browser conversion.
      for (let index = 0; index < docUrls.length; index += 1) {
        const blob = await fetchDocBlob(docUrls[index], user?._id, online);
        const objectUrl = URL.createObjectURL(blob);
        const link = document.createElement("a");
        link.href = objectUrl;
        link.download = docUrls.length > 1
          ? `${safeTitle}-page-${String(index + 1).padStart(3, "0")}.${extension}`
          : `${safeTitle}.${extension}`;
        link.style.display = "none";
        document.body.appendChild(link);
        link.click();
        link.remove();
        window.setTimeout(() => URL.revokeObjectURL(objectUrl), 60_000);
        if (docUrls.length > 1) await new Promise((resolve) => window.setTimeout(resolve, 350));
      }
      toast.success(docUrls.length > 1 ? "Document pages downloaded" : "Document downloaded", {
        description: docUrls.length > 1
          ? "Each page was saved as a separate image file."
          : "The original available document file was saved to your device.",
      });
    } catch {
      toast.error("Nexus couldn't download this document. Check your connection and try again.");
    } finally {
      setDownloading(false);
    }
  };

  const handleShare = async () => {
    if (!doc) return;
    const res = await shareNexus(doc.title, `/doc/${doc._id}`);
    if (res === "shared") {
      toast.success("Shared : friends need a Nexus account to open it");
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
          <div className="paper-card p-6">
            <Skeleton className="h-8 w-2/3" />
            <Skeleton className="mt-3 h-4 w-1/3" />
            <Skeleton className="mt-6 h-[60vh] w-full" />
          </div>
        ) : (
          <div className="paper-card flex flex-col items-center gap-3 px-6 py-16 text-center">
            <WarningCircle className="size-10 text-muted-foreground" />
            <h1 className="font-serif text-2xl font-bold">
              {online ? "Document not available" : "Not saved for offline"}
            </h1>
            <p className="max-w-sm text-sm text-muted-foreground">
              {online
                ? "It may have been removed, or it's still waiting for admin approval."
                : "You're offline and this file is not available on this device. Save it to your Library while online, then open it once to prepare the offline copy."}
            </p>
            <Button onClick={() => navigate(online ? "/search" : "/library")} className="mt-2">
              {online ? "Back to the hub" : "Go to My Books"}
            </Button>
          </div>
        )}
      </div>
    );
  }

  const meta = categoryMeta(doc.category);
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
            {/*<span
              className="inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-[11px] font-semibold"
              style={{
                backgroundColor: `color-mix(in srgb, ${meta.color} 12%, transparent)`,
                color: meta.color,
              }}
            >
              <NexusIcon name={meta.nexusIcon} size={17} /> {meta.label}
            </span> */}
            {isOffline && (
              <span className="inline-flex items-center gap-1 rounded-full bg-emerald-100 px-2.5 py-1 text-[11px] font-semibold text-emerald-800 dark:bg-emerald-500/15 dark:text-emerald-300">
                <WifiSlash className="size-3" /> Reading from offline cache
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
        </div>

        <div className="flex shrink-0 flex-wrap gap-2">
          <Button variant={doc.savedByMe ? "secondary" : "default"} onClick={handleSave}>
            <BookmarkSimple className="mr-2 size-4" />
            {doc.savedByMe ? "Saved to Library" : "Save to Library"}
          </Button>
          {!POWERPOINT_TYPES.has(doc.fileType) || doc.presentationPdfUrl ? (
            <Button variant="outline" onClick={() => void handleDownloadDocument()} disabled={downloading || !docUrls.length || !!paywall}>
              <DownloadSimple className="mr-2 size-4" />
              {downloading ? "Preparing…" : "Download"}
            </Button>
          ) : null}
          <Button variant="outline" onClick={handleShare}>
            <ShareNetwork className="mr-2 size-4" /> Share
          </Button>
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
      ) : POWERPOINT_TYPES.has(doc.fileType) && !doc.presentationPdfUrl ? (
        <div className="paper-card flex min-h-72 flex-col items-center justify-center gap-3 px-6 py-12 text-center">
          <FileText className="size-10 text-muted-foreground" />
          <h2 className="font-serif text-xl font-bold">
            {doc.presentationConversionStatus === "failed" ? "Presentation preparation failed" : "Preparing your slides"}
          </h2>
          <p className="max-w-md text-sm leading-6 text-muted-foreground">
            {doc.presentationConversionStatus === "failed"
              ? "Nexus couldn't prepare the slide pages. Administrators have been notified and can retry the conversion."
              : "Your presentation is being prepared for comfortable slide-by-slide or continuous reading. You can read it and save it offline once preparation is complete."}
          </p>
          <div className="flex flex-wrap justify-center gap-2">
            <Button variant="outline" onClick={() => void handleReportPresentationProblem()}>
              Report this problem
            </Button>
            {(doc.presentationConversionStatus === "failed" || doc.presentationHasIssue) && doc.canDownloadOriginalPresentation && (
              <Button onClick={() => void handleDownloadOriginalPresentation()}>
                Download original PowerPoint
              </Button>
            )}
          </div>
        </div>
      ) : previewable ? (
        <>
        <ReaderArea
          documentId={doc._id}
          fileType={POWERPOINT_TYPES.has(doc.fileType) ? "application/pdf" : doc.fileType}
          presentation={POWERPOINT_TYPES.has(doc.fileType)}
          urls={docUrls}
          blobMap={blobMap}
          loading={blobLoading}
          onImagePageRequest={setRequestedImagePage}
          failedImageUrl={failedImageUrl}
          online={online}
          onPresentationRenderError={() => {
            setPresentationRenderFailed(true);
          }}
          initialPage={
            doc.fileType === "application/pdf" || doc.fileType.startsWith("image/") || (POWERPOINT_TYPES.has(doc.fileType) && !!doc.presentationPdfUrl)
              ? initialPage
              : 0
          }
          restoreLocalProgress={!searchParams.has("page")}
          onRetry={() => setRetryNonce((n) => n + 1)}
        />
        {POWERPOINT_TYPES.has(doc.fileType) && presentationRenderFailed && (
          <div className="paper-card flex flex-wrap items-center justify-center gap-2 p-4">
            <p className="w-full text-center text-sm text-muted-foreground">Nexus couldn't render these prepared slides. Administrators have been alerted.</p>
            <Button variant="outline" onClick={() => void handleReportPresentationProblem()}>Report this problem</Button>
            {(doc.presentationHasIssue || doc.presentationConversionStatus === "failed") && doc.canDownloadOriginalPresentation && (
              <Button onClick={() => void handleDownloadOriginalPresentation()}>Download original PowerPoint</Button>
            )}
          </div>
        )}
        </>
      ) : (
        <div className="paper-card flex flex-col items-center gap-3 px-6 py-16 text-center">
          <FileText className="size-10 text-muted-foreground" />
          <h2 className="font-serif text-xl font-bold">Preview not supported in the browser</h2>
          <p className="max-w-md text-sm leading-6 text-muted-foreground">
            This is an older{" "}
            {doc.fileType.includes("word") ? "Word" : "PowerPoint"} document in the legacy
            binary format. Re-save this file as .docx (or PDF) and upload it again. Original
            PowerPoint downloads are offered only when an administrator enables recovery for
            a reported PPT/PPTX reading failure.
          </p>
          <div className="mt-1 flex gap-2">
            <Button onClick={handleSave}>
              <BookmarkSimple className="mr-2 size-4" />
              {doc.savedByMe ? "Saved to Library" : "Save to Library"}
            </Button>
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
  presentation = false,
  urls,
  blobMap,
  loading,
  onImagePageRequest,
  failedImageUrl,
  online,
  onPresentationRenderError,
  initialPage = 1,
  restoreLocalProgress = false,
  onRetry,
}: {
  documentId: string;
  fileType: string;
  presentation?: boolean;
  urls: string[];
  blobMap: Record<string, Blob>;
  loading: boolean;
  onImagePageRequest: (page: number) => void;
  failedImageUrl: string | null;
  online: boolean;
  onPresentationRenderError?: (detail: string) => void;
  initialPage?: number;
  restoreLocalProgress?: boolean;
  onRetry?: () => void;
}) {
  const { annotations, addComment, deleteAnnotation, setAnnotationSharing } = useAnnotations(documentId);
  const isPdf = fileType === "application/pdf";
  const { user } = useAuth();
  const isImage = fileType.startsWith("image/");
  const isOffice =
    fileType === "text/html" ||
    fileType ===
      "application/vnd.openxmlformats-officedocument.wordprocessingml.document" ||
    fileType ===
      "application/vnd.openxmlformats-officedocument.presentationml.presentation";
  const [pdfPage, setPdfPage] = useState(isPdf ? Math.max(1, initialPage) : 0);
  const [imgPage, setImgPage] = useState(isImage ? Math.max(1, initialPage) : 1);
  const [jump, setJump] = useState<{ page: number; nonce: number } | null>(null);
  const saveProgress = useMutation(api.progress.saveProgress);
  const progressTimer = useRef<number | undefined>(undefined);

  const firstUrl = urls[0] ?? "";
  const currentImageUrl = isImage ? (urls[Math.min(Math.max(imgPage - 1, 0), Math.max(urls.length - 1, 0))] ?? "") : firstUrl;
  // Keep ImageReader mounted while an uncached page is loading; it owns the
  // page-level spinner and can reuse any already-fetched page blob.
  const firstAvailableImageUrl = isImage ? urls.find((url) => blobMap[url]) : undefined;
  const firstBlob = blobMap[isImage ? currentImageUrl : firstUrl] ??
    (isImage && firstAvailableImageUrl ? blobMap[firstAvailableImageUrl] : null) ?? null;

  // Restore this device's last position before writing a new one. An
  // explicit ?page= link always wins over local automatic restoration.
  const restoredFor = useRef<string | null>(null);
  const [progressReady, setProgressReady] = useState(!restoreLocalProgress);
  useEffect(() => {
    if (!user?._id || !restoreLocalProgress) {
      setProgressReady(true);
      return;
    }
    const key = `${user._id}:${documentId}`;
    if (restoredFor.current === key) return;
    restoredFor.current = key;
    setProgressReady(false);
    void getLocalReadingPosition(user._id, documentId).then((position) => {
      if (!position || position.page <= 0) return;
      const page = isImage ? Math.min(position.page, Math.max(urls.length, 1)) : position.page;
      if (isPdf) setPdfPage(page);
      else if (isImage) {
        setImgPage(page);
        onImagePageRequest(page);
      }
    }).finally(() => setProgressReady(true));
  }, [user?._id, documentId, restoreLocalProgress, isPdf, isImage, urls.length, onImagePageRequest]);

  // Persist locally immediately after a page change. This is a tiny record,
  // not document bytes, so it does not block rendering or trigger large writes.
  useEffect(() => {
    if (!user?._id || !progressReady) return;
    const page = isPdf ? pdfPage : isImage ? imgPage : 0;
    void saveLocalReadingPosition({
      userId: user._id,
      documentId,
      page,
      updatedAt: Date.now(),
    });
  }, [pdfPage, imgPage, documentId, isPdf, isImage, user?._id, progressReady]);

  // Debounce only the network mutation. If it fails or the device is offline,
  // the local record remains pending for the reconnect sync below.
  useEffect(() => {
    if (!user?._id || !progressReady || !online) return;
    window.clearTimeout(progressTimer.current);
    progressTimer.current = window.setTimeout(() => {
      const page = isPdf ? pdfPage : isImage ? imgPage : 0;
      void (async () => {
        try {
          await saveProgress({ documentId: documentId as never, page });
          await markReadingPositionSynced(user._id, documentId, Date.now(), page);
        } catch {
          // The locally persisted position remains queued for a later sync.
        }
      })();
    }, 850);
    return () => window.clearTimeout(progressTimer.current);
  }, [pdfPage, imgPage, documentId, saveProgress, isPdf, isImage, user?._id, online, progressReady]);

  // Flush locally queued positions when connectivity returns. Keep this
  // sequential and small: it runs only when the device comes online.
  useEffect(() => {
    if (!online || !user?._id) return;
    let alive = true;
    void (async () => {
      const pending = await getPendingReadingPositions(user._id);
      for (const position of pending) {
        if (!alive) break;
        try {
          await saveProgress({
            documentId: position.documentId as never,
            page: position.page,
          });
          await markReadingPositionSynced(user._id, position.documentId, Date.now(), position.page);
        } catch {
          break;
        }
      }
    })();
    return () => {
      alive = false;
    };
  }, [online, user?._id, saveProgress]);

  let reader;
  // Personalised Nexus watermark over the reading surface (brand rule:
  // symbol-only at ~6%; currentColor follows the theme and reader bg).
  const watermark = (
    <NexusWatermark
      variant="symbol"
      mode="tile"
      opacity={0.06}
      label={user?.name ? String(user.name) : undefined}
    />
  );
  if (firstBlob) {
    if (presentation) {
      reader = (
        <PresentationReader
          blob={firstBlob}
          page={pdfPage}
          onPageChange={setPdfPage}
          jumpSignal={jump}
          onRenderError={() => onPresentationRenderError?.("The generated PDF was available but the presentation reader could not render it.")}
        />
      );
    } else if (isPdf) {
      reader = (
        <PdfReader
          documentId={documentId}
          blob={firstBlob}
          page={pdfPage}
          onPageChange={setPdfPage}
          jumpSignal={jump}
        />
      );
    } else if (isImage) {
      reader = (
        <ImageReader
          documentId={documentId}
          pages={urls.map((u) => ({ url: u, blob: blobMap[u] ?? null }))}
          page={imgPage}
          pageLoadFailed={failedImageUrl === currentImageUrl}
          onPageChange={(nextPage) => {
            setImgPage(nextPage);
            onImagePageRequest(nextPage);
          }}
        />
      );
    } else if (isOffice) {
      reader = (
        <OfficeReader documentId={documentId} fileType={fileType} blob={firstBlob} />
      );
    } else {
      reader = <TextReader documentId={documentId} blob={firstBlob} />;
    }
  } else if (loading) {
    reader = <ViewerSkeleton />;
  } else {
    reader = (
      <div className="paper-card flex h-72 flex-col items-center justify-center gap-3 px-6 text-center text-sm text-muted-foreground">
        <span className="flex items-center font-semibold text-foreground">
          <WarningCircle className="mr-2 size-4" /> Could not load the document
        </span>
        <p className="max-w-xs text-xs">
          {online
            ? "The download stopped before the file arrived. On a slow connection it can simply need another try."
            : "This file is not saved for offline reading on this device."}
        </p>
        {online ? (
          <Button variant="outline" size="sm" onClick={onRetry}>
            Try again
          </Button>
        ) : null}
      </div>
    );
  }

  return (
    <div className="grid gap-4 lg:grid-cols-[1fr_300px] xl:grid-cols-[1fr_340px]">
      <div className="relative">
        {reader}
        {/* Fades in only once a document is on screen — never over the
            skeleton or error card. pointer-events stay on the reader. */}
        {firstBlob ? watermark : null}
      </div>
      <AnnotationsPanel
        annotations={annotations}
        currentPage={isPdf ? pdfPage : isImage ? imgPage : 0}
        offline={!online}
        onJump={
          isPdf ? (page) => setJump((j) => ({ page, nonce: (j?.nonce ?? 0) + 1 })) : undefined
        }
        onDelete={deleteAnnotation}
        onSetSharing={setAnnotationSharing}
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