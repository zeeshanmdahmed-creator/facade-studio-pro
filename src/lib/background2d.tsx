import { useId } from 'react';

/**
 * 2D Background options (v17.71), matching PopFacade's Background dropdown:
 * Technical sheet / Sketch sheet / Day sky / Sunset / White sheet / Blueprint.
 * DEFAULT ('default') renders nothing extra — the existing paper +
 * environment background stays exactly as before (Zeeshan's do-not-change
 * rule applies to the default). The backdrop lives inside the elevation
 * SVG, so PNG/PDF/SVG exports include the chosen background automatically.
 */
export type Background2D =
  | 'default'
  | 'technical-sheet'
  | 'sketch-sheet'
  | 'day-sky'
  | 'sunset'
  | 'white-sheet'
  | 'blueprint';

export const BACKGROUND_2D_OPTIONS: Array<{ id: Background2D; label: string }> = [
  { id: 'default', label: 'Default' },
  { id: 'technical-sheet', label: 'Technical sheet' },
  { id: 'sketch-sheet', label: 'Sketch sheet' },
  { id: 'day-sky', label: 'Day sky' },
  { id: 'sunset', label: 'Sunset' },
  { id: 'white-sheet', label: 'White sheet' },
  { id: 'blueprint', label: 'Blueprint' },
];

const STORAGE_KEY = 'facade-studio-2d-background-v1';
export const BACKGROUND_2D_SYNC_EVENT = 'facade-studio:background-2d';

export function isBackground2D(v: unknown): v is Background2D {
  return BACKGROUND_2D_OPTIONS.some((o) => o.id === v);
}

export function readStoredBackground2D(): Background2D {
  try {
    const v = window.localStorage.getItem(STORAGE_KEY);
    if (isBackground2D(v)) return v;
  } catch { /* private/offscreen */ }
  return 'default';
}

export function saveStoredBackground2D(v: Background2D): void {
  try { window.localStorage.setItem(STORAGE_KEY, v); } catch { /* ignore */ }
  try {
    window.dispatchEvent(new CustomEvent<Background2D>(BACKGROUND_2D_SYNC_EVENT, { detail: v }));
  } catch { /* ignore */ }
}

export function Background2DBackdrop({
  background, width, height,
}: { background: Background2D; width: number; height: number }) {
  const raw = useId().replace(/[^a-zA-Z0-9]/g, '');
  const id = (n: string) => `bg2d-${raw}-${n}`;
  if (background === 'default') return null;
  const W = width, H = height;
  return (
    <g data-background-2d={background} pointerEvents="none">
      <defs>
        <linearGradient id={id('sketch')} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#CFE6F2" /><stop offset="55%" stopColor="#EEF3E8" /><stop offset="100%" stopColor="#F7EFDC" />
        </linearGradient>
        <linearGradient id={id('day')} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#5FB2EC" /><stop offset="60%" stopColor="#A8D8F5" /><stop offset="100%" stopColor="#EAF7FF" />
        </linearGradient>
        <linearGradient id={id('sunset')} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#2E2A5A" /><stop offset="45%" stopColor="#9B4A6B" /><stop offset="75%" stopColor="#E86A4A" /><stop offset="100%" stopColor="#F7C873" />
        </linearGradient>
        <pattern id={id('tech-grid')} width="24" height="24" patternUnits="userSpaceOnUse">
          <path d="M24 0H0V24" fill="none" stroke="#8A7A5C" strokeOpacity="0.16" strokeWidth="0.7" />
        </pattern>
        <pattern id={id('speckle')} width="90" height="90" patternUnits="userSpaceOnUse">
          <circle cx="12" cy="20" r="1" fill="#8A7A5C" fillOpacity="0.25" /><circle cx="55" cy="8" r="0.8" fill="#8A7A5C" fillOpacity="0.2" />
          <circle cx="78" cy="44" r="1.1" fill="#8A7A5C" fillOpacity="0.22" /><circle cx="30" cy="70" r="0.8" fill="#8A7A5C" fillOpacity="0.2" />
          <circle cx="64" cy="82" r="0.9" fill="#8A7A5C" fillOpacity="0.25" />
        </pattern>
        <pattern id={id('bp-minor')} width="20" height="20" patternUnits="userSpaceOnUse">
          <path d="M20 0H0V20" fill="none" stroke="#FFFFFF" strokeOpacity="0.14" strokeWidth="0.6" />
        </pattern>
        <pattern id={id('bp-major')} width="100" height="100" patternUnits="userSpaceOnUse">
          <path d="M100 0H0V100" fill="none" stroke="#FFFFFF" strokeOpacity="0.32" strokeWidth="0.9" />
        </pattern>
      </defs>

      {background === 'technical-sheet' && (<>
        <rect x={0} y={0} width={W} height={H} fill="#F3EAD8" data-canvas-bg="true" />
        <rect x={0} y={0} width={W} height={H} fill={`url(#${id('tech-grid')})`} />
        <rect x={0} y={0} width={W} height={H} fill={`url(#${id('speckle')})`} />
        <rect x={10} y={10} width={W - 20} height={H - 20} fill="none" stroke="#5C5245" strokeOpacity="0.75" strokeWidth="1.6" />
        <rect x={16} y={16} width={W - 32} height={H - 32} fill="none" stroke="#5C5245" strokeOpacity="0.45" strokeWidth="0.8" />
      </>)}
      {background === 'sketch-sheet' && (<>
        <rect x={0} y={0} width={W} height={H} fill={`url(#${id('sketch')})`} data-canvas-bg="true" />
        <ellipse cx={W * 0.18} cy={H * 0.2} rx={W * 0.22} ry={H * 0.13} fill="#FFFFFF" fillOpacity="0.35" />
        <ellipse cx={W * 0.85} cy={H * 0.3} rx={W * 0.2} ry={H * 0.16} fill="#F2D8A7" fillOpacity="0.3" />
        <ellipse cx={W * 0.5} cy={H * 0.92} rx={W * 0.55} ry={H * 0.1} fill="#B9CFA4" fillOpacity="0.4" />
        <rect x={12} y={12} width={W - 24} height={H - 24} fill="none" stroke="#5C5245" strokeOpacity="0.4" strokeWidth="1" />
      </>)}
      {background === 'day-sky' && (<>
        <rect x={0} y={0} width={W} height={H} fill={`url(#${id('day')})`} data-canvas-bg="true" />
        <circle cx={W * 0.86} cy={H * 0.14} r={Math.min(W, H) * 0.055} fill="#FFF3C4" />
        <circle cx={W * 0.86} cy={H * 0.14} r={Math.min(W, H) * 0.085} fill="#FFF3C4" fillOpacity="0.35" />
        <g fill="#FFFFFF" fillOpacity="0.9">
          <ellipse cx={W * 0.16} cy={H * 0.13} rx={W * 0.07} ry={H * 0.028} />
          <ellipse cx={W * 0.21} cy={H * 0.105} rx={W * 0.045} ry={H * 0.024} />
          <ellipse cx={W * 0.62} cy={H * 0.09} rx={W * 0.06} ry={H * 0.024} />
          <ellipse cx={W * 0.66} cy={H * 0.07} rx={W * 0.04} ry={H * 0.02} />
        </g>
        <rect x={0} y={H * 0.93} width={W} height={H * 0.07} fill="#9CC48A" fillOpacity="0.55" />
      </>)}
      {background === 'sunset' && (<>
        <rect x={0} y={0} width={W} height={H} fill={`url(#${id('sunset')})`} data-canvas-bg="true" />
        <circle cx={W * 0.78} cy={H * 0.72} r={Math.min(W, H) * 0.07} fill="#FFD98A" />
        <circle cx={W * 0.78} cy={H * 0.72} r={Math.min(W, H) * 0.11} fill="#FFD98A" fillOpacity="0.3" />
        <g fill="#FFFFFF" fillOpacity="0.75">
          <circle cx={W * 0.1} cy={H * 0.08} r="1.6" /><circle cx={W * 0.3} cy={H * 0.05} r="1.2" />
          <circle cx={W * 0.55} cy={H * 0.1} r="1.4" /><circle cx={W * 0.88} cy={H * 0.06} r="1.2" />
        </g>
        <rect x={0} y={H * 0.92} width={W} height={H * 0.08} fill="#241F3D" fillOpacity="0.85" />
      </>)}
      {background === 'white-sheet' && (<>
        <rect x={0} y={0} width={W} height={H} fill="#FFFFFF" data-canvas-bg="true" />
        <rect x={12} y={12} width={W - 24} height={H - 24} fill="none" stroke="#CBD5E1" strokeWidth="1" />
      </>)}
      {background === 'blueprint' && (<>
        <rect x={0} y={0} width={W} height={H} fill="#14406E" data-canvas-bg="true" />
        <rect x={0} y={0} width={W} height={H} fill={`url(#${id('bp-minor')})`} />
        <rect x={0} y={0} width={W} height={H} fill={`url(#${id('bp-major')})`} />
        <rect x={10} y={10} width={W - 20} height={H - 20} fill="none" stroke="#FFFFFF" strokeOpacity="0.85" strokeWidth="1.6" />
        <rect x={16} y={16} width={W - 32} height={H - 32} fill="none" stroke="#FFFFFF" strokeOpacity="0.45" strokeWidth="0.8" />
      </>)}
    </g>
  );
}
