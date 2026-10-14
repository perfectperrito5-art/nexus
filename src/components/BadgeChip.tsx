import { BADGE_META, type BadgeKind } from "@/lib/constants";
import { cn } from "@/lib/utils";

/** Compact identity chip: shows a member's role (admin), their custom badge
    name, or one of the built-in badge kinds (Student, CR, Lecturer, Alumni). */
export function BadgeChip({
  badge,
  customBadge,
  role,
  className,
}: {
  badge?: string;
  customBadge?: string;
  role?: string | null;
  className?: string;
}) {
  // Staff get a distinct chip so an admin is recognisable anywhere.
  if (role === "admin" || role === "superadmin") {
    return (
      <span
        className={cn(
          "inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-[11px] font-semibold",
          "bg-foreground text-background",
          className,
        )}
      >
        {role === "superadmin" ? "Super Admin" : "Admin"}
      </span>
    );
  }

  const kind: BadgeKind = (badge as BadgeKind) ?? "student";
  const meta = BADGE_META[kind] ?? BADGE_META.student;

  // Custom badge: render the member's typed word with the custom accent.
  if (kind === "custom" && customBadge) {
    return (
      <span
        className={cn(
          "inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-[11px] font-semibold",
          BADGE_META.custom.chip,
          className,
        )}
      >
        {customBadge}
      </span>
    );
  }

  const Icon = meta.icon;
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-[11px] font-semibold",
        meta.chip,
        className,
      )}
    >
      <Icon className="size-5" style={{ color: meta.dot }} />
      {meta.label}
    </span>
  );
}
