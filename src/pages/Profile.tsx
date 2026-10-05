import { CircleNotch as SpinnerIcon } from "@phosphor-icons/react/dist/csr/CircleNotch";
import { BadgeChip } from "@/components/BadgeChip";
import { ProfileSkeleton } from "@/components/skeletons";
import { NexusIcon } from "@/components/icons/NexusIcon";
import { ThemeSwitcher } from "@/components/theme/ThemeSwitcher";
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
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { api } from "@/convex/_generated/api";
import { disablePush, enablePush, isSubscribed, pushSupport } from "@/lib/push";
import { useAuth } from "@/hooks/use-auth";
import { usePersistentQuery } from "@/hooks/use-persistent-query";
import { clearAllSnapshots } from "@/lib/offline";
import { BADGE_META, COURSES, YEARS_OF_STUDY, type BadgeKind } from "@/lib/constants";
import { playNotificationSound, type SoundChoice } from "@/lib/sounds";
import { Switch } from "@/components/ui/switch";
import { useMutation, useQuery } from "convex/react";
import { useEffect, useMemo, useState } from "react";
import { SealCheck } from "@phosphor-icons/react/dist/csr/SealCheck";
import { BellRinging } from "@phosphor-icons/react/dist/csr/BellRinging";
import { BookmarkSimple } from "@phosphor-icons/react/dist/csr/BookmarkSimple";
import { Eye } from "@phosphor-icons/react/dist/csr/Eye";
import { FileArrowUp } from "@phosphor-icons/react/dist/csr/FileArrowUp";
import { GraduationCap } from "@phosphor-icons/react/dist/csr/GraduationCap";
import { SquaresFour } from "@phosphor-icons/react/dist/csr/SquaresFour";
import { SignOut } from "@phosphor-icons/react/dist/csr/SignOut";

import { PenNib } from "@phosphor-icons/react/dist/csr/PenNib";
import { Plus } from "@phosphor-icons/react/dist/csr/Plus";
import { FloppyDisk } from "@phosphor-icons/react/dist/csr/FloppyDisk";
import { Sparkle } from "@phosphor-icons/react/dist/csr/Sparkle";
import { Trash } from "@phosphor-icons/react/dist/csr/Trash";
import { UserMinus } from "@phosphor-icons/react/dist/csr/UserMinus";
import { toast } from "sonner";
import { useNavigate } from "react-router";

export default function Profile() {
  const { user, isLoading, signOut } = useAuth();
  const stats = usePersistentQuery(
    api.users.getProfileStats,
    {},
    `profile-stats:${user?._id ?? "none"}`,
  );
  const myBadges = usePersistentQuery(
    api.badges.myBadges,
    {},
    `profile-badges:${user?._id ?? "none"}`,
  );
  const myBanks = usePersistentQuery(
    api.questionBanks.myBanks,
    {},
    `profile-banks:${user?._id ?? "none"}`,
  );
  const savedBanks = usePersistentQuery(
    api.questionBanks.mySavedBanks,
    {},
    `profile-saved-banks:${user?._id ?? "none"}`,
  );
  const updateProfile = useMutation(api.users.updateProfile);
  const deleteMyAccount = useMutation(api.users.deleteMyAccount);
  const navigate = useNavigate();

  const [name, setName] = useState("");
  const [course, setCourse] = useState("");
  const [regNumber, setRegNumber] = useState("");
  const [yearOfStudy, setYearOfStudy] = useState("");
  const [badge, setBadge] = useState<BadgeKind>("student");
  const [customBadge, setCustomBadge] = useState("");
  const [soundEnabled, setSoundEnabled] = useState(true);
  const [soundChoice, setSoundChoice] = useState<SoundChoice>("chime");
  const [customCourseOpen, setCustomCourseOpen] = useState(false);
  const [customCourse, setCustomCourse] = useState("");
  const [saving, setSaving] = useState(false);
  const [dirty, setDirty] = useState(false);
  // Load the profile into the form once per user — a guarded render-phase
  // adjustment (React's recommended replacement for syncing state from a
  // changing prop inside an effect).
  const [formUser, setFormUser] = useState<string | null>(null);
  if (user && formUser !== user._id) {
    setFormUser(user._id);
    setName(user.name ?? "");
    setCourse(user.course ?? "");
    setRegNumber(user.regNumber ?? "");
    setYearOfStudy(user.yearOfStudy ?? "");
    setBadge((user.badge as BadgeKind) ?? "student");
    setCustomBadge(user.customBadge ?? "");
    setSoundEnabled(user.soundEnabled ?? true);
    setSoundChoice((user.soundChoice as SoundChoice) ?? "chime");
    setCustomCourseOpen(false);
    setCustomCourse("");
    setDirty(false);
  }

  // Official catalogue from the admin + the classic defaults; “Other” lets
  // members type a brand-new programme freely (flexible by design).
  const adminCourses = useQuery(api.courses.listCourses);
  const allCourses = useMemo(() => {
    const fromAdmin = (adminCourses ?? []).map((c) => c.name);
    const merged = [...fromAdmin];
    for (const c of COURSES) if (!merged.includes(c)) merged.push(c);
    return merged;
  }, [adminCourses]);

  if (isLoading || !user) {
    return <ProfileSkeleton />;
  }

  const isStaff = user.role === "admin" || user.role === "superadmin";

  const handleSave = async () => {
    setSaving(true);
    try {
      await updateProfile({
        name: name || undefined,
        course: course || undefined,
        regNumber: regNumber || undefined,
        yearOfStudy: yearOfStudy || undefined,
        badge,
        customBadge: badge === "custom" ? customBadge : undefined,
        soundEnabled,
        soundChoice,
      });
      toast.success("Profile updated");
      setDirty(false);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Could not save profile");
    } finally {
      setSaving(false);
    }
  };

  const handleSignOut = () => {
    navigate("/");
    clearAllSnapshots();
    void signOut().catch(() => {
      /* session is cleared locally either way */
    });
  };

  const handleDeleteAccount = async () => {
    try {
      await deleteMyAccount();
      clearAllSnapshots();
      void signOut().catch(() => {
        /* session is cleared locally either way */
      });
      toast.success("Your account was deleted");
      navigate("/");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Could not delete account");
    }
  };

  const statCards = [
    { label: "Uploads", value: stats?.uploads ?? 0, icon: FileArrowUp, tint: "text-primary" },
    { label: "Approved", value: stats?.approved ?? 0, icon: SealCheck, tint: "text-emerald-500" },
    { label: "Question banks", value: myBanks?.length ?? 0, icon: GraduationCap, tint: "text-accent" },
    { label: "Saved", value: stats?.saved ?? 0, icon: BookmarkSimple, tint: "text-sky-500" },
    { label: "Views received", value: stats?.viewsReceived ?? 0, icon: Eye, tint: "text-violet-500" },
  ];

  return (
    <div className="flex flex-col gap-8">
      <header className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <p className="annotation text-xl text-muted-foreground">Your academic identity</p>
          <h1 className="font-serif text-3xl font-bold tracking-tight">Profile</h1>
        </div>
        <BadgeChip badge={badge} customBadge={customBadge} role={user.role} className="!text-sm !px-3 !py-1.5" />
      </header>

      {/* Stats */}
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">
        {statCards.map((s) => (
          <Card key={s.label} className="paper-card shadow-none">
            <CardContent className="flex flex-col gap-1.5 p-4">
              <s.icon className={`size-5 ${s.tint}`} />
              <p className="font-serif text-2xl font-bold">{s.value ?? "—"}</p>
              <p className="text-xs text-muted-foreground">{s.label}</p>
            </CardContent>
          </Card>
        ))}
      </div>

      <div className="grid gap-6 lg:grid-cols-[1fr_320px] xl:grid-cols-[1fr_360px]">
        {/* Edit form */}
        <Card className="paper-card shadow-none">
          <CardHeader>
            <CardTitle className="flex items-center gap-2 font-serif text-lg">
              <Sparkle className="size-5 text-primary" /> Your details
            </CardTitle>
          </CardHeader>
          <CardContent className="grid gap-4 sm:grid-cols-2">
            <div>
              <Label htmlFor="p-name">Full name</Label>
              <Input
                id="p-name"
                value={name}
                onChange={(e) => {
                  setName(e.target.value);
                  setDirty(true);
                }}
                className="mt-1.5"
              />
            </div>
            <div>
              <Label htmlFor="p-reg">Registration number</Label>
              <Input
                id="p-reg"
                value={regNumber}
                onChange={(e) => {
                  setRegNumber(e.target.value);
                  setDirty(true);
                }}
                placeholder="e.g. KIUT/CS/2023/1234"
                className="mt-1.5"
              />
            </div>
            <div>
              <Label>Programme</Label>
              <Select
                value={course ? (allCourses.includes(course) ? course : "__custom") : "__none"}
                onValueChange={(v) => {
                  if (v === "__custom") {
                    setCustomCourseOpen(true);
                    setCustomCourse(course);
                  } else {
                    setCustomCourseOpen(false);
                    setCustomCourse("");
                    setCourse(v === "__none" ? "" : v);
                  }
                  setDirty(true);
                }}
              >
                <SelectTrigger className="mt-1.5 w-full">
                  <SelectValue placeholder="Select your course" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="__none">Not sure yet</SelectItem>
                  {allCourses.map((c) => (
                    <SelectItem key={c} value={c}>
                      {c}
                    </SelectItem>
                  ))}
                  <SelectItem value="__custom">Other — type it…</SelectItem>
                </SelectContent>
              </Select>
              {customCourseOpen && (
                <Input
                  value={customCourse}
                  onChange={(e) => {
                    setCustomCourse(e.target.value);
                    setCourse(e.target.value);
                    setDirty(true);
                  }}
                  placeholder="Type the course name, e.g. BSc Petroleum Engineering"
                  className="mt-2"
                />
              )}
            </div>
            <div>
              <Label>Year of study</Label>
              <Select
                value={yearOfStudy || "__none"}
                onValueChange={(v) => {
                  setYearOfStudy(v === "__none" ? "" : v);
                  setDirty(true);
                }}
              >
                <SelectTrigger className="mt-1.5 w-full">
                  <SelectValue placeholder="Select year" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="__none">—</SelectItem>
                  {YEARS_OF_STUDY.map((y) => (
                    <SelectItem key={y} value={y}>
                      {y}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            <div>
              <Label>Badge</Label>
              <Select
                value={badge}
                onValueChange={(v) => {
                  setBadge(v as BadgeKind);
                  setDirty(true);
                }}
              >
                <SelectTrigger className="mt-1.5 w-full">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {(Object.keys(BADGE_META) as BadgeKind[]).map((b) => (
                    <SelectItem key={b} value={b}>
                      {BADGE_META[b].label}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            {badge === "custom" && (
              <div>
                <Label htmlFor="p-custom">Custom badge name</Label>
                <Input
                  id="p-custom"
                  value={customBadge}
                  onChange={(e) => {
                    setCustomBadge(e.target.value);
                    setDirty(true);
                  }}
                  maxLength={24}
                  placeholder="e.g. Class Genius, Tech Lead…"
                  className="mt-1.5"
                />
              </div>
            )}

            <div className="sm:col-span-2">
              <Button onClick={handleSave} disabled={!dirty || saving}>
                {saving ? <SpinnerIcon className="mr-2 size-4 animate-spin" /> : <FloppyDisk className="mr-2 size-4" />}
                Save changes
              </Button>
            </div>
          </CardContent>
        </Card>

        {/* Side column */}
        <div className="flex flex-col gap-6">
          <Card className="paper-card shadow-none">
            <CardHeader>
              <CardTitle className="flex items-center gap-2 font-serif text-lg">
                <NexusIcon name="theme" size={20} className="text-primary" /> Notebook theme
              </CardTitle>
            </CardHeader>
            <CardContent className="space-y-3 text-sm leading-6 text-muted-foreground">
              <p>Your Nexus travels with you — pick Paper, Midnight, Golden or Digital Club-Neon or KIUT.</p>
              <ThemeSwitcher compact />
            </CardContent>
          </Card>

          <Card className="paper-card shadow-none">
            <CardHeader>
              <CardTitle className="flex items-center gap-2 font-serif text-lg">
                <BellRinging className="size-5 text-primary" /> Notification sound
              </CardTitle>
            </CardHeader>
            <CardContent className="flex flex-col gap-4">
              <div className="flex items-center justify-between gap-3">
                <div>
                  <p className="text-sm font-medium text-foreground">
                    Play a sound on new notifications
                  </p>
                </div>
                <Switch
                  checked={soundEnabled}
                  onCheckedChange={(v) => {
                    setSoundEnabled(v);
                    setDirty(true);
                  }}
                />
              </div>
              {soundEnabled && (
                <div className="flex items-center gap-2">
                  <Select
                    value={soundChoice}
                    onValueChange={(v) => {
                      setSoundChoice(v as SoundChoice);
                      setDirty(true);
                    }}
                  >
                    <SelectTrigger className="flex-1">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="chime">Chime — soft &amp; gentle</SelectItem>
                      <SelectItem value="pop">Pop — short &amp; playful</SelectItem>
                      <SelectItem value="bell">BellSimple — classic school bell</SelectItem>
                    </SelectContent>
                  </Select>
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() => playNotificationSound(soundChoice)}
                    className="shrink-0"
                  >
                    Test
                  </Button>
                </div>
              )}
            </CardContent>
          </Card>

          {isStaff && (
            <Button variant="outline" onClick={() => navigate("/admin")}>
              <SquaresFour className="mr-2 size-4" /> Open admin panel
            </Button>
          )}

          <DevicePushCard />

          <Button variant="ghost" className="text-destructive hover:text-destructive" onClick={handleSignOut}>
            <SignOut className="mr-2 size-4" /> Sign out
          </Button>
        </div>
      </div>

      {/* Earned badges + question bank shelf */}
      <div className="grid gap-6 lg:grid-cols-2">
        <Card className="paper-card shadow-none">
          <CardHeader>
            <CardTitle className="flex items-center gap-2 font-serif text-lg">
              <SealCheck className="size-5 text-primary" /> Badges earned
            </CardTitle>
          </CardHeader>
          <CardContent>
            {!myBadges ? (
              <SpinnerIcon className="size-4 animate-spin text-muted-foreground" />
            ) : myBadges.length === 0 ? (
              <p className="text-sm leading-6 text-muted-foreground">
                No achievement badges yet. Contribute to the Nexus and the Digital
                Club community.
              </p>
            ) : (
              <div className="flex flex-wrap gap-3">
                {myBadges.map(({ badge }) => (
                  <div
                    key={badge._id}
                    className="flex items-center gap-2.5 rounded-xl border border-border bg-background/60 px-3 py-2"
                  >
                    <span
                      className="flex size-9 items-center justify-center rounded-lg text-lg"
                      style={{
                        backgroundColor: `color-mix(in srgb, ${badge.color} 16%, transparent)`,
                      }}
                    >
                      {badge.emoji}
                    </span>
                    <div>
                      <p className="text-sm font-semibold">{badge.name}</p>
                      <p className="max-w-40 text-[10px] leading-4 text-muted-foreground">
                        {badge.description}
                      </p>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </CardContent>
        </Card>

        <Card className="paper-card shadow-none">
          <CardHeader>
            <CardTitle className="flex items-center gap-2 font-serif text-lg">
              <GraduationCap className="size-5 text-primary" /> My question banks
            </CardTitle>
          </CardHeader>
          <CardContent className="flex flex-col gap-3">
            <div className="flex flex-wrap gap-2 text-xs text-muted-foreground">
              <span className="rounded-full bg-muted px-2.5 py-1">
                {myBanks?.length ?? 0} authored
              </span>
              <span className="rounded-full bg-muted px-2.5 py-1">
                {savedBanks?.length ?? 0} saved
              </span>
            </div>
            {myBanks && myBanks.length > 0 && (
              <div className="flex flex-col gap-1.5">
                {myBanks.slice(0, 3).map((b) => (
                  <button
                    key={b._id}
                    onClick={() => navigate(`/bank/${b._id}`)}
                    className="flex items-center justify-between gap-2 rounded-lg border border-border bg-background/60 px-3 py-2 text-left text-sm transition-colors hover:border-ring"
                  >
                    <span className="line-clamp-1 font-medium">{b.title}</span>
                    <span className="shrink-0 text-[10px] text-muted-foreground">
                      {b.questionCount} Qs
                    </span>
                  </button>
                ))}
              </div>
            )}
            <Button variant="outline" onClick={() => navigate("/bank/new")} className="mt-1">
              <Plus className="mr-2 size-4" /> Create a question bank
            </Button>
            {(myBanks?.length ?? 0) > 0 || (savedBanks?.length ?? 0) > 0 ? (
              <Button variant="ghost" onClick={() => navigate("/banks")} className="w-fit">
                <PenNib className="mr-2 size-4" /> Browse all banks
              </Button>
            ) : null}
          </CardContent>
        </Card>
      </div>

      {/* Danger zone */}
      <Card className="border-destructive/40 shadow-none">
        <CardHeader>
          <CardTitle className="flex items-center gap-2 font-serif text-lg text-destructive">
            <UserMinus className="size-5" /> Delete account
          </CardTitle>
        </CardHeader>
        <CardContent className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <p className="max-w-xl text-sm leading-6 text-muted-foreground">
            This permanently removes your account, saved library, notes and payment
            history. Your uploaded files stay in the hub as “Former member” so the
            campus keeps the knowledge.
          </p>
          <AlertDialog>
            <AlertDialogTrigger asChild>
              <Button variant="outline" className="shrink-0 border-destructive/40 text-destructive hover:bg-destructive/10 hover:text-destructive">
                <Trash className="mr-2 size-4" /> Delete my account
              </Button>
            </AlertDialogTrigger>
            <AlertDialogContent>
              <AlertDialogHeader>
                <AlertDialogTitle>Delete your Nexus account?</AlertDialogTitle>
                <AlertDialogDescription>
                  This removes your profile, saved library, study notes and payment
                  records forever. This cannot be undone.
                </AlertDialogDescription>
              </AlertDialogHeader>
              <AlertDialogFooter>
                <AlertDialogCancel>Keep my account</AlertDialogCancel>
                <AlertDialogAction
                  className="bg-destructive text-white hover:bg-destructive/90"
                  onClick={handleDeleteAccount}
                >
                  <Trash className="mr-2 size-4" /> Delete permanently
                </AlertDialogAction>
              </AlertDialogFooter>
            </AlertDialogContent>
          </AlertDialog>        </CardContent>
      </Card>
    </div>
  );
}

/**
 * Device notifications (Web Push): a quiet, one-tap switch. When enabled,
 * Nexus notifications appear as real OS banners on this phone/PC — even when
 * Nexus is closed. Permission is never begged; it lives here only.
 */
function DevicePushCard() {
  const vapidKey = useQuery(api.pushSubscriptions.vapidPublicKeyForBrowser);
  const register = useMutation(api.pushSubscriptions.subscribe);
  const unregister = useMutation(api.pushSubscriptions.unsubscribe);

  const support = pushSupport();
  const [state, setState] = useState<"checking" | "on" | "off">("checking");
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    let alive = true;
    isSubscribed().then((on) => alive && setState(on ? "on" : "off"));
    return () => {
      alive = false;
    };
  }, []);

  const iOSHint =
    /iPad|iPhone|iPod/.test(navigator.userAgent) &&
    !window.matchMedia("(display-mode: standalone)").matches;

  const handleToggle = async (next: boolean) => {
    setBusy(true);
    try {
      if (next) {
        const result = await enablePush(vapidKey ?? "", register);
        if (result === "denied") {
          toast.error("Notifications blocked", {
            description: "Allow notifications for Nexus in your browser settings, then try again.",
          });
          return;
        }
        setState("on");
        toast.success("Device notifications on", {
          description: "You'll hear from Nexus even when it's closed.",
        });
      } else {
        await disablePush(unregister);
        setState("off");
        toast.success("Device notifications off");
      }
    } catch (err) {
      toast.error("Couldn't update notifications", {
        description: err instanceof Error ? err.message : "Try again in a moment.",
      });
    } finally {
      setBusy(false);
    }
  };

  const supported = support === "supported" && !!vapidKey;
  const unsupportedCopy: Record<string, string> = {
    "no-push-manager": "This browser can't show push notifications.",
    "no-service-worker": "This browser can't show push notifications.",
    "insecure-context": "Notifications need a secure (https) connection.",
  };

  return (
    <Card className="paper-card shadow-none">
      <CardHeader>
        <CardTitle className="flex items-center gap-2 font-serif text-lg">
          <BellRinging className="size-5 text-primary" /> Device notifications
        </CardTitle>
      </CardHeader>
      <CardContent className="flex flex-col gap-3">
        {iOSHint && state !== "on" && (
          <p className="text-xs leading-5 text-muted-foreground">
            On iPhone: install Nexus to your Home Screen first (Share → Add to
            Home Screen), then return here to switch notifications on.
          </p>
        )}
        {supported ? (
          <div className="flex items-center justify-between gap-3">
            <div>
              <p className="text-sm font-medium text-foreground">
                {state === "on" ? "On for this device" : "Off for this device"}
              </p>
              <p className="text-xs text-muted-foreground">
                {state === "on"
                  ? "Banners appear even when Nexus is closed."
                  : "Show Nexus alerts outside the app, like other apps do."}
              </p>
            </div>
            <Switch
              checked={state === "on"}
              disabled={busy || state === "checking"}
              onCheckedChange={handleToggle}
            />
          </div>
        ) : (
          <p className="text-xs leading-5 text-muted-foreground">
            {unsupportedCopy[support] ??
              "Push is being set up — check back soon."}
          </p>
        )}
      </CardContent>
    </Card>
  );
}
