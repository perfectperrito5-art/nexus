import { Check } from "@phosphor-icons/react/dist/csr/Check";
import { Lock } from "@phosphor-icons/react/dist/csr/Lock";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import NexusLogo from "@/components/brand/NexusLogo";
import { BADGE_META, type BadgeKind } from "@/lib/constants";
import type { ProfileData } from "@/lib/stamps";
import { cn } from "@/lib/utils";
import { BadgeStamp } from "./BadgeStamp";
import { CardCalendar } from "./CardCalendar";

/**
 * The member's library card — a two-sided catalogue card in CSS 3D.
 * Front: identity, member number and the rubber-stamped badge.
 * Back: the personal calendar — the month in view, dots under planned
 * days, and a tap to add or edit an activity.
 * All colour comes from the per-theme `--card-*` tokens (see index.css).
 */

/** Deterministic 4-digit member number, stable across visits. */
function cardSerial(seed: string): string {
  let h = 5381;
  for (let i = 0; i < seed.length; i++) h = ((h << 5) + h + seed.charCodeAt(i)) >>> 0;
  return String((h % 9000) + 1000);
}

const RESTRICTED_LABELS: Record<string, string> = {
  admin: "Admin",
};

function BadgeMenu({
  profile,
  onPickBadge,
}: {
  profile: ProfileData;
  onPickBadge: (kind: BadgeKind) => void;
}) {
  const current = profile.badge.type;
  const kinds = Object.keys(BADGE_META) as BadgeKind[];

  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <button
          type="button"
          className="lc-badge-stamp"
          aria-label={`Badge: ${profile.badge.label}. Change badge`}
          title="Change badge"
        >
          <span className="lc-badge-top" aria-hidden>
            {profile.badge.label}
          </span>
          <span className="lc-badge-bottom" aria-hidden>
            <span className="lc-badge-bottom-inner">
              <span className="lc-badge-bottom-left">KIUT</span>
              <span className="lc-badge-nexus">
                <NexusLogo variant="symbol" height={18} />
              </span>
              <span className="lc-badge-bottom-right">NEXUS</span>
            </span>
          </span>
        </button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-52">
        <DropdownMenuLabel className="annotation text-muted-foreground">
          Your badge
        </DropdownMenuLabel>
        <DropdownMenuSeparator />
        {kinds.map((kind) => {
          const meta = BADGE_META[kind];
          const active =
            current === kind &&
            (kind !== "custom" || profile.badge.label !== "Custom");
          return (
            <DropdownMenuItem
              key={kind}
              onClick={() => onPickBadge(kind)}
              className="cursor-pointer justify-between gap-3"
            >
              <span className="flex items-center gap-2">
                <meta.icon className="size-4" style={{ color: meta.dot }} />
                {meta.label}
              </span>
              {active && <Check className="size-4 text-primary" />}
            </DropdownMenuItem>
          );
        })}
        {profile.restrictedBadges.length > 0 && (
          <>
            <DropdownMenuSeparator />
            {profile.restrictedBadges.map((kind) => (
              <DropdownMenuItem key={kind} disabled className="opacity-70">
                <span className="flex items-center gap-2">
                  <Lock className="size-4" />
                  {RESTRICTED_LABELS[kind] ?? kind}
                </span>
                <span className="ml-auto text-xs text-muted-foreground">
                  Granted by staff
                </span>
              </DropdownMenuItem>
            ))}
          </>
        )}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

export function LibraryCard({
  profile,
  flipped,
  onPickBadge,
}: {
  profile: ProfileData;
  flipped: boolean;
  onPickBadge: (kind: BadgeKind) => void;
}) {
  const serial = cardSerial(
    profile.registrationNumber || profile.fullName || "nexus",
  );

  const yearText = profile.yearOfStudy ? `Year ${profile.yearOfStudy}` : "";

  return (
    <div
      className={cn("lib-card w-full max-w-[540px]", flipped && "is-flipped")}
    >
      <div className="lib-card__inner">
        {/* ---------------- Front: identity ---------------- */}
        <section
          className="lib-card__face gap-4 p-5 sm:p-7"
          aria-hidden={flipped}
          inert={flipped}
        >
          <header className="flex items-start justify-between gap-3">
            <div className="flex items-center gap-2.5">
              <NexusLogo
                variant="symbol"
                height={26}
                style={{ color: "var(--card-stamp)" }}
              />
              <div className="leading-tight">
                <p className="annotation text-[10px] opacity-70">
                  Nexus library
                </p>
                <p className="text-[11px] font-bold tracking-[0.22em] uppercase">
                  Member card
                </p>
              </div>
            </div>
            <div className="text-right leading-tight">
              <p className="annotation text-[10px] opacity-70">Card no.</p>
              <p className="font-serif text-lg font-bold tabular-nums">
                {serial}
              </p>
            </div>
          </header>

          <div className="flex min-h-0 flex-1 items-end justify-between gap-3">
            <div className="min-w-0">
              <p className="annotation lc-dim text-[10px]">
                This card belongs to
              </p>
              <p
                className={cn(
                  "lc-hair mt-1 pb-1.5 font-serif text-2xl leading-tight font-bold sm:text-3xl",
                  !profile.fullName && "lc-dim italic",
                )}
              >
                {profile.fullName || "Your name"}
              </p>
              <p className="lc-dim mt-2 text-xs leading-5">
                {profile.registrationNumber || "No registration number yet"}
              </p>
              <p className="lc-dim text-xs leading-5">
                {[profile.programmeId, yearText].filter(Boolean).join(" · ") ||
                  "Programme not set"}
              </p>
            </div>
            <BadgeMenu profile={profile} onPickBadge={onPickBadge} />
          <BadgeStamp profile={profile} label={profile.badge.label} />
          </div>

          <footer className="flex items-end justify-end gap-3">
            <span className="annotation lc-dim text-[10px]">
              Non-transferable
            </span>
          </footer>
        </section>

        {/* ---------------- Back: the personal calendar ---------------- */}
        <section
          className="lib-card__face lib-card__face--back p-5 pb-4 sm:p-7 sm:pb-5"
          aria-hidden={!flipped}
          inert={!flipped}
        >
          <CardCalendar />
        </section>
      </div>
    </div>
  );
}
