/**
 * v17.91 Studio/old-3D parity overlay: serves user controls measured dead
 * in 3D for a kind (lib/parityNeeds) plus dynamic state/params for every
 * kind, with shared architectural trim geometry at the element front
 * plane. Only draws when the control is explicitly set, so untouched
 * presets and Premium previous look are unchanged. Exported scene clones
 * carry this geometry (GLB/SKP/OBJ parity).
 */
import type * as THREE from 'three';
import type { FacadeElement } from '../lib/elements';
import { clampDivisions, clampRecessDepthInches, supportsDivisionsKind } from '../lib/elements';
import { getMaterialSwatchById } from '../lib/colors';
import { getDynamicState, getDynamicStates } from '../lib/dynamicProps';
import {
  PARITY_ACCENT_3D, PARITY_ACCENT_3D_EXTRA, PARITY_DIVISIONS_3D, PARITY_MATERIAL_3D,
  PARITY_PRIMARY_3D,
  PARITY_PROJECTION_3D, PARITY_RECESS_3D, PARITY_SECONDARY_3D,
} from '../lib/parityNeeds';
import { grassTuft, shade, type DesignKit, type ElBox } from './designKit';
import type { ArchSurfaceKind } from './ArchPbrFactory';

const clamp = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, v));
const BOSS = new Set(['x-beam-wall-washer', 'voronoi-cnc-jali', 'circle-cutout-pilaster',
  'slotted-ladder-pier', 'niche-bar-parapet', 't-post-glass-rail',
  'scalloped-twin-arch-fascia', 'checkered-ramp-steps']);

function finishSurfaceKind(el: FacadeElement): ArchSurfaceKind {
  const f = el.materialFinish ?? '';
  if (f.includes('wood') || f === 'hpl-wood') return 'wood';
  if (f.includes('brick')) return 'brick';
  if (f === 'marble-white' || f === 'granite-black') return 'stucco';
  if (f === 'kota-stone') return 'paving';
  if (f.includes('stone') || f === 'travertine' || f === 'sandstone' || f === 'slate-grey') return 'stone';
  if (f.startsWith('glass')) return 'glass';
  if (f === 'charcoal' || f.includes('metal')) return 'metal';
  return 'stucco';
}

export function buildParityOverlay(
  k: DesignKit, g: THREE.Object3D, el: FacadeElement, b: ElBox, cat: string,
): void {
  const kind = String(el.kind);
  const { x0, y0, w, h, baseZ } = b;
  if (w < 0.15 || h < 0.15) return;
  // Front plane estimate per category (trim sits on the built face).
  const frontZ = cat === 'gates-compound'
    ? (b.compoundZ ?? baseZ + 12.6) + 0.55
    : cat === 'roof-terrace' ? baseZ - 0.82
    : cat === 'balconies' || cat === 'balcony-templates'
      ? baseZ + clamp(Math.max(b.depth, 3.2), 0.4, 6)
      : baseZ + clamp(b.depth, 0.12, 2.6);
  const capH = clamp(h * 0.055, 0.07, 0.34);
  const sillH = clamp(h * 0.045, 0.06, 0.3);
  const primary = b.col && b.col.toUpperCase() !== '#F3EDE0' ? b.col : '';
  const darkMat = k.mat('metal', '#2B2620', { roughness: 0.55, metalness: 0.4 });

  // Recess returns for projecting bays / skylight (explicit recess only).
  if (PARITY_RECESS_3D.has(kind) && el.recessDepthInches !== undefined) {
    const rec = clamp(clampRecessDepthInches(el.recessDepthInches) / 12, 0, 6);
    if (rec > 0.02) {
      const m = k.mat('stucco', b.col2 || b.wallHex || '#E8E0D0', { roughness: 0.92 });
      const t = clamp(Math.min(w, h) * 0.045, 0.06, 0.22);
      k.box(g, m, x0, y0, frontZ - rec, t, h, rec);
      k.box(g, m, x0 + w - t, y0, frontZ - rec, t, h, rec);
      k.box(g, m, x0, y0 + h - t, frontZ - rec, w, t, rec);
      k.box(g, m, x0, y0, frontZ - rec, w, t, rec);
    }
  }

  // Projection frame for kinds that never read b.depth (explicit only).
  if (PARITY_PROJECTION_3D.has(kind) && el.projectionInches !== undefined) {
    const proj = clamp(el.projectionInches / 12, 0.05, 8);
    const m = k.mat('stucco', primary || b.col2 || '#E8E0D0', { roughness: 0.85 });
    const z = baseZ + proj;
    const t = clamp(Math.min(w, h) * 0.05, 0.07, 0.26);
    k.box(g, m, x0, y0, baseZ, t, h, proj);
    k.box(g, m, x0 + w - t, y0, baseZ, t, h, proj);
    k.box(g, m, x0, y0 + h - capH, z - 0.12, w, capH, 0.24);
    k.box(g, m, x0, y0, z - 0.12, w, sillH, 0.24);
  }

  // Secondary reveal frame (explicit, base look — Premium Off included).
  if (PARITY_SECONDARY_3D.has(kind) && el.secondaryColor) {
    const m = k.mat('metal', el.secondaryColor, { roughness: 0.5, metalness: 0.3 });
    const t = clamp(Math.min(w, h) * 0.04, 0.05, 0.2);
    const inset = t * 1.4;
    k.box(g, m, x0 + inset, y0 + inset, frontZ, t, h - inset * 2, 0.09, true);
    k.box(g, m, x0 + w - inset - t, y0 + inset, frontZ, t, h - inset * 2, 0.09, true);
    k.box(g, m, x0 + inset, y0 + h - inset - t, frontZ, w - inset * 2, t, 0.09, true);
    k.box(g, m, x0 + inset, y0 + inset, frontZ, w - inset * 2, t, 0.09, true);
    // Diamond jaali secondary is the BACKGROUND behind the lattice in 2D;
    // premium-off 3D used to lose the navy entirely.
    if (kind === 'diamond-jaali-panel')
      k.box(g, k.mat('stucco', el.secondaryColor, { roughness: 0.92 }),
        x0 + 0.03, y0 + 0.03, frontZ - 0.34, w - 0.06, h - 0.06, 0.06, true);
  }

  // Accent trim (explicit): cap corners + sill strip.
  if ((PARITY_ACCENT_3D.has(kind) || PARITY_ACCENT_3D_EXTRA.has(kind)) && el.accentColor) {
    const m = k.mat('metal', el.accentColor, { roughness: 0.42, metalness: 0.55 });
    const cw = clamp(w * 0.09, 0.14, 0.7);
    k.box(g, m, x0, y0, frontZ, w, sillH * 0.7, 0.1, true);
    k.box(g, m, x0, y0 + h - capH, frontZ, cw, capH, 0.1, true);
    k.box(g, m, x0 + w - cw, y0 + h - capH, frontZ, cw, capH, 0.1, true);
  }

  // Primary handrail cap for glass railings (primary dead in 3D).
  if (PARITY_PRIMARY_3D.has(kind) && primary) {
    const m = k.mat('wood', primary, { roughness: 0.55 });
    k.box(g, m, x0, y0 + h - capH, frontZ - 0.06, w, capH, 0.22, true);
    k.box(g, m, x0, y0, frontZ - 0.06, w, sillH, 0.22, true);
  }

  // Divisions mullions (main-gate / vertical-bar gate).
  if (PARITY_DIVISIONS_3D.has(kind) && el.divisions !== undefined) {
    const n = clampDivisions(el.divisions);
    if (n > 1) {
      const m = k.mat('metal', primary || '#2B2620', { roughness: 0.5, metalness: 0.5 });
      const mw = clamp(w * 0.02, 0.05, 0.18);
      for (let i = 1; i < n; i++)
        k.box(g, m, x0 + (w * i) / n - mw / 2, y0 + 0.04, frontZ, mw, h - 0.08, 0.1, true);
    }
  }

  // Material finish (explicit): solid kinds get a finish panel; open /
  // glazed kinds get finish frame strips so holes stay see-through.
  if (PARITY_MATERIAL_3D.has(kind) && el.materialFinish) {
    const sw = getMaterialSwatchById(el.materialFinish);
    if (sw) {
      const surf = finishSurfaceKind(el);
      const m = k.mat(surf, sw.hex, { roughness: surf === 'glass' ? 0.15 : 0.8 });
      const openKind = /railing|jaali|louver|grille|gate|screen|mesh|pergola|plant|tree|shrub|light|lamp|sconce|window|door|glass|balcony/.test(kind);
      if (openKind) {
        k.box(g, m, x0, y0 + h - capH, frontZ, w, capH, 0.1, true);
        k.box(g, m, x0, y0, frontZ, w, sillH, 0.1, true);
        const t = clamp(Math.min(w, h) * 0.035, 0.05, 0.18);
        k.box(g, m, x0, y0, frontZ, t, h, 0.09, true);
        k.box(g, m, x0 + w - t, y0, frontZ, t, h, 0.09, true);
      } else {
        k.box(g, m, x0 + w * 0.03, y0 + h * 0.03, frontZ, w * 0.94, h * 0.94, 0.07, true);
      }
    }
  }

  /* ---- Dynamic params (explicit) ---- */
  const dp = el.dynamicParams ?? {};
  if (dp.density !== undefined && !BOSS.has(kind) && !supportsDivisionsKind(el.kind)) {
    const n = clamp(Math.round(dp.density), 1, 24);
    if (n > 1) {
      const m = k.mat('metal', primary || el.accentColor || '#2B2620', { roughness: 0.55, metalness: 0.4 });
      const bw = clamp(w / (n * 3.2), 0.03, 0.14);
      for (let i = 1; i < n; i++)
        k.box(g, m, x0 + (w * i) / n - bw / 2, y0 + h * 0.04, frontZ + 0.03, bw, h * 0.92, 0.06, true);
    }
  }
  const openness = dp.openness ?? 0;
  if (openness > 0) {
    const m = k.mat('glass', '#FFFFFF', { opacity: 0.1 + (openness / 100) * 0.3, roughness: 0.4 });
    k.box(g, m, x0, y0, frontZ + 0.05, w * (0.35 + (openness / 100) * 0.6), h, 0.04, true);
    k.bar(g, darkMat, x0, y0, x0 + w * (0.35 + (openness / 100) * 0.6), y0 + h, frontZ + 0.08, 0.05, 0.05);
  }
  const lit = dp.lit ?? 0;
  if (lit > 0) {
    k.box(g, k.led(el.accentColor || '#FFD98A'), x0 + w * 0.06, y0 + h - capH * 0.7,
      frontZ + 0.06, w * 0.88, Math.max(0.04, capH * 0.35 * (0.4 + lit / 100)), 0.05, true);
    const m = k.mat('glass', '#FFC857', { opacity: (lit / 100) * 0.28, roughness: 1 });
    k.box(g, m, x0, y0, frontZ + 0.04, w, h, 0.03, true);
  }
  const detail = dp.detail ?? -1;
  if (detail > 0) {
    const rows = Math.max(1, Math.round(detail / 20));
    const m = k.mat('metal', shade(primary || '#8A7A68', 0.8), { roughness: 0.7 });
    for (let i = 1; i <= rows; i++)
      k.box(g, m, x0 + w * 0.03, y0 + (h * i) / (rows + 1), frontZ + 0.04, w * 0.94, 0.035, 0.04, true);
  }

  /* ---- Dynamic visibility state (non-default) ---- */
  const state = getDynamicState(el);
  if (state !== getDynamicStates(el.kind)[0]) {
    if (state === 'Open' || state === 'Open screen') {
      const m = k.mat('glass', '#FFFFFF', { opacity: 0.32, roughness: 0.4 });
      k.box(g, m, x0, y0, frontZ + 0.05, w * 0.68, h, 0.04, true);
      k.bar(g, darkMat, x0, y0, x0 + w * 0.68, y0 + h, frontZ + 0.08, 0.05, 0.05);
    } else if (state === 'Curtains') {
      const m = k.mat('stucco', '#FFFFFF', { opacity: 0.55, roughness: 0.95 });
      for (let i = 0; i < 7; i++)
        k.box(g, m, x0 + (w * i) / 7, y0, frontZ - 0.06, w / 14, h, 0.04, true);
    } else if (state === 'Planted' || state === 'Full') {
      const n = clamp(Math.round(w / 1.4), 2, 8);
      for (let i = 0; i < n; i++)
        grassTuft(k, g, x0 + (w * (i + 0.5)) / n, y0, frontZ - 0.1,
          Math.min(w / n, 1.2) * 0.55, clamp(h * 0.22, 0.3, 1.6), 700 + i * 31, false);
    } else if (state === 'Trimmed') {
      const m = k.mat('glass', '#FFFFFF', { opacity: 0.35, roughness: 1 });
      k.box(g, m, x0, y0, frontZ + 0.04, w, h * 0.45, 0.03, true);
    } else if (state === 'Lit') {
      k.box(g, k.led(el.accentColor || '#FFD98A'), x0 + w * 0.06, y0 + h - capH * 0.7,
        frontZ + 0.06, w * 0.88, Math.max(0.05, capH * 0.4), 0.05, true);
      const m = k.mat('glass', '#FFC857', { opacity: 0.24, roughness: 1 });
      k.box(g, m, x0, y0, frontZ + 0.04, w, h, 0.03, true);
    } else if (state === 'Unlit') {
      const m = k.mat('glass', '#2B2620', { opacity: 0.3, roughness: 1 });
      k.box(g, m, x0, y0, frontZ + 0.04, w, h, 0.03, true);
    } else if (state === 'Accent') {
      const m = k.mat('metal', el.accentColor || '#D97706', { roughness: 0.45, metalness: 0.5 });
      const t = clamp(Math.min(w, h) * 0.035, 0.05, 0.18);
      k.box(g, m, x0 - t * 0.5, y0 - t * 0.5, frontZ, t, h + t, 0.09, true);
      k.box(g, m, x0 + w - t * 0.5, y0 - t * 0.5, frontZ, t, h + t, 0.09, true);
      k.box(g, m, x0 - t * 0.5, y0 + h - t * 0.5, frontZ, w + t, t, 0.09, true);
      k.box(g, m, x0 - t * 0.5, y0 - t * 0.5, frontZ, w + t, t, 0.09, true);
    } else if (state === 'Minimal') {
      const m = k.mat('glass', '#FFFFFF', { opacity: 0.45, roughness: 1 });
      k.box(g, m, x0, y0, frontZ + 0.04, w, h, 0.03, true);
    } else if (state === 'Closed') {
      const m = k.mat('metal', primary || '#2B2620', { roughness: 0.55, metalness: 0.4 });
      k.box(g, m, x0 + w / 2 - 0.035, y0, frontZ + 0.04, 0.07, h, 0.06, true);
    }
  }
}
