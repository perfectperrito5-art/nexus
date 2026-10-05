import { BadgeChip } from "@/components/BadgeChip";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { ShareNetwork } from "@phosphor-icons/react/dist/csr/ShareNetwork";
import { useNavigate } from "react-router";
import { categoryMeta, fileKindLabel, formatBytes, timeAgo } from "@/lib/constants";
import { NexusIcon } from "@/components/icons/NexusIcon";
import { useCourseCodes } from "@/hooks/use-course-codes";
import { shareNexus } from "@/lib/share";
import type { DocumentRow } from "@/lib/types";
import { toast } from "sonner";
import { useState } from "react";

function StatusBadge({ status }: { status: string }) {
  if (status === "pending") {
    return <Badge className="bg-amber-100 text-amber-800 dark:bg-amber-500/15 dark:text-amber-300">Pending review</Badge>;
  }
  if (status === "rejected") {
    return <Badge className="bg-red-100 text-red-800 dark:bg-red-500/15 dark:text-red-300">Rejected</Badge>;
  }
  return null;
}

/**
 * One document card, three arrangements.
 *
 * `grid` — Search/Library: a responsive grid because the result count is
 * unknown and members compare papers side by side.
 *
 * `rail` — Home shelf without a cover: the fixed-width row that peeks on the
 * next card and keeps the paper card identity identical to the grid.
 *
 * `cover` — Home shelf with the file's own rendered page as its face: a cover
 * column on the left (desktop) or top (mobile) and the details on the other
 * side of a soft themed seam. It is still the same card underneath — same
 * title, same catalog line, same meta — so a document never changes its
 * personality between a shelf and a grid.
 *
 * The cover is the stored file itself (Exhibit A in the viewer), because that
 * is the image every document already has from `storageUrl` today. We never
 * request a second copy for the shelf — the shelf's `<img>` uses the same URL
 * the detail view uses. The blurred-sharp transitions and the placeholder exist
 * only so the card holds its shape and identity while that single image settles.
 */
export function DocumentCard({
  doc,
  showStatus = false,
  trailing,
  variant = "grid",
}: {
  doc: DocumentRow;
  showStatus?: boolean;
  trailing?: React.ReactNode;
  variant?: "grid" | "rail" | "cover";
}) {
  const navigate = useNavigate();
  const meta = categoryMeta(doc.category);
  const { labels } = useCourseCodes();
  const courseCodes = labels(doc.courseIds?.length ? doc.courseIds : [doc.course]);
  const kind = fileKindLabel(doc.category);
  const fileMissing = !doc.storageUrl;

  const handleShare = async (e: React.MouseEvent) => {
    e.stopPropagation();
    const res = await shareNexus(doc.title, `/doc/${doc._id}`);
    if (res === "shared") {
      toast.success("Shared — friends need a Nexus account to open it");
    } else if (res === "copied") {
      toast.success("Link copied", {
        description: "Friends need a Nexus account to view it.",
      });
    }
  };

  return (
    <Card
      // `gap-0 py-0` cancels the shadcn Card base defaults: this card supplies
      // its own padding, and the category tab sits flush against the top edge
      // rather than 24px below it.
      className={
        variant === "rail"
          ? "paper-card group h-full w-[248px] cursor-pointer gap-0 overflow-hidden py-0 transition-transform duration-200 hover:-translate-y-0.5 sm:w-[272px]"
          : variant === "cover"
            ? "paper-card group h-full w-[300px] cursor-pointer gap-0 overflow-hidden py-0 transition-transform duration-200 hover:-translate-y-0.5 sm:w-[400px]"
            : "paper-card group h-full cursor-pointer gap-0 overflow-hidden py-0 transition-transform duration-200 hover:-translate-y-0.5"
      }
      onClick={() => navigate(`/doc/${doc._id}`)}
    >
      {/* Index tab: the category's own colour along the top edge, so a shelf
          can be sorted by eye before a single word is read. */}
      <div className="card-tab" style={{ background: meta.color }} />

      <CardContent className="flex h-full flex-col p-0">
        {variant === "cover" ? (
          <CoverCardBody
            doc={doc}
            showStatus={showStatus}
            meta={meta}
            kind={kind}
            courseCodes={courseCodes}
            handleShare={handleShare}
            fileMissing={fileMissing}
            trailing={trailing}
          />
        ) : (
          <NonCoverBody
            doc={doc}
            showStatus={showStatus}
            meta={meta}
            courseCodes={courseCodes}
            handleShare={handleShare}
            fileMissing={fileMissing}
            trailing={trailing}
          />
        )}
      </CardContent>
    </Card>
  );
}

interface CoverCardBodyProps {
  doc: DocumentRow;
  showStatus: boolean;
  meta: ReturnType<typeof categoryMeta>;
  kind: string;
  courseCodes: string[];
  handleShare: (e: React.MouseEvent) => void;
  fileMissing: boolean;
  trailing?: React.ReactNode;
}

/**
 * The cover-aware body. The card becomes two columns on desktop, one folded
 * column on mobile, with a soft corner seam at the join. Sharing stays on the
 * top edge (above the cover), like a stamp on the card rather than a hover.
 */
function CoverCardBody({
  doc,
  showStatus,
  meta,
  kind,
  courseCodes,
  handleShare,
  fileMissing,
  trailing,
}: CoverCardBodyProps) {
  // A cover URL that resolves to nothing must still leave a card with a face,
  // so a failed image falls back to the category placeholder rather than a hole.
  const [coverFailed, setCoverFailed] = useState(false);
  // Only an image document can actually paint a cover: a PDF/Word/text blob in
  // an <img> is a guaranteed decode failure. Gating on the MIME type means a
  // shelf never fires a doomed request per card (30 wasted fetches per Home
  // load otherwise) and the placeholder appears immediately instead of after a
  // round-trip. Real thumbnails for PDFs are the upgrade path.
  const coverUrl = doc.fileType.startsWith("image/") ? doc.storageUrl : null;
  return (
    <div className="flex gap-0 overflow-hidden">
      {/* ====================== Cover column ======================== */}
      <div className="flex flex-col">
        {/* ---- Shared top strip: status badge (when shown) + share stamp ---- */}
        <div className="flex items-center justify-between gap-2 border-b border-border/40 p-2.5">
          <div className="flex shrink-0 items-center gap-2">
            {showStatus ? (
              <StatusBadge status={doc.status} />
            ) : trailing ?? (
              <span className="h-2 w-0.5 rounded-full bg-border" aria-hidden="true" />
            )}
          </div>
          <Button
            variant="ghost"
            size="icon"
            className="size-7 -ml-1 shrink-0 text-muted-foreground opacity-70 hover:text-primary focus-visible:opacity-100 group-hover:opacity-100"
            onClick={handleShare}
            aria-label={`Share ${doc.title}`}
          >
            <ShareNetwork className="size-3.5" />
          </Button>
        </div>

        {/* ---- The cover image (or placeholder) as the card's face ---- */}
        <div
          className="doc-cover aspect-[3/4] md:aspect-[5/3.2]"
          style={{ backgroundColor: meta.color + "22" }}
        >
          {!coverUrl || coverFailed ? (
            <div className="doc-cover-placeholder">
              <NexusCoverFallback kind={kind} meta={meta} />
            </div>
          ) : (
            <img
              src={coverUrl}
              alt={doc.title ? `Cover of ${doc.title}` : "Cover"}
              className="nexus-blurred"
              loading="lazy"
              decoding="async"
              // The CSS parks the cover at opacity 0 until it resolves, so this
              // handler is the only thing that reveals it — never drop it.
              onLoad={(e) => e.currentTarget.classList.add("nexus-sharp")}
              // A storage URL that 404s must not leave a blank hole in the card.
              onError={() => setCoverFailed(true)}
            />
          )}
          {/* Seam: soft corner fade into the details side. Positioned inside the
              cover so it fades its own edge off cleanly on both layouts. */}
          <div className="doc-seam" />
        </div>
      </div>

      {/* =================== Details column ========================= */}
      <div className="flex flex-1 flex-col px-4 pb-4 pt-3.5">
        {/* Identity: title + kind + compact catalog line */}
        <div className="flex items-start justify-between gap-2">
          <h3 className="line-clamp-2 flex-1 font-serif text-lg font-semibold leading-snug group-hover:text-primary">
            {doc.title}
          </h3>
          {/* File kind chip reads as a catalog stamp, in the category colour. */}
          <span
            className="shrink-0 rounded-full border border-current/20 bg-background/70 px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wider text-[inherit]"
            style={{ color: meta.color }}
          >
            {kind}
          </span>
        </div>

        <p className="mt-1.5 line-clamp-2 text-sm leading-5 text-muted-foreground">
          {doc.description || "No description added."}
        </p>

        {/* Catalog line — categories + course codes, quiet serif */}
        <p className="mt-2.5 font-serif text-[13px] italic leading-none" style={{ color: meta.color }}>
          {meta.label}
          {courseCodes.length > 0 && (
            <span className="text-muted-foreground">
              {"  ·  "}
              <span className="not-italic">{courseCodes.join(" · ")}</span>
            </span>
          )}
        </p>

        {/* Meta row — uploader + badge, time, saves, file size. (No views.)
            Layout mirror of the non-cover card so it still reads the same
            across shelves. */}
        <div className="mt-auto flex flex-wrap items-center gap-x-2 gap-y-1 pt-2.5 text-[11px] text-muted-foreground/80">
          {doc.uploader && (
            <>
              <span className="font-medium text-foreground/80">{doc.uploader.name}</span>
              <span className="text-muted-foreground/40">·</span>
              <BadgeChip badge={doc.uploader.badge} customBadge={doc.uploader.customBadge} />
            </>
          )}
          <span>{timeAgo(doc.createdAt)}</span>
          <span className="text-muted-foreground/40">·</span>
          <span>{fileMissing ? "no file" : formatBytes(doc.fileSize)}</span>
          {doc.saveCount !== undefined && (
            <>
              <span className="text-muted-foreground/40">·</span>
              <span>{doc.saveCount} saves</span>
            </>
          )}
        </div>
      </div>

      {/* Status badge, when forced on, sits inside the details column beside the
          meta so it does not compete with the top stamp. */}
      {showStatus && trailing && (
        <div className="px-3 pb-2">
          {trailing}
        </div>
      )}
    </div>
  );
}

/**
 * Shared between `grid` and `rail` — the classic paper card, still the card a
 * member sees on Search, Library, and the Home shelves before covers land.
 */
function NonCoverBody({
  doc,
  showStatus,
  meta,
  courseCodes,
  handleShare,
  fileMissing,
  trailing,
}: {
  doc: DocumentRow;
  showStatus: boolean;
  meta: ReturnType<typeof categoryMeta>;
  courseCodes: string[];
  handleShare: (e: React.MouseEvent) => void;
  fileMissing: boolean;
  trailing?: React.ReactNode;
}) {
  return (
    <div className="flex flex-1 flex-col px-4 pb-4 pt-4">
      {/* Title leads — no floating category pill above it */}
      <div className="flex items-start justify-between gap-2">
        <h3 className="line-clamp-2 font-serif text-lg font-semibold leading-snug group-hover:text-primary">
          {doc.title}
        </h3>
        {showStatus ? (
          <StatusBadge status={doc.status} />
        ) : (
          trailing ?? (
            <Button
              variant="ghost"
              size="icon"
              className="size-7 shrink-0 text-muted-foreground opacity-0 transition-opacity hover:text-primary focus-visible:opacity-100 group-hover:opacity-100"
              onClick={handleShare}
              aria-label={`Share ${doc.title}`}
            >
              <ShareNetwork className="size-3.5" />
            </Button>
          )
        )}
      </div>
      {showStatus && trailing}

      <p className="mt-1.5 line-clamp-2 text-sm leading-5 text-muted-foreground">
        {doc.description || "No description added."}
      </p>

      {/* Catalog line — the "index card" row: category + course codes, quiet serif */}
      <p className="mt-2.5 font-serif text-[13px] italic leading-none" style={{ color: meta.color }}>
        {meta.label}
        {courseCodes.length > 0 && (
          <span className="text-muted-foreground">
            {"  ·  "}
            <span className="not-italic">{courseCodes.join(" · ")}</span>
          </span>
        )}
      </p>

      {/* Plain-text meta — position says "secondary", no icon chorus */}
      <div className="mt-auto flex flex-wrap items-center gap-x-2 gap-y-1 pt-2.5 text-[11px] text-muted-foreground/80">
        {doc.uploader && (
          <>
            <span className="font-medium text-foreground/80">{doc.uploader.name}</span>
            <span className="text-muted-foreground/40">·</span>
            <BadgeChip badge={doc.uploader.badge} customBadge={doc.uploader.customBadge} />
          </>
        )}
        <span>{timeAgo(doc.createdAt)}</span>
        <span className="text-muted-foreground/40">·</span>
        <span>{fileMissing ? "no file" : formatBytes(doc.fileSize)}</span>
        {doc.saveCount !== undefined && (
          <>
            <span className="text-muted-foreground/40">·</span>
            <span>{doc.saveCount} saves</span>
          </>
        )}
      </div>
    </div>
  );
}

/** Category cover fallback: the card keeps its identity when the image is gone,
    using the same category colour + the file kind as the face. No colour is
    painted into the <img> itself — every colour here is either theme-tinted or
    category-tinted, so the fallback never fights a real image. */
function NexusCoverFallback({ kind, meta }: { kind: string; meta: ReturnType<typeof categoryMeta> }) {
  return (
    <div className="flex flex-col items-center gap-2 text-center">
      <span
        className="flex size-[56px] items-center justify-center rounded-xl shadow-inner"
        style={{ backgroundColor: meta.color + "33", color: meta.color }}
      >
        <NexusIcon name={meta.nexusIcon} size={26} />
      </span>
      <span className="font-serif text-sm font-semibold text-[inherit]" style={{ color: meta.color }}>
        {kind}
      </span>
      <span className="text-[10px] text-muted-foreground">no cover yet</span>
    </div>
  );
}
