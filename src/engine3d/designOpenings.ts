import * as THREE from 'three';
import type { FacadeElement } from '../lib/elements';
import { clampDivisions, clampRecessDepthInches, clampRevealDepthInches, getDefaultRecessDepthInches, supportsRecessKind } from '../lib/elements';
import { createFenestraMesh, createFenestraPane, fenestraSeed } from '../lib/archFenestra';
import { UNIT_CYLINDER, UNIT_SHARP_BOX } from './ArchPbrFactory';
import type { ArchSurfaceKind } from './ArchPbrFactory';
import { greenery, lattice, shade } from './designKit';
import type { DesignKit, ElBox } from './designKit';

/**
 * Studio 3D designed openings: windows, doors, gates/compound, balconies,
 * railings. Every listed kind is explicitly special-cased below — frames,
 * mullions, hardware, recess pockets with wood soffits + LED discs,
 * fenestra curtain panes behind glass, see-through jaali/grille/railing
 * lattice (real air gaps, never a backing plate), projecting bays with
 * side returns, arched/round extruded shapes with spandrels.
 * Coordinates are feet; b.baseZ is the front wall face, +z is outward.
 * Gates sit on the compound line at b.baseZ + 6.2 (matches the site).
 */

export const OPENING_KINDS_HANDLED: string[] = [
  // windows (31)
  'window', 'toilet-vent', 'box-bay-window', 'corner-l-window', 'staircase-glazing',
  'louvered-ventilator', 'triple-casement-window', 'four-track-sliding-window', 'arched-window',
  'round-window', 'slit-window', 'french-window', 'stone-frame-window', 'grille-window',
  'ventilator-block', 'awning-window', 'fixed-picture-window', 'casement-transom-window',
  'ribbon-strip-window', 'projected-stone-sill-window', 'hopper-window', 'tilt-and-turn-window',
  'oriel-window', 'clerestory-window', 'square-bay-window', 'corner-window-wrap', 'skylight-window',
  'louvered-top-window', 'deep-reveal-window', 'staircase-interior-glazing', 'pill-arch-stone-window',
  // doors (23)
  'door', 'rolling-shutter', 'royal-teak-door', 'double-foyer-entrance', 'balcony-glass-slider',
  'glass-panel-door', 'french-door', 'door-with-sidelights', 'door-with-steps', 'sectional-garage-door',
  'dutch-door', 'flush-grooved-door', 'steel-security-door', 'louvered-door', 'arched-top-door',
  'pivot-door', 'bi-fold-door', 'pocket-sliding-door', 'six-panel-door', 'vision-slit-door',
  'carved-teak-door', 'glass-pivot-door', 'arched-double-door',
  // gates / compound (27)
  'main-gate', 'wicket-gate', 'compound-wall', 'gate-pillar', 'gate-transom-grille',
  'ms-wood-sliding-gate', 'royal-double-swing-gate', 'pedestrian-wicket-gate', 'compound-wall-panel',
  'gate-pillar-led-lamp', 'bi-fold-gate', 'sliding-gate', 'double-swing-gate', 'laser-cut-jaali-gate',
  'wooden-plank-gate', 'corrugated-sheet-gate', 'telescopic-sliding-gate', 'arched-top-gate',
  'picket-gate', 'mesh-gate', 'cantilever-gate', 'garden-gate', 'ms-designer-gate',
  'wood-steel-combo-gate', 'stone-gate-pillar-planter', 'vertical-bar-compound-gate',
  'arched-portal-compound-gate',
  // balconies (26)
  'balcony', 'cantilever-balcony', 'juliet-balcony', 'planter-edge-balcony', 'corner-balcony',
  'pergola-top-balcony', 'curved-balcony', 'privacy-screen-balcony', 'double-height-balcony',
  'bay-balcony', 'ac-ledge-balcony', 'recessed-balcony', 'jaali-front-balcony', 'terrace-balcony',
  'pergola-planter-balcony', 'storage-box-balcony', 'swing-balcony', 'bar-counter-balcony',
  'french-door-balcony', 'hanging-planter-balcony', 'glass-corner-balcony', 'corner-wrap-balcony',
  'recessed-balcony-wood-soffit', 'frame-box-balcony', 'rounded-frame-balcony', 'arched-soffit-balcony',
  // railings (20)
  'ms-vertical-railing', 'ms-horizontal-railing', 'cnc-jaali-rail', 'ss-pipe-railing',
  'frameless-glass-railing', 'stone-baluster-railing', 'wooden-slat-railing', 'ms-square-tube-railing',
  'wire-rope-railing', 'perforated-sheet-railing', 'diagonal-cross-railing', 'glass-handrail-railing',
  'cast-iron-ornate-railing', 'wood-ms-hybrid-railing', 'glass-posts-railing', 'ms-flat-bar-railing',
  'chain-link-railing', 'bamboo-railing', 'terracotta-jaali-railing', 'terrace-glass-planter-railing',
];

const IN = 1 / 12;
const clamp = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, v));

interface Ctx {
  k: DesignKit; g: THREE.Group; el: FacadeElement; b: ElBox;
  x0: number; y0: number; w: number; h: number; baseZ: number;
  rec: number;          // recess depth ft (glass/leaf setback from wall face)
  proj: number;         // projection ft from wall face
  divs: number;
  frame: THREE.Material; frameSoft: THREE.Material; glass: THREE.Material;
  railGlass: THREE.Material; frost: THREE.Material;
  wood: THREE.Material; woodDark: THREE.Material; woodPale: THREE.Material;
  stone: THREE.Material; stoneDark: THREE.Material; stucco: THREE.Material;
  concrete: THREE.Material; brass: THREE.Material; steel: THREE.Material;
  dark: THREE.Material; accent: THREE.Material; colMat: THREE.Material;
  leafKind: ArchSurfaceKind; leafHex: string;
}

function finishKind(el: FacadeElement): ArchSurfaceKind {
  const f = el.materialFinish ?? '';
  if (/wood|hpl/.test(f)) return 'wood';
  if (/stone|travertine|marble|granite|sandstone|kota|slate/.test(f)) return 'stone';
  if (/brick|terracotta/.test(f)) return 'brick';
  if (/glass/.test(f)) return 'glass';
  if (/charcoal|graphite/.test(f)) return 'metal';
  if (/cement/.test(f)) return 'concrete';
  return 'stucco';
}

function makeCtx(k: DesignKit, g: THREE.Group, el: FacadeElement, b: ElBox): Ctx {
  const col = b.col, col2 = b.col2, acc = b.accent;
  const frameHex = col2 || '#23282F';
  const woodHex = acc || '#8A5A33';
  const recIn = supportsRecessKind(el.kind)
    ? clampRecessDepthInches(el.recessDepthInches ?? getDefaultRecessDepthInches(el.kind))
    : 6;
  const projIn = el.projectionInches !== undefined ? clamp(el.projectionInches, 0, 96) : undefined;
  return {
    k, g, el, b, x0: b.x0, y0: b.y0, w: b.w, h: b.h, baseZ: b.baseZ,
    rec: clamp(recIn * IN, 0.35, 3.4),
    proj: projIn !== undefined ? projIn * IN : Math.max(0.15, b.depth),
    divs: el.divisions !== undefined ? clampDivisions(el.divisions) : 0,
    frame: k.mat('metal', frameHex, { roughness: 0.45, metalness: 0.55 }),
    frameSoft: k.mat('metal', shade(frameHex, 1.45), { roughness: 0.5, metalness: 0.4 }),
    glass: k.mat('glass', '#2A4156', { roughness: 0.12, metalness: 0.1 }),
    railGlass: k.mat('glass', '#9FC6DC', { roughness: 0.08, metalness: 0.05 }),
    frost: k.mat('glass', '#C7D8DC', { roughness: 0.55 }),
    wood: k.mat('wood', woodHex, { repeatX: Math.max(1, b.w / 5), repeatY: Math.max(1, b.h / 5), roughness: 0.62 }),
    woodDark: k.mat('wood', shade(woodHex, 0.62), { repeatX: 1.4, repeatY: 1.4, roughness: 0.66 }),
    woodPale: k.mat('wood', '#B98A5A', { repeatX: 1.6, repeatY: 1.6, roughness: 0.7 }),
    stone: k.mat('stone', col && finishKind(el) === 'stone' ? col : '#C9BBA2', { repeatX: Math.max(1, b.w / 5), repeatY: Math.max(1, b.h / 5), roughness: 0.85 }),
    stoneDark: k.mat('stone', '#8D7E68', { repeatX: 1.5, repeatY: 1.5, roughness: 0.9 }),
    stucco: k.mat('stucco', col && finishKind(el) === 'stucco' ? col : '#E7DFCF', { repeatX: Math.max(1, b.w / 9), repeatY: Math.max(1, b.h / 9), roughness: 0.94 }),
    concrete: k.mat('concrete', '#DAD3C4', { repeatX: Math.max(1, b.w / 9), repeatY: 1, roughness: 0.92 }),
    brass: k.mat('metal', '#C8A464', { roughness: 0.32, metalness: 0.85 }),
    steel: k.mat('metal', '#B9C0C7', { roughness: 0.28, metalness: 0.9 }),
    dark: k.mat('metal', '#171B21', { roughness: 0.55, metalness: 0.5 }),
    accent: k.mat('metal', acc || '#6E452B', { roughness: 0.5, metalness: 0.35 }),
    colMat: k.mat(finishKind(el), col || '#7A5C3E', { repeatX: Math.max(1, b.w / 5), repeatY: Math.max(1, b.h / 5), roughness: 0.7 }),
    leafKind: finishKind(el), leafHex: col || '#7A5C3E',
  };
}

/* ---------------- small geometry helpers ---------------- */

const B = (c: Ctx, parent: THREE.Object3D, mat: THREE.Material, x: number, y: number, z: number, w: number, h: number, d: number, sharp = false) =>
  c.k.box(parent, mat, x, y, z, w, h, d, sharp);

/** Manual rotated thin box (louver blades, sloped sashes' stays, arc segments). */
function rotBox(c: Ctx, parent: THREE.Object3D, mat: THREE.Material, cx: number, cy: number, cz: number,
  w: number, h: number, d: number, rx = 0, ry = 0, rz = 0) {
  const m = new THREE.Mesh(UNIT_SHARP_BOX, mat);
  m.scale.set(Math.max(0.02, w), Math.max(0.02, h), Math.max(0.02, d));
  m.position.set(cx, cy, cz); m.rotation.set(rx, ry, rz);
  m.castShadow = !mat.transparent; m.receiveShadow = true; parent.add(m);
}

/** Horizontal cylinder (roller-shutter drum, handrail returns, swing bar). */
function hCyl(c: Ctx, parent: THREE.Object3D, mat: THREE.Material, cx: number, cy: number, cz: number, r: number, len: number, alongX = true) {
  const m = new THREE.Mesh(UNIT_CYLINDER, mat);
  m.scale.set(r, len, r); m.position.set(cx, cy, cz);
  m.rotation.z = alongX ? Math.PI / 2 : 0; if (!alongX) m.rotation.x = Math.PI / 2;
  m.castShadow = m.receiveShadow = true; parent.add(m);
  void c;
}

/** Rectangular frame ring (4 beveled bars) in the XY plane at depth z. */
function frameRect(c: Ctx, parent: THREE.Object3D, mat: THREE.Material, x: number, y: number, z: number, w: number, h: number, ft: number, d: number) {
  B(c, parent, mat, x, y + h - ft, z, w, ft, d); B(c, parent, mat, x, y, z, w, ft, d);
  B(c, parent, mat, x, y + ft, z, ft, h - ft * 2, d); B(c, parent, mat, x + w - ft, y + ft, z, ft, h - ft * 2, d);
}

/** Glazed pane: fenestra curtain/interior pane behind a glass sheen strip,
 *  or plain glass in clay mode. (x,y) is min corner, z the pane plane. */
function glassPane(c: Ctx, parent: THREE.Object3D, x: number, y: number, z: number, w: number, h: number, fenestra = true) {
  if (w <= 0.05 || h <= 0.05) return;
  if (fenestra && !c.k.clay) {
    const pane = createFenestraPane({
      widthFt: w, heightFt: h, style: c.el.curtainStyle ?? 'sheer-drapes',
      drapeColor: c.b.accent || c.b.col2 || '#C9A27E',
      seed: fenestraSeed(c.el.id, c.el.xInches + x * 12, c.el.yInches + y * 12),
    });
    pane.position.set(x + w / 2, y + h / 2, z); parent.add(pane);
    B(c, parent, c.railGlass, x, y + h - 0.07, z + 0.015, w, 0.05, 0.02, true); // sky sheen line
  } else {
    B(c, parent, c.glass, x, y, z, w, h, 0.05, true);
  }
}

function mullionsV(c: Ctx, parent: THREE.Object3D, mat: THREE.Material, x: number, y: number, z: number, w: number, h: number, cols: number, t = 0.11, d = 0.22) {
  for (let i = 1; i < cols; i++) B(c, parent, mat, x + (w * i) / cols - t / 2, y, z, t, h, d, true);
}
function mullionsH(c: Ctx, parent: THREE.Object3D, mat: THREE.Material, x: number, y: number, z: number, w: number, h: number, rows: number, t = 0.11, d = 0.22) {
  for (let i = 1; i < rows; i++) B(c, parent, mat, x, y + (h * i) / rows - t / 2, z, w, t, d, true);
}

/** Recess pocket: jamb returns + (wood soffit + oval LED discs when deep) + stone sill. */
function recessPocket(c: Ctx, zBack: number, opts: { sill?: boolean; led?: boolean } = {}) {
  const { x0, y0, w, h, baseZ } = c;
  const depth = Math.max(0.12, baseZ - zBack);
  const deep = depth >= 1.1;
  const jamb = c.k.mat('stucco', '#E0D8C8', { roughness: 0.95 });
  B(c, c.g, deep ? c.wood : jamb, x0, y0 + h - 0.12, zBack, w, 0.12, depth);            // soffit
  if (deep) for (let i = 1; i < 5; i++) B(c, c.g, c.woodDark, x0 + (w * i) / 5 - 0.02, y0 + h - 0.145, zBack, 0.04, 0.03, depth, true); // soffit slat grooves
  B(c, c.g, jamb, x0, y0, zBack, 0.12, h - 0.12, depth);                                 // jambs
  B(c, c.g, jamb, x0 + w - 0.12, y0, zBack, 0.12, h - 0.12, depth);
  if (opts.sill !== false) {
    B(c, c.g, c.stone, x0 - 0.09, y0 - 0.1, zBack - 0.02, w + 0.18, 0.13, depth + 0.22); // sill slab
    B(c, c.g, c.stoneDark, x0 - 0.02, y0 - 0.16, baseZ + 0.06, w + 0.04, 0.05, 0.05, true); // drip groove shadow
  }
  if (deep && opts.led !== false && w >= 2.6) {
    const n = w >= 7 ? 3 : 2;
    for (let i = 0; i < n; i++) c.k.cyl(c.g, c.k.led(), x0 + (w * (i + 0.5)) / n, y0 + h - 0.17, zBack + depth * 0.55, 0.15, 0.045);
  }
}

/** Angled louver blades filling a rect (real gaps between blades). */
function louverBlades(c: Ctx, parent: THREE.Object3D, mat: THREE.Material, x: number, y: number, z: number, w: number, h: number, flip = false) {
  const pitch = 0.34, n = clamp(Math.round(h / pitch), 2, 26);
  for (let i = 0; i < n; i++) {
    const cy = y + ((i + 0.5) * h) / n;
    rotBox(c, parent, mat, x + w / 2, cy, z, w, 0.045, 0.34, (flip ? 1 : -1) * 0.72);
  }
}

function handleV(c: Ctx, parent: THREE.Object3D, x: number, y: number, z: number, len = 1.1, mat: THREE.Material = c.brass) {
  c.k.cyl(parent, mat, x, y, z + 0.14, 0.045, len);
  B(c, parent, mat, x - 0.035, y + 0.08, z, 0.07, 0.07, 0.16, true);
  B(c, parent, mat, x - 0.035, y + len - 0.15, z, 0.07, 0.07, 0.16, true);
}
function lever(c: Ctx, parent: THREE.Object3D, x: number, y: number, z: number, dir = 1) {
  B(c, parent, c.brass, x - 0.07, y - 0.28, z, 0.14, 0.62, 0.05, true);        // backplate
  c.k.cyl(parent, c.brass, x, y + 0.18, z + 0.1, 0.05, 0.09);                  // rose
  B(c, parent, c.brass, dir > 0 ? x : x - 0.52, y + 0.15, z + 0.12, 0.52, 0.07, 0.07, true); // lever arm
  c.k.sphere(parent, c.dark, x, y - 0.14, z + 0.06, 0.045);                    // keyhole
}
function hinges(c: Ctx, parent: THREE.Object3D, x: number, y: number, z: number, h: number, n = 3) {
  for (let i = 0; i < n; i++) c.k.cyl(parent, c.steel, x, y + (h * (i + 0.5)) / n - 0.14, z, 0.055, 0.28);
}

/** Arch outline shape, local coords 0..w / 0..h, semicircular-ish top. */
function archShape(w: number, h: number, archH?: number): THREE.Shape {
  const r = w / 2, ah = archH ?? Math.min(r, h * 0.45), springY = h - ah;
  const s = new THREE.Shape();
  s.moveTo(0, 0); s.lineTo(w, 0); s.lineTo(w, springY);
  s.absarc(r, springY, r, 0, Math.PI, false);
  s.lineTo(0, 0);
  return s;
}
function archPath(w: number, h: number, archH?: number): THREE.Path {
  const r = w / 2, ah = archH ?? Math.min(r, h * 0.45), springY = h - ah;
  const p = new THREE.Path();
  p.moveTo(0, 0); p.lineTo(w, 0); p.lineTo(w, springY);
  p.absarc(r, springY, r, 0, Math.PI, false);
  p.lineTo(0, 0);
  return p;
}
/** Arched frame ring: outer arch shape with inner arch hole, extruded. */
function archRing(c: Ctx, mat: THREE.Material, x: number, y: number, z: number, w: number, h: number, ft: number, depth: number) {
  const outer = archShape(w, h);
  const inner = archPath(w - ft * 2, h - ft);
  // shift hole by (ft, 0) via a transformed copy of its points
  const pts = inner.getPoints(28).map((p) => new THREE.Vector2(p.x + ft, p.y));
  outer.holes.push(new THREE.Path(pts));
  c.k.extrude(c.g, mat, outer, x, y, z, depth);
}
/** Fenestra pane clipped to an arch / circle silhouette (uv normalised 0..1). */
function shapedFenestra(c: Ctx, shape: THREE.Shape, w: number, h: number, cx: number, cy: number, z: number) {
  if (c.k.clay) { c.k.extrude(c.g, c.glass, shape, cx - w / 2, cy - h / 2, z - 0.03, 0.05); return; }
  const geo = new THREE.ShapeGeometry(shape, 28);
  geo.translate(-w / 2, -h / 2, 0);
  const pos = geo.getAttribute('position'), uv = geo.getAttribute('uv');
  for (let i = 0; i < pos.count; i++) uv.setXY(i, pos.getX(i) / w + 0.5, pos.getY(i) / h + 0.5);
  uv.needsUpdate = true;
  const mesh = createFenestraMesh(geo, {
    widthFt: w, heightFt: h, style: c.el.curtainStyle ?? 'sheer-drapes',
    drapeColor: c.b.accent || '#C9A27E', seed: fenestraSeed(c.el.id, c.el.xInches, c.el.yInches),
  });
  mesh.position.set(cx, cy, z); c.g.add(mesh);
}

/** Planter trough with layered greenery (+ flowers outside clay). */
function planter(c: Ctx, x: number, y: number, z: number, w: number, depth: number, seed: number, troughH = 0.85) {
  B(c, c.g, c.woodDark, x, y, z, w, troughH, depth);
  B(c, c.g, c.stoneDark, x - 0.05, y + troughH - 0.09, z - 0.05, w + 0.1, 0.1, depth + 0.1); // rim
  const n = clamp(Math.round(w / 2.2), 1, 5);
  for (let i = 0; i < n; i++)
    greenery(c.k, c.g, x + ((i + 0.5) * w) / n, y + troughH + 0.32, z + depth / 2, Math.min(1.15, w / n / 1.7), 0.55, seed + i * 17, true);
}

/** Pergola rafters over a rect footprint at height topY. */
function pergola(c: Ctx, x: number, topY: number, z: number, w: number, depth: number, mat: THREE.Material = c.wood) {
  const n = clamp(Math.round(w / 0.95), 3, 18);
  for (let i = 0; i < n; i++) B(c, c.g, mat, x + ((i + 0.5) * w) / n - 0.09, topY, z - 0.15, 0.18, 0.3, depth + 0.45);
  B(c, c.g, mat, x - 0.1, topY - 0.34, z + depth - 0.12, w + 0.2, 0.34, 0.24); // front beam
  B(c, c.g, mat, x - 0.1, topY - 0.34, z, w + 0.2, 0.34, 0.24);
}

/* ---------------- railing runs (shared: railings + balconies) ---------------- */

type RailStyle = 'glass' | 'glass-posts' | 'glass-handrail' | 'ms-vertical' | 'ms-horizontal'
  | 'ms-square' | 'ms-flat' | 'ss-pipe' | 'wire' | 'cnc-jaali' | 'terracotta-jaali'
  | 'stone-baluster' | 'wood-slat' | 'perforated' | 'diag-cross' | 'cast-iron'
  | 'wood-ms' | 'chain-link' | 'bamboo' | 'parapet';

/** One straight railing run along +x at depth z, base y, height h.
 *  side=true rotates the run to run along +z (balcony side returns). */
function railRun(c: Ctx, style: RailStyle, x: number, y: number, z: number, w: number, h: number, side = false) {
  const grp = new THREE.Group();
  if (side) { grp.position.set(x, 0, z); grp.rotation.y = -Math.PI / 2; }
  c.g.add(grp);
  const px = side ? 0 : x, pz = side ? 0 : z;
  const topY = y + h;
  const posts = (mat: THREE.Material, pw = 0.14, pd = 0.14) => {
    const n = clamp(Math.round(w / 4.5), 1, 6);
    for (let i = 0; i <= n; i++) B(c, grp, mat, px + (w * i) / n - pw / 2, y, pz - pd / 2, pw, h, pd);
  };
  const handrail = (mat: THREE.Material, t = 0.13, d = 0.2) => B(c, grp, mat, px - 0.04, topY - t, pz - d / 2, w + 0.08, t, d);
  const shoe = (mat: THREE.Material) => B(c, grp, mat, px, y, pz - 0.09, w, 0.16, 0.18);
  const vbars = (mat: THREE.Material, spacing: number, t: number, d: number, yBot: number, yTop: number) => {
    const n = clamp(Math.round(w / spacing), 2, 44);
    for (let i = 0; i < n; i++) B(c, grp, mat, px + ((i + 0.5) * w) / n - t / 2, yBot, pz - d / 2, t, yTop - yBot, d, true);
  };
  const hbars = (mat: THREE.Material, n: number, t: number, d: number) => {
    for (let i = 0; i < n; i++) B(c, grp, mat, px, y + ((i + 0.5) * h) / n - t / 2, pz - d / 2, w, t, d, true);
  };
  switch (style) {
    case 'glass': case 'glass-posts': case 'glass-handrail': {
      shoe(c.frame);
      const panels = clamp(Math.round(w / 3.2), 1, 8);
      for (let i = 0; i < panels; i++) {
        const pw = w / panels;
        B(c, grp, c.railGlass, px + i * pw + 0.05, y + 0.16, pz - 0.03, pw - 0.1, h - 0.3, 0.06, true);
        // patch clamps
        B(c, grp, c.steel, px + i * pw + 0.12, y + 0.34, pz - 0.07, 0.16, 0.22, 0.14, true);
        B(c, grp, c.steel, px + (i + 1) * pw - 0.28, y + 0.34, pz - 0.07, 0.16, 0.22, 0.14, true);
      }
      if (style === 'glass-posts') posts(c.steel, 0.11, 0.11);
      handrail(style === 'glass-handrail' ? c.wood : c.frame, style === 'glass-handrail' ? 0.16 : 0.11, 0.24);
      break;
    }
    case 'ms-vertical': case 'ms-square': {
      posts(c.frame, 0.16, 0.16); handrail(c.frame, 0.14, 0.18); shoe(c.frame);
      vbars(c.frameSoft, style === 'ms-square' ? 0.5 : 0.42, style === 'ms-square' ? 0.11 : 0.07, 0.11, y + 0.16, topY - 0.14);
      B(c, grp, c.frame, px, y + h * 0.52, pz - 0.05, w, 0.08, 0.1, true); // mid rail
      break;
    }
    case 'ms-horizontal': case 'ms-flat': {
      posts(c.frame, 0.15, 0.15); handrail(c.frame, 0.13, 0.2);
      hbars(c.frameSoft, clamp(Math.round(h / 0.42), 3, 9), style === 'ms-flat' ? 0.2 : 0.08, style === 'ms-flat' ? 0.05 : 0.08);
      break;
    }
    case 'ss-pipe': {
      const n = clamp(Math.round(w / 4), 1, 6);
      for (let i = 0; i <= n; i++) c.k.cyl(grp, c.steel, px + (w * i) / n, y, pz, 0.07, h);
      hCyl(c, grp, c.steel, px + w / 2, topY - 0.08, pz, 0.085, w + 0.1);
      for (let i = 1; i <= 3; i++) hCyl(c, grp, c.steel, px + w / 2, y + (h * i) / 4.4, pz, 0.04, w);
      break;
    }
    case 'wire': {
      posts(c.woodDark, 0.18, 0.18); handrail(c.wood, 0.15, 0.26);
      const rows = clamp(Math.round(h / 0.36), 4, 10);
      for (let i = 1; i < rows; i++) B(c, grp, c.steel, px, y + (h * i) / rows, pz - 0.015, w, 0.03, 0.03, true);
      break;
    }
    case 'cnc-jaali': case 'terracotta-jaali': {
      const mat = style === 'terracotta-jaali'
        ? c.k.mat('brick', c.b.col || '#B4653F', { repeatX: 2, repeatY: 1.2, roughness: 0.9 })
        : c.k.mat('metal', c.b.col || '#3A3F47', { roughness: 0.45, metalness: 0.6 });
      lattice(c.k, grp, { x0: px, y0: y, w, h, baseZ: pz, depth: 0.16, kind: 'rail', col: '', col2: '', accent: '' },
        mat, pz - 0.08, 0.16, 'diamond');
      handrail(style === 'terracotta-jaali' ? c.stone : c.frame, 0.13, 0.3);
      break;
    }
    case 'stone-baluster': {
      B(c, grp, c.stone, px - 0.05, y, pz - 0.24, w + 0.1, 0.3, 0.48);              // plinth
      B(c, grp, c.stone, px - 0.08, topY - 0.3, pz - 0.3, w + 0.16, 0.3, 0.6);       // coping handrail
      const n = clamp(Math.round(w / 0.78), 2, 30);
      for (let i = 0; i < n; i++) {
        const bx = px + ((i + 0.5) * w) / n, bh = h - 0.6;
        c.k.cyl(grp, c.stone, bx, y + 0.3, pz, 0.13, bh * 0.22);                     // foot
        c.k.sphere(grp, c.stone, bx, y + 0.3 + bh * 0.42, pz, 0.21);                 // belly
        c.k.cyl(grp, c.stone, bx, y + 0.3 + bh * 0.58, pz, 0.11, bh * 0.42);         // neck
      }
      posts(c.stone, 0.42, 0.5);
      break;
    }
    case 'wood-slat': case 'bamboo': {
      const mat = style === 'bamboo' ? c.k.mat('wood', '#C2A15C', { roughness: 0.8 }) : c.wood;
      handrail(c.woodDark, 0.14, 0.24); shoe(c.woodDark);
      if (style === 'bamboo') {
        const n = clamp(Math.round(w / 0.34), 3, 40);
        for (let i = 0; i < n; i++) {
          const bx = px + ((i + 0.5) * w) / n;
          c.k.cyl(grp, mat, bx, y + 0.14, pz + (i % 2 ? 0.03 : -0.03), 0.075, h - 0.28);
          c.k.cyl(grp, c.woodDark, bx, y + h * 0.5, pz + (i % 2 ? 0.03 : -0.03), 0.085, 0.06); // node ring
        }
      } else vbars(mat, 0.46, 0.3, 0.09, y + 0.16, topY - 0.14);
      break;
    }
    case 'perforated': {
      posts(c.frame, 0.14, 0.14); handrail(c.frame);
      lattice(c.k, grp, { x0: px + 0.08, y0: y + 0.14, w: w - 0.16, h: h - 0.3, baseZ: pz, depth: 0.07, kind: 'rail', col: '', col2: '', accent: '' },
        c.k.mat('metal', c.b.col || '#4A5058', { roughness: 0.4, metalness: 0.7 }), pz - 0.035, 0.07, 'grid');
      break;
    }
    case 'diag-cross': case 'chain-link': {
      posts(c.frame, 0.15, 0.15); handrail(c.frame); shoe(c.frame);
      if (style === 'chain-link') {
        lattice(c.k, grp, { x0: px, y0: y + 0.1, w, h: h - 0.24, baseZ: pz, depth: 0.05, kind: 'rail', col: '', col2: '', accent: '' },
          c.steel, pz - 0.025, 0.05, 'diamond');
      } else {
        const bays = clamp(Math.round(w / 3.4), 1, 7);
        for (let i = 0; i < bays; i++) {
          const bx = px + (w * i) / bays, bw = w / bays;
          c.k.bar(grp, c.frameSoft, bx + 0.08, y + 0.18, bx + bw - 0.08, topY - 0.18, pz, 0.09, 0.09);
          c.k.bar(grp, c.frameSoft, bx + 0.08, topY - 0.18, bx + bw - 0.08, y + 0.18, pz, 0.09, 0.09);
          c.k.sphere(grp, c.brass, bx + bw / 2, y + h / 2, pz, 0.09); // crossing boss
        }
      }
      break;
    }
    case 'cast-iron': {
      posts(c.dark, 0.17, 0.17); handrail(c.dark, 0.15, 0.2); shoe(c.dark);
      vbars(c.dark, 0.44, 0.06, 0.06, y + 0.16, topY - 0.3);
      const n = clamp(Math.round(w / 0.88), 2, 24);
      for (let i = 0; i < n; i++) { // scroll rings + spear finials
        const bx = px + ((i + 0.5) * w) / n;
        const ring = new THREE.Mesh(new THREE.TorusGeometry(0.17, 0.035, 8, 20), c.dark);
        ring.position.set(bx, y + h * 0.55, pz); ring.castShadow = true; grp.add(ring);
        c.k.sphere(grp, c.dark, bx, topY - 0.2, pz, 0.085);
      }
      break;
    }
    case 'wood-ms': {
      posts(c.frame, 0.15, 0.15); handrail(c.wood, 0.17, 0.3); shoe(c.frame);
      vbars(c.frameSoft, 0.44, 0.07, 0.07, y + 0.16, y + h * 0.55);
      const slats = clamp(Math.round(h / 0.5), 2, 5);
      for (let i = 0; i < slats; i++)
        B(c, grp, c.wood, px + 0.06, y + h * 0.58 + (i * h * 0.36) / slats, pz - 0.045, w - 0.12, 0.24, 0.09, true);
      break;
    }
    case 'parapet': {
      B(c, grp, c.stucco, px, y, pz - 0.22, w, h - 0.18, 0.44);
      B(c, grp, c.stone, px - 0.06, topY - 0.18, pz - 0.3, w + 0.12, 0.18, 0.6); // coping
      const n = clamp(Math.round(w / 3), 1, 8);
      for (let i = 1; i < n; i++) B(c, grp, c.stoneDark, px + (w * i) / n - 0.025, y + 0.2, pz + 0.2, 0.05, h - 0.55, 0.04, true); // grooves
      break;
    }
  }
}

/* ---------------- windows ---------------- */

interface WinOpts {
  cols?: number; rows?: number; frameMat?: THREE.Material; ft?: number;
  casement?: boolean; sliding?: boolean; sill?: boolean; header?: boolean;
  transomFrac?: number; louverTopFrac?: number; grille?: 'diamond' | 'grid' | 'vbars';
  frosted?: boolean; rec?: number; zFace?: number;
}

/** Standard designed window unit at the recess back plane. */
function windowUnit(c: Ctx, o: WinOpts = {}) {
  const { x0, y0, w, h, baseZ } = c;
  const rec = o.rec ?? c.rec, zBack = o.zFace !== undefined ? o.zFace - 0.3 : baseZ - rec;
  if (o.zFace === undefined) recessPocket(c, zBack, { sill: o.sill !== false });
  const ft = o.ft ?? clamp(Math.min(w, h) * 0.055, 0.13, 0.24);
  const fm = o.frameMat ?? c.frame;
  const z = zBack + 0.06, d = 0.3;
  frameRect(c, c.g, fm, x0, y0, z, w, h, ft, d);
  const ix = x0 + ft, iy = y0 + ft, iw = w - ft * 2, ih = h - ft * 2;
  const louverH = o.louverTopFrac ? ih * o.louverTopFrac : 0;
  const transomH = o.transomFrac ? ih * o.transomFrac : 0;
  const glassH = ih - louverH - transomH;
  if (o.frosted) B(c, c.g, c.frost, ix, iy, z + 0.1, iw, glassH, 0.05, true);
  else glassPane(c, c.g, ix, iy, z + 0.1, iw, glassH);
  const cols = o.cols ?? (c.divs || clamp(Math.round(w / 2.4), 1, 5));
  if (o.sliding) {
    // overlapping sliding sashes on twin tracks, alternating z
    for (let i = 0; i < cols; i++) {
      const pw = iw / cols, sz = z + 0.08 + (i % 2) * 0.13;
      frameRect(c, c.g, fm, ix + i * pw - (i ? 0.05 : 0), iy, sz, pw + (i && i < cols - 1 ? 0.1 : 0.05), glassH, 0.09, 0.09);
      B(c, c.g, c.dark, ix + (i + 1) * pw - 0.16, iy + glassH * 0.42, sz + 0.1, 0.07, 0.55, 0.04, true); // finger pull
    }
    B(c, c.g, c.dark, ix, iy - 0.02, z + 0.04, iw, 0.06, 0.3, true); // track
  } else {
    mullionsV(c, c.g, fm, ix, iy, z + 0.08, iw, glassH, cols);
    if (o.rows && o.rows > 1) mullionsH(c, c.g, fm, ix, iy, z + 0.08, iw, glassH, o.rows);
    if (o.casement) for (let i = 0; i < cols; i++) {
      const pw = iw / cols;
      frameRect(c, c.g, fm, ix + i * pw + 0.05, iy + 0.05, z + 0.16, pw - 0.1, glassH - 0.1, 0.085, 0.1); // sash
      lever(c, c.g, ix + (i + 1) * pw - 0.24, iy + glassH * 0.45, z + 0.28, -1);
      hinges(c, c.g, ix + i * pw + 0.1, iy + 0.2, z + 0.2, glassH - 0.4, 2);
    }
  }
  if (transomH > 0) {
    const ty = iy + glassH;
    B(c, c.g, fm, ix, ty, z + 0.05, iw, 0.14, 0.26, true); // transom bar
    glassPane(c, c.g, ix, ty + 0.14, z + 0.1, iw, transomH - 0.14);
    mullionsV(c, c.g, fm, ix, ty + 0.14, z + 0.08, iw, transomH - 0.14, cols);
  }
  if (louverH > 0) {
    const ly = iy + glassH + transomH;
    B(c, c.g, fm, ix, ly, z + 0.05, iw, 0.13, 0.26, true);
    louverBlades(c, c.g, c.frameSoft, ix + 0.04, ly + 0.16, z + 0.16, iw - 0.08, louverH - 0.18);
  }
  if (o.grille) {
    const gz = Math.min(baseZ - 0.12, z + d + 0.35);
    lattice(c.k, c.g, { x0: x0 + 0.06, y0: y0 + 0.06, w: w - 0.12, h: h - 0.12, baseZ: gz, depth: 0.09, kind: 'grille', col: '', col2: '', accent: '' },
      c.dark, gz, 0.09, o.grille);
  }
  if (o.header) B(c, c.g, c.stone, x0 - 0.14, y0 + h + 0.02, baseZ - 0.05, w + 0.28, 0.2, 0.34); // drip header
  return { zBack, ft, ix, iy, iw, ih };
}

/** Projecting bay/oriel box: front glass + side return glass + slabs. */
function bayWindow(c: Ctx, o: { angled?: boolean; corbels?: boolean; roof?: boolean } = {}) {
  const { x0, y0, w, h, baseZ } = c;
  const proj = clamp(Math.max(c.proj, 1.6), 1.2, 3.6);
  const zF = baseZ + proj, inset = o.angled ? Math.min(1.1, w * 0.18) : 0.12;
  const fx = x0 + inset, fw = w - inset * 2;
  // top + bottom slabs with fascia
  B(c, c.g, c.concrete, x0 - 0.08, y0 + h - 0.34, baseZ - 0.05, w + 0.16, 0.34, proj + 0.18);
  B(c, c.g, c.accent, x0 - 0.08, y0 + h - 0.46, baseZ + proj - 0.02, w + 0.16, 0.13, 0.16, true);
  B(c, c.g, c.concrete, x0 - 0.08, y0, baseZ - 0.05, w + 0.16, 0.34, proj + 0.18);
  B(c, c.g, c.wood, x0, y0 + h - 0.42, baseZ, w, 0.08, proj, true); // soffit
  for (const f of [0.3, 0.7]) c.k.cyl(c.g, c.k.led(), x0 + w * f, y0 + h - 0.47, baseZ + proj * 0.55, 0.14, 0.045);
  if (o.roof) { // shallow pitched cap: stepped slabs
    B(c, c.g, c.stoneDark, x0 + 0.15, y0 + h, baseZ + 0.1, w - 0.3, 0.22, proj - 0.1);
    B(c, c.g, c.stoneDark, x0 + w * 0.28, y0 + h + 0.22, baseZ + proj * 0.25, w * 0.44, 0.2, proj * 0.55);
  }
  if (o.corbels) for (let i = 0; i < 3; i++) { // stepped corbel stack under bay
    const cw = w * (0.72 - i * 0.16);
    B(c, c.g, c.stone, x0 + (w - cw) / 2, y0 - 0.34 - i * 0.3, baseZ, cw, 0.3, proj * (0.92 - i * 0.24));
  }
  const gy = y0 + 0.34, gh = h - 0.68, ft = 0.16;
  // front glass wall
  frameRect(c, c.g, c.frame, fx, gy, zF - 0.24, fw, gh, ft, 0.26);
  glassPane(c, c.g, fx + ft, gy + ft, zF - 0.14, fw - ft * 2, gh - ft * 2);
  mullionsV(c, c.g, c.frame, fx + ft, gy + ft, zF - 0.16, fw - ft * 2, gh - ft * 2, c.divs || 3);
  // side returns (glass, perpendicular / angled)
  for (const s of [0, 1]) {
    const sx = s === 0 ? x0 + 0.06 : x0 + w - 0.2;
    if (o.angled) {
      const grp = new THREE.Group(); grp.position.set(s === 0 ? x0 : x0 + w, 0, baseZ);
      grp.rotation.y = (s === 0 ? 1 : -1) * Math.atan2(inset, proj); c.g.add(grp);
      const len = Math.hypot(inset, proj);
      B(c, grp, c.railGlass, s === 0 ? 0 : -0.06, gy + ft, 0.1, 0.06, gh - ft * 2, len - 0.2, true);
      B(c, grp, c.frame, s === 0 ? -0.03 : -0.09, gy, 0.05, 0.14, gh, 0.14);
      B(c, grp, c.frame, s === 0 ? -0.03 : -0.09, gy + gh - ft, 0.05, 0.14, ft, len - 0.1);
      B(c, grp, c.frame, s === 0 ? -0.03 : -0.09, gy, 0.05, 0.14, ft, len - 0.1);
    } else {
      B(c, c.g, c.railGlass, sx + 0.04, gy + ft, baseZ + 0.12, 0.06, gh - ft * 2, proj - 0.3, true);
      B(c, c.g, c.frame, sx, gy, baseZ + proj - 0.26, 0.16, gh, 0.16); // corner post
      B(c, c.g, c.frame, sx, gy + gh - ft, baseZ + 0.08, 0.16, ft, proj - 0.14);
      B(c, c.g, c.frame, sx, gy, baseZ + 0.08, 0.16, ft, proj - 0.14);
      B(c, c.g, c.frame, sx, gy + ft, baseZ + proj * 0.48, 0.13, gh - ft * 2, 0.13, true); // side mullion
    }
  }
  // interior sill seat hint
  B(c, c.g, c.woodPale, fx + 0.2, gy + 0.02, baseZ + 0.15, fw - 0.4, 0.09, proj - 0.5, true);
}

/** Corner wrap glazing: front pane + side return pane, slim corner. */
function cornerWindow(c: Ctx, wrapSlabs: boolean) {
  const { x0, y0, w, h, baseZ } = c;
  const proj = clamp(Math.max(c.proj, 1.4), 1.0, 3.2), zF = baseZ + proj;
  if (wrapSlabs) {
    B(c, c.g, c.concrete, x0 - 0.06, y0 + h - 0.3, baseZ - 0.04, w + 0.12, 0.3, proj + 0.14);
    B(c, c.g, c.concrete, x0 - 0.06, y0, baseZ - 0.04, w + 0.12, 0.3, proj + 0.14);
    B(c, c.g, c.wood, x0, y0 + h - 0.38, baseZ, w, 0.08, proj, true);
    c.k.cyl(c.g, c.k.led(), x0 + w * 0.5, y0 + h - 0.43, baseZ + proj * 0.55, 0.14, 0.045);
  } else recessPocket(c, baseZ - c.rec);
  const gy = wrapSlabs ? y0 + 0.3 : y0, gh = wrapSlabs ? h - 0.6 : h, ft = 0.15;
  const frontW = w * 0.78;
  frameRect(c, c.g, c.frame, x0, gy, zF - 0.24, frontW, gh, ft, 0.26);
  glassPane(c, c.g, x0 + ft, gy + ft, zF - 0.14, frontW - ft * 2, gh - ft * 2);
  mullionsV(c, c.g, c.frame, x0 + ft, gy + ft, zF - 0.16, frontW - ft * 2, gh - ft * 2, c.divs || 2);
  // side return on the right, running back to the wall
  const sx = x0 + frontW - 0.08;
  B(c, c.g, c.railGlass, sx + 0.03, gy + ft, baseZ + 0.1, 0.06, gh - ft * 2, proj - 0.24, true);
  B(c, c.g, c.frame, sx, gy + gh - ft, baseZ + 0.06, 0.14, ft, proj - 0.1);
  B(c, c.g, c.frame, sx, gy, baseZ + 0.06, 0.14, ft, proj - 0.1);
  B(c, c.g, c.frame, sx, gy + ft, baseZ + proj * 0.5, 0.12, gh - ft * 2, 0.12, true);
  B(c, c.g, c.stone, x0 + frontW, gy, baseZ - 0.04, w - frontW, gh, 0.3); // wall pier closing the L
}

function buildWindow(c: Ctx, kind: string) {
  const { x0, y0, w, h, baseZ } = c;
  switch (kind) {
    case 'window': windowUnit(c, { casement: true, header: true }); break;
    case 'toilet-vent': {
      windowUnit(c, { cols: 1, frosted: true, louverTopFrac: 0.34, ft: 0.2 });
      lattice(c.k, c.g, { x0: x0 + 0.14, y0: y0 + 0.14, w: w - 0.28, h: h * 0.52, baseZ: baseZ - 0.1, depth: 0.06, kind: 'mesh', col: '', col2: '', accent: '' },
        c.steel, baseZ - 0.1, 0.06, 'grid'); // insect mesh over frosted pane
      break;
    }
    case 'box-bay-window': bayWindow(c); break;
    case 'square-bay-window': bayWindow(c, { roof: true }); break;
    case 'oriel-window': bayWindow(c, { angled: true, corbels: true, roof: true }); break;
    case 'corner-l-window': cornerWindow(c, false); break;
    case 'corner-window-wrap': cornerWindow(c, true); break;
    case 'staircase-glazing': case 'staircase-interior-glazing': {
      const rows = clamp(Math.round(h / 3.2), 3, 7);
      const u = windowUnit(c, { cols: c.divs || 2, rows });
      // diagonal stair stringer + handrail read through the glass
      const z = u.zBack + 0.42;
      c.k.bar(c.g, c.woodDark, x0 + 0.25, y0 + 0.35, x0 + w - 0.25, y0 + h * 0.72, z, 0.16, 0.1);
      c.k.bar(c.g, c.brass, x0 + 0.25, y0 + 1.25, x0 + w - 0.25, y0 + h * 0.72 + 0.9, z + 0.05, 0.07, 0.07);
      const steps = clamp(Math.round(h / 0.85), 4, 12);
      for (let i = 0; i < steps; i++) {
        const f = i / steps;
        B(c, c.g, c.stone, x0 + 0.3 + f * (w - 0.9), y0 + 0.3 + f * h * 0.68, z - 0.12, Math.min(0.85, w / steps + 0.25), 0.11, 0.5, true);
      }
      if (kind === 'staircase-interior-glazing' && h > 9) {
        // Switchback flights + landings + LED strip per flight (Gemini Part 4
        // hero idea), read through the glazing on tall stair towers.
        const flights = clamp(Math.round(h / 7), 2, 4), flH = (h - 0.6) / flights;
        for (let fl = 0; fl < flights; fl++) {
          const goR = fl % 2 === 0, runW = (w - 0.7) * 0.78, stepW = runW / 6, stepH = (flH * 0.82) / 6;
          for (let st = 0; st < 6; st++) {
            const sx = goR ? x0 + 0.35 + st * stepW : x0 + w - 0.35 - (st + 1) * stepW;
            B(c, c.g, c.stone, sx, y0 + 0.3 + fl * flH + st * stepH, z - 0.3, stepW + 0.04, stepH * 0.7, 0.85, true);
          }
          B(c, c.g, c.stone, x0 + 0.2, y0 + 0.3 + (fl + 1) * flH - 0.28, z - 0.34, w - 0.4, 0.26, 0.95, true); // landing
          if (!c.k.clay) B(c, c.g, c.k.led(), x0 + w * 0.2, y0 + 0.3 + (fl + 1) * flH - 0.36, z + 0.3, w * 0.6, 0.05, 0.06, true);
          c.k.bar(c.g, c.brass, goR ? x0 + 0.35 : x0 + w - 0.35, y0 + 1.15 + fl * flH,
            goR ? x0 + 0.35 + runW : x0 + w - 0.35 - runW, y0 + 0.3 + fl * flH + flH * 0.82 + 0.85, z + 0.25, 0.06, 0.06);
        }
      } else if (kind === 'staircase-interior-glazing')
        for (let i = 0; i < 3; i++) c.k.cyl(c.g, c.k.led(), x0 + w * (0.25 + i * 0.25), y0 + h * (0.42 + i * 0.2), z + 0.1, 0.11, 0.04);
      break;
    }
    case 'louvered-ventilator': {
      recessPocket(c, baseZ - Math.max(0.7, c.rec), { sill: true });
      const z = baseZ - Math.max(0.7, c.rec) + 0.1;
      frameRect(c, c.g, c.frame, x0, y0, z, w, h, 0.18, 0.34);
      louverBlades(c, c.g, c.frameSoft, x0 + 0.2, y0 + 0.2, z + 0.2, w - 0.4, h - 0.4);
      B(c, c.g, c.dark, x0 + w / 2 - 0.05, y0 + 0.18, z + 0.05, 0.1, h - 0.36, 0.1, true); // centre stay
      break;
    }
    case 'ventilator-block': {
      recessPocket(c, baseZ - 0.65);
      const z = baseZ - 0.55;
      B(c, c.g, c.dark, x0 + 0.1, y0 + 0.1, z - 0.25, w - 0.2, h - 0.2, 0.06, true); // dark interior behind blocks
      lattice(c.k, c.g, { x0, y0, w, h, baseZ: z, depth: 0.3, kind: 'block', col: '', col2: '', accent: '' },
        c.concrete, z, 0.3, 'diamond'); // breeze-block jaali, real air gaps
      break;
    }
    case 'triple-casement-window': windowUnit(c, { cols: 3, casement: true, header: true }); break;
    case 'four-track-sliding-window': windowUnit(c, { cols: 4, sliding: true }); break;
    case 'arched-window': case 'pill-arch-stone-window': {
      const pill = kind === 'pill-arch-stone-window';
      recessPocket(c, baseZ - c.rec);
      const z = baseZ - c.rec + 0.05;
      if (pill) {
        // capsule: stone ring = capsule shape with capsule hole
        const capsule = (ww: number, hh: number): THREE.Shape => {
          const r = ww / 2, s = new THREE.Shape();
          s.moveTo(0, r); s.absarc(r, r, r, Math.PI, Math.PI * 2, false);
          s.lineTo(ww, hh - r); s.absarc(r, hh - r, r, 0, Math.PI, false); s.lineTo(0, r);
          return s;
        };
        const outer = capsule(w, h);
        const holePts = capsule(w - 0.44, h - 0.44).getPoints(36).map((p) => new THREE.Vector2(p.x + 0.22, p.y + 0.22));
        outer.holes.push(new THREE.Path(holePts));
        c.k.extrude(c.g, c.stone, outer, x0, y0, z, 0.42);
        shapedFenestra(c, capsule(w - 0.44, h - 0.44), w - 0.44, h - 0.44, x0 + w / 2, y0 + h / 2, z + 0.14);
        B(c, c.g, c.frame, x0 + w / 2 - 0.05, y0 + 0.3, z + 0.16, 0.1, h - 0.6, 0.12, true);
        B(c, c.g, c.frame, x0 + 0.3, y0 + h / 2 - 0.05, z + 0.16, w - 0.6, 0.1, 0.12, true);
        for (const f of [0.25, 0.5, 0.75]) c.k.sphere(c.g, c.brass, x0 + w / 2, y0 + h * f, z + 0.46, 0.07);
      } else {
        // stone spandrel filling the rectangle corners around the arch
        const spandrel = new THREE.Shape();
        spandrel.moveTo(0, 0); spandrel.lineTo(w, 0); spandrel.lineTo(w, h); spandrel.lineTo(0, h); spandrel.closePath();
        spandrel.holes.push(new THREE.Path(archShape(w - 0.3, h - 0.15).getPoints(32).map((p) => new THREE.Vector2(p.x + 0.15, p.y))));
        c.k.extrude(c.g, c.stucco, spandrel, x0, y0, z, 0.3);
        archRing(c, c.stone, x0 + 0.05, y0, z + 0.08, w - 0.1, h - 0.05, 0.22, 0.34);
        archRing(c, c.frame, x0 + 0.24, y0, z + 0.14, w - 0.48, h - 0.24, 0.13, 0.24);
        shapedFenestra(c, archShape(w - 0.72, h - 0.5), w - 0.72, h - 0.5, x0 + w / 2, y0 + (h - 0.5) / 2, z + 0.16);
        const springY = y0 + h - Math.min(w / 2, h * 0.45);
        B(c, c.g, c.frame, x0 + w / 2 - 0.055, y0, z + 0.18, 0.11, h - 0.3, 0.14, true); // centre mullion
        B(c, c.g, c.frame, x0 + 0.35, springY - 0.055, z + 0.18, w - 0.7, 0.11, 0.14, true); // spring line
        for (const a of [0.6, 1.05, 1.57, 2.09, 2.54]) // radial fanlight bars
          c.k.bar(c.g, c.frame, x0 + w / 2, springY, x0 + w / 2 + Math.cos(a) * (w / 2 - 0.42), springY + Math.sin(a) * (w / 2 - 0.42), z + 0.2, 0.08, 0.12);
        B(c, c.g, c.stone, x0 + w / 2 - 0.17, y0 + h - 0.52, z + 0.3, 0.34, 0.55, 0.2); // keystone
      }
      break;
    }
    case 'round-window': {
      const r = Math.min(w, h) / 2, cx = x0 + w / 2, cy = y0 + h / 2;
      const z = baseZ - Math.max(0.55, c.rec * 0.7);
      const ring = new THREE.Shape(); ring.absarc(0, 0, r, 0, Math.PI * 2, false);
      const hole = new THREE.Path(); hole.absarc(0, 0, r - 0.3, 0, Math.PI * 2, true); ring.holes.push(hole);
      c.k.extrude(c.g, c.stone, ring, cx, cy, z, 0.44);
      const ring2 = new THREE.Shape(); ring2.absarc(0, 0, r - 0.3, 0, Math.PI * 2, false);
      const hole2 = new THREE.Path(); hole2.absarc(0, 0, r - 0.44, 0, Math.PI * 2, true); ring2.holes.push(hole2);
      c.k.extrude(c.g, c.frame, ring2, cx, cy, z + 0.1, 0.3);
      const disc = new THREE.Shape(); disc.absarc(r - 0.44, r - 0.44, r - 0.44, 0, Math.PI * 2, false);
      shapedFenestra(c, disc, (r - 0.44) * 2, (r - 0.44) * 2, cx, cy, z + 0.14);
      for (let i = 0; i < 4; i++) { // radial spokes
        const a = (i * Math.PI) / 4 + Math.PI / 8;
        c.k.bar(c.g, c.frame, cx - Math.cos(a) * (r - 0.46), cy - Math.sin(a) * (r - 0.46),
          cx + Math.cos(a) * (r - 0.46), cy + Math.sin(a) * (r - 0.46), z + 0.2, 0.09, 0.12);
      }
      c.k.sphere(c.g, c.brass, cx, cy, z + 0.3, 0.13); // hub
      B(c, c.g, c.stone, cx - 0.5, cy - r - 0.22, z + 0.05, 1.0, 0.24, 0.55); // corbel sill
      break;
    }
    case 'slit-window': {
      const rec = Math.max(1.3, c.rec);
      windowUnit(c, { cols: 1, rows: clamp(Math.round(h / 2.6), 2, 5), rec, ft: 0.16 });
      B(c, c.g, c.brass, x0 - 0.07, y0, baseZ - 0.04, 0.06, h, 0.1, true); // brass inlay reveals
      B(c, c.g, c.brass, x0 + w + 0.01, y0, baseZ - 0.04, 0.06, h, 0.1, true);
      break;
    }
    case 'french-window': {
      const u = windowUnit(c, { cols: 2, casement: true, sill: false });
      B(c, c.g, c.stone, x0 - 0.1, y0 - 0.09, u.zBack, w + 0.2, 0.11, c.rec + 0.3); // threshold
      B(c, c.g, c.frame, x0 + 0.16, y0 + 0.16, u.zBack + 0.3, w - 0.32, 0.5, 0.06, true); // kick rail panel
      break;
    }
    case 'stone-frame-window': case 'projected-stone-sill-window': {
      const bw = clamp(w * 0.13, 0.42, 0.8); // surround band width
      windowUnit(c, { casement: true, sill: false });
      const z = baseZ - 0.12;
      // segmented stone surround blocks with joints
      const segV = clamp(Math.round(h / 1.5), 2, 6);
      for (const sx of [x0 - bw, x0 + w]) for (let i = 0; i < segV; i++)
        B(c, c.g, i % 2 ? c.stone : c.stoneDark, sx + 0.03, y0 + (h * i) / segV + 0.03, z, bw - 0.06, h / segV - 0.06, 0.42);
      const segH = clamp(Math.round(w / 1.6), 2, 7);
      for (let i = 0; i < segH; i++)
        B(c, c.g, i % 2 ? c.stoneDark : c.stone, x0 - bw + ((w + bw * 2) * i) / segH + 0.03, y0 + h + 0.03, z, (w + bw * 2) / segH - 0.06, bw - 0.06, 0.42);
      B(c, c.g, c.stoneDark, x0 + w / 2 - 0.2, y0 + h - 0.05, z + 0.06, 0.4, bw + 0.16, 0.4); // keystone
      const sillProj = kind === 'projected-stone-sill-window' ? 0.95 : 0.55;
      B(c, c.g, c.stone, x0 - bw - 0.08, y0 - bw * 0.62, baseZ - 0.2, w + bw * 2 + 0.16, bw * 0.62, sillProj + 0.2); // projecting sill
      for (const f of [0.16, 0.84]) // corbels under sill
        B(c, c.g, c.stoneDark, x0 + w * f - 0.16, y0 - bw * 0.62 - 0.42, baseZ - 0.15, 0.32, 0.42, sillProj * 0.8);
      break;
    }
    case 'grille-window': windowUnit(c, { casement: true, grille: 'diamond' }); break;
    case 'awning-window': case 'hopper-window': {
      const awning = kind === 'awning-window';
      recessPocket(c, baseZ - c.rec);
      const zBack = baseZ - c.rec;
      frameRect(c, c.g, c.frame, x0, y0, zBack + 0.06, w, h, 0.17, 0.3);
      glassPane(c, c.g, x0 + 0.17, y0 + 0.17, zBack + 0.1, w - 0.34, h - 0.34);
      // tilted sash on its hinge line
      const sash = new THREE.Group();
      sash.position.set(0, awning ? y0 + h - 0.17 : y0 + 0.17, zBack + 0.34);
      sash.rotation.x = awning ? -0.34 : 0.3;
      c.g.add(sash);
      const sy = awning ? -(h - 0.34) : 0;
      frameRect(c, sash, c.frame, x0 + 0.17, sy, 0, w - 0.34, h - 0.34, 0.11, 0.1);
      B(c, sash, c.railGlass, x0 + 0.28, sy + 0.11, 0.02, w - 0.56, h - 0.56, 0.04, true);
      mullionsV(c, sash, c.frame, x0 + 0.28, sy + 0.11, 0.02, w - 0.56, h - 0.56, c.divs || 2, 0.09, 0.08);
      lever(c, sash, x0 + w / 2, awning ? sy + 0.45 : sy + h - 0.75, 0.12, 1);
      for (const sx of [x0 + 0.24, x0 + w - 0.24]) // friction stays
        c.k.bar(c.g, c.steel, sx, awning ? y0 + h * 0.45 : y0 + h * 0.55, sx,
          awning ? y0 + h - 0.3 : y0 + 0.3, zBack + 0.75, 0.05, 0.05);
      break;
    }
    case 'fixed-picture-window': {
      const u = windowUnit(c, { cols: 1, ft: 0.11 });
      B(c, c.g, c.dark, x0 - 0.05, y0 - 0.2, baseZ - 0.06, w + 0.1, 0.07, 0.1, true); // shadow gap
      void u;
      break;
    }
    case 'casement-transom-window': windowUnit(c, { casement: true, transomFrac: 0.26, header: true }); break;
    case 'ribbon-strip-window': case 'clerestory-window': {
      windowUnit(c, { cols: c.divs || clamp(Math.round(w / 2.6), 3, 6), ft: 0.13, sill: false });
      B(c, c.g, c.concrete, x0 - 0.3, y0 + h + 0.04, baseZ - 0.08, w + 0.6, 0.22, 0.42); // continuous header band
      B(c, c.g, c.concrete, x0 - 0.3, y0 - 0.26, baseZ - 0.08, w + 0.6, 0.22, 0.42);     // continuous sill band
      if (kind === 'clerestory-window')
        for (let i = 0; i < clamp(Math.round(w / 3), 2, 6); i++)
          B(c, c.g, c.wood, x0 + ((i + 0.5) * w) / clamp(Math.round(w / 3), 2, 6) - 0.07, y0 - 0.26, baseZ + 0.3, 0.14, h + 0.52, 0.14, true); // fins
      break;
    }
    case 'tilt-and-turn-window': {
      const u = windowUnit(c, { cols: 1 });
      // sash shown tilted in at the top: inset frame + wedge cheeks
      frameRect(c, c.g, c.frameSoft, x0 + 0.3, y0 + 0.24, u.zBack + 0.42, w - 0.6, h - 0.62, 0.1, 0.09);
      for (const sx of [x0 + 0.2, x0 + w - 0.3]) {
        const tri = new THREE.Shape(); tri.moveTo(0, 0); tri.lineTo(0.34, 0.5); tri.lineTo(0, 0.5); tri.closePath();
        c.k.extrude(c.g, c.frameSoft, tri, sx, y0 + h - 0.78, u.zBack + 0.3, 0.08);
      }
      lever(c, c.g, x0 + w - 0.52, y0 + h * 0.48, u.zBack + 0.55, -1);
      hinges(c, c.g, x0 + 0.34, y0 + 0.3, u.zBack + 0.48, h - 0.8, 3);
      break;
    }
    case 'skylight-window': {
      // curb + sloped glazed lid within the element box
      B(c, c.g, c.concrete, x0, y0, baseZ - 0.3, w, 0.42, Math.max(1.2, c.proj));
      const lid = new THREE.Group();
      lid.position.set(0, y0 + 0.42, baseZ - 0.3); lid.rotation.x = -Math.atan2(Math.max(0.6, h - 0.5), Math.max(1.2, c.proj));
      c.g.add(lid);
      const len = Math.hypot(Math.max(0.6, h - 0.5), Math.max(1.2, c.proj));
      frameRect(c, lid, c.frame, x0 + 0.08, 0, 0, w - 0.16, len, 0.14, 0.12);
      B(c, lid, c.railGlass, x0 + 0.22, 0.14, 0.03, w - 0.44, len - 0.28, 0.04, true);
      mullionsV(c, lid, c.frame, x0 + 0.22, 0.14, 0.03, w - 0.44, len - 0.28, c.divs || 3, 0.1, 0.09);
      mullionsH(c, lid, c.frame, x0 + 0.22, 0.14, 0.03, w - 0.44, len - 0.28, 2, 0.1, 0.09);
      B(c, c.g, c.frame, x0 + 0.08, y0 + h - 0.18, baseZ - 0.42, w - 0.16, 0.16, 0.3); // head flashing
      break;
    }
    case 'louvered-top-window': windowUnit(c, { casement: true, louverTopFrac: 0.3 }); break;
    case 'deep-reveal-window': {
      const rec = clamp(clampRevealDepthInches(c.el.revealDepthInches ?? 12) * IN + 0.55, 0.9, 2.2);
      windowUnit(c, { casement: true, rec });
      // extra-deep reveal liner: wood side cheeks with LED strip
      for (const sx of [x0 + 0.02, x0 + w - 0.16])
        B(c, c.g, c.wood, sx, y0 + 0.1, baseZ - rec, 0.14, h - 0.24, rec, true);
      B(c, c.g, c.k.led(), x0 + 0.18, y0 + h - 0.24, baseZ - rec + 0.1, w - 0.36, 0.05, 0.06, true);
      break;
    }
    default: windowUnit(c, { casement: true }); break;
  }
}

/* ---------------- doors ---------------- */

/** Raised-panel moulding set on a leaf face. */
function leafPanels(c: Ctx, parent: THREE.Object3D, mat: THREE.Material, x: number, y: number, z: number, w: number, h: number, cols: number, rows: number) {
  const pw = w / cols, ph = h / rows;
  for (let rI = 0; rI < rows; rI++) for (let cI = 0; cI < cols; cI++) {
    const px = x + cI * pw + pw * 0.14, py = y + rI * ph + ph * 0.12;
    frameRect(c, parent, mat, px, py, z, pw * 0.72, ph * 0.76, 0.09, 0.07);
    B(c, parent, mat, px + 0.14, py + 0.14, z + 0.01, pw * 0.72 - 0.28, ph * 0.76 - 0.28, 0.05);
  }
}

interface DoorOpts { leafMat?: THREE.Material; panels?: [number, number]; glazed?: number; kick?: boolean }

/** Single solid/glazed leaf inside a recessed frame. Returns leaf rect. */
function doorLeaf(c: Ctx, x: number, y: number, z: number, w: number, h: number, o: DoorOpts = {}) {
  const mat = o.leafMat ?? c.wood;
  B(c, c.g, mat, x, y, z, w, h, 0.18);
  if (o.glazed !== undefined) { // glazed upper portion with muntins
    const gh = h * o.glazed, gy = y + h - gh - 0.22;
    frameRect(c, c.g, c.woodDark, x + 0.2, gy, z + 0.14, w - 0.4, gh, 0.1, 0.08);
    glassPane(c, c.g, x + 0.3, gy + 0.1, z + 0.16, w - 0.6, gh - 0.2);
    mullionsV(c, c.g, c.woodDark, x + 0.3, gy + 0.1, z + 0.18, w - 0.6, gh - 0.2, 2, 0.07, 0.06);
    mullionsH(c, c.g, c.woodDark, x + 0.3, gy + 0.1, z + 0.18, w - 0.6, gh - 0.2, 3, 0.07, 0.06);
    leafPanels(c, c.g, c.woodDark, x + 0.08, y + 0.1, z + 0.18, w - 0.16, gy - y - 0.28, 1, 1);
  } else if (o.panels) {
    leafPanels(c, c.g, c.woodDark, x + 0.08, y + 0.12, z + 0.18, w - 0.16, h - 0.3, o.panels[0], o.panels[1]);
  }
  if (o.kick !== false) B(c, c.g, c.brass, x + 0.12, y + 0.07, z + 0.19, w - 0.24, 0.34, 0.03, true); // kick plate
}

/** Door frame + recess + threshold; returns inner opening + leaf z. */
function doorOpening(c: Ctx, o: { rec?: number; surround?: boolean } = {}) {
  const { x0, y0, w, h, baseZ } = c;
  const rec = o.rec ?? clamp(c.rec, 0.5, 2.4), zBack = baseZ - rec;
  recessPocket(c, zBack, { sill: false });
  B(c, c.g, c.stone, x0 - 0.12, y0 - 0.1, zBack - 0.02, w + 0.24, 0.12, rec + 0.42); // threshold
  const ft = 0.2;
  frameRect(c, c.g, c.woodDark, x0, y0, zBack + 0.04, w, h, ft, 0.34);
  if (o.surround) { // stone architrave + header with LED wash
    B(c, c.g, c.stone, x0 - 0.34, y0, baseZ - 0.1, 0.3, h + 0.34, 0.4);
    B(c, c.g, c.stone, x0 + w + 0.04, y0, baseZ - 0.1, 0.3, h + 0.34, 0.4);
    B(c, c.g, c.stone, x0 - 0.42, y0 + h + 0.04, baseZ - 0.12, w + 0.84, 0.34, 0.46);
    B(c, c.g, c.k.led(), x0 + 0.3, y0 + h - 0.06, baseZ + 0.2, w - 0.6, 0.05, 0.06, true);
  }
  return { ix: x0 + ft, iy: y0 + 0.02, iw: w - ft * 2, ih: h - ft - 0.02, z: zBack + 0.12, zBack };
}

function steps(c: Ctx, x: number, yTop: number, zFront: number, w: number, n = 3) {
  for (let i = 0; i < n; i++) {
    const sy = yTop - (i + 1) * 0.52;
    B(c, c.g, c.stone, x - i * 0.12, Math.max(0, sy), zFront + i * 0.95, w + i * 0.24, 0.52, 1.05);
    B(c, c.g, c.k.led(), x - i * 0.12 + 0.15, Math.max(0.06, sy + 0.36), zFront + i * 0.95 + 1.0, w + i * 0.24 - 0.3, 0.05, 0.05, true); // nosing LED
  }
  for (const sx of [x - 0.42, x + w + 0.14]) // cheek walls
    B(c, c.g, c.stoneDark, sx, Math.max(0, yTop - n * 0.52), zFront - 0.1, 0.28, n * 0.52 + 0.35, n * 0.95 + 0.6);
}

function buildDoor(c: Ctx, kind: string) {
  const { x0, y0, w, h, baseZ } = c;
  switch (kind) {
    case 'door': {
      const o = doorOpening(c, { surround: true });
      doorLeaf(c, o.ix, o.iy, o.z, o.iw, o.ih, { panels: [1, 3] });
      lever(c, c.g, o.ix + o.iw - 0.42, o.iy + 3.1, o.z + 0.24, -1);
      hinges(c, c.g, o.ix + 0.05, o.iy + 0.3, o.z + 0.2, o.ih - 0.6);
      c.k.sphere(c.g, c.brass, o.ix + o.iw / 2, o.iy + o.ih * 0.72, o.z + 0.24, 0.06); // peephole
      B(c, c.g, c.brass, x0 + w + 0.42, y0 + h * 0.58, baseZ + 0.16, 0.34, 0.5, 0.05, true); // number plate
      break;
    }
    case 'six-panel-door': {
      const o = doorOpening(c);
      doorLeaf(c, o.ix, o.iy, o.z, o.iw, o.ih, { panels: [2, 3] });
      c.k.sphere(c.g, c.brass, o.ix + o.iw - 0.4, o.iy + 3.05, o.z + 0.34, 0.13); // knob
      c.k.cyl(c.g, c.brass, o.ix + o.iw - 0.4, o.iy + 2.95, o.z + 0.2, 0.09, 0.2);
      hinges(c, c.g, o.ix + 0.05, o.iy + 0.3, o.z + 0.2, o.ih - 0.6);
      break;
    }
    case 'royal-teak-door': case 'carved-teak-door': {
      const o = doorOpening(c, { surround: true });
      const leafW = o.iw / 2;
      for (const s of [0, 1]) {
        doorLeaf(c, o.ix + s * leafW, o.iy, o.z, leafW - 0.03, o.ih, { leafMat: c.wood, panels: [1, 3] });
        // brass stud rows
        for (let i = 0; i < 7; i++) c.k.sphere(c.g, c.brass, o.ix + s * leafW + leafW / 2, o.iy + 0.7 + i * (o.ih - 1.4) / 6, o.z + 0.3, 0.065);
        handleV(c, c.g, o.ix + (s === 0 ? leafW - 0.34 : leafW + 0.34), o.iy + o.ih * 0.36, o.z + 0.2, 1.7);
      }
      if (kind === 'carved-teak-door') { // carved medallions + diamond carving
        for (const s of [0, 1]) {
          const cx = o.ix + s * leafW + leafW / 2, cy = o.iy + o.ih * 0.68;
          const ring = new THREE.Shape(); ring.absarc(0, 0, Math.min(0.62, leafW * 0.32), 0, Math.PI * 2, false);
          const hole = new THREE.Path(); hole.absarc(0, 0, Math.min(0.62, leafW * 0.32) - 0.14, 0, Math.PI * 2, true); ring.holes.push(hole);
          c.k.extrude(c.g, c.woodDark, ring, cx, cy, o.z + 0.2, 0.09);
          c.k.sphere(c.g, c.brass, cx, cy, o.z + 0.3, 0.13);
          lattice(c.k, c.g, { x0: o.ix + s * leafW + 0.28, y0: o.iy + 0.55, w: leafW - 0.56, h: o.ih * 0.3, baseZ: o.z + 0.2, depth: 0.07, kind: 'carve', col: '', col2: '', accent: '' },
            c.woodDark, o.z + 0.2, 0.07, 'diamond');
        }
      }
      break;
    }
    case 'double-foyer-entrance': {
      const o = doorOpening(c, { surround: true });
      const leafW = o.iw / 2;
      for (const s of [0, 1]) {
        doorLeaf(c, o.ix + s * leafW, o.iy, o.z, leafW - 0.03, o.ih, { glazed: 0.62 });
        handleV(c, c.g, o.ix + (s === 0 ? leafW - 0.32 : leafW + 0.32), o.iy + o.ih * 0.34, o.z + 0.2, 2.0);
      }
      B(c, c.g, c.k.led(), o.ix + 0.2, o.iy + o.ih - 0.16, o.z + 0.3, o.iw - 0.4, 0.05, 0.06, true); // transom LED
      break;
    }
    case 'balcony-glass-slider': {
      const o = doorOpening(c, { rec: clamp(c.rec, 0.8, 2.6) });
      const cols = c.divs || 3, pw = o.iw / cols;
      glassPane(c, c.g, o.ix, o.iy, o.z + 0.06, o.iw, o.ih);
      for (let i = 0; i < cols; i++) {
        const sz = o.z + 0.1 + (i % 2) * 0.14;
        frameRect(c, c.g, c.frame, o.ix + i * pw, o.iy, sz, pw, o.ih, 0.11, 0.1);
        B(c, c.g, c.dark, o.ix + (i + 1) * pw - 0.2, o.iy + o.ih * 0.44, sz + 0.12, 0.08, 0.8, 0.05, true);
      }
      B(c, c.g, c.dark, o.ix, o.iy, o.z + 0.04, o.iw, 0.09, 0.42, true); // floor track
      break;
    }
    case 'glass-panel-door': case 'glass-pivot-door': {
      const o = doorOpening(c);
      const pivot = kind === 'glass-pivot-door';
      B(c, c.g, c.railGlass, o.ix + 0.06, o.iy + 0.1, o.z + 0.08, o.iw - 0.12, o.ih - 0.2, 0.06, true);
      frameRect(c, c.g, c.frame, o.ix, o.iy, o.z + 0.04, o.iw, o.ih, 0.12, 0.14);
      // patch fittings
      for (const fy of [0.12, o.ih - 0.5]) for (const fx of [pivot ? o.iw * 0.78 : 0.12, o.iw - 0.44])
        B(c, c.g, c.steel, o.ix + fx, o.iy + fy, o.z + 0.02, 0.32, 0.38, 0.16, true);
      if (pivot) { // offset pivot pins + shadow gap
        c.k.cyl(c.g, c.steel, o.ix + o.iw * 0.82, o.iy + o.ih - 0.05, o.z + 0.12, 0.07, 0.3);
        c.k.cyl(c.g, c.steel, o.ix + o.iw * 0.82, o.iy - 0.02, o.z + 0.12, 0.07, 0.3);
        B(c, c.g, c.dark, o.ix + o.iw * 0.82 - 0.03, o.iy, o.z + 0.02, 0.06, o.ih, 0.05, true);
      }
      handleV(c, c.g, o.ix + (pivot ? 0.45 : o.iw - 0.45), o.iy + o.ih * 0.34, o.z + 0.16, 1.9, c.steel);
      break;
    }
    case 'french-door': {
      const o = doorOpening(c, { surround: true });
      const leafW = o.iw / 2;
      for (const s of [0, 1]) {
        doorLeaf(c, o.ix + s * leafW, o.iy, o.z, leafW - 0.03, o.ih, { glazed: 0.78 });
        lever(c, c.g, o.ix + (s === 0 ? leafW - 0.34 : leafW + 0.34), o.iy + 3.05, o.z + 0.24, s === 0 ? -1 : 1);
      }
      break;
    }
    case 'door-with-sidelights': {
      const o = doorOpening(c, { surround: true });
      const sideW = Math.min(1.15, o.iw * 0.2), leafW = o.iw - sideW * 2 - 0.24;
      for (const s of [0, 1]) {
        const sx = s === 0 ? o.ix : o.ix + o.iw - sideW;
        frameRect(c, c.g, c.woodDark, sx, o.iy, o.z, sideW, o.ih, 0.11, 0.16);
        glassPane(c, c.g, sx + 0.11, o.iy + 0.11, o.z + 0.06, sideW - 0.22, o.ih - 0.22);
        mullionsH(c, c.g, c.woodDark, sx + 0.11, o.iy + 0.11, o.z + 0.08, sideW - 0.22, o.ih - 0.22, 4, 0.08, 0.08);
      }
      doorLeaf(c, o.ix + sideW + 0.12, o.iy, o.z, leafW, o.ih, { panels: [1, 3] });
      handleV(c, c.g, o.ix + sideW + leafW - 0.1, o.iy + o.ih * 0.36, o.z + 0.2, 1.6);
      break;
    }
    case 'door-with-steps': {
      const o = doorOpening(c, { surround: true });
      doorLeaf(c, o.ix, o.iy, o.z, o.iw, o.ih, { glazed: 0.4 });
      lever(c, c.g, o.ix + o.iw - 0.42, o.iy + 3.1, o.z + 0.24, -1);
      steps(c, x0 + 0.15, y0, baseZ + 0.15, w - 0.3, 3);
      planter(c, x0 - 1.15, Math.max(0, y0 - 1.56), baseZ + 0.5, 0.95, 0.95, 41, 1.1);
      planter(c, x0 + w + 0.2, Math.max(0, y0 - 1.56), baseZ + 0.5, 0.95, 0.95, 97, 1.1);
      break;
    }
    case 'rolling-shutter': {
      const z = baseZ - 0.25;
      for (const sx of [x0, x0 + w - 0.3]) B(c, c.g, c.frame, sx, y0, z, 0.3, h, 0.42); // guides
      hCyl(c, c.g, c.frameSoft, x0 + w / 2, y0 + h - 0.42, z + 0.2, 0.42, w - 0.2);     // drum housing
      B(c, c.g, c.frame, x0, y0 + h - 0.86, z + 0.02, w, 0.14, 0.5);                     // pelmet
      const slats = clamp(Math.round((h - 1) / 0.42), 4, 22);
      const shutterMat = c.k.mat('metal', c.b.col || '#8E979F', { roughness: 0.42, metalness: 0.75 });
      for (let i = 0; i < slats; i++) {
        const sy = y0 + 0.42 + ((h - 1.3) * i) / slats;
        B(c, c.g, i % 2 ? shutterMat : c.frameSoft, x0 + 0.3, sy, z + 0.1 + (i % 2) * 0.035, w - 0.6, (h - 1.3) / slats - 0.045, 0.09, true);
      }
      B(c, c.g, c.frame, x0 + 0.26, y0 + 0.08, z + 0.06, w - 0.52, 0.36, 0.16);          // bottom bar
      B(c, c.g, c.dark, x0 + w / 2 - 0.4, y0 + 0.16, z + 0.24, 0.8, 0.12, 0.06, true);   // pull handle
      c.k.sphere(c.g, c.brass, x0 + w / 2, y0 + 0.62, z + 0.26, 0.09);                   // lock
      break;
    }
    case 'sectional-garage-door': {
      const z = baseZ - 0.2;
      frameRect(c, c.g, c.frame, x0, y0, z, w, h, 0.24, 0.4);
      const sections = 4, cols = clamp(Math.round(w / 2.6), 2, 5);
      const panelMat = c.k.mat('metal', c.b.col || '#5B636C', { roughness: 0.5, metalness: 0.6 });
      for (let sI = 0; sI < sections; sI++) {
        const sy = y0 + 0.1 + ((h - 0.34) * sI) / sections, sh = (h - 0.34) / sections;
        B(c, c.g, panelMat, x0 + 0.24, sy, z + 0.12, w - 0.48, sh - 0.07, 0.14);
        for (let cI = 0; cI < cols; cI++) {
          const px = x0 + 0.24 + ((w - 0.48) * cI) / cols;
          if (sI === sections - 1) { // top row windows
            frameRect(c, c.g, c.frame, px + 0.18, sy + sh * 0.22, z + 0.26, (w - 0.48) / cols - 0.36, sh * 0.56, 0.08, 0.06);
            B(c, c.g, c.frost, px + 0.26, sy + sh * 0.3, z + 0.28, (w - 0.48) / cols - 0.52, sh * 0.4, 0.04, true);
          } else frameRect(c, c.g, c.frameSoft, px + 0.16, sy + 0.14, z + 0.26, (w - 0.48) / cols - 0.32, sh - 0.35, 0.07, 0.05);
        }
        B(c, c.g, c.dark, x0 + 0.24, sy + sh - 0.06, z + 0.2, w - 0.48, 0.045, 0.05, true); // section joint
      }
      B(c, c.g, c.dark, x0 + w / 2 - 0.45, y0 + h * 0.3, z + 0.32, 0.9, 0.13, 0.07, true); // handle
      B(c, c.g, c.dark, x0 + 0.1, y0, z + 0.3, w - 0.2, 0.12, 0.1, true);                  // weather seal
      break;
    }
    case 'dutch-door': {
      const o = doorOpening(c);
      const splitY = o.iy + o.ih * 0.52;
      doorLeaf(c, o.ix, o.iy, o.z, o.iw, splitY - o.iy, { panels: [1, 1] });
      doorLeaf(c, o.ix, splitY + 0.07, o.z, o.iw, o.iy + o.ih - splitY - 0.07, { glazed: 0.66, kick: false });
      B(c, c.g, c.woodDark, o.ix - 0.08, splitY - 0.03, o.z + 0.1, o.iw + 0.16, 0.12, 0.42); // ledge shelf
      lever(c, c.g, o.ix + o.iw - 0.42, splitY - 0.75, o.z + 0.24, -1);
      lever(c, c.g, o.ix + o.iw - 0.42, splitY + 0.55, o.z + 0.24, -1);
      break;
    }
    case 'flush-grooved-door': {
      const o = doorOpening(c);
      B(c, c.g, c.colMat, o.ix, o.iy, o.z, o.iw, o.ih, 0.16);
      const grooves = clamp(Math.round(o.iw / 0.55), 3, 9);
      for (let i = 1; i < grooves; i++)
        B(c, c.g, c.dark, o.ix + (o.iw * i) / grooves - 0.03, o.iy + 0.15, o.z + 0.16, 0.06, o.ih - 0.3, 0.04, true);
      B(c, c.g, c.brass, o.ix + o.iw * 0.62, o.iy, o.z + 0.17, 0.07, o.ih, 0.03, true); // brass inlay line
      B(c, c.g, c.dark, o.ix + o.iw - 0.34, o.iy + o.ih * 0.38, o.z + 0.14, 0.16, 1.15, 0.06, true); // recessed pull
      break;
    }
    case 'steel-security-door': {
      const o = doorOpening(c);
      doorLeaf(c, o.ix, o.iy, o.z, o.iw, o.ih, { panels: [1, 2] });
      const gz = baseZ - 0.32;
      lattice(c.k, c.g, { x0: x0 + 0.08, y0: y0 + 0.08, w: w - 0.16, h: h - 0.16, baseZ: gz, depth: 0.12, kind: 'security', col: '', col2: '', accent: '' },
        c.dark, gz, 0.12, 'vbars'); // see-through steel grille in front of leaf
      B(c, c.g, c.dark, x0 + w - 0.62, y0 + h * 0.44, gz + 0.1, 0.42, 0.85, 0.14); // lock box
      c.k.sphere(c.g, c.brass, x0 + w - 0.41, y0 + h * 0.44 + 0.42, gz + 0.28, 0.09);
      hinges(c, c.g, x0 + 0.14, y0 + 0.3, gz + 0.06, h - 0.6);
      break;
    }
    case 'louvered-door': {
      const o = doorOpening(c);
      B(c, c.g, c.wood, o.ix, o.iy, o.z, o.iw, o.ih, 0.16);
      const ly = o.iy + o.ih * 0.3, lh = o.ih * 0.62;
      frameRect(c, c.g, c.woodDark, o.ix + 0.2, ly, o.z + 0.12, o.iw - 0.4, lh, 0.1, 0.08);
      B(c, c.g, c.dark, o.ix + 0.3, ly + 0.1, o.z + 0.1, o.iw - 0.6, lh - 0.2, 0.04, true);
      louverBlades(c, c.g, c.woodPale, o.ix + 0.32, ly + 0.12, o.z + 0.24, o.iw - 0.64, lh - 0.24);
      leafPanels(c, c.g, c.woodDark, o.ix + 0.08, o.iy + 0.1, o.z + 0.16, o.iw - 0.16, o.ih * 0.2, 1, 1);
      lever(c, c.g, o.ix + o.iw - 0.42, o.iy + o.ih * 0.42, o.z + 0.24, -1);
      break;
    }
    case 'arched-top-door': case 'arched-double-door': {
      recessPocket(c, baseZ - c.rec, { sill: false });
      const z = baseZ - c.rec + 0.05;
      B(c, c.g, c.stone, x0 - 0.12, y0 - 0.1, z, w + 0.24, 0.12, c.rec + 0.4);
      archRing(c, c.stone, x0 - 0.14, y0, baseZ - 0.14, w + 0.28, h + 0.14, 0.3, 0.44); // stone arch surround
      archRing(c, c.woodDark, x0, y0, z, w, h, 0.18, 0.34);
      const leafShape = archShape(w - 0.36, h - 0.18);
      c.k.extrude(c.g, c.wood, leafShape, x0 + 0.18, y0, z + 0.1, 0.18);
      const inset = archShape(w - 0.95, h - 0.75);
      c.k.extrude(c.g, c.woodDark, inset, x0 + 0.475, y0 + 0.28, z + 0.28, 0.06);
      const inset2 = archShape(w - 1.25, h - 1.05);
      c.k.extrude(c.g, c.wood, inset2, x0 + 0.625, y0 + 0.42, z + 0.32, 0.05);
      if (kind === 'arched-double-door') {
        B(c, c.g, c.dark, x0 + w / 2 - 0.035, y0, z + 0.3, 0.07, h - 0.5, 0.05, true); // meeting stile gap
        handleV(c, c.g, x0 + w / 2 - 0.38, y0 + h * 0.34, z + 0.3, 1.6);
        handleV(c, c.g, x0 + w / 2 + 0.38, y0 + h * 0.34, z + 0.3, 1.6);
      } else {
        lever(c, c.g, x0 + w - 0.72, y0 + 3.05, z + 0.38, -1);
        hinges(c, c.g, x0 + 0.3, y0 + 0.4, z + 0.3, h * 0.55);
      }
      B(c, c.g, c.stoneDark, x0 + w / 2 - 0.19, y0 + h - 0.35, baseZ + 0.12, 0.38, 0.62, 0.24); // keystone
      break;
    }
    case 'pivot-door': {
      const o = doorOpening(c, { surround: true });
      B(c, c.g, c.colMat, o.ix + 0.06, o.iy + 0.05, o.z + 0.06, o.iw - 0.12, o.ih - 0.1, 0.2);
      const grooves = 4;
      for (let i = 1; i < grooves; i++)
        B(c, c.g, c.woodDark, o.ix + (o.iw * i) / grooves, o.iy + 0.3, o.z + 0.27, 0.05, o.ih - 0.6, 0.03, true);
      const px = o.ix + o.iw * 0.8;
      c.k.cyl(c.g, c.steel, px, o.iy + o.ih - 0.02, o.z + 0.16, 0.08, 0.34); // pivot pins
      c.k.cyl(c.g, c.steel, px, o.iy - 0.04, o.z + 0.16, 0.08, 0.34);
      B(c, c.g, c.dark, px - 0.03, o.iy, o.z + 0.27, 0.06, o.ih, 0.03, true); // pivot shadow line
      handleV(c, c.g, o.ix + 0.5, o.iy + o.ih * 0.3, o.z + 0.26, 2.6);
      break;
    }
    case 'bi-fold-door': {
      const o = doorOpening(c);
      const cols = c.divs || 3, pw = o.iw / cols;
      B(c, c.g, c.dark, o.ix, o.iy + o.ih - 0.08, o.z + 0.1, o.iw, 0.12, 0.3, true); // top track
      for (let i = 0; i < cols; i++) {
        const grp = new THREE.Group();
        grp.position.set(o.ix + i * pw, 0, o.z + 0.16 + (i % 2) * 0.3);
        grp.rotation.y = (i % 2 ? -1 : 1) * 0.16;
        c.g.add(grp);
        B(c, grp, c.wood, 0, o.iy, 0, pw - 0.06, o.ih - 0.14, 0.12);
        frameRect(c, grp, c.woodDark, 0.16, o.iy + o.ih * 0.34, 0.1, pw - 0.38, o.ih * 0.58, 0.09, 0.06);
        B(c, grp, c.railGlass, 0.25, o.iy + o.ih * 0.34 + 0.09, 0.11, pw - 0.56, o.ih * 0.58 - 0.18, 0.04, true);
        if (i > 0) hinges(c, grp, 0.02, o.iy + 0.4, 0.08, o.ih - 1, 3);
      }
      handleV(c, c.g, o.ix + pw - 0.34, o.iy + o.ih * 0.38, o.z + 0.34, 1.2, c.steel);
      break;
    }
    case 'pocket-sliding-door': {
      const o = doorOpening(c);
      // wall pocket panel the leaf slides into (left half), leaf half-open right
      B(c, c.g, c.stucco, o.ix, o.iy, o.z + 0.3, o.iw * 0.52, o.ih, 0.14);
      B(c, c.g, c.dark, o.ix + o.iw * 0.52 - 0.05, o.iy, o.z + 0.24, 0.1, o.ih, 0.2, true); // pocket slot
      doorLeaf(c, o.ix + o.iw * 0.44, o.iy, o.z + 0.02, o.iw * 0.56, o.ih, { panels: [1, 3] });
      B(c, c.g, c.dark, o.ix, o.iy + o.ih - 0.06, o.z + 0.06, o.iw, 0.1, 0.34, true); // pelmet track
      B(c, c.g, c.brass, o.ix + o.iw * 0.5, o.iy + o.ih * 0.42, o.z + 0.24, 0.09, 0.85, 0.05, true); // flush pull
      break;
    }
    case 'vision-slit-door': {
      const o = doorOpening(c, { surround: true });
      B(c, c.g, c.colMat, o.ix, o.iy, o.z, o.iw, o.ih, 0.18);
      const sx = o.ix + o.iw * 0.68;
      frameRect(c, c.g, c.brass, sx, o.iy + o.ih * 0.18, o.z + 0.14, 0.42, o.ih * 0.68, 0.07, 0.08);
      glassPane(c, c.g, sx + 0.07, o.iy + o.ih * 0.18 + 0.07, o.z + 0.16, 0.28, o.ih * 0.68 - 0.14);
      for (let i = 1; i < 4; i++) B(c, c.g, c.woodDark, o.ix + 0.2, o.iy + (o.ih * i) / 4, o.z + 0.19, o.iw * 0.55, 0.05, 0.03, true);
      handleV(c, c.g, o.ix + o.iw - 0.42, o.iy + o.ih * 0.3, o.z + 0.2, 2.2);
      break;
    }
    default: {
      const o = doorOpening(c, { surround: true });
      doorLeaf(c, o.ix, o.iy, o.z, o.iw, o.ih, { panels: [1, 3] });
      lever(c, c.g, o.ix + o.iw - 0.42, o.iy + 3.1, o.z + 0.24, -1);
      break;
    }
  }
}

/* ---------------- gates / compound ---------------- */

function gatePillar(c: Ctx, x: number, y: number, z: number, wdt: number, hgt: number, o: { lamp?: boolean; planter?: boolean } = {}) {
  const dep = Math.max(0.85, wdt);
  B(c, c.g, c.stoneDark, x - 0.08, y, z - 0.08, wdt + 0.16, 0.5, dep + 0.16); // plinth
  const courses = clamp(Math.round(hgt / 1.15), 2, 7);
  for (let i = 0; i < courses; i++)
    B(c, c.g, i % 2 ? c.stone : c.k.mat('stone', '#B7A78C', { roughness: 0.9 }),
      x + 0.02, y + 0.5 + ((hgt - 0.85) * i) / courses + 0.025, z + 0.02, wdt - 0.04, (hgt - 0.85) / courses - 0.05, dep - 0.04);
  B(c, c.g, c.stoneDark, x - 0.1, y + hgt - 0.35, z - 0.1, wdt + 0.2, 0.2, dep + 0.2);  // cap slab
  B(c, c.g, c.stone, x + wdt * 0.14, y + hgt - 0.15, z + dep * 0.14, wdt * 0.72, 0.22, dep * 0.72); // stepped cap
  B(c, c.g, c.brass, x + wdt / 2 - 0.16, y + hgt * 0.62, z + dep + 0.01, 0.32, 0.44, 0.04, true); // house plate
  if (o.lamp) {
    B(c, c.g, c.dark, x + wdt / 2 - 0.3, y + hgt + 0.07, z + dep / 2 - 0.3, 0.6, 0.14, 0.6);
    B(c, c.g, c.frost, x + wdt / 2 - 0.24, y + hgt + 0.21, z + dep / 2 - 0.24, 0.48, 0.62, 0.48, true);
    c.k.sphere(c.g, c.k.led(), x + wdt / 2, y + hgt + 0.52, z + dep / 2, 0.17);
    B(c, c.g, c.dark, x + wdt / 2 - 0.36, y + hgt + 0.83, z + dep / 2 - 0.36, 0.72, 0.13, 0.72);
    c.k.sphere(c.g, c.brass, x + wdt / 2, y + hgt + 1.04, z + dep / 2, 0.09);
  }
  if (o.planter) planter(c, x - 0.25, y, z + dep + 0.12, wdt + 0.5, 0.95, 63, 1.0);
}

/** Gate leaf frame + infill pattern inside rect (x,y,w,h) at z. */
function gateLeaf(c: Ctx, x: number, y: number, z: number, w: number, h: number,
  infill: 'vbars' | 'hbars' | 'diamond' | 'wood-h' | 'wood-v' | 'planks' | 'corrugated' | 'mesh' | 'designer' | 'combo' | 'picket',
  mat: THREE.Material = c.frame) {
  const ft = 0.16;
  frameRect(c, c.g, mat, x, y, z, w, h, ft, 0.16);
  B(c, c.g, mat, x, y + h * 0.46, z, w, 0.13, 0.14, true); // mid rail
  const ix = x + ft, iy = y + ft, iw = w - ft * 2, ih = h - ft * 2;
  const box = (pattern: 'diamond' | 'grid' | 'vbars' | 'hbars' | 'diag', m: THREE.Material, dep = 0.1) =>
    lattice(c.k, c.g, { x0: ix, y0: iy, w: iw, h: ih, baseZ: z, depth: dep, kind: 'gate', col: '', col2: '', accent: '' }, m, z + 0.03, dep, pattern);
  switch (infill) {
    case 'vbars': box('vbars', c.frameSoft); break;
    case 'hbars': box('hbars', c.frameSoft); break;
    case 'diamond': box('diamond', mat); break;
    case 'mesh': box('diamond', c.steel, 0.05); break;
    case 'wood-h': case 'wood-v': {
      const horiz = infill === 'wood-h';
      const n = clamp(Math.round((horiz ? ih : iw) / 0.62), 3, 20);
      for (let i = 0; i < n; i++) {
        const m = i % 3 === 0 ? c.woodDark : c.wood;
        if (horiz) B(c, c.g, m, ix + 0.04, iy + ((i + 0.08) * ih) / n, z + 0.02, iw - 0.08, (ih / n) * 0.82, 0.1, true);
        else B(c, c.g, m, ix + ((i + 0.08) * iw) / n, iy + 0.04, z + 0.02, (iw / n) * 0.82, ih - 0.08, 0.1, true);
      }
      break;
    }
    case 'planks': {
      const n = clamp(Math.round(iw / 0.72), 3, 18);
      for (let i = 0; i < n; i++)
        B(c, c.g, i % 2 ? c.woodPale : c.wood, ix + (i * iw) / n + 0.035, iy, z + 0.02 + (i % 2) * 0.03, iw / n - 0.07, ih, 0.11);
      c.k.bar(c.g, c.woodDark, ix + 0.15, iy + 0.25, ix + iw - 0.15, iy + ih - 0.25, z + 0.16, 0.24, 0.07); // diagonal brace
      break;
    }
    case 'corrugated': {
      const sheet = c.k.mat('metal', c.b.col || '#7E8A93', { roughness: 0.45, metalness: 0.7 });
      const n = clamp(Math.round(iw / 0.42), 4, 36);
      for (let i = 0; i < n; i++)
        B(c, c.g, i % 2 ? sheet : c.frameSoft, ix + (i * iw) / n, iy, z + 0.03 + (i % 2) * 0.11, iw / n - 0.02, ih, 0.06, true);
      for (let i = 0; i < clamp(Math.round(iw / 1.4), 2, 10); i++) // rivets
        c.k.sphere(c.g, c.steel, ix + ((i + 0.5) * iw) / clamp(Math.round(iw / 1.4), 2, 10), iy + ih - 0.22, z + 0.2, 0.045);
      break;
    }
    case 'designer': {
      box('vbars', c.frameSoft);
      const cx = x + w / 2, cy = y + h * 0.62, r = Math.min(w, h) * 0.21;
      const ring = new THREE.Shape(); ring.absarc(0, 0, r, 0, Math.PI * 2, false);
      const hole = new THREE.Path(); hole.absarc(0, 0, r - 0.13, 0, Math.PI * 2, true); ring.holes.push(hole);
      c.k.extrude(c.g, c.brass, ring, cx, cy, z + 0.1, 0.1);
      for (let i = 0; i < 4; i++) {
        const a = (i * Math.PI) / 4;
        c.k.bar(c.g, c.brass, cx - Math.cos(a) * r, cy - Math.sin(a) * r, cx + Math.cos(a) * r, cy + Math.sin(a) * r, z + 0.14, 0.07, 0.08);
      }
      c.k.bar(c.g, mat, ix, iy + ih * 0.24, ix + iw, iy + ih * 0.24, z + 0.08, 0.1, 0.1);
      break;
    }
    case 'combo': {
      // wood slats upper, solid steel kick lower
      const split = iy + ih * 0.34;
      B(c, c.g, c.k.mat('metal', c.b.col2 || '#2C3138', { roughness: 0.5, metalness: 0.6 }), ix, iy, z + 0.02, iw, split - iy, 0.09);
      const n = clamp(Math.round((ih * 0.66) / 0.55), 3, 14);
      for (let i = 0; i < n; i++)
        B(c, c.g, i % 2 ? c.woodDark : c.wood, ix + 0.04, split + 0.08 + ((i * (ih * 0.62)) / n), z + 0.02, iw - 0.08, (ih * 0.62) / n - 0.14, 0.1, true);
      break;
    }
    case 'picket': {
      const n = clamp(Math.round(iw / 0.62), 3, 26), pw = iw / n;
      for (let i = 0; i < n; i++) {
        const px = ix + i * pw + pw * 0.18, pwid = pw * 0.64;
        const s = new THREE.Shape();
        s.moveTo(0, 0); s.lineTo(pwid, 0); s.lineTo(pwid, ih - 0.34); s.lineTo(pwid / 2, ih); s.lineTo(0, ih - 0.34); s.closePath();
        c.k.extrude(c.g, i % 2 ? c.woodPale : c.wood, s, px, iy, z + 0.03, 0.09);
      }
      break;
    }
  }
}

function gateHardware(c: Ctx, x: number, y: number, z: number, w: number, h: number, leaves: number) {
  for (let i = 0; i <= leaves; i++) { // hinge barrels on leaf edges
    const hx = x + (w * i) / leaves + (i === 0 ? 0.1 : i === leaves ? -0.1 : 0);
    hinges(c, c.g, hx, y + 0.35, z + 0.1, h - 0.7, 3);
  }
  const cx = x + w / 2;
  B(c, c.g, c.dark, cx - 0.3, y + h * 0.46, z + 0.16, 0.6, 0.5, 0.14); // latch box
  c.k.sphere(c.g, c.brass, cx, y + h * 0.46 + 0.25, z + 0.36, 0.1);
  if (leaves > 1) c.k.cyl(c.g, c.steel, cx + 0.22, y + 0.05, z + 0.22, 0.045, h * 0.42); // drop bolt
}

function buildGate(c: Ctx, kind: string) {
  const { x0, y0, w, h, baseZ } = c;
  const z = baseZ + 6.2; // compound line
  const pillarW = clamp(w * 0.09, 0.85, 1.5);
  switch (kind) {
    case 'compound-wall': case 'compound-wall-panel': {
      const dep = 0.72;
      B(c, c.g, c.stoneDark, x0, y0, z, w, 0.55, dep + 0.14); // plinth
      B(c, c.g, c.stucco, x0, y0 + 0.55, z + 0.05, w, h - 0.95, dep);
      B(c, c.g, c.stone, x0 - 0.09, y0 + h - 0.4, z - 0.04, w + 0.18, 0.24, dep + 0.26); // coping
      B(c, c.g, c.stoneDark, x0 - 0.03, y0 + h - 0.16, z + 0.02, w + 0.06, 0.16, dep + 0.12);
      const panels = clamp(Math.round(w / 5.5), 1, 6);
      for (let i = 0; i < panels; i++) {
        const px = x0 + (w * i) / panels;
        if (kind === 'compound-wall-panel')
          frameRect(c, c.g, c.stone, px + 0.45, y0 + 0.95, z + dep + 0.05, w / panels - 0.9, h - 1.85, 0.16, 0.1); // recessed panel moulding
        else for (let gr = 1; gr < 4; gr++)
          B(c, c.g, c.stoneDark, px + 0.3, y0 + 0.55 + ((h - 0.95) * gr) / 4, z + dep + 0.05, w / panels - 0.6, 0.05, 0.04, true); // grooves
        if (i > 0) B(c, c.g, c.stone, px - 0.24, y0, z - 0.06, 0.48, h - 0.1, dep + 0.2); // pilaster
      }
      gatePillar(c, x0 - pillarW * 0.55, y0, z - 0.12, pillarW, h + 0.55);
      gatePillar(c, x0 + w - pillarW * 0.45, y0, z - 0.12, pillarW, h + 0.55);
      B(c, c.g, c.k.led(), x0 + 0.4, y0 + h - 0.52, z + dep + 0.16, w - 0.8, 0.05, 0.05, true); // coping LED wash
      break;
    }
    case 'gate-pillar': gatePillar(c, x0, y0, z, Math.max(0.9, w), h); break;
    case 'gate-pillar-led-lamp': gatePillar(c, x0, y0, z, Math.max(0.9, w), Math.max(2.2, h - 1.1), { lamp: true }); break;
    case 'stone-gate-pillar-planter': gatePillar(c, x0, y0, z, Math.max(0.95, w * 0.8), h, { planter: true }); break;
    case 'gate-transom-grille': {
      gatePillar(c, x0 - 0.5, y0, z - 0.1, 0.95, h + 0.4);
      gatePillar(c, x0 + w - 0.45, y0, z - 0.1, 0.95, h + 0.4);
      B(c, c.g, c.frame, x0, y0 + h - 0.24, z, w, 0.24, 0.2);
      B(c, c.g, c.frame, x0, y0, z, w, 0.2, 0.2);
      lattice(c.k, c.g, { x0: x0 + 0.1, y0: y0 + 0.2, w: w - 0.2, h: h - 0.44, baseZ: z, depth: 0.12, kind: 'transom', col: '', col2: '', accent: '' },
        c.frameSoft, z + 0.03, 0.12, 'diamond');
      c.k.sphere(c.g, c.brass, x0 + w / 2, y0 + h / 2, z + 0.22, 0.14); // centre boss
      break;
    }
    case 'arched-portal-compound-gate': {
      // stone portal arch with wall stubs + double gate inside
      for (const sx of [x0, x0 + w - w * 0.16]) {
        B(c, c.g, c.stucco, sx, y0, z, w * 0.16, h * 0.72, 0.7);
        B(c, c.g, c.stone, sx - 0.06, y0 + h * 0.72, z - 0.05, w * 0.16 + 0.12, 0.22, 0.82);
      }
      archRing(c, c.stone, x0 + w * 0.1, y0 + h * 0.18, z - 0.06, w * 0.8, h * 0.82, 0.55, 0.78);
      archRing(c, c.stoneDark, x0 + w * 0.1 + 0.42, y0 + h * 0.18, z + 0.02, w * 0.8 - 0.84, h * 0.82 - 0.42, 0.16, 0.66);
      const gw = w * 0.8 - 1.15, gx = x0 + w * 0.1 + 0.575, gh = h * 0.66;
      gateLeaf(c, gx, y0, z + 0.22, gw / 2 - 0.04, gh, 'designer');
      gateLeaf(c, gx + gw / 2 + 0.04, y0, z + 0.22, gw / 2 - 0.04, gh, 'designer');
      gateHardware(c, gx, y0, z + 0.22, gw, gh, 2);
      c.k.sphere(c.g, c.k.led(), x0 + w / 2, y0 + h * 0.9, z + 0.45, 0.16); // portal lamp
      B(c, c.g, c.dark, x0 + w / 2 - 0.2, y0 + h * 0.9 + 0.16, z + 0.28, 0.4, 0.12, 0.4);
      break;
    }
    case 'vertical-bar-compound-gate': {
      const wallH = h * 0.42;
      B(c, c.g, c.stucco, x0, y0, z + 0.04, w, wallH, 0.64);
      B(c, c.g, c.stone, x0 - 0.07, y0 + wallH, z - 0.02, w + 0.14, 0.2, 0.8); // coping under bars
      lattice(c.k, c.g, { x0: x0 + 0.15, y0: y0 + wallH + 0.2, w: w - 0.3, h: h - wallH - 0.2, baseZ: z + 0.22, depth: 0.12, kind: 'compound', col: '', col2: '', accent: '' },
        c.frame, z + 0.22, 0.12, 'vbars');
      const n = clamp(Math.round(w / 0.9), 3, 24);
      for (let i = 0; i < n; i++) c.k.sphere(c.g, c.brass, x0 + ((i + 0.5) * w) / n, y0 + h + 0.06, z + 0.28, 0.07); // finials
      gatePillar(c, x0 - pillarW * 0.5, y0, z - 0.1, pillarW, h + 0.5, { lamp: true });
      gatePillar(c, x0 + w - pillarW * 0.5, y0, z - 0.1, pillarW, h + 0.5);
      break;
    }
    case 'arched-top-gate': case 'royal-double-swing-gate': {
      gatePillar(c, x0 - pillarW * 0.62, y0, z - 0.12, pillarW, h + 0.5, { lamp: kind === 'royal-double-swing-gate' });
      gatePillar(c, x0 + w - pillarW * 0.38, y0, z - 0.12, pillarW, h + 0.5, { lamp: kind === 'royal-double-swing-gate' });
      const springY = y0 + h - Math.min(w / 4, h * 0.3);
      // bars whose heights follow the arch
      const n = clamp(Math.round(w / 0.55), 6, 34);
      for (let i = 0; i < n; i++) {
        const bx = x0 + ((i + 0.5) * w) / n, f = Math.abs(bx - (x0 + w / 2)) / (w / 2);
        const top = springY + Math.sqrt(Math.max(0, 1 - f * f)) * Math.min(w / 4, h * 0.3) - 0.12;
        B(c, c.g, c.frameSoft, bx - 0.045, y0 + 0.3, z + 0.06, 0.09, top - y0 - 0.3, 0.09, true);
        c.k.sphere(c.g, c.brass, bx, top + 0.08, z + 0.1, 0.075);
      }
      // arch rail: segmented bars along the curve
      const segs = 14;
      for (let i = 0; i < segs; i++) {
        const a1 = (i / segs) * Math.PI, a2 = ((i + 1) / segs) * Math.PI;
        const rx = w / 2 - 0.1, ry = Math.min(w / 4, h * 0.3);
        c.k.bar(c.g, c.frame, x0 + w / 2 + Math.cos(a1) * rx, springY + Math.sin(a1) * ry,
          x0 + w / 2 + Math.cos(a2) * rx, springY + Math.sin(a2) * ry, z + 0.06, 0.15, 0.14);
      }
      B(c, c.g, c.frame, x0, y0 + 0.14, z, w, 0.18, 0.16);
      B(c, c.g, c.frame, x0, y0 + h * 0.42, z, w, 0.14, 0.14, true);
      B(c, c.g, c.frame, x0 + w / 2 - 0.09, y0, z, 0.18, springY - y0, 0.16); // meeting stile
      if (kind === 'royal-double-swing-gate') {
        for (const s of [0, 1]) {
          const cx = x0 + w * (s ? 0.75 : 0.25), cy = y0 + h * 0.6, r = Math.min(w * 0.13, 0.85);
          const ring = new THREE.Shape(); ring.absarc(0, 0, r, 0, Math.PI * 2, false);
          const hole = new THREE.Path(); hole.absarc(0, 0, r - 0.14, 0, Math.PI * 2, true); ring.holes.push(hole);
          c.k.extrude(c.g, c.brass, ring, cx, cy, z + 0.12, 0.1);
          c.k.sphere(c.g, c.brass, cx, cy, z + 0.24, 0.14);
        }
      }
      gateHardware(c, x0, y0, z, w, h * 0.8, 2);
      break;
    }
    case 'ms-wood-sliding-gate': case 'sliding-gate': case 'telescopic-sliding-gate': case 'cantilever-gate': {
      gatePillar(c, x0 - pillarW * 0.6, y0, z - 0.14, pillarW, h + 0.45, { lamp: true });
      B(c, c.g, c.frame, x0 + w - 0.14, y0, z - 0.05, 0.28, h + 0.2, 0.34); // guide post
      c.k.sphere(c.g, c.brass, x0 + w, y0 + h + 0.32, z + 0.12, 0.11);
      if (kind === 'telescopic-sliding-gate') {
        const pw = w * 0.46;
        for (let i = 0; i < 3; i++)
          gateLeaf(c, x0 + i * pw * 0.82, y0 + 0.22, z + i * 0.24, pw, h - 0.4, i === 1 ? 'wood-h' : 'vbars');
        for (let i = 0; i < 3; i++) B(c, c.g, c.dark, x0 - 0.3, y0 + 0.04, z + i * 0.24 + 0.02, w + 0.6, 0.09, 0.12, true); // triple tracks
      } else if (kind === 'cantilever-gate') {
        gateLeaf(c, x0, y0 + 0.55, z + 0.18, w * 0.86, h - 0.75, 'hbars');
        B(c, c.g, c.frame, x0 + w * 0.86, y0 + 0.55, z + 0.18, w * 0.14, h * 0.5, 0.14); // counterbalance tail
        B(c, c.g, c.frame, x0, y0 + 0.32, z + 0.14, w, 0.24, 0.22);                     // bottom beam
        for (const fx of [0.12, 0.5]) { // roller carriages, no ground track
          B(c, c.g, c.dark, x0 + w * fx, y0, z + 0.02, 0.5, 0.62, 0.5);
          hCyl(c, c.g, c.steel, x0 + w * fx + 0.25, y0 + 0.44, z + 0.27, 0.17, 0.14, false);
        }
      } else {
        gateLeaf(c, x0, y0 + 0.24, z + 0.08, w, h - 0.42, kind === 'ms-wood-sliding-gate' ? 'wood-h' : 'vbars');
        B(c, c.g, c.dark, x0 - 0.5, y0 + 0.03, z + 0.1, w + 1.0, 0.1, 0.16, true); // ground track
        for (const fx of [0.14, 0.86]) hCyl(c, c.g, c.steel, x0 + w * fx, y0 + 0.17, z + 0.18, 0.16, 0.12, false); // wheels
        handleV(c, c.g, x0 + w - 0.55, y0 + h * 0.4, z + 0.26, 1.1, c.steel);
      }
      break;
    }
    case 'bi-fold-gate': {
      gatePillar(c, x0 - pillarW * 0.6, y0, z - 0.12, pillarW, h + 0.45);
      gatePillar(c, x0 + w - pillarW * 0.4, y0, z - 0.12, pillarW, h + 0.45);
      const cols = 4, pw = w / cols;
      B(c, c.g, c.dark, x0, y0 + h - 0.1, z + 0.15, w, 0.12, 0.3, true);
      for (let i = 0; i < cols; i++) {
        const grp = new THREE.Group();
        grp.position.set(x0 + i * pw, 0, z + 0.1 + (i % 2) * 0.42);
        grp.rotation.y = (i % 2 ? -1 : 1) * 0.2;
        c.g.add(grp);
        // leaf built in local coords via a shifted ctx-like pass
        const save = { x0: c.x0 };
        void save;
        frameRect(c, grp, c.frame, 0, y0 + 0.12, 0, pw - 0.05, h - 0.3, 0.14, 0.13);
        lattice(c.k, grp, { x0: 0.14, y0: y0 + 0.26, w: pw - 0.33, h: h - 0.58, baseZ: 0, depth: 0.09, kind: 'gate', col: '', col2: '', accent: '' },
          c.frameSoft, 0.02, 0.09, 'vbars');
        if (i > 0) hinges(c, grp, 0.03, y0 + 0.4, 0.08, h - 0.9, 3);
      }
      break;
    }
    case 'main-gate': case 'wicket-gate': case 'pedestrian-wicket-gate': case 'double-swing-gate':
    case 'laser-cut-jaali-gate': case 'wooden-plank-gate': case 'corrugated-sheet-gate':
    case 'picket-gate': case 'mesh-gate': case 'garden-gate': case 'ms-designer-gate':
    case 'wood-steel-combo-gate':
    default: {
      // swing / wicket / infill-pattern gates (infill + hardware per kind below)
      const single = /wicket|garden/.test(kind);
      const leaves = single ? 1 : 2;
      gatePillar(c, x0 - pillarW * 0.62, y0, z - 0.12, pillarW, h + 0.45, { lamp: kind === 'main-gate' });
      gatePillar(c, x0 + w - pillarW * 0.38, y0, z - 0.12, pillarW, h + 0.45, { lamp: kind === 'main-gate' });
      const infill: Parameters<typeof gateLeaf>[6] =
        kind === 'laser-cut-jaali-gate' ? 'diamond'
        : kind === 'wooden-plank-gate' ? 'planks'
        : kind === 'corrugated-sheet-gate' ? 'corrugated'
        : kind === 'picket-gate' || kind === 'garden-gate' ? 'picket'
        : kind === 'mesh-gate' || kind === 'pedestrian-wicket-gate' ? 'mesh'
        : kind === 'ms-designer-gate' ? 'designer'
        : kind === 'wood-steel-combo-gate' ? 'combo'
        : 'vbars';
      const lw = w / leaves;
      for (let i = 0; i < leaves; i++)
        gateLeaf(c, x0 + i * lw + 0.03, y0 + 0.14, z + 0.06, lw - 0.06, h - 0.28, infill,
          infill === 'planks' || infill === 'picket' ? c.woodDark : c.frame);
      if (kind === 'main-gate') { // spear finials + name plate
        const n = clamp(Math.round(w / 0.62), 5, 30);
        for (let i = 0; i < n; i++) c.k.sphere(c.g, c.brass, x0 + ((i + 0.5) * w) / n, y0 + h + 0.02, z + 0.14, 0.08);
        B(c, c.g, c.brass, x0 + w / 2 - 0.75, y0 + h * 0.66, z + 0.24, 1.5, 0.5, 0.05, true);
      }
      if (kind === 'garden-gate') {
        planter(c, x0 - 1.5, y0, z + 0.75, 1.15, 0.95, 123, 0.95);
        planter(c, x0 + w + 0.35, y0, z + 0.75, 1.15, 0.95, 167, 0.95);
        c.k.bar(c.g, c.woodDark, x0 + 0.1, y0 + h - 0.1, x0 + w / 2, y0 + h + 0.42, z + 0.12, 0.13, 0.11); // arched top hint
        c.k.bar(c.g, c.woodDark, x0 + w - 0.1, y0 + h - 0.1, x0 + w / 2, y0 + h + 0.42, z + 0.12, 0.13, 0.11);
      }
      gateHardware(c, x0, y0 + 0.14, z + 0.06, w, h - 0.28, leaves);
      if (single) handleV(c, c.g, x0 + w - 0.5, y0 + h * 0.42, z + 0.24, 0.95, c.steel);
      break;
    }
  }
}

/* ---------------- balconies ---------------- */

function balconyRailStyle(c: Ctx): RailStyle {
  switch (c.el.railingStyle) {
    case 'ms-steel': return 'ms-vertical';
    case 'ss': return 'ss-pipe';
    case 'parapet-wall': return 'parapet';
    default: return 'glass';
  }
}

interface BalcOpts {
  proj?: number; topSlab?: boolean; cheeks?: boolean; rail?: RailStyle | 'none';
  sideRails?: boolean; backDoors?: 'slider' | 'french' | 'none'; deck?: boolean;
}

/** Balcony chassis: slab + fascia + soffit/LED + back opening + railing. */
function balconyBase(c: Ctx, o: BalcOpts = {}) {
  const { x0, y0, w, h, baseZ } = c;
  const proj = o.proj ?? clamp(Math.max(c.proj, 3.2), 2.2, 6);
  const zF = baseZ + proj;
  // floor slab + accent fascia + wood deck
  B(c, c.g, c.concrete, x0 - 0.07, y0, baseZ - 0.05, w + 0.14, 0.42, proj + 0.16);
  B(c, c.g, c.accent, x0 - 0.07, y0 + 0.26, zF + 0.02, w + 0.14, 0.16, 0.1, true);
  if (o.deck !== false) {
    const planks = clamp(Math.round(proj / 0.62), 3, 10);
    for (let i = 0; i < planks; i++)
      B(c, c.g, i % 2 ? c.woodPale : c.wood, x0 + 0.1, y0 + 0.42, baseZ + 0.08 + (i * (proj - 0.2)) / planks, w - 0.2, 0.06, (proj - 0.2) / planks - 0.05, true);
  }
  B(c, c.g, c.woodDark, x0 + 0.06, y0 - 0.09, baseZ + 0.1, w - 0.12, 0.09, proj - 0.15, true); // slab soffit
  if (o.topSlab !== false) {
    B(c, c.g, c.concrete, x0 - 0.07, y0 + h - 0.42, baseZ - 0.05, w + 0.14, 0.42, proj + 0.16);
    B(c, c.g, c.accent, x0 - 0.07, y0 + h - 0.42, zF + 0.02, w + 0.14, 0.16, 0.1, true);
    B(c, c.g, c.wood, x0 + 0.06, y0 + h - 0.51, baseZ + 0.08, w - 0.12, 0.09, proj - 0.12, true); // wood soffit
    const n = w >= 9 ? 3 : 2;
    for (let i = 0; i < n; i++) c.k.cyl(c.g, c.k.led(), x0 + (w * (i + 0.5)) / n, y0 + h - 0.56, baseZ + proj * 0.55, 0.16, 0.05);
  }
  if (o.cheeks) for (const sx of [x0, x0 + w - 0.34]) {
    B(c, c.g, c.stucco, sx, y0 + 0.42, baseZ, 0.34, h - 0.84, proj);
    B(c, c.g, c.stone, sx - 0.04, y0 + 0.42, zF - 0.12, 0.42, h - 0.84, 0.2, true); // cheek nosing
  }
  // back opening: glazed slider / french doors on the wall face
  if (o.backDoors !== 'none') {
    const dw = w * 0.62, dx = x0 + (w - dw) / 2, dh = Math.min(h - 1.15, 7.6), dy = y0 + 0.48;
    frameRect(c, c.g, c.frame, dx, dy, baseZ + 0.04, dw, dh, 0.16, 0.22);
    glassPane(c, c.g, dx + 0.16, dy + 0.16, baseZ + 0.12, dw - 0.32, dh - 0.32);
    if (o.backDoors === 'french') {
      mullionsV(c, c.g, c.frame, dx + 0.16, dy + 0.16, baseZ + 0.14, dw - 0.32, dh - 0.32, 2);
      mullionsH(c, c.g, c.frame, dx + 0.16, dy + 0.16, baseZ + 0.14, dw - 0.32, dh - 0.32, 4, 0.08, 0.1);
      lever(c, c.g, dx + dw / 2 - 0.32, dy + 3.0, baseZ + 0.3, -1);
      lever(c, c.g, dx + dw / 2 + 0.32, dy + 3.0, baseZ + 0.3, 1);
    } else {
      mullionsV(c, c.g, c.frame, dx + 0.16, dy + 0.16, baseZ + 0.14, dw - 0.32, dh - 0.32, 3);
      B(c, c.g, c.dark, dx + dw * 0.66, dy + dh * 0.44, baseZ + 0.3, 0.08, 0.85, 0.05, true);
    }
  }
  const railH = clamp(h * 0.36, 2.4, 3.6), railY = y0 + 0.48;
  const style = o.rail ?? balconyRailStyle(c);
  if (style !== 'none') {
    railRun(c, style, x0 + 0.12, railY, zF - 0.14, w - 0.24, railH);
    if (o.sideRails !== false && !o.cheeks) {
      railRun(c, style, x0 + 0.16, railY, zF - 0.14, proj - 0.3, railH, true);
      railRun(c, style, x0 + w - 0.16, railY, zF - 0.14, proj - 0.3, railH, true);
    }
  }
  return { proj, zF, railY, railH };
}

function buildBalcony(c: Ctx, kind: string) {
  const { x0, y0, w, h, baseZ } = c;
  switch (kind) {
    case 'balcony': balconyBase(c, { cheeks: true }); break;
    case 'cantilever-balcony': {
      const b = balconyBase(c);
      for (const f of [0.18, 0.5, 0.82]) { // tapered corbel brackets
        B(c, c.g, c.stoneDark, x0 + w * f - 0.17, y0 - 0.85, baseZ, 0.34, 0.85, b.proj * 0.42);
        B(c, c.g, c.stone, x0 + w * f - 0.17, y0 - 0.42, baseZ + b.proj * 0.42, 0.34, 0.42, b.proj * 0.4);
      }
      break;
    }
    case 'juliet-balcony': {
      // shallow ledge + railing tight to french doors, planter on the rail
      balconyBase(c, { proj: 0.85, topSlab: false, backDoors: 'french', sideRails: false, deck: false });
      planter(c, x0 + w * 0.18, y0 + 0.5, baseZ + 0.72, w * 0.64, 0.62, 211, 0.72);
      for (const sx of [x0 + 0.1, x0 + w - 0.28]) B(c, c.g, c.frame, sx, y0 + 0.42, baseZ + 0.55, 0.18, h - 0.9, 0.18); // rail posts to header
      B(c, c.g, c.frame, x0 + 0.1, y0 + h - 0.55, baseZ + 0.55, w - 0.2, 0.16, 0.18);
      break;
    }
    case 'planter-edge-balcony': case 'hanging-planter-balcony': {
      const b = balconyBase(c, { rail: 'glass' });
      if (kind === 'planter-edge-balcony') planter(c, x0 + 0.25, b.railY + b.railH - 0.95, b.zF - 0.62, w - 0.5, 0.85, 307, 0.9);
      else {
        const n = clamp(Math.round(w / 2.4), 2, 6);
        for (let i = 0; i < n; i++) {
          const px = x0 + ((i + 0.5) * w) / n;
          c.k.cyl(c.g, c.dark, px, b.railY + b.railH - 0.1, b.zF - 0.14, 0.025, 0.85); // chain
          c.k.sphere(c.g, c.k.mat('brick', '#A65A3C', { roughness: 0.9 }), px, b.railY + b.railH - 0.32, b.zF - 0.14, 0.34); // pot
          greenery(c.k, c.g, px, b.railY + b.railH - 0.05, b.zF - 0.14, 0.55, 0.5, 401 + i * 13, true);
        }
      }
      break;
    }
    case 'corner-balcony': case 'corner-wrap-balcony': case 'glass-corner-balcony': {
      const b = balconyBase(c, { rail: kind === 'glass-corner-balcony' ? 'glass-posts' : undefined, sideRails: false });
      // wrap railing down the right side + corner post
      railRun(c, kind === 'glass-corner-balcony' ? 'glass-posts' : balconyRailStyle(c),
        x0 + w - 0.16, b.railY, b.zF - 0.14, b.proj - 0.25, b.railH, true);
      railRun(c, balconyRailStyle(c), x0 + 0.16, b.railY, b.zF - 0.14, b.proj - 0.3, b.railH, true);
      B(c, c.g, c.frame, x0 + w - 0.24, b.railY, b.zF - 0.24, 0.18, b.railH + 0.1, 0.18);
      if (kind === 'corner-wrap-balcony') planter(c, x0 + w - 1.5, b.railY, b.zF - 1.35, 1.3, 1.1, 503, 1.0);
      break;
    }
    case 'pergola-top-balcony': case 'pergola-planter-balcony': {
      const b = balconyBase(c, { topSlab: false });
      for (const sx of [x0 + 0.14, x0 + w - 0.38]) B(c, c.g, c.woodDark, sx, y0 + 0.42, b.zF - 0.38, 0.24, h - 0.75, 0.24); // posts
      pergola(c, x0 + 0.1, y0 + h - 0.32, baseZ + 0.1, w - 0.2, b.proj - 0.1);
      if (kind === 'pergola-planter-balcony') {
        planter(c, x0 + 0.3, b.railY, b.zF - 1.0, w * 0.34, 0.8, 601, 1.0);
        planter(c, x0 + w * 0.62, b.railY, b.zF - 1.0, w * 0.34, 0.8, 659, 1.0);
        greenery(c.k, c.g, x0 + w * 0.3, y0 + h - 0.15, b.zF - 0.5, 1.5, 0.45, 701, true); // climber over pergola
        greenery(c.k, c.g, x0 + w * 0.72, y0 + h - 0.15, baseZ + b.proj * 0.45, 1.4, 0.45, 733, false);
      }
      break;
    }
    case 'curved-balcony': {
      const b = balconyBase(c, { rail: 'none', sideRails: false, topSlab: false });
      // segmented arc front: slab lip + glass panels following the curve
      const segs = 7, bulge = Math.min(1.15, w * 0.09);
      for (let i = 0; i < segs; i++) {
        const f1 = i / segs, f2 = (i + 1) / segs;
        const ax = x0 + f1 * w, bx = x0 + f2 * w;
        const az = b.zF + Math.sin(f1 * Math.PI) * bulge, bz = b.zF + Math.sin(f2 * Math.PI) * bulge;
        const len = Math.hypot(bx - ax, bz - az), ang = Math.atan2(bz - az, bx - ax);
        rotBox(c, c.g, c.concrete, (ax + bx) / 2, y0 + 0.21, (az + bz) / 2, len + 0.06, 0.42, 0.5, 0, -ang);
        rotBox(c, c.g, c.railGlass, (ax + bx) / 2, b.railY + b.railH / 2, (az + bz) / 2, len - 0.08, b.railH - 0.24, 0.06, 0, -ang);
        rotBox(c, c.g, c.frame, (ax + bx) / 2, b.railY + b.railH - 0.06, (az + bz) / 2, len + 0.04, 0.12, 0.2, 0, -ang);
        rotBox(c, c.g, c.frame, (ax + bx) / 2, b.railY + 0.08, (az + bz) / 2, len + 0.04, 0.16, 0.18, 0, -ang);
      }
      B(c, c.g, c.concrete, x0 - 0.07, y0 + h - 0.42, baseZ - 0.05, w + 0.14, 0.42, b.proj + 0.16);
      B(c, c.g, c.wood, x0 + 0.06, y0 + h - 0.51, baseZ + 0.08, w - 0.12, 0.09, b.proj - 0.12, true);
      break;
    }
    case 'privacy-screen-balcony': {
      const b = balconyBase(c, { sideRails: false });
      // side privacy screen: wood slats running front-to-back, real air gaps
      const slats = clamp(Math.round(b.proj / 0.52), 4, 12);
      for (let i = 0; i < slats; i++)
        B(c, c.g, i % 2 ? c.woodDark : c.wood, x0 + 0.08, y0 + 0.48, baseZ + 0.18 + (i * (b.proj - 0.36)) / slats, 0.11, h - 1.0, 0.3, true);
      B(c, c.g, c.woodDark, x0 + 0.05, y0 + h - 0.62, baseZ + 0.1, 0.17, 0.16, b.proj - 0.2);
      B(c, c.g, c.woodDark, x0 + 0.05, y0 + 0.48, baseZ + 0.1, 0.17, 0.16, b.proj - 0.2);
      railRun(c, balconyRailStyle(c), x0 + w - 0.16, b.railY, b.zF - 0.14, b.proj - 0.3, b.railH, true);
      break;
    }
    case 'double-height-balcony': {
      const b = balconyBase(c, { cheeks: true });
      const midY = y0 + h * 0.52;
      B(c, c.g, c.frame, x0 + 0.34, midY, b.zF - 0.3, w - 0.68, 0.22, 0.24); // mid transom band
      B(c, c.g, c.railGlass, x0 + 0.4, midY + 0.22, b.zF - 0.24, w - 0.8, y0 + h - 0.55 - midY - 0.22, 0.06, true); // upper glazing
      mullionsV(c, c.g, c.frame, x0 + 0.4, midY + 0.22, b.zF - 0.26, w - 0.8, y0 + h - 0.55 - midY - 0.22, clamp(Math.round(w / 2.8), 2, 6), 0.1, 0.12);
      c.k.sphere(c.g, c.k.led(), x0 + w / 2, y0 + h - 1.15, baseZ + b.proj * 0.5, 0.2); // pendant
      c.k.cyl(c.g, c.dark, x0 + w / 2, y0 + h - 1.0, baseZ + b.proj * 0.5, 0.025, 0.55);
      break;
    }
    case 'bay-balcony': {
      const b = balconyBase(c, { rail: 'none', sideRails: false });
      const inset = Math.min(1.5, w * 0.16);
      // angled front corners (trapezoid bay)
      railRun(c, balconyRailStyle(c), x0 + inset, b.railY, b.zF - 0.14, w - inset * 2, b.railH);
      for (const s of [0, 1]) {
        const grp = new THREE.Group();
        grp.position.set(s === 0 ? x0 + 0.12 : x0 + w - 0.12, 0, baseZ + 0.35);
        grp.rotation.y = (s === 0 ? -1 : 1) * Math.atan2(inset, b.proj - 0.5);
        c.g.add(grp);
        const len = Math.hypot(inset, b.proj - 0.5);
        B(c, grp, c.railGlass, s === 0 ? 0 : -0.06, b.railY + 0.16, 0, 0.06, b.railH - 0.3, len, true);
        B(c, grp, c.frame, s === 0 ? -0.04 : -0.1, b.railY + b.railH - 0.12, 0, 0.14, 0.12, len);
        B(c, grp, c.frame, s === 0 ? -0.04 : -0.1, b.railY, 0, 0.14, 0.16, len);
      }
      break;
    }
    case 'ac-ledge-balcony': {
      const b = balconyBase(c, { proj: clamp(Math.max(c.proj, 2.0), 1.6, 2.8), topSlab: false, backDoors: 'none', rail: 'ms-vertical' });
      // outdoor AC unit with fan grille + louvered side
      const uw = Math.min(2.9, w * 0.52), ux = x0 + (w - uw) / 2, uy = y0 + 0.62, uz = baseZ + 0.35;
      B(c, c.g, c.k.mat('metal', '#C9CDD1', { roughness: 0.55, metalness: 0.4 }), ux, uy, uz, uw, 2.15, 1.05);
      const cx = ux + uw * 0.36, cy = uy + 1.1;
      for (const r of [0.78, 0.58, 0.38]) {
        const ring = new THREE.Shape(); ring.absarc(0, 0, r, 0, Math.PI * 2, false);
        const hole = new THREE.Path(); hole.absarc(0, 0, r - 0.055, 0, Math.PI * 2, true); ring.holes.push(hole);
        c.k.extrude(c.g, c.frameSoft, ring, cx, cy, uz + 1.05, 0.05);
      }
      for (let i = 0; i < 4; i++) {
        const a = (i * Math.PI) / 4;
        c.k.bar(c.g, c.frameSoft, cx - Math.cos(a) * 0.78, cy - Math.sin(a) * 0.78, cx + Math.cos(a) * 0.78, cy + Math.sin(a) * 0.78, uz + 1.08, 0.05, 0.05);
      }
      louverBlades(c, c.g, c.frameSoft, ux + uw * 0.72, uy + 0.25, uz + 1.08, uw * 0.22, 1.65);
      c.k.cyl(c.g, c.steel, ux + uw + 0.18, y0 - 1.6, uz + 0.4, 0.07, 2.4); // drain pipe
      void b;
      break;
    }
    case 'recessed-balcony': case 'recessed-balcony-wood-soffit': {
      const rec = clamp(c.rec, 1.6, 3.4);
      // deep loggia pocket: jambs + soffit, rail at the wall plane
      recessPocket(c, baseZ - rec, { sill: false });
      B(c, c.g, c.concrete, x0, y0, baseZ - rec, w, 0.42, rec + 0.35); // loggia floor
      B(c, c.g, c.wood, x0 + 0.1, y0 + 0.42, baseZ - rec + 0.1, w - 0.2, 0.06, rec - 0.1, true);
      if (kind === 'recessed-balcony-wood-soffit') {
        const slats = clamp(Math.round(w / 0.62), 4, 18);
        for (let i = 0; i < slats; i++)
          B(c, c.g, i % 2 ? c.woodDark : c.wood, x0 + ((i + 0.1) * w) / slats, y0 + h - 0.34, baseZ - rec, (w / slats) * 0.78, 0.22, rec + 0.2, true);
      }
      const dw = w * 0.6, dx = x0 + (w - dw) / 2, dh = Math.min(h - 1.2, 7.4);
      frameRect(c, c.g, c.frame, dx, y0 + 0.48, baseZ - rec + 0.05, dw, dh, 0.16, 0.22);
      glassPane(c, c.g, dx + 0.16, y0 + 0.64, baseZ - rec + 0.13, dw - 0.32, dh - 0.32);
      mullionsV(c, c.g, c.frame, dx + 0.16, y0 + 0.64, baseZ - rec + 0.15, dw - 0.32, dh - 0.32, 3);
      railRun(c, balconyRailStyle(c), x0 + 0.14, y0 + 0.48, baseZ + 0.18, w - 0.28, clamp(h * 0.36, 2.4, 3.6));
      break;
    }
    case 'jaali-front-balcony': {
      const b = balconyBase(c, { rail: 'none', sideRails: false });
      B(c, c.g, c.stucco, x0 + 0.12, b.railY, b.zF - 0.34, w - 0.24, 1.05, 0.4); // low parapet
      B(c, c.g, c.stone, x0 + 0.06, b.railY + 1.05, b.zF - 0.4, w - 0.12, 0.16, 0.52);
      lattice(c.k, c.g, { x0: x0 + 0.2, y0: b.railY + 1.21, w: w - 0.4, h: b.railH - 0.6, baseZ: b.zF - 0.2, depth: 0.16, kind: 'jaali', col: '', col2: '', accent: '' },
        c.k.mat('brick', c.b.col || '#B4653F', { roughness: 0.9 }), b.zF - 0.28, 0.16, 'diamond');
      railRun(c, 'ms-vertical', x0 + 0.16, b.railY, b.zF - 0.14, b.proj - 0.3, b.railH, true);
      railRun(c, 'ms-vertical', x0 + w - 0.16, b.railY, b.zF - 0.14, b.proj - 0.3, b.railH, true);
      break;
    }
    case 'terrace-balcony': {
      const b = balconyBase(c, { topSlab: false, rail: 'parapet' });
      planter(c, x0 + 0.35, b.railY, b.zF - 1.15, w * 0.3, 0.85, 809, 1.05);
      planter(c, x0 + w * 0.66, b.railY, b.zF - 1.15, w * 0.3, 0.85, 853, 1.05);
      for (const sx of [x0 + 0.3, x0 + w - 0.55]) B(c, c.g, c.woodDark, sx, y0 + 0.42, baseZ + 0.5, 0.25, h - 0.8, 0.25);
      pergola(c, x0 + 0.2, y0 + h - 0.35, baseZ + 0.25, w - 0.4, Math.min(2.6, b.proj - 0.6));
      break;
    }
    case 'storage-box-balcony': {
      const b = balconyBase(c);
      const sw = Math.min(2.6, w * 0.3);
      B(c, c.g, c.wood, x0 + 0.18, b.railY, baseZ + 0.25, sw, Math.min(4.6, h - 1.6), Math.min(1.7, b.proj - 0.7)); // storage cabinet
      for (let i = 0; i < 2; i++) {
        frameRect(c, c.g, c.woodDark, x0 + 0.3 + (i * sw) / 2, b.railY + 0.18, baseZ + 0.25 + Math.min(1.7, b.proj - 0.7), sw / 2 - 0.2, Math.min(4.6, h - 1.6) - 0.36, 0.09, 0.06);
        handleV(c, c.g, x0 + 0.3 + ((i + 1) * sw) / 2 - 0.28, b.railY + 1.7, baseZ + 0.32 + Math.min(1.7, b.proj - 0.7), 0.85, c.steel);
      }
      louverBlades(c, c.g, c.woodDark, x0 + 0.35, b.railY + Math.min(4.6, h - 1.6) - 0.85, baseZ + 0.3 + Math.min(1.7, b.proj - 0.7), sw - 0.35, 0.6);
      break;
    }
    case 'swing-balcony': {
      const b = balconyBase(c);
      const sw = Math.min(4.6, w * 0.52), sx = x0 + (w - sw) / 2, seatY = y0 + 1.55, sz = baseZ + b.proj * 0.52;
      hCyl(c, c.g, c.woodDark, x0 + w / 2, y0 + h - 0.75, sz, 0.09, sw + 0.7);
      for (const fx of [sx + 0.25, sx + sw - 0.25]) {
        c.k.cyl(c.g, c.dark, fx, seatY + 0.55, sz - 0.55, 0.03, y0 + h - 0.85 - seatY - 0.55);
        c.k.cyl(c.g, c.dark, fx, seatY + 0.55, sz + 0.55, 0.03, y0 + h - 0.85 - seatY - 0.55);
      }
      B(c, c.g, c.wood, sx, seatY, sz - 0.68, sw, 0.16, 1.36);                    // seat
      B(c, c.g, c.k.mat('stucco', '#7E8C6A', { roughness: 0.95 }), sx + 0.12, seatY + 0.16, sz - 0.6, sw - 0.24, 0.24, 1.2); // cushion
      rotBox(c, c.g, c.wood, x0 + w / 2, seatY + 0.95, sz - 0.78, sw, 1.35, 0.14, -0.16); // backrest
      for (let i = 0; i < 3; i++)
        B(c, c.g, c.k.mat('stucco', ['#C08552', '#7E8C6A', '#B4653F'][i], { roughness: 0.95 }),
          sx + 0.35 + i * (sw - 0.9) / 2, seatY + 0.42, sz - 0.62, 0.78, 0.78, 0.22);
      break;
    }
    case 'bar-counter-balcony': {
      const b = balconyBase(c, { rail: 'glass' });
      B(c, c.g, c.woodDark, x0 + 0.2, b.railY + b.railH + 0.02, b.zF - 0.85, w - 0.4, 0.14, 1.15); // counter top
      B(c, c.g, c.k.led(), x0 + 0.35, b.railY + b.railH - 0.08, b.zF - 0.78, w - 0.7, 0.045, 0.05, true);
      const stools = clamp(Math.round(w / 2.6), 2, 5);
      for (let i = 0; i < stools; i++) {
        const px = x0 + ((i + 0.5) * w) / stools;
        c.k.cyl(c.g, c.wood, px, b.railY + 1.85, b.zF - 1.75, 0.52, 0.16); // seat
        c.k.cyl(c.g, c.dark, px, b.railY, b.zF - 1.75, 0.07, 1.85);        // stem
        c.k.cyl(c.g, c.dark, px, b.railY, b.zF - 1.75, 0.42, 0.07);        // base disc
      }
      break;
    }
    case 'french-door-balcony': balconyBase(c, { backDoors: 'french', cheeks: true }); break;
    case 'frame-box-balcony': {
      const b = balconyBase(c, { rail: 'none', sideRails: false, topSlab: false, deck: false });
      const ft = clamp(Math.min(w, h) * 0.09, 0.55, 1.0);
      // thick picture-frame box projecting from the wall
      B(c, c.g, c.concrete, x0, y0 + h - ft, baseZ, w, ft, b.proj);
      B(c, c.g, c.concrete, x0, y0, baseZ, w, ft, b.proj);
      B(c, c.g, c.concrete, x0, y0 + ft, baseZ, ft, h - ft * 2, b.proj);
      B(c, c.g, c.concrete, x0 + w - ft, y0 + ft, baseZ, ft, h - ft * 2, b.proj);
      B(c, c.g, c.accent, x0 - 0.05, y0 + h - ft - 0.14, baseZ + b.proj - 0.05, w + 0.1, 0.14, 0.12, true);
      B(c, c.g, c.wood, x0 + ft, y0 + h - ft - 0.08, baseZ + 0.08, w - ft * 2, 0.08, b.proj - 0.16, true);
      for (const f of [0.3, 0.7]) c.k.cyl(c.g, c.k.led(), x0 + w * f, y0 + h - ft - 0.13, baseZ + b.proj * 0.55, 0.15, 0.045);
      railRun(c, balconyRailStyle(c), x0 + ft + 0.08, y0 + ft + 0.06, baseZ + b.proj - 0.22, w - ft * 2 - 0.16, clamp(h * 0.34, 2.3, 3.5));
      break;
    }
    case 'rounded-frame-balcony': case 'arched-soffit-balcony': {
      const proj = clamp(Math.max(c.proj, 3.2), 2.2, 6);
      if (kind === 'rounded-frame-balcony') {
        const ft = clamp(Math.min(w, h) * 0.1, 0.6, 1.05), r = Math.min(1.6, Math.min(w, h) * 0.22);
        const rounded = (ww: number, hh: number, rr: number): THREE.Shape => {
          const s = new THREE.Shape();
          s.moveTo(rr, 0); s.lineTo(ww - rr, 0); s.absarc(ww - rr, rr, rr, -Math.PI / 2, 0, false);
          s.lineTo(ww, hh - rr); s.absarc(ww - rr, hh - rr, rr, 0, Math.PI / 2, false);
          s.lineTo(rr, hh); s.absarc(rr, hh - rr, rr, Math.PI / 2, Math.PI, false);
          s.lineTo(0, rr); s.absarc(rr, rr, rr, Math.PI, Math.PI * 1.5, false);
          return s;
        };
        const outer = rounded(w, h, r);
        outer.holes.push(new THREE.Path(rounded(w - ft * 2, h - ft * 2, Math.max(0.3, r - ft)).getPoints(40)
          .map((p) => new THREE.Vector2(p.x + ft, p.y + ft))));
        c.k.extrude(c.g, c.concrete, outer, x0, y0, baseZ, proj);
        B(c, c.g, c.wood, x0 + ft, y0 + h - ft - 0.09, baseZ + 0.1, w - ft * 2, 0.09, proj - 0.2, true);
        railRun(c, balconyRailStyle(c), x0 + ft + 0.1, y0 + ft + 0.05, baseZ + proj - 0.24, w - ft * 2 - 0.2, clamp(h * 0.34, 2.3, 3.5));
      } else {
        const b = balconyBase(c, { topSlab: false, proj });
        // arched soffit spandrel across the top front
        const spandrel = new THREE.Shape();
        spandrel.moveTo(0, 0); spandrel.lineTo(w, 0); spandrel.lineTo(w, h * 0.34); spandrel.lineTo(0, h * 0.34); spandrel.closePath();
        const archHole = archShape(w - 0.7, h * 0.34).getPoints(32).map((p) => new THREE.Vector2(p.x + 0.35, p.y - 0.12));
        spandrel.holes.push(new THREE.Path(archHole));
        c.k.extrude(c.g, c.stucco, spandrel, x0, y0 + h * 0.66, baseZ + proj - 0.62, 0.55);
        B(c, c.g, c.concrete, x0 - 0.07, y0 + h - 0.42, baseZ - 0.05, w + 0.14, 0.42, proj + 0.16);
        B(c, c.g, c.wood, x0 + 0.06, y0 + h - 0.51, baseZ + 0.08, w - 0.12, 0.09, proj - 0.7, true);
        for (const f of [0.3, 0.7]) c.k.cyl(c.g, c.k.led(), x0 + w * f, y0 + h - 0.56, baseZ + proj * 0.45, 0.15, 0.045);
        void b;
      }
      // back slider for both frame variants
      const dw = w * 0.58, dx = x0 + (w - dw) / 2, dh = Math.min(h - 1.4, 7.4);
      frameRect(c, c.g, c.frame, dx, y0 + 0.55, baseZ + 0.04, dw, dh, 0.16, 0.22);
      glassPane(c, c.g, dx + 0.16, y0 + 0.71, baseZ + 0.12, dw - 0.32, dh - 0.32);
      mullionsV(c, c.g, c.frame, dx + 0.16, y0 + 0.71, baseZ + 0.14, dw - 0.32, dh - 0.32, 3);
      break;
    }
    default: balconyBase(c, { cheeks: true }); break;
  }
}

/* ---------------- railings ---------------- */

function buildRailing(c: Ctx, kind: string) {
  const { x0, y0, w, h, baseZ } = c;
  const z = baseZ + 0.18 + clamp(c.proj - 0.15, 0, 1.1);
  B(c, c.g, c.stone, x0 - 0.06, y0 - 0.14, z - 0.34, w + 0.12, 0.16, 0.68); // coping / base channel slab
  const style: RailStyle =
    kind === 'ms-vertical-railing' ? 'ms-vertical'
    : kind === 'ms-horizontal-railing' ? 'ms-horizontal'
    : kind === 'cnc-jaali-rail' ? 'cnc-jaali'
    : kind === 'ss-pipe-railing' ? 'ss-pipe'
    : kind === 'frameless-glass-railing' ? 'glass'
    : kind === 'stone-baluster-railing' ? 'stone-baluster'
    : kind === 'wooden-slat-railing' ? 'wood-slat'
    : kind === 'ms-square-tube-railing' ? 'ms-square'
    : kind === 'wire-rope-railing' ? 'wire'
    : kind === 'perforated-sheet-railing' ? 'perforated'
    : kind === 'diagonal-cross-railing' ? 'diag-cross'
    : kind === 'glass-handrail-railing' ? 'glass-handrail'
    : kind === 'cast-iron-ornate-railing' ? 'cast-iron'
    : kind === 'wood-ms-hybrid-railing' ? 'wood-ms'
    : kind === 'glass-posts-railing' ? 'glass-posts'
    : kind === 'ms-flat-bar-railing' ? 'ms-flat'
    : kind === 'chain-link-railing' ? 'chain-link'
    : kind === 'bamboo-railing' ? 'bamboo'
    : kind === 'terracotta-jaali-railing' ? 'terracotta-jaali'
    : 'glass';
  railRun(c, style, x0, y0, z, w, h);
  if (kind === 'terrace-glass-planter-railing') {
    planter(c, x0 + 0.2, y0, z - 1.05, w - 0.4, 0.85, 907, 0.95); // planter trough behind glass
    B(c, c.g, c.k.led(), x0 + 0.3, y0 + h - 0.24, z - 0.16, w - 0.6, 0.045, 0.05, true); // handrail LED
  }
  if (kind === 'frameless-glass-railing')
    B(c, c.g, c.dark, x0, y0 + 0.02, z - 0.13, w, 0.2, 0.26, true); // frameless base shoe
}

/* ---------------- entry ---------------- */

export function buildOpeningDesign(k: DesignKit, g: THREE.Group, el: FacadeElement, b: ElBox, cat: string): boolean {
  if (cat !== 'windows' && cat !== 'doors' && cat !== 'gates-compound' && cat !== 'balconies' && cat !== 'railings-parapet')
    return false;
  const c = makeCtx(k, g, el, b);
  const kind = b.kind || String(el.kind);
  if (cat === 'windows') buildWindow(c, kind);
  else if (cat === 'doors') buildDoor(c, kind);
  else if (cat === 'gates-compound') buildGate(c, kind);
  else if (cat === 'balconies') buildBalcony(c, kind);
  else buildRailing(c, kind);
  return true;
}
