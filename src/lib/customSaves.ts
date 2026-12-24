import {
  ElevationSlotState,
  getDefaultSlotState,
  sanitizeSlotState,
} from './storage';

/**
 * User-saved presets ("My presets") and option snapshots.
 * Both store a full ElevationSlotState and survive reload via localStorage.
 * Entries are validated through sanitizeSlotState on load.
 */

export const USER_PRESETS_KEY = 'facade-studio-pro:user-presets:v1';
export const SNAPSHOTS_KEY = 'facade-studio-pro:snapshots:v1';

export interface UserPreset {
  id: string;
  name: string;
  createdAt: number;
  slot: ElevationSlotState;
}

export interface Snapshot {
  id: string;
  name: string;
  createdAt: number;
  slot: ElevationSlotState;
}

function makeId(prefix: string): string {
  return `${prefix}-${Date.now().toString(36)}-${Math.random()
    .toString(36)
    .slice(2, 8)}`;
}

function cloneSlot(slot: ElevationSlotState): ElevationSlotState {
  return JSON.parse(JSON.stringify(slot)) as ElevationSlotState;
}

function loadList<T extends { id: string; name: string; createdAt: number; slot: ElevationSlotState }>(
  key: string
): T[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = window.localStorage.getItem(key);
    if (!raw) return [];
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    const out: T[] = [];
    for (const item of parsed) {
      if (!item || typeof item !== 'object') continue;
      const rec = item as Record<string, unknown>;
      if (typeof rec.id !== 'string' || typeof rec.name !== 'string') continue;
      const createdAt = Number(rec.createdAt);
      if (!rec.slot || typeof rec.slot !== 'object') continue;
      out.push({
        id: rec.id,
        name: rec.name,
        createdAt: Number.isFinite(createdAt) ? createdAt : 0,
        slot: sanitizeSlotState(rec.slot),
      } as T);
    }
    return out.sort((a, b) => b.createdAt - a.createdAt);
  } catch {
    return [];
  }
}

function saveList(key: string, list: readonly { id: string }[]): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(key, JSON.stringify(list));
  } catch {
    // Ignore storage quota / private-mode restrictions silently
  }
}

export function loadUserPresets(): UserPreset[] {
  return loadList<UserPreset>(USER_PRESETS_KEY);
}

export function loadSnapshots(): Snapshot[] {
  return loadList<Snapshot>(SNAPSHOTS_KEY);
}

export function saveUserPreset(name: string, slot: ElevationSlotState): UserPreset[] {
  const list = loadUserPresets();
  const preset: UserPreset = {
    id: makeId('up'),
    name: name.trim() || 'Untitled preset',
    createdAt: Date.now(),
    slot: cloneSlot(slot),
  };
  const next = [preset, ...list];
  saveList(USER_PRESETS_KEY, next);
  return next;
}

export function deleteUserPreset(id: string): UserPreset[] {
  const next = loadUserPresets().filter((p) => p.id !== id);
  saveList(USER_PRESETS_KEY, next);
  return next;
}

export function saveSnapshot(name: string, slot: ElevationSlotState): Snapshot[] {
  const list = loadSnapshots();
  const snap: Snapshot = {
    id: makeId('snap'),
    name: name.trim() || 'Untitled snapshot',
    createdAt: Date.now(),
    slot: cloneSlot(slot),
  };
  const next = [snap, ...list];
  saveList(SNAPSHOTS_KEY, next);
  return next;
}

export function deleteSnapshot(id: string): Snapshot[] {
  const next = loadSnapshots().filter((s) => s.id !== id);
  saveList(SNAPSHOTS_KEY, next);
  return next;
}

export { getDefaultSlotState };
