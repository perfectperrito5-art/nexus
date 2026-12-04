import { BadgeChip } from "@/components/BadgeChip";
import { DocRail } from "@/components/DocRail";
import { DocumentCard } from "@/components/DocumentCard";
import { SeeMore, SectionHead } from "@/components/SectionHead";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { PlaceholdersAndVanishInput } from "@/components/ui/placeholders-and-vanish-input";
import { api } from "@/convex/_generated/api";
import { useAuth } from "@/hooks/use-auth";
import { usePersistentQuery } from "@/hooks/use-persistent-query";
import { useCourseCodes } from "@/hooks/use-course-codes";
import { useSearchPlaceholders } from "@/hooks/use-search-placeholders";
import { NexusIcon } from "@/components/icons/NexusIcon";
import { CATEGORIES, timeAgo } from "@/lib/constants";
import { getLocalReadingPosition } from "@/lib/reading-progress";
import { useQuery } from "convex/react";
import { motion } from "framer-motion";
import { Feather } from "@phosphor-icons/react/dist/csr/Feather";
import { Hourglass } from "@phosphor-icons/react/dist/csr/Hourglass";
import { SquaresFour } from "@phosphor-icons/react/dist/csr/SquaresFour";
import { Sparkle } from "@phosphor-icons/react/dist/csr/Sparkle";
import { X } from "@phosphor-icons/react/dist/csr/X";
import { useEffect, useMemo, useState } from "react";
import { useNavigate } from "react-router";

const DIGEST_KEY = "nexus:digest:seen";

/** How many documents a Home shelf holds. Three is a grid wearing a costume —
 *  ten is a shelf, and ten is what the Convex queries already cap at. */
const SHELF_SIZE = 10;

function readDigestLastSeen(): number | null {
  try {
    const raw = localStorage.getItem(DIGEST_KEY);
    if (!raw) return null;
    const times = JSON.parse(raw) as number[];
    const last = times[times.length - 1];
    return typeof last === "number" ? last : null;
  } catch {
    return null;
  }
}

function markDigestSeen() {
  try {
    const raw = localStorage.getItem(DIGEST_KEY);
    const times = (raw ? (JSON.parse(raw) as number[]) : []).filter(
      (t) => Date.now() - t < 30 * 86400000,
    );
    times.push(Date.now());
    localStorage.setItem(DIGEST_KEY, JSON.stringify(times.slice(-6)));
  } catch {
    // ignore
  }
}

export default function HomePage() {
  const { user } = useAuth();
  const navigate = useNavigate();

  const [digestDismissed, setDigestDismissed] = useState(false);

  // Scoped to the member's own course + year: the "New this week" shelf answers
  // "what landed for me lately", so it must not be campus-wide.
  const recent = usePersistentQuery(
    api.documents.listNewForMember,
    { limit: SHELF_SIZE },
    `home-new:v2:${user?._id ?? "none"}`,
  );
  const forYou = usePersistentQuery(
    api.documents.listForYou,
    { limit: SHELF_SIZE },
    `home-foryou:v2:${user?.course?.toLowerCase() ?? "all"}`,
  );
  const trending = usePersistentQuery(
    api.documents.listTrending,
    { limit: SHELF_SIZE },
    "home-trending",
  );
  const myRecent = usePersistentQuery(
    api.progress.myRecent,
    { limit: 4 },
    `home-progress:${user?._id ?? "none"}`,
  );
  const [localReadingPages, setLocalReadingPages] = useState<Record<string, { page: number; updatedAt: number }>>({});
  const [localReadingLoaded, setLocalReadingLoaded] = useState(false);

  // The Home shelf is backed by a Convex snapshot, but this device may have
  // a newer unsynchronized page. Prefer that local position when it is newer.
  useEffect(() => {
    if (!user?._id) {
      setLocalReadingPages({});
      setLocalReadingLoaded(true);
      return;
    }
    if (!myRecent) {
      setLocalReadingLoaded(false);
      return;
    }
    if (myRecent.length === 0) {
      setLocalReadingPages({});
      setLocalReadingLoaded(true);
      return;
    }
    let alive = true;
    setLocalReadingLoaded(false);
    void Promise.all(
      myRecent.map(async (row) => ({
        documentId: row.doc._id,
        position: await getLocalReadingPosition(user._id, row.doc._id),
      })),
    ).then((rows) => {
      if (!alive) return;
      setLocalReadingPages(() => {
        const next: Record<string, { page: number; updatedAt: number }> = {};
        for (const row of rows) {
          if (row.position) {
            next[row.documentId] = {
              page: row.position.page,
              updatedAt: row.position.updatedAt,
            };
          }
        }
        return next;
      });
      setLocalReadingLoaded(true);
    });
    return () => {
      alive = false;
    };
  }, [myRecent, user?._id]);

  const recentRows = useMemo(
    () =>
      myRecent?.map((row) => {
        const local = localReadingPages[row.doc._id];
        return local && local.updatedAt > row.updatedAt
          ? { ...row, page: local.page, updatedAt: local.updatedAt }
          : row;
      }),
    [myRecent, localReadingPages],
  );
  const { labels: courseLabels } = useCourseCodes();
  const settings = useQuery(api.settings.getPublicSettings);
  const placeholders = useSearchPlaceholders();
  const isStaff = user?.role === "admin" || user?.role === "superadmin";

  // Digest cadence: at most once every 3 days (~2x/week), decided once per
  // session via a lazy state initializer (the sanctioned way to read
  // device storage + the clock on first render).
  const [digestDue] = useState(() => {
    const seenAt = readDigestLastSeen();
    return seenAt === null || Date.now() - seenAt >= 3 * 86400000;
  });

  // Weekly digest: shown at most once every 3 days (~2x/week), only when the
  // admin has the digest switched on and there's fresh content to report.
  const [weekThreshold] = useState(() => Date.now() - 7 * 86400000);
  const newThisWeek = useMemo(
    () => (recent ?? []).filter((d) => d.createdAt >= weekThreshold),
    [recent, weekThreshold],
  );
  const myCourse = user?.course?.toLowerCase();
  const myCourseNew = myCourse
    ? newThisWeek.filter(
        (d) =>
          d.course.toLowerCase() === myCourse ||
          (d.courseIds ?? []).some((c) => c.toLowerCase() === myCourse),
      )
    : [];
  const showDigest =
    !digestDismissed &&
    settings?.weeklyDigestEnabled === true &&
    newThisWeek.length > 0 &&
    digestDue;
  useEffect(() => {
    if (showDigest) markDigestSeen();
  }, [showDigest]);

  const greeting = (() => {
    const h = new Date().getHours();
    if (h < 5) return "Burning the midnight oil";
    if (h < 12) return "Good morning";
    if (h < 17) return "Good afternoon";
    return "Good evening";
  })();

  return (
    <div className="flex flex-col gap-8">
      {/* ===== Welcome hero =====
          Same vibe as the landing hero: one full-bleed ruled sheet with the
          margin rule, closed by a hairline — no card box around it. */}
      <section className="relative overflow-hidden border-b border-border px-6 py-8 sm:px-8">
        <div className="ruled pointer-events-none absolute inset-0 opacity-60" />
        <div className="relative flex flex-col gap-6 md:flex-row md:items-center md:justify-between pl-2 sm:pl-3">

          <div className="max-w-xl">
            <p className="annotation text-xl text-muted-foreground">{greeting} 👋</p>
            <h1 className="mt-1 font-serif text-[clamp(2.25rem,5vw,3.5rem)] font-bold tracking-tight leading-tight">
             {user?.name ? (
                <>
                  Welcome back, <span className="text-primary">{user.name}</span>
                </>
              ) : (
                "Welcome to Nexus"
              )}
            </h1>{/*<h1 className="mt-1 font-serif text-3xl font-bold tracking-tight sm:text-4xl">
              {user?.name ? (
                <>
                  Welcome back, <span className="text-primary">{user.name}</span>
                </>
              ) : (
                "Welcome to Nexus"
              )}
            </h1>*/}
            {/*<p className="mt-2 text-sm leading-6 text-muted-foreground">
              The KIUT study hub by the Digital Club
            </p>*/}
            <div className="mt-4 flex py-2 flex-wrap items-center gap-2">
              <BadgeChip badge={user?.badge} customBadge={user?.customBadge} role={user?.role} />
              {user?.course && (
                <span className="rounded-full border border-border bg-muted px-2.5 py-0.5 text-[11px] font-medium text-muted-foreground">
                  {user.course}
                </span>
              )}
              {user?.regNumber && (
                <span className="rounded-full border border-border bg-muted px-2.5 py-0.5 text-[11px] font-medium text-muted-foreground">
                  {user.regNumber}
                </span>
              )}
            </div>
          </div>

          <div className="flex w-full flex-col gap-3 sm:flex-row md:w-auto md:flex-col">
            <PlaceholdersAndVanishInput
              placeholders={placeholders}
              onSubmit={(q) => navigate(`/search?q=${encodeURIComponent(q)}`)}
              className="w-full md:w-80"
            />
            <Button variant="outline" onClick={() => navigate("/banks")}>
              {/*<NexusIcon name="question-bank" className="mr-2" />*/}
              Question banks
            </Button>
          </div>
        </div>
      </section>

      {/* ===== Weekly digest ===== */}
      {showDigest && (
        <motion.section
          initial={{ opacity: 0, y: 8 }}
          animate={{ opacity: 1, y: 0 }}
          className="paper-card relative p-5"
        >
          <button
            type="button"
            onClick={() => setDigestDismissed(true)}
            className="absolute right-3 top-3 rounded-lg p-1 text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
            aria-label="Dismiss digest"
          >
            <X className="size-4" />
          </button>
          <p className="flex items-center gap-2 text-xs font-semibold uppercase tracking-widest text-primary">
            <Sparkle className="size-3.5" /> This week in your courses
          </p>
          <h2 className="mt-1.5 font-serif text-xl font-bold tracking-tight">
            You have {newThisWeek.length} new materials in Academics this week.
          </h2>
          <p className="mt-1 max-w-2xl text-sm leading-6 text-muted-foreground">
            {newThisWeek.length > 0
              ? `Start with “${myCourseNew[0]?.title ?? 'a recent upload'}” — fresh for your course, readable online and savable offline.`
              : "Browse what's fresh below : past papers, notes and books uploaded by fellow members."}
          </p>
          <div className="mt-3 flex flex-wrap gap-2">
            <Button size="sm" onClick={() => navigate("/search?sort=recent")}>
              See what's new
            </Button>
            {myCourseNew.length > 0 && (
              <Button
                size="sm"
                variant="outline"
                onClick={() =>
                  navigate(`/search?course=${encodeURIComponent(user?.course ?? "")}`)
                }
              >
                Browse {user?.course}
              </Button>
            )}
          </div>
        </motion.section>
      )}

      {/* ===== Continue reading ===== */}
      {!recentRows || !localReadingLoaded ? (
        <section>
          <SectionHead title="Continue reading" />
          <ShelfSkeleton count={3} />
        </section>
      ) : recentRows.length > 0 && (
        <section>
          <SectionHead title="Continue reading" />
          <DocRail label="Documents you were reading">
            {recentRows.map((row, i) => (
              <motion.button
                key={row.doc._id}
                initial={{ opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ delay: i * 0.04 }}
                onClick={() =>
                  navigate(
                    `/doc/${row.doc._id}${row.page > 1 ? `?page=${row.page}` : ""}`,
                  )
                }
                className="paper-card group flex w-[19rem] flex-col gap-2 p-4 text-left transition-transform hover:-translate-y-0.5 sm:w-[22rem]"
              >
                <span className="inline-flex w-fit items-center gap-1 rounded-full bg-primary/10 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider text-primary">
                  {row.page > 0 ? `Page ${row.page}` : "Reading"}
                </span>
                <h3 className="line-clamp-2 font-serif text-sm font-semibold leading-snug group-hover:text-primary">
                  {row.doc.title}
                </h3>
                <p className="mt-auto line-clamp-1 text-[11px] font-semibold text-primary">
                  {courseLabels(
                    (row.doc as { courseIds?: string[] }).courseIds?.length
                      ? (row.doc as { courseIds: string[] }).courseIds
                      : [row.doc.course],
                  ).join(" · ")}
                </p>
                <span className="text-[10px] text-muted-foreground/70">
                  {timeAgo(row.updatedAt)}
                </span>
              </motion.button>
            ))}
          </DocRail>
        </section>
      )}

      {/* ===== Categories : navigation, not a shelf, so this stays a grid ===== */}
      <section>
        <SectionHead
          title="Studying today?"
          subtitle=""
          action={<SeeMore onClick={() => navigate("/search")} />}
        />
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">
          {CATEGORIES.map((c, i) => (
            <motion.button
              key={c.value}
              initial={{ opacity: 0, y: 12 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: i * 0.05 }}
              onClick={() =>
                navigate(
                  c.value === "question-bank"
                    ? "/banks"
                    : `/search?category=${c.value}`,
                )
              }
              className="group flex flex-col items-start gap-2 p-4 text-left transition-colors hover:bg-muted/40"
              style={{
                borderRadius: "var(--arch-sm)",
                backgroundColor: `color-mix(in srgb, ${c.color} 8%, transparent)`,
              }}
            >
              <span
                className="nexus-ico-host inline-block"
                style={{ color: c.color }}
              >
                <NexusIcon name={c.nexusIcon} size={28} />
              </span>
              <span className="font-serif text-base font-semibold leading-tight">{c.label}</span>              <span className="text-xs text-muted-foreground">{c.hint}</span>
            </motion.button>
          ))}
        </div>
      </section>

      {/* ===== For you (most saved in your courses) ===== */}
      {forYou === undefined ? (
        <section>
          <SectionHead title="For you" />
          <ShelfSkeleton />
        </section>
      ) : forYou.length > 0 && (
        <section>
          <SectionHead title="Most saved"
            
            action={
              <SeeMore
                onClick={() => navigate("/search?sort=most-saved")}
              >
                More
              </SeeMore>
            }
          />{/*subtitle={
              user?.course ? `Most saved in ${user.course}` : "Most saved across campus"
            }*/}
          <DocRail label="Documents most saved in your courses">
            {forYou.map((doc) => (
              <DocumentCard key={doc._id} doc={doc} variant="cover" />
            ))}
          </DocRail>
        </section>
      )}

      {/* ===== Trending this week ===== */}
      {trending === undefined ? (
        <section>
          <SectionHead title="Trending this week" />
          <ShelfSkeleton />
        </section>
      ) : trending.length > 0 && (
        <section>
          <SectionHead
            title="Trending this week"
            subtitle=""
            action={
              <SeeMore onClick={() => navigate("/search?sort=popular")}>
                More
              </SeeMore>
            }
          />
          <DocRail label="Documents trending this week">
            {trending.map((doc) => (
              <DocumentCard key={doc._id} doc={doc} variant="cover" />
            ))}
          </DocRail>
        </section>
      )}

      {/* ===== New this week / Fresh from the hub ===== */}
      <section>
        <SectionHead
          title="New this week"
          
          action={<SeeMore onClick={() => navigate("/search?sort=recent")} />}
        /> {/*subtitle={`The latest uploads : ${
            myCourseNew.length > 0 ? ` ${myCourseNew.length} in your course` : ""
          }.`}*/}
        {!recent ? (
          <ShelfSkeleton />
        ) : recent.length === 0 ? (
          <EmptyState
            title="No documents yet"
            body="Be the first! Upload a past paper, notes or a reference book so the whole campus can study from it."
            actionLabel="Upload the first file"
            onAction={() => navigate("/upload")}
          />
        ) : (
          <DocRail label="Documents uploaded this week">
            {(newThisWeek.length > 0 ? newThisWeek : recent).map((doc) => (
              <DocumentCard key={doc._id} doc={doc} variant="cover" />
            ))}
          </DocRail>
        )}
      </section>

      {/* ===== Literature Hub teaser ===== 
      <section className="relative overflow-hidden border-t border-border py-8">
        <div className="flex flex-col items-start gap-5 sm:flex-row sm:items-center">
          <span className="text-primary">
            <Feather className="size-10" weight="duotone" />
          </span>
          <div className="flex-1">
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="font-serif text-xl font-bold tracking-tight">Literature Hub</h2>
              <span className="rounded-full bg-accent/20 px-2 py-0.5 text-[10px] font-bold uppercase tracking-widest text-accent">
                Coming in v2
              </span>
            </div>
            <p className="mt-1 text-sm leading-6 text-muted-foreground">
              Poetry, quotations, novels and stories : the creative wing of Nexus.
              It's being designed right now, so for v1 all your study energy
              lives in Academics.
            </p>
          </div>              <Button variant="outline" onClick={() => navigate("/literature")}>
              <Feather className="mr-2 size-4" weight="duotone" />
            See the preview
          </Button>
        </div>
      </section> */}

      {/* ===== Admin shortcut ===== */}
      {isStaff && (
        <section className="paper-card flex flex-col gap-3 p-5 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-center gap-3">
            <Hourglass className="size-5 text-muted-foreground" />
            <div>
              <p className="text-sm font-semibold">Admin workspace</p>
              <p className="text-xs text-muted-foreground">
                Approvals, growth charts, members, finance &amp; settings.
              </p>
            </div>
          </div>
          <Button onClick={() => navigate("/admin")}>
            <SquaresFour className="mr-2 size-4" /> Open admin panel
          </Button>
        </section>
      )}
    </div>
  );
}

/** Loading placeholder shaped like the shelf it stands in for, so the page
    does not reflow when the query resolves. */
/** Loading placeholder shaped like the cover card it stands in for — same split,
    same breakpoints : so the shelf never reflows when the query resolves. */
function ShelfSkeleton({ count = 5 }: { count?: number }) {
  return (
    <DocRail label="Loading documents">
      {Array.from({ length: count }).map((_, i) => (
        <div
          key={i}
          className="paper-card flex h-[22rem] w-[19rem] flex-col overflow-hidden sm:w-[22rem] md:h-[13rem] md:flex-row"
        >
          <div className="doc-cover opacity-60" />
          <div className="flex flex-1 flex-col px-4 py-3.5">
            <Skeleton className="h-5 w-4/5" />
            <Skeleton className="mt-2 h-3.5 w-full" />
            <Skeleton className="mt-2 h-3.5 w-2/3" />
            <Skeleton className="mt-4 h-3 w-1/2" />
          </div>
        </div>
      ))}
    </DocRail>
  );
}

function EmptyState({
  title,
  body,
  actionLabel,
  onAction,
}: {
  title: string;
  body: string;
  actionLabel: string;
  onAction: () => void;
}) {
  return (
    <div className="paper-card paper-card-dashed flex flex-col items-center gap-3 px-6 py-12 text-center">
      <NexusIcon name="search-empty" size={40} className="text-muted-foreground" />
      <h3 className="font-serif text-lg font-semibold">{title}</h3>
      <p className="max-w-sm text-sm text-muted-foreground">{body}</p>
      <Button onClick={onAction} className="mt-2">
        {actionLabel}
      </Button>
    </div>
  );
}
