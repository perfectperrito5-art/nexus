import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Button } from "@/components/ui/button";
import { THEMES } from "@/lib/constants";
import { Check } from "@phosphor-icons/react/dist/csr/Check";
import { NexusIcon } from "@/components/icons/NexusIcon";
import { useTheme } from "./ThemeProvider";
import { cn } from "@/lib/utils";

export function ThemeSwitcher({
  compact = false,
  triggerClassName,
}: {
  compact?: boolean;
  /** Extra classes for the trigger button (sizing in the desktop cluster). */
  triggerClassName?: string;
}) {
  const { theme, setTheme } = useTheme();

  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button
          variant="ghost"
          size="icon"
          aria-label="Change theme"
          title="Theme"
          className={cn("arch-sm", triggerClassName)}
        >
          <NexusIcon name="theme" size={26} />
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-56">
        <DropdownMenuLabel className="annotation text-lg text-muted-foreground">
          Pick a notebook…
        </DropdownMenuLabel>
        <DropdownMenuSeparator />
        {THEMES.map((t) => {
          const active = theme === t.id;
          return (
            <DropdownMenuItem
              key={t.id}
              onClick={() => setTheme(t.id)}
              className="cursor-pointer justify-between gap-3"
            >
              <span className="flex items-center gap-3">
                <span
                  aria-hidden
                  className="size-4 rounded-full border border-border shadow-inner"
                  style={{ background: t.swatch }}
                />
                <span className="flex flex-col leading-tight">
                  <span>{t.label}</span>
                  <span className="text-xs text-muted-foreground">{t.sub}</span>
                </span>
              </span>
              {active && <Check className="size-4 text-primary" />}
            </DropdownMenuItem>
          );
        })}
        {!compact && (
          <div className="mt-2 border-t border-border px-3 py-2 text-[11px] text-muted-foreground">
            Your theme is saved on this device.
          </div>
        )}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}