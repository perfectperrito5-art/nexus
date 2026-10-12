import type { CSSProperties } from "react";
import { buildShapes } from "./nexusShapes";
import type { NexusLogoVariant } from "./nexusShapes";
import "./nexus-logo.css";

/* ==========================================================================
   NEXUS LOGO — the one wordmark, everywhere.

   Brand rules encoded here:
   - Flat, single colour: everything paints with `currentColor`, and
     .nexus-logo inherits the theme's --primary (see nexus-logo.css), so one
     asset covers all seven app themes. No gradients, no per-theme copies.
   - One drawing, three densities: this component is the product logo
     (D2). The app/PWA icon (D1) lives in public/favicon.svg + the icon PNGs;
     the full-detail art (D3) is the same symbol used by NexusWatermark and
     print. Same geometry at every size.
   - Tagline "KIUT STUDY HUB" is letterspaced to the wordmark's exact width
     (the pack's lockup rule) and drawn at reduced opacity so it reads as a
     supporting line, never competing with the wordmark.
   ========================================================================== */

/**
 * <NexusLogo variant="horizontal" height={40} />
 *  - variant:   'stacked' | 'horizontal' | 'symbol' | 'wordmark'
 *  - tagline:   show "KIUT STUDY HUB" (stacked / horizontal only). Default: on for stacked.
 *  - width/height: CSS sizes; the ungiven side scales by aspect ratio.
 * Colour follows the theme via CSS `color`; override with any `color` style/class.
 */
export default function NexusLogo({
  variant = "stacked",
  tagline,
  width,
  height,
  className = "",
  style,
  title = "Nexus, KIUT Study Hub",
}: {
  variant?: NexusLogoVariant;
  tagline?: boolean;
  width?: number | string;
  height?: number | string;
  className?: string;
  style?: CSSProperties;
  title?: string;
}) {
  const showTag = tagline ?? variant === "stacked";
  const { w, h, nodes } = buildShapes({ variant, tagline: showTag });
  const size = width || height ? { width, height } : { height: 64 };

  return (
    <svg
      role="img"
      aria-label={title}
      viewBox={`0 0 ${w} ${h}`}
      className={`nexus-logo ${className}`.trim()}
      style={{ ...size, ...style }}
    >
      <title>{title}</title>
      {nodes}
    </svg>
  );
}
