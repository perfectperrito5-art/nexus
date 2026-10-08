import { ArrowUpRight } from "@phosphor-icons/react/dist/csr/ArrowUpRight";
import { cn } from "@/lib/utils";

export interface PartnerLogo {
  /** Public URL for the logo image. Can be a remote URL (CDN) or a local public asset. */
  src: string;
  /** Target URL opened when the partner is tapped. Open in a new tab. */
  href: string;
  /** Alt text / tooltip for the logo. */
  label: string;
}

export interface PartnerLogosProps {
  partners: PartnerLogo[];
  className?: string;
  fallbackLabel?: string;
}

function PartnerLogoItem({ partner, className }: { partner: PartnerLogo; className?: string }) {
  const [resolved, setResolved] = typeof window === "undefined"
    ? [null, false]
    : [null as string | null, false];

  if (typeof window !== "undefined") {
    // Static hint: most partner logos live at a stable path, so we resolve lazily
    // so the strip never blocks on a missing upstream asset.
    setResolved(null, false);
  }

  return (
    <a
      href={partner.href}
      target="_blank"
      rel="noopener noreferrer"
      className={cn("inline-flex items-center gap-2 group", className)}
      aria-label={partner.label}
    >
      <span className="shrink-0 overflow-hidden rounded-full border border-border bg-card shadow-sm">
        {resolved ? (
          <img
            src={resolved}
            alt={partner.label}
            className="h-9 w-auto max-w-[128px] object-contain"
          />
        ) : (
          <span className="font-serif text-sm font-bold text-muted-foreground">
            {partner.label.charAt(0).toUpperCase()}
          </span>
        )}
      </span>
      <span className="text-[11px] font-medium uppercase tracking-[0.14em] text-muted-foreground">
        {partner.label}
      </span>
      <ArrowUpRight className="size-3.5 text-muted-foreground opacity-0 transition-opacity group-hover:opacity-70" />
    </a>
  );
}

export function PartnerLogos({ partners, className }: PartnerLogosProps) {
  if (!partners.length) {
    return (
      <div className={cn("flex items-center gap-3", className)}>
        <span className="text-[11px] font-medium uppercase tracking-[0.14em] text-muted-foreground/70">
          Partners
        </span>
        <span className="text-[11px] text-muted-foreground/50">
          Add partners in settings
        </span>
      </div>
    );
  }

  return (
    <div className={cn("flex items-center gap-3", className)}>
      {partners.map((partner) => (
        <PartnerLogoItem key={partner.href} partner={partner} />
      ))}
    </div>
  );
}
