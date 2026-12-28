import * as THREE from 'three';
import type { FacadeElement } from '../lib/elements';
import { premiumClassOf } from '../lib/premiumLook';
import type { DesignKit, ElBox } from './designKit';

/**
 * Premium trim v17.79 — subtype-aware, not one rectangular frame for all.
 *
 * Premium and Depth are independent:
 *  - Premium On + Depth On: full projecting stone/bronze/hardware detail.
 *  - Premium On + Depth Off: same detail language compressed to a shallow
 *    relief (material/hardware still reads, AO/projection stays flat).
 *  - Premium Off: caller does not invoke this module at all.
 *
 * Every mark is edge hardware/trim. No backing plane is ever added, so
 * jaali, railing, gate, louver and mesh holes remain see-through.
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
  const a = Math.max(0.09, Math.min(0.3, Math.min(w, h) * 0.055));
  const proj = (v: number) => Math.max(0.035, v * depth);
  const zFace = baseZ + proj(0.34);
  const body = b.col || '#E8DFCE';
  // Neutral architectural stone: body colour only tints it, so a navy /
  // terracotta / green element no longer gets a saturated stone frame.
  const stoneHex = mixHex(body, '#F3EAD8', 0.72);
  const stone = k.mat('stone', stoneHex, { roughness: 0.78 });
  const stoneLight = k.mat('stone', mixHex(stoneHex, '#FFFFFF', 0.35), { roughness: 0.72 });
  const reveal = k.mat('stone', mixHex(b.col2 || '#2A3440', '#17120E', 0.35), { roughness: 0.9 });
  const trim = k.mat('metal', b.accent || '#B5895E', { roughness: 0.3, metalness: 0.85 });
  const darkMetal = k.mat('metal', mixHex(b.accent || '#3A3F46', '#171A1F', 0.55), { roughness: 0.42, metalness: 0.8 });

  const frame = (inset: number, mat: THREE.Material, t: number, z: number, d: number) => {
    box(g, mat, x0 - inset, y0 - inset, z, t, h + inset * 2, d, true);
    box(g, mat, x0 + w + inset - t, y0 - inset, z, t, h + inset * 2, d, true);
    box(g, mat, x0 - inset, y0 + h + inset - t, z, w + inset * 2, t, d, true);
    box(g, mat, x0 - inset, y0 - inset, z, w + inset * 2, t, d, true);
  };
  const architrave = (withSill = true, withHead = true) => {
    // Stepped legs/head only; interior and holes untouched.
    box(g, stone, x0 - a, y0 - a * 0.25, baseZ - 0.02, a, h + a * 1.25, proj(0.42));
    box(g, stone, x0 + w, y0 - a * 0.25, baseZ - 0.02, a, h + a * 1.25, proj(0.42));
    if (withHead) box(g, stone, x0 - a, y0 + h, baseZ - 0.02, w + a * 2, a, proj(0.42));
    box(g, reveal, x0 - 0.045, y0, zFace - proj(0.08), 0.045, h, proj(0.08), true);
    box(g, reveal, x0 + w, y0, zFace - proj(0.08), 0.045, h, proj(0.08), true);
    box(g, trim, x0 - a * 0.62, y0 + 0.04, zFace, 0.035, Math.max(0.1, h - 0.08), proj(0.05), true);
    box(g, trim, x0 + w + a * 0.62 - 0.035, y0 + 0.04, zFace, 0.035, Math.max(0.1, h - 0.08), proj(0.05), true);
    if (withHead) box(g, stoneLight, x0 - a * 1.25, y0 + h + a * 0.72, baseZ - 0.06, w + a * 2.5, a * 0.5, proj(0.58));
    if (withSill) {
      box(g, stone, x0 - a * 1.2, y0 - a * 0.72, baseZ - 0.05, w + a * 2.4, a * 0.58, proj(0.66));
      box(g, trim, x0 - a * 1.2, y0 - a * 0.2, baseZ + proj(0.58), w + a * 2.4, 0.035, proj(0.05), true);
    }
  };
  const hardware = () => {
    const kind = el.kind;
    if (/shutter|garage|compound|transom/.test(kind)) return;
    if (/sliding|slider|pocket/.test(kind)) { // recessed pull + track, no hinges
      box(g, darkMetal, x0 + w * 0.06, y0 + h - 0.12, zFace, w * 0.88, 0.06, proj(0.08), true);
      box(g, trim, x0 + w * 0.52, y0 + h * 0.42, zFace, 0.06, Math.max(0.4, h * 0.16), proj(0.08), true);
      return;
    }
    if (/double|french|foyer|bi-fold|bifold/.test(kind)) { // pair pulls at meeting stile
      for (const sx of [-0.16, 0.08]) box(g, trim, x0 + w / 2 + sx, y0 + h * 0.42, zFace, 0.07, Math.max(0.45, h * 0.18), proj(0.1), true);
      return;
    }
    box(g, trim, x0 + w - Math.max(0.2, w * 0.09), y0 + h * 0.43, zFace, 0.085, Math.max(0.45, h * 0.17), proj(0.1), true);
    cyl(g, trim, x0 + w - Math.max(0.2, w * 0.09) + 0.04, y0 + h * 0.43 - 0.07, zFace + proj(0.08), 0.07, 0.07);
    if (!/pivot/.test(kind)) for (const fy of [0.2, 0.8]) box(g, darkMetal, x0 + 0.04, y0 + h * fy, zFace, 0.15, Math.max(0.16, h * 0.055), proj(0.08), true);
  };
  const fixings = () => {
    for (const [fx, fy] of [[0.045, 0.06], [0.955, 0.06], [0.045, 0.94], [0.955, 0.94]] as const)
      cyl(g, trim, x0 + w * fx, y0 + h * fy - 0.045, zFace + proj(0.04), 0.045, 0.09);
  };

  switch (sub) {
    case 'arched-opening': {
      // True arched ring (outer arch with inner arch hole), not a rectangle.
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
      ring(a, stone, baseZ - 0.02, proj(0.4));
      ring(a * 0.45, trim, zFace - proj(0.05), proj(0.06));
      // Sill only for windows — never a bar across a door/gate threshold.
      if (category === 'windows' && !/pill-arch/.test(el.kind))
        box(g, stone, x0 - a * 1.2, y0 - a * 0.65, baseZ - 0.05, w + a * 2.4, a * 0.55, proj(0.62));
      if (category === 'doors' || category === 'gates-compound') hardware();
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
      ring(a, stone, baseZ - 0.02, proj(0.4));
      ring(a * 0.42, trim, zFace - proj(0.05), proj(0.06));
      box(g, stone, x0 - a, y0 - a * 0.8, baseZ - 0.04, w + a * 2, a * 0.5, proj(0.55));
      break;
    }
    case 'opening':
      architrave(true, true);
      break;
    case 'door':
      architrave(false, true);
      box(g, stone, x0 - a * 1.15, y0 - 0.09, baseZ - 0.04, w + a * 2.3, 0.11, proj(0.78)); // threshold
      box(g, trim, x0 - a * 1.15, y0 + 0.015, baseZ + proj(0.68), w + a * 2.3, 0.03, proj(0.05), true);
      hardware();
      break;
    case 'gate': {
      // Posts, track and hardware — no domestic architrave/cap over a gate.
      box(g, stone, x0 - a * 0.8, y0, baseZ - 0.03, a * 0.8, h, proj(0.5));
      box(g, stone, x0 + w, y0, baseZ - 0.03, a * 0.8, h, proj(0.5));
      box(g, stoneLight, x0 - a * 1.05, y0 + h, baseZ - 0.06, a * 1.3, a * 0.55, proj(0.66));
      box(g, stoneLight, x0 + w - a * 0.25, y0 + h, baseZ - 0.06, a * 1.3, a * 0.55, proj(0.66));
      box(g, darkMetal, x0, y0 + 0.02, zFace, w, 0.07, proj(0.09), true); // bottom track
      box(g, trim, x0, y0 + h - 0.07, zFace, w, 0.045, proj(0.06), true);
      hardware();
      break;
    }
    case 'balcony': {
      const curved = /curved|rounded|corner|wrap/.test(el.kind);
      const projDepth = Math.max(1.2, Math.min(6, Math.max(b.depth, 3.2)));
      const frontZ = baseZ + projDepth;
      const railTopY = y0 + 0.48 + Math.max(2.4, Math.min(3.6, h * 0.36));
      // Slab nosing + bronze drip AT the slab front, soffit LED under the
      // top slab front, cheeks along the projection, cap on the real rail.
      if (curved) {
        const seg = 9;
        for (let i = 0; i < seg; i++) {
          const t0 = i / seg, t1 = (i + 1) / seg;
          const px = (t: number) => x0 + w * t;
          const pz = frontZ - 0.55 + Math.sin(t0 * Math.PI) * 0.5;
          const pz1 = frontZ - 0.55 + Math.sin(t1 * Math.PI) * 0.5;
          bar(g, stone, px(t0), y0 + 0.08, px(t1), y0 + 0.08, Math.min(pz, pz1), 0.16, proj(0.3));
        }
      } else {
        box(g, stone, x0 - a * 0.7, y0, frontZ - proj(0.95), w + a * 1.4, 0.18, proj(0.95));
        box(g, trim, x0 - a * 0.7, y0 + 0.16, frontZ - proj(0.09), w + a * 1.4, 0.04, proj(0.06), true);
      }
      if (!opts.clay) box(g, k.led(), x0 + w * 0.08, y0 + h - 0.16, frontZ - proj(0.55), w * 0.84, 0.045, proj(0.07), true);
      // v17.84 cheeks only where the kind already has them — full-height
      // stone cheeks floated/overshot on juliet/recessed/pergola/curved
      // and erased variant identity.
      if (!/juliet|recessed|pergola|curved|rounded|corner|wrap|terrace|swing|frame-box/.test(el.kind)) {
        box(g, stone, x0 - a * 0.55, y0, frontZ - proj(projDepth), a * 0.55, h, proj(projDepth));
        box(g, stone, x0 + w, y0, frontZ - proj(projDepth), a * 0.55, h, proj(projDepth));
      }
      box(g, trim, x0 - a * 0.4, railTopY - 0.04, frontZ - 0.22, w + a * 0.8, 0.075, proj(0.12), true); // handrail cap on real rail
      box(g, reveal, x0, y0 + 0.2, frontZ - 0.2, w, 0.07, proj(0.08), true); // shoe shadow at rail base
      break;
    }
    case 'railing': {
      const railZ = baseZ + 0.16 + (el.projectionInches !== undefined ? Math.max(0, Math.min(8, el.projectionInches / 12)) : 0);
      box(g, trim, x0 - 0.06, y0 + h - 0.045, railZ - 0.06, w + 0.12, 0.09, proj(0.16), true);
      box(g, stoneLight, x0 - 0.06, y0 + h + 0.045, railZ - 0.06, w + 0.12, 0.035, proj(0.16), true);
      box(g, reveal, x0, y0, railZ - 0.1, w, 0.1, proj(0.12), true);
      if (!/frameless|wire|bamboo|chain-link/.test(el.kind))
        for (const fx of [0.02, 0.98]) cyl(g, trim, x0 + w * fx, y0 + h + 0.06, railZ, 0.055, 0.09);
      break;
    }
    case 'openwork-panel':
      frame(a * 0.55, reveal, Math.max(0.055, a * 0.42), zFace - proj(0.1), proj(0.16));
      frame(a * 0.18, trim, 0.035, zFace, proj(0.06));
      fixings();
      break;
    case 'panel':
      frame(a * 0.7, reveal, Math.max(0.06, a * 0.45), baseZ + proj(0.1), proj(0.22));
      frame(a * 0.22, trim, 0.035, zFace, proj(0.06));
      box(g, stoneLight, x0 - a * 0.7, y0 + h + a * 0.25, baseZ, w + a * 1.4, a * 0.42, proj(0.42));
      fixings();
      break;
    case 'roof':
      // v17.84 set-back roof kinds sit behind the parapet; premium coping
      // floated in front of the ridge. Coping only on front-plane roofs.
      if (!/sloped|gable|hip|skylight|barrel|dormer/.test(el.kind)) {
        box(g, stone, x0 - a * 0.9, y0 + h - a * 0.2, baseZ - 0.05, w + a * 1.8, a * 0.62, proj(0.72)); // coping
        box(g, trim, x0 - a * 0.9, y0 + h - a * 0.28, baseZ + proj(0.62), w + a * 1.8, 0.04, proj(0.06), true); // drip bead
      }
      box(g, reveal, x0, y0, zFace - proj(0.06), w, 0.09, proj(0.1), true); // fascia shadow
      if (!opts.clay && /pergola|canopy|penthouse|chhatri/.test(el.kind))
        box(g, k.led(), x0 + w * 0.1, y0 + 0.12, baseZ + proj(0.4), w * 0.8, 0.04, proj(0.06), true);
      break;
    case 'column':
      // v17.84 builder owns fixed-inch orders now; premium adds only a
      // bead line under the abacus + plinth drip (no double capital/base,
      // no centre groove over the shaft).
      box(g, trim, x0 - a * 0.4, y0 + h - 0.56, zFace, w + a * 0.8, 0.04, proj(0.07), true);
      box(g, reveal, x0 - a * 0.4, y0 + 0.78, zFace, w + a * 0.8, 0.04, proj(0.06), true);
      break;
    case 'structural':
      box(g, stoneLight, x0 - a * 0.6, y0 + h - a * 0.3, baseZ - 0.03, w + a * 1.2, a * 0.5, proj(0.55));
      box(g, reveal, x0, y0, zFace - proj(0.05), w, 0.08, proj(0.09), true);
      box(g, trim, x0 + w * 0.06, y0 + h * 0.5, zFace, w * 0.88, 0.035, proj(0.05), true);
      break;
    case 'light': {
      // v17.84 detailed fixtures (X-beam washer, sconces, up-down) own
      // their identity — a dark panel over them destroyed the fixture
      // and beam origins. Panel only for plain strip/concealed kinds.
      const detailed = /x-beam|sconce|up-down|wall-light|bollard|lantern|pendant/.test(el.kind);
      if (!detailed) {
        box(g, darkMetal, x0 + w * 0.18, y0 + h * 0.12, zFace - proj(0.12), w * 0.64, h * 0.76, proj(0.24), true);
        if (!opts.clay) box(g, k.led(b.col2 || undefined), x0 + w * 0.3, y0 + h * 0.3, zFace + proj(0.1), w * 0.4, h * 0.4, proj(0.06), true);
      }
      box(g, trim, x0 + w * 0.12, y0 + h * 0.88, zFace, w * 0.76, 0.045, proj(0.1), true);
      box(g, trim, x0 + w * 0.12, y0 + h * 0.06, zFace, w * 0.76, 0.045, proj(0.1), true);
      break;
    }
    case 'planter':
      box(g, stone, x0 + w * 0.04, y0, baseZ, w * 0.92, 0.17, proj(0.58));
      box(g, trim, x0 + w * 0.04, y0 + 0.17, baseZ + proj(0.52), w * 0.92, 0.04, proj(0.06), true);
      box(g, reveal, x0 + w * 0.1, y0 + 0.21, baseZ + proj(0.12), w * 0.8, 0.05, proj(0.34), true); // soil shadow
      break;
    case 'plant':
      // No planter lip across a tree. Trunk collar + ground contact ring.
      box(g, reveal, x0 + w * 0.22, y0, baseZ + proj(0.08), w * 0.56, 0.06, proj(0.5), true);
      cyl(g, trim, x0 + w / 2, y0 + 0.06, baseZ + proj(0.32), Math.max(0.07, Math.min(0.16, w * 0.07)) * (opts.depthOn ? 1 : 0.55), 0.06);
      break;
    case 'compound':
      box(g, stone, x0 - a * 0.6, y0 + h - a * 0.35, baseZ - 0.04, w + a * 1.2, a * 0.62, proj(0.85)); // coping
      box(g, trim, x0 - a * 0.6, y0 + h - a * 0.45, baseZ + proj(0.76), w + a * 1.2, 0.04, proj(0.06), true);
      box(g, reveal, x0, y0 + 0.12, zFace, w, 0.09, proj(0.1), true); // plinth shadow gap
      break;
    case 'foreground':
      box(g, stone, x0 - a * 0.5, y0, baseZ, w + a, 0.13, proj(0.7));
      box(g, trim, x0 - a * 0.5, y0 + 0.13, baseZ + proj(0.62), w + a, 0.04, proj(0.06), true);
      box(g, reveal, x0 + w * 0.08, y0 + 0.2, zFace, w * 0.84, 0.035, proj(0.05), true);
      break;
    case 'sign':
      frame(a * 0.45, darkMetal, Math.max(0.05, a * 0.4), zFace - proj(0.08), proj(0.16));
      if (!opts.clay) box(g, k.led(b.accent || undefined), x0 + w * 0.08, y0 + h * 0.08, zFace + proj(0.06), w * 0.84, 0.04, proj(0.05), true);
      fixings();
      break;
    case 'silhouette':
      // Entourage/scale pieces: contact shadow only, never a frame.
      box(g, reveal, x0 + w * 0.08, y0, baseZ + proj(0.2), w * 0.84, 0.045, proj(0.3), true);
      break;
    default:
      if (cls === 'object') {
        box(g, stone, x0 - a * 0.45, y0 - 0.05, baseZ, w + a * 0.9, 0.12, proj(0.5));
        box(g, trim, x0 + w * 0.06, y0 + h - 0.06, zFace, w * 0.88, 0.04, proj(0.06), true);
        fixings();
      } else {
        architrave(true, true);
      }
  }
  return count;
}
