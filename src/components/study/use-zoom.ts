import { useCallback, useEffect, useRef, useState } from "react";

/**
 * One zoom model for every reader — PDF, image, text and Word all share these
 * bounds, these steps and this easing.
 *
 * The bounds are deliberately wide. A student reading a 12pt Word document on
 * a phone has to get well past "fit width" to actually read it, and a low
 * ceiling is exactly what makes a reader feel like it is refusing to cooperate.
 *
 * The steps are small and the doubling is smooth because the two things that
 * felt "not soft" were both granularity problems: a 0.15 jump per button press
 * is a visible lurch, and a scale that stops dead at the clamp looks broken
 * rather than bounded.
 */
export const MIN_ZOOM = 0.5;
export const MAX_ZOOM = 5;

/** Button / keyboard nudge. Small enough to read as continuous. */
export const ZOOM_STEP = 0.1;

/** Double-tap target — a real "get closer" rather than a token nudge. */
export const DOUBLE_TAP_ZOOM = 2;

/** Rounded to 1/50 so the value never churns on a sub-pixel jitter. */
export function clampZoom(z: number): number {
  if (!Number.isFinite(z)) return 1;
  return Math.min(MAX_ZOOM, Math.max(MIN_ZOOM, Math.round(z * 50) / 50));
}

export function zoomToward(current: number, dir: 1 | -1): number {
  return clampZoom(current + dir * ZOOM_STEP);
}

/** True when the reader is meaningfully off its fit baseline. */
export function isZoomedIn(z: number): boolean {
  return z > 1.01;
}

export function useZoomState() {
  const [zoom, setZoom] = useState(1);
  // A zoom that lands on a page flip reads as a glitch, so the change is
  // eased — but only when the user asked for it via a control. A pinch already
  // tracks the fingers and must stay un-eased, so it writes `raw`.
  const [eased, setEased] = useState(true);
  const rawTimer = useRef<number | null>(null);

  const setRaw = useCallback((z: number) => {
    setEased(false);
    setZoom(clampZoom(z));
  }, []);

  const setSmooth = useCallback((z: number) => {
    setEased(true);
    setZoom(clampZoom(z));
  }, []);

  // Re-arm easing once the direct-manipulation gesture has settled.
  useEffect(() => {
    if (eased) return;
    if (rawTimer.current !== null) window.clearTimeout(rawTimer.current);
    rawTimer.current = window.setTimeout(() => setEased(true), 260);
    return () => {
      if (rawTimer.current !== null) window.clearTimeout(rawTimer.current);
    };
  }, [eased, zoom]);

  const reset = useCallback(() => setSmooth(1), [setSmooth]);
  const step = useCallback(
    (dir: 1 | -1) => setSmooth(zoomToward(zoom, dir)),
    [zoom, setSmooth],
  );

  return {
    zoom,
    setZoom: setSmooth,
    setZoomRaw: setRaw,
    isEased: eased,
    zoomIn: () => step(1),
    zoomOut: () => step(-1),
    reset,
    toggle: () => setSmooth(isZoomedIn(zoom) ? 1 : DOUBLE_TAP_ZOOM),
  };
}

export type UseZoom = ReturnType<typeof useZoomState>;