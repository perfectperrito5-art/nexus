import type { CSSProperties, ReactNode } from "react";
import { useId } from "react";
import type { NexusLogoVariant } from "./nexusShapes";
import { buildShapes } from "./nexusShapes";

/* ==========================================================================
   NEXUS WATERMARK — the same drawing (D3 density) tiled over a document.

   Drop inside any `position: relative` container (e.g. the document viewer).
   It covers the container, ignores clicks and text selection, and uses
   currentColor, so it follows the theme automatically.

   Brand rule: symbol-only at ~6% opacity in-document (thin line art needs a
   touch more opacity than a solid shape to stay visible); full/horizontal
   marks are reserved for exported covers, not live reading surfaces.
   ========================================================================== */

export default function NexusWatermark({
  variant = "symbol",
  mode = "tile",
  opacity = 0.06,
  rotate = -24,
  size = 150,
  gap = 130,
  label,
  color = "currentColor",
  zIndex = 5,
  className = "",
  style,
}: {
  variant?: "symbol" | "full" | "horizontal";
  mode?: "tile" | "center";
  opacity?: number;
  rotate?: number;
  size?: number;
  gap?: number;
  label?: string;
  color?: string;
  zIndex?: number;
  className?: string;
  style?: CSSProperties;
}) {
  const uid = useId().replace(/:/g, "");
  const patId = `nx-wm-${uid}`;
  const kind: NexusLogoVariant = variant === "full" ? "stacked" : variant;
  const { w, h, nodes } = buildShapes({ variant: kind, tagline: kind !== "symbol" });
  const scale = size / w;
  const mw = size,
    mh = h * scale;
  const labelH = label ? 26 : 0;
  const tileW = mw + gap,
    tileH = mh + labelH + gap;

  const mark: ReactNode = (
    <g opacity={opacity}>
      <g transform={`scale(${scale})`}>{nodes}</g>
      {label ? (
        <text
          x={mw / 2}
          y={mh + 20}
          textAnchor="middle"
          fontSize="13"
          fill="currentColor"
          fontFamily="system-ui, sans-serif"
          letterSpacing="1.5"
        >
          {label}
        </text>
      ) : null}
    </g>
  );

  return (
    <div
      aria-hidden="true"
      className={className}
      style={{
        position: "absolute",
        inset: 0,
        overflow: "hidden",
        pointerEvents: "none",
        userSelect: "none",
        color,
        zIndex,
        ...style,
      }}
    >
      {mode === "tile" ? (
        <svg width="100%" height="100%" xmlns="http://www.w3.org/2000/svg">
          <defs>
            <pattern
              id={patId}
              patternUnits="userSpaceOnUse"
              width={tileW}
              height={tileH}
              patternTransform={`rotate(${rotate})`}
            >
              <g transform={`translate(${gap / 2} ${gap / 2})`}>{mark}</g>
            </pattern>
          </defs>
          <rect width="100%" height="100%" fill={`url(#${patId})`} />
        </svg>
      ) : (
        <svg
          viewBox={`0 0 ${w} ${h}`}
          style={{
            position: "absolute",
            left: "50%",
            top: "50%",
            width: "min(60%, 520px)",
            transform: `translate(-50%, -50%) rotate(${rotate}deg)`,
            opacity,
            overflow: "visible",
          }}
        >
          {nodes}
        </svg>
      )}
    </div>
  );
}
