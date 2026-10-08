import type { Partner } from "@/components/PartnerLogos";
import { BrandMark } from "@/components/Brand";
import { NexusIcon, type NexusIconName } from "@/components/icons/NexusIcon";
import { ThemeSwitcher } from "@/components/theme/ThemeSwitcher";
import { useTheme } from "@/components/theme/ThemeProvider";
import { Button } from "@/components/ui/button";
import { useAuth } from "@/hooks/use-auth";
import { APP_NAME, APP_TAGLINE, CATEGORIES, THEMES } from "@/lib/constants";
import { api } from "@/convex/_generated/api";
import { useQuery } from "convex/react";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import { useNavigate } from "react-router";
import { useEffect, useState } from "react";
import { cn } from "@/lib/utils";
import kiutMark from "@/assets/kiut-mark.svg";
import clubMark from "@/assets/digital-club-mark.svg";

const fadeUp = {
  initial: { opacity: 0, y: 22 },
  animate: { opacity: 1, y: 0 },
};

const NAV = [
  { href: "#academix", label: "Academix" },
  { href: "#literature", label: "Literature Hub" },
  { href: "#how", label: "How it works" },
];

const TRUST_ROW: { icon: NexusIconName; label: string }[] = [
  { icon: "community", label: "Students" },
  { icon: "profile", label: "Lecturers" },
  { icon: "offline", label: "Read Offline" },
  { icon: "library", label: "Library" },
  { icon: "question-bank", label: "Question Bank" },
  { icon: "award", label: "Badges" },
];

const STEPS: { icon: NexusIconName; step: string; title: string; body: string }[] = [
  {
    icon: "upload-live",
    step: "01",
    title: "Upload",
    body: "Lecturers and students upload; admins approve.",
  },
  {
    icon: "discover",
    step: "02",
    title: "Discover",
    body: "Search by course, open in your browser.",
  },
  {
    icon: "save-live",
    step: "03",
    title: "Save offline",
    body: "Save when online, read anywhere : zero megabytes.",
  },
];

const FEATURES = [
  "Installable app",
  "4 notebook themes",
  "Badges: Student, CR, Lecturer : or custom",
  "Approved by the Digital Club of KIUT",
];

export default function Landing() {
  const navigate = useNavigate();
  const { isAuthenticated, isLoading } = useAuth();
  const { theme, setTheme } = useTheme();
  const settings = useQuery(api.settings.getPublicSettings);
  const primaryCta = () => navigate(isAuthenticated ? "/home" : "/auth");

  // Partnership strip — admin-uploaded logos win, bundled marks are the floor.
  // Adding a partner later is one more entry in this array.
  const partners: Partner[] = [
    {
      href: "https://kiut.ac.tz",
      label: "KIUT",
      slogan: settings?.kiutSlogan ?? "Explore the heights",
      src: settings?.kiutLogoUrl ?? kiutMark,
    },
    {
      href: "https://digitalclub.kiut.ac.tz",
      label: "Digital Club",
      slogan: settings?.clubSlogan ?? "Twende Kidigitali",
      src: settings?.clubLogoUrl ?? clubMark,
    },
  ];

  const [scrolled, setScrolled] = useState(false);

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 24);
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);

  return (
    <div className="min-h-screen overflow-x-clip bg-background text-foreground">
      {/* ===== Nav : translucent, stays put while you scroll ===== */}
      <header
        className={cn(
          "sticky top-0 z-50 border-b backdrop-blur transition-colors duration-300",
          scrolled
            ? "border-border bg-background/90 shadow-[0_1px_16px_-8px_rgba(0,0,0,0.25)]"
            : "border-transparent bg-background/55",
        )}
      >
        <div className="mx-auto flex max-w-7xl items-center justify-between gap-4 px-4 py-3 sm:px-6">
          <div className="flex min-w-0 items-center gap-3">
            <BrandMark size="sm" />
            <div className="flex min-w-0 flex-col leading-tight">
              <span className="truncate font-serif text-lg font-bold tracking-tight">{APP_NAME}</span>
              <span className="truncate text-[10px] font-medium uppercase tracking-widest text-muted-foreground">
                Digital Club · KIUT Tanzania
              </span>
            </div>
          </div>
          <div className="flex items-center gap-2">
            <nav className="mr-3 hidden items-center gap-6 lg:flex">
              {NAV.map((l) => (
                <a
                  key={l.href}
                  href={l.href}
                  className="text-[11px] font-semibold uppercase tracking-[0.16em] text-muted-foreground transition-colors hover:text-primary"
                >
                  {l.label}
                </a>
              ))}
            </nav>
            <ThemeSwitcher compact />
            {isLoading ? null : isAuthenticated ? (
              <Button onClick={() => navigate("/home")}>
                Open my hub <NexusIcon name="arrow-right" size={15} className="ml-2" />
              </Button>
            ) : (
              <Button onClick={() => navigate("/auth")}>Sign in</Button>
            )}
          </div>
        </div>
      </header>

      {/* ===== Hero : one full-bleed ruled sheet, text left / media right ===== */}
      <section className="relative border-b border-border">
        {/* Ruled lines dissolve at the edges on desktop, run full-bleed on phones */}
        <div className="ruled ruled-fade pointer-events-none absolute inset-0 opacity-70" />
        <div className="relative mx-auto grid max-w-7xl gap-14 px-4 py-16 sm:px-6 lg:grid-cols-[1.02fr_1fr] lg:items-center lg:gap-12 lg:py-24">
          <div className="max-w-xl">
            <motion.p
              {...fadeUp}
              transition={{ duration: 0.5 }}
              className="flex items-center gap-2 text-[11px] font-semibold uppercase tracking-[0.2em] text-muted-foreground"
            >
              <NexusIcon name="academic-cap" size={17} className="text-primary" />
              Kampala International University · Tanzania
            </motion.p>

            <NexusWordmark delay={0.08} />

            <NexusTaglineRephrase />

            <motion.div
              {...fadeUp}
              transition={{ duration: 0.55, delay: 0.32 }}
              className="mt-8 flex flex-col gap-3 sm:flex-row"
            >
              <Button size="lg" onClick={primaryCta} className="text-base">
                Start studying <NexusIcon name="arrow-right" size={16} className="ml-2" />
              </Button>
              <Button size="lg" variant="outline" onClick={() => navigate("/auth")}>
                Join the Digital Club
              </Button>
            </motion.div>
          </div>

          {/* The floating media earns its space on larger screens; phones keep
              the hero text-first and light. */}
          <motion.div
            initial={{ opacity: 0, y: 26 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.7, delay: 0.18 }}
            className="hidden md:block"
          >
            <HeroStage />
          </motion.div>
        </div>
      </section>

      {/* ===== Trust strip : one slow marquee row on phones, a still row above ===== */}
      <section className="overflow-hidden border-b border-border bg-muted/40">
        <div className="mx-auto max-w-7xl overflow-hidden sm:px-6">
          <div className="marquee-track py-1 sm:justify-center">
            <TrustItems />
            <div className="sm:hidden">
              <TrustItems />
            </div>
          </div>
        </div>
      </section>

      {/* ===== Two wings ===== */}
      <section className="border-b border-border">
        <div className="mx-auto max-w-7xl px-4 py-16 sm:px-6 lg:py-20">
          <p className="annotation text-xl text-muted-foreground">Two wings, one hub</p>
          <h2 className="mt-1 font-serif text-3xl font-bold tracking-tight sm:text-4xl">
            A home for academics <span className="text-muted-foreground">&amp;</span> creativity
          </h2>
          <div className="section-rule mt-8" />

          <div className="grid gap-10 pt-10 md:grid-cols-2 md:divide-x md:divide-border">
            <motion.div
              id="academix"
              initial={{ opacity: 0, y: 16 }}
              whileInView={{ opacity: 1, y: 0 }}
              viewport={{ once: true }}
              transition={{ duration: 0.5 }}
              className="scroll-mt-24 md:pr-10"
            >
              <div className="flex items-center justify-between gap-4">
                <span className="nexus-ico-host text-primary">
                  <NexusIcon name="education" size={40} />
                </span>
                <span className="text-[10px] font-bold uppercase tracking-[0.18em] text-primary">
                  Live · v1
                </span>
              </div>
              <h3 className="mt-5 font-serif text-2xl font-bold">Academix</h3>
              <p className="mt-2 text-sm leading-6 text-muted-foreground">
                Past papers, lecture notes and reference books for KIUT — read
                in your browser, saved offline.
              </p>
              {/* Category chips each hold their own arch (the signature shape);
              no second enclosure around them. */}
              <div className="mt-5 flex flex-wrap gap-2">
                {CATEGORIES.map((c) => (
                  <span
                    key={c.value}
                    className="inline-flex items-center gap-1.5 px-2.5 py-1 text-[11px] font-semibold"
                    style={{
                      borderRadius: "var(--arch-xs)",
                      backgroundColor: `color-mix(in srgb, ${c.color} 12%, transparent)`,
                      color: c.color,
                    }}
                  >
                    <NexusIcon name={c.nexusIcon} size={12} /> {c.label}
                  </span>
                ))}
              </div>
              <button
                type="button"
                onClick={() => navigate(isAuthenticated ? "/home" : "/auth")}
                className="group mt-6 inline-flex items-center gap-2 text-sm font-semibold text-primary"
              >
                Explore Academix
                <NexusIcon
                  name="arrow-right"
                  size={14}
                  className="transition-transform duration-300 group-hover:translate-x-1"
                />
              </button>
            </motion.div>

            <motion.div
              id="literature"
              initial={{ opacity: 0, y: 16 }}
              whileInView={{ opacity: 1, y: 0 }}
              viewport={{ once: true }}
              transition={{ duration: 0.5, delay: 0.08 }}
              className="scroll-mt-24 border-t border-border pt-10 md:border-t-0 md:pl-10 md:pt-0"
            >
              <div className="flex items-center justify-between gap-4">
                <span className="nexus-ico-host text-accent">
                  <NexusIcon name="feather" size={40} />
                </span>
                <span className="text-[10px] font-bold uppercase tracking-[0.18em] text-accent">
                  Coming in v2
                </span>
              </div>
              <h3 className="mt-5 font-serif text-2xl font-bold">Literature Hub</h3>
              <p className="mt-2 text-sm leading-6 text-muted-foreground">
                Poetry, quotations, stories and novels by KIUT students —
                arriving in v2.
              </p>
              <div className="mt-5 flex flex-wrap gap-2">
                {["Poetry", "Quotations", "Stories", "Novels"].map((t) => (
                  <span
                    key={t}
                    className="border border-border bg-muted px-2.5 py-1 text-[11px] font-medium text-muted-foreground"
                    style={{ borderRadius: "var(--arch-xs)" }}
                  >
                    {t}
                  </span>
                ))}
              </div>
              <button
                type="button"
                onClick={() => navigate("/literature")}
                className="group mt-6 inline-flex items-center gap-2 text-sm font-semibold text-accent"
              >
                See the preview
                <NexusIcon
                  name="arrow-right"
                  size={14}
                  className="transition-transform duration-300 group-hover:translate-x-1"
                />
              </button>
            </motion.div>
          </div>
        </div>
      </section>

      {/* ===== How it works : one rule, three columns, numbers pinned top-right ===== */}
      <section id="how" className="scroll-mt-24 border-b border-border bg-muted/40">
        <div className="mx-auto max-w-7xl px-4 py-16 sm:px-6 lg:py-20">
          <p className="annotation text-xl text-muted-foreground">Three steps</p>
          <h2 className="mt-1 font-serif text-3xl font-bold tracking-tight sm:text-4xl">
            From upload to offline study
          </h2>
          <div className="section-rule mt-8" />

          <div className="grid gap-12 pt-10 md:grid-cols-3 md:divide-x md:divide-border">
            {STEPS.map((s, i) => (
              <motion.div
                key={s.step}
                initial={{ opacity: 0, y: 18 }}
                whileInView={{ opacity: 1, y: 0 }}
                viewport={{ once: true }}
                transition={{ duration: 0.45, delay: i * 0.08 }}
                className="relative md:px-8 md:first:pl-0 md:last:pr-0"
              >
                {/* Oversized step numeral, ghosted onto the top-right edge */}
                <span
                  aria-hidden
                  className="pointer-events-none absolute right-0 top-0 select-none bg-gradient-to-b from-primary/70 via-primary/25 to-transparent bg-clip-text font-serif text-5xl font-bold leading-none tracking-tight text-transparent"
                >
                  {s.step}
                </span>
                <div className="flex items-center gap-3">
                  <span className="nexus-ico-host text-primary">
                    <NexusIcon name={s.icon} size={30} />
                  </span>
                </div>
                <h3 className="mt-4 font-serif text-xl font-bold">{s.title}</h3>
                <p className="mt-2 text-sm leading-6 text-muted-foreground">{s.body}</p>
              </motion.div>
            ))}
          </div>
        </div>
      </section>

      {/* ===== Features & notebook themes ===== */}
      <section className="border-b border-border">
        <div className="mx-auto max-w-7xl px-4 py-16 sm:px-6 lg:py-20">
          <div className="grid gap-14 lg:grid-cols-[1fr_1.05fr] lg:items-center">
            <div>
              <p className="annotation text-xl text-muted-foreground">Built for KIUT</p>
              <h2 className="mt-1 font-serif text-3xl font-bold tracking-tight sm:text-4xl">
                The study hub that moves with you
              </h2>
              <p className="mt-4 max-w-lg text-sm leading-7 text-muted-foreground">
                Install Nexus like an app. Pick your notebook. Wear your badge.
              </p>
              <ul className="mt-7 space-y-3.5 text-sm">
                {FEATURES.map((f) => (
                  <li key={f} className="flex items-start gap-3">
                    <span className="mt-0.5 flex size-5 shrink-0 items-center justify-center rounded-full bg-primary/15 text-primary">
                      <CheckMini />
                    </span>
                    <span className="leading-6">{f}</span>
                  </li>
                ))}
              </ul>
            </div>

            <div className="grid grid-cols-2 gap-x-4 gap-y-7 sm:grid-cols-3">
              {THEMES.map((t) => {
                const active = theme === t.id;
                return (
                  <button
                    key={t.id}
                    type="button"
                    onClick={() => setTheme(t.id)}
                    aria-pressed={active}
                    className="group flex flex-col items-center gap-2 text-center"
                  >
                    <span
                      className={cn(
                        "h-16 w-16 border shadow-inner transition-transform duration-300 group-hover:-translate-y-1",
                        active ? "border-primary ring-2 ring-ring/40" : "border-border",
                      )}
                      style={{ background: t.swatch, borderRadius: "var(--arch-sm)" }}
                    />
                    <span
                      className={cn(
                        "font-serif text-sm font-semibold",
                        active && "text-primary",
                      )}
                    >
                      {t.label}
                    </span>
                    <span className="text-[10px] uppercase tracking-[0.12em] text-muted-foreground">
                      {t.sub}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      </section>

      {/* ===== CTA : partnership strip — title + logos + slogans, no containers ===== */}
      <section className="border-t border-border">
        <div className="mx-auto max-w-7xl px-4 py-14 sm:px-6">
          <div className="flex flex-col items-center gap-8">
            {/* Title — exactly like the other sections: cool tracked word on top,
                plain section word underneath, both centered. */}
            <div className="flex flex-col items-start gap-2">
              <p className="annotation text-[11px] font-semibold uppercase tracking-[0.2em] text-primary">
                Our Builders
              </p>
              <p className="font-serif text-xl text-muted-foreground">
                The partners behind the hub
              </p>
            </div>

            {/* LOGOS + SLOGANS only — image + slogan, no partner name beneath.
                Large but not oversized; logo is the mark, slogan is the caption. */}
            <div className="flex flex-wrap justify-center gap-12 sm:gap-16 pt-4">
              {partners.map((p, i) => (
                <div
                  key={p.href}
                  className="flex flex-col items-center gap-3"
                  style={{ animationDelay: `${i * 1.1}s` }}
                >
                  <a
                    href={p.href}
                    target="_blank"
                    rel="noopener noreferrer"
                    aria-label={`${p.label} — opens their website in a new tab`}
                    className="group"
                  >
                    <img
                      src={p.src}
                      alt={`${p.label} logo`}
                      className="h-24 w-auto object-contain transition-transform duration-300 group-hover:scale-[1.03] group-focus-visible:scale-[1.03]"
                    />
                  </a>
                  <span className="text-sm text-muted-foreground">
                    “{p.slogan}”
                  </span>
                </div>
              ))}
            </div>
          </div>
        </div>
      </section>

      {/* ===== Colophon (footer) ===== */}
      <footer className="border-t border-border bg-card/40">
        <div className="mx-auto max-w-7xl px-4 py-12 sm:px-6">
          <div className="flex flex-col items-start gap-3">
            <div className="flex items-start justify-between gap-4">
              <div className="flex flex-col leading-tight">
                <span className="font-serif text-xl font-bold tracking-tight">{APP_NAME}</span>
                <span className="text-[10px] font-medium uppercase tracking-[0.18em] text-muted-foreground">
                  KIUT Study Hub · Est. {new Date().getFullYear()}
                </span>
              </div>
              <div className="max-w-sm text-xs leading-5 text-muted-foreground">
                A project of the Digital Club of Kampala International University,
                Tanzania — built by students, for students.
              </div>
            </div>
          </div>                <div className="mt-4">
                  <p className="text-[11px] font-semibold uppercase tracking-[0.16em] text-primary">
                    Academix — study
                  </p>
                  <ul className="mt-4 space-y-2.5 text-sm">
                    <li>Past papers</li>
                    <li>Lecture notes</li>
                    <li>Reference books</li>
                    <li>Question banks</li>
                  </ul>
                </div>
                <div className="mt-4">
                  <p className="text-[11px] font-semibold uppercase tracking-[0.16em] text-muted-foreground">
                    Literature Hub — v2
                  </p>
                  <ul className="mt-4 space-y-2.5 text-sm text-muted-foreground">
                    <li>Poetry &amp; quotations</li>
                    <li>Novels &amp; short stories</li>
                    <li>Coming in future versions</li>
                  </ul>
                </div>
                <div className="mt-4">
                  <p className="text-[11px] font-semibold uppercase tracking-[0.16em] text-primary">
                    The club
                  </p>
                  <div className="grid grid-cols-2 gap-5 sm:gap-8">
                    <div className="flex flex-col items-start">
                      <img
                        src={kiutMark}
                        alt="KIUT"
                        className="h-28 w-auto object-contain"
                      />
                      <span className="text-sm text-muted-foreground">
                        “{kiutSlogan}”
                      </span>
                    </div>
                    <div className="flex flex-col items-center">
                      <img
                        src={clubMark}
                        alt="Digital Club"
                        className="h-28 w-auto object-contain"
                      />
                      <span className="text-sm text-muted-foreground">
                        “{clubSlogan}”
                      </span>
                    </div>
                  </div>
                </div>
              </div>
            </div>
            <div className="border-t border-border pt-6 text-center text-[11px] text-muted-foreground/80">
              <p>
                © {new Date().getFullYear()} {APP_NAME} · Digital Club of KIUT. Study
                materials remain the property of their respective owners.
              </p>
            </div>
          </div>
        </div>
      </footer>
    </div>
  </div>
</div>
);
}

/* ==========================================================================
   TRUST ROW — one clean row of six. On phones the outer wrapper clips it
   and `.marquee-track` slides the duplicated list slowly; from sm up the
   duplicate hides and the row sits still.
   ========================================================================== */

function TrustItems() {
  return (
    <div className="flex shrink-0 items-center">
      {TRUST_ROW.map((t) => (
        <span
          key={t.label}
          className="flex items-center gap-2.5 whitespace-nowrap border-r border-border px-6 py-4 last:border-r-0 sm:px-8"
        >
          <NexusIcon name={t.icon} size={18} className="text-primary" />
          <span className="text-xs font-medium text-muted-foreground">{t.label}</span>
        </span>
      ))}
    </div>
  );
}

/* ==========================================================================
   TRUST ROW — one clean row of six. On phones the outer wrapper clips it
   and `.marquee-track` slides the duplicated list slowly; from sm up the
   duplicate hides and the row sits still.
   ========================================================================== */

function TrustItems() {
  return (
    <div className="flex shrink-0 items-center">
      {TRUST_ROW.map((t) => (
        <span
          key={t.label}
          className="flex items-center gap-2.5 whitespace-nowrap border-r border-border px-6 py-4 last:border-r-0 sm:px-8"
        >
          <NexusIcon name={t.icon} size={18} className="text-primary" />
          <span className="text-xs font-medium text-muted-foreground">{t.label}</span>
        </span>
      ))}
    </div>
  );
}
        </div>
      </footer>
    </div>
  </div>
</div>
);
}
/* ==========================================================================
   TRUST ROW — one clean row of six. On phones the outer wrapper clips it
   and `.marquee-track` slides the duplicated list slowly; from sm up the
   duplicate hides and the row sits still.
   ========================================================================== */

function TrustItems() {
  return (
    <div className="flex shrink-0 items-center">
      {TRUST_ROW.map((t) => (
        <span
          key={t.label}
          className="flex items-center gap-2.5 whitespace-nowrap border-r border-border px-6 py-4 last:border-r-0 sm:px-8"
        >
          <NexusIcon name={t.icon} size={18} className="text-primary" />
          <span className="text-xs font-medium text-muted-foreground">{t.label}</span>
        </span>
      ))}
    </div>
  );
}

                <span className="text-sm text-muted-foreground">
                  “{kiutSlogan}”
                </span>
              </div>
              <div className="flex flex-col items-center gap-2">
                <img
                  src={clubMark}
                  alt="Digital Club"
                  className="h-24 w-auto object-contain transition-transform duration-300 group-hover:scale-[1.03] group-focus-visible:scale-[1.03] group-active:scale-[0.98]"
                />
                <span className="text-sm text-muted-foreground">
                  “{clubSlogan}”
                </span>
              </div>
            </div>
          </div>
        </div>
      </footer>
    </div>
  );
}

      <div className="mx-auto max-w-7xl px-4 py-12 sm:px-6">
        <div className="flex flex-col items-start gap-3">
          <h3 className="text-sm font-semibold text-secondary-foreground">
            Logotype
          </h3>
          <div className="grid grid-cols-2 gap-12 sm:gap-20">
            <div className="flex flex-col items-center">
              <img
                src={kiutMark}
                alt="KIUT"
                className="h-auto w-full object-contain"
              />
            </div>
            <div className="flex flex-col items-start">
              <img
                src={clubMark}
                alt="Digital Club"
                className="h-auto w-full object-contain"
              />
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}

/* ==========================================================================
   COLOPHON (footer)
   ========================================================================== */
  <footer className="border-t border-border bg-card/40">
    <div className="mx-auto max-w-7xl px-4 py-12 sm:px-6">
      {/* Masthead — like a university-press imprint line */}
      <div className="flex flex-col items-start justify-between gap-6 border-b border-border pb-8 md:flex-row md:items-center">          <div className="flex items-center gap-3">
          <BrandMark size="md" />
          <div className="flex flex-col leading-tight">
            <span className="font-serif text-xl font-bold tracking-tight">{APP_NAME}</span>
            <span className="text-[10px] font-medium uppercase tracking-[0.18em] text-muted-foreground">
              KIUT Study Hub · Est. {new Date().getFullYear()}
            </span>
          </div>
        </div>
>
            <p className="max-w-sm text-xs leading-5 text-muted-foreground">
              A project of the Digital Club of Kampala International University,
              Tanzania — built by students, for students.
            </p>
          </div>

          {/* Three columns: Academix · Coming in v2 · The club */}
          <div className="grid gap-8 py-10 sm:grid-cols-3">
            <div>
              <p className="text-[11px] font-semibold uppercase tracking-[0.16em] text-primary">
                Academix — study
              </p>
              <ul className="mt-4 space-y-2.5 text-sm font-medium text-foreground">
                <li>Past papers</li>
                <li>Lecture notes</li>
                <li>Reference books</li>
                <li>Question banks</li>
              </ul>
            </div>
            <div>
              <p className="text-[11px] font-semibold uppercase tracking-[0.16em] text-muted-foreground">
                Literature Hub — v2
              </p>
              <ul className="mt-4 space-y-2.5 text-sm text-muted-foreground">
                <li>Poetry &amp; quotations</li>
                <li>Novels &amp; short stories</li>
                <li className="flex items-center gap-2">
                  Opening in a future version
                  <span className="arch-xs border border-border px-2 py-0.5 text-[10px] uppercase tracking-wider text-muted-foreground/80">
                    soon
                  </span>
                </li>
              </ul>
            </div>
            <div>
              <p className="text-[11px] font-semibold uppercase tracking-[0.16em] text-primary">
                The club
              </p>
              {partners.map((p) => (
                <div key={p.href} className="mt-4 flex items-center gap-4">
                  <img
                    src={p.src}
                    alt={`${p.label} logo`}
                    className="size-11 shrink-0 object-contain"
                  />
                  <div className="min-w-0">
                    <p className="truncate text-sm font-medium text-foreground">{p.label}</p>
                    <p className="annotation text-sm text-muted-foreground">“{p.slogan}”</p>
                  </div>
                </div>
              ))}
            </div>
          </div>

          {/* Imprint line */}
          <div className="border-t border-border pt-6 text-center text-[11px] text-muted-foreground/80">
            <p>
              © {new Date().getFullYear()} {APP_NAME} · Digital Club of KIUT. Study
              materials remain the property of their respective owners.
            </p>
          </div>        </div>
      </footer>
    </div>
  </div>
</div>
);
}
/* ==========================================================================
   TRUST ROW — one clean row of six. On phones the outer wrapper clips it
   and `.marquee-track` slides the duplicated list slowly; from sm up the
   duplicate hides and the row sits still.
   ========================================================================== */

function TrustItems() {
  return (
    <div className="flex shrink-0 items-center">
      {TRUST_ROW.map((t) => (
        <span
          key={t.label}
          className="flex items-center gap-2.5 whitespace-nowrap border-r border-border px-6 py-4 last:border-r-0 sm:px-8"
        >
          <NexusIcon name={t.icon} size={18} className="text-primary" />
          <span className="text-xs font-medium text-muted-foreground">{t.label}</span>
        </span>
      ))}
    </div>
  );
}

/* ==========================================================================
   HERO WORDMARK + TAGLINE

   The wordmark carries the only gradient pulse on the page — a 16s drift so
   slow you notice it only if you stare (`.nexus-wordmark-gradient`).

   The tagline does its rephrase once on entrance: each letter softly dims
   out in sequence and returns in sequence — a wave, not a strobe.
   ========================================================================== */

function NexusWordmark({ delay = 0 }: { delay?: number }) {
  return (
    <motion.h1
      initial={{ opacity: 0, y: 14, filter: "blur(6px)" }}
      animate={{ opacity: 1, y: 0, filter: "blur(0px)" }}
      transition={{ duration: 0.6, delay, ease: [0.22, 1, 0.36, 1] }}
      className="mt-4 font-serif text-4xl font-bold tracking-tight sm:text-6xl lg:text-7xl"
    >
      <span className="nexus-wordmark-gradient">{APP_NAME}</span>
    </motion.h1>
  );
}

/** Hero tagline: letters softly fade out in sequence and return in sequence,
 *  a one-time entrance wave. */
function NexusTaglineRephrase() {
  const calm = useReducedMotion();
  const letters = APP_TAGLINE.split("");
  return (
    <p
      aria-label={APP_TAGLINE}
      className="mt-3 font-serif text-2xl text-foreground sm:text-3xl"
    >
      {letters.map((ch, i) => (
        <motion.span
          key={`${ch}-${i}`}
          aria-hidden
          initial={{ opacity: 1 }}
          animate={{ opacity: calm ? 1 : [1, 1, 0, 0, 1] }}
          transition={
            calm
              ? { duration: 0 }
              : {
                  duration: 1.4,
                  delay: 0.5 + i * 0.045,
                  times: [0, 0.16, 0.4, 0.58, 1],
                  ease: "easeInOut",
                }
          }
          className="inline-block whitespace-pre"
        >
          {ch}
        </motion.span>
      ))}
    </p>
  );
}

/* ==========================================================================
   HERO STAGE — the floating media.

   Three Nexus screens, rendered as markup rather than screenshots, so they
   inherit whichever notebook the visitor is reading and can never go stale.
   They cross-fade on a slow loop, with two smaller frames drifting behind
   the main one. Text inside the mock is drawn as bars: this is media, not
   copy. Hovering holds the current frame; reduced-motion holds the first.
   ========================================================================== */

function Bar({ className }: { className?: string }) {
  return <span className={cn("block h-2 rounded-full bg-foreground/15", className)} />;
}

function ScreenAcademix() {
  const rows = [
    { w: "w-40", meta: "w-20", tint: CATEGORIES[0].color },
    { w: "w-32", meta: "w-16", tint: null },
    { w: "w-44", meta: "w-24", tint: null },
    { w: "w-28", meta: "w-14", tint: null },
  ];
  return (
    <div className="ruled flex h-full flex-col p-5">
      <div className="flex items-center gap-2.5 border-b border-border pb-3">
        <NexusIcon name="search" size={15} className="text-muted-foreground" />
        <Bar className="w-28" />
        <Bar className="ml-auto w-8 h-1.5 bg-muted-foreground/25" />
      </div>
      <div className="mt-5 flex flex-1 flex-col gap-4">
        {rows.map((r, i) => (
          <div key={i} className="flex items-center gap-3">
            <span
              className="size-9 shrink-0 border border-border"
              style={{
                borderRadius: "var(--arch-xs)",
                background: r.tint
                  ? `color-mix(in srgb, ${r.tint} 16%, var(--card))`
                  : "var(--muted)",
              }}
            />
            <span className="flex min-w-0 flex-1 flex-col gap-2">
              <Bar className={r.w} />
              <Bar className={cn(r.meta, "h-1.5 bg-muted-foreground/20")} />
            </span>
            {i === 1 ? <NexusIcon name="save" size={13} className="text-primary" /> : null}
          </div>
        ))}
      </div>
    </div>
  );
}

function ScreenReader() {
  return (
    <div className="ruled flex h-full flex-col gap-5 p-5">
      <div className="flex items-center justify-between gap-3">
        <Bar className="h-2.5 w-24 bg-foreground/25" />
        <span className="font-serif text-[11px] font-bold tracking-[0.18em] text-muted-foreground">
          07 / 12
        </span>
      </div>
      <div className="flex flex-1 flex-col gap-3">
        <Bar className="w-full" />
        <Bar className="w-11/12" />
        <Bar className="w-full" />
        <div className="space-y-2 border-l-2 border-accent bg-accent/15 py-2 pl-3">
          <Bar className="w-10/12 bg-accent/50" />
          <Bar className="w-7/12 bg-accent/40" />
        </div>
        <Bar className="w-full" />
        <Bar className="w-9/12" />
        <Bar className="w-full" />
        <Bar className="w-6/12" />
      </div>
    </div>
  );
}

function ScreenOffline() {
  const calm = useReducedMotion();
  const r = 34;
  const circumference = 2 * Math.PI * r;
  return (
    <div className="flex h-full flex-col items-center justify-center gap-6 p-5">
      <div className="relative flex items-center justify-center">
        <svg viewBox="0 0 80 80" className="size-24 -rotate-90">
          <circle cx="40" cy="40" r={r} fill="none" stroke="var(--border)" strokeWidth="3" />
          <motion.circle
            cx="40"
            cy="40"
            r={r}
            fill="none"
            stroke="var(--primary)"
            strokeWidth="3"
            strokeLinecap="round"
            strokeDasharray={circumference}
            initial={{ strokeDashoffset: circumference }}
            animate={{ strokeDashoffset: calm ? circumference * 0.25 : 0 }}
            transition={{ duration: calm ? 0 : 1.7, ease: "easeInOut" }}
          />
        </svg>
        <NexusIcon name="save-live" size={30} className="absolute text-primary" />
      </div>
      <div className="flex w-full max-w-[9rem] flex-col gap-2">
        <Bar className="w-full" />
        <Bar className="mx-auto w-2/3 h-1.5 bg-muted-foreground/20" />
      </div>
    </div>
  );
}

const HERO_SCREENS = [
  { id: "academix", node: <ScreenAcademix /> },
  { id: "reader", node: <ScreenReader /> },
  { id: "offline", node: <ScreenOffline /> },
];

function HeroStage() {
  const calm = useReducedMotion();
  const [frame, setFrame] = useState(0);
  const [held, setHeld] = useState(false);

  useEffect(() => {
    if (calm || held) return;
    const timer = window.setInterval(
      () => setFrame((n) => (n + 1) % HERO_SCREENS.length),
      4400,
    );
    return () => window.clearInterval(timer);
  }, [calm, held]);

  const screen = HERO_SCREENS[frame];

  return (
    <div
      aria-hidden="true"
      onMouseEnter={() => setHeld(true)}
      onMouseLeave={() => setHeld(false)}
      className="relative mx-auto w-full max-w-md lg:max-w-none"
    >
      {/* Satellite — offline chip */}
      <motion.div
        className="absolute -left-6 bottom-16 z-20 hidden w-28 border border-border bg-card p-3 shadow-xl sm:block"
        style={{ borderRadius: "var(--arch-sm)" }}
        animate={calm ? undefined : { y: [0, -9, 0] }}
        transition={{ duration: 7, repeat: Infinity, ease: "easeInOut" }}
      >
        <NexusIcon name="offline" size={20} className="text-primary" />
        <span className="mt-3 flex flex-col gap-2">
          <Bar className="w-full h-1.5" />
          <Bar className="w-2/3 h-1.5 bg-muted-foreground/20" />
        </span>
      </motion.div>

      {/* Satellite — notebook swatches */}
      <motion.div
        className="absolute -right-4 -top-7 z-20 hidden w-24 border border-border bg-card p-3 shadow-xl sm:block"
        style={{ borderRadius: "var(--arch-sm)" }}
        animate={calm ? undefined : { y: [0, 8, 0] }}
        transition={{ duration: 8, repeat: Infinity, ease: "easeInOut", delay: 0.5 }}
      >
        <span className="flex items-center gap-1.5">
          {THEMES.map((t) => (
            <span
              key={t.id}
              className="size-3.5 border border-border"
              style={{ background: t.swatch, borderRadius: "var(--arch-xs)" }}
            />
          ))}
        </span>
        <span className="mt-3 flex flex-col gap-2">
          <Bar className="w-full h-1.5" />
          <Bar className="w-1/2 h-1.5 bg-muted-foreground/20" />
        </span>
      </motion.div>

      {/* Main frame */}
      <div
        className="relative overflow-hidden border border-border bg-card shadow-[0_26px_70px_-34px_rgba(28,22,10,0.5)]"
        style={{ borderRadius: "var(--arch)" }}
      >
        <div className="flex items-center gap-1.5 border-b border-border px-4 py-3">
          <span className="size-2 rounded-full bg-destructive/45" />
          <span className="size-2 rounded-full bg-accent/60" />
          <span className="size-2 rounded-full bg-primary/40" />
          <span className="ml-2 h-3.5 flex-1 rounded-full bg-muted" />
        </div>

        <div className="relative h-[19rem] sm:h-[21rem]">
          <AnimatePresence mode="wait">
            <motion.div
              key={screen.id}
              className="absolute inset-0"
              initial={{ opacity: 0, x: 26 }}
              animate={{ opacity: 1, x: 0 }}
              exit={{ opacity: 0, x: -20 }}
              transition={{ duration: calm ? 0 : 0.55, ease: [0.22, 1, 0.36, 1] }}
            >
              {screen.node}
            </motion.div>
          </AnimatePresence>
        </div>

        <div className="flex items-center justify-between border-t border-border px-4 py-3">
          <span className="flex items-center gap-1.5">
            {HERO_SCREENS.map((s, n) => (
              <span
                key={s.id}
                className={cn(
                  "h-1.5 transition-all duration-300",
                  n === frame ? "w-6 bg-primary" : "w-1.5 bg-border",
                )}
              />
            ))}
          </span>
          <span className="font-serif text-[11px] font-bold tracking-[0.2em] text-muted-foreground">
            {String(frame + 1).padStart(2, "0")} / {String(HERO_SCREENS.length).padStart(2, "0")}
          </span>
        </div>
      </div>
    </div>
  );
}

function CheckMini() {
  return (
    <svg viewBox="0 0 16 16" fill="none" className="size-3" aria-hidden>
      <path
        d="M3 8.5 6.5 12 13 4.5"
        stroke="currentColor"
        strokeWidth="2.2"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

/* ==========================================================================
   TRUST ROW — one clean row of six. On phones the outer wrapper clips it
   and `.marquee-track` slides the duplicated list slowly; from sm up the
   duplicate hides and the row sits still.
   ========================================================================== */

function TrustItems() {
  return (
    <div className="flex shrink-0 items-center">
      {TRUST_ROW.map((t) => (
        <span
          key={t.label}
          className="flex items-center gap-2.5 whitespace-nowrap border-r border-border px-6 py-4 last:border-r-0 sm:px-8"
        >
          <NexusIcon name={t.icon} size={18} className="text-primary" />
          <span className="text-xs font-medium text-muted-foreground">{t.label}</span>
        </span>
      ))}
    </div>
  );
}
