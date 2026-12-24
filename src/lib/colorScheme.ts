import {
  MATERIAL_SWATCHES,
  findMaterialSwatchByHex,
  isDarkHex,
  parseStrictHex6,
} from './colors';

/**
 * Colour Scheme Generator — 3-colour rule (base + shade + accent).
 *
 * Pure hex-string math only: each channel is read as two hex digits,
 * scaled by an integer factor and written back as two hex digits.
 * No HSL/HSV or other colour-space round trips (see lib/colors.ts).
 */

export interface SchemeSwatch {
  name: string;
  hex: string;
  role: 'Base' | 'Shade' | 'Accent';
}

export interface ColourScheme {
  base: SchemeSwatch;
  shade: SchemeSwatch;
  accent: SchemeSwatch;
}

function hexToChannels(hex: string): [number, number, number] | null {
  const valid = parseStrictHex6(hex);
  if (!valid) return null;
  return [
    Number.parseInt(valid.slice(1, 3), 16),
    Number.parseInt(valid.slice(3, 5), 16),
    Number.parseInt(valid.slice(5, 7), 16),
  ];
}

function channelsToHex(ch: [number, number, number]): string {
  const pad = (n: number) =>
    Math.max(0, Math.min(255, Math.round(n)))
      .toString(16)
      .toUpperCase()
      .padStart(2, '0');
  return `#${pad(ch[0])}${pad(ch[1])}${pad(ch[2])}`;
}

/** Scale every channel toward black by `amount` (0..1). */
export function darkenHex(hex: string, amount: number): string {
  const ch = hexToChannels(hex);
  if (!ch) return '#FFFFFF';
  const f = 1 - Math.max(0, Math.min(1, amount));
  return channelsToHex([ch[0] * f, ch[1] * f, ch[2] * f]);
}

/** Move every channel toward white by `amount` (0..1). */
export function lightenHex(hex: string, amount: number): string {
  const ch = hexToChannels(hex);
  if (!ch) return '#FFFFFF';
  const f = Math.max(0, Math.min(1, amount));
  return channelsToHex([
    ch[0] + (255 - ch[0]) * f,
    ch[1] + (255 - ch[1]) * f,
    ch[2] + (255 - ch[2]) * f,
  ]);
}

const ACCENT_FAMILY: readonly { name: string; hex: string }[] = [
  { name: 'Terracotta', hex: '#B55D45' },
  { name: 'Wood Teak', hex: '#9C6639' },
  { name: 'Sandstone', hex: '#C9A479' },
  { name: 'Stone Cladding Beige', hex: '#CBBFA9' },
];

/**
 * Pick a stone/wood/terracotta accent that sits with the base:
 * warm bases get terracotta, cool/grey bases get teak, very light bases
 * get sandstone so the accent still reads against white walls.
 */
function pickAccent(baseHex: string): { name: string; hex: string } {
  const ch = hexToChannels(baseHex);
  const baseUpper = parseStrictHex6(baseHex) ?? '';
  // Never return the base colour itself as the accent — the scheme must
  // read as three distinct colours. Order the family by fit, then take the
  // first entry that differs from the base.
  const ordered: { name: string; hex: string }[] = [];
  if (!ch) return ACCENT_FAMILY[1];
  const [r, g, b] = ch;
  const isWarm = r >= g && r >= b;
  const isLight = r + g + b > 600;
  if (isWarm && !isLight) ordered.push(ACCENT_FAMILY[0]);
  if (isLight) ordered.push(ACCENT_FAMILY[2]);
  if (r < 90 && g < 90 && b < 90) ordered.push(ACCENT_FAMILY[1]);
  ordered.push(
    ...(isWarm ? [ACCENT_FAMILY[0]] : [ACCENT_FAMILY[1]]),
    ACCENT_FAMILY[2],
    ACCENT_FAMILY[3],
    ACCENT_FAMILY[1],
    ACCENT_FAMILY[0]
  );
  for (const candidate of ordered) {
    if (candidate.hex.toUpperCase() !== baseUpper) return candidate;
  }
  return ACCENT_FAMILY[3];
}

export function generateColourScheme(baseHexRaw: string): ColourScheme {
  const baseHex = parseStrictHex6(baseHexRaw) ?? '#FFFFFF';
  const swatch = findMaterialSwatchByHex(baseHex);
  const baseName = swatch ? swatch.name : 'Base colour';
  // Dark base: shade goes lighter so it stays usable as a trim;
  // light base: shade goes darker.
  const shadeHex = isDarkHex(baseHex)
    ? lightenHex(baseHex, 0.35)
    : darkenHex(baseHex, 0.28);
  const shadeName = isDarkHex(baseHex) ? 'Light shade' : 'Deep shade';
  const accent = pickAccent(baseHex);
  const accentSwatch =
    MATERIAL_SWATCHES.find((s) => s.hex.toUpperCase() === accent.hex) ?? null;
  return {
    base: { name: baseName, hex: baseHex, role: 'Base' },
    shade: { name: shadeName, hex: shadeHex, role: 'Shade' },
    accent: {
      name: accentSwatch ? accentSwatch.name : accent.name,
      hex: accent.hex,
      role: 'Accent',
    },
  };
}
