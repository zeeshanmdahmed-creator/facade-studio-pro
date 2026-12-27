/**
 * Premium look switch (v17.76, Zeeshan): global On/Off beside Depth.
 * OFF = the old element look, exactly as before. ON = premium rebuild
 * (layered recess, materials, shadows, hardware). Default ON so the new
 * look shows first; the choice persists and exports respect it because
 * rendering (2D SVG + Studio 3D builders) reads this same state.
 *
 * Architecture is ready for every element: add a kind to PREMIUM_KINDS
 * when its premium rebuild lands. For now only the first library element
 * — Window (Elements -> Windows -> Window) — is premium; every other
 * kind renders identically with the switch on or off.
 */
import { useEffect, useState } from 'react';

const STORAGE_KEY = 'facade-studio-premium-v1';
export const PREMIUM_SYNC_EVENT = 'facade-studio:premium';

/** Kinds whose premium rebuild has landed. Window first (v17.76). */
export const PREMIUM_KINDS: ReadonlySet<string> = new Set(['window']);

export function isPremiumKind(kind: string): boolean {
  return PREMIUM_KINDS.has(kind);
}

/** Effective premium for one element: global switch + kind has landed. */
export function elementPremiumOn(globalOn: boolean, kind: string): boolean {
  return globalOn && isPremiumKind(kind);
}

export function readStoredPremium(): boolean {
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
