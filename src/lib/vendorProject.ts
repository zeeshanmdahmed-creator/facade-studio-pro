/**
 * Vendor photo textures saved per project.
 *
 * Records live in IndexedDB on this device for the live session and are
 * embedded in the project JSON on export, so a saved project carries its
 * vendor photos (slot, tile size, rotation, roughness) to another device.
 * No cloud account or backend is involved.
 */
export interface VendorTextureRecord {
  slot: string;
  dataUrl: string;
  tileFt: number;
  rotationDeg: number;
  roughness: number;
  name: string;
}

export const VENDOR_SLOT_IDS = [
  'stone',
  'teak',
  'acp',
  'granite',
  'marble',
  'kota',
  'concrete',
  'laminate',
  'brick',
  'tile',
  'plaster',
] as const;

export const VENDOR_TEXTURES_CHANGED_EVENT = 'facade-vendor-textures-changed';

/** Cap each embedded photo so a project file stays shareable. */
const MAX_DATA_URL_CHARS = 6_000_000;

export function sanitizeVendorRecords(raw: unknown): VendorTextureRecord[] {
  if (!Array.isArray(raw)) return [];
  const seen = new Set<string>();
  const out: VendorTextureRecord[] = [];
  for (const item of raw) {
    if (!item || typeof item !== 'object' || Array.isArray(item)) continue;
    const r = item as Record<string, unknown>;
    const slot = typeof r.slot === 'string' ? r.slot : '';
    if (!(VENDOR_SLOT_IDS as readonly string[]).includes(slot)) continue;
    if (seen.has(slot)) continue;
    const dataUrl = typeof r.dataUrl === 'string' ? r.dataUrl : '';
    if (!/^data:image\/(png|jpe?g|webp);base64,[A-Za-z0-9+/=]+$/.test(dataUrl)) continue;
    if (dataUrl.length > MAX_DATA_URL_CHARS) continue;
    seen.add(slot);
    const clamp = (v: unknown, lo: number, hi: number, fallback: number) =>
      typeof v === 'number' && Number.isFinite(v)
        ? Math.max(lo, Math.min(hi, v))
        : fallback;
    out.push({
      slot,
      dataUrl,
      tileFt: clamp(r.tileFt, 0.5, 24, 4),
      rotationDeg: [0, 90, 180, 270].includes(r.rotationDeg as number)
        ? (r.rotationDeg as number)
        : 0,
      roughness: clamp(r.roughness, 0.05, 1, 0.7),
      name: typeof r.name === 'string' ? r.name.slice(0, 120) : 'vendor-photo',
    });
  }
  return out;
}

function vendorDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open('facade-studio-vendor-textures', 1);
    req.onupgradeneeded = () => {
      req.result.createObjectStore('textures', { keyPath: 'slot' });
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

export async function vendorDbAll(): Promise<VendorTextureRecord[]> {
  const db = await vendorDb();
  const rows = await new Promise<VendorTextureRecord[]>((resolve, reject) => {
    const req = db.transaction('textures', 'readonly').objectStore('textures').getAll();
    req.onsuccess = () => resolve(req.result as VendorTextureRecord[]);
    req.onerror = () => reject(req.error);
  });
  db.close();
  return sanitizeVendorRecords(rows);
}

export async function vendorDbPut(rec: VendorTextureRecord): Promise<void> {
  const db = await vendorDb();
  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction('textures', 'readwrite');
    tx.objectStore('textures').put(rec);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
  db.close();
}

export async function vendorDbDelete(slot: string): Promise<void> {
  const db = await vendorDb();
  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction('textures', 'readwrite');
    tx.objectStore('textures').delete(slot);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
  db.close();
}

/** Replace all local vendor records with the project's embedded set. */
export async function vendorDbReplaceAll(records: VendorTextureRecord[]): Promise<void> {
  const clean = sanitizeVendorRecords(records);
  const db = await vendorDb();
  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction('textures', 'readwrite');
    const store = tx.objectStore('textures');
    store.clear();
    for (const rec of clean) store.put(rec);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
  db.close();
  window.dispatchEvent(new CustomEvent(VENDOR_TEXTURES_CHANGED_EVENT));
}
