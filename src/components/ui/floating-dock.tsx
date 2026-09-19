import {
  AnimatePresence,
  motion,
  useMotionValue,
  useSpring,
  useTransform,
  type MotionValue,
} from "framer-motion";
import { CaretUp } from "@phosphor-icons/react/dist/csr/CaretUp";
import type { Icon } from "@phosphor-icons/react/lib";
import { useRef, useState, type ReactNode } from "react";
import { NavLink, useLocation } from "react-router";
import { cn } from "@/lib/utils";

export type DockItem = {
  title: string;
  icon: Icon;
  to: string;
};

/** One dock: proximity hover on desktop, expand/collapse on mobile. */
export function FloatingDock({
  items,
  desktopClassName,
  mobileClassName,
}: {
  items: DockItem[];
  desktopClassName?: string;
  mobileClassName?: string;
}) {
  return (
    <>
      <FloatingDockDesktop items={items} className={desktopClassName} />
      <FloatingDockMobile items={items} className={mobileClassName} />
    </>
  );
}

/** Mobile: a single arch tab that unfolds the destinations upward. */
export function FloatingDockMobile({
  items,
  className,
}: {
  items: DockItem[];
  className?: string;
}) {
  const [open, setOpen] = useState(false);
  const location = useLocation();
  const isActive = (to: string) =>
    to === "/home" ? location.pathname === "/home" : location.pathname.startsWith(to);

  return (
    <div className={cn("relative block lg:hidden", className)}>
      <AnimatePresence>
        {open && (
          <motion.div
            layoutId="nexus-dock-mobile"
            className="arch-card absolute inset-x-0 bottom-full mb-3 flex flex-col gap-2 border border-border bg-card/95 p-2 shadow-lg backdrop-blur"
          >
            {items.map((item, idx) => {
              const active = isActive(item.to);
              return (
                <motion.div
                  key={item.title}
                  initial={{ opacity: 0, y: 12 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: 12, transition: { delay: idx * 0.04 } }}
                  transition={{ delay: (items.length - 1 - idx) * 0.04 }}
                >
                  <NavLink
                    to={item.to}
                    onClick={() => setOpen(false)}
                    className={cn(
                      "flex items-center gap-3 rounded-[10px_10px_6px_6px] px-3 py-2.5 text-sm font-medium transition-colors",
                      active
                        ? "bg-[color-mix(in_srgb,var(--primary)_12%,transparent)] text-primary"
                        : "text-muted-foreground hover:bg-[color-mix(in_srgb,var(--secondary)_65%,transparent)] hover:text-foreground",
                    )}
                  >
                    <item.icon className="size-5" weight={active ? "fill" : "regular"} />
                    {item.title}
                  </NavLink>
                </motion.div>
              );
            })}
          </motion.div>
        )}
      </AnimatePresence>

      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        aria-label={open ? "Close navigation" : "Open navigation"}
        aria-expanded={open}
        className="arch-card flex h-12 w-12 items-center justify-center border border-border bg-card/95 shadow-lg backdrop-blur"
      >
        <motion.span animate={{ rotate: open ? 180 : 0 }} transition={{ duration: 0.2 }}>
          <CaretUp className="size-5 text-primary" weight="bold" />
        </motion.span>
      </button>
    </div>
  );
}

/** Desktop: a dock whose icons swell toward the pointer. */
export function FloatingDockDesktop({
  items,
  className,
}: {
  items: DockItem[];
  className?: string;
}) {
  const mouseX = useMotionValue(Infinity);

  return (
    <motion.div
      onMouseMove={(e) => mouseX.set(e.pageX)}
      onMouseLeave={() => mouseX.set(Infinity)}
      className={cn(
        "mx-auto hidden h-16 items-end gap-3 border border-border bg-card/90 px-3 pb-2.5 shadow-lg backdrop-blur lg:flex",
        "arch-card",
        className,
      )}
    >
      {items.map((item) => (
        <DockIcon key={item.title} mouseX={mouseX} {...item} />
      ))}
    </motion.div>
  );
}

function DockIcon({
  mouseX,
  title,
  icon: IconComp,
  to,
}: {
  mouseX: MotionValue<number>;
  title: string;
  icon: Icon;
  to: string;
}) {
  const ref = useRef<HTMLDivElement>(null);

  const distance = useTransform(mouseX, (val) => {
    const bounds = ref.current?.getBoundingClientRect() ?? { x: 0, width: 0 };
    return val - bounds.x - bounds.width / 2;
  });

  const sizeSpring = { mass: 0.1, stiffness: 150, damping: 12 };
  const width = useSpring(useTransform(distance, [-150, 0, 150], [44, 76, 44]), sizeSpring);
  const height = useSpring(useTransform(distance, [-150, 0, 150], [44, 76, 44]), sizeSpring);
  const iconSize = useSpring(useTransform(distance, [-150, 0, 150], [22, 36, 22]), sizeSpring);

  const [hovered, setHovered] = useState(false);
  const location = useLocation();
  const active = to === "/home" ? location.pathname === "/home" : location.pathname.startsWith(to);

  return (
    <NavLink to={to} aria-label={title}>
      <motion.div
        ref={ref}
        style={{ width, height }}
        onMouseEnter={() => setHovered(true)}
        onMouseLeave={() => setHovered(false)}
        className={cn(
          "relative flex aspect-square items-center justify-center rounded-[12px_12px_7px_7px] transition-colors",
          active
            ? "bg-[color-mix(in_srgb,var(--primary)_14%,transparent)] text-primary"
            : "bg-[color-mix(in_srgb,var(--secondary)_70%,transparent)] text-muted-foreground hover:text-foreground",
        )}
      >
        <AnimatePresence>
          {hovered && (
            <motion.div
              initial={{ opacity: 0, y: 8, x: "-50%" }}
              animate={{ opacity: 1, y: 0, x: "-50%" }}
              exit={{ opacity: 0, y: 2, x: "-50%" }}
              className="absolute -top-9 left-1/2 w-fit whitespace-pre rounded-[8px_8px_5px_5px] border border-border bg-popover px-2.5 py-1 text-xs font-medium text-popover-foreground shadow-md"
            >
              {title}
            </motion.div>
          )}
        </AnimatePresence>
        <motion.div style={{ width: iconSize, height: iconSize }} className="flex items-center justify-center">
          <IconComp className="h-full w-full" weight={active ? "fill" : "regular"} />
        </motion.div>
      </motion.div>
    </NavLink>
  );
}
