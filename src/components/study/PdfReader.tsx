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
  Minimize,
  MoveHorizontal,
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

type PageHighlight = StudyAnnotation & { quote: string };

const DRAW_STORE_PREFIX = "nexus:drawings:v1:";
const PEN_COLORS = [
  { value: "#fde047", label: "Yellow" },
  { value: "#f472b6", label: "Pink" },
  { value: "#60a5fa", label: "Sky" },
  { value: "#34d399", label: "Mint" },
];
const MIN_ZOOM = 0.5;
const MAX_ZOOM = 3;
const HOST_PADDING = 32; // p-4 on both sides of the scroll host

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
  const { annotations, online, addHighlight, addComment } = useAnnotations(documentId);
  const [pdf, setPdf] = useState<pdfjsLib.PDFDocumentProxy | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [rendering, setRendering] = useState(true);
  const [zoom, setZoom] = useState(1);
  const [pageInput, setPageInput] = useState(String(page));
  const [drawMode, setDrawMode] = useState(false);
  const [penColor, setPenColor] = useState(PEN_COLORS[0].value);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [scrub, setScrub] = useState<number | null>(null);
  const rootRef = useRef<HTMLDivElement>(null);
  const containerRef = useRef<HTMLDivElement>(null);
  const drawCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const scaleRef = useRef(1);
  // Pen strokes live in a ref for the imperative canvas code and are mirrored
  // into state so the toolbar can read them safely during render — without
  // re-rendering the PDF page itself (state updates don't re-run the page
  // build effect, whose deps exclude strokes).
  const [strokes, setStrokes] = useState<PageStrokes>(() => loadStrokes(documentId));
  const strokesRef = useRef<PageStrokes>(strokes);
  const activeStroke = useRef<PenStroke | null>(null);
  const lastFlip = useRef(0);
  const lastTap = useRef(0);
  const buildSeq = useRef(0);
  const scrubTimer = useRef<number | undefined>(undefined);
  const pageRef = useRef(page);
  // Live values for the imperative pointer handlers (avoids re-rendering the
  // whole page every time the tool toggles).
  const drawModeRef = useRef(drawMode);
  const penColorRef = useRef(penColor);
  const onlineRef = useRef(online);
  const [sel, setSel] = useState<{ quote: string; x: number; y: number } | null>(null);

  // Keep the render-safe mirrors of external inputs (blob / page) in step.
  // These are guarded render-phase adjustments — the React-recommended
  // replacement for setting state at the top of an effect — so a new
  // document never briefly renders a stale page and the page box always
  // reflects the controlled page without a blank re-render.
  const [loadedBlob, setLoadedBlob] = useState<Blob | null>(blob);
  const [syncedPage, setSyncedPage] = useState(page);
  if (loadedBlob !== blob) {
    setLoadedBlob(blob);
    setPdf(null);
    setError(null);
    setRendering(true);
  }
  if (syncedPage !== page) {
    setSyncedPage(page);
    setPageInput(String(page));
  }

  // Update both the mutable ref (used by the canvas draw code) and the
  // render-safe state mirror in one go.
  const commitStrokes = (next: PageStrokes) => {
    strokesRef.current = next;
    setStrokes(next);
    saveStrokes(documentId, next);
  };

  useEffect(() => {
    drawModeRef.current = drawMode;
  }, [drawMode]);
  useEffect(() => {
    penColorRef.current = penColor;
  }, [penColor]);
  useEffect(() => {
    onlineRef.current = online;
  }, [online]);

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

  // Highlights for the currently visible page. `annotations` is a stable
  // reference, so this memo only changes when the page or the data really
  // changes — that keeps state tweaks (typing a page number, zoom %) from
  // re-rendering the whole PDF page on every keystroke.
  const pageHighlights = useMemo<PageHighlight[]>(
    () =>
      annotations.filter(
        (a): a is PageHighlight => a.kind === "highlight" && !!a.quote && a.page === page,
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

  // Render the current page. The build happens off-screen and the finished
  // page is swapped in at once, so flipping pages never blanks the reader —
  // the previous page stays visible until the next one is ready.
  useEffect(() => {
    const host = containerRef.current;
    if (!pdf || !host) return;
    const seq = ++buildSeq.current;
    let cancelled = false;
    // The page currently on screen (read before the async build and before
    // pageRef syncs to the new page) — used to reset scroll on page changes
    // while preserving position for zoom-only re-renders.
    const wasPage = pageRef.current;

    (async () => {
      setRendering(true);
      try {
        const pdfPage = await pdf.getPage(page);
        if (cancelled || buildSeq.current !== seq) return;
        const baseViewport = pdfPage.getViewport({ scale: 1 });
        const width = Math.min(Math.max(host.clientWidth - HOST_PADDING, 200), 900);
        const fitScale = width / baseViewport.width;
        const scale = fitScale * zoom;
        scaleRef.current = scale;
        const viewport = pdfPage.getViewport({ scale });

        // A relative wrapper (same box as the canvas) anchors the absolutely
        // positioned text + pen overlays exactly over the rendered page.
        const pageWrap = document.createElement("div");
        pageWrap.className = "nexus-pdf-page";
        pageWrap.style.width = `${viewport.width}px`;
        pageWrap.style.height = `${viewport.height}px`;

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
        if (cancelled || buildSeq.current !== seq) return;
        pageWrap.appendChild(canvas);

        // Text layer (built by hand so we can embed highlight marks).
        const textContent = await pdfPage.getTextContent();
        if (cancelled || buildSeq.current !== seq) return;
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
          const current = strokesRef.current[page] ?? [];
          commitStrokes({ ...strokesRef.current, [page]: [...current, stroke] });
          redrawOverlay();
        };
        drawCanvas.addEventListener("pointerdown", onPointerDown);
        drawCanvas.addEventListener("pointermove", onPointerMove);
        drawCanvas.addEventListener("pointerup", onPointerUp);
        drawCanvas.addEventListener("pointercancel", onPointerUp);

        pageWrap.appendChild(drawCanvas);
        if (cancelled || buildSeq.current !== seq) return;

        // Remember scroll context so we can keep the reader position when a
        // zoom change re-renders the same page, and land at the top when the
        // page itself changes.
        const oldScrollTop = host.scrollTop;
        const oldRange = Math.max(host.scrollHeight - host.clientHeight, 1);

        host.replaceChildren(pageWrap);
        drawCanvasRef.current = drawCanvas;
        pageRef.current = page;

        if (wasPage !== page) {
          host.scrollTop = 0;
        } else {
          const newRange = Math.max(host.scrollHeight - host.clientHeight, 1);
          const ratio = Math.min(Math.max(oldScrollTop / oldRange, 0), 1);
          host.scrollTop = Math.round(ratio * newRange);
        }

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
    // pageHighlights is memoised — it only changes when highlights or the
    // page really change, so this effect doesn't re-run on every re-render.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pdf, page, zoom, pageHighlights, documentId, redrawOverlay, onPageChange]);

  useEffect(() => {
    pageRef.current = page;
  }, [page]);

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

  // Touch: swipe left/right (or up/down at a page edge) flips pages with a
  // quick slide; double-tap toggles between fit-width and a closer zoom.
  useEffect(() => {
    const host = containerRef.current;
    if (!host) return;
    let sx = 0;
    let sy = 0;
    let st = 0;
    let tracking = false;
    let moved = false;

    const onDown = (e: PointerEvent) => {
      if (e.pointerType !== "touch") return;
      if (drawModeRef.current) return;
      tracking = true;
      moved = false;
      sx = e.clientX;
      sy = e.clientY;
      st = Date.now();
    };
    const onMove = (e: PointerEvent) => {
      if (!tracking || e.pointerType !== "touch") return;
      if (Math.abs(e.clientX - sx) > 10 || Math.abs(e.clientY - sy) > 10) moved = true;
    };
    const finish = (dx: number, dy: number, dt: number) => {
      if (!pdf) return;
      const fitsV = host.scrollHeight <= host.clientHeight + 2;
      const atTop = host.scrollTop <= 0;
      const atBottom = host.scrollTop + host.clientHeight >= host.scrollHeight - 2;
      const fitsH = host.scrollWidth <= host.clientWidth + 2;
      const atLeft = host.scrollLeft <= 0;
      const atRight = host.scrollLeft + host.clientWidth >= host.scrollWidth - 2;
      const absX = Math.abs(dx);
      const absY = Math.abs(dy);
      const horiz = absX >= absY;
      // Horizontal swipes always flip (except when panning a zoomed page);
      // vertical swipes flip only at the top/bottom edge so normal reading
      // scroll is never hijacked.
      const canH = horiz && (fitsH || (dx < 0 ? atRight : atLeft));
      const canV = !horiz && (fitsV || (dy < 0 ? atBottom : atTop));
      const dist = horiz ? dx : dy;
      const speed = absX + absY === 0 ? 0 : Math.max(absX, absY) / Math.max(dt, 1);
      const flips = (canH || canV) && (Math.max(absX, absY) >= 70 || (Math.max(absX, absY) >= 28 && speed > 0.6));
      if (!flips) return;
      const pageEl = host.firstElementChild as HTMLElement | null;
      if (!pageEl) return;
      const goNext = dist < 0; // swipe left or up → next page
      const target = page + (goNext ? 1 : -1);
      if (target < 1 || target > (pdf?.numPages ?? 0)) {
        // At the first/last page — bounce back instead of flipping.
        const pull = goNext ? -26 : 26;
        pageEl.animate(
          [
            { transform: `translate(${horiz ? pull : 0}px, ${horiz ? 0 : pull}px)` },
            { transform: "translate(0px, 0px)" },
          ],
          { duration: 180, easing: "ease-out" },
        );
        return;
      }
      const travel = goNext ? -80 : 80;
      const anim = pageEl.animate(
        [
          { transform: "translate(0px, 0px)", opacity: 1 },
          {
            transform: horiz ? `translate(${travel}px, 0px)` : `translate(0px, ${travel}px)`,
            opacity: 0.3,
          },
        ],
        { duration: 120, easing: "ease-in" },
      );
      anim.onfinish = () => goTo(target);
    };
    const onUp = (e: PointerEvent) => {
      if (!tracking) return;
      tracking = false;
      if (e.pointerType !== "touch") return;
      const dx = e.clientX - sx;
      const dy = e.clientY - sy;
      const dt = Date.now() - st;
      if (!moved && dt < 300) {
        const now = Date.now();
        if (now - lastTap.current < 320) {
          lastTap.current = 0;
          setZoom((z) => clampZoom(Math.abs(z - 1) < 0.02 ? 1.8 : 1));
        } else {
          lastTap.current = now;
        }
        return;
      }
      if (drawModeRef.current) return;
      finish(dx, dy, dt);
    };
    const onCancel = () => {
      tracking = false;
    };

    host.addEventListener("pointerdown", onDown);
    host.addEventListener("pointermove", onMove);
    host.addEventListener("pointerup", onUp);
    host.addEventListener("pointercancel", onCancel);
    return () => {
      host.removeEventListener("pointerdown", onDown);
      host.removeEventListener("pointermove", onMove);
      host.removeEventListener("pointerup", onUp);
      host.removeEventListener("pointercancel", onCancel);
    };
  }, [page, pdf, goTo]);

  const handleMouseUp = useCallback(() => {
    if (!onlineRef.current) {
      setSel(null);
      return;
    }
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

  // Keyboard navigation: arrows / PageUp / PageDown flip pages, Home/End
  // jump to the first/last page, +/- zoom, 0 resets, F toggles fullscreen,
  // Esc leaves draw mode (and exits fullscreen via the browser).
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
        case "f":
        case "F":
          e.preventDefault();
          toggleFullscreen();
          break;
        case "Escape":
          setDrawMode(false);
          break;
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [pdf, page, goTo, toggleFullscreen]);

  const commitPage = (raw: string) => {
    const n = parseInt(raw, 10);
    if (!Number.isFinite(n) || !pdf) return;
    const clamped = Math.min(Math.max(1, n), pdf.numPages);
    setPageInput(String(clamped));
    // Don't rebuild the page when the value didn't actually change (this
    // used to re-render the whole reader on every blur/Enter).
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
  // Release the scrub thumb once the committed page catches up (guarded
  // render-phase adjustment, so dragging the slider never sticks).
  if (scrub !== null && scrub === page) {
    setScrub(null);
  }

  const handlePageAreaDoubleClick = () => {
    if (drawModeRef.current) return;
    // A double click on actual text selects a word; only treat double clicks
    // on the page surface as the fullscreen toggle.
    if (window.getSelection()?.toString()) return;
    toggleFullscreen();
  };

  const clearPageDrawings = () => {
    if (!strokes[page]?.length) return;
    const next = { ...strokesRef.current };
    delete next[page];
    commitStrokes(next);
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

  const sliderValue = scrub ?? Math.min(page, numPages || 1);

  return (
    <div
      ref={rootRef}
      className="paper-card nexus-reader-root relative flex flex-col overflow-hidden rounded-2xl"
    >
      {/* Viewer toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2 border-b border-border px-4 py-2.5">
        <p className="flex items-center gap-2 text-xs font-medium text-muted-foreground">
          <span className="text-primary">In-app PDF viewer</span>
          {rendering && <Loader2 className="size-3 animate-spin" />}
        </p>
        <div className="flex items-center gap-2">
          <Button
            type="button"
            variant="ghost"
            size="icon-sm"
            disabled={!pdf || page <= 1 || rendering}
            onClick={() => goTo(page - 1)}
            aria-label="Previous page"
          >
            <ChevronLeft className="size-4" />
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
            <span className="text-xs font-medium text-muted-foreground">
              / {pdf ? numPages : "—"}
            </span>
          </div>
          <Button
            type="button"
            variant="ghost"
            size="icon-sm"
            disabled={!pdf || page >= numPages || rendering}
            onClick={() => goTo(page + 1)}
            aria-label="Next page"
          >
            <ChevronRight className="size-4" />
          </Button>
          <Button
            type="button"
            variant="ghost"
            size="icon-sm"
            disabled={!pdf}
            onClick={toggleFullscreen}
            title={isFullscreen ? "Exit fullscreen (F or Esc)" : "Fullscreen (F or double-click the page)"}
            aria-label={isFullscreen ? "Exit fullscreen" : "Enter fullscreen"}
          >
            {isFullscreen ? <Minimize className="size-4" /> : <Maximize className="size-4" />}
          </Button>
        </div>
      </div>

      {/* Tools row: zoom, fit, pen */}
      <div className="flex flex-wrap items-center gap-2 border-b border-border bg-muted/30 px-4 py-2">
        <div className="flex items-center gap-1">
          <Button
            type="button"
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
            type="button"
            variant="ghost"
            size="icon-sm"
            disabled={!pdf}
            onClick={() => setZoom((z) => clampZoom(z + 0.15))}
            aria-label="Zoom in"
          >
            <ZoomIn className="size-4" />
          </Button>
          <Button
            type="button"
            variant="ghost"
            size="icon-sm"
            disabled={!pdf || zoom === 1}
            onClick={() => setZoom(1)}
            title="Fit page width (double-tap the page toggles zoom)"
            aria-label="Fit page width"
          >
            <MoveHorizontal className="size-4" />
          </Button>
        </div>

        <span className="mx-1 hidden h-4 w-px bg-border sm:block" />

        <div className="flex items-center gap-1">
          <Button
            type="button"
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
                type="button"
                variant="ghost"
                size="icon-sm"
                onClick={clearPageDrawings}
                disabled={!strokes[page]?.length}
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
            : "Select text to highlight · arrows, swipes & scroll flip pages · double-tap zooms"}
        </span>
      </div>

      {/* Page */}
      <div
        ref={containerRef}
        className="nexus-pdf-host max-h-[75vh] min-h-0 overflow-auto bg-[#525659] p-4"
        onMouseUp={drawMode ? undefined : handleMouseUp}
        onDoubleClick={handlePageAreaDoubleClick}
        style={{ userSelect: drawMode ? "none" : "text" }}
      />

      {/* Status bar: page scrubber + position */}
      <div className="flex items-center gap-3 border-t border-border bg-muted/20 px-4 py-2">
        <input
          type="range"
          min={1}
          max={numPages || 1}
          value={sliderValue}
          disabled={!pdf}
          onChange={(e) => {
            const n = Number(e.target.value);
            setScrub(n);
            scrubCommit(n);
          }}
          aria-label="Scrub through pages"
          className="nexus-range h-1.5 min-w-0 flex-1 cursor-pointer disabled:opacity-40"
        />
        <span className="shrink-0 text-xs font-semibold tabular-nums text-muted-foreground">
          {pdf ? `${page} / ${numPages}` : "—"}
        </span>
      </div>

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
    </div>
  );
}
