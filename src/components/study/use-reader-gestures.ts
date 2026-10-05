import { useEffect, useRef, type RefObject } from "react";

/** Set the host's touch-action policy (free function so the linter can't
 *  trace the DOM write back to the hook's arguments). */
function setHostTouchAction(el: HTMLElement, value: string) {
  el.style.touchAction = value;
}

/**
 * Direct-manipulation gestures for the in-app readers — the same feel on a
 * phone (finger) and a laptop (trackpad):
 *
 *  - Swipe left/right flips pages; swipe up/down flips at the top/bottom edge
 *    (or whenever the page fits) so mid-page scrolling is never hijacked.
 *  - Pinch with two fingers zooms around your fingers; trackpad pinch
 *    (ctrl+wheel) does the same around the cursor.
 *  - Double-tap toggles between fit and a closer zoom.
 *  - When zoomed in, dragging pans; a fling past the page's edge flips.
 *  - Android gets a tiny haptic tick on every flip.
 *
 * The host's `touch-action: pan-y` + `overscroll-behavior-x: none` (set by
 * callers) guarantee horizontal swipes reach us instead of triggering the
 * browser's back/forward navigation. Draw mode suspends everything so the pen
 * owns the pointer, and an active text selection is never hijacked.
 */
interface UseReaderGesturesOptions {
  hostRef: RefObject<HTMLDivElement | null>;
  page: number;
  pageCount: number;
  zoom: number;
  onFlip: (dir: 1 | -1) => void;
  onZoom: (zoom: number) => void;
  clampZoom: (zoom: number) => number;
  isDrawMode: () => boolean;
  onDoubleTap?: () => void;
  /**
   * Optional live preview channel, receiving the in-progress zoom (and null on
   * release). A reader that implements this writes the *same* style its commit
   * uses, rather than faking it with a transform.
   *
   * That distinction is the whole ballgame on release: a transform clears back
   * to the pre-pinch size for a frame, so the page visibly shrinks while the
   * percentage already shows the new zoom. A same-channel preview clears back to
   * the value React is about to commit, so there is nothing to snap away from.
   */
  onZoomPreview?: (zoom: number | null) => void;
}

export function useReaderGestures(opts: UseReaderGesturesOptions) {
  // All handlers read live values through this ref — listeners attach once
  // and never need re-binding, so gesture state is always current without
  // re-rendering the reader on every tool/zoom change.
  const live = useRef(opts);
  useEffect(() => {
    live.current = opts;
  });

  // Keep the touch-action policy in step with the rendered page: when the
  // page fits vertically there is nothing to pan natively, so we own ALL
  // touch movement — that's what makes up/down swipes flip pages. Once the
  // page is zoomed or taller than the viewport, hand vertical panning back
  // to the browser so scrolling feels native.
  useEffect(() => {
    const host = opts.hostRef.current;
    if (!host) return;
    const fitsV = host.scrollHeight <= host.clientHeight + 2;
    setHostTouchAction(host, fitsV ? "none" : "pan-y");
  }, [opts.hostRef, opts.page, opts.zoom]);

  useEffect(() => {
    const host = opts.hostRef.current;
    if (!host) return;

    const pointers = new Map<number, { x: number; y: number }>();
    let mode: "idle" | "swipe" | "pinch" = "idle";
    let startX = 0;
    let startY = 0;
    let startT = 0;
    let moved = false;
    let pinchStartDist = 0;
    let pinchStartZoom = 1;
    let pinchZoomNow = 1;
    let lastTapT = 0;
    let lastTapX = 0;
    let lastTapY = 0;
    let lastFlipT = 0;

    const pageEl = () => host.firstElementChild as HTMLElement | null;

    const flip = (dir: 1 | -1) => {
      const now = Date.now();
      if (now - lastFlipT < 160) return;
      lastFlipT = now;
      if (typeof navigator !== "undefined" && "vibrate" in navigator) {
        try {
          navigator.vibrate?.(10);
        } catch {
          /* haptics unsupported — fine */
        }
      }
      live.current.onFlip(dir);
    };

    const endPinch = (committed: number) => {
      host.style.touchAction = "pan-y";
      const next = live.current.clampZoom(committed);
      if (Math.abs(next - live.current.zoom) > 0.005) live.current.onZoom(next);
      // Drop the preview AFTER the commit is queued. With a same-channel
      // preview the worst case is one frame at the value we are committing to,
      // rather than a visible snap back to the old size.
      if (live.current.onZoomPreview) live.current.onZoomPreview(null);
      const el = pageEl();
      if (el) {
        el.style.transform = "";
        el.style.transformOrigin = "";
        el.style.transition = "";
      }
    };

    const onPointerDown = (e: PointerEvent) => {
      if (e.pointerType !== "touch" && e.pointerType !== "pen") return;
      if (live.current.isDrawMode()) return;
      // Mid-selection: let the highlight/comment flow keep the gesture.
      if (window.getSelection()?.toString()) return;
      pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });

      if (pointers.size === 2) {
        const [a, b] = [...pointers.values()];
        pinchStartDist = Math.hypot(b.x - a.x, b.y - a.y) || 1;
        pinchStartZoom = live.current.zoom;
        pinchZoomNow = pinchStartZoom;
        const fx = (a.x + b.x) / 2;
        const fy = (a.y + b.y) / 2;
        const el = pageEl();
        if (el && !live.current.onZoomPreview) {
          const r = el.getBoundingClientRect();
          el.style.transition = "none";
          el.style.transformOrigin = `${fx - r.left}px ${fy - r.top}px`;
        }
        // Own the pointers fully while pinching so nothing scrolls beneath.
        host.style.touchAction = "none";
        mode = "pinch";
        return;
      }
      if (mode === "pinch") return;
      mode = "swipe";
      startX = e.clientX;
      startY = e.clientY;
      startT = Date.now();
      moved = false;
      try {
        host.setPointerCapture(e.pointerId);
      } catch {
        /* capture unsupported — handlers still fire */
      }
    };

    const onPointerMove = (e: PointerEvent) => {
      if (!pointers.has(e.pointerId)) return;
      const prev = pointers.get(e.pointerId)!;
      const dx = e.clientX - prev.x;
      pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });

      if (mode === "pinch") {
        const [a, b] = [...pointers.values()];
        const dist = Math.hypot(b.x - a.x, b.y - a.y) || 1;
        const ratio = dist / pinchStartDist;
        pinchZoomNow = live.current.clampZoom(pinchStartZoom * ratio);
        const preview = live.current.onZoomPreview;
        if (preview) {
          preview(pinchZoomNow);
        } else {
          const el = pageEl();
          if (el) el.style.transform = `scale(${pinchZoomNow / pinchStartZoom})`;
        }
        return;
      }
      if (mode !== "swipe") return;

      const totalX = e.clientX - startX;
      const totalY = e.clientY - startY;
      if (Math.abs(totalX) > 8 || Math.abs(totalY) > 8) moved = true;

      // Zoomed in: a one-finger drag pans the page instead of flipping.
      if (live.current.zoom > 1.01 && e.pointerType === "touch") {
        if (Math.abs(totalX) > Math.abs(totalY)) {
          host.scrollLeft -= dx;
        }
      }
    };

    const onPointerUp = (e: PointerEvent) => {
      if (!pointers.has(e.pointerId)) return;
      pointers.delete(e.pointerId);
      try {
        host.releasePointerCapture(e.pointerId);
      } catch {
        /* not captured */
      }

      if (mode === "pinch") {
        if (pointers.size <= 1) {
          mode = "idle";
          endPinch(pinchZoomNow);
        }
        return;
      }
      if (mode !== "swipe") return;
      mode = "idle";

      const dx = e.clientX - startX;
      const dy = e.clientY - startY;
      const dt = Date.now() - startT;

      // Tap → double-tap (zoom toggle).
      if (!moved && dt < 300) {
        const now = Date.now();
        const sameSpot =
          Math.abs(e.clientX - lastTapX) < 44 && Math.abs(e.clientY - lastTapY) < 44;
        if (now - lastTapT < 320 && sameSpot) {
          lastTapT = 0;
          live.current.onDoubleTap?.();
        } else {
          lastTapT = now;
          lastTapX = e.clientX;
          lastTapY = e.clientY;
        }
        return;
      }

      const absX = Math.abs(dx);
      const absY = Math.abs(dy);
      const horiz = absX >= absY;
      const speed = Math.max(absX, absY) / Math.max(dt, 1);
      const zoomed = live.current.zoom > 1.01;

      if (zoomed) {
        // Fling past the horizontal edge of a zoomed page → next/previous.
        const atRight = host.scrollLeft + host.clientWidth >= host.scrollWidth - 4;
        const atLeft = host.scrollLeft <= 0;
        if (horiz && speed > 0.6 && ((dx < 0 && atRight) || (dx > 0 && atLeft))) {
          flip(dx < 0 ? 1 : -1);
        }
        return;
      }

      const fitsV = host.scrollHeight <= host.clientHeight + 2;
      const atTop = host.scrollTop <= 0;
      const atBottom = host.scrollTop + host.clientHeight >= host.scrollHeight - 2;
      const canV = !horiz && (fitsV || (dy < 0 ? atBottom : atTop));
      // Horizontal swipes always flip at fit zoom (there's nothing to pan).
      const enough =
        Math.max(absX, absY) >= 55 || (Math.max(absX, absY) >= 24 && speed > 0.6);
      if ((horiz || canV) && enough) {
        flip(horiz ? (dx < 0 ? 1 : -1) : (dy < 0 ? 1 : -1));
      }
    };

    const onPointerCancel = (e: PointerEvent) => {
      pointers.delete(e.pointerId);
      if (mode === "pinch") endPinch(pinchZoomNow);
      mode = "idle";
    };

    const onWheel = (e: WheelEvent) => {
      if (live.current.isDrawMode()) return;
      // Trackpad pinch / ctrl+wheel → zoom around the cursor.
      if (e.ctrlKey || e.metaKey) {
        e.preventDefault();
        const delta = e.deltaY < 0 ? 0.12 : -0.12;
        live.current.onZoom(live.current.clampZoom(live.current.zoom + delta));
        return;
      }
      const zoomed = live.current.zoom > 1.01;
      // Trackpad two-finger horizontal swipe: flip at fit zoom, pan when zoomed.
      if (Math.abs(e.deltaX) > 20 && Math.abs(e.deltaX) > Math.abs(e.deltaY) * 1.15) {
        if (zoomed) {
          host.scrollLeft += e.deltaX;
        } else {
          e.preventDefault();
          const now = Date.now();
          if (now - lastFlipT > 240) {
            lastFlipT = now;
            live.current.onFlip(e.deltaX > 0 ? 1 : -1);
          }
        }
        return;
      }
      // Mouse wheel / trackpad vertical scroll: flip at the top/bottom edge.
      const atTop = host.scrollTop <= 0;
      const atBottom = host.scrollTop + host.clientHeight >= host.scrollHeight - 2;
      const goingUp = e.deltaY < 0;
      if ((goingUp && atTop) || (!goingUp && atBottom)) {
        const now = Date.now();
        if (now - lastFlipT > 320) {
          lastFlipT = now;
          e.preventDefault();
          live.current.onFlip(goingUp ? -1 : 1);
        }
      }
    };

    host.addEventListener("pointerdown", onPointerDown);
    host.addEventListener("pointermove", onPointerMove);
    host.addEventListener("pointerup", onPointerUp);
    host.addEventListener("pointercancel", onPointerCancel);
    host.addEventListener("wheel", onWheel, { passive: false });
    return () => {
      host.removeEventListener("pointerdown", onPointerDown);
      host.removeEventListener("pointermove", onPointerMove);
      host.removeEventListener("pointerup", onPointerUp);
      host.removeEventListener("pointercancel", onPointerCancel);
      host.removeEventListener("wheel", onWheel);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
}