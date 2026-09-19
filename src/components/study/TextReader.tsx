import { renderHighlightedText, highlightRangesForText, type StudyAnnotation } from "./annotations";
import { SelectionToolbar } from "./SelectionToolbar";
import { useAnnotations } from "./use-annotations";
import { WarningCircle } from "@phosphor-icons/react/dist/csr/WarningCircle";
import { CircleNotch } from "@phosphor-icons/react/dist/csr/CircleNotch";
import { useEffect, useMemo, useRef, useState } from "react";

const MAX_RENDER_CHARS = 1_500_000;

interface TextReaderProps {
  documentId: string;
  blob: Blob;
}

export function TextReader({ documentId, blob }: TextReaderProps) {
  const { annotations, loaded, online, addHighlight, addComment } = useAnnotations(documentId);
  const containerRef = useRef<HTMLDivElement>(null);
  const [sel, setSel] = useState<{ quote: string; x: number; y: number } | null>(null);
  const [text, setText] = useState<string | null>(null);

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
        .map((a) => ({ id: a._id, color: a.color ?? "#fde047", quote: a.quote })),
    [annotations],
  );

  const ranges = useMemo(
    () => (text === null ? [] : highlightRangesForText(text, highlights)),
    [text, highlights],
  );

  useEffect(() => {
    const clear = () => setSel(null);
    document.addEventListener("scroll", clear, true);
    return () => document.removeEventListener("scroll", clear, true);
  }, []);

  if (text === null) {
    return (
      <div className="paper-card flex h-64 items-center justify-center rounded-2xl">
        <CircleNotch className="size-5 animate-spin text-muted-foreground" />
      </div>
    );
  }

  if (text.length > MAX_RENDER_CHARS) {
    return (
      <div className="paper-card flex flex-col items-center gap-3 rounded-2xl px-6 py-16 text-center">
        <WarningCircle className="size-10 text-muted-foreground" />
        <h2 className="font-serif text-xl font-bold">File too large to preview inline</h2>
        <p className="max-w-md text-sm leading-6 text-muted-foreground">
          This text file is very long. Save it for offline and open it in your
          preferred reader when you need it — Nexus keeps your library organised.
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
    const quote = selection?.toString().trim();
    const container = containerRef.current;
    if (!container || !selection || !quote || quote.length < 2 || quote.length > 1200) {
      setSel(null);
      return;
    }
    if (
      selection.anchorNode &&
      !container.contains(selection.anchorNode) &&
      !container.contains(selection.focusNode)
    ) {
      setSel(null);
      return;
    }
    const rect = selection.getRangeAt(0).getBoundingClientRect();
    if (rect.width === 0 && rect.height === 0) {
      setSel(null);
      return;
    }
    setSel({ quote, x: rect.left + rect.width / 2, y: rect.top });
  };

  return (
    <div className="paper-card relative overflow-hidden rounded-2xl">
      <div
        ref={containerRef}
        className="max-h-[75vh] overflow-y-auto bg-white px-6 py-6 text-[15px] leading-7 text-neutral-800 dark:bg-neutral-950 dark:text-neutral-200 sm:px-10"
        onMouseUp={handleMouseUp}
        style={{ userSelect: "text", whiteSpace: "pre-wrap", wordBreak: "break-word" }}
      >
        {renderHighlightedText(text, ranges)}
      </div>

      {sel && (
        <SelectionToolbar
          x={sel.x}
          y={sel.y}
          quote={sel.quote}
          onHighlight={async (color) => {
            await addHighlight({ page: 0, quote: sel.quote, color });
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