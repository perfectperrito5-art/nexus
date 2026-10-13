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
import { NexusIcon } from "@/components/icons/NexusIcon";
import NexusLogo from "@/components/brand/NexusLogo";
import { BADGE_META, type BadgeKind } from "@/lib/constants";
import {
  STAMPS_PER_CARD,
  cardCaption,
  cardProgress,
  stampDetailText,
  stampsOnCard,
  type ProfileData,
} from "@/lib/stamps";
import { cn } from "@/lib/utils";
import { XIcon } from "lucide-react";
import { StampSlot } from "./Stamp";

/**
 * The member's library card — a two-sided catalogue card in CSS 3D.
 * Front: identity, member number and the rubber-stamped badge.
 * Back: the twelve-slot stamp sheet earned through approved uploads.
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
          {profile.badge.label}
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
  animating,
  selectedId,
  onSelectStamp,
  onClearDetail,
  onPickBadge,
}: {
  profile: ProfileData;
  flipped: boolean;
  /** Stamp ids currently playing the first-time "stamp down" replay. */
  animating: string[];
  selectedId: string | null;
  onSelectStamp: (id: string) => void;
  onClearDetail: () => void;
  onPickBadge: (kind: BadgeKind) => void;
}) {
  const progress = cardProgress(profile.stamps.length);
  const onCard = stampsOnCard(profile.stamps);
  const selected = profile.stamps.find((s) => s.id === selectedId) ?? null;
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
          </div>

          <footer className="flex items-end justify-between gap-3">
            {profile.contributor ? (
              <span
                className="inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-[10px] font-bold tracking-wider uppercase"
                style={{
                  borderColor: "var(--card-stamp)",
                  color: "var(--card-stamp)",
                }}
              >
                <NexusIcon name="award" size={13} />
                Contributor
              </span>
            ) : (
              <span className="annotation lc-dim text-[10px]">
                {STAMPS_PER_CARD} stamps earn the Contributor badge
              </span>
            )}
            <span className="annotation lc-dim text-[10px]">
              Non-transferable
            </span>
          </footer>
        </section>

        {/* ---------------- Back: stamp sheet ---------------- */}
        <section
          className="lib-card__face lib-card__face--back gap-3 p-5 sm:p-7"
          aria-hidden={!flipped}
          inert={!flipped}
        >
          <header className="flex items-baseline justify-between gap-3">
            <div className="leading-tight">
              <p className="annotation lc-dim text-[10px]">Stamp sheet</p>
              <p className="font-serif text-xl font-bold">
                Card {progress.cardNumber}
              </p>
            </div>
            <p className="font-serif text-sm font-bold tabular-nums">
              {progress.filledOnCard} / {STAMPS_PER_CARD}
            </p>
          </header>

          <div className="grid min-h-0 flex-1 grid-cols-4 content-center gap-2 sm:gap-3">
            {Array.from({ length: STAMPS_PER_CARD }, (_, i) => {
              const stamp = onCard[i];
              if (!stamp) {
                return (
                  <span
                    key={`empty-${i}`}
                    className="lc-slot"
                    data-empty="true"
                    aria-hidden
                  />
                );
              }
              const dropOrder = animating.indexOf(stamp.id);
              return (
                <StampSlot
                  key={stamp.id}
                  stamp={stamp}
                  dropOrder={dropOrder >= 0 ? dropOrder : undefined}
                  active={selectedId === stamp.id}
                  onToggle={() => onSelectStamp(stamp.id)}
                />
              );
            })}
          </div>

          <footer className="min-h-[2.5rem]">
            {selected ? (
              <button
                type="button"
                onClick={onClearDetail}
                className="flex w-full items-start gap-2 text-left text-xs leading-5"
                title="Show the card caption again"
              >
                <span className="line-clamp-2 flex-1">
                  {stampDetailText(selected)}
                </span>
                <XIcon className="mt-0.5 size-3.5 shrink-0 opacity-60" />
                <span className="sr-only">Clear stamp details</span>
              </button>
            ) : (
              <p className="lc-dim text-xs leading-5">
                {cardCaption({
                  total: profile.stamps.length,
                  filledOnCard: progress.filledOnCard,
                  complete: progress.complete,
                  pending: profile.counts.pending,
                })}
              </p>
            )}
          </footer>
        </section>
      </div>
    </div>
  );
}
