import { AnimatePresence, motion } from "framer-motion";
import { useEffect, useState, type ReactNode } from "react";
import logo from "@/assets/logo.svg";
import { useTheme } from "./theme/ThemeProvider";

const SEEN_KEY = "nexus-splash-seen-v1";

const SLIDES = [
  {
    kicker: "Kampala International University · Tanzania",
    title: "Digital Club of KIUT",
    sub: "Presents a study hub built by students, for students.",
  },
  {
    kicker: "Welcome to",
    title: "Nexus",
    sub: "Past papers, lecture notes & reference books — read online, saved offline. No downloads, no data worries.",
  },
  {
    kicker: "Two wings of one hub",
    title: "Academix · Literature",
    sub: "Academix is live today. Literature Hub joins in Nexus v2.",
  },
];

export function SplashGate({ children }: { children: ReactNode }) {
  const [seen, setSeen] = useState<boolean | null>(null);
  const [step, setStep] = useState(0);
  const { theme } = useTheme();

  useEffect(() => {
    let value = "true";
    try {
      value = window.localStorage.getItem(SEEN_KEY) ?? "false";
    } catch {
      // ignore
    }
    setSeen(value === "true");
  }, []);

  useEffect(() => {
    if (seen === true) return;
    if (step >= SLIDES.length) {
      try {
        window.localStorage.setItem(SEEN_KEY, "true");
      } catch {
        // ignore
      }
      setSeen(true);
      return;
    }
    const t = window.setTimeout(() => setStep((s) => s + 1), 1500);
    return () => window.clearTimeout(t);
  }, [seen, step]);

  if (seen === null) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-background">
        <motion.img
          src={logo}
          alt=""
          className="size-16 animate-pulse rounded-2xl"
        />
      </div>
    );
  }

  if (seen === true) return <>{children}</>;

  const slide = SLIDES[step] ?? SLIDES[SLIDES.length - 1];
  const progress = SLIDES.map((_, i) => (i < step ? 1 : i === step ? 1 : 0));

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
            transition={{ duration: 0.45 }}
            className="flex flex-col items-center"
          >
            {step === 1 && (
              <motion.img
                src={logo}
                alt="Nexus"
                className="mb-8 size-24 rounded-3xl shadow-2xl"
                style={{ boxShadow: "0 12px 40px -12px var(--ring)" }}
              />
            )}
            <p className="annotation text-xl text-muted-foreground">{slide.kicker}</p>
            <h1
              className={`mt-2 font-serif text-5xl font-bold tracking-tight sm:text-6xl ${
                step === 1 ? "bg-gradient-to-r from-primary to-accent bg-clip-text text-transparent" : ""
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
          {progress.map((p, i) => (
            <span
              key={i}
              className="h-1.5 rounded-full transition-all duration-300"
              style={{
                width: p === 0 ? 8 : 24,
                background: i === step - 1 ? "var(--accent)" : "var(--border)",
              }}
            />
          ))}
        </div>
        <span className="text-xs text-muted-foreground">{theme}</span>
      </div>
    </div>
  );
}