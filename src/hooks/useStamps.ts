import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { prefersReducedMotion } from "@/lib/motion";
import type { Stamp } from "@/lib/stamps";

/**
 * Stamps earned since the member last looked at the back of their card play
 * a short "stamp down" the first time the back is shown, then the seen count
 * is written back so it does not replay on the next visit.
 *
 * There is no `stampsSeen` column on the backend yet, so the count lives on
 * this device (`localStorage`); swapping in a Convex field later only means
 * replacing the two readers/writers below.
 */
const KEY_PREFIX = "nexus:stamps-seen:";

function readSeen(key: string | null): number {
  if (!key) return 0;
  try {
    const raw = window.localStorage.getItem(key);
    const n = raw === null ? 0 : Number(raw);
    return Number.isFinite(n) && n > 0 ? Math.floor(n) : 0;
  } catch {
    return 0;
  }
}

function writeSeen(key: string | null, value: number) {
  if (!key) return;
  try {
    window.localStorage.setItem(key, String(value));
  } catch {
    // storage is best-effort; the animation just replays next visit
  }
}

export function useStamps(
  stamps: readonly Stamp[],
  userId: string | null | undefined,
  /** True while the back face of the card is the one being shown. */
  backVisible: boolean,
) {
  const key = userId ? `${KEY_PREFIX}${userId}` : null;
  const [seen, setSeen] = useState<number | null>(null);
  /** Ids currently playing the stamp-down animation. */
  const [animating, setAnimating] = useState<string[]>([]);
  const stampsRef = useRef(stamps);
  stampsRef.current = stamps;

  // Read the device's seen count once for this user.
  useEffect(() => {
    setSeen(readSeen(key));
  }, [key]);

  const unseen = useMemo(() => {
    if (seen === null) return [];
    return stamps.slice(Math.min(seen, stamps.length)).map((s) => s.id);
  }, [seen, stamps]);

  const markSeen = useCallback(() => {
    const total = stampsRef.current.length;
    setSeen(total);
    writeSeen(key, total);
  }, [key]);

  // First time the back is shown in this visit: play every new stamp, then
  // remember that this member has now seen them.
  const [armed, setArmed] = useState(false);
  useEffect(() => {
    if (backVisible && seen !== null && !armed) {
      setArmed(true);
      if (seen >= stamps.length) return; // nothing new to announce
      const ids = stamps.slice(seen).map((s) => s.id);
      if (prefersReducedMotion()) {
        markSeen();
        return;
      }
      setAnimating(ids);
      const duration = 350 + ids.length * 120 + 60;
      const timer = window.setTimeout(() => {
        setAnimating([]);
        markSeen();
      }, duration);
      return () => window.clearTimeout(timer);
    }
    if (!backVisible) setArmed(false);
    return undefined;
  }, [backVisible, seen, armed, stamps, markSeen]);

  return { animating };
}
