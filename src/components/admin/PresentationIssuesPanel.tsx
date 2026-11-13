import { getSafeErrorMessage } from "@/lib/errors";
import { api } from "@/convex/_generated/api";
import { useMutation, useQuery } from "convex/react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { toast } from "sonner";
import { useNavigate } from "react-router";

export function PresentationIssuesPanel() {
  const navigate = useNavigate();
  const issues = useQuery(api.presentationIssues.adminList);
  const setDownload = useMutation(api.presentationIssues.setOriginalDownload);
  const updateStatus = useMutation(api.presentationIssues.updateIssueStatus);

  const run = async (action: () => Promise<unknown>, success: string) => {
    try {
      await action();
      toast.success(success);
    } catch (error) {
      toast.error(getSafeErrorMessage(error, "Nexus couldn't update this presentation issue. Please try again."));
    }
  };

  if (!issues) return <div className="paper-card p-6 text-sm text-muted-foreground">Loading presentation incidents…</div>;
  const open = issues.filter((issue) => issue.status !== "resolved");

  return (
    <div className="flex flex-col gap-4">
      <div>
        <h2 className="font-serif text-xl font-bold">Presentation recovery</h2>
        <p className="mt-1 text-sm text-muted-foreground">
          Conversion failures and student reports for PPT/PPTX files. Original-file access is controlled per presentation.
        </p>
      </div>
      {open.length === 0 && (
        <div className="paper-card p-8 text-center text-sm text-muted-foreground">No unresolved PowerPoint incidents.</div>
      )}
      {issues.map((issue) => (
        <Card key={issue._id} className="paper-card shadow-none">
          <CardHeader className="pb-2">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div className="min-w-0">
                <CardTitle className="text-base">{issue.documentTitle}</CardTitle>
                <p className="mt-1 text-xs text-muted-foreground">
                  {issue.fileName} · {issue.source} · reported by {issue.reporterName} · {issue.occurrences} report(s)
                </p>
              </div>
              <span className="rounded-full bg-muted px-2.5 py-1 text-xs capitalize">{issue.status.replace("-", " ")}</span>
            </div>
          </CardHeader>
          <CardContent className="flex flex-col gap-3">
            <div className="rounded-lg border border-border/70 bg-muted/30 p-3">
              <p className="mb-1 text-xs font-semibold text-muted-foreground">Conversion / reader details</p>
              <p className="whitespace-pre-wrap break-words text-sm">{issue.errorDetail}</p>
              <p className="mt-2 text-xs text-muted-foreground">Current conversion state: {issue.conversionStatus}</p>
            </div>
            <div className="flex flex-wrap gap-2">
              <Button size="sm" variant="outline" onClick={() => navigate(`/doc/${issue.documentId}`)}>
                Open / retry presentation
              </Button>
              <Button
                size="sm"
                variant={issue.allowOriginalDownload ? "secondary" : "outline"}
                disabled={issue.conversionStatus === "unknown"}
                onClick={() => void run(
                  () => setDownload({ documentId: issue.documentId, enabled: !issue.allowOriginalDownload }),
                  issue.allowOriginalDownload ? "Original download disabled for this presentation" : "Original download enabled for this presentation",
                )}
              >
                {issue.allowOriginalDownload ? "Disable original download" : "Allow original download"}
              </Button>
              {issue.status !== "resolved" ? (
                <Button size="sm" variant="outline" onClick={() => void run(
                  () => updateStatus({ issueId: issue._id, status: "resolved" }),
                  "Presentation issue marked resolved",
                )}>Mark resolved</Button>
              ) : (
                <Button size="sm" variant="outline" onClick={() => void run(
                  () => updateStatus({ issueId: issue._id, status: "open" }),
                  "Presentation issue reopened",
                )}>Reopen</Button>
              )}
            </div>
          </CardContent>
        </Card>
      ))}
    </div>
  );
}
