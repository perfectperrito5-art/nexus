import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { softBg, type StudyAnnotation } from "./annotations";
import { NotePencil } from "@phosphor-icons/react/dist/csr/NotePencil";
import { ChatText } from "@phosphor-icons/react/dist/csr/ChatText";
import { Trash } from "@phosphor-icons/react/dist/csr/Trash";
import { ShareNetwork } from "@phosphor-icons/react/dist/csr/ShareNetwork";
import { useState } from "react";
import { timeAgo } from "@/lib/constants";

interface AnnotationsPanelProps {
  annotations: StudyAnnotation[];
  currentPage: number;
  /** True while the device can't reach the backend (notes can't sync). */
  offline?: boolean;
  onJump?: (page: number) => void;
  onDelete: (id: string) => void;
  onSetSharing: (id: string, isShared: boolean) => Promise<void>;
  onAddNote: (note: string, page: number) => Promise<void>;
}

export function AnnotationsPanel({
  annotations,
  currentPage,
  offline = false,
  onJump,
  onDelete,
  onSetSharing,
  onAddNote,
}: AnnotationsPanelProps) {
  const [open, setOpen] = useState(false);
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);

  const submit = async () => {
    if (!note.trim()) return;
    setBusy(true);
    try {
      await onAddNote(note.trim(), currentPage);
      setNote("");
      setOpen(false);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="paper-card flex flex-col">
      <div className="flex items-center justify-between border-b border-border px-4 py-3">
        <h3 className="font-serif text-base font-bold">Study notes</h3>
        <span className="rounded-full bg-muted px-2 py-0.5 text-[11px] font-semibold text-muted-foreground">
          {annotations.length}
        </span>
      </div>

      <div className="flex max-h-[50vh] flex-col gap-2 overflow-y-auto p-3">
        {annotations.length === 0 ? (
          <p className="px-2 py-6 text-center text-xs leading-5 text-muted-foreground">
            {offline
              ? "You're offline : notes and highlights you saved on this device will appear here."
              : "No notes yet. Select any text to highlight it, or add a note below."}
          </p>
        ) : (
          annotations.map((a) => (
            <div
              key={a._id}
              className="group rounded-xl border border-border/70 bg-background/50 p-3"
            >
              <div className="flex items-start justify-between gap-2">
                <div className="flex items-center gap-1.5 text-[11px] text-muted-foreground">
                  {a.kind === "highlight" ? (
                    <span
                      className="size-3 rounded-full border border-black/10"
                      style={{ background: a.color ? softBg(a.color, 1) : "#fde047" }}
                    />
                  ) : (
                    <ChatText className="size-3" />
                  )}
                  <button
                    type="button"
                    disabled={!onJump}
                    onClick={() => onJump?.(a.page)}
                    className={onJump ? "font-semibold text-primary hover:underline" : ""}
                  >
                    {a.page > 0 ? `Page ${a.page}` : "Text"}
                  </button>
                  <span>·</span>
                  <span>{a.ownerName ?? "Member"}</span>
                  <span>·</span>
                  <span>{timeAgo(a.updatedAt ?? a.createdAt)}</span>
                </div>
                {a.mine && (
                  <div className="flex items-center gap-1">
                    <button
                      type="button"
                      disabled={offline}
                      onClick={() => void onSetSharing(a._id, !a.isShared)}
                      className="rounded-md px-1.5 py-1 text-[10px] font-medium text-muted-foreground transition-colors hover:bg-accent hover:text-foreground disabled:opacity-30"
                      title={offline ? "Go online to change sharing" : a.isShared ? "Only you can see this after making it private" : "Share this annotation with Nexus members"}
                    >
                      <ShareNetwork className="mr-1 inline size-3" />
                      {a.isShared ? "Make private" : "Share"}
                    </button>
                    <button
                      type="button"
                      disabled={offline}
                      onClick={() => onDelete(a._id)}
                      className="rounded-md p-1 text-muted-foreground opacity-60 transition-opacity hover:bg-destructive/10 hover:text-destructive group-hover:opacity-100 disabled:cursor-not-allowed disabled:opacity-30"
                      title={offline ? "Go online to delete" : "Delete note"}
                    >
                      <Trash className="size-3.5" />
                    </button>
                  </div>
                )}
              </div>
              {a.mine && (
                <p className="mt-1 text-[10px] text-muted-foreground">
                  {a.isShared ? "Shared with Nexus members" : "Private · only you"}
                </p>
              )}
              {a.quote && (
                <p className="mt-1.5 whitespace-pre-wrap border-l-2 border-border pl-2 text-xs italic leading-5 text-muted-foreground">
                  “{a.quote.slice(0, 180)}{a.quote.length > 180 ? "…" : ""}”
                </p>
              )}
              {a.note && (
                <p className="mt-1.5 whitespace-pre-wrap text-[13px] leading-5 text-foreground">{a.note}</p>
              )}
            </div>
          ))
        )}
      </div>

      <div className="border-t border-border p-3">
        {offline ? (
          <p className="px-3 py-2.5 text-center text-[11px] leading-4 text-muted-foreground">
            You&apos;re offline : new notes sync once you&apos;re back online.
          </p>
        ) : open ? (
          <div className="flex flex-col gap-2">
            <Textarea
              autoFocus
              rows={3}
              placeholder={
                currentPage > 0
                  ? `Note about page ${currentPage}…`
                  : "Write a note about this document…"
              }
              value={note}
              onChange={(e) => setNote(e.target.value)}
              className="min-h-16 resize-none text-sm"
            />
            <div className="flex items-center justify-end gap-2">
              <Button variant="ghost" size="sm" className="h-7 px-2 text-xs" onClick={() => setOpen(false)}>
                Cancel
              </Button>
              <Button size="sm" className="h-7 px-3 text-xs" onClick={submit} disabled={!note.trim() || busy}>
                Save note
              </Button>
            </div>
          </div>
        ) : (
          <Button variant="outline" size="sm" className="w-full" onClick={() => setOpen(true)}>
            <NotePencil className="mr-1.5 size-3.5" /> Add a note
          </Button>
        )}
      </div>
    </div>
  );
}