import { getSafeErrorMessage } from "@/lib/errors";
import { useEffect, useMemo, useState } from "react";
import { useMutation, useQuery } from "convex/react";
import { toast } from "sonner";
import { PencilSimple } from "@phosphor-icons/react/dist/csr/PencilSimple";
import { Plus } from "@phosphor-icons/react/dist/csr/Plus";
import { Trash } from "@phosphor-icons/react/dist/csr/Trash";
import { X } from "@phosphor-icons/react/dist/csr/X";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  Drawer,
  DrawerContent,
  DrawerHeader,
  DrawerTitle,
} from "@/components/ui/drawer";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { useIsMobile } from "@/hooks/use-mobile";
import { useOnline } from "@/hooks/use-online";
import { api } from "@/convex/_generated/api";
import type { Id } from "@/convex/_generated/dataModel";
import {
  KIND_META,
  KIND_ORDER,
  dayKey,
  dayHeading,
  formatClock,
  minutesToTimeInput,
  reminderLabel,
  reminderPresets,
  startOfLocalDay,
  timeInputToMinutes,
  type EventKind,
} from "@/lib/calendar";
import { cn } from "@/lib/utils";

/**
 * The container that rises when a date is tapped: a half-height bottom
 * sheet on phones, a centred dialog on desktop. It lists that day's
 * activities and flips into a form to add or edit one — title, kind icon,
 * an optional clock time, and any number of reminders (quick chips plus
 * custom times) that arrive as live notifications.
 */

interface Draft {
  id: Id<"events"> | null;
  title: string;
  kind: EventKind;
  allDay: boolean;
  /** "HH:MM" — only meaningful when !allDay. */
  time: string;
  /** Epoch ms of every reminder, sorted ascending. */
  reminders: number[];
}

const MAX_TITLE = 80;
const MAX_REMINDERS = 8;

export function ActivitySheet({
  day,
  onClose,
}: {
  /** The tapped local day, or null while the sheet is closed. */
  day: Date | null;
  onClose: () => void;
}) {
  const isMobile = useIsMobile();
  const open = day !== null;

  if (isMobile) {
    return (
      <Drawer open={open} onOpenChange={(v) => { if (!v) onClose(); }}>
        <DrawerContent className="max-h-[52dvh]">
          {day && <SheetBody day={day} onClose={onClose} />}
        </DrawerContent>
      </Drawer>
    );
  }
  return (
    <Dialog open={open} onOpenChange={(v) => { if (!v) onClose(); }}>
      <DialogContent className="sm:max-w-md">
        {day && <SheetBody day={day} onClose={onClose} />}
      </DialogContent>
    </Dialog>
  );
}

/* ------------------------------------------------------------------ body -- */

function SheetBody({ day, onClose }: { day: Date; onClose: () => void }) {
  const online = useOnline();
  const key = dayKey(day);
  const all = useQuery(api.events.list, {
    from: startOfLocalDay(day).getTime(),
    to: startOfLocalDay(day).getTime() + 24 * 60 * 60 * 1000 - 1,
  });
  const remove = useMutation(api.events.remove);

  const [draft, setDraft] = useState<Draft | null>(null);

  // A fresh tap always starts on the day's list, never the open form.
  useEffect(() => {
    setDraft(null);
  }, [key]);

  const events = useMemo(
    () => (all ?? []).filter((e) => e.day === key),
    [all, key],
  );

  const startCreate = () =>
    setDraft({
      id: null,
      title: "",
      kind: "study",
      allDay: true,
      time: "07:00",
      reminders: reminderPresets(true).map((p) => p.at(day, 7 * 60)),
    });

  const startEdit = (id: Id<"events">) => {
    const ev = events.find((e) => e._id === id);
    if (!ev) return;
    setDraft({
      id: ev._id,
      title: ev.title,
      kind: ev.kind,
      allDay: ev.allDay,
      time: minutesToTimeInput(
        Math.floor(((ev.startsAt - startOfLocalDay(day).getTime()) / 60_000)),
      ),
      reminders: ev.reminders.map((r) => r.at),
    });
  };

  const onDelete = async (id: Id<"events">) => {
    if (!online) {
      toast.error("You're offline", { description: "Deleting waits for a connection." });
      return;
    }
    try {
      await remove({ id });
      toast.success("Activity deleted");
    } catch (err) {
      toast.error(getSafeErrorMessage(err, "Nexus couldn't delete that activity. Please try again."));
    }
  };

  return (
    <div className="flex min-h-0 flex-1 flex-col overflow-hidden px-4 pb-5 sm:px-6">
      <DrawerHeader className="px-0 pb-3 pt-4 text-left">
        <DrawerTitle className="font-serif text-lg font-bold">
          {dayHeading(day)}
        </DrawerTitle>
      </DrawerHeader>

      {draft ? (
        <ActivityForm
          day={day}
          draft={draft}
          setDraft={setDraft}
          onClose={onClose}
        />
      ) : (
        <div className="min-h-0 flex-1 overflow-y-auto">
          {events.length === 0 ? (
            <p className="py-6 text-center text-sm text-muted-foreground">
              Nothing planned — a clear day.
            </p>
          ) : (
            <ul className="space-y-2">
              {events.map((ev) => {
                const { Icon, color, label } = KIND_META[ev.kind];
                return (
                  <li
                    key={ev._id}
                    className="flex items-center gap-3 rounded-xl border bg-card px-3 py-2.5"
                  >
                    <Icon size={18} style={{ color } as React.CSSProperties} />
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-sm font-medium">{ev.title}</p>
                      <p className="text-xs text-muted-foreground">
                        {label}
                        {ev.allDay
                          ? " · all day"
                          : ` · ${formatClock(new Date(ev.startsAt))}`}
                        {ev.reminders.length > 0 &&
                          ` · ${ev.reminders.length} reminder${ev.reminders.length > 1 ? "s" : ""}`}
                      </p>
                    </div>
                    <Button
                      variant="ghost"
                      size="icon-sm"
                      aria-label={`Edit ${ev.title}`}
                      onClick={() => startEdit(ev._id)}
                    >
                      <PencilSimple />
                    </Button>
                    <Button
                      variant="ghost"
                      size="icon-sm"
                      aria-label={`Delete ${ev.title}`}
                      onClick={() => void onDelete(ev._id)}
                    >
                      <Trash />
                    </Button>
                  </li>
                );
              })}
            </ul>
          )}

          <Button className="mt-4 w-full" onClick={startCreate} disabled={!online}>
            <Plus className="mr-1 size-4" />
            Add activity
          </Button>
        </div>
      )}
    </div>
  );
}

/* ------------------------------------------------------------------ form -- */

function ActivityForm({
  day,
  draft,
  setDraft,
  onClose,
}: {
  day: Date;
  draft: Draft;
  setDraft: (d: Draft | null) => void;
  onClose: () => void;
}) {
  const online = useOnline();
  const create = useMutation(api.events.create);
  const update = useMutation(api.events.update);
  const [saving, setSaving] = useState(false);

  const [customAt, setCustomAt] = useState<number | null>(null);
  const presets = useMemo(() => reminderPresets(draft.allDay), [draft.allDay]);

  const minutes = timeInputToMinutes(draft.time);
  const presetOn = (id: string) => {
    const p = presets.find((x) => x.id === id);
    if (!p) return false;
    const at = p.at(day, minutes);
    return draft.reminders.some((r) => Math.abs(r - at) < 60_000);
  };

  const togglePreset = (id: string) => {
    const p = presets.find((x) => x.id === id);
    if (!p) return;
    const at = p.at(day, minutes);
    const has = draft.reminders.some((r) => Math.abs(r - at) < 60_000);
    const next = has
      ? draft.reminders.filter((r) => Math.abs(r - at) >= 60_000)
      : [...draft.reminders, at].sort((a, b) => a - b).slice(0, MAX_REMINDERS);
    setDraft({ ...draft, reminders: next });
  };

  const switchTime = (timed: boolean) => {
    if (!timed) {
      setDraft({
        ...draft,
        allDay: true,
        reminders: reminderPresets(true).map((p) => p.at(day, 7 * 60)),
      });
      return;
    }
    setDraft({
      ...draft,
      allDay: false,
      reminders: reminderPresets(false).map((p) => p.at(day, minutes)),
    });
  };

  const addCustom = () => {
    if (customAt === null) return;
    if (draft.reminders.length >= MAX_REMINDERS) {
      toast.error(`Up to ${MAX_REMINDERS} reminders`);
      return;
    }
    if (!draft.reminders.includes(customAt)) {
      setDraft({
        ...draft,
        reminders: [...draft.reminders, customAt].sort((a, b) => a - b),
      });
    }
    setCustomAt(null);
  };

  const dropReminder = (at: number) =>
    setDraft({ ...draft, reminders: draft.reminders.filter((r) => r !== at) });

  const onSave = async () => {
    if (!online) {
      toast.error("You're offline", { description: "Saving waits for a connection." });
      return;
    }
    const title = draft.title.trim();
    if (!title) {
      toast.error("Give the activity a name");
      return;
    }
    const startsAt = draft.allDay
      ? startOfLocalDay(day).getTime()
      : startOfLocalDay(day).getTime() + minutes * 60_000;

    setSaving(true);
    try {
      if (draft.id) {
        await update({
          id: draft.id,
          title,
          kind: draft.kind,
          day: dayKey(day),
          startsAt,
          allDay: draft.allDay,
          reminders: draft.reminders.map((at) => ({ at })),
        });
        toast.success("Activity updated");
      } else {
        await create({
          title,
          kind: draft.kind,
          day: dayKey(day),
          startsAt,
          allDay: draft.allDay,
          reminders: draft.reminders.map((at) => ({ at })),
        });
        toast.success("Activity added");
      }
      onClose();
    } catch (err) {
      toast.error(getSafeErrorMessage(err, "Nexus couldn't save that activity. Please try again."));
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="min-h-0 flex-1 space-y-4 overflow-y-auto pr-1">
      {/* Title */}
      <div className="space-y-1.5">
        <Label htmlFor="ac-title">Activity</Label>
        <Input
          id="ac-title"
          value={draft.title}
          onChange={(e) => setDraft({ ...draft, title: e.target.value })}
          maxLength={MAX_TITLE}
          placeholder="e.g. CSC2201 revision"
          autoFocus
        />
      </div>

      {/* Kind */}
      <div className="space-y-1.5">
        <span className="text-sm font-medium">Icon</span>
        <div className="flex flex-wrap gap-2">
          {KIND_ORDER.map((kind) => {
            const { Icon, color, label } = KIND_META[kind];
            const active = draft.kind === kind;
            return (
              <button
                key={kind}
                type="button"
                aria-pressed={active}
                onClick={() => setDraft({ ...draft, kind })}
                className={cn(
                  "flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-xs font-medium transition-colors",
                  active
                    ? "border-primary bg-primary/10 text-primary"
                    : "text-muted-foreground hover:bg-accent hover:text-foreground",
                )}
              >
                <Icon size={14} style={active ? undefined : { color } as React.CSSProperties} />
                {label}
              </button>
            );
          })}
        </div>
      </div>

      {/* Time */}
      <div className="flex items-center justify-between gap-4 rounded-xl border bg-card px-3 py-2.5">
        <div>
          <p className="text-sm font-medium">Time of day</p>
          <p className="text-xs text-muted-foreground">
            {draft.allDay ? "All day" : "At a set hour"}
          </p>
        </div>
        <div className="flex items-center gap-3">
          {!draft.allDay && (
            <Input
              type="time"
              value={draft.time}
              onChange={(e) =>
                setDraft({ ...draft, time: e.target.value || "07:00" })
              }
              className="w-28"
              aria-label="Start time"
            />
          )}
          <Switch
            checked={!draft.allDay}
            onCheckedChange={(v) => switchTime(v)}
            aria-label="Set a time"
          />
        </div>
      </div>

      {/* Reminders */}
      <div className="space-y-2">
        <div className="flex items-baseline justify-between gap-3">
          <span className="text-sm font-medium">Reminders</span>
          <span className="text-xs text-muted-foreground">
            {draft.reminders.length} of {MAX_REMINDERS}
          </span>
        </div>

        <div className="flex flex-wrap gap-2">
          {presets.map((p) => (
            <button
              key={p.id}
              type="button"
              aria-pressed={presetOn(p.id)}
              onClick={() => togglePreset(p.id)}
              className={cn(
                "rounded-full border px-3 py-1 text-xs transition-colors",
                presetOn(p.id)
                  ? "border-primary bg-primary/10 font-semibold text-primary"
                  : "text-muted-foreground hover:bg-accent hover:text-foreground",
              )}
            >
              {p.label}
            </button>
          ))}
        </div>

        {draft.reminders.length > 0 && (
          <ul className="space-y-1">
            {draft.reminders.map((at) => (
              <li
                key={at}
                className="flex items-center justify-between gap-2 text-xs text-muted-foreground"
              >
                <span>{reminderLabel(at)}</span>
                <button
                  type="button"
                  onClick={() => dropReminder(at)}
                  aria-label={`Remove reminder at ${reminderLabel(at)}`}
                  className="rounded-full p-1 transition-colors hover:bg-accent hover:text-foreground"
                >
                  <X size={11} />
                </button>
              </li>
            ))}
          </ul>
        )}

        <div className="flex items-center gap-2">
          <Input
            type="datetime-local"
            value={
              customAt !== null
                ? new Date(customAt - new Date(customAt).getTimezoneOffset() * 60_000)
                    .toISOString()
                    .slice(0, 16)
                : ""
            }
            onChange={(e) =>
              setCustomAt(e.target.value ? new Date(e.target.value).getTime() : null)
            }
            className="w-56 text-xs"
            aria-label="Custom reminder time"
          />
          <Button
            variant="outline"
            size="sm"
            onClick={addCustom}
            disabled={customAt === null}
          >
            Add
          </Button>
        </div>
      </div>

      {/* Actions */}
      <div className="flex items-center justify-end gap-2 border-t pt-3">
        <Button variant="ghost" onClick={() => setDraft(null)}>
          Cancel
        </Button>
        <Button onClick={() => void onSave()} disabled={saving || !online}>
          {saving ? "Saving…" : draft.id ? "Save changes" : "Add activity"}
        </Button>
      </div>
      {!online && (
        <p className="text-right text-xs text-muted-foreground">
          You're offline — saving waits for a connection.
        </p>
      )}
    </div>
  );
}
