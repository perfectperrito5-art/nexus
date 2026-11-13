import { getSafeErrorMessage } from "@/lib/errors";
import { useMemo, useState, type FormEvent } from "react";
import { useMutation, useQuery } from "convex/react";
import { toast } from "sonner";
import { api } from "@/convex/_generated/api";
import { Button } from "@/components/ui/button";
import { useAuth } from "@/hooks/use-auth";
import { useOnline } from "@/hooks/use-online";
import { Bug } from "@phosphor-icons/react/dist/csr/Bug";
import { ChatCircleDots } from "@phosphor-icons/react/dist/csr/ChatCircleDots";
import { Lightbulb } from "@phosphor-icons/react/dist/csr/Lightbulb";
import { PaperPlaneTilt } from "@phosphor-icons/react/dist/csr/PaperPlaneTilt";
import { Star } from "@phosphor-icons/react/dist/csr/Star";
import { ThumbsUp } from "@phosphor-icons/react/dist/csr/ThumbsUp";
import { useLocation } from "react-router";

type Category = "bug" | "idea" | "content" | "review";
type Status = "received" | "reviewing" | "planned" | "in-progress" | "completed" | "not-planned";

const CATEGORIES: { id: Category; label: string; detail: string; icon: typeof Lightbulb }[] = [
  { id: "idea", label: "Suggest an idea", detail: "Help shape what Nexus becomes.", icon: Lightbulb },
  { id: "bug", label: "Report a problem", detail: "Something is broken or confusing.", icon: Bug },
  { id: "content", label: "Content correction", detail: "A document or academic detail needs attention.", icon: ChatCircleDots },
  { id: "review", label: "Rate Nexus", detail: "Share how useful Nexus is for you.", icon: Star },
];

const STATUS_LABELS: Record<Status, string> = {
  received: "Received",
  reviewing: "Under review",
  planned: "Planned",
  "in-progress": "In progress",
  completed: "Completed",
  "not-planned": "Not planned",
};

const STATUS_STYLES: Record<Status, string> = {
  received: "bg-muted text-muted-foreground",
  reviewing: "bg-amber-500/10 text-amber-700 dark:text-amber-300",
  planned: "bg-primary/10 text-primary",
  "in-progress": "bg-primary/10 text-primary",
  completed: "bg-emerald-500/10 text-emerald-700 dark:text-emerald-300",
  "not-planned": "bg-muted text-muted-foreground",
};

export default function FeedbackPage() {
  const { user } = useAuth();
  const online = useOnline();
  const location = useLocation();
  const [category, setCategory] = useState<Category>("idea");
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [rating, setRating] = useState(0);
  const [view, setView] = useState<"ideas" | "mine" | "admin">("ideas");
  const [submitting, setSubmitting] = useState(false);

  const ideas = useQuery(api.feedback.listIdeas, {});
  const mine = useQuery(api.feedback.mySubmissions, {});
  const myVotes = useQuery(api.feedback.myVotes, {});
  const isStaff = user?.role === "admin" || user?.role === "superadmin";
  const adminItems = useQuery(api.feedback.adminList, isStaff && view === "admin" ? {} : "skip");
  const submitFeedback = useMutation(api.feedback.submit);
  const toggleVote = useMutation(api.feedback.toggleVote);
  const updateStatus = useMutation(api.feedback.updateStatus);

  const currentItems = useMemo(() => {
    if (view === "mine") return mine ?? [];
    if (view === "admin") return adminItems ?? [];
    return ideas ?? [];
  }, [view, mine, ideas, adminItems]);

  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!online) {
      toast.error("You're offline", { description: "Reconnect to send feedback." });
      return;
    }
    setSubmitting(true);
    try {
      await submitFeedback({
        category,
        title,
        description,
        ...(category === "review" ? { rating } : {}),
        pagePath: location.pathname,
      });
      toast.success(category === "idea" ? "Idea shared" : "Feedback sent", {
        description: category === "idea"
          ? "Your idea is now on the community board."
          : "You can follow its status in My submissions.",
      });
      setTitle("");
      setDescription("");
      setRating(0);
      setView(category === "idea" ? "ideas" : "mine");
    } catch (error) {
      toast.error("Couldn't send feedback", {
        description: getSafeErrorMessage(error, "Nexus couldn't complete that feedback action. Please try again."),
      });
    } finally {
      setSubmitting(false);
    }
  };

  const supportIdea = async (id: string) => {
    if (!online) {
      toast.error("You're offline", { description: "Reconnect to support an idea." });
      return;
    }
    try {
      await toggleVote({ feedbackId: id as never });
    } catch (error) {
      toast.error("Couldn't update your vote", {
        description: getSafeErrorMessage(error, "Nexus couldn't complete that feedback action. Please try again."),
      });
    }
  };

  const changeStatus = async (id: string, status: Status) => {
    try {
      await updateStatus({ feedbackId: id as never, status });
      toast.success("Feedback status updated");
    } catch (error) {
      toast.error("Couldn't update status", {
        description: getSafeErrorMessage(error, "Nexus couldn't complete that feedback action. Please try again."),
      });
    }
  };

  return (
    <div className="mx-auto max-w-5xl space-y-8">
      <header className="max-w-2xl space-y-2">
        <p className="annotation text-xl text-muted-foreground">Nexus community</p>
        <h1 className="font-serif text-3xl font-semibold tracking-tight sm:text-4xl">Feedback & Ideas</h1>
        <p className="text-sm leading-6 text-muted-foreground sm:text-base">
          Help us make Nexus more useful for studying and teaching. Ideas are shared with the community;
          problem reports and reviews stay private.
        </p>
      </header>

      {!online && (
        <p className="rounded-[14px_14px_8px_8px] border border-amber-500/20 bg-amber-500/[0.06] px-4 py-3 text-sm text-muted-foreground">
          You're offline. You can read saved content, but feedback and votes need a connection.
        </p>
      )}

      <section className="rounded-[18px_18px_10px_10px] border border-border bg-card/70 p-4 sm:p-6">
        <div className="mb-5">
          <h2 className="text-lg font-semibold">Share something with the Nexus team</h2>
          {/* <p className="mt-1 text-sm text-muted-foreground">A short, specific message is usually the most useful.</p>*/}
        </div>

        <div className="grid gap-2 sm:grid-cols-2 xl:grid-cols-4">
          {CATEGORIES.map((item) => {
            const Icon = item.icon;
            const active = category === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setCategory(item.id)}
                aria-pressed={active}
                className={`rounded-[12px_12px_7px_7px] border p-3 text-left transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring ${active ? "border-primary/50 bg-primary/[0.06]" : "border-border hover:bg-muted/50"}`}
              >
                <span className="flex items-center gap-2 text-sm font-medium">
                  <Icon className="size-4 text-primary" /> {item.label}
                </span>
                <span className="mt-1.5 block text-xs leading-5 text-muted-foreground">{item.detail}</span>
              </button>
            );
          })}
        </div>

        <form onSubmit={submit} className="mt-5 space-y-4">
          {category === "review" && (
            <fieldset>
              <legend className="mb-2 text-sm font-medium">How useful is Nexus for you?</legend>
              <div className="flex items-center gap-1" aria-label="Rating from 1 to 5">
                {[1, 2, 3, 4, 5].map((value) => (
                  <button
                    key={value}
                    type="button"
                    aria-label={`${value} out of 5 stars`}
                    aria-pressed={rating === value}
                    onClick={() => setRating(value)}
                    className="rounded-[7px_7px_4px_4px] p-1.5 transition-transform hover:scale-110 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                  >
                    <Star className={`size-6 ${value <= rating ? "fill-amber-400 text-amber-500" : "text-muted-foreground/50"}`} />
                  </button>
                ))}
                <span className="ml-2 text-xs text-muted-foreground">{rating ? `${rating}/5` : "Choose a rating"}</span>
              </div>
            </fieldset>
          )}
          <div className="grid gap-4 sm:grid-cols-[minmax(0,0.8fr)_minmax(0,1.2fr)]">
            <label className="space-y-1.5 text-sm font-medium">
              Title
              <input
                required={category !== "review"}
                minLength={category === "review" ? undefined : 4}
                maxLength={100}
                value={title}
                onChange={(event) => setTitle(event.target.value)}
                placeholder={category === "idea" ? "e.g. Filter papers by semester" : "A short summary"}
                className="w-full rounded-[12px_12px_7px_7px] border border-input bg-background px-3 py-2.5 text-sm outline-none transition focus-visible:ring-2 focus-visible:ring-ring"
              />
            </label>
            <label className="space-y-1.5 text-sm font-medium">
              Details
              <textarea
                required={category !== "review"}
                minLength={category === "review" ? undefined : 8}
                maxLength={2000}
                rows={3}
                value={description}
                onChange={(event) => setDescription(event.target.value)}
                placeholder="What happened, or what would make Nexus better?"
                className="w-full resize-y rounded-[12px_12px_7px_7px] border border-input bg-background px-3 py-2.5 text-sm leading-5 outline-none transition focus-visible:ring-2 focus-visible:ring-ring"
              />
              <span className="block text-right text-[11px] font-normal text-muted-foreground">{description.length}/2000</span>
            </label>
          </div>
          <div className="flex flex-wrap items-center justify-between gap-3">
            <p className="text-xs text-muted-foreground">
              {category === "idea" ? "Ideas are public and can be supported by other members." : "Only you and authorised Nexus staff can see this submission."}
            </p>
            <Button type="submit" disabled={submitting || !online || (category === "review" && rating === 0)} className="arch-sm gap-2">
              <PaperPlaneTilt className="size-4" />
              {submitting ? "Sending…" : "Send feedback"}
            </Button>
          </div>
        </form>
      </section>

      <section className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-xl font-semibold">Your voice, in progress</h2>
            <p className="mt-1 text-sm text-muted-foreground">Follow community ideas or check your own submissions.</p>
          </div>
          <div className="flex rounded-[12px_12px_7px_7px] border border-border bg-muted/40 p-1">
            <button onClick={() => setView("ideas")} className={`rounded-[9px_9px_5px_5px] px-3 py-1.5 text-xs font-medium transition-colors ${view === "ideas" ? "bg-background text-foreground shadow-sm" : "text-muted-foreground"}`}>Ideas</button>
            <button onClick={() => setView("mine")} className={`rounded-[9px_9px_5px_5px] px-3 py-1.5 text-xs font-medium transition-colors ${view === "mine" ? "bg-background text-foreground shadow-sm" : "text-muted-foreground"}`}>My submissions</button>
            {isStaff && <button onClick={() => setView("admin")} className={`rounded-[9px_9px_5px_5px] px-3 py-1.5 text-xs font-medium transition-colors ${view === "admin" ? "bg-background text-foreground shadow-sm" : "text-muted-foreground"}`}>Team inbox</button>}
          </div>
        </div>

        <div className="space-y-3">
          {(view === "ideas" ? ideas === undefined : view === "mine" ? mine === undefined : adminItems === undefined) ? (
            <div className="rounded-[18px_18px_10px_10px] border border-border px-5 py-8 text-center text-sm text-muted-foreground">
              Loading feedback…
            </div>
          ) : currentItems.length === 0 ? (
            <div className="rounded-[18px_18px_10px_10px] border border-dashed border-border px-5 py-10 text-center">
              <ChatCircleDots className="mx-auto size-6 text-muted-foreground/70" />
              <p className="mt-3 text-sm font-medium">
                {view === "ideas" ? "No ideas yet" : view === "mine" ? "No submissions yet" : "Your team inbox is clear"}
              </p>
              <p className="mt-1 text-xs text-muted-foreground">
                {view === "ideas" ? "Be the first to suggest a useful improvement." : "Anything you send will appear here."}
              </p>
            </div>
          ) : currentItems.map((item: any) => {
            const itemStatus = item.status as Status;
            const isOwn = item.userId === user?._id;
            return (
              <article key={item._id} className="rounded-[18px_18px_10px_10px] border border-border bg-card/60 p-4 sm:p-5">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="min-w-0 flex-1">
                    <div className="mb-2 flex flex-wrap items-center gap-2">
                      <span className={`rounded-full px-2.5 py-1 text-[10px] font-semibold ${STATUS_STYLES[itemStatus]}`}>{STATUS_LABELS[itemStatus]}</span>
                      <span className="text-[11px] capitalize text-muted-foreground">{item.category === "content" ? "Content correction" : item.category === "bug" ? "Problem report" : item.category}</span>
                      {item.rating && <span className="inline-flex items-center gap-1 text-xs text-muted-foreground"><Star className="size-3 fill-amber-400 text-amber-500" /> {item.rating}/5</span>}
                    </div>
                    <h3 className="text-base font-semibold leading-snug">{item.title}</h3>
                    <p className="mt-1.5 whitespace-pre-wrap text-sm leading-6 text-muted-foreground">{item.description}</p>
                    <p className="mt-3 text-[11px] text-muted-foreground">
                      {view === "ideas" || view === "admin" ? `By ${item.authorName ?? "Nexus member"} · ` : ""}
                      {new Date(item.createdAt).toLocaleDateString(undefined, { day: "numeric", month: "short", year: "numeric" })}
                      {item.pagePath && view !== "ideas" ? ` · From ${item.pagePath}` : ""}
                    </p>
                  </div>
                  {view === "ideas" && (
                    <Button
                      variant="outline"
                      size="sm"
                      disabled={!online || isOwn}
                      onClick={() => void supportIdea(item._id)}
                      className={`shrink-0 gap-1.5 rounded-[10px_10px_6px_6px] ${myVotes?.includes(item._id) ? "border-primary/40 bg-primary/[0.06] text-primary" : ""}`}
                      title={isOwn ? "You cannot vote for your own idea" : myVotes?.includes(item._id) ? "Remove your support" : "Support this idea"}
                      aria-label={myVotes?.includes(item._id) ? `Remove support; ${item.voteCount} votes` : `Support this idea; ${item.voteCount} votes`}
                    >
                      <ThumbsUp className={`size-3.5 ${myVotes?.includes(item._id) ? "fill-current" : ""}`} /> {item.voteCount}
                    </Button>
                  )}
                  {view === "admin" && (
                    <select
                      value={itemStatus}
                      onChange={(event) => void changeStatus(item._id, event.target.value as Status)}
                      className="max-w-36 rounded-[9px_9px_5px_5px] border border-input bg-background px-2 py-1.5 text-xs"
                      aria-label={`Update status for ${item.title}`}
                    >
                      {Object.entries(STATUS_LABELS).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
                    </select>
                  )}
                </div>
              </article>
            );
          })}
        </div>
      </section>
    </div>
  );
}
