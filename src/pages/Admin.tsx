import { getSafeErrorMessage } from "@/lib/errors";
import { CircleNotch as SpinnerIcon } from "@phosphor-icons/react/dist/csr/CircleNotch";
import { BadgeChip } from "@/components/BadgeChip";
import { STAMP_ACTIVITIES } from "@/lib/activities";
import { NexusIcon } from "@/components/icons/NexusIcon";
import { PresentationIssuesPanel } from "@/components/admin/PresentationIssuesPanel";
import { AdminSkeleton } from "@/components/skeletons";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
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
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Switch } from "@/components/ui/switch";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { Textarea } from "@/components/ui/textarea";
import { useTheme } from "@/components/theme/ThemeProvider";
import { api } from "@/convex/_generated/api";
import { useAuth } from "@/hooks/use-auth";
import { useOnline } from "@/hooks/use-online";
import {
  categoryMeta,
  formatBytes,
  formatMonth,
  formatTsh,
  timeAgo,
} from "@/lib/constants";
import { useMutation, useQuery } from "convex/react";
import { Medal } from "@phosphor-icons/react/dist/csr/Medal";
import { SealCheck } from "@phosphor-icons/react/dist/csr/SealCheck";
import { Prohibit } from "@phosphor-icons/react/dist/csr/Prohibit";
import { BookOpen } from "@phosphor-icons/react/dist/csr/BookOpen";
import { Check } from "@phosphor-icons/react/dist/csr/Check";
import { CrownSimple } from "@phosphor-icons/react/dist/csr/CrownSimple";
import { FileArrowUp } from "@phosphor-icons/react/dist/csr/FileArrowUp";
import { FileX } from "@phosphor-icons/react/dist/csr/FileX";
import { Hourglass } from "@phosphor-icons/react/dist/csr/Hourglass";
import { Stack } from "@phosphor-icons/react/dist/csr/Stack";
import { SquaresFour } from "@phosphor-icons/react/dist/csr/SquaresFour";
import { LockKey } from "@phosphor-icons/react/dist/csr/LockKey";
import { EnvelopeSimple } from "@phosphor-icons/react/dist/csr/EnvelopeSimple";
import { Plus } from "@phosphor-icons/react/dist/csr/Plus";
import { ShieldCheck } from "@phosphor-icons/react/dist/csr/ShieldCheck";
import { Tag } from "@phosphor-icons/react/dist/csr/Tag";
import { Trash } from "@phosphor-icons/react/dist/csr/Trash";
import { TrendUp } from "@phosphor-icons/react/dist/csr/TrendUp";
import { UserCheck } from "@phosphor-icons/react/dist/csr/UserCheck";
import { Users } from "@phosphor-icons/react/dist/csr/Users";
import { Wallet } from "@phosphor-icons/react/dist/csr/Wallet";
import { X } from "@phosphor-icons/react/dist/csr/X";
import { useEffect, useMemo, useRef, useState } from "react";
import { toast } from "sonner";
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Legend,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";

type Status = "paid" | "pending" | "unpaid" | "waived";

function useCssVars(names: string[]) {
  const { theme } = useTheme();
  const key = names.join(",");
  return useMemo(() => {
    if (typeof document === "undefined") return names.map(() => "#888888");
    const style = getComputedStyle(document.documentElement);
    return names.map((n) => style.getPropertyValue(n).trim() || "#888888");
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key, theme]);
}

export default function Admin() {
  const { user, isLoading } = useAuth();
  const online = useOnline();
  const isStaff = user?.role === "admin" || user?.role === "superadmin";

  if (isLoading) {
    return <AdminSkeleton />;
  }

  if (!isStaff) {
    return (
      <div className="paper-card flex flex-col items-center gap-3 px-6 py-16 text-center">
        <LockKey className="size-10 text-muted-foreground" />
        <h1 className="font-serif text-2xl font-bold">Admins only</h1>
        <p className="max-w-sm text-sm text-muted-foreground">
          The admin panel is reserved for moderators of the Digital Club.
          Your account is not an admin.
        </p>
      </div>
    );
  }

  // Admin dashboards are live by nature — no snapshots offline.
  if (!online) {
    return (
      <div className="paper-card flex flex-col items-center gap-3 px-6 py-16 text-center">
        <Hourglass className="size-10 text-muted-foreground" />
        <h1 className="font-serif text-2xl font-bold">Admin panel needs a connection</h1>
        <p className="max-w-md text-sm text-muted-foreground">
          Every chart, member and payment here is live campus data, so it can&apos;t
          be shown offline. Connect to the internet and the panel comes right back.
        </p>
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-6">
      <header className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <p className="annotation text-xl text-muted-foreground">Digital Club of KIUT</p>
          <h1 className="flex items-center gap-2 font-serif text-3xl font-bold tracking-tight">
            <SquaresFour className="size-7 text-primary" /> Admin panel
          </h1>
          <p className="mt-1 text-sm text-muted-foreground">
            Oversee every progression in Nexus : accounts, content, finance &amp; growth.
          </p>
        </div>
        <BadgeChip badge={user?.badge} customBadge={user?.customBadge} role={user?.role} className="!text-sm !px-3 !py-1.5" />
      </header>

      <Tabs defaultValue="overview" className="gap-4">
        <TabsList className="h-auto flex-wrap gap-1 rounded-xl p-1.5">
          <TabsTrigger value="overview">Overview</TabsTrigger>
          <TabsTrigger value="approvals">Approvals</TabsTrigger>
          <TabsTrigger value="presentations">Presentation recovery</TabsTrigger>
          <TabsTrigger value="members">Members</TabsTrigger>
          <TabsTrigger value="courses">Courses &amp; Tag</TabsTrigger>
          <TabsTrigger value="badges">Badges</TabsTrigger>
          <TabsTrigger value="finance">Finance</TabsTrigger>
          <TabsTrigger value="settings">Settings</TabsTrigger>
        </TabsList>

        <TabsContent value="overview">
          <OverviewTab />
        </TabsContent>
        <TabsContent value="approvals">
          <ApprovalsTab />
        </TabsContent>
        <TabsContent value="presentations">
          <PresentationIssuesPanel />
        </TabsContent>
        <TabsContent value="members">
          <MembersTab />
        </TabsContent>
        <TabsContent value="courses">
          <CoursesTab />
        </TabsContent>
        <TabsContent value="badges">
          <BadgesTab />
        </TabsContent>
        <TabsContent value="finance">
          <FinanceTab />
        </TabsContent>
        <TabsContent value="settings">
          <SettingsTab />
        </TabsContent>
      </Tabs>
    </div>
  );
}

/* ============================== Overview ============================== */

function OverviewTab() {
  const stats = useQuery(api.activity.adminStats);
  const topActive = useQuery(api.admin.topActiveMembers, { limit: 50 });
  const [chart1, chart2, chart3, chart4, chart5] = useCssVars([
    "--chart-1",
    "--chart-2",
    "--chart-3",
    "--chart-4",
    "--chart-5",
  ]);

  if (!stats) {
    return <CardLoader />;
  }

  const t = stats.totals;
  const cards = [
    { label: "Members", value: t.users, sub: `${t.approvedUsers} approved · ${t.pendingUsers} pending`, icon: Users, color: chart1 },
    { label: "Documents", value: t.documents, sub: `${t.approvedDocs} live · ${t.pendingDocs} pending`, icon: BookOpen, color: chart2 },
    { label: "Total reads", value: t.views, sub: "across all documents", icon: TrendUp, color: chart3 },
    { label: "Books saves", value: t.saves, sub: "offline-ready saves", icon: UserCheck, color: chart4 },
    {
      label: "Revenue (month)",
      value: t.chargesEnabled ? formatTsh(t.revenue) : "",
      sub: t.chargesEnabled ? `of ${formatTsh(t.expected)} expected` : "charges currently off",
      icon: Wallet,
      color: chart5,
    },
  ];

  const series = stats.series;
  const courses = stats.courseContribution.slice(0, 8);

  return (
    <div className="flex flex-col gap-6">
      {/* Stat cards */}
      <div className="grid grid-cols-2 gap-3 md:grid-cols-3 lg:grid-cols-5">
        {cards.map((c) => (
          <Card key={c.label} className="paper-card shadow-none">
            <CardContent className="p-4">
              <div className="flex items-center gap-2">
                <span
                  className="flex size-7 items-center justify-center rounded-lg"
                  style={{ backgroundColor: `color-mix(in srgb, ${c.color} 16%, transparent)`, color: c.color }}
                >
                  <c.icon className="size-4" />
                </span>
              </div>
              <p className="mt-2.5 font-serif text-2xl font-bold leading-none">{c.value}</p>
              <p className="mt-1.5 text-xs text-muted-foreground">{c.sub}</p>
            </CardContent>
          </Card>
        ))}
      </div>

      {/* Progression chart */}
      <Card className="paper-card shadow-none">
        <CardHeader className="flex-row items-center justify-between space-y-0">
          <CardTitle className="flex items-center gap-2 font-serif text-lg">
            <TrendUp className="size-5 text-primary" /> 14-day progression
          </CardTitle>
          <span className="text-xs text-muted-foreground">{t.billingMonth}</span>
        </CardHeader>
        <CardContent>
          <div className="h-64">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={series} margin={{ top: 4, right: 8, left: -18, bottom: 0 }}>
                <defs>
                  {[
                    ["signups", chart1],
                    ["logins", chart2],
                    ["uploads", chart3],
                    ["views", chart4],
                  ].map(([key, color]) => (
                    <linearGradient key={key as string} id={`grad-${key}`} x1="0" y1="0" x2="0" y2="1">
                      <stop offset="0%" stopColor={color as string} stopOpacity={0.35} />
                      <stop offset="100%" stopColor={color as string} stopOpacity={0.02} />
                    </linearGradient>
                  ))}
                </defs>
                <CartesianGrid strokeDasharray="3 3" stroke="var(--border)" vertical={false} />
                <XAxis dataKey="day" tick={{ fontSize: 11 }} stroke="var(--border)" tickLine={false} axisLine={false} />
                <YAxis tick={{ fontSize: 11 }} stroke="var(--border)" tickLine={false} axisLine={false} allowDecimals={false} />
                <Tooltip contentStyle={{ background: "var(--popover)", border: "1px solid var(--border)", borderRadius: 12, fontSize: 12 }} />
                <Legend wrapperStyle={{ fontSize: 12 }} />
                <Area type="monotone" dataKey="signups" name="Sign-ups" stroke={chart1} fill={`url(#grad-signups)`} strokeWidth={2} />
                <Area type="monotone" dataKey="logins" name="Logins" stroke={chart2} fill={`url(#grad-logins)`} strokeWidth={2} />
                <Area type="monotone" dataKey="uploads" name="Uploads" stroke={chart3} fill={`url(#grad-uploads)`} strokeWidth={2} />
                <Area type="monotone" dataKey="views" name="Views" stroke={chart4} fill={`url(#grad-views)`} strokeWidth={2} />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </CardContent>
      </Card>

      <div className="grid gap-6 lg:grid-cols-2">
        {/* Course contribution */}
        <Card className="paper-card shadow-none">
          <CardHeader>
            <CardTitle className="font-serif text-lg">Course contribution</CardTitle>
            <p className="text-xs text-muted-foreground">Live documents per programme</p>
          </CardHeader>
          <CardContent>
            {courses.length === 0 ? (
              <p className="py-8 text-center text-sm text-muted-foreground">
                No approved documents yet : uploads will show up here.
              </p>
            ) : (
              <div className="h-56">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={courses} margin={{ top: 4, right: 8, left: -18, bottom: 0 }}>
                    <CartesianGrid strokeDasharray="3 3" stroke="var(--border)" vertical={false} />
                    <XAxis dataKey="course" tick={{ fontSize: 10 }} stroke="var(--border)" tickLine={false} axisLine={false} interval={0} angle={-14} textAnchor="end" height={46} />
                    <YAxis tick={{ fontSize: 11 }} stroke="var(--border)" tickLine={false} axisLine={false} allowDecimals={false} />
                    <Tooltip contentStyle={{ background: "var(--popover)", border: "1px solid var(--border)", borderRadius: 12, fontSize: 12 }} />
                    <Bar dataKey="docs" name="Documents" radius={[6, 6, 0, 0]}>
                      {courses.map((_, i) => (
                        <Cell key={i} fill={[chart1, chart2, chart3, chart4, chart5][i % 5]} />
                      ))}
                    </Bar>
                  </BarChart>
                </ResponsiveContainer>
              </div>
            )}
          </CardContent>
        </Card>

        {/* Top active members */}
        <Card className="paper-card shadow-none">
          <CardHeader>
            <CardTitle className="font-serif text-lg">Top active members</CardTitle>
            <p className="text-xs text-muted-foreground">Top 50 most recently active, updated in real time</p>
          </CardHeader>
          <CardContent className="max-h-80 overflow-y-auto pr-1">
            <div className="flex flex-col gap-1">
            {!topActive ? (
              <div className="space-y-2">
                {Array.from({ length: 5 }).map((_, i) => (
                  <div key={i} className="h-9 animate-pulse rounded-lg bg-muted" />
                ))}
              </div>
            ) : topActive.length === 0 ? (
              <p className="py-6 text-center text-sm text-muted-foreground">No activity yet.</p>
            ) : (
              topActive.map((m, i) => (
                <div key={m._id} className="flex items-center gap-3 rounded-lg px-2 py-1.5 transition-colors hover:bg-muted/60">
                  <span className="w-5 text-right font-serif text-sm font-bold text-muted-foreground">{i + 1}</span>
                  <span className="flex size-8 shrink-0 items-center justify-center rounded-full bg-primary/10 text-xs font-bold text-primary">
                    {(m.name ?? "?").slice(0, 2).toUpperCase()}
                  </span>
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-medium">{m.name}</p>
                    <p className="truncate text-[11px] text-muted-foreground">{m.course ?? ""}</p>
                  </div>
                  <BadgeChip badge={m.badge} customBadge={m.customBadge} role={m.role} />
                  <span className="w-14 text-right text-[11px] text-muted-foreground">
                    {timeAgo(m.lastActiveAt)}
                  </span>
                </div>
              ))
            )}
            </div>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}

/* ============================= Approvals ============================= */

function ApprovalsTab() {
  return (
    <Tabs defaultValue="users" className="gap-4">
      <TabsList className="h-auto rounded-xl p-1.5">
        <TabsTrigger value="users">Accounts</TabsTrigger>
        <TabsTrigger value="docs">Documents</TabsTrigger>
      </TabsList>
      <TabsContent value="users">
        <UserApprovals />
      </TabsContent>
      <TabsContent value="docs">
        <DocModeration />
      </TabsContent>
    </Tabs>
  );
}

function UserApprovals() {
  const users = useQuery(api.admin.listUsers);
  const setUserApproval = useMutation(api.admin.setUserApproval);
  const pending = users?.filter((u) => !u.isApproved) ?? null;

  return (
    <div className="flex flex-col gap-4">
      <SectionHeading
        icon={<Hourglass className="size-5" />}
        title="Pending accounts"
        sub="Review who can join the study hub. With auto-approve on, this list stays empty."
      />
      {!pending ? (
        <CardLoader />
      ) : pending.length === 0 ? (
        <EmptyNote text="No pending accounts : everyone is in. 🎉" />
      ) : (
        <div className="grid gap-3 md:grid-cols-2">
          {pending.map((u) => (
            <div key={u._id} className="paper-card flex flex-col gap-3 p-4">
              <div className="flex items-center gap-3">
                <span className="flex size-10 shrink-0 items-center justify-center rounded-full bg-primary/10 font-semibold text-primary">
                  {(u.name ?? "?").slice(0, 2).toUpperCase()}
                </span>
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-semibold">{u.name}</p>
                  <p className="truncate text-xs text-muted-foreground">{u.email}</p>
                </div>
                <BadgeChip badge={u.badge} customBadge={u.customBadge} role={u.role} />
              </div>
              <p className="text-xs text-muted-foreground">
                {u.course ?? "No course set"} · joined {timeAgo(u._creationTime)}
              </p>
              <div className="flex gap-2">
                <Button
                  size="sm"
                  className="flex-1"
                  onClick={async () => {
                    await setUserApproval({ userId: u._id, approved: true });
                    toast.success(`${u.name} approved`);
                  }}
                >
                  <Check className="mr-1.5 size-4" /> Approve
                </Button>
                <Button
                  size="sm"
                  variant="outline"
                  className="flex-1 text-destructive hover:text-destructive"
                  onClick={async () => {
                    await setUserApproval({ userId: u._id, approved: false });
                    toast.info(`${u.name} kept pending`);
                  }}
                >
                  <X className="mr-1.5 size-4" /> Reject
                </Button>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

function DocModeration() {
  const [status, setStatus] = useState<"pending" | "approved" | "rejected">("pending");
  const docs = useQuery(api.admin.listAllDocuments, { status });
  const reviewDocument = useMutation(api.documents.reviewDocument);
  const deleteDocument = useMutation(api.documents.deleteDocument);
  const [rejecting, setRejecting] = useState<{ id: string; title: string } | null>(null);
  const [reason, setReason] = useState("");

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <SectionHeading
          icon={<FileArrowUp className="size-5" />}
          title="Content review"
          sub="Approve or reject uploads. Rejected files come with a reason so the member can fix and re-upload."
        />
        <Select value={status} onValueChange={(v) => setStatus(v as typeof status)}>
          <SelectTrigger className="w-40">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="pending">Pending</SelectItem>
            <SelectItem value="approved">Approved</SelectItem>
            <SelectItem value="rejected">Rejected</SelectItem>
          </SelectContent>
        </Select>
      </div>

      {!docs ? (
        <CardLoader />
      ) : docs.length === 0 ? (
        <EmptyNote text={`No ${status} documents right now.`} />
      ) : (
        <div className="flex flex-col gap-3">
          {docs.map((d) => {
            const meta = categoryMeta(d.category);
            return (
              <div key={d._id} className="paper-card flex flex-col gap-3 p-4 sm:flex-row sm:items-center">
                <span
                  className="nexus-ico-host inline-block shrink-0"
                  style={{ color: meta.color }}
                >
                  <NexusIcon name={meta.nexusIcon} size={26} />
                </span>
                <div className="min-w-0 flex-1">
                  <p className="line-clamp-1 font-serif font-semibold">{d.title}</p>
                  <p className="mt-0.5 line-clamp-1 text-xs text-muted-foreground">
                    {d.course} · {meta.label} · {formatBytes(d.fileSize)} · {timeAgo(d.createdAt)}
                  </p>
                  <p className="mt-0.5 text-xs text-muted-foreground">
                    by {d.uploader?.name ?? "Former member"} · {d.uploader?.email ?? ""}
                  </p>
                  {d.fileMissing && (
                    <p className="mt-1 flex items-center gap-1 text-xs font-medium text-destructive">
                      <FileX className="size-3" /> File data is missing : remove it and ask the uploader to upload again.
                    </p>
                  )}
                  {d.status === "rejected" && d.rejectReason && (
                    <p className="mt-1 text-xs font-medium text-destructive">Reason: {d.rejectReason}</p>
                  )}
                </div>
                <div className="flex shrink-0 flex-wrap gap-2">
                  {d.status === "pending" && !d.fileMissing && (
                    <>
                      <Button
                        size="sm"
                        onClick={async () => {
                          await reviewDocument({ id: d._id, status: "approved" });
                          toast.success("Document approved and is now live");
                        }}
                      >
                        <Check className="mr-1.5 size-4" /> Approve
                      </Button>
                      <Dialog
                        open={rejecting?.id === d._id}
                        onOpenChange={(open) => {
                          if (!open) {
                            setRejecting(null);
                            setReason("");
                          }
                        }}
                      >
                        <DialogTrigger asChild>
                          <Button size="sm" variant="outline" className="text-destructive hover:text-destructive">
                            <Prohibit className="mr-1.5 size-4" /> Reject
                          </Button>
                        </DialogTrigger>
                        <DialogContent>
                          <DialogHeader>
                            <DialogTitle>Reject “{d.title}”?</DialogTitle>
                            <DialogDescription>
                              Add a short reason : the uploader will see it and can fix the file.
                            </DialogDescription>
                          </DialogHeader>
                          <Textarea
                            value={reason}
                            onChange={(e) => setReason(e.target.value)}
                            placeholder="e.g. Wrong course tag, blurry scan, duplicate of CS101 2023…"
                            className="min-h-24"
                          />
                          <DialogFooter>
                            <Button
                              variant="destructive"
                              onClick={async () => {
                                await reviewDocument({ id: d._id, status: "rejected", reason: reason.trim() || undefined });
                                setRejecting(null);
                                setReason("");
                                toast.success("Document rejected");
                              }}
                            >
                              Reject upload
                            </Button>
                          </DialogFooter>
                        </DialogContent>
                      </Dialog>
                    </>
                  )}
                  {d.status !== "pending" || d.fileMissing ? (
                    <Button
                      size="sm"
                      variant="ghost"
                      className="text-muted-foreground hover:text-destructive"
                      onClick={async () => {
                        try {
                          await deleteDocument({ id: d._id });
                          toast.success(
                            d.fileMissing ? "Missing file removed from Nexus" : "Document deleted",
                          );
                        } catch (err) {
                          toast.error(getSafeErrorMessage(err, "Nexus couldn't delete this document. Please try again."));
                        }
                      }}
                    >
                      <Trash className="size-4" /> {d.fileMissing ? "Remove" : "Delete"}
                    </Button>
                  ) : null}
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}

/* ============================== Members ============================== */

function MembersTab() {
  const users = useQuery(api.admin.listUsers);
  const setUserApproval = useMutation(api.admin.setUserApproval);
  const setUserRole = useMutation(api.admin.setUserRole);
  const deleteUser = useMutation(api.admin.deleteUser);
  const { user: me } = useAuth();

  const [deleting, setDeleting] = useState<{ id: string; name: string; isSuper: boolean } | null>(null);
  const [busy, setBusy] = useState<string | null>(null);

  const run = async (id: string, fn: () => Promise<unknown>) => {
    setBusy(id);
    try {
      await fn();
    } catch (err) {
      toast.error(getSafeErrorMessage(err, "That admin action couldn't be completed. Please try again."));
    } finally {
      setBusy(null);
    }
  };

  return (
    <div className="flex flex-col gap-4">
      <SectionHeading
        icon={<Users className="size-5" />}
        title="All members"
        sub="Approve, promote to admin, or remove members. The superadmin can only be managed by themselves."
      />
      {!users ? (
        <CardLoader />
      ) : users.length === 0 ? (
        <EmptyNote text="No members yet." />
      ) : (
        <div className="paper-card overflow-x-auto">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Member</TableHead>
                <TableHead>Badge</TableHead>
                <TableHead>Course</TableHead>
                <TableHead>Status</TableHead>
                <TableHead>Uploads</TableHead>
                <TableHead>Last active</TableHead>
                <TableHead className="text-right">Actions</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {users.map((u) => {
                const isSuper = u.role === "superadmin";
                const isMe = u._id === me?._id;
                const canManageSuper = !isSuper || isMe;
                return (
                  <TableRow key={u._id}>
                    <TableCell>
                      <div className="flex items-center gap-2.5">
                        <span className="flex size-8 shrink-0 items-center justify-center rounded-full bg-primary/10 text-[11px] font-bold text-primary">
                          {(u.name ?? "?").slice(0, 2).toUpperCase()}
                        </span>
                        <div className="min-w-0">
                          <p className="flex items-center gap-1 truncate text-sm font-medium">
                            {u.name}
                            {isSuper && <CrownSimple className="size-3.5 shrink-0 text-amber-500" />}
                            {isMe && <span className="text-[10px] text-muted-foreground">(you)</span>}
                          </p>
                          <p className="flex items-center gap-1 truncate text-xs text-muted-foreground">
                            <EnvelopeSimple className="size-3" /> {u.email ?? "no email"}
                          </p>
                        </div>
                      </div>
                    </TableCell>
                    <TableCell>
                      <BadgeChip badge={u.badge} customBadge={u.customBadge} role={u.role} />
                    </TableCell>
                    <TableCell className="max-w-40 truncate text-xs text-muted-foreground">{u.course ?? ""}</TableCell>
                    <TableCell>
                      {u.isApproved ? (
                        <span className="inline-flex items-center gap-1 rounded-full bg-emerald-100 px-2 py-0.5 text-[11px] font-semibold text-emerald-800 dark:bg-emerald-500/15 dark:text-emerald-300">
                          <SealCheck className="size-3" /> Approved
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1 rounded-full bg-amber-100 px-2 py-0.5 text-[11px] font-semibold text-amber-800 dark:bg-amber-500/15 dark:text-amber-300">
                          <Hourglass className="size-3" /> Pending
                        </span>
                      )}
                    </TableCell>
                    <TableCell className="text-xs">{u.uploads}</TableCell>
                    <TableCell className="whitespace-nowrap text-xs text-muted-foreground">
                      {u.lastActiveAt ? timeAgo(u.lastActiveAt) : "never"}
                    </TableCell>
                    <TableCell>
                      <div className="flex items-center justify-end gap-1.5">
                        {busy === u._id ? (
                          <SpinnerIcon className="size-4 animate-spin text-muted-foreground" />
                        ) : (
                          <>
                            {!isSuper && (
                              <Button
                                size="sm"
                                variant="ghost"
                                onClick={() =>
                                  run(u._id, () =>
                                    setUserApproval({ userId: u._id, approved: !u.isApproved }),
                                  )
                                }
                              >
                                {u.isApproved ? (
                                  <><Prohibit className="mr-1 size-3.5" /> Unapprove</>
                                ) : (
                                  <><Check className="mr-1 size-3.5" /> Approve</>
                                )}
                              </Button>
                            )}
                            {canManageSuper && (
                              u.role === "admin" || u.role === "superadmin" ? (
                                <Button
                                  size="sm"
                                  variant="ghost"
                                  onClick={() =>
                                    run(u._id, () => setUserRole({ userId: u._id, role: "user" }))
                                  }
                                >
                                  <ShieldCheck className="mr-1 size-3.5" /> Remove admin
                                </Button>
                              ) : (
                                <Button
                                  size="sm"
                                  variant="ghost"
                                  onClick={() =>
                                    run(u._id, () => setUserRole({ userId: u._id, role: "admin" }))
                                  }
                                >
                                  <ShieldCheck className="mr-1 size-3.5" /> Make admin
                                </Button>
                              )
                            )}
                            {canManageSuper && (
                              <AlertDialog
                                open={deleting?.id === u._id}
                                onOpenChange={(open) => !open && setDeleting(null)}
                              >
                                <AlertDialogTrigger asChild>
                                  <Button
                                    size="sm"
                                    variant="ghost"
                                    className="text-muted-foreground hover:text-destructive"
                                    onClick={() => setDeleting({ id: u._id, name: u.name ?? "member", isSuper })}
                                  >
                                    <Trash className="size-3.5" />
                                  </Button>
                                </AlertDialogTrigger>
                                <AlertDialogContent>
                                  <AlertDialogHeader>
                                    <AlertDialogTitle>
                                      {deleting?.isSuper ? "Remove yourself as superadmin?" : `Delete ${deleting?.name}?`}
                                    </AlertDialogTitle>
                                    <AlertDialogDescription>
                                      {deleting?.isSuper
                                        ? "You are the superadmin : deleting your account removes you from Nexus. Their uploads stay visible as “Former member”."
                                        : "This removes their account and clears their saved library. Their uploads stay in the hub as “Former member”. This cannot be undone."}
                                    </AlertDialogDescription>
                                  </AlertDialogHeader>
                                  <AlertDialogFooter>
                                    <AlertDialogCancel>Cancel</AlertDialogCancel>
                                    <AlertDialogAction
                                      className="bg-destructive text-white hover:bg-destructive/90"
                                      onClick={async () => {
                                        if (!deleting) return;
                                        try {
                                          await deleteUser({ userId: deleting.id as never });
                                          toast.success("Member removed");
                                          if (deleting.isSuper) window.location.href = "/";
                                        } catch (err) {
                                          toast.error(getSafeErrorMessage(err, "Nexus couldn't complete the deletion. Please try again."));
                                        } finally {
                                          setDeleting(null);
                                        }
                                      }}
                                    >
                                      Delete
                                    </AlertDialogAction>
                                  </AlertDialogFooter>
                                </AlertDialogContent>
                              </AlertDialog>
                            )}
                          </>
                        )}
                      </div>
                    </TableCell>
                  </TableRow>
                );
              })}
            </TableBody>
          </Table>
        </div>
      )}
    </div>
  );
}

/* ========================== Courses & Tag ========================== */

function CoursesTab() {
  const courses = useQuery(api.courses.adminListCourses);
  const tags = useQuery(api.tags.adminListTags);
  const createCourse = useMutation(api.courses.createCourse);
  const updateCourse = useMutation(api.courses.updateCourse);
  const setTagCanonical = useMutation(api.tags.setTagCanonical);
  const deleteTag = useMutation(api.tags.deleteTag);

  const [name, setName] = useState("");
  const [code, setCode] = useState("");
  const [department, setDepartment] = useState("");
  const [busy, setBusy] = useState(false);

  const handleCreate = async () => {
    setBusy(true);
    try {
      await createCourse({ name, code: code || undefined, department: department || undefined });
      toast.success(`Course “${name.trim()}” added`);
      setName("");
      setCode("");
      setDepartment("");
    } catch (err) {
      toast.error(getSafeErrorMessage(err, "Nexus couldn't add this course. Please try again."));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="flex flex-col gap-6">
      <SectionHeading
        icon={<Stack className="size-5" />}
        title="Courses & flexible tags"
        sub="Courses are the official spine of Academics : add the programmes the campus actually runs. Tag (course / module / year) stay flexible: members type them freely, and you can promote the good ones to canonical so they surface first."
      />

      <Card className="paper-card shadow-none">
        <CardHeader>
          <CardTitle className="font-serif text-lg">Add a course</CardTitle>
        </CardHeader>
        <CardContent className="grid gap-4 sm:grid-cols-3">
          <div>
            <Label htmlFor="c-name">Course name</Label>
            <Input
              id="c-name"
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="e.g. BSc Data Science & Analytics"
              className="mt-1.5"
            />
          </div>
          <div>
            <Label htmlFor="c-code">Short code (optional)</Label>
            <Input
              id="c-code"
              value={code}
              onChange={(e) => setCode(e.target.value)}
              placeholder="e.g. BDS"
              className="mt-1.5"
            />
          </div>
          <div>
            <Label htmlFor="c-dept">Department (optional)</Label>
            <Input
              id="c-dept"
              value={department}
              onChange={(e) => setDepartment(e.target.value)}
              placeholder="e.g. School of Computing"
              className="mt-1.5"
            />
          </div>
          <div className="sm:col-span-3">
            <Button onClick={handleCreate} disabled={busy || name.trim().length < 3}>
              {busy && <SpinnerIcon className="mr-2 size-4 animate-spin" />}
              <Plus className="mr-2 size-4" /> Add course
            </Button>
          </div>
        </CardContent>
      </Card>

      <Card className="paper-card shadow-none">
        <CardHeader className="flex-row items-center justify-between space-y-0">
          <CardTitle className="font-serif text-lg">Course catalogue</CardTitle>
          <span className="text-xs text-muted-foreground">
            {courses?.filter((c) => c.active).length ?? 0} active
          </span>
        </CardHeader>
        <CardContent>
          {!courses ? (
            <CardLoader />
          ) : courses.length === 0 ? (
            <EmptyNote text="No courses yet : add the programmes KIUT actually runs." />
          ) : (
            <div className="flex flex-col gap-2">
              {courses.map((c) => (
                <div
                  key={c._id}
                  className={`flex flex-wrap items-center gap-3 rounded-xl border px-4 py-2.5 ${
                    c.active ? "border-border bg-background/60" : "border-border/50 bg-muted/40 opacity-70"
                  }`}
                >
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-medium">
                      {c.name}
                      {c.code && (
                        <span className="ml-2 rounded bg-muted px-1.5 py-0.5 text-[10px] font-semibold text-muted-foreground">
                          {c.code}
                        </span>
                      )}
                    </p>
                    {c.department && (
                      <p className="truncate text-xs text-muted-foreground">{c.department}</p>
                    )}
                  </div>
                  <button
                    type="button"
                    onClick={() =>
                      void updateCourse({ id: c._id, active: !c.active }).then(() =>
                        toast.success(c.active ? "Course deactivated" : "Course reactivated"),
                      )
                    }
                    className={`rounded-full px-3 py-1 text-[11px] font-semibold transition-colors ${
                      c.active
                        ? "bg-emerald-100 text-emerald-800 hover:bg-emerald-200 dark:bg-emerald-500/15 dark:text-emerald-300"
                        : "bg-muted text-muted-foreground hover:bg-muted/70"
                    }`}
                  >
                    {c.active ? "Active" : "Inactive"}
                  </button>
                </div>
              ))}
            </div>
          )}
        </CardContent>
      </Card>

      <Card className="paper-card shadow-none">
        <CardHeader>
          <CardTitle className="font-serif text-lg">Flexible tags</CardTitle>
          <p className="text-xs text-muted-foreground">
            Members type these freely. Canonical tags surface first in
            suggestions; delete only true noise : the data keeps working.
          </p>
        </CardHeader>
        <CardContent>
          {!tags ? (
            <CardLoader />
          ) : tags.length === 0 ? (
            <EmptyNote text="No tags yet : they appear as members upload files and build question banks." />
          ) : (
            <div className="flex max-h-96 flex-col gap-1.5 overflow-y-auto pr-1">
              {tags.map((t) => (
                <div
                  key={t._id}
                  className="flex items-center gap-3 rounded-lg border border-border/60 px-3 py-2"
                >
                  <Tag className="size-3.5 shrink-0 text-muted-foreground" />
                  <span className="min-w-0 flex-1 truncate text-sm">{t.label}</span>
                  <span className="shrink-0 rounded bg-muted px-1.5 py-0.5 text-[10px] font-medium text-muted-foreground">
                    {t.kind}
                  </span>
                  <span className="shrink-0 text-[10px] text-muted-foreground">
                    {t.usage} uses
                  </span>
                  <button
                    type="button"
                    onClick={() => void setTagCanonical({ id: t._id, canonical: !t.canonical })}
                    className={`shrink-0 rounded-full px-2 py-0.5 text-[10px] font-semibold transition-colors ${
                      t.canonical
                        ? "bg-primary/15 text-primary"
                        : "bg-muted text-muted-foreground hover:bg-muted/70"
                    }`}
                  >
                    {t.canonical ? "Canonical" : "Promote"}
                  </button>
                  <button
                    type="button"
                    onClick={() => void deleteTag({ id: t._id })}
                    className="shrink-0 rounded p-1 text-muted-foreground transition-colors hover:bg-destructive/10 hover:text-destructive"
                    aria-label={`Delete tag ${t.label}`}
                  >
                    <Trash className="size-3.5" />
                  </button>
                </div>
              ))}
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}

/* ============================== Badges ============================== */

function BadgesTab() {
  const badges = useQuery(api.badges.adminListBadges);
  const awards = useQuery(api.badges.adminListAwards);
  const users = useQuery(api.admin.listUsers);
  const createBadge = useMutation(api.badges.createBadge);
  const setBadgeActive = useMutation(api.badges.setBadgeActive);
  const awardBadge = useMutation(api.badges.awardBadge);
  const revokeBadge = useMutation(api.badges.revokeBadge);

  const [name, setName] = useState("");
  const [emoji, setEmoji] = useState("🏅");
  const [description, setDescription] = useState("");
  const [criteria, setCriteria] = useState("");
  const [color, setColor] = useState("#b45309");
  const [stampGoal, setStampGoal] = useState<number | undefined>(undefined);
  const [stampActivity, setStampActivity] = useState<string | undefined>(undefined);
  const [awardUser, setAwardUser] = useState("");
  const [awardBadgeId, setAwardBadgeId] = useState("");
  const [busy, setBusy] = useState(false);

  const handleCreate = async () => {
    setBusy(true);
    try {
      await createBadge({
        name,
        emoji,
        description,
        criteria,
        color,
        // Only send the pair when the admin actually wants an earned badge.
        stampGoal: stampGoal && stampGoal > 0 ? stampGoal : undefined,
        stampActivity: stampGoal && stampGoal > 0 ? stampActivity : undefined,
      });
      toast.success(`Badge “${name.trim()}” created`);
      setName("");
      setDescription("");
      setCriteria("");
      setStampGoal(undefined);
      setStampActivity(undefined);
    } catch (err) {
      toast.error(getSafeErrorMessage(err, "Nexus couldn't create this badge. Please try again."));
    } finally {
      setBusy(false);
    }
  };

  const handleAward = async () => {
    if (!awardUser || !awardBadgeId) {
      toast.error("Pick both a member and a badge");
      return;
    }
    try {
      await awardBadge({ userId: awardUser as never, badgeId: awardBadgeId as never });
      toast.success("Badge awarded");
    } catch (err) {
      toast.error(getSafeErrorMessage(err, "Nexus couldn't award this badge. Please try again."));
    }
  };

  const activeBadges = (badges ?? []).filter((b) => b.active);

  return (
    <div className="flex flex-col gap-6">
      <SectionHeading
        icon={<Medal className="size-5" />}
        title="Achievement badges"
        sub="Design campus achievements, award them to members, and revoke them if needed. Earned badges appear on the member's profile."
      />

      <div className="grid gap-6 lg:grid-cols-2">
        <Card className="paper-card shadow-none">
          <CardHeader>
            <CardTitle className="font-serif text-lg">Create a badge</CardTitle>
          </CardHeader>
          <CardContent className="flex flex-col gap-4">
            <div className="flex gap-4">
              <div>
                <Label>Emoji</Label>
                <Input
                  value={emoji}
                  onChange={(e) => setEmoji(e.target.value)}
                  className="mt-1.5 w-20 text-center text-xl"
                  maxLength={4}
                />
              </div>
              <div className="flex-1">
                <Label htmlFor="b-name">Badge name</Label>
                <Input
                  id="b-name"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="e.g. Semester Champion"
                  className="mt-1.5"
                />
              </div>
              <div>
                <Label>Colour</Label>
                <input
                  type="color"
                  value={color}
                  onChange={(e) => setColor(e.target.value)}
                  className="mt-1.5 h-10 w-16 cursor-pointer rounded-lg border border-border bg-background p-1"
                />
              </div>
            </div>
            <div>
              <Label htmlFor="b-desc">Description</Label>
              <Input
                id="b-desc"
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder="Shown on the member's profile"
                className="mt-1.5"
              />
            </div>
            <div>
              <Label htmlFor="b-crit">Criteria</Label>
              <Textarea
                id="b-crit"
                value={criteria}
                onChange={(e) => setCriteria(e.target.value)}
                placeholder="What a member did to earn it : e.g. uploaded 10 materials"
                className="mt-1.5 min-h-16"
              />
            </div>
            <div>
              <Label htmlFor="b-goal">How it's earned</Label>
              <div className="mt-1.5 flex flex-wrap items-center gap-2">
                <Select
                  value={stampActivity ?? "__none"}
                  onValueChange={(v) =>
                    setStampActivity(v === "__none" ? undefined : v)
                  }
                >
                  <SelectTrigger className="h-9 w-44">
                    <SelectValue placeholder="Activity" />
                  </SelectTrigger>
                  <SelectContent>
                    {STAMP_ACTIVITIES.map((a) => (
                      <SelectItem key={a.id} value={a.id}>
                        {a.label}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
                <span className="text-xs text-muted-foreground">
                  × how many times
                </span>
                <input
                  id="b-goal"
                  type="number"
                  min={1}
                  max={9999}
                  value={String(stampGoal ?? "")}
                  onChange={(e) => {
                    const n = Number(e.target.value);
                    setStampGoal(Number.isFinite(n) && n > 0 ? n : undefined);
                  }}
                  className="h-9 w-20 rounded-md border border-input bg-transparent px-2 text-sm shadow-xs"
                  placeholder="e.g. 20"
                />
              </div>
              <p className="mt-1 text-[11px] text-muted-foreground">
                {stampActivity && stampGoal
                  ? `Earned automatically: the member needs ${stampGoal} ${STAMP_ACTIVITIES.find((a) => a.id === stampActivity)?.label.toLowerCase() ?? "stamps"}. Their card then shows progress as N / ${stampGoal}.`
                  : "Leave empty to hand-award the badge from the medal panel instead."}
              </p>
            </div>

            <Button
              onClick={handleCreate}
              disabled={busy || name.trim().length < 2}
              className="w-fit"
            >
              {busy && <SpinnerIcon className="mr-2 size-4 animate-spin" />}
              <Plus className="mr-2 size-4" /> Create badge
            </Button>
            {badges && badges.length > 0 && (
              <div className="flex flex-wrap gap-2 border-t border-border/60 pt-4">
                {badges.map((b) => (
                  <button
                    key={b._id}
                    type="button"
                    onClick={() => void setBadgeActive({ id: b._id, active: !b.active })}
                    className={`flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-medium transition-colors ${
                      b.active
                        ? "bg-background text-foreground ring-1 ring-border"
                        : "bg-muted text-muted-foreground line-through"
                    }`}
                    title={b.active ? "Click to hide" : "Click to show again"}
                  >
                    <span>{b.emoji}</span> {b.name}
                  </button>
                ))}
              </div>
            )}
          </CardContent>
        </Card>

        <Card className="paper-card shadow-none">
          <CardHeader>
            <CardTitle className="flex items-center gap-2 font-serif text-lg">
              <Medal className="size-5 text-primary" /> Medal a badge
            </CardTitle>
          </CardHeader>
          <CardContent className="flex flex-col gap-4">
            <div>
              <Label>Member</Label>
              <Select value={awardUser} onValueChange={setAwardUser}>
                <SelectTrigger className="mt-1.5 w-full">
                  <SelectValue placeholder="Choose a member…" />
                </SelectTrigger>
                <SelectContent>
                  {(users ?? []).map((u) => (
                    <SelectItem key={u._id} value={u._id}>
                      {u.name} : {u.email}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div>
              <Label>Badge</Label>
              <Select value={awardBadgeId} onValueChange={setAwardBadgeId}>
                <SelectTrigger className="mt-1.5 w-full">
                  <SelectValue placeholder="Choose a badge…" />
                </SelectTrigger>
                <SelectContent>
                  {activeBadges.map((b) => (
                    <SelectItem key={b._id} value={b._id}>
                      {b.emoji} {b.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <Button onClick={handleAward} disabled={!awardUser || !awardBadgeId} className="w-fit">
              <Medal className="mr-2 size-4" /> Medal badge
            </Button>

            <div className="border-t border-border/60 pt-4">
              <p className="mb-2 text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                Recent awards
              </p>
              {!awards ? (
                <SpinnerIcon className="size-4 animate-spin text-muted-foreground" />
              ) : awards.length === 0 ? (
                <p className="text-xs text-muted-foreground">No badges handed out yet.</p>
              ) : (
                <div className="flex max-h-48 flex-col gap-1.5 overflow-y-auto pr-1">
                  {awards.slice(0, 15).map((a) => (
                    <div
                      key={a._id}
                      className="flex items-center gap-2 rounded-lg border border-border/60 px-2.5 py-1.5 text-xs"
                    >
                      <span className="min-w-0 flex-1 truncate">
                        {a.badge?.emoji} {a.badge?.name}{" "}
                        <span className="text-muted-foreground">→ {a.user?.name}</span>
                      </span>
                      <button
                        type="button"
                        onClick={() => void revokeBadge({ userBadgeId: a._id })}
                        className="rounded p-1 text-muted-foreground transition-colors hover:bg-destructive/10 hover:text-destructive"
                        aria-label="Revoke badge"
                      >
                        <X className="size-3.5" />
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}

/* ============================== Finance ============================== */

function FinanceTab() {
  const finance = useQuery(api.payments.financeSummary, {});
  const publicSettings = useQuery(api.settings.getPublicSettings);
  const adminSetPayment = useMutation(api.payments.adminSetPayment);
  const storage = useQuery(api.storage.getStorageHealth, {});
  const [month, setMonth] = useState(() => new Date().toISOString().slice(0, 7));
  const summary = useQuery(api.payments.financeSummary, { month: month || undefined });
  const [busy, setBusy] = useState<string | null>(null);

  const monthOptions = useMemo(() => {
    const set = new Set<string>();
    set.add(new Date().toISOString().slice(0, 7));
    for (const h of finance?.history ?? []) set.add(h.month);
    return [...set].sort().reverse();
  }, [finance]);

  const setStatus = async (userId: string, status: Status) => {
    setBusy(userId);
    try {
      await adminSetPayment({ userId: userId as never, month, status, note: undefined });
      toast.success("Payment status updated");
    } catch (err) {
      toast.error(getSafeErrorMessage(err, "Nexus couldn't update that setting. Please try again."));
    } finally {
      setBusy(null);
    }
  };

  const f = summary;

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <SectionHeading
          icon={<Wallet className="size-5" />}
          title="Monthly access finance"
          sub="Track who paid, who hasn't, and the hub's revenue. V1 uses manual confirmation : a real gateway comes at integration time."
        />
        <Select value={month} onValueChange={setMonth}>
          <SelectTrigger className="w-44">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            {monthOptions.map((m) => (
              <SelectItem key={m} value={m}>
                {formatMonth(m)}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>

      {!f ? (
        <CardLoader />
      ) : (
        <>
          {!publicSettings?.chargesEnabled && (
            <div className="rounded-xl border border-border bg-muted/60 px-4 py-3 text-sm text-muted-foreground">
              Charges are currently <span className="font-semibold text-foreground">off</span> : members don&apos;t
              see any payment screens. This page still works for when you turn them on in Settings.
            </div>
          )}

          <div className="grid grid-cols-2 gap-3 md:grid-cols-3 lg:grid-cols-6">
            {[
              { label: "Expected", value: formatTsh(f.expected) },
              { label: "Collected", value: formatTsh(f.revenue) },
              { label: "Paid", value: f.paidCount },
              { label: "Pending", value: f.pendingCount },
              { label: "Waived", value: f.waivedCount },
              { label: "Unpaid", value: f.unpaidCount },
            ].map((c) => (
              <Card key={c.label} className="paper-card shadow-none">
                <CardContent className="p-4">
                  <p className="font-serif text-xl font-bold leading-none">{c.value}</p>
                  <p className="mt-1.5 text-xs text-muted-foreground">{c.label}</p>
                </CardContent>
              </Card>
            ))}
          </div>

          {/* Storage vs revenue : the quiet signal that it's time to move
              document blobs to cheaper external storage (e.g. Cloudflare R2). */}
          <div className="paper-card p-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className="font-serif text-base font-semibold">Books storage vs revenue</p>
              {storage && (
                <span
                  className={`inline-flex items-center rounded-full px-2 py-0.5 text-[11px] font-semibold ${
                    storage.verdict === "switch"
                      ? "bg-red-100 text-red-800 dark:bg-red-500/15 dark:text-red-300"
                      : storage.verdict === "watch"
                        ? "bg-amber-100 text-amber-800 dark:bg-amber-500/15 dark:text-amber-300"
                        : storage.verdict === "healthy"
                          ? "bg-emerald-100 text-emerald-800 dark:bg-emerald-500/15 dark:text-emerald-300"
                          : "bg-muted text-muted-foreground"
                  }`}
                >
                  {storage.verdict === "switch"
                    ? "Move to external storage"
                    : storage.verdict === "watch"
                      ? "Watch this month"
                      : storage.verdict === "healthy"
                        ? "Healthy"
                        : "No revenue yet"}
                </span>
              )}
            </div>
            <p className="mt-1 max-w-2xl text-xs leading-5 text-muted-foreground">
              Estimated cost of keeping the library in Convex storage vs this month&apos;s
              collected fees. When storage eats more than ~10% of revenue, the files should
              move to cheap object storage (e.g. Cloudflare R2) : students won&apos;t notice a
              thing, the reader stays exactly the same.
            </p>
            <div className="mt-3 grid grid-cols-2 gap-3 sm:grid-cols-4">
              <div>
                <p className="text-lg font-bold leading-none">
                  {storage ? formatBytes(storage.totalBytes) : ""}
                </p>
                <p className="mt-1 text-[11px] text-muted-foreground">
                  Stored · {storage?.documentCount ?? "…"} files
                </p>
              </div>
              <div>
                <p className="text-lg font-bold leading-none">
                  {storage ? `$${storage.monthlyUsd.toFixed(2)}/mo` : ""}
                </p>
                <p className="mt-1 text-[11px] text-muted-foreground">Est. storage cost</p>
              </div>
              <div>
                <p className="text-lg font-bold leading-none">{formatTsh(finance?.revenue ?? 0)}</p>
                <p className="mt-1 text-[11px] text-muted-foreground">This month&apos;s fees</p>
              </div>
              <div>
                <p className="text-lg font-bold leading-none">
                  {storage?.ratio != null ? `${Math.round(storage.ratio * 100)}%` : ""}
                </p>
                <p className="mt-1 text-[11px] text-muted-foreground">Storage cost / revenue</p>
              </div>
            </div>
            {storage && storage.ratio != null && (
              <div className="mt-3 h-1.5 w-full max-w-md overflow-hidden rounded-full bg-muted">
                <div
                  className={`h-full rounded-full ${
                    storage.ratio >= 0.1
                      ? "bg-red-500"
                      : storage.ratio >= 0.05
                        ? "bg-amber-400"
                        : "bg-emerald-500"
                  }`}
                  style={{ width: `${Math.min((storage.ratio / 0.2) * 100, 100)}%` }}
                />
              </div>
            )}
          </div>

          <div className="paper-card overflow-x-auto">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Member</TableHead>
                  <TableHead>Status</TableHead>
                  <TableHead>Amount</TableHead>
                  <TableHead>Paid at</TableHead>
                  <TableHead className="text-right">Set status</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {f.rows.map((r) => (
                  <TableRow key={r.userId}>
                    <TableCell>
                      <p className="text-sm font-medium">{r.name}</p>
                      <p className="text-xs text-muted-foreground">{r.email ?? ""}</p>
                    </TableCell>
                    <TableCell>
                      <PayStatusChip status={r.status} />
                    </TableCell>
                    <TableCell className="text-xs">{formatTsh(r.amount)}</TableCell>
                    <TableCell className="whitespace-nowrap text-xs text-muted-foreground">
                      {r.paidAt ? timeAgo(r.paidAt) : ""}
                    </TableCell>
                    <TableCell>
                      <div className="flex items-center justify-end gap-2">
                        {busy === r.userId ? (
                          <SpinnerIcon className="size-4 animate-spin text-muted-foreground" />
                        ) : (
                          <Select value={r.status} onValueChange={(v) => setStatus(r.userId, v as Status)}>
                            <SelectTrigger className="h-8 w-32">
                              <SelectValue />
                            </SelectTrigger>
                            <SelectContent>
                              <SelectItem value="paid">Paid</SelectItem>
                              <SelectItem value="pending">Pending</SelectItem>
                              <SelectItem value="unpaid">Unpaid</SelectItem>
                              <SelectItem value="waived">Waived</SelectItem>
                            </SelectContent>
                          </Select>
                        )}
                      </div>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>

          {/* ClockCounterClockwise */}
          {f.history.length > 0 && (
            <div className="paper-card overflow-x-auto">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Month</TableHead>
                    <TableHead>Paid</TableHead>
                    <TableHead>Total records</TableHead>
                    <TableHead>Revenue</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {f.history.map((h) => (
                    <TableRow key={h.month}>
                      <TableCell className="text-sm font-medium">{formatMonth(h.month)}</TableCell>
                      <TableCell>{h.paid}</TableCell>
                      <TableCell>{h.total}</TableCell>
                      <TableCell className="font-semibold">{formatTsh(h.revenue)}</TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>
          )}
        </>
      )}
    </div>
  );
}

function PayStatusChip({ status }: { status: string }) {
  const map: Record<string, string> = {
    paid: "bg-emerald-100 text-emerald-800 dark:bg-emerald-500/15 dark:text-emerald-300",
    pending: "bg-amber-100 text-amber-800 dark:bg-amber-500/15 dark:text-amber-300",
    unpaid: "bg-red-100 text-red-800 dark:bg-red-500/15 dark:text-red-300",
    waived: "bg-muted text-muted-foreground",
  };
  return (
    <span className={`inline-flex items-center rounded-full px-2 py-0.5 text-[11px] font-semibold capitalize ${map[status] ?? map.unpaid}`}>
      {status}
    </span>
  );
}

/* ============================== Settings ============================== */

function SettingsTab() {
  const settings = useQuery(api.settings.getPublicSettings);
  const updateSettings = useMutation(api.settings.updateSettings);
  const [autoApproveUsers, setAutoApproveUsers] = useState(true);
  const [autoApproveUploads, setAutoApproveUploads] = useState(true);
  const [chargesEnabled, setChargesEnabled] = useState(false);
  const [monthlyCharge, setMonthlyCharge] = useState("500");
  const [billingMonth, setBillingMonth] = useState(() => new Date().toISOString().slice(0, 7));
  const [paymentMode, setPaymentMode] = useState<"manual" | "automatic">("manual");
  const [manualPayPhone, setManualPayPhone] = useState("");
  const [weeklyDigestEnabled, setWeeklyDigestEnabled] = useState(true);
  const [saving, setSaving] = useState(false);
  const [dirty, setDirty] = useState(false);

  const loaded = useRef(false);
  useEffect(() => {
    if (!settings || loaded.current) return;
    loaded.current = true;
    setAutoApproveUsers(settings.autoApproveUsers);
    setAutoApproveUploads(settings.autoApproveUploads);
    setChargesEnabled(settings.chargesEnabled);
    setMonthlyCharge(String(settings.monthlyCharge));
    setBillingMonth(settings.billingMonth);
    setPaymentMode(settings.paymentMode);
    setManualPayPhone(settings.manualPayPhone ?? "");
    setWeeklyDigestEnabled(settings.weeklyDigestEnabled);
  }, [settings]);

  const save = async () => {
    setSaving(true);
    try {
      await updateSettings({
        autoApproveUsers,
        autoApproveUploads,
        chargesEnabled,
        monthlyCharge: Number(monthlyCharge) || 0,
        billingMonth,
        paymentMode,
        manualPayPhone: manualPayPhone.trim() || undefined,
        weeklyDigestEnabled,
      });
      toast.success("Settings saved");
      setDirty(false);
    } catch (err) {
      toast.error(getSafeErrorMessage(err, "Nexus couldn't save the settings. Please try again."));
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="flex flex-col gap-4">
      <SectionHeading
        icon={<ShieldCheck className="size-5" />}
        title="Hub controls"
        sub="These govern the whole campus. Turning auto-approve on cascades to everything currently pending."
      />

      <Card className="paper-card shadow-none">
        <CardHeader>
          <CardTitle className="font-serif text-lg">Membership</CardTitle>
        </CardHeader>
        <CardContent className="flex flex-col gap-5">
          <ToggleRow
            title="Auto-approve new accounts"
            sub="New sign-ups get in instantly. Turn off to review each account manually."
            checked={autoApproveUsers}
            onCheckedChange={(v) => {
              setAutoApproveUsers(v);
              setDirty(true);
            }}
          />
          <ToggleRow
            title="Auto-approve uploads"
            sub="Files go live the moment they're uploaded. Turn off to review each document first."
            checked={autoApproveUploads}
            onCheckedChange={(v) => {
              setAutoApproveUploads(v);
              setDirty(true);
            }}
          />
          <ToggleRow
            title="Weekly digest to members"
            sub="Members see a short “This week in your courses” card up to twice a week. Turn off and members never see it."
            checked={weeklyDigestEnabled}
            onCheckedChange={(v) => {
              setWeeklyDigestEnabled(v);
              setDirty(true);
            }}
          />
        </CardContent>
      </Card>

      <BrandingCard />

      <Card className="paper-card shadow-none">
        <CardHeader>
          <CardTitle className="font-serif text-lg">Monthly charges</CardTitle>
          <p className="text-xs text-muted-foreground">
            When charges are off, members never see payments at all. When on, the
            monthly fee gates document access : collect it manually or via a
            mobile-money gateway (Azam Pay / Selcom) once one is connected.
          </p>
        </CardHeader>
        <CardContent className="flex flex-col gap-5">
          <ToggleRow
            title="Enable charges this month"
            sub="Members must pay (or be manually confirmed) before opening documents."
            checked={chargesEnabled}
            onCheckedChange={(v) => {
              setChargesEnabled(v);
              setDirty(true);
            }}
          />

          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <Label htmlFor="s-payment-method">Payment method</Label>
              <Select
                value={paymentMode}
                onValueChange={(v) => {
                  setPaymentMode(v as "manual" | "automatic");
                  setDirty(true);
                }}
              >
                <SelectTrigger id="s-payment-method" className="mt-1.5 w-full">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="manual">Manual : admin confirms</SelectItem>
                  <SelectItem value="automatic">Automatic : mobile money API</SelectItem>
                </SelectContent>
              </Select>
              <p className="mt-1 text-[11px] text-muted-foreground">
                {paymentMode === "manual"
                  ? "Members send money to the number below and you confirm each payment."
                  : "Members pay in-app and access unlocks instantly (needs a gateway)."}
              </p>
            </div>
            <div>
              <Label htmlFor="s-pay-phone">Mobile money number (manual payments)</Label>
              <Input
                id="s-pay-phone"
                value={manualPayPhone}
                onChange={(e) => {
                  setManualPayPhone(e.target.value);
                  setDirty(true);
                }}
                placeholder="e.g. +255 7XX XXX XXX"
                className="mt-1.5"
              />
              <p className="mt-1 text-[11px] text-muted-foreground">
                Shown to members when a document is locked.
              </p>
            </div>
          </div>

          {paymentMode === "automatic" && (
            <div className="rounded-xl border border-amber-300/60 bg-amber-50 px-4 py-3 text-sm leading-6 text-amber-900 dark:border-amber-500/30 dark:bg-amber-500/10 dark:text-amber-200">
              <p className="flex items-center gap-2 font-semibold">
                <Hourglass className="size-4" /> Automatic payments aren&apos;t connected yet
              </p>
              <p className="mt-1">
                Pick a provider (Azam Pay or Selcom), get its merchant credentials, and we&apos;ll
                wire it in. Until then members keep using the manual flow above : nothing changes
                for them, and no one gets locked out.
              </p>
            </div>
          )}

          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <Label htmlFor="s-charge">Monthly charge (TSH)</Label>
              <Input
                id="s-charge"
                type="number"
                min={0}
                max={1000000}
                value={monthlyCharge}
                onChange={(e) => {
                  setMonthlyCharge(e.target.value);
                  setDirty(true);
                }}
                className="mt-1.5"
              />
            </div>
            <div>
              <Label htmlFor="s-month">Billing month</Label>
              <Input
                id="s-month"
                type="month"
                value={billingMonth}
                onChange={(e) => {
                  setBillingMonth(e.target.value);
                  setDirty(true);
                }}
                className="mt-1.5"
              />
            </div>
          </div>
        </CardContent>
      </Card>

      <div className="flex items-center gap-3">
        <Button onClick={save} disabled={!dirty || saving}>
          {saving && <SpinnerIcon className="mr-2 size-4 animate-spin" />}
          Site settings
        </Button>
        {!dirty && <span className="text-xs text-muted-foreground">No unsaved changes</span>}
      </div>
    </div>
  );
}

function ToggleRow({
  title,
  sub,
  checked,
  onCheckedChange,
}: {
  title: string;
  sub: string;
  checked: boolean;
  onCheckedChange: (v: boolean) => void;
}) {
  return (
    <div className="flex items-center justify-between gap-4">
      <div>
        <p className="text-sm font-medium">{title}</p>
        <p className="mt-0.5 text-xs text-muted-foreground">{sub}</p>
      </div>
      <Switch checked={checked} onCheckedChange={onCheckedChange} />
    </div>
  );
}

/* ======================= Splash & branding ======================= */

function BrandingCard() {
  const settings = useQuery(api.settings.getPublicSettings);
  const generateUrl = useMutation(api.settings.generateBrandingUploadUrl);
  const updateSettings = useMutation(api.settings.updateSettings);

  const [kiutSlogan, setKiutSlogan] = useState("Explore the heights");
  const [clubSlogan, setClubSlogan] = useState("Twende Kidigitali");
  const [sloganDirty, setSloganDirty] = useState(false);
  const [saving, setSaving] = useState(false);
  const [uploading, setUploading] = useState<"kiut" | "club" | null>(null);

  const loaded = useRef(false);
  useEffect(() => {
    if (!settings || loaded.current) return;
    loaded.current = true;
    setKiutSlogan(settings.kiutSlogan ?? "Explore the heights");
    setClubSlogan(settings.clubSlogan ?? "Twende Kidigitali");
  }, [settings]);

  const uploadLogo = async (target: "kiut" | "club", file: File) => {
    if (file.size > 2 * 1024 * 1024) {
      toast.error("Logo too large", { description: "Keep logos under 2 MB." });
      return;
    }
    setUploading(target);
    try {
      const url = await generateUrl();
      const res = await fetch(url, {
        method: "POST",
        headers: { "Content-Type": file.type },
        body: file,
      });
      if (!res.ok) throw new Error("Storage upload failed");
      const { storageId } = (await res.json()) as { storageId: string };
      await updateSettings(
        target === "kiut"
          ? { kiutLogo: storageId as never }
          : { clubLogo: storageId as never },
      );
      toast.success(
        target === "kiut" ? "KIUT logo updated" : "Digital Club logo updated",
      );
    } catch (err) {
      toast.error(getSafeErrorMessage(err, "Nexus couldn't upload the logo. Please try again."));
    } finally {
      setUploading(null);
    }
  };

  const saveSlogans = async () => {
    setSaving(true);
    try {
      await updateSettings({
        kiutSlogan: kiutSlogan.trim() || undefined,
        clubSlogan: clubSlogan.trim() || undefined,
      });
      toast.success("Slogans saved : new members see them on the splash");
      setSloganDirty(false);
    } catch (err) {
      toast.error(getSafeErrorMessage(err, "Nexus couldn't save the slogans. Please try again."));
    } finally {
      setSaving(false);
    }
  };

  const logoRow = ({
    target,
    label,
    sub,
    url,
  }: {
    target: "kiut" | "club";
    label: string;
    sub: string;
    url: string | null | undefined;
  }) => (
    <div className="flex items-center gap-4">
      <div className="flex size-16 shrink-0 items-center justify-center overflow-hidden rounded-xl border border-border bg-background">
        {url ? (
          <img src={url} alt={label} className="size-full object-contain p-1" />
        ) : (
          <span className="text-[10px] font-semibold uppercase tracking-widest text-muted-foreground">
            {target === "kiut" ? "KIUT" : "DC"}
          </span>
        )}
      </div>
      <div className="min-w-0 flex-1">
        <p className="text-sm font-medium">{label}</p>
        <p className="mt-0.5 text-xs leading-5 text-muted-foreground">{sub}</p>
      </div>
      <label className="shrink-0">
        <span className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-border px-3 py-1.5 text-xs font-medium transition-colors hover:border-ring">
          {uploading === target ? (
            <SpinnerIcon className="size-3.5 animate-spin" />
          ) : (
            <FileArrowUp className="size-3.5" />
          )}
          {uploading === target ? "Uploading…" : "Replace"}
        </span>
        <input
          type="file"
          accept="image/png,image/jpeg,image/svg+xml,image/webp"
          className="hidden"
          onChange={(e) => {
            const f = e.target.files?.[0];
            if (f) void uploadLogo(target, f);
            e.target.value = "";
          }}
        />
      </label>
    </div>
  );

  return (
    <Card className="paper-card shadow-none">
      <CardHeader>
        <CardTitle className="font-serif text-lg">Splash &amp; branding</CardTitle>
        <p className="text-xs text-muted-foreground">
          The first-run splash introduces KIUT and the Digital Club. Swap the
          logos and slogans anytime : they apply to members who haven&apos;t seen
          the splash yet.
        </p>
      </CardHeader>
      <CardContent className="flex flex-col gap-6">
        {logoRow({
          target: "kiut",
          label: "KIUT Experience",
          sub: "University logo : shown with “Explore the heights”.",
          url: settings?.kiutLogoUrl,
        })}
        {logoRow({
          target: "club",
          label: "Digital Club of KIUT",
          sub: "Club logo : shown with “Twende Kidigitali”.",
          url: settings?.clubLogoUrl,
        })}

        <div className="grid gap-4 border-t border-border/60 pt-5 sm:grid-cols-2">
          <div>
            <Label htmlFor="s-kiut-slogan">KIUT slogan</Label>
            <Input
              id="s-kiut-slogan"
              value={kiutSlogan}
              onChange={(e) => {
                setKiutSlogan(e.target.value);
                setSloganDirty(true);
              }}
              placeholder="Explore the heights"
              className="mt-1.5"
            />
          </div>
          <div>
            <Label htmlFor="s-club-slogan">Digital Club slogan</Label>
            <Input
              id="s-club-slogan"
              value={clubSlogan}
              onChange={(e) => {
                setClubSlogan(e.target.value);
                setSloganDirty(true);
              }}
              placeholder="Twende Kidigitali"
              className="mt-1.5"
            />
          </div>
        </div>

        <div className="flex items-center gap-3">
          <Button onClick={saveSlogans} disabled={!sloganDirty || saving}>
            {saving && <SpinnerIcon className="mr-2 size-4 animate-spin" />}
            Save slogans
          </Button>
          {!sloganDirty && (
            <span className="text-xs text-muted-foreground">
              Logo changes save instantly; slogans save here.
            </span>
          )}
        </div>
      </CardContent>
    </Card>
  );
}

/* ============================== Shared bits ============================== */

function SectionHeading({ icon, title, sub }: { icon: React.ReactNode; title: string; sub: string }) {
  return (
    <div className="flex items-start gap-3">
      <span className="mt-0.5 flex size-9 shrink-0 items-center justify-center rounded-lg bg-primary/10 text-primary">
        {icon}
      </span>
      <div>
        <h2 className="font-serif text-xl font-bold tracking-tight">{title}</h2>
        <p className="mt-0.5 max-w-xl text-xs leading-5 text-muted-foreground">{sub}</p>
      </div>
    </div>
  );
}

function CardLoader() {
  return (
    <div className="grid gap-3 md:grid-cols-2 lg:grid-cols-4">
      {Array.from({ length: 4 }).map((_, i) => (
        <div key={i} className="paper-card h-28 animate-pulse" />
      ))}
    </div>
  );
}

function EmptyNote({ text }: { text: string }) {
  return (
    <div className="paper-card paper-card-dashed px-6 py-10 text-center text-sm text-muted-foreground">
      {text}
    </div>
  );
}