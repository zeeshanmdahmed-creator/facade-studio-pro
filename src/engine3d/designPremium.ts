import * as THREE from 'three';
import type { FacadeElement } from '../lib/elements';
import { premiumClassOf } from '../lib/premiumLook';
import { resolveBalconyChassis, type DesignKit, type ElBox } from './designKit';

/**
 * Premium trim — Signature architecture (bold redesign).
 *
 * Premium On must read at hero distance AND close-up, so this is no
 * longer thin trim: broad stone portal legs/head (6–9in visual, capped
 * by element size), a dark shadow-gap reveal against the opening,
 * bronze inlay strips on the stone face, a stepped cornice with an LED
 * cove tucked under it, a projecting sill on corbel brackets with a
 * bronze drip, chunky handrails with newel caps, segmented coping
 * stones, gate piers with lantern glow, column bands proud of the
 * shaft, deep openwork frames, sign backplates with underglow, etc.
 *
 * Premium and Depth are independent:
 *  - Premium On + Depth On: full projecting stone/bronze/LED detail.
 *  - Premium On + Depth Off: same bold language compressed to a shallow
 *    relief via proj() (widths/material/LED still read, projection flat).
 *  - Premium Off: caller does not invoke this module at all.
 *  - Clay: no LED anywhere (bronze channel strips remain so the cove
 *    line still reads); LED geometry is real geometry otherwise and is
 *    stripped downstream on export as before.
 *
 * Every mark is edge architecture. No backing plane is ever added over
 * an opening, so jaali, railing, gate, louver and mesh holes remain
 * see-through. Silhouettes get contact shadow only; frameless / wire /
 * bamboo / chain-link railings get no cap; swing gates get no track;
 * no sill ever crosses a door/gate threshold; set-back roofs get no
 * floating coping; balcony trim anchors to resolveBalconyChassis.
 */

export type PremiumSubtype =
  | 'arched-opening' | 'round-opening' | 'opening' | 'door' | 'gate'
  | 'balcony' | 'railing' | 'openwork-panel' | 'panel' | 'roof'
  | 'column' | 'structural' | 'light' | 'planter' | 'plant'
  | 'foreground' | 'sign' | 'silhouette' | 'compound' | 'object';

export function premiumSubtypeOf(kind: string, category: string): PremiumSubtype {
  const k = kind.toLowerCase();
  if (/car-silhouette|scooter-silhouette|scale-figure|neighbour|dappled|sheet-frame/.test(k)) return 'silhouette';
  if (/signboard|nameplate|house-number|letter-box/.test(k)) return 'sign';
  if (/compound-wall|gate-transom|vertical-bar-compound/.test(k)) return 'compound';
  if (/stone-gate-pillar|gate-pillar/.test(k)) return 'column';
  if (category !== 'gates-compound' && /planter|garden-bed|tulsi|pooja/.test(k)) return 'planter';
  if (/tree|shrub|bougainvillea|lawn|branch|plant(?!er)/.test(k)) return 'plant';
  if (/light|lamp|sconce|washer|lantern|led/.test(k) && !/slab-leds|pillar-led/.test(k)) return 'light';
  if (/arch|jharokha|torana|portal/.test(k) && category !== 'balconies' && category !== 'balcony-templates') return 'arched-opening';
  if (/round-window|oculus|circular/.test(k)) return 'round-opening';
  if (category === 'windows') return 'opening';
  if (category === 'doors') return /garage|shutter/.test(k) ? 'structural' : 'door';
  if (category === 'gates-compound') {
    if (/steps|ramp|driveway|apron|paving|curb|kerb|bench|bicycle|dustbin/.test(k)) return 'foreground';
    if (/pillar|column/.test(k)) return 'column';
    return 'gate';
  }
  if (category === 'balconies' || category === 'balcony-templates') return 'balcony';
  if (category === 'railings-parapet') return 'railing';
  if (/jaali|mesh|perforated|screen|louver|slat|fin|eggcrate|brise|mashrabiya|grille|grill/.test(k)) return 'openwork-panel';
  if (category === 'cladding-panels') return 'panel';
  if (category === 'roof-terrace' || /roof|pergola|canopy|chhatri|vault|dormer|turret|penthouse|shade-sail/.test(k)) return 'roof';
  if (/column|pilaster|pier|pillar|quoin/.test(k)) return 'column';
  if (/steps|ramp|driveway|apron|paving|plinth|otta|threshold|rangoli/.test(k)) return 'foreground';
  if (category === 'structural-projections' || category === 'depth-3d-look') return 'structural';
  return 'object';
}

function mixHex(a: string, b: string, t: number): string {
  const pa = parseInt((a || '').replace('#', ''), 16);
  const pb = parseInt((b || '').replace('#', ''), 16);
  if (Number.isNaN(pa) || Number.isNaN(pb)) return b;
  const c = (s: number) => Math.round(((pa >> s) & 255) * (1 - t) + ((pb >> s) & 255) * t);
  return '#' + [c(16), c(8), c(0)].map((v) => v.toString(16).padStart(2, '0')).join('');
}

const clamp = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, v));

export interface PremiumTrimOptions {
  depthOn: boolean;
  clay?: boolean;
}

/** Build premium trim for one element. Returns primitive count added. */
export function buildPremiumTrim(
  k: DesignKit,
  g: THREE.Group,
  el: FacadeElement,
  b: ElBox,
  category: string,
  opts: PremiumTrimOptions,
): number {
  let count = 0;
  const box = (...args: Parameters<DesignKit['box']>) => { count++; k.box(...args); };
  const cyl = (...args: Parameters<DesignKit['cyl']>) => { count++; k.cyl(...args); };
  const sphere = (...args: Parameters<DesignKit['sphere']>) => { count++; k.sphere(...args); };
  const bar = (...args: Parameters<DesignKit['bar']>) => { count++; k.bar(...args); };
  const extrude = (...args: Parameters<DesignKit['extrude']>) => { count++; k.extrude(...args); };

  const sub = premiumSubtypeOf(el.kind, category);
  const cls = premiumClassOf(el.kind, category);
  const depth = opts.depthOn ? 1 : 0.2;
  const { x0, y0, w, h } = b;
  // Gates/compound sit on the compound line 6.2ft in front of the wall
  // (explicit projection moves it) — premium trim must sit there too,
  // not as a floating frame on the house wall behind the gate.
  const baseZ = b.baseZ + (category === 'gates-compound'
    ? (el.projectionInches !== undefined ? Math.max(0, Math.min(8, el.projectionInches / 12)) : 6.2)
    : 0);
  // Signature scale: portal leg ~16% of the smaller dimension, 6–9in
  // visual on real openings, never dwarfing a small element.
  const P = Math.min(0.75, Math.max(0.24, Math.min(w, h) * 0.16), Math.max(0.2, w * 0.42));
  const headH = Math.min(0.8, Math.max(0.3, P * 0.95), Math.max(0.24, h * 0.3));
  const gap = 0.13; // shadow-gap reveal width against the opening
  const proj = (v: number) => Math.max(0.035, v * depth);
  const zFace = baseZ + proj(0.42); // hardware plane on the leaf face
  const body = b.col || '#E8DFCE';
  // Neutral architectural stone: body colour only tints it, so a navy /
  // terracotta / green element no longer gets a saturated stone portal.
  // Same five material variants as before — no per-element hex explosion.
  const stoneHex = mixHex(body, '#F3EAD8', 0.72);
  const stone = k.mat('stone', stoneHex, { roughness: 0.78 });
  const stoneLight = k.mat('stone', mixHex(stoneHex, '#FFFFFF', 0.35), { roughness: 0.72 });
  const reveal = k.mat('stone', mixHex(b.col2 || '#2A3440', '#17120E', 0.35), { roughness: 0.9 });
  const trim = k.mat('metal', b.accent || '#B5895E', { roughness: 0.3, metalness: 0.85 });
  const darkMetal = k.mat('metal', mixHex(b.accent || '#3A3F46', '#171A1F', 0.55), { roughness: 0.42, metalness: 0.8 });
  const ledOrTrim = (hex?: string) => (opts.clay ? trim : k.led(hex));

  /** Four-sided band whose inner edge sits `outset` ft outside the element. */
  const bandFrame = (outset: number, width: number, mat: THREE.Material, z: number, d: number, bottom = true) => {
    const ox = x0 - outset - width, ow = w + (outset + width) * 2;
    box(g, mat, ox, y0 - outset - (bottom ? width : 0), z, width, h + outset * 2 + (bottom ? width : 0) + width, d, true);
    box(g, mat, x0 + w + outset, y0 - outset - (bottom ? width : 0), z, width, h + outset * 2 + (bottom ? width : 0) + width, d, true);
    box(g, mat, ox, y0 + h + outset, z, ow, width, d, true);
    if (bottom) box(g, mat, ox, y0 - outset - width, z, ow, width, d, true);
  };

  /** Segmented coping stones (alternating tone, real joints) + bronze
   *  drip + reveal shadow line under them. Top of stones = y + 0.2. */
  const coping = (x: number, y: number, width: number, zBack: number, d: number) => {
    const n = clamp(Math.round(width / 2.4), 1, 9);
    const seg = width / n;
    for (let i = 0; i < n; i++)
      box(g, i % 2 ? stone : stoneLight, x + i * seg + 0.03, y, zBack, seg - 0.06, 0.2, d);
    box(g, trim, x, y - 0.09, zBack + d - proj(0.1), width, 0.055, proj(0.07), true); // bronze drip
    box(g, reveal, x + 0.04, y - 0.2, zBack + d - proj(0.22), width - 0.08, 0.1, proj(0.12), true); // shadow
  };

  /** Stepped cornice + LED cove channel under it, spanning [x, x+width]
   *  with its underside at y. Returns total cornice height. */
  const cornice = (x: number, y: number, width: number) => {
    // LED cove: dark channel on the head face, glow strip inside it
    // (bronze in clay — the cove line still reads, no LED in clay).
    box(g, darkMetal, x + 0.06, y - 0.1, baseZ + proj(0.58), width - 0.12, 0.075, proj(0.1), true);
    box(g, ledOrTrim(), x + 0.1, y - 0.085, baseZ + proj(0.66), width - 0.2, 0.045, proj(0.05), true);
    box(g, stoneLight, x - 0.09, y, baseZ - proj(0.08), width + 0.18, 0.16, proj(0.86)); // step 1
    box(g, stone, x - 0.17, y + 0.16, baseZ - proj(0.1), width + 0.34, 0.13, proj(1.0)); // cap slab
    box(g, trim, x - 0.17, y + 0.29, baseZ + proj(0.82), width + 0.34, 0.04, proj(0.06), true); // bronze crown line
    return 0.33;
  };

  /** Projecting sill: stepped stone slabs, bronze drip, corbel brackets. */
  const sillSet = (x: number, width: number) => {
    box(g, stone, x - 0.12, y0 - 0.27, baseZ - proj(0.06), width + 0.24, 0.22, proj(1.02));
    box(g, stoneLight, x - 0.18, y0 - 0.09, baseZ - proj(0.07), width + 0.36, 0.08, proj(1.12));
    box(g, trim, x - 0.08, y0 - 0.35, baseZ + proj(0.84), width + 0.16, 0.06, proj(0.08), true); // bronze drip
    const n = w > 7 ? 4 : w > 3.2 ? 3 : 2;
    for (let i = 0; i < n; i++) {
      const cx = x0 + (w * (i + 0.5)) / n;
      box(g, stone, cx - 0.17, y0 - 0.72, baseZ - proj(0.04), 0.34, 0.4, proj(0.74)); // corbel
      box(g, trim, cx - 0.17, y0 - 0.72, baseZ + proj(0.62), 0.34, 0.07, proj(0.07), true); // corbel tip
    }
  };

  /** The Signature portal: shadow-gap reveal, broad stone legs + head,
   *  bronze inlay, capital blocks, pilaster grooves on tall elements,
   *  stepped cornice with LED cove, sill on corbels or plinth blocks. */
  const portal = (withSill: boolean) => {
    const legL = x0 - gap - P, legR = x0 + w + gap;
    const span = w + gap * 2 + P * 2;
    const headY = y0 + h + gap;
    // Dark shadow-gap reveal hard against the opening (recessed plane).
    box(g, reveal, x0 - gap, y0, baseZ + proj(0.08), gap, h, proj(0.28), true);
    box(g, reveal, x0 + w, y0, baseZ + proj(0.08), gap, h, proj(0.28), true);
    box(g, reveal, x0 - gap, y0 + h, baseZ + proj(0.08), w + gap * 2, gap, proj(0.28), true);
    // Broad stone legs + head band, proud of the wall.
    box(g, stone, legL, y0, baseZ - proj(0.05), P, h + gap, proj(0.65));
    box(g, stone, legR, y0, baseZ - proj(0.05), P, h + gap, proj(0.65));
    box(g, stone, legL, headY, baseZ - proj(0.05), span, headH, proj(0.65));
    // Bronze inlay strips on the stone face (legs + head).
    const inlayZ = baseZ + proj(0.6);
    box(g, trim, legL + P - 0.17, y0 + 0.22, inlayZ, 0.07, Math.max(0.2, h - 0.55), proj(0.06), true);
    box(g, trim, legR + 0.1, y0 + 0.22, inlayZ, 0.07, Math.max(0.2, h - 0.55), proj(0.06), true);
    box(g, trim, legL + 0.14, headY + headH * 0.3, inlayZ, span - 0.28, 0.07, proj(0.06), true);
    // Capital blocks + bronze necking where legs meet the head.
    for (const lx of [legL, legR]) {
      box(g, stoneLight, lx - 0.06, headY - 0.36, baseZ - proj(0.07), P + 0.12, 0.2, proj(0.74));
      box(g, trim, lx - 0.06, headY - 0.44, baseZ + proj(0.6), P + 0.12, 0.06, proj(0.08), true);
    }
    // Pilaster grooves fluting tall legs.
    if (h >= 6.5) {
      for (const lx of [legL, legR])
        for (const f of [0.26, 0.52])
          box(g, reveal, lx + P * f, y0 + 0.75, baseZ + proj(0.57), 0.045, h - 1.55, proj(0.05), true);
    }
    cornice(legL, headY + headH, span);
    if (withSill) {
      sillSet(legL, span);
    } else {
      // Plinth blocks ground the legs (doors: never a sill/threshold bar).
      for (const lx of [legL, legR]) {
        box(g, stoneLight, lx - 0.06, y0, baseZ - proj(0.07), P + 0.12, 0.46, proj(0.74));
        box(g, trim, lx - 0.06, y0 + 0.46, baseZ + proj(0.6), P + 0.12, 0.06, proj(0.08), true);
      }
    }
  };

  const hardware = () => {
    const kind = el.kind;
    if (/shutter|garage|compound|transom/.test(kind)) return;
    const pull = (px: number, len: number) => {
      // Chunky bronze pull on dark standoffs + escutcheon plate.
      box(g, darkMetal, px - 0.035, y0 + h * 0.4, zFace, 0.17, len + 0.34, proj(0.07), true);
      box(g, trim, px, y0 + h * 0.4 + 0.17, zFace + proj(0.14), 0.1, len, proj(0.1), true);
      box(g, darkMetal, px + 0.01, y0 + h * 0.4 + 0.2, zFace + proj(0.05), 0.08, 0.08, proj(0.1), true);
      box(g, darkMetal, px + 0.01, y0 + h * 0.4 + len - 0.11, zFace + proj(0.05), 0.08, 0.08, proj(0.1), true);
      cyl(g, trim, px + 0.05, y0 + h * 0.4 - 0.16, zFace + proj(0.08), 0.065, 0.1);
    };
    if (/sliding|slider|pocket/.test(kind)) { // recessed pull + track, no hinges
      box(g, darkMetal, x0 + w * 0.05, y0 + h - 0.16, zFace, w * 0.9, 0.09, proj(0.1), true);
      box(g, trim, x0 + w * 0.05, y0 + h - 0.2, zFace + proj(0.06), w * 0.9, 0.04, proj(0.06), true);
      pull(x0 + w * 0.54, Math.max(0.5, h * 0.18));
      return;
    }
    if (/double|french|foyer|bi-fold|bifold/.test(kind)) { // pair pulls at meeting stile
      pull(x0 + w / 2 - 0.24, Math.max(0.55, h * 0.2));
      pull(x0 + w / 2 + 0.14, Math.max(0.55, h * 0.2));
      return;
    }
    pull(x0 + w - Math.max(0.26, w * 0.1), Math.max(0.55, h * 0.2));
    if (!/pivot/.test(kind))
      for (const fy of [0.18, 0.82]) {
        box(g, darkMetal, x0 + 0.03, y0 + h * fy, zFace, 0.2, Math.max(0.22, h * 0.06), proj(0.09), true);
        cyl(g, trim, x0 + 0.08, y0 + h * fy - 0.03, zFace + proj(0.08), 0.05, Math.max(0.28, h * 0.06) + 0.06);
      }
  };

  const fixings = () => {
    const pts: [number, number][] = [[0.05, 0.07], [0.95, 0.07], [0.05, 0.93], [0.95, 0.93]];
    if (h > 4.5) pts.push([0.05, 0.5], [0.95, 0.5]);
    for (const [fx, fy] of pts) {
      cyl(g, darkMetal, x0 + w * fx, y0 + h * fy - 0.05, zFace - proj(0.06), 0.09, 0.05); // washer
      cyl(g, trim, x0 + w * fx, y0 + h * fy - 0.045, zFace, 0.06, 0.1); // bronze stud
    }
  };

  switch (sub) {
    case 'arched-opening': {
      // Layered arch rings stepping toward the opening: broad stone,
      // lighter stone, bronze, dark reveal — plus keystone + imposts.
      const ring = (pad: number, mat: THREE.Material, z: number, d: number) => {
        const W = w + pad * 2, H = h + pad;
        const r = Math.min(W / 2, H * 0.42);
        const shape = new THREE.Shape();
        shape.moveTo(0, 0); shape.lineTo(0, H - r);
        shape.absellipse(W / 2, H - r, W / 2, r, Math.PI, 0, true, 0);
        shape.lineTo(W, 0); shape.closePath();
        const iw = w, ih = h, ir = Math.min(iw / 2, ih * 0.42);
        const hole = new THREE.Path();
        hole.moveTo(pad, 0); hole.lineTo(pad, ih - ir);
        hole.absellipse(pad + iw / 2, ih - ir, iw / 2, ir, Math.PI, 0, true, 0);
        hole.lineTo(pad + iw, 0); hole.closePath();
        shape.holes.push(hole);
        extrude(g, mat, shape, x0 - pad, y0, z, d);
      };
      ring(P, stone, baseZ - proj(0.05), proj(0.65));
      ring(P * 0.64, stoneLight, baseZ + proj(0.3), proj(0.42));
      ring(P * 0.36, trim, baseZ + proj(0.52), proj(0.24));
      ring(gap, reveal, baseZ + proj(0.6), proj(0.18));
      // Keystone with bronze drop finial at the crown.
      box(g, stoneLight, x0 + w / 2 - P * 0.42, y0 + h - P * 0.55, baseZ - proj(0.07), P * 0.84, P * 1.7, proj(0.84));
      box(g, trim, x0 + w / 2 - 0.045, y0 + h - P * 0.95, baseZ + proj(0.62), 0.09, P * 0.42, proj(0.08), true);
      // Impost blocks at the spring line.
      const springY = y0 + h - Math.min(w / 2, h * 0.42);
      for (const lx of [x0 - P - 0.06, x0 + w - 0.06]) {
        box(g, stoneLight, lx, springY - 0.14, baseZ - proj(0.07), P + 0.12, 0.22, proj(0.76));
        box(g, trim, lx, springY - 0.22, baseZ + proj(0.62), P + 0.12, 0.06, proj(0.08), true);
      }
      // Sill only for windows — never a bar across a door/gate threshold.
      if (category === 'windows' && !/pill-arch/.test(el.kind)) sillSet(x0 - P, w + P * 2);
      if (category === 'doors' || category === 'gates-compound') {
        box(g, stoneLight, x0 - P - 0.06, y0, baseZ - proj(0.07), P + 0.12, 0.46, proj(0.76));
        box(g, stoneLight, x0 + w - 0.06, y0, baseZ - proj(0.07), P + 0.12, 0.46, proj(0.76));
        hardware();
      }
      break;
    }
    case 'round-opening': {
      const ring = (pad: number, mat: THREE.Material, z: number, d: number) => {
        const shape = new THREE.Shape();
        shape.absellipse(0, 0, w / 2 + pad, h / 2 + pad, 0, Math.PI * 2, false, 0);
        const hole = new THREE.Path();
        hole.absellipse(0, 0, w / 2, h / 2, 0, Math.PI * 2, true, 0);
        shape.holes.push(hole);
        extrude(g, mat, shape, x0 + w / 2, y0 + h / 2, z, d);
      };
      ring(P * 0.95, stone, baseZ - proj(0.05), proj(0.65));
      ring(P * 0.6, stoneLight, baseZ + proj(0.3), proj(0.42));
      ring(P * 0.34, trim, baseZ + proj(0.52), proj(0.24));
      ring(gap, reveal, baseZ + proj(0.6), proj(0.18));
      box(g, stoneLight, x0 + w / 2 - P * 0.4, y0 + h - P * 0.35, baseZ - proj(0.07), P * 0.8, P * 1.35, proj(0.84)); // keystone
      for (const a of [0.7, 2.44, 3.84, 5.58]) // bronze studs on the stone band
        cyl(g, trim, x0 + w / 2 + Math.cos(a) * (w / 2 + P * 0.78), y0 + h / 2 + Math.sin(a) * (h / 2 + P * 0.78) - 0.06, baseZ + proj(0.58), 0.06, 0.1);
      sillSet(x0 - P * 0.95, w + P * 1.9);
      break;
    }
    case 'opening':
      // Projecting bays/oriels own their cheeks: sill + cornice only.
      if (/bay|oriel|projected|corner/.test(el.kind)) {
        sillSet(x0 - P * 0.6, w + P * 1.2);
        box(g, stone, x0 - P * 0.6, y0 + h + gap, baseZ - proj(0.05), w + P * 1.2, headH, proj(0.65));
        cornice(x0 - P * 0.6, y0 + h + gap + headH, w + P * 1.2);
      } else portal(true);
      break;
    case 'door': {
      portal(false);
      // Entrance step below the threshold (never a sill bar across it):
      // two stone tiers, bronze nosing, LED riser glow.
      const sx = x0 - gap - P - 0.14, sw = w + gap * 2 + P * 2 + 0.28;
      box(g, stone, sx, y0 - 0.3, baseZ - proj(0.05), sw, 0.3, proj(1.15));
      box(g, stoneLight, sx + 0.1, y0 - 0.13, baseZ - proj(0.05), sw - 0.2, 0.13, proj(0.92));
      box(g, trim, sx + 0.1, y0 - 0.05, baseZ + proj(0.8), sw - 0.2, 0.045, proj(0.07), true);
      box(g, ledOrTrim(), sx + sw * 0.14, y0 - 0.24, baseZ + proj(1.04), sw * 0.72, 0.05, proj(0.05), true);
      hardware();
      break;
    }
    case 'gate': {
      // Wide stone piers with stepped caps, finials and lantern glow —
      // no domestic architrave/cap spanning over the gate leaf.
      const pierW = clamp(h * 0.17, 0.62, 1.05);
      for (const px of [x0 - pierW - 0.1, x0 + w + 0.1]) {
        box(g, stone, px, y0, baseZ - proj(0.1), pierW, h + 0.28, proj(1.0)); // pier
        box(g, reveal, px + (px < x0 ? pierW - 0.02 : -0.11), y0 + 0.1, baseZ + proj(0.55), 0.13, h - 0.1, proj(0.3), true); // shadow gap to leaf
        box(g, trim, px + pierW / 2 - 0.04, y0 + 0.85, baseZ + proj(0.9), 0.08, Math.max(0.4, h - 1.9), proj(0.07), true); // bronze inlay
        box(g, stoneLight, px - 0.07, y0, baseZ - proj(0.13), pierW + 0.14, 0.52, proj(1.08)); // plinth
        box(g, trim, px - 0.07, y0 + 0.52, baseZ + proj(0.88), pierW + 0.14, 0.06, proj(0.08), true);
        box(g, trim, px - 0.05, y0 + h - 0.18, baseZ + proj(0.86), pierW + 0.1, 0.07, proj(0.09), true); // necking
        box(g, stoneLight, px - 0.11, y0 + h + 0.28, baseZ - proj(0.16), pierW + 0.22, 0.18, proj(1.16)); // cap step
        box(g, stone, px + 0.04, y0 + h + 0.46, baseZ - proj(0.08), pierW - 0.08, 0.16, proj(0.98)); // cap block
        sphere(g, trim, px + pierW / 2, y0 + h + 0.74, baseZ + proj(0.42), 0.13); // finial
        // Lantern: dark housing, glowing core (dark in clay), bronze caps.
        const lx = px + pierW / 2 - 0.16, ly = y0 + h - 1.28;
        box(g, darkMetal, lx, ly, baseZ + proj(0.9), 0.32, 0.5, proj(0.24), true);
        box(g, opts.clay ? darkMetal : k.led(), lx + 0.07, ly + 0.09, baseZ + proj(1.1), 0.18, 0.32, proj(0.06), true);
        box(g, trim, lx - 0.04, ly + 0.5, baseZ + proj(0.88), 0.4, 0.06, proj(0.28), true);
        box(g, trim, lx - 0.04, ly - 0.06, baseZ + proj(0.88), 0.4, 0.06, proj(0.28), true);
      }
      // Bronze top rail line + shadow under it on the leaf.
      box(g, trim, x0, y0 + h - 0.14, zFace, w, 0.09, proj(0.08), true);
      box(g, reveal, x0, y0 + h - 0.24, zFace - proj(0.04), w, 0.07, proj(0.06), true);
      // Bottom track for sliding gates only — never swing/wicket/pedestrian.
      if (!/swing|wicket|pedestrian|portal/.test(el.kind)) {
        box(g, darkMetal, x0, y0 + 0.01, zFace, w, 0.11, proj(0.14), true);
        box(g, trim, x0, y0 + 0.12, zFace + proj(0.06), w, 0.04, proj(0.06), true);
      }
      hardware();
      break;
    }
    case 'balcony': {
      // Chassis-anchored: same resolver as the builder, so trim sits ON
      // the slab/rail that was actually built (recessed front at the
      // wall, juliet shallow ledge, AC offset, frame-box inset).
      const ch = resolveBalconyChassis(el.kind, b, { frameStyle: el.frameStyle });
      const ds = opts.depthOn ? 1 : 0.35; // depth-off compresses to wall
      const frontZ = baseZ + (ch.frontZ - baseZ) * ds;
      const railZ = baseZ + (ch.railZ - baseZ) * ds;
      if (ch.mode === 'curved') {
        const seg = 9;
        for (let i = 0; i < seg; i++) {
          const t0 = i / seg, t1 = (i + 1) / seg;
          const pz = frontZ - 0.55 * ds + Math.sin(t0 * Math.PI) * 0.5 * ds;
          const pz1 = frontZ - 0.55 * ds + Math.sin(t1 * Math.PI) * 0.5 * ds;
          bar(g, stone, x0 + w * t0, y0 - 0.02, x0 + w * t1, y0 - 0.02, Math.min(pz, pz1) - proj(0.2), 0.34, proj(0.42)); // curved fascia
          bar(g, trim, x0 + w * t0, y0 + 0.3, x0 + w * t1, y0 + 0.3, Math.min(pz, pz1) + proj(0.12), 0.06, proj(0.08)); // bronze line
          const rz = railZ - 0.55 * ds + Math.sin(t0 * Math.PI) * 0.5 * ds;
          const rz1 = railZ - 0.55 * ds + Math.sin(t1 * Math.PI) * 0.5 * ds;
          bar(g, stoneLight, x0 + w * t0, ch.railTopY + 0.02, x0 + w * t1, ch.railTopY + 0.02, Math.min(rz, rz1) - proj(0.14), 0.15, proj(0.3)); // curved handrail
        }
      } else if (ch.slab) {
        // Bold slab fascia + bronze drip + LED glow under the deck.
        const fx = ch.deckX - 0.16, fw = ch.deckW + 0.32;
        const fz = Math.max(baseZ - proj(0.06), frontZ - proj(0.58));
        box(g, stone, fx, y0 - 0.06, fz, fw, 0.44, frontZ - fz + proj(0.05));
        box(g, stoneLight, fx - 0.05, y0 + 0.38, fz, fw + 0.1, 0.09, frontZ - fz + proj(0.1));
        box(g, trim, fx, y0 - 0.13, Math.max(baseZ + proj(0.04), frontZ - proj(0.16)), fw, 0.06, proj(0.08), true); // bronze drip
        box(g, darkMetal, fx + fw * 0.06, y0 - 0.2, Math.max(baseZ + proj(0.02), frontZ - proj(0.46)), fw * 0.88, 0.06, proj(0.08), true); // LED channel
        box(g, ledOrTrim(), fx + fw * 0.08, y0 - 0.185, Math.max(baseZ + proj(0.06), frontZ - proj(0.4)), fw * 0.84, 0.04, proj(0.05), true); // under-deck glow
        // Corbel brackets carrying a genuinely projecting slab.
        if (ch.proj > 1.6 && (ch.mode === 'projecting' || ch.mode === 'terrace' || ch.mode === 'frame-box')) {
          const n = clamp(Math.round(fw / 3.2), 2, 5);
          for (let i = 0; i < n; i++) {
            const cx = fx + (fw * (i + 0.5)) / n;
            box(g, stone, cx - 0.18, y0 - 0.68, Math.max(baseZ - proj(0.04), frontZ - proj(0.85)), 0.36, 0.48, proj(0.78));
            box(g, trim, cx - 0.18, y0 - 0.68, Math.max(baseZ + proj(0.04), frontZ - proj(0.2)), 0.36, 0.07, proj(0.08), true);
          }
        }
      }
      // LED cove only where a top slab/soffit actually exists.
      if (ch.topSlab) {
        box(g, darkMetal, x0 + w * 0.07, y0 + h - 0.46, Math.max(baseZ + proj(0.02), frontZ - proj(0.58)), w * 0.86, 0.07, proj(0.09), true);
        box(g, ledOrTrim(), x0 + w * 0.09, y0 + h - 0.445, Math.max(baseZ + proj(0.06), frontZ - proj(0.5)), w * 0.82, 0.045, proj(0.06), true);
      }
      if (ch.mode === 'recessed') {
        box(g, darkMetal, x0 + w * 0.09, y0 + h - 0.2, baseZ - proj(0.24), w * 0.82, 0.07, proj(0.09), true);
        box(g, ledOrTrim(), x0 + w * 0.11, y0 + h - 0.185, baseZ - proj(0.16), w * 0.78, 0.045, proj(0.06), true);
      }
      // Cheek cap stones only where the chassis actually builds cheeks.
      if (ch.cheek) {
        for (const cx of [x0 - 0.08, x0 + w - 0.44]) {
          box(g, stoneLight, cx, ch.railTopY + 0.42, Math.max(baseZ - proj(0.05), frontZ - proj(0.55)), 0.52, 0.14, proj(0.55));
          box(g, trim, cx, ch.railTopY + 0.56, Math.max(baseZ + proj(0.02), frontZ - proj(0.14)), 0.52, 0.045, proj(0.07), true);
          sphere(g, trim, cx + 0.26, ch.railTopY + 0.72, Math.max(baseZ + proj(0.1), frontZ - proj(0.28)), 0.1);
        }
      }
      // Chunky handrail ON the real rail top + newel caps + shoe shadow.
      // Frame-box rail is inset; juliet rail tight to the doors.
      if (ch.mode !== 'curved') {
        const railX = ch.mode === 'frame-box' ? ch.deckX + 0.08 : x0 + 0.12;
        const railW = ch.mode === 'frame-box' ? ch.deckW - 0.16 : w - 0.24;
        box(g, stoneLight, railX - 0.05, ch.railTopY - 0.03, railZ - proj(0.17), railW + 0.1, 0.16, proj(0.34));
        box(g, trim, railX + railW * 0.03, ch.railTopY + 0.13, railZ - proj(0.05), railW * 0.94, 0.045, proj(0.1), true); // bronze inlay
        box(g, reveal, railX, ch.railY - 0.02, railZ - proj(0.13), railW, 0.13, proj(0.24), true); // shoe shadow
        box(g, trim, railX, ch.railY + 0.11, railZ + proj(0.06), railW, 0.045, proj(0.06), true); // shoe bead
        for (const nx of [railX + 0.06, railX + railW - 0.06]) {
          cyl(g, trim, nx, ch.railTopY + 0.1, railZ, 0.105, 0.2); // newel cap
          sphere(g, trim, nx, ch.railTopY + 0.38, railZ, 0.095); // finial
        }
      } else {
        for (const nx of [x0 + 0.14, x0 + w - 0.14]) {
          cyl(g, trim, nx, ch.railTopY + 0.08, railZ - 0.5 * ds, 0.105, 0.2);
          sphere(g, trim, nx, ch.railTopY + 0.36, railZ - 0.5 * ds, 0.095);
        }
        box(g, reveal, x0 + 0.12, ch.railY - 0.02, railZ - 0.55 * ds - proj(0.1), w - 0.24, 0.13, proj(0.22), true);
      }
      break;
    }
    case 'railing': {
      const railZ = baseZ + 0.16 + (el.projectionInches !== undefined ? Math.max(0, Math.min(8, el.projectionInches / 12)) : 0);
      // Frameless/wire/bamboo/chain-link have NO cap rail in reality —
      // premium adds only a chunky shoe channel + bronze bead + studs,
      // nothing above the rail top.
      const noCap = /frameless|wire|bamboo|chain-link/.test(el.kind);
      if (noCap) {
        box(g, darkMetal, x0 - 0.04, y0, railZ - proj(0.15), w + 0.08, 0.19, proj(0.3), true); // shoe channel
        box(g, trim, x0 - 0.04, y0 + 0.19, railZ + proj(0.08), w + 0.08, 0.045, proj(0.07), true); // shoe bead
        const n = clamp(Math.round(w / 2.2), 2, 6);
        for (let i = 0; i < n; i++)
          cyl(g, trim, x0 + (w * (i + 0.5)) / n, y0 + 0.19, railZ, 0.05, 0.07); // shoe studs
      } else {
        // Chunky stone handrail, bronze inlay, end newel posts + caps.
        box(g, stoneLight, x0 - 0.08, y0 + h - 0.04, railZ - proj(0.19), w + 0.16, 0.17, proj(0.38));
        box(g, trim, x0 + w * 0.02, y0 + h + 0.13, railZ - proj(0.06), w * 0.96, 0.045, proj(0.12), true);
        for (const px of [x0 - 0.03, x0 + w - 0.13]) {
          box(g, darkMetal, px, y0, railZ - proj(0.16), 0.16, h + 0.1, proj(0.32), true); // newel post
          cyl(g, trim, px + 0.08, y0 + h + 0.14, railZ, 0.11, 0.16);
          sphere(g, trim, px + 0.08, y0 + h + 0.38, railZ, 0.1);
        }
        box(g, reveal, x0, y0, railZ - proj(0.14), w, 0.15, proj(0.26), true); // shoe shadow
        box(g, trim, x0, y0 + 0.15, railZ + proj(0.07), w, 0.045, proj(0.07), true); // base bead
      }
      break;
    }
    case 'openwork-panel': {
      // Deep stone frame around the screen (holes untouched), shadow
      // reveal against the panel, bronze inlay on the stone face,
      // segmented coping on top, ledge sill below, chunky fixings.
      bandFrame(0, gap, reveal, baseZ + proj(0.1), proj(0.3));
      bandFrame(gap, P * 0.8, stone, baseZ - proj(0.05), proj(0.68));
      bandFrame(gap + 0.14, 0.07, trim, baseZ + proj(0.62), proj(0.07));
      coping(x0 - gap - P * 0.8 - 0.08, y0 + h + gap + P * 0.8 + 0.12, w + (gap + P * 0.8 + 0.08) * 2, baseZ - proj(0.08), proj(0.88));
      box(g, stone, x0 - gap - P * 0.8 - 0.08, y0 - gap - P * 0.8 - 0.22, baseZ - proj(0.06), w + (gap + P * 0.8 + 0.08) * 2, 0.2, proj(0.9)); // ledge
      box(g, trim, x0 - gap - P * 0.8 - 0.08, y0 - gap - P * 0.8 - 0.29, baseZ + proj(0.72), w + (gap + P * 0.8 + 0.08) * 2, 0.055, proj(0.07), true);
      fixings();
      break;
    }
    case 'panel': {
      // Shadow-gap frame + bronze inlay + segmented coping + fixings.
      // Identity panels (own frame/sconce/signage) keep their face:
      // bronze line + coping only, no second frame over them.
      const identity = /sconce|sign|frame|groove|fluted/.test(el.kind);
      if (!identity) bandFrame(0, 0.19, reveal, baseZ + proj(0.08), proj(0.34));
      bandFrame(identity ? 0.1 : 0.32, 0.07, trim, baseZ + proj(0.4), proj(0.08));
      coping(x0 - 0.42, y0 + h + 0.44, w + 0.84, baseZ - proj(0.06), proj(0.78));
      box(g, stone, x0 - 0.36, y0 - 0.46, baseZ - proj(0.05), w + 0.72, 0.18, proj(0.8)); // ledge
      box(g, trim, x0 - 0.36, y0 - 0.53, baseZ + proj(0.62), w + 0.72, 0.055, proj(0.07), true);
      fixings();
      break;
    }
    case 'roof': {
      // Set-back roof kinds sit behind the parapet — no floating coping
      // in front of the ridge; fascia shadow + LED cove only there.
      const setback = /sloped|gable|hip|skylight|barrel|dormer|setback|penthouse|terrace-roof/.test(el.kind);
      if (!setback) coping(x0 - P * 0.7, y0 + h - 0.08, w + P * 1.4, baseZ - proj(0.08), proj(0.95));
      box(g, reveal, x0, y0, baseZ + proj(0.06), w, 0.17, proj(0.3), true); // fascia shadow
      box(g, trim, x0, y0 + 0.17, baseZ + proj(0.3), w, 0.05, proj(0.07), true); // bronze fascia line
      if (/pergola|canopy|penthouse|chhatri/.test(el.kind)) {
        box(g, darkMetal, x0 + w * 0.08, y0 + 0.3, baseZ + proj(0.42), w * 0.84, 0.07, proj(0.09), true);
        box(g, ledOrTrim(), x0 + w * 0.1, y0 + 0.315, baseZ + proj(0.5), w * 0.8, 0.045, proj(0.06), true); // LED cove
      }
      break;
    }
    case 'column': {
      // Builder owns the fixed-inch order (plinth/bead/shaft/necking/
      // echinus/abacus) — premium adds bold bands PROUD of the shaft:
      // crown + plinth slabs wider than the builder's, bronze collars
      // clear of the capital/base zones, pilaster grooves on tall shafts.
      const round = /round/.test(el.kind);
      const shaftD = round ? w * 0.91 : clamp(b.depth, /pilaster/.test(el.kind) ? 0.08 : 0.2, 3);
      const bandZ = baseZ - proj(0.04), bandD = shaftD + proj(0.24);
      box(g, stoneLight, x0 - 0.17, y0 + h - 0.2, bandZ, w + 0.34, 0.2, bandD); // crown / abacus band
      box(g, trim, x0 - 0.17, y0 + h - 0.28, baseZ + shaftD + proj(0.1), w + 0.34, 0.055, proj(0.08), true);
      box(g, stone, x0 - 0.17, y0, bandZ, w + 0.34, 0.24, bandD); // plinth band
      box(g, trim, x0 - 0.17, y0 + 0.24, baseZ + shaftD + proj(0.1), w + 0.34, 0.055, proj(0.08), true);
      const collar = (cy: number) => {
        if (round) cyl(g, trim, x0 + w / 2, cy, baseZ + w / 2, w / 2 + proj(0.09), 0.15);
        else box(g, trim, x0 - 0.09, cy, bandZ, w + 0.18, 0.15, shaftD + proj(0.3), true);
        if (round) cyl(g, stoneLight, x0 + w / 2, cy + 0.15, baseZ + w / 2, w / 2 + proj(0.06), 0.12);
        else box(g, stoneLight, x0 - 0.07, cy + 0.15, bandZ, w + 0.14, 0.12, shaftD + proj(0.27));
      };
      collar(y0 + Math.min(1.45, h * 0.22)); // base collar, clear of builder bead
      collar(y0 + h - Math.min(1.75, h * 0.26)); // capital collar, clear of necking
      if (h >= 10) collar(y0 + h * 0.5 - 0.13); // mid collar on tall shafts
      if (!round && h >= 6.5 && w >= 0.85)
        for (const f of [0.3, 0.62])
          box(g, reveal, x0 + w * f, y0 + Math.min(1.9, h * 0.3), baseZ + shaftD - proj(0.02), 0.05, h - Math.min(3.9, h * 0.58), proj(0.07), true);
      break;
    }
    case 'structural': {
      if (/shutter|garage/.test(el.kind)) {
        // Header beam + side guides + bronze bottom bar + pull.
        box(g, stone, x0 - P * 0.7, y0 + h + gap, baseZ - proj(0.05), w + P * 1.4, headH, proj(0.68));
        cornice(x0 - P * 0.7, y0 + h + gap + headH, w + P * 1.4);
        for (const gx of [x0 - 0.16, x0 + w + 0.02]) {
          box(g, darkMetal, gx, y0, baseZ + proj(0.1), 0.14, h, proj(0.34), true);
          box(g, trim, gx + 0.035, y0 + 0.2, baseZ + proj(0.42), 0.07, h - 0.4, proj(0.06), true);
        }
        box(g, trim, x0 + w * 0.06, y0 + 0.14, zFace, w * 0.88, 0.09, proj(0.09), true); // bottom bar
        box(g, darkMetal, x0 + w / 2 - 0.3, y0 + h * 0.32, zFace, 0.6, 0.12, proj(0.1), true); // pull
      } else {
        coping(x0 - P * 0.6, y0 + h - 0.06, w + P * 1.2, baseZ - proj(0.06), proj(0.82));
        box(g, reveal, x0, y0, baseZ + proj(0.06), w, 0.16, proj(0.28), true);
        if (!/column|pier|pilaster|beam|post/.test(el.kind))
          box(g, trim, x0 + w * 0.05, y0 + h * 0.5, zFace, w * 0.9, 0.06, proj(0.07), true);
      }
      break;
    }
    case 'light': {
      // Detailed fixtures (X-beam washer, sconces, up-down) own their
      // identity — premium adds mounting bars + side glow strips around
      // them, never a panel over the fixture or its beam origins.
      const detailed = /x-beam|sconce|up-down|wall-light|bollard|lantern|pendant/.test(el.kind);
      if (detailed) {
        for (const by of [y0 - 0.13, y0 + h + 0.04]) {
          box(g, darkMetal, x0 - 0.18, by, baseZ + proj(0.02), w + 0.36, 0.1, proj(0.36), true); // mounting bar
          box(g, trim, x0 - 0.18, by + 0.025, baseZ + proj(0.36), w + 0.36, 0.05, proj(0.06), true);
        }
        for (const gx of [x0 - 0.13, x0 + w + 0.07])
          box(g, ledOrTrim(b.col2 || undefined), gx, y0 + h * 0.14, baseZ + proj(0.2), 0.06, h * 0.72, proj(0.08), true); // glow housing strips
        box(g, ledOrTrim(b.col2 || undefined), x0 + w * 0.12, y0 - 0.24, baseZ + proj(0.3), w * 0.76, 0.05, proj(0.06), true); // wash under fixture
      } else {
        // Plain strip/concealed kinds get a real glow housing: dark
        // channel frame, LED core, bronze end caps.
        bandFrame(0.06, 0.13, darkMetal, baseZ + proj(0.06), proj(0.36));
        box(g, opts.clay ? darkMetal : k.led(b.col2 || undefined), x0 + w * 0.16, y0 + h * 0.18, baseZ + proj(0.34), w * 0.68, h * 0.64, proj(0.1), true);
        box(g, trim, x0 - 0.24, y0 + h + 0.2, baseZ + proj(0.3), w + 0.48, 0.07, proj(0.14), true);
        box(g, trim, x0 - 0.24, y0 - 0.27, baseZ + proj(0.3), w + 0.48, 0.07, proj(0.14), true);
      }
      break;
    }
    case 'planter': {
      // Stone lip rim on the top front edge, bronze line, uplight glow
      // tucked under the lip, plinth band grounding the box.
      box(g, stoneLight, x0 - 0.1, y0 + h - 0.2, baseZ - proj(0.05), w + 0.2, 0.2, proj(0.92)); // lip
      box(g, trim, x0 - 0.1, y0 + h, baseZ + proj(0.74), w + 0.2, 0.045, proj(0.07), true);
      box(g, darkMetal, x0 + w * 0.06, y0 + h - 0.3, baseZ + proj(0.62), w * 0.88, 0.06, proj(0.08), true); // uplight channel
      box(g, ledOrTrim(), x0 + w * 0.08, y0 + h - 0.285, baseZ + proj(0.68), w * 0.84, 0.04, proj(0.05), true); // uplight strip
      box(g, reveal, x0 + w * 0.08, y0 + h - 0.42, baseZ + proj(0.1), w * 0.84, 0.08, proj(0.5), true); // soil shadow
      box(g, stone, x0 - 0.08, y0, baseZ - proj(0.04), w + 0.16, 0.24, proj(0.84)); // plinth
      box(g, trim, x0 - 0.08, y0 + 0.24, baseZ + proj(0.68), w + 0.16, 0.05, proj(0.07), true);
      for (const cx of [x0 - 0.06, x0 + w - 0.26])
        box(g, stone, cx, y0 + 0.3, baseZ + proj(0.3), 0.32, Math.max(0.2, h - 0.72), proj(0.52)); // corner blocks
      break;
    }
    case 'plant': {
      // No planter lip across a tree. Stone ground ring + bronze collar
      // + contact shadow only.
      box(g, reveal, x0 + w * 0.1, y0, baseZ + proj(0.08), w * 0.8, 0.06, proj(0.95), true);
      const r = clamp(w * 0.3, 0.16, 0.48) * (opts.depthOn ? 1 : 0.6);
      cyl(g, stone, x0 + w / 2, y0 + 0.03, baseZ + proj(0.55), r, 0.1);
      cyl(g, trim, x0 + w / 2, y0 + 0.13, baseZ + proj(0.55), r * 0.55, 0.07);
      break;
    }
    case 'compound': {
      // Segmented coping, bronze drip, plinth band + shadow gap, end caps.
      coping(x0 - 0.14, y0 + h - 0.06, w + 0.28, baseZ - proj(0.1), proj(1.0));
      box(g, stone, x0 - 0.08, y0, baseZ - proj(0.06), w + 0.16, 0.34, proj(0.92)); // plinth band
      box(g, trim, x0 - 0.08, y0 + 0.34, baseZ + proj(0.76), w + 0.16, 0.055, proj(0.07), true);
      box(g, reveal, x0, y0 + 0.46, baseZ + proj(0.5), w, 0.09, proj(0.16), true); // plinth shadow gap
      box(g, trim, x0 + w * 0.03, y0 + h * 0.58, baseZ + proj(0.52), w * 0.94, 0.05, proj(0.07), true); // bronze line
      for (const cx of [x0 - 0.2, x0 + w - 0.32]) {
        box(g, stone, cx, y0 + h - 0.5, baseZ - proj(0.12), 0.52, 0.56, proj(1.06)); // end pier cap block
        sphere(g, trim, cx + 0.26, y0 + h + 0.16, baseZ + proj(0.42), 0.1);
      }
      break;
    }
    case 'foreground': {
      // Chunky stone nosing, bronze edge, LED step lights on the riser,
      // end cheek blocks.
      box(g, stone, x0 - 0.12, y0, baseZ - proj(0.04), w + 0.24, 0.22, proj(0.95)); // nosing slab
      box(g, stoneLight, x0 - 0.16, y0 + 0.22, baseZ - proj(0.05), w + 0.32, 0.08, proj(1.02));
      box(g, trim, x0 - 0.12, y0 + 0.3, baseZ + proj(0.84), w + 0.24, 0.045, proj(0.07), true); // bronze nosing line
      const n = clamp(Math.round(w / 2.6), 2, 6);
      for (let i = 0; i < n; i++) {
        const cx = x0 + (w * (i + 0.5)) / n;
        box(g, darkMetal, cx - 0.13, y0 + 0.045, baseZ + proj(0.88), 0.26, 0.13, proj(0.06), true); // step-light housing
        box(g, ledOrTrim(), cx - 0.09, y0 + 0.075, baseZ + proj(0.93), 0.18, 0.07, proj(0.04), true); // step light
      }
      for (const cx of [x0 - 0.2, x0 + w - 0.14])
        box(g, stone, cx, y0, baseZ - proj(0.06), 0.34, 0.42, proj(1.0)); // cheek blocks
      break;
    }
    case 'sign': {
      // Dark backplate proud of the wall, bronze frame line, underglow.
      box(g, darkMetal, x0 - 0.14, y0 - 0.14, baseZ + proj(0.04), w + 0.28, h + 0.28, proj(0.2), true); // backplate
      bandFrame(0.16, 0.07, trim, baseZ + proj(0.22), proj(0.09));
      box(g, darkMetal, x0 - 0.2, y0 - 0.34, baseZ + proj(0.18), w + 0.4, 0.07, proj(0.16), true); // underglow channel
      box(g, ledOrTrim(b.accent || undefined), x0 + w * 0.06, y0 - 0.325, baseZ + proj(0.3), w * 0.88, 0.045, proj(0.06), true); // underglow
      box(g, trim, x0 - 0.2, y0 + h + 0.26, baseZ + proj(0.2), w + 0.4, 0.06, proj(0.12), true); // top bar
      fixings();
      break;
    }
    case 'silhouette':
      // Entourage/scale pieces: contact shadow only, never a frame.
      box(g, reveal, x0 + w * 0.06, y0, baseZ + proj(0.1), w * 0.88, 0.055, proj(1.05), true);
      box(g, reveal, x0 + w * 0.16, y0 + 0.055, baseZ + proj(0.3), w * 0.68, 0.04, proj(0.7), true);
      break;
    default:
      if (cls === 'object') {
        box(g, stone, x0 - 0.14, y0 - 0.04, baseZ - proj(0.04), w + 0.28, 0.2, proj(0.78)); // plinth slab
        box(g, trim, x0 - 0.14, y0 + 0.16, baseZ + proj(0.62), w + 0.28, 0.05, proj(0.07), true);
        box(g, reveal, x0, y0 + h - 0.14, baseZ + proj(0.2), w, 0.09, proj(0.24), true); // top shadow
        box(g, trim, x0 + w * 0.05, y0 + h - 0.05, zFace, w * 0.9, 0.06, proj(0.07), true);
        fixings();
      } else {
        portal(true);
      }
  }
  return count;
}
