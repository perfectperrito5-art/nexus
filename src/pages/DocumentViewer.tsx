import { BadgeChip } from "@/components/BadgeChip";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { api } from "@/convex/_generated/api";
import { categoryMeta, formatBytes, timeAgo } from "@/lib/constants";
import { cacheDocOffline, getCachedBlobUrl, isCachedOffline } from "@/lib/offline";
import { useMutation, useQuery } from "convex/react";
import {
  AlertCircle,
  ArrowLeft,
  BookMarked,
  BookOpen,
  DownloadCloud,
  Eye,
  FileText,
  Loader2,
  WifiOff,
} from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { useNavigate, useParams } from "react-router";
import { toast } from "sonner";

const PREVIEWABLE = new Set([
  "application/pdf",
  "text/plain",
  "text/markdown",
]);

export default function DocumentViewer() {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const doc = useQuery(api.documents.getDocument, { id: id as never });
  const recordView = useMutation(api.documents.recordView);
  const saveDocument = useMutation(api.saved.saveDocument);
  const unsaveDocument = useMutation(api.saved.unsaveDocument);

  const [offlineSrc, setOfflineSrc] = useState<string | null>(null);
  const [isOffline, setIsOffline] = useState(false);
  const [checkedCache, setCheckedCache] = useState(false);
  const didRecord = useRef<string | null>(null);

  // Record the open once per document.
  useEffect(() => {
    if (doc && didRecord.current !== doc._id) {
      didRecord.current = doc._id;
      void recordView({ id: doc._id });
    }
  }, [doc, recordView]);

  // If the member already saved this file offline, serve it from the cache.
  useEffect(() => {
    let alive = true;
    (async () => {
      if (!doc?.storageUrl) return;
      const cached = await isCachedOffline(doc.storageUrl);
      if (!alive) return;
      if (cached) {
        const url = await getCachedBlobUrl(doc.storageUrl);
        if (alive && url) {
          setOfflineSrc(url);
          setIsOffline(true);
        }
      }
      setCheckedCache(true);
    })();
    return () => {
      alive = false;
    };
  }, [doc?.storageUrl]);

  const handleSaveOffline = async () => {
    if (!doc?.storageUrl) return;
    toast.loading("Saving for offline…", { id: "offline-save" });
    const ok = await cacheDocOffline(doc.storageUrl);
    toast.dismiss("offline-save");
    if (ok) {
      const url = await getCachedBlobUrl(doc.storageUrl);
      if (url) {
        setOfflineSrc(url);
        setIsOffline(true);
      }
      toast.success("Saved for offline — reads with zero data now.");
    } else {
      toast.error("Could not save offline", { description: "Check your connection and try again." });
    }
  };

  const handleSave = async () => {
    if (!doc) return;
    if (doc.savedByMe) {
      await unsaveDocument({ documentId: doc._id });
      toast.success("Removed from your library");
    } else {
      await saveDocument({ documentId: doc._id });
      toast.success("Saved to your library", {
        description: "Find it anytime in My Library.",
      });
    }
  };

  if (!doc) {
    return (
      <div className="flex flex-col gap-4">
        <BackButton />
        {doc === undefined ? (
          <div className="paper-card rounded-2xl p-6">
            <Skeleton className="h-8 w-2/3" />
            <Skeleton className="mt-3 h-4 w-1/3" />
            <Skeleton className="mt-6 h-[60vh] w-full" />
          </div>
        ) : (
          <div className="paper-card flex flex-col items-center gap-3 rounded-2xl px-6 py-16 text-center">
            <AlertCircle className="size-10 text-muted-foreground" />
            <h1 className="font-serif text-2xl font-bold">Document not available</h1>
            <p className="max-w-sm text-sm text-muted-foreground">
              It may have been removed, or it&apos;s still waiting for admin approval.
            </p>
            <Button onClick={() => navigate("/search")} className="mt-2">
              Back to the hub
            </Button>
          </div>
        )}
      </div>
    );
  }

  const meta = categoryMeta(doc.category);
  const Icon = meta.icon;
  const previewable = PREVIEWABLE.has(doc.fileType);
  const src = offlineSrc ?? doc.storageUrl ?? undefined;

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
          <p className="mt-1 text-sm font-medium text-primary">{doc.course}</p>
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
                by <span className="font-medium text-foreground">{doc.uploader.name}</span>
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

      {/* Reader */}
      {previewable ? (
        <div className="paper-card overflow-hidden rounded-2xl">
          <div className="flex items-center justify-between border-b border-border px-4 py-2.5">
            <p className="flex items-center gap-2 text-xs font-medium text-muted-foreground">
              <BookOpen className="size-3.5" />
              {isOffline ? "Offline viewer" : "Online viewer"}
              {!checkedCache && <Loader2 className="size-3 animate-spin" />}
            </p>
            <span className="text-xs text-muted-foreground">{doc.fileName}</span>
          </div>
          {src ? (
            <iframe
              title={doc.title}
              src={src}
              className="h-[70vh] w-full bg-white"
              style={{ border: "none" }}
            />
          ) : (
            <div className="flex h-64 flex-col items-center justify-center gap-2 text-sm text-muted-foreground">
              <Loader2 className="size-5 animate-spin" />
              Preparing the document…
            </div>
          )}
        </div>
      ) : (
        <div className="paper-card flex flex-col items-center gap-3 rounded-2xl px-6 py-16 text-center">
          <FileText className="size-10 text-muted-foreground" />
          <h2 className="font-serif text-xl font-bold">Preview not supported in the browser</h2>
          <p className="max-w-md text-sm leading-6 text-muted-foreground">
            This file is a {doc.fileType.includes("word") ? "Word" : "PowerPoint"} document,
            which browsers can&apos;t display inline yet. Save it to your library and
            keep it for offline study — and we&apos;re working on in-app conversion.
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