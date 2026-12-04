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

const POWERPOINT_TYPES = new Set([
  "application/vnd.openxmlformats-officedocument.presentationml.presentation",
  "application/vnd.ms-powerpoint",
]);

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
 *
 * `row` — Library and My uploads: the same card laid on its side, because those
 * two shelves answer "what do I already have" rather than "which paper do I
 * want", and a single column reads a long list faster. It is still the same
 * card: same category colour, same catalogue line, same meta, same badge chip.
 * The whole row opens the document, and any control passed in `actions` sits
 * outside that click target.
 */
export function DocumentCard({
  doc,
  showStatus = false,
  trailing,
  actions,
  aside,
  metaSuffix,
  variant = "grid",
}: {
  doc: DocumentRow;
  showStatus?: boolean;
  trailing?: React.ReactNode;
  /** Trailing controls (Library's open/remove, Uploads' status + delete). They
      sit outside the click target, so a button press never opens the document. */
  actions?: React.ReactNode;
  /** A quiet identity chip next to the uploader line (e.g. "Available offline"). */
  aside?: React.ReactNode;
  /** One extra catalogue fact after the shared meta (e.g. "saved 2d ago"). */
  metaSuffix?: React.ReactNode;
  variant?: "grid" | "rail" | "cover" | "row";
}) {
  const navigate = useNavigate();
  const meta = categoryMeta(doc.category);
  const { labels } = useCourseCodes();
  const courseCodes = labels(doc.courseIds?.length ? doc.courseIds : [doc.course]);
  const kind = fileKindLabel(doc.category);
  const fileMissing = doc.fileMissing ?? (!doc.storageUrl && !POWERPOINT_TYPES.has(doc.fileType));

  const handleShare = async (e: React.MouseEvent) => {
    e.stopPropagation();
    const res = await shareNexus(doc.title, `/doc/${doc._id}`);
    if (res === "shared") {
      toast.success("Shared : friends need a Nexus account to open it");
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
        variant === "row"
          ? "paper-card arch-hover group cursor-pointer gap-0 overflow-hidden py-0"
          : variant === "rail"
            ? "paper-card group h-full w-[19rem] cursor-pointer gap-0 overflow-hidden py-0 transition-transform duration-200 hover:-translate-y-0.5 sm:w-[22rem]"
          : variant === "cover"
            ? "paper-card group h-[22rem] w-[19rem] cursor-pointer gap-0 overflow-hidden py-0 transition-transform duration-200 hover:-translate-y-0.5 sm:w-[22rem] md:h-[13rem]"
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
        ) : variant === "row" ? (
          <RowCardBody
            doc={doc}
            showStatus={showStatus}
            meta={meta}
            courseCodes={courseCodes}
            fileMissing={fileMissing}
            actions={actions}
            aside={aside}
            metaSuffix={metaSuffix}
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
    <div className="flex h-full flex-col overflow-hidden md:flex-row">
      {/* ===================== Cover =============================
          The cover bleeds straight to the card's edges: no padding, no frame,
          no separate box. On mobile it is a banner on top; from `md` up it
          becomes a full-height column that stretches to the card's own height,
          so the image *is* the height of the container. */}
      <div
        className="doc-cover"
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

        {/* Seam: the image easing into the paper it sits on. Orientation
            follows the layout (bottom on mobile, right on desktop). */}
        <div className="doc-seam" />

        {/* Share floats on the cover's own corner : no strip, no border, no
            second row to hold it. It reads as a stamp on the image. */}
        <Button
          variant="ghost"
          size="icon"
          className="arch-xs absolute right-1 top-1 size-7 shrink-0 bg-card/70 text-foreground/70 backdrop-blur-[2px] hover:text-primary focus-visible:opacity-100"
          onClick={handleShare}
          aria-label={`Share ${doc.title}`}
        >
          <ShareNetwork className="size-3.5" />
        </Button>

        {/* Status badge, only when the surface is asked to show it (admin). */}
        {showStatus && (
          <span className="absolute left-1.5 top-1.5">
            <StatusBadge status={doc.status} />
          </span>
        )}
      </div>

      {/* =================== Details ============================
          The only part of the card with padding: the breathing room lives here,
          and everything else runs to the edges. Detail is progressively dropped
          as the card narrows rather than being squeezed : the title and the meta
          row are the last things standing. */}
      <div className="flex min-w-0 flex-1 flex-col overflow-hidden px-4 py-3.5">
        <h3 className="line-clamp-2 font-serif text-lg font-semibold leading-snug group-hover:text-primary">
          {doc.title}
        </h3>

        {/* The kind is deliberately NOT spelled out here : the cover already
            carries it in colour, and the fallback plate names it when there is
            no image. Repeating it in text was the clutter. */}
        <p className="mt-1 line-clamp-1 text-sm leading-5 text-muted-foreground sm:line-clamp-2">
          {doc.description || "No description added."}
        </p>

        {courseCodes.length > 0 && (
          <p className="mt-2 truncate font-serif text-[13px] leading-none text-muted-foreground">
            {courseCodes.join(" · ")}
          </p>
        )}

        {/* ===== Attribution, then the plain numbers =====
            Two short rows that sit directly under the description rather than
            being pushed to the floor: the reader should never have to hunt for
            who sent it or how big it is. */}
        <div className="mt-3 flex min-w-0 items-center gap-2 text-[11px] text-muted-foreground/80">
          {doc.uploader && (
            <>
              <span className="truncate font-medium text-foreground/80">
                {doc.uploader.name}
              </span>
              <BadgeChip badge={doc.uploader.badge} customBadge={doc.uploader.customBadge} />
            </>
          )}
        </div>
        <div className="mt-1 flex items-center gap-1.5 whitespace-nowrap text-[11px] text-muted-foreground/70">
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

      {/* Admin-only trailing controls ride at the foot of the details column. */}
      {showStatus && trailing && (
        <div className="px-4 pb-3">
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
      {/* Title leads : no floating category pill above it */}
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
              // Hover-capable pointers see the stamp only on hover; a coarse
              // pointer (touch) has no hover, so there it stays visible instead
              // of being unreachable.
              className="size-7 shrink-0 text-muted-foreground opacity-0 transition-opacity hover:text-primary focus-visible:opacity-100 group-hover:opacity-100 pointer-coarse:opacity-100"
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

      {/* Catalog line : the "index card" row: category + course codes, quiet serif */}
      <p className="mt-2.5 font-serif text-[13px] italic leading-none" style={{ color: meta.color }}>
        {meta.label}
        {courseCodes.length > 0 && (
          <span className="text-muted-foreground">
            {"  ·  "}
            <span className="not-italic">{courseCodes.join(" · ")}</span>
          </span>
        )}
      </p>

      {/* Plain-text meta : position says "secondary", no icon chorus */}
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

/**
 * The row arrangement — Library ("My Books") and My uploads.
 *
 * It carries exactly the facts the grid card carries: the category's own colour
 * and label, the programme codes, size, upload age and saves. Nothing is
 * dropped because the row is narrower; the details simply move onto one line.
 */
function RowCardBody({
  doc,
  showStatus,
  meta,
  courseCodes,
  fileMissing,
  actions,
  aside,
  metaSuffix,
}: {
  doc: DocumentRow;
  showStatus: boolean;
  meta: ReturnType<typeof categoryMeta>;
  courseCodes: string[];
  fileMissing: boolean;
  actions?: React.ReactNode;
  aside?: React.ReactNode;
  metaSuffix?: React.ReactNode;
}) {
  return (
    <div className="flex flex-col gap-3 px-4 py-4 sm:flex-row sm:items-center sm:gap-4 sm:px-5 lg:px-6">
      <span className="nexus-ico-host inline-block shrink-0" style={{ color: meta.color }}>
        <NexusIcon name={meta.nexusIcon} size={28} />
      </span>

      <div className="min-w-0 flex-1">
        <div className="flex items-center gap-2">
          <h3 className="line-clamp-1 min-w-0 font-serif text-base font-semibold group-hover:text-primary">
            {doc.title}
          </h3>
          {showStatus && <StatusBadge status={doc.status} />}
        </div>

        {doc.uploader && (
          <p className="mt-1 flex flex-wrap items-center gap-1.5 text-xs text-muted-foreground">
            <span>
              by <span className="font-medium text-foreground">{doc.uploader.name}</span>
            </span>
            <BadgeChip badge={doc.uploader.badge} customBadge={doc.uploader.customBadge} />
          </p>
        )}

        {aside && <div className="mt-1.5 flex flex-wrap items-center gap-1.5">{aside}</div>}

        {/* The catalogue line: the same italic, category-coloured index line the
            grid card uses, so a document keeps its identity in a list too. */}
        <p className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-muted-foreground">
          <span className="font-serif italic" style={{ color: meta.color }}>
            {meta.label}
          </span>
          {courseCodes.length > 0 && (
            <>
              <span className="text-muted-foreground/40">·</span>
              <span>{courseCodes.join(" · ")}</span>
            </>
          )}
          <span className="text-muted-foreground/40">·</span>
          <span>{fileMissing ? "no file" : formatBytes(doc.fileSize)}</span>
          <span className="text-muted-foreground/40">·</span>
          <span>{timeAgo(doc.createdAt)}</span>
          {doc.saveCount !== undefined && (
            <>
              <span className="text-muted-foreground/40">·</span>
              <span>{doc.saveCount} saves</span>
            </>
          )}
          {metaSuffix && (
            <>
              <span className="text-muted-foreground/40">·</span>
              <span>{metaSuffix}</span>
            </>
          )}
        </p>
      </div>

      {actions && (
        <div
          className="flex shrink-0 flex-wrap items-center gap-2"
          // Row controls act on the document; they must never also open it.
          onClick={(e) => e.stopPropagation()}
        >
          {actions}
        </div>
      )}
    </div>
  );
}

/** Category cover fallback: the card keeps its identity when the image is gone,
    using the same category colour + the file kind as the face. No colour is
    painted into the <img> itself : every colour here is either theme-tinted or
    category-tinted, so the fallback never fights a real image. */
function NexusCoverFallback({ kind, meta }: { kind: string; meta: ReturnType<typeof categoryMeta> }) {
  return (
    <div className="flex h-full w-full flex-col items-center justify-center gap-2.5 px-2 text-center">
      {/* The glyph stands on its own : no plate, no ring. The ruled paper
          behind it is already the container; a second box inside a box is the
          boundary clutter we just removed everywhere else. */}
      <NexusIcon name={meta.nexusIcon} size={34} style={{ color: meta.color }} />
      <span
        className="line-clamp-2 font-serif text-[13px] font-semibold leading-tight"
        style={{ color: meta.color }}
      >
        {kind}
      </span>
      <span className="text-[10px] leading-tight text-muted-foreground/80">
        No cover set
      </span>
    </div>
  );
}
