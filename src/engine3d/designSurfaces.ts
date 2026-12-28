import * as THREE from 'three';
import type { FacadeElement } from '../lib/elements';
import { grassTuft, rnd, shade, type DesignKit, type ElBox } from './designKit';
import { TOUCH_TIER, UNIT_BEVEL_BOX, UNIT_CYLINDER, UNIT_SHARP_BOX, UNIT_SPHERE, type ArchSurfaceKind } from './ArchPbrFactory';
import { getLibraryMaterial } from '../lib/materialLibrary';
import { buildBossDesign } from './designBossGrammar';

/**
 * Studio 3D surface design: cladding & panels, roof & terrace, structural
 * projections. Every listed kind gets designed geometry (joints, slats,
 * lattice air-gaps, layered bands, prisms) — never a plain generic box.
 * Coordinates are feet; b.baseZ is the front wall face (+z outward), so
 * cladding/structural project +z from it while roof elements are anchored
 * BACK on the terrace: front face at baseZ - setback, body extending -z.
 * Primary colour (incl. pure white #FFFFFF) is honoured as c.c1; kind
 * defaults only apply when c.c1 is empty. Cladding is cut around
 * k.openings analytically (windows, doors and ALL balcony kinds the
 * engine passes as peer openings) so glass/balconies behind it stay
 * see-through. Deep cladding projection becomes a bracketed standoff
 * screen, never a solid multi-foot slab.
 */

const CLADDING = [
  'cladding-panel', 'jaali-screen', 'decorative-panel', 'leaf-jaali-screen', 'hpl-wood-plank-wall',
  'travertine-stone-panel', 'exposed-brick-panel', 'random-rubble-stone-panel', 'wpc-wood-panel',
  'acp-panel', 'cement-texture-panel', 'vertical-groove-panel', 'horizontal-slat-panel',
  'tile-cladding-panel', 'terracotta-panel', 'metal-mesh-panel', 'fluted-stone-panel',
  'stacked-stone-panel', 'brick-jaali-panel', 'marble-panel', 'granite-panel', 'horizontal-groove',
  'thin-lines', 'slim-strip', 'parallel-strips', 'slotted-accent-strip', 'sandstone-panel',
  'kota-stone-panel', 'laminate-panel', 'concrete-board-panel', 'shingle-panel',
  'sandstone-jaali-panel', 'diamond-jaali-panel', 'wood-plank-cladding', 'wood-slat-slit-screen',
  'charcoal-grid-panel', 'entrance-wood-sconce-panel', 'perforated-metal-screen',
  'timber-louver-shutters', 'geometric-laser-screen', 'timber-oculus-slat-screen', 'angled-bifold-shutters', 'voronoi-cnc-jali',
];
const ROOF = [
  'staircase-mumty', 'overhead-water-tank', 'roof-pergola-canopy', 'staircase-mumty-room',
  'overhead-water-tank-stand', 'sloped-tile-roof', 'lift-headroom', 'skylight', 'solar-panel',
  'gable-roof-section', 'hip-roof-section', 'roof-terrace-planter', 'solar-water-heater',
  'roof-access-hatch', 'chimney', 'roof-vent', 'terrace-shade-sail', 'roof-garden-bed',
  'terrace-pergola-roof', 'sloped-canopy-roof',
];
const STRUCTURAL = [
  'horizontal-band', 'cornice', 'vertical-fin', 'decorative-rafters', 'pergola', 'plinth-steps',
  'square-column', 'round-column', 'arch', 'drop-wall', 'wall-base-mass', 'c-channel-box-band',
  'cantilever-slab-leds', 'vertical-ms-louver-fins', 'sunshade-chajja', 'beam-projection',
  'pilaster', 'column-capital', 'plinth-band', 'corner-pillar-groove', 'cantilever-slab-projection',
  'drop-beam', 'architrave-band', 'stone-quoin-corner', 'continuous-lintel-band',
  'corner-column-cladding', 'stepped-parapet-band', 'stone-pillar-band', 'corbel', 'corbel-row',
  'dentil-cornice', 'cove-cornice', 'external-staircase', 'cantilever-soffit-slab',
  'side-return-wall', 'curved-rcc-c-frame', 'interlocking-l-frame-band',
  'circle-cutout-pilaster', 'slotted-ladder-pier', 'scalloped-twin-arch-fascia',
];

export const SURFACE_KINDS_HANDLED: string[] = [...CLADDING, ...ROOF, ...STRUCTURAL];

type S = ArchSurfaceKind;
interface C {
  k: DesignKit; g: THREE.Group; el: FacadeElement; b: ElBox;
  x: number; y: number; w: number; h: number; z: number; d: number;
  /** v17.90 terrace slab top (roof bodies/posts extend down to it). */
  floorY?: number;
  c1: string; c2: string; ac: string; fin?: S;
}

const clamp = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, v));
const capN = (v: number, lo: number, hi: number) => Math.round(clamp(v, lo, hi));

function finishSurface(el: FacadeElement): S | undefined {
  const f = el.materialFinish;
  if (!f) return undefined;
  if (f.includes('wood') || f === 'hpl-wood') return 'wood';
  if (f.includes('brick')) return 'brick'; // incl. whitewash/white brick
  // Marble/granite/kota are polished fine-grain stone: the coursed 'stone'
  // texture put ashlar joints across them. Fine stucco grain + the marble
  // vein geometry reads as the old 3D marble/granite instead.
  if (f === 'marble-white' || f === 'granite-black') return 'stucco';
  if (f === 'kota-stone') return 'paving'; // kota slabs, as old kota texture
  if (f.includes('stone') || f === 'travertine' || f === 'sandstone' || f === 'slate-grey') return 'stone';
  if (f === 'cement-grey') return 'stucco'; // old cement -> plaster, no formwork cross
  if (f.startsWith('glass')) return 'glass';
  if (f === 'charcoal' || f === 'graphite') return 'metal';
  return 'stucco'; // terracotta plaster, paints, sage/sky: fine grain
}

/** PBR pack mapping (Zeeshan upload 25 Dec 2026, adapted): main surfaces
 *  resolve to a Material Library tile so Studio 3D uses the SAME pattern
 *  as the 2D elevation and old 3D, projected in feet by the factory
 *  (courses continuous across openings). Repeat below is the export
 *  fallback (GLB/SKP carry texture repeat, not the shader). Geometry,
 *  joints and the closed C-frame are unchanged from v17.59. */
const byFinish: Record<string,string> = {
  'wood-teak':'wood-teak-plank', 'wood-walnut':'wood-walnut-plank',
  'marble-white':'marble-white', 'granite-black':'granite-black',
  travertine:'stone-travertine', 'kota-stone':'paving-kota',
  'cement-grey':'concrete-cement-texture', sandstone:'stone-sandstone',
  'slate-grey':'stone-slate-stack', 'hpl-wood':'wood-hpl-veneer',
  'exposed-brick':'brick-red', 'whitewash-brick':'brick-whitewash',
};
const byPanel: Record<string,string> = {
  'marble-panel':'marble-white', 'granite-panel':'granite-black',
  'travertine-stone-panel':'stone-travertine', 'kota-stone-panel':'paving-kota',
  'random-rubble-stone-panel':'stone-laterite-rubble', 'exposed-brick-panel':'brick-red',
  'wpc-wood-panel':'wood-hpl-veneer', 'fluted-stone-panel':'stone-fluted',
  'stacked-stone-panel':'stone-slate-stack', 'sandstone-panel':'stone-sandstone',
};
const byKind: Partial<Record<S,string>> = {
  wood:'wood-teak-plank', paving:'paving-granite-slab', stone:'stone-laterite-rubble',
  brick:'brick-red', stucco:'plaster-ivory-stucco', concrete:'concrete-fair-face',
};
const M = (c: C, s: S, hex: string, o?: { rx?: number; ry?: number; w?: number; h?: number; tile?: number; rough?: number; metal?: number; main?: boolean }) => {
  const kind = o?.main && c.fin ? c.fin : s;
  const finish = c.el.materialFinish ?? '';
  const id = o?.main && c.fin ? byFinish[finish] ?? getLibraryMaterial(finish)?.id
    : o?.main ? byPanel[c.b.kind] : undefined;
  const tile = getLibraryMaterial(id ?? byKind[kind]);
  const fallback = o?.tile ?? (kind==='metal' ? 4 : 8);
  return c.k.mat(kind, hex, {
    libraryId: tile?.id,
    repeatX: o?.rx ?? clamp((o?.w ?? c.w) / (tile?.tileWidthFt ?? fallback), 0.12, 32),
    repeatY: o?.ry ?? clamp((o?.h ?? c.h) / (tile?.tileHeightFt ?? fallback), 0.12, 32),
    roughness: o?.rough ?? (id ? tile?.roughness : undefined), metalness: o?.metal,
  });
};
const dark = (c: C, hex?: string) => M(c, 'stucco', shade(hex || c.c1 || '#8A7A66', 0.42), { rough: 0.95 });
const B = (c: C, m: THREE.Material, x: number, y: number, z: number, w: number, h: number, d: number, sharp = false) =>
  c.k.box(c.g, m, x, y, z, Math.max(0.02, w), Math.max(0.02, h), Math.max(0.02, d), sharp);
/** v17.86 stone shade via instanceColor: ONE shared material for every
 *  stone (was a unique material per stone, defeating batching); the
 *  batcher sets instanceColor from __instanceTint and export expansion
 *  bakes it back into a cloned material colour. */
const TB = (c: C, m: THREE.Material, tint: number, x: number, y: number, z: number, w: number, h: number, d: number) => {
  const mesh = new THREE.Mesh(UNIT_BEVEL_BOX, m);
  mesh.scale.set(Math.max(0.02, w), Math.max(0.02, h), Math.max(0.02, d));
  mesh.position.set(x + w / 2, y + h / 2, z + d / 2);
  mesh.userData.__instanceTint = tint;
  mesh.castShadow = true; mesh.receiveShadow = true; c.g.add(mesh);
};

/** Rotated box from the shared unit geometry (tilts, bifold leaves, stringers). */
function RB(c: C, m: THREE.Material, cx: number, cy: number, cz: number, w: number, h: number, d: number, rx = 0, ry = 0, rz = 0) {
  const mesh = new THREE.Mesh(UNIT_SHARP_BOX, m);
  mesh.scale.set(Math.max(0.02, w), Math.max(0.02, h), Math.max(0.02, d));
  mesh.position.set(cx, cy, cz); mesh.rotation.set(rx, ry, rz);
  mesh.castShadow = true; mesh.receiveShadow = true; c.g.add(mesh);
}
/** Rotated cylinder from the shared unit geometry (horizontal tanks, ridges). */
function RC(c: C, m: THREE.Material, cx: number, cy: number, cz: number, r: number, len: number, rx = 0, ry = 0, rz = 0) {
  const mesh = new THREE.Mesh(UNIT_CYLINDER, m);
  mesh.scale.set(r, len, r); mesh.position.set(cx, cy, cz); mesh.rotation.set(rx, ry, rz);
  mesh.castShadow = true; mesh.receiveShadow = true; c.g.add(mesh);
}

/** Perimeter frame standing proud of the slab face. */
function roundedRectShape(x:number,y:number,w:number,h:number,r:number){
 const sh=new THREE.Shape(),rr=Math.min(r,w/2,h/2);
 sh.moveTo(x+rr,y);sh.lineTo(x+w-rr,y);sh.absarc(x+w-rr,y+rr,rr,-Math.PI/2,0,false);
 sh.lineTo(x+w,y+h-rr);sh.absarc(x+w-rr,y+h-rr,rr,0,Math.PI/2,false);
 sh.lineTo(x+rr,y+h);sh.absarc(x+rr,y+h-rr,rr,Math.PI/2,Math.PI,false);
 sh.lineTo(x,y+rr);sh.absarc(x+rr,y+rr,rr,Math.PI,Math.PI*1.5,false);return sh;}
function frame(c: C, m: THREE.Material, inset: number, t: number, dep: number, zOff = 0) {
  const { x, y, w, h, z } = c; const zz = z + zOff;
  cutSlab(c, m, x + inset, y + h - inset - t, zz, w - inset * 2, t, dep);
  cutSlab(c, m, x + inset, y + inset, zz, w - inset * 2, t, dep);
  cutSlab(c, m, x + inset, y + inset, zz, t, h - inset * 2, dep);
  cutSlab(c, m, x + w - inset - t, y + inset, zz, t, h - inset * 2, dep);
}

/** Real recessed joint grooves: thin dark geometry sitting in the slab face. */
function joints(c: C, hex: string, stepX: number, stepY: number, zFace: number) {
  const m = dark(c, hex); const t = 0.035;
  const ops = c.k.openings ?? [];
  if (stepX > 0) {
    const n = capN(c.w / stepX, 0, 24);
    for (let i = 1; i < n; i++) {
      const jx = c.x + (c.w * i) / n;
      const holes = ops.filter((r) => jx > r.x0 - 0.05 && jx < r.x1 + 0.05).map((r) => [r.y0, r.y1] as const);
      for (const [sy0, sy1] of subtractSpans(c.y + 0.03, c.y + c.h - 0.03, holes))
        B(c, m, jx - t / 2, sy0, zFace - 0.02, t, sy1 - sy0, 0.035, true);
    }
  }
  if (stepY > 0) {
    const n = capN(c.h / stepY, 0, 24);
    for (let i = 1; i < n; i++) {
      const jy = c.y + (c.h * i) / n;
      const holes = ops.filter((r) => jy > r.y0 - 0.05 && jy < r.y1 + 0.05).map((r) => [r.x0, r.x1] as const);
      for (const [sx0, sx1] of subtractSpans(c.x + 0.03, c.x + c.w - 0.03, holes))
        B(c, m, sx0, jy - t / 2, zFace - 0.02, sx1 - sx0, t, 0.035, true);
    }
  }
}


/** Slab split around overlapping window/door openings (analytic cutouts,
 * Gemini Part 3 idea) so cladding never covers glass. Y-band decomposition. */
function cutSlab(c: C, m: THREE.Material, x: number, y: number, z: number, w: number, h: number, d: number, sharp = false) {
  const rects = (c.k.openings ?? []).filter((r) => r.x1 > x + 0.02 && r.x0 < x + w - 0.02 && r.y1 > y + 0.02 && r.y0 < y + h - 0.02);
  if (!rects.length) { B(c, m, x, y, z, w, h, d, sharp); return; }
  const ys = [...new Set([y, y + h, ...rects.flatMap((r) => [Math.max(y, r.y0), Math.min(y + h, r.y1)])])].sort((a, b) => a - b);
  for (let i = 0; i < ys.length - 1; i++) {
    const ya = ys[i], yb = ys[i + 1]; if (yb - ya < 0.02) continue;
    const covered = rects.filter((r) => r.y0 <= ya + 0.02 && r.y1 >= yb - 0.02)
      .map((r) => [Math.max(x, r.x0), Math.min(x + w, r.x1)] as const).sort((a, b) => a[0] - b[0]);
    let cx = x;
    for (const [rx0, rx1] of covered) { if (rx0 > cx + 0.02) B(c, m, cx, ya, z, rx0 - cx, yb - ya, d, sharp); cx = Math.max(cx, rx1); }
    if (x + w > cx + 0.02) B(c, m, cx, ya, z, x + w - cx, yb - ya, d, sharp);
  }
}
/** Split a 1D span [a,b] around hole spans. */
function subtractSpans(a: number, b: number, holes: readonly (readonly [number, number])[]): [number, number][] {
  let segs: [number, number][] = [[a, b]];
  for (const [h0, h1] of holes) {
    const next: [number, number][] = [];
    for (const [s0, s1] of segs) {
      if (h1 <= s0 || h0 >= s1) { next.push([s0, s1]); continue; }
      if (h0 > s0) next.push([s0, h0]);
      if (h1 < s1) next.push([h1, s1]);
    }
    segs = next;
  }
  return segs.filter(([s0, s1]) => s1 - s0 > 0.04);
}

/** True when point (expanded by pad) lies inside a window/door opening. */
const inOpening = (c: C, x: number, y: number, pad = 0) =>
  (c.k.openings ?? []).some((r) => x > r.x0 - pad && x < r.x1 + pad && y > r.y0 - pad && y < r.y1 + pad);
/** Opening hole spans on Y for a vertical member spanning x..x+w. */
const holesY = (c: C, x: number, w: number) =>
  (c.k.openings ?? []).filter((r) => x + w > r.x0 && x < r.x1).map((r) => [r.y0, r.y1] as const);
/** Opening hole spans on X for a horizontal member spanning y..y+h. */
const holesX = (c: C, y: number, h: number) =>
  (c.k.openings ?? []).filter((r) => y + h > r.y0 && y < r.y1).map((r) => [r.x0, r.x1] as const);
/** User divisions (1..6) when set, else the kind fallback. */
const div = (c: C, fallback: number) =>
  c.el.divisions ? capN(c.el.divisions, 1, 12) : fallback;
/** Which building corner a corner kind wraps. Precedence: the scene
 *  cornerSide (engine passes it on the kit) wins, then the element's own
 *  side, then placement (a piece at the left plot edge wraps left). */
const cornerAt = (c: C): 'left' | 'right' => {
  const scene = (c.k as DesignKit & { cornerSide?: 'left' | 'right' }).cornerSide;
  if (scene === 'left' || scene === 'right') return scene;
  if (c.el.side === 'left' || c.el.side === 'right') return c.el.side;
  return c.el.xInches < 24 ? 'left' : 'right';
};

/** Diagonal bar split around openings (segment clipped vs each rect). */
function barCut(c: C, m: THREE.Material, x1: number, y1: number, x2: number, y2: number, z: number, t = 0.07, d = 0.1) {
  let spans: [number, number][] = [[0, 1]];
  const dx = x2 - x1, dy = y2 - y1, pad = t / 2;
  for (const r of c.k.openings ?? []) {
    let lo = 0, hi = 1, ok = true;
    const clip = (p: number, q: number) => {
      if (Math.abs(p) < 1e-9) { if (q < 0) ok = false; return; }
      const u = q / p;
      if (p < 0) lo = Math.max(lo, u); else hi = Math.min(hi, u);
    };
    clip(-dx, x1 - (r.x0 - pad)); clip(dx, (r.x1 + pad) - x1);
    clip(-dy, y1 - (r.y0 - pad)); clip(dy, (r.y1 + pad) - y1);
    if (!ok || hi <= lo) continue;
    const next: [number, number][] = [];
    for (const [a, b] of spans) {
      if (hi <= a || lo >= b) { next.push([a, b]); continue; }
      if (lo > a) next.push([a, lo]);
      if (hi < b) next.push([hi, b]);
    }
    spans = next;
  }
  for (const [a, b] of spans)
    if ((b - a) * Math.hypot(dx, dy) > 0.05)
      c.k.bar(c.g, m, x1 + dx * a, y1 + dy * a, x1 + dx * b, y1 + dy * b, z, t, d);
}

/** See-through lattice (frame + bars, NO solid backing) cut around
 *  openings. Local replacement for designKit lattice(), which crossed glass. */
function latticeCut(c: C, m: THREE.Material, z: number, dep: number,
  pattern: 'diamond' | 'grid' | 'diag', frameMat?: THREE.Material) {
  const ft = clamp(Math.min(c.w, c.h) * 0.05, 0.1, 0.26);
  frame(c, frameMat ?? m, 0, ft, dep, z - c.z);
  const ix = c.x + ft, iy = c.y + ft, iw = Math.max(0.1, c.w - ft * 2), ih = Math.max(0.1, c.h - ft * 2);
  if (pattern === 'grid') {
    const n = c.el.divisions ? div(c, 3) * 3 : capN(iw / 0.45, 3, TOUCH_TIER ? 30 : 40);
    for (let i = 0; i < n; i++) {
      const bx = ix + ((i + 0.5) * iw) / n - 0.04;
      for (const [sy0, sy1] of subtractSpans(iy, iy + ih, holesY(c, bx, 0.08)))
        B(c, m, bx, sy0, z + dep * 0.25, 0.08, sy1 - sy0, dep * 0.55, true);
    }
    const rows = capN(ih / 0.45, 3, TOUCH_TIER ? 30 : 40);
    for (let i = 0; i < rows; i++) {
      const by = iy + ((i + 0.5) * ih) / rows - 0.04;
      for (const [sx0, sx1] of subtractSpans(ix, ix + iw, holesX(c, by, 0.08)))
        B(c, m, sx0, by, z + dep * 0.25, sx1 - sx0, 0.08, dep * 0.55, true);
    }
    return;
  }
  const cols = c.el.divisions ? div(c, 3) : capN(iw / 0.85, 1, 12);
  const rows = capN(ih / 0.85, 1, 16), cw = iw / cols, ch = ih / rows;
  for (let rI = 0; rI < rows; rI++) for (let cI = 0; cI < cols; cI++) {
    const cx = ix + cI * cw, cy = iy + rI * ch, zz = z + dep * 0.3, dd = dep * 0.5;
    barCut(c, m, cx, cy + ch / 2, cx + cw / 2, cy + ch, zz, 0.07, dd);
    barCut(c, m, cx + cw / 2, cy + ch, cx + cw, cy + ch / 2, zz, 0.07, dd);
    barCut(c, m, cx + cw, cy + ch / 2, cx + cw / 2, cy, zz, 0.07, dd);
    barCut(c, m, cx + cw / 2, cy, cx, cy + ch / 2, zz, 0.07, dd);
  }
}


/** v17.83 true perforated plate: ONE extruded sheet with real holes
 *  (see-through, inner reveals), replacing bar-lattice approximations for
 *  jaali/perforated screens. Falls back to latticeCut when a window/door
 *  opening overlaps (plate would cover glass). Hole count capped for iPad. */
function perforatedPlate(c: C, m: THREE.Material, z: number, dep: number,
  pattern: 'square' | 'diamond' | 'round' | 'leaf', frameMat?: THREE.Material): boolean {
  const overlaps = (c.k.openings ?? []).some((r) => r.x1 > c.x + 0.05 && r.x0 < c.x + c.w - 0.05 && r.y1 > c.y + 0.05 && r.y0 < c.y + c.h - 0.05);
  if (overlaps) return false;
  const ft = clamp(Math.min(c.w, c.h) * 0.045, 0.1, 0.24);
  const iw = c.w - ft * 2, ih = c.h - ft * 2;
  const pitch = pattern === 'round' ? 0.52 : pattern === 'leaf' ? 0.95 : 0.78;
  const cols = capN(iw / pitch, 2, 18), rows = capN(ih / pitch, 2, 24);
  const shape = new THREE.Shape();
  shape.moveTo(0, 0); shape.lineTo(c.w, 0); shape.lineTo(c.w, c.h); shape.lineTo(0, c.h); shape.closePath();
  const r = rnd(pattern === 'leaf' ? 731 : 417);
  for (let j = 0; j < rows; j++) for (let i = 0; i < cols; i++) {
    const cx = ft + ((i + 0.5) * iw) / cols, cy = ft + ((j + 0.5) * ih) / rows;
    const cw = iw / cols, ch = ih / rows, hole = new THREE.Path();
    if (pattern === 'round') {
      const rr = Math.min(cw, ch) * 0.34;
      hole.absarc(cx, cy, rr, 0, Math.PI * 2, true);
    } else if (pattern === 'diamond') {
      const rx = cw * 0.36, ry = ch * 0.38;
      hole.moveTo(cx, cy + ry); hole.lineTo(cx + rx, cy); hole.lineTo(cx, cy - ry); hole.lineTo(cx - rx, cy); hole.closePath();
    } else if (pattern === 'leaf') {
      const rx = cw * (0.22 + r() * 0.08), ry = ch * (0.38 + r() * 0.08), a = (r() - 0.5) * 0.9;
      hole.absellipse(cx, cy, rx, ry, 0, Math.PI * 2, true, a);
    } else {
      const hw = cw * 0.34, hh = ch * 0.34;
      hole.moveTo(cx - hw, cy - hh); hole.lineTo(cx + hw, cy - hh); hole.lineTo(cx + hw, cy + hh); hole.lineTo(cx - hw, cy + hh); hole.closePath();
    }
    shape.holes.push(hole);
  }
  c.k.extrude(c.g, m, shape, c.x, c.y, z + dep * 0.18, Math.max(0.1, dep * 0.55), { castShadow: !TOUCH_TIER, curveSegments: TOUCH_TIER ? 12 : 20 }); // v17.86 touch: no perforated shadow pass, holes stay sharp
  frame(c, frameMat ?? m, 0, ft, dep, z - c.z);
  return true;
}

/** Flat quad/triangle mesh from 3D points (roof slopes, sail). Winding as
 *  given; callers pass outward order. Optional second winding for sails. */
function poly(c: C, m: THREE.Material, pts: [number, number, number][], both = false) {
  const idx = pts.length === 4 ? [0, 1, 2, 0, 2, 3] : [0, 1, 2];
  const pos = new Float32Array(pts.flat());
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  geo.setIndex(both ? [...idx, ...[...idx].reverse()] : idx);
  geo.computeVertexNormals();
  const mesh = new THREE.Mesh(geo, m);
  mesh.castShadow = true; mesh.receiveShadow = true; c.g.add(mesh);
}
/** Cylinder between two 3D points (hip rafters, sail cables, brackets). */
function tube(c: C, m: THREE.Material, a: [number, number, number], b: [number, number, number], r: number) {
  const va = new THREE.Vector3(...a), vb = new THREE.Vector3(...b);
  const len = va.distanceTo(vb); if (len < 0.03) return;
  const mesh = new THREE.Mesh(UNIT_CYLINDER, m);
  mesh.scale.set(r, len, r);
  mesh.position.copy(va).add(vb).multiplyScalar(0.5);
  mesh.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), vb.sub(va).normalize());
  mesh.castShadow = true; mesh.receiveShadow = true; c.g.add(mesh);
}

interface PanelCfg { s: S; col: string; jx: number; jy: number; framed?: boolean; rough?: number; metal?: number; tile?: number }
/** Cladding slab with joint grooves and an optional proud border frame. */
function panel(c: C, cfg: PanelCfg) {
  const hex = c.c1 || cfg.col;
  const dep = clamp(c.d, 0.08, 3);
  cutSlab(c, M(c, cfg.s, hex, { main: true, rough: cfg.rough, metal: cfg.metal, tile: cfg.tile }), c.x, c.y, c.z, c.w, c.h, dep);
  // Slightly raised inner field so the panel reads layered, not flat.
  cutSlab(c, M(c, cfg.s, shade(hex, 1.05), { main: true, rough: cfg.rough, metal: cfg.metal, tile: cfg.tile }),
    c.x + 0.09, c.y + 0.09, c.z + dep - 0.03, c.w - 0.18, c.h - 0.18, 0.06);
  if (c.b.kind !== 'kota-stone-panel' || c.el.divisions) joints(c, hex, c.el.divisions ? c.w / div(c, 1) : cfg.jx, cfg.jy, c.z + dep + 0.03);
  if (cfg.framed) frame(c, M(c, 'metal', c.ac || shade(hex, 0.55), { metal: 0.6, rough: 0.4 }), 0.02, 0.09, dep + 0.08);
  return dep;
}

/** Vertical slats with real air gaps over a recessed dark backing. */
function slatsV(c: C, s: S, hex: string, slatW: number, gap: number, backing = false) {
  const dep = clamp(c.d, 0.08, 3);
  if (backing) cutSlab(c, dark(c, hex), c.x, c.y, c.z, c.w, c.h, Math.min(0.12, dep * 0.4));
  // Per-slat repeat: element-size repeat squeezed many tiles into each
  // narrow slat. ry stays low so the horizontal plank bands of the wood
  // canvas don't segment a vertical slat (no texture rotation in the API).
  const m = M(c, s, hex, { main: true, w: slatW, ry: 0.25 });
  const n = capN(c.w / (slatW + gap), 2, 48); const pitch = c.w / n;
  for (let i = 0; i < n; i++) {
    const sx = c.x + i * pitch + (pitch - slatW) / 2;
    const holes = (c.k.openings ?? []).filter((r) => sx + slatW > r.x0 && sx < r.x1).map((r) => [r.y0, r.y1] as const);
    for (const [sy0, sy1] of subtractSpans(c.y, c.y + c.h, holes))
      B(c, i % 5 === 4 ? M(c, s, shade(hex, 0.88), { main: true, w: slatW, ry: 0.25 }) : m,
        sx, sy0, c.z + dep * 0.35, slatW, sy1 - sy0, dep * 0.65);
  }
  cutSlab(c, M(c, s, shade(hex, 0.8), { main: true, h: 0.1 }), c.x, c.y + c.h - 0.1, c.z + dep * 0.3, c.w, 0.1, dep * 0.7 + 0.03);
  cutSlab(c, M(c, s, shade(hex, 0.8), { main: true, h: 0.1 }), c.x, c.y, c.z + dep * 0.3, c.w, 0.1, dep * 0.7 + 0.03);
  return dep;
}
function slatsH(c: C, s: S, hex: string, slatH: number, gap: number, backing = true) {
  const dep = clamp(c.d, 0.08, 3);
  if (backing) cutSlab(c, dark(c, hex), c.x, c.y, c.z, c.w, c.h, Math.min(0.12, dep * 0.4));
  // Per-slat repeat: grain runs along the slat at true scale, one plank
  // band per slat face instead of element-size tiling squeezed in.
  const m = M(c, s, hex, { main: true, h: slatH });
  const n = capN(c.h / (slatH + gap), 2, 48); const pitch = c.h / n;
  for (let i = 0; i < n; i++) {
    const sy = c.y + i * pitch + (pitch - slatH) / 2;
    const holes = (c.k.openings ?? []).filter((r) => sy + slatH > r.y0 && sy < r.y1).map((r) => [r.x0, r.x1] as const);
    for (const [sx0, sx1] of subtractSpans(c.x, c.x + c.w, holes))
      B(c, i % 5 === 4 ? M(c, s, shade(hex, 0.88), { main: true, h: slatH }) : m,
        sx0, sy, c.z + dep * 0.35, sx1 - sx0, slatH, dep * 0.65);
  }
  return dep;
}

const ledH = (c: C, x: number, y: number, z: number, w: number) => B(c, c.k.led(), x, y, z, w, 0.045, 0.045, true);
const ledV = (c: C, x: number, y: number, z: number, h: number) => B(c, c.k.led(), x, y, z, 0.045, h, 0.045, true);
function ledRow(c: C, y: number, z: number, inset = 0.3) {
  const n = capN(c.w / 1.4, 2, 16);
  for (let i = 0; i < n; i++) {
    const px = c.x + inset + ((c.w - inset * 2) * (n === 1 ? 0.5 : i / (n - 1)));
    c.k.cyl(c.g, c.k.led(), px, y, z, 0.07, 0.05);
  }
}

/* ------------------------------- cladding ------------------------------- */

const PANELS: Record<string, PanelCfg> = {
  'cladding-panel': { s: 'stucco', col: '#D8CBB4', jx: 2.4, jy: 2.4, framed: true },
  // Decorative/marble/granite/kota/concrete-board were flat in old 3D
  // (joints are geometry); coursed stone/concrete texture doubled the
  // pattern. Fine stucco grain + geometry joints/veins instead.
  'decorative-panel': { s: 'stucco', col: '#CBB894', jx: 0, jy: 0, framed: true },
  'travertine-stone-panel': { s: 'stone', col: '#D9C6A5', jx: 3, jy: 1.1, tile: 8, rough: 0.7 },
  'exposed-brick-panel': { s: 'brick', col: '#A85B40', jx: 0, jy: 0 },
  'wpc-wood-panel': { s: 'stucco', col: '#8A6642', jx: 0.62, jy: 0, rough: 0.6 }, // old flat; grooves are geometry
  'acp-panel': { s: 'metal', col: '#9AA3AB', jx: 3.2, jy: 3.2, rough: 0.35, metal: 0.75 },
  'cement-texture-panel': { s: 'stucco', col: '#B9B4AA', jx: 2, jy: 2, rough: 0.95 }, // old flat plaster
  'tile-cladding-panel': { s: 'stucco', col: '#C7B299', jx: 1, jy: 1, rough: 0.3 },
  'marble-panel': { s: 'stucco', col: '#EDE9E2', jx: 3, jy: 3, rough: 0.32, tile: 8 }, // old marble 8 ft tile
  'granite-panel': { s: 'stucco', col: '#4A4A4F', jx: 3, jy: 3, rough: 0.25 },
  'sandstone-panel': { s: 'stone', col: '#C8A878', jx: 2.2, jy: 1.4 },
  'kota-stone-panel': { s: 'stucco', col: '#7E8B84', jx: 2, jy: 2, rough: 0.4 },
  'laminate-panel': { s: 'stucco', col: '#A67C52', jx: 2.6, jy: 0, rough: 0.45, tile: 8 }, // old laminate veneer 8 ft, vertical sheets
  'concrete-board-panel': { s: 'stucco', col: '#C2BDB2', jx: 1.8, jy: 3.6 },
};

/** Deep cladding projection: cap total at 4 ft and build it as a thin
 *  panel/screen standing off the wall on bracket arms + wall plates
 *  (skipping brackets that would land in an opening/balcony), instead of
 *  the old solid slab capped at 3 ft. Mutates c.z/c.d to the panel plane
 *  so every cladding builder below just builds its normal thin panel. */
function claddingStandoff(c: C) {
  const total = clamp(c.d, 0.08, 4);
  if (total <= 0.85) { c.d = total; return; }
  const thick = 0.42, off = total - thick, wallZ = c.z;
  const m = M(c, 'metal', shade(c.c1 || '#8A7A66', 0.45), { metal: 0.7, rough: 0.45 });
  const cols = capN(c.w / 3, 1, 8), rows = capN(c.h / 3, 1, 8);
  for (let i = 0; i < cols; i++) for (let j = 0; j < rows; j++) {
    const px = c.x + ((i + 0.5) * c.w) / cols, py = c.y + ((j + 0.5) * c.h) / rows;
    if (inOpening(c, px, py, 0.2)) continue; // no bracket across glass/balcony
    B(c, m, px - 0.09, py - 0.09, wallZ, 0.18, 0.18, off, true); // arm
    B(c, m, px - 0.17, py - 0.17, wallZ, 0.34, 0.34, 0.07, true); // wall plate
    B(c, m, px - 0.17, py - 0.17, wallZ + off - 0.07, 0.34, 0.34, 0.07, true); // panel plate
  }
  c.z = wallZ + off; c.d = thick;
}

function cladding(c: C): boolean {
  claddingStandoff(c);
  const kind = c.b.kind; const dep = clamp(c.d, 0.08, 3);
  const wood = c.c1 || '#8A5A36'; const stone = c.c1 || '#CBB894';
  switch (kind) {
    case 'jaali-screen': {
      const m = M(c, 'stucco', stone, { w: 0.6, h: 0.6 });
      if (!perforatedPlate(c, m, c.z, dep, 'square')) latticeCut(c, m, c.z, dep, 'grid');
      return true;
    }
    case 'diamond-jaali-panel':
      // Genuinely see-through: primary lattice + accent frame, NO secondary
      // backing slab (c2 is the 2D field colour, not a solid panel in 3D).
      { const m = M(c, 'stucco', c.c1 || '#A9764F', { w: 0.6, h: 0.6 });
        const fm = M(c, 'wood', c.ac || '#6E452B', { rough: 0.6, w: 0.6, ry: 0.25 });
        if (!perforatedPlate(c, m, c.z, dep, 'diamond', fm)) latticeCut(c, m, c.z, dep, 'diamond', fm); }
      return true;
    case 'sandstone-jaali-panel':
      { const m = M(c, 'stucco', c.c1 || '#C8A878', { w: 0.6, h: 0.6 });
        if (!perforatedPlate(c, m, c.z, dep, 'diamond')) latticeCut(c, m, c.z, dep, 'diamond'); }
      return true;
    case 'brick-jaali-panel': {
      // Staggered brick lattice: short brick bars with air gaps, course by course.
      const m = M(c, 'stucco', c.c1 || '#A85B40', { w: 0.9, h: 0.55, rough: 0.92 }); // bars ARE the bricks; brick texture miniaturised per bar
      frame(c, m, 0, 0.16, dep);
      const rows = capN(c.h / 0.55, 2, 28), rh = c.h / rows;
      for (let r = 0; r < rows; r++) {
        const cols = capN(c.w / 0.9, 2, 24), cw = c.w / cols, off = r % 2 ? cw / 2 : 0;
        for (let i = -1; i < cols; i++) {
          const bx = c.x + i * cw + off + 0.09;
          const x0 = Math.max(c.x + 0.1, bx), x1 = Math.min(c.x + c.w - 0.1, bx + cw - 0.18), by = c.y + r * rh + 0.07;
          if (x1 > x0)
            for (const [sx0, sx1] of subtractSpans(x0, x1, holesX(c, by, rh - 0.14)))
              B(c, m, sx0, by, c.z + dep * 0.2, sx1 - sx0, rh - 0.14, dep * 0.6);
        }
      }
      return true;
    }
    case 'leaf-jaali-screen': {
      { const m = M(c, 'metal', c.c1 || '#5C6B57', { main: true, metal: 0.5 });
        if (perforatedPlate(c, m, c.z, dep, 'leaf')) return true;
        latticeCut(c, m, c.z, dep, 'diag'); }
      // Extruded leaf silhouettes scattered over the lattice, gaps stay open.
      const r = rnd(731); const leaf = M(c, 'metal', c.ac || '#7FA05A', { metal: 0.3 });
      const n = capN((c.w * c.h) / 2.2, 4, 26);
      for (let i = 0; i < n; i++) {
        const s = new THREE.Shape(); const L = 0.34 + r() * 0.3;
        s.moveTo(0, -L / 2); s.quadraticCurveTo(L * 0.42, 0, 0, L / 2); s.quadraticCurveTo(-L * 0.42, 0, 0, -L / 2);
        const lx = c.x + 0.3 + r() * Math.max(0.1, c.w - 0.6), ly = c.y + 0.3 + r() * Math.max(0.1, c.h - 0.6);
        if (!inOpening(c, lx, ly, L / 2)) c.k.extrude(c.g, leaf, s, lx, ly, c.z + dep * 0.55, 0.05);
      }
      return true;
    }
    case 'geometric-laser-screen': {
      latticeCut(c, M(c, 'metal', c.c1 || '#3E4448', { main: true, metal: 0.8, rough: 0.35 }), c.z, dep, 'diamond');
      const ring = M(c, 'metal', c.ac || '#C9A227', { metal: 0.85, rough: 0.3 });
      const cols = div(c, capN(c.w / 1.7, 1, 8)), rows = capN(c.h / 1.7, 1, 10);
      for (let i = 0; i < cols; i++) for (let j = 0; j < rows; j++) {
        if (inOpening(c, c.x + ((i + 0.5) * c.w) / cols, c.y + ((j + 0.5) * c.h) / rows, 0.3)) continue;
        const sh = new THREE.Shape(); sh.absarc(0, 0, 0.3, 0, Math.PI * 2, false);
        const hole = new THREE.Path(); hole.absarc(0, 0, 0.22, 0, Math.PI * 2, true); sh.holes.push(hole);
        c.k.extrude(c.g, ring, sh, c.x + ((i + 0.5) * c.w) / cols, c.y + ((j + 0.5) * c.h) / rows, c.z + dep * 0.6, 0.05);
      }
      return true;
    }
    case 'perforated-metal-screen':
      { const m = M(c, 'metal', c.c1 || '#7A8288', { main: true, metal: 0.85, rough: 0.35 });
        const fm = M(c, 'metal', shade(c.c1 || '#7A8288', 0.6), { metal: 0.8 });
        if (!perforatedPlate(c, m, c.z, dep, 'round', fm)) latticeCut(c, m, c.z, dep, 'grid', fm); }
      return true;
    case 'metal-mesh-panel':
      { const m = M(c, 'metal', c.c1 || '#565D61', { main: true, metal: 0.9, rough: 0.4 });
        if (!perforatedPlate(c, m, c.z, Math.max(0.12, dep * 0.6), 'round')) latticeCut(c, m, c.z, Math.max(0.12, dep * 0.6), 'grid'); }
      return true;
    case 'charcoal-grid-panel': {
      // 2D identity: solid charcoal panel, large-format reveal seams — not a
      // lattice over a backing. Primary colour, cut around openings.
      const hex = c.c1 || '#4A4C50';
      cutSlab(c, M(c, 'metal', hex, { main: true, metal: 0.35, rough: 0.65 }), c.x, c.y, c.z, c.w, c.h, dep);
      joints(c, hex, c.w / div(c, capN(c.w / 3, 2, 4)), c.h / capN(c.h / 3.2, 3, 6), c.z + dep + 0.02);
      return true;
    }
    case 'hpl-wood-plank-wall': case 'wood-plank-cladding': case 'wpc-wood-panel':
      // v17.64 horizontal wood cladding (2D left/right panels): real
      // plank courses with shadow gaps over dark backing + edge frame.
      slatsH(c, 'wood', wood, 0.46, 0.06);
      frame(c, M(c, 'wood', shade(wood, 0.72), { main: true, w: 0.3, ry: 0.25 }), 0.01, 0.09, dep + 0.04);
      return true;
    case 'horizontal-slat-panel':
      slatsH(c, 'wood', wood, 0.28, 0.15); return true;
    case 'wood-slat-slit-screen': {
      // v17.64 dense thin vertical slats, real see-through gaps, dark
      // slit windows behind only where nothing else is behind the screen.
      if (!(c.k.openings ?? []).length)
        for (const f of [0.24, 0.64])
          cutSlab(c, M(c, 'glass', '#2F3A42', { rough: 0.15 }), c.x + c.w * f, c.y + c.h * 0.24, c.z + 0.02, c.w * 0.18, c.h * 0.44, 0.06);
      slatsV(c, 'wood', wood, 0.2, 0.15);
      return true;
    }
    case 'vertical-groove-panel':
      panel(c, { s: 'stucco', col: '#E4DCCB', jx: 0.55, jy: 0 }); return true;
    case 'fluted-stone-panel': {
      cutSlab(c, M(c, 'stucco', shade(stone, 0.82)), c.x, c.y, c.z, c.w, c.h, dep * 0.5);
      const m = M(c, 'stucco', stone, { w: 0.42, ry: 0.25 });
      const n = c.el.divisions ? div(c, 3) * 6 : capN(c.w / 0.42, 3, 44);
      for (let i = 0; i < n; i++) {
        const fx = c.x + ((i + 0.5) * c.w) / n, fr = Math.min(0.19, c.w / n / 2);
        for (const [sy0, sy1] of subtractSpans(c.y, c.y + c.h, holesY(c, fx - fr, fr * 2)))
          c.k.cyl(c.g, m, fx, sy0, c.z + dep * 0.5, fr, sy1 - sy0);
      }
      return true;
    }
    case 'terracotta-panel': {
      cutSlab(c, dark(c, c.c1 || '#B0653F'), c.x, c.y, c.z, c.w, c.h, dep * 0.4);
      const m = M(c, 'stucco', c.c1 || '#B0653F', { main: true, w: 0.72, ry: 0.25 });
      const n = c.el.divisions ? div(c, 3) * 4 : capN(c.w / 0.72, 2, 36);
      for (let i = 0; i < n; i++) {
        const bx = c.x + (i * c.w) / n;
        for (const [sy0, sy1] of subtractSpans(c.y, c.y + c.h, holesY(c, bx + 0.05, c.w / n - 0.1)))
          B(c, m, bx + 0.05, sy0, c.z + dep * 0.4, c.w / n - 0.1, sy1 - sy0, dep * 0.45);
        for (const [sy0, sy1] of subtractSpans(c.y, c.y + c.h, holesY(c, bx + c.w / n / 2 - 0.07, 0.14)))
          B(c, M(c, 'stucco', shade(c.c1 || '#B0653F', 1.12), { main: true, w: 0.14, ry: 0.25 }), bx + c.w / n / 2 - 0.07, sy0, c.z + dep * 0.8, 0.14, sy1 - sy0, dep * 0.2);
      }
      joints(c, c.c1 || '#B0653F', 0, 2.2, c.z + dep);
      return true;
    }
    case 'stacked-stone-panel': {
      const r = rnd(417); const base = c.c1 || '#9A8B76';
      const stoneMat = M(c, 'stucco', base, { rough: 0.9 });
      cutSlab(c, dark(c, base), c.x, c.y, c.z, c.w, c.h, dep * 0.35);
      const rows = capN(c.h / 0.42, 3, 30), rh = c.h / rows;
      for (let j = 0; j < rows; j++) {
        let px = c.x;
        while (px < c.x + c.w - 0.15) {
          const len = Math.min(c.x + c.w - px, 0.7 + r() * 1.5);
          for (const [sx0, sx1] of subtractSpans(px + 0.03, px + len - 0.03, holesX(c, c.y + j * rh + 0.03, rh - 0.06)))
            TB(c, stoneMat, 0.82 + r() * 0.36, sx0, c.y + j * rh + 0.03, c.z + dep * (0.35 + r() * 0.25), sx1 - sx0, rh - 0.06, dep * 0.4);
          px += len;
        }
      }
      return true;
    }
    case 'random-rubble-stone-panel': {
      const r = rnd(902); const base = c.c1 || '#A2937C';
      const stoneMat = M(c, 'stucco', base, { rough: 0.92 });
      cutSlab(c, M(c, 'stucco', shade(base, 0.62)), c.x, c.y, c.z, c.w, c.h, dep * 0.35);
      const rows = capN(c.h / 0.8, 2, 16), rh = c.h / rows;
      for (let j = 0; j < rows; j++) {
        let px = c.x - r() * 0.4;
        while (px < c.x + c.w - 0.2) {
          const len = 0.8 + r() * 1.4;
          const bx = Math.max(c.x, px), bw = Math.min(c.x + c.w, px + len) - bx;
          if (bw > 0.25) for (const [sx0, sx1] of subtractSpans(bx + 0.05, bx + bw - 0.05, holesX(c, c.y + j * rh + 0.05, rh - 0.1)))
            TB(c, stoneMat, 0.78 + r() * 0.45, sx0, c.y + j * rh + 0.05, c.z + dep * (0.3 + r() * 0.3), sx1 - sx0, rh - 0.1, dep * 0.42);
          px += len;
        }
      }
      return true;
    }
    case 'shingle-panel': {
      const base = c.c1 || '#6E5B49';
      cutSlab(c, dark(c, base), c.x, c.y, c.z, c.w, c.h, dep * 0.3);
      const rows = capN(c.h / 0.55, 2, 26), rh = c.h / rows, cols = capN(c.w / 0.85, 2, 28), cw = c.w / cols;
      for (let j = 0; j < rows; j++) for (let i = 0; i < cols; i++) {
        const shx = c.x + i * cw + (j % 2 ? cw / 2 : 0) - (j % 2 && i === cols - 1 ? cw : 0) + 0.03;
        const shy = Math.min(c.y + j * rh, c.y + c.h - rh), shh = Math.min(rh * 1.25, c.y + c.h - shy);
        for (const [sx0, sx1] of subtractSpans(Math.max(c.x, shx), Math.min(c.x + c.w, shx + cw - 0.06), holesX(c, shy, shh)))
          B(c, M(c, 'stucco', shade(base, 0.85 + ((i + j) % 3) * 0.12), { w: cw, h: shh, rough: 0.9 }), // shingles are geometry; plank bands per shingle read wrong
            sx0, shy, c.z + dep * (0.3 + (rows - j) * 0.012), sx1 - sx0, shh, dep * 0.3);
      }
      return true;
    }
    case 'entrance-wood-sconce-panel': {
      // v17.64 exact 2D: HORIZONTAL walnut planks (was vertical slats,
      // which read as a gate screen beside the door) + up-down sconce.
      slatsH(c, 'wood', wood, 0.46, 0.055);
      frame(c, M(c, 'wood', shade(wood, 0.7), { main: true, w: 0.3, ry: 0.25 }), 0.01, 0.1, dep + 0.05);
      const sx = c.x + c.w * 0.72, sy = c.y + c.h * 0.42;
      if (!inOpening(c, sx, sy, 0.2)) {
        B(c, M(c, 'metal', c.ac || '#272A2E', { metal: 0.7 }), sx - 0.11, sy - 0.42, c.z + dep + 0.02, 0.22, 0.84, 0.14);
        B(c, c.k.led(), sx - 0.07, sy + 0.3, c.z + dep + 0.15, 0.14, 0.09, 0.03, true);
        B(c, c.k.led(), sx - 0.07, sy - 0.39, c.z + dep + 0.15, 0.14, 0.09, 0.03, true);
      }
      return true;
    }
    case 'timber-oculus-slat-screen': {
      // Timber slats stop around a hollow circular oculus ringed in timber.
      // When an opening/balcony covers the panel centre the oculus moves to
      // the largest clear circle on the remaining cladding instead of
      // vanishing (ring segments inside the opening were all omitted).
      const R0 = Math.min(c.w, c.h) * 0.3;
      let cx = c.x + c.w / 2, cy = c.y + c.h / 2, R = R0;
      const ops = c.k.openings ?? [];
      if (ops.length) {
        let best = -1;
        const NX = 24, NY = 24;
        for (let i = 0; i <= NX; i++) for (let j = 0; j <= NY; j++) {
          const px = c.x + (c.w * i) / NX, py = c.y + (c.h * j) / NY;
          let clear = Math.min(px - c.x, c.x + c.w - px, py - c.y, c.y + c.h - py);
          for (const r of ops) {
            const dx = Math.max(r.x0 - px, 0, px - r.x1), dy = Math.max(r.y0 - py, 0, py - r.y1);
            clear = Math.min(clear, Math.hypot(dx, dy));
          }
          // Prefer the centred oculus: penalise distance from centre.
          const score = Math.min(clear, R0) - Math.hypot(px - cx, py - cy) * 0.04;
          if (score > best) { best = score; R = Math.min(clear, R0); cx = px; cy = py; }
        }
        R = Math.max(0.2, R - 0.06);
      }
      const m = M(c, 'wood', wood, { main: true, w: 0.52, ry: 0.25 });
      const n = capN(c.w / 0.52, 3, 40), pitch = c.w / n;
      for (let i = 0; i < n; i++) {
        const sx = c.x + i * pitch + pitch * 0.14, sw = pitch * 0.72, dx = sx + sw / 2 - cx;
        const occ: (readonly [number, number])[] = [...holesY(c, sx, sw)];
        if (Math.abs(dx) < R) { const chord = Math.sqrt(R * R - dx * dx); occ.push([cy - chord, cy + chord]); }
        for (const [sy0, sy1] of subtractSpans(c.y, c.y + c.h, occ))
          B(c, m, sx, sy0, c.z, sw, sy1 - sy0, Math.max(0.35, dep * 0.8));
      }
      const ringM = M(c, 'wood', shade(wood, 0.78), { main: true, w: 0.6, h: 0.6 });
      // Bold segmented ring (always, so a relocated oculus near a panel
      // edge or opening stays inside bounds); segments landing in an
      // opening or outside the panel are omitted, the rest still read
      // unmistakably as the oculus.
      const segs = 36, ringR = R + 0.1;
      for (let i = 0; i < segs; i++) {
        const a = (i / segs) * Math.PI * 2, px = cx + Math.cos(a) * ringR, py = cy + Math.sin(a) * ringR;
        if (px < c.x + 0.05 || px > c.x + c.w - 0.05 || py < c.y + 0.05 || py > c.y + c.h - 0.05) continue;
        if (!inOpening(c, px, py, 0.02))
          RB(c, ringM, px, py, c.z + dep * 0.45, (2 * Math.PI * ringR) / segs + 0.06, 0.34, Math.max(0.4, dep * 0.95), 0, 0, a + Math.PI / 2);
      }
      frame(c, M(c, 'wood', shade(wood, 0.78), { main: true, w: 0.6, h: 0.6 }), 0, 0.14, dep);
      return true;
    }
    case 'timber-louver-shutters': {
      const m = M(c, 'wood', wood, { main: true, w: 0.52, ry: 0.25 });
      // No solid backing: gaps between blades stay see-through.
      const leaves = div(c, 2);
      for (let side = 0; side < leaves; side++) {
        const lx = c.x + (side * c.w) / leaves, lw = c.w / leaves;
        cutSlab(c, m, lx + 0.05, c.y + 0.05, c.z + dep * 0.5, 0.14, c.h - 0.1, dep * 0.5);
        cutSlab(c, m, lx + lw - 0.19, c.y + 0.05, c.z + dep * 0.5, 0.14, c.h - 0.1, dep * 0.5);
        cutSlab(c, m, lx + 0.05, c.y + c.h - 0.19, c.z + dep * 0.5, lw - 0.1, 0.14, dep * 0.5);
        cutSlab(c, m, lx + 0.05, c.y + c.h / 2 - 0.07, c.z + dep * 0.5, lw - 0.1, 0.14, dep * 0.5);
        cutSlab(c, m, lx + 0.05, c.y + 0.05, c.z + dep * 0.5, lw - 0.1, 0.14, dep * 0.5);
        const rows = capN(c.h / 0.42, 4, 36);
        for (let i = 0; i < rows; i++) {
          const by = c.y + ((i + 0.5) * c.h) / rows;
          for (const [sx0, sx1] of subtractSpans(lx + 0.15, lx + lw - 0.15, holesX(c, by - 0.15, 0.3)))
            RB(c, m, (sx0 + sx1) / 2, by, c.z + dep * 0.55, sx1 - sx0, 0.3, 0.05, -0.65);
        }
      }
      return true;
    }
    case 'angled-bifold-shutters': {
      // Four leaves folded in a zig-zag: each panel angled, offset in z.
      const m = M(c, 'wood', wood, { main: true, w: 0.52, ry: 0.25 });
      const leaves = div(c, 4), lw = c.w / leaves;
      cutSlab(c, M(c, 'metal', '#3A3A3E', { metal: 0.7 }), c.x, c.y + c.h - 0.2, c.z, c.w, 0.2, Math.max(0.35, dep * 0.7));
      cutSlab(c, M(c, 'metal', '#3A3A3E', { metal: 0.7 }), c.x, c.y, c.z, c.w, 0.2, Math.max(0.35, dep * 0.7));
      for (let i = 0; i < leaves; i++) {
        const ang = (i % 2 ? -1 : 1) * 0.59;
        const cx = c.x + (i + 0.5) * lw, cz = c.z + dep * (0.45 + (i % 2 ? 0.3 : 0));
        for (const [sy0, sy1] of subtractSpans(c.y + 0.06, c.y + c.h - 0.18, holesY(c, cx - lw / 2, lw)))
          RB(c, m, cx, (sy0 + sy1) / 2, cz, lw * 1.02, sy1 - sy0, 0.16, 0, ang);
        const rows = capN(c.h / 0.85, 2, 14);
        for (let j = 0; j < rows; j++) {
          const gy = c.y + ((j + 0.5) * (c.h - 0.24)) / rows;
          if (!inOpening(c, cx, gy, lw / 2))
            RB(c, M(c, 'wood', shade(wood, 0.8), { main: true, h: 0.07 }), cx, gy, cz + 0.07, lw * 0.92, 0.07, 0.04, 0, ang);
        }
      }
      return true;
    }
    case 'horizontal-groove': case 'thin-lines': case 'slim-strip':
    case 'parallel-strips': case 'slotted-accent-strip': {
      // 2D identity: the strip/line itself in the PRIMARY colour, gaps
      // see-through — no solid base slab, no swapped colours, no LED.
      const fz = c.z;
      if (kind === 'horizontal-groove') {
        const hex = c.c1 || '#2B2620', gh = Math.min(c.h, Math.max(0.12, c.h * 0.8));
        cutSlab(c, M(c, 'stucco', hex, { main: true, rough: 0.8 }), c.x, c.y + (c.h - gh) / 2, fz, c.w, gh, dep);
        cutSlab(c, M(c, 'stucco', shade(hex, 1.6), { rough: 0.8 }), c.x, c.y + (c.h - gh) / 2 - 0.05, fz, c.w, 0.05, dep * 0.9, true);
      } else if (kind === 'thin-lines') {
        const hex = c.c1 || '#2B2620', n = div(c, 3);
        for (let i = 0; i < n; i++) {
          const ly = n === 1 ? c.y + c.h / 2 : c.y + 0.06 + ((c.h - 0.12) * i) / (n - 1);
          for (const [sx0, sx1] of subtractSpans(c.x, c.x + c.w, holesX(c, ly - 0.03, 0.06)))
            B(c, M(c, 'metal', hex, { main: true, metal: 0.4 }), sx0, ly - 0.03, fz, sx1 - sx0, 0.06, dep, true);
        }
      } else if (kind === 'slim-strip') {
        const hex = c.c1 || '#EDE4D3';
        cutSlab(c, M(c, 'stucco', hex, { main: true }), c.x, c.y, fz, c.w, c.h, dep);
        if (c.w > 0.4) for (const [sy0, sy1] of subtractSpans(c.y + 0.08, c.y + c.h - 0.08, holesY(c, c.x + c.w / 2 - 0.02, 0.04)))
          B(c, dark(c, hex), c.x + c.w / 2 - 0.02, sy0, fz + dep - 0.015, 0.04, sy1 - sy0, 0.045, true);
      } else if (kind === 'parallel-strips') {
        const hex = c.c1 || '#EDE4D3', n = div(c, 3), sw = (c.w / n) * (6 / 12);
        for (let i = 0; i < n; i++)
          cutSlab(c, M(c, 'stucco', hex, { main: true }), c.x + ((i + 0.5) * c.w) / n - sw / 2, c.y, fz, sw, c.h, dep);
      } else {
        const hex = c.c1 || '#F4EEE1';
        cutSlab(c, M(c, 'stucco', hex, { main: true }), c.x, c.y, fz, c.w, c.h, dep);
        const sq = clamp(Math.min(c.w * 0.56, 0.55), 0.18, 0.8), n = capN(c.h / (sq * 1.9), 2, 20);
        for (let i = 0; i < n; i++) {
          const sy = c.y + ((i + 0.5) * c.h) / n - sq / 2;
          if (!inOpening(c, c.x + c.w / 2, sy + sq / 2, sq / 2))
            B(c, dark(c, hex), c.x + c.w / 2 - sq / 2, sy, fz + dep - 0.02, sq, sq, 0.05, true);
        }
      }
      return true;
    }
    default: break;
  }
  const cfg = PANELS[kind];
  if (!cfg) return false;
  const d2 = panel(c, cfg);
  const hex = c.c1 || cfg.col; const fz = c.z + d2 + 0.04;
  if (kind === 'decorative-panel') {
    const m = M(c, 'metal', c.ac || '#C9A227', { metal: 0.85, rough: 0.3 });
    const cx = c.x + c.w / 2, cy = c.y + c.h / 2, R = Math.min(c.w, c.h) * 0.3;
    barCut(c, m, cx, cy + R, cx + R, cy, fz, 0.07, 0.06); barCut(c, m, cx + R, cy, cx, cy - R, fz, 0.07, 0.06);
    barCut(c, m, cx, cy - R, cx - R, cy, fz, 0.07, 0.06); barCut(c, m, cx - R, cy, cx, cy + R, fz, 0.07, 0.06);
    if (!inOpening(c, cx, cy, 0.14)) c.k.sphere(c.g, m, cx, cy, fz + 0.05, 0.14);
  } else if (kind === 'marble-panel' || kind === 'granite-panel') {
    const r = rnd(kind === 'marble-panel' ? 55 : 77);
    if (kind === 'marble-panel') {
      // Wandering segmented veins at old-3D density (~7 veins per 8 ft
      // tile), cut around openings; panel itself is fine-grain polished.
      const vein = M(c, 'stucco', '#9AA3AD', { rough: 0.3, w: 0.5, h: 0.5 });
      const veinSoft = M(c, 'stucco', '#C3CAD1', { rough: 0.3, w: 0.5, h: 0.5 });
      const n = capN((c.w * c.h) / 9, 4, 16);
      for (let i = 0; i < n; i++) {
        let vx = c.x + r() * c.w * 0.8, vy = c.y + r() * c.h * 0.85;
        const m = i % 3 === 2 ? veinSoft : vein;
        for (let seg = 0; seg < 3; seg++) {
          const nx = clamp(vx + (r() - 0.35) * c.w * 0.22, c.x + 0.05, c.x + c.w - 0.05);
          const ny = clamp(vy + (r() - 0.5) * c.h * 0.22, c.y + 0.05, c.y + c.h - 0.05);
          barCut(c, m, vx, vy, nx, ny, fz, seg === 0 ? 0.04 : 0.028, 0.03);
          vx = nx; vy = ny;
        }
      }
    } else {
      // Granite: fine light speckle, no veins, no stone courses.
      const speck = M(c, 'stucco', '#CFCFCF', { rough: 0.35, w: 0.3, h: 0.3 });
      const n = capN((c.w * c.h) / 0.55, 12, 90);
      for (let i = 0; i < n; i++) {
        const px = c.x + 0.08 + r() * Math.max(0.1, c.w - 0.16), py = c.y + 0.08 + r() * Math.max(0.1, c.h - 0.16);
        if (!inOpening(c, px, py, 0.05)) B(c, speck, px, py, fz - 0.01, 0.045, 0.045, 0.03, true);
      }
    }
  } else if (kind === 'acp-panel') {
    const rivet = M(c, 'metal', shade(hex, 0.55), { metal: 0.9 });
    const nx = capN(c.w / 1.6, 2, 12), ny = capN(c.h / 1.6, 2, 12);
    for (let i = 0; i < nx; i++) for (let j = 0; j < ny; j++) {
      const px = c.x + ((i + 0.5) * c.w) / nx, py = c.y + ((j + 0.5) * c.h) / ny;
      if (!inOpening(c, px, py, 0.05)) c.k.sphere(c.g, rivet, px, py, fz + 0.02, 0.045);
    }
  } else if (kind === 'concrete-board-panel') {
    const tie = dark(c, hex);
    const nx = capN(c.w / 1.8, 2, 10), ny = capN(c.h / 1.8, 2, 10);
    for (let i = 0; i < nx; i++) for (let j = 0; j < ny; j++) {
      const px = c.x + ((i + 0.5) * c.w) / nx, py = c.y + ((j + 0.5) * c.h) / ny;
      if (!inOpening(c, px, py, 0.06)) c.k.cyl(c.g, tie, px, py - 0.05, fz, 0.055, 0.05);
    }
  } else if (kind === 'travertine-stone-panel') {
    const r = rnd(31);
    for (let i = 0; i < 14; i++) { const px = c.x + r() * c.w, py = c.y + r() * c.h; if (!inOpening(c, px, py, 0.2)) B(c, dark(c, hex), px, py, fz - 0.01, 0.16 + r() * 0.3, 0.03, 0.03, true); }
  } else if (kind === 'tile-cladding-panel') {
    frame(c, M(c, 'metal', c.ac || shade(hex, 0.6), { metal: 0.6 }), 0.02, 0.08, d2 + 0.06);
  }
  return true;
}

/* --------------------------------- roof --------------------------------- */

/** Planter foliage: fine grass blades (v17.64, no ellipsoid balls),
 *  clamped inside the element box. */
function foliage(c: C, cx: number, cy: number, cz: number, rx: number, ry: number, seed: number, flowers = false) {
  const ccx = clamp(cx, c.x + rx * 0.6, c.x + c.w - rx * 0.6);
  grassTuft(c.k, c.g, ccx, Math.max(c.y, cy - ry * 0.75), cz, rx, ry * 1.9, seed, flowers);
}

/** Room-like roof block: walls, door with frame/handle, louver vent, slab cap. */
function roofRoom(c: C, wallHex: string, doorHex: string, vent: boolean) {
  const dep = clamp(c.d, 0.8, 12);
  const wall = M(c, 'stucco', wallHex, { main: true });
  // v17.90: body extends down to the terrace slab (snap y terrace),
  // top stays at the drawn height — no floating mumty behind parapet.
  const floorY = Math.min(c.y, c.floorY ?? c.y);
  B(c, wall, c.x + 0.12, floorY, c.z, c.w - 0.24, c.y + c.h - 0.32 - floorY, dep);
  B(c, M(c, 'concrete', shade(wallHex, 0.88)), c.x, c.y + c.h - 0.32, c.z - 0.08, c.w, 0.2, dep + 0.16);
  B(c, M(c, 'concrete', shade(wallHex, 1.04)), c.x + 0.06, c.y + c.h - 0.12, c.z - 0.03, c.w - 0.12, 0.12, dep + 0.06);
  const dw = clamp(c.w * 0.3, 0.7, 2.6);
  // v17.91 door lands on the terrace (floorY), top unchanged — presets
  // place mumty at parapet top, door used to float above the slab.
  const dh = clamp(c.h * 0.68, 1.2, 6.5) + (c.y - floorY);
  const dx = c.x + c.w * 0.16, fz = c.z + dep;
  B(c, M(c, 'metal', '#3A3A3E', { metal: 0.6 }), dx - 0.07, floorY, fz - 0.04, dw + 0.14, dh + 0.1, 0.1);
  B(c, M(c, 'wood', doorHex), dx, floorY, fz + 0.02, dw, dh, 0.08);
  // Door panel grooves ONLY across the door leaf, not the whole front.
  for (let i = 1; i < 3; i++)
    B(c, dark(c, doorHex), dx + 0.06, floorY + (dh * i) / 3 - 0.02, fz + 0.09, dw - 0.12, 0.04, 0.035, true);
  B(c, dark(c, doorHex), dx + dw / 2 - 0.02, floorY + 0.08, fz + 0.09, 0.04, dh - 0.16, 0.035, true);
  c.k.sphere(c.g, M(c, 'metal', '#C9A227', { metal: 0.9 }), dx + dw - 0.18, floorY + dh * 0.5, fz + 0.16, 0.07);
  if (vent) {
    const vx = c.x + c.w * 0.62, vw = clamp(c.w * 0.26, 0.5, 2), vy = c.y + c.h * 0.52;
    B(c, dark(c, wallHex), vx, vy, fz - 0.02, vw, c.h * 0.3, 0.08);
    const rows = capN(c.h * 0.3 / 0.28, 3, 10);
    for (let i = 0; i < rows; i++)
      RB(c, M(c, 'metal', '#6A7076', { metal: 0.7 }), vx + vw / 2, vy + ((i + 0.5) * c.h * 0.3) / rows, fz + 0.08, vw - 0.08, 0.16, 0.04, -0.6);
  }
  ledH(c, dx - 0.1, floorY + dh + 0.32, fz + 0.06, dw + 0.2); // above door
}

/** Water tank body: ribbed cylinder, lid, outlet pipe, level gauge. */
function tankBody(c: C, cx: number, yBot: number, cz: number, r: number, hgt: number) {
  const hex = c.c1 || '#2E2E33';
  const body = M(c, 'stucco', hex, { main: true, rough: 0.55 });
  c.k.cyl(c.g, body, cx, yBot, cz, r, hgt);
  const ribs = capN(hgt / 0.8, 2, 8);
  for (let i = 1; i < ribs; i++) c.k.cyl(c.g, M(c, 'stucco', shade(hex, 1.18), { rough: 0.5 }), cx, yBot + (hgt * i) / ribs - 0.045, cz, r * 1.015, 0.09);
  c.k.cyl(c.g, M(c, 'stucco', shade(hex, 0.8)), cx, yBot + hgt, cz, r * 0.72, 0.14);
  c.k.cyl(c.g, M(c, 'stucco', shade(hex, 1.1)), cx, yBot + hgt + 0.14, cz, r * 0.4, 0.1);
  c.k.cyl(c.g, M(c, 'metal', '#8A9299', { metal: 0.8 }), cx + r * 0.55, Math.max(c.y, yBot - 0.5), cz + r * 0.82, 0.07, Math.min(hgt, yBot - c.y + hgt * 0.4));
  B(c, M(c, 'glass', c.ac || '#7FB6C9', { rough: 0.15 }), cx - r * 0.62, yBot + hgt * 0.15, cz + r * 0.78, 0.09, hgt * 0.6, 0.05, true);
}

/** Pergola: corner posts, main beams, rafter row, optional shade slats.
 *  Terrace-pergola-roof is only a 1 ft roof band in 2D, so when h is small
 *  it renders as a full-depth roof plane at proper scale, not a miniature
 *  pergola with stub posts. */
function pergola(c: C, s: S, hex: string, slatted: boolean) {
  const dep = clamp(c.d, 1, 12);
  const m = M(c, s, hex, { main: true, w: c.w, ry: 0.25 }); // beams: grain along length, no plank bands across
  const pw = clamp(Math.min(c.w, dep) * 0.07, 0.16, 0.42);
  // v17.90: posts ALWAYS land on the terrace (floorY), never float —
  // a shallow 2D roof band used to render as a floating beam grid.
  const floorY = Math.min(c.y, c.floorY ?? c.y);
  const postsTo = (topY: number) => {
    if (topY - floorY < 0.2) return;
    for (const px of [c.x + pw / 2, c.x + c.w - pw / 2])
      for (const pz of [c.z + pw / 2, c.z + dep - pw / 2])
        B(c, m, px - pw / 2, floorY, pz - pw / 2, pw, topY - floorY, pw);
    // foot plates so posts read seated on the terrace slab
    for (const px of [c.x + pw / 2, c.x + c.w - pw / 2])
      for (const pz of [c.z + pw / 2, c.z + dep - pw / 2])
        B(c, M(c, 'stone', '#8D7E68'), px - pw * 0.8, floorY, pz - pw * 0.8, pw * 1.6, 0.12, pw * 1.6);
  };
  if (c.h < 2.5) {
    const beamY = c.y + c.h * 0.45, beamH = c.h * 0.55;
    postsTo(beamY);
    for (const px of [c.x, c.x + c.w - pw]) B(c, m, px, beamY, c.z, pw, beamH, dep);
    B(c, m, c.x, beamY, c.z + dep - pw, c.w, beamH, pw);
    B(c, m, c.x, beamY, c.z, c.w, beamH, pw);
    const n = c.el.divisions ? div(c, 7) : capN(c.w / 1.15, 3, 22);
    for (let i = 0; i < n; i++)
      B(c, i % 2 ? M(c, s, shade(hex, 0.88), { main: true }) : m,
        c.x + ((i + 0.5) * c.w) / n - 0.09, c.y + c.h - 0.18, c.z, 0.18, 0.18, dep);
    if (slatted) {
      const rows = capN(dep / 0.55, 3, 18);
      for (let i = 0; i < rows; i++)
        B(c, M(c, s, shade(hex, 1.08), { main: true }), c.x, c.y + c.h - 0.07, c.z + ((i + 0.5) * dep) / rows - 0.13, c.w, 0.07, 0.26);
    }
    return;
  }
  const postH = Math.max(0.6, c.h - 0.55);
  postsTo(c.y + postH);
  B(c, m, c.x, c.y + postH, c.z, c.w, 0.3, pw * 1.1);
  B(c, m, c.x, c.y + postH, c.z + dep - pw * 1.1, c.w, 0.3, pw * 1.1);
  const n = c.el.divisions ? div(c, 7) : capN(c.w / 1.15, 3, 22);
  for (let i = 0; i < n; i++)
    B(c, i % 2 ? M(c, s, shade(hex, 0.88), { main: true }) : m,
      c.x + ((i + 0.5) * c.w) / n - 0.09, c.y + postH + 0.3, c.z, 0.18, 0.24, dep);
  if (slatted) {
    const rows = capN(dep / 0.55, 3, 18);
    for (let i = 0; i < rows; i++)
      B(c, M(c, s, shade(hex, 1.08), { main: true }), c.x, c.y + c.h - 0.08, c.z + ((i + 0.5) * dep) / rows - 0.13, c.w, 0.08, 0.26);
  }
}

/** Gutter run along an eave only: 'front' = along x at z, 'side' = along z at x. */
function gutter(c: C, x: number, y: number, z: number, len: number, alongZ = false) {
  const m = M(c, 'metal', '#565D61', { metal: 0.7 });
  if (alongZ) B(c, m, x - 0.09, y - 0.16, z, 0.18, 0.16, len);
  else B(c, m, x, y - 0.16, z - 0.09, len, 0.16, 0.18);
}
/** Tile battens lying ON a slope: rows from eave point up to ridge point,
 *  each a box across `width` rotated to the slope angle (front/back slope). */
function battensFB(c: C, hex: string, eaveY: number, eaveZ: number, ridgeY: number, ridgeZ: number, x0: number, widthAt: (t: number) => [number, number]) {
  const m = M(c, 'brick', shade(hex, 0.8), { main: true });
  const slopeLen = Math.hypot(ridgeY - eaveY, ridgeZ - eaveZ);
  const rows = capN(slopeLen / 0.55, 2, 18);
  const rx = Math.atan2(-(ridgeY - eaveY), ridgeZ - eaveZ); // box z-axis along slope
  for (let i = 1; i < rows; i++) {
    const t = i / rows, [bx, bw] = widthAt(t);
    RB(c, m, bx + bw / 2, eaveY + (ridgeY - eaveY) * t + 0.04, eaveZ + (ridgeZ - eaveZ) * t,
      bw, 0.07, 0.18, rx, 0, 0);
  }
  void x0;
}

function roof(c: C): boolean {
  const kind = c.b.kind; const dep = clamp(c.d, 0.8, 12); // plan depth, anchored back on terrace
  const tile = c.c1 || '#9E4F35';
  switch (kind) {
    case 'staircase-mumty': roofRoom(c, c.c1 || '#EFE6D4', c.c2 || '#6B4A2F', false); return true;
    case 'staircase-mumty-room': roofRoom(c, c.c1 || '#F0E7D6', c.c2 || '#7A5233', true); return true;
    case 'lift-headroom': {
      roofRoom(c, c.c1 || '#E8E0CE', c.c2 || '#4A4F55', true);
      B(c, M(c, 'metal', c.ac || '#C9A227', { metal: 0.7 }), c.x + c.w * 0.14, c.y + c.h - 0.85, c.z + dep + 0.04, c.w * 0.34, 0.3, 0.06);
      return true;
    }
    case 'overhead-water-tank': {
      B(c, M(c, 'concrete', '#B9B4AA'), c.x, c.y, c.z, c.w, 0.28, dep);
      const r = Math.min(c.w, dep) * 0.46;
      tankBody(c, c.x + c.w / 2, c.y + 0.28, c.z + dep / 2, r, Math.max(0.5, c.h - 0.28 - 0.26));
      return true;
    }
    case 'overhead-water-tank-stand': {
      const legH = c.h * 0.42, r = Math.min(c.w, dep) * 0.44;
      const leg = M(c, 'metal', '#4A5054', { metal: 0.75 });
      for (const px of [c.x + c.w * 0.16, c.x + c.w * 0.84])
        for (const pz of [c.z + dep * 0.18, c.z + dep * 0.82])
          B(c, leg, px - 0.09, c.y, pz - 0.09, 0.18, legH, 0.18);
      B(c, leg, c.x + c.w * 0.1, c.y + legH - 0.16, c.z + dep * 0.12, c.w * 0.8, 0.16, dep * 0.76);
      c.k.bar(c.g, leg, c.x + c.w * 0.16, c.y + 0.1, c.x + c.w * 0.84, c.y + legH - 0.2, c.z + dep * 0.82, 0.07, 0.07);
      c.k.bar(c.g, leg, c.x + c.w * 0.16, c.y + legH - 0.2, c.x + c.w * 0.84, c.y + 0.1, c.z + dep * 0.82, 0.07, 0.07);
      tankBody(c, c.x + c.w / 2, c.y + legH, c.z + dep / 2, r, Math.max(0.5, c.h - legH - 0.26));
      return true;
    }
    case 'roof-pergola-canopy': pergola(c, 'wood', c.c1 || '#7A5233', false); return true;
    case 'terrace-pergola-roof': pergola(c, 'wood', c.c1 || '#6B4A2F', true); return true;
    case 'sloped-tile-roof': case 'sloped-canopy-roof': {
      // True mono-pitch in plan depth: low front eave (terrace edge) rising
      // to a high back ridge; battens lie on the slope, gutter at eave only.
      const eaveY = c.y + c.h * 0.18, ridgeY = c.y + c.h, fz = c.z + dep, bz = c.z;
      const roofM = M(c, 'brick', tile, { main: true, rough: 0.8 });
      poly(c, roofM, [[c.x, eaveY, fz], [c.x + c.w, eaveY, fz], [c.x + c.w, ridgeY, bz], [c.x, ridgeY, bz]]);
      poly(c, M(c, 'stucco', shade(c.c2 || '#EFE6D4', 0.88)), [[c.x + c.w, eaveY - 0.2, fz], [c.x, eaveY - 0.2, fz], [c.x, ridgeY - 0.2, bz], [c.x + c.w, ridgeY - 0.2, bz]]); // v17.83 roof plane thickness: soffit underside
      const fy = Math.min(c.y, c.floorY ?? c.y); // cheeks/back land on terrace
      poly(c, M(c, 'stucco', c.c2 || '#EFE6D4'), [[c.x, fy, fz], [c.x, eaveY, fz], [c.x, ridgeY, bz], [c.x, fy, bz]]); // left cheek
      poly(c, M(c, 'stucco', c.c2 || '#EFE6D4'), [[c.x + c.w, fy, bz], [c.x + c.w, ridgeY, bz], [c.x + c.w, eaveY, fz], [c.x + c.w, fy, fz]]); // right cheek
      poly(c, M(c, 'stucco', shade(c.c2 || '#EFE6D4', 0.94)), [[c.x, fy, bz], [c.x + c.w, fy, bz], [c.x + c.w, ridgeY, bz], [c.x, ridgeY, bz]]); // back wall
      battensFB(c, tile, eaveY, fz, ridgeY, bz, c.x, () => [c.x + 0.04, c.w - 0.08]);
      B(c, M(c, 'wood', c.c2 || '#5C4030'), c.x, eaveY - 0.22, fz - 0.06, c.w, 0.24, 0.14); // fascia
      gutter(c, c.x, eaveY - 0.22, fz + 0.1, c.w);
      RC(c, M(c, 'brick', shade(tile, 0.78), { main: true }), c.x + c.w / 2, ridgeY - 0.05, bz + 0.05, 0.16, c.w, 0, 0, Math.PI / 2);
      { const caps = capN(c.w / 0.85, 2, 24); // segmented ridge tile caps
        for (let i = 0; i < caps; i++) RC(c, M(c, 'brick', shade(tile, i % 2 ? 0.86 : 0.74), { main: true }),
          c.x + ((i + 0.5) * c.w) / caps, ridgeY - 0.03, bz + 0.05, 0.19, (c.w / caps) * 0.82, 0, 0, Math.PI / 2); }
      if (kind === 'sloped-canopy-roof') {
        const post = M(c, 'metal', c.c2 || '#3E4448', { metal: 0.75 });
        for (const px of [c.x + 0.18, c.x + c.w - 0.36])
          B(c, post, px, c.y, fz - 0.42, 0.18, Math.max(0.2, eaveY - c.y - 0.2), 0.18); // posts meet eave underside
      }
      return true;
    }
    case 'gable-roof-section': {
      // Ridge along plan depth; two true slopes, gable triangles front/back,
      // battens along depth on each slope, gutters at the two side eaves.
      const eaveY = c.y + c.h * 0.12, ridgeY = c.y + c.h, fz = c.z + dep, bz = c.z, cx = c.x + c.w / 2;
      const roofM = M(c, 'brick', tile, { main: true, rough: 0.8 });
      poly(c, roofM, [[c.x, eaveY, bz], [c.x, eaveY, fz], [cx, ridgeY, fz], [cx, ridgeY, bz]]); // left slope
      poly(c, M(c, 'stucco', shade(c.c2 || '#F0E7D6', 0.88)), [[c.x, eaveY - 0.2, fz], [c.x, eaveY - 0.2, bz], [cx, ridgeY - 0.2, bz], [cx, ridgeY - 0.2, fz]]); // soffit
      poly(c, roofM, [[c.x + c.w, eaveY, fz], [c.x + c.w, eaveY, bz], [cx, ridgeY, bz], [cx, ridgeY, fz]]); // right slope
      poly(c, M(c, 'stucco', shade(c.c2 || '#F0E7D6', 0.88)), [[c.x + c.w, eaveY - 0.2, bz], [c.x + c.w, eaveY - 0.2, fz], [cx, ridgeY - 0.2, fz], [cx, ridgeY - 0.2, bz]]); // soffit
      const gableM = M(c, 'stucco', c.c2 || '#F0E7D6');
      poly(c, gableM, [[c.x, c.y, fz], [c.x + c.w, c.y, fz], [cx, ridgeY, fz]]);
      poly(c, gableM, [[c.x + c.w, c.y, bz], [c.x, c.y, bz], [cx, ridgeY, bz]]);
      const bat = M(c, 'brick', shade(tile, 0.8), { main: true });
      const slopeLen = Math.hypot(c.w / 2, ridgeY - eaveY), rows = capN(slopeLen / 0.55, 2, 16);
      const rz = Math.atan2(ridgeY - eaveY, c.w / 2);
      for (let i = 1; i < rows; i++) {
        const t = i / rows, by = eaveY + (ridgeY - eaveY) * t + 0.04;
        RB(c, bat, c.x + (c.w / 2) * t, by, c.z + dep / 2, 0.18, 0.07, dep - 0.06, 0, 0, rz);
        RB(c, bat, c.x + c.w - (c.w / 2) * t, by, c.z + dep / 2, 0.18, 0.07, dep - 0.06, 0, 0, -rz);
      }
      RC(c, M(c, 'brick', shade(tile, 0.78), { main: true }), cx, ridgeY - 0.04, c.z + dep / 2, 0.17, dep, Math.PI / 2);
      gutter(c, c.x + 0.02, eaveY, bz, dep, true);
      gutter(c, c.x + c.w - 0.02, eaveY, bz, dep, true);
      B(c, gableM, cx - 0.4, c.y + c.h * 0.2, fz + 0.02, 0.8, c.h * 0.3, 0.08); // gable vent panel, proud of triangle
      return true;
    }
    case 'hip-roof-section': {
      // True hip: front/back slopes + sloped hip ends to a ridge along x.
      const eaveY = c.y + c.h * 0.12, ridgeY = c.y + c.h, fz = c.z + dep, bz = c.z;
      const hipX = Math.min(c.w * 0.24, dep * 0.45), ridgeZ = c.z + dep / 2;
      const rx0 = c.x + hipX, rx1 = c.x + c.w - hipX;
      const roofM = M(c, 'brick', tile, { main: true, rough: 0.8 });
      poly(c, roofM, [[c.x, eaveY, fz], [c.x + c.w, eaveY, fz], [rx1, ridgeY, ridgeZ], [rx0, ridgeY, ridgeZ]]); // front slope
      poly(c, M(c, 'stucco', '#E4DCCB'), [[c.x + c.w, eaveY - 0.2, fz], [c.x, eaveY - 0.2, fz], [rx0, ridgeY - 0.2, ridgeZ], [rx1, ridgeY - 0.2, ridgeZ]]); // soffit
      poly(c, roofM, [[c.x + c.w, eaveY, bz], [c.x, eaveY, bz], [rx0, ridgeY, ridgeZ], [rx1, ridgeY, ridgeZ]]); // back slope
      poly(c, M(c, 'stucco', '#E4DCCB'), [[c.x, eaveY - 0.2, bz], [c.x + c.w, eaveY - 0.2, bz], [rx1, ridgeY - 0.2, ridgeZ], [rx0, ridgeY - 0.2, ridgeZ]]); // soffit
      poly(c, roofM, [[c.x, eaveY, bz], [c.x, eaveY, fz], [rx0, ridgeY, ridgeZ]]); // left hip end
      poly(c, roofM, [[c.x + c.w, eaveY, fz], [c.x + c.w, eaveY, bz], [rx1, ridgeY, ridgeZ]]); // right hip end
      battensFB(c, tile, eaveY, fz, ridgeY, ridgeZ, c.x,
        (t) => [c.x + hipX * t + 0.04, c.w - hipX * 2 * t - 0.08]);
      battensFB(c, tile, eaveY, bz, ridgeY, ridgeZ, c.x,
        (t) => [c.x + hipX * t + 0.04, c.w - hipX * 2 * t - 0.08]);
      const hipM = M(c, 'brick', shade(tile, 0.72), { main: true });
      for (const [ex, ez, rxx] of [[c.x, fz, rx0], [c.x + c.w, fz, rx1], [c.x, bz, rx0], [c.x + c.w, bz, rx1]] as const)
        tube(c, hipM, [ex, eaveY + 0.03, ez], [rxx, ridgeY - 0.02, ridgeZ], 0.09); // hip rafters
      RC(c, hipM, (rx0 + rx1) / 2, ridgeY - 0.04, ridgeZ, 0.16, Math.max(0.3, rx1 - rx0), 0, 0, Math.PI / 2);
      gutter(c, c.x, eaveY, fz + 0.08, c.w);
      gutter(c, c.x, eaveY, bz - 0.08, c.w);
      gutter(c, c.x + 0.02, eaveY, bz, dep, true);
      gutter(c, c.x + c.w - 0.02, eaveY, bz, dep, true);
      return true;
    }
    case 'skylight': {
      // Curb + true sloped glass pyramid (4 planes) + flat top light.
      const curb = M(c, 'metal', c.c2 || c.ac || '#4A5054', { metal: 0.7 });
      const curbH = c.h * 0.24, topY = c.y + c.h;
      B(c, curb, c.x, c.y, c.z, c.w, curbH, dep);
      const glass = M(c, 'glass', c.c1 || '#9FC6D4', { main: true, rough: 0.12 });
      const ix = Math.min(c.w, dep) * 0.26, iz = Math.min(c.w, dep) * 0.26;
      const y0 = c.y + curbH, fz = c.z + dep, bz = c.z;
      poly(c, glass, [[c.x, y0, fz], [c.x + c.w, y0, fz], [c.x + c.w - ix, topY, fz - iz], [c.x + ix, topY, fz - iz]]);
      poly(c, glass, [[c.x + c.w, y0, bz], [c.x, y0, bz], [c.x + ix, topY, bz + iz], [c.x + c.w - ix, topY, bz + iz]]);
      poly(c, glass, [[c.x, y0, bz], [c.x, y0, fz], [c.x + ix, topY, fz - iz], [c.x + ix, topY, bz + iz]]);
      poly(c, glass, [[c.x + c.w, y0, fz], [c.x + c.w, y0, bz], [c.x + c.w - ix, topY, bz + iz], [c.x + c.w - ix, topY, fz - iz]]);
      B(c, glass, c.x + ix, topY - 0.06, bz + iz, c.w - ix * 2, 0.07, dep - iz * 2);
      for (const [ex, ez, tx, tz] of [[c.x, fz, c.x + ix, fz - iz], [c.x + c.w, fz, c.x + c.w - ix, fz - iz],
        [c.x, bz, c.x + ix, bz + iz], [c.x + c.w, bz, c.x + c.w - ix, bz + iz]] as const)
        tube(c, curb, [ex, y0, ez], [tx, topY, tz], 0.05); // hip bars
      const n = div(c, capN(c.w / 1.3, 2, 8));
      for (let i = 1; i < n; i++) {
        const mx = c.x + (c.w * i) / n, tx = c.x + ix + ((c.w - ix * 2) * i) / n;
        tube(c, curb, [mx, y0, fz], [tx, topY, fz - iz], 0.04); // front slope mullions
      }
      return true;
    }
    case 'solar-panel': {
      const frameM = M(c, 'metal', '#8A9299', { metal: 0.85, rough: 0.35 });
      // Panel faces front/up: low front edge, high back edge; SHORT legs at
      // front, TALL legs at back, both landing under the panel frame.
      const tilt = 0.42, ph = Math.min(c.h * 0.92, dep / Math.cos(tilt) * 0.96);
      const rise = ph * Math.sin(tilt), run = ph * Math.cos(tilt);
      const frontY = c.y + Math.max(0.35, c.h - rise - 0.12), backY = frontY + rise;
      const frontZ = c.z + dep - (dep - run) / 2, backZ = frontZ - run;
      const cx = c.x + c.w / 2, cy = (frontY + backY) / 2, cz = (frontZ + backZ) / 2;
      const legY = Math.min(c.y, c.floorY ?? c.y); // v17.91 legs land on terrace, not parapet top
      for (const px of [c.x + c.w * 0.12, c.x + c.w * 0.88]) {
        B(c, frameM, px - 0.07, legY, frontZ - 0.22, 0.14, frontY - legY, 0.14);
        B(c, frameM, px - 0.07, legY, backZ + 0.08, 0.14, backY - legY, 0.14);
        B(c, frameM, px - 0.16, legY, frontZ - 0.31, 0.32, 0.08, 0.32);
        B(c, frameM, px - 0.16, legY, backZ - 0.01, 0.32, 0.08, 0.32);
      }
      RB(c, frameM, cx, cy, cz, c.w, ph, 0.1, tilt - Math.PI / 2);
      RB(c, M(c, 'glass', c.c1 || '#1D3557', { main: true, rough: 0.12, metal: 0.3 }),
        cx, cy + Math.cos(tilt) * 0.06, cz + Math.sin(tilt) * 0.06, c.w - 0.18, ph - 0.18, 0.05, tilt - Math.PI / 2);
      const cols = div(c, capN(c.w / 1.1, 2, 14)), rows = capN(ph / 1.1, 2, 10);
      for (let i = 1; i < cols; i++)
        RB(c, frameM, c.x + (c.w * i) / cols, cy + Math.cos(tilt) * 0.09, cz + Math.sin(tilt) * 0.09, 0.035, ph - 0.2, 0.03, tilt - Math.PI / 2);
      for (let j = 1; j < rows; j++) {
        const off = (j / rows - 0.5) * ph;
        RB(c, frameM, cx, cy + off * Math.sin(tilt) + Math.cos(tilt) * 0.09,
          cz - off * Math.cos(tilt) + Math.sin(tilt) * 0.09, c.w - 0.2, 0.035, 0.03, tilt - Math.PI / 2);
      }
      return true;
    }
    case 'solar-water-heater': {
      const frameM = M(c, 'metal', '#8A9299', { metal: 0.85 });
      const tilt = 0.45, r = clamp(Math.min(c.w, c.h) * 0.16, 0.28, 1);
      const ph = Math.min(c.h * 0.8, dep / Math.cos(tilt) * 0.9);
      const rise = ph * Math.sin(tilt), run = ph * Math.cos(tilt);
      const frontY = c.y + Math.max(0.3, c.h - r * 2 - rise), backY = frontY + rise;
      const frontZ = c.z + dep - (dep - run) / 2, backZ = frontZ - run;
      const cx = c.x + c.w / 2, cy = (frontY + backY) / 2, cz = (frontZ + backZ) / 2;
      const legY = Math.min(c.y, c.floorY ?? c.y); // v17.91 legs land on terrace, not parapet top
      for (const px of [c.x + c.w * 0.14, c.x + c.w * 0.86]) {
        B(c, frameM, px - 0.07, legY, frontZ - 0.22, 0.14, frontY - legY, 0.14);
        B(c, frameM, px - 0.07, legY, backZ + 0.05, 0.14, backY + r * 1.2 - legY, 0.14); // tall back legs carry tank
        B(c, frameM, px - 0.16, legY, frontZ - 0.31, 0.32, 0.08, 0.32);
        B(c, frameM, px - 0.16, legY, backZ - 0.04, 0.32, 0.08, 0.32);
      }
      RB(c, frameM, cx, cy, cz, c.w * 0.92, ph, 0.1, tilt - Math.PI / 2);
      RB(c, M(c, 'glass', c.c2 || '#274B63', { rough: 0.15 }),
        cx, cy + Math.cos(tilt) * 0.06, cz + Math.sin(tilt) * 0.06, c.w * 0.84, ph - 0.16, 0.05, tilt - Math.PI / 2);
      const tankY = Math.min(c.y + c.h - r, backY + r * 0.85);
      RC(c, M(c, 'metal', c.c1 || '#D8DEE2', { main: true, metal: 0.6, rough: 0.35 }), cx, tankY, backZ + r * 0.4, r, c.w * 0.88, 0, 0, Math.PI / 2);
      RC(c, M(c, 'metal', '#B8542F', { metal: 0.6 }), cx - c.w * 0.3, tankY, backZ + r * 0.4, r * 1.02, 0.12, 0, 0, Math.PI / 2);
      RC(c, M(c, 'metal', '#B8542F', { metal: 0.6 }), cx + c.w * 0.3, tankY, backZ + r * 0.4, r * 1.02, 0.12, 0, 0, Math.PI / 2);
      return true;
    }
    case 'roof-terrace-planter': case 'roof-garden-bed': {
      const hex = c.c1 || (kind === 'roof-garden-bed' ? '#8A6642' : '#B9A888');
      const s: S = kind === 'roof-garden-bed' ? 'wood' : 'stone';
      const bh = c.h * 0.52;
      B(c, M(c, s, hex, { main: true }), c.x, c.y, c.z, c.w, bh, dep);
      B(c, M(c, s, shade(hex, 1.1), { main: true }), c.x, c.y + bh - 0.12, c.z - 0.07, c.w, 0.14, dep + 0.14);
      B(c, M(c, 'stucco', '#3E2F22', { rough: 1 }), c.x + 0.12, c.y + bh, c.z + 0.12, c.w - 0.24, 0.1, dep - 0.24);
      joints(c, hex, 1.6, 0, c.z + dep + 0.08);
      const n = capN(c.w / 2.2, 1, 8);
      for (let i = 0; i < n; i++)
        foliage(c, c.x + ((i + 0.5) * c.w) / n, c.y + bh + c.h * 0.16, c.z + dep / 2,
          Math.min(c.w / n, dep) * 0.52, c.h * 0.18, 1200 + i * 37, kind === 'roof-garden-bed');
      return true;
    }
    case 'roof-access-hatch': {
      const m = M(c, 'metal', c.c1 || '#6A7076', { main: true, metal: 0.7 });
      B(c, M(c, 'concrete', '#B9B4AA'), c.x, c.y, c.z, c.w, c.h * 0.45, dep);
      RB(c, m, c.x + c.w / 2, c.y + c.h * 0.62, c.z + dep / 2, c.w * 0.94, 0.14, dep * 0.94, -0.1);
      joints(c, c.c1 || '#6A7076', c.w / 2, 0, c.z + dep + 0.08);
      c.k.bar(c.g, M(c, 'metal', '#2E2A26', { metal: 0.8 }), c.x + c.w * 0.38, c.y + c.h * 0.78, c.x + c.w * 0.62, c.y + c.h * 0.78, c.z + dep * 0.82, 0.07, 0.07);
      for (const hx of [0.2, 0.8]) B(c, M(c, 'metal', '#2E2A26', { metal: 0.8 }), c.x + c.w * hx - 0.12, c.y + c.h * 0.48, c.z + dep * 0.06, 0.24, 0.16, 0.12);
      return true;
    }
    case 'chimney': {
      const hex = c.c1 || '#A85B40'; const cw = Math.min(c.w, dep) * 0.78;
      const cx = c.x + c.w / 2, cz = c.z + dep / 2;
      B(c, M(c, 'brick', hex, { main: true }), cx - cw / 2, c.y, cz - cw / 2, cw, c.h * 0.78, cw);
      B(c, M(c, 'brick', shade(hex, 0.88), { main: true }), cx - cw * 0.58, c.y + c.h * 0.78, cz - cw * 0.58, cw * 1.16, c.h * 0.1, cw * 1.16);
      B(c, M(c, 'concrete', '#C9C2B4'), cx - cw * 0.62, c.y + c.h * 0.88, cz - cw * 0.62, cw * 1.24, 0.14, cw * 1.24);
      c.k.cyl(c.g, M(c, 'stucco', '#8A5A44'), cx, c.y + c.h * 0.88 + 0.14, cz, cw * 0.26, Math.max(0.08, c.h * 0.12 - 0.18));
      c.k.cyl(c.g, dark(c, '#222222'), cx, c.y + c.h - 0.06, cz, cw * 0.19, 0.05);
      joints(c, hex, 0, c.h / 6, cz + cw / 2 + 0.02);
      return true;
    }
    case 'roof-vent': {
      const cx = c.x + c.w / 2, cz = c.z + dep / 2, r = Math.min(c.w, dep) * 0.3;
      const m = M(c, 'metal', c.c1 || '#9AA3AB', { main: true, metal: 0.8, rough: 0.4 });
      B(c, M(c, 'concrete', '#B9B4AA'), cx - r * 1.5, c.y, cz - r * 1.5, r * 3, 0.2, r * 3);
      c.k.cyl(c.g, m, cx, c.y + 0.2, cz, r, c.h * 0.62);
      for (let i = 0; i < 3; i++) c.k.cyl(c.g, M(c, 'metal', shade(c.c1 || '#9AA3AB', 0.75), { metal: 0.8 }), cx, c.y + c.h * (0.34 + i * 0.14), cz, r * 1.06, 0.07);
      // Stepped cone cap.
      for (let i = 0; i < 4; i++) c.k.cyl(c.g, m, cx, c.y + c.h * 0.8 + i * c.h * 0.04, cz, r * (1.45 - i * 0.3), c.h * 0.045);
      c.k.sphere(c.g, m, cx, c.y + c.h - r * 0.3, cz, r * 0.3);
      return true;
    }
    case 'terrace-shade-sail': {
      // Horizontal-ish sail in plan: two high front corners, one lower back
      // corner, poles under each corner, cables along the edges.
      const pole = M(c, 'metal', '#4A5054', { metal: 0.8 });
      const fz = c.z + dep;
      const pts: [number, number, number][] = [
        [c.x + 0.15, c.y + c.h, fz - 0.15],
        [c.x + c.w - 0.15, c.y + c.h * 0.9, fz - 0.15],
        [c.x + c.w * 0.55, c.y + c.h * 0.74, c.z + 0.15],
      ];
      for (const [px, py, pz] of pts) c.k.cyl(c.g, pole, px, c.y, pz, 0.07, py - c.y);
      poly(c, M(c, 'stucco', c.c1 || '#E8DCC2', { main: true, rough: 0.9 }), pts, true);
      for (let i = 0; i < 3; i++) tube(c, pole, pts[i], pts[(i + 1) % 3], 0.03);
      return true;
    }
    default: return false;
  }
}

/* ------------------------------ structural ------------------------------ */

/** Layered horizontal band: main field, groove lines, proud top/bottom lips. */
function band(c: C, s: S, hex: string, lips: number, _led = false) {
  void _led; // bands/cornices carry no invented LED strip
  const dep = clamp(c.d, 0.08, 4);
  const m = M(c, s, hex, { main: true });
  B(c, m, c.x, c.y + c.h * 0.14, c.z, c.w, c.h * 0.72, dep * 0.82);
  for (let i = 0; i < lips; i++) {
    const t = lips === 1 ? 0 : i / (lips - 1);
    B(c, M(c, s, shade(hex, 0.92 + t * 0.14), { main: true }),
      c.x - 0.04 * t, c.y + c.h * (0.8 + t * 0.07), c.z, c.w + 0.08 * t, c.h * 0.13, dep * (0.88 + t * 0.14));
    B(c, M(c, s, shade(hex, 0.9), { main: true }),
      c.x - 0.03 * t, c.y + c.h * (0.02 + t * 0.05), c.z, c.w + 0.06 * t, c.h * 0.11, dep * (0.86 + t * 0.12));
  }
  joints(c, hex, c.el.divisions ? c.w / div(c, 1) : 2.6, 0, c.z + dep * 0.82 + 0.02);
  return dep;
}

/** Cantilever slab: fascia, wood soffit underneath, LED row, edge trim. */
function cantilever(c: C, hex: string, soffitHex: string, withLed = false) {
  const dep = clamp(c.d, 0.3, 8);
  const slabH = clamp(c.h * 0.55, 0.28, 1.1);
  const topY = c.y + c.h - slabH;
  B(c, M(c, 'concrete', hex, { main: true }), c.x, topY, c.z, c.w, slabH, dep);
  B(c, M(c, 'wood', soffitHex), c.x + 0.08, topY - 0.09, c.z + 0.08, c.w - 0.16, 0.09, dep - 0.16);
  const n = capN(c.w / 0.55, 3, 40);
  for (let i = 0; i < n; i++) B(c, M(c, 'wood', shade(soffitHex, 0.82)), c.x + ((i + 0.5) * c.w) / n - 0.035, topY - 0.13, c.z + 0.1, 0.07, 0.05, dep - 0.2, true);
  // v17.64 entrance canopy read: dark front fascia, wood soffit, and a
  // row of emissive downlight discs under the soffit (2D canopy lights).
  B(c, M(c, 'metal', c.ac || '#2E3338', { metal: 0.55, rough: 0.5 }), c.x - 0.04, topY, c.z + dep - 0.14, c.w + 0.08, slabH, 0.16);
  B(c, M(c, 'metal', c.ac || shade(hex, 0.6), { metal: 0.65 }), c.x - 0.04, topY + slabH - 0.1, c.z + dep - 0.06, c.w + 0.08, 0.1, 0.12);
  const dn = capN(c.w / 2.8, 2, 8);
  for (let i = 0; i < dn; i++) {
    const lx = c.x + (c.w * (i + 0.5)) / dn;
    c.k.cyl(c.g, M(c, 'metal', '#26292D', { metal: 0.6 }), lx, topY - 0.16, c.z + dep * 0.58, 0.18, 0.04);
    c.k.cyl(c.g, c.k.led(), lx, topY - 0.17, c.z + dep * 0.58, 0.135, 0.045);
  }
  if (withLed) ledH(c, c.x + 0.2, topY + slabH * 0.45, c.z + dep + 0.02, c.w - 0.4);
  return dep;
}

function corbelUnit(c: C, cx: number, wdt: number, hex: string) {
  const dep = clamp(c.d, 0.08, 6);
  const m = M(c, 'stone', hex, { main: true });
  const steps = 4;
  for (let i = 0; i < steps; i++) {
    const t = i / steps;
    B(c, i % 2 ? M(c, 'stone', shade(hex, 0.9), { main: true }) : m,
      cx - (wdt * (0.55 + t * 0.45)) / 2, c.y + (c.h * i) / steps, c.z, wdt * (0.55 + t * 0.45), c.h / steps, dep * (0.45 + t * 0.55));
  }
  const capW = Math.min(wdt * 1.12, c.w), capX = clamp(cx - capW / 2, c.x, c.x + c.w - capW);
  B(c, M(c, 'stone', shade(hex, 1.08), { main: true }), capX, Math.min(c.y + c.h - 0.1, c.y + c.h - 0.12), c.z, capW, 0.12, dep * 1.05);
}

function structural(c: C): boolean {
  const kind = c.b.kind; const dep = clamp(c.d, 0.08, 8);
  const hex = c.c1 || '#E9DFCB'; const stone = c.c1 || '#CBB894';
  switch (kind) {
    case 'horizontal-band': band(c, 'stucco', hex, 2, true); return true;
    case 'continuous-lintel-band': band(c, 'concrete', c.c1 || '#DCD2BE', 1, true); return true;
    case 'architrave-band': {
      band(c, 'stone', stone, 3);
      const n = capN(c.w / 0.9, 3, 30);
      for (let i = 0; i < n; i++) B(c, M(c, 'stone', shade(stone, 0.85), { main: true }), c.x + ((i + 0.5) * c.w) / n - 0.14, c.y + c.h * 0.3, c.z + clamp(dep, 0.08, 4) * 0.82, 0.28, c.h * 0.42, 0.08);
      return true;
    }
    case 'plinth-band': {
      band(c, 'stone', c.c1 || '#8F8271', 2);
      B(c, M(c, 'stone', shade(c.c1 || '#8F8271', 0.72), { main: true }), c.x - 0.05, c.y, c.z, c.w + 0.1, c.h * 0.18, clamp(dep, 0.08, 4) * 1.05);
      return true;
    }
    case 'stone-pillar-band': {
      band(c, 'stone', stone, 1);
      const n = capN(c.w / 2.4, 2, 14);
      for (let i = 0; i <= n; i++) B(c, M(c, 'stone', shade(stone, 0.88), { main: true }), c.x + (c.w * i) / n - 0.16, c.y, c.z, 0.32, c.h, clamp(dep, 0.08, 4) * 1.08);
      return true;
    }
    case 'stepped-parapet-band': {
      const steps = 3, m = M(c, 'stucco', hex, { main: true });
      for (let i = 0; i < steps; i++)
        B(c, i === 1 ? M(c, 'stucco', c.c2 || shade(hex, 0.9)) : m,
          c.x + (c.w * i * 0.06), c.y + (c.h * i) / steps, c.z, c.w * (1 - i * 0.12), c.h / steps, clamp(dep, 0.08, 4) * (1 - i * 0.16));
      { const cm = M(c, 'stone', c.ac || shade(hex, 0.8)), cw2 = c.w * 0.76, n2 = capN(cw2 / 2.6, 1, 12);
        for (let i = 0; i < n2; i++) B(c, cm, c.x + c.w * 0.12 + (i * cw2) / n2 + 0.025, c.y + c.h - 0.11, c.z - 0.03, cw2 / n2 - 0.05, 0.12, clamp(dep, 0.08, 4) * 0.84); // coping modules
        B(c, dark(c, hex), c.x + c.w * 0.12, c.y + c.h - 0.2, c.z + clamp(dep, 0.08, 4) * 0.72, cw2, 0.05, 0.08, true); } // drip shadow
      return true;
    }
    case 'cornice': band(c, 'stucco', hex, 3, true); return true;
    case 'dentil-cornice': {
      const d2 = clamp(dep, 0.08, 4);
      B(c, M(c, 'stucco', hex, { main: true }), c.x - 0.06, c.y + c.h * 0.72, c.z, c.w + 0.12, c.h * 0.28, d2);
      B(c, M(c, 'stucco', shade(hex, 0.92), { main: true }), c.x, c.y + c.h * 0.58, c.z, c.w, c.h * 0.14, d2 * 0.88);
      const n = capN(c.w / 0.62, 3, 40), m = M(c, 'stucco', shade(hex, 0.96), { main: true });
      for (let i = 0; i < n; i++) B(c, m, c.x + ((i + 0.5) * c.w) / n - 0.14, c.y + c.h * 0.2, c.z + d2 * 0.3, 0.28, c.h * 0.38, d2 * 0.55);
      B(c, M(c, 'stucco', shade(hex, 0.88), { main: true }), c.x, c.y, c.z, c.w, c.h * 0.2, d2 * 0.8);
      return true;
    }
    case 'cove-cornice': {
      // Quarter-cove approximated by stacked strips stepping out as they rise.
      const d2 = clamp(dep, 0.08, 4), strips = 6;
      for (let i = 0; i < strips; i++) {
        const t = i / (strips - 1), ease = Math.sin(t * Math.PI * 0.5);
        B(c, M(c, 'stucco', shade(hex, 0.9 + t * 0.14), { main: true }),
          c.x - 0.05 * ease, c.y + (c.h * 0.78 * i) / strips, c.z, c.w + 0.1 * ease, c.h * 0.78 / strips + 0.02, d2 * (0.45 + ease * 0.55));
      }
      B(c, M(c, 'stucco', shade(hex, 1.05), { main: true }), c.x - 0.07, c.y + c.h * 0.82, c.z, c.w + 0.14, c.h * 0.18, d2 * 1.06);
      return true;
    }
    case 'c-channel-box-band': {
      const d2 = clamp(dep, 0.08, 6), m = M(c, 'metal', c.c1 || '#4A5054', { main: true, metal: 0.7 });
      B(c, M(c, 'metal', shade(c.c1 || '#4A5054', 0.7), { metal: 0.7 }), c.x, c.y + c.h * 0.16, c.z, c.w, c.h * 0.68, d2 * 0.4);
      B(c, m, c.x - 0.05, c.y + c.h * 0.84, c.z, c.w + 0.1, c.h * 0.16, d2);
      B(c, m, c.x - 0.05, c.y, c.z, c.w + 0.1, c.h * 0.16, d2);
      B(c, m, c.x - 0.05, c.y, c.z + d2 * 0.82, 0.14, c.h, d2 * 0.18);
      B(c, m, c.x + c.w - 0.09, c.y, c.z + d2 * 0.82, 0.14, c.h, d2 * 0.18);
      return true;
    }
    case 'beam-projection': case 'drop-beam': {
      const d2 = clamp(dep, 0.08, 6);
      B(c, M(c, 'concrete', hex, { main: true }), c.x, c.y + c.h * 0.12, c.z, c.w, c.h * 0.76, d2);
      B(c, M(c, 'wood', c.c2 || '#7A5233'), c.x + 0.06, c.y, c.z + 0.06, c.w - 0.12, c.h * 0.12, d2 - 0.12);
      joints(c, hex, 3, 0, c.z + d2 + 0.02);

      return true;
    }
    case 'cantilever-slab-leds': cantilever(c, hex, c.c2 || '#8A5A36', true); return true;
    case 'cantilever-slab-projection': {
      cantilever(c, hex, c.c2 || '#9A6B42');
      const fin = M(c, 'concrete', shade(hex, 0.9), { main: true });
      const slabH = clamp(c.h * 0.55, 0.28, 1.1), finTop = c.y + c.h - slabH - 0.09; // fins REACH slab soffit
      for (const px of [c.x + c.w * 0.08, c.x + c.w * 0.92])
        B(c, fin, px - 0.09, c.y, c.z, 0.18, Math.max(0.1, finTop - c.y), clamp(dep, 0.3, 8) * 0.85);
      return true;
    }
    case 'cantilever-soffit-slab': cantilever(c, c.c1 || '#EFE6D4', c.c2 || '#6B4A2F'); return true;
    case 'sunshade-chajja': {
      const d2 = clamp(dep, 0.4, 6);
      const slabY = c.y + c.h * 0.78;
      RB(c, M(c, 'concrete', hex, { main: true }), c.x + c.w / 2, slabY, c.z + d2 / 2, c.w, 0.16, d2, 0.1);
      // v17.64 entrance canopy: wood soffit underside + downlight discs
      B(c, M(c, 'wood', c.c2 || '#8A5A36'), c.x + 0.05, slabY - 0.16, c.z + 0.05, c.w - 0.1, 0.07, d2 - 0.12, true);
      { const dn = capN(c.w / 2.8, 2, 6);
        for (let i = 0; i < dn; i++) c.k.cyl(c.g, c.k.led(), c.x + (c.w * (i + 0.5)) / dn, slabY - 0.21, c.z + d2 * 0.58, 0.13, 0.045); }
      B(c, M(c, 'wood', c.c2 || '#7A5233'), c.x, slabY - d2 * 0.05 - 0.34, c.z + d2 - 0.14, c.w, 0.36, 0.14);
      const n = div(c, capN(c.w / 1.8, 2, 12)), br = M(c, 'metal', '#3E4448', { metal: 0.75 });
      for (let i = 0; i < n; i++) {
        const bx = c.x + ((i + 0.5) * c.w) / n;
        // Diagonal bracket: wall at element base -> underside near slab front.
        tube(c, br, [bx, c.y + 0.06, c.z + 0.06], [bx, slabY - d2 * 0.045 - 0.1, c.z + d2 * 0.86], 0.055);
        B(c, br, bx - 0.09, c.y, c.z, 0.18, 0.3, 0.1); // wall plate
      }
      return true;
    }
    case 'vertical-fin': case 'vertical-ms-louver-fins': {
      const d2 = clamp(dep, 0.2, 5);
      if (kind === 'vertical-fin') {
        // Real fin PLATES projecting from the wall with air gaps between
        // (was one solid slab filling the whole element box). A narrow
        // element gets a single centred fin; wider elements get an array.
        const finHex = c.c1 || '#FAF6ED';
        const finM = M(c, 'stucco', finHex, { main: true });
        const edgeM = M(c, 'stucco', shade(finHex, 0.84), { main: true });
        const n = div(c, capN(c.w / 0.95, 1, 24)), pitch = c.w / n;
        const t = clamp(pitch * 0.24, 0.1, 0.26);
        // Slim wall rails the fins hang from (top/bottom, shallow).
        B(c, edgeM, c.x, c.y + c.h - 0.14, c.z, c.w, 0.14, 0.16);
        B(c, edgeM, c.x, c.y, c.z, c.w, 0.14, 0.16);
        for (let i = 0; i < n; i++) {
          const fx = c.x + (i + 0.5) * pitch - t / 2;
          B(c, finM, fx, c.y, c.z, t, c.h, d2); // fin plate, deep in z
          B(c, edgeM, fx - 0.02, c.y + 0.03, c.z + d2 - 0.05, t + 0.04, c.h - 0.06, 0.07); // front edge cap
        }
        return true;
      }
      const m = M(c, 'metal', c.c1 || '#3E4448', { main: true, metal: 0.8 });
      B(c, M(c, 'metal', '#2E2A26', { metal: 0.7 }), c.x, c.y + c.h - 0.14, c.z, c.w, 0.14, 0.2);
      B(c, M(c, 'metal', '#2E2A26', { metal: 0.7 }), c.x, c.y, c.z, c.w, 0.14, 0.2);
      const n = div(c, capN(c.w / 0.62, 2, 36));
      for (let i = 0; i < n; i++) {
        const bx = c.x + ((i + 0.5) * c.w) / n;
        RB(c, m, bx, c.y + c.h / 2, c.z + d2 / 2, 0.07, c.h - 0.2, d2, 0, 0.38);
      }
      return true;
    }
    case 'decorative-rafters': {
      const d2 = clamp(dep, 0.8, 5);
      B(c, M(c, 'wood', shade(c.c1 || '#EDE4D3', 0.85), { main: true }), c.x, c.y + c.h - 0.3, c.z, c.w, 0.3, 0.3);
      const n = div(c, capN(c.w / 1.05, 3, 26)), m = M(c, 'wood', c.c1 || '#EDE4D3', { main: true });
      for (let i = 0; i < n; i++) {
        const bx = c.x + ((i + 0.5) * c.w) / n;
        RB(c, m, bx, c.y + c.h * 0.55, c.z + d2 / 2, 0.2, 0.3, d2, 0.1);
        B(c, M(c, 'wood', shade(c.c1 || '#EDE4D3', 1.15), { main: true }), bx - 0.13, c.y + c.h * 0.55 - d2 * 0.05 - 0.2, c.z + d2 - 0.1, 0.26, 0.42, 0.12);
      }
      return true;
    }
    case 'pergola': pergola(c, 'wood', c.c1 || '#EFE7D8', true); return true;
    case 'plinth-steps': {
      const d2 = clamp(dep, 0.8, 6), n = capN(c.h / 0.55, 2, 12);
      const m = M(c, 'stone', c.c1 || '#B9A888', { main: true });
      for (let i = 0; i < n; i++) {
        const t = (i + 1) / n;
        B(c, i % 2 ? M(c, 'stone', shade(c.c1 || '#B9A888', 0.93), { main: true }) : m,
          c.x + (c.w * (1 - t) * 0.04), c.y + (c.h * i) / n, c.z, c.w * (1 - (1 - t) * 0.08), c.h / n, d2 * (1.15 - t * 0.55));
        B(c, M(c, 'metal', c.ac || '#8A7A5C', { metal: 0.5 }), c.x, c.y + (c.h * (i + 1)) / n - 0.05, c.z + d2 * (1.15 - t * 0.55) - 0.08, c.w, 0.05, 0.08, true);
      }
      return true;
    }
    case 'square-column': case 'pilaster': {
      const flat = kind === 'pilaster';
      const d2 = flat ? clamp(dep, 0.08, 2) : clamp(dep, 0.2, 6);
      const m = M(c, 'stucco', hex, { main: true });
      // v17.83 fixed-inch order: 9in plinth, 4in base bead, shaft,
      // 4in necking, 6in echinus, 6in abacus (capped on short columns)
      const pl = Math.min(0.75, c.h * 0.1), bead = Math.min(0.34, c.h * 0.05);
      const neck = Math.min(0.34, c.h * 0.05), ech = Math.min(0.5, c.h * 0.07), ab = Math.min(0.5, c.h * 0.07);
      const shaftY = c.y + pl + bead, shaftH = Math.max(0.2, c.h - pl - bead - neck - ech - ab);
      B(c, M(c, 'stone', shade(hex, 0.88)), c.x - 0.08, c.y, c.z - 0.04, c.w + 0.16, pl, d2 + 0.12);
      B(c, M(c, 'stone', shade(hex, 0.96)), c.x - 0.04, c.y + pl, c.z - 0.02, c.w + 0.08, bead, d2 + 0.06);
      B(c, m, c.x, shaftY, c.z, c.w, shaftH, d2);
      joints(c, hex, c.w / 3, 0, c.z + d2 + 0.02);
      B(c, M(c, 'stone', shade(hex, 0.94)), c.x - 0.04, shaftY + shaftH, c.z - 0.02, c.w + 0.08, neck, d2 + 0.06);
      B(c, M(c, 'stone', shade(hex, 1.0)), c.x - 0.09, shaftY + shaftH + neck, c.z - 0.045, c.w + 0.18, ech, d2 + 0.12);
      B(c, M(c, 'stone', shade(hex, 1.05)), c.x - 0.12, c.y + c.h - ab, c.z - 0.06, c.w + 0.24, ab, d2 + 0.18);
      return true;
    }
    case 'round-column': {
      // Diameter from element WIDTH (not depth): shaft 0.82w, base/capital
      // flare to full width, all inside the bbox.
      const rBase = c.w / 2, r = c.w * 0.41, cx = c.x + c.w / 2, cz = c.z + rBase;
      const m = M(c, 'stucco', hex, { main: true });
      const pl2 = Math.min(0.75, c.h * 0.1), bead2 = Math.min(0.34, c.h * 0.05);
      const neck2 = Math.min(0.34, c.h * 0.05), ech2 = Math.min(0.5, c.h * 0.07), ab2 = Math.min(0.5, c.h * 0.07);
      const shaftY2 = c.y + pl2 + bead2, shaftH2 = Math.max(0.2, c.h - pl2 - bead2 - neck2 - ech2 - ab2);
      c.k.cyl(c.g, M(c, 'stone', shade(hex, 0.88)), cx, c.y, cz, rBase, pl2);
      c.k.cyl(c.g, M(c, 'stone', shade(hex, 0.96)), cx, c.y + pl2, cz, rBase * 0.94, bead2);
      c.k.cyl(c.g, m, cx, shaftY2, cz, r, shaftH2);
      for (let i = 0; i < 7; i++) {
        const a = -0.9 + i * 0.3;
        B(c, dark(c, hex), cx + Math.sin(a) * (r + 0.012) - 0.025, shaftY2 + 0.1,
          cz + Math.cos(a) * (r + 0.012) - 0.02, 0.05, Math.max(0.2, shaftH2 - 0.2), 0.04, true);
      }
      c.k.cyl(c.g, M(c, 'stone', shade(hex, 0.94)), cx, shaftY2 + shaftH2, cz, rBase * 0.92, neck2);
      c.k.cyl(c.g, M(c, 'stone', shade(hex, 1.0)), cx, shaftY2 + shaftH2 + neck2, cz, rBase * 1.02, ech2);
      B(c, M(c, 'stone', shade(hex, 1.05)), c.x, c.y + c.h - ab2, cz - rBase, c.w, ab2, c.w);
      return true;
    }
    case 'column-capital': {
      const d2 = clamp(dep, 0.08, 6), m = M(c, 'stone', stone, { main: true });
      B(c, m, c.x + c.w * 0.18, c.y, c.z + d2 * 0.18, c.w * 0.64, c.h * 0.3, d2 * 0.64);
      for (let i = 0; i < 3; i++) {
        const t = i / 2;
        B(c, M(c, 'stone', shade(stone, 0.94 + t * 0.1), { main: true }),
          c.x + c.w * (0.14 - t * 0.12), c.y + c.h * (0.3 + i * 0.17), c.z + d2 * (0.14 - t * 0.12),
          c.w * (0.72 + t * 0.24), c.h * 0.17, d2 * (0.72 + t * 0.24));
      }
      const n = capN(c.w / 0.55, 3, 18);
      for (let i = 0; i < n; i++) c.k.sphere(c.g, M(c, 'stone', shade(stone, 0.85), { main: true }), c.x + ((i + 0.5) * c.w) / n, c.y + c.h * 0.68, c.z + d2 * 0.94, 0.09);
      B(c, M(c, 'stone', shade(stone, 1.08), { main: true }), c.x - 0.05, c.y + c.h * 0.84, c.z - 0.03, c.w + 0.1, c.h * 0.16, d2 + 0.08);
      return true;
    }
    case 'corner-pillar-groove': case 'corner-column-cladding': {
      const d2 = clamp(dep, 0.4, 5);
      const clad = kind === 'corner-column-cladding';
      const baseHex = clad ? stone : hex;
      const m = clad ? M(c, 'stone', stone, { main: true }) : M(c, 'stucco', hex, { main: true });
      const left = cornerAt(c) === 'left';
      const legW = Math.min(c.w * 0.55, Math.max(0.4, d2 * 0.6));
      // Front leg across the facade + return leg wrapping the corner BACK
      // along the side wall (-z from the front face) on the correct side.
      B(c, m, c.x, c.y, c.z, c.w, c.h, legW);
      B(c, M(c, clad ? 'stone' : 'stucco', shade(baseHex, 0.9), { main: true }),
        left ? c.x : c.x + c.w - legW, c.y, c.z - d2, legW, c.h, d2 + legW);
      joints(c, baseHex, c.w / 3, clad ? 1.6 : 0, c.z + legW + 0.02);
      B(c, dark(c, baseHex), left ? c.x + legW - 0.035 : c.x + c.w - legW - 0.035,
        c.y + 0.1, c.z + legW - 0.02, 0.07, c.h - 0.2, 0.06, true); // corner fold groove
      B(c, M(c, 'stone', shade(baseHex, 1.06)), c.x - 0.04, c.y + c.h - 0.16, c.z - 0.02, c.w + 0.08, 0.16, legW + 0.08);
      B(c, M(c, 'stone', shade(baseHex, 1.06)),
        (left ? c.x : c.x + c.w - legW) - 0.04, c.y + c.h - 0.16, c.z - d2 - 0.02, legW + 0.08, 0.16, d2 + legW + 0.08);
      return true;
    }
    case 'arch': {
      const d2 = clamp(dep, 0.3, 4);
      const iw = c.w * 0.68, springY = c.h * 0.52;
      // Elliptical arcs (rx=w/2, ry=h-spring) so a wide/short arch never
      // overshoots its bbox the way a circular arc did.
      const s = new THREE.Shape();
      s.moveTo(0, 0); s.lineTo(c.w, 0); s.lineTo(c.w, springY);
      s.absellipse(c.w / 2, springY, c.w / 2, c.h - springY, 0, Math.PI, false, 0);
      s.lineTo(0, 0);
      const hole = new THREE.Path();
      const hx = (c.w - iw) / 2, innerRy = (c.h - springY) * 0.72;
      hole.moveTo(hx, 0); hole.lineTo(hx + iw, 0); hole.lineTo(hx + iw, springY);
      hole.absellipse(c.w / 2, springY, iw / 2, innerRy, 0, Math.PI, false, 0);
      hole.lineTo(hx, 0);
      s.holes.push(hole);
      c.k.extrude(c.g, M(c, 'stone', stone, { main: true, rx: 0.25, ry: 0.25 }), s, c.x, c.y, c.z, d2);
      const trim = M(c, 'stone', shade(stone, 0.85), { main: true });
      // Keystone seated IN the arch band at the crown: spans inner->outer
      // arc, slight proud face, no spike above the bbox.
      const crownIn = springY + innerRy, crownOut = c.h, kw = clamp(c.w * 0.14, 0.3, 0.9);
      B(c, trim, c.x + c.w / 2 - kw / 2, c.y + crownIn - 0.04, c.z - 0.03, kw,
        Math.max(0.18, crownOut - crownIn + 0.02), d2 + 0.1);
      B(c, trim, c.x - 0.06, c.y + springY - 0.14, c.z - 0.03, hx + 0.12, 0.26, d2 + 0.08);
      B(c, trim, c.x + c.w - hx - 0.06, c.y + springY - 0.14, c.z - 0.03, hx + 0.12, 0.26, d2 + 0.08);
      B(c, trim, c.x - 0.06, c.y, c.z - 0.03, hx + 0.12, 0.3, d2 + 0.08);
      B(c, trim, c.x + c.w - hx - 0.06, c.y, c.z - 0.03, hx + 0.12, 0.3, d2 + 0.08);
      return true;
    }
    case 'drop-wall': {
      const d2 = clamp(dep, 0.08, 6);
      B(c, M(c, 'stucco', hex, { main: true }), c.x, c.y + c.h * 0.16, c.z, c.w, c.h * 0.84, d2 * 0.7);
      joints(c, hex, 0.7, 0, c.z + d2 * 0.7 + 0.02);
      B(c, M(c, 'wood', c.c2 || '#7A5233'), c.x - 0.05, c.y + c.h * 0.08, c.z, c.w + 0.1, c.h * 0.1, d2);
      return true;
    }
    case 'wall-base-mass': {
      const d2 = clamp(dep, 0.08, 6);
      B(c, M(c, 'stone', c.c1 || '#9A8B76', { main: true }), c.x, c.y, c.z, c.w, c.h * 0.82, d2);
      joints(c, c.c1 || '#9A8B76', 1.8, c.h / 3, c.z + d2 + 0.02);
      B(c, M(c, 'stone', shade(c.c1 || '#9A8B76', 1.12), { main: true }), c.x - 0.08, c.y + c.h * 0.82, c.z - 0.04, c.w + 0.16, c.h * 0.18, d2 + 0.14);
      return true;
    }
    case 'stone-quoin-corner': {
      const d2 = clamp(dep, 0.3, 4);
      const left = cornerAt(c) === 'left';
      B(c, M(c, 'stucco', c.c2 || '#EFE6D4'), c.x, c.y, c.z, c.w, c.h, Math.min(0.42, d2 * 0.5));
      const rows = capN(c.h / 0.85, 3, 24), rh = c.h / rows;
      for (let i = 0; i < rows; i++) {
        const long = i % 2 === 0, bw = c.w * (long ? 0.62 : 0.4);
        // Alternating long/short quoins on the front, wrapping onto the
        // return face (extending -z) on the corner side only.
        B(c, M(c, 'stone', shade(stone, long ? 1 : 0.9), { main: true }),
          left ? c.x : c.x + c.w - bw, c.y + i * rh + 0.035, c.z, bw, rh - 0.07, Math.min(0.55, d2 * 0.6));
        const rw = d2 * (long ? 0.45 : 0.8);
        B(c, M(c, 'stone', shade(stone, long ? 0.9 : 1), { main: true }),
          left ? c.x : c.x + c.w - Math.min(0.55, d2 * 0.6), c.y + i * rh + 0.035, c.z - rw,
          Math.min(0.55, d2 * 0.6), rh - 0.07, rw + Math.min(0.55, d2 * 0.6));
      }
      return true;
    }
    case 'corbel': corbelUnit(c, c.x + c.w / 2, c.w * 0.8, stone); return true;
    case 'corbel-row': {
      B(c, M(c, 'stone', shade(stone, 1.05), { main: true }), c.x - 0.05, c.y + c.h - 0.14, c.z, c.w + 0.1, 0.16, clamp(dep, 0.08, 6) * 1.05);
      const n = div(c, capN(c.w / 1.7, 2, 16));
      const savedH = c.h; c.h = savedH - 0.14;
      for (let i = 0; i < n; i++) corbelUnit(c, c.x + ((i + 0.5) * c.w) / n, Math.min(1.1, (c.w / n) * 0.72), stone);
      c.h = savedH;
      return true;
    }
    case 'external-staircase': {
      const d2 = clamp(dep, 1, 6);
      // Flight rise leaves room for the railing INSIDE the element height.
      const railH = Math.min(2.6, c.h * 0.32), rise = Math.max(0.6, c.h - railH);
      const n = capN(rise / 0.62, 4, 24), run = c.w * 0.84, tw = run / n, riser = rise / n;
      const m = M(c, 'concrete', c.c1 || '#CFC6B2', { main: true });
      for (let i = 0; i < n; i++)
        // Solid stepped mass: every tread is supported down to the base.
        B(c, i % 2 ? M(c, 'concrete', shade(c.c1 || '#CFC6B2', 0.94), { main: true }) : m,
          c.x + i * tw, c.y, c.z, tw + 0.02, riser * (i + 1), d2);
      B(c, m, c.x + run, c.y, c.z, c.w - run, rise, d2); // top landing block
      const rail = M(c, 'metal', c.ac || '#3E4448', { metal: 0.8 });
      const posts = capN(n / 2, 3, 12);
      for (let i = 0; i <= posts; i++) {
        const px = c.x + (run * i) / posts, treadY = c.y + (rise * i) / posts;
        B(c, rail, px - 0.04, treadY, c.z + d2 - 0.12, 0.08, railH, 0.08);
      }
      c.k.bar(c.g, rail, c.x, c.y + railH, c.x + run, c.y + rise + railH, c.z + d2 - 0.12, 0.09, 0.09);
      c.k.bar(c.g, rail, c.x, c.y + railH * 0.55, c.x + run, c.y + rise + railH * 0.55, c.z + d2 - 0.12, 0.06, 0.06);
      B(c, rail, c.x + c.w - 0.08, c.y + rise, c.z + d2 - 0.12, 0.08, railH, 0.08);
      c.k.bar(c.g, rail, c.x + run, c.y + rise + railH, c.x + c.w, c.y + rise + railH, c.z + d2 - 0.12, 0.09, 0.09);
      return true;
    }
    case 'side-return-wall': {
      const d2 = clamp(dep, 1, 8), t = clamp(c.w * 0.14, 0.3, 0.9);
      const left = cornerAt(c) === 'left', rx = left ? c.x : c.x + c.w - t;
      B(c, M(c, 'stucco', hex, { main: true }), c.x, c.y, c.z, c.w, c.h, 0.42);
      joints(c, hex, 0, c.h / 4, c.z + 0.44);
      // Return leg projects forward (+z) on the correct side only.
      B(c, M(c, 'stucco', shade(hex, 0.93), { main: true }), rx, c.y, c.z, t, c.h, d2);
      B(c, M(c, 'stone', c.c2 || shade(hex, 0.82)), c.x - 0.04, c.y + c.h - 0.18, c.z - 0.02, c.w + 0.08, 0.18, 0.52);
      B(c, M(c, 'stone', c.c2 || shade(hex, 0.82)), rx - 0.04, c.y + c.h - 0.18, c.z, t + 0.08, 0.18, d2 + 0.04);
      B(c, M(c, 'stone', shade(hex, 0.85)), c.x, c.y, c.z, c.w, c.h * 0.1, 0.5);
      return true;
    }
    case 'curved-rcc-c-frame': {
      // Closed 4-side thick rounded-rectangle frame (2D / old-3D target,
      // exact 2D=3D), NOT a thin ring and NOT an open C. Construction
      // fixes from ChatGPT Module 1 (via Akil, verified 25 Dec 2026):
      // concentric bend radii, soffit clear of the fillet, LED discs,
      // rear cap seated into the wall. No assembly flip here — the
      // engine already flips the group for mirrored/flippedVertical.
      const d2 = clamp(dep, 1.1, 5);
      const span = Math.min(c.w, c.h);
      // Thick band preserved at normal sizes (0.55 ft floor); capped so a
      // tiny resized frame can never invert its inner opening.
      const bandT = Math.min(Math.max(0.55, span * 0.125), span * 0.34);
      // Outer radius matches the 2D drawing (0.22 x span); inner radius is
      // outer minus band, so both arcs share one centre at each bend and
      // the band stays a constant thickness around the corners.
      const rOut = Math.min(span / 2, Math.max(span * 0.22, bandT + 0.12));
      const rIn = Math.max(0.02, rOut - bandT);
      const outer = roundedRectShape(c.x, c.y, c.w, c.h, rOut);
      const inner = roundedRectShape(c.x + bandT, c.y + bandT, c.w - bandT * 2, c.h - bandT * 2, rIn);
      outer.holes.push(new THREE.Path(inner.getPoints(36)));
      // Bury the rear cap just inside the wall without moving the front.
      const seat = Math.min(0.01, d2 * 0.1);
      c.k.extrude(c.g, M(c, 'stucco', hex, { main: true, rough: 0.72, rx: 0.25, ry: 0.25 }),
        outer, 0, 0, c.z - seat, d2 + seat);
      // Timber soffit lining on the straight underside of the head,
      // kept clear of the corner fillets (straight run between bend
      // centres), inset from the front/back faces.
      const margin = Math.min(0.12, bandT * 0.15);
      const soffitW = c.w - rOut * 2 - margin * 2;
      const edge = Math.min(0.1, d2 * 0.1);
      const lining = Math.max(0.04, Math.min(0.08, bandT * 0.1));
      if (soffitW > 0.3) {
        const underside = c.y + c.h - bandT - lining;
        const panel = roundedRectShape(c.x + rOut + margin, underside, soffitW, lining * 1.1, lining * 0.15);
        c.k.extrude(c.g, M(c, 'wood', c.c2 || '#9C6D44'), panel, 0, 0, c.z + edge, d2 - edge * 2);
        // Shallow LED discs overlapping the lining; omitted if too small.
        const radius = Math.min(0.14, soffitW / 12, (d2 - edge * 2) * 0.35);
        if (radius >= 0.06) {
          const led = c.k.led();
          for (const f of [0.18, 0.5, 0.82])
            c.k.cyl(c.g, led, c.x + rOut + margin + soffitW * f, underside - lining * 0.2,
              c.z + d2 / 2, radius, lining * 0.3);
        }
      }
      return true;
    }
    case 'interlocking-l-frame-band': {
      const d2 = clamp(dep, 0.9, 6);
      const legT = Math.max(0.55, Math.min(c.w * 0.11, 1.0));
      const headT = Math.max(0.55, Math.min(c.h * 0.075, 1.08));
      const midY = c.y + c.h * 0.52, midT = headT * 0.75;
      const m = M(c, 'stucco', hex, { main: true, rough: 0.72 });
      B(c, m, c.x, c.y + c.h - headT, c.z, c.w, headT, d2);
      B(c, m, c.x, c.y, c.z, legT, c.h, d2);
      B(c, m, c.x + c.w - legT, midY, c.z, legT, c.y + c.h - midY, d2);
      B(c, M(c, 'wood', c.c2 || '#8A5A36'), c.x + legT, midY - midT, c.z, c.w - legT, midT, d2 * 0.92);
      B(c, m, c.x, c.y, c.z, c.w * 0.58, headT, d2);
      return true;
    }
    default: return false;
  }
}

/** Plan depth for a roof element: explicit projection wins; otherwise a
 *  kind-appropriate terrace depth (never the old fixed 2.5 ft slice). */
function roofPlanDepth(el: FacadeElement, b: ElBox): number {
  if (el.projectionInches !== undefined) return clamp(el.projectionInches / 12, 0.8, 14);
  const w = b.w, h = b.h;
  switch (b.kind) {
    case 'staircase-mumty': case 'staircase-mumty-room': return clamp(w * 0.9, 5, 10);
    case 'lift-headroom': return clamp(w, 5, 9);
    case 'roof-pergola-canopy': return clamp(w * 0.65, 5, 10);
    case 'terrace-pergola-roof': return clamp(w * 0.6, 4, 9);
    case 'sloped-tile-roof': case 'gable-roof-section': case 'hip-roof-section':
      return clamp(w * 0.7, 5, 12);
    case 'sloped-canopy-roof': return clamp(w * 0.35, 3, 7);
    case 'skylight': return clamp(w, 2.5, 6);
    case 'solar-panel': case 'solar-water-heater': return clamp(h * 1.4, 3, 7);
    case 'overhead-water-tank': return clamp(w, 2.5, 5.5);
    case 'overhead-water-tank-stand': return clamp(w, 3, 6);
    case 'roof-terrace-planter': return clamp(w * 0.3, 1.5, 3.5);
    case 'roof-garden-bed': return clamp(w * 0.35, 1.5, 4);
    case 'terrace-shade-sail': return clamp(w * 0.6, 4, 9);
    default: return clamp(w, 1.5, 4); // hatch / chimney / vent
  }
}

export function buildSurfaceDesign(k: DesignKit, g: THREE.Group, el: FacadeElement, b: ElBox, cat: string): boolean {
  if (buildBossDesign(k, g, el, b)) return true;
  const c: C = {
    k, g, el, b,
    x: b.x0, y: b.y0, w: b.w, h: b.h, z: b.baseZ,
    d: clamp(b.depth, 0.05, 14),
    c1: b.col, c2: b.col2, ac: b.accent,
    fin: finishSurface(el),
  };
  if (cat === 'roof-terrace' && ROOF.includes(b.kind)) {
    // Set back on the terrace BEHIND the parapet: front face at
    // baseZ - setback, body extending -z (was floating +z over the street).
    // v17.90: plan depth clamped to D-setback-.65 (engine maxPlanDepth)
    // AND so the body never crosses the rear parapet inner face;
    // floorY snaps supports/bodies down to the terrace slab.
    const setback = /roof-section|sloped-/.test(b.kind) ? 0.35 : 0.9;
    let plan = roofPlanDepth(el, b);
    if (b.maxPlanDepth !== undefined) plan = Math.min(plan, Math.max(0.8, b.maxPlanDepth));
    plan = Math.max(0.8, Math.min(plan, b.baseZ - setback - 0.35));
    c.d = plan;
    c.z = b.baseZ - setback - plan;
    if (b.terraceY !== undefined && b.y0 > b.terraceY && b.y0 - b.terraceY < 14)
      c.floorY = b.terraceY;
  }
  if (b.kind === 'pergola' && el.projectionInches === undefined)
    c.d = clamp(b.w * 0.35, 2.5, 6); // facade pergola plan depth, not a slice
  if (cat === 'cladding-panels' && CLADDING.includes(b.kind)) return cladding(c);
  if (cat === 'roof-terrace' && ROOF.includes(b.kind)) return roof(c);
  if (cat === 'structural-projections' && STRUCTURAL.includes(b.kind)) return structural(c);
  return false;
}
