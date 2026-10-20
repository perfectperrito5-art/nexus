import { Button } from "@/components/ui/button";
import * as pdfjsLib from "pdfjs-dist";
import workerUrl from "pdfjs-dist/build/pdf.worker.min.mjs?url";
import { CaretLeft } from "@phosphor-icons/react/dist/csr/CaretLeft";
import { CaretRight } from "@phosphor-icons/react/dist/csr/CaretRight";
import { CircleNotch } from "@phosphor-icons/react/dist/csr/CircleNotch";
import { WarningCircle } from "@phosphor-icons/react/dist/csr/WarningCircle";
import { CornersOut } from "@phosphor-icons/react/dist/csr/CornersOut";
import { CornersIn } from "@phosphor-icons/react/dist/csr/CornersIn";
import { useCallback, useEffect, useRef, useState } from "react";

pdfjsLib.GlobalWorkerOptions.workerSrc = workerUrl;

type ReadingMode = "focused" | "continuous";

interface PresentationReaderProps {
  blob: Blob;
  page: number;
  onPageChange: (page: number) => void;
  jumpSignal?: { page: number; nonce: number } | null;
  onRenderError?: () => void;
}

/** A quiet, slide-first reader for converted PowerPoint PDFs. */
export function PresentationReader({
  blob,
  page,
  onPageChange,
  jumpSignal,
  onRenderError,
}: PresentationReaderProps) {
  const [pdf, setPdf] = useState<pdfjsLib.PDFDocumentProxy | null>(null);
  const [mode, setMode] = useState<ReadingMode>("focused");
  const [error, setError] = useState(false);
  const [rendering, setRendering] = useState(true);
  const [hostWidth, setHostWidth] = useState(760);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const rootRef = useRef<HTMLElement | null>(null);
  const focusedCanvas = useRef<HTMLCanvasElement>(null);
  const continuousHost = useRef<HTMLDivElement>(null);
  const pageNodes = useRef(new Map<number, HTMLDivElement>());
  const renderTasks = useRef<pdfjsLib.RenderTask[]>([]);
  const pageRef = useRef(page);
  const didReportError = useRef(false);
  pageRef.current = page;

  useEffect(() => {
    if (error && !didReportError.current) {
      didReportError.current = true;
      onRenderError?.();
    }
  }, [error, onRenderError]);

  useEffect(() => {
    let alive = true;
    let task: pdfjsLib.PDFDocumentLoadingTask | null = null;
    let loaded: pdfjsLib.PDFDocumentProxy | null = null;
    setRendering(true);
    setError(false);
    didReportError.current = false;
    void (async () => {
      try {
        const data = await blob.arrayBuffer();
        task = pdfjsLib.getDocument({ data });
        loaded = await task.promise;
        if (alive) setPdf(loaded);
        else void task!.destroy();
      } catch {
        if (alive) {
          setError(true);
          setRendering(false);
        }
      }
    })();
    return () => {
      alive = false;
      renderTasks.current.forEach((task) => task.cancel());
      renderTasks.current = [];
      if (task) void task.destroy();
      setPdf(null);
    };
  }, [blob]);

  useEffect(() => {
    if (!pdf) return;
    const clamped = Math.max(1, Math.min(pdf.numPages, page));
    if (clamped !== page) onPageChange(clamped);
  }, [pdf, page, onPageChange]);

  useEffect(() => {
    const host = rootRef.current;
    if (!host) return;
    const update = () => setHostWidth(Math.max(180, Math.min(host.clientWidth - 48, 1400)));
    update();
    const observer = new ResizeObserver(update);
    observer.observe(host);
    return () => observer.disconnect();
  }, []);

  const renderPage = useCallback(async (
    pageNumber: number,
    canvas: HTMLCanvasElement,
    width: number,
  ) => {
    if (!pdf) return;
    const pdfPage = await pdf.getPage(pageNumber);
    const natural = pdfPage.getViewport({ scale: 1 });
    const scale = Math.max(0.2, Math.min(width / natural.width, 2.2));
    const viewport = pdfPage.getViewport({ scale });
    const ratio = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = Math.floor(viewport.width * ratio);
    canvas.height = Math.floor(viewport.height * ratio);
    canvas.style.width = `${Math.floor(viewport.width)}px`;
    canvas.style.height = `${Math.floor(viewport.height)}px`;
    const context = canvas.getContext("2d");
    if (!context) return;
    context.setTransform(ratio, 0, 0, ratio, 0, 0);
    const task = pdfPage.render({ canvas: null, canvasContext: context, viewport });
    renderTasks.current.push(task);
    try {
      await task.promise;
    } catch (error) {
      if (!(error instanceof Error && error.name === "RenderingCancelledException")) throw error;
    } finally {
      renderTasks.current = renderTasks.current.filter((item) => item !== task);
    }
  }, [pdf]);

  useEffect(() => {
    if (!pdf || mode !== "focused" || !focusedCanvas.current) return;
    let alive = true;
    setRendering(true);
    void renderPage(page, focusedCanvas.current, Math.min(hostWidth, 1200))
      .catch(() => { if (alive) setError(true); })
      .finally(() => { if (alive) setRendering(false); });
    return () => {
      alive = false;
      renderTasks.current.forEach((task) => task.cancel());
      renderTasks.current = [];
    };
  }, [pdf, mode, page, hostWidth, renderPage]);

  useEffect(() => {
    if (!pdf || mode !== "continuous" || !continuousHost.current) return;
    let alive = true;
    let hasRenderedVisibleSlide = false;
    const host = continuousHost.current;
    setRendering(true);

    // Render slides only near the viewport to avoid excessive canvas memory
    // use for large lecture decks.
    const canvases = host.querySelectorAll<HTMLCanvasElement>("canvas[data-slide]");
    canvases.forEach((canvas) => {
      canvas.width = 0;
      canvas.height = 0;
      canvas.dataset.rendered = "";
    });

    const observer = new IntersectionObserver((entries) => {
      for (const entry of entries) {
        if (!entry.isIntersecting || !alive) continue;
        const node = entry.target as HTMLDivElement;
        const number = Number(node.dataset.slidePage);
        const canvas = node.querySelector<HTMLCanvasElement>("canvas[data-slide]");
        if (!canvas || !number || canvas.dataset.rendered === "true" || canvas.dataset.rendered === "loading") continue;
        canvas.dataset.rendered = "loading";
        void renderPage(number, canvas, Math.min(hostWidth, 1200))
          .then(() => {
            if (!alive) return;
            canvas.dataset.rendered = "true";
            if (!hasRenderedVisibleSlide) {
              hasRenderedVisibleSlide = true;
              setRendering(false);
            }
          })
          .catch((error) => {
            if (!alive || (error instanceof Error && error.name === "RenderingCancelledException")) return;
            canvas.dataset.rendered = "failed";
            setError(true);
            setRendering(false);
          });
      }
    }, { root: host, rootMargin: "600px 0px" });

    pageNodes.current.forEach((node) => observer.observe(node));
    const target = pageNodes.current.get(pageRef.current);
    if (target) target.scrollIntoView({ block: "start", behavior: "auto" });

    return () => {
      alive = false;
      observer.disconnect();
      renderTasks.current.forEach((task) => task.cancel());
      renderTasks.current = [];
    };
  }, [pdf, mode, hostWidth, renderPage]);

  useEffect(() => {
    if (!jumpSignal) return;
    const next = Math.max(1, Math.min(pdf?.numPages ?? 1, jumpSignal.page));
    onPageChange(next);
    if (mode === "continuous") {
      requestAnimationFrame(() => pageNodes.current.get(next)?.scrollIntoView({ block: "start", behavior: "smooth" }));
    }
  }, [jumpSignal, mode, pdf, onPageChange]);

  useEffect(() => {
    if (!pdf || mode !== "continuous" || !continuousHost.current) return;
    const host = continuousHost.current;
    const updateCurrent = () => {
      const hostRect = host.getBoundingClientRect();
      let bestPage = pageRef.current;
      let bestDistance = Number.POSITIVE_INFINITY;
      pageNodes.current.forEach((node, number) => {
        const rect = node.getBoundingClientRect();
        const distance = Math.abs(rect.top - hostRect.top - 16);
        if (distance < bestDistance) {
          bestDistance = distance;
          bestPage = number;
        }
      });
      if (bestPage !== pageRef.current) onPageChange(bestPage);
    };
    host.addEventListener("scroll", updateCurrent, { passive: true });
    return () => host.removeEventListener("scroll", updateCurrent);
  }, [pdf, mode, onPageChange]);

  const changeMode = (next: ReadingMode) => {
    if (next === mode) return;
    setMode(next);
  };

  const toggleFullscreen = useCallback(() => {
    const element = rootRef.current;
    if (!element) return;
    if (document.fullscreenElement) {
      void document.exitFullscreen().catch(() => {});
    } else {
      void element.requestFullscreen().catch(() => {});
    }
  }, []);

  useEffect(() => {
    const syncFullscreen = () => setIsFullscreen(document.fullscreenElement === rootRef.current);
    document.addEventListener("fullscreenchange", syncFullscreen);
    return () => document.removeEventListener("fullscreenchange", syncFullscreen);
  }, []);

  const count = pdf?.numPages ?? 0;

  if (error) {
    return (
      <div className="paper-card flex min-h-64 items-center justify-center gap-2 px-6 text-sm text-muted-foreground">
        <WarningCircle className="size-4" /> This presentation could not be rendered.
      </div>
    );
  }

  return (
    <section ref={rootRef} className={`relative flex flex-col overflow-hidden border border-border/70 bg-background ${isFullscreen ? "h-screen w-screen rounded-none" : "rounded-[1.25rem]"}`}>
      
      <div className="flex flex-wrap items-center gap-2 border-b border-border/70 px-3 py-2">
        <span className="mr-auto text-xs font-medium text-muted-foreground">
          {count ? `Slide ${page} of ${count}` : "Preparing slides"}
        </span>
        <div className="flex items-center gap-1 rounded-xl bg-muted/60 p-1">
          <Button type="button" size="sm" variant={mode === "focused" ? "secondary" : "ghost"} onClick={() => changeMode("focused")} aria-pressed={mode === "focused"}>
            Focused
          </Button>
          <Button type="button" size="sm" variant={mode === "continuous" ? "secondary" : "ghost"} onClick={() => changeMode("continuous")} aria-pressed={mode === "continuous"}>
            All slides
          </Button>
        </div>
        <Button type="button" size="icon-sm" variant="ghost" onClick={toggleFullscreen} disabled={!pdf} title={isFullscreen ? "Exit fullscreen (Esc)" : "Enter fullscreen"} aria-label={isFullscreen ? "Exit fullscreen" : "Enter fullscreen"}>
          {isFullscreen ? <CornersIn className="size-4" /> : <CornersOut className="size-4" />}
        </Button>
      </div>

      {mode === "focused" ? (
        <div className={`flex min-h-64 flex-col items-center gap-3 bg-muted/20 p-3 sm:p-5 ${isFullscreen ? "min-h-0 flex-1 justify-center" : ""}`}>
          <div className={`flex min-h-40 w-full items-center justify-center overflow-auto ${isFullscreen ? "min-h-0 flex-1" : ""}`}>
            <canvas ref={focusedCanvas} className="max-w-full bg-white shadow-sm" />
          </div>
          {rendering && <span className="text-xs text-muted-foreground"><CircleNotch className="mr-1 inline size-3 animate-spin" />Rendering slide…</span>}
          <div className="flex w-full items-center justify-center gap-4">
            <Button type="button" variant="outline" size="sm" disabled={!pdf || page <= 1} onClick={() => onPageChange(Math.max(1, page - 1))}>
              <CaretLeft className="mr-1 size-4" /> Previous
            </Button>
            <span className="min-w-16 text-center text-xs tabular-nums text-muted-foreground">{page} / {count || "—"}</span>
            <Button type="button" variant="outline" size="sm" disabled={!pdf || page >= count} onClick={() => onPageChange(Math.min(count, page + 1))}>
              Next <CaretRight className="ml-1 size-4" />
            </Button>
          </div>
        </div>
      ) : (
        <div ref={continuousHost} className={`min-h-0 space-y-5 overflow-auto bg-muted/20 p-4 sm:p-6 ${isFullscreen ? "flex-1 max-h-none" : "max-h-[78vh]"}`} aria-label="All presentation slides">
          {pdf && Array.from({ length: count }, (_, index) => index + 1).map((number) => (
            <div
              key={number}
              ref={(node) => {
                if (node) pageNodes.current.set(number, node);
                else pageNodes.current.delete(number);
              }}
              className={`mx-auto flex w-fit max-w-full flex-col items-center gap-2 scroll-mt-4 rounded-lg transition-shadow ${number === page ? "ring-1 ring-primary/25" : ""}`}
              data-slide-page={number}
            >
              <canvas data-slide={number} className="max-w-full bg-white shadow-sm" />
              <span className="text-[11px] tabular-nums text-muted-foreground">{number}</span>
            </div>
          ))}
          {rendering && <div className="flex items-center justify-center gap-2 py-3 text-xs text-muted-foreground"><CircleNotch className="size-3 animate-spin" />Preparing slides…</div>}
        </div>
      )}
    </section>
  );
}
