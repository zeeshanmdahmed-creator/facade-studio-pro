import type { WallFinish } from './elevation';

/**
 * Stage 8 — Material / Texture Library (Twinmotion-like picker).
 *
 * ONE texture source for 2D and 3D: every library material is an original
 * procedural canvas baked in code (512px, seamless/tileable). The exact
 * same canvas is
 *   - encoded once as a WebP data URL for the 2D SVG <pattern> fill
 *     (pattern tile sized in FEET, so a 6 ft tile is 6 ft on the
 *     elevation at any zoom), and
 *   - handed to Three.js as the albedo `map`, with normal + roughness
 *     maps derived from that same albedo (Sobel height), repeat =
 *     surface feet / tile feet (true scale).
 *
 * Licence: no third-party texture files are bundled. Poly Haven /
 * ambientCG (both CC0) were evaluated in the library plan, but shipping
 * 24 materials x albedo+normal+roughness as 1K WebP files would add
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
  | 'plaster';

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
  'Material Library textures (24 stone / wood / concrete / brick / paving / ' +
  'marble / plaster materials) are original procedural textures generated ' +
  'in code for Facade Studio — no Poly Haven, ambientCG, Twinmotion, ' +
  'Megascans or other third-party texture files are bundled, so no ' +
  'third-party texture licence or attribution applies to them. The same ' +
  '512px seamless texture drives the 2D elevation pattern and the 3D ' +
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
    { base: '#C9BBA2', light: '#E2D7C2', dark: '#9A8B72', joint: '#8D8272', accent: '#B3A184' }),
  M('stone-slate-stack', 'Slate Stack Cladding', 'Stone', 6, 4, 0.85, 0.9, '#6B6F72', 'slate', 'stacked',
    { base: '#767B80', light: '#9BA1A6', dark: '#454A4F', joint: '#33373C', accent: '#5B6167' }),
  M('stone-sandstone', 'Sandstone Slabs', 'Stone', 6, 6, 0.9, 0.55, '#C9A479', 'sandstone', 'slabs',
    { base: '#C6A276', light: '#DFC298', dark: '#9C7B52', joint: '#8E7352', accent: '#B28D5E' }),
  M('stone-travertine', 'Travertine', 'Stone', 6, 6, 0.62, 0.35, '#DDD1BC', 'travertine', 'travertine',
    { base: '#DCCFB6', light: '#EFE5D0', dark: '#B3A284', joint: '#A9997E', accent: '#C9B995' }),
  M('stone-laterite-rubble', 'Laterite Rubble', 'Stone', 6, 6, 0.95, 0.95, '#9A5F45', 'stone', 'rubble',
    { base: '#9C6247', light: '#BE8562', dark: '#6E3F2C', joint: '#5E3826', accent: '#A9714F' }),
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
    { base: '#A0473A', light: '#BC6250', dark: '#74302A', joint: '#D4C5B2', accent: '#8C3E33' }),
  M('brick-wire-cut', 'Wire-Cut Brick', 'Brick', 6, 4, 0.9, 0.8, '#B55D45', 'brick', 'brick',
    { base: '#B26047', light: '#C97E5E', dark: '#86452F', joint: '#DFD0BC', accent: '#9E5238' }),
  M('brick-whitewash', 'Whitewash Brick', 'Brick', 6, 4, 0.9, 0.8, '#E4DCCB', 'brick', 'brick',
    { base: '#E2DAC8', light: '#F2ECDC', dark: '#B8AC92', joint: '#CFC4AE', accent: '#CFC2A8' }),
  // --- Paving ------------------------------------------------------------
  M('paving-granite-slab', 'Granite Paving', 'Paving', 6, 6, 0.55, 0.35, '#7D7F82', 'granite', 'paving-slab',
    { base: '#7E8083', light: '#A2A4A6', dark: '#4E5054', joint: '#4A4C50', accent: '#66686C' }),
  M('paving-kota', 'Kota Paving', 'Paving', 6, 6, 0.62, 0.4, '#7A8B7E', 'kota-stone', 'kota',
    { base: '#7E8F82', light: '#9AAB9C', dark: '#55645A', joint: '#4B5850', accent: '#6B7D70' }),
  M('paving-interlocking', 'Interlocking Pavers', 'Paving', 6, 6, 0.94, 0.7, '#A85F4B', 'brick', 'paver',
    { base: '#A9614C', light: '#C07F63', dark: '#7C4634', joint: '#6D483A', accent: '#94543F' }),
  M('paving-sandstone', 'Sandstone Paving', 'Paving', 6, 6, 0.9, 0.5, '#C2A075', 'sandstone', 'paving-slab',
    { base: '#C3A176', light: '#DCC09A', dark: '#957650', joint: '#876D4D', accent: '#AC8A5E' }),
  // --- Marble ------------------------------------------------------------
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
// Procedural seamless texture baker (512px, wrap-safe drawing)
// ---------------------------------------------------------------------------

export const MATERIAL_TEXTURE_SIZE = 512;
const S = MATERIAL_TEXTURE_SIZE;

function mulberry(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function seedFor(id: string): number {
  let h = 2166136261;
  for (let i = 0; i < id.length; i++) {
    h ^= id.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

function hash2d(x: number, y: number, s: number): number {
  let h = Math.imul(x | 0, 374761393) ^ Math.imul(y | 0, 668265263) ^ Math.imul(s | 0, 2147483647);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

function rgb(hex: string): [number, number, number] {
  if (hex.startsWith('#')) {
    const n = parseInt(hex.slice(1), 16);
    return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
  }
  const m = hex.match(/\d+/g);
  if (m && m.length >= 3) return [Number(m[0]), Number(m[1]), Number(m[2])];
  return [180, 180, 180];
}

function mix(a: string, b: string, t: number): string {
  const ca = rgb(a);
  const cb = rgb(b);
  const clampT = Math.max(0, Math.min(1, t));
  const r = Math.round(ca[0] + (cb[0] - ca[0]) * clampT);
  const g = Math.round(ca[1] + (cb[1] - ca[1]) * clampT);
  const bl = Math.round(ca[2] + (cb[2] - ca[2]) * clampT);
  return `rgb(${r},${g},${bl})`;
}

function rgba(hex: string, alpha: number): string {
  const [r, g, b] = rgb(hex);
  return `rgba(${r},${g},${b},${alpha})`;
}

type Ctx = CanvasRenderingContext2D;

/** Draw fn at all 9 wrap offsets so marks crossing an edge tile seamlessly. */
function wrapped(ctx: Ctx, fn: (dx: number, dy: number) => void): void {
  for (const dx of [-S, 0, S]) {
    for (const dy of [-S, 0, S]) fn(dx, dy);
  }
}

function grain(
  ctx: Ctx, rnd: () => number, count: number,
  dark: string, light: string, alpha: number, maxR = 1.4
): void {
  for (let i = 0; i < count; i++) {
    const x = rnd() * S;
    const y = rnd() * S;
    const r = 0.45 + rnd() * maxR;
    ctx.fillStyle = rgba(rnd() > 0.45 ? dark : light, alpha * (0.4 + rnd() * 0.6));
    const draw = (dx: number, dy: number) => {
      ctx.beginPath();
      ctx.arc(x + dx, y + dy, r, 0, Math.PI * 2);
      ctx.fill();
    };
    if (x < 4 || x > S - 4 || y < 4 || y > S - 4) wrapped(ctx, draw);
    else draw(0, 0);
  }
}

function blotches(
  ctx: Ctx, rnd: () => number, count: number,
  colour: string, alpha: number, rMin: number, rMax: number
): void {
  for (let i = 0; i < count; i++) {
    const x = rnd() * S;
    const y = rnd() * S;
    const rx = rMin + rnd() * (rMax - rMin);
    const ry = rx * (0.35 + rnd() * 0.5);
    const rot = rnd() * Math.PI;
    ctx.fillStyle = rgba(colour, alpha * (0.5 + rnd() * 0.5));
    const draw = (dx: number, dy: number) => {
      ctx.beginPath();
      ctx.ellipse(x + dx, y + dy, rx, ry, rot, 0, Math.PI * 2);
      ctx.fill();
    };
    if (x < rx || x > S - rx || y < rx || y > S - rx) wrapped(ctx, draw);
    else draw(0, 0);
  }
}

/** Coursed blocks (ashlar / brick / slabs / pavers) — seamless horizontal wrap, thin joints. */
function courses(
  ctx: Ctx, rnd: () => number, mat: LibraryMaterial,
  rowH: number, blockWidths: number | readonly number[], jointPx: number,
  opts: { bevel?: boolean; vary?: number; speckle?: number; veins?: boolean; wireCut?: boolean } = {}
): void {
  const p = mat.palette;
  const seed = seedFor(mat.id);
  ctx.fillStyle = p.joint;
  ctx.fillRect(0, 0, S, S);
  const rows = Math.round(S / rowH);
  const widthsBase = typeof blockWidths === 'number'
    ? Array.from({ length: Math.max(1, Math.round(S / blockWidths)) }, () => blockWidths)
    : blockWidths;
  for (let row = 0; row < rows; row++) {
    const y = row * rowH;
    const widths = widthsBase;
    const firstW = widths[0];
    let x = row % 2 === 0 ? 0 : -firstW * 0.5;
    for (let col = 0; col < widths.length; col++) {
      const bw = widths[(col + (row % widths.length)) % widths.length];
      const hVal = hash2d(col, row, seed);
      const t = (hVal - 0.5) * (opts.vary ?? 0.42);
      const fill = t >= 0 ? mix(p.base, p.light, t) : mix(p.base, p.dark, -t);
      const topFill = mix(fill, p.light, 0.14);
      const botFill = mix(fill, p.dark, 0.18);
      for (const dx of [0, -S, S]) {
        const bx = x + dx;
        if (bx + bw < 0 || bx > S) continue;
        const ix = bx + jointPx;
        const iy = y + jointPx;
        const iw = Math.max(2, bw - jointPx * 2);
        const ih = Math.max(2, rowH - jointPx * 2);
        const grad = ctx.createLinearGradient(ix, iy, ix, iy + ih);
        grad.addColorStop(0, topFill);
        grad.addColorStop(0.52, fill);
        grad.addColorStop(1, botFill);
        ctx.fillStyle = grad;
        ctx.fillRect(ix, iy, iw, ih);
        if (opts.bevel) {
          ctx.fillStyle = 'rgba(255,252,246,0.28)';
          ctx.fillRect(ix, iy, iw, 1.3);
          ctx.fillStyle = 'rgba(22,18,12,0.22)';
          ctx.fillRect(ix, iy + ih - 1.5, iw, 1.5);
        }
        if (opts.veins && hash2d(col + 19, row + 7, seed) > 0.35) {
          const vy = iy + ih * (0.28 + hash2d(col, row, seed + 13) * 0.44);
          ctx.strokeStyle = rgba(p.dark, 0.11 + hash2d(col, row, seed + 29) * 0.11);
          ctx.lineWidth = 0.85;
          ctx.beginPath();
          ctx.moveTo(ix + 2, vy);
          ctx.quadraticCurveTo(
            ix + iw * 0.5, vy + (hash2d(col, row, seed + 31) - 0.5) * 5,
            ix + iw - 2, vy + (hash2d(col, row, seed + 37) - 0.5) * 2.5
          );
          ctx.stroke();
        }
        if (opts.wireCut) {
          ctx.strokeStyle = rgba(p.dark, 0.08);
          ctx.lineWidth = 0.7;
          for (let wl = 1; wl <= 2; wl++) {
            const wy = iy + (ih * wl) / 3;
            ctx.beginPath();
            ctx.moveTo(ix + 1, wy);
            ctx.lineTo(ix + iw - 1, wy);
            ctx.stroke();
          }
        }
      }
      x += bw;
    }
  }
  grain(ctx, rnd, opts.speckle ?? 1600, p.dark, p.light, 0.085, 1.15);
}

function woodPlanks(
  ctx: Ctx, rnd: () => number, mat: LibraryMaterial,
  vertical: boolean, plankPx: number, slatGap = 0
): void {
  const p = mat.palette;
  ctx.fillStyle = p.joint;
  ctx.fillRect(0, 0, S, S);
  const count = Math.round(S / plankPx);
  for (let i = 0; i < count; i++) {
    const o = i * plankPx;
    const t = (rnd() - 0.5) * 0.46;
    const fill = t >= 0 ? mix(p.base, p.light, t) : mix(p.base, p.dark, -t);
    const grad = vertical
      ? ctx.createLinearGradient(o + slatGap, 0, o + plankPx - slatGap, 0)
      : ctx.createLinearGradient(0, o + slatGap, 0, o + plankPx - slatGap);
    grad.addColorStop(0, mix(fill, p.light, 0.1));
    grad.addColorStop(0.5, fill);
    grad.addColorStop(1, mix(fill, p.dark, 0.12));
    ctx.fillStyle = grad;
    if (vertical) ctx.fillRect(o + slatGap, 0, plankPx - slatGap * 2, S);
    else ctx.fillRect(0, o + slatGap, S, plankPx - slatGap * 2);

    // Rich multi-frequency longitudinal grain — integer sine cycles wrap seamlessly.
    const fiberCount = plankPx >= 128 ? 28 : 13;
    for (let g = 0; g < fiberCount; g++) {
      const off = slatGap + 2 + rnd() * (plankPx - slatGap * 2 - 4);
      const cycles = 1 + Math.floor(rnd() * 4);
      const phase = rnd() * Math.PI * 2;
      const amp = 0.8 + rnd() * 2.0;
      const cycles2 = cycles * 2 + 1;
      ctx.strokeStyle = rgba(g % 4 === 0 ? p.light : p.dark, 0.12 + rnd() * 0.19);
      ctx.lineWidth = 0.6 + rnd() * 1.0;
      ctx.beginPath();
      for (let sPos = 0; sPos <= S; sPos += 8) {
        const phs = (sPos / S) * Math.PI * 2;
        const wob =
          Math.sin(phs * cycles + phase) * amp +
          Math.sin(phs * cycles2 + phase * 1.6) * (amp * 0.35);
        const px = vertical ? o + off + wob : sPos;
        const py = vertical ? sPos : o + off + wob;
        if (sPos === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      }
      ctx.stroke();
    }

    // Subtle cathedral arch rings wrapped along plank length
    if (slatGap === 0 || plankPx >= 128) {
      const archPos = rnd() * S;
      const archOff = slatGap + (plankPx - slatGap * 2) * (0.3 + rnd() * 0.4);
      for (const d of [-S, 0, S]) {
        for (let r = 8; r <= 28; r += 7) {
          ctx.strokeStyle = rgba(p.dark, 0.13);
          ctx.lineWidth = 0.8;
          ctx.beginPath();
          if (vertical) ctx.ellipse(o + archOff, archPos + d, r * 0.35, r * 2.4, 0, 0, Math.PI * 2);
          else ctx.ellipse(archPos + d, o + archOff, r * 2.4, r * 0.35, 0, 0, Math.PI * 2);
          ctx.stroke();
        }
      }
    }

    // Fine wood vessel pores
    for (let k = 0; k < 24; k++) {
      const posAlong = rnd() * S;
      const posAcross = o + slatGap + 3 + rnd() * Math.max(2, plankPx - slatGap * 2 - 6);
      const len = 5 + rnd() * 14;
      ctx.fillStyle = rgba(p.dark, 0.15 + rnd() * 0.14);
      if (vertical) ctx.fillRect(posAcross, posAlong, 0.8, len);
      else ctx.fillRect(posAlong, posAcross, len, 0.8);
    }

    // Staggered butt joint on flat planks
    if (slatGap === 0) {
      const jPos = Math.floor((0.18 + rnd() * 0.64) * S);
      ctx.fillStyle = rgba(p.joint, 0.55);
      if (vertical) ctx.fillRect(o, jPos, plankPx, 1.2);
      else ctx.fillRect(jPos, o, 1.2, plankPx);
    }

    // Thin crisp V-groove / slat shadow + highlight lip
    ctx.fillStyle = 'rgba(255,244,224,0.25)';
    if (vertical) ctx.fillRect(o + slatGap, 0, 1.4, S);
    else ctx.fillRect(0, o + slatGap, S, 1.4);
    ctx.fillStyle = 'rgba(24,14,6,0.52)';
    if (vertical) ctx.fillRect(o + plankPx - slatGap - 1.4, 0, 1.4, S);
    else ctx.fillRect(0, o + plankPx - slatGap - 1.4, S, 1.4);
  }
  grain(ctx, rnd, 650, p.dark, p.light, 0.06, 1.0);
}

function bake(mat: LibraryMaterial): HTMLCanvasElement {
  const canvas = document.createElement('canvas');
  canvas.width = S;
  canvas.height = S;
  const ctx = canvas.getContext('2d');
  if (!ctx) return canvas;
  const rnd = mulberry(seedFor(mat.id));
  const p = mat.palette;
  ctx.fillStyle = p.base;
  ctx.fillRect(0, 0, S, S);

  switch (mat.pattern) {
    case 'ashlar':
      // 6 ft tile: 8 courses (9 in tall) x varied 12-18 in ashlar stone blocks, thin 1.25px joint.
      courses(ctx, rnd, mat, S / 8, [128, 96, 160, 128], 2.0, {
        bevel: true, vary: 0.44, speckle: 1800, veins: true,
      });
      blotches(ctx, rnd, 18, p.accent, 0.07, 24, 65);
      break;
    case 'stacked': {
      // Dry-stack ledgestone: 16 tight 3 in courses on 4 ft height, seamless wrap.
      const rowH = S / 16;
      courses(ctx, rnd, mat, rowH, [112, 80, 144, 96, 80], 1.2, {
        bevel: true, vary: 0.56, speckle: 1600, veins: true,
      });
      break;
    }
    case 'slabs':
      // 6 ft tile: 2 ft x 1.5 ft dressed sandstone slabs, thin 1.3px joint.
      courses(ctx, rnd, mat, 128, [176, 160, 176], 1.9, {
        bevel: true, vary: 0.34, speckle: 2100, veins: true,
      });
      blotches(ctx, rnd, 26, p.accent, 0.085, 30, 85);
      break;
    case 'travertine': {
      courses(ctx, rnd, mat, 128, [256, 256], 1.7, {
        bevel: true, vary: 0.28, speckle: 900,
      });
      // Seamless sedimentary travertine bands (periodic sine across 0..S).
      for (let i = 0; i < 42; i++) {
        const y0 = rnd() * S;
        const amp = 1 + rnd() * 2.5;
        const cyc = 1 + Math.floor(rnd() * 3);
        const ph = rnd() * Math.PI * 2;
        ctx.strokeStyle = rgba(p.accent, 0.1 + rnd() * 0.13);
        ctx.lineWidth = 0.8 + rnd() * 2.2;
        ctx.beginPath();
        for (let x = 0; x <= S; x += 16) {
          const y = y0 + Math.sin((x / S) * Math.PI * 2 * cyc + ph) * amp;
          if (x === 0) ctx.moveTo(x, y);
          else ctx.lineTo(x, y);
        }
        ctx.stroke();
      }
      grain(ctx, rnd, 2400, p.dark, p.light, 0.1, 1.0);
      break;
    }
    case 'rubble': {
      ctx.fillStyle = p.joint;
      ctx.fillRect(0, 0, S, S);
      for (let i = 0; i < 120; i++) {
        const cx = rnd() * S;
        const cy = rnd() * S;
        const r = 20 + rnd() * 38;
        const t = (rnd() - 0.5) * 0.6;
        const fill = t >= 0 ? mix(p.base, p.light, t) : mix(p.base, p.dark, -t);
        const verts: Array<[number, number]> = [];
        const n = 6 + Math.floor(rnd() * 3);
        for (let v = 0; v < n; v++) {
          const a = (v / n) * Math.PI * 2;
          const rr = r * (0.74 + rnd() * 0.36);
          verts.push([Math.cos(a) * rr, Math.sin(a) * rr * 0.78]);
        }
        wrapped(ctx, (dx, dy) => {
          ctx.beginPath();
          verts.forEach(([vx, vy], vi) => {
            if (vi === 0) ctx.moveTo(cx + dx + vx, cy + dy + vy);
            else ctx.lineTo(cx + dx + vx, cy + dy + vy);
          });
          ctx.closePath();
          ctx.fillStyle = fill;
          ctx.fill();
          ctx.strokeStyle = rgba(p.joint, 0.88);
          ctx.lineWidth = 2.6;
          ctx.stroke();
        });
      }
      grain(ctx, rnd, 2200, p.dark, p.light, 0.1);
      break;
    }
    case 'wood-plank':
      woodPlanks(ctx, rnd, mat, false, 64);
      break;
    case 'wood-slats':
      woodPlanks(ctx, rnd, mat, true, 64, 4.5);
      break;
    case 'wood-veneer': {
      woodPlanks(ctx, rnd, mat, true, 256, 1.2);
      for (let i = 0; i < 6; i++) {
        const cx = rnd() * S;
        const cy = rnd() * S;
        ctx.strokeStyle = rgba(p.dark, 0.16);
        ctx.lineWidth = 1.0;
        wrapped(ctx, (dx, dy) => {
          for (let r = 8; r < 54; r += 8) {
            ctx.beginPath();
            ctx.ellipse(cx + dx, cy + dy, r * 0.4, r, 0, 0, Math.PI * 2);
            ctx.stroke();
          }
        });
      }
      break;
    }
    case 'concrete':
    case 'board-concrete':
    case 'cement': {
      blotches(ctx, rnd, 75, p.accent, 0.09, 40, 130);
      blotches(ctx, rnd, 45, p.light, 0.075, 30, 90);
      // Seamless vertical weathering streaks (periodic wave returning to exact x at y=S)
      for (let i = 0; i < 24; i++) {
        const x0 = rnd() * S;
        const amp = 1 + rnd() * 2.5;
        const ph = rnd() * Math.PI * 2;
        ctx.strokeStyle = rgba(p.dark, 0.04 + rnd() * 0.06);
        ctx.lineWidth = 1.5 + rnd() * 4.5;
        wrapped(ctx, (dx, dy) => {
          ctx.beginPath();
          for (let y = 0; y <= S; y += 32) {
            const px = x0 + dx + Math.sin((y / S) * Math.PI * 2 + ph) * amp;
            if (y === 0) ctx.moveTo(px, dy);
            else ctx.lineTo(px, y + dy);
          }
          ctx.stroke();
        });
      }
      if (mat.pattern === 'board-concrete') {
        for (let y = 0; y < S; y += 64) {
          ctx.fillStyle = rgba(p.joint, 0.48);
          ctx.fillRect(0, y, S, 1.8);
          ctx.fillStyle = 'rgba(255,252,244,0.20)';
          ctx.fillRect(0, y + 1.8, S, 1.5);
        }
        for (let i = 0; i < 90; i++) {
          const y0 = rnd() * S;
          ctx.strokeStyle = rgba(p.dark, 0.05 + rnd() * 0.06);
          ctx.lineWidth = 0.9;
          ctx.beginPath();
          ctx.moveTo(0, y0);
          ctx.lineTo(S, y0);
          ctx.stroke();
        }
      }
      if (mat.pattern === 'concrete') {
        // Subtle panel grid + formwork tie cones on 2 ft centers (tile = 8 ft)
        ctx.strokeStyle = rgba(p.joint, 0.35);
        ctx.lineWidth = 1.2;
        ctx.beginPath();
        ctx.moveTo(0, S / 2); ctx.lineTo(S, S / 2);
        ctx.moveTo(S / 2, 0); ctx.lineTo(S / 2, S);
        ctx.stroke();
        for (let y = 64; y < S; y += 128) {
          for (let x = 64; x < S; x += 128) {
            ctx.fillStyle = rgba(p.dark, 0.45);
            ctx.beginPath();
            ctx.arc(x, y, 4.2, 0, Math.PI * 2);
            ctx.fill();
            ctx.strokeStyle = 'rgba(255,252,244,0.30)';
            ctx.lineWidth = 1.1;
            ctx.beginPath();
            ctx.arc(x, y, 5.5, Math.PI * 0.9, Math.PI * 1.7);
            ctx.stroke();
          }
        }
      }
      grain(ctx, rnd, mat.pattern === 'cement' ? 5000 : 2800, p.dark, p.light, 0.08, 1.1);
      break;
    }
    case 'brick':
      // 6 ft x 4 ft tile: true 9" x 3" bricks -> 8 bricks wide (64px) x 16 courses tall (32px), thin 1.1px mortar.
      courses(ctx, rnd, mat, S / 16, S / 8, 2.0, {
        bevel: true, vary: 0.45, speckle: 1900, wireCut: mat.id === 'brick-wire-cut',
      });
      break;
    case 'paving-slab':
      // 6 ft x 6 ft tile: 18" x 18" slabs (128px x 128px), thin 1.4px joint.
      courses(ctx, rnd, mat, 128, 128, 2.0, {
        bevel: true, vary: 0.30, speckle: 2400, veins: true,
      });
      break;
    case 'paver':
      // 6 ft x 6 ft tile: 9" x 4.5" interlocking pavers (64px x 32px), thin 1.25px joint.
      courses(ctx, rnd, mat, 32, 64, 1.7, {
        bevel: true, vary: 0.42, speckle: 2200,
      });
      break;
    case 'granite':
      blotches(ctx, rnd, 30, p.accent, 0.08, 30, 80);
      grain(ctx, rnd, 9000, p.dark, p.light, 0.19, 1.5);
      grain(ctx, rnd, 4000, p.accent, p.light, 0.13, 1.1);
      break;
    case 'kota': {
      courses(ctx, rnd, mat, 128, 128, 1.9, {
        bevel: true, vary: 0.28, speckle: 1800,
      });
      blotches(ctx, rnd, 56, p.dark, 0.08, 16, 56);
      blotches(ctx, rnd, 34, p.light, 0.07, 12, 42);
      break;
    }
    case 'marble': {
      blotches(ctx, rnd, 48, p.accent, 0.09, 55, 160);
      blotches(ctx, rnd, 36, p.light, 0.09, 45, 120);
      const veinColour = mat.id === 'marble-black' ? p.accent : p.dark;
      const secondaryColour = mat.id === 'marble-black' ? p.light : p.accent;
      // Primary + branching secondary organic veins (feathered aura + crisp mineral core)
      for (let i = 0; i < 10; i++) {
        const pts: Array<[number, number]> = [];
        let x = rnd() * S;
        let y = rnd() * S;
        let ang = rnd() * Math.PI * 2;
        const steps = 28;
        for (let sIdx = 0; sIdx < steps; sIdx++) {
          pts.push([x, y]);
          ang += (rnd() - 0.5) * 0.72;
          x += Math.cos(ang) * (12 + rnd() * 20);
          y += Math.sin(ang) * (12 + rnd() * 20);
        }
        const branchIdx = 6 + Math.floor(rnd() * 14);
        const branchPts: Array<[number, number]> = [];
        let bx = pts[branchIdx][0];
        let by = pts[branchIdx][1];
        let bang = ang + (rnd() > 0.5 ? 0.65 : -0.65);
        for (let bIdx = 0; bIdx < 11; bIdx++) {
          branchPts.push([bx, by]);
          bang += (rnd() - 0.5) * 0.68;
          bx += Math.cos(bang) * (9 + rnd() * 13);
          by += Math.sin(bang) * (9 + rnd() * 13);
        }
        const wMain = 0.7 + rnd() * 1.3;
        const auraAlpha = 0.08 + rnd() * 0.07;
        const coreAlpha = 0.28 + rnd() * 0.18;
        wrapped(ctx, (dx, dy) => {
          ctx.lineCap = 'round';
          ctx.lineJoin = 'round';
          ctx.strokeStyle = rgba(secondaryColour, auraAlpha);
          ctx.lineWidth = wMain * 4.5;
          ctx.beginPath();
          pts.forEach(([px, py], pi) => {
            if (pi === 0) ctx.moveTo(px + dx, py + dy);
            else ctx.lineTo(px + dx, py + dy);
          });
          ctx.stroke();

          ctx.strokeStyle = rgba(veinColour, coreAlpha);
          ctx.lineWidth = wMain;
          ctx.beginPath();
          pts.forEach(([px, py], pi) => {
            if (pi === 0) ctx.moveTo(px + dx, py + dy);
            else ctx.lineTo(px + dx, py + dy);
          });
          ctx.stroke();

          ctx.strokeStyle = rgba(veinColour, coreAlpha * 0.65);
          ctx.lineWidth = wMain * 0.6;
          ctx.beginPath();
          branchPts.forEach(([px, py], pi) => {
            if (pi === 0) ctx.moveTo(px + dx, py + dy);
            else ctx.lineTo(px + dx, py + dy);
          });
          ctx.stroke();
        });
      }
      grain(ctx, rnd, 800, p.dark, p.light, 0.04, 0.9);
      break;
    }
    case 'plaster': {
      blotches(ctx, rnd, 70, p.accent, 0.085, 45, 130);
      blotches(ctx, rnd, 48, p.light, 0.08, 35, 95);
      // Soft feathered trowel wisps
      for (let i = 0; i < 26; i++) {
        const cx = rnd() * S;
        const cy = rnd() * S;
        const r = 32 + rnd() * 78;
        const a0 = rnd() * Math.PI * 2;
        const span = 0.8 + rnd() * 0.7;
        ctx.strokeStyle = rgba(p.dark, 0.035 + rnd() * 0.045);
        ctx.lineWidth = 4 + rnd() * 7;
        wrapped(ctx, (dx, dy) => {
          ctx.beginPath();
          ctx.arc(cx + dx, cy + dy, r, a0, a0 + span);
          ctx.stroke();
        });
      }
      grain(ctx, rnd, 4200, p.dark, p.light, 0.065, 1.0);
      break;
    }
  }
  return canvas;
}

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

/**
 * Normal + roughness canvases derived from the same albedo (3x3 Sobel height,
 * wrap-aware). Darker albedo (joints/grain/veins) reads rougher.
 */
export function getMaterialPbrCanvases(id: string): {
  normal: HTMLCanvasElement;
  roughness: HTMLCanvasElement;
} | null {
  const mat = getLibraryMaterial(id);
  const src = getMaterialCanvas(id);
  if (!mat || !src) return null;
  const hit = pbrCache.get(id);
  if (hit) return hit;
  const srcCtx = src.getContext('2d');
  if (!srcCtx) return null;
  const px = srcCtx.getImageData(0, 0, S, S).data;
  const height = new Float32Array(S * S);
  for (let i = 0; i < S * S; i++) {
    height[i] =
      (px[i * 4] * 0.299 + px[i * 4 + 1] * 0.587 + px[i * 4 + 2] * 0.114) / 255;
  }
  const nCanvas = document.createElement('canvas');
  nCanvas.width = S;
  nCanvas.height = S;
  const rCanvas = document.createElement('canvas');
  rCanvas.width = S;
  rCanvas.height = S;
  const nCtx = nCanvas.getContext('2d');
  const rCtx = rCanvas.getContext('2d');
  if (!nCtx || !rCtx) return null;
  const nImg = nCtx.createImageData(S, S);
  const rImg = rCtx.createImageData(S, S);
  const strength = 1.1 + mat.normalStrength * 3.0;
  const at = (x: number, y: number) =>
    height[(((y + S) % S) * S + ((x + S) % S))];
  const roughBase = mat.roughness * 255;
  for (let y = 0; y < S; y++) {
    for (let x = 0; x < S; x++) {
      const tl = at(x - 1, y - 1), t = at(x, y - 1), tr = at(x + 1, y - 1);
      const l = at(x - 1, y), r = at(x + 1, y);
      const bl = at(x - 1, y + 1), b = at(x, y + 1), br = at(x + 1, y + 1);
      const dx = ((tr + 2 * r + br) - (tl + 2 * l + bl)) * 0.25 * strength;
      const dy = ((bl + 2 * b + br) - (tl + 2 * t + tr)) * 0.25 * strength;
      const inv = 1 / Math.sqrt(dx * dx + dy * dy + 1);
      const i = (y * S + x) * 4;
      nImg.data[i] = ((-dx * inv) * 0.5 + 0.5) * 255;
      nImg.data[i + 1] = ((dy * inv) * 0.5 + 0.5) * 255;
      nImg.data[i + 2] = (inv * 0.5 + 0.5) * 255;
      nImg.data[i + 3] = 255;
      const rough = Math.max(
        48,
        Math.min(255, roughBase + (0.55 - height[y * S + x]) * 90)
      );
      rImg.data[i] = rough;
      rImg.data[i + 1] = rough;
      rImg.data[i + 2] = rough;
      rImg.data[i + 3] = 255;
    }
  }
  nCtx.putImageData(nImg, 0, 0);
  rCtx.putImageData(rImg, 0, 0);
  const out = { normal: nCanvas, roughness: rCanvas };
  pbrCache.set(id, out);
  return out;
}