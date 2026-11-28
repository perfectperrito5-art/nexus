import { useReaderGestures } from "./use-reader-gestures";
import { clampZoom, useZoomState } from "./use-zoom";
import { Button } from "@/components/ui/button";
import { WarningCircle } from "@phosphor-icons/react/dist/csr/WarningCircle";
import { CaretLeft } from "@phosphor-icons/react/dist/csr/CaretLeft";
import { CaretRight } from "@phosphor-icons/react/dist/csr/CaretRight";
import { CircleNotch } from "@phosphor-icons/react/dist/csr/CircleNotch";
import { CornersOut } from "@phosphor-icons/react/dist/csr/CornersOut";
import { CornersIn } from "@phosphor-icons/react/dist/csr/CornersIn";
import { ArrowsHorizontal } from "@phosphor-icons/react/dist/csr/ArrowsHorizontal";
import { MagnifyingGlassPlus } from "@phosphor-icons/react/dist/csr/MagnifyingGlassPlus";
import { MagnifyingGlassMinus } from "@phosphor-icons/react/dist/csr/MagnifyingGlassMinus";
import { ArrowClockwise } from "@phosphor-icons/react/dist/csr/ArrowClockwise";
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";


/** One page of a photo document: its storage URL + the fetched bytes. */
export interface ImagePage {
  url: string;
  blob: Blob | null;
}

interface ImageReaderProps {
  documentId: string;
  /** One entry per page — blobs are pre-fetched by the viewer (cache-first). */
  pages: ImagePage[];
  /** Controlled current page (1-based). */
  page: number;
  onPageChange: (page: number) => void;
  /** True when the viewer's current-page fetch failed and can be retried. */
  pageLoadFailed?: boolean;
}

/**
 * Reader for photo documents (past papers photographed with a phone).
 * Renders one image per page with the same direct-manipulation feel as the
 * PDF reader: swipe in any direction flips pages, pinch zooms around the
 * fingers, dragging pans when zoomed in, double-tap toggles zoom, and the
 * page number always stays in sync with the gesture.
 */
export function ImageReader({ documentId, pages, page, onPageChange, pageLoadFailed = false }: ImageReaderProps) {
  const rootRef = useRef<HTMLDivElement>(null);
  const hostRef = useRef<HTMLDivElement>(null);
  const imgRef = useRef<HTMLImageElement>(null);
  const { zoom, setZoom, setZoomRaw, isEased } = useZoomState();
  // The current page's object URL, keyed by page so a flipped page can never
  // briefly show the previous page's photo while its blob is still arriving.
  const [blobUrl, setBlobUrl] = useState<{ key: string; url: string } | null>(null);
  const blobUrlRef = useRef<string | null>(null);
  const [nat, setNat] = useState<{ w: number; h: number } | null>(null);
  const ROTATION_STORE = "nexus:page-rotation:v1:";
  const [rotations, setRotations] = useState<Record<string, number>>(() => {
    try { return JSON.parse(localStorage.getItem(ROTATION_STORE + documentId) ?? "{}") as Record<string, number>; }
    catch { return {}; }
  });
  const rotation = rotations[String(page)] ?? 0;
  const rotatePage = useCallback(() => {
    setRotations((current) => {
      const next = { ...current, [String(page)]: ((current[String(page)] ?? 0) + 90) % 360 };
      try { localStorage.setItem(ROTATION_STORE + documentId, JSON.stringify(next)); } catch { /* best effort */ }
      return next;
    });
  }, [documentId, page]);
  const [hostW, setHostW] = useState(0);
  const [pageInput, setPageInput] = useState(String(page));
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [scrub, setScrub] = useState<number | null>(null);
  const scrubTimer = useRef<number | undefined>(undefined);
  const lastPageRef = useRef(page);

  const numPages = pages.length;
  const current = numPages > 0 ? pages[Math.min(Math.max(page, 1), numPages) - 1] : null;
  const currentBlob = current?.blob ?? null;
  // Only render the photo when its URL belongs to the current page — a
  // flipped page shows the loading state instead of stale content.
  const showUrl = blobUrl && current && blobUrl.key === current.url ? blobUrl.url : null;

  const goTo = useCallback(
    (n: number) => {
      if (!numPages) return;
      onPageChange(Math.min(Math.max(1, n), numPages));
    },
    [numPages, onPageChange],
  );

  // Turn the current page's blob into an object URL the moment it's ready
  // (the blob arrives async from the viewer). Creating it in a microtask
  // keeps the state write asynchronous, and each new URL replaces + revokes
  // the previous one so flipping pages never leaks.
  useEffect(() => {
    if (!currentBlob) return;
    const id = window.setTimeout(() => {
      if (blobUrlRef.current) URL.revokeObjectURL(blobUrlRef.current);
      const next = URL.createObjectURL(currentBlob);
      blobUrlRef.current = next;
      setBlobUrl({ key: current?.url ?? "", url: next });
      setNat(null);
    }, 0);
    return () => window.clearTimeout(id);
  }, [current?.url, currentBlob]);

  // Free the last object URL when the reader unmounts.
  useEffect(
    () => () => {
      if (blobUrlRef.current) URL.revokeObjectURL(blobUrlRef.current);
    },
    [],
  );

  // Track the host width so the page fits the column (re-measure on resize).
  useEffect(() => {
    const measure = () => {
      if (hostRef.current) setHostW(hostRef.current.clientWidth);
    };
    measure();
    const ro =
      typeof ResizeObserver !== "undefined" ? new ResizeObserver(measure) : null;
    if (ro && hostRef.current) ro.observe(hostRef.current);
    window.addEventListener("resize", measure);
    return () => {
      ro?.disconnect();
      window.removeEventListener("resize", measure);
    };
  }, []);

  // New page → land at the top.
  useLayoutEffect(() => {
    if (lastPageRef.current !== page) {
      lastPageRef.current = page;
      const host = hostRef.current;
      if (host) {
        host.scrollTop = 0;
        host.scrollLeft = 0;
      }
    }
  }, [page]);

  // Display width: fit the column at zoom 1, never upscale past the photo's
  // own pixels, scale from there.
  const baseWidth = useMemo(() => {
    const w = Math.max(hostW > 0 ? hostW - 32 : 320, 120);
    if (!nat) return w;
    const fitWidth = rotation % 180 ? w * (nat.w / Math.max(nat.h, 1)) : w;
    return Math.min(nat.w || fitWidth, fitWidth);
  }, [hostW, nat, rotation]);
  const displayW = Math.max(60, Math.round(baseWidth * zoom));

  const toggleFullscreen = useCallback(() => {
    const el = rootRef.current;
    if (!el) return;
    if (document.fullscreenElement) {
      void document.exitFullscreen().catch(() => {
        /* user may have exited already */
      });
    } else {
      void el.requestFullscreen().catch(() => {
        /* fullscreen not supported or denied */
      });
    }
  }, []);

  useEffect(() => {
    const onChange = () => setIsFullscreen(!!document.fullscreenElement);
    document.addEventListener("fullscreenchange", onChange);
    return () => document.removeEventListener("fullscreenchange", onChange);
  }, []);

  // Direct manipulation: swipe in any direction flips pages, pinch zooms
  // around the fingers, drags pan when zoomed in, double-tap toggles zoom.
  useReaderGestures({
    hostRef,
    page,
    pageCount: numPages,
    onFlip: (dir) => goTo(page + dir),
    zoom,
    onZoom: setZoomRaw,
    // Preview through the same channel the commit uses (the image's width), so
    // releasing the pinch clears to the zoom we are about to commit instead of
    // snapping back to the pre-pinch size.
    onZoomPreview: (z) => {
      const img = imgRef.current;
      if (!img) return;
      img.style.width = z === null ? "" : `${Math.max(60, Math.round(baseWidth * z))}px`;
    },
    clampZoom,
    isDrawMode: () => false,
    onDoubleTap: () => setZoom(Math.abs(zoom - 1) < 0.02 ? 2 : 1),
  });

  // Keyboard navigation: arrows flip, House/End jump, +/- zoom, 0 resets, F
  // toggles fullscreen.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const t = e.target as HTMLElement | null;
      if (t && (t.tagName === "INPUT" || t.tagName === "TEXTAREA" || t.isContentEditable)) return;
      switch (e.key) {
        case "ArrowRight":
        case "ArrowDown":
        case "PageDown":
          e.preventDefault();
          goTo(page + 1);
          break;
        case "ArrowLeft":
        case "ArrowUp":
        case "PageUp":
          e.preventDefault();
          goTo(page - 1);
          break;
        case "House":
          e.preventDefault();
          goTo(1);
          break;
        case "End":
          e.preventDefault();
          goTo(numPages);
          break;
        case "+":
        case "=":
          e.preventDefault();
          setZoom(zoom + 0.1);
          break;
        case "-":
        case "_":
          e.preventDefault();
          setZoom(zoom - 0.1);
          break;
        case "0":
          e.preventDefault();
          setZoom(1);
          break;
        case "f":
        case "F":
          e.preventDefault();
          toggleFullscreen();
          break;
      }
    };
    const root = rootRef.current;
    root?.addEventListener("keydown", onKey);
    return () => root?.removeEventListener("keydown", onKey);
  }, [page, numPages, goTo, toggleFullscreen, zoom]);

  const commitPage = (raw: string) => {
    const n = parseInt(raw, 10);
    if (!Number.isFinite(n) || !numPages) return;
    const clamped = Math.min(Math.max(1, n), numPages);
    setPageInput(String(clamped));
    if (clamped !== page) onPageChange(clamped);
  };

  const scrubCommit = useCallback(
    (n: number) => {
      window.clearTimeout(scrubTimer.current);
      scrubTimer.current = window.setTimeout(() => {
        scrubTimer.current = undefined;
        goTo(n);
      }, 120);
    },
    [goTo],
  );
  useEffect(
    () => () => {
      window.clearTimeout(scrubTimer.current);
    },
    [],
  );
  if (scrub !== null && scrub === page) {
    setScrub(null);
  }

  if (numPages === 0) {
    return (
      <div className="paper-card flex flex-col items-center gap-3 px-6 py-16 text-center">
        <WarningCircle className="size-10 text-muted-foreground" />
        <h2 className="font-serif text-xl font-bold">This photo document has no pages</h2>
        <p className="max-w-md text-sm text-muted-foreground">
          It may still be processing : try reloading the page.
        </p>
      </div>
    );
  }

  const sliderValue = scrub ?? Math.min(page, numPages || 1);

  return (
    <div
      ref={rootRef}
      tabIndex={0}
      aria-label="Document reading area. Focus here to use keyboard reading controls."
      className="paper-card nexus-reader-root relative flex flex-col overflow-hidden focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/40"
    >
      {/* Viewer toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2 border-b border-border px-4 py-2.5">
        <p className="flex items-center gap-2 text-xs font-medium text-muted-foreground">
          <span className="text-primary">In-app photo viewer</span>
          {!currentBlob && <CircleNotch className="size-3 animate-spin" />}
        </p>
        <div className="flex items-center gap-2">
          <Button
            type="button"
            variant="ghost"
            size="icon-sm"
            disabled={page <= 1}
            onClick={() => goTo(page - 1)}
            aria-label="Previous page"
          >
            <CaretLeft className="size-4" />
          </Button>
          <div className="flex items-center gap-1.5">
            <input
              value={pageInput}
              onChange={(e) => setPageInput(e.target.value.replace(/[^0-9]/g, "").slice(0, 5))}
              onKeyDown={(e) => {
                if (e.key === "Enter") commitPage(pageInput);
              }}
              onFocus={(e) => e.target.select()}
              onBlur={() => commitPage(pageInput)}
              inputMode="numeric"
              aria-label="Go to page"
              className="h-7 w-12 rounded-md border border-border bg-background text-center text-xs font-semibold outline-none focus:border-ring focus:ring-2 focus:ring-ring/30"
            />
            <span className="text-xs font-medium text-muted-foreground">/ {numPages}</span>
          </div>
          <Button
            type="button"
            variant="ghost"
            size="icon-sm"
            disabled={page >= numPages}
            onClick={() => goTo(page + 1)}
            aria-label="Next page"
          >
            <CaretRight className="size-4" />
          </Button>
          <Button
            type="button"
            variant="ghost"
            size="icon-sm"
            onClick={rotatePage}
            disabled={!showUrl}
            title={`Rotate page clockwise (currently ${rotation}°)`}
            aria-label={`Rotate page clockwise, currently ${rotation} degrees`}
          >
            <ArrowClockwise className="size-4" />
          </Button>
          <Button
            type="button"
            variant="ghost"
            size="icon-sm"
            onClick={toggleFullscreen}
            title={isFullscreen ? "Exit fullscreen (F or Esc)" : "Fullscreen (F)"}
            aria-label={isFullscreen ? "Exit fullscreen" : "Enter fullscreen"}
          >
            {isFullscreen ? <CornersIn className="size-4" /> : <CornersOut className="size-4" />}
          </Button>
        </div>
      </div>

      {/* Tools row: zoom */}
      <div className="flex flex-wrap items-center gap-2 border-b border-border bg-muted/30 px-4 py-2">
        <div className="flex items-center gap-1">
          <Button
            type="button"
            variant="ghost"
            size="icon-sm"
            onClick={() => setZoom(zoom - 0.1)}
            aria-label="Zoom out"
          >
            <MagnifyingGlassMinus className="size-4" />
          </Button>
          <span className="w-11 text-center text-xs font-semibold text-muted-foreground">
            {Math.round(zoom * 100)}%
          </span>
          <Button
            type="button"
            variant="ghost"
            size="icon-sm"
            onClick={() => setZoom(zoom + 0.1)}
            aria-label="Zoom in"
          >
            <MagnifyingGlassPlus className="size-4" />
          </Button>
          <Button
            type="button"
            variant="ghost"
            size="icon-sm"
            disabled={zoom === 1}
            onClick={() => setZoom(1)}
            title="Fit page width (double-tap the page toggles zoom)"
            aria-label="Fit page width"
          >
            <ArrowsHorizontal className="size-4" />
          </Button>
        </div>
        <span className="ml-auto hidden text-[11px] text-muted-foreground md:block">
          Swipe & scroll flip pages · pinch to zoom · drag to pan when zoomed · double-tap toggles
        </span>
      </div>

      {/* Page */}
      <div
        ref={hostRef}
        className="nexus-pdf-host max-h-[75vh] min-h-0 overflow-auto bg-[#525659] p-4"
        style={{ userSelect: "none", touchAction: "pan-y", overscrollBehaviorX: "none" }}
      >
        {showUrl && (
          <div
            className="relative mx-auto"
            style={{
              width: `${rotation % 180 ? displayW * (nat?.h ?? 1) / Math.max(nat?.w ?? 1, 1) : displayW}px`,
              height: `${rotation % 180 ? displayW : displayW * (nat?.h ?? 1) / Math.max(nat?.w ?? 1, 1)}px`,
              transition: isEased ? "width .18s ease-out, height .18s ease-out" : "none",
            }}
          >
          <img
            ref={imgRef}
            src={showUrl}
            onLoad={() =>
              setNat({
                w: imgRef.current?.naturalWidth ?? 0,
                h: imgRef.current?.naturalHeight ?? 0,
              })
            }
            draggable={false}
            // max-w-none: Tailwind's preflight caps every img at its container's
            // width, which would silently clamp the page back to the fit size the
            // moment zoom passed ~100% (the counter kept climbing, the page
            // didn't) — zoom here must own the width instead.
            className="nexus-img-page block max-w-none"
            style={{
              width: `${displayW}px`,
              height: "auto",
              position: "absolute",
              left: "50%",
              top: "50%",
              transform: `translate(-50%, -50%) rotate(${rotation}deg)`,
              transformOrigin: "center center",
              // Direct pinch must track the fingers with no lag, so the
              // transition only arms for control/keyboard-driven changes.
              transition: isEased ? "width .18s ease-out" : "none",
            }}
            alt={`Page ${page} of ${numPages}`}
          />
          </div>
        )}
        {!showUrl && (
          <div className="flex h-64 items-center justify-center text-sm text-muted-foreground">
            {currentBlob === null && pageLoadFailed ? (
              <>
                <WarningCircle className="mr-2 size-4" /> Could not load this page. Navigate away and back to retry.
              </>
            ) : currentBlob === null ? (
              <>
                <CircleNotch className="mr-2 size-4 animate-spin" /> Loading page…
              </>
            ) : (
              <>
                <WarningCircle className="mr-2 size-4" /> Could not display this page
              </>
            )}
          </div>
        )}
      </div>

      {/* Status bar: page scrubber + position */}
      <div className="flex items-center gap-3 border-t border-border bg-muted/20 px-4 py-2">
        <input
          type="range"
          min={1}
          max={numPages || 1}
          value={sliderValue}
          onChange={(e) => {
            const n = Number(e.target.value);
            setScrub(n);
            scrubCommit(n);
          }}
          aria-label="Scrub through pages"
          className="nexus-range h-1.5 min-w-0 flex-1 cursor-pointer"
        />
        <span className="shrink-0 text-xs font-semibold tabular-nums text-muted-foreground">
          {page} / {numPages}
        </span>
      </div>
    </div>
  );
}