/**
 * Stage 9 render preferences shared by the 3D preview Look menu and the
 * Ortho Render Sheet: HDRI sky environment on/off and the AO engine
 * (N8AO default, GTAO option). Persisted per device; no design state.
 */
export type ArchAoMode = 'n8ao' | 'gtao';

const HDRI_KEY = 'facade-hdri-enabled-v1';
const AO_MODE_KEY = 'facade-ao-mode-v1';

export function readStoredHdriEnabled(): boolean {
  try {
    return window.localStorage.getItem(HDRI_KEY) !== 'off';
  } catch {
    return true;
  }
}

export function storeHdriEnabled(enabled: boolean): void {
  try {
    window.localStorage.setItem(HDRI_KEY, enabled ? 'on' : 'off');
  } catch {
    /* storage unavailable — session-only preference */
  }
}

export function readStoredAoMode(): ArchAoMode {
  try {
    return window.localStorage.getItem(AO_MODE_KEY) === 'gtao'
      ? 'gtao'
      : 'n8ao';
  } catch {
    return 'n8ao';
  }
}

export function storeAoMode(mode: ArchAoMode): void {
  try {
    window.localStorage.setItem(AO_MODE_KEY, mode);
  } catch {
    /* storage unavailable — session-only preference */
  }
}
