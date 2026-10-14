/**
 * The personal calendar printed on the back of the library card — pure
 * helpers only: the five activity kinds and their glyphs, Monday-first
 * month-grid building, and the reminder presets the sheet offers.
 * All dates are handled in the member's own time zone.
 */

import type { ComponentType, CSSProperties } from "react";
import { Books } from "@phosphor-icons/react/dist/csr/Books";
import { ChalkboardTeacher } from "@phosphor-icons/react/dist/csr/ChalkboardTeacher";
import { Coffee } from "@phosphor-icons/react/dist/csr/Coffee";
import { Bed } from "@phosphor-icons/react/dist/csr/Bed";
import { Exam } from "@phosphor-icons/react/dist/csr/Exam";
import type { EventKind } from "@/convex/schema";

export type { EventKind };

export interface KindMeta {
  label: string;
  Icon: ComponentType<{
    size?: number;
    className?: string;
    style?: CSSProperties;
    title?: string;
  }>;
  /** Ink used for dots, header icons and chips — legible on every theme. */
  color: string;
}

export const KIND_META: Record<EventKind, KindMeta> = {
  study: { label: "Study", Icon: Books, color: "#2e7d5b" },
  lesson: { label: "Lesson", Icon: ChalkboardTeacher, color: "#3f6f8f" },
  rest: { label: "Rest", Icon: Coffee, color: "#b08a3e" },
  nap: { label: "Nap", Icon: Bed, color: "#7a3e6d" },
  exam: { label: "Exam", Icon: Exam, color: "#b3261e" },
};

export const KIND_ORDER: EventKind[] = ["study", "lesson", "rest", "nap", "exam"];

/* ---------------------------------------------------------------- dates -- */

/** Local "YYYY-MM-DD" — the key an event's day is stored under. */
export function dayKey(date: Date): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, "0");
  const d = String(date.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

export function keyToDay(key: string): Date {
  const [y, m, d] = key.split("-").map(Number);
  return new Date(y, (m || 1) - 1, d || 1);
}

export function isSameDay(a: Date, b: Date): boolean {
  return dayKey(a) === dayKey(b);
}

/** Midnight of the local day the given instant falls on. */
export function startOfLocalDay(date: Date): Date {
  return new Date(date.getFullYear(), date.getMonth(), date.getDate());
}

export function endOfLocalDay(date: Date): Date {
  const d = startOfLocalDay(date);
  d.setDate(d.getDate() + 1);
  d.setMilliseconds(-1);
  return d;
}

/** The first of the month the calendar should be anchored to right now. */
export function currentMonthAnchor(now = new Date()): Date {
  return new Date(now.getFullYear(), now.getMonth(), 1);
}

export interface MonthGrid {
  /** Weekday initials, Monday first. */
  weekdays: string[];
  /** Rows of seven days; leading/trailing days belong to neighbour months. */
  weeks: { date: Date; inMonth: boolean }[][];
}

/**
 * A Monday-first grid of whole weeks covering the given month. Always six
 * rows (42 cells) so the sheet stays the same size while swiping the year.
 */
export function buildMonthGrid(month: Date): MonthGrid {
  const first = new Date(month.getFullYear(), month.getMonth(), 1);
  const offsetToMonday = (first.getDay() + 6) % 7; // Mon=0 … Sun=6
  const gridStart = new Date(first);
  gridStart.setDate(first.getDate() - offsetToMonday);

  const weeks: MonthGrid["weeks"] = [];
  const cursor = new Date(gridStart);
  let row: MonthGrid["weeks"][number] = [];
  for (let i = 0; i < 42; i++) {
    row.push({
      date: new Date(cursor),
      inMonth: cursor.getMonth() === month.getMonth(),
    });
    if (row.length === 7) {
      weeks.push(row);
      row = [];
    }
    cursor.setDate(cursor.getDate() + 1);
  }
  return { weekdays: ["M", "T", "W", "T", "F", "S", "S"], weeks };
}

/** Epoch range covering every day a grid shows (for one query). */
export function gridRange(grid: MonthGrid): { from: number; to: number } {
  const first = grid.weeks[0][0].date;
  const lastRow = grid.weeks[grid.weeks.length - 1];
  const last = lastRow[lastRow.length - 1].date;
  return { from: first.getTime(), to: endOfLocalDay(last).getTime() };
}

/** "September 2020" — the header above the grid. */
export function monthLabel(month: Date): string {
  return month.toLocaleDateString(undefined, {
    month: "long",
    year: "numeric",
  });
}

/** "Tuesday, 14 October 2026" — the sheet's day heading. */
export function dayHeading(date: Date): string {
  return date.toLocaleDateString(undefined, {
    weekday: "long",
    day: "numeric",
    month: "long",
    year: "numeric",
  });
}

/* ------------------------------------------------------------ reminders -- */

/** Default clock time for all-day reminders — 07:00, as agreed. */
export const DEFAULT_REMINDER_HOUR = 7;

export interface ReminderPreset {
  id: string;
  label: string;
  /** Epoch this preset fires at, given the activity's day + minutes. */
  at: (day: Date, minutes: number) => number;
}

/** Quick chips offered in the sheet; all-day activities get the 07:00 pair. */
export function reminderPresets(allDay: boolean): ReminderPreset[] {
  if (allDay) {
    return [
      {
        id: "same-morning",
        label: "07:00 that morning",
        at: (day) => atHour(day, DEFAULT_REMINDER_HOUR),
      },
      {
        id: "day-before",
        label: "07:00 the day before",
        at: (day) => {
          const d = new Date(day);
          d.setDate(d.getDate() - 1);
          return atHour(d, DEFAULT_REMINDER_HOUR);
        },
      },
    ];
  }
  return [
    { id: "at-start", label: "When it starts", at: (day, m) => atMinutes(day, m) },
    {
      id: "10-min-before",
      label: "10 min before",
      at: (day, m) => atMinutes(day, m) - 10 * 60_000,
    },
    {
      id: "1-hour-before",
      label: "1 hour before",
      at: (day, m) => atMinutes(day, m) - 60 * 60_000,
    },
    {
      id: "1-day-before",
      label: "1 day before",
      at: (day, m) => atMinutes(day, m) - 24 * 60 * 60_000,
    },
  ];
}

function atHour(day: Date, hour: number): number {
  const d = startOfLocalDay(day);
  d.setHours(hour, 0, 0, 0);
  return d.getTime();
}

function atMinutes(day: Date, minutes: number): number {
  return atHour(day, 0) + minutes * 60_000;
}

/** "HH:MM" ⇄ minutes-since-midnight, for the time input. */
export function minutesToTimeInput(minutes: number): string {
  const h = String(Math.floor(minutes / 60)).padStart(2, "0");
  const m = String(minutes % 60).padStart(2, "0");
  return `${h}:${m}`;
}

export function timeInputToMinutes(value: string): number {
  const [h, m] = value.split(":").map(Number);
  if (!Number.isFinite(h) || !Number.isFinite(m)) return 9 * 60;
  return Math.min(23 * 60 + 59, Math.max(0, h * 60 + m));
}

/** "07:00" — 24h keeps the card's tabular calm. */
export function formatClock(date: Date): string {
  return date.toLocaleTimeString(undefined, {
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  });
}

/** "Tue 14 Oct, 07:00" — one reminder line. */
export function reminderLabel(at: number): string {
  const d = new Date(at);
  return (
    d.toLocaleDateString(undefined, {
      weekday: "short",
      day: "numeric",
      month: "short",
    }) + `, ${formatClock(d)}`
  );
}
