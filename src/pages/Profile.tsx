import { getSafeErrorMessage } from "@/lib/errors";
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
import { BADGE_META, THEMES, type BadgeKind } from "@/lib/constants";
import { clearAllSnapshots } from "@/lib/offline";
import { MAX_YEAR, type BadgeState, type ProfileData } from "@/lib/stamps";
import type { ProfileAvatarId } from "@/lib/profileAvatars";
import { playNotificationSound, type SoundChoice } from "@/lib/sounds";
import { cn } from "@/lib/utils";

/**
 * The member's own page: their library card (identity on the front, the
 * personal calendar on the back), the editable card details, and a flat
 * "Make it yours" list for the everyday switches — no panels, just
 * hairlines, the way a form printed on paper reads.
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

  // Draft of the editable card fields. `dirty` is only ever set by a user
  // edit, so live server updates (badge changes) flow into the form
  // without clobbering whatever is being typed.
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

  const pickAvatar = async (avatarId: ProfileAvatarId): Promise<string | null> => {
    const msg = await savePreference({ avatarId });
    if (msg) toast.error(msg);
    return msg;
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
        getSafeErrorMessage(err, "Nexus couldn't delete your account. Please try again or contact the Nexus team."),
      );
    }
  };

  if (loading || !data || !draft) return <ProfileSkeleton />;

  const topYear = Math.max(MAX_YEAR, draft.yearOfStudy ?? 0);

  return (
    <div className="space-y-10">
      {/* ---------------- The card ---------------- */}
      <section>
        <SectionHead subtitle="Your Identity" title="My Profile" />

        <div className="w-full max-w-[540px]">
          <LibraryCard
            profile={data}
            flipped={flipped}
            onPickBadge={pickBadge}
            onPickAvatar={pickAvatar}
          />
          <div className="mt-3 flex justify-end">
            <Button
              variant="outline"
              size="sm"
              aria-pressed={flipped}
              onClick={() => setFlipped((f) => !f)}
            >
              <FlipHorizontal className="mr-2 size-4" />
              {flipped ? "Show front" : "Show calendar"}
            </Button>
          </div>
        </div>
      </section>

      {/* ---------------- Card details ---------------- */}
      <section>
        <SectionHead title="Card details" subtitle="" />
        <form
          className="grid gap-4 border-t border-border pt-5 sm:grid-cols-2"
          onSubmit={(e) => {
            e.preventDefault();
            void onSave();
          }}
        >
          <div className="space-y-2 sm:col-span-2">
            <Label htmlFor="pf-name">Name</Label>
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
              placeholder="e.g. BPH/2342/2201/DT"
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
                : ""}
            </p>
            <Button type="submit" disabled={!dirty || saving || !online}>
              {saving ? "Saving…" : "Save card"}
            </Button>
          </div>
        </form>
      </section>

      {/* ---------------- Make it yours ---------------- */}
      <section>
        <SectionHead title="Make it yours" subtitle="" />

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
                      "rounded-[9px_9px_5px_5px] border px-3 py-1.5 text-xs transition",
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
              <p className="text-sm font-medium">Notebook theme</p>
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
                      "size-9 rounded-[9px_9px_5px_5px] border shadow-inner transition",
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

        <div className="flex flex-wrap items-center justify-center gap-3 py-4 sm:justify-start">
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
        <Skeleton className="h-[452px] w-full max-w-[540px] rounded-2xl sm:h-[520px]" />
      </div>
      <div className="space-y-4">
        <Skeleton className="h-7 w-40" />
        <Skeleton className="h-56 w-full rounded-xl" />
      </div>
    </div>
  );
}
