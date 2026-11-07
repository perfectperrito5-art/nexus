import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { CircleNotch } from "@phosphor-icons/react/dist/csr/CircleNotch";
import { NotePencil } from "@phosphor-icons/react/dist/csr/NotePencil";
import { X } from "@phosphor-icons/react/dist/csr/X";
import { useState } from "react";

interface SelectionToolbarProps {
  x: number;
  y: number;
  quote: string;
  onComment: (note: string) => Promise<void>;
  onClose: () => void;
}

function clampX(x: number) {
  const W = 280;
  const pad = 8;
  if (typeof window === "undefined") return x;
  return Math.max(pad + W / 2, Math.min(window.innerWidth - pad - W / 2, x));
}

/** A small note composer for a selected passage. It does not modify document text. */
export function SelectionToolbar({ x, y, quote, onComment, onClose }: SelectionToolbarProps) {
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
      className="fixed z-50 flex w-64 flex-col gap-2 rounded-xl border bg-popover p-3 shadow-xl"
      style={{ left: clampX(x), top: Math.max(8, y - 12), transform: "translate(-50%, -100%)" }}
      onMouseDown={(e) => e.preventDefault()}
    >
      <div className="flex items-center justify-between gap-2">
        <span className="flex items-center gap-1.5 text-xs font-semibold text-foreground">
          <NotePencil className="size-3.5" /> Add study note
        </span>
        <button type="button" onClick={onClose} aria-label="Close note composer" className="rounded-md p-1 text-muted-foreground transition-colors hover:bg-accent hover:text-foreground">
          <X className="size-3.5" />
        </button>
      </div>
      <p className="line-clamp-2 text-[11px] italic text-muted-foreground">“{quote.slice(0, 140)}”</p>
      <Textarea autoFocus rows={3} placeholder="Write a note about this passage…" value={note} onChange={(e) => setNote(e.target.value)} className="min-h-16 resize-none text-sm" />
      <div className="flex items-center justify-end">
        <Button size="sm" className="h-7 px-3 text-xs" onClick={submitNote} disabled={!note.trim() || busy}>
          {busy && <CircleNotch className="size-3 animate-spin" />}
          Save note
        </Button>
      </div>
    </div>
  );
}
