import { useEffect, useMemo, useState } from "react";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import { CaretLeft } from "@phosphor-icons/react/dist/csr/CaretLeft";
import { CaretRight } from "@phosphor-icons/react/dist/csr/CaretRight";
import { usePersistentQuery } from "@/hooks/use-persistent-query";
import { api } from "@/convex/_generated/api";
import {
  KIND_META,
  KIND_ORDER,
  buildMonthGrid,
  currentMonthAnchor,
  dayKey,
  gridRange,
  isSameDay,
  monthLabel,
  type EventKind,
} from "@/lib/calendar";
import { ActivitySheet } from "./ActivitySheet";
import { cn } from "@/lib/utils";

/**
 * The back of the library card: the member's personal month calendar.
 *
 * A six-row Monday-first grid of the tapped month, dots under the dates
 * that hold activities, the activity kinds present this month printed as
 * bare icons in the header. Swiping (finger or mouse) steps the month;
 * tapping the month+year opens a quiet month picker; the view rides the
 * real clock, so a month left open rolls over by itself when the real
 * month changes. Tapping a date raises the activity sheet.
 *
 * All colour comes from the card's own `--card-*` ink tokens.
 */

function addMonths(month: Date, n: number): Date {
  return new Date(month.getFullYear(), month.getMonth() + n, 1);
}

const MONTH_ABBRS = [
  "Jan", "Feb", "Mar", "Apr", "May", "Jun",
  "Jul", "Aug", "Sep", "Oct", "Nov", "Dec",
];

/** At most three dots per date keeps the cell calm on busy days. */
const MAX_DOTS = 3;

export function CardCalendar() {
  const reduce = useReducedMotion();

  // The wall clock, kept warm so an open month rolls over by itself.
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    const tick = () => setNow(new Date());
    const id = window.setInterval(tick, 30_000);
    const onFocus = () => tick();
    window.addEventListener("visibilitychange", onFocus);
    window.addEventListener("focus", onFocus);
    return () => {
      window.clearInterval(id);
      window.removeEventListener("visibilitychange", onFocus);
      window.removeEventListener("focus", onFocus);
    };
  }, []);
  const current = currentMonthAnchor(now);

  // Months away from "now": 0 follows the real month automatically.
  const [offset, setOffset] = useState(0);
  const month = addMonths(current, offset);
  const monthKey = `${month.getFullYear()}-${month.getMonth()}`;

  const [pickerOpen, setPickerOpen] = useState(false);
  const [pickerYear, setPickerYear] = useState(() => month.getFullYear());
  const [selected, setSelected] = useState<Date | null>(null);

  const grid = useMemo(() => buildMonthGrid(month), [monthKey]); // eslint-disable-line react-hooks/exhaustive-deps
  const range = useMemo(() => gridRange(grid), [grid]);
  const events =
    usePersistentQuery(api.events.list, range, "calendar:events") ?? [];

  const byDay = useMemo(() => {
    const map = new Map<string, EventKind[]>();
    for (const ev of events) {
      const list = map.get(ev.day) ?? [];
      if (!list.includes(ev.kind)) list.push(ev.kind);
      map.set(ev.day, list);
    }
    return map;
  }, [events]);

  const monthKinds = useMemo(() => {
    const seen = new Set<EventKind>();
    for (const kinds of byDay.values()) for (const k of kinds) seen.add(k);
    return KIND_ORDER.filter((k) => seen.has(k));
  }, [byDay]);

  const step = (dir: 1 | -1) => setOffset((o) => o + dir);

  const pickMonth = (monthIndex: number) => {
    setOffset((pickerYear - current.getFullYear()) * 12 + (monthIndex - current.getMonth()));
    setPickerOpen(false);
  };

  return (
    <div className="flex h-full min-h-0 flex-col gap-2.5">
      {/* -------- Header: Personal / Calendar + the month's kind icons -------- */}
      <header className="flex items-start justify-between gap-3">
        <div className="leading-tight">
          <p className="annotation lc-dim text-[10px]">Personal</p>
          <p className="font-serif text-xl font-bold">Calendar</p>
        </div>
        {/* Bare icons — the kinds of activity this month holds. */}
        <div className="flex items-center gap-2 pt-1" aria-hidden>
          {monthKinds.map((kind) => {
            const { Icon, color, label } = KIND_META[kind];
            return <Icon key={kind} size={15} className="opacity-80" style={{ color } as React.CSSProperties} title={label} />;
          })}
        </div>
      </header>

      {/* -------- Month + year: taps the picker, arrows step, swipe works -------- */}
      <div className="flex items-center justify-center gap-1">
        <button
          type="button"
          onClick={() => step(-1)}
          className="lc-nav hidden sm:inline-flex"
          aria-label="Previous month"
        >
          <CaretLeft size={12} weight="bold" />
        </button>

        <button
          type="button"
          onClick={() => {
            setPickerYear(month.getFullYear());
            setPickerOpen((v) => !v);
          }}
          aria-expanded={pickerOpen}
          className="rounded-full px-3 py-1 font-serif text-sm font-bold tracking-wide transition-colors hover:bg-[color-mix(in_srgb,var(--card-ink)_8%,transparent)] focus-visible:outline-2 focus-visible:outline-[var(--card-stamp)]"
        >
          {monthLabel(month)}
        </button>

        <button
          type="button"
          onClick={() => step(1)}
          className="lc-nav hidden sm:inline-flex"
          aria-label="Next month"
        >
          <CaretRight size={12} weight="bold" />
        </button>
      </div>

      {/* -------- Grid or picker -------- */}
      <div className="relative min-h-0 flex-1 touch-pan-y select-none">
        <AnimatePresence initial={false} mode="wait">
          {pickerOpen ? (
            <motion.div
              key="picker"
              initial={reduce ? false : { opacity: 0, y: 6 }}
              animate={{ opacity: 1, y: 0 }}
              exit={reduce ? undefined : { opacity: 0, y: -6 }}
              transition={{ duration: 0.18 }}
              className="flex h-full flex-col items-center justify-center gap-3"
            >
              <div className="flex items-center gap-3">
                <button
                  type="button"
                  onClick={() => setPickerYear((y) => y - 1)}
                  className="lc-nav"
                  aria-label="Previous year"
                >
                  <CaretLeft size={12} weight="bold" />
                </button>
                <span className="font-serif text-sm font-bold tabular-nums">
                  {pickerYear}
                </span>
                <button
                  type="button"
                  onClick={() => setPickerYear((y) => y + 1)}
                  className="lc-nav"
                  aria-label="Next year"
                >
                  <CaretRight size={12} weight="bold" />
                </button>
              </div>
              <div className="grid w-full max-w-[19rem] grid-cols-4 gap-1.5">
                {MONTH_ABBRS.map((abbr, i) => {
                  const active =
                    offset ===
                    (pickerYear - current.getFullYear()) * 12 + (i - current.getMonth());
                  return (
                    <button
                      key={abbr}
                      type="button"
                      onClick={() => pickMonth(i)}
                      aria-pressed={active}
                      className={cn(
                        "lc-month rounded-full py-1.5 text-xs font-medium transition-colors",
                        active && "lc-month--active",
                      )}
                    >
                      {abbr}
                    </button>
                  );
                })}
              </div>
              <button
                type="button"
                onClick={() => {
                  setOffset(0);
                  setPickerOpen(false);
                }}
                className="annotation text-[11px] lc-dim underline-offset-2 hover:underline"
              >
                back to today
              </button>
            </motion.div>
          ) : (
            <motion.div
              key={monthKey}
              drag={reduce ? false : "x"}
              dragConstraints={{ left: 0, right: 0 }}
              dragElastic={0.08}
              dragMomentum={false}
              onDragEnd={(_, info) => {
                if (info.offset.x < -48) step(1);
                else if (info.offset.x > 48) step(-1);
              }}
              initial={reduce ? false : { opacity: 0, x: 24 }}
              animate={{ opacity: 1, x: 0 }}
              exit={reduce ? undefined : { opacity: 0, x: -24 }}
              transition={{ duration: 0.22, ease: [0.22, 1, 0.36, 1] }}
              className="grid h-full grid-rows-[auto_auto_1fr] gap-1"
            >
              {/* Weekday initials, Monday first */}
              <div className="grid grid-cols-7">
                {grid.weekdays.map((w, i) => (
                  <span
                    key={`${w}-${i}`}
                    className="text-center text-[9px] font-bold tracking-[0.18em] uppercase lc-dim"
                  >
                    {w}
                  </span>
                ))}
              </div>

              {/* Six steady rows of dates */}
              <div className="grid grid-cols-7 content-start gap-y-1">
                {grid.weeks.flat().map(({ date, inMonth }) => {
                  const key = dayKey(date);
                  const kinds = byDay.get(key);
                  const today = isSameDay(date, now);
                  const isSel = selected !== null && isSameDay(date, selected);
                  return (
                    <button
                      key={key}
                      type="button"
                      onClick={() => setSelected(date)}
                      aria-label={date.toLocaleDateString(undefined, {
                        weekday: "long", day: "numeric", month: "long", year: "numeric",
                      })}
                      className={cn(
                        "lc-day mx-auto",
                        !inMonth && "opacity-40",
                        isSel && "lc-day--selected",
                      )}
                      data-today={today || undefined}
                    >
                      <span className="leading-none tabular-nums">
                        {date.getDate()}
                      </span>
                      <span className="mt-[3px] flex h-[3px] items-center gap-[3px]">
                        {kinds?.slice(0, MAX_DOTS).map((kind) => (
                          <span
                            key={kind}
                            className="lc-dot"
                            style={{ background: KIND_META[kind].color }}
                          />
                        ))}
                      </span>
                    </button>
                  );
                })}
              </div>
            </motion.div>
          )}
        </AnimatePresence>
      </div>

      {/* The sheet: a half-height bottom sheet on phones, a dialog on desktop. */}
      <ActivitySheet day={selected} onClose={() => setSelected(null)} />
    </div>
  );
}
