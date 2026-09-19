/**
 * Types for lucide-react's deep icon files (`dist/esm/icons/*.js`).
 *
 * lucide-react publishes types only through its root barrel
 * (dist/lucide-react.d.ts); there are no per-icon declaration files. This
 * wildcard declaration gives the deep imports used by src/lib/lucide-shim.ts
 * the exact same type as the barrel exports, so the shim is type-invisible.
 */
declare module "lucide-react/dist/esm/icons/*" {
  import type { LucideIcon } from "lucide-react";

  const icon: LucideIcon;
  export default icon;
}
