import NexusLogo from "@/components/brand/NexusLogo";
import { cn } from "@/lib/utils";

/* The brand components wrap the one Nexus logo (see brand/NexusLogo.tsx):
 * a single flat, currentColor drawing that follows every theme. The wordmark
 * is always the outlined Fraunces SVG — never live text — so there is only
 * ever one Nexus. */

export function BrandMark({
  size = "md",
  className,
}: {
  size?: "sm" | "md" | "lg";
  className?: string;
}) {
  const h = size === "sm" ? "h-8" : size === "lg" ? "h-12" : "h-10";
  return <NexusLogo variant="symbol" height="100%" className={cn(h, "w-auto", className)} />;
}

export function BrandLockup({
  height = 40,
  tagline = true,
  className,
}: {
  height?: number;
  /** "KIUT STUDY HUB" under the wordmark. */
  tagline?: boolean;
  className?: string;
}) {
  return (
    <NexusLogo
      variant="horizontal"
      tagline={tagline}
      height={height}
      title="Nexus · KIUT Study Hub"
      className={className}
    />
  );
}
