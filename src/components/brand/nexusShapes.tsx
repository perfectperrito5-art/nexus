import { CAP, SYMBOL_D, SYMBOL_H, SYMBOL_W, TAGLINE_CAP, TAGLINE_D, WORDMARK_D, WORDMARK_W } from "./nexusPaths";
import type { ReactNode } from "react";

/* Shapes + lockup geometry shared by NexusLogo and NexusWatermark.
   Brand rules encoded here: flat single-colour (currentColor) drawing, and
   the pack's lockup proportions (tagline letterspaced to wordmark width). */

export type NexusLogoVariant = "stacked" | "horizontal" | "symbol" | "wordmark";

/** Layout constants — identical to the brand pack's lockup rules. */
const STACK_SYM = 420,
  STACK_GAP = 60,
  TAG_GAP = 64;
const HORIZ_SYM = 250,
  HORIZ_SCALE = 0.62,
  HORIZ_GAP = 50;

type ShapeOptions = {
  variant: NexusLogoVariant;
  tagline: boolean;
};

/** Shapes only (no <svg>), reused by NexusWatermark. */
export function buildShapes({ variant, tagline }: ShapeOptions): {
  w: number;
  h: number;
  nodes: ReactNode;
} {
  const symbol = (scale: number) => (
    <g transform={`scale(${scale})`}>
      <path fill="currentColor" fillRule="evenodd" d={SYMBOL_D} />
    </g>
  );
  const symH = (w: number) => (SYMBOL_H * w) / SYMBOL_W;
  const taglinePath = (x: number, y: number, scale: number) =>
    tagline ? (
      <path
        fill="currentColor"
        fillOpacity={0.75}
        d={TAGLINE_D}
        transform={`translate(${x} ${y}) scale(${scale})`}
      />
    ) : null;

  if (variant === "symbol") {
    return { w: SYMBOL_W, h: SYMBOL_H, nodes: symbol(1) };
  }
  if (variant === "wordmark") {
    return {
      w: WORDMARK_W,
      h: CAP + 4,
      nodes: <path fill="currentColor" d={WORDMARK_D} transform={`translate(0 ${CAP + 2})`} />,
    };
  }
  if (variant === "horizontal") {
    const sh = symH(HORIZ_SYM);
    const s = HORIZ_SYM / SYMBOL_W;
    const wh = CAP * HORIZ_SCALE;
    const block = tagline ? wh + 30 + TAGLINE_CAP * HORIZ_SCALE : wh;
    const top = (sh - block) / 2;
    const base = top + wh;
    const wx = HORIZ_SYM + HORIZ_GAP;
    return {
      w: wx + WORDMARK_W * HORIZ_SCALE,
      h: sh,
      nodes: (
        <>
          {symbol(s)}
          <path
            fill="currentColor"
            d={WORDMARK_D}
            transform={`translate(${wx} ${base}) scale(${HORIZ_SCALE})`}
          />
          {taglinePath(wx, base + 30 + TAGLINE_CAP * HORIZ_SCALE, HORIZ_SCALE)}
        </>
      ),
    };
  }
  // stacked
  const sh = symH(STACK_SYM);
  const s = STACK_SYM / SYMBOL_W;
  const base = sh + STACK_GAP + CAP;
  const tagY = base + TAG_GAP + TAGLINE_CAP;
  return {
    w: WORDMARK_W,
    h: tagY,
    nodes: (
      <>
        <g transform={`translate(${(WORDMARK_W - STACK_SYM) / 2} 0) scale(${s})`}>
          <path fill="currentColor" fillRule="evenodd" d={SYMBOL_D} />
        </g>
        <path fill="currentColor" d={WORDMARK_D} transform={`translate(0 ${base})`} />
        {taglinePath(0, tagY, 1)}
      </>
    ),
  };
}
