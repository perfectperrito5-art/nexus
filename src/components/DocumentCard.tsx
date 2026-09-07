import { BadgeChip } from "@/components/BadgeChip";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import {
  BookmarkSimple,
  CalendarBlank,
  Eye,
  FileText,
  ShareNetwork,
} from "@phosphor-icons/react";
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

export function DocumentCard({
  doc,
  showStatus = false,
  trailing,
}: {
  doc: DocumentRow;
  showStatus?: boolean;
  trailing?: React.ReactNode;
}) {
  const navigate = useNavigate();
  const meta = categoryMeta(doc.category);
  const Icon = meta.icon;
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
      className="paper-card group cursor-pointer overflow-hidden transition-all duration-200 hover:-translate-y-0.5"
      onClick={() => navigate(`/doc/${doc._id}`)}
    >
      <CardContent className="p-0">
        {/* category tab */}
        <div className="flex items-center justify-between gap-2 px-4 pt-3">
          <span
            className="inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-[11px] font-semibold"
            style={{
              backgroundColor: `color-mix(in srgb, ${meta.color} 12%, transparent)`,
              color: meta.color,
            }}
          >
            <Icon className="size-3 shrink-0" weight="duotone" />
            {meta.label}
          </span>
          {showStatus && <StatusBadge status={doc.status} />}
          {!showStatus && trailing}
          {!showStatus && (
            <Button
              variant="ghost"
              size="icon"
              className="size-7 text-muted-foreground opacity-60 transition-all hover:text-primary group-hover:opacity-100"
              onClick={handleShare}
              aria-label={`Share ${doc.title}`}
            >
              <ShareNetwork className="size-3.5" weight="duotone" />
            </Button>
          )}
        </div>

        <div className="px-4 pb-4 pt-3">
          <h3 className="line-clamp-2 font-serif text-lg font-semibold leading-snug group-hover:text-primary">
            {doc.title}
          </h3>
          <p className="mt-1.5 line-clamp-2 text-sm leading-5 text-muted-foreground">
            {doc.description || "No description added."}
          </p>

          {/* course codes — short and tidy, never the full programme name */}
          <div className="mt-3 flex flex-wrap gap-1">
            {courseCodes.map((code) => (
              <span
                key={code}
                className="rounded-md bg-primary/10 px-1.5 py-0.5 text-[10px] font-bold uppercase tracking-wider text-primary"
              >
                {code}
              </span>
            ))}
          </div>

          <div className="mt-3 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-muted-foreground">
            {doc.uploader && (
              <span className="flex items-center gap-1.5">
                <span className="font-medium text-foreground">
                  {doc.uploader.name}
                </span>
                <BadgeChip
                  badge={doc.uploader.badge}
                  customBadge={doc.uploader.customBadge}
                />
              </span>
            )}
            <span className="flex items-center gap-1">
              <CalendarBlank className="size-3" weight="duotone" />
              {timeAgo(doc.createdAt)}
            </span>
            <span className="flex items-center gap-1">
              <Eye className="size-3" weight="duotone" />
              {doc.views ?? 0}
            </span>
            {doc.saveCount !== undefined && (
              <span className="flex items-center gap-1">
                <BookmarkSimple className="size-3" weight="duotone" />
                {doc.saveCount}
              </span>
            )}
            <span className="ml-auto flex items-center gap-1 text-[11px]">
              <FileText className="size-3" weight="duotone" />
              {formatBytes(doc.fileSize)}
            </span>
          </div>
        </div>
      </CardContent>
    </Card>
  );
}