import { BrandMark } from "@/components/Brand";
import { ThemeSwitcher } from "@/components/theme/ThemeSwitcher";
import { Button } from "@/components/ui/button";
import { useAuth } from "@/hooks/use-auth";
import { APP_NAME, CATEGORIES } from "@/lib/constants";
import { api } from "@/convex/_generated/api";
import { useQuery } from "convex/react";
import { motion } from "framer-motion";
import { ArrowRight } from "@phosphor-icons/react/dist/csr/ArrowRight";
import { BookOpen } from "@phosphor-icons/react/dist/csr/BookOpen";
import { CloudArrowDown } from "@phosphor-icons/react/dist/csr/CloudArrowDown";
import { Feather } from "@phosphor-icons/react/dist/csr/Feather";
import { FileArrowUp } from "@phosphor-icons/react/dist/csr/FileArrowUp";
import { GraduationCap } from "@phosphor-icons/react/dist/csr/GraduationCap";
import { Books } from "@phosphor-icons/react/dist/csr/Books";
import { MagnifyingGlass } from "@phosphor-icons/react/dist/csr/MagnifyingGlass";
import { ShieldCheck } from "@phosphor-icons/react/dist/csr/ShieldCheck";
import { Sparkle } from "@phosphor-icons/react/dist/csr/Sparkle";
import { WifiSlash } from "@phosphor-icons/react/dist/csr/WifiSlash";
import { useNavigate } from "react-router";
import { useEffect, useState } from "react";
import { cn } from "@/lib/utils";

const fadeUp = {
  initial: { opacity: 0, y: 22 },
  animate: { opacity: 1, y: 0 },
};

export default function Landing() {
  const navigate = useNavigate();
  const { isAuthenticated, isLoading } = useAuth();
  const settings = useQuery(api.settings.getPublicSettings);
  const kiutLogoUrl = settings?.kiutLogoUrl ?? null;
  const clubLogoUrl = settings?.clubLogoUrl ?? null;
  const primaryCta = () => navigate(isAuthenticated ? "/home" : "/auth");
  const [scrolled, setScrolled] = useState(false);

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 24);
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);

  return (
    <div className="min-h-screen overflow-x-clip bg-background text-foreground">
      {/* ===== Nav — translucent, stays put while you scroll ===== */}
      <header
        className={cn(
          "sticky top-0 z-50 border-b backdrop-blur transition-colors duration-300",
          scrolled
            ? "border-border bg-background/90 shadow-[0_1px_16px_-8px_rgba(0,0,0,0.25)]"
            : "border-transparent bg-background/55",
        )}
      >
        <div className="mx-auto flex max-w-6xl items-center justify-between px-4 py-3 sm:px-6">
          <div className="flex items-center gap-3">
            <BrandMark size="sm" />
            <div className="flex flex-col leading-tight">
              <span className="font-serif text-lg font-bold tracking-tight">{APP_NAME}</span>
              <span className="text-[10px] font-medium uppercase tracking-widest text-muted-foreground">
                Digital Club · KIUT Tanzania
              </span>
            </div>
          </div>
          <div className="flex items-center gap-2">
            <ThemeSwitcher compact />
            {isLoading ? null : isAuthenticated ? (
              <Button onClick={() => navigate("/home")}>
                Open my hub <ArrowRight className="ml-2 size-4" />
              </Button>
            ) : (
              <Button onClick={() => navigate("/auth")}>Sign in</Button>
            )}
          </div>
        </div>
      </header>

      {/* ===== Hero ===== */}
      <section className="paper-card notebook-margin relative mx-4 mt-8 overflow-hidden rounded-3xl sm:mx-6 lg:mx-auto lg:mt-12 lg:max-w-6xl">
        <div className="ruled pointer-events-none absolute inset-0 opacity-60" />
        <div className="relative flex flex-col items-center px-6 py-20 text-center sm:py-28">
          <motion.div {...fadeUp} transition={{ duration: 0.5 }}>
            <span className="inline-flex items-center gap-2 rounded-full border border-border bg-card px-3 py-1.5 text-xs font-medium text-muted-foreground">
              <GraduationCap className="size-3.5 text-primary" />
              Kampala International University · Tanzania
            </span>
          </motion.div>

          <motion.h1
            {...fadeUp}
            transition={{ duration: 0.55, delay: 0.08 }}
            className="mt-6 font-serif text-5xl font-extrabold tracking-tight sm:text-7xl"
          >
            <span className="bg-gradient-to-r from-primary via-accent to-primary bg-clip-text text-transparent">
              {APP_NAME}
            </span>
          </motion.h1>

          <motion.p
            {...fadeUp}
            transition={{ duration: 0.55, delay: 0.16 }}
            className="annotation mt-4 text-2xl text-muted-foreground sm:text-3xl"
          >
            One campus. One study hub.
          </motion.p>

          <motion.p
            {...fadeUp}
            transition={{ duration: 0.55, delay: 0.24 }}
            className="mt-5 max-w-lg text-sm leading-7 text-muted-foreground sm:text-base"
          >
            Every past paper, lecture note and reference book on campus —
            gathered by students and lecturers, readable in your browser, and
            saved offline for the nights the data bundles run dry. Nothing to
            download, nothing to lose.
          </motion.p>

          <motion.div
            {...fadeUp}
            transition={{ duration: 0.55, delay: 0.32 }}
            className="mt-8 flex flex-col gap-3 sm:flex-row"
          >
            <Button size="lg" onClick={primaryCta} className="text-base">
              Start studying <ArrowRight className="ml-2 size-4" />
            </Button>
            <Button size="lg" variant="outline" onClick={() => navigate("/auth")}>
              Join the Digital Club
            </Button>
          </motion.div>

          <motion.div
            {...fadeUp}
            transition={{ duration: 0.55, delay: 0.4 }}
            className="mt-10 flex flex-wrap items-center justify-center gap-x-6 gap-y-2 text-xs text-muted-foreground"
          >
            <span className="flex items-center gap-1.5"><ShieldCheck className="size-3.5 text-primary" /> Students & lecturers</span>
            <span className="flex items-center gap-1.5"><WifiSlash className="size-3.5 text-primary" /> Read offline</span>
            <span className="flex items-center gap-1.5"><Books className="size-3.5 text-primary" /> Personal library</span>
            <span className="flex items-center gap-1.5"><Sparkle className="size-3.5 text-primary" /> Cool member badges</span>
          </motion.div>
        </div>
      </section>

      {/* ===== Two wings ===== */}
      <section className="mx-auto mt-16 max-w-6xl px-4 sm:px-6">
        <div className="text-center">
          <p className="annotation text-xl text-muted-foreground">Two wings, one hub</p>
          <h2 className="mt-1 font-serif text-3xl font-bold tracking-tight sm:text-4xl">
            A home for academics <span className="text-muted-foreground">&amp;</span> creativity
          </h2>
        </div>
        <div className="mt-8 grid gap-5 md:grid-cols-2">
          <motion.div
            initial={{ opacity: 0, x: -18 }}
            whileInView={{ opacity: 1, x: 0 }}
            viewport={{ once: true }}
            transition={{ duration: 0.5 }}
            className="paper-card notebook-margin group relative overflow-hidden rounded-2xl p-7"
          >
            <div className="flex items-center justify-between">
              <span className="nexus-ico-host text-primary">
                <BookOpen className="size-12" weight="duotone" />
              </span>
              <span className="rounded-full bg-emerald-100 px-2.5 py-1 text-[10px] font-bold uppercase tracking-widest text-emerald-800 dark:bg-emerald-500/15 dark:text-emerald-300">
                Live · v1
              </span>
            </div>
            <h3 className="mt-5 font-serif text-2xl font-bold">Academix</h3>
            <p className="mt-2 text-sm leading-6 text-muted-foreground">
              The study side of campus. Search past papers by programme, work
              through lecture notes, and open a reference book the night before
              the exam — everything readable here, and savable offline so exam
              season never depends on your bundle.
            </p>
            <div className="mt-5 flex flex-wrap gap-2">
              {CATEGORIES.map((c) => (
                <span
                  key={c.value}
                  className="inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-[11px] font-semibold"
                  style={{
                    backgroundColor: `color-mix(in srgb, ${c.color} 12%, transparent)`,
                    color: c.color,
                  }}
                >
                  <c.icon className="size-3" /> {c.label}
                </span>
              ))}
            </div>
            <Button className="mt-6" onClick={() => navigate(isAuthenticated ? "/home" : "/auth")}>
              Explore Academix <ArrowRight className="ml-2 size-4" />
            </Button>
          </motion.div>

          <motion.div
            initial={{ opacity: 0, x: 18 }}
            whileInView={{ opacity: 1, x: 0 }}
            viewport={{ once: true }}
            transition={{ duration: 0.5 }}
            className="paper-card group relative overflow-hidden rounded-2xl border-dashed p-7 opacity-90"
          >
            <div className="flex items-center justify-between">
              <span className="nexus-ico-host text-accent">
                <Feather className="size-12" weight="duotone" />
              </span>
              <span className="rounded-full bg-accent/20 px-2.5 py-1 text-[10px] font-bold uppercase tracking-widest text-accent">
                Coming in v2
              </span>
            </div>
            <h3 className="mt-5 font-serif text-2xl font-bold">Literature Hub</h3>
            <p className="mt-2 text-sm leading-6 text-muted-foreground">
              The creative wing of the hub — poetry, quotations, short stories
              and novels written and shared by KIUT students. Its home inside
              Nexus is already reserved; the words are on their way.
            </p>
            <div className="mt-5 flex flex-wrap gap-2">
              {["Poetry", "Quotations", "Stories", "Novels"].map((t) => (
                <span key={t} className="rounded-full border border-border bg-muted px-2.5 py-1 text-[11px] font-medium text-muted-foreground">
                  {t}
                </span>
              ))}
            </div>
            <Button variant="outline" className="mt-6" onClick={() => navigate("/literature")}>
              See the preview
            </Button>
          </motion.div>
        </div>
      </section>

      {/* ===== How it works ===== */}
      <section className="mx-auto mt-16 max-w-6xl px-4 sm:px-6">
        <div className="text-center">
          <p className="annotation text-xl text-muted-foreground">Three steps</p>
          <h2 className="mt-1 font-serif text-3xl font-bold tracking-tight sm:text-4xl">
            From upload to offline study
          </h2>
        </div>
        <div className="mt-8 grid gap-5 md:grid-cols-3">
          {[
            {
              icon: FileArrowUp,
              step: "01",
              title: "Upload",
              body: "Lecturers and students upload; admins approve.",
            },
            {
              icon: MagnifyingGlass,
              step: "02",
              title: "Discover",
              body: "Search by course, open in your browser.",
            },
            {
              icon: CloudArrowDown,
              step: "03",
              title: "Save offline",
              body: "Save when Online, read anywhere — zero megabytes.",
            },
          ].map((s, i) => (
            <motion.div
              key={s.step}
              initial={{ opacity: 0, y: 18 }}
              whileInView={{ opacity: 1, y: 0 }}
              viewport={{ once: true }}
              transition={{ duration: 0.45, delay: i * 0.08 }}
              className="paper-card relative overflow-hidden rounded-2xl p-6"
            >
              <span className="absolute -right-2 -top-3 font-serif text-6xl font-extrabold text-muted-foreground/10">
                {s.step}
              </span>
              <span className="text-primary">
                <s.icon className="size-10" weight="duotone" />
              </span>
              <h3 className="mt-4 font-serif text-xl font-bold">{s.title}</h3>
              <p className="mt-2 text-sm leading-6 text-muted-foreground">{s.body}</p>
            </motion.div>
          ))}
        </div>
      </section>

      {/* ===== Features ===== */}
      <section className="mx-auto mt-16 max-w-6xl px-4 sm:px-6">
        <div className="paper-card relative overflow-hidden rounded-3xl p-8 sm:p-12">
          <div className="ruled pointer-events-none absolute inset-0 opacity-40" />
          <div className="relative grid gap-8 lg:grid-cols-2 lg:items-center">
            <div>
              <p className="annotation text-xl text-muted-foreground">Built for KIUT</p>
              <h2 className="mt-1 font-serif text-3xl font-bold tracking-tight sm:text-4xl">
                The study hub that moves with you
              </h2>
              <p className="mt-4 max-w-lg text-sm leading-7 text-muted-foreground">
                Install Nexus like an app. Pick your notebook. Wear your badge.
              </p>
              <ul className="mt-6 space-y-3 text-sm">
                {[
                  "Installable app",
                  "5 notebook themes — including KIUT",
                  "Badges: Student, CR, Lecturer — or custom",
                  "Approved by the Digital Club of KIUT",
                ].map((f) => (
                  <li key={f} className="flex items-start gap-2.5">
                    <span className="mt-0.5 flex size-5 shrink-0 items-center justify-center rounded-full bg-primary/15 text-primary">
                      <CheckMini />
                    </span>
                    <span className="leading-6">{f}</span>
                  </li>
                ))}
              </ul>
            </div>
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
              {[
                { name: "Paper", swatch: "#f6f1e3" },
                { name: "Midnight", swatch: "#16130c" },
                { name: "Golden", swatch: "#231a08" },
                { name: "Digital Club", swatch: "#070d13" },
                { name: "KIUT", swatch: "#175247" },
              ].map((t, i) => (
                <motion.div
                  key={t.name}
                  initial={{ opacity: 0, scale: 0.94 }}
                  whileInView={{ opacity: 1, scale: 1 }}
                  viewport={{ once: true }}
                  transition={{ delay: i * 0.06 }}
                  className="paper-card flex flex-col items-center gap-2 rounded-2xl p-5"
                >
                  <span
                    className="h-14 w-14 rounded-xl border border-border shadow-inner"
                    style={{ background: t.swatch }}
                  />
                  <span className="font-serif font-semibold">{t.name}</span>
                </motion.div>
              ))}
            </div>
          </div>
        </div>
      </section>

      {/* ===== CTA ===== */}
      <section className="mx-auto mt-16 max-w-6xl px-4 pb-20 sm:px-6">
        <div className="notebook-margin paper-card flex flex-col items-center gap-5 rounded-3xl p-10 text-center sm:p-14">
          <h2 className="max-w-xl font-serif text-3xl font-bold tracking-tight sm:text-4xl">
            Your campus knowledge, in one hub.
          </h2>
          <p className="max-w-md text-sm leading-6 text-muted-foreground">
            Join the Digital Club of KIUT on {APP_NAME} — start studying today.
          </p>
          <Button size="lg" onClick={primaryCta} className="text-base">
            {isAuthenticated ? "Open my hub" : "Get started free"} <ArrowRight className="ml-2 size-4" />
          </Button>
        </div>
      </section>

      {/* ===== Colophon (footer) ===== */}
      <footer className="mt-20 border-t border-border bg-card/40">
        <div className="mx-auto max-w-6xl px-4 py-12 sm:px-6">
          {/* Masthead — like a university-press imprint line */}
          <div className="flex flex-col items-start justify-between gap-6 border-b border-border pb-8 md:flex-row md:items-center">
            <div className="flex items-center gap-3">
              <BrandMark size="md" />
              <div className="flex flex-col leading-tight">
                <span className="font-serif text-xl font-bold tracking-tight">{APP_NAME}</span>
                <span className="text-[10px] font-medium uppercase tracking-[0.18em] text-muted-foreground">
                  KIUT Study Hub · Est. {new Date().getFullYear()}
                </span>
              </div>
            </div>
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
                  <span className="rounded-full border border-border px-2 py-0.5 text-[10px] uppercase tracking-wider text-muted-foreground/80">
                    soon
                  </span>
                </li>
              </ul>
            </div>
            <div>
              <p className="text-[11px] font-semibold uppercase tracking-[0.16em] text-primary">
                The club
              </p>
              <div className="mt-4 flex items-center gap-4">
                <PartnerFooterBadge
                  src={kiutLogoUrl}
                  fallback="KIUT"
                  label="Kampala International University in Tanzania"
                  accent="#175247"
                />
                <div className="min-w-0">
                  <p className="truncate text-sm font-medium text-foreground">KIUT</p>
                  <p className="annotation text-sm text-muted-foreground">“Explore the heights”</p>
                </div>
              </div>
              <div className="mt-4 flex items-center gap-4">
                <PartnerFooterBadge
                  src={clubLogoUrl}
                  fallback="DC"
                  label="Digital Club of KIUT"
                  accent="#b08a3e"
                />
                <div className="min-w-0">
                  <p className="truncate text-sm font-medium text-foreground">Digital Club</p>
                  <p className="annotation text-sm text-muted-foreground">“Twende Kidigitali”</p>
                </div>
              </div>
            </div>
          </div>

          {/* Imprint line */}
          <div className="border-t border-border pt-6 text-center text-[11px] text-muted-foreground/80">
            <p>
              © {new Date().getFullYear()} {APP_NAME} · Digital Club of KIUT. Study
              materials remain the property of their respective owners.
            </p>
          </div>
        </div>
      </footer>
    </div>
  );
}

function CheckMini() {
  return (
    <svg viewBox="0 0 16 16" fill="none" className="size-3" aria-hidden>
      <path d="M3 8.5 6.5 12 13 4.5" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}
/** Partner logo for the footer — free-standing image (no container), initials when no logo is uploaded. */
function PartnerFooterBadge({
  src,
  fallback,
  label,
  accent,
}: {
  src: string | null | undefined;
  fallback: string;
  label: string;
  accent: string;
}) {
  return src ? (
    <img
      src={src}
      alt={label}
      title={label}
      className="size-11 shrink-0 object-contain"
    />
  ) : (
    <span
      title={label}
      className="font-serif text-sm font-bold"
      style={{ color: accent }}
    >
      {fallback}
    </span>
  );
}
