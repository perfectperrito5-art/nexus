import { BADGE_META, ROLE_META, type BadgeKind } from "@/lib/constants";
import { cn } from "@/lib/utils";

interface BadgeChipProps {
  badge?: string | null;
  customBadge?: string | null;
  role?: string | null;
  className?: string;
}

/**
 * The member's cool badge — student, CR, lecturer, alumni or their own
 * custom badge name. Admins additionally carry a role chip.
 */
export function BadgeChip({ badge, customBadge, role, className }: BadgeChipProps) {
  const roleMeta = role ? ROLE_META[role] : null;

  if (roleMeta && role !== "user") {
    const Icon = roleMeta.icon;
    return (
      <span
        className={cn(
          "inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[11px] font-semibold",
          roleMeta.chip,
          className,
        )}
      >
        <Icon className="size-3" />
        {roleMeta.label}
      </span>
    );
  }

  const kind = (badge as BadgeKind) ?? "student";
  const meta = BADGE_META[kind] ?? BADGE_META.student;
  const Icon = meta.icon;
  const label = kind === "custom" && customBadge ? customBadge : meta.label;

  return (
    <span
      className={cn(
        "inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[11px] font-semibold",
        meta.chip,
        className,
      )}
      title={kind === "custom" ? "Custom badge" : meta.label}
    >
      <Icon className="size-3" />
      {label}
    </span>
  );
}