import { NexusIcon } from "@/components/icons/NexusIcon";

/**
 * Every section on a Nexus page opens the same way: a Fraunces title, an
 * optional quiet subtitle, an optional "more" link, and a hairline that turns
 * the page into an index. Home used to spell this out seven times with seven
 * slightly different flex gaps; one component is the consistency guarantee.
 */
export function SectionHead({
  title,
  subtitle,
  action,
}: {
  title: React.ReactNode;
  subtitle?: React.ReactNode;
  action?: React.ReactNode;
}) {
  return (
    <div className="mb-4">
      <div className="flex items-end justify-between gap-4">
        <div className="min-w-0">
          {subtitle && (
            <p className="annotation text-xl text-muted-foreground">{subtitle}</p>
          )}
          <h2 className="font-serif text-3xl font-bold tracking-tight">{title}</h2>
        </div>
        {action && <div className="shrink-0 py-4">{action}</div>}
      </div>
      <div className="section-rule mt-3" />
    </div>
  );
}

/** The recurring "see more of this" link, in the theme's primary ink. */
export function SeeMore({
  onClick,
  children = "See all",
}: {
  onClick: () => void;
  children?: React.ReactNode;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className="flex items-center gap-1 text-sm font-medium text-primary hover:underline"
    >
      {children}
      <NexusIcon name="arrow-right" size={16} />
    </button>
  );
}
