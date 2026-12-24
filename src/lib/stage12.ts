/**
 * Stage 12 — own implementation, ideas only from BIMcraft (Apache-2.0
 * concepts: levels/commands/schedules) and Synaps/Rayon/SpacePlanner
 * product patterns (plan<->elevation link, templates, guest autosave,
 * share link). No third-party code, assets or copy. Free/local only:
 * no network, no paid AI, no signup, no spend.
 */
import { ElevationSlotState, sanitizeSlotState } from './storage';
import { ProjectInfo, sanitizeProjectInfo } from './projectInfo';

/* ---------------- Rooms (labels + areas) ---------------- */
export interface RoomSpec {
  id: string;
  name: string;
  widthFt: number;
  depthFt: number;
  floor: number; // 0 = Ground
}
export const ROOMS_KEY = 'facade-studio-pro:rooms:v1';
export function defaultRooms(): RoomSpec[] {
  return [
    { id: 'r-living', name: 'Living', widthFt: 11, depthFt: 14, floor: 0 },
    { id: 'r-kitchen', name: 'Kitchen', widthFt: 7, depthFt: 9, floor: 0 },
    { id: 'r-bed1', name: 'Bedroom 1', widthFt: 10, depthFt: 12, floor: 0 },
    { id: 'r-bath', name: 'Bath', widthFt: 4, depthFt: 7, floor: 0 },
    { id: 'r-bed2', name: 'Bedroom 2', widthFt: 10, depthFt: 12, floor: 1 },
    { id: 'r-family', name: 'Family', widthFt: 11, depthFt: 13, floor: 1 },
  ];
}
export function roomAreaSqFt(r: RoomSpec): number {
  return Math.round(r.widthFt * r.depthFt * 10) / 10;
}
export function loadRooms(): RoomSpec[] {
  try {
    const raw = localStorage.getItem(ROOMS_KEY);
    if (!raw) return defaultRooms();
    const arr = JSON.parse(raw) as unknown;
    if (!Array.isArray(arr)) return defaultRooms();
    const out: RoomSpec[] = [];
    for (const it of arr.slice(0, 40)) {
      if (!it || typeof it !== 'object') continue;
      const o = it as Record<string, unknown>;
      const w = Number(o.widthFt), d = Number(o.depthFt), f = Number(o.floor);
      if (typeof o.name !== 'string' || !o.name.trim()) continue;
      if (!Number.isFinite(w) || !Number.isFinite(d) || w <= 0 || d <= 0) continue;
      out.push({
        id: typeof o.id === 'string' && o.id ? o.id : `r-${out.length}`,
        name: o.name.trim().slice(0, 40),
        widthFt: Math.min(200, w), depthFt: Math.min(200, d),
        floor: Number.isFinite(f) ? Math.max(0, Math.min(10, Math.round(f))) : 0,
      });
    }
    return out.length ? out : defaultRooms();
  } catch { return defaultRooms(); }
}
export function saveRooms(rooms: RoomSpec[]): void {
  try { localStorage.setItem(ROOMS_KEY, JSON.stringify(rooms.slice(0, 40))); } catch { /* quota */ }
}

/* ---------------- Autosave versions (local ring) ---------------- */
export interface AutosaveVersion {
  id: string; createdAt: number; label: string; hash: string;
  slot: ElevationSlotState;
}
export const VERSIONS_KEY = 'facade-studio-pro:versions:v1';
export const MAX_VERSIONS = 12;
export function slotHash(slot: ElevationSlotState): string {
  const s = JSON.stringify(slot);
  let h = 5381;
  for (let i = 0; i < s.length; i++) h = ((h << 5) + h + s.charCodeAt(i)) >>> 0;
  return h.toString(36) + ':' + s.length;
}
export function loadVersions(): AutosaveVersion[] {
  try {
    const raw = localStorage.getItem(VERSIONS_KEY);
    if (!raw) return [];
    const arr = JSON.parse(raw) as unknown;
    if (!Array.isArray(arr)) return [];
    const out: AutosaveVersion[] = [];
    for (const it of arr.slice(0, MAX_VERSIONS)) {
      if (!it || typeof it !== 'object') continue;
      const o = it as Record<string, unknown>;
      if (typeof o.id !== 'string' || !o.slot || typeof o.slot !== 'object') continue;
      out.push({
        id: o.id,
        createdAt: Number.isFinite(Number(o.createdAt)) ? Number(o.createdAt) : 0,
        label: typeof o.label === 'string' ? o.label.slice(0, 80) : 'Autosave',
        hash: typeof o.hash === 'string' ? o.hash : '',
        slot: sanitizeSlotState(o.slot),
      });
    }
    return out.sort((a, b) => b.createdAt - a.createdAt);
  } catch { return []; }
}
function persistVersions(list: AutosaveVersion[]): AutosaveVersion[] {
  const next = list.slice(0, MAX_VERSIONS);
  try { localStorage.setItem(VERSIONS_KEY, JSON.stringify(next)); }
  catch {
    // Quota: drop oldest half and retry once.
    try { localStorage.setItem(VERSIONS_KEY, JSON.stringify(next.slice(0, 6))); return next.slice(0, 6); }
    catch { return next; }
  }
  return next;
}
/** Adds a version unless identical to the newest. Returns [list, added]. */
export function addVersion(
  list: AutosaveVersion[], slot: ElevationSlotState, label: string,
): [AutosaveVersion[], boolean] {
  const hash = slotHash(slot);
  if (list[0]?.hash === hash) return [list, false];
  const v: AutosaveVersion = {
    id: `v-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`,
    createdAt: Date.now(), label, hash,
    slot: JSON.parse(JSON.stringify(slot)) as ElevationSlotState,
  };
  return [persistVersions([v, ...list]), true];
}
export function deleteVersion(list: AutosaveVersion[], id: string): AutosaveVersion[] {
  return persistVersions(list.filter((v) => v.id !== id));
}

/* ---------------- Share read-only link (local, in-URL) ----------------
 * The whole design rides in the URL hash (#s=...), so it works on static
 * GitHub Pages with no server/account. Honest limit: long designs make
 * long links; some chat apps truncate very long URLs. */
export interface SharePayload {
  v: 1; slot: ElevationSlotState; projectInfo?: ProjectInfo;
  watermark: boolean; rooms?: RoomSpec[];
}
function b64urlEncode(text: string): string {
  const bytes = new TextEncoder().encode(text);
  let bin = '';
  bytes.forEach((b) => { bin += String.fromCharCode(b); });
  return btoa(bin).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}
function b64urlDecode(s: string): string {
  const b64 = s.replace(/-/g, '+').replace(/_/g, '/');
  const bin = atob(b64 + '='.repeat((4 - (b64.length % 4)) % 4));
  const bytes = Uint8Array.from(bin, (c) => c.charCodeAt(0));
  return new TextDecoder().decode(bytes);
}
export function buildShareUrl(payload: SharePayload, base?: string): string {
  const origin = base ?? (location.origin + location.pathname);
  return `${origin}#s=${b64urlEncode(JSON.stringify(payload))}`;
}
export function parseShareHash(hash: string): SharePayload | null {
  const m = /(?:^#|&)s=([A-Za-z0-9\-_]+)/.exec(hash || '');
  if (!m) return null;
  try {
    const obj = JSON.parse(b64urlDecode(m[1])) as Record<string, unknown>;
    if (!obj || obj.v !== 1 || !obj.slot || typeof obj.slot !== 'object') return null;
    return {
      v: 1,
      slot: sanitizeSlotState(obj.slot),
      projectInfo: obj.projectInfo ? sanitizeProjectInfo(obj.projectInfo) : undefined,
      watermark: obj.watermark === true,
      rooms: Array.isArray(obj.rooms) ? (obj.rooms as RoomSpec[]).slice(0, 40) : undefined,
    };
  } catch { return null; }
}

/* ---------------- Money prepare (DISABLED placeholders) ----------------
 * Nothing here can charge anyone. Auth + Razorpay stay OFF until Zeeshan
 * creates his own accounts and supplies keys via build env vars AND flips
 * VITE_MONEY_ENABLED=true. No keys are stored in this repo. */
export interface MoneyConfig {
  enabled: boolean;
  authProvider: 'supabase' | 'firebase' | 'none';
  supabaseUrl: string; supabaseAnonKeyPresent: boolean;
  razorpayKeyIdPresent: boolean;
  razorpayPlanMonthly: string; razorpayPlanYearly: string;
  missing: string[];
}
export function getMoneyConfig(): MoneyConfig {
  const env = (import.meta as unknown as { env?: Record<string, string | undefined> }).env ?? {};
  const cfg: MoneyConfig = {
    enabled: env.VITE_MONEY_ENABLED === 'true',
    authProvider: env.VITE_SUPABASE_URL ? 'supabase' : 'none',
    supabaseUrl: env.VITE_SUPABASE_URL ?? '',
    supabaseAnonKeyPresent: Boolean(env.VITE_SUPABASE_ANON_KEY),
    razorpayKeyIdPresent: Boolean(env.VITE_RAZORPAY_KEY_ID),
    razorpayPlanMonthly: env.VITE_RAZORPAY_PLAN_MONTHLY ?? '',
    razorpayPlanYearly: env.VITE_RAZORPAY_PLAN_YEARLY ?? '',
    missing: [],
  };
  if (!cfg.supabaseUrl) cfg.missing.push('VITE_SUPABASE_URL (your Supabase project URL)');
  if (!cfg.supabaseAnonKeyPresent) cfg.missing.push('VITE_SUPABASE_ANON_KEY (public anon key)');
  if (!cfg.razorpayKeyIdPresent) cfg.missing.push('VITE_RAZORPAY_KEY_ID (rzp_test_… first, then live)');
  if (!cfg.razorpayPlanMonthly) cfg.missing.push('VITE_RAZORPAY_PLAN_MONTHLY (plan id from Razorpay dashboard)');
  if (!cfg.enabled) cfg.missing.push('VITE_MONEY_ENABLED=true (flip only after test-mode checkout passes)');
  return cfg;
}
/** Checkout is intentionally not implemented while disabled. */
export function startCheckout(): never {
  throw new Error('Payments are not enabled. Zeeshan must add his own Razorpay + auth accounts first (see Money panel checklist).');
}
export const PRICING_TIERS = [
  { id: 'guest', name: 'Guest (today)', priceLabel: 'Free — no signup', features: ['Full 2D + 3D designer', 'Autosave + versions in this browser', 'Templates gallery', 'Read-only share link (watermarked)'] },
  { id: 'pro', name: 'Pro (prepared, disabled)', priceLabel: 'Price TBD by Zeeshan / month', features: ['Account + cloud projects (needs Supabase)', 'Clean exports, no watermark', 'Client share links with comments', 'Priority templates'] },
] as const;
