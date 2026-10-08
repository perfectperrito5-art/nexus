interface PartnerLogo {
  href: string;
  label: string;
  slogan?: string;
}

export interface PartnerLogosProps {
  anchors?: PartnerLogo[];
  className?: string;
}

export function PartnerLogos({
  anchors,
  className,
}: PartnerLogosProps) {
  const items: PartnerLogo[] = anchors ?? [];

  return (
    <div className={className}>
      {items.map(({ href, label, slogan }) => (
        <a
          key={href}
          href={href}
          target="_blank"
          rel="noopener noreferrer"
          className="group inline-flex items-center gap-3 border border-border bg-card px-4 py-3 transition-all duration-200 hover:bg-muted hover:shadow-[0_1px_0_0_var(--border)] active:scale-[0.99] focus-visible:outline-2 focus-visible:outline-ring/50 focus-visible:outline-offset-2"
          style={{ borderRadius: "var(--arch-xs)" }}
        >
          <span className="block font-serif text-[11px] font-bold uppercase tracking-[0.24em] text-muted-foreground group-hover:text-foreground transition-colors">
            {label}
            {slogan ? (
              <span className="block text-[10px] font-medium italic tracking-wide text-muted-foreground group-hover:text-muted-foreground/90">
                “{slogan}”
              </span>
            ) : null}
          </span>
        </a>
      ))}
    </div>
  );
}
