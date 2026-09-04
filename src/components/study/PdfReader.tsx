import { softBg, type StudyAnnotation } from "./annotations";
import { SelectionToolbar } from "./SelectionToolbar";
import { useAnnotations } from "./use-annotations";
import { Button } from "@/components/ui/button";
import * as pdfjsLib from "pdfjs-dist";
import workerUrl from "pdfjs-dist/build/pdf.worker.min.mjs?url";
import { AlertCircle, ChevronLeft, ChevronRight, Loader2 } from "lucide-react";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";

pdfjsLib.GlobalWorkerOptions.workerSrc = workerUrl;

interface TextItemLike {
  str: string;
  transform: number[];
  width: number;
  height: number;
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
  const containerRef = useRef<HTMLDivElement>(null);
  const [sel, setSel] = useState<{ quote: string; x: number; y: number } | null>(null);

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

  const pageHighlights = useMemo(
    () =>
      annotations.filter(
        (a): a is StudyAnnotation & { quote: string } =>
          a.kind === "highlight" && !!a.quote && a.page === page,
      ),
    [annotations, page],
  );

  // Render the current page (canvas + text layer) whenever inputs change.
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
        const scale = width / baseViewport.width;
        const viewport = pdfPage.getViewport({ scale });

        // Canvas with crisp device-pixel rendering.
        const canvas = document.createElement("canvas");
        canvas.className = "block w-full";
        canvas.style.height = `${viewport.height}px`;
        const dpr = Math.min(window.devicePixelRatio || 1, 2);
        canvas.width = Math.floor(viewport.width * dpr);
        canvas.height = Math.floor(viewport.height * dpr);
        const ctx = canvas.getContext("2d");
        if (!ctx) throw new Error("Canvas not supported");
        ctx.scale(dpr, dpr);
        await pdfPage.render({ canvas: null, canvasContext: ctx, viewport }).promise;
        if (cancelled) return;
        host.appendChild(canvas);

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

        host.appendChild(layer);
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
  }, [pdf, page, pageHighlights]);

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
      <div className="flex items-center justify-between border-b border-border px-4 py-2.5">
        <p className="flex items-center gap-2 text-xs font-medium text-muted-foreground">
          <span className="text-primary">In-app PDF viewer</span>
          {rendering && <Loader2 className="size-3 animate-spin" />}
        </p>
        <div className="flex items-center gap-2">
          <Button
            variant="ghost"
            size="icon-sm"
            disabled={!pdf || page <= 1 || rendering}
            onClick={() => onPageChange(Math.max(1, page - 1))}
          >
            <ChevronLeft className="size-4" />
          </Button>
          <span className="min-w-16 text-center text-xs font-medium text-muted-foreground">
            {pdf ? `${page} / ${pdf.numPages}` : "—"}
          </span>
          <Button
            variant="ghost"
            size="icon-sm"
            disabled={!pdf || !pdf.numPages || page >= pdf.numPages || rendering}
            onClick={() => onPageChange(Math.min(pdf?.numPages ?? page, page + 1))}
          >
            <ChevronRight className="size-4" />
          </Button>
        </div>
      </div>

      {/* Page */}
      <div
        ref={containerRef}
        className="nexus-pdf-host max-h-[75vh] overflow-auto bg-[#525659] p-4"
        onMouseUp={handleMouseUp}
        style={{ userSelect: "text" }}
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