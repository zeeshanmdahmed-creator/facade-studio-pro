/**
 * Premium look switch (v17.76 Window, v17.77 ALL elements, Zeeshan): global On/Off beside Depth.
 * OFF = the old element look, exactly as before. ON = premium rebuild
 * (layered recess, materials, shadows, hardware). Default ON so the new
 * look shows first; the choice persists and exports respect it because
 * rendering (2D SVG + Studio 3D builders) reads this same state.
 *
 * v17.77: premium covers EVERY element kind (all 320) through the shared
 * category-aware premium engine (premiumAllSvg + 3D trim geometry);
 * Window keeps its bespoke v17.76 rebuild.
 */
import { useEffect, useState } from 'react';

const STORAGE_KEY = 'facade-studio-premium-v1';
export const PREMIUM_SYNC_EVENT = 'facade-studio:premium';

/** Bespoke premium rebuilds (Window, v17.76). Every other kind is
 * premium through the shared engine, so isPremiumKind is always true. */
export const PREMIUM_BESPOKE_KINDS: ReadonlySet<string> = new Set(['window']);
export const PREMIUM_KINDS = PREMIUM_BESPOKE_KINDS;

export function isPremiumKind(_kind: string): boolean {
  return true;
}

/** Effective premium for one element: global switch + kind has landed. */
export function elementPremiumOn(globalOn: boolean, kind: string): boolean {
  return globalOn && isPremiumKind(kind);
}

let premiumRenderOverride: boolean | null = null;
let depthRenderOverride: boolean | null = null;
/** Synchronous render-scope override (Studio 3D Pro Depth gate): builders
 *  read readStoredPremium() during scene construction, so Pro can build
 *  with Premium AND Depth both required without changing the stored
 *  Premium switch or the existing 2D / old 3D / Studio 3D semantics. */
export function withPremiumRenderOverride<T>(on: boolean | null, fn: () => T, depthOn: boolean | null = null): T {
  const prev = premiumRenderOverride;
  const prevDepth = depthRenderOverride;
  premiumRenderOverride = on;
  depthRenderOverride = depthOn;
  try { return fn(); } finally { premiumRenderOverride = prev; depthRenderOverride = prevDepth; }
}
/** Depth state for the current synchronous 3D build (Pro only; null = on). */
export function readRenderDepth(): boolean {
  return depthRenderOverride !== false;
}

export function readStoredPremium(): boolean {
  if (premiumRenderOverride !== null) return premiumRenderOverride;
  try {
    return window.localStorage.getItem(STORAGE_KEY) !== 'off';
  } catch { return true; }
}

export function saveStoredPremium(on: boolean): void {
  try { window.localStorage.setItem(STORAGE_KEY, on ? 'on' : 'off'); } catch { /* ignore */ }
  try {
    window.dispatchEvent(new CustomEvent<boolean>(PREMIUM_SYNC_EVENT, { detail: on }));
  } catch { /* ignore */ }
}

/** React hook: current global Premium state, synced across canvases/views. */
export function usePremiumLook(): [boolean, (on: boolean) => void] {
  const [on, setOn] = useState<boolean>(() => readStoredPremium());
  useEffect(() => {
    const handler = (e: Event) => setOn(Boolean((e as CustomEvent<boolean>).detail));
    window.addEventListener(PREMIUM_SYNC_EVENT, handler);
    return () => window.removeEventListener(PREMIUM_SYNC_EVENT, handler);
  }, []);
  const set = (next: boolean) => { setOn(next); saveStoredPremium(next); };
  return [on, set];
}

export type PremiumClass = 'opening'|'door'|'gate'|'balcony'|'railing'|'panel'|'roof'|'structural'|'light'|'plant'|'foreground'|'object';
/** Category-aware premium treatment class for a kind (v17.77, all 320). */
export function premiumClassOf(kind: string, category?: string): PremiumClass {
  if (/tree|plant|shrub|planter|bougainvillea|vine|grass|hedge|flower|garden-bed/.test(kind)) return 'plant';
  if (/light|lamp|led|sconce|washer|lantern/.test(kind)) return 'light';
  const fg = /steps|ramp|driveway|apron|paving|bench|path|kerb|curb|plinth/.test(kind);
  switch (category) {
    case 'windows': return 'opening';
    case 'doors': return 'door';
    case 'gates-compound': return fg ? 'foreground' : 'gate';
    case 'balconies': case 'balcony-templates': return 'balcony';
    case 'railings-parapet': return 'railing';
    case 'cladding-panels': case 'depth-3d-look': return 'panel';
    case 'roof-terrace': return 'roof';
    case 'structural-projections': return fg ? 'foreground' : 'structural';
    default: return fg ? 'foreground' : 'object';
  }
}
