import * as THREE from 'three';
import type { FacadeElement } from '../lib/elements';
import { clampDivisions, clampRecessDepthInches, clampRevealDepthInches, getDefaultRecessDepthInches, supportsRecessKind } from '../lib/elements';
import { createFenestraMesh, createFenestraPane, fenestraSeed } from '../lib/archFenestra';
import { TOUCH_TIER, UNIT_CYLINDER, UNIT_SHARP_BOX } from './ArchPbrFactory';
import type { ArchSurfaceKind } from './ArchPbrFactory';
import { buildParapetBayRun, greenery, lattice, profileX, resolveBalconyChassis, shade, slabProfilePts } from './designKit';
import { buildBossDesign } from './designBossGrammar';
import { elementPremiumOn, readRenderDepth, readStoredPremium } from '../lib/premiumLook';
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
  'arched-portal-compound-gate', 'checkered-ramp-steps',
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
  'cast-iron-ornate-railing', 'wood-ms-hybrid-railing', 'glass-posts-railing', 'ms-flat-bar-railing', 'niche-bar-parapet', 't-post-glass-rail',
  'chain-link-railing', 'bamboo-railing', 'terracotta-jaali-railing',   'terracotta-jaali-railing', 'terrace-glass-planter-railing',
  // balcony templates (16)
  'tpl-balcony-glass-rail', 'tpl-balcony-ms-rail', 'tpl-balcony-recessed-niche', 'tpl-balcony-planter', 'tpl-balcony-pergola', 'tpl-balcony-curved', 'tpl-balcony-double-height', 'tpl-balcony-jaali-privacy', 'tpl-balcony-frame-box', 'tpl-balcony-terrace-swing',
  'tpl-balcony-navy-groove', 'tpl-balcony-ochre-voronoi', 'tpl-balcony-twin-arch', 'tpl-balcony-niche-bar', 'tpl-balcony-t-post-glass', 'tpl-balcony-slotted-pier',
];

const IN = 1 / 12;
const clamp = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, v));
function mixHex(a: string, b: string, t: number): string {
  const pa = [1, 3, 5].map((i) => parseInt(a.slice(i, i + 2), 16) || 0);
  const pb = [1, 3, 5].map((i) => parseInt(b.slice(i, i + 2), 16) || 0);
  return '#' + pa.map((v, i) => Math.round(v + (pb[i] - v) * t).toString(16).padStart(2, '0')).join('').toUpperCase();
}

interface Ctx {
  k: DesignKit; g: THREE.Group; el: FacadeElement; b: ElBox;
  x0: number; y0: number; w: number; h: number; baseZ: number;
  rec: number;          // recess depth ft (glass/leaf setback from wall face)
  recExplicit: boolean;
  flatRecess: boolean;  // explicit recess 0 = 'Flat': no front protrudes past baseZ
  proj: number;         // projection ft from wall face
  projExplicit: boolean;
  divs: number;
  primary: string;      // explicit primary colour ('' = untouched default)
  wallHex: string; wall: THREE.Material; leaf: THREE.Material; leafDark: THREE.Material;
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
  const kind = String(el.kind);
  // Primary colour routing: an explicit primary (incl. pure white #FFFFFF,
  // which designKit now passes through) drives frame / leaf / bars. The
  // untouched element default cream #F3EDE0 is NOT treated as a choice, so
  // default windows keep their dark frame and default doors their wood leaf.
  const primary = col && col.toUpperCase() !== '#F3EDE0' ? col : '';
  const woodKind = /door|gate|wood|bamboo|picket|garden|balcony|pergola|swing|storage|bar-counter/.test(kind);
  const premiumWin = kind === 'window' && elementPremiumOn(readStoredPremium(), kind); // v17.80: premium palette is Window-only; other kinds keep user frame colours
  // Premium Window colour map: main = surround, secondary = glass tint,
  // accent = sill/hardware. Frame is deep bronze derived from main.
  const frameHex = premiumWin ? mixHex(col || '#F3EDE0', '#241D18', 0.78) : primary || col2 || '#23282F';
  const primaryIsPale = (() => { const n = parseInt(primary.replace('#', ''), 16);
    return !Number.isNaN(n) && Math.min(n >> 16, (n >> 8) & 255, n & 255) > 195; })();
  const woodHex = acc || (woodKind && primary && !primaryIsPale ? primary : '') || '#8A5A33'; // ivory frame != wood
  // Wall colour for spandrels / back walls / jambs: parent engine may pass
  // wallHex on ElBox; fall back to a neutral (never fixed cream stucco).
  const wallHex = (b as unknown as { wallHex?: string }).wallHex || '';
  const recExplicit = el.recessDepthInches !== undefined;
  const recIn = supportsRecessKind(el.kind)
    ? clampRecessDepthInches(el.recessDepthInches ?? getDefaultRecessDepthInches(el.kind))
    : (recExplicit ? clampRecessDepthInches(el.recessDepthInches as number) : 6);
  const projIn = el.projectionInches !== undefined ? clamp(el.projectionInches, 0, 96) : undefined;
  const leafHex = primary || woodHex;
  return {
    k, g, el, b, x0: b.x0, y0: b.y0, w: b.w, h: b.h, baseZ: b.baseZ,
    // Recess honoured exactly: 0 = flat on the wall, up to 72in = 6ft loggia.
    rec: clamp(recIn * IN, 0, 6), recExplicit, flatRecess: recExplicit && recIn <= 0,
    proj: projIn !== undefined ? projIn * IN : Math.max(0.15, b.depth),
    projExplicit: projIn !== undefined,
    divs: el.divisions !== undefined ? clampDivisions(el.divisions) : 0,
    primary, wallHex,
    wall: k.mat('stucco', wallHex || '#E8E6DF', { repeatX: Math.max(1, b.w / 9), repeatY: Math.max(1, b.h / 9), roughness: 0.94 }),
    leaf: k.mat(finishKind(el) === 'stucco' && !primary ? 'wood' : finishKind(el), leafHex, { repeatX: Math.max(1, b.w / 5), repeatY: Math.max(1, b.h / 5), roughness: 0.62 }),
    leafDark: k.mat('wood', shade(leafHex, 0.62), { repeatX: 1.4, repeatY: 1.4, roughness: 0.66 }),
    frame: k.mat('metal', frameHex, { roughness: 0.45, metalness: 0.55 }),
    frameSoft: k.mat('metal', shade(frameHex, 1.12), { roughness: 0.55, metalness: 0.4 }),
    glass: k.mat('glass', premiumWin && col2 ? col2 : '#2A4156', { roughness: 0.12, metalness: 0.1 }),
    railGlass: k.mat('glass', '#A9C9D8', { roughness: 0.06, metalness: 0.05, opacity: 0.18 }), // v17.64 see-through railing glass
    frost: k.mat('glass', '#C7D8DC', { roughness: 0.55, opacity: 0.55 }),
    wood: k.mat('wood', woodHex, { repeatX: Math.max(1, b.w / 5), repeatY: Math.max(1, b.h / 5), roughness: 0.62 }),
    woodDark: k.mat('wood', shade(woodHex, 0.62), { repeatX: 1.4, repeatY: 1.4, roughness: 0.66 }),
    woodPale: k.mat('wood', primary && woodKind ? shade(primary, 1.25) : '#B98A5A', { repeatX: 1.6, repeatY: 1.6, roughness: 0.7 }),
    stone: k.mat('stone', primary && /stone|pillar|baluster|pill-arch|projected|compound/.test(kind) ? primary
      : col && finishKind(el) === 'stone' ? col : '#C9BBA2', { repeatX: Math.max(1, b.w / 5), repeatY: Math.max(1, b.h / 5), roughness: 0.85 }),
    stoneDark: k.mat('stone', primary && /stone|pillar|baluster|pill-arch|projected/.test(kind) ? shade(primary, 0.72) : '#8D7E68', { repeatX: 1.5, repeatY: 1.5, roughness: 0.9 }),
    stucco: k.mat('stucco', primary || wallHex || '#E8E6DF', { repeatX: Math.max(1, b.w / 9), repeatY: Math.max(1, b.h / 9), roughness: 0.94 }),
    concrete: k.mat('concrete', '#DAD3C4', { repeatX: Math.max(1, b.w / 9), repeatY: 1, roughness: 0.92 }),
    brass: k.mat('metal', premiumWin && acc ? acc : '#C8A464', { roughness: 0.32, metalness: 0.85 }),
    steel: k.mat('metal', '#B9C0C7', { roughness: 0.28, metalness: 0.9 }),
    dark: k.mat('metal', '#171B21', { roughness: 0.55, metalness: 0.5 }),
    accent: k.mat('metal', acc || primary || '#6E452B', { roughness: 0.5, metalness: 0.35 }),
    colMat: k.mat(finishKind(el), col || '#7A5C3E', { repeatX: Math.max(1, b.w / 5), repeatY: Math.max(1, b.h / 5), roughness: 0.7 }),
    leafKind: finishKind(el), leafHex,
  };
}

/** Projection honoured exactly when the user set it; kind default otherwise. */
function projFt(c: Ctx, defMin: number, defMax: number): number {
  return c.projExplicit ? clamp(c.proj, 0.25, 8) : clamp(Math.max(c.proj, defMin), defMin * 0.75, defMax);
}

/** Primary-tinted steel (SS pipe / wire rope): colour control tints the
 *  metal instead of doing nothing; untouched default keeps brushed steel. */
function steelTint(c: Ctx): THREE.Material {
  return c.primary ? c.k.mat('metal', c.primary, { roughness: 0.28, metalness: 0.9 }) : c.steel;
}
/** Primary-tinted railing glass (frameless): shoe + glass take the colour. */
function glassTint(c: Ctx): THREE.Material {
  return c.primary ? c.k.mat('glass', c.primary, { roughness: 0.08, metalness: 0.05, opacity: 0.24 }) : c.railGlass;
}

/** Balcony depth from the recess slider: recess is front-plane-to-back-wall
 *  depth, so it scales the kind's own depth — 48in (the balcony default)
 *  reproduces the v17.50 depth exactly, 0 collapses to a flat-ish 0.3ft
 *  ledge (slab/rail pulled to the wall), 72in = 1.5x kind depth (cap 6ft).
 *  An explicit projectionInches wins over recess for the front plane. */
function balconyProj(c: Ctx, defProj: number): number {
  if (c.projExplicit) return clamp(c.proj, 0.4, 8);
  return clamp(defProj * (c.rec / 4), 0.3, 6);
}

/** Which end a corner kind wraps. Front/rear elements follow cornerSide
 *  (passed on ElBox/el when the engine supplies it; rear is mirrored, so
 *  building-left is the local right end). Side-elevation elements wrap
 *  toward the front corner: left elevation local x runs rear->front (wrap
 *  local right), right elevation front->rear (wrap local left). With no
 *  side info, a piece at the left plot edge (<24in) wraps left, else right
 *  (the old always-right behaviour for mid/right placements). */
function wrapLeft(c: Ctx): boolean {
  const cs = (c.b as unknown as { cornerSide?: string }).cornerSide
    ?? (c.k as unknown as { cornerSide?: string }).cornerSide
    ?? (c.el as unknown as { cornerSide?: string }).cornerSide;
  const side = c.el.side;
  if (side === 'left') return false;
  if (side === 'right') return true;
  if (cs === 'left' || cs === 'right') return side === 'rear' ? cs === 'right' : cs === 'left';
  return c.el.xInches < 24;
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

/** Frame ring with NO bottom rail (doorways: no trip rail across the opening). */
function frameRectOpen(c: Ctx, parent: THREE.Object3D, mat: THREE.Material, x: number, y: number, z: number, w: number, h: number, ft: number, d: number) {
  B(c, parent, mat, x, y + h - ft, z, w, ft, d);
  B(c, parent, mat, x, y, z, ft, h - ft, d); B(c, parent, mat, x + w - ft, y, z, ft, h - ft, d);
}

/** Cylinder between two 3D points (friction stays, chains, supports). */
function tubeBetween(c: Ctx, parent: THREE.Object3D, mat: THREE.Material,
  x1: number, y1: number, z1: number, x2: number, y2: number, z2: number, r = 0.035) {
  const a = new THREE.Vector3(x1, y1, z1), b2 = new THREE.Vector3(x2, y2, z2);
  const len = a.distanceTo(b2); if (len < 0.02) return;
  const m = new THREE.Mesh(UNIT_CYLINDER, mat);
  m.scale.set(r, len, r); m.position.copy(a).add(b2).multiplyScalar(0.5);
  m.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), b2.sub(a).normalize());
  m.castShadow = m.receiveShadow = true; parent.add(m); void c;
}

/** Fine see-through lattice (real air gaps) at a chosen cell size — mesh,
 *  perforated, chain-link, CNC/terracotta jaali, security diamond. */
function fineLattice(c: Ctx, parent: THREE.Object3D, mat: THREE.Material,
  x: number, y: number, z: number, w: number, h: number, cell: number, pattern: 'diamond' | 'grid', t = 0.045, d = 0.07) {
  if (w <= 0.1 || h <= 0.1) return;
  const capN2 = TOUCH_TIER ? 36 : 48; const cols = clamp(Math.round(w / cell), 1, capN2), rows = clamp(Math.round(h / cell), 1, capN2); t = Math.max(0.06, t); // v17.86 min bar .06, pitch kept
  const cw = w / cols, ch = h / rows;
  if (pattern === 'grid') {
    for (let i = 0; i <= cols; i++) B(c, parent, mat, x + i * cw - t / 2, y, z, t, h, d, true);
    for (let i = 0; i <= rows; i++) B(c, parent, mat, x, y + i * ch - t / 2, z + d * 0.4, w, t, d * 0.7, true);
  } else {
    for (let rI = 0; rI < rows; rI++) for (let cI = 0; cI < cols; cI++) {
      const cx = x + cI * cw, cy = y + rI * ch;
      c.k.bar(parent, mat, cx, cy + ch / 2, cx + cw / 2, cy + ch, z, t, d);
      c.k.bar(parent, mat, cx + cw / 2, cy + ch, cx + cw, cy + ch / 2, z, t, d);
      c.k.bar(parent, mat, cx + cw, cy + ch / 2, cx + cw / 2, cy, z, t, d);
      c.k.bar(parent, mat, cx + cw / 2, cy, cx, cy + ch / 2, z, t, d);
    }
  }
}

/** Solid back-wall panel (wall colour) around a rectangular opening, so cut
 *  balconies / projecting bays never show a see-through ring into the void.
 *  Panel front sits at z+0.16. Opening rect is absolute. */
function backWallPanel(c: Ctx, x: number, y: number, w: number, h: number, z: number,
  ox: number, oy: number, ow: number, oh: number, mat: THREE.Material = c.wall) {
  const d = 0.16;
  if (ox > x + 0.02) B(c, c.g, mat, x, y, z, ox - x, h, d);
  if (ox + ow < x + w - 0.02) B(c, c.g, mat, ox + ow, y, z, x + w - ox - ow, h, d);
  if (oy > y + 0.02) B(c, c.g, mat, ox, y, z, ow, oy - y, d);
  if (oy + oh < y + h - 0.02) B(c, c.g, mat, ox, oy + oh, z, ow, y + h - oy - oh, d);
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

/** Recess pocket: jamb returns + (wood soffit + oval LED discs when deep) + stone sill.
 *  Recess 0 = flat: no pocket at all. Jambs in wall colour, sill inside bbox. */
function recessPocket(c: Ctx, zBack: number, opts: { sill?: boolean; led?: boolean } = {}) {
  const { x0, y0, w, h, baseZ } = c;
  const depth = baseZ - zBack;
  if (depth < 0.06) return; // flat on wall
  const deep = depth >= 1.1;
  B(c, c.g, deep ? c.wood : c.wall, x0, y0 + h - 0.12, zBack, w, 0.12, depth);            // soffit
  if (deep) for (let i = 1; i < 5; i++) B(c, c.g, c.woodDark, x0 + (w * i) / 5 - 0.02, y0 + h - 0.145, zBack + 0.02, 0.04, 0.03, depth - 0.04, true); // soffit slat grooves
  B(c, c.g, c.wall, x0, y0, zBack, 0.12, h - 0.12, depth);                                 // jambs
  B(c, c.g, c.wall, x0 + w - 0.12, y0, zBack, 0.12, h - 0.12, depth);
  if (opts.sill !== false) {
    B(c, c.g, c.stone, x0, y0, zBack - 0.02, w, 0.12, depth + 0.2); // sill slab, inside bbox
    B(c, c.g, c.stoneDark, x0 + 0.04, y0 + 0.02, baseZ + 0.14, w - 0.08, 0.05, 0.05, true); // drip groove shadow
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

/** Arch rise for a w×h arch: never taller than the box, elliptical when wide/short. */
function archHOf(w: number, h: number, archH?: number): number {
  return clamp(archH ?? Math.min(w / 2, h * 0.45), 0.08, Math.max(0.08, h - 0.05));
}
/** Arch outline shape, local coords 0..w / 0..h. ELLIPTICAL top (rx=w/2,
 *  ry=arch rise) so a wide/short arch stays inside its box instead of the
 *  old circular arc bursting past the top. */
function archShape(w: number, h: number, archH?: number): THREE.Shape {
  const r = w / 2, ah = archHOf(w, h, archH), springY = h - ah;
  const s = new THREE.Shape();
  s.moveTo(0, 0); s.lineTo(w, 0); s.lineTo(w, springY);
  s.absellipse(r, springY, r, ah, 0, Math.PI, false);
  s.lineTo(0, 0);
  return s;
}
function archPath(w: number, h: number, archH?: number): THREE.Path {
  const r = w / 2, ah = archHOf(w, h, archH), springY = h - ah;
  const p = new THREE.Path();
  p.moveTo(0, 0); p.lineTo(w, 0); p.lineTo(w, springY);
  p.absellipse(r, springY, r, ah, 0, Math.PI, false);
  p.lineTo(0, 0);
  return p;
}
/** Arched frame ring: outer arch shape with inner arch hole, extruded. */
function archRing(c: Ctx, mat: THREE.Material, x: number, y: number, z: number, w: number, h: number, ft: number, depth: number) {
  const outer = archShape(w, h);
  const innerAh = Math.max(0.08, archHOf(w, h) - ft * 0.8);
  const inner = archPath(w - ft * 2, h - ft, innerAh);
  const pts = inner.getPoints(36).map((p) => new THREE.Vector2(p.x + ft, p.y));
  outer.holes.push(new THREE.Path(pts));
  c.k.extrude(c.g, mat, outer, x, y, z, depth);
}
/** Rectangular spandrel in WALL colour with a shaped hole (arch/circle/
 *  capsule) — closes the square wall-cut corners, no cream patch. */
function spandrel(c: Ctx, x: number, y: number, z: number, w: number, h: number, holePts: THREE.Vector2[], depth = 0.24) {
  const s = new THREE.Shape();
  s.moveTo(0, 0); s.lineTo(w, 0); s.lineTo(w, h); s.lineTo(0, h); s.closePath();
  s.holes.push(new THREE.Path(holePts));
  c.k.extrude(c.g, c.wall, s, x, y, z, depth);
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
  B(c, c.g, c.stone, x, y, z, w, troughH, depth); // pale stone trough (2D planter)
  B(c, c.g, c.stoneDark, x, y + troughH - 0.09, z - 0.03, w, 0.1, depth + 0.06); // rim
  B(c, c.g, c.dark, x + 0.05, y + troughH - 0.04, z + 0.05, w - 0.1, 0.05, depth - 0.1, true); // soil
  for (let i = 1; i < Math.max(2, Math.round(w / 1.6)); i++) // front panel grooves
    B(c, c.g, c.stoneDark, x + (w * i) / Math.max(2, Math.round(w / 1.6)) - 0.02, y + 0.08, z + depth - 0.01, 0.04, troughH - 0.2, 0.03, true);
  const n = clamp(Math.round(w / 2.2), 1, 5);
  for (let i = 0; i < n; i++)
    greenery(c.k, c.g, x + ((i + 0.5) * w) / n, y + troughH + 0.32, z + depth / 2, Math.min(1.15, w / n / 1.7), 0.55, seed + i * 17, true);
}

/** Pergola rafters over a rect footprint at height topY. */
function pergola(c: Ctx, x: number, topY: number, z: number, w: number, depth: number, mat: THREE.Material = c.wood) {
  const n = clamp(Math.round(w / 0.95), 3, 18);
  for (let i = 0; i < n; i++) B(c, c.g, mat, x + ((i + 0.5) * w) / n - 0.09, topY, z, 0.18, 0.3, depth);
  B(c, c.g, mat, x, topY - 0.34, z + depth - 0.24, w, 0.34, 0.24); // front beam
  B(c, c.g, mat, x, topY - 0.34, z, w, 0.34, 0.24);
}

/* ---------------- railing runs (shared: railings + balconies) ---------------- */

type RailStyle = 'glass' | 'glass-posts' | 'glass-handrail' | 'frameless' | 'ms-vertical' | 'ms-horizontal'
  | 'ms-square' | 'ms-flat' | 'ss-pipe' | 'wire' | 'cnc-jaali' | 'terracotta-jaali'
  | 'stone-baluster' | 'wood-slat' | 'perforated' | 'diag-cross' | 'cast-iron'
  | 'wood-ms' | 'chain-link' | 'bamboo' | 'parapet';

/** One straight railing run along +x at depth z, base y, height h.
 *  side=true rotates the run to run BACK toward the wall (-z) from its
 *  front start point: rotation.y=+PI/2 maps local +x to -z. (The old
 *  -PI/2 sign projected side rails outward into air past the slab.)
 *  Everything stays inside the run's w×h box. */
function railRun(c: Ctx, style: RailStyle, x: number, y: number, z: number, w: number, h: number, side = false) {
  const grp = new THREE.Group();
  if (side) { grp.position.set(x, 0, z); grp.rotation.y = Math.PI / 2; }
  c.g.add(grp);
  const px = side ? 0 : x, pz = side ? 0 : z;
  const topY = y + h;
  const posts = (mat: THREE.Material, pw = 0.14, pd = 0.14) => {
    const n = clamp(Math.round(w / 4.5), 1, 6);
    for (let i = 0; i <= n; i++) {
      const cx = clamp(px + (w * i) / n - pw / 2, px, px + w - pw);
      B(c, grp, mat, cx, y, pz - pd / 2, pw, h, pd);
    }
  };
  const handrail = (mat: THREE.Material, t = 0.13, d = 0.2) => B(c, grp, mat, px, topY - t, pz - d / 2, w, t, d);
  const shoe = (mat: THREE.Material) => B(c, grp, mat, px, y, pz - 0.09, w, 0.16, 0.18);
  const vbars = (mat: THREE.Material, spacing: number, t: number, d: number, yBot: number, yTop: number) => {
    const n = clamp(Math.round(w / spacing), 2, 44);
    for (let i = 0; i < n; i++) B(c, grp, mat, px + ((i + 0.5) * w) / n - t / 2, yBot, pz - d / 2, t, yTop - yBot, d, true);
  };
  const hbars = (mat: THREE.Material, n: number, t: number, d: number, yBot = y, yTop = topY) => {
    for (let i = 0; i < n; i++) B(c, grp, mat, px, yBot + ((i + 0.5) * (yTop - yBot)) / n - t / 2, pz - d / 2, w, t, d, true);
  };
  switch (style) {
    case 'glass': case 'glass-posts': case 'glass-handrail': case 'frameless': {
      // frameless colour: primary tints the base shoe + the glass itself
      shoe(style === 'frameless' ? (c.primary ? steelTint(c) : c.dark) : c.dark);
      const panels = clamp(Math.round(w / 3.2), 1, 8);
      const glassTop = style === 'frameless' ? topY : topY - 0.14;
      for (let i = 0; i < panels; i++) {
        const pw = w / panels;
        B(c, grp, style === 'frameless' ? glassTint(c) : c.railGlass, px + i * pw + 0.04, y + 0.16, pz - 0.03, pw - 0.08, glassTop - y - 0.16, 0.06, true);
        if (style === 'glass') { // dark patch clamps + slim dark post at each panel joint (2D frame)
          B(c, grp, c.dark, px + i * pw + 0.12, y + 0.34, pz - 0.07, 0.16, 0.22, 0.14, true);
          B(c, grp, c.dark, px + (i + 1) * pw - 0.28, y + 0.34, pz - 0.07, 0.16, 0.22, 0.14, true);
          if (i > 0) B(c, grp, c.dark, px + i * pw - 0.045, y + 0.14, pz - 0.06, 0.09, glassTop - y - 0.14, 0.12, true);
        }
      }
      if (style === 'glass-posts') posts(c.primary ? steelTint(c) : c.dark, 0.11, 0.11);
      // frameless: NO handrail, NO clamps — glass in a base shoe only.
      if (style !== 'frameless')
        handrail(style === 'glass-handrail' ? c.wood : c.dark, style === 'glass-handrail' ? 0.16 : 0.14, 0.26); // dark top rail
      break;
    }
    case 'ms-vertical': case 'ms-square': case 'ms-flat': {
      posts(c.frame, 0.16, 0.16); handrail(c.frame, 0.14, 0.18); shoe(c.frame);
      if (style === 'ms-flat') // vertical flat bars: wide face, thin edge
        vbars(c.frameSoft, 0.52, 0.3, 0.05, y + 0.16, topY - 0.14);
      else
        vbars(c.frameSoft, style === 'ms-square' ? 0.5 : 0.42, style === 'ms-square' ? 0.11 : 0.07, 0.11, y + 0.16, topY - 0.14);
      B(c, grp, c.frame, px, y + h * 0.52, pz - 0.05, w, 0.08, 0.1, true); // mid rail
      break;
    }
    case 'ms-horizontal': {
      posts(c.frame, 0.15, 0.15); handrail(c.frame, 0.13, 0.2);
      hbars(c.frameSoft, clamp(Math.round(h / 0.42), 3, 9), 0.08, 0.08);
      break;
    }
    case 'ss-pipe': { // primary tints the stainless pipework
      const ss = steelTint(c);
      const n = clamp(Math.round(w / 4), 1, 6);
      for (let i = 0; i <= n; i++) c.k.cyl(grp, ss, clamp(px + (w * i) / n, px + 0.07, px + w - 0.07), y, pz, 0.07, h);
      hCyl(c, grp, ss, px + w / 2, topY - 0.08, pz, 0.085, w);
      for (let i = 1; i <= 3; i++) hCyl(c, grp, ss, px + w / 2, y + (h * i) / 4.4, pz, 0.04, w - 0.1);
      break;
    }
    case 'wire': { // wire rope: posts + handrail + wires, primary-tinted
      const ss = steelTint(c);
      const n = clamp(Math.round(w / 4), 1, 6);
      for (let i = 0; i <= n; i++) c.k.cyl(grp, ss, clamp(px + (w * i) / n, px + 0.06, px + w - 0.06), y, pz, 0.06, h);
      hCyl(c, grp, ss, px + w / 2, topY - 0.07, pz, 0.075, w);
      const rows = clamp(Math.round(h / 0.32), 4, 11);
      for (let i = 1; i < rows; i++) B(c, grp, ss, px + 0.05, y + (h * i) / rows, pz - 0.015, w - 0.1, 0.03, 0.03, true);
      break;
    }
    case 'cnc-jaali': case 'terracotta-jaali': {
      const mat = style === 'terracotta-jaali'
        ? c.k.mat('brick', c.primary || '#B4653F', { repeatX: 2, repeatY: 1.2, roughness: 0.9 })
        : c.k.mat('metal', c.primary || '#3A3F47', { roughness: 0.45, metalness: 0.6 });
      frameRect(c, grp, mat, px, y, pz - 0.08, w, h - 0.12, 0.13, 0.16);
      fineLattice(c, grp, mat, px + 0.13, y + 0.13, pz - 0.04, w - 0.26, h - 0.38, 0.42, 'diamond', 0.06, 0.09);
      handrail(style === 'terracotta-jaali' ? c.stone : c.frame, 0.13, 0.3);
      break;
    }
    case 'stone-baluster': {
      B(c, grp, c.stone, px, y, pz - 0.24, w, 0.3, 0.48);              // plinth
      B(c, grp, c.stone, px, topY - 0.3, pz - 0.3, w, 0.3, 0.6);       // coping handrail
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
      const mat = style === 'bamboo' ? c.k.mat('wood', c.primary || '#C2A15C', { roughness: 0.8 }) : c.wood;
      handrail(c.woodDark, 0.14, 0.24); shoe(c.woodDark);
      if (style === 'bamboo') {
        const n = clamp(Math.round(w / 0.34), 3, 40);
        for (let i = 0; i < n; i++) {
          const bx = px + ((i + 0.5) * w) / n;
          c.k.cyl(grp, mat, bx, y + 0.14, pz + (i % 2 ? 0.03 : -0.03), 0.075, h - 0.28);
          c.k.cyl(grp, c.woodDark, bx, y + h * 0.5, pz + (i % 2 ? 0.03 : -0.03), 0.085, 0.06); // node ring
        }
      } else { // wooden slats run HORIZONTALLY (2D identity)
        posts(c.woodDark, 0.16, 0.16);
        hbars(mat, clamp(Math.round(h / 0.5), 3, 9), 0.3, 0.09, y + 0.16, topY - 0.14);
      }
      break;
    }
    case 'perforated': {
      posts(c.frame, 0.14, 0.14); handrail(c.frame);
      frameRect(c, grp, c.frame, px + 0.06, y + 0.12, pz - 0.05, w - 0.12, h - 0.26, 0.09, 0.09);
      fineLattice(c, grp, c.k.mat('metal', c.primary || '#4A5058', { roughness: 0.4, metalness: 0.7 }),
        px + 0.15, y + 0.21, pz - 0.035, w - 0.3, h - 0.44, 0.26, 'grid', 0.05, 0.06);
      break;
    }
    case 'diag-cross': case 'chain-link': {
      posts(c.frame, 0.15, 0.15); handrail(c.frame); shoe(c.frame);
      if (style === 'chain-link') { // fine woven diamond mesh, see-through
        fineLattice(c, grp, c.steel, px + 0.1, y + 0.18, pz - 0.025, w - 0.2, h - 0.34, 0.52, 'diamond', 0.04, 0.05);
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
      posts(c.primary ? c.frame : c.dark, 0.17, 0.17); handrail(c.primary ? c.frame : c.dark, 0.15, 0.2); shoe(c.primary ? c.frame : c.dark);
      vbars(c.primary ? c.frameSoft : c.dark, 0.44, 0.06, 0.06, y + 0.16, topY - 0.3);
      const n = clamp(Math.round(w / 0.88), 2, 24);
      for (let i = 0; i < n; i++) { // scroll rings + spear finials
        const bx = px + ((i + 0.5) * w) / n;
        const ring = new THREE.Mesh(new THREE.TorusGeometry(0.17, 0.035, 8, 20), c.primary ? c.frame : c.dark);
        ring.position.set(bx, y + h * 0.55, pz); ring.castShadow = true; grp.add(ring);
        c.k.sphere(grp, c.primary ? c.frame : c.dark, bx, topY - 0.2, pz, 0.085);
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
      // v17.86 shared bay-module builder (also engine parapet runs).
      buildParapetBayRun(c.k, grp, { x: px, y, z: pz - 0.22, w, h, wall: c.stucco, coping: c.stone, dark: c.stoneDark, depth: 0.44 });
      break;
    }
  }
}

/* ---------------- windows ---------------- */

interface WinOpts {
  cols?: number; rows?: number; frameMat?: THREE.Material; ft?: number;
  casement?: boolean; sliding?: boolean; sill?: boolean; header?: boolean;
  transomFrac?: number; louverTopFrac?: number; grille?: 'diamond' | 'grid' | 'vbars' | 'rect'; muntins?: boolean;
  frosted?: boolean; rec?: number; zFace?: number;
}

/** Standard designed window unit at the recess back plane. */
function windowUnit(c: Ctx, o: WinOpts = {}) {
  const { x0, y0, w, h, baseZ } = c;
  // Projection honoured: explicit projection pushes the whole unit out of
  // the wall on cheek returns; recess 0 keeps it flat at the wall face.
  const projecting = o.zFace === undefined && c.projExplicit && c.proj > 0.04;
  const rec = o.rec ?? c.rec;
  // Recess 0 'Flat': unit sunk 0.55ft so frame/sash/handles/header all end
  // flush at the wall face — nothing protrudes past baseZ.
  const flat = c.flatRecess && o.zFace === undefined && !projecting;
  const zBack = o.zFace !== undefined ? o.zFace - 0.3 : projecting ? baseZ + c.proj - 0.36 : flat ? baseZ - 0.55 : baseZ - rec;
  if (o.zFace === undefined && !projecting) recessPocket(c, zBack, { sill: !flat && o.sill !== false });
  if (projecting) { // cheek returns + sill slab carrying the projected unit
    B(c, c.g, c.wall, x0, y0, baseZ - 0.02, 0.14, h, c.proj - 0.1);
    B(c, c.g, c.wall, x0 + w - 0.14, y0, baseZ - 0.02, 0.14, h, c.proj - 0.1);
    B(c, c.g, c.wall, x0, y0 + h - 0.14, baseZ - 0.02, w, 0.14, c.proj - 0.1);
    if (o.sill !== false) B(c, c.g, c.stone, x0, y0, baseZ - 0.02, w, 0.13, c.proj + 0.12);
  }
  // borderStyle dispatch (window border variants)
  const border = c.el.borderStyle;
  const ftBase = o.ft ?? clamp(Math.min(w, h) * 0.055, 0.13, 0.24);
  const ft = border === 'thick' ? ftBase * 1.9 : border === 'minimal' ? Math.min(ftBase, 0.13) : ftBase;
  const fm = o.frameMat ?? (border === 'contrasting' ? c.accent : c.frame);
  const z = Math.min(zBack + 0.06, projecting || o.zFace !== undefined ? zBack + 0.06 : baseZ - 0.24), d = 0.3;
  if (border === 'projecting') { // proud border frame + sill/header ledges, inside bbox (flush when Flat)
    frameRect(c, c.g, fm, x0 + 0.03, y0 + 0.03, flat ? baseZ - 0.34 : baseZ - 0.04, w - 0.06, h - 0.06, 0.2, 0.34);
    B(c, c.g, c.stone, x0, y0, flat ? baseZ - 0.55 : baseZ - 0.02, w, 0.14, 0.55);
    B(c, c.g, c.stone, x0, y0 + h - 0.14, flat ? baseZ - 0.5 : baseZ - 0.02, w, 0.14, 0.5);
  } else if (border === 'thick') {
    frameRect(c, c.g, c.stone, x0 + 0.02, y0 + 0.02, flat ? baseZ - 0.3 : baseZ - 0.1, w - 0.04, h - 0.04, ft * 0.8, 0.3);
  }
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
  if (o.muntins) { // french muntin grid over each leaf, no kick panel
    mullionsH(c, c.g, fm, ix, iy, z + 0.2, iw, glassH, clamp(Math.round(glassH / 1.15), 2, 6), 0.07, 0.07);
    for (let i = 0; i < cols; i++)
      B(c, c.g, fm, ix + ((i + 0.5) * iw) / cols - 0.035, iy, z + 0.2, 0.07, glassH, 0.07, true);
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
    const gz = projecting ? z + d + 0.04 : baseZ - 0.12;
    if (o.grille === 'rect') { // rectangular safety bars (2D identity), see-through
      frameRect(c, c.g, c.frame, x0 + 0.07, y0 + 0.07, gz, w - 0.14, h - 0.14, 0.1, 0.09);
      fineLattice(c, c.g, c.frameSoft, x0 + 0.17, y0 + 0.17, gz + 0.02, w - 0.34, h - 0.34, 0.5, 'grid', 0.055, 0.06);
    } else {
      lattice(c.k, c.g, { x0: x0 + 0.06, y0: y0 + 0.06, w: w - 0.12, h: h - 0.12, baseZ: gz, depth: 0.09, kind: 'grille', col: '', col2: '', accent: '' },
        c.dark, gz, 0.09, o.grille);
    }
  }
  if (o.header) B(c, c.g, c.stone, x0, y0 + h - 0.2, flat ? baseZ - 0.36 : baseZ - 0.05, w, 0.2, 0.36); // drip header, inside bbox (flush when Flat)
  return { zBack, ft, ix, iy, iw, ih };
}

/** Projecting bay/oriel box: front glass + side return glass + slabs.
 *  Back wall panel closes the interior (no void through side glass);
 *  pitched cap and corbels stay INSIDE the element box. */
function bayWindow(c: Ctx, o: { angled?: boolean; corbels?: boolean; roof?: boolean } = {}) {
  const { x0, y0, w, h, baseZ } = c;
  const proj = projFt(c, 1.6, 3.6);
  const zF = baseZ + proj, inset = o.angled ? Math.min(1.1, w * 0.18) : 0.12;
  const fx = x0 + inset, fw = w - inset * 2;
  const corbelH = o.corbels ? Math.min(0.95, h * 0.16) : 0;
  const capH = o.roof ? Math.min(0.62, h * 0.14) : 0;
  const bodyY = y0 + corbelH, bodyH = h - corbelH - capH;
  // interior back wall with a glazed opening look (projecting kind closure)
  const ow = w * 0.6, oh = bodyH * 0.72;
  backWallPanel(c, x0, y0, w, h, baseZ - 0.14, x0 + (w - ow) / 2, bodyY + bodyH * 0.14, ow, oh);
  frameRect(c, c.g, c.frame, x0 + (w - ow) / 2, bodyY + bodyH * 0.14, baseZ - 0.02, ow, oh, 0.13, 0.16);
  glassPane(c, c.g, x0 + (w - ow) / 2 + 0.13, bodyY + bodyH * 0.14 + 0.13, baseZ + 0.04, ow - 0.26, oh - 0.26);
  // top + bottom slabs with fascia (inside bbox width)
  B(c, c.g, c.concrete, x0, bodyY + bodyH - 0.34, baseZ - 0.05, w, 0.34, proj + 0.14);
  B(c, c.g, c.accent, x0, bodyY + bodyH - 0.46, zF - 0.04, w, 0.13, 0.14, true);
  B(c, c.g, c.concrete, x0, bodyY, baseZ - 0.05, w, 0.34, proj + 0.14);
  B(c, c.g, c.wood, x0 + 0.04, bodyY + bodyH - 0.42, baseZ, w - 0.08, 0.08, proj - 0.04, true); // soffit
  for (const f of [0.3, 0.7]) c.k.cyl(c.g, c.k.led(), x0 + w * f, bodyY + bodyH - 0.47, baseZ + proj * 0.55, 0.14, 0.045);
  if (o.roof) { // pitched cap INSIDE the top of the box: stepped slabs rising to h
    B(c, c.g, c.stoneDark, x0 + 0.12, y0 + h - capH, baseZ + 0.08, w - 0.24, capH * 0.45, proj - 0.12);
    B(c, c.g, c.stoneDark, x0 + w * 0.24, y0 + h - capH * 0.55, baseZ + proj * 0.22, w * 0.52, capH * 0.55, proj * 0.56);
    B(c, c.g, c.accent, x0 + w * 0.24, y0 + h - 0.09, baseZ + proj * 0.42, w * 0.52, 0.09, 0.16, true); // ridge
  }
  if (o.corbels) for (let i = 0; i < 3; i++) { // stepped corbels in the bottom zone, inside bbox
    const cw = w * (0.78 - i * 0.17), ch = corbelH / 3;
    B(c, c.g, c.stone, x0 + (w - cw) / 2, y0 + corbelH - (i + 1) * ch, baseZ, cw, ch - 0.03, proj * (0.94 - i * 0.26));
  }
  const gy = bodyY + 0.34, gh = bodyH - 0.68, ft = 0.16;
  frameRect(c, c.g, c.frame, fx, gy, zF - 0.24, fw, gh, ft, 0.26);
  glassPane(c, c.g, fx + ft, gy + ft, zF - 0.14, fw - ft * 2, gh - ft * 2);
  mullionsV(c, c.g, c.frame, fx + ft, gy + ft, zF - 0.16, fw - ft * 2, gh - ft * 2, c.divs || 3);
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
  B(c, c.g, c.woodPale, fx + 0.2, gy + 0.02, baseZ + 0.15, fw - 0.4, 0.09, Math.max(0.2, proj - 0.5), true); // sill seat
}

/** Corner wrap glazing: front pane + side return pane, slim corner. */
function cornerWindow(c: Ctx, wrapSlabs: boolean) {
  const { x0, y0, w, h, baseZ } = c;
  const proj = projFt(c, 1.4, 3.2), zF = baseZ + proj;
  const left = wrapLeft(c); // return wraps the corner end, not always right
  backWallPanel(c, left ? x0 + w * 0.2 : x0, y0, w * 0.8, h, baseZ - 0.14,
    left ? x0 + w * 0.34 : x0 + w * 0.14, y0 + h * 0.14, w * 0.52, h * 0.72); // interior closure
  if (wrapSlabs) {
    B(c, c.g, c.concrete, x0, y0 + h - 0.3, baseZ - 0.04, w, 0.3, proj + 0.12);
    B(c, c.g, c.concrete, x0, y0, baseZ - 0.04, w, 0.3, proj + 0.12);
    B(c, c.g, c.wood, x0, y0 + h - 0.38, baseZ, w, 0.08, proj, true);
    c.k.cyl(c.g, c.k.led(), x0 + w * 0.5, y0 + h - 0.43, baseZ + proj * 0.55, 0.14, 0.045);
  } else recessPocket(c, baseZ - c.rec);
  const gy = wrapSlabs ? y0 + 0.3 : y0, gh = wrapSlabs ? h - 0.6 : h, ft = 0.15;
  const frontW = w * 0.78, fx = left ? x0 + w - frontW : x0;
  frameRect(c, c.g, c.frame, fx, gy, zF - 0.24, frontW, gh, ft, 0.26);
  glassPane(c, c.g, fx + ft, gy + ft, zF - 0.14, frontW - ft * 2, gh - ft * 2);
  mullionsV(c, c.g, c.frame, fx + ft, gy + ft, zF - 0.16, frontW - ft * 2, gh - ft * 2, c.divs || 2);
  // side return on the corner end, running back to the wall
  const sx = left ? x0 + 0.14 : x0 + frontW - 0.08;
  B(c, c.g, c.railGlass, sx + (left ? -0.09 : 0.03), gy + ft, baseZ + 0.1, 0.06, gh - ft * 2, proj - 0.24, true);
  B(c, c.g, c.frame, sx - (left ? 0.14 : 0), gy + gh - ft, baseZ + 0.06, 0.14, ft, proj - 0.1);
  B(c, c.g, c.frame, sx - (left ? 0.14 : 0), gy, baseZ + 0.06, 0.14, ft, proj - 0.1);
  B(c, c.g, c.frame, sx - (left ? 0.12 : 0), gy + ft, baseZ + proj * 0.5, 0.12, gh - ft * 2, 0.12, true);
  B(c, c.g, c.stone, left ? x0 : x0 + frontW, gy, baseZ - 0.04, w - frontW, gh, 0.3); // wall pier closing the L
}

/** Arched window (also window style 'arch'): wall-colour spandrel, elliptical
 *  arch, divisions as vertical bars clipped to the ellipse, fanlight radials. */
function archedWindow(c: Ctx, pill: boolean) {
  const { x0, y0, w, h, baseZ } = c;
  const flat = c.flatRecess;
  recessPocket(c, flat ? baseZ - 0.55 : baseZ - c.rec, { sill: !flat });
  const z = flat ? baseZ - 0.55 : baseZ - c.rec + 0.05;
  // borderStyle dispatch (generic window style 'arch' reaches here too):
  // minimal = slim ring, thick = wide stone ring + sill, projecting = proud
  // ring + ledges, contrasting = accent ring. Flush-capped when Flat.
  const border = c.el.borderStyle;
  const bFt = border === 'thick' ? 0.36 : border === 'minimal' ? 0.15 : 0.22;
  const bMat = border === 'contrasting' ? c.accent : c.stone;
  const bZ = border === 'projecting' ? (flat ? baseZ - 0.5 : baseZ - 0.06) : z + 0.06;
  const bD = border === 'projecting' ? 0.5 : border === 'thick' ? 0.42 : 0.34;
  if (pill) {
    const capsule = (ww: number, hh: number): THREE.Shape => {
      const r = Math.min(ww / 2, hh / 2), s2 = new THREE.Shape();
      s2.moveTo(0, r); s2.absarc(r, r, r, Math.PI, Math.PI * 2, false);
      s2.lineTo(ww, hh - r); s2.absarc(r, hh - r, r, 0, Math.PI, false); s2.lineTo(0, r);
      return s2;
    };
    // wall-colour spandrel closing the square corners around the capsule
    spandrel(c, x0, y0, z - 0.04, w, h, capsule(w - 0.1, h - 0.1).getPoints(40).map((p) => new THREE.Vector2(p.x + 0.05, p.y + 0.05)));
    const outer = capsule(w, h);
    const holePts = capsule(w - 0.44, h - 0.44).getPoints(36).map((p) => new THREE.Vector2(p.x + 0.22, p.y + 0.22));
    outer.holes.push(new THREE.Path(holePts));
    c.k.extrude(c.g, bMat, outer, x0, y0, border === 'projecting' ? bZ : z, border ? bD : 0.42);
    shapedFenestra(c, capsule(w - 0.44, h - 0.44), w - 0.44, h - 0.44, x0 + w / 2, y0 + h / 2, z + 0.14);
    const cols = c.divs || 2;
    for (let i = 1; i < cols; i++) { // divisions, height clipped by capsule ends
      const bx = x0 + (w * i) / cols, f = Math.abs(bx - (x0 + w / 2)) / (w / 2);
      const insetY = (w / 2) * (1 - Math.sqrt(Math.max(0, 1 - f * f))) + 0.24;
      B(c, c.g, c.frame, bx - 0.05, y0 + insetY, z + 0.16, 0.1, Math.max(0.3, h - insetY * 2), 0.12, true);
    }
    B(c, c.g, c.frame, x0 + 0.3, y0 + h / 2 - 0.05, z + 0.16, w - 0.6, 0.1, 0.12, true);
    for (const f of [0.25, 0.5, 0.75]) c.k.sphere(c.g, c.brass, x0 + w / 2, y0 + h * f, z + 0.46, 0.07);
    return;
  }
  spandrel(c, x0, y0, z - 0.04, w, h,
    archShape(w - 0.24, h - 0.12).getPoints(40).map((p) => new THREE.Vector2(p.x + 0.12, p.y)));
  archRing(c, bMat, x0 + 0.04, y0, bZ, w - 0.08, h - 0.04, bFt, bD);
  archRing(c, border === 'contrasting' ? c.accent : c.frame, x0 + 0.24, y0, z + 0.12, w - 0.48, h - 0.24, 0.13, 0.24);
  if (border === 'thick' || border === 'projecting') // border sill ledge under the arch
    B(c, c.g, bMat, x0, y0, flat ? baseZ - 0.55 : border === 'projecting' ? baseZ - 0.08 : baseZ - 0.3, w, 0.16, 0.55);
  shapedFenestra(c, archShape(w - 0.72, h - 0.5), w - 0.72, h - 0.5, x0 + w / 2, y0 + (h - 0.5) / 2, z + 0.14);
  const ah = archHOf(w - 0.48, h - 0.24), springY = y0 + (h - 0.24) - ah;
  const cols = c.divs || 2;
  for (let i = 1; i < cols; i++) { // division bars following the elliptical top
    const bx = x0 + (w * i) / cols, f = (bx - (x0 + w / 2)) / (w / 2 - 0.36);
    const topY = springY + ah * Math.sqrt(Math.max(0, 1 - f * f)) - 0.1;
    B(c, c.g, c.frame, bx - 0.055, y0 + 0.05, z + 0.16, 0.11, Math.max(0.4, topY - y0 - 0.05), 0.14, true);
  }
  B(c, c.g, c.frame, x0 + 0.35, springY - 0.055, z + 0.16, w - 0.7, 0.11, 0.14, true); // spring line
  for (const a of [0.6, 1.05, 1.57, 2.09, 2.54]) // radial fanlight bars on the ellipse
    c.k.bar(c.g, c.frame, x0 + w / 2, springY,
      x0 + w / 2 + Math.cos(a) * (w / 2 - 0.44), springY + Math.sin(a) * Math.max(0.15, ah - 0.16), z + 0.18, 0.08, 0.12);
  B(c, c.g, bMat, x0 + w / 2 - 0.17, y0 + h - 0.55, flat ? baseZ - 0.2 : z + 0.3, 0.34, 0.52, 0.2); // keystone, inside bbox
}

/** Round window (also window style 'circular'): wall spandrel + rings + spokes. */
function roundWindow(c: Ctx) {
  const { x0, y0, w, h, baseZ } = c;
  const r = Math.min(w, h) / 2, cx = x0 + w / 2, cy = y0 + h / 2;
  // Recess honoured literally 0..72in (old clamp capped at 1.2ft); Flat
  // sinks the ring so its front ends flush at the wall face.
  const flat = c.flatRecess;
  const z = flat ? baseZ - 0.55 : baseZ - clamp(c.rec, 0, 6);
  if (flat || c.rec >= 0.06) { // tunnel jambs wall-face -> spandrel
    recessPocket(c, z, { sill: false });
    B(c, c.g, c.wall, x0, y0, z, w, 0.12, Math.max(0.05, baseZ - z)); // bottom jamb
  }
  const border = c.el.borderStyle;
  const ringT = Math.min(r * 0.45, border === 'thick' ? 0.44 : border === 'minimal' ? 0.2 : 0.3);
  const ringMat = border === 'contrasting' ? c.accent : c.stone;
  const ringZ = border === 'projecting' ? (flat ? baseZ - 0.62 : baseZ - 0.08) : z;
  const ringD = border === 'projecting' ? 0.62 : border === 'thick' ? 0.52 : 0.44;
  const holePts: THREE.Vector2[] = [];
  for (let i = 0; i <= 40; i++) { const a = (i / 40) * Math.PI * 2; holePts.push(new THREE.Vector2(w / 2 + Math.cos(a) * (r - 0.04), h / 2 + Math.sin(a) * (r - 0.04))); }
  spandrel(c, x0, y0, z - 0.04, w, h, holePts);
  const ring = new THREE.Shape(); ring.absarc(0, 0, r, 0, Math.PI * 2, false);
  const hole = new THREE.Path(); hole.absarc(0, 0, r - ringT, 0, Math.PI * 2, true); ring.holes.push(hole);
  c.k.extrude(c.g, ringMat, ring, cx, cy, ringZ, ringD);
  const ring2 = new THREE.Shape(); ring2.absarc(0, 0, r - ringT, 0, Math.PI * 2, false);
  const hole2 = new THREE.Path(); hole2.absarc(0, 0, r - ringT - 0.14, 0, Math.PI * 2, true); ring2.holes.push(hole2);
  c.k.extrude(c.g, border === 'contrasting' ? c.accent : c.frame, ring2, cx, cy, z + 0.1, 0.3);
  if (border === 'thick' || border === 'projecting') // border sill ledge
    B(c, c.g, ringMat, cx - r * 0.7, Math.max(y0, cy - r - 0.16), flat ? baseZ - 0.55 : baseZ - 0.06, r * 1.4, 0.16, 0.55);
  const disc = new THREE.Shape(); disc.absarc(r - ringT - 0.14, r - ringT - 0.14, r - ringT - 0.14, 0, Math.PI * 2, false);
  shapedFenestra(c, disc, (r - ringT - 0.14) * 2, (r - ringT - 0.14) * 2, cx, cy, z + 0.14);
  const cols = c.divs || 0;
  if (cols > 1) { // divisions as vertical chords
    for (let i = 1; i < cols; i++) {
      const bx = cx - r + (2 * r * i) / cols, f = (bx - cx) / (r - ringT - 0.16);
      const half = (r - ringT - 0.16) * Math.sqrt(Math.max(0, 1 - f * f));
      B(c, c.g, c.frame, bx - 0.045, cy - half, z + 0.18, 0.09, half * 2, 0.12, true);
    }
    B(c, c.g, c.frame, cx - (r - ringT - 0.16), cy - 0.045, z + 0.18, (r - ringT - 0.16) * 2, 0.09, 0.12, true);
  } else if (cols !== 1) { // explicit divisions=1 = truly undivided
    for (let i = 0; i < 4; i++) {
      const a = (i * Math.PI) / 4 + Math.PI / 8;
      c.k.bar(c.g, c.frame, cx - Math.cos(a) * (r - ringT - 0.16), cy - Math.sin(a) * (r - ringT - 0.16),
        cx + Math.cos(a) * (r - ringT - 0.16), cy + Math.sin(a) * (r - ringT - 0.16), z + 0.18, 0.09, 0.12);
    }
  }
  c.k.sphere(c.g, c.brass, cx, cy, z + 0.3, 0.13); // hub
  B(c, c.g, c.stone, cx - 0.5, Math.max(y0, cy - r - 0.2), flat ? baseZ - 0.5 : z + 0.05, 1.0, 0.22, flat ? 0.5 : 0.55); // corbel sill, inside bbox
}


/** Premium Window surround: bold stone portal matching the 2D premium
 *  Window (broad ~6-7.6in legs/head proud of the wall, dark shadow-gap
 *  reveal, bronze inlay, two-tier stepped cornice with LED cove in the
 *  head gap, projecting sill + bronze drip + stepped corbel brackets;
 *  arch/circular get a bolder voussoir ring with keystone + cap). Real
 *  geometry, so GLB/SKP/OBJ exports carry the premium look; Premium Off
 *  skips it, Depth Off compresses every z/depth toward the wall face
 *  (ds), clay drops the LED strip. Holes/glass are untouched. */
function premiumWindowSurround(c: Ctx) {
  const { x0, y0, w, h, baseZ } = c;
  const ds = readRenderDepth() ? 1 : 0.2;
  const PB = (parent: THREE.Object3D, mat: THREE.Material, x: number, y: number, z: number, bw: number, bh: number, d: number, sharp = false) =>
    B(c, parent, mat, x, y, baseZ + (z - baseZ) * ds, bw, bh, Math.max(0.035, d * ds), sharp);
  // Depth-compressed extrude z/depth and rotated-box centre/depth.
  const EZ = (z: number, d: number): [number, number] =>
    [baseZ + (z - baseZ) * ds, Math.max(0.035, d * ds)];
  const PR = (mat: THREE.Material, cx: number, cy: number, cz: number, bw: number, bh: number, d: number, rz: number) =>
    rotBox(c, c.g, mat, cx, cy, baseZ + (cz - baseZ) * ds, bw, bh, Math.max(0.035, d * ds), 0, 0, rz);
  const border = c.el.borderStyle ?? 'minimal';
  // Portal width matches 2D: 5.9in minimal / 6.6in contrasting / 7.6in
  // thick+projecting, capped so a tiny window is not swallowed.
  const a = Math.min(border === 'thick' || border === 'projecting' ? 0.63 : border === 'contrasting' ? 0.55 : 0.5,
    Math.max(0.44, Math.min(w, h) * 0.27));
  const gap = 0.085;              // dark shadow-gap reveal inside the portal
  const outer = gap + a;          // opening edge -> portal outer edge
  const cx = x0 + w / 2;
  const legX = x0 - outer, legR = x0 + w + gap; // stone leg left edges
  const surroundHex = border === 'contrasting' ? '#2E2A26' : (c.b.col || '#F3EDE0');
  // Same palette derivation as the 2D premium Window.
  const stoneHex = border === 'contrasting' ? mixHex(surroundHex, '#6B5D4F', 0.35) : mixHex(surroundHex, '#F7F0DE', 0.52);
  const sur = c.k.mat('stone', stoneHex, { repeatX: Math.max(1, w / 5), repeatY: 1, roughness: 0.82 });
  const surLight = c.k.mat('stone', shade(stoneHex, 1.13), { roughness: 0.8 });
  const surDark = c.k.mat('stone', shade(stoneHex, 0.66), { roughness: 0.88 });
  const gapMat = c.k.mat('metal', mixHex(surroundHex, '#120D09', 0.82), { roughness: 0.9, metalness: 0.1 });
  const accentHex = c.b.accent || '#B5895E';
  const sillMat = c.k.mat('stone', mixHex(stoneHex, accentHex, 0.3), { repeatX: Math.max(1, w / 5), repeatY: 1, roughness: 0.78 });
  const inlay = c.k.mat('metal', accentHex, { roughness: 0.35, metalness: 0.8 });
  const st = c.el.style;
  const isCirc = st === 'circular', isArch = st === 'arch';
  const sillTop = isCirc ? y0 - gap - a * 0.5 : y0 - 0.02;
  let sillHalf = w / 2 + outer + a * 0.35;
  let corbelXs = [legX + a / 2, legR + a / 2]; // under the portal legs

  if (isCirc || isArch) {
    // Bolder voussoir ring: extruded stone band + radial joint grooves,
    // raised inner step, bronze inlay ring, recessed shadow-gap ring.
    const ah = isCirc ? h / 2 : archHOf(w, h);
    const springY = isCirc ? y0 + h / 2 : y0 + h - ah;
    const ringBand = (mat: THREE.Material, off: number, band: number, z: number, d: number) => {
      const [zz, dd] = EZ(z, d);
      if (isCirc) {
        const s = new THREE.Shape();
        s.absellipse(0, 0, w / 2 + off, h / 2 + off, 0, Math.PI * 2, false);
        const hole = new THREE.Path();
        hole.absellipse(0, 0, w / 2 + off - band, h / 2 + off - band, 0, Math.PI * 2, true);
        s.holes.push(hole);
        c.k.extrude(c.g, mat, s, cx, springY, zz, dd);
      } else archRing(c, mat, x0 - off, y0, zz, w + off * 2, h + off, band, dd);
    };
    ringBand(gapMat, gap, gap, baseZ - 0.04, 0.46);              // shadow gap, recessed
    ringBand(sur, outer, a, baseZ - 0.06, 0.72);                 // main stone ring, proud
    ringBand(surLight, gap + a * 0.34, a * 0.34, baseZ + 0.52, 0.18); // raised inner step
    ringBand(inlay, gap + a * 0.65, 0.06, baseZ + 0.62, 0.07);   // bronze inlay ring
    const jrx = w / 2 + gap + a / 2, jry = ah + gap + a / 2;     // joint groove ellipse
    const nj = isCirc ? 14 : 9;
    for (let i = 0; i < nj; i++) { // voussoir joints across the ring face
      const t = isCirc ? ((i + 0.5) / nj) * Math.PI * 2 : Math.PI * (0.07 + (0.86 * i) / (nj - 1));
      if (isArch && Math.abs(t - Math.PI / 2) < 0.16) continue;  // keystone covers the crown
      PR(surDark, cx + Math.cos(t) * jrx, springY + Math.sin(t) * jry, baseZ + 0.645, 0.045, a * 0.94, 0.05, t - Math.PI / 2);
    }
    if (isArch) {
      if (springY - y0 > 0.8) for (const t of [0.33, 0.66]) {    // leg stone joints
        PB(c.g, surDark, legX, y0 + (springY - y0) * t, baseZ + 0.62, a, 0.045, 0.06, true);
        PB(c.g, surDark, legR, y0 + (springY - y0) * t, baseZ + 0.62, a, 0.045, 0.06, true);
      }
      for (const lx of [legX, legR]) {                           // plinth + springing capital
        PB(c.g, surLight, lx - 0.08, sillTop, baseZ - 0.08, a + 0.16, a * 1.05, 0.86);
        PB(c.g, surLight, lx - 0.08, springY - a * 0.27, baseZ - 0.08, a + 0.16, a * 0.54, 0.86);
      }
    }
    // Keystone + cap + bronze centre strip, proud of the ring.
    const keyH = outer + a * 0.75, keyY = y0 + h - a * 0.2;
    PB(c.g, surLight, cx - a * 0.59, keyY, baseZ - 0.08, a * 1.18, keyH, 0.9);
    PB(c.g, sur, cx - a * 0.75, keyY + keyH - a * 0.42, baseZ - 0.1, a * 1.5, a * 0.42, 0.98);
    PB(c.g, inlay, cx - 0.028, keyY + 0.06, baseZ + 0.8, 0.056, keyH - a * 0.58, 0.06, true);
    if (!c.k.clay) for (let i = 0; i < 7; i++) {                 // LED cove arc inside the head
      const t = Math.PI * (0.18 + (0.64 * i) / 6);
      const seg = (Math.PI * Math.max(w / 2 - 0.14, ah - 0.14) * 0.64) / 6 + 0.04;
      PR(c.k.led(), cx + Math.cos(t) * (w / 2 - 0.14), springY + Math.sin(t) * Math.max(0.1, ah - 0.14),
        baseZ + 0.2, seg, 0.055, 0.06, t + Math.PI / 2);
    }
    if (isCirc) { sillHalf = w * 0.44 + a * 0.3; corbelXs = [cx - sillHalf * 0.62, cx + sillHalf * 0.62]; }
  } else {
    // Broad stone portal: legs + head proud of the wall, shadow-gap
    // reveal, raised inner step, bronze inlay, plinth/capital blocks,
    // two-tier stepped cornice, LED cove in the head shadow gap.
    const headBot = y0 + h + gap, headH = a * 0.92, headTop = headBot + headH;
    PB(c.g, sur, legX, sillTop, baseZ - 0.06, a, headBot - sillTop, 0.72);
    PB(c.g, sur, legR, sillTop, baseZ - 0.06, a, headBot - sillTop, 0.72);
    PB(c.g, sur, legX, headBot, baseZ - 0.06, w + outer * 2, headH, 0.72);
    PB(c.g, gapMat, x0 - gap, y0, baseZ - 0.04, gap, h, 0.46, true); // shadow-gap reveal
    PB(c.g, gapMat, x0 + w, y0, baseZ - 0.04, gap, h, 0.46, true);
    PB(c.g, gapMat, x0 - gap, y0 + h, baseZ - 0.04, w + gap * 2, gap, 0.3, true);
    PB(c.g, surLight, x0 - gap - a * 0.34, y0, baseZ + 0.52, a * 0.34, headBot - y0, 0.18, true); // inner step
    PB(c.g, surLight, x0 + w + gap, y0, baseZ + 0.52, a * 0.34, headBot - y0, 0.18, true);
    PB(c.g, surLight, x0 - gap - a * 0.34, headBot, baseZ + 0.52, w + gap * 2 + a * 0.68, a * 0.34, 0.18, true);
    PB(c.g, inlay, x0 - gap - a * 0.62 - 0.028, y0 + 0.04, baseZ + 0.63, 0.056, headBot - y0 - 0.08, 0.07, true); // bronze inlay
    PB(c.g, inlay, x0 + w + gap + a * 0.62 - 0.028, y0 + 0.04, baseZ + 0.63, 0.056, headBot - y0 - 0.08, 0.07, true);
    PB(c.g, inlay, legX + 0.06, headBot + headH * 0.55, baseZ + 0.63, w + outer * 2 - 0.12, 0.056, 0.07, true);
    for (const t of [0.25, 0.5, 0.75]) {                          // leg stone joints
      PB(c.g, surDark, legX, y0 + (headBot - y0) * t, baseZ + 0.62, a, 0.045, 0.06, true);
      PB(c.g, surDark, legR, y0 + (headBot - y0) * t, baseZ + 0.62, a, 0.045, 0.06, true);
    }
    for (const lx of [legX, legR]) {                             // plinth + capital blocks
      PB(c.g, surLight, lx - 0.08, sillTop, baseZ - 0.08, a + 0.16, a * 1.05, 0.86);
      PB(c.g, surLight, lx - 0.08, headBot - a * 0.55, baseZ - 0.08, a + 0.16, a * 0.55, 0.86);
    }
    // Two-tier stepped cornice (lower tier wider + prouder, bronze line).
    PB(c.g, sur, legX - a * 0.34, headTop, baseZ - 0.08, w + outer * 2 + a * 0.68, a * 0.42, 0.94);
    PB(c.g, surLight, legX - a * 0.1, headTop + a * 0.42, baseZ - 0.06, w + outer * 2 + a * 0.2, a * 0.5, 0.82);
    PB(c.g, inlay, legX - a * 0.34 + 0.08, headTop + a * 0.16, baseZ + 0.82, w + outer * 2 + a * 0.68 - 0.16, 0.05, 0.06, true);
    // LED cove: dark channel + warm strip recessed in the head gap.
    PB(c.g, gapMat, x0 + 0.06, y0 + h + gap * 0.08, baseZ + 0.14, w - 0.12, gap * 0.84, 0.16, true);
    if (!c.k.clay) PB(c.g, c.k.led(), x0 + 0.12, y0 + h + gap * 0.28, baseZ + 0.26, w - 0.24, 0.045, 0.07, true);
  }

  // Projecting sill: main slab + light cap lip + stepped apron +
  // bronze drip on the front face (all styles; chord sill if circular).
  PB(c.g, sillMat, cx - sillHalf, sillTop - a * 0.52, baseZ - 0.08, sillHalf * 2, a * 0.52, 0.98);
  PB(c.g, surLight, cx - sillHalf + 0.05, sillTop - 0.07, baseZ - 0.08, sillHalf * 2 - 0.1, 0.09, 1.04, true);
  PB(c.g, sillMat, cx - sillHalf + a * 0.32, sillTop - a * 0.86, baseZ - 0.06, sillHalf * 2 - a * 0.64, a * 0.34, 0.8);
  PB(c.g, inlay, cx - sillHalf + a * 0.28, sillTop - a * 0.52 + 0.07, baseZ + 0.86, sillHalf * 2 - a * 0.56, 0.055, 0.07, true);
  // Twin stepped corbel brackets under the sill (drop clamped to floor).
  const apronBot = sillTop - a * 0.86;
  const drop = Math.min(a * 1.3, Math.max(0, apronBot - 0.08));
  if (drop >= 0.24) for (const bx of corbelXs) {
    const steps: [number, number, number, THREE.Material][] = [
      [a * 1.55, 0.34, 0.84, sur], [a * 1.18, 0.33, 0.7, sillMat], [a * 0.82, 0.33, 0.54, sur],
    ];
    let sy = apronBot;
    for (const [sw, sf, sd, sm] of steps) {
      const sh = drop * sf;
      PB(c.g, sm, bx - sw / 2, sy - sh, baseZ - 0.06, sw, sh, sd);
      sy -= sh;
    }
  }
}
function buildWindow(c: Ctx, kind: string) {
  const { x0, y0, w, h, baseZ } = c;
  switch (kind) {
    case 'window': { // style dispatch: arch / circular / sliding / french / grill / tall-stair
      const st = c.el.style;
      if (st === 'arch') archedWindow(c, false);
      else if (st === 'circular') roundWindow(c);
      else if (st === 'sliding-2') windowUnit(c, { cols: c.divs || 2, sliding: true });
      else if (st === 'sliding-3') windowUnit(c, { cols: c.divs || 3, sliding: true });
      else if (st === 'french-casement') windowUnit(c, { cols: c.divs || 2, casement: true, muntins: true, sill: false });
      else if (st === 'safety-grill') windowUnit(c, { casement: true, grille: 'rect' });
      else if (st === 'tall-stair') windowUnit(c, { cols: c.divs || 2, rows: clamp(Math.round(h / 3), 3, 6) });
      else windowUnit(c, { casement: true, header: true });
      if (elementPremiumOn(readStoredPremium(), kind)) premiumWindowSurround(c);
      break;
    }
    case 'toilet-vent': {
      windowUnit(c, { cols: c.divs || 1, frosted: true, louverTopFrac: 0.34, ft: 0.2 });
      fineLattice(c, c.g, c.steel, x0 + 0.16, y0 + 0.16, baseZ - 0.12, w - 0.32, h * 0.5, 0.24, 'grid', 0.035, 0.05); // insect mesh
      break;
    }
    case 'box-bay-window': bayWindow(c, { angled: true }); break; // angled returns (2D)
    case 'square-bay-window': bayWindow(c, { roof: true }); break; // square returns + pitched cap
    case 'oriel-window': bayWindow(c, { angled: true, corbels: true, roof: true }); break;
    case 'corner-l-window': cornerWindow(c, false); break;
    case 'corner-window-wrap': cornerWindow(c, true); break;
    case 'staircase-glazing': case 'staircase-interior-glazing': {
      const rows = clamp(Math.round(h / 3.2), 3, 7);
      const u = windowUnit(c, { cols: c.divs || 2, rows });
      const z = c.flatRecess ? u.zBack - 0.1 : u.zBack + 0.42; // Flat: stair silhouette behind glass, flush front
      c.k.bar(c.g, c.woodDark, x0 + 0.25, y0 + 0.35, x0 + w - 0.25, y0 + h * 0.72, z, 0.16, 0.1);
      c.k.bar(c.g, c.brass, x0 + 0.25, y0 + 1.25, x0 + w - 0.25, y0 + h * 0.72 + 0.9, z + 0.05, 0.07, 0.07);
      const stepsN = clamp(Math.round(h / 0.85), 4, 12);
      for (let i = 0; i < stepsN; i++) {
        const f = i / stepsN;
        B(c, c.g, c.stone, x0 + 0.3 + f * (w - 0.9), y0 + 0.3 + f * h * 0.68, z - 0.12, Math.min(0.85, w / stepsN + 0.25), 0.11, 0.5, true);
      }
      if (kind === 'staircase-interior-glazing' && h > 9) {
        const flights = clamp(Math.round(h / 7), 2, 4), flH = (h - 0.6) / flights;
        for (let fl = 0; fl < flights; fl++) {
          const goR = fl % 2 === 0, runW = (w - 0.7) * 0.78, stepW = runW / 6, stepH = (flH * 0.82) / 6;
          for (let st = 0; st < 6; st++) {
            const sx = goR ? x0 + 0.35 + st * stepW : x0 + w - 0.35 - (st + 1) * stepW;
            B(c, c.g, c.stone, sx, y0 + 0.3 + fl * flH + st * stepH, z - 0.3, stepW + 0.04, stepH * 0.7, c.flatRecess ? 0.45 : 0.85, true);
          }
          B(c, c.g, c.stone, x0 + 0.2, y0 + 0.3 + (fl + 1) * flH - 0.28, z - 0.34, w - 0.4, 0.26, c.flatRecess ? 0.5 : 0.95, true); // landing
          if (!c.k.clay) B(c, c.g, c.k.led(), x0 + w * 0.2, y0 + 0.3 + (fl + 1) * flH - 0.36, z + 0.3, w * 0.6, 0.05, 0.06, true);
          c.k.bar(c.g, c.brass, goR ? x0 + 0.35 : x0 + w - 0.35, y0 + 1.15 + fl * flH,
            goR ? x0 + 0.35 + runW : x0 + w - 0.35 - runW, y0 + 0.3 + fl * flH + flH * 0.82 + 0.85, z + 0.25, 0.06, 0.06);
        }
      } else if (kind === 'staircase-interior-glazing')
        for (let i = 0; i < 3; i++) c.k.cyl(c.g, c.k.led(), x0 + w * (0.25 + i * 0.25), y0 + h * (0.42 + i * 0.2), z + 0.1, 0.11, 0.04);
      break;
    }
    case 'louvered-ventilator': {
      const rec = clamp(c.rec, 0, 6); // recess honoured to 72in (old cap 1.6ft)
      recessPocket(c, c.flatRecess ? baseZ - 0.44 : baseZ - rec, { sill: !c.flatRecess });
      const z = c.flatRecess ? baseZ - 0.44 : baseZ - rec + 0.1; // Flat: frame front flush
      B(c, c.g, c.dark, x0 + 0.16, y0 + 0.16, z - 0.06, w - 0.32, h - 0.32, 0.05, true); // dark interior, no see-through void
      frameRect(c, c.g, c.frame, x0, y0, z, w, h, 0.18, 0.34);
      louverBlades(c, c.g, c.frameSoft, x0 + 0.2, y0 + 0.2, z + 0.2, w - 0.4, h - 0.4);
      B(c, c.g, c.dark, x0 + w / 2 - 0.05, y0 + 0.18, z + 0.05, 0.1, h - 0.36, 0.1, true); // centre stay
      break;
    }
    case 'ventilator-block': {
      const rec = clamp(c.rec, 0, 6); // recess honoured to 72in (was fixed 0.65ft)
      recessPocket(c, c.flatRecess ? baseZ - 0.3 : baseZ - rec, { sill: !c.flatRecess });
      const z = c.flatRecess ? baseZ - 0.3 : baseZ - rec; // Flat: block front flush
      B(c, c.g, c.dark, x0 + 0.1, y0 + 0.1, z - 0.25, w - 0.2, h - 0.2, 0.06, true);
      // primary colour tints the breeze block (was dead: fixed concrete)
      const blockMat = c.primary ? c.k.mat('stone', c.primary, { repeatX: Math.max(1, w / 5), repeatY: Math.max(1, h / 5), roughness: 0.85 }) : c.concrete;
      lattice(c.k, c.g, { x0, y0, w, h, baseZ: z, depth: 0.3, kind: 'block', col: '', col2: '', accent: '' },
        blockMat, z, 0.3, 'diamond'); // breeze-block jaali, real air gaps
      break;
    }
    case 'triple-casement-window': windowUnit(c, { cols: c.divs || 3, casement: true, header: true }); break;
    case 'four-track-sliding-window': windowUnit(c, { cols: c.divs || 4, sliding: true }); break;
    case 'arched-window': archedWindow(c, false); break;
    case 'pill-arch-stone-window': archedWindow(c, true); break;
    case 'round-window': roundWindow(c); break;
    case 'slit-window': {
      // shallow reveal, NOT a deep tunnel (explicit recess still honoured)
      const rec = c.recExplicit ? c.rec : Math.min(c.rec, 0.6);
      windowUnit(c, { cols: c.divs || 1, rows: clamp(Math.round(h / 2.6), 2, 5), rec, ft: 0.16 });
      B(c, c.g, c.brass, x0 + 0.01, y0 + 0.04, c.flatRecess ? baseZ - 0.1 : baseZ - 0.04, 0.06, h - 0.08, 0.1, true); // brass inlay reveals
      B(c, c.g, c.brass, x0 + w - 0.07, y0 + 0.04, c.flatRecess ? baseZ - 0.1 : baseZ - 0.04, 0.06, h - 0.08, 0.1, true);
      break;
    }
    case 'french-window': {
      const u = windowUnit(c, { cols: c.divs || 2, casement: true, muntins: true, sill: false });
      B(c, c.g, c.stone, x0, y0, u.zBack, w, 0.11, c.flatRecess ? 0.55 : Math.max(0.3, c.rec) + 0.24); // threshold, flush when Flat
      break;
    }
    case 'stone-frame-window': case 'projected-stone-sill-window': {
      windowUnit(c, { casement: true, sill: false });
      if (kind === 'stone-frame-window') {
        // segmented stone surround INSIDE the box, flush-ish projection
        const bw = clamp(w * 0.11, 0.36, 0.62), z = baseZ - 0.1;
        const segV = clamp(Math.round(h / 1.5), 2, 6);
        const sz2 = c.flatRecess ? baseZ - 0.4 : z;
        for (const sx of [x0, x0 + w - bw]) for (let i = 0; i < segV; i++)
          B(c, c.g, i % 2 ? c.stone : c.stoneDark, sx + 0.03, y0 + (h * i) / segV + 0.03, sz2, bw - 0.06, h / segV - 0.06, 0.4);
        const segH = clamp(Math.round(w / 1.6), 2, 7);
        for (let i = 0; i < segH; i++)
          B(c, c.g, i % 2 ? c.stoneDark : c.stone, x0 + (w * i) / segH + 0.03, y0 + h - bw + 0.03, sz2, w / segH - 0.06, bw - 0.06, 0.4);
        B(c, c.g, c.stoneDark, x0 + w / 2 - 0.2, y0 + h - bw - 0.06, c.flatRecess ? baseZ - 0.38 : z + 0.05, 0.4, bw + 0.04, 0.38); // keystone
        B(c, c.g, c.stone, x0, y0, c.flatRecess ? baseZ - 0.62 : baseZ - 0.18, w, bw * 0.62, 0.62); // sill band
      } else {
        // projected stone sill ONLY: deep sill slab on corbels, slim frame
        const sillY = y0 + Math.min(0.85, h * 0.16);
        B(c, c.g, c.stone, x0, sillY, c.flatRecess ? baseZ - 1.1 : baseZ - 0.16, w, 0.2, 1.1); // deep projecting sill (flush when Flat)
        B(c, c.g, c.stoneDark, x0 + 0.05, sillY - 0.09, c.flatRecess ? baseZ - 0.12 : baseZ + 0.78, w - 0.1, 0.08, 0.12, true); // drip edge
        for (const f of [0.16, 0.84]) // corbels under the sill: height is sillY-y0, NOT absolute sillY
          B(c, c.g, c.stoneDark, x0 + w * f - 0.16, y0, c.flatRecess ? baseZ - 0.72 : baseZ - 0.1, 0.32, Math.max(0.02, sillY - y0 - 0.06), 0.72);
      }
      break;
    }
    case 'grille-window': windowUnit(c, { casement: true, grille: 'rect' }); break;
    case 'awning-window': case 'hopper-window': {
      const awning = kind === 'awning-window';
      recessPocket(c, c.flatRecess ? baseZ - 0.55 : baseZ - c.rec, { sill: !c.flatRecess });
      const zBack = c.flatRecess ? baseZ - 0.55 : baseZ - c.rec;
      frameRect(c, c.g, c.frame, x0, y0, zBack + 0.06, w, h, 0.17, 0.3);
      glassPane(c, c.g, x0 + 0.17, y0 + 0.17, zBack + 0.02, w - 0.34, h - 0.34); // interior curtain deep in reveal
      // Awning: top-hung, bottom swings OUT. Hopper: bottom-hung, top tilts IN.
      const sashH = h - 0.34;
      const tilt = awning ? (c.flatRecess ? 0 : 0.34) : Math.min(0.3, (Math.max(0.35, c.rec) * 0.75) / Math.max(1, sashH));
      const hingeY = awning ? y0 + h - 0.17 : y0 + 0.17, hingeZ = zBack + (c.flatRecess ? 0.05 : 0.34);
      const sash = new THREE.Group();
      sash.position.set(0, hingeY, hingeZ);
      sash.rotation.x = awning ? -tilt : -tilt; // -y sash -> +z out (awning); +y sash -> -z in (hopper)
      c.g.add(sash);
      const sy = awning ? -sashH : 0;
      frameRect(c, sash, c.frame, x0 + 0.17, sy, 0, w - 0.34, sashH, 0.11, 0.1);
      B(c, sash, c.railGlass, x0 + 0.28, sy + 0.11, 0.02, w - 0.56, sashH - 0.22, 0.04, true);
      mullionsV(c, sash, c.frame, x0 + 0.28, sy + 0.11, 0.02, w - 0.56, sashH - 0.22, c.divs || 2, 0.09, 0.08);
      lever(c, sash, x0 + w / 2, awning ? sy + 0.45 : sy + sashH - 0.75, 0.12, 1);
      // friction stays ATTACHED frame->sash (3D tubes to the sash edge point)
      const freeY = awning ? hingeY - Math.cos(tilt) * sashH * 0.82 : hingeY + Math.cos(tilt) * sashH * 0.82;
      const freeZ = awning ? hingeZ + Math.sin(tilt) * sashH * 0.82 : hingeZ - Math.sin(tilt) * sashH * 0.82;
      for (const sx of [x0 + 0.24, x0 + w - 0.24])
        tubeBetween(c, c.g, c.steel, sx, awning ? y0 + h * 0.5 : y0 + h * 0.5, zBack + 0.3, sx, freeY, freeZ, 0.032);
      break;
    }
    case 'fixed-picture-window': {
      windowUnit(c, { cols: c.divs || 1, ft: 0.11 });
      B(c, c.g, c.dark, x0 + 0.03, y0 + 0.03, c.flatRecess ? baseZ - 0.1 : baseZ - 0.06, w - 0.06, 0.07, 0.1, true); // shadow gap
      break;
    }
    case 'casement-transom-window': windowUnit(c, { casement: true, transomFrac: 0.26, header: true }); break;
    case 'ribbon-strip-window': case 'clerestory-window': {
      windowUnit(c, { cols: c.divs || clamp(Math.round(w / 2.6), 3, 6), ft: 0.13, sill: false });
      B(c, c.g, c.concrete, x0, y0 + h - 0.2, c.flatRecess ? baseZ - 0.42 : baseZ - 0.08, w, 0.2, 0.42); // header band
      B(c, c.g, c.concrete, x0, y0, c.flatRecess ? baseZ - 0.42 : baseZ - 0.08, w, 0.2, 0.42);           // sill band
      if (kind === 'clerestory-window') { // operable vent handles, NO invented fins
        const n = c.divs || clamp(Math.round(w / 2.6), 3, 6);
        for (let i = 0; i < n; i++)
          B(c, c.g, c.dark, x0 + ((i + 0.5) * w) / n - 0.16, y0 + 0.3, Math.min(c.flatRecess ? baseZ - 0.06 : baseZ + 0.02, baseZ - c.rec + 0.42), 0.32, 0.06, 0.06, true);
      }
      break;
    }
    case 'tilt-and-turn-window': {
      const u = windowUnit(c, { cols: 1 });
      // sash genuinely TILTED: bottom-hung, top leaning in, stays attached
      const sashW = w - 0.6, sashH = h - 0.62;
      const tilt = Math.min(0.26, (Math.max(0.4, c.rec) * 0.8) / Math.max(1, sashH));
      const hingeY = y0 + 0.26, hingeZ = u.zBack + (c.flatRecess ? 0.2 : 0.44);
      const sash = new THREE.Group();
      sash.position.set(0, hingeY, hingeZ); sash.rotation.x = -tilt; c.g.add(sash);
      frameRect(c, sash, c.frameSoft, x0 + 0.3, 0, 0, sashW, sashH, 0.1, 0.09);
      B(c, sash, c.railGlass, x0 + 0.4, 0.1, 0.02, sashW - 0.2, sashH - 0.2, 0.04, true);
      mullionsV(c, sash, c.frameSoft, x0 + 0.4, 0.1, 0.02, sashW - 0.2, sashH - 0.2, c.divs || 1, 0.08, 0.07);
      lever(c, sash, x0 + w - 0.58, sashH * 0.48, 0.12, -1);
      hinges(c, c.g, x0 + 0.34, y0 + 0.3, hingeZ + 0.04, sashH - 0.4, 3);
      const topY = hingeY + Math.cos(tilt) * sashH * 0.9, topZ = hingeZ - Math.sin(tilt) * sashH * 0.9;
      for (const sx of [x0 + 0.34, x0 + w - 0.34])
        tubeBetween(c, c.g, c.steel, sx, y0 + h - 0.34, u.zBack + 0.36, sx, topY, topZ, 0.03); // tilt stays
      break;
    }
    case 'skylight-window': {
      // curb + sloped glazed lid + triangular side cheeks, inside the box
      const dep = projFt(c, 1.4, 3.2);
      B(c, c.g, c.concrete, x0, y0, baseZ - 0.3, w, 0.42, dep);
      for (const sx of [x0, x0 + w - 0.16]) { // side cheeks closing the slope
        const tri = new THREE.Shape();
        tri.moveTo(0, 0); tri.lineTo(dep, 0); tri.lineTo(dep, Math.max(0.4, h - 0.5)); tri.closePath();
        const cheek = new THREE.Group(); cheek.position.set(sx, y0 + 0.4, baseZ - 0.3 + dep); cheek.rotation.y = Math.PI / 2; c.g.add(cheek);
        c.k.extrude(cheek, c.wall, tri, 0, 0, 0, 0.16);
      }
      const lid = new THREE.Group();
      lid.position.set(0, y0 + 0.42, baseZ - 0.3 + dep); lid.rotation.x = -Math.atan2(dep, Math.max(0.6, h - 0.5));
      c.g.add(lid);
      const len = Math.hypot(Math.max(0.6, h - 0.5), dep);
      frameRect(c, lid, c.frame, x0 + 0.08, 0, 0, w - 0.16, len, 0.14, 0.12);
      B(c, lid, c.railGlass, x0 + 0.22, 0.14, 0.03, w - 0.44, len - 0.28, 0.04, true);
      mullionsV(c, lid, c.frame, x0 + 0.22, 0.14, 0.03, w - 0.44, len - 0.28, c.divs || 3, 0.1, 0.09);
      mullionsH(c, lid, c.frame, x0 + 0.22, 0.14, 0.03, w - 0.44, len - 0.28, 2, 0.1, 0.09);
      B(c, c.g, c.frame, x0 + 0.08, y0 + h - 0.18, baseZ - 0.42, w - 0.16, 0.16, 0.3); // head flashing
      backWallPanel(c, x0, y0, w, h, baseZ - 0.46, x0 + w * 0.2, y0 + h * 0.2, w * 0.6, h * 0.6); // interior closure
      break;
    }
    case 'louvered-top-window': windowUnit(c, { casement: true, louverTopFrac: 0.3 }); break;
    case 'deep-reveal-window': {
      const rec = c.recExplicit ? c.rec : clamp(clampRevealDepthInches(c.el.revealDepthInches ?? 12) * IN + 0.55, 0.9, 2.2);
      windowUnit(c, { casement: true, rec: c.flatRecess ? undefined : rec }); // Flat wins over reveal depth
      for (const sx of [x0 + 0.02, x0 + w - 0.16])
        B(c, c.g, c.wood, sx, y0 + 0.1, baseZ - rec, 0.14, h - 0.24, rec, true);
      B(c, c.g, c.k.led(), x0 + 0.18, y0 + h - 0.24, c.flatRecess ? baseZ - 0.16 : baseZ - rec + 0.1, w - 0.36, 0.05, 0.06, true);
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
  const mat = o.leafMat ?? c.leaf;
  if (o.glazed !== undefined) {
    // v17.83 true stile-and-rail leaf: NO solid slab behind the glass.
    // Stiles, top/mid/bottom rails and a raised lower panel carry real
    // see-through glazing with muntins and a glazing bead.
    const gh = h * o.glazed, gy = y + h - gh - 0.22;
    const st = Math.min(0.34, Math.max(0.18, w * 0.14)); // stile width
    B(c, c.g, mat, x, y, z, st, h, 0.2); // hinge stile
    B(c, c.g, mat, x + w - st, y, z, st, h, 0.2); // lock stile
    B(c, c.g, mat, x + st, y + h - 0.3, z, w - st * 2, 0.3, 0.2); // top rail
    B(c, c.g, mat, x + st, gy - 0.3, z, w - st * 2, 0.34, 0.2); // mid/lock rail
    B(c, c.g, mat, x + st, y, z, w - st * 2, 0.42, 0.2); // bottom rail
    // raised lower panel between rails (recessed field + bead)
    const py0 = y + 0.42, py1 = gy - 0.3;
    if (py1 - py0 > 0.3) {
      B(c, c.g, mat, x + st + 0.06, py0 + 0.06, z + 0.03, w - st * 2 - 0.12, py1 - py0 - 0.12, 0.1);
      leafPanels(c, c.g, c.leafDark, x + st + 0.02, py0 + 0.02, z + 0.13, w - st * 2 - 0.04, py1 - py0 - 0.04, 1, 1);
    }
    frameRect(c, c.g, c.leafDark, x + st - 0.04, gy - 0.02, z + 0.12, w - st * 2 + 0.08, gh + 0.06, 0.09, 0.1); // glazing bead
    glassPane(c, c.g, x + st + 0.03, gy + 0.04, z + 0.07, w - st * 2 - 0.06, gh - 0.04);
    mullionsV(c, c.g, c.leafDark, x + st + 0.03, gy + 0.04, z + 0.12, w - st * 2 - 0.06, gh - 0.04, 2, 0.07, 0.08);
    mullionsH(c, c.g, c.leafDark, x + st + 0.03, gy + 0.04, z + 0.12, w - st * 2 - 0.06, gh - 0.04, 3, 0.07, 0.08);
  } else {
    B(c, c.g, mat, x, y, z, w, h, 0.18);
    if (o.panels) {
      leafPanels(c, c.g, c.leafDark, x + 0.08, y + 0.12, z + 0.18, w - 0.16, h - 0.3, o.panels[0], o.panels[1]);
    }
  }
  if (o.kick !== false) B(c, c.g, c.brass, x + 0.12, y + 0.07, z + 0.19, w - 0.24, 0.34, 0.03, true); // kick plate
}

/** Door frame + recess + flush threshold; returns inner opening + leaf z.
 *  Recess honoured 0..72in, explicit projection pushes the unit out,
 *  frame has NO bottom rail (no trip rail), surround inside the bbox. */
function doorOpening(c: Ctx, o: { rec?: number; surround?: boolean; yOff?: number; hOverride?: number } = {}) {
  const { x0, baseZ } = c;
  const y0 = c.y0 + (o.yOff ?? 0), h = o.hOverride ?? c.h, w = c.w;
  const projecting = c.projExplicit && c.proj > 0.04;
  // Recess 0 'Flat': opening sunk 0.55ft so frame/leaf/handles/surround all
  // end flush at the wall face — nothing protrudes past baseZ.
  const flat = c.flatRecess && !projecting;
  const rec = flat ? 0.55 : (o.rec ?? c.rec);
  const zBack = projecting ? baseZ + c.proj - 0.3 : baseZ - rec;
  if (!projecting && rec >= 0.06) {
    // recess jambs/soffit for this opening (wall colour)
    B(c, c.g, rec >= 1.1 ? c.wood : c.wall, x0, y0 + h - 0.12, zBack, w, 0.12, rec);
    B(c, c.g, c.wall, x0, y0, zBack, 0.12, h - 0.12, rec);
    B(c, c.g, c.wall, x0 + w - 0.12, y0, zBack, 0.12, h - 0.12, rec);
    if (rec >= 1.1 && w >= 2.6) for (let i = 0; i < 2; i++)
      c.k.cyl(c.g, c.k.led(), x0 + (w * (i + 0.5)) / 2, y0 + h - 0.17, zBack + rec * 0.55, 0.15, 0.045);
  }
  if (projecting) { // cheek returns carrying the projected door unit
    B(c, c.g, c.wall, x0, y0, baseZ - 0.02, 0.16, h, c.proj - 0.08);
    B(c, c.g, c.wall, x0 + w - 0.16, y0, baseZ - 0.02, 0.16, h, c.proj - 0.08);
    B(c, c.g, c.wall, x0, y0 + h - 0.16, baseZ - 0.02, w, 0.16, c.proj - 0.08);
  }
  B(c, c.g, c.stone, x0, y0, Math.min(zBack, baseZ) - 0.02, w, 0.05, flat ? 0.57 : Math.abs(zBack - baseZ) + 0.34); // flush threshold strip
  const ft = 0.2;
  frameRectOpen(c, c.g, c.leafDark, x0, y0, zBack + 0.04, w, h, ft, 0.34);
  if (o.surround) { // stone architrave inside the bbox + LED wash (flush when Flat)
    B(c, c.g, c.stone, x0, y0, flat ? baseZ - 0.4 : baseZ - 0.1, 0.3, h, 0.4);
    B(c, c.g, c.stone, x0 + w - 0.3, y0, flat ? baseZ - 0.4 : baseZ - 0.1, 0.3, h, 0.4);
    B(c, c.g, c.stone, x0, y0 + h - 0.34, flat ? baseZ - 0.46 : baseZ - 0.12, w, 0.34, 0.46);
    B(c, c.g, c.k.led(), x0 + 0.3, y0 + h - 0.42, flat ? baseZ - 0.06 : baseZ + 0.2, w - 0.6, 0.05, 0.06, true);
  }
  const z = projecting ? zBack + 0.04 : Math.min(zBack + 0.12, baseZ - 0.16);
  return { ix: x0 + ft, iy: y0 + 0.02, iw: w - ft * 2, ih: h - ft - 0.02, z, zBack };
}

/** Arched door leaf + surround + wall spandrel (arched-top/double, door style 'arched'). */
function archedDoor(c: Ctx, dbl: boolean) {
  const { x0, y0, w, h, baseZ } = c;
  const flat = c.flatRecess;
  recessPocket(c, flat ? baseZ - 0.55 : baseZ - c.rec, { sill: false });
  const z = flat ? baseZ - 0.55 : baseZ - c.rec + 0.05;
  spandrel(c, x0, y0, z - 0.04, w, h,
    archShape(w - 0.2, h - 0.1).getPoints(40).map((p) => new THREE.Vector2(p.x + 0.1, p.y)));
  B(c, c.g, c.stone, x0, y0, z, w, 0.05, flat ? 0.55 : Math.max(0.3, c.rec) + 0.34); // flush threshold
  archRing(c, c.stone, x0, y0, flat ? baseZ - 0.44 : baseZ - 0.14, w, h, 0.3, 0.44); // stone arch surround
  archRing(c, c.leafDark, x0 + 0.26, y0, z, w - 0.52, h - 0.26, 0.16, 0.34);
  c.k.extrude(c.g, c.leaf, archShape(w - 0.84, h - 0.42), x0 + 0.42, y0, z + 0.1, 0.18);
  c.k.extrude(c.g, c.leafDark, archShape(w - 1.35, h - 0.95), x0 + 0.675, y0 + 0.28, z + 0.28, 0.06);
  c.k.extrude(c.g, c.leaf, archShape(w - 1.65, h - 1.25), x0 + 0.825, y0 + 0.42, z + 0.32, 0.05);
  // divisions = leaf count 1..6 (explicit 1 = single even on double kind)
  const leaves = c.divs || (dbl ? 2 : 1), leafW = (w - 0.84) / leaves;
  if (leaves > 1) {
    const ah = archHOf(w - 0.84, h - 0.42), springY = y0 + (h - 0.42) - ah;
    for (let i = 1; i < leaves; i++) { // meeting stiles clipped to the arch
      const bx = x0 + 0.42 + leafW * i, f = (bx - (x0 + w / 2)) / Math.max(0.2, w / 2 - 0.42);
      const topY = springY + ah * Math.sqrt(Math.max(0, 1 - f * f)) - 0.08;
      B(c, c.g, c.dark, bx - 0.035, y0, z + 0.3, 0.07, Math.max(0.4, topY - y0), 0.05, true);
    }
    for (let sd = 0; sd < leaves; sd++) { // one pull per leaf, toward centre
      const lx = x0 + 0.42 + sd * leafW, off = Math.min(0.38, leafW * 0.3);
      handleV(c, c.g, sd < leaves / 2 ? lx + leafW - off : lx + off, y0 + h * 0.34, z + 0.3, 1.6);
    }
    hinges(c, c.g, x0 + 0.55, y0 + 0.4, z + 0.3, h * 0.55);
    hinges(c, c.g, x0 + w - 0.55, y0 + 0.4, z + 0.3, h * 0.55);
  } else {
    lever(c, c.g, x0 + w - 0.85, y0 + Math.min(3.05, h * 0.42), flat ? z + 0.3 : z + 0.38, -1);
    hinges(c, c.g, x0 + 0.55, y0 + 0.4, z + 0.3, h * 0.55);
  }
  B(c, c.g, c.stoneDark, x0 + w / 2 - 0.19, y0 + h - 0.62, flat ? baseZ - 0.24 : baseZ + 0.1, 0.38, 0.6, 0.24); // keystone
}

/** Entrance steps INSIDE the element width, solid treads descending +z. */
function steps(c: Ctx, x: number, yTop: number, zFront: number, w: number, n = 3) {
  const rise = Math.min(0.52, Math.max(0.2, (yTop - c.y0) / n));
  for (let i = 0; i < n; i++) {
    const sy = yTop - (i + 1) * rise;
    B(c, c.g, c.stone, x, Math.max(c.y0, sy), zFront + i * 0.92, w, rise, 1.0);
    B(c, c.g, c.k.led(), x + 0.15, Math.max(c.y0 + 0.05, sy + rise - 0.16), zFront + i * 0.92 + 0.96, w - 0.3, 0.05, 0.05, true); // nosing LED
  }
  for (const sx of [x, x + w - 0.26]) // cheek walls inside the width
    B(c, c.g, c.stoneDark, sx, c.y0, zFront - 0.05, 0.26, Math.max(0.3, yTop - c.y0), n * 0.92 + 0.3);
}

function buildDoor(c: Ctx, kind: string) {
  const { x0, y0, w, h, baseZ } = c;
  switch (kind) {
    case 'door': { // style dispatch: double / pivot / arched / glass-slider / standard
      const st = c.el.style;
      if (st === 'arched') { archedDoor(c, false); break; } // divisions = leaves inside
      if (st === 'glass-slider') { buildDoor(c, 'balcony-glass-slider'); break; }
      const o = doorOpening(c, { surround: true });
      if (st === 'pivot') {
        B(c, c.g, c.leaf, o.ix + 0.06, o.iy + 0.05, o.z + 0.06, o.iw - 0.12, o.ih - 0.1, 0.2);
        // divisions = vertical leaf panels (1 = plain single leaf)
        const panels = c.divs || 1;
        for (let i = 1; i < panels; i++)
          B(c, c.g, c.leafDark, o.ix + (o.iw * i) / panels - 0.03, o.iy + 0.3, o.z + 0.27, 0.06, o.ih - 0.6, 0.03, true);
        const px = o.ix + o.iw * 0.2; // pivot on the LEFT, handle right
        c.k.cyl(c.g, c.steel, px, o.iy + o.ih - 0.02, o.z + 0.16, 0.08, 0.34);
        c.k.cyl(c.g, c.steel, px, o.iy - 0.04, o.z + 0.16, 0.08, 0.34);
        B(c, c.g, c.dark, px - 0.03, o.iy, o.z + 0.27, 0.06, o.ih, 0.03, true);
        handleV(c, c.g, o.ix + o.iw - 0.5, o.iy + o.ih * 0.3, o.z + (c.flatRecess ? 0.18 : 0.26), 2.6);
      } else {
        // standard (default 1 leaf) / double (default 2): divisions = leaves
        // 1..6, explicit divisions=1 is a single leaf even for 'double'.
        const leaves = c.divs || (st === 'double' ? 2 : 1), leafW = o.iw / leaves;
        for (let sd = 0; sd < leaves; sd++) {
          const lx = o.ix + sd * leafW;
          doorLeaf(c, lx, o.iy, o.z, leafW - 0.03, o.ih, { panels: [1, 3] });
          if (leaves === 1) {
            lever(c, c.g, o.ix + o.iw - 0.42, o.iy + Math.min(3.1, o.ih * 0.45), o.z + 0.24, -1);
            hinges(c, c.g, o.ix + 0.05, o.iy + 0.3, o.z + 0.2, o.ih - 0.6);
            c.k.sphere(c.g, c.brass, o.ix + o.iw / 2, o.iy + o.ih * 0.72, o.z + 0.24, 0.06); // peephole
          } else {
            const off = Math.min(0.32, leafW * 0.3);
            handleV(c, c.g, sd < leaves / 2 ? lx + leafW - off : lx + off, o.iy + o.ih * 0.34, o.z + 0.2, 1.7);
            if (sd === 0) hinges(c, c.g, o.ix + 0.05, o.iy + 0.3, o.z + 0.2, o.ih - 0.6);
            if (sd === leaves - 1) hinges(c, c.g, o.ix + o.iw - 0.05, o.iy + 0.3, o.z + 0.2, o.ih - 0.6);
          }
        }
      }
      B(c, c.g, c.brass, x0 + w - 0.62, y0 + h * 0.58, c.flatRecess ? baseZ - 0.05 : baseZ + 0.16, 0.34, 0.5, 0.05, true); // number plate
      break;
    }
    case 'six-panel-door': {
      const o = doorOpening(c);
      doorLeaf(c, o.ix, o.iy, o.z, o.iw, o.ih, { panels: [2, 3] });
      c.k.sphere(c.g, c.brass, o.ix + o.iw - 0.4, o.iy + Math.min(3.05, o.ih * 0.45), o.z + (c.flatRecess ? 0.25 : 0.34), 0.13); // knob
      hinges(c, c.g, o.ix + 0.05, o.iy + 0.3, o.z + 0.2, o.ih - 0.6);
      break;
    }
    case 'royal-teak-door': case 'carved-teak-door': {
      // SINGLE leaf by default (2D identity); divisions = leaves 1..6.
      const o = doorOpening(c, { surround: true });
      const leaves = c.divs || 1, leafW = o.iw / leaves;
      for (let sd = 0; sd < leaves; sd++) {
        const lx = o.ix + sd * leafW;
        doorLeaf(c, lx, o.iy, o.z, leafW - 0.03, o.ih, { panels: [1, 2] });
        if (kind === 'carved-teak-door') { // carved ARCHED panel on the leaf
          const pw = leafW * 0.62, ph = o.ih * 0.52;
          c.k.extrude(c.g, c.leafDark, archShape(pw, ph), lx + (leafW - pw) / 2, o.iy + o.ih * 0.4, o.z + 0.19, 0.07);
          c.k.extrude(c.g, c.leaf, archShape(pw - 0.3, ph - 0.3), lx + (leafW - pw) / 2 + 0.15, o.iy + o.ih * 0.4 + 0.15, o.z + 0.25, 0.05);
          const cx = lx + leafW / 2, cy = o.iy + o.ih * 0.66;
          const ring = new THREE.Shape(); ring.absarc(0, 0, Math.min(0.5, leafW * 0.24), 0, Math.PI * 2, false);
          const hole = new THREE.Path(); hole.absarc(0, 0, Math.min(0.5, leafW * 0.24) - 0.12, 0, Math.PI * 2, true); ring.holes.push(hole);
          c.k.extrude(c.g, c.leafDark, ring, cx, cy, o.z + 0.3, 0.08);
          c.k.sphere(c.g, c.brass, cx, cy, o.z + (c.flatRecess ? 0.28 : 0.4), 0.12);
          if (leafW > 0.85) fineLattice(c, c.g, c.leafDark, lx + 0.3, o.iy + 0.55, o.z + 0.2, leafW - 0.6, o.ih * 0.22, clamp(leafW / 5, 0.26, 0.42), 'diamond', 0.05, 0.06);
        }
        for (let i = 0; i < 7; i++) // brass stud rows
          c.k.sphere(c.g, c.brass, lx + leafW * 0.16, o.iy + 0.7 + (i * (o.ih - 1.4)) / 6, o.z + 0.3, 0.06);
        handleV(c, c.g, leaves === 1 ? lx + leafW - 0.42 : lx + (sd < leaves / 2 ? leafW - Math.min(0.34, leafW * 0.3) : Math.min(0.34, leafW * 0.3)), o.iy + o.ih * 0.36, o.z + 0.2, 1.7);
      }
      break;
    }
    case 'double-foyer-entrance': {
      // sidelights + double leaves + glazed transom, all inside the opening
      const o = doorOpening(c, { surround: true });
      const transomH = Math.min(1.5, o.ih * 0.18), leafH = o.ih - transomH - 0.16;
      const sideW = Math.min(1.05, o.iw * 0.16), leafZone = o.iw - sideW * 2 - 0.2;
      const leaves = c.divs || 2, leafW = leafZone / leaves;
      for (const sd of [0, 1]) {
        const sx = sd === 0 ? o.ix : o.ix + o.iw - sideW;
        frameRectOpen(c, c.g, c.leafDark, sx, o.iy, o.z, sideW, leafH, 0.11, 0.16);
        glassPane(c, c.g, sx + 0.11, o.iy + 0.05, o.z + 0.06, sideW - 0.22, leafH - 0.16);
        mullionsH(c, c.g, c.leafDark, sx + 0.11, o.iy + 0.05, o.z + 0.08, sideW - 0.22, leafH - 0.16, 4, 0.08, 0.08);
      }
      for (let sd = 0; sd < leaves; sd++) {
        const lx = o.ix + sideW + 0.1 + sd * leafW;
        doorLeaf(c, lx, o.iy, o.z, leafW - 0.03, leafH, { glazed: 0.6 });
        handleV(c, c.g, lx + (sd < leaves / 2 ? leafW - 0.3 : 0.3), o.iy + leafH * 0.34, o.z + 0.2, 2.0);
      }
      const ty = o.iy + leafH + 0.04; // transom
      B(c, c.g, c.leafDark, o.ix, ty, o.z + 0.02, o.iw, 0.14, 0.2, true);
      frameRect(c, c.g, c.leafDark, o.ix, ty + 0.14, o.z, o.iw, transomH - 0.14, 0.11, 0.16);
      glassPane(c, c.g, o.ix + 0.11, ty + 0.25, o.z + 0.06, o.iw - 0.22, transomH - 0.36);
      mullionsV(c, c.g, c.leafDark, o.ix + 0.11, ty + 0.25, o.z + 0.08, o.iw - 0.22, transomH - 0.36, Math.max(2, leaves + 1), 0.08, 0.08);
      // v17.64 entrance composition (2D): dark canopy slab over the door
      // with wood soffit underside + downlight discs, wood jamb panels,
      // stone steps with planters at the threshold.
      if (!c.flatRecess) {
        const canY = y0 + h - 0.42, canD = clamp(c.projExplicit ? c.proj : 2.6, 1.2, 4.5);
        B(c, c.g, c.dark, x0 - 0.12, canY, baseZ - 0.1, w + 0.24, 0.42, canD); // canopy slab/fascia
        B(c, c.g, c.wood, x0 - 0.04, canY - 0.1, baseZ - 0.02, w + 0.08, 0.1, canD - 0.16, true); // wood soffit
        const grooves = clamp(Math.round(w / 0.55), 3, 24);
        for (let i = 1; i < grooves; i++)
          B(c, c.g, c.woodDark, x0 + (w * i) / grooves - 0.02, canY - 0.135, baseZ, 0.04, 0.035, canD - 0.2, true);
        const dn = clamp(Math.round(w / 2.8), 2, 5);
        for (let i = 0; i < dn; i++) {
          c.k.cyl(c.g, c.dark, x0 + (w * (i + 0.5)) / dn, canY - 0.16, baseZ + canD * 0.55, 0.18, 0.04);
          c.k.cyl(c.g, c.k.led(), x0 + (w * (i + 0.5)) / dn, canY - 0.17, baseZ + canD * 0.55, 0.135, 0.045);
        }
        for (const sx of [x0 + 0.02, x0 + w - 0.34]) { // horizontal wood jamb panels
          B(c, c.g, c.wood, sx, y0 + 0.5, baseZ - 0.04, 0.32, h - 1.1, 0.14, true);
          for (let i = 1; i < 8; i++)
            B(c, c.g, c.woodDark, sx, y0 + 0.5 + ((h - 1.1) * i) / 8, baseZ + 0.09, 0.32, 0.035, 0.03, true);
        }
        steps(c, x0 + w * 0.14, y0 + 0.52, baseZ + 0.1, w * 0.72, 2);
        planter(c, x0 + 0.08, y0, baseZ + 0.55, Math.min(1.7, w * 0.2), 0.8, 1201, 0.75);
        planter(c, x0 + w - Math.min(1.7, w * 0.2) - 0.08, y0, baseZ + 0.55, Math.min(1.7, w * 0.2), 0.8, 1217, 0.75);
      }
      break;
    }
    case 'balcony-glass-slider': {
      const o = doorOpening(c);
      const cols = c.divs || 3, pw = o.iw / cols;
      glassPane(c, c.g, o.ix, o.iy, o.z + 0.06, o.iw, o.ih);
      for (let i = 0; i < cols; i++) {
        const sz = o.z + 0.1 + (i % 2) * 0.14;
        frameRectOpen(c, c.g, c.frame, o.ix + i * pw, o.iy, sz, pw, o.ih, 0.11, 0.1);
        B(c, c.g, c.dark, o.ix + (i + 1) * pw - 0.2, o.iy + o.ih * 0.44, sz + (c.flatRecess ? 0.05 : 0.12), 0.08, 0.8, 0.05, true);
      }
      B(c, c.g, c.dark, o.ix, o.iy, o.z + 0.04, o.iw, 0.035, c.flatRecess ? 0.3 : 0.42, true); // flush floor track
      break;
    }
    case 'glass-panel-door': case 'glass-pivot-door': {
      const o = doorOpening(c);
      const pivot = kind === 'glass-pivot-door';
      const kickH = pivot ? 0.12 : Math.min(1.05, o.ih * 0.16); // solid kick panel on glass-panel door
      B(c, c.g, c.railGlass, o.ix + 0.06, o.iy + kickH, o.z + 0.08, o.iw - 0.12, o.ih - kickH - 0.12, 0.06, true);
      if (!pivot) {
        B(c, c.g, c.leaf, o.ix + 0.06, o.iy, o.z + 0.04, o.iw - 0.12, kickH, 0.14); // kick panel
        B(c, c.g, c.brass, o.ix + 0.14, o.iy + 0.08, o.z + 0.19, o.iw - 0.28, kickH - 0.2, 0.03, true);
        mullionsV(c, c.g, c.frame, o.ix + 0.06, o.iy + kickH, o.z + 0.1, o.iw - 0.12, o.ih - kickH - 0.12, c.divs || 1, 0.08, 0.08);
      }
      frameRectOpen(c, c.g, c.frame, o.ix, o.iy, o.z + 0.04, o.iw, o.ih, 0.12, 0.14);
      for (const fy of [0.12, o.ih - 0.5]) for (const fx of [pivot ? 0.12 : 0.12, o.iw - 0.44])
        B(c, c.g, c.steel, o.ix + fx, o.iy + fy, o.z + 0.02, 0.32, 0.38, 0.16, true); // patch fittings
      if (pivot) { // pivot pins on the LEFT, handle right (not mirrored)
        const px = o.ix + o.iw * 0.18;
        c.k.cyl(c.g, c.steel, px, o.iy + o.ih - 0.05, o.z + 0.12, 0.07, 0.3);
        c.k.cyl(c.g, c.steel, px, o.iy - 0.02, o.z + 0.12, 0.07, 0.3);
        B(c, c.g, c.dark, px - 0.03, o.iy, o.z + 0.02, 0.06, o.ih, 0.05, true);
      }
      handleV(c, c.g, o.ix + (pivot ? o.iw - 0.45 : o.iw - 0.45), o.iy + o.ih * 0.34, o.z + 0.16, 1.9, c.steel);
      break;
    }
    case 'french-door': {
      const o = doorOpening(c, { surround: true });
      const leaves = c.divs || 2, leafW = o.iw / leaves;
      for (let sd = 0; sd < leaves; sd++) {
        doorLeaf(c, o.ix + sd * leafW, o.iy, o.z, leafW - 0.03, o.ih, { glazed: 0.78 });
        lever(c, c.g, o.ix + sd * leafW + (sd < leaves / 2 ? leafW - 0.34 : 0.34), o.iy + Math.min(3.05, o.ih * 0.45), o.z + 0.24, sd < leaves / 2 ? -1 : 1);
      }
      break;
    }
    case 'door-with-sidelights': {
      const o = doorOpening(c, { surround: true });
      const sideW = Math.min(1.15, o.iw * 0.2), leafZone = o.iw - sideW * 2 - 0.24;
      for (const sd of [0, 1]) {
        const sx = sd === 0 ? o.ix : o.ix + o.iw - sideW;
        frameRectOpen(c, c.g, c.leafDark, sx, o.iy, o.z, sideW, o.ih, 0.11, 0.16);
        glassPane(c, c.g, sx + 0.11, o.iy + 0.05, o.z + 0.06, sideW - 0.22, o.ih - 0.16);
        mullionsH(c, c.g, c.leafDark, sx + 0.11, o.iy + 0.05, o.z + 0.08, sideW - 0.22, o.ih - 0.16, 4, 0.08, 0.08);
      }
      const leaves = c.divs || 1, leafW = leafZone / leaves; // divisions = leaves between sidelights
      for (let sd = 0; sd < leaves; sd++) {
        const lx = o.ix + sideW + 0.12 + sd * leafW;
        doorLeaf(c, lx, o.iy, o.z, leafW - 0.03, o.ih, { panels: [1, 3] });
        const off = Math.min(0.32, leafW * 0.3);
        handleV(c, c.g, leaves === 1 ? lx + leafW - 0.1 : sd < leaves / 2 ? lx + leafW - off : lx + off, o.iy + o.ih * 0.36, o.z + 0.2, 1.6);
      }
      break;
    }
    case 'door-with-steps': {
      // solid leaf raised on steps that live INSIDE the element box
      const stepH = Math.min(1.56, h * 0.2);
      const o = doorOpening(c, { surround: true, yOff: stepH, hOverride: h - stepH });
      const leaves = c.divs || 1, leafW = o.iw / leaves; // divisions = solid leaves
      for (let sd = 0; sd < leaves; sd++) {
        const lx = o.ix + sd * leafW;
        doorLeaf(c, lx, o.iy, o.z, leafW - 0.03, o.ih, { panels: [1, 3] }); // solid, not glazed
        if (leaves === 1) lever(c, c.g, o.ix + o.iw - 0.42, o.iy + Math.min(3.1, o.ih * 0.45), o.z + 0.24, -1);
        else {
          const off = Math.min(0.32, leafW * 0.3);
          handleV(c, c.g, sd < leaves / 2 ? lx + leafW - off : lx + off, o.iy + o.ih * 0.36, o.z + 0.2, 1.6);
        }
      }
      steps(c, x0 + 0.15, y0 + stepH, baseZ + 0.12, w - 0.3, 3);
      break;
    }
    case 'rolling-shutter': {
      const z = c.flatRecess ? baseZ - 0.7 : baseZ - 0.25;
      for (const sx of [x0, x0 + w - 0.3]) B(c, c.g, c.frame, sx, y0, z, 0.3, h, 0.42); // guides
      hCyl(c, c.g, c.frameSoft, x0 + w / 2, y0 + h - 0.42, z + 0.2, 0.42, w - 0.2);     // drum housing
      B(c, c.g, c.frame, x0, y0 + h - 0.86, z + 0.02, w, 0.14, 0.5);                     // pelmet
      const slats = clamp(Math.round((h - 1) / 0.42), 4, 22);
      const shutterMat = c.k.mat('metal', c.primary || '#8E979F', { roughness: 0.42, metalness: 0.75 });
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
      const z = c.flatRecess ? baseZ - 0.6 : baseZ - 0.2;
      frameRectOpen(c, c.g, c.frame, x0, y0, z, w, h, 0.24, 0.4);
      const sections = 4, cols = c.divs || clamp(Math.round(w / 2.6), 2, 5);
      const panelMat = c.k.mat('metal', c.primary || '#5B636C', { roughness: 0.5, metalness: 0.6 });
      for (let sI = 0; sI < sections; sI++) {
        const sy = y0 + 0.1 + ((h - 0.34) * sI) / sections, sh = (h - 0.34) / sections;
        B(c, c.g, panelMat, x0 + 0.24, sy, z + 0.12, w - 0.48, sh - 0.07, 0.14);
        for (let cI = 0; cI < cols; cI++) {
          const px = x0 + 0.24 + ((w - 0.48) * cI) / cols;
          if (sI === sections - 1) {
            frameRect(c, c.g, c.frame, px + 0.18, sy + sh * 0.22, z + 0.26, (w - 0.48) / cols - 0.36, sh * 0.56, 0.08, 0.06);
            B(c, c.g, c.frost, px + 0.26, sy + sh * 0.3, z + 0.28, (w - 0.48) / cols - 0.52, sh * 0.4, 0.04, true);
          } else frameRect(c, c.g, c.frameSoft, px + 0.16, sy + 0.14, z + 0.26, (w - 0.48) / cols - 0.32, sh - 0.35, 0.07, 0.05);
        }
        B(c, c.g, c.dark, x0 + 0.24, sy + sh - 0.06, z + 0.2, w - 0.48, 0.045, 0.05, true); // section joint
      }
      B(c, c.g, c.dark, x0 + w / 2 - 0.45, y0 + h * 0.3, z + 0.32, 0.9, 0.13, 0.07, true); // handle
      break;
    }
    case 'dutch-door': {
      const o = doorOpening(c);
      const splitY = o.iy + o.ih * 0.52;
      doorLeaf(c, o.ix, o.iy, o.z, o.iw, splitY - o.iy, { panels: [1, 1] });
      doorLeaf(c, o.ix, splitY + 0.07, o.z, o.iw, o.iy + o.ih - splitY - 0.07, { glazed: 0.66, kick: false });
      B(c, c.g, c.leafDark, o.ix - 0.02, splitY - 0.03, o.z + 0.1, o.iw + 0.04, 0.12, c.flatRecess ? 0.3 : 0.42); // ledge shelf
      lever(c, c.g, o.ix + o.iw - 0.42, splitY - 0.75, o.z + 0.24, -1);
      lever(c, c.g, o.ix + o.iw - 0.42, splitY + 0.55, o.z + 0.24, -1);
      break;
    }
    case 'flush-grooved-door': {
      const o = doorOpening(c);
      B(c, c.g, c.leaf, o.ix, o.iy, o.z, o.iw, o.ih, 0.16);
      const grooves = clamp(Math.round(o.ih / 0.72), 4, 12); // HORIZONTAL grooves (2D)
      for (let i = 1; i < grooves; i++)
        B(c, c.g, c.dark, o.ix + 0.15, o.iy + (o.ih * i) / grooves - 0.03, o.z + 0.16, o.iw - 0.3, 0.06, 0.04, true);
      B(c, c.g, c.brass, o.ix + o.iw * 0.62, o.iy, o.z + 0.17, 0.07, o.ih, 0.03, true); // brass inlay line
      B(c, c.g, c.dark, o.ix + o.iw - 0.34, o.iy + o.ih * 0.38, o.z + 0.14, 0.16, 1.15, 0.06, true); // recessed pull
      break;
    }
    case 'steel-security-door': {
      const o = doorOpening(c);
      doorLeaf(c, o.ix, o.iy, o.z, o.iw, o.ih, { panels: [1, 2] });
      const gz = c.flatRecess ? baseZ - 0.32 : Math.max(o.z + 0.34, baseZ - 0.3);
      frameRectOpen(c, c.g, c.frame, x0 + 0.07, y0 + 0.02, gz, w - 0.14, h - 0.09, 0.12, 0.12);
      fineLattice(c, c.g, c.frameSoft, x0 + 0.19, y0 + 0.14, gz + 0.03, w - 0.38, h - 0.34, 0.38, 'diamond', 0.05, 0.07); // diamond mesh, see-through
      B(c, c.g, c.dark, x0 + w - 0.62, y0 + h * 0.44, gz + 0.1, 0.42, 0.85, 0.14); // lock box
      c.k.sphere(c.g, c.brass, x0 + w - 0.41, y0 + h * 0.44 + 0.42, c.flatRecess ? gz + 0.19 : gz + 0.28, 0.09);
      hinges(c, c.g, x0 + 0.14, y0 + 0.3, gz + 0.06, h - 0.6);
      break;
    }
    case 'louvered-door': {
      const o = doorOpening(c);
      B(c, c.g, c.leaf, o.ix, o.iy, o.z, o.iw, o.ih, 0.16);
      const ly = o.iy + 0.42, lh = o.ih - 0.78; // louvers over nearly the FULL leaf
      frameRect(c, c.g, c.leafDark, o.ix + 0.18, ly, o.z + 0.12, o.iw - 0.36, lh, 0.1, 0.08);
      B(c, c.g, c.dark, o.ix + 0.28, ly + 0.1, o.z + 0.1, o.iw - 0.56, lh - 0.2, 0.04, true);
      louverBlades(c, c.g, c.woodPale, o.ix + 0.3, ly + 0.12, o.z + (c.flatRecess ? 0.18 : 0.24), o.iw - 0.6, lh - 0.24);
      lever(c, c.g, o.ix + o.iw - 0.42, o.iy + o.ih * 0.42, o.z + 0.24, -1);
      break;
    }
    case 'arched-top-door': archedDoor(c, false); break;
    case 'arched-double-door': archedDoor(c, true); break;
    case 'pivot-door': {
      const o = doorOpening(c, { surround: true });
      B(c, c.g, c.leaf, o.ix + 0.06, o.iy + 0.05, o.z + 0.06, o.iw - 0.12, o.ih - 0.1, 0.2);
      const panels = c.divs || 4; // divisions = leaf panels, 1 = plain
      for (let i = 1; i < panels; i++)
        B(c, c.g, c.leafDark, o.ix + (o.iw * i) / panels, o.iy + 0.3, o.z + 0.27, 0.05, o.ih - 0.6, 0.03, true);
      const px = o.ix + o.iw * 0.2; // pivot LEFT, handle right (not mirrored)
      c.k.cyl(c.g, c.steel, px, o.iy + o.ih - 0.02, o.z + 0.16, 0.08, 0.34);
      c.k.cyl(c.g, c.steel, px, o.iy - 0.04, o.z + 0.16, 0.08, 0.34);
      B(c, c.g, c.dark, px - 0.03, o.iy, o.z + 0.27, 0.06, o.ih, 0.03, true); // pivot shadow line
      handleV(c, c.g, o.ix + o.iw - 0.5, o.iy + o.ih * 0.3, o.z + (c.flatRecess ? 0.18 : 0.26), 2.6);
      break;
    }
    case 'bi-fold-door': {
      const o = doorOpening(c);
      const cols = c.divs || 3;
      B(c, c.g, c.dark, o.ix, o.iy + o.ih - 0.08, o.z + 0.1, o.iw, 0.12, 0.3, true); // top track
      // leaves JOINED at hinges, folding INTO the reveal: hinge line sits
      // behind the frame front so folded rails never protrude past it
      const ang = 0.12, pw = o.iw / cols / Math.cos(ang);
      let hx = o.ix, hz = o.z + 0.08;
      for (let i = 0; i < cols; i++) {
        const a = (i % 2 ? -1 : 1) * ang;
        const grp = new THREE.Group();
        grp.position.set(hx, 0, hz); grp.rotation.y = a; c.g.add(grp);
        B(c, grp, c.leaf, 0, o.iy, -0.06, pw - 0.04, o.ih - 0.14, 0.12);
        frameRect(c, grp, c.leafDark, 0.16, o.iy + o.ih * 0.34, 0.04, pw - 0.38, o.ih * 0.58, 0.09, 0.06);
        B(c, grp, c.railGlass, 0.25, o.iy + o.ih * 0.34 + 0.09, 0.05, pw - 0.56, o.ih * 0.58 - 0.18, 0.04, true);
        if (i > 0) hinges(c, grp, 0.02, o.iy + 0.4, 0.02, o.ih - 1, 3);
        hx += pw * Math.cos(a); hz += -pw * Math.sin(a); // next hinge = this leaf's far edge
      }
      handleV(c, c.g, o.ix + o.iw / cols - 0.3, o.iy + o.ih * 0.38, o.z + 0.22, 1.2, steelTint(c));
      break;
    }
    case 'pocket-sliding-door': {
      const o = doorOpening(c);
      B(c, c.g, c.wall, o.ix, o.iy, o.z + (c.flatRecess ? 0.16 : 0.3), o.iw * 0.52, o.ih, 0.14); // pocket wall panel
      B(c, c.g, c.dark, o.ix + o.iw * 0.52 - 0.05, o.iy, o.z + (c.flatRecess ? 0.1 : 0.24), 0.1, o.ih, 0.2, true); // pocket slot
      doorLeaf(c, o.ix + o.iw * 0.44, o.iy, o.z + 0.02, o.iw * 0.56, o.ih, { panels: [1, 3] });
      B(c, c.g, c.dark, o.ix, o.iy + o.ih - 0.06, o.z + 0.06, o.iw, 0.1, 0.34, true); // pelmet track
      B(c, c.g, c.brass, o.ix + o.iw * 0.5, o.iy + o.ih * 0.42, o.z + 0.24, 0.09, 0.85, 0.05, true); // flush pull
      break;
    }
    case 'vision-slit-door': {
      const o = doorOpening(c, { surround: true });
      B(c, c.g, c.leaf, o.ix, o.iy, o.z, o.iw, o.ih, 0.18);
      const sx = o.ix + o.iw * 0.68;
      frameRect(c, c.g, c.brass, sx, o.iy + o.ih * 0.18, o.z + 0.14, 0.42, o.ih * 0.68, 0.07, 0.08);
      glassPane(c, c.g, sx + 0.07, o.iy + o.ih * 0.18 + 0.07, o.z + 0.16, 0.28, o.ih * 0.68 - 0.14);
      for (let i = 1; i < 4; i++) B(c, c.g, c.leafDark, o.ix + 0.2, o.iy + (o.ih * i) / 4, o.z + 0.19, o.iw * 0.55, 0.05, 0.03, true);
      handleV(c, c.g, o.ix + o.iw - 0.42, o.iy + o.ih * 0.3, o.z + 0.2, 2.2);
      break;
    }
    default: {
      const o = doorOpening(c, { surround: true });
      doorLeaf(c, o.ix, o.iy, o.z, o.iw, o.ih, { panels: [1, 3] });
      lever(c, c.g, o.ix + o.iw - 0.42, o.iy + Math.min(3.1, o.ih * 0.45), o.z + 0.24, -1);
      break;
    }
  }
}

/* ---------------- gates / compound ---------------- */

/** Gate pillar INSIDE its wdt×hgt box (lamp included in hgt, planter inside wdt). */
function gatePillar(c: Ctx, x: number, y: number, z: number, wdt: number, hgt: number, o: { lamp?: boolean; planter?: boolean } = {}) {
  const dep = Math.max(0.8, Math.min(wdt, 1.3));
  const bodyH = o.lamp ? Math.max(1.2, hgt - 1.05) : hgt;
  B(c, c.g, c.stoneDark, x, y, z, wdt, 0.5, dep); // plinth
  const courses = clamp(Math.round(bodyH / 1.15), 2, 7);
  for (let i = 0; i < courses; i++)
    B(c, c.g, i % 2 ? c.stone : c.k.mat('stone', c.primary && /pillar|compound|gate/.test(String(c.el.kind)) ? shade(c.primary, 0.9) : '#B7A78C', { roughness: 0.9 }),
      x + 0.03, y + 0.5 + ((bodyH - 0.85) * i) / courses + 0.025, z + 0.03, wdt - 0.06, Math.max(0.15, (bodyH - 0.85) / courses - 0.05), dep - 0.06);
  B(c, c.g, c.stoneDark, x, y + bodyH - 0.35, z, wdt, 0.2, dep);  // cap slab
  B(c, c.g, c.stone, x + wdt * 0.14, y + bodyH - 0.15, z + dep * 0.14, wdt * 0.72, 0.15, dep * 0.72); // stepped cap
  B(c, c.g, c.brass, x + wdt / 2 - 0.16, y + bodyH * 0.62, z + dep + 0.01, 0.32, 0.44, 0.04, true); // house plate
  if (o.lamp) {
    const ly = y + bodyH;
    B(c, c.g, c.dark, x + wdt / 2 - 0.3, ly, z + dep / 2 - 0.3, 0.6, 0.12, 0.6);
    B(c, c.g, c.frost, x + wdt / 2 - 0.24, ly + 0.12, z + dep / 2 - 0.24, 0.48, 0.52, 0.48, true);
    c.k.sphere(c.g, c.k.led(), x + wdt / 2, ly + 0.38, z + dep / 2, 0.16);
    B(c, c.g, c.dark, x + wdt / 2 - 0.36, ly + 0.64, z + dep / 2 - 0.36, 0.72, 0.12, 0.72);
    c.k.sphere(c.g, c.brass, x + wdt / 2, ly + 0.86, z + dep / 2, 0.09);
  }
  if (o.planter) planter(c, x + 0.05, y, z + dep + 0.08, Math.max(0.5, wdt - 0.1), 0.85, 63, 0.95);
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
    case 'diamond': fineLattice(c, c.g, mat, ix, iy, z + 0.04, iw, ih, 0.44, 'diamond', 0.055, 0.08); break;
    case 'mesh': fineLattice(c, c.g, c.frameSoft, ix, iy, z + 0.04, iw, ih, 0.56, 'diamond', 0.045, 0.055); break;
    case 'wood-h': case 'wood-v': {
      const horiz = infill === 'wood-h';
      const n = clamp(Math.round((horiz ? ih : iw) / 0.62), 3, 20);
      for (let i = 0; i < n; i++) {
        const m = i % 3 === 0 ? c.leafDark : c.leaf;
        if (horiz) B(c, c.g, m, ix + 0.04, iy + ((i + 0.08) * ih) / n, z + 0.02, iw - 0.08, (ih / n) * 0.82, 0.1, true);
        else B(c, c.g, m, ix + ((i + 0.08) * iw) / n, iy + 0.04, z + 0.02, (iw / n) * 0.82, ih - 0.08, 0.1, true);
      }
      break;
    }
    case 'planks': {
      const n = clamp(Math.round(iw / 0.72), 3, 18);
      for (let i = 0; i < n; i++)
        B(c, c.g, i % 2 ? c.woodPale : c.leaf, ix + (i * iw) / n + 0.035, iy, z + 0.02 + (i % 2) * 0.03, iw / n - 0.07, ih, 0.11);
      c.k.bar(c.g, c.leafDark, ix + 0.15, iy + 0.25, ix + iw - 0.15, iy + ih - 0.25, z + 0.16, 0.24, 0.07); // diagonal brace
      break;
    }
    case 'corrugated': {
      const sheet = c.k.mat('metal', c.primary || '#7E8A93', { roughness: 0.45, metalness: 0.7 });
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
      B(c, c.g, c.k.mat('metal', c.primary || c.b.col2 || '#2C3138', { roughness: 0.5, metalness: 0.6 }), ix, iy, z + 0.02, iw, split - iy, 0.09);
      const n = clamp(Math.round((ih * 0.66) / 0.55), 3, 14);
      for (let i = 0; i < n; i++)
        B(c, c.g, i % 2 ? c.leafDark : c.leaf, ix + 0.04, split + 0.08 + ((i * (ih * 0.62)) / n), z + 0.02, iw - 0.08, (ih * 0.62) / n - 0.14, 0.1, true);
      break;
    }
    case 'picket': {
      const n = clamp(Math.round(iw / 0.62), 3, 26), pw = iw / n;
      for (let i = 0; i < n; i++) {
        const px = ix + i * pw + pw * 0.18, pwid = pw * 0.64;
        const s = new THREE.Shape();
        s.moveTo(0, 0); s.lineTo(pwid, 0); s.lineTo(pwid, ih - 0.34); s.lineTo(pwid / 2, ih); s.lineTo(0, ih - 0.34); s.closePath();
        c.k.extrude(c.g, i % 2 ? c.woodPale : c.leaf, s, px, iy, z + 0.03, 0.09);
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
  // Compound line: default 6.2ft out; explicit projectionInches moves the
  // whole gate/compound line (0 = at the wall face, cap 96in = 8ft).
  const z = baseZ + (c.projExplicit ? clamp(c.proj, 0, 8) : 6.2);
  // Pillars live INSIDE the element width/height; leaves span between them.
  const pillarW = clamp(w * 0.09, 0.8, 1.4);
  const innerX = x0 + pillarW, innerW = Math.max(0.6, w - pillarW * 2);
  const pillars = (lamp = false) => {
    gatePillar(c, x0, y0, z - 0.1, pillarW, h, { lamp });
    gatePillar(c, x0 + w - pillarW, y0, z - 0.1, pillarW, h, { lamp });
  };
  switch (kind) {
    case 'compound-wall': case 'compound-wall-panel': {
      const dep = 0.72, wx = innerX, ww = innerW;
      B(c, c.g, c.stoneDark, wx, y0, z, ww, 0.55, dep + 0.1); // plinth
      B(c, c.g, c.stucco, wx, y0 + 0.55, z + 0.05, ww, h - 0.95, dep);
      B(c, c.g, c.stone, wx, y0 + h - 0.4, z - 0.02, ww, 0.24, dep + 0.2); // coping
      B(c, c.g, c.stoneDark, wx, y0 + h - 0.16, z + 0.02, ww, 0.16, dep + 0.08);
      const panels = clamp(Math.round(ww / 5.5), 1, 6);
      for (let i = 0; i < panels; i++) {
        const px = wx + (ww * i) / panels;
        if (kind === 'compound-wall-panel')
          frameRect(c, c.g, c.stone, px + 0.45, y0 + 0.95, z + dep + 0.05, ww / panels - 0.9, Math.max(0.4, h - 1.85), 0.16, 0.1);
        else for (let gr = 1; gr < 4; gr++)
          B(c, c.g, c.stoneDark, px + 0.3, y0 + 0.55 + ((h - 0.95) * gr) / 4, z + dep + 0.05, ww / panels - 0.6, 0.05, 0.04, true);
        if (i > 0) B(c, c.g, c.stone, px - 0.24, y0, z - 0.04, 0.48, h - 0.1, dep + 0.16); // pilaster
      }
      pillars(false);
      B(c, c.g, c.k.led(), wx + 0.4, y0 + h - 0.52, z + dep + 0.14, ww - 0.8, 0.05, 0.05, true); // coping LED wash
      break;
    }
    case 'gate-pillar': gatePillar(c, x0, y0, z, w, h); break;
    case 'gate-pillar-led-lamp': {
      if (w <= 1.5 && h <= 2.6) { // lamp-only element: NO forced stone pillar
        const cx = x0 + w / 2;
        B(c, c.g, c.dark, cx - 0.3, y0, z + 0.1, 0.6, 0.14, 0.6);
        c.k.cyl(c.g, c.dark, cx, y0 + 0.14, z + 0.4, 0.07, Math.max(0.3, h - 1.15)); // post
        B(c, c.g, c.frost, cx - 0.26, y0 + h - 0.95, z + 0.14, 0.52, 0.58, 0.52, true);
        c.k.sphere(c.g, c.k.led(), cx, y0 + h - 0.66, z + 0.4, 0.17);
        B(c, c.g, c.dark, cx - 0.38, y0 + h - 0.37, z + 0.02, 0.76, 0.13, 0.76);
        c.k.sphere(c.g, c.brass, cx, y0 + h - 0.14, z + 0.4, 0.09);
      } else gatePillar(c, x0, y0, z, w, h, { lamp: true });
      break;
    }
    case 'stone-gate-pillar-planter': gatePillar(c, x0, y0, z, w, h, { planter: true }); break;
    case 'gate-transom-grille': {
      // supported: pillars inside the box carry the grille panel between them
      pillars(false);
      B(c, c.g, c.frame, innerX, y0 + h - 0.24, z, innerW, 0.24, 0.2);
      B(c, c.g, c.frame, innerX, y0, z, innerW, 0.2, 0.2);
      frameRect(c, c.g, c.frame, innerX + 0.04, y0 + 0.2, z, innerW - 0.08, h - 0.44, 0.11, 0.14);
      fineLattice(c, c.g, c.frameSoft, innerX + 0.15, y0 + 0.31, z + 0.03, innerW - 0.3, h - 0.66, 0.42, 'diamond', 0.05, 0.07);
      c.k.sphere(c.g, c.brass, x0 + w / 2, y0 + h / 2, z + 0.2, 0.14); // centre boss
      break;
    }
    case 'arched-portal-compound-gate': {
      for (const sx of [x0, x0 + w - w * 0.16]) {
        B(c, c.g, c.stucco, sx, y0, z, w * 0.16, h * 0.72, 0.7);
        B(c, c.g, c.stone, sx, y0 + h * 0.72, z - 0.03, w * 0.16, 0.22, 0.78);
      }
      archRing(c, c.stone, x0 + w * 0.1, y0 + h * 0.18, z - 0.06, w * 0.8, h * 0.82, 0.55, 0.78); // elliptical, inside box
      archRing(c, c.stoneDark, x0 + w * 0.1 + 0.42, y0 + h * 0.18, z + 0.02, w * 0.8 - 0.84, h * 0.82 - 0.42, 0.16, 0.66);
      const gw = w * 0.8 - 1.15, gx = x0 + w * 0.1 + 0.575, gh = h * 0.66;
      gateLeaf(c, gx, y0, z + 0.22, gw / 2 - 0.04, gh, 'designer');
      gateLeaf(c, gx + gw / 2 + 0.04, y0, z + 0.22, gw / 2 - 0.04, gh, 'designer');
      gateHardware(c, gx, y0, z + 0.22, gw, gh, 2);
      c.k.sphere(c.g, c.k.led(), x0 + w / 2, y0 + h * 0.88, z + 0.45, 0.15); // portal lamp
      B(c, c.g, c.dark, x0 + w / 2 - 0.2, y0 + h * 0.88 + 0.15, z + 0.28, 0.4, 0.12, 0.4);
      break;
    }
    case 'vertical-bar-compound-gate': {
      const wallH = h * 0.42;
      B(c, c.g, c.stucco, innerX, y0, z + 0.04, innerW, wallH, 0.64);
      B(c, c.g, c.stone, innerX, y0 + wallH, z - 0.02, innerW, 0.2, 0.78); // coping under bars
      lattice(c.k, c.g, { x0: innerX + 0.12, y0: y0 + wallH + 0.2, w: innerW - 0.24, h: h - wallH - 0.42, baseZ: z + 0.22, depth: 0.12, kind: 'compound', col: '', col2: '', accent: '' },
        c.frame, z + 0.22, 0.12, 'vbars');
      const n = clamp(Math.round(innerW / 0.9), 3, 24);
      for (let i = 0; i < n; i++) c.k.sphere(c.g, c.brass, innerX + ((i + 0.5) * innerW) / n, y0 + h - 0.14, z + 0.28, 0.07); // finials inside height
      pillars(true);
      break;
    }
    case 'arched-top-gate': case 'royal-double-swing-gate': {
      pillars(kind === 'royal-double-swing-gate');
      const gx = innerX, gw = innerW, rise = Math.min(gw / 4, h * 0.28), springY = y0 + h - rise - 0.12;
      const n = clamp(Math.round(gw / 0.55), 6, 34);
      for (let i = 0; i < n; i++) {
        const bx = gx + ((i + 0.5) * gw) / n, f = Math.abs(bx - (gx + gw / 2)) / (gw / 2);
        const top = springY + Math.sqrt(Math.max(0, 1 - f * f)) * rise - 0.1;
        B(c, c.g, c.frameSoft, bx - 0.045, y0 + 0.3, z + 0.06, 0.09, Math.max(0.3, top - y0 - 0.3), 0.09, true);
        c.k.sphere(c.g, c.brass, bx, Math.min(y0 + h - 0.08, top + 0.07), z + 0.1, 0.07);
      }
      const segs = 14;
      for (let i = 0; i < segs; i++) {
        const a1 = (i / segs) * Math.PI, a2 = ((i + 1) / segs) * Math.PI;
        const rx = gw / 2 - 0.08;
        c.k.bar(c.g, c.frame, gx + gw / 2 + Math.cos(a1) * rx, springY + Math.sin(a1) * rise,
          gx + gw / 2 + Math.cos(a2) * rx, springY + Math.sin(a2) * rise, z + 0.06, 0.15, 0.14);
      }
      B(c, c.g, c.frame, gx, y0 + 0.14, z, gw, 0.18, 0.16);
      B(c, c.g, c.frame, gx, y0 + h * 0.42, z, gw, 0.14, 0.14, true);
      B(c, c.g, c.frame, gx + gw / 2 - 0.09, y0, z, 0.18, springY - y0, 0.16); // meeting stile
      if (kind === 'royal-double-swing-gate') {
        for (const sd of [0, 1]) {
          const cx = gx + gw * (sd ? 0.75 : 0.25), cy = y0 + h * 0.58, r = Math.min(gw * 0.13, 0.85);
          const ring = new THREE.Shape(); ring.absarc(0, 0, r, 0, Math.PI * 2, false);
          const hole = new THREE.Path(); hole.absarc(0, 0, r - 0.14, 0, Math.PI * 2, true); ring.holes.push(hole);
          c.k.extrude(c.g, c.brass, ring, cx, cy, z + 0.12, 0.1);
          c.k.sphere(c.g, c.brass, cx, cy, z + 0.24, 0.14);
        }
      }
      gateHardware(c, gx, y0, z, gw, h * 0.78, 2);
      break;
    }
    case 'ms-wood-sliding-gate': case 'sliding-gate': case 'telescopic-sliding-gate': case 'cantilever-gate': {
      gatePillar(c, x0, y0, z - 0.12, pillarW, h, { lamp: true });
      const gx = innerX, gw = w - pillarW - 0.3;
      B(c, c.g, c.frame, x0 + w - 0.3, y0, z - 0.05, 0.3, h, 0.34); // guide post inside box
      c.k.sphere(c.g, c.brass, x0 + w - 0.15, y0 + h - 0.12, z + 0.12, 0.1);
      if (kind === 'telescopic-sliding-gate') {
        const pw = gw * 0.4; // 3 panels telescoping WITHIN the gate width
        for (let i = 0; i < 3; i++)
          gateLeaf(c, gx + i * pw * 0.72, y0 + 0.22, z + i * 0.24, pw, h - 0.42, i === 1 ? 'wood-h' : 'vbars');
        for (let i = 0; i < 3; i++) B(c, c.g, c.dark, gx, y0 + 0.04, z + i * 0.24 + 0.02, gw, 0.09, 0.12, true); // triple tracks
      } else if (kind === 'cantilever-gate') {
        gateLeaf(c, gx, y0 + 0.55, z + 0.18, gw * 0.84, h - 0.8, 'hbars');
        B(c, c.g, c.frame, gx + gw * 0.84, y0 + 0.55, z + 0.18, gw * 0.16, h * 0.48, 0.14); // counterbalance tail
        B(c, c.g, c.frame, gx, y0 + 0.32, z + 0.14, gw, 0.24, 0.22);                     // bottom beam
        for (const fx of [0.12, 0.5]) {
          B(c, c.g, c.dark, gx + gw * fx, y0, z + 0.02, 0.5, 0.62, 0.5);
          hCyl(c, c.g, c.steel, gx + gw * fx + 0.25, y0 + 0.44, z + 0.27, 0.17, 0.14, false);
        }
      } else {
        gateLeaf(c, gx, y0 + 0.24, z + 0.08, gw, h - 0.46, kind === 'ms-wood-sliding-gate' ? 'wood-h' : 'vbars');
        B(c, c.g, c.dark, gx, y0 + 0.03, z + 0.1, gw, 0.1, 0.16, true); // ground track inside width
        for (const fx of [0.14, 0.86]) hCyl(c, c.g, c.steel, gx + gw * fx, y0 + 0.17, z + 0.18, 0.16, 0.12, false); // wheels
        handleV(c, c.g, gx + gw - 0.55, y0 + h * 0.4, z + 0.26, 1.1, c.steel);
      }
      break;
    }
    case 'bi-fold-gate': {
      pillars(false);
      const cols = 4, ang = 0.12, pw = innerW / cols / Math.cos(ang);
      B(c, c.g, c.dark, innerX, y0 + h - 0.12, z - 0.04, innerW, 0.12, 0.24, true); // track behind leaf fronts
      let hx = innerX, hz = z + 0.14; // leaves JOINED at hinges, fronts aligned with other gates
      for (let i = 0; i < cols; i++) {
        const a = (i % 2 ? -1 : 1) * ang;
        const grp = new THREE.Group();
        grp.position.set(hx, 0, hz); grp.rotation.y = a; c.g.add(grp);
        frameRect(c, grp, c.frame, 0, y0 + 0.12, -0.06, pw - 0.04, h - 0.32, 0.14, 0.13);
        lattice(c.k, grp, { x0: 0.14, y0: y0 + 0.26, w: pw - 0.32, h: h - 0.6, baseZ: 0, depth: 0.09, kind: 'gate', col: '', col2: '', accent: '' },
          c.frameSoft, -0.03, 0.09, 'vbars');
        if (i > 0) hinges(c, grp, 0.03, y0 + 0.4, 0.02, h - 0.9, 3);
        hx += pw * Math.cos(a); hz += -pw * Math.sin(a);
      }
      break;
    }
    case 'main-gate': case 'wicket-gate': case 'pedestrian-wicket-gate': case 'double-swing-gate':
    case 'laser-cut-jaali-gate': case 'wooden-plank-gate': case 'corrugated-sheet-gate':
    case 'picket-gate': case 'mesh-gate': case 'garden-gate': case 'ms-designer-gate':
    case 'wood-steel-combo-gate':
    default: {
      const single = /wicket|garden/.test(kind);
      const leaves = single ? 1 : 2;
      pillars(kind === 'main-gate');
      const infill: Parameters<typeof gateLeaf>[6] =
        kind === 'laser-cut-jaali-gate' ? 'diamond'
        : kind === 'wooden-plank-gate' ? 'planks'
        : kind === 'corrugated-sheet-gate' ? 'corrugated'
        : kind === 'picket-gate' || kind === 'garden-gate' ? 'picket'
        : kind === 'mesh-gate' || kind === 'pedestrian-wicket-gate' ? 'mesh'
        : kind === 'ms-designer-gate' ? 'designer'
        : kind === 'wood-steel-combo-gate' ? 'combo'
        : 'vbars';
      const lw = innerW / leaves;
      for (let i = 0; i < leaves; i++)
        gateLeaf(c, innerX + i * lw + 0.03, y0 + 0.14, z + 0.06, lw - 0.06, h - 0.32, infill,
          infill === 'planks' || infill === 'picket' ? c.leafDark : c.frame);
      if (kind === 'main-gate') {
        const n = clamp(Math.round(innerW / 0.62), 5, 30);
        for (let i = 0; i < n; i++) c.k.sphere(c.g, c.brass, innerX + ((i + 0.5) * innerW) / n, y0 + h - 0.1, z + 0.14, 0.075);
        B(c, c.g, c.brass, x0 + w / 2 - 0.75, y0 + h * 0.64, z + 0.24, 1.5, 0.5, 0.05, true);
      }
      if (kind === 'garden-gate') { // arched top hint INSIDE the height
        c.k.bar(c.g, c.leafDark, innerX + 0.1, y0 + h - 0.55, x0 + w / 2, y0 + h - 0.08, z + 0.12, 0.13, 0.11);
        c.k.bar(c.g, c.leafDark, innerX + innerW - 0.1, y0 + h - 0.55, x0 + w / 2, y0 + h - 0.08, z + 0.12, 0.13, 0.11);
      }
      gateHardware(c, innerX, y0 + 0.14, z + 0.06, innerW, h - 0.32, leaves);
      if (single) handleV(c, c.g, innerX + innerW - 0.5, y0 + h * 0.42, z + 0.24, 0.95, c.steel);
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
  slab?: 'rect' | 'none' | 'trapezoid'; trapInset?: number; backDoorFrac?: number;
  backWall?: boolean; projFinal?: boolean; // proj already recess-scaled by caller
}

/** Trapezoid slab prism (bay balcony): wide at wall, narrow at front. */
function trapSlab(c: Ctx, y: number, thick: number, proj: number, inset: number, mat: THREE.Material) {
  const { x0, w, baseZ } = c;
  const s2 = new THREE.Shape();
  s2.moveTo(x0 + inset, 0); s2.lineTo(x0 + w - inset, 0); s2.lineTo(x0 + w, proj); s2.lineTo(x0, proj); s2.closePath();
  const geo = new THREE.ExtrudeGeometry(s2, { depth: thick, bevelEnabled: false });
  const m = new THREE.Mesh(geo, mat);
  m.rotation.x = -Math.PI / 2; m.position.set(0, y, baseZ + proj);
  m.castShadow = m.receiveShadow = true; c.g.add(m);
}

/** Balcony chassis: slab + fascia + soffit/LED + back wall + back opening + railing.
 *  Back wall panel (wall colour) always closes the cut — no see-through ring.
 *  frameStyle (thick/thin/double-layer/recessed) dispatched on 'balcony'. */
function balconyBase(c: Ctx, o: BalcOpts = {}) {
  const { x0, y0, w, h, baseZ } = c;
  // Recess slider scales depth (see balconyProj): slab/rail/back all move
  // with it; 0 = flat-ish ledge at the wall, 48in = v17.50 depth.
  const proj = o.projFinal && o.proj !== undefined ? o.proj : balconyProj(c, o.proj ?? clamp(Math.max(c.proj, 3.2), 2.2, 6));
  // v17.86 shared chassis resolver (premium trim reads the same numbers).
  const chassis = resolveBalconyChassis(String(c.el.kind), c.b, { proj, frameStyle: c.el.frameStyle });
  const zF = chassis.frontZ;
  const trap = o.slab === 'trapezoid' ? (o.trapInset ?? Math.min(1.5, w * 0.16)) : 0;
  if (o.slab !== 'none') {
    if (trap) { trapSlab(c, y0, 0.42, proj, trap, c.concrete); }
    else {
      // Built slab profile: chamfer fascia + drip notch + soffit return.
      profileX(c.g, c.concrete, x0, y0, baseZ - 0.05, w, slabProfilePts(proj + 0.12));
      B(c, c.g, c.accent, x0 + 0.06, y0 + 0.3, zF - 0.015, w - 0.12, 0.045, 0.03, true); // bronze inlay in fascia
    }
    if (o.deck !== false) {
      const planks = clamp(Math.round(proj / 0.62), 3, 10);
      for (let i = 0; i < planks; i++) {
        const f = (i + 0.5) / planks, shrink = trap * f;
        B(c, c.g, i % 2 ? c.woodPale : c.wood, x0 + 0.1 + shrink, y0 + 0.43, baseZ + 0.08 + (i * (proj - 0.2)) / planks,
          w - 0.2 - shrink * 2, 0.06, (proj - 0.2) / planks - 0.05, true);
      }
    }
    B(c, c.g, c.woodDark, x0 + 0.06, y0 - 0.02, baseZ + 0.1, w - 0.12, 0.07, proj - 0.15, true); // slab soffit line
    B(c, c.g, c.dark, x0 + 0.04, y0 - 0.1, zF - 0.14, w - 0.08, 0.08, 0.1, true); // AO strip under slab front
  }
  if (o.topSlab !== false) {
    if (trap) trapSlab(c, y0 + h - 0.42, 0.42, proj, trap, c.concrete);
    else {
      profileX(c.g, c.concrete, x0, y0 + h - 0.42, baseZ - 0.05, w, slabProfilePts(proj + 0.12));
      // LED channel recessed under the top-slab nose (not a fake strip).
      if (!c.k.clay) B(c, c.g, c.k.led(), x0 + w * 0.08, y0 + h - 0.475, zF - 0.34, w * 0.84, 0.035, 0.06, true);
      B(c, c.g, c.dark, x0 + w * 0.06, y0 + h - 0.455, zF - 0.42, w * 0.88, 0.03, 0.24, true); // channel housing
    }
    B(c, c.g, c.wood, x0 + 0.06, y0 + h - 0.51, baseZ + 0.08, w - 0.12, 0.09, proj - 0.12, true); // wood soffit underside
    // v17.64: soffit plank grooves + wood fascia band under the top slab
    // front edge + recessed downlight discs, as drawn in 2D.
    const grooves = clamp(Math.round(w / 0.62), 3, 24);
    for (let i = 1; i < grooves; i++)
      B(c, c.g, c.woodDark, x0 + (w * i) / grooves - 0.02, y0 + h - 0.545, baseZ + 0.1, 0.04, 0.035, proj - 0.16, true);
    B(c, c.g, c.wood, x0 + 0.04, y0 + h - 0.72, zF - 0.16, w - 0.08, 0.22, 0.14, true); // soffit fascia
    B(c, c.g, c.dark, x0 + 0.04, y0 + h - 0.78, zF - 0.15, w - 0.08, 0.06, 0.12, true); // AO shadow line
    const n = clamp(Math.round(w / 3.2), 2, 6);
    for (let i = 0; i < n; i++) {
      c.k.cyl(c.g, c.dark, x0 + (w * (i + 0.5)) / n, y0 + h - 0.575, baseZ + proj * 0.55, 0.19, 0.04); // trim ring
      c.k.cyl(c.g, c.k.led(), x0 + (w * (i + 0.5)) / n, y0 + h - 0.585, baseZ + proj * 0.55, 0.145, 0.045); // emissive disc
    }
  }
  if (o.cheeks) for (const sx of [x0, x0 + w - 0.34]) {
    // Tapered cheek profile: full height at wall, easing down to the
    // rail at the front — built, not a boxed wall + fake nosing strip.
    const ch = h - 0.84;
    profileX(c.g, c.wall, sx, y0 + 0.42, baseZ, 0.34, [
      [0, 0], [proj, 0], [proj, ch * 0.72], [proj - 0.5, ch], [0, ch],
    ]);
    B(c, c.g, c.stone, sx === x0 ? sx : sx - 0.04, y0 + 0.42 + ch * 0.72, zF - 0.1, 0.38, 0.09, 0.16, true); // cheek cap stone
  }
  // back wall + opening
  const dw = w * 0.62, dh = Math.min(h - 1.15, 7.6), dy = y0 + 0.48;
  const dx = clamp(x0 + (w - dw) * (o.backDoorFrac ?? 0.5), x0 + 0.2, x0 + w - dw - 0.2);
  if (o.backWall !== false)
    backWallPanel(c, x0, y0, w, h, baseZ - 0.13, o.backDoors === 'none' ? x0 + w / 2 : dx, o.backDoors === 'none' ? y0 + h / 2 : dy,
      o.backDoors === 'none' ? 0.01 : dw, o.backDoors === 'none' ? 0.01 : dh);
  if (o.backDoors !== 'none') {
    frameRectOpen(c, c.g, c.frame, dx, dy, baseZ + 0.05, dw, dh, 0.16, 0.22);
    glassPane(c, c.g, dx + 0.16, dy + 0.05, baseZ + 0.13, dw - 0.32, dh - 0.21);
    if (o.backDoors === 'french') {
      mullionsV(c, c.g, c.frame, dx + 0.16, dy + 0.05, baseZ + 0.15, dw - 0.32, dh - 0.21, 2);
      mullionsH(c, c.g, c.frame, dx + 0.16, dy + 0.05, baseZ + 0.15, dw - 0.32, dh - 0.21, 4, 0.08, 0.1);
      lever(c, c.g, dx + dw / 2 - 0.32, dy + Math.min(3, dh * 0.45), baseZ + 0.31, -1);
      lever(c, c.g, dx + dw / 2 + 0.32, dy + Math.min(3, dh * 0.45), baseZ + 0.31, 1);
    } else {
      mullionsV(c, c.g, c.frame, dx + 0.16, dy + 0.05, baseZ + 0.15, dw - 0.32, dh - 0.21, c.divs || 3);
      B(c, c.g, c.dark, dx + dw * 0.66, dy + dh * 0.44, baseZ + 0.31, 0.08, 0.85, 0.05, true);
    }
    B(c, c.g, c.dark, dx, dy, baseZ + 0.06, dw, 0.035, 0.3, true); // flush track
  }
  const railH = chassis.railH, railY = chassis.railY;
  const style = o.rail ?? balconyRailStyle(c);
  const recessedFrame = String(c.el.kind) === 'balcony' && c.el.frameStyle === 'recessed';
  const railZ = recessedFrame ? zF - Math.min(1.1, proj * 0.3) : zF - 0.14;
  if (style !== 'none') {
    railRun(c, style, x0 + 0.12, railY, railZ, w - 0.24, railH);
    if (o.sideRails !== false && !o.cheeks) {
      const sideLen = Math.max(0.12, railZ - baseZ - 0.16);
      railRun(c, style, x0 + 0.16, railY, railZ, sideLen, railH, true);
      railRun(c, style, x0 + w - 0.16, railY, railZ, sideLen, railH, true);
    }
  }
  // frameStyle front frame on the generic balcony
  if (String(c.el.kind) === 'balcony' && c.el.frameStyle && c.el.frameStyle !== 'recessed') {
    const fs = c.el.frameStyle;
    const ft = fs === 'thick' ? clamp(Math.min(w, h) * 0.09, 0.5, 0.95) : 0.22;
    const frameAt = (z: number, t: number, mat: THREE.Material) => {
      B(c, c.g, mat, x0, y0 + h - t, z, w, t, 0.34);
      B(c, c.g, mat, x0, y0, z, w, t, 0.34);
      B(c, c.g, mat, x0, y0 + t, z, t, h - t * 2, 0.34);
      B(c, c.g, mat, x0 + w - t, y0 + t, z, t, h - t * 2, 0.34);
    };
    if (fs === 'double-layer') { frameAt(zF - 0.36, 0.34, c.concrete); frameAt(zF - 0.95, 0.24, c.accent); }
    else frameAt(zF - 0.36, ft, fs === 'thick' ? c.concrete : c.frame);
  }
  return { proj, zF, railY, railH, dx, dw, dh, dy };
}

function buildBalcony(c: Ctx, kind: string) {
  const { x0, y0, w, h, baseZ } = c;
  switch (kind) {
    case 'balcony': balconyBase(c, { cheeks: c.el.frameStyle === 'recessed' }); break;
    case 'cantilever-balcony': {
      const b = balconyBase(c);
      for (const f of [0.18, 0.5, 0.82]) { // tapered corbel brackets under slab, inside height zone below deck
        B(c, c.g, c.stoneDark, x0 + w * f - 0.17, y0, baseZ, 0.34, 0.4, b.proj * 0.42);
        B(c, c.g, c.stone, x0 + w * f - 0.17, y0 + 0.12, baseZ + b.proj * 0.42, 0.34, 0.3, b.proj * 0.4);
      }
      break;
    }
    case 'juliet-balcony': {
      // shallow ledge + railing tight to french doors, planter on the rail.
      // NO cage posts/header — just rail, brackets and planter.
      const b = balconyBase(c, { proj: 0.85, topSlab: false, backDoors: 'french', sideRails: false, deck: false });
      planter(c, x0 + w * 0.18, y0 + 0.5, baseZ + b.proj * 0.8, w * 0.64, Math.min(0.6, Math.max(0.25, b.proj * 0.7)), 211, 0.72);
      for (const f of [0.2, 0.8]) // ledge brackets
        tubeBetween(c, c.g, c.frame, x0 + w * f, y0 + 0.05, baseZ + 0.08, x0 + w * f, y0 + 0.42, baseZ + Math.min(0.78, b.proj + 0.08), 0.05);
      break;
    }
    case 'planter-edge-balcony': case 'hanging-planter-balcony': {
      const b = balconyBase(c, { rail: 'glass' });
      if (kind === 'planter-edge-balcony') planter(c, x0 + 0.25, b.railY + b.railH - 0.95, b.zF - 0.62, w - 0.5, 0.85, 307, 0.9);
      else {
        const n = clamp(Math.round(w / 2.4), 2, 6);
        for (let i = 0; i < n; i++) {
          const px = x0 + ((i + 0.5) * w) / n, potY = b.railY + b.railH - 1.35;
          // pot HANGS BELOW the handrail on two chains
          tubeBetween(c, c.g, c.dark, px - 0.28, b.railY + b.railH - 0.06, b.zF - 0.14, px - 0.2, potY + 0.42, b.zF - 0.02, 0.025);
          tubeBetween(c, c.g, c.dark, px + 0.28, b.railY + b.railH - 0.06, b.zF - 0.14, px + 0.2, potY + 0.42, b.zF - 0.02, 0.025);
          c.k.sphere(c.g, c.k.mat('brick', c.primary || '#A65A3C', { roughness: 0.9 }), px, potY + 0.18, b.zF - 0.02, 0.36); // pot
          B(c, c.g, c.stoneDark, px - 0.34, potY + 0.42, b.zF - 0.36, 0.68, 0.09, 0.68, true); // pot rim
          greenery(c.k, c.g, px, potY + 0.72, b.zF - 0.02, 0.52, 0.42, 401 + i * 13, true);
        }
      }
      break;
    }
    case 'corner-balcony': case 'corner-wrap-balcony': case 'glass-corner-balcony': {
      const b = balconyBase(c, { rail: kind === 'glass-corner-balcony' ? 'glass-posts' : undefined, sideRails: false });
      // L-wrap (front-only shell): wrap rail + return wall + slit + post +
      // planter on the CORNER end (cornerSide / el.side / x), plain rail on
      // the other end — not always the right return.
      const left = wrapLeft(c);
      const rStyle = kind === 'glass-corner-balcony' ? 'glass-posts' : balconyRailStyle(c);
      const wrapX = left ? x0 + 0.16 : x0 + w - 0.16, plainX = left ? x0 + w - 0.16 : x0 + 0.16;
      railRun(c, rStyle, wrapX, b.railY, b.zF - 0.14, Math.max(0.12, b.proj - 0.25), b.railH, true);
      railRun(c, balconyRailStyle(c), plainX, b.railY, b.zF - 0.14, Math.max(0.12, b.proj - 0.3), b.railH, true);
      B(c, c.g, c.frame, left ? x0 + 0.06 : x0 + w - 0.24, b.railY, b.zF - 0.24, 0.18, b.railH + 0.1, 0.18); // corner post
      B(c, c.g, c.wall, left ? x0 : x0 + w - 0.16, y0 + 0.42, baseZ + 0.1, 0.16, h - 0.84, Math.max(0.5, b.proj * 0.42)); // return wall
      B(c, c.g, c.railGlass, left ? x0 + 0.07 : x0 + w - 0.13, y0 + h * 0.34, baseZ + 0.28, 0.06, h * 0.42, Math.max(0.3, b.proj * 0.3), true); // slit in return
      if (kind === 'corner-wrap-balcony') planter(c, left ? x0 + 0.2 : x0 + w - 1.5, b.railY, b.zF - 1.35, 1.3, 1.1, 503, 1.0);
      break;
    }
    case 'pergola-top-balcony': case 'pergola-planter-balcony': {
      const b = balconyBase(c, { topSlab: false });
      for (const sx of [x0 + 0.14, x0 + w - 0.38]) B(c, c.g, c.woodDark, sx, y0 + 0.42, b.zF - 0.38, 0.24, h - 0.75, 0.24); // front posts support the beam
      pergola(c, x0 + 0.1, y0 + h - 0.32, baseZ + 0.1, w - 0.2, b.proj - 0.1);
      if (kind === 'pergola-planter-balcony') {
        planter(c, x0 + 0.3, b.railY, b.zF - 1.0, w * 0.34, 0.8, 601, 1.0);
        planter(c, x0 + w * 0.62, b.railY, b.zF - 1.0, w * 0.34, 0.8, 659, 1.0);
        greenery(c.k, c.g, x0 + w * 0.3, y0 + h - 0.15, b.zF - 0.5, 1.5, 0.45, 701, true);
        greenery(c.k, c.g, x0 + w * 0.72, y0 + h - 0.15, baseZ + b.proj * 0.45, 1.4, 0.45, 733, false);
      }
      break;
    }
    case 'curved-balcony': {
      const b = balconyBase(c, { rail: 'none', sideRails: false, topSlab: false, slab: 'none', deck: false });
      // genuinely CURVED slab (segmented wedges wall->arc) + curved rail in
      // the chosen railing style + straight side rails back to the wall
      const segs = 9, bulge = Math.min(1.15, w * 0.09) * (c.projExplicit ? 1 : clamp(c.rec / 4, 0, 1.5)), style = balconyRailStyle(c);
      for (let i = 0; i < segs; i++) {
        const f1 = i / segs, f2 = (i + 1) / segs, fm = (f1 + f2) / 2;
        const ax = x0 + f1 * w, bx = x0 + f2 * w;
        const az = b.zF + Math.sin(f1 * Math.PI) * bulge, bz = b.zF + Math.sin(f2 * Math.PI) * bulge;
        const mz = b.zF + Math.sin(fm * Math.PI) * bulge;
        const len = Math.hypot(bx - ax, bz - az), ang = Math.atan2(bz - az, bx - ax);
        rotBox(c, c.g, c.concrete, (ax + bx) / 2, y0 + 0.21, (baseZ + mz) / 2, len + 0.1, 0.42, mz - baseZ + 0.1, 0, -ang); // curved slab wedge
        rotBox(c, c.g, c.concrete, (ax + bx) / 2, y0 + h - 0.21, (baseZ + mz) / 2, len + 0.1, 0.42, mz - baseZ + 0.1, 0, -ang); // curved top slab
        if (style === 'parapet') {
          rotBox(c, c.g, c.stucco, (ax + bx) / 2, b.railY + b.railH / 2, (az + bz) / 2, len + 0.04, b.railH, 0.4, 0, -ang);
          rotBox(c, c.g, c.stone, (ax + bx) / 2, b.railY + b.railH - 0.09, (az + bz) / 2, len + 0.04, 0.18, 0.56, 0, -ang);
        } else if (style === 'ms-vertical' || style === 'ss-pipe') {
          const bars = 3;
          for (let bi = 0; bi < bars; bi++) {
            const bf = f1 + ((bi + 0.5) / bars) * (f2 - f1);
            B(c, c.g, style === 'ss-pipe' ? steelTint(c) : c.frameSoft, x0 + bf * w - 0.04, b.railY + 0.14,
              b.zF + Math.sin(bf * Math.PI) * bulge - 0.04, 0.08, b.railH - 0.28, 0.08, true);
          }
          rotBox(c, c.g, style === 'ss-pipe' ? steelTint(c) : c.frame, (ax + bx) / 2, b.railY + b.railH - 0.07, (az + bz) / 2, len + 0.04, 0.13, 0.2, 0, -ang);
          rotBox(c, c.g, c.frame, (ax + bx) / 2, b.railY + 0.08, (az + bz) / 2, len + 0.04, 0.16, 0.18, 0, -ang);
        } else {
          rotBox(c, c.g, c.railGlass, (ax + bx) / 2, b.railY + b.railH / 2, (az + bz) / 2, len - 0.08, b.railH - 0.24, 0.06, 0, -ang);
          rotBox(c, c.g, c.frame, (ax + bx) / 2, b.railY + b.railH - 0.06, (az + bz) / 2, len + 0.04, 0.12, 0.2, 0, -ang);
          rotBox(c, c.g, c.frame, (ax + bx) / 2, b.railY + 0.08, (az + bz) / 2, len + 0.04, 0.16, 0.18, 0, -ang);
        }
      }
      railRun(c, style, x0 + 0.16, b.railY, b.zF - 0.05, b.proj - 0.2, b.railH, true); // side rails
      railRun(c, style, x0 + w - 0.16, b.railY, b.zF - 0.05, b.proj - 0.2, b.railH, true);
      B(c, c.g, c.wood, x0 + 0.06, y0 + h - 0.51, baseZ + 0.08, w - 0.12, 0.09, b.proj - 0.12, true);
      break;
    }
    case 'privacy-screen-balcony': {
      // v17.64 exact 2D: open glass-rail bay LEFT (~72%) + full-height
      // FRONT privacy screen RIGHT (~28%) of thin vertical wood slats
      // with real see-through gaps in a dark frame. (Was: full-width
      // rail + side-return slats only — screen invisible from front.)
      const b = balconyBase(c, { rail: 'none', sideRails: false, backDoorFrac: 0.16 });
      const screenW = Math.max(1.6, w * 0.28), openW = w - screenW;
      railRun(c, balconyRailStyle(c), x0 + 0.12, b.railY, b.zF - 0.14, openW - 0.18, b.railH);
      railRun(c, balconyRailStyle(c), x0 + 0.16, b.railY, b.zF - 0.14, b.proj - 0.3, b.railH, true); // left return
      const sx = x0 + openW, sz = b.zF - 0.22, sBot = y0 + 0.48, sTop = y0 + h - 0.52;
      frameRect(c, c.g, c.dark, sx, sBot, sz, screenW, sTop - sBot, 0.14, 0.16);
      const n = clamp(Math.round(screenW / 0.34), 4, 40), pitch = screenW / n;
      for (let i = 0; i < n; i++) // thin slats, air gaps see through to slider
        B(c, c.g, i % 5 === 4 ? c.woodDark : c.wood, sx + i * pitch + pitch * 0.22, sBot + 0.1, sz + 0.02,
          pitch * 0.56, sTop - sBot - 0.2, 0.11, true);
      // right side return slats keep the privacy wrap
      const side = clamp(Math.round(b.proj / 0.42), 4, 14);
      for (let i = 0; i < side; i++)
        B(c, c.g, i % 2 ? c.woodDark : c.wood, x0 + w - 0.19, sBot, baseZ + 0.18 + (i * (b.proj - 0.4)) / side, 0.11, sTop - sBot, 0.24, true);
      B(c, c.g, c.dark, x0 + w - 0.22, sTop - 0.05, baseZ + 0.1, 0.17, 0.14, b.proj - 0.24);
      planter(c, x0 + 0.3, b.railY, b.zF - 1.05, Math.min(2.4, openW * 0.34), 0.75, 613, 0.8);
      break;
    }
    case 'double-height-balcony': {
      const b = balconyBase(c, { cheeks: true });
      const midY = y0 + h * 0.52;
      // mid slab (mezzanine deck) on posts + edge beam, inside the tall box
      B(c, c.g, c.concrete, x0 + 0.34, midY, baseZ, w - 0.68, 0.34, b.proj * 0.62);
      B(c, c.g, c.accent, x0 + 0.34, midY + 0.08, baseZ + b.proj * 0.62 - 0.04, w - 0.68, 0.18, 0.1, true);
      for (const f of [0.14, 0.86]) B(c, c.g, c.frame, x0 + w * f - 0.11, b.railY, baseZ + b.proj * 0.58, 0.22, midY - b.railY, 0.22); // slab posts
      railRun(c, balconyRailStyle(c), x0 + 0.42, midY + 0.36, baseZ + b.proj * 0.6, w - 0.84, clamp(h * 0.18, 2.2, 3.2)); // mezzanine rail
      B(c, c.g, c.frame, x0 + 0.34, midY + 0.34, b.zF - 0.3, w - 0.68, 0.2, 0.24); // front transom band
      B(c, c.g, c.railGlass, x0 + 0.4, midY + 0.54, b.zF - 0.24, w - 0.8, Math.max(0.4, y0 + h - 0.55 - midY - 0.54), 0.06, true); // upper glazing
      mullionsV(c, c.g, c.frame, x0 + 0.4, midY + 0.54, b.zF - 0.26, w - 0.8, Math.max(0.4, y0 + h - 0.55 - midY - 0.54), clamp(Math.round(w / 2.8), 2, 6), 0.1, 0.12);
      c.k.sphere(c.g, c.k.led(), x0 + w / 2, y0 + h - 1.15, baseZ + b.proj * 0.5, 0.2); // pendant
      c.k.cyl(c.g, c.dark, x0 + w / 2, y0 + h - 1.0, baseZ + b.proj * 0.5, 0.025, 0.55);
      break;
    }
    case 'bay-balcony': {
      const inset = Math.min(1.5, w * 0.16);
      const b = balconyBase(c, { rail: 'none', sideRails: false, slab: 'trapezoid', trapInset: inset });
      railRun(c, balconyRailStyle(c), x0 + inset, b.railY, b.zF - 0.14, w - inset * 2, b.railH);
      for (const sd of [0, 1]) { // angled rails MEET the front rail ends (no splay)
        const sx = sd === 0 ? x0 + 0.14 : x0 + w - 0.14;
        const ex = sd === 0 ? x0 + inset : x0 + w - inset;
        const grp = new THREE.Group();
        grp.position.set(sx, 0, baseZ + 0.3);
        grp.rotation.y = Math.atan2(ex - sx, b.proj - 0.44);
        c.g.add(grp);
        const len = Math.hypot(ex - sx, b.proj - 0.44);
        B(c, grp, c.railGlass, -0.03, b.railY + 0.16, 0, 0.06, b.railH - 0.3, len, true);
        B(c, grp, c.frame, -0.07, b.railY + b.railH - 0.12, 0, 0.14, 0.12, len);
        B(c, grp, c.frame, -0.07, b.railY, 0, 0.14, 0.16, len);
        B(c, c.g, c.frame, ex - 0.08, b.railY, b.zF - 0.22, 0.16, b.railH, 0.16); // corner post joining rails
      }
      break;
    }
    case 'ac-ledge-balcony': {
      // AC offset to the LEFT, back slider visible on the right
      const b = balconyBase(c, { proj: clamp(Math.max(c.proj, 2.0), 1.6, 2.8), topSlab: false, rail: 'ms-vertical', backDoorFrac: 0.92 });
      const uw = Math.min(2.6, w * 0.34), ux = x0 + 0.35, uy = y0 + 0.62, uz = baseZ + 0.35;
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
      c.k.cyl(c.g, c.steel, ux + uw + 0.16, y0 + 0.05, uz + 0.4, 0.07, uy - y0); // drain pipe to deck
      void b;
      break;
    }
    case 'recessed-balcony': case 'recessed-balcony-wood-soffit': {
      // Recess honoured literally 0..72in; 0 = flat (slider/rail/floor all
      // flush at the wall face, no loggia pocket).
      const rec = clamp(c.rec, 0, 6), flat = rec <= 0.01;
      const backZ = baseZ - rec - (flat ? 0.3 : 0);
      recessPocket(c, baseZ - rec, { sill: false });
      B(c, c.g, c.concrete, x0, y0, flat ? baseZ - 0.12 : baseZ - rec, w, 0.42, flat ? 0.12 : rec + 0.3); // loggia floor
      if (!flat) B(c, c.g, c.wood, x0 + 0.1, y0 + 0.43, baseZ - rec + 0.1, w - 0.2, 0.06, Math.max(0.2, rec - 0.1), true);
      { // v17.64: wood soffit reads from the front — fascia band at the
        // opening head, plank underside running back, emissive downlights.
        const woodSoffit = kind === 'recessed-balcony-wood-soffit';
        const soffitMat = woodSoffit ? c.wood : c.wall;
        const slats = clamp(Math.round(w / 0.55), 4, 28);
        for (let i = 0; i < slats; i++)
          B(c, c.g, woodSoffit && i % 5 === 4 ? c.woodDark : soffitMat, x0 + ((i + 0.08) * w) / slats, y0 + h - 0.3,
            flat ? baseZ - 0.15 : baseZ - rec, (w / slats) * 0.84, 0.2, flat ? 0.15 : rec + 0.15, true);
        if (woodSoffit) {
          B(c, c.g, c.wood, x0 + 0.04, y0 + h - 0.62, baseZ - 0.12, w - 0.08, 0.34, 0.16, true); // front fascia
          for (let i = 1; i < slats; i++)
            B(c, c.g, c.woodDark, x0 + (w * i) / slats - 0.02, y0 + h - 0.6, baseZ + 0.03, 0.04, 0.3, 0.03, true); // fascia grooves
          B(c, c.g, c.dark, x0 + 0.04, y0 + h - 0.68, baseZ - 0.1, w - 0.08, 0.06, 0.12, true); // AO line
        }
        const n = clamp(Math.round(w / 3.2), 2, 6);
        for (let i = 0; i < n; i++) {
          const lx = x0 + (w * (i + 0.5)) / n, lz = flat ? baseZ - 0.3 : baseZ - rec * 0.45;
          c.k.cyl(c.g, c.dark, lx, y0 + h - 0.36, lz, 0.19, 0.04);
          c.k.cyl(c.g, c.k.led(), lx, y0 + h - 0.37, lz, 0.145, 0.045);
        }
        // side cheek returns in wall colour so the loggia has depth sides
        if (!flat) for (const sx of [x0, x0 + w - 0.16])
          B(c, c.g, c.wall, sx, y0 + 0.42, baseZ - rec, 0.16, h - 0.84, rec);
      }
      const dw = w * 0.6, dx = x0 + (w - dw) / 2, dh = Math.min(h - 1.2, 7.4);
      backWallPanel(c, x0, y0, w, h, backZ - 0.13, dx, y0 + 0.48, dw, dh); // back wall, no see-through ring
      frameRectOpen(c, c.g, c.frame, dx, y0 + 0.48, backZ + 0.05, dw, dh, 0.16, 0.22);
      glassPane(c, c.g, dx + 0.16, y0 + 0.53, backZ + 0.13, dw - 0.32, dh - 0.21);
      mullionsV(c, c.g, c.frame, dx + 0.16, y0 + 0.53, backZ + (flat ? 0.08 : 0.15), dw - 0.32, dh - 0.21, c.divs || 3);
      railRun(c, balconyRailStyle(c), x0 + 0.14, y0 + 0.48, flat ? baseZ - 0.14 : baseZ + 0.16, w - 0.28, clamp(h * 0.36, 2.4, 3.6));
      break;
    }
    case 'jaali-front-balcony': {
      const b = balconyBase(c, { rail: 'none', sideRails: false });
      B(c, c.g, c.stucco, x0 + 0.12, b.railY, b.zF - 0.34, w - 0.24, 1.05, 0.4); // low parapet
      B(c, c.g, c.stone, x0 + 0.06, b.railY + 1.05, b.zF - 0.4, w - 0.12, 0.16, 0.52);
      const jaaliH = Math.max(0.5, b.railH - 1.35); // jaali stays WITHIN rail height
      frameRect(c, c.g, c.frame, x0 + 0.2, b.railY + 1.21, b.zF - 0.3, w - 0.4, jaaliH, 0.11, 0.14);
      fineLattice(c, c.g, c.k.mat('brick', c.primary || '#B4653F', { roughness: 0.9 }),
        x0 + 0.31, b.railY + 1.32, b.zF - 0.26, w - 0.62, jaaliH - 0.22, 0.44, 'diamond', 0.06, 0.09);
      railRun(c, 'ms-vertical', x0 + 0.16, b.railY, b.zF - 0.14, b.proj - 0.3, b.railH, true);
      railRun(c, 'ms-vertical', x0 + w - 0.16, b.railY, b.zF - 0.14, b.proj - 0.3, b.railH, true);
      break;
    }
    case 'terrace-balcony': {
      const b = balconyBase(c, { topSlab: false, rail: 'parapet' });
      planter(c, x0 + 0.35, b.railY, b.zF - 1.15, w * 0.3, 0.85, 809, 1.05);
      planter(c, x0 + w * 0.66, b.railY, b.zF - 1.15, w * 0.3, 0.85, 853, 1.05);
      // pergola beam SUPPORTED: front + back posts
      const pergDepth = Math.min(2.6, b.proj - 0.6);
      for (const sx of [x0 + 0.3, x0 + w - 0.55]) {
        B(c, c.g, c.woodDark, sx, y0 + 0.42, baseZ + 0.25 + pergDepth - 0.37, 0.25, h - 0.8, 0.25); // under front beam
        B(c, c.g, c.woodDark, sx, y0 + 0.42, baseZ + 0.3, 0.25, h - 0.8, 0.25);
      }
      pergola(c, x0 + 0.2, y0 + h - 0.35, baseZ + 0.25, w - 0.4, pergDepth);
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
      // swing bar SUPPORTED by end posts down to the deck
      for (const px of [sx - 0.3, sx + sw + 0.08])
        B(c, c.g, c.woodDark, px, b.railY, sz - 0.11, 0.22, y0 + h - 0.75 - b.railY, 0.22);
      hCyl(c, c.g, c.woodDark, x0 + w / 2, y0 + h - 0.75, sz, 0.09, sw + 0.7);
      for (const fx of [sx + 0.25, sx + sw - 0.25]) {
        tubeBetween(c, c.g, c.dark, fx, y0 + h - 0.78, sz, fx, seatY + 0.55, sz - 0.55, 0.03);
        tubeBetween(c, c.g, c.dark, fx, y0 + h - 0.78, sz, fx, seatY + 0.55, sz + 0.55, 0.03);
      }
      B(c, c.g, c.wood, sx, seatY, sz - 0.68, sw, 0.16, 1.36);                    // seat
      B(c, c.g, c.k.mat('stucco', '#7E8C6A', { roughness: 0.95 }), sx + 0.12, seatY + 0.16, sz - 0.6, sw - 0.24, 0.24, 1.2); // cushion
      rotBox(c, c.g, c.wood, x0 + w / 2, seatY + 0.95, sz - 0.78, sw, 1.35, 0.14, -0.16); // backrest
      for (let i = 0; i < 3; i++)
        B(c, c.g, c.k.mat('stucco', ['#C08552', '#7E8C6A', '#B4653F'][i], { roughness: 0.95 }),
          sx + 0.35 + (i * (sw - 0.9)) / 2, seatY + 0.42, sz - 0.62, 0.78, 0.78, 0.22);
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
      const ft = c.el.frameStyle === 'thin' ? 0.3 : c.el.frameStyle === 'double-layer' ? 0.5 : clamp(Math.min(w, h) * 0.09, 0.55, 1.0);
      B(c, c.g, c.concrete, x0, y0 + h - ft, baseZ, w, ft, b.proj);
      B(c, c.g, c.concrete, x0, y0, baseZ, w, ft, b.proj);
      B(c, c.g, c.concrete, x0, y0 + ft, baseZ, ft, h - ft * 2, b.proj);
      B(c, c.g, c.concrete, x0 + w - ft, y0 + ft, baseZ, ft, h - ft * 2, b.proj);
      if (c.el.frameStyle === 'double-layer') { // inner second frame layer
        const t2 = 0.22, inset2 = ft + 0.28;
        B(c, c.g, c.accent, x0 + inset2, y0 + h - inset2 - t2, baseZ + b.proj - 0.5, w - inset2 * 2, t2, 0.3);
        B(c, c.g, c.accent, x0 + inset2, y0 + inset2, baseZ + b.proj - 0.5, t2, h - inset2 * 2, 0.3);
        B(c, c.g, c.accent, x0 + w - inset2 - t2, y0 + inset2, baseZ + b.proj - 0.5, t2, h - inset2 * 2, 0.3);
      }
      B(c, c.g, c.accent, x0, y0 + h - ft - 0.14, baseZ + b.proj - 0.1, w, 0.14, 0.12, true);
      B(c, c.g, c.wood, x0 + ft, y0 + h - ft - 0.08, baseZ + 0.08, w - ft * 2, 0.08, b.proj - 0.16, true); // wood soffit underside
      // v17.64 wood soffit fascia under the frame head (2D band) + grooves
      B(c, c.g, c.wood, x0 + ft, y0 + h - ft - 0.42, baseZ + b.proj - 0.18, w - ft * 2, 0.34, 0.14, true);
      { const grooves = clamp(Math.round(w / 0.55), 3, 28);
        for (let i = 1; i < grooves; i++)
          B(c, c.g, c.woodDark, x0 + ft + ((w - ft * 2) * i) / grooves - 0.02, y0 + h - ft - 0.4, baseZ + b.proj - 0.03, 0.04, 0.3, 0.03, true);
        B(c, c.g, c.dark, x0 + ft, y0 + h - ft - 0.48, baseZ + b.proj - 0.16, w - ft * 2, 0.06, 0.12, true); }
      { const dn = clamp(Math.round(w / 3.2), 2, 6);
        for (let i = 0; i < dn; i++) {
          c.k.cyl(c.g, c.dark, x0 + (w * (i + 0.5)) / dn, y0 + h - ft - 0.14, baseZ + b.proj * 0.55, 0.19, 0.04);
          c.k.cyl(c.g, c.k.led(), x0 + (w * (i + 0.5)) / dn, y0 + h - ft - 0.15, baseZ + b.proj * 0.55, 0.145, 0.045);
        } }
      railRun(c, balconyRailStyle(c), x0 + ft + 0.08, y0 + ft + 0.06, baseZ + b.proj - 0.22, w - ft * 2 - 0.16, clamp(h * 0.34, 2.3, 3.5));
      planter(c, x0 + ft + 0.3, y0 + ft + 0.06, baseZ + b.proj - 0.95, Math.min(2.6, w * 0.3), 0.7, 811, 0.8);
      break;
    }
    case 'rounded-frame-balcony': case 'arched-soffit-balcony': {
      const proj = balconyProj(c, projFt(c, 3.2, 6)); // recess slider scales frame depth too
      if (kind === 'rounded-frame-balcony') {
        const ft = clamp(Math.min(w, h) * 0.1, 0.6, 1.05), r = Math.min(1.6, Math.min(w, h) * 0.22);
        const b = balconyBase(c, { rail: 'none', sideRails: false, topSlab: false, proj, projFinal: true, backDoors: 'none', backWall: false, slab: 'none', deck: false });
        B(c, c.g, c.wood, x0 + ft - 0.1, y0 + ft - 0.06, baseZ + 0.06, w - ft * 2 + 0.2, 0.08, proj - 0.24, true); // deck plate inside frame
        const rounded = (ww: number, hh: number, rr: number): THREE.Shape => {
          const s2 = new THREE.Shape();
          s2.moveTo(rr, 0); s2.lineTo(ww - rr, 0); s2.absarc(ww - rr, rr, rr, -Math.PI / 2, 0, false);
          s2.lineTo(ww, hh - rr); s2.absarc(ww - rr, hh - rr, rr, 0, Math.PI / 2, false);
          s2.lineTo(rr, hh); s2.absarc(rr, hh - rr, rr, Math.PI / 2, Math.PI, false);
          s2.lineTo(0, rr); s2.absarc(rr, rr, rr, Math.PI, Math.PI * 1.5, false);
          return s2;
        };
        const outer = rounded(w, h, r);
        outer.holes.push(new THREE.Path(rounded(w - ft * 2, h - ft * 2, Math.max(0.3, r - ft)).getPoints(40)
          .map((p) => new THREE.Vector2(p.x + ft, p.y + ft))));
        c.k.extrude(c.g, c.concrete, outer, x0, y0, baseZ + 0.04, proj - 0.04);
        B(c, c.g, c.wood, x0 + ft, y0 + h - ft - 0.09, baseZ + 0.1, w - ft * 2, 0.09, proj - 0.2, true);
        railRun(c, balconyRailStyle(c), x0 + ft + 0.1, y0 + ft + 0.05, baseZ + proj - 0.24, w - ft * 2 - 0.2, clamp(h * 0.34, 2.3, 3.5));
        planter(c, x0 + w - ft - Math.min(2.6, w * 0.3) - 0.3, y0 + ft + 0.05, baseZ + proj - 0.95, Math.min(2.6, w * 0.3), 0.7, 823, 0.8); // rounded-frame planter
        void b;
      } else {
        const b = balconyBase(c, { topSlab: false, proj, projFinal: true }); // back slider from chassis ONCE
        const spandrelH = h * 0.34;
        // Arch must READ from the front: hole crown sits BELOW the top slab
        // (old hole ran behind the slab, hiding the crown), spandrel front
        // flush with the slab front, plus a proud arch trim ring + keystone.
        const archH = Math.max(0.5, spandrelH - 0.48);
        const sp = new THREE.Shape();
        sp.moveTo(0, 0); sp.lineTo(w, 0); sp.lineTo(w, spandrelH); sp.lineTo(0, spandrelH); sp.closePath();
        sp.holes.push(new THREE.Path(archShape(w - 0.7, archH).getPoints(40).map((p) => new THREE.Vector2(p.x + 0.35, p.y))));
        c.k.extrude(c.g, c.wall, sp, x0, y0 + h - spandrelH, baseZ + proj - 0.42, 0.48);
        B(c, c.g, c.concrete, x0, y0 + h - 0.42, baseZ - 0.05, w, 0.42, proj + 0.12);
        archRing(c, c.stone, x0 + 0.21, y0 + h - spandrelH - 0.02, baseZ + proj + 0.02, w - 0.42, archH + 0.3, 0.15, 0.14); // arch trim
        B(c, c.g, c.stoneDark, x0 + w / 2 - 0.16, y0 + h - spandrelH + archH - 0.18, baseZ + proj + 0.04, 0.32, 0.5, 0.16); // keystone
        B(c, c.g, c.wood, x0 + 0.06, y0 + h - 0.51, baseZ + 0.08, w - 0.12, 0.09, Math.max(0.3, proj - 0.72), true);
        for (const f of [0.3, 0.7]) c.k.cyl(c.g, c.k.led(), x0 + w * f, y0 + h - 0.56, baseZ + proj * 0.42, 0.15, 0.045);
        planter(c, x0 + 0.35, b.railY, b.zF - 1.05, Math.min(2.6, w * 0.3), 0.75, 839, 0.85); // arched planter
      }
      if (kind === 'rounded-frame-balcony') { // back slider (chassis ran with none)
        const dw = w * 0.58, dx = x0 + (w - dw) / 2, dh = Math.min(h - 1.4, 7.4);
        backWallPanel(c, x0, y0, w, h, baseZ - 0.13, dx, y0 + 0.55, dw, dh);
        frameRectOpen(c, c.g, c.frame, dx, y0 + 0.55, baseZ + 0.05, dw, dh, 0.16, 0.22);
        glassPane(c, c.g, dx + 0.16, y0 + 0.6, baseZ + 0.13, dw - 0.32, dh - 0.21);
        mullionsV(c, c.g, c.frame, dx + 0.16, y0 + 0.6, baseZ + 0.15, dw - 0.32, dh - 0.21, c.divs || 3);
      }
      break;
    }

    /* ---- Balcony Templates: one-tap full units (slab+soffit+slider+rail+extras) ---- */
    case 'tpl-balcony-glass-rail': {
      const b = balconyBase(c, { rail: 'glass' });
      B(c, c.g, c.accent, x0 + 0.2, b.railY + b.railH + 0.04, b.zF - 0.3, w - 0.4, 0.09, 0.22, true); // accent handrail cap
      break;
    }
    case 'tpl-balcony-ms-rail': {
      balconyBase(c, { rail: 'ms-vertical', cheeks: true });
      break;
    }
    case 'tpl-balcony-recessed-niche': {
      // True loggia pocket: recess slider 0..72in honoured, wood soffit slats + LED.
      const rec = clamp(c.rec, 0, 6), flat = rec <= 0.01;
      const backZ = baseZ - rec - (flat ? 0.3 : 0);
      recessPocket(c, baseZ - rec, { sill: false });
      B(c, c.g, c.concrete, x0, y0, flat ? baseZ - 0.12 : baseZ - rec, w, 0.42, flat ? 0.12 : rec + 0.3);
      if (!flat) B(c, c.g, c.wood, x0 + 0.1, y0 + 0.43, baseZ - rec + 0.1, w - 0.2, 0.06, Math.max(0.2, rec - 0.1), true);
      const slats = clamp(Math.round(w / 0.55), 4, 28);
      for (let i = 0; i < slats; i++)
        B(c, c.g, i % 5 === 4 ? c.woodDark : c.wood, x0 + ((i + 0.08) * w) / slats, y0 + h - 0.3, flat ? baseZ - 0.15 : baseZ - rec, (w / slats) * 0.84, 0.2, flat ? 0.15 : rec + 0.15, true);
      B(c, c.g, c.wood, x0 + 0.04, y0 + h - 0.62, baseZ - 0.12, w - 0.08, 0.34, 0.16, true); // soffit fascia (v17.64)
      const dn = clamp(Math.round(w / 3.2), 2, 6);
      for (let i = 0; i < dn; i++) c.k.cyl(c.g, c.k.led(), x0 + (w * (i + 0.5)) / dn, y0 + h - 0.37, flat ? baseZ - 0.3 : baseZ - rec * 0.45, 0.145, 0.045);
      const dw = w * 0.62, dx = x0 + (w - dw) / 2, dh = Math.min(h - 1.2, 7.4);
      backWallPanel(c, x0, y0, w, h, backZ - 0.13, dx, y0 + 0.48, dw, dh);
      frameRectOpen(c, c.g, c.frame, dx, y0 + 0.48, backZ + 0.05, dw, dh, 0.16, 0.22);
      glassPane(c, c.g, dx + 0.16, y0 + 0.53, backZ + 0.13, dw - 0.32, dh - 0.21);
      mullionsV(c, c.g, c.frame, dx + 0.16, y0 + 0.53, backZ + (flat ? 0.08 : 0.15), dw - 0.32, dh - 0.21, c.divs || 3);
      railRun(c, balconyRailStyle(c), x0 + 0.14, y0 + 0.48, flat ? baseZ - 0.14 : baseZ + 0.16, w - 0.28, clamp(h * 0.36, 2.4, 3.6));
      planter(c, x0 + w - Math.min(2.4, w * 0.28) - 0.3, y0 + 0.48, flat ? baseZ - 0.9 : baseZ - Math.min(rec, 1.2), Math.min(2.4, w * 0.28), 0.7, 911, 0.8);
      break;
    }
    case 'tpl-balcony-planter': {
      const b = balconyBase(c, { rail: 'glass' });
      planter(c, x0 + 0.25, b.railY + b.railH - 0.95, b.zF - 0.62, w - 0.5, 0.85, 307, 0.9);
      planter(c, x0 + 0.35, b.railY, b.zF - 1.15, w * 0.3, 0.8, 919, 1.0);
      break;
    }
    case 'tpl-balcony-pergola': {
      const b = balconyBase(c, { topSlab: false });
      for (const sx of [x0 + 0.14, x0 + w - 0.38]) B(c, c.g, c.woodDark, sx, y0 + 0.42, b.zF - 0.38, 0.24, h - 0.75, 0.24);
      pergola(c, x0 + 0.1, y0 + h - 0.95, baseZ + 0.1, w - 0.2, b.proj - 0.1);
      planter(c, x0 + 0.3, b.railY, b.zF - 1.0, w * 0.34, 0.8, 601, 1.0);
      greenery(c.k, c.g, x0 + w * 0.7, y0 + h - 0.85, b.zF - 0.5, 1.4, 0.45, 929, true);
      break;
    }
    case 'tpl-balcony-curved': {
      const b = balconyBase(c, { rail: 'none', sideRails: false, topSlab: false, slab: 'none', deck: false });
      const segs = 9, bulge = Math.min(1.15, w * 0.09) * clamp(c.rec / 4, 0, 1.5), style = balconyRailStyle(c);
      for (let i = 0; i < segs; i++) {
        const f1 = i / segs, f2 = (i + 1) / segs, fm = (f1 + f2) / 2;
        const ax = x0 + f1 * w, bx = x0 + f2 * w;
        const az = b.zF + Math.sin(f1 * Math.PI) * bulge, bz = b.zF + Math.sin(f2 * Math.PI) * bulge;
        const mz = b.zF + Math.sin(fm * Math.PI) * bulge;
        const len = Math.hypot(bx - ax, bz - az), ang = Math.atan2(bz - az, bx - ax);
        rotBox(c, c.g, c.concrete, (ax + bx) / 2, y0 + 0.21, (baseZ + mz) / 2, len + 0.1, 0.42, mz - baseZ + 0.1, 0, -ang);
        rotBox(c, c.g, c.concrete, (ax + bx) / 2, y0 + h - 0.21, (baseZ + mz) / 2, len + 0.1, 0.42, mz - baseZ + 0.1, 0, -ang);
        if (style === 'ms-vertical' || style === 'ss-pipe') {
          for (let bi = 0; bi < 3; bi++) {
            const bf = f1 + ((bi + 0.5) / 3) * (f2 - f1);
            B(c, c.g, c.frameSoft, x0 + bf * w - 0.04, b.railY + 0.14, b.zF + Math.sin(bf * Math.PI) * bulge - 0.04, 0.08, b.railH - 0.28, 0.08, true);
          }
        } else {
          rotBox(c, c.g, c.railGlass, (ax + bx) / 2, b.railY + b.railH / 2, (az + bz) / 2, len - 0.08, b.railH - 0.24, 0.06, 0, -ang);
        }
        rotBox(c, c.g, c.frame, (ax + bx) / 2, b.railY + b.railH - 0.06, (az + bz) / 2, len + 0.04, 0.12, 0.2, 0, -ang);
        rotBox(c, c.g, c.frame, (ax + bx) / 2, b.railY + 0.08, (az + bz) / 2, len + 0.04, 0.16, 0.18, 0, -ang);
      }
      railRun(c, style, x0 + 0.16, b.railY, b.zF - 0.05, b.proj - 0.2, b.railH, true);
      railRun(c, style, x0 + w - 0.16, b.railY, b.zF - 0.05, b.proj - 0.2, b.railH, true);
      B(c, c.g, c.wood, x0 + 0.06, y0 + h - 0.51, baseZ + 0.08, w - 0.12, 0.09, b.proj - 0.12, true);
      planter(c, x0 + w * 0.36, b.railY, b.zF - 0.85, w * 0.28, 0.75, 937, 0.85);
      break;
    }
    case 'tpl-balcony-double-height': {
      const b = balconyBase(c, { cheeks: true });
      const midY = y0 + h * 0.52;
      B(c, c.g, c.concrete, x0 + 0.34, midY, baseZ, w - 0.68, 0.34, b.proj * 0.62);
      B(c, c.g, c.accent, x0 + 0.34, midY + 0.08, baseZ + b.proj * 0.62 - 0.04, w - 0.68, 0.18, 0.1, true);
      for (const f of [0.14, 0.86]) B(c, c.g, c.frame, x0 + w * f - 0.11, b.railY, baseZ + b.proj * 0.58, 0.22, midY - b.railY, 0.22);
      railRun(c, balconyRailStyle(c), x0 + 0.42, midY + 0.36, baseZ + b.proj * 0.6, w - 0.84, clamp(h * 0.16, 2.2, 3.2));
      B(c, c.g, c.frame, x0 + 0.34, midY + 0.34, b.zF - 0.3, w - 0.68, 0.2, 0.24);
      B(c, c.g, c.railGlass, x0 + 0.4, midY + 0.54, b.zF - 0.24, w - 0.8, Math.max(0.4, y0 + h - 0.55 - midY - 0.54), 0.06, true);
      mullionsV(c, c.g, c.frame, x0 + 0.4, midY + 0.54, b.zF - 0.26, w - 0.8, Math.max(0.4, y0 + h - 0.55 - midY - 0.54), c.divs || 4, 0.1, 0.12);
      c.k.sphere(c.g, c.k.led(), x0 + w / 2, y0 + h - 1.15, baseZ + b.proj * 0.5, 0.2);
      c.k.cyl(c.g, c.dark, x0 + w / 2, y0 + h - 1.0, baseZ + b.proj * 0.5, 0.025, 0.55);
      planter(c, x0 + 0.5, b.railY, b.zF - 1.05, Math.min(2.6, w * 0.3), 0.75, 941, 0.9);
      break;
    }
    case 'tpl-balcony-jaali-privacy': {
      const b = balconyBase(c, { rail: 'none', sideRails: false });
      B(c, c.g, c.stucco, x0 + 0.12, b.railY, b.zF - 0.34, w - 0.24, 1.05, 0.4);
      B(c, c.g, c.stone, x0 + 0.06, b.railY + 1.05, b.zF - 0.4, w - 0.12, 0.16, 0.52);
      const jaaliH = Math.max(0.5, b.railH - 1.35);
      frameRect(c, c.g, c.frame, x0 + 0.2, b.railY + 1.21, b.zF - 0.3, w - 0.4, jaaliH, 0.11, 0.14);
      fineLattice(c, c.g, c.k.mat('brick', c.primary || '#B4653F', { roughness: 0.9 }),
        x0 + 0.31, b.railY + 1.32, b.zF - 0.26, w - 0.62, jaaliH - 0.22, 0.44, 'diamond', 0.06, 0.09);
      // full-height privacy slats on the right return, open rail left
      const slats = clamp(Math.round(b.proj / 0.52), 4, 12);
      for (let i = 0; i < slats; i++)
        B(c, c.g, i % 2 ? c.woodDark : c.wood, x0 + w - 0.19, y0 + 0.48, baseZ + 0.18 + (i * (b.proj - 0.36)) / slats, 0.11, h - 1.0, 0.3, true);
      railRun(c, 'ms-vertical', x0 + 0.16, b.railY, b.zF - 0.14, b.proj - 0.3, b.railH, true);
      break;
    }
    case 'tpl-balcony-frame-box': {
      const b = balconyBase(c, { rail: 'none', sideRails: false, topSlab: false, deck: false });
      const ft = c.el.frameStyle === 'thin' ? 0.3 : c.el.frameStyle === 'double-layer' ? 0.5 : clamp(Math.min(w, h) * 0.09, 0.55, 1.0);
      B(c, c.g, c.concrete, x0, y0 + h - ft, baseZ, w, ft, b.proj);
      B(c, c.g, c.concrete, x0, y0, baseZ, w, ft, b.proj);
      B(c, c.g, c.concrete, x0, y0 + ft, baseZ, ft, h - ft * 2, b.proj);
      B(c, c.g, c.concrete, x0 + w - ft, y0 + ft, baseZ, ft, h - ft * 2, b.proj);
      if (c.el.frameStyle === 'double-layer') {
        const t2 = 0.22, inset2 = ft + 0.28;
        B(c, c.g, c.accent, x0 + inset2, y0 + h - inset2 - t2, baseZ + b.proj - 0.5, w - inset2 * 2, t2, 0.3);
        B(c, c.g, c.accent, x0 + inset2, y0 + inset2, baseZ + b.proj - 0.5, t2, h - inset2 * 2, 0.3);
        B(c, c.g, c.accent, x0 + w - inset2 - t2, y0 + inset2, baseZ + b.proj - 0.5, t2, h - inset2 * 2, 0.3);
      }
      B(c, c.g, c.wood, x0 + ft, y0 + h - ft - 0.08, baseZ + 0.08, w - ft * 2, 0.08, b.proj - 0.16, true);
      for (const f of [0.3, 0.7]) c.k.cyl(c.g, c.k.led(), x0 + w * f, y0 + h - ft - 0.13, baseZ + b.proj * 0.55, 0.15, 0.045);
      railRun(c, balconyRailStyle(c), x0 + ft + 0.08, y0 + ft + 0.06, baseZ + b.proj - 0.22, w - ft * 2 - 0.16, clamp(h * 0.34, 2.3, 3.5));
      planter(c, x0 + ft + 0.3, y0 + ft + 0.06, baseZ + b.proj - 0.95, Math.min(2.6, w * 0.3), 0.7, 811, 0.8);
      break;
    }
    case 'tpl-balcony-navy-groove': {
      const b = balconyBase(c, { rail: 'glass' });
      const groove = c.k.mat('stucco', c.primary || '#16233F', { libraryId: 'plaster-groove-navy', repeatX: w / 4, repeatY: h / 4, roughness: 0.94 });
      B(c, c.g, groove, x0 + 0.08, y0 + 0.48, baseZ + 0.02, w * 0.3, h - 1.1, 0.09, true);
      B(c, c.g, groove, x0 + w * 0.7, y0 + 0.48, baseZ + 0.02, w * 0.22, h - 1.1, 0.09, true);
      for (const f of [0.25, 0.5, 0.75])
        B(c, c.g, c.stucco, x0 + w * f - 0.17, b.railY, b.zF - 0.42, 0.34, b.railH, 0.46);
      break;
    }
    case 'tpl-balcony-ochre-voronoi': {
      const b = balconyBase(c, { rail: 'glass' });
      B(c, c.g, c.k.mat('stucco', c.primary || '#C9973F', { roughness: 0.9 }), x0 + 0.08, y0 + 0.48, baseZ + 0.02, w * 0.3, h - 1.1, 0.09, true);
      buildBossDesign(c.k, c.g, { ...c.el, kind: 'voronoi-cnc-jali', color: c.b.col2 || '#F4EFE4', dynamicParams: { density: 3 } },
        { ...c.b, x0: x0 + w * 0.68, y0: b.railY, w: w * 0.3, h: h - 1.3, baseZ: b.zF - 0.55 });
      break;
    }
    case 'tpl-balcony-twin-arch': {
      const b = balconyBase(c, { rail: 'glass' });
      buildBossDesign(c.k, c.g, { ...c.el, kind: 'scalloped-twin-arch-fascia' },
        { ...c.b, x0: x0 + 0.08, y0: y0 + h - 2.1, w: w - 0.16, h: 1.7, baseZ: b.zF - 0.85 });
      break;
    }
    case 'tpl-balcony-niche-bar': {
      const b = balconyBase(c, { rail: 'none', sideRails: false });
      buildBossDesign(c.k, c.g, { ...c.el, kind: 'niche-bar-parapet' },
        { ...c.b, x0, y0: b.railY, w, h: b.railH, baseZ: b.zF - 0.72 });
      break;
    }
    case 'tpl-balcony-t-post-glass': {
      const b = balconyBase(c, { rail: 'none', sideRails: false });
      buildBossDesign(c.k, c.g, { ...c.el, kind: 't-post-glass-rail' },
        { ...c.b, x0, y0: b.railY, w, h: b.railH, baseZ: b.zF - 0.72 });
      break;
    }
    case 'tpl-balcony-slotted-pier': {
      const b = balconyBase(c, { rail: 'glass' });
      buildBossDesign(c.k, c.g, { ...c.el, kind: 'slotted-ladder-pier' },
        { ...c.b, x0: x0 + w - 1.35, y0: b.railY, w: 1.25, h: h - 1.3, baseZ: b.zF - 0.85 });
      break;
    }
    case 'tpl-balcony-terrace-swing': {
      const b = balconyBase(c, { topSlab: false, rail: 'parapet' });
      planter(c, x0 + 0.35, b.railY, b.zF - 1.15, w * 0.26, 0.85, 809, 1.05);
      planter(c, x0 + w * 0.7, b.railY, b.zF - 1.15, w * 0.26, 0.85, 853, 1.05);
      const sw = Math.min(4.6, w * 0.44), sx = x0 + (w - sw) / 2, seatY = y0 + 1.55, sz = baseZ + b.proj * 0.5;
      for (const px of [sx - 0.3, sx + sw + 0.08])
        B(c, c.g, c.woodDark, px, b.railY, sz - 0.11, 0.22, y0 + h - 0.75 - b.railY, 0.22);
      hCyl(c, c.g, c.woodDark, x0 + w / 2, y0 + h - 0.75, sz, 0.09, sw + 0.7);
      for (const fx of [sx + 0.25, sx + sw - 0.25]) {
        tubeBetween(c, c.g, c.dark, fx, y0 + h - 0.78, sz, fx, seatY + 0.55, sz - 0.55, 0.03);
        tubeBetween(c, c.g, c.dark, fx, y0 + h - 0.78, sz, fx, seatY + 0.55, sz + 0.55, 0.03);
      }
      B(c, c.g, c.wood, sx, seatY, sz - 0.68, sw, 0.16, 1.36);
      B(c, c.g, c.k.mat('stucco', '#7E8C6A', { roughness: 0.95 }), sx + 0.12, seatY + 0.16, sz - 0.6, sw - 0.24, 0.24, 1.2);
      rotBox(c, c.g, c.wood, x0 + w / 2, seatY + 0.95, sz - 0.78, sw, 1.35, 0.14, -0.16);
      pergola(c, x0 + 0.2, y0 + h - 0.95, baseZ + 0.25, w - 0.4, Math.min(2.6, b.proj - 0.6));
      break;
    }
    default: balconyBase(c, { cheeks: true }); break;
  }
}

/* ---------------- railings ---------------- */

function buildRailing(c: Ctx, kind: string) {
  const { x0, y0, w, h, baseZ } = c;
  // Flush to the wall face (explicit projection moves it out, cap 96in);
  // base slab INSIDE the element box, not floating / below bbox. Projected
  // railings get wall brackets so they never detach from the wall.
  const projOut = c.projExplicit ? clamp(c.proj, 0, 8) : 0;
  const z = baseZ + 0.16 + projOut;
  B(c, c.g, c.stone, x0, y0, z - 0.3, w, 0.16, 0.6); // coping / base channel slab
  if (projOut > 0.04) {
    const n = clamp(Math.round(w / 4.5), 1, 6);
    for (let i = 0; i <= n; i++) {
      const bx = clamp(x0 + (w * i) / n, x0 + 0.12, x0 + w - 0.12);
      B(c, c.g, c.frame, bx - 0.11, y0 + 0.1, baseZ - 0.02, 0.22, Math.max(0.4, h - 0.3), 0.1, true); // wall plate
      tubeBetween(c, c.g, c.frame, bx, y0 + h - 0.32, baseZ + 0.04, bx, y0 + h - 0.32, z, 0.045); // top strut
      tubeBetween(c, c.g, c.frame, bx, y0 + 0.22, baseZ + 0.04, bx, y0 + 0.22, z, 0.045);          // base strut
      tubeBetween(c, c.g, c.frameSoft, bx, y0 + 0.22, baseZ + 0.04, bx, y0 + h - 0.32, z, 0.035); // diagonal brace
    }
    B(c, c.g, c.stone, x0, y0, baseZ - 0.02, w, 0.12, projOut + 0.32); // support ledge wall -> rail base
  }
  const style: RailStyle =
    kind === 'ms-vertical-railing' ? 'ms-vertical'
    : kind === 'ms-horizontal-railing' ? 'ms-horizontal'
    : kind === 'cnc-jaali-rail' ? 'cnc-jaali'
    : kind === 'ss-pipe-railing' ? 'ss-pipe'
    : kind === 'frameless-glass-railing' ? 'frameless'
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
  railRun(c, style, x0, y0 + 0.1, z, w, Math.max(0.5, h - 0.1));
  if (kind === 'terrace-glass-planter-railing') {
    B(c, c.g, c.stone, x0, y0, z + 0.26, w, 0.12, 0.95); // planter support slab
    planter(c, x0 + 0.2, y0 + 0.1, z + 0.32, w - 0.4, 0.8, 907, 0.85); // planter trough at glass base, inside width
    B(c, c.g, c.k.led(), x0 + 0.3, y0 + h - 0.24, z - 0.16, w - 0.6, 0.045, 0.05, true); // handrail LED
  }
}

/* ---------------- entry ---------------- */

export function buildOpeningDesign(k: DesignKit, g: THREE.Group, el: FacadeElement, b: ElBox, cat: string): boolean {
  if (buildBossDesign(k, g, el, b)) return true;
  if (cat !== 'windows' && cat !== 'doors' && cat !== 'gates-compound' && cat !== 'balconies' && cat !== 'balcony-templates' && cat !== 'railings-parapet')
    return false;
  const c = makeCtx(k, g, el, b);
  const kind = b.kind || String(el.kind);
  if (cat === 'windows') buildWindow(c, kind);
  else if (cat === 'doors') buildDoor(c, kind);
  else if (cat === 'gates-compound') buildGate(c, kind);
  else if (cat === 'balconies' || cat === 'balcony-templates') buildBalcony(c, kind);
  else buildRailing(c, kind);
  return true;
}
