import { AnimatePresence, motion } from "framer-motion";
import { ArrowRight } from "@phosphor-icons/react/dist/csr/ArrowRight";
import { useCallback, useEffect, useRef, useState } from "react";
import { cn } from "@/lib/utils";

type Particle = { x: number; y: number; r: number; color: string };

/**
 * Search field with rotating placeholders. On Enter the typed text is drawn to
 * a canvas and scattered into pixels — a "vanishing" submit — then the search
 * runs. The rotation pauses while the tab is hidden.
 */
export function PlaceholdersAndVanishInput({
  placeholders,
  onSubmit,
  className,
  inputClassName,
}: {
  placeholders: string[];
  onSubmit: (value: string) => void;
  className?: string;
  inputClassName?: string;
}) {
  const [currentPlaceholder, setCurrentPlaceholder] = useState(0);
  const [value, setValue] = useState("");
  const [animating, setAnimating] = useState(false);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const particlesRef = useRef<Particle[]>([]);
  const inputRef = useRef<HTMLInputElement>(null);
  const intervalRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const frameRef = useRef<number | null>(null);

  // Rotate the placeholders, but never while the tab is in the background.
  useEffect(() => {
    const start = () => {
      intervalRef.current = setInterval(
        () => setCurrentPlaceholder((p) => (p + 1) % placeholders.length),
        3200,
      );
    };
    const stop = () => {
      if (intervalRef.current) clearInterval(intervalRef.current);
      intervalRef.current = null;
    };
    const onVisibility = () => {
      if (document.visibilityState === "visible") start();
      else stop();
    };

    start();
    document.addEventListener("visibilitychange", onVisibility);
    return () => {
      stop();
      if (frameRef.current) cancelAnimationFrame(frameRef.current);
      document.removeEventListener("visibilitychange", onVisibility);
    };
  }, [placeholders.length]);

  /** Rasterise the current text so it can be scattered as pixels. */
  const draw = useCallback(() => {
    const canvas = canvasRef.current;
    const input = inputRef.current;
    if (!canvas || !input) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    const w = (canvas.width = canvas.offsetWidth * 2);
    const h = (canvas.height = canvas.offsetHeight * 2);
    ctx.clearRect(0, 0, w, h);

    const styles = getComputedStyle(input);
    const fontSize = parseFloat(styles.fontSize) || 16;
    ctx.font = `${fontSize * 2}px ${styles.fontFamily}`;
    ctx.fillStyle = styles.color;
    ctx.textBaseline = "middle";
    ctx.fillText(value, 8, h / 2);

    const { data } = ctx.getImageData(0, 0, w, h);
    const particles: Particle[] = [];
    for (let y = 0; y < h; y += 2) {
      for (let x = 0; x < w; x += 2) {
        const i = 4 * (y * w + x);
        if (data[i + 3] !== 0) {
          particles.push({
            x,
            y,
            r: 1.4,
            color: `rgba(${data[i]}, ${data[i + 1]}, ${data[i + 2]}, ${data[i + 3] / 255})`,
          });
        }
      }
    }
    particlesRef.current = particles;
  }, [value]);

  useEffect(() => {
    if (value) draw();
  }, [value, draw]);

  const animate = (start: number) => {
    const step = (pos: number) => {
      frameRef.current = requestAnimationFrame(() => {
        const ctx = canvasRef.current?.getContext("2d");
        const survivors: Particle[] = [];
        for (const p of particlesRef.current) {
          if (p.x < pos) survivors.push(p);
          else if (p.r > 0) {
            p.x += Math.random() > 0.5 ? 1 : -1;
            p.y += Math.random() > 0.5 ? 1 : -1;
            p.r -= 0.05 * Math.random();
            survivors.push(p);
          }
        }
        particlesRef.current = survivors;
        if (ctx && canvasRef.current) {
          ctx.clearRect(0, 0, canvasRef.current.width, canvasRef.current.height);
          for (const p of survivors) {
            if (p.x > pos) {
              ctx.beginPath();
              ctx.rect(p.x, p.y, p.r, p.r);
              ctx.fillStyle = p.color;
              ctx.fill();
            }
          }
        }
        if (survivors.length > 0) step(pos - 8);
        else {
          setValue("");
          setAnimating(false);
        }
      });
    };
    step(start);
  };

  const vanishAndSubmit = (submitted: string) => {
    const current = inputRef.current?.value ?? value;
    if (!current.trim()) return;
    setAnimating(true);
    draw();
    const maxX = particlesRef.current.reduce((m, p) => Math.max(m, p.x), 0);
    if (maxX > 0) animate(maxX);
    else {
      setValue("");
      setAnimating(false);
    }
    onSubmit(current.trim());
  };

  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        vanishAndSubmit(value);
      }}
      className={cn(
        "arch-card relative mx-auto flex h-12 w-full max-w-xl overflow-hidden border border-border bg-card shadow-sm transition-colors",
        value && "bg-[color-mix(in_srgb,var(--secondary)_45%,var(--card))]",
        className,
      )}
    >
      <canvas
        ref={canvasRef}
        aria-hidden
        className={cn(
          "pointer-events-none absolute left-3 top-0 h-full w-full",
          animating ? "opacity-100" : "opacity-0",
        )}
      />
      <input
        ref={inputRef}
        value={value}
        type="text"
        onChange={(e) => {
          if (animating) return;
          setValue(e.target.value);
        }}
        onKeyDown={(e) => {
          if (e.key === "Enter" && !animating) {
            e.preventDefault();
            vanishAndSubmit(value);
          }
        }}
        placeholder="Search Nexus"
        aria-label="Search past papers, notes and books"
        className={cn(
          "relative z-10 h-full flex-1 border-none bg-transparent pl-4 pr-14 text-sm text-foreground outline-none placeholder:text-transparent focus:ring-0 sm:text-base",
          animating && "text-transparent",
          inputClassName,
        )}
      />
      <button
        type="submit"
        disabled={!value.trim()}
        aria-label="Search"
        className="absolute right-1.5 top-1/2 z-10 flex h-9 w-9 -translate-y-1/2 items-center justify-center rounded-[9px_9px_5px_5px] bg-primary text-primary-foreground transition-colors hover:bg-[color-mix(in_srgb,var(--primary)_88%,var(--ring))] disabled:bg-[color-mix(in_srgb,var(--muted)_80%,transparent)] disabled:text-muted-foreground"
      >
        <ArrowRight className="size-4" weight="bold" />
      </button>

      {/* Rotating placeholders */}
      <div className="pointer-events-none absolute inset-0 z-0 flex items-center">
        <AnimatePresence mode="wait">
          {!value && (
            <motion.p
              key={`placeholder-${currentPlaceholder}`}
              initial={{ y: 6, opacity: 0 }}
              animate={{ y: 0, opacity: 1 }}
              exit={{ y: -14, opacity: 0 }}
              transition={{ duration: 0.3, ease: "linear" }}
              className="w-[calc(100%-3.5rem)] truncate pl-4 text-left text-sm font-normal text-muted-foreground sm:pl-4 sm:text-base"
            >
              {placeholders[currentPlaceholder]}
            </motion.p>
          )}
        </AnimatePresence>
      </div>
    </form>
  );
}
