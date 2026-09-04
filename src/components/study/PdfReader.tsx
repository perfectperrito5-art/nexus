import { softBg, type StudyAnnotation } from "./annotations";
import { SelectionToolbar } from "./SelectionToolbar";
import { useAnnotations } from "./use-annotations";
import { Button } from "@/components/ui/button";
import * as pdfjsLib from "pdfjs-dist";
import workerUrl from "pdfjs-dist/build/pdf.worker.min.mjs?url";
import {
  AlertCircle,
  ChevronLeft,
  ChevronRight,
  Eraser,
  Loader2,
  Maximize,
  Pencil,
  ZoomIn,
  ZoomOut,
} from "lucide-react";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";

pdfjsLib.GlobalWorkerOptions.workerSrc = workerUrl;

interface TextItemLike {
  str: string;
  transform: number[];
  width: number;
  height: number;
}

/** A pen stroke. Points are stored in PDF-viewport units (before zoom), so
 *  they stay aligned no matter how much the reader is zoomed in/out. */
interface PenStroke {
  color: string;
  points: { x: number; y: number }[];
}

type PageStrokes = Record<string, PenStroke[]>;

const DRAW_STORE_PREFIX = "nexus:drawings:v1:";
const PEN_COLORS = [
  { value: "#fde047", label: "Yellow" },
  { value: "#f472b6", label: "Pink" },
  { value: "#60a5fa", label: "Sky" },
  { value: "#34d399", label: "Mint" },
];
const MIN_ZOOM = 0.5;
const MAX_ZOOM = 3;

function clampZoom(z: number) {
  return Math.min(MAX_ZOOM, Math.max(MIN_ZOOM, Math.round(z * 100) / 100));
}

function loadStrokes(documentId: string): PageStrokes {
  try {
    const raw = localStorage.getItem(DRAW_STORE_PREFIX + documentId);
    return raw ? (JSON.parse(raw) as PageStrokes) : {};
  } catch {
    return {};
  }
}

function saveStrokes(documentId: string, strokes: PageStrokes) {
  try {
    localStorage.setItem(DRAW_STORE_PREFIX + documentId, JSON.stringify(strokes));
  } catch {
    // storage full — pen notes are best-effort
  }
}

interface PdfReaderProps {
  documentId: string;
  blob: Blob;
  /** Controlled current page (1-based). */
  page: number;
  onPageChange: (page: number) => void;
  /** External requests to jump to a page (e.g. clicking an annotation). */
  jumpSignal?: { page: number; nonce: number } | null;
}

export function PdfReader({ documentId, blob, page, onPageChange, jumpSignal }: PdfReaderProps) {
  const { annotations, loaded, addHighlight, addComment } = useAnnotations(documentId);
  const [pdf, setPdf] = useState<pdfjsLib.PDFDocumentProxy | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [rendering, setRendering] = useState(true);
  const [zoom, setZoom] = useState(1);
  const [pageInput, setPageInput] = useState(String(page));
  const [drawMode, setDrawMode] = useState(false);
  const [penColor, setPenColor] = useState(PEN_COLORS[0].value);
  const containerRef = useRef<HTMLDivElement>(null);
  const drawCanvasRef = useRef<HTMLCanvasElement>(null);
  const scaleRef = useRef(1);
  const strokesRef = useRef<PageStrokes>(loadStrokes(documentId));
  const activeStroke = useRef<PenStroke | null>(null);
  const lastFlip = useRef(0);
  // Bumped whenever pen strokes change so toolbar state (eraser availability)
  // re-renders without re-rendering the PDF page itself.
  const [, setPenVersion] = useState(0);
  // Live values for the imperative pointer handlers (avoids re-rendering the
  // whole page every time the tool toggles).
  const drawModeRef = useRef(drawMode);
  const penColorRef = useRef(penColor);
  const [sel, setSel] = useState<{ quote: string; x: number; y: number } | null>(null);

  useEffect(() => {
    drawModeRef.current = drawMode;
  }, [drawMode]);
  useEffect(() => {
    penColorRef.current = penColor;
  }, [penColor]);

  const numPages = pdf?.numPages ?? 0;
  const goTo = useCallback(
    (n: number) => {
      if (!numPages) return;
      onPageChange(Math.min(Math.max(1, n), numPages));
    },
    [numPages, onPageChange],
  );

  // Jump to a page when the annotations panel asks for it.
  useEffect(() => {
    if (jumpSignal && pdf && jumpSignal.page >= 1 && jumpSignal.page <= pdf.numPages) {
      onPageChange(jumpSignal.page);
    }
  }, [jumpSignal, pdf, onPageChange]);

  // Load the PDF document.
  useEffect(() => {
    let alive = true;
    setPdf(null);
    setError(null);
    (async () => {
      try {
        const data = await blob.arrayBuffer();
        const doc = await pdfjsLib.getDocument({ data }).promise;
        if (alive) {
          setPdf(doc);
          onPageChange(1);
        }
      } catch (err) {
        if (alive) {
          setError(err instanceof Error ? err.message : "Could not open this PDF");
        }
      }
    })();
    return () => {
      alive = false;
    };
  }, [blob, onPageChange]);

  // Keep the page input in sync with the controlled page.
  useEffect(() => {
    setPageInput(String(page));
  }, [page]);

  const pageHighlights = useMemo(
    () =>
      annotations.filter(
        (a): a is StudyAnnotation & { quote: string } =>
          a.kind === "highlight" && !!a.quote && a.page === page,
      ),
    [annotations, page],
  );

  /** Paint saved + in-progress pen strokes onto the overlay canvas. */
  const redrawOverlay = useCallback(() => {
    const canvas = drawCanvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    const scale = scaleRef.current;
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    const all = strokesRef.current[page] ?? [];
    ctx.save();
    ctx.lineCap = "round";
    ctx.lineJoin = "round";
    for (const s of all) {
      if (s.points.length === 0) continue;
      ctx.strokeStyle = s.color;
      ctx.fillStyle = s.color;
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.moveTo(s.points[0].x * scale, s.points[0].y * scale);
      for (let i = 1; i < s.points.length; i++) {
        ctx.lineTo(s.points[i].x * scale, s.points[i].y * scale);
      }
      ctx.stroke();
      if (s.points.length === 1) {
        ctx.beginPath();
        ctx.arc(s.points[0].x * scale, s.points[0].y * scale, 1.6, 0, Math.PI * 2);
        ctx.fill();
      }
    }
    ctx.restore();
  }, [page]);

  // Render the current page (canvas + text layer + pen overlay) whenever
  // the page, zoom or highlights change.
  useEffect(() => {
    const host = containerRef.current;
    if (!pdf || !host) return;
    let cancelled = false;

    (async () => {
      setRendering(true);
      host.replaceChildren();

      try {
        const pdfPage = await pdf.getPage(page);
        const baseViewport = pdfPage.getViewport({ scale: 1 });
        const width = Math.min(host.clientWidth || 720, 900);
        const fitScale = width / baseViewport.width;
        const scale = fitScale * zoom;
        scaleRef.current = scale;
        const viewport = pdfPage.getViewport({ scale });

        // A relative wrapper (same box as the canvas) anchors the absolutely
        // positioned text + pen overlays exactly over the rendered page.
        const pageWrap = document.createElement("div");
        pageWrap.className = "nexus-pdf-page";
        pageWrap.style.width = `${viewport.width}px`;
        host.appendChild(pageWrap);

        // Canvas with crisp device-pixel rendering.
        const canvas = document.createElement("canvas");
        canvas.className = "block";
        canvas.style.width = "100%";
        canvas.style.height = `${viewport.height}px`;
        const dpr = Math.min(window.devicePixelRatio || 1, 2);
        canvas.width = Math.floor(viewport.width * dpr);
        canvas.height = Math.floor(viewport.height * dpr);
        const ctx = canvas.getContext("2d");
        if (!ctx) throw new Error("Canvas not supported");
        ctx.scale(dpr, dpr);
        await pdfPage.render({ canvas: null, canvasContext: ctx, viewport }).promise;
        if (cancelled) return;
        pageWrap.appendChild(canvas);

        // Text layer (built by hand so we can embed highlight marks).
        const textContent = await pdfPage.getTextContent();
        if (cancelled) return;
        const items = (textContent.items ?? []) as TextItemLike[];

        // Offsets of each span within the concatenated page text.
        const starts: number[] = [];
        let full = "";
        for (const item of items) {
          starts.push(full.length);
          full += item.str;
        }

        // Highlight ranges for this page.
        const ranges: { start: number; end: number; color: string; id: string }[] = [];
        for (const h of pageHighlights) {
          const q = h.quote.trim().toLowerCase();
          if (!q) continue;
          const lower = full.toLowerCase();
          let idx = lower.indexOf(q);
          let count = 0;
          while (idx !== -1 && count < 8) {
            ranges.push({ start: idx, end: idx + h.quote.trim().length, color: h.color ?? "#fde047", id: h._id });
            idx = lower.indexOf(q, idx + 1);
            count += 1;
          }
        }
        ranges.sort((a, b) => a.start - b.start || b.end - a.end);

        const layer = document.createElement("div");
        layer.className = "nexus-pdf-textlayer";
        layer.style.width = `${viewport.width}px`;
        layer.style.height = `${viewport.height}px`;
        layer.style.pointerEvents = drawModeRef.current ? "none" : "auto";
        layer.dataset.page = String(page);

        const transform = (a1: number, b1: number, c1: number, d1: number, e1: number, f1: number) =>
          (a2: number, b2: number, c2: number, d2: number, e2: number, f2: number) => ({
            a: a1 * a2 + c1 * b2,
            b: b1 * a2 + d1 * b2,
            c: a1 * c2 + c1 * d2,
            d: b1 * c2 + d1 * d2,
            e: a1 * e2 + c1 * f2 + e1,
            f: b1 * e2 + d1 * f2 + f1,
          });

        const vt = viewport.transform as [number, number, number, number, number, number];

        items.forEach((item, i) => {
          const itemStart = starts[i];
          const itemEnd = itemStart + item.str.length;
          const intersecting = ranges.filter((r) => r.start < itemEnd && r.end > itemStart);
          const t = transform(...vt)(...(item.transform as [number, number, number, number, number, number]));
          const fontHeight = Math.hypot(t.c, t.d);
          const scaleX = Math.hypot(t.a, t.b);

          const span = document.createElement("span");
          span.className = "nexus-pdf-span";
          span.style.left = `${t.e}px`;
          span.style.top = `${t.f}px`;
          span.style.fontSize = `${fontHeight}px`;
          span.style.transform = `scaleX(${scaleX / fontHeight})`;
          span.style.transformOrigin = "0% 0%";

          if (intersecting.length === 0) {
            span.textContent = item.str;
          } else {
            let pos = 0;
            for (const r of intersecting) {
              const s = Math.max(r.start, itemStart) - itemStart;
              const e = Math.min(r.end, itemEnd) - itemStart;
              if (s > pos) span.appendChild(document.createTextNode(item.str.slice(pos, s)));
              const mark = document.createElement("mark");
              mark.className = "nexus-mark";
              mark.dataset.annotation = r.id;
              mark.style.background = softBg(r.color);
              mark.textContent = item.str.slice(Math.max(s, pos), e);
              span.appendChild(mark);
              pos = e;
            }
            if (pos < item.str.length) span.appendChild(document.createTextNode(item.str.slice(pos)));
          }
          layer.appendChild(span);
        });

        pageWrap.appendChild(layer);

        // Pen overlay canvas (above the text layer; only captures input in
        // draw mode). Sized like the page canvas so strokes align perfectly.
        const drawCanvas = document.createElement("canvas");
        drawCanvas.className = "nexus-draw-canvas block";
        drawCanvas.style.width = "100%";
        drawCanvas.style.height = `${viewport.height}px`;
        drawCanvas.width = Math.floor(viewport.width * dpr);
        drawCanvas.height = Math.floor(viewport.height * dpr);
        drawCanvas.dataset.page = String(page);
        drawCanvas.style.pointerEvents = drawModeRef.current ? "auto" : "none";
        const dctx = drawCanvas.getContext("2d");
        if (dctx) dctx.setTransform(dpr, 0, 0, dpr, 0, 0);
        drawCanvasRef.current = drawCanvas;

        const onPointerDown = (e: PointerEvent) => {
          if (!drawModeRef.current) return;
          e.preventDefault();
          const rect = drawCanvas.getBoundingClientRect();
          const x = (e.clientX - rect.left) / scaleRef.current;
          const y = (e.clientY - rect.top) / scaleRef.current;
          activeStroke.current = { color: penColorRef.current, points: [{ x, y }] };
          drawCanvas.setPointerCapture(e.pointerId);
        };
        const onPointerMove = (e: PointerEvent) => {
          const stroke = activeStroke.current;
          if (!stroke) return;
          e.preventDefault();
          const rect = drawCanvas.getBoundingClientRect();
          const x = (e.clientX - rect.left) / scaleRef.current;
          const y = (e.clientY - rect.top) / scaleRef.current;
          stroke.points.push({ x, y });
          const sctx = drawCanvas.getContext("2d");
          if (!sctx) return;
          const scaleNow = scaleRef.current;
          sctx.lineCap = "round";
          sctx.lineJoin = "round";
          sctx.strokeStyle = stroke.color;
          sctx.fillStyle = stroke.color;
          sctx.lineWidth = 2.5;
          sctx.beginPath();
          sctx.moveTo(stroke.points[0].x * scaleNow, stroke.points[0].y * scaleNow);
          for (let i = 1; i < stroke.points.length; i++) {
            sctx.lineTo(stroke.points[i].x * scaleNow, stroke.points[i].y * scaleNow);
          }
          sctx.stroke();
        };
        const onPointerUp = () => {
          const stroke = activeStroke.current;
          activeStroke.current = null;
          if (!stroke || stroke.points.length === 0) return;
          const existing = strokesRef.current[page] ?? [];
          existing.push(stroke);
          strokesRef.current[page] = existing;
          saveStrokes(documentId, strokesRef.current);
          setPenVersion((v) => v + 1);
          redrawOverlay();
        };
        drawCanvas.addEventListener("pointerdown", onPointerDown);
        drawCanvas.addEventListener("pointermove", onPointerMove);
        drawCanvas.addEventListener("pointerup", onPointerUp);
        drawCanvas.addEventListener("pointercancel", onPointerUp);

        pageWrap.appendChild(drawCanvas);
        redrawOverlay();
        setRendering(false);
      } catch (err) {
        if (!cancelled) {
          setError(err instanceof Error ? err.message : "Could not render this page");
          setRendering(false);
        }
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [pdf, page, zoom, pageHighlights, documentId, redrawOverlay]);

  // Scrolling to the very top/bottom of a page flips to the previous/next
  // one; Ctrl/Cmd + wheel zooms instead of scrolling.
  useEffect(() => {
    const host = containerRef.current;
    if (!host) return;
    const onWheel = (e: WheelEvent) => {
      if (e.ctrlKey || e.metaKey) {
        e.preventDefault();
        const delta = e.deltaY < 0 ? 0.15 : -0.15;
        setZoom((z) => clampZoom(z + delta));
        return;
      }
      const atTop = host.scrollTop <= 0;
      const atBottom = host.scrollTop + host.clientHeight >= host.scrollHeight - 2;
      const goingUp = e.deltaY < 0;
      if ((goingUp && atTop) || (!goingUp && atBottom)) {
        const now = Date.now();
        if (now - lastFlip.current > 350) {
          lastFlip.current = now;
          e.preventDefault();
          goTo(page + (goingUp ? -1 : 1));
        }
      }
    };
    host.addEventListener("wheel", onWheel, { passive: false });
    return () => host.removeEventListener("wheel", onWheel);
  }, [page, goTo]);

  // Keyboard navigation: arrows / PageUp / PageDown flip pages, Home/End
  // jump to the first/last page, +/- zoom, 0 resets, Esc leaves draw mode.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const t = e.target as HTMLElement | null;
      if (t && (t.tagName === "INPUT" || t.tagName === "TEXTAREA" || t.isContentEditable)) return;
      if (!pdf) return;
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
        case "Home":
          e.preventDefault();
          goTo(1);
          break;
        case "End":
          e.preventDefault();
          goTo(pdf.numPages);
          break;
        case "+":
        case "=":
          e.preventDefault();
          setZoom((z) => clampZoom(z + 0.15));
          break;
        case "-":
        case "_":
          e.preventDefault();
          setZoom((z) => clampZoom(z - 0.15));
          break;
        case "0":
          e.preventDefault();
          setZoom(1);
          break;
        case "Escape":
          setDrawMode(false);
          break;
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [pdf, page, goTo]);

  const handleMouseUp = useCallback(() => {
    const selection = window.getSelection();
    const quote = selection?.toString().trim();
    const host = containerRef.current;
    if (!host || !selection || !quote || quote.length < 2 || quote.length > 1200) {
      setSel(null);
      return;
    }
    const anchor = selection.anchorNode as Node | null;
    const focus = selection.focusNode as Node | null;
    if (!host.contains(anchor) && !host.contains(focus)) {
      setSel(null);
      return;
    }
    const rect = selection.getRangeAt(0).getBoundingClientRect();
    if (rect.width === 0 && rect.height === 0) {
      setSel(null);
      return;
    }
    setSel({ quote, x: rect.left + rect.width / 2, y: rect.top });
  }, []);

  useEffect(() => {
    const clear = () => setSel(null);
    document.addEventListener("scroll", clear, true);
    return () => document.removeEventListener("scroll", clear, true);
  }, []);

  const commitPage = (raw: string) => {
    const n = parseInt(raw, 10);
    if (!Number.isFinite(n) || !pdf) return;
    const clamped = Math.min(Math.max(1, n), pdf.numPages);
    onPageChange(clamped);
    setPageInput(String(clamped));
  };

  const clearPageDrawings = () => {
    if (!strokesRef.current[page]?.length) return;
    delete strokesRef.current[page];
    saveStrokes(documentId, strokesRef.current);
    setPenVersion((v) => v + 1);
    redrawOverlay();
  };

  if (error) {
    return (
      <div className="paper-card flex flex-col items-center gap-3 rounded-2xl px-6 py-16 text-center">
        <AlertCircle className="size-10 text-muted-foreground" />
        <h2 className="font-serif text-xl font-bold">Could not open this PDF</h2>
        <p className="max-w-md text-sm text-muted-foreground">{error}</p>
      </div>
    );
  }

  return (
    <div className="paper-card overflow-hidden rounded-2xl">
      {/* Viewer toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2 border-b border-border px-4 py-2.5">
        <p className="flex items-center gap-2 text-xs font-medium text-muted-foreground">
          <span className="text-primary">In-app PDF viewer</span>
          {rendering && <Loader2 className="size-3 animate-spin" />}
        </p>
        <div className="flex items-center gap-2">
          <Button
            variant="ghost"
            size="icon-sm"
            disabled={!pdf || page <= 1 || rendering}
            onClick={() => goTo(page - 1)}
          >
            <ChevronLeft className="size-4" />
          </Button>
          <div className="flex items-center gap-1.5">
            <input
              value={pageInput}
              onChange={(e) => setPageInput(e.target.value.replace(/[^0-9]/g, ""))}
              onKeyDown={(e) => {
                if (e.key === "Enter") commitPage(pageInput);
              }}
              onFocus={(e) => e.target.select()}
              onBlur={() => commitPage(pageInput)}
              inputMode="numeric"
              aria-label="Go to page"
              className="h-7 w-12 rounded-md border border-border bg-background text-center text-xs font-semibold outline-none focus:border-ring focus:ring-2 focus:ring-ring/30"
            />
            <span className="text-xs font-medium text-muted-foreground">
              / {pdf ? numPages : "—"}
            </span>
          </div>
          <Button
            variant="ghost"
            size="icon-sm"
            disabled={!pdf || page >= numPages || rendering}
            onClick={() => goTo(page + 1)}
          >
            <ChevronRight className="size-4" />
          </Button>
        </div>
      </div>

      {/* Tools row: zoom, fit, pen */}
      <div className="flex flex-wrap items-center gap-2 border-b border-border bg-muted/30 px-4 py-2">
        <div className="flex items-center gap-1">
          <Button
            variant="ghost"
            size="icon-sm"
            disabled={!pdf}
            onClick={() => setZoom((z) => clampZoom(z - 0.15))}
            aria-label="Zoom out"
          >
            <ZoomOut className="size-4" />
          </Button>
          <span className="w-11 text-center text-xs font-semibold text-muted-foreground">
            {Math.round(zoom * 100)}%
          </span>
          <Button
            variant="ghost"
            size="icon-sm"
            disabled={!pdf}
            onClick={() => setZoom((z) => clampZoom(z + 0.15))}
            aria-label="Zoom in"
          >
            <ZoomIn className="size-4" />
          </Button>
          <Button
            variant="ghost"
            size="icon-sm"
            disabled={!pdf || zoom === 1}
            onClick={() => setZoom(1)}
            title="Fit page width (Ctrl/Cmd + wheel to zoom)"
            aria-label="Fit page width"
          >
            <Maximize className="size-4" />
          </Button>
        </div>

        <span className="mx-1 hidden h-4 w-px bg-border sm:block" />

        <div className="flex items-center gap-1">
          <Button
            variant={drawMode ? "secondary" : "ghost"}
            size="icon-sm"
            disabled={!pdf}
            onClick={() => setDrawMode((d) => !d)}
            title="Draw on the page (Esc to stop)"
            aria-label="Toggle pen"
          >
            <Pencil className="size-4" />
          </Button>
          {drawMode && (
            <>
              <span className="mx-1 h-4 w-px bg-border" />
              {PEN_COLORS.map((c) => (
                <button
                  key={c.value}
                  type="button"
                  onClick={() => setPenColor(c.value)}
                  title={c.label}
                  aria-label={`Pen color ${c.label}`}
                  className={`size-5 rounded-full border-2 transition-transform hover:scale-110 ${
                    penColor === c.value ? "border-foreground" : "border-transparent"
                  }`}
                  style={{ background: c.value }}
                />
              ))}
              <span className="mx-1 h-4 w-px bg-border" />
              <Button
                variant="ghost"
                size="icon-sm"
                onClick={clearPageDrawings}
                disabled={!strokesRef.current[page]?.length}
                title="Clear this page's pen marks"
                aria-label="Clear pen marks on this page"
              >
                <Eraser className="size-4" />
              </Button>
            </>
          )}
        </div>

        <span className="ml-auto hidden text-[11px] text-muted-foreground md:block">
          {drawMode
            ? "Draw with your finger or mouse · Esc to stop"
            : "Select text to highlight or comment · arrows & scroll flip pages"}
        </span>
      </div>

      {/* Page */}
      <div
        ref={containerRef}
        className="nexus-pdf-host max-h-[75vh] overflow-auto bg-[#525659] p-4"
        onMouseUp={drawMode ? undefined : handleMouseUp}
        style={{ userSelect: drawMode ? "none" : "text" }}
      />

      {sel && (
        <SelectionToolbar
          x={sel.x}
          y={sel.y}
          quote={sel.quote}
          onHighlight={async (color) => {
            await addHighlight({ page, quote: sel.quote, color });
          }}
          onComment={async (note) => {
            await addComment({ page, note, quote: sel.quote });
          }}
          onClose={() => {
            window.getSelection()?.removeAllRanges();
            setSel(null);
          }}
        />
      )}
      {!loaded && (
        <div className="pointer-events-none absolute inset-0 flex items-center justify-center bg-background/60">
          <Loader2 className="size-5 animate-spin text-muted-foreground" />
        </div>
      )}
    </div>
  );
}