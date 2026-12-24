import type { WallFinish } from './elevation';

/**
 * Strict 6-digit hex colour utilities and 24-swatch Indian architectural facade
 * material palette.
 * Hex values are validated and normalized purely as strings — never converted
 * through RGB/HSL/colour-space round trips.
 */

export const DEFAULT_WALL_COLOR = '#F3EDE0';
export const DEFAULT_ELEMENT_COLOR = '#F3EDE0';

export type MaterialSwatchId =
  | 'white-emulsion'
  | 'cream'
  | 'beige'
  | 'terracotta'
  | 'brick-red'
  | 'exposed-brick'
  | 'stone-cladding-grey'
  | 'stone-cladding-beige'
  | 'travertine'
  | 'marble-white'
  | 'granite-black'
  | 'wood-teak'
  | 'wood-walnut'
  | 'hpl-wood'
  | 'charcoal'
  | 'graphite'
  | 'slate-grey'
  | 'sage-green'
  | 'sky-blue'
  | 'sandstone'
  | 'kota-stone'
  | 'cement-grey'
  | 'glass-teal'
  | 'glass-blue';

export interface MaterialSwatch {
  id: MaterialSwatchId;
  name: string;
  hex: string;
  finish: WallFinish;
  category: 'Paint' | 'Brick' | 'Stone' | 'Wood' | 'Modern' | 'Glass';
}

export interface PresetColor {
  name: string;
  hex: string;
}

/**
 * 24 named Indian facade material swatches with unique hex colours and
 * corresponding architectural surface textures.
 */
export const MATERIAL_SWATCHES: readonly MaterialSwatch[] = [
  {
    id: 'white-emulsion',
    name: 'White Emulsion',
    hex: '#F7F2E7',
    finish: 'smooth',
    category: 'Paint',
  },
  {
    id: 'cream',
    name: 'Cream',
    hex: '#F4EFE4',
    finish: 'smooth',
    category: 'Paint',
  },
  {
    id: 'beige',
    name: 'Beige',
    hex: '#DCCEB8',
    finish: 'textured-paint',
    category: 'Paint',
  },
  {
    id: 'terracotta',
    name: 'Terracotta',
    hex: '#B55D45',
    finish: 'textured-paint',
    category: 'Paint',
  },
  {
    id: 'brick-red',
    name: 'Brick Red',
    hex: '#9E3B33',
    finish: 'brick',
    category: 'Brick',
  },
  {
    id: 'exposed-brick',
    name: 'Exposed Brick',
    hex: '#A8543C',
    finish: 'exposed-brick',
    category: 'Brick',
  },
  {
    id: 'stone-cladding-grey',
    name: 'Stone Cladding Grey',
    hex: '#8F8B84',
    finish: 'stone',
    category: 'Stone',
  },
  {
    id: 'stone-cladding-beige',
    name: 'Stone Cladding Beige',
    hex: '#CBBFA9',
    finish: 'stone',
    category: 'Stone',
  },
  {
    id: 'travertine',
    name: 'Travertine',
    hex: '#DDD1BC',
    finish: 'travertine',
    category: 'Stone',
  },
  {
    id: 'marble-white',
    name: 'Marble White',
    hex: '#F3F5F7',
    finish: 'marble',
    category: 'Stone',
  },
  {
    id: 'granite-black',
    name: 'Granite Black',
    hex: '#262A30',
    finish: 'granite',
    category: 'Stone',
  },
  {
    id: 'wood-teak',
    name: 'Wood Teak',
    hex: '#9C6639',
    finish: 'wooden-look',
    category: 'Wood',
  },
  {
    id: 'wood-walnut',
    name: 'Wood Walnut',
    hex: '#5E3E29',
    finish: 'wooden-look',
    category: 'Wood',
  },
  {
    id: 'hpl-wood',
    name: 'HPL Wood',
    hex: '#875432',
    finish: 'hpl-wood',
    category: 'Wood',
  },
  {
    id: 'charcoal',
    name: 'Charcoal',
    hex: '#3B3F44',
    finish: 'textured-paint',
    category: 'Modern',
  },
  {
    id: 'graphite',
    name: 'Graphite',
    hex: '#4C5054',
    finish: 'fluted',
    category: 'Modern',
  },
  {
    id: 'slate-grey',
    name: 'Slate Grey',
    hex: '#6B6F72',
    finish: 'slate',
    category: 'Stone',
  },
  {
    id: 'sage-green',
    name: 'Sage Green',
    hex: '#8FA18C',
    finish: 'smooth',
    category: 'Paint',
  },
  {
    id: 'sky-blue',
    name: 'Sky Blue',
    hex: '#A8B0B2',
    finish: 'smooth',
    category: 'Paint',
  },
  {
    id: 'sandstone',
    name: 'Sandstone',
    hex: '#C9A479',
    finish: 'sandstone',
    category: 'Stone',
  },
  {
    id: 'kota-stone',
    name: 'Kota Stone',
    hex: '#7A8B7E',
    finish: 'kota-stone',
    category: 'Stone',
  },
  {
    id: 'cement-grey',
    name: 'Cement Grey',
    hex: '#A79C8C',
    finish: 'cement',
    category: 'Modern',
  },
  {
    id: 'glass-teal',
    name: 'Glass Teal',
    hex: '#5F686D',
    finish: 'glass',
    category: 'Glass',
  },
  {
    id: 'glass-blue',
    name: 'Glass Blue',
    hex: '#767F85',
    finish: 'glass',
    category: 'Glass',
  },
] as const;

export const PRESET_COLORS: readonly PresetColor[] = MATERIAL_SWATCHES.map(
  (swatch) => ({
    name: swatch.name,
    hex: swatch.hex,
  })
);

export function isValidMaterialSwatchId(
  value: unknown
): value is MaterialSwatchId {
  return (
    typeof value === 'string' &&
    MATERIAL_SWATCHES.some((swatch) => swatch.id === value)
  );
}

export function getMaterialSwatchById(
  id?: MaterialSwatchId
): MaterialSwatch | null {
  if (!id) return null;
  return MATERIAL_SWATCHES.find((swatch) => swatch.id === id) ?? null;
}

export function findMaterialSwatchByHex(hex: string): MaterialSwatch | null {
  const normalized = parseStrictHex6(hex);
  if (!normalized) return null;
  return (
    MATERIAL_SWATCHES.find((swatch) => swatch.hex.toUpperCase() === normalized) ??
    null
  );
}

/**
 * Strictly parses a 6-digit hex colour code (with or without leading '#')
 * without any numeric or colour-space round-trip.
 * Returns canonical uppercase `#RRGGBB` or `null` if not an exact 6-digit hex value.
 */
export function parseStrictHex6(raw: string): string | null {
  const trimmed = raw.trim();
  const digits = trimmed.startsWith('#') ? trimmed.slice(1) : trimmed;
  if (!/^[0-9a-fA-F]{6}$/.test(digits)) {
    return null;
  }
  return `#${digits.toUpperCase()}`;
}

/**
 * Read-only luminance check used solely for choosing contrasting text/CAD detail
 * strokes on top of a filled surface. Never mutates or round-trips the hex value.
 */
export function isDarkHex(hex: string): boolean {
  const valid = parseStrictHex6(hex);
  if (!valid) return false;
  const r = Number.parseInt(valid.slice(1, 3), 16);
  const g = Number.parseInt(valid.slice(3, 5), 16);
  const b = Number.parseInt(valid.slice(5, 7), 16);
  const luma = (0.299 * r + 0.587 * g + 0.114 * b) / 255;
  return luma < 0.48;
}
