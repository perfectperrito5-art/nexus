import { renderHighlightedText, highlightRangesForText, getTextOffset, type StudyAnnotation } from "./annotations";
import { SelectionToolbar } from "./SelectionToolbar";
import { useAnnotations } from "./use-annotations";
import { WarningCircle } from "@phosphor-icons/react/dist/csr/WarningCircle";
import { CircleNotch } from "@phosphor-icons/react/dist/csr/CircleNotch";
import { useEffect, useMemo, useRef, useState } from "react";
import { useReaderGestures } from "./use-reader-gestures";
import { clampZoom, useZoomState } from "./use-zoom";

const MAX_RENDER_CHARS = 1_500_000;

interface TextReaderProps {
  documentId: string;
  blob: Blob;
}

export function TextReader({ documentId, blob }: TextReaderProps) {
  const { annotations, loaded, online, addHighlight, addComment } = useAnnotations(documentId);
  const containerRef = useRef<HTMLDivElement>(null);
  const [sel, setSel] = useState<{ quote: string; x: number; y: number; anchorStart: number; anchorEnd: number } | null>(null);
  const [text, setText] = useState<string | null>(null);
  const {
    zoom,
    setZoom,
    setZoomRaw,
    isEased,
    zoomIn,
    zoomOut,
    reset,
    toggle,
  } = useZoomState();

  useEffect(() => {
    let alive = true;
    blob.text().then((t) => {
      if (alive) setText(t);
    });
    return () => {
      alive = false;
    };
  }, [blob]);

  const highlights = useMemo(
    () =>
      annotations
        .filter((a): a is StudyAnnotation & { quote: string } => a.kind === "highlight" && !!a.quote)
        .map((a) => ({ id: a._id, color: a.color ?? "#fde047", quote: a.quote, anchorStart: a.anchorStart, anchorEnd: a.anchorEnd })),
    [annotations],
  );

  const ranges = useMemo(
    () => (text === null ? [] : highlightRangesForText(text, highlights)),
    [text, highlights],
  );
  // Rendering the complete highlighted text creates many React nodes. Keep
  // those nodes stable across selection/toolbar/zoom state updates.
  const renderedText = useMemo(
    () => (text === null ? [] : renderHighlightedText(text, ranges)),
    [text, ranges],
  );

  useEffect(() => {
    const clear = () => setSel(null);
    document.addEventListener("scroll", clear, true);
    return () => document.removeEventListener("scroll", clear, true);
  }, []);

  // Text and Word documents get the same direct manipulation as PDF and images:
  // pinch, double-tap and keyboard. A document is a single page, so swipes have
  // nothing to flip and page turning is a no-op — the gesture space belongs to
  // zoom and to the text selection above it.
  useReaderGestures({
    hostRef: containerRef,
    page: 1,
    pageCount: 1,
    zoom,
    onFlip: () => {},
    onZoom: setZoomRaw,
    // Same channel as the commit (font-size), so releasing the pinch clears to
    // the committed zoom rather than snapping back a frame first.
    onZoomPreview: (z) => {
      const el = containerRef.current;
      if (!el) return;
      el.style.fontSize = z === null ? "" : `${Math.round(15 * z)}px`;
    },
    clampZoom,
    isDrawMode: () => false,
    onDoubleTap: toggle,
  });

  if (text === null) {
    return (
      <div className="paper-card flex h-64 items-center justify-center">
        <CircleNotch className="size-5 animate-spin text-muted-foreground" />
      </div>
    );
  }

  if (text.length > MAX_RENDER_CHARS) {
    return (
      <div className="paper-card flex flex-col items-center gap-3 px-6 py-16 text-center">
        <WarningCircle className="size-10 text-muted-foreground" />
        <h2 className="font-serif text-xl font-bold">File too large to preview inline</h2>
        <p className="max-w-md text-sm leading-6 text-muted-foreground">
          This text file is very long. Save it for offline and open it in your
          preferred reader when you need it : Nexus keeps your library organised.
        </p>
      </div>
    );
  }

  const handleMouseUp = () => {
    // Offline there's no backend to save a highlight/note to, so don't
    // offer the floating toolbar (which would silently do nothing).
    if (!online) {
      setSel(null);
      return;
    }
    const selection = window.getSelection();
    const selectedText = selection?.toString() ?? "";
    const quote = selectedText.trim();
    const container = containerRef.current;
    if (!container || !selection || !quote || quote.length < 2 || quote.length > 1200 || selection.rangeCount === 0) { setSel(null); return; }
    if (selection.anchorNode && !container.contains(selection.anchorNode) && !container.contains(selection.focusNode)) { setSel(null); return; }
    const range = selection.getRangeAt(0), rect = range.getBoundingClientRect();
    const rawStart = getTextOffset(container, range.startContainer, range.startOffset);
    const rawEnd = getTextOffset(container, range.endContainer, range.endOffset);
    const leadingTrim = selectedText.length - selectedText.trimStart().length;
    if (rect.width === 0 && rect.height === 0 || rawStart === null || rawEnd === null || rawEnd <= rawStart) { setSel(null); return; }
    const anchorStart = rawStart + leadingTrim, anchorEnd = anchorStart + quote.length;
    setSel({ quote, x: rect.left + rect.width / 2, y: rect.top, anchorStart, anchorEnd });
  };

  return (
    <div className="paper-card nexus-reader-root relative overflow-hidden">
      {/* Zoom strip : the same affordance the PDF and image readers carry, so
          a Word document is not the one format you cannot get closer in. */}
      <div className="flex items-center justify-end gap-1 border-b border-border px-2 py-1.5">
        <ZoomButton label="Zoom out" onClick={zoomOut} disabled={zoom <= 0.5}>
          −
        </ZoomButton>
        <button
          type="button"
          onClick={reset}
          title="Reset to 100% (or double-tap the text)"
          className="min-w-[3.5rem] rounded-md px-1.5 py-1 text-xs tabular-nums text-muted-foreground transition-colors hover:text-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/50"
        >
          {Math.round(zoom * 100)}%
        </button>
        <ZoomButton label="Zoom in" onClick={zoomIn} disabled={zoom >= 5}>
          +
        </ZoomButton>
      </div>

      <div
        ref={containerRef}
        className="max-h-[75vh] overflow-y-auto bg-white px-6 py-6 leading-7 text-neutral-800 dark:bg-neutral-950 dark:text-neutral-200 sm:px-10"
        onMouseUp={handleMouseUp}
        style={{
          userSelect: "text",
          whiteSpace: "pre-wrap",
          wordBreak: "break-word",
          // Zoom scales the type itself rather than applying a CSS transform, so
          // the text reflows and stays selectable and highlightable at any size.
          fontSize: `${Math.round(15 * zoom)}px`,
          transition: isEased ? "font-size .18s ease-out" : "none",
        }}
      >
        <div className="mx-auto max-w-[68ch]">
          {renderedText}
        </div>
      </div>

      {sel && (
        <SelectionToolbar
          x={sel.x}
          y={sel.y}
          quote={sel.quote}
          onHighlight={async (color) => {
            await addHighlight({ page: 0, quote: sel.quote, color, anchorStart: sel.anchorStart, anchorEnd: sel.anchorEnd });
          }}
          onComment={async (note) => {
            await addComment({ page: 0, note, quote: sel.quote });
          }}
          onClose={() => {
            window.getSelection()?.removeAllRanges();
            setSel(null);
          }}
        />
      )}
      {!loaded && (
        <div className="pointer-events-none absolute inset-0 flex items-center justify-center bg-background/60">
          <CircleNotch className="size-5 animate-spin text-muted-foreground" />
        </div>
      )}
    </div>
  );
}
function ZoomButton({
  label,
  onClick,
  disabled,
  children,
}: {
  label: string;
  onClick: () => void;
  disabled?: boolean;
  children: React.ReactNode;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      aria-label={label}
      className="flex size-7 items-center justify-center rounded-md text-base leading-none text-muted-foreground transition-colors hover:text-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/50 disabled:pointer-events-none disabled:opacity-40"
    >
      {children}
    </button>
  );
}
