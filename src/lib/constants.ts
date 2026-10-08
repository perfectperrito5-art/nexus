import {
  AlignLeft,
  BookOpen,
  CheckCircle2,
  FileText,
  GraduationCap,
  ListChecks,
  NotebookPen,
  SquarePen,
  Star,
  Users,
  Sparkles,
  ShieldCheck,
  Crown,
  type LucideIcon,
} from "lucide-react";
import type { NexusIconName } from "@/components/icons/NexusIcon";

export const APP_NAME = "Nexus";
export const APP_TAGLINE = "One campus. One study hub.";

/** Academic programmes at KIUT (Tanzania). */
export const COURSES = [
  "BSc Computer Science",
  "BSc Information Technology",
  "BSc Cyber Security",
  "BSc Business Administration",
  "BSc Accounting & Finance",
  "BSc Economics",
  "BSc Public Health",
  "BSc Public Administration",
  "BSc Education",
  "Bachelor of Medicine (MBChB)",
  "LLB Law",
  "Diploma in IT",
  "Other",
] as const;

export const YEARS_OF_STUDY = [
  "Year 1",
  "Year 2",
  "Year 3",
  "Year 4",
  "Year 5",
  "Alumni",
  "Staff",
] as const;

export type DocCategory = "past-paper" | "reference-book" | "lecture-notes" | "other";

export const CATEGORIES: {
  value: DocCategory;
  label: string;
  hint: string;
  icon: LucideIcon;
  /** Custom Nexus glyph — preferred wherever <NexusIcon> can render. */
  nexusIcon: NexusIconName;
  color: string;
}[] = [
  {
    value: "past-paper",
    label: "Past Papers",
    hint: "Previous exams & tests",
    icon: NotebookPen,
    nexusIcon: "past-paper",
    color: "#b45309",
  },
  {
    value: "reference-book",
    label: "Reference Books",
    hint: "Textbooks & handbooks",
    icon: BookOpen,
    nexusIcon: "book",
    color: "#1c5d3d",
  },
  {
    value: "lecture-notes",
    label: "Lecture Notes",
    hint: "Notes from lecturers",
    icon: GraduationCap,
    nexusIcon: "notes",
    color: "#3f6f8f",
  },
  {
    value: "other",
    label: "Other",
    hint: "Anything academic",
    icon: FileText,
    nexusIcon: "file",
    color: "#7a3e6d",
  },
];

export function categoryMeta(value: string): Omit<(typeof CATEGORIES)[number], "value" | "hint"> & { label: string } {
  const found = CATEGORIES.find((c) => c.value === value);
  return (
    found ?? {
      ...CATEGORIES[3],
      label: "File",
    }
  );
}

/** Short, display-friendly label for a document's kind: Past Papers, Reference
    Books, Lecture Notes or Other. Used on the cover card's kind stamp. */
export function fileKindLabel(value: string) {
  return (
    CATEGORIES.find((c) => c.value === value)?.label ?? "Other"
  );
}

export type BadgeKind = "student" | "cr" | "lecturer" | "alumni" | "custom";

export const BADGE_META: Record<
  BadgeKind,
  { label: string; icon: LucideIcon; chip: string; dot: string }
> = {
  student: {
    label: "Student",
    icon: GraduationCap,
    chip: "bg-sky-100 text-sky-800 dark:bg-sky-500/15 dark:text-sky-300",
    dot: "#38bdf8",
  },
  cr: {
    label: "CR",
    icon: Star,
    chip: "bg-amber-100 text-amber-800 dark:bg-amber-500/15 dark:text-amber-300",
    dot: "#f59e0b",
  },
  lecturer: {
    label: "Lecturer",
    icon: BookOpen,
    chip: "bg-emerald-100 text-emerald-800 dark:bg-emerald-500/15 dark:text-emerald-300",
    dot: "#10b981",
  },
  alumni: {
    label: "Alumni",
    icon: Users,
    chip: "bg-violet-100 text-violet-800 dark:bg-violet-500/15 dark:text-violet-300",
    dot: "#8b5cf6",
  },
  custom: {
    label: "Custom",
    icon: Sparkles,
    chip: "bg-rose-100 text-rose-800 dark:bg-rose-500/15 dark:text-rose-300",
    dot: "#f43f5e",
  },
};

export type ThemeId = "light" | "dark" | "golden" | "neon" | "kiut" | "console";

export const THEMES: { id: ThemeId; label: string; sub: string; swatch: string }[] = [
  { id: "light", label: "Paper", sub: "Bright notebook", swatch: "#f6f1e3" },
  { id: "dark", label: "Midnight", sub: "Night study", swatch: "#16130c" },
  { id: "golden", label: "Golden", sub: "Golden hour", swatch: "#d4a017" },
  { id: "neon", label: "Neon", sub: "Digital club", swatch: "#a8ff3e" },
  { id: "kiut", label: "KIUT", sub: "Campus green & gold", swatch: "#175247" },
  { id: "console", label: "Console", sub: "Retro terminal", swatch: "#39d353" },
];

/* Question bank authoring. The author picks a font + paper background and
 * the bank renders with that personality — like choosing stationery. */
export const BANK_FONTS: { id: string; label: string; sub: string }[] = [
  { id: "modern", label: "Modern", sub: "Clean sans-serif" },
  { id: "serif", label: "Serif", sub: "Formal textbook" },
  { id: "hand", label: "Handwritten", sub: "Personal & casual" },
  { id: "mono", label: "Typewriter", sub: "Technical notes" },
  { id: "display", label: "Bold display", sub: "Big and confident" },
];

export const BANK_BACKGROUNDS: { id: string; label: string; sub: string }[] = [
  { id: "plain", label: "Plain paper", sub: "Clean white" },
  { id: "lined", label: "Lined notebook", sub: "Classic ruled page" },
  { id: "grid", label: "Grid paper", sub: "Math & science" },
  { id: "cream", label: "Cream", sub: "Easy on the eyes" },
  { id: "dark", label: "Night paper", sub: "Study after dark" },
];

export const QUESTION_TYPE_META: Record<
  string,
  { label: string; hint: string; icon: LucideIcon }
> = {
  mcq: { label: "Multiple choice", hint: "Pick one correct answer", icon: ListChecks },
  "true-false": { label: "True / False", hint: "Is the statement correct?", icon: CheckCircle2 },
  "fill-blank": { label: "Fill in the blank", hint: "Type the missing word(s)", icon: SquarePen },
  "short-answer": { label: "Short answer", hint: "Write a short response", icon: AlignLeft },
  essay: { label: "Essay", hint: "Open-ended with guiding points", icon: NotebookPen },
};

export const ROLE_META: Record<
  string,
  { label: string; icon: LucideIcon; chip: string }
> = {
  superadmin: {
    label: "Super Admin",
    icon: Crown,
    chip: "bg-gradient-to-r from-amber-500 to-yellow-400 text-amber-950",
  },
  admin: {
    label: "Admin",
    icon: ShieldCheck,
    chip: "bg-red-100 text-red-800 dark:bg-red-500/15 dark:text-red-300",
  },
};

export function formatBytes(bytes: number) {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(0)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

export function formatTsh(amount: number) {
  return `${amount.toLocaleString("en-TZ")} TSH`;
}

export function formatMonth(month: string) {
  const [y, m] = month.split("-").map(Number);
  return new Date(y, m - 1, 1).toLocaleDateString("en-US", {
    month: "long",
    year: "numeric",
  });
}

export function timeAgo(ts: number) {
  const diff = Date.now() - ts;
  const mins = Math.floor(diff / 60000);
  if (mins < 1) return "just now";
  if (mins < 60) return `${mins}m ago`;
  const hours = Math.floor(mins / 60);
  if (hours < 24) return `${hours}h ago`;
  const days = Math.floor(hours / 24);
  if (days < 30) return `${days}d ago`;
  const months = Math.floor(days / 30);
  if (months < 12) return `${months}mo ago`;
  return `${Math.floor(months / 12)}y ago`;
}

/** Copy text helper for share/notes features. */
export async function copyText(text: string) {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    return false;
  }
}