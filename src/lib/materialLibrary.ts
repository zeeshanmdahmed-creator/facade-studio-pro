import type { WallFinish } from './elevation';

/**
 * Stage 8 — Material / Texture Library (Twinmotion-like picker).
 *
 * ONE texture source for 2D and 3D: every library material is an original
 * procedural canvas baked in code (512/1024px, seamless/tileable). The exact
 * same canvas is
 *   - encoded once as a WebP data URL for the 2D SVG <pattern> fill
 *     (pattern tile sized in FEET, so a 6 ft tile is 6 ft on the
 *     elevation at any zoom), and
 *   - handed to Three.js as the albedo `map`, with normal + roughness
 *     maps derived from that same periodic relief, repeat =
 *     surface feet / tile feet (true scale).
 *
 * Licence: no third-party texture files are bundled. Poly Haven /
 * ambientCG (both CC0) were evaluated in the library plan, but shipping
 * 33 materials x albedo+normal+roughness as 1K WebP files would add
 * roughly 2-4 MB and ~72 extra deploy files; own procedural textures
 * keep the bundle sane (zero asset files, lazy-baked per material),
 * work offline, embed cleanly in PNG/SVG exports, and are original
 * work that can be sold with Facade Studio with no attribution duty.
 * See MATERIAL_LICENCE_NOTICE (shown in About / licences).
 */

export type MaterialCategory =
  | 'Stone'
  | 'Wood'
  | 'Concrete'
  | 'Brick'
  | 'Paving'
  | 'Marble'
  | 'Plaster';

export const MATERIAL_CATEGORIES: readonly MaterialCategory[] = [
  'Stone',
  'Wood',
  'Concrete',
  'Brick',
  'Paving',
  'Marble',
  'Plaster',
] as const;

type PatternKind =
  | 'ashlar'
  | 'stacked'
  | 'slabs'
  | 'travertine'
  | 'rubble'
  | 'wood-plank'
  | 'wood-slats'
  | 'wood-veneer'
  | 'concrete'
  | 'board-concrete'
  | 'cement'
  | 'brick'
  | 'paving-slab'
  | 'paver'
  | 'granite'
  | 'kota'
  | 'marble'
  | 'plaster'
  | 'groove-plaster'
  | 'groove-x-plaster';

export interface LibraryMaterial {
  id: string;
  name: string;
  category: MaterialCategory;
  /** Real-world size one texture tile covers, feet (true scale). */
  tileWidthFt: number;
  tileHeightFt: number;
  /** PBR roughness 0..1 (3D) — also the roughness-map base level. */
  roughness: number;
  /** Normal-map strength 0..1 (3D). */
  normalStrength: number;
  /** Representative hex (BOQ / colour fallback / picker label). */
  baseHex: string;
  /** Legacy WallFinish kept in sync so older views/exports agree. */
  finish: WallFinish;
  pattern: PatternKind;
  palette: { base: string; light: string; dark: string; joint: string; accent: string };
}

/** Per-floor wall-zone assignment chosen in the Material Library picker. */
export interface FloorMaterialAssignment {
  materialId: string;
  /** Tile-size multiplier of the true tile (0.5 = half-size tiles). */
  scale: number;
  rotationDeg: 0 | 45 | 90;
  /** Optional multiply tint hex; absent = texture as-is. */
  tintHex?: string;
}

export const MATERIAL_LICENCE_NOTICE =
  'Material Library textures (33 stone / wood / concrete / brick / paving / ' +
  'marble / plaster materials) are original procedural textures generated ' +
  'in code for Facade Studio — no Poly Haven, ambientCG, Twinmotion, ' +
  'Megascans or other third-party texture files are bundled, so no ' +
  'third-party texture licence or attribution applies to them. The same ' +
  '512/1024px seamless texture drives the 2D elevation pattern and the 3D ' +
  'albedo/normal/roughness maps at true scale in feet.';

const M = (
  id: string,
  name: string,
  category: MaterialCategory,
  tileWidthFt: number,
  tileHeightFt: number,
  roughness: number,
  normalStrength: number,
  baseHex: string,
  finish: WallFinish,
  pattern: PatternKind,
  palette: LibraryMaterial['palette']
): LibraryMaterial => ({
  id, name, category, tileWidthFt, tileHeightFt, roughness,
  normalStrength, baseHex, finish, pattern, palette,
});

export const LIBRARY_MATERIALS: readonly LibraryMaterial[] = [
  // --- Stone -------------------------------------------------------------
  M('stone-ashlar-beige', 'Ashlar Stone Beige', 'Stone', 6, 6, 0.88, 0.8, '#CBBFA9', 'stone', 'ashlar',
    { base: '#C9BBA2', light: '#E2D7C2', dark: '#9A8B72', joint: '#6E6353', accent: '#B3A184' }),
  M('stone-slate-stack', 'Slate Stack Cladding', 'Stone', 6, 4, 0.85, 0.9, '#6B6F72', 'slate', 'stacked',
    { base: '#767B80', light: '#9BA1A6', dark: '#454A4F', joint: '#2E3236', accent: '#5B6167' }),
  M('stone-sandstone', 'Sandstone Slabs', 'Stone', 6, 6, 0.9, 0.55, '#C9A479', 'sandstone', 'slabs',
    { base: '#C6A276', light: '#DFC298', dark: '#9C7B52', joint: '#7D6242', accent: '#B28D5E' }),
  M('stone-travertine', 'Travertine', 'Stone', 6, 6, 0.62, 0.35, '#DDD1BC', 'travertine', 'travertine',
    { base: '#DCCFB6', light: '#EFE5D0', dark: '#B3A284', joint: '#9A8A6E', accent: '#C9B995' }),
  M('stone-fluted', 'Fluted Limestone', 'Stone', 4, 8, 0.78, 0.84, '#DACBB5', 'stone', 'slabs',
    { base: '#DACBB5', light: '#EAE1D1', dark: '#928374', joint: '#716253', accent: '#C6B8A2' }),
  M('stone-laterite-rubble', 'Laterite Rubble', 'Stone', 6, 6, 0.95, 0.95, '#9A5F45', 'stone', 'rubble',
    { base: '#9C6247', light: '#BE8562', dark: '#6E3F2C', joint: '#54301F', accent: '#A9714F' }),
  // --- Wood --------------------------------------------------------------
  M('wood-teak-plank', 'Teak Planks', 'Wood', 8, 4, 0.68, 0.45, '#9C6639', 'wooden-look', 'wood-plank',
    { base: '#9E6A3D', light: '#C08D55', dark: '#65401F', joint: '#4A2C13', accent: '#7E532B' }),
  M('wood-walnut-plank', 'Walnut Planks', 'Wood', 8, 4, 0.66, 0.45, '#5E3E29', 'wooden-look', 'wood-plank',
    { base: '#65452E', light: '#86603F', dark: '#3C2716', joint: '#2A1A0E', accent: '#4E3520' }),
  M('wood-vertical-slats', 'Vertical Wood Slats', 'Wood', 4, 8, 0.7, 0.7, '#8A5A33', 'hpl-wood', 'wood-slats',
    { base: '#8F5E36', light: '#B07F4C', dark: '#5A3A1E', joint: '#33200F', accent: '#744A28' }),
  M('wood-hpl-veneer', 'HPL Wood Veneer', 'Wood', 4, 8, 0.5, 0.25, '#875432', 'hpl-wood', 'wood-veneer',
    { base: '#8B5836', light: '#AB7A4E', dark: '#5C3A20', joint: '#4A2C16', accent: '#714628' }),
  // --- Concrete ----------------------------------------------------------
  M('concrete-fair-face', 'Fair-Face Concrete', 'Concrete', 8, 8, 0.92, 0.4, '#A9A49A', 'cement', 'concrete',
    { base: '#ABA59B', light: '#C4BFB4', dark: '#7E7A70', joint: '#6B675E', accent: '#969186' }),
  M('concrete-board-formed', 'Board-Formed Concrete', 'Concrete', 8, 8, 0.94, 0.65, '#9D968B', 'cement', 'board-concrete',
    { base: '#9E978C', light: '#B8B1A4', dark: '#716B60', joint: '#5B564C', accent: '#888174' }),
  M('concrete-cement-texture', 'Cement Texture', 'Concrete', 6, 6, 0.96, 0.5, '#A79C8C', 'cement', 'cement',
    { base: '#A99E8E', light: '#C0B6A4', dark: '#7C7262', joint: '#6A6050', accent: '#948A78' }),
  // --- Brick -------------------------------------------------------------
  M('brick-red', 'Red Brick', 'Brick', 6, 4, 0.92, 0.85, '#9E3B33', 'exposed-brick', 'brick',
    { base: '#A0473A', light: '#BC6250', dark: '#74302A', joint: '#CBB9A4', accent: '#8C3E33' }),
  M('brick-wire-cut', 'Wire-Cut Brick', 'Brick', 6, 4, 0.9, 0.8, '#B55D45', 'brick', 'brick',
    { base: '#B26047', light: '#C97E5E', dark: '#86452F', joint: '#D8C6AE', accent: '#9E5238' }),
  M('brick-whitewash', 'Whitewash Brick', 'Brick', 6, 4, 0.9, 0.8, '#E4DCCB', 'brick', 'brick',
    { base: '#E2DAC8', light: '#F2ECDC', dark: '#B8AC92', joint: '#C4B69C', accent: '#CFC2A8' }),
  // --- Paving ------------------------------------------------------------
  M('paving-granite-slab', 'Granite Paving', 'Paving', 6, 6, 0.55, 0.35, '#7D7F82', 'granite', 'paving-slab',
    { base: '#7E8083', light: '#A2A4A6', dark: '#4E5054', joint: '#3A3C40', accent: '#66686C' }),
  M('paving-kota', 'Kota Paving', 'Paving', 6, 6, 0.62, 0.4, '#7A8B7E', 'kota-stone', 'kota',
    { base: '#7E8F82', light: '#9AAB9C', dark: '#55645A', joint: '#434F47', accent: '#6B7D70' }),
  M('paving-interlocking', 'Interlocking Pavers', 'Paving', 6, 6, 0.94, 0.7, '#A85F4B', 'brick', 'paver',
    { base: '#A9614C', light: '#C07F63', dark: '#7C4634', joint: '#5E382A', accent: '#94543F' }),
  M('paving-sandstone', 'Sandstone Paving', 'Paving', 6, 6, 0.9, 0.5, '#C2A075', 'sandstone', 'paving-slab',
    { base: '#C3A176', light: '#DCC09A', dark: '#957650', joint: '#775D3E', accent: '#AC8A5E' }),
  // --- Marble ------------------------------------------------------------
  M('granite-black', 'Honed Black Granite', 'Stone', 6, 6, 0.4, 0.32, '#44454A', 'granite', 'granite',
    { base: '#44454A', light: '#808188', dark: '#242529', joint: '#373738', accent: '#64656A' }),
  M('marble-white', 'Marble White', 'Marble', 6, 6, 0.32, 0.15, '#F3F5F7', 'marble', 'marble',
    { base: '#EEF0F1', light: '#FFFFFF', dark: '#B9BFC4', joint: '#9AA1A8', accent: '#D4D9DD' }),
  M('marble-grey', 'Marble Grey', 'Marble', 6, 6, 0.34, 0.15, '#9AA0A4', 'marble', 'marble',
    { base: '#9BA1A5', light: '#C3C8CC', dark: '#646B70', joint: '#565D62', accent: '#82898E' }),
  M('marble-black', 'Marble Black', 'Marble', 6, 6, 0.3, 0.15, '#262A30', 'granite', 'marble',
    { base: '#2A2E34', light: '#454B53', dark: '#14171B', joint: '#0E1013', accent: '#C9A227' }),
  // --- Plaster -----------------------------------------------------------
  M('plaster-ivory-stucco', 'Ivory Stucco', 'Plaster', 6, 6, 0.94, 0.45, '#F1E9D8', 'textured-paint', 'plaster',
    { base: '#F0E7D4', light: '#FAF3E2', dark: '#CDBFA2', joint: '#BCAE92', accent: '#E0D3B8' }),
  M('plaster-terracotta', 'Terracotta Plaster', 'Plaster', 6, 6, 0.94, 0.45, '#B55D45', 'textured-paint', 'plaster',
    { base: '#B36147', light: '#C97F5F', dark: '#86452F', joint: '#74402C', accent: '#9E5238' }),
  M('plaster-groove-navy', 'Horizontal Groove Plaster — Navy', 'Plaster', 4, 4, 0.94, 0.9, '#16233F', 'textured-paint', 'groove-plaster',
    { base: '#1B2B4A', light: '#F4EFE4', dark: '#16233F', joint: '#F4EFE4', accent: '#F4EFE4' }),
  M('plaster-groove-maroon', 'Horizontal Groove Plaster — Maroon', 'Plaster', 4, 4, 0.94, 0.9, '#5E1F2E', 'textured-paint', 'groove-plaster',
    { base: '#6E2738', light: '#F4EFE4', dark: '#5E1F2E', joint: '#F4EFE4', accent: '#F4EFE4' }),
  M('plaster-groove-terracotta', 'Horizontal Groove Plaster — Terracotta', 'Plaster', 4, 4, 0.94, 0.9, '#B55D45', 'textured-paint', 'groove-plaster',
    { base: '#B55D45', light: '#FFF6E8', dark: '#B55D45', joint: '#FFF6E8', accent: '#FFF6E8' }),
  M('plaster-groove-charcoal', 'Horizontal Groove Plaster — Charcoal', 'Plaster', 4, 4, 0.94, 0.9, '#33383F', 'textured-paint', 'groove-plaster',
    { base: '#33383F', light: '#F4EFE4', dark: '#33383F', joint: '#F4EFE4', accent: '#F4EFE4' }),
  M('plaster-groove-sage', 'Horizontal Groove Plaster — Sage', 'Plaster', 4, 4, 0.94, 0.9, '#7E8C6A', 'textured-paint', 'groove-plaster',
    { base: '#7E8C6A', light: '#FFF6E8', dark: '#7E8C6A', joint: '#FFF6E8', accent: '#FFF6E8' }),
  M('plaster-groove-mustard', 'Horizontal Groove Plaster — Mustard', 'Plaster', 4, 4, 0.94, 0.9, '#C9973F', 'textured-paint', 'groove-plaster',
    { base: '#C9973F', light: '#FFF6E8', dark: '#C9973F', joint: '#FFF6E8', accent: '#FFF6E8' }),
  M('plaster-groove-crimson', 'Horizontal Groove Plaster — Crimson', 'Plaster', 4, 4, 0.94, 0.9, '#9E2B35', 'textured-paint', 'groove-plaster',
    { base: '#9E2B35', light: '#FFF6E8', dark: '#9E2B35', joint: '#FFF6E8', accent: '#FFF6E8' }),
] as const;

const BY_ID = new Map(LIBRARY_MATERIALS.map((m) => [m.id, m]));

export function getLibraryMaterial(id: string | undefined | null): LibraryMaterial | null {
  if (!id) return null;
  return BY_ID.get(id) ?? null;
}

export function isLibraryMaterialId(value: unknown): value is string {
  return typeof value === 'string' && BY_ID.has(value);
}

/** Effective true tile size (feet) after the user's scale slider. */
export function effectiveTileFt(
  mat: LibraryMaterial,
  assignment: FloorMaterialAssignment
): { widthFt: number; heightFt: number } {
  const s = Math.min(2.5, Math.max(0.4, assignment.scale || 1));
  return { widthFt: mat.tileWidthFt * s, heightFt: mat.tileHeightFt * s };
}

const HEX6 = /^#[0-9a-fA-F]{6}$/;

export function sanitizeFloorMaterials(
  raw: unknown
): Record<number, FloorMaterialAssignment> {
  const out: Record<number, FloorMaterialAssignment> = {};
  if (!raw || typeof raw !== 'object') return out;
  for (const [key, val] of Object.entries(raw as Record<string, unknown>)) {
    const idx = Number.parseInt(key, 10);
    if (Number.isNaN(idx) || idx < 0 || idx > 10) continue;
    if (!val || typeof val !== 'object') continue;
    const rec = val as Record<string, unknown>;
    if (!isLibraryMaterialId(rec.materialId)) continue;
    const scaleRaw = Number(rec.scale);
    const scale = Number.isFinite(scaleRaw)
      ? Math.min(2.5, Math.max(0.4, scaleRaw))
      : 1;
    const rot = Number(rec.rotationDeg);
    const rotationDeg: 0 | 45 | 90 = rot === 45 ? 45 : rot === 90 ? 90 : 0;
    const tintHex =
      typeof rec.tintHex === 'string' && HEX6.test(rec.tintHex)
        ? rec.tintHex.toUpperCase()
        : undefined;
    out[idx] = {
      materialId: rec.materialId,
      scale,
      rotationDeg,
      ...(tintHex ? { tintHex } : {}),
    };
  }
  return out;
}

// ---------------------------------------------------------------------------
// Favourites / recent (picker-local, this device only)
// ---------------------------------------------------------------------------

const FAV_KEY = 'facade-studio-material-favourites-v1';
const RECENT_KEY = 'facade-studio-material-recent-v1';

function loadIdList(key: string): string[] {
  try {
    const raw = window.localStorage.getItem(key);
    if (!raw) return [];
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter(isLibraryMaterialId).slice(0, 24);
  } catch {
    return [];
  }
}

export function loadMaterialFavourites(): string[] {
  return loadIdList(FAV_KEY);
}

export function saveMaterialFavourites(ids: readonly string[]): void {
  try {
    window.localStorage.setItem(FAV_KEY, JSON.stringify(ids.filter(isLibraryMaterialId)));
  } catch { /* private mode */ }
}

export function loadMaterialRecent(): string[] {
  return loadIdList(RECENT_KEY);
}

export function pushMaterialRecent(id: string): string[] {
  const next = [id, ...loadIdList(RECENT_KEY).filter((x) => x !== id)].slice(0, 8);
  try {
    window.localStorage.setItem(RECENT_KEY, JSON.stringify(next));
  } catch { /* private mode */ }
  return next;
}

// ---------------------------------------------------------------------------
// Procedural seamless texture baker (512/1024px, wrap-safe drawing)
// ---------------------------------------------------------------------------

export const MATERIAL_TEXTURE_SIZE = 512;
function seedFor(id: string): number {
  let h = 2166136261;
  for (let i = 0; i < id.length; i++) {
    h ^= id.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

// Periodic value noise. Grid sizes are integral so both axes wrap exactly.
function hash(x: number, y: number, seed: number) {
  let k = Math.imul(x, 374761393) ^ Math.imul(y, 668265263) ^ seed;
  k = Math.imul(k ^ (k >>> 13), 1274126177);
  return ((k ^ (k >>> 16)) >>> 0) / 4294967296;
}
const fract = (v: number) => v - Math.floor(v);
const smooth = (v: number) => v * v * (3 - 2 * v);
const edge = (v: number) => Math.abs(fract(v + 0.5) - 0.5);
const ramp = (v: number) => smooth(Math.max(0, Math.min(1, v)));
function field(u: number, v: number, nx: number, ny: number, seed: number) {
  const x = fract(u) * nx, y = fract(v) * ny;
  const i = Math.floor(x), j = Math.floor(y);
  const a = (i + 1) % nx, b = (j + 1) % ny;
  const f = smooth(x - i), g = smooth(y - j);
  return (hash(i,j,seed)*(1-f) + hash(a,j,seed)*f)*(1-g)
    + (hash(i,b,seed)*(1-f) + hash(a,b,seed)*f)*g - 0.5;
}

// Distance to the two closest jittered stone centres, in tile space.
function rubble(u: number, v: number, seed: number) {
  const x = u * 6, y = v * 8;
  let first = Infinity, second = Infinity, tint = 0;
  for (let j = Math.floor(y)-1; j <= Math.floor(y)+1; j++) {
    for (let i = Math.floor(x)-1; i <= Math.floor(x)+1; i++) {
      const a = (i+6)%6, b = (j+8)%8;
      const dx = x-i-0.16-0.68*hash(a,b,seed);
      const dy = y-j-0.16-0.68*hash(a,b,seed+1);
      const dist = dx*dx + dy*dy;
      if (dist < first) {
        second = first;
        first = dist;
        tint = hash(a,b,seed+2)-0.5;
      } else if (dist < second) second = dist;
    }
  }
  return { gap: Math.sqrt(second)-Math.sqrt(first), tint };
}

function square(n: number) {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = n;
  return canvas;
}

function bake(mat: LibraryMaterial): HTMLCanvasElement {
  const n = typeof window !== 'undefined' && Math.min(window.innerWidth, window.innerHeight) >= 700
    ? 1024 : MATERIAL_TEXTURE_SIZE;
  const canvas = square(n);
  const ctx = canvas.getContext('2d')!;
  const image = ctx.createImageData(n,n);
  const heights = new Uint8ClampedArray(n*n);
  const seed = seedFor(mat.id), p = mat.pattern;
  const rgb = (s: string) => [1,3,5].map(i => parseInt(s.slice(i,i+2),16));
  const base = rgb(mat.palette.base), joint = rgb(mat.palette.joint);
  const tau = Math.PI*2;
  for (let y=0; y<n; y++) for (let x=0; x<n; x++) {
    const u = (x+0.5)/n, v = (y+0.5)/n;
    const cloud = field(u,v,5,5,seed);
    const mid = field(u,v,23,19,seed+1);
    const fine = field(u,v,107,113,seed+2);
    const grit = hash(x,y,seed+3)-0.5;
    let tone = 14*cloud + 8*mid + 8*fine + 9*grit;
    let relief = 8*mid + 7*fine + 6*grit;
    let seam = 0;
    switch (p) {
      case 'rubble': {
        const rock = rubble(u+mid*0.018+fine*0.004,v+cloud*0.04+fine*0.004,seed);
        seam = 1-ramp((rock.gap-0.017)/0.064);
        tone += rock.tint*46 + mid*20 + fine*14;
        relief += rock.tint*35 + mid*32 + fine*18;
        break;
      }
      case 'wood-plank':
      case 'wood-slats':
      case 'wood-veneer': {
        const along = p==='wood-plank' ? u : v;
        const cross = p==='wood-plank' ? v : u;
        const count = p==='wood-slats' ? 16 : 6;
        const board = Math.floor(cross*count), local = fract(cross*count);
        const dx = edge(along-hash(board,2,seed))/0.064;
        const dy = (local-0.32-0.36*hash(board,4,seed))/0.19;
        const knot = hash(board,5,seed)>0.34 ? Math.exp(-dx*dx-dy*dy) : 0;
        const bend = field(along,cross,4,14,seed+9)*0.012 + dy*knot*0.028;
        const a = cross+bend;
        const rings = Math.sin(tau*(a*92 + field(along,a,7,36,seed)*0.85));
        const fibre = field(along,a,13,236,seed+11);
        tone += 24*fibre + 9*rings - 12*Math.pow(0.5+0.5*rings,6)
          + knot*(19*Math.sin(23*knot)-33) + 23*(hash(board,1,seed)-0.5);
        relief += 6*rings + 11*fibre - knot*13;
        if (p!=='wood-veneer') seam = 1-ramp(edge(cross*count)*4/count/0.014);
        if (p==='wood-slats') relief += 28*Math.sin(Math.PI*local);
        break;
      }
      case 'marble': {
        const warp = cloud*0.57 + mid*0.13 + fine*0.026;
        const a = edge(2*u-v+warp);
        const b = edge(3*u-2*v+warp*1.34+0.07);
        const vein = 39*Math.exp(-a*130)+13*Math.exp(-a*20)
          + 24*Math.exp(-b*110)*(0.55+cloud);
        tone = (mat.id==='marble-black' ? vein : -vein) + 17*cloud + 6*mid + 4*grit;
        relief = 4*grit + 3*mid - vein*0.095;
        break;
      }
      case 'travertine': {
        const band = v+cloud*0.024+mid*0.004;
        const pores = ramp((field(u,band,78,226,seed+7)+fine*0.27-0.24)*6);
        tone += 24*field(u,band,5,68,seed) + 12*field(u,band,18,174,seed) - 36*pores;
        relief += 9*field(u,band,12,104,seed)-47*pores;
        break;
      }
      case 'granite':
      case 'paving-slab':
      case 'kota':
      case 'brick':
      case 'ashlar':
      case 'stacked':
      case 'slabs':
      case 'paver':
      case 'board-concrete':
      case 'concrete': {
        if (mat.id==='stone-fluted') {
          // Twelve concave flutes over four feet, with rounded shoulders.
          const groove = Math.pow(0.5-0.5*Math.cos(tau*12*u),0.62);
          tone -= groove*18;
          relief -= groove*114;
          break;
        }
        const granite = p==='granite' || mat.finish==='granite';
        if (granite) {
          const quartz = field(u,v,213,197,seed+17);
          tone += 42*grit + 40*quartz + 22*Math.sign(quartz)*ramp((Math.abs(quartz)-0.2)*8);
          relief = 6*quartz + 4*grit;
        }
        if (p==='granite') break;
        const [cols,rows] = p==='brick' ? [8,16] : p==='stacked' ? [6,12]
          : p==='ashlar' ? [4,8] : p==='paver' ? [8,12] : p==='board-concrete' ? [1,12]
          : p==='concrete' || p==='slabs' ? [2,2] : [3,3];
        const row = Math.floor(v*rows);
        const offset = p==='brick' || p==='paver' ? (row%2)*0.5
          : p==='stacked' || p==='ashlar' ? hash(row,0,seed) : 0;
        const col = u*cols+offset;
        const gap = Math.min(cols===1 ? Infinity : edge(col)*mat.tileWidthFt/cols,
          edge(v*rows)*mat.tileHeightFt/rows);
        const half = p==='brick' ? 0.012 : p==='stacked' || p==='ashlar' ? 0.01 : 0.006;
        seam = 1-ramp((gap-half*0.45+fine*0.003)/(half*1.1));
        const tint = hash(Math.floor(col)%cols,row,seed)-0.5;
        tone += tint*(p==='brick' ? 35 : 16);
        relief += tint*10;
        if (p==='brick') { tone += 14*fine+12*grit; relief += 12*fine; }
        if (p==='kota') tone += 22*cloud + 11*field(u,v+mid*0.02,8,43,seed);
        break;
      }
      case 'groove-plaster':
      case 'groove-x-plaster': {
        // 16 grooves per 4ft tile = 3in spacing; white groove line is the
        // joint colour, relief dips so normal map reads a real groove.
        const rows = 16;
        const local = fract(v * rows);
        const groove = 1 - ramp(Math.abs(local - 0.5) / 0.09);
        const lip = Math.exp(-Math.pow((local - 0.68) / 0.07, 2));
        seam = groove * 0.92;
        tone += lip * 16 - groove * 10;
        relief += lip * 26 - groove * 120;
        if (p === 'groove-x-plaster') {
          const diag = Math.min(edge(u * 4 + v * 4), edge(u * 4 - v * 4));
          const xg = 1 - ramp(diag / 0.035);
          seam = Math.max(seam, xg * 0.85);
          relief -= xg * 90;
        }
        break;
      }
      default: break;
    }
    const index = y*n+x;
    heights[index] = 160 + relief*(1-seam*0.7) - seam*86;
    for (let k=0;k<3;k++)
      image.data[index*4+k] = base[k] + tone + seam*(joint[k]-base[k]-tone*0.8);
    image.data[index*4+3] = 255;
  }
  ctx.putImageData(image,0,0);
  heightCache.set(canvas, heights);
  return canvas;
}

const heightCache = new WeakMap<HTMLCanvasElement, Uint8ClampedArray>();
const canvasCache = new Map<string, HTMLCanvasElement>();
const dataUrlCache = new Map<string, string>();
const pbrCache = new Map<
  string,
  { normal: HTMLCanvasElement; roughness: HTMLCanvasElement }
>();

/** The one shared albedo canvas for a material (2D pattern + 3D map). */
export function getMaterialCanvas(id: string): HTMLCanvasElement | null {
  const mat = getLibraryMaterial(id);
  if (!mat || typeof document === 'undefined') return null;
  let hit = canvasCache.get(id);
  if (!hit) {
    hit = bake(mat);
    canvasCache.set(id, hit);
  }
  return hit;
}

/** WebP data URL of the same canvas for the SVG <pattern> / thumbnails. */
export function getMaterialDataUrl(id: string): string {
  const hit = dataUrlCache.get(id);
  if (hit) return hit;
  const canvas = getMaterialCanvas(id);
  if (!canvas) return '';
  // Chrome/Edge/Android encode WebP; Safari falls back to PNG automatically.
  const url = canvas.toDataURL('image/webp', 0.85);
  dataUrlCache.set(id, url);
  return url;
}

/** Wrapped gradients from the same relief as the colour bake. */
export function getMaterialPbrCanvases(id: string): {
  normal: HTMLCanvasElement;
  roughness: HTMLCanvasElement;
} | null {
  const mat = getLibraryMaterial(id);
  const src = getMaterialCanvas(id);
  if (!mat || !src) return null;
  const hit = pbrCache.get(id);
  if (hit) return hit;
  const height = heightCache.get(src);
  if (!height) return null;
  const n = src.width;
  const normal = square(n), roughness = square(n);
  const nc = normal.getContext('2d')!, rc = roughness.getContext('2d')!;
  const normals = nc.createImageData(n,n), rough = rc.createImageData(n,n);
  const sx = mat.normalStrength*n/(255*mat.tileWidthFt*34);
  const sy = mat.normalStrength*n/(255*mat.tileHeightFt*34);
  for (let y=0;y<n;y++) for (let x=0;x<n;x++) {
    const i = y*n+x, k = i*4;
    const left = height[y*n+(x+n-1)%n], right = height[y*n+(x+1)%n];
    const top = height[((y+n-1)%n)*n+x], bottom = height[((y+1)%n)*n+x];
    // Canvas rows run down while Three's flipped texture V runs up.
    const dx = (left-right)*sx, dy = (bottom-top)*sy;
    const scale = 127.5/Math.sqrt(1+dx*dx+dy*dy);
    normals.data[k] = 127.5+dx*scale;
    normals.data[k+1] = 127.5+dy*scale;
    normals.data[k+2] = 127.5+scale;
    normals.data[k+3] = 255;
    const value = mat.roughness*255 + (160-height[i])*0.57
      + Math.abs(4*height[i]-left-right-top-bottom)*0.12;
    rough.data[k] = rough.data[k+1] = rough.data[k+2] = value;
    rough.data[k+3] = 255;
  }
  nc.putImageData(normals,0,0);
  rc.putImageData(rough,0,0);
  const out = { normal, roughness };
  heightCache.delete(src);
  pbrCache.set(id,out);
  return out;
}
