/**
 * Depth switch (v17.72, Zeeshan's idea): toggle OFF all 3D look in the
 * 2D view — cast/contact shadows, recess depth, AO gradients, bevels,
 * sheen and glow — leaving a flat pure-2D elevation. Toggle ON restores
 * the current 3D-in-2D look. Default ON (current look unchanged).
 * Per-element override lives on FacadeElement.depthOverride.
 * The flattening CSS is rendered INSIDE the elevation SVG, so PNG/PDF/
 * SVG exports respect the switch automatically.
 */
import { useEffect, useState } from 'react';

export type DepthOverride = 'inherit' | 'on' | 'off';

const STORAGE_KEY = 'facade-studio-2d-depth-v1';
export const DEPTH_2D_SYNC_EVENT = 'facade-studio:depth-2d';

export function readStoredDepth2D(): boolean {
  try {
    return window.localStorage.getItem(STORAGE_KEY) !== 'off';
  } catch { return true; }
}

export function saveStoredDepth2D(on: boolean): void {
  try { window.localStorage.setItem(STORAGE_KEY, on ? 'on' : 'off'); } catch { /* ignore */ }
  try {
    window.dispatchEvent(new CustomEvent<boolean>(DEPTH_2D_SYNC_EVENT, { detail: on }));
  } catch { /* ignore */ }
}

/** Effective depth for one element: override wins over the global switch. */
export function elementDepthOn(globalOn: boolean, override?: DepthOverride): boolean {
  if (override === 'on') return true;
  if (override === 'off') return false;
  return globalOn;
}

/**
 * Flattening rules. Scoped two ways:
 *  - svg[data-depth="off"] …      building massing / slab / scene shading
 *  - g[data-depth-flat="true"] …  one element (global off or override off)
 * An element overridden ON inside a global-off canvas gets its shading
 * restored by the higher-specificity g[data-depth-flat="false"] rules.
 * Material patterns (brick/wood/stone hatches) are NOT touched — flat
 * 2D still shows material colour/pattern, just no depth shading.
 */
const HIDE_FILLS = [
  'arch-ao-', 'arch-soft-cast', 'arch-warm-daylight', 'arch-glass-sheen',
  'arch-led-glow', 'arch-led-cone', 'arch-lamp-cone', 'arch-lamp-linear',
  'arch-soffit-grad', 'grad-soffit', 'grad-left', 'grad-right',
  'grad-floor', 'grad-curve', 'arch-watercolor-wash',
  'arch-marker-ground-wash', 'arch-glass-room-depth',
];
const FLAT_GLASS_FILLS = ['arch-glass-', 'arch-clay-glass'];

function rules(scope: string): string {
  const hide = HIDE_FILLS.map((f) => `${scope} [fill*="${f}"]`).join(',');
  const glass = FLAT_GLASS_FILLS.map((f) => `${scope} [fill*="${f}"]`).join(',');
  return [
    `${hide}{display:none!important}`,
    `${scope} [data-soft-cast-shadow="true"]{display:none!important}`,
    `${glass}{fill:#B9CBD6!important}`,
    `${scope} *{filter:none!important;mix-blend-mode:normal!important}`,
  ].join('\n');
}

export const DEPTH_FLAT_CSS = [
  rules('svg[data-depth="off"]'),
  rules('g[data-depth-flat="true"]'),
  // Restore shading for per-element ON override inside global-off canvas.
  HIDE_FILLS.map(
    (f) => `svg[data-depth="off"] g[data-depth-flat="false"] [fill*="${f}"]{display:inline!important}`,
  ).join('\n'),
  `svg[data-depth="off"] g[data-depth-flat="false"] [data-soft-cast-shadow="true"]{display:inline!important}`,
].join('\n');

/** React hook: current global Depth state, synced across canvases/views. */
export function useDepth2D(): [boolean, (on: boolean) => void] {
  const [on, setOn] = useState<boolean>(() => readStoredDepth2D());
  useEffect(() => {
    const handler = (e: Event) => setOn(Boolean((e as CustomEvent<boolean>).detail));
    window.addEventListener(DEPTH_2D_SYNC_EVENT, handler);
    return () => window.removeEventListener(DEPTH_2D_SYNC_EVENT, handler);
  }, []);
  const set = (next: boolean) => { setOn(next); saveStoredDepth2D(next); };
  return [on, set];
}
