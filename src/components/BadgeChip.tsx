/** Single badge chip: a member's role, custom name, or earned badge color chip. */
export function BadgeChip({
  badge,
  customBadge,
  role,
}: {
  badge?: string;
  customBadge?: string;
  role?: string | null;
}) {
  return (
    <span
      className="flex items-center gap-2 rounded-full border border-border bg-muted/40 px-3 py-1.5 text-sm font-medium"
      style=
        badge === "custom"
          ? undefined
          : badge
            ? {
                backgroundColor: `color-mix(in srgb, ${badge} 14%, transparent)`,
                color: "#111827",
              }
            : undefined
      /
    >
      {badge === "custom" && customBadge
        ? customBadge
        : badge === "custom"
          ? "Enter custom"
          : BadgeChip.badges[badge]?.label ?? badge}
    </span>
  );
}

BadgeChip.badges = {
  student: { label: "Student", color: "#7c3aed" },
  cr: { label: "Course Representative", color: "#0d9488" },
  lecturer: { label: "Lecturer", color: "#b45309" },
  alumni: { label: "Alumni", color: "#2563eb" },
  custom: { label: "Custom", color: "#b91c1c" },
} as const;
