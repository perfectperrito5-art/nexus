import { BadgeChip } from "@/components/BadgeChip";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { ShareNetwork } from "@phosphor-icons/react/dist/csr/ShareNetwork";
import { useNavigate } from "react-router";
import { categoryMeta, formatBytes, timeAgo } from "@/lib/constants";
import { useCourseCodes } from "@/hooks/use-course-codes";
import { shareNexus } from "@/lib/share";
import type { DocumentRow } from "@/lib/types";
import { toast } from "sonner";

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
 * One document card, two arrangements.
 *
 * `grid` fills a responsive grid (Search, Library) because the result count is
 * unknown and members are comparing. `rail` sits on a Home shelf: a fixed
 * width so the row always has a peek, and `h-full` so cards in the same shelf
 * share a baseline. The body below is identical in both — the same title, the
 * same catalog line, the same meta row — so a document looks the same
 * wherever a member meets it.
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
  variant?: "grid" | "rail";
}) {
  const navigate = useNavigate();
  const meta = categoryMeta(doc.category);
  const { labels } = useCourseCodes();
  const courseCodes = labels(doc.courseIds?.length ? doc.courseIds : [doc.course]);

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
      // its own padding inside CardContent, and the category tab must sit
      // flush against the top edge rather than 24px below it.
      className={
        variant === "rail"
          ? "paper-card group h-full w-[248px] cursor-pointer gap-0 overflow-hidden py-0 transition-transform duration-200 hover:-translate-y-0.5 sm:w-[272px]"
          : "paper-card group h-full cursor-pointer gap-0 overflow-hidden py-0 transition-transform duration-200 hover:-translate-y-0.5"
      }
      onClick={() => navigate(`/doc/${doc._id}`)}
    >
      {/* Index tab: the category's own colour along the top edge, so a shelf
          can be sorted by eye before a single word is read. */}
      <div className="card-tab" style={{ background: meta.color }} />

      <CardContent className="flex h-full flex-col p-0">
        <div className="flex flex-1 flex-col px-4 pb-4 pt-4">
          {/* Title leads — no floating category pill above it */}
          <div className="flex items-start justify-between gap-2">
            <h3 className="line-clamp-2 font-serif text-lg font-semibold leading-snug group-hover:text-primary">
              {doc.title}
            </h3>
            {showStatus ? (
              <StatusBadge status={doc.status} />
            ) : (
              trailing ??
              /* The card's single icon — appears only on hover */
              <Button
                variant="ghost"
                size="icon"
                className="size-7 shrink-0 text-muted-foreground opacity-0 transition-opacity hover:text-primary focus-visible:opacity-100 group-hover:opacity-100"
                onClick={handleShare}
                aria-label={`Share ${doc.title}`}
              >
                <ShareNetwork className="size-3.5" />
              </Button>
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
            <span>{doc.views ?? 0} views</span>
            {doc.saveCount !== undefined && (
              <>
                <span className="text-muted-foreground/40">·</span>
                <span>{doc.saveCount} saves</span>
              </>
            )}
            <span className="ml-auto">{formatBytes(doc.fileSize)}</span>
          </div>
        </div>
      </CardContent>
    </Card>
  );
}
