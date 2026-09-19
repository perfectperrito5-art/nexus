import { Button } from "@/components/ui/button";
import { motion } from "framer-motion";
import { ArrowLeft } from "@phosphor-icons/react/dist/csr/ArrowLeft";
import { Feather } from "@phosphor-icons/react/dist/csr/Feather";
import { PenNib } from "@phosphor-icons/react/dist/csr/PenNib";
import { Quotes } from "@phosphor-icons/react/dist/csr/Quotes";
import { Sparkle } from "@phosphor-icons/react/dist/csr/Sparkle";
import { Star } from "@phosphor-icons/react/dist/csr/Star";
import { useNavigate } from "react-router";

export default function Literature() {
  const navigate = useNavigate();

  return (
    <div className="flex flex-col gap-10">
      <header className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <p className="annotation text-xl text-muted-foreground">The creative wing</p>
          <h1 className="font-serif text-3xl font-bold tracking-tight">Literature Hub</h1>
        </div>
        <span className="rounded-full bg-accent/20 px-3 py-1 text-[11px] font-bold uppercase tracking-widest text-accent">
          Arriving in Nexus v2
        </span>
      </header>

      <section className="paper-card notebook-margin relative overflow-hidden rounded-2xl px-6 py-16 text-center sm:px-10">
        <div className="ruled pointer-events-none absolute inset-0 opacity-60" />
        <div className="relative mx-auto flex max-w-xl flex-col items-center gap-4">
          <motion.span
            animate={{ y: [0, -6, 0] }}
            transition={{ repeat: Infinity, duration: 3, ease: "easeInOut" }}
            className="flex size-16 items-center justify-center rounded-3xl bg-primary/10 text-primary"
          >
            <Feather className="size-8" />
          </motion.span>
          <h2 className="font-serif text-4xl font-bold tracking-tight sm:text-5xl">
            Where words take flight
          </h2>
          <p className="text-sm leading-7 text-muted-foreground">
            Nexus v1 is all about <span className="font-semibold text-foreground">Academix</span> —
            the study side. In v2, the same hub grows a second wing for poetry,
            quotations, short stories and novels, written and shared by KIUT
            students.
          </p>
          <div className="mt-2 grid w-full max-w-md grid-cols-3 gap-3">
            {[
              { icon: PenNib, label: "Poetry & prose" },
              { icon: Quotes, label: "Quotations" },
              { icon: Star, label: "Stories & novels" },
            ].map((f) => (
              <div key={f.label} className="paper-card flex flex-col items-center gap-2 rounded-xl px-3 py-4">
                <f.icon className="size-5 text-primary" />
                <span className="text-xs font-medium">{f.label}</span>
              </div>
            ))}
          </div>
          <p className="mt-2 flex items-center gap-2 text-xs text-muted-foreground">
            <Sparkle className="size-3.5" />
            Its container is already reserved inside Nexus — same library, same
            offline reading, new world.
          </p>
          <Button onClick={() => navigate("/home")} className="mt-4">
            <ArrowLeft className="mr-2 size-4" /> Back to Academix
          </Button>
        </div>
      </section>
    </div>
  );
}