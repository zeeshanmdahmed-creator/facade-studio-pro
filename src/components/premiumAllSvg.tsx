/**
 * Premium for every element — SIGNATURE layer (2D).
 *
 * Zeeshan: "Premium On doesn't look premium." The old overlay was a thin
 * stroke architrave, invisible at hero distance. This rebuild is a bold,
 * subtype-aware Signature layer in boss grammar (Hyderabad premium):
 * broad FILLED stone portal bands OUTSIDE the element bbox, a dark
 * shadow-gap reveal, a bronze inlay line, a stepped cornice head with a
 * warm LED cove glow under it, a projecting stone sill with bronze drip
 * and corbel brackets, pilaster grooves on tall legs, richer glass sheen
 * with interior top shadow, chunky handrail caps with newel caps and a
 * slab fascia with LED under it, segmented coping, wider gate piers with
 * lantern glow, light halos with beam cones (X-washer beams), planter
 * stone lips with uplight, column capital/base bands with fluting edge
 * highlights, foreground bronze nosing with step-light dots, and sign
 * backplate shadow with underglow.
 *
 * Hard rules kept from the original engine:
 *  - Edge/band geometry only. Holes stay genuinely see-through: no
 *    translucent rect ever sits over a jaali / railing / gate / louver
 *    interior. Glass sheen is drawn ONLY on glazed kinds.
 *  - Premium Off renders none of this (the caller gates on the switch;
 *    export + props signature are unchanged).
 *  - Depth Off = the same language compressed/flat: bands shrink, cast
 *    shadow disappears, glow/sheen fade — material + hardware still read.
 *  - Colours come from the element: body tints the stone, secondary is
 *    the reveal/glass, accent is warmed toward bronze for the inlay.
 *  - Band width is capped by element size so neighbours are not
 *    swallowed, and scaled in inches-ish terms (pxPerInch) with an
 *    element-relative floor so thumbnails and hero both read.
 *  - Arched / round openings get true arch / round ring paths, never a
 *    rectangular frame. Silhouettes get contact shadow / rim only.
 *    Frameless / wire / bamboo / chain-link railings get no cap rail.
 *    Swing gates get no track. No sill ever crosses a door/gate
 *    threshold. Detailed fixtures (X-beam / sconce / up-down) are never
 *    covered — halo, beams and a mounting bead only.
 *
 * Subtype detection is a local regex mirror of engine3d/designPremium.ts
 * premiumSubtypeOf — deliberately NOT imported, that module pulls
 * three.js into the 2D bundle. A few 2D-only guards are added where the
 * 3D order would misread a kind in elevation (balcony/planter-railing
 * categories win over the planter regex, architrave-band is a band not
 * an arch, a sconce panel is a panel not a light).
 */
import type { ReactNode } from 'react';
import { ELEMENT_CATEGORY_BY_KIND, type FacadeElement } from '../lib/elements';
import { premiumClassOf, type PremiumClass } from '../lib/premiumLook';
import { elementDepthOn, readStoredDepth2D } from '../lib/depth2d';

export type { PremiumClass };
export function premiumClass(kind: string): PremiumClass {
  return premiumClassOf(kind, ELEMENT_CATEGORY_BY_KIND[kind as keyof typeof ELEMENT_CATEGORY_BY_KIND]);
}

type PremiumSubtype =
  | 'arched-opening' | 'round-opening' | 'opening' | 'door' | 'gate'
  | 'balcony' | 'railing' | 'openwork-panel' | 'panel' | 'roof'
  | 'column' | 'structural' | 'light' | 'planter' | 'plant'
  | 'foreground' | 'sign' | 'silhouette' | 'compound' | 'object';

/** Local subtype mirror of designPremium.premiumSubtypeOf (see header). */
function premiumSubtypeOf(kind: string, category: string): PremiumSubtype {
  const k = kind.toLowerCase();
  if (/car-silhouette|scooter-silhouette|scale-figure|neighbour|dappled|sheet-frame/.test(k)) return 'silhouette';
  if (/signboard|nameplate|house-number|letter-box/.test(k)) return 'sign';
  if (/compound-wall|gate-transom|vertical-bar-compound/.test(k)) return 'compound';
  if (/stone-gate-pillar|gate-pillar/.test(k)) return 'column';
  // 2D guards: a planter balcony / planter railing is still a balcony /
  // railing in elevation — handrail + slab must win over the planter lip.
  if (category === 'balconies' || category === 'balcony-templates') return 'balcony';
  if (category === 'railings-parapet') return 'railing';
  if (/sconce.*panel|panel.*sconce/.test(k)) return 'panel';
  if (category !== 'gates-compound' && /planter|garden-bed|tulsi|pooja/.test(k)) return 'planter';
  if (/tree|shrub|bougainvillea|lawn|branch|plant(?!er)/.test(k)) return 'plant';
  if (/light|lamp|sconce|washer|lantern|led/.test(k) && !/slab-leds|pillar-led/.test(k)) return 'light';
  if (/arch|jharokha|torana|portal/.test(k) && !/architrave|fascia/.test(k)) return 'arched-opening';
  if (/round-window|oculus|circular/.test(k)) return 'round-opening';
  if (category === 'windows') return 'opening';
  if (category === 'doors') return /garage|shutter/.test(k) ? 'structural' : 'door';
  if (category === 'gates-compound') {
    if (/steps|ramp|driveway|apron|paving|curb|kerb|bench|bicycle|dustbin/.test(k)) return 'foreground';
    if (/pillar|column/.test(k)) return 'column';
    return 'gate';
  }
  if (/jaali|jali|voronoi|mesh|perforated|screen|louver|slat|fins|fin-array|eggcrate|brise|mashrabiya|grille|grill|shutter/.test(k)) return 'openwork-panel';
  if (category === 'cladding-panels') return 'panel';
  if (category === 'roof-terrace' || /roof|pergola|canopy|chhatri|vault|dormer|turret|penthouse|shade-sail/.test(k)) return 'roof';
  if (/column|pilaster|pier|pillar|quoin/.test(k)) return 'column';
  if (/steps|ramp|driveway|apron|paving|plinth|otta|threshold|rangoli|bench|external-staircase|kerb|curb/.test(k)) return 'foreground';
  if (category === 'structural-projections' || category === 'depth-3d-look') return 'structural';
  return 'object';
}

function shade(hex: string, f: number): string {
  const n = parseInt((hex || '').replace('#', ''), 16);
  if (Number.isNaN(n) || (hex || '').replace('#', '').length !== 6) return hex || '#8A7A68';
  const c = (v: number) => Math.max(0, Math.min(255, Math.round(v * f)));
  return '#' + [c(n >> 16), c((n >> 8) & 255), c(n & 255)].map((v) => v.toString(16).padStart(2, '0')).join('');
}
const mix = (a: string, b: string, t: number) => {
  const pa = parseInt((a || '').replace('#', ''), 16), pb = parseInt((b || '').replace('#', ''), 16);
  if (Number.isNaN(pa) || Number.isNaN(pb)) return b;
  const c = (s: number) => Math.round(((pa >> s) & 255) * (1 - t) + ((pb >> s) & 255) * t);
  return '#' + [c(16), c(8), c(0)].map((v) => v.toString(16).padStart(2, '0')).join('');
};
const clamp = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, v));
const f = (n: number) => Math.round(n * 100) / 100;
/** One rect as a path subpath, so multi-part bands stay a single node. */
const rp = (x: number, y: number, w: number, h: number) =>
  `M ${f(x)} ${f(y)} h ${f(w)} v ${f(h)} h ${f(-w)} Z`;

export interface PremiumOverlayProps {
  el: Pick<FacadeElement, 'kind' | 'color' | 'secondaryColor' | 'accentColor' | 'depthOverride'>;
  x: number; y: number; width: number; height: number; pxPerInch: number;
  color?: string;
}

/** Premium Signature layer for one element. Edge/band geometry only. */
export function PremiumElementOverlay({ el, x, y, width: w, height: h, pxPerInch, color }: PremiumOverlayProps) {
  if (w < 4 || h < 2.5) return null;
  const kind = el.kind;
  const k = kind.toLowerCase();
  const category = ELEMENT_CATEGORY_BY_KIND[kind as keyof typeof ELEMENT_CATEGORY_BY_KIND] ?? '';
  const cls = premiumClass(kind);
  const sub = premiumSubtypeOf(kind, category);
  const depthOn = elementDepthOn(readStoredDepth2D(), el.depthOverride);

  // ---- palette: element colours, warmed into the Signature language ----
  const bodyCol = color || el.color || '#E8DFCE';
  const reveal = el.secondaryColor || '#2A3440';
  const trim = el.accentColor || '#B5895E';
  // Neutral architectural stone: body only tints it, so a navy/terracotta
  // element never gets a saturated stone portal (same rule as 3D).
  const stone = mix(bodyCol, '#F3EAD8', 0.63);
  const stoneLight = mix(stone, '#FFFFFF', 0.38);
  const stoneShade = shade(stone, 0.8);
  const stoneDeep = shade(stone, 0.64);
  const gap = mix(reveal, '#17120E', 0.42); // dark shadow-gap reveal
  const bronze = mix(trim, '#C08A45', 0.5); // accent warmed to bronze
  const bronzeLight = mix(bronze, '#FFE9C4', 0.42);
  const darkMetal = mix(trim, '#22252B', 0.58);
  const LED = '#FFC978';
  const LED_CORE = '#FFF1CF';
  const glowOp = depthOn ? 0.62 : 0.24;
  const sheenOp = depthOn ? 1 : 0.45;
  const outline = Math.max(0.7, Math.min(1.6, pxPerInch * 0.55));

  // ---- band width: inches-ish, element-capped, thumbnail-floored ----
  const minDim = Math.min(w, h);
  const ppi = Number.isFinite(pxPerInch) && pxPerInch > 0 ? pxPerInch : minDim / 48;
  const bandRaw = clamp(Math.max(5.5 * ppi, minDim * 0.105), 1.5, Math.max(13, minDim * 0.18));
  // Cap by element size so a portal never swallows its neighbours;
  // Depth Off compresses the same language to a shallow relief.
  const B = Math.max(1.15, Math.min(bandRaw, w * 0.19, h * 0.19) * (depthOn ? 1 : 0.68));
  const cx = x + w / 2;

  const openworkInterior =
    /jaali|jali|louver|grille|grill|mesh|perforated|screen|slat|fins|ventilator|toilet-vent|eggcrate|mashrabiya|brise|voronoi|picket|chain-link|wire|bars/.test(k);
  const glazed =
    !openworkInterior &&
    (category === 'windows' || /glass|glazing|slider|skylight|solar-panel|french-door|sidelight/.test(k));

  // ================= shared Signature parts =================
  /** L-shaped cast shadow outside the framed bounds. Depth On only. */
  const castShadow = (bx: number, by: number, bw: number, bh: number) => {
    if (!depthOn) return null;
    const dx = B * 0.6, dy = B * 0.6;
    return (
      <path d={`${rp(bx + bw, by + dy, dx, bh - dy)} ${rp(bx + dx, by + bh, bw - dx, dy)}`}
        fill="#1A140E" opacity={0.2} />
    );
  };
  /** Inverted-U filled stone portal: two legs + head, OUTSIDE the bbox. */
  const portalU = (band = B, legBottom = y + h, fill = stone) => (
    <path
      d={`M ${f(x - band)} ${f(legBottom)} L ${f(x - band)} ${f(y - band)} L ${f(x + w + band)} ${f(y - band)} L ${f(x + w + band)} ${f(legBottom)} L ${f(x + w)} ${f(legBottom)} L ${f(x + w)} ${f(y)} L ${f(x)} ${f(y)} L ${f(x)} ${f(legBottom)} Z`}
      fill={fill} stroke={gap} strokeWidth={outline} strokeOpacity={0.55} strokeLinejoin="round" />
  );
  /** Full filled stone frame band outside the bbox (panels, skylights). */
  const frameBand = (band = B, fill = stone) => (
    <path fillRule="evenodd"
      d={`${rp(x - band, y - band, w + band * 2, h + band * 2)} ${rp(x, y, w, h)}`}
      fill={fill} stroke={gap} strokeWidth={outline} strokeOpacity={0.55} strokeLinejoin="round" />
  );
  /** Sun/shade on the portal legs: lit left edge, shaded right leg. */
  const legShade = (band = B, legBottom = y + h) => (
    <>
      <rect x={x + w} y={y - band} width={band} height={legBottom - y + band} fill={stoneShade} opacity={0.85} />
      <rect x={x - band} y={y - band} width={Math.max(0.8, band * 0.22)} height={legBottom - y + band} fill="#FFFFFF" opacity={0.5} />
    </>
  );
  /** Pilaster groove strips down each portal leg (double on tall legs). */
  const legGrooves = (band = B, legBottom = y + h) => {
    const tall = h > w * 1.5 && band > 2.2;
    const gw = Math.max(0.7, band * 0.13);
    const top = y + band * 0.35, bot = legBottom - band * 0.35;
    const lines = tall ? [0.3, 0.62] : [0.45];
    const d = lines.map((t) =>
      `${rp(x - band + band * t, top, gw, bot - top)} ${rp(x + w + band - band * t - gw, top, gw, bot - top)}`).join(' ');
    return <path d={d} fill={gap} opacity={0.38} />;
  };
  /** Dark shadow-gap reveal hugging the opening edge (U, open at base). */
  const gapU = (band = B) => (
    <path d={`M ${f(x)} ${f(y + h)} L ${f(x)} ${f(y)} L ${f(x + w)} ${f(y)} L ${f(x + w)} ${f(y + h)}`}
      fill="none" stroke={gap} strokeWidth={Math.max(1.1, band * 0.34)} strokeOpacity={0.92} />
  );
  const gapFrame = (band = B) => (
    <rect x={x} y={y} width={w} height={h} fill="none" stroke={gap}
      strokeWidth={Math.max(1.1, band * 0.34)} strokeOpacity={0.92} />
  );
  /** Bronze inlay line centred on the portal band (U, open at base). */
  const bronzeU = (band = B, legBottom = y + h) => (
    <path d={`M ${f(x - band * 0.52)} ${f(legBottom)} L ${f(x - band * 0.52)} ${f(y - band * 0.52)} L ${f(x + w + band * 0.52)} ${f(y - band * 0.52)} L ${f(x + w + band * 0.52)} ${f(legBottom)}`}
      fill="none" stroke={bronze} strokeWidth={Math.max(0.9, band * 0.2)} strokeOpacity={0.95} />
  );
  const bronzeFrame = (band = B) => (
    <rect x={x - band * 0.52} y={y - band * 0.52} width={w + band * 1.04} height={h + band * 1.04}
      fill="none" stroke={bronze} strokeWidth={Math.max(0.9, band * 0.2)} strokeOpacity={0.95} />
  );
  /** Stepped cornice head above the portal + warm LED cove under it. */
  const corniceHead = (band = B, led = true) => {
    const ext = band * 1.4;
    return (
      <>
        <rect x={x - ext * 0.84} y={y - band * 2.32} width={w + ext * 1.68} height={band * 0.5}
          fill={stone} stroke={gap} strokeWidth={outline} strokeOpacity={0.5} />
        <rect x={x - ext} y={y - band * 1.86} width={w + ext * 2} height={band * 0.88}
          fill={stoneLight} stroke={gap} strokeWidth={outline} strokeOpacity={0.55} />
        <rect x={x - ext} y={y - band * 1.86} width={w + ext * 2} height={Math.max(0.7, band * 0.16)}
          fill="#FFFFFF" opacity={0.65} />
        {led && (
          <>
            <rect x={x + band * 0.25} y={y + band * 0.08} width={Math.max(1, w - band * 0.5)} height={band * 0.62}
              fill={LED} opacity={glowOp * 0.75} />
            <rect x={x + band * 0.25} y={y + band * 0.16} width={Math.max(1, w - band * 0.5)} height={Math.max(0.9, band * 0.18)}
              fill={LED_CORE} opacity={depthOn ? 0.95 : 0.75} />
          </>
        )}
      </>
    );
  };
  /** Projecting stone sill + bronze drip + corbel brackets under ends. */
  const sillBand = (band = B, corbels = true) => {
    const ext = band * 1.32;
    const sy = y + h - band * 0.12;
    const cw = band * 0.85, chh = band * 0.95;
    const corbel = (bx: number) =>
      `M ${f(bx)} ${f(sy + band * 0.78)} h ${f(cw)} l ${f(-cw * 0.28)} ${f(chh)} h ${f(-cw * 0.44)} Z`;
    return (
      <>
        {depthOn && <rect x={x - ext + band * 0.4} y={sy + band * 0.82} width={w + ext * 2 - band * 0.4} height={band * 0.5} fill="#1A140E" opacity={0.18} />}
        <rect x={x - ext} y={sy} width={w + ext * 2} height={band * 0.82}
          fill={stoneLight} stroke={gap} strokeWidth={outline} strokeOpacity={0.55} />
        <rect x={x - ext} y={sy} width={w + ext * 2} height={Math.max(0.7, band * 0.18)} fill="#FFFFFF" opacity={0.6} />
        <rect x={x - ext} y={sy + band * 0.62} width={w + ext * 2} height={Math.max(0.9, band * 0.2)} fill={bronze} opacity={0.95} />
        {corbels && w > band * 4 && (
          <path d={`${corbel(x - ext + band * 0.55)} ${corbel(x + w + ext - band * 0.55 - cw)}`}
            fill={stoneShade} stroke={gap} strokeWidth={outline} strokeOpacity={0.45} />
        )}
      </>
    );
  };
  /** Slim plinth band at the base (panels, columns, objects). */
  const plinthBand = (band = B) => (
    <>
      <rect x={x - band * 1.15} y={y + h - band * 0.1} width={w + band * 2.3} height={band * 0.62}
        fill={stoneShade} stroke={gap} strokeWidth={outline} strokeOpacity={0.5} />
      <rect x={x - band * 1.15} y={y + h + band * 0.34} width={w + band * 2.3} height={Math.max(0.8, band * 0.17)} fill={bronze} opacity={0.9} />
    </>
  );
  /** Bronze fixing discs at the corners, inside the face edge. */
  const fixings = (band = B) => {
    const ix = clamp(band * 0.85, 2.5, Math.max(2.5, w * 0.14));
    const iy = clamp(band * 0.85, 2.5, Math.max(2.5, h * 0.14));
    const r = clamp(band * 0.24, 1, 3.4);
    const pts: Array<[number, number]> = w < band * 5 || h < band * 5
      ? [[x + ix, y + iy], [x + w - ix, y + h - iy]]
      : [[x + ix, y + iy], [x + w - ix, y + iy], [x + ix, y + h - iy], [x + w - ix, y + h - iy]];
    return (
      <>
        {pts.map(([px, py], i) => (
          <circle key={i} cx={px} cy={py} r={r} fill={bronze} stroke={gap} strokeWidth={0.6} strokeOpacity={0.7} />
        ))}
      </>
    );
  };
  /** Segment grooves across a coping/fascia band (~24in modules). */
  const segmentGrooves = (gx: number, gy: number, gw: number, gh: number) => {
    const n = clamp(Math.round(gw / Math.max(9, 24 * ppi)), 2, 14);
    const sw = Math.max(0.7, B * 0.1);
    let d = '';
    for (let i = 1; i < n; i++) d += `${rp(gx + (gw * i) / n - sw / 2, gy, sw, gh)} `;
    return d ? <path d={d} fill={gap} opacity={0.42} /> : null;
  };
  /** Richer glass: twin sheen blades + interior top shadow + warm bounce.
   *  Glazed kinds ONLY — never over jaali/railing/gate/louver holes. */
  const glassSheen = (gx = x, gy = y, gw = w, gh = h) => (
    <>
      <rect x={gx + B * 0.35} y={gy + B * 0.3} width={Math.max(1, gw - B * 0.7)} height={Math.max(1, gh * 0.17)}
        fill={reveal} opacity={0.2 * sheenOp + 0.05} />
      <polygon points={`${f(gx + gw * 0.08)},${f(gy + gh)} ${f(gx + gw * 0.4)},${f(gy)} ${f(gx + gw * 0.62)},${f(gy)} ${f(gx + gw * 0.3)},${f(gy + gh)}`}
        fill="#FFFFFF" opacity={0.17 * sheenOp} />
      <polygon points={`${f(gx + gw * 0.66)},${f(gy + gh)} ${f(gx + gw * 0.86)},${f(gy)} ${f(gx + gw * 0.95)},${f(gy)} ${f(gx + gw * 0.75)},${f(gy + gh)}`}
        fill="#FFFFFF" opacity={0.11 * sheenOp} />
      <rect x={gx + B * 0.35} y={gy + gh - Math.max(1, gh * 0.07)} width={Math.max(1, gw - B * 0.7)} height={Math.max(1, gh * 0.07)}
        fill={LED} opacity={0.13 * sheenOp} />
    </>
  );
  /** Chunky pull handle + hinges. Sliding/pocket/bi-fold get their own. */
  const doorHardware = () => {
    const barW = clamp(B * 0.34, 1.6, 5);
    const barH = clamp(h * 0.24, 9, Math.max(9, B * 7));
    const barY = y + h * 0.42;
    if (/sliding|slider|pocket/.test(k)) {
      return (
        <>
          <rect x={x + w * 0.05} y={y + B * 0.55} width={w * 0.9} height={Math.max(1.2, B * 0.24)} fill={darkMetal} opacity={0.9} />
          <rect x={x + w * 0.54} y={barY} width={barW} height={barH} rx={barW / 2} fill={bronze} stroke={gap} strokeWidth={0.6} strokeOpacity={0.6} />
        </>
      );
    }
    if (/double|french|foyer|bi-fold|bifold/.test(k)) {
      const off = clamp(w * 0.045, 2.5, B * 1.1);
      return (
        <>
          {/bi-fold|bifold/.test(k) && (
            <rect x={x + w * 0.05} y={y + B * 0.55} width={w * 0.9} height={Math.max(1.2, B * 0.24)} fill={darkMetal} opacity={0.9} />
          )}
          <path d={`${rp(cx - off - barW, barY, barW, barH)} ${rp(cx + off, barY, barW, barH)}`}
            fill={bronze} stroke={gap} strokeWidth={0.6} strokeOpacity={0.6} />
          <path d={`${rp(cx - off - barW, barY + barH * 0.12, barW, Math.max(1.2, B * 0.3))} ${rp(cx + off, barY + barH * 0.12, barW, Math.max(1.2, B * 0.3))} ${rp(cx - off - barW, barY + barH * 0.8, barW, Math.max(1.2, B * 0.3))} ${rp(cx + off, barY + barH * 0.8, barW, Math.max(1.2, B * 0.3))}`}
            fill={darkMetal} opacity={0.85} />
        </>
      );
    }
    const hx = x + w - clamp(w * 0.1, B * 0.9, B * 2.2);
    const hingeW = clamp(B * 0.85, 2, 9), hingeH = clamp(h * 0.06, 3, B * 1.6);
    return (
      <>
        {!/pivot/.test(k) && (
          <path d={[0.18, 0.5, 0.82].map((t) => rp(x + B * 0.3, y + h * t - hingeH / 2, hingeW, hingeH)).join(' ')}
            fill={darkMetal} stroke={bronze} strokeWidth={0.5} strokeOpacity={0.7} />
        )}
        <rect x={hx} y={barY} width={barW} height={barH} rx={barW / 2} fill={bronze} stroke={gap} strokeWidth={0.6} strokeOpacity={0.6} />
        <path d={`${rp(hx - barW * 0.7, barY + barH * 0.1, barW * 0.7, Math.max(1.2, B * 0.3))} ${rp(hx - barW * 0.7, barY + barH * 0.82, barW * 0.7, Math.max(1.2, B * 0.3))}`}
          fill={darkMetal} opacity={0.9} />
        <circle cx={hx + barW / 2} cy={barY + barH + B * 0.55} r={clamp(B * 0.26, 1.1, 3.2)} fill={bronzeLight} stroke={gap} strokeWidth={0.5} strokeOpacity={0.6} />
      </>
    );
  };
  /** Threshold stone + bronze nosing BELOW the bbox — never a sill bar
   *  across a door/gate opening. */
  const threshold = (band = B) => (
    <>
      <rect x={x - band * 1.25} y={y + h - band * 0.08} width={w + band * 2.5} height={band * 0.55}
        fill={stoneShade} stroke={gap} strokeWidth={outline} strokeOpacity={0.5} />
      <rect x={x - band * 1.25} y={y + h + band * 0.3} width={w + band * 2.5} height={Math.max(0.9, band * 0.2)} fill={bronze} opacity={0.95} />
    </>
  );
  /** Keystone wedge centred on a head / arch ring. */
  const keystone = (ky: number, band = B) => (
    <polygon
      points={`${f(cx - band * 0.64)},${f(ky)} ${f(cx + band * 0.64)},${f(ky)} ${f(cx + band * 0.44)},${f(ky + band * 1.55)} ${f(cx - band * 0.44)},${f(ky + band * 1.55)}`}
      fill={stoneLight} stroke={gap} strokeWidth={outline} strokeOpacity={0.6} strokeLinejoin="round" />
  );

  // ================= subtype bodies =================
  let body: ReactNode = null;

  switch (sub) {
    case 'arched-opening': {
      // True arch ring: outer arch minus inner arch (even-odd), so the
      // opening itself — glass, jaali or gate bars — stays untouched.
      const r = Math.min(w / 2, h * 0.45);
      const archPath = (ax: number, ay: number, aw: number, ah: number, ar: number) =>
        `M ${f(ax)} ${f(ay + ah)} L ${f(ax)} ${f(ay + ar)} A ${f(aw / 2)} ${f(ar)} 0 0 1 ${f(ax + aw)} ${f(ay + ar)} L ${f(ax + aw)} ${f(ay + ah)} Z`;
      const archLine = (pad: number) =>
        `M ${f(x - pad)} ${f(y + h)} L ${f(x - pad)} ${f(y + r)} A ${f(w / 2 + pad)} ${f(r + pad)} 0 0 1 ${f(x + w + pad)} ${f(y + r)} L ${f(x + w + pad)} ${f(y + h)}`;
      const isGate = category === 'gates-compound';
      const isDoor = category === 'doors';
      body = (
        <>
          {castShadow(x - B, y - B, w + B * 2, h + B * 1.8)}
          <path fillRule="evenodd"
            d={`${archPath(x - B, y - B, w + B * 2, h + B, r + B)} ${archPath(x, y, w, h, r)}`}
            fill={stone} stroke={gap} strokeWidth={outline} strokeOpacity={0.55} strokeLinejoin="round" />
          <path d={archLine(0)} fill="none" stroke={gap} strokeWidth={Math.max(1.1, B * 0.34)} strokeOpacity={0.92} />
          <path d={archLine(B * 0.52)} fill="none" stroke={bronze} strokeWidth={Math.max(0.9, B * 0.2)} strokeOpacity={0.95} />
          {/* LED cove following the arch, just inside the reveal */}
          <path d={archLine(-B * 0.42)} fill="none" stroke={LED} strokeWidth={Math.max(1.2, B * 0.5)} strokeOpacity={glowOp * 0.8} />
          <path d={archLine(-B * 0.42)} fill="none" stroke={LED_CORE} strokeWidth={Math.max(0.9, B * 0.17)} strokeOpacity={depthOn ? 0.95 : 0.75} />
          {keystone(y - B * 1.25)}
          {legGrooves(B)}
          {glazed && glassSheen(x + B * 0.4, y + r * 0.55, Math.max(1, w - B * 0.8), Math.max(1, h - r * 0.55))}
          {category === 'windows' && !/pill-arch/.test(k) && sillBand()}
          {/pill-arch/.test(k) && plinthBand(B * 0.8)}
          {isDoor && <>{threshold()}{doorHardware()}</>}
          {isGate && (
            <>
              {/* gate piers flanking the arch + lantern glow on the caps */}
              <path d={`${rp(x - B * 2.1, y + h * 0.34, B * 1.05, h * 0.66)} ${rp(x + w + B * 1.05, y + h * 0.34, B * 1.05, h * 0.66)}`}
                fill={stoneShade} stroke={gap} strokeWidth={outline} strokeOpacity={0.5} />
              <path d={`${rp(x - B * 2.35, y + h * 0.34 - B * 0.75, B * 1.55, B * 0.75)} ${rp(x + w + B * 0.8, y + h * 0.34 - B * 0.75, B * 1.55, B * 0.75)}`}
                fill={stoneLight} stroke={gap} strokeWidth={outline} strokeOpacity={0.55} />
              {[x - B * 1.58, x + w + B * 1.58].map((lx, i) => (
                <g key={i}>
                  <circle cx={lx} cy={y + h * 0.34 - B * 1.35} r={B * 1.25} fill={LED} opacity={glowOp * 0.65} />
                  <circle cx={lx} cy={y + h * 0.34 - B * 1.35} r={Math.max(1.4, B * 0.44)} fill={LED_CORE} stroke={bronze} strokeWidth={Math.max(0.8, B * 0.16)} />
                </g>
              ))}
              {doorHardware()}
            </>
          )}
          {/jharokha/.test(k) && (
            <>
              <rect x={x - B * 0.4} y={y + h * 0.62} width={w + B * 0.8} height={Math.max(1.4, B * 0.5)} fill={bronze} opacity={0.95} />
              {sillBand()}
            </>
          )}
          {category !== 'windows' && !isDoor && !isGate && !/jharokha/.test(k) && (
            <path d={`${rp(x - B * 1.3, y + h - B * 0.1, B * 1.7, B * 0.85)} ${rp(x + w - B * 0.4, y + h - B * 0.1, B * 1.7, B * 0.85)}`}
              fill={stoneShade} stroke={gap} strokeWidth={outline} strokeOpacity={0.5} />
          )}
        </>
      );
      break;
    }

    case 'round-opening': {
      const ellipsePath = (rx: number, ry: number) =>
        `M ${f(cx - rx)} ${f(y + h / 2)} A ${f(rx)} ${f(ry)} 0 1 0 ${f(cx + rx)} ${f(y + h / 2)} A ${f(rx)} ${f(ry)} 0 1 0 ${f(cx - rx)} ${f(y + h / 2)} Z`;
      body = (
        <>
          {castShadow(x - B, y - B, w + B * 2, h + B * 1.9)}
          <path fillRule="evenodd"
            d={`${ellipsePath(w / 2 + B, h / 2 + B)} ${ellipsePath(w / 2, h / 2)}`}
            fill={stone} stroke={gap} strokeWidth={outline} strokeOpacity={0.55} />
          <ellipse cx={cx} cy={y + h / 2} rx={w / 2} ry={h / 2} fill="none" stroke={gap}
            strokeWidth={Math.max(1.1, B * 0.34)} strokeOpacity={0.92} />
          <ellipse cx={cx} cy={y + h / 2} rx={w / 2 + B * 0.52} ry={h / 2 + B * 0.52} fill="none" stroke={bronze}
            strokeWidth={Math.max(0.9, B * 0.2)} strokeOpacity={0.95} />
          {/* LED arc inside the top of the ring + crescent glass highlight */}
          <path d={`M ${f(cx - w * 0.36)} ${f(y + h * 0.24)} A ${f(w * 0.44)} ${f(h * 0.44)} 0 0 1 ${f(cx + w * 0.36)} ${f(y + h * 0.24)}`}
            fill="none" stroke={LED} strokeWidth={Math.max(1.2, B * 0.45)} strokeOpacity={glowOp * 0.85} strokeLinecap="round" />
          <path d={`M ${f(cx - w * 0.36)} ${f(y + h * 0.24)} A ${f(w * 0.44)} ${f(h * 0.44)} 0 0 1 ${f(cx + w * 0.36)} ${f(y + h * 0.24)}`}
            fill="none" stroke={LED_CORE} strokeWidth={Math.max(0.9, B * 0.16)} strokeOpacity={depthOn ? 0.95 : 0.75} strokeLinecap="round" />
          {glazed && (
            <path d={`M ${f(cx - w * 0.3)} ${f(y + h * 0.78)} A ${f(w * 0.42)} ${f(h * 0.42)} 0 0 1 ${f(cx + w * 0.05)} ${f(y + h * 0.14)}`}
              fill="none" stroke="#FFFFFF" strokeWidth={Math.max(1.2, B * 0.55)} strokeOpacity={0.28 * sheenOp} strokeLinecap="round" />
          )}
          <circle cx={cx} cy={y - B * 0.52} r={clamp(B * 0.42, 1.6, 6)} fill={bronze} stroke={gap} strokeWidth={0.6} strokeOpacity={0.6} />
          {sillBand()}
        </>
      );
      break;
    }

    case 'opening': {
      // Projecting bays / oriels own their cheeks: head + sill only.
      const bay = /bay|oriel|projected|corner/.test(k);
      const band = /stone-frame/.test(k) ? B * 0.72 : B;
      body = (
        <>
          {castShadow(x - band * 1.4, y - band * 2.3, w + band * 2.8, h + band * 4)}
          {!bay && <>{portalU(band)}{legShade(band)}{legGrooves(band)}</>}
          {bay && (
            <path d={`${rp(x, y, Math.max(1, band * 0.55), h)} ${rp(x + w - Math.max(1, band * 0.55), y, Math.max(1, band * 0.55), h)}`}
              fill={gap} opacity={0.28} />
          )}
          {gapU(band)}
          {!bay && bronzeU(band)}
          {corniceHead(band)}
          {keystone(y - band * 1.15, band * 0.85)}
          {glazed && glassSheen()}
          {sillBand(band)}
        </>
      );
      break;
    }

    case 'door': {
      body = (
        <>
          {castShadow(x - B * 1.4, y - B * 2.3, w + B * 2.8, h + B * 3.1)}
          {portalU()}
          {legShade()}
          {legGrooves()}
          {gapU()}
          {bronzeU()}
          {corniceHead()}
          {keystone(y - B * 1.15, B * 0.85)}
          {glazed && glassSheen()}
          {/* bronze kick plate along the door foot */}
          <rect x={x + B * 0.45} y={y + h - Math.max(2, B * 0.85)} width={Math.max(1, w - B * 0.9)} height={Math.max(1.4, B * 0.55)}
            fill={bronze} opacity={0.55} />
          {threshold()}
          {doorHardware()}
        </>
      );
      break;
    }

    case 'gate': {
      const pierW = B * 1.3;
      const sliding = /sliding|telescopic|cantilever/.test(k);
      const swing = /swing|wicket|pedestrian|garden|picket/.test(k);
      body = (
        <>
          {castShadow(x - pierW - B * 0.4, y - B * 2.4, w + (pierW + B * 0.4) * 2, h + B * 2.9)}
          {/* wider stone piers outside the gate leaves */}
          <path d={`${rp(x - pierW, y - B * 0.55, pierW, h + B * 0.55)} ${rp(x + w, y - B * 0.55, pierW, h + B * 0.55)}`}
            fill={stone} stroke={gap} strokeWidth={outline} strokeOpacity={0.55} />
          <rect x={x + w} y={y - B * 0.55} width={pierW} height={h + B * 0.55} fill={stoneShade} opacity={0.8} />
          <path d={`${rp(x - pierW / 2 - Math.max(0.5, B * 0.1), y + B * 0.5, Math.max(1, B * 0.2), h - B * 1.1)} ${rp(x + w + pierW / 2 - Math.max(0.5, B * 0.1), y + B * 0.5, Math.max(1, B * 0.2), h - B * 1.1)}`}
            fill={bronze} opacity={0.9} />
          {/* stepped pier caps */}
          <path d={`${rp(x - pierW - B * 0.42, y - B * 1.5, pierW + B * 0.84, B * 0.72)} ${rp(x + w - B * 0.42, y - B * 1.5, pierW + B * 0.84, B * 0.72)}`}
            fill={stoneLight} stroke={gap} strokeWidth={outline} strokeOpacity={0.55} />
          <path d={`${rp(x - pierW - B * 0.18, y - B * 1.98, pierW + B * 0.36, B * 0.48)} ${rp(x + w - B * 0.18, y - B * 1.98, pierW + B * 0.36, B * 0.48)}`}
            fill={stone} stroke={gap} strokeWidth={outline} strokeOpacity={0.5} />
          {/* lantern glow crowning each pier */}
          {[x - pierW / 2, x + w + pierW / 2].map((lx, i) => (
            <g key={i}>
              <circle cx={lx} cy={y - B * 2.55} r={B * 1.35} fill={LED} opacity={glowOp * 0.7} />
              <circle cx={lx} cy={y - B * 2.55} r={Math.max(1.5, B * 0.46)} fill={LED_CORE} stroke={bronze} strokeWidth={Math.max(0.8, B * 0.17)} />
            </g>
          ))}
          {/* bronze top rail line + shadow gap at the leaf edges */}
          <rect x={x} y={y + B * 0.22} width={w} height={Math.max(1.2, B * 0.3)} fill={bronze} opacity={0.92} />
          <path d={`${rp(x, y, Math.max(1, B * 0.3), h)} ${rp(x + w - Math.max(1, B * 0.3), y, Math.max(1, B * 0.3), h)}`}
            fill={gap} opacity={0.55} />
          {/double|swing|bi-fold|bifold/.test(k) && (
            <rect x={cx - Math.max(0.7, B * 0.14)} y={y + B * 0.5} width={Math.max(1.4, B * 0.28)} height={h - B * 0.9} fill={bronze} opacity={0.75} />
          )}
          {/* bottom track for sliding gates only — never a swing gate */}
          {sliding && !swing ? (
            <>
              <rect x={x - pierW * 0.4} y={y + h - B * 0.42} width={w + pierW * 0.8} height={Math.max(1.6, B * 0.42)} fill={darkMetal} opacity={0.92} />
              <rect x={x - pierW * 0.4} y={y + h - B * 0.42} width={w + pierW * 0.8} height={Math.max(0.8, B * 0.16)} fill={bronzeLight} opacity={0.9} />
            </>
          ) : (
            <rect x={x - pierW * 0.4} y={y + h - Math.max(1, B * 0.22)} width={w + pierW * 0.8} height={Math.max(1, B * 0.22)} fill={gap} opacity={0.6} />
          )}
          {doorHardware()}
        </>
      );
      break;
    }

    case 'balcony': {
      const juliet = /juliet/.test(k);
      const band = juliet ? B * 0.62 : /frame-box/.test(k) ? B * 1.08 : B * 0.88;
      // Handrail sits ~40in above the slab, not at the bbox top.
      const railH = clamp(40 * ppi, h * 0.3, h * 0.52);
      const railY = y + h - railH;
      const slabY = y + h - band * 0.5;
      const curved = /curved|rounded/.test(k);
      const glassRail = /glass|tpl-balcony-glass|t-post/.test(k);
      body = (
        <>
          {castShadow(x - band * 1.4, y - band * 2.3, w + band * 2.8, h + band * 4.2)}
          {/* picture-frame cheeks + head (boss grammar) */}
          {portalU(band, slabY + band * 0.4)}
          {legShade(band, slabY + band * 0.4)}
          {legGrooves(band, slabY + band * 0.4)}
          {gapU(band)}
          {bronzeU(band, slabY + band * 0.4)}
          {corniceHead(band)}
          {/pergola/.test(k) && segmentGrooves(x - band * 1.4, y - band * 1.86, w + band * 2.8, band * 0.88)}
          {/arched-soffit|twin-arch/.test(k) && (
            <path d={`M ${f(x + band * 0.6)} ${f(y + band * 2.1)} Q ${f(cx)} ${f(y - band * 0.4)} ${f(x + w - band * 0.6)} ${f(y + band * 2.1)}`}
              fill="none" stroke={bronze} strokeWidth={Math.max(1, B * 0.24)} strokeOpacity={0.85} />
          )}
          {/swing/.test(k) && (
            <path d={`M ${f(x + band * 0.5)} ${f(y + band * 0.8)} L ${f(x + band * 1.4)} ${f(railY)} M ${f(x + w - band * 0.5)} ${f(y + band * 0.8)} L ${f(x + w - band * 1.4)} ${f(railY)}`}
              fill="none" stroke={bronze} strokeWidth={Math.max(0.8, B * 0.16)} strokeOpacity={0.8} />
          )}
          {glassRail && glassSheen(x + band * 0.4, railY + B * 0.4, Math.max(1, w - band * 0.8), Math.max(1, slabY - railY - B * 0.6))}
          {/* chunky handrail cap + newel caps with finials */}
          {curved ? (
            <path d={`M ${f(x - band * 0.3)} ${f(railY)} Q ${f(cx)} ${f(railY + B * 1.5)} ${f(x + w + band * 0.3)} ${f(railY)}`}
              fill="none" stroke={darkMetal} strokeWidth={Math.max(2, B * 0.62)} strokeLinecap="round" />
          ) : (
            <>
              <rect x={x - band * 0.35} y={railY - B * 0.34} width={w + band * 0.7} height={Math.max(2, B * 0.66)}
                fill={darkMetal} stroke={gap} strokeWidth={outline} strokeOpacity={0.5} />
              <rect x={x - band * 0.35} y={railY - B * 0.34} width={w + band * 0.7} height={Math.max(0.8, B * 0.2)} fill={bronzeLight} opacity={0.95} />
            </>
          )}
          <path d={`${rp(x - band * 0.42, railY - B * 0.95, band * 0.85, B * 0.7)} ${rp(x + w - band * 0.43, railY - B * 0.95, band * 0.85, B * 0.7)}`}
            fill={stoneLight} stroke={gap} strokeWidth={outline} strokeOpacity={0.55} />
          {[x, x + w].map((nx, i) => (
            <circle key={i} cx={nx} cy={railY - B * 1.22} r={clamp(B * 0.3, 1.4, 4.5)} fill={bronze} stroke={gap} strokeWidth={0.5} strokeOpacity={0.6} />
          ))}
          {/planter/.test(k) && (
            <>
              <rect x={x + band * 0.5} y={slabY - B * 1.15} width={Math.max(1, w - band)} height={Math.max(1.6, B * 0.55)}
                fill={stoneShade} stroke={gap} strokeWidth={outline} strokeOpacity={0.5} />
              <rect x={x + band * 0.5} y={slabY - B * 1.15} width={Math.max(1, w - band)} height={Math.max(0.8, B * 0.17)} fill={bronze} opacity={0.9} />
            </>
          )}
          {/* slab fascia band + bronze drip + LED under the slab + corbels */}
          <rect x={x - band * 1.35} y={slabY} width={w + band * 2.7} height={band * 0.95}
            fill={stoneLight} stroke={gap} strokeWidth={outline} strokeOpacity={0.55} />
          {segmentGrooves(x - band * 1.35, slabY, w + band * 2.7, band * 0.95)}
          <rect x={x - band * 1.35} y={slabY + band * 0.72} width={w + band * 2.7} height={Math.max(0.9, band * 0.2)} fill={bronze} opacity={0.95} />
          <rect x={x + band * 0.6} y={slabY + band * 0.98} width={Math.max(1, w - band * 1.2)} height={band * 0.55} fill={LED} opacity={glowOp * 0.8} />
          <rect x={x + band * 0.6} y={slabY + band * 1.02} width={Math.max(1, w - band * 1.2)} height={Math.max(0.9, band * 0.17)} fill={LED_CORE} opacity={depthOn ? 0.95 : 0.75} />
          {w > band * 5 && (
            <path d={`M ${f(x - band * 0.7)} ${f(slabY + band * 0.95)} h ${f(band * 0.85)} l ${f(-band * 0.24)} ${f(band * 0.9)} h ${f(-band * 0.37)} Z M ${f(x + w - band * 0.15)} ${f(slabY + band * 0.95)} h ${f(band * 0.85)} l ${f(-band * 0.24)} ${f(band * 0.9)} h ${f(-band * 0.37)} Z`}
              fill={stoneShade} stroke={gap} strokeWidth={outline} strokeOpacity={0.45} />
          )}
        </>
      );
      break;
    }

    case 'railing': {
      // Frameless / wire / bamboo / chain-link have NO cap rail in reality.
      const noCap = /frameless|wire|bamboo|chain-link/.test(k);
      const glassRail = /glass/.test(k);
      const capFill = /stone-baluster/.test(k) ? stoneLight : darkMetal;
      body = (
        <>
          {castShadow(x - B * 0.7, y - B * 0.6, w + B * 1.4, h + B * 1.7)}
          {glassRail && glassSheen(x + B * 0.3, y + B * 0.5, Math.max(1, w - B * 0.6), Math.max(1, h - B * 1.4))}
          {!noCap && (
            <>
              <rect x={x - B * 0.45} y={y - B * 0.42} width={w + B * 0.9} height={Math.max(2.2, B * 0.72)}
                fill={capFill} stroke={gap} strokeWidth={outline} strokeOpacity={0.55} />
              <rect x={x - B * 0.45} y={y - B * 0.42} width={w + B * 0.9} height={Math.max(0.8, B * 0.22)} fill={bronzeLight} opacity={0.95} />
              <path d={`${rp(x - B * 0.5, y - B * 1.05, B * 0.9, B * 0.68)} ${rp(x + w - B * 0.4, y - B * 1.05, B * 0.9, B * 0.68)}`}
                fill={stoneLight} stroke={gap} strokeWidth={outline} strokeOpacity={0.55} />
              {[x - B * 0.05, x + w + B * 0.05].map((nx, i) => (
                <circle key={i} cx={nx} cy={y - B * 1.32} r={clamp(B * 0.3, 1.4, 4.5)} fill={bronze} stroke={gap} strokeWidth={0.5} strokeOpacity={0.6} />
              ))}
            </>
          )}
          {!/frameless/.test(k) && (
            <path d={`${rp(x + B * 0.18, y + (noCap ? B * 0.2 : B * 0.35), Math.max(1.1, B * 0.3), h - B * 1.1)} ${rp(x + w - B * 0.48, y + (noCap ? B * 0.2 : B * 0.35), Math.max(1.1, B * 0.3), h - B * 1.1)}`}
              fill={noCap ? bronze : darkMetal} opacity={0.85} />
          )}
          {noCap && (
            <rect x={x} y={y + B * 0.15} width={w} height={Math.max(0.9, B * 0.2)} fill={bronzeLight} opacity={0.8} />
          )}
          {/* shoe shadow + slab fascia band with LED under it */}
          <rect x={x} y={y + h - B * 1.05} width={w} height={Math.max(1.2, B * 0.4)} fill={gap} opacity={0.5} />
          <rect x={x - B * 0.65} y={y + h - B * 0.55} width={w + B * 1.3} height={B * 0.8}
            fill={stoneLight} stroke={gap} strokeWidth={outline} strokeOpacity={0.55} />
          {segmentGrooves(x - B * 0.65, y + h - B * 0.55, w + B * 1.3, B * 0.8)}
          <rect x={x - B * 0.65} y={y + h + B * 0.05} width={w + B * 1.3} height={Math.max(0.9, B * 0.2)} fill={bronze} opacity={0.95} />
          <rect x={x + B * 0.5} y={y + h + B * 0.3} width={Math.max(1, w - B)} height={B * 0.5} fill={LED} opacity={glowOp * 0.75} />
          <rect x={x + B * 0.5} y={y + h + B * 0.34} width={Math.max(1, w - B)} height={Math.max(0.9, B * 0.16)} fill={LED_CORE} opacity={depthOn ? 0.95 : 0.75} />
          {/planter/.test(k) && (
            <rect x={x + B * 0.4} y={y + h - B * 1.9} width={Math.max(1, w - B * 0.8)} height={Math.max(1.6, B * 0.55)}
              fill={stoneShade} stroke={gap} strokeWidth={outline} strokeOpacity={0.5} />
          )}
        </>
      );
      break;
    }

    case 'openwork-panel':
    case 'panel': {
      const strip = /horizontal-groove|thin-lines|slim-strip|parallel-strips|slotted-accent-strip/.test(k);
      if (strip) {
        // Thin strip kinds: end caps + bronze line along the long axis —
        // a full portal would swallow the strip whole.
        const horiz = w >= h;
        body = (
          <>
            {castShadow(x - B * 0.4, y - B * 0.4, w + B * 0.8, h + B * 0.8)}
            {horiz ? (
              <>
                <rect x={x - B * 0.5} y={y - Math.max(1, h * 0.35)} width={w + B} height={h + Math.max(2, h * 0.7)}
                  fill="none" stroke={stoneShade} strokeWidth={Math.max(1.4, h * 0.32)} strokeOpacity={0.9} />
                <rect x={x - B * 0.5} y={y + h / 2 - Math.max(0.6, h * 0.13)} width={w + B} height={Math.max(1.2, h * 0.26)} fill={bronze} opacity={0.95} />
                <path d={`${rp(x - B * 0.85, y - Math.max(1.5, h * 0.55), B * 0.7, h + Math.max(3, h * 1.1))} ${rp(x + w + B * 0.15, y - Math.max(1.5, h * 0.55), B * 0.7, h + Math.max(3, h * 1.1))}`}
                  fill={stoneLight} stroke={gap} strokeWidth={outline} strokeOpacity={0.5} />
              </>
            ) : (
              <>
                <rect x={x - Math.max(1, w * 0.35)} y={y - B * 0.5} width={w + Math.max(2, w * 0.7)} height={h + B}
                  fill="none" stroke={stoneShade} strokeWidth={Math.max(1.4, w * 0.32)} strokeOpacity={0.9} />
                <rect x={x + w / 2 - Math.max(0.6, w * 0.13)} y={y - B * 0.5} width={Math.max(1.2, w * 0.26)} height={h + B} fill={bronze} opacity={0.95} />
                <path d={`${rp(x - Math.max(1.5, w * 0.55), y - B * 0.85, w + Math.max(3, w * 1.1), B * 0.7)} ${rp(x - Math.max(1.5, w * 0.55), y + h + B * 0.15, w + Math.max(3, w * 1.1), B * 0.7)}`}
                  fill={stoneLight} stroke={gap} strokeWidth={outline} strokeOpacity={0.5} />
              </>
            )}
          </>
        );
        break;
      }
      // Identity panels (own sconce/sign/frame/grooves) keep their face:
      // slimmer band, no second inner frame over them.
      const identity = /sconce|sign|frame|groove|fluted/.test(k);
      const band = identity ? B * 0.64 : B * 0.92;
      const tall = h > w * 1.4;
      const materialSheen = sub === 'panel' && /marble|granite|acp|laminate|tile|travertine|kota/.test(k);
      body = (
        <>
          {castShadow(x - band * 1.4, y - band * 2.3, w + band * 2.8, h + band * 4)}
          {frameBand(band)}
          <rect x={x + w} y={y - band} width={band} height={h + band * 2} fill={stoneShade} opacity={0.8} />
          <rect x={x - band} y={y - band} width={Math.max(0.8, band * 0.22)} height={h + band * 2} fill="#FFFFFF" opacity={0.45} />
          {gapFrame(band)}
          {bronzeFrame(band)}
          {corniceHead(band)}
          {materialSheen && glassSheen()}
          {sub === 'panel' && !materialSheen && (
            <rect x={x + band * 0.7} y={y + band * 0.85} width={Math.max(1, w - band * 1.4)} height={Math.max(0.9, band * 0.22)} fill="#FFFFFF" opacity={0.4} />
          )}
          {tall ? plinthBand(band) : sillBand(band)}
          {!/sconce/.test(k) && fixings(band)}
        </>
      );
      break;
    }

    case 'roof': {
      const room = /mumty|lift-headroom/.test(k);
      const tank = /water-tank(?!-stand)/.test(k);
      const smallCap = /chimney|roof-vent|access-hatch/.test(k);
      const sloped = /sloped|gable|hip|barrel|dormer|turret|setback|terrace-roof/.test(k);
      if (room) {
        body = (
          <>
            {castShadow(x - B * 1.4, y - B * 2.3, w + B * 2.8, h + B * 3.4)}
            {portalU(B * 0.85)}
            {legShade(B * 0.85)}
            {gapU(B * 0.85)}
            {bronzeU(B * 0.85)}
            {corniceHead(B * 0.85)}
            {plinthBand(B * 0.85)}
          </>
        );
      } else if (/shade-sail/.test(k)) {
        // Fabric sail: bronze edge line + corner fixings, no coping frame.
        body = (
          <>
            {depthOn && <ellipse cx={cx} cy={y + h + B * 0.6} rx={w * 0.52} ry={Math.max(1.4, B * 0.8)} fill="#1A140E" opacity={0.16} />}
            <path d={`M ${f(x)} ${f(y + h * 0.3)} Q ${f(cx)} ${f(y - B * 0.8)} ${f(x + w)} ${f(y + h * 0.3)}`}
              fill="none" stroke={bronze} strokeWidth={Math.max(1.4, B * 0.34)} strokeOpacity={0.95} strokeLinecap="round" />
            <path d={`M ${f(x)} ${f(y + h * 0.3)} Q ${f(cx)} ${f(y + h * 0.75)} ${f(x + w)} ${f(y + h * 0.3)}`}
              fill="none" stroke={gap} strokeWidth={Math.max(1, B * 0.24)} strokeOpacity={0.5} strokeLinecap="round" />
            {fixings(B * 0.8)}
          </>
        );
      } else if (tank || /solar-water-heater|tank-stand/.test(k)) {
        body = (
          <>
            {castShadow(x - B * 0.8, y - B * 0.8, w + B * 1.6, h + B * 1.8)}
            <rect x={x - B * 0.7} y={y - B * 0.65} width={w + B * 1.4} height={B * 0.62}
              fill={stoneLight} stroke={gap} strokeWidth={outline} strokeOpacity={0.55} />
            <path d={`${rp(x - B * 0.35, y + h * 0.3, w + B * 0.7, Math.max(1.4, B * 0.34))} ${rp(x - B * 0.35, y + h * 0.64, w + B * 0.7, Math.max(1.4, B * 0.34))}`}
              fill={bronze} opacity={0.85} />
            <rect x={x + w - Math.max(1, B * 0.55)} y={y} width={Math.max(1, B * 0.55)} height={h} fill={gap} opacity={0.22} />
            {plinthBand(B * 0.85)}
          </>
        );
      } else if (/solar-panel|skylight/.test(k)) {
        body = (
          <>
            {castShadow(x - B * 0.9, y - B * 0.9, w + B * 1.8, h + B * 2)}
            {frameBand(B * 0.72, stoneShade)}
            {gapFrame(B * 0.72)}
            {bronzeFrame(B * 0.72)}
            {glassSheen()}
            <rect x={cx - Math.max(0.7, B * 0.13)} y={y} width={Math.max(1.4, B * 0.26)} height={h} fill={bronze} opacity={0.7} />
            {fixings(B * 0.72)}
          </>
        );
      } else if (smallCap) {
        body = (
          <>
            {castShadow(x - B * 0.8, y - B * 1.2, w + B * 1.6, h + B * 1.9)}
            <rect x={x - B * 0.85} y={y - B * 1.05} width={w + B * 1.7} height={B * 0.72}
              fill={stoneLight} stroke={gap} strokeWidth={outline} strokeOpacity={0.55} />
            <rect x={x - B * 0.85} y={y - B * 0.48} width={w + B * 1.7} height={Math.max(0.9, B * 0.2)} fill={bronze} opacity={0.92} />
            <path d={`${rp(x, y, Math.max(1, B * 0.4), h)} ${rp(x + w - Math.max(1, B * 0.4), y, Math.max(1, B * 0.4), h)}`} fill={gap} opacity={0.3} />
            {plinthBand(B * 0.8)}
          </>
        );
      } else if (sloped) {
        // Set-back sloped roofs: segmented eave band at the foot + ridge
        // cap line — coping on top would float in front of the ridge.
        body = (
          <>
            {castShadow(x - B * 0.9, y - B * 0.7, w + B * 1.8, h + B * 1.9)}
            {/barrel/.test(k) ? (
              <path d={`M ${f(x - B * 0.4)} ${f(y + h * 0.42)} Q ${f(cx)} ${f(y - B * 1.1)} ${f(x + w + B * 0.4)} ${f(y + h * 0.42)}`}
                fill="none" stroke={bronze} strokeWidth={Math.max(1.6, B * 0.4)} strokeOpacity={0.92} strokeLinecap="round" />
            ) : (
              <rect x={cx - w * 0.26} y={y - B * 0.62} width={w * 0.52} height={Math.max(1.8, B * 0.52)}
                fill={stoneLight} stroke={gap} strokeWidth={outline} strokeOpacity={0.55} />
            )}
            {/turret/.test(k) && (
              <circle cx={cx} cy={y - B * 1.15} r={clamp(B * 0.36, 1.5, 5)} fill={bronze} stroke={gap} strokeWidth={0.5} strokeOpacity={0.6} />
            )}
            <path d={`${rp(x, y + h * 0.18, Math.max(1, B * 0.45), h * 0.82)} ${rp(x + w - Math.max(1, B * 0.45), y + h * 0.18, Math.max(1, B * 0.45), h * 0.82)}`}
              fill={gap} opacity={0.26} />
            <rect x={x - B * 0.95} y={y + h - B * 0.55} width={w + B * 1.9} height={B * 0.85}
              fill={stoneLight} stroke={gap} strokeWidth={outline} strokeOpacity={0.55} />
            {segmentGrooves(x - B * 0.95, y + h - B * 0.55, w + B * 1.9, B * 0.85)}
            <rect x={x - B * 0.95} y={y + h + B * 0.08} width={w + B * 1.9} height={Math.max(0.9, B * 0.2)} fill={bronze} opacity={0.95} />
            <rect x={x + B * 0.5} y={y + h + B * 0.34} width={Math.max(1, w - B)} height={B * 0.5} fill={LED} opacity={glowOp * 0.7} />
            <rect x={x + B * 0.5} y={y + h + B * 0.38} width={Math.max(1, w - B)} height={Math.max(0.9, B * 0.16)} fill={LED_CORE} opacity={depthOn ? 0.95 : 0.75} />
          </>
        );
      } else {
        // Flat / pergola / canopy / chhatri / penthouse: segmented coping
        // on top, LED cove under the eave, fascia shadow at the foot.
        body = (
          <>
            {castShadow(x - B * 1.1, y - B * 1.1, w + B * 2.2, h + B * 2.1)}
            <rect x={x - B * 1.05} y={y - B * 0.95} width={w + B * 2.1} height={B * 0.9}
              fill={stoneLight} stroke={gap} strokeWidth={outline} strokeOpacity={0.55} />
            {segmentGrooves(x - B * 1.05, y - B * 0.95, w + B * 2.1, B * 0.9)}
            <rect x={x - B * 1.05} y={y - B * 0.95} width={w + B * 2.1} height={Math.max(0.7, B * 0.18)} fill="#FFFFFF" opacity={0.6} />
            <rect x={x - B * 1.05} y={y - B * 0.28} width={w + B * 2.1} height={Math.max(0.9, B * 0.2)} fill={bronze} opacity={0.95} />
            <rect x={x + B * 0.4} y={y + B * 0.05} width={Math.max(1, w - B * 0.8)} height={B * 0.6} fill={LED} opacity={glowOp * 0.8} />
            <rect x={x + B * 0.4} y={y + B * 0.14} width={Math.max(1, w - B * 0.8)} height={Math.max(0.9, B * 0.17)} fill={LED_CORE} opacity={depthOn ? 0.95 : 0.75} />
            {/pergola|chhatri/.test(k) && (
              <path d={`${rp(x - B * 0.55, y + B * 0.7, B * 0.62, h - B * 0.9)} ${rp(x + w - B * 0.07, y + B * 0.7, B * 0.62, h - B * 0.9)}`}
                fill={stoneShade} stroke={gap} strokeWidth={outline} strokeOpacity={0.45} />
            )}
            {glazed && glassSheen(x + B * 0.4, y + B * 0.8, Math.max(1, w - B * 0.8), Math.max(1, h - B * 1.2))}
            <rect x={x} y={y + h - Math.max(1.4, B * 0.45)} width={w} height={Math.max(1.4, B * 0.45)} fill={gap} opacity={0.45} />
          </>
        );
      }
      break;
    }

    case 'column': {
      const gatePillar = /gate-pillar/.test(k);
      const capExt = B * (gatePillar ? 1.05 : 0.85);
      const shaftTop = y + B * 1.55, shaftBot = y + h - B * 1.55;
      body = (
        <>
          {depthOn && <rect x={x + w + capExt * 0.55} y={y + B * 0.4} width={B * 0.55} height={h - B * 0.4} fill="#1A140E" opacity={0.16} />}
          {/* stepped capital + bronze bead under the abacus */}
          <path d={`${rp(x - capExt, y - B * 0.55, w + capExt * 2, B * 0.68)} ${rp(x - capExt * 0.72, y + B * 0.13, w + capExt * 1.44, B * 0.58)}`}
            fill={stoneLight} stroke={gap} strokeWidth={outline} strokeOpacity={0.55} />
          <rect x={x - capExt * 0.72} y={y + B * 0.82} width={w + capExt * 1.44} height={Math.max(1, B * 0.24)} fill={bronze} opacity={0.95} />
          {/* fluting edge highlights + centre groove on wide shafts.
              Edge lines only — never across a circle cutout / slot. */}
          {/round-column/.test(k) ? (
            <path d={`M ${f(x + w * 0.2)} ${f(shaftTop)} Q ${f(x + w * 0.1)} ${f(y + h / 2)} ${f(x + w * 0.2)} ${f(shaftBot)} M ${f(x + w * 0.8)} ${f(shaftTop)} Q ${f(x + w * 0.9)} ${f(y + h / 2)} ${f(x + w * 0.8)} ${f(shaftBot)}`}
              fill="none" stroke={bronzeLight} strokeWidth={Math.max(1, B * 0.22)} strokeOpacity={0.75} />
          ) : (
            <path d={`${rp(x + w * 0.14, shaftTop, Math.max(0.9, B * 0.2), Math.max(1, shaftBot - shaftTop))} ${rp(x + w * 0.86 - Math.max(0.9, B * 0.2), shaftTop, Math.max(0.9, B * 0.2), Math.max(1, shaftBot - shaftTop))}${w > B * 3.2 && !/circle-cutout|slotted/.test(k) ? ` ${rp(cx - Math.max(0.5, B * 0.11), shaftTop, Math.max(1, B * 0.22), Math.max(1, shaftBot - shaftTop))}` : ''}`}
              fill={bronze} opacity={0.55} />
          )}
          {/quoin/.test(k) && (
            <path d={[0.24, 0.42, 0.6, 0.78].map((t) => rp(x - B * 0.3, y + h * t, w + B * 0.6, Math.max(0.9, B * 0.2))).join(' ')}
              fill={gap} opacity={0.4} />
          )}
          {/* stepped base + plinth drip */}
          <rect x={x - capExt * 0.72} y={y + h - B * 1.35} width={w + capExt * 1.44} height={Math.max(1, B * 0.24)} fill={gap} opacity={0.55} />
          <path d={`${rp(x - capExt * 0.72, y + h - B * 1.1, w + capExt * 1.44, B * 0.58)} ${rp(x - capExt, y + h - B * 0.52, w + capExt * 2, B * 0.68)}`}
            fill={stoneShade} stroke={gap} strokeWidth={outline} strokeOpacity={0.55} />
          <rect x={x - capExt} y={y + h + B * 0.02} width={w + capExt * 2} height={Math.max(0.9, B * 0.2)} fill={bronze} opacity={0.92} />
          {/led-lamp/.test(k) && (
            <>
              <circle cx={cx} cy={y - B * 1.75} r={B * 1.4} fill={LED} opacity={glowOp * 0.75} />
              <circle cx={cx} cy={y - B * 1.75} r={Math.max(1.6, B * 0.48)} fill={LED_CORE} stroke={bronze} strokeWidth={Math.max(0.8, B * 0.17)} />
            </>
          )}
          {/planter/.test(k) && (
            <>
              <rect x={x - capExt * 0.8} y={y + B * 1.15} width={w + capExt * 1.6} height={Math.max(1.6, B * 0.5)}
                fill={stoneShade} stroke={gap} strokeWidth={outline} strokeOpacity={0.5} />
              <circle cx={cx} cy={y + B * 0.55} r={B * 0.95} fill={LED} opacity={glowOp * 0.55} />
            </>
          )}
        </>
      );
      break;
    }

    case 'structural': {
      const shutter = /shutter|garage/.test(k);
      const slabKind = /chajja|slab-projection|soffit-slab|cantilever-slab/.test(k);
      const frameKind = /void-cube|offset-stacked|c-frame|l-frame|colonnade|verandah/.test(k);
      if (shutter) {
        // Roller / sectional shutter: chunky housing box + guide rails.
        body = (
          <>
            {castShadow(x - B * 0.9, y - B * 1.3, w + B * 1.8, h + B * 2.1)}
            <rect x={x - B * 0.95} y={y - B * 1.15} width={w + B * 1.9} height={B * 1.05}
              fill={stoneShade} stroke={gap} strokeWidth={outline} strokeOpacity={0.55} />
            {segmentGrooves(x - B * 0.95, y - B * 1.15, w + B * 1.9, B * 1.05)}
            <rect x={x - B * 0.95} y={y - B * 0.34} width={w + B * 1.9} height={Math.max(0.9, B * 0.2)} fill={bronze} opacity={0.92} />
            <path d={`${rp(x - B * 0.62, y, B * 0.62, h)} ${rp(x + w, y, B * 0.62, h)}`}
              fill={darkMetal} stroke={gap} strokeWidth={outline} strokeOpacity={0.5} />
            <rect x={x - B * 0.62} y={y + h - B * 0.5} width={w + B * 1.24} height={Math.max(1.8, B * 0.5)} fill={darkMetal} opacity={0.92} />
            <rect x={cx - clamp(w * 0.09, B * 0.8, B * 2.4)} y={y + h - B * 1.35} width={clamp(w * 0.18, B * 1.6, B * 4.8)} height={Math.max(1.4, B * 0.34)} rx={B * 0.17} fill={bronze} opacity={0.95} />
          </>
        );
      } else if (frameKind) {
        body = (
          <>
            {castShadow(x - B * 1.4, y - B * 2.3, w + B * 2.8, h + B * 3.6)}
            {portalU(B * 0.9)}
            {legShade(B * 0.9)}
            {legGrooves(B * 0.9)}
            {gapU(B * 0.9)}
            {bronzeU(B * 0.9)}
            {corniceHead(B * 0.9)}
            {plinthBand(B * 0.9)}
          </>
        );
      } else if (slabKind) {
        // Projecting slab / chajja: chunky front fascia + LED under it.
        body = (
          <>
            {castShadow(x - B * 0.9, y - B * 0.6, w + B * 1.8, h + B * 1.9)}
            <rect x={x - B * 0.95} y={y + h * 0.34} width={w + B * 1.9} height={Math.max(2.4, B * 0.95)}
              fill={stoneLight} stroke={gap} strokeWidth={outline} strokeOpacity={0.55} />
            {segmentGrooves(x - B * 0.95, y + h * 0.34, w + B * 1.9, Math.max(2.4, B * 0.95))}
            <rect x={x - B * 0.95} y={y + h * 0.34} width={w + B * 1.9} height={Math.max(0.7, B * 0.18)} fill="#FFFFFF" opacity={0.6} />
            <rect x={x - B * 0.95} y={y + h * 0.34 + Math.max(2.4, B * 0.95) - Math.max(0.9, B * 0.2)} width={w + B * 1.9} height={Math.max(0.9, B * 0.2)} fill={bronze} opacity={0.95} />
            <rect x={x + B * 0.5} y={y + h * 0.34 + Math.max(2.4, B * 0.95) + B * 0.08} width={Math.max(1, w - B)} height={B * 0.6} fill={LED} opacity={glowOp * 0.9} />
            <rect x={x + B * 0.5} y={y + h * 0.34 + Math.max(2.4, B * 0.95) + B * 0.14} width={Math.max(1, w - B)} height={Math.max(0.9, B * 0.17)} fill={LED_CORE} opacity={depthOn ? 0.95 : 0.75} />
          </>
        );
      } else if (h >= w * 1.4) {
        // Vertical structural (fin / drop wall edge / pillar band):
        // capital + base bands with a bronze edge line.
        body = (
          <>
            {depthOn && <rect x={x + w + B * 0.35} y={y + B * 0.4} width={B * 0.55} height={h - B * 0.4} fill="#1A140E" opacity={0.16} />}
            <path d={`${rp(x - B * 0.8, y - B * 0.6, w + B * 1.6, B * 0.72)} ${rp(x - B * 0.55, y + B * 0.12, w + B * 1.1, B * 0.5)}`}
              fill={stoneLight} stroke={gap} strokeWidth={outline} strokeOpacity={0.55} />
            <rect x={cx - Math.max(0.6, B * 0.13)} y={y + B * 1.1} width={Math.max(1.2, B * 0.26)} height={Math.max(1, h - B * 2.2)} fill={bronze} opacity={0.8} />
            <path d={`${rp(x + w * 0.12, y + B * 1.1, Math.max(0.9, B * 0.18), Math.max(1, h - B * 2.2))} ${rp(x + w * 0.88 - Math.max(0.9, B * 0.18), y + B * 1.1, Math.max(0.9, B * 0.18), Math.max(1, h - B * 2.2))}`}
              fill={bronzeLight} opacity={0.6} />
            <path d={`${rp(x - B * 0.55, y + h - B * 0.62, w + B * 1.1, B * 0.5)} ${rp(x - B * 0.8, y + h - B * 0.12, w + B * 1.6, B * 0.72)}`}
              fill={stoneShade} stroke={gap} strokeWidth={outline} strokeOpacity={0.55} />
          </>
        );
      } else {
        // Horizontal structural (band / cornice / beam / lintel / parapet):
        // wider cap band, bronze inlay, shadow gap, segmented joints.
        const ledUnder = /lintel|slab-leds|cornice/.test(k);
        body = (
          <>
            {castShadow(x - B * 0.95, y - B * 0.85, w + B * 1.9, h + B * 2)}
            <rect x={x - B * 0.95} y={y - B * 0.78} width={w + B * 1.9} height={B * 0.82}
              fill={stoneLight} stroke={gap} strokeWidth={outline} strokeOpacity={0.55} />
            {segmentGrooves(x - B * 0.95, y - B * 0.78, w + B * 1.9, B * 0.82)}
            <rect x={x - B * 0.95} y={y - B * 0.78} width={w + B * 1.9} height={Math.max(0.7, B * 0.18)} fill="#FFFFFF" opacity={0.6} />
            <rect x={x - B * 0.6} y={y + h * 0.44} width={w + B * 1.2} height={Math.max(1.2, B * 0.28)} fill={bronze} opacity={0.92} />
            <path d={`${rp(x - B * 0.95, y + B * 0.04, B * 0.62, h - B * 0.1)} ${rp(x + w + B * 0.33, y + B * 0.04, B * 0.62, h - B * 0.1)}`}
              fill={stoneShade} stroke={gap} strokeWidth={outline} strokeOpacity={0.45} />
            <rect x={x} y={y + h - Math.max(1.2, B * 0.38)} width={w} height={Math.max(1.2, B * 0.38)} fill={gap} opacity={0.5} />
            {ledUnder && (
              <>
                <rect x={x + B * 0.5} y={y + h + B * 0.1} width={Math.max(1, w - B)} height={B * 0.55} fill={LED} opacity={glowOp * 0.85} />
                <rect x={x + B * 0.5} y={y + h + B * 0.16} width={Math.max(1, w - B)} height={Math.max(0.9, B * 0.16)} fill={LED_CORE} opacity={depthOn ? 0.95 : 0.75} />
              </>
            )}
            {/corbel|dentil|rafter/.test(k) && (
              <path d={Array.from({ length: clamp(Math.round(w / Math.max(10, 18 * ppi)), 3, 12) }, (_v: unknown, i: number) => {
                const n = clamp(Math.round(w / Math.max(10, 18 * ppi)), 3, 12);
                const bx = x + (w * (i + 0.5)) / n - B * 0.32;
                return `M ${f(bx)} ${f(y + h)} h ${f(B * 0.64)} l ${f(-B * 0.18)} ${f(B * 0.8)} h ${f(-B * 0.28)} Z`;
              }).join(' ')} fill={stoneShade} stroke={gap} strokeWidth={outline} strokeOpacity={0.45} />
            )}
          </>
        );
      }
      break;
    }

    case 'light': {
      // Detailed fixtures own their identity: halo + beams + bead only,
      // never a panel or disc covering the fixture itself.
      const detailed = /x-beam|sconce|up-down|wall-light|bollard|lantern|pendant/.test(k);
      const cy = y + h / 2;
      const coneLen = clamp(Math.max(h * 0.8, 15 * ppi), 6, Math.max(8, h * 1.15)) * (depthOn ? 1 : 0.55);
      const coneHalf = clamp(w * 0.8, 4, Math.max(5, coneLen * 0.62));
      const cone = (dir: 1 | -1, scale = 1) =>
        `M ${f(cx - Math.max(1, w * 0.09))} ${f(cy)} L ${f(cx - coneHalf * scale)} ${f(cy + dir * coneLen * scale)} L ${f(cx + coneHalf * scale)} ${f(cy + dir * coneLen * scale)} L ${f(cx + Math.max(1, w * 0.09))} ${f(cy)} Z`;
      const xBeams = () => {
        // Four diagonal wedges crossing at the fixture — the X washer.
        const L = coneLen * 1.05;
        return [45, 135, 225, 315].map((deg) => {
          const a = (deg * Math.PI) / 180;
          const ex = cx + Math.cos(a) * L, ey = cy + Math.sin(a) * L;
          const px = Math.cos(a + Math.PI / 2) * coneHalf * 0.42;
          const py = Math.sin(a + Math.PI / 2) * coneHalf * 0.42;
          return `M ${f(cx)} ${f(cy)} L ${f(ex - px)} ${f(ey - py)} L ${f(ex + px)} ${f(ey + py)} Z`;
        }).join(' ');
      };
      const stripLight = /concealed|ceiling/.test(k);
      body = (
        <>
          <ellipse cx={cx} cy={cy} rx={Math.min(w * 0.95, h * 0.8)} ry={Math.min(h * 0.78, w * 1.7)} fill={mix(el.secondaryColor || LED, LED, 0.82)} opacity={depthOn ? 0.16 : 0.07} />
          <ellipse cx={cx} cy={cy} rx={Math.min(w * 0.55, h * 0.46)} ry={Math.min(h * 0.46, w * 0.95)} fill="#FFF3D6" opacity={depthOn ? 0.2 : 0.08} />
          {/x-beam/.test(k) ? (
            <>
              <path d={xBeams()} fill={LED} opacity={depthOn ? 0.16 : 0.07} />
              <path d={xBeams()} fill={LED_CORE} opacity={depthOn ? 0.12 : 0.05} transform={`translate(${f(cx * 0.45)} ${f(cy * 0.45)}) scale(0.55)`} />
            </>
          ) : /up-down|lantern/.test(k) ? (
            <>
              <path d={`${cone(-1)} ${cone(1)}`} fill={LED} opacity={depthOn ? 0.16 : 0.07} />
              <path d={`${cone(-1, 0.55)} ${cone(1, 0.55)}`} fill={LED_CORE} opacity={depthOn ? 0.24 : 0.09} />
            </>
          ) : /bollard/.test(k) ? (
            <>
              <ellipse cx={cx} cy={y + h + B * 0.45} rx={w * 1.05} ry={Math.max(1.8, B * 0.85)} fill={LED} opacity={depthOn ? 0.32 : 0.14} />
              <rect x={x - B * 0.4} y={y - B * 0.55} width={w + B * 0.8} height={Math.max(1.8, B * 0.55)}
                fill={darkMetal} stroke={bronze} strokeWidth={Math.max(0.8, B * 0.16)} />
            </>
          ) : stripLight ? (
            <>
              <rect x={x - B * 0.5} y={cy - Math.max(1.6, B * 0.55)} width={w + B} height={Math.max(3.2, B * 1.1)} fill={LED} opacity={glowOp * 0.8} />
              <rect x={x - B * 0.5} y={cy - Math.max(0.7, B * 0.2)} width={w + B} height={Math.max(1.4, B * 0.4)} fill={LED_CORE} opacity={depthOn ? 0.98 : 0.8} />
              {/ceiling/.test(k) && <path d={cone(1)} fill={LED} opacity={depthOn ? 0.24 : 0.09} />}
            </>
          ) : (
            <>
              <path d={cone(1)} fill={LED} opacity={depthOn ? 0.16 : 0.07} />
              <path d={cone(1, 0.55)} fill={LED_CORE} opacity={depthOn ? 0.24 : 0.09} />
              <path d={cone(-1, 0.62)} fill={LED} opacity={depthOn ? 0.13 : 0.06} />
            </>
          )}
          {/* mounting bead only — the fixture face stays uncovered */}
          {detailed ? (
            <rect x={cx - w * 0.24} y={y + h - Math.max(1.1, B * 0.22)} width={w * 0.48} height={Math.max(1.1, B * 0.22)} fill={bronze} opacity={0.92} />
          ) : !stripLight ? (
            <>
              <rect x={x + w * 0.1} y={y - B * 0.3} width={w * 0.8} height={Math.max(1.2, B * 0.26)} fill={bronze} opacity={0.92} />
              <rect x={x + w * 0.1} y={y + h + B * 0.05} width={w * 0.8} height={Math.max(1.2, B * 0.26)} fill={bronze} opacity={0.92} />
            </>
          ) : null}
        </>
      );
      break;
    }

    case 'planter': {
      const lipY = y + h - B * 1.85;
      body = (
        <>
          {depthOn && <ellipse cx={cx} cy={y + h + B * 0.65} rx={w * 0.54} ry={Math.max(1.4, B * 0.9)} fill="#1A140E" opacity={0.2} />}
          {/* rim light over the foliage, no frame across the planting */}
          <path d={`M ${f(x + w * 0.1)} ${f(y + h * 0.4)} Q ${f(cx)} ${f(y - h * 0.06)} ${f(x + w * 0.9)} ${f(y + h * 0.38)}`}
            fill="none" stroke="#FFF6D8" strokeWidth={Math.max(1.3, B * 0.42)} strokeOpacity={0.6} strokeLinecap="round" />
          {/* uplight cones rising from the lip ends into the foliage */}
          <path d={`M ${f(x + w * 0.14)} ${f(lipY)} L ${f(x + w * 0.02)} ${f(lipY - h * 0.42)} L ${f(x + w * 0.3)} ${f(lipY - h * 0.42)} Z M ${f(x + w * 0.86)} ${f(lipY)} L ${f(x + w * 0.7)} ${f(lipY - h * 0.42)} L ${f(x + w * 0.98)} ${f(lipY - h * 0.42)} Z`}
            fill={LED} opacity={depthOn ? 0.2 : 0.09} />
          {/* chunky stone lip + bronze line + soil shadow */}
          <rect x={x + w * 0.05} y={lipY} width={w * 0.9} height={Math.max(2.2, B * 0.78)}
            fill={stoneLight} stroke={gap} strokeWidth={outline} strokeOpacity={0.55} />
          <rect x={x + w * 0.05} y={lipY} width={w * 0.9} height={Math.max(0.8, B * 0.2)} fill="#FFFFFF" opacity={0.55} />
          <rect x={x + w * 0.05} y={lipY + Math.max(2.2, B * 0.78) - Math.max(0.9, B * 0.2)} width={w * 0.9} height={Math.max(0.9, B * 0.2)} fill={bronze} opacity={0.95} />
          {[x + w * 0.14, x + w * 0.86].map((lx, i) => (
            <circle key={i} cx={lx} cy={lipY - B * 0.28} r={clamp(B * 0.3, 1.4, 4.5)} fill={LED_CORE} stroke={bronze} strokeWidth={Math.max(0.8, B * 0.16)} />
          ))}
          {/wall-mounted|hanging/.test(k) && (
            <path d={`M ${f(x + w * 0.16)} ${f(lipY + B * 0.8)} l ${f(-B * 0.5)} ${f(B * 1.1)} h ${f(B * 0.55)} Z M ${f(x + w * 0.84)} ${f(lipY + B * 0.8)} l ${f(B * 0.5)} ${f(B * 1.1)} h ${f(-B * 0.55)} Z`}
              fill={darkMetal} opacity={0.9} />
          )}
          <rect x={x + w * 0.09} y={y + h - Math.max(1.4, B * 0.42)} width={w * 0.82} height={Math.max(1.4, B * 0.42)} fill={gap} opacity={0.5} />
          {/tulsi|pooja/.test(k) && (
            <ellipse cx={cx} cy={y + h * 0.34} rx={w * 0.52} ry={h * 0.34} fill={LED} opacity={glowOp * 0.4} />
          )}
        </>
      );
      break;
    }

    case 'plant': {
      if (/lawn/.test(k)) {
        body = (
          <>
            {depthOn && <rect x={x} y={y + h} width={w} height={B * 0.55} fill="#1A140E" opacity={0.16} />}
            <path d={[0.22, 0.46, 0.7].map((t) => rp(x + w * t, y + h * 0.12, Math.max(1.2, B * 0.34), h * 0.76)).join(' ')}
              fill="#FFFFFF" opacity={0.16} />
            <rect x={x - B * 0.5} y={y + h - Math.max(1.8, B * 0.5)} width={w + B} height={Math.max(1.8, B * 0.5)}
              fill={stoneShade} stroke={gap} strokeWidth={outline} strokeOpacity={0.5} />
            <rect x={x - B * 0.5} y={y + h - Math.max(1.8, B * 0.5)} width={w + B} height={Math.max(0.8, B * 0.18)} fill={bronze} opacity={0.92} />
          </>
        );
        break;
      }
      // Trees / shrubs / vines: rim light + canopy depth + uplight +
      // trunk collar. Never a frame, never a planter lip across a tree.
      body = (
        <>
          {depthOn && <ellipse cx={cx} cy={y + h + B * 0.6} rx={w * 0.54} ry={Math.max(1.4, B * 0.95)} fill="#1A140E" opacity={0.22} />}
          <path d={`M ${f(cx - w * 0.09)} ${f(y + h)} L ${f(cx - w * 0.3)} ${f(y + h * 0.52)} L ${f(cx + w * 0.3)} ${f(y + h * 0.52)} L ${f(cx + w * 0.09)} ${f(y + h)} Z`}
            fill={LED} opacity={depthOn ? 0.24 : 0.09} />
          <path d={`M ${f(x + w * 0.08)} ${f(y + h * 0.44)} Q ${f(cx)} ${f(y - h * 0.07)} ${f(x + w * 0.92)} ${f(y + h * 0.42)}`}
            fill="none" stroke="#FFF6D8" strokeWidth={Math.max(1.5, B * 0.48)} strokeOpacity={0.62} strokeLinecap="round" />
          <path d={`M ${f(x + w * 0.18)} ${f(y + h * 0.64)} Q ${f(cx)} ${f(y + h * 0.28)} ${f(x + w * 0.84)} ${f(y + h * 0.62)}`}
            fill="none" stroke="#10240F" strokeWidth={Math.max(1.2, B * 0.4)} strokeOpacity={0.3} strokeLinecap="round" />
          {/bougainvillea/.test(k) && (
            <>
              {[[0.24, 0.3], [0.44, 0.18], [0.64, 0.26], [0.8, 0.4], [0.34, 0.48]].map(([fx, fy], i) => (
                <circle key={i} cx={x + w * fx} cy={y + h * fy} r={clamp(B * 0.26, 1.3, 4)} fill={mix(trim, '#D94F7A', 0.55)} opacity={0.85} />
              ))}
            </>
          )}
          <ellipse cx={cx} cy={y + h - B * 0.2} rx={clamp(w * 0.16, 3, B * 2.2)} ry={Math.max(1.4, B * 0.5)}
            fill={stoneShade} stroke={bronze} strokeWidth={Math.max(0.8, B * 0.18)} />
          <circle cx={cx} cy={y + h - B * 0.75} r={clamp(B * 0.3, 1.4, 4.5)} fill={LED_CORE} stroke={bronze} strokeWidth={Math.max(0.8, B * 0.16)} />
        </>
      );
      break;
    }

    case 'foreground': {
      const steps = /steps|staircase|ramp/.test(k);
      const paving = /driveway|paving|apron|path/.test(k);
      const dots = clamp(Math.round(w / Math.max(16, 36 * ppi)), 3, 7);
      body = (
        <>
          {depthOn && <rect x={x - B * 0.4} y={y + h + B * 0.35} width={w + B * 0.8} height={B * 0.55} fill="#1A140E" opacity={0.18} />}
          {steps && (
            <path d={[0.3, 0.55, 0.8].map((t) => rp(x + B * 0.4, y + h * t, Math.max(1, w - B * 0.8), Math.max(1.1, B * 0.26))).join(' ')}
              fill={bronze} opacity={0.75} />
          )}
          {paving && (
            <>
              <rect x={x + B * 0.55} y={y + B * 0.4} width={Math.max(1, w - B * 1.1)} height={Math.max(1, h - B * 0.9)}
                fill="none" stroke={bronze} strokeWidth={Math.max(1.1, B * 0.26)} strokeOpacity={0.8} />
              <rect x={cx - Math.max(0.6, B * 0.12)} y={y + B * 0.4} width={Math.max(1.2, B * 0.24)} height={Math.max(1, h - B * 0.9)} fill={gap} opacity={0.45} />
            </>
          )}
          {/bench/.test(k) && (
            <>
              <rect x={x - B * 0.55} y={y - B * 0.62} width={w + B * 1.1} height={Math.max(2, B * 0.62)}
                fill={stoneLight} stroke={gap} strokeWidth={outline} strokeOpacity={0.55} />
              <rect x={x - B * 0.55} y={y - B * 0.62} width={w + B * 1.1} height={Math.max(0.8, B * 0.18)} fill={bronzeLight} opacity={0.95} />
            </>
          )}
          {/* stone edge band + chunky bronze nosing at the front foot */}
          <rect x={x - B * 0.65} y={y + h - Math.max(2, B * 0.62)} width={w + B * 1.3} height={Math.max(2, B * 0.62)}
            fill={stoneShade} stroke={gap} strokeWidth={outline} strokeOpacity={0.5} />
          <rect x={x - B * 0.65} y={y + h - Math.max(2, B * 0.62)} width={w + B * 1.3} height={Math.max(1.1, B * 0.3)} fill={bronze} opacity={0.97} />
          {/* step-light dots glowing along the nosing */}
          {Array.from({ length: dots }, (_, i) => (
            <g key={i}>
              <circle cx={x + (w * (i + 0.5)) / dots} cy={y + h - Math.max(2, B * 0.62) - B * 0.42}
                r={clamp(B * 0.55, 2.4, 8)} fill={LED} opacity={glowOp * 0.55} />
              <circle cx={x + (w * (i + 0.5)) / dots} cy={y + h - Math.max(2, B * 0.62) - B * 0.42}
                r={clamp(B * 0.29, 1.4, 4.4)} fill={LED_CORE} stroke={bronze} strokeWidth={Math.max(0.7, B * 0.15)} />
            </g>
          ))}
          <path d={`${rp(x - B * 0.65, y + h * 0.3, B * 0.55, h * 0.7)} ${rp(x + w + B * 0.1, y + h * 0.3, B * 0.55, h * 0.7)}`}
            fill={stoneShade} opacity={0.75} />
        </>
      );
      break;
    }

    case 'sign': {
      body = (
        <>
          {/* backplate shadow strips outside the plate + underglow */}
          {castShadow(x - B * 0.72, y - B * 0.72, w + B * 1.44, h + B * 1.44)}
          {frameBand(B * 0.72, darkMetal)}
          {bronzeFrame(B * 0.72)}
          <rect x={x - B * 0.72} y={y - B * 0.72} width={w + B * 1.44} height={Math.max(0.8, B * 0.2)} fill={bronzeLight} opacity={0.9} />
          {/letter-box/.test(k) && (
            <rect x={x + w * 0.16} y={y + h * 0.3} width={w * 0.68} height={Math.max(1.6, B * 0.4)} rx={B * 0.2} fill={bronze} opacity={0.95} />
          )}
          <rect x={x + B * 0.4} y={y + h + B * 0.85} width={Math.max(1, w - B * 0.8)} height={B * 0.6} fill={LED} opacity={glowOp * 0.85} />
          <rect x={x + B * 0.4} y={y + h + B * 0.82} width={Math.max(1, w - B * 0.8)} height={Math.max(0.9, B * 0.18)} fill={LED_CORE} opacity={depthOn ? 0.95 : 0.75} />
          {fixings(B * 0.72)}
        </>
      );
      break;
    }

    case 'silhouette': {
      // Entourage / scale pieces: contact shadow + rim light ONLY.
      // No frame, no band, no hardware — intentionally subtle.
      const faint = /neighbour|dappled|sheet-frame/.test(k);
      body = (
        <>
          {depthOn && <ellipse cx={cx} cy={y + h + B * 0.45} rx={w * 0.52} ry={Math.max(1.3, B * 0.8)} fill="#1A140E" opacity={faint ? 0.12 : 0.24} />}
          {!faint && (
            <path d={`M ${f(x + w * 0.14)} ${f(y + h * 0.34)} Q ${f(cx)} ${f(y - h * 0.05)} ${f(x + w * 0.86)} ${f(y + h * 0.32)}`}
              fill="none" stroke="#FFF6D8" strokeWidth={Math.max(1.3, B * 0.4)} strokeOpacity={0.55} strokeLinecap="round" />
          )}
          {faint && (
            <rect x={x + w * 0.06} y={y} width={w * 0.88} height={Math.max(0.9, B * 0.22)} fill="#FFFFFF" opacity={0.22} />
          )}
        </>
      );
      break;
    }

    case 'compound': {
      body = (
        <>
          {castShadow(x - B * 1.05, y - B * 1.05, w + B * 2.1, h + B * 1.7)}
          {/* segmented stone coping + bronze drip */}
          <rect x={x - B * 1.05} y={y - B * 0.92} width={w + B * 2.1} height={B * 0.88}
            fill={stoneLight} stroke={gap} strokeWidth={outline} strokeOpacity={0.55} />
          {segmentGrooves(x - B * 1.05, y - B * 0.92, w + B * 2.1, B * 0.88)}
          <rect x={x - B * 1.05} y={y - B * 0.92} width={w + B * 2.1} height={Math.max(0.7, B * 0.18)} fill="#FFFFFF" opacity={0.6} />
          <rect x={x - B * 1.05} y={y - B * 0.26} width={w + B * 2.1} height={Math.max(0.9, B * 0.2)} fill={bronze} opacity={0.95} />
          {/* end pier caps */}
          <path d={`${rp(x - B * 1.25, y - B * 1.42, B * 1.5, B * 0.55)} ${rp(x + w - B * 0.25, y - B * 1.42, B * 1.5, B * 0.55)}`}
            fill={stone} stroke={gap} strokeWidth={outline} strokeOpacity={0.55} />
          {/* wall panel joints + plinth shadow gap */}
          {h > B * 4 && (
            <path d={Array.from({ length: clamp(Math.round(w / Math.max(18, 48 * ppi)), 2, 8) - 1 }, (_v: unknown, i: number) =>
              rp(x + (w * (i + 1)) / clamp(Math.round(w / Math.max(18, 48 * ppi)), 2, 8) - Math.max(0.5, B * 0.09), y + B * 0.5, Math.max(1, B * 0.18), Math.max(1, h - B * 1.5))).join(' ')}
              fill={gap} opacity={0.32} />
          )}
          <rect x={x - B * 0.5} y={y + h - Math.max(1.8, B * 0.62)} width={w + B} height={Math.max(1.8, B * 0.62)}
            fill={stoneDeep} opacity={0.85} />
          <rect x={x - B * 0.5} y={y + h - Math.max(1.8, B * 0.62)} width={w + B} height={Math.max(0.9, B * 0.2)} fill={bronze} opacity={0.85} />
          {/gate/.test(k) && (
            <>
              <rect x={cx - Math.max(0.7, B * 0.14)} y={y + B * 0.5} width={Math.max(1.4, B * 0.28)} height={Math.max(1, h - B * 1.3)} fill={bronze} opacity={0.75} />
              <rect x={cx + B * 0.55} y={y + h * 0.44} width={clamp(B * 0.34, 1.6, 5)} height={clamp(h * 0.22, 8, B * 6)} rx={B * 0.17} fill={bronze} stroke={gap} strokeWidth={0.6} strokeOpacity={0.6} />
            </>
          )}
        </>
      );
      break;
    }

    default: {
      // object: services, furniture, small structures. Bold cap + plinth
      // + bronze line; structures (guard room / porch) get the portal.
      if (/guard-room|car-porch|parking-shed|glass-lift-tower/.test(k)) {
        body = (
          <>
            {castShadow(x - B * 1.3, y - B * 2.2, w + B * 2.6, h + B * 3.3)}
            {portalU(B * 0.85)}
            {legShade(B * 0.85)}
            {gapU(B * 0.85)}
            {bronzeU(B * 0.85)}
            {corniceHead(B * 0.85)}
            {glazed && glassSheen()}
            {plinthBand(B * 0.85)}
          </>
        );
      } else if (/rainwater-pipe/.test(k)) {
        body = (
          <>
            {depthOn && <rect x={x + w + B * 0.25} y={y} width={B * 0.5} height={h} fill="#1A140E" opacity={0.16} />}
            <path d={[0.16, 0.5, 0.84].map((t) => rp(x - B * 0.55, y + h * t, w + B * 1.1, Math.max(1.8, B * 0.55))).join(' ')}
              fill={bronze} opacity={0.9} />
            <rect x={x + w * 0.18} y={y} width={Math.max(1, B * 0.3)} height={h} fill="#FFFFFF" opacity={0.4} />
          </>
        );
      } else if (/exhaust-fan/.test(k)) {
        body = (
          <>
            {castShadow(x - B * 0.7, y - B * 0.7, w + B * 1.4, h + B * 1.7)}
            <ellipse cx={cx} cy={y + h / 2} rx={w / 2 + B * 0.55} ry={h / 2 + B * 0.55} fill="none" stroke={stoneShade}
              strokeWidth={Math.max(2, B * 0.72)} strokeOpacity={0.95} />
            <ellipse cx={cx} cy={y + h / 2} rx={w / 2 + B * 0.55} ry={h / 2 + B * 0.55} fill="none" stroke={bronze}
              strokeWidth={Math.max(0.9, B * 0.2)} strokeOpacity={0.9} strokeDasharray={`${f(B * 1.6)} ${f(B * 2.4)}`} />
            {fixings(B * 0.7)}
          </>
        );
      } else if (/curtain/.test(k)) {
        body = (
          <>
            {castShadow(x - B * 0.8, y - B * 1.1, w + B * 1.6, h + B * 1.8)}
            <rect x={x - B * 0.85} y={y - B * 1.0} width={w + B * 1.7} height={B * 0.85}
              fill={stoneShade} stroke={gap} strokeWidth={outline} strokeOpacity={0.55} />
            <rect x={x - B * 0.85} y={y - B * 0.36} width={w + B * 1.7} height={Math.max(0.9, B * 0.2)} fill={bronze} opacity={0.92} />
            <rect x={x + B * 0.4} y={y + B * 0.05} width={Math.max(1, w - B * 0.8)} height={B * 0.55} fill={LED} opacity={glowOp * 0.7} />
            <rect x={x} y={y + h - Math.max(1.2, B * 0.36)} width={w} height={Math.max(1.2, B * 0.36)} fill={gap} opacity={0.4} />
          </>
        );
      } else if (/awning/.test(k)) {
        body = (
          <>
            {castShadow(x - B * 0.8, y - B * 0.7, w + B * 1.6, h + B * 1.8)}
            <rect x={x - B * 0.85} y={y - B * 0.72} width={w + B * 1.7} height={Math.max(2, B * 0.66)}
              fill={darkMetal} stroke={bronze} strokeWidth={Math.max(0.8, B * 0.16)} />
            <path d={`M ${f(x)} ${f(y + h * 0.72)} Q ${f(cx)} ${f(y + h + B * 0.7)} ${f(x + w)} ${f(y + h * 0.72)}`}
              fill="none" stroke={bronze} strokeWidth={Math.max(1.5, B * 0.38)} strokeOpacity={0.95} strokeLinecap="round" />
            <path d={`M ${f(x + B * 0.4)} ${f(y + h * 0.72)} L ${f(x + B * 0.4)} ${f(y + B * 0.4)} M ${f(x + w - B * 0.4)} ${f(y + h * 0.72)} L ${f(x + w - B * 0.4)} ${f(y + B * 0.4)}`}
              fill="none" stroke={darkMetal} strokeWidth={Math.max(1, B * 0.24)} strokeOpacity={0.85} />
          </>
        );
      } else {
        body = (
          <>
            {castShadow(x - B * 0.85, y - B * 1.05, w + B * 1.7, h + B * 2)}
            <rect x={x - B * 0.85} y={y - B * 0.95} width={w + B * 1.7} height={B * 0.78}
              fill={stoneLight} stroke={gap} strokeWidth={outline} strokeOpacity={0.55} />
            <rect x={x - B * 0.85} y={y - B * 0.95} width={w + B * 1.7} height={Math.max(0.7, B * 0.18)} fill="#FFFFFF" opacity={0.6} />
            <rect x={x - B * 0.85} y={y - B * 0.34} width={w + B * 1.7} height={Math.max(0.9, B * 0.2)} fill={bronze} opacity={0.92} />
            <path d={`${rp(x - B * 0.5, y + B * 0.2, B * 0.5, h - B * 0.5)} ${rp(x + w, y + B * 0.2, B * 0.5, h - B * 0.5)}`}
              fill={stoneShade} opacity={0.8} />
            {glazed && glassSheen()}
            {plinthBand(B * 0.85)}
            {fixings(B * 0.8)}
          </>
        );
      }
      break;
    }
  }

  return (
    <g data-premium-element={kind} data-premium-class={cls} data-premium-subtype={sub} pointerEvents="none">
      {body}
    </g>
  );
}
