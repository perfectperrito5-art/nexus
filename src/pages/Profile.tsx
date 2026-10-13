import { FlipHorizontal } from "@phosphor-icons/react/dist/csr/FlipHorizontal";
import { SignOut } from "@phosphor-icons/react/dist/csr/SignOut";
import { Trash } from "@phosphor-icons/react/dist/csr/Trash";
import { useEffect, useMemo, useState } from "react";
import { useMutation } from "convex/react";
import { useNavigate } from "react-router";
import { toast } from "sonner";
import { SectionHead } from "@/components/SectionHead";
import { LibraryCard } from "@/components/profile/LibraryCard";
import { useTheme } from "@/components/theme/ThemeProvider";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from "@/components/ui/alert-dialog";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Skeleton } from "@/components/ui/skeleton";
import { Switch } from "@/components/ui/switch";
import { api } from "@/convex/_generated/api";
import { useAuth } from "@/hooks/use-auth";
import { useProfile, type ProfileDraft } from "@/hooks/useProfile";
import { useStamps } from "@/hooks/useStamps";
import { BADGE_META, THEMES, type BadgeKind } from "@/lib/constants";
import { clearAllSnapshots } from "@/lib/offline";
import {
  EMPTY_TALLY,
  MAX_YEAR,
  tallyText,
  type BadgeState,
  type ProfileData,
} from "@/lib/stamps";
import { playNotificationSound, type SoundChoice } from "@/lib/sounds";
import { cn } from "@/lib/utils";

/**
 * The member's own page: their library card (identity on the front, earned
 * stamps on the back), the tally of what they've contributed, the editable
 * card details, and a flat "Make it yours" list for the everyday switches —
 * no panels, just hairlines, the way a form printed on paper reads.
 */

const SOUND_CHOICES: { id: SoundChoice; label: string }[] = [
  { id: "chime", label: "Chime" },
  { id: "pop", label: "Pop" },
  { id: "bell", label: "Bell" },
];

function toDraft(d: ProfileData): ProfileDraft {
  return {
    fullName: d.fullName,
    registrationNumber: d.registrationNumber,
    programmeId: d.programmeId,
    yearOfStudy: d.yearOfStudy,
    badge: { ...d.badge },
  };
}

const panelCls = "rounded-xl border bg-card p-5";

export default function ProfilePage() {
  const {
    user,
    data,
    programmes,
    loading,
    online,
    saveProfile,
    savePreference,
    soundEnabled,
    soundChoice,
  } = useProfile();
  const { signOut } = useAuth();
  const { theme, setTheme } = useTheme();
  const navigate = useNavigate();
  const deleteAccount = useMutation(api.users.deleteMyAccount);

  const [flipped, setFlipped] = useState(false);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const { animating } = useStamps(data?.stamps ?? [], user?._id, flipped);

  // Draft of the editable card fields. `dirty` is only ever set by a user
  // edit, so live server updates (new approvals, badge changes) flow into
  // the form without clobbering whatever is being typed.
  const draft0 = useMemo(() => (data ? toDraft(data) : null), [data]);
  const [draft, setDraft] = useState<ProfileDraft | null>(null);
  const [dirty, setDirty] = useState(false);
  const [saving, setSaving] = useState(false);
  useEffect(() => {
    if (draft0 && !dirty) setDraft(draft0);
  }, [draft0, dirty]);

  const update = (patch: Partial<ProfileDraft>) => {
    setDirty(true);
    setDraft((d) => ({ ...(d ?? draft0!), ...patch }));
  };

  /** Pick a badge from the card's stamp — saves immediately, no Save button. */
  const pickBadge = async (kind: BadgeKind) => {
    if (!data) return;
    const word =
      kind === "custom"
        ? data.badge.type === "custom"
          ? data.badge.label
          : (data.fullName.split(" ")[0] || "Scholar").slice(0, 12)
        : undefined;
    const msg = await savePreference({
      badge: kind,
      ...(kind === "custom" && word ? { customBadge: word } : {}),
    });
    if (msg) {
      toast.error(msg);
      return;
    }
    // Keep an in-progress edit in step with the badge that just saved.
    setDraft((d) =>
      d && dirty
        ? {
            ...d,
            badge: {
              type: kind as BadgeState["type"],
              label: word ?? BADGE_META[kind].label,
            },
          }
        : d,
    );
    toast.success(`Badge set to ${word ?? BADGE_META[kind].label}`);
  };

  const onSave = async () => {
    if (!draft || saving) return;
    setSaving(true);
    const err = await saveProfile(draft);
    setSaving(false);
    if (err) {
      toast.error(err);
      return;
    }
    setDirty(false);
    toast.success("Card saved");
  };

  const toggleSound = async (enabled: boolean) => {
    const msg = await savePreference({ soundEnabled: enabled });
    if (msg) toast.error(msg);
  };

  const chooseSound = async (id: SoundChoice) => {
    playNotificationSound(id);
    const msg = await savePreference({ soundChoice: id });
    if (msg) toast.error(msg);
  };

  const signOutNow = async () => {
    try {
      await signOut();
    } finally {
      navigate("/");
    }
  };

  const confirmDelete = async () => {
    if (!online) {
      toast.error("You're offline", {
        description: "Deleting your account needs a connection.",
      });
      return;
    }
    try {
      await deleteAccount({});
      clearAllSnapshots();
      try {
        await signOut();
      } catch {
        // Session is already gone with the account.
      }
      toast.success("Account deleted");
      navigate("/");
    } catch (err) {
      toast.error(
        err instanceof Error ? err.message : "Could not delete your account",
      );
    }
  };

  if (loading || !data || !draft) return <ProfileSkeleton />;

  const counts = data.counts;
  const tally = tallyText(counts);
  const tiles = [
    { label: "Uploads", value: counts.uploads },
    { label: "Approved", value: counts.approved },
    { label: "Saved", value: counts.saved },
    { label: "Question banks", value: counts.questionBanks },
  ];
  const topYear = Math.max(MAX_YEAR, draft.yearOfStudy ?? 0);

  return (
    <div className="space-y-10">
      {/* ---------------- The card ---------------- */}
      <section>
        <SectionHead
          title="Member card"
          subtitle="Your identity on Nexus, and every approved upload stamped on the back."
          action={
            <Button
              variant="outline"
              size="sm"
              aria-pressed={flipped}
              onClick={() => {
                setFlipped((f) => !f);
                setSelectedId(null);
              }}
            >
              <FlipHorizontal className="mr-2 size-4" />
              {flipped ? "Show details" : "Show stamps"}
            </Button>
          }
        />

        <div className="flex flex-col gap-6 lg:flex-row lg:items-start">
          <div className="w-full max-w-[540px]">
            <LibraryCard
              profile={data}
              flipped={flipped}
              animating={animating}
              selectedId={selectedId}
              onSelectStamp={(id) =>
                setSelectedId((prev) => (prev === id ? null : id))
              }
              onClearDetail={() => setSelectedId(null)}
              onPickBadge={pickBadge}
            />
            <p className="mt-3 text-xs leading-5 text-muted-foreground">
              {flipped
                ? "Tap a stamp to see what it was for."
                : "Tap the badge on the card to change it."}
            </p>
          </div>

          {/* Tally of contributions */}
          <div className="min-w-0 flex-1 space-y-3">
            {tally ? (
              <>
                <p className="sr-only">{tally}</p>
                <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                  {tiles.map((t) => (
                    <div key={t.label} className={panelCls}>
                      <p className="font-serif text-3xl leading-none font-bold tabular-nums">
                        {t.value}
                      </p>
                      <p className="annotation mt-2 text-xs text-muted-foreground">
                        {t.label}
                      </p>
                    </div>
                  ))}
                </div>
              </>
            ) : (
              <div className={panelCls}>
                <p className="text-sm leading-6 text-muted-foreground">
                  {EMPTY_TALLY}
                </p>
              </div>
            )}
            <div className="flex flex-wrap items-center gap-2">
              <Badge variant={data.contributor ? "default" : "secondary"}>
                {data.contributor
                  ? "Contributor"
                  : `${counts.approved} of 12 stamps`}
              </Badge>
              {counts.pending > 0 && (
                <Badge variant="outline">
                  {counts.pending} awaiting approval
                </Badge>
              )}
            </div>
          </div>
        </div>
      </section>

      {/* ---------------- Card details ---------------- */}
      <section>
        <SectionHead
          title="Card details"
          subtitle="The details printed on the front of your card."
        />
        <form
          className={cn(panelCls, "grid gap-4 sm:grid-cols-2")}
          onSubmit={(e) => {
            e.preventDefault();
            void onSave();
          }}
        >
          <div className="space-y-2 sm:col-span-2">
            <Label htmlFor="pf-name">Full name</Label>
            <Input
              id="pf-name"
              value={draft.fullName}
              onChange={(e) => update({ fullName: e.target.value })}
              maxLength={60}
              placeholder="e.g. Amina Yusuf"
              autoComplete="name"
            />
          </div>

          <div className="space-y-2">
            <Label htmlFor="pf-reg">Registration number</Label>
            <Input
              id="pf-reg"
              value={draft.registrationNumber}
              onChange={(e) =>
                update({ registrationNumber: e.target.value.toUpperCase() })
              }
              maxLength={30}
              placeholder="e.g. HCI/22/0142"
            />
          </div>

          <div className="space-y-2">
            <Label htmlFor="pf-year">Year of study</Label>
            <Select
              value={draft.yearOfStudy ? String(draft.yearOfStudy) : "none"}
              onValueChange={(v) =>
                update({ yearOfStudy: v === "none" ? null : Number(v) })
              }
            >
              <SelectTrigger id="pf-year" className="w-full">
                <SelectValue placeholder="Year of study" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="none">Not sure yet</SelectItem>
                {Array.from({ length: topYear }, (_, i) => i + 1).map((y) => (
                  <SelectItem key={y} value={String(y)}>
                    Year {y}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          <div className="space-y-2 sm:col-span-2">
            <Label htmlFor="pf-programme">Programme</Label>
            <Select
              value={draft.programmeId ?? "none"}
              onValueChange={(v) =>
                update({ programmeId: v === "none" ? null : v })
              }
            >
              <SelectTrigger id="pf-programme" className="w-full">
                <SelectValue placeholder="Programme" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="none">Not sure yet</SelectItem>
                {programmes
                  .filter((p) => p.value)
                  .map((p) => (
                    <SelectItem key={p.value} value={p.value}>
                      {p.label}
                    </SelectItem>
                  ))}
              </SelectContent>
            </Select>
          </div>

          {draft.badge.type === "custom" && (
            <div className="space-y-2 sm:col-span-2">
              <Label htmlFor="pf-badge">Your badge word</Label>
              <Input
                id="pf-badge"
                value={draft.badge.label}
                onChange={(e) =>
                  update({
                    badge: { ...draft.badge, label: e.target.value },
                  })
                }
                maxLength={12}
                placeholder="e.g. Quantum"
              />
              <p className="text-xs text-muted-foreground">
                Shown on the card's badge — up to 12 characters.
              </p>
            </div>
          )}

          <div className="flex flex-wrap items-center justify-between gap-3 sm:col-span-2">
            <p className="text-xs text-muted-foreground">
              {dirty
                ? online
                  ? "Unsaved changes."
                  : "You're offline — saving waits for a connection."
                : "Everything saved."}
            </p>
            <Button type="submit" disabled={!dirty || saving || !online}>
              {saving ? "Saving…" : "Save card"}
            </Button>
          </div>
        </form>
      </section>

      {/* ---------------- Make it yours ---------------- */}
      <section>
        <SectionHead
          title="Make it yours"
          subtitle="Sounds, the notebook you write in — and how to leave."
        />

        {/* Flat rows, no panels: label left, control right, hairline below.
            On wide screens the two groups sit side by side; grid stretch
            keeps their closing hairlines on the same line. */}
        <div className="grid gap-x-16 lg:grid-cols-2">
          <div className="border-b border-border py-4 sm:py-5">
            <div className="flex items-center justify-between gap-6">
              <p className="text-sm font-medium">Sound on new notifications</p>
              <Switch
                checked={soundEnabled}
                onCheckedChange={(v) => void toggleSound(v)}
                aria-label="Sound on new notifications"
              />
            </div>
            {soundEnabled && (
              <div
                className="mt-3 flex gap-2"
                role="group"
                aria-label="Notification sound"
              >
                {SOUND_CHOICES.map((s) => (
                  <button
                    key={s.id}
                    type="button"
                    aria-pressed={soundChoice === s.id}
                    onClick={() => void chooseSound(s.id)}
                    className={cn(
                      "rounded-lg border px-3 py-1.5 text-xs transition",
                      soundChoice === s.id
                        ? "border-primary bg-primary/10 font-semibold text-primary"
                        : "border-border text-muted-foreground hover:bg-accent hover:text-foreground",
                    )}
                  >
                    {s.label}
                  </button>
                ))}
              </div>
            )}
          </div>

          <div className="border-b border-border py-4 sm:py-5">
            <div className="flex items-center justify-between gap-6">
              <p className="text-sm font-medium">Notebook</p>
              <div className="flex shrink-0 gap-2">
                {THEMES.map((t) => (
                  <button
                    key={t.id}
                    type="button"
                    title={t.label}
                    aria-label={`Notebook: ${t.label}`}
                    aria-pressed={theme === t.id}
                    onClick={() => setTheme(t.id)}
                    className={cn(
                      "size-9 rounded-xl border shadow-inner transition",
                      theme === t.id &&
                        "ring-2 ring-primary ring-offset-2 ring-offset-background",
                    )}
                    style={{ background: t.swatch }}
                  />
                ))}
              </div>
            </div>
          </div>
        </div>

        {/* Account actions: the same two buttons, on a quietly darker band. */}
        <div className="mt-6 rounded-xl bg-muted/60 px-4 py-4 sm:px-5">
          <div className="flex flex-wrap items-center justify-center gap-3 sm:justify-start">
            <Button variant="outline" onClick={() => void signOutNow()}>
              <SignOut className="mr-2 size-4" />
              Sign out
            </Button>

            <AlertDialog>
              <AlertDialogTrigger asChild>
                <Button variant="destructive">
                  <Trash className="mr-2 size-4" />
                  Delete account
                </Button>
              </AlertDialogTrigger>
              <AlertDialogContent>
                <AlertDialogHeader>
                  <AlertDialogTitle>
                    Delete your account for good?
                  </AlertDialogTitle>
                  <AlertDialogDescription>
                    This removes your profile, saved items and session from
                    this device and the server. Uploads you've contributed
                    stay in the library. This can't be undone.
                  </AlertDialogDescription>
                </AlertDialogHeader>
                <AlertDialogFooter>
                  <AlertDialogCancel>Keep my account</AlertDialogCancel>
                  <AlertDialogAction onClick={() => void confirmDelete()}>
                    Delete everything
                  </AlertDialogAction>
                </AlertDialogFooter>
              </AlertDialogContent>
            </AlertDialog>
          </div>
        </div>

        {!online && (
          <p className="mt-3 text-center text-xs text-muted-foreground sm:text-left">
            You're offline — signing out and deleting your account wait for a
            connection.
          </p>
        )}
      </section>
    </div>
  );
}

/** Matches the page's layout so nothing jumps when the card arrives. */
function ProfileSkeleton() {
  return (
    <div className="space-y-10">
      <div className="space-y-4">
        <div className="flex items-end justify-between gap-4">
          <div>
            <Skeleton className="h-8 w-44" />
            <Skeleton className="mt-2 h-4 w-72" />
          </div>
          <Skeleton className="h-9 w-32" />
        </div>
        <div className="section-rule" />
        <div className="flex flex-col gap-6 lg:flex-row">
          <Skeleton className="h-[452px] w-full max-w-[540px] rounded-2xl sm:h-[520px]" />
          <div className="grid flex-1 grid-cols-2 gap-3 sm:grid-cols-4">
            {Array.from({ length: 4 }, (_, i) => (
              <Skeleton key={i} className="h-24 rounded-xl" />
            ))}
          </div>
        </div>
      </div>
      <div className="space-y-4">
        <Skeleton className="h-7 w-40" />
        <Skeleton className="h-56 w-full rounded-xl" />
      </div>
    </div>
  );
}
