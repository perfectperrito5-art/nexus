import { AnimatePresence, motion } from "framer-motion";
import { useEffect, useState, type ReactNode } from "react";
import { BrandMark } from "@/components/Brand";
import { useQuery } from "convex/react";
import { api } from "@/convex/_generated/api";

const SEEN_KEY = "nexus-splash-seen-v1";

// Hold per slide: long enough to read and feel it, short enough to never bore.
// 2.4s per slide ≈ 7s for the whole first-run experience.
const SLIDE_HOLD_MS = 2400;

/** Fallback badge for the two partner slides until the admin uploads logos. */
function PartnerBadge({ text, accent }: { text: string; accent: string }) {
  return (
    <div
      className="mb-8 flex size-24 items-center justify-center rounded-3xl font-serif text-2xl font-bold shadow-2xl"
      style={{
        color: accent,
        background: "color-mix(in srgb, var(--card) 92%, transparent)",
        border: `1px solid color-mix(in srgb, ${accent} 35%, transparent)`,
        boxShadow: `0 12px 40px -12px ${accent}66`,
      }}
    >
      {text}
    </div>
  );
}

function readSeen(): boolean {
  try {
    return window.localStorage.getItem(SEEN_KEY) === "true";
  } catch {
    return false;
  }
}

export function SplashGate({ children }: { children: ReactNode }) {
  // Read once at first render (lazy initializer — the sanctioned way to load
  // device storage into state); afterwards only the timers touch it.
  const [seen, setSeen] = useState<boolean>(readSeen);
  const [step, setStep] = useState(0);
  const settings = useQuery(api.settings.getPublicSettings);

  // Admin-managed branding with safe defaults (used before settings load).
  const kiutLogo = settings?.kiutLogoUrl ?? null;
  const kiutSlogan = settings?.kiutSlogan ?? "Explore the heights";
  const clubLogo = settings?.clubLogoUrl ?? null;
  const clubSlogan = settings?.clubSlogan ?? "Twende Kidigitali";

  const SLIDES = [
    {
      kicker: "Kampala International University · Tanzania",
      title: "KIUT Experience",
      sub: kiutSlogan,
      logo: kiutLogo,
      badge: "KIUT",
      accent: "#b45309",
      gradient: false,
    },
    {
      kicker: "Brought to you by",
      title: "Digital Club of KIUT",
      sub: clubSlogan,
      logo: clubLogo,
      badge: "DC",
      accent: "#10b981",
      gradient: false,
    },
    {
      kicker: "Welcome to",
      title: "Nexus",
      sub: "Past papers, lecture notes & reference books : read online, saved offline. No downloads, no data worries.",
      mark: <BrandMark size="lg" className="h-24 w-auto" />,
      badge: null,
      accent: "var(--primary)",
      gradient: false,
    },
  ];

  useEffect(() => {
    if (seen === true) return;
    if (step >= SLIDES.length) {
      try {
        window.localStorage.setItem(SEEN_KEY, "true");
      } catch {
        // ignore
      }
      // Small beat so the final slide reads before the app fades in.
      const t = window.setTimeout(() => setSeen(true), 450);
      return () => window.clearTimeout(t);
    }
    const t = window.setTimeout(() => setStep((s) => s + 1), SLIDE_HOLD_MS);
    return () => window.clearTimeout(t);
  }, [seen, step, SLIDES.length]);

  if (seen) return <>{children}</>;

  const slide = SLIDES[step] ?? SLIDES[SLIDES.length - 1];

  return (
    <div className="fixed inset-0 z-[100] flex flex-col overflow-hidden bg-background text-foreground">
      {/* notebook margin decoration */}
      <div
        className="pointer-events-none absolute inset-y-0 left-4 sm:left-8 w-px"
        style={{ background: "var(--margin-color)" }}
      />
      <div className="ruled pointer-events-none absolute inset-0 opacity-60" />

      <div className="relative z-10 flex flex-1 flex-col items-center justify-center px-8 text-center">
        <AnimatePresence mode="wait">
          <motion.div
            key={step}
            initial={{ opacity: 0, y: 24, filter: "blur(6px)" }}
            animate={{ opacity: 1, y: 0, filter: "blur(0px)" }}
            exit={{ opacity: 0, y: -24, filter: "blur(6px)" }}
            transition={{ duration: 0.5, ease: "easeOut" }}
            className="flex flex-col items-center"
          >
            {"mark" in slide && slide.mark ? (
              slide.mark
            ) : slide.logo ? (
              <motion.img
                key={`img-${step}`}
                src={slide.logo}
                alt={slide.title}
                className="mb-8 size-24 rounded-3xl object-contain shadow-2xl"
                style={{ background: "var(--card)", padding: 8 }}
              />
            ) : slide.badge ? (
              <PartnerBadge text={slide.badge} accent={slide.accent} />
            ) : null}
            <p className="annotation text-xl text-muted-foreground">{slide.kicker}</p>
            <h1
              className={`mt-2 font-serif text-5xl font-bold tracking-tight sm:text-6xl ${
                slide.gradient ? "bg-gradient-to-r from-primary to-accent bg-clip-text text-transparent" : ""
              }`}
            >
              {slide.title}
            </h1>
            <p className="mt-4 max-w-md text-sm leading-6 text-muted-foreground">
              {slide.sub}
            </p>
          </motion.div>
        </AnimatePresence>
      </div>

      <div className="relative z-10 flex items-center justify-between px-8 pb-8">
        <button
          type="button"
          onClick={() => {
            try {
              window.localStorage.setItem(SEEN_KEY, "true");
            } catch {
              // ignore
            }
            setSeen(true);
          }}
          className="annotation cursor-pointer text-lg text-muted-foreground underline-offset-4 hover:underline"
        >
          Skip →
        </button>
        <div className="flex gap-2">
          {SLIDES.map((_, i) => (
            <span
              key={i}
              className="h-1.5 rounded-full transition-all duration-500"
              style={{
                width: i === step ? 28 : 8,
                background:
                  i <= step ? "var(--accent)" : "var(--border)",
              }}
            />
          ))}
        </div>
        <span className="text-xs font-medium text-muted-foreground">
          KIUT · Digital Club
        </span>
      </div>
    </div>
  );
}