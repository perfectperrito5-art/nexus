import { AnimatePresence, motion } from "framer-motion";
import { useEffect, useRef, useState } from "react";
import { cn } from "@/lib/utils";

/**
 * Rotating placeholder text for search inputs. Cycles through the supplied
 * lines with a soft vertical slide, pauses while the tab is hidden, and
 * never rotates on its own under prefers-reduced-motion.
 */
export function RotatingPlaceholder({
  placeholders,
  className,
  intervalMs = 3600,
}: {
  placeholders: string[];
  className?: string;
  intervalMs?: number;
}) {
  const [index, setIndex] = useState(0);
  const timerRef = useRef<ReturnType<typeof setInterval> | null>(null);

  useEffect(() => {
    if (placeholders.length <= 1) return;
    // Respect reduced motion: show the first line, never cycle.
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;

    const start = () => {
      timerRef.current = setInterval(
        () => setIndex((i) => (i + 1) % placeholders.length),
        intervalMs,
      );
    };
    const stop = () => {
      if (timerRef.current) clearInterval(timerRef.current);
      timerRef.current = null;
    };
    const onVisibility = () => {
      document.visibilityState === "visible" ? start() : stop();
    };

    start();
    document.addEventListener("visibilitychange", onVisibility);
    return () => {
      stop();
      document.removeEventListener("visibilitychange", onVisibility);
    };
  }, [placeholders.length, intervalMs]);

  const line = placeholders[index % Math.max(placeholders.length, 1)] ?? "";

  return (
    <span className={cn("text-sm text-muted-foreground", className)} aria-hidden>
      <AnimatePresence mode="wait" initial={false}>
        <motion.span
          key={index}
          initial={{ y: 8, opacity: 0 }}
          animate={{ y: 0, opacity: 1 }}
          exit={{ y: -10, opacity: 0 }}
          transition={{ duration: 0.25, ease: "easeOut" }}
          className="block truncate"
        >
          {line}
        </motion.span>
      </AnimatePresence>
    </span>
  );
}
