/**
 * Partnership strip: one clickable logo per partner, slogan underneath.
 * Neutral by design — no background tint, no heading copy, just the marks.
 * Adding a partner later is one entry in the partners array.
 */

export interface Partner {
  href: string;
  label: string;
  slogan: string;
  /** Logo image URL (admin-uploaded via settings, or the bundled fallback mark). */
  src: string;
}

export function PartnerLogos({
  partners,
  className,
}: {
  partners: Partner[];
  className?: string;
}) {
  return (
    <div className={className}>
      {partners.map((p) => (
        <a
          key={p.href}
          href={p.href}
          target="_blank"
          rel="noopener noreferrer"
          aria-label={`${p.label} — opens their website in a new tab`}
          className="group flex flex-col items-center gap-3 outline-none"
        >
          <img
            src={p.src}
            alt={`${p.label} logo`}
            loading="lazy"
            className="h-20 w-auto object-contain transition-transform duration-300 group-hover:-translate-y-1 group-focus-visible:-translate-y-1 sm:h-24"
          />
          <span className="annotation text-sm text-muted-foreground transition-colors group-hover:text-foreground group-focus-visible:text-foreground">
            “{p.slogan}”
          </span>
        </a>
      ))}
    </div>
  );
}
