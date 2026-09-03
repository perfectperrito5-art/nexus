import logo from "@/assets/logo.svg";
import { cn } from "@/lib/utils";

export function BrandMark({
  size = "md",
  className,
}: {
  size?: "sm" | "md" | "lg";
  className?: string;
}) {
  const img = size === "sm" ? "size-8" : size === "lg" ? "size-12" : "size-10";
  return (
    <img
      src={logo}
      alt="Nexus logo"
      className={cn("rounded-xl", img, className)}
    />
  );
}

export function BrandLockup({
  subtitle = "KIUT Study Hub",
  className,
}: {
  subtitle?: string;
  className?: string;
}) {
  return (
    <div className={cn("flex items-center gap-2.5", className)}>
      <BrandMark size="sm" />
      <div className="flex flex-col leading-tight">
        <span className="font-serif text-lg font-bold tracking-tight">
          Nexus
        </span>
        <span className="text-[10px] font-medium uppercase tracking-widest text-muted-foreground">
          {subtitle}
        </span>
      </div>
    </div>
  );
}