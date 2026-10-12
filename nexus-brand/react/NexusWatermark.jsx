import * as React from 'react';
import { buildShapes } from './NexusLogo';

let counter = 0;
function useUid() {
  if (typeof React.useId === 'function') return React.useId().replace(/:/g, '');
  const ref = React.useRef(null);
  if (!ref.current) ref.current = 'nw' + ++counter;
  return ref.current;
}

/**
 * Drop inside any `position: relative` container (e.g. the document viewer).
 * It covers the container, ignores clicks and text selection, and uses currentColor,
 * so it follows the theme automatically (light text on dark themes, dark on light).
 *
 *  <div style={{ position: 'relative' }}>
 *    <DocumentViewer />
 *    <NexusWatermark variant="full" opacity={0.06} label={user.name} />
 *  </div>
 *
 * variant: 'symbol' | 'full' (symbol + Nexus + tagline) | 'horizontal'
 * mode:    'tile' (repeating, rotated) | 'center' (one large mark)
 * label:   optional small text under each mark, e.g. the viewer's name or id.
 */
export default function NexusWatermark({
  variant = 'symbol', mode = 'tile', opacity = 0.07, rotate = -24,
  size = 150, gap = 130, label, color = 'currentColor', zIndex = 5, className = '', style,
}) {
  const uid = useUid();
  const patId = `nx-wm-${uid}`;
  const kind = variant === 'full' ? 'stacked' : variant;
  const { w, h, nodes } = buildShapes({ variant: kind, tagline: kind !== 'symbol', fill: 'currentColor' });
  const scale = size / w;
  const mw = size, mh = h * scale;
  const labelH = label ? 26 : 0;
  const tileW = mw + gap, tileH = mh + labelH + gap;

  const mark = (
    <g opacity={opacity}>
      <g transform={`scale(${scale})`}>{nodes}</g>
      {label && (
        <text x={mw / 2} y={mh + 20} textAnchor="middle" fontSize="13" fill="currentColor"
          fontFamily="system-ui, sans-serif" letterSpacing="1.5">{label}</text>
      )}
    </g>
  );

  return (
    <div
      aria-hidden="true"
      className={className}
      style={{
        position: 'absolute', inset: 0, overflow: 'hidden', pointerEvents: 'none',
        userSelect: 'none', color, zIndex, ...style,
      }}
    >
      <svg width="100%" height="100%" xmlns="http://www.w3.org/2000/svg">
        {mode === 'center' ? null : (
          <>
            <defs>
              <pattern id={patId} patternUnits="userSpaceOnUse" width={tileW} height={tileH}
                       patternTransform={`rotate(${rotate})`}>
                <g transform={`translate(${gap / 2} ${gap / 2})`}>{mark}</g>
              </pattern>
            </defs>
            <rect width="100%" height="100%" fill={`url(#${patId})`} />
          </>
        )}
      </svg>
      {mode === 'center' && (
        <svg
          viewBox={`0 0 ${w} ${h}`}
          style={{
            position: 'absolute', left: '50%', top: '50%', width: 'min(60%, 520px)',
            transform: `translate(-50%, -50%) rotate(${rotate}deg)`, opacity, overflow: 'visible',
          }}
        >
          {nodes}
        </svg>
      )}
    </div>
  );
}
