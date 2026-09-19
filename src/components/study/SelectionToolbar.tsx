import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { HIGHLIGHT_COLORS } from "./annotations";
import { CircleNotch } from "@phosphor-icons/react/dist/csr/CircleNotch";
import { NotePencil } from "@phosphor-icons/react/dist/csr/NotePencil";
import { X } from "@phosphor-icons/react/dist/csr/X";
import { useState } from "react";

interface SelectionToolbarProps {
  x: number; // center x in viewport px
  y: number; // top of selection in viewport px
  quote: string;
  onHighlight: (color: string) => Promise<void>;
  onComment: (note: string) => Promise<void>;
  onClose: () => void;
}

/** Clamp so the floating bar never leaves the viewport. */
function clampX(x: number) {
  const W = 280;
  const pad = 8;
  if (typeof window === "undefined") return x;
  return Math.max(pad + W / 2, Math.min(window.innerWidth - pad - W / 2, x));
}

export function SelectionToolbar({
  x,
  y,
  quote,
  onHighlight,
  onComment,
  onClose,
}: SelectionToolbarProps) {
  const [mode, setMode] = useState<"colors" | "note">("colors");
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);

  const submitNote = async () => {
    if (!note.trim()) return;
    setBusy(true);
    try {
      await onComment(note.trim());
      onClose();
    } finally {
      setBusy(false);
    }
  };

  return (
    <div
      className="fixed z-50 flex flex-col gap-1.5 rounded-xl border bg-popover p-1.5 shadow-xl"
      style={{ left: clampX(x), top: Math.max(8, y - 56), transform: "translateX(-50%)" }}
      onMouseDown={(e) => e.preventDefault()}
    >
      {mode === "colors" ? (
        <div className="flex items-center gap-1.5 px-1">
          <span className="mr-1 text-[11px] font-medium text-muted-foreground">Highlight</span>
          {HIGHLIGHT_COLORS.map((c) => (
            <button
              key={c.value}
              type="button"
              title={c.label}
              disabled={busy}
              onClick={async () => {
                setBusy(true);
                try {
                  await onHighlight(c.value);
                  onClose();
                } finally {
                  setBusy(false);
                }
              }}
              className="size-5 rounded-full border border-black/10 transition-transform hover:scale-110 disabled:opacity-50"
              style={{ background: c.value }}
            />
          ))}
          <span className="mx-1 h-4 w-px bg-border" />
          <button
            type="button"
            onClick={() => setMode("note")}
            className="flex items-center gap-1 rounded-md px-2 py-1 text-[11px] font-medium text-muted-foreground transition-colors hover:bg-accent hover:text-foreground"
          >
            <NotePencil className="size-3.5" /> Note
          </button>
          <button
            type="button"
            onClick={onClose}
            className="rounded-md p-1 text-muted-foreground transition-colors hover:bg-accent hover:text-foreground"
          >
            <X className="size-3.5" />
          </button>
        </div>
      ) : (
        <div className="flex w-64 flex-col gap-2 p-1.5">
          <p className="line-clamp-2 text-[11px] italic text-muted-foreground">“{quote.slice(0, 140)}”</p>
          <Textarea
            autoFocus
            rows={3}
            placeholder="Write your note about this passage…"
            value={note}
            onChange={(e) => setNote(e.target.value)}
            className="min-h-16 resize-none text-sm"
          />
          <div className="flex items-center justify-between">
            <Button variant="ghost" size="sm" className="h-7 px-2 text-xs" onClick={() => setMode("colors")}>
              Back
            </Button>
            <Button size="sm" className="h-7 px-3 text-xs" onClick={submitNote} disabled={!note.trim() || busy}>
              {busy && <CircleNotch className="size-3 animate-spin" />}
              Save note
            </Button>
          </div>
        </div>
      )}
    </div>
  );
}