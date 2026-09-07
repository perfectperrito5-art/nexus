import {
  AlignLeft,
  BookOpen,
  CheckCircle,
  FileText,
  GraduationCap,
  ListChecks,
  Notebook,
  PencilLine,
  Star,
  Users,
  Sparkle,
  ShieldCheck,
  Crown,
  type IconProps,
} from "@phosphor-icons/react";
import type { ElementType } from "react";

type NexusIcon = ElementType<IconProps>;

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
  icon: NexusIcon;
  color: string;
}[] = [
  {
    value: "past-paper",
    label: "Past Papers",
    hint: "Previous exams & tests",
    icon: Notebook,
    color: "#b08a3e",
  },
  {
    value: "reference-book",
    label: "Reference Books",
    hint: "Textbooks & handbooks",
    icon: BookOpen,
    color: "#1a5240",
  },
  {
    value: "lecture-notes",
    label: "Lecture Notes",
    hint: "Notes from lecturers",
    icon: GraduationCap,
    color: "#3f6f8f",
  },
  {
    value: "other",
    label: "Other",
    hint: "Anything academic",
    icon: FileText,
    color: "#7a5a8d",
  },
];

export function categoryMeta(value: string) {
  return (
    CATEGORIES.find((c) => c.value === value) ?? {
      ...CATEGORIES[3],
      label: "File",
    }
  );
}

export type BadgeKind = "student" | "cr" | "lecturer" | "alumni" | "custom";

export const BADGE_META: Record<
  BadgeKind,
  { label: string; icon: NexusIcon; chip: string; dot: string }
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
    chip: "bg-[#f0e2c4]/40 text-[#b08a3e] dark:bg-[#b08a3e]/15 dark:text-[#d4c080]",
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
    icon: Sparkle,
    chip: "bg-rose-100 text-rose-800 dark:bg-rose-500/15 dark:text-rose-300",
    dot: "#f43f5e",
  },
};

export type ThemeId = "light" | "dark" | "golden" | "neon" | "kiut";

export const THEMES: { id: ThemeId; label: string; sub: string; swatch: string }[] = [
  { id: "light", label: "Paper", sub: "Bright notebook", swatch: "#f5f0e3" },
  { id: "dark", label: "Midnight", sub: "Night study", swatch: "#111a15" },
  { id: "golden", label: "Golden", sub: "Golden hour", swatch: "#d4a83a" },
  { id: "neon", label: "Neon", sub: "Digital club", swatch: "#a8ff3e" },
  { id: "kiut", label: "KIUT", sub: "Campus green & gold", swatch: "#1a4d3c" },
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
  { label: string; hint: string; icon: NexusIcon }
> = {
  mcq: { label: "Multiple choice", hint: "Pick one correct answer", icon: ListChecks },
  "true-false": { label: "True / False", hint: "Is the statement correct?", icon: CheckCircle },
  "fill-blank": { label: "Fill in the blank", hint: "Type the missing word(s)", icon: PencilLine },
  "short-answer": { label: "Short answer", hint: "Write a short response", icon: AlignLeft },
  essay: { label: "Essay", hint: "Open-ended with guiding points", icon: Notebook },
};

export const ROLE_META: Record<
  string,
  { label: string; icon: NexusIcon; chip: string }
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