import * as React from 'react';
import {
  SYMBOL_W, SYMBOL_H, SYMBOL_D, SYMBOL_BOLD_D,
  WORDMARK_W, CAP, WORDMARK_D,
  TAGLINE_D, TAGLINE_CAP,
} from './nexusPaths';
import { NEXUS_LOGO_THEMES } from './nexusThemes';
import './nexus-logo.css';

let counter = 0;
function useUid() {
  if (typeof React.useId === 'function') return React.useId().replace(/:/g, '');
  const ref = React.useRef(null);
  if (!ref.current) ref.current = 'nx' + ++counter;
  return ref.current;
}

/** Gradient + fill helper. mono => currentColor, otherwise theme gradient. */
function useFill(mono) {
  const uid = useUid();
  const gid = `nx-grad-${uid}`;
  const defs = mono ? null : (
    <defs>
      <linearGradient id={gid} x1="0" y1="0" x2="0.35" y2="1">
        <stop offset="0" style={{ stopColor: 'var(--nx-logo-1)' }} />
        <stop offset="0.5" style={{ stopColor: 'var(--nx-logo-2)' }} />
        <stop offset="1" style={{ stopColor: 'var(--nx-logo-3)' }} />
      </linearGradient>
    </defs>
  );
  return { fill: mono ? 'currentColor' : `url(#${gid})`, defs };
}

// Layout constants (match the exported SVG files)
const STACK_SYM = 420, STACK_GAP = 60, TAG_GAP = 64;
const HORIZ_SYM = 250, HORIZ_SCALE = 0.62, HORIZ_GAP = 50;

/** Shapes only (no <svg>), reused by the watermark. Returns { w, h, nodes }. */
export function buildShapes({ variant = 'stacked', tagline = true, fill, taglineFill }) {
  const symH = (s) => (SYMBOL_H * s) / SYMBOL_W;
  if (variant === 'symbol') {
    return { w: SYMBOL_W, h: SYMBOL_H, nodes: <path fill={fill} fillRule="evenodd" d={SYMBOL_D} /> };
  }
  if (variant === 'wordmark') {
    return { w: WORDMARK_W, h: CAP + 6, nodes: <path fill={fill} d={WORDMARK_D} transform={`translate(0 ${CAP + 2})`} /> };
  }
  if (variant === 'horizontal') {
    const sh = symH(HORIZ_SYM), s = HORIZ_SYM / SYMBOL_W;
    const wh = CAP * HORIZ_SCALE;
    const block = tagline ? wh + 30 + TAGLINE_CAP * HORIZ_SCALE : wh;
    const top = (sh - block) / 2, base = top + wh, wx = HORIZ_SYM + HORIZ_GAP;
    return {
      w: wx + WORDMARK_W * HORIZ_SCALE, h: sh,
      nodes: (
        <>
          <g transform={`scale(${s})`}><path fill={fill} fillRule="evenodd" d={SYMBOL_D} /></g>
          <path fill={fill} d={WORDMARK_D} transform={`translate(${wx} ${base}) scale(${HORIZ_SCALE})`} />
          {tagline && (
            <path fill={taglineFill || fill} d={TAGLINE_D}
              transform={`translate(${wx} ${base + 30 + TAGLINE_CAP * HORIZ_SCALE}) scale(${HORIZ_SCALE})`} />
          )}
        </>
      ),
    };
  }
  // stacked
  const sh = symH(STACK_SYM), s = STACK_SYM / SYMBOL_W;
  const base = sh + STACK_GAP + CAP;
  const tagY = base + TAG_GAP + TAGLINE_CAP;
  return {
    w: WORDMARK_W, h: tagline ? tagY : base,
    nodes: (
      <>
        <g transform={`translate(${(WORDMARK_W - STACK_SYM) / 2} 0) scale(${s})`}>
          <path fill={fill} fillRule="evenodd" d={SYMBOL_D} />
        </g>
        <path fill={fill} d={WORDMARK_D} transform={`translate(0 ${base})`} />
        {tagline && <path fill={taglineFill || fill} d={TAGLINE_D} transform={`translate(0 ${tagY})`} />}
      </>
    ),
  };
}

/**
 * <NexusLogo variant="stacked|horizontal|symbol|wordmark" />
 *  - tagline: show "KIUT STUDY HUB" (stacked / horizontal only). Default true for stacked.
 *  - theme:   'dark' | 'light' | 'golden' | 'neon'. Optional. If omitted, the logo follows the
 *             CSS variables set by your theme switcher (see nexus-logo.css).
 *  - mono:    draw in currentColor (single colour), e.g. for headers or print.
 *  - height / width: CSS sizes; the other one scales automatically.
 */
export default function NexusLogo({
  variant = 'stacked', tagline, theme, mono = false,
  width, height, className = '', style, title = 'Nexus, KIUT Study Hub', ...rest
}) {
  const { fill, defs } = useFill(mono);
  const showTag = tagline ?? variant === 'stacked';
  const { w, h, nodes } = buildShapes({
    variant, tagline: showTag, fill,
    taglineFill: mono ? 'currentColor' : 'var(--nx-logo-tagline)',
  });

  const t = theme && NEXUS_LOGO_THEMES[theme];
  const themeVars = t ? {
    '--nx-logo-1': t.stops[0], '--nx-logo-2': t.stops[1], '--nx-logo-3': t.stops[2],
    '--nx-logo-tagline': t.tagline,
    '--nx-logo-filter': t.glow ? `drop-shadow(0 0 6px ${t.glow})` : 'none',
  } : null;

  const size = width || height ? { width, height } : { height: 64 };
  return (
    <svg
      role="img" aria-label={title}
      viewBox={`0 0 ${w} ${h}`}
      className={`nexus-logo ${className}`.trim()}
      style={{ ...size, ...themeVars, ...style }}
      {...rest}
    >
      <title>{title}</title>
      {defs}
      {nodes}
    </svg>
  );
}
