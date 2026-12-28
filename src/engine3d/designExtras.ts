import * as THREE from 'three';
import type { FacadeElement } from '../lib/elements';
import { grassTuft, lattice, shade, rnd, type DesignKit, type ElBox } from './designKit';
import { buildBossDesign } from './designBossGrammar';
import { SHARED_ENGINE_GEOS, UNIT_CYLINDER, UNIT_SHARP_BOX, UNIT_SPHERE } from './ArchPbrFactory';

/** Studio 3D designs for the `extras` (40) and `depth-3d-look` (30)
 * categories. Coordinates: helpers take x/y relative to the element's
 * min corner and z relative to b.baseZ (front wall face, +z outward),
 * all in feet, honouring the element's true w/h and projection depth.
 * Clay mode builds identical geometry; only flower dots are skipped
 * (local foliage/flower helpers check k.clay). */

export const EXTRA_KINDS_HANDLED: string[] = [
  // extras (40)
  'wall-light', 'up-down-light', 'concealed-light', 'balcony-ceiling-light',
  'nameplate-plaque', 'planter-box', 'exhaust-fan', 'ac-outdoor-unit',
  'cctv-camera', 'letter-box', 'rainwater-pipe', 'guard-room', 'car-porch',
  'parking-shed', 'ac-grill-enclosure', 'electrical-meter-box',
  'bicycle-stand', 'outdoor-bench', 'dustbin-enclosure',
  'clothes-drying-stand', 'house-number-plaque', 'wall-mounted-planter',
  'hanging-planter', 'planter-bed', 'tropical-plant', 'lawn-strip',
  'road-curb', 'landscape-tree', 'bollard-light', 'entrance-steps',
  'curtain-interior', 'neem-tree', 'palm-tree', 'bougainvillea',
  'car-silhouette', 'scale-figure', 'shrub-plant',
  'cascading-balcony-planter', 'perspective-driveway-apron',
  'architectural-sheet-frame', 'x-beam-wall-washer',
  // depth-3d-look (30)
  'jharokha-balcony', 'deep-verandah-colonnade', 'eggcrate-brise-soleil',
  'angled-fin-array', 'void-cube-frame', 'offset-stacked-box',
  'glass-penthouse-box', 'chhatri-pavilion', 'barrel-vault-roof',
  'dormer-window', 'octagonal-turret', 'double-skin-brick-screen',
  'mashrabiya-screen-box', 'pooja-niche', 'tulsi-vrindavan',
  'otta-sitout-platform', 'torana-gateway-arch', 'paving-apron',
  'rangoli-threshold', 'overhanging-branch-frame', 'neighbour-silhouettes',
  'dappled-tree-shadow', 'scooter-silhouette', 'open-casement-shutter',
  'safety-grill-box', 'retractable-fabric-awning', 'shopfront-signboard',
  'utility-louver-tower', 'glass-lift-tower', 'window-seat-box',
];

const clamp = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, v));
/** True hemisphere (dome top = base + ry exactly, no sphere overshoot). */
const HEMI = new THREE.SphereGeometry(1, 24, 12, 0, Math.PI * 2, 0, Math.PI / 2);
/** True 8-sided prism / tapered cap for the octagonal turret. */
const OCT = new THREE.CylinderGeometry(1, 1, 1, 8);
const OCT_CAP = new THREE.CylinderGeometry(0.04, 1, 1, 8);
// Register as shared so clearGroup never disposes them: disposal forced a
// GPU re-upload of the same dome/turret geometry on every rebuild (churn).
SHARED_ENGINE_GEOS.add(HEMI); SHARED_ENGINE_GEOS.add(OCT); SHARED_ENGINE_GEOS.add(OCT_CAP);

export function buildExtraDesign(
  k: DesignKit, g: THREE.Group, el: FacadeElement, b: ElBox, cat: string,
): boolean {
  if (buildBossDesign(k, g, el, b)) return true;
  if (cat !== 'extras' && cat !== 'depth-3d-look') return false;
  const { w: W, h: H } = b;
  const D = clamp(b.depth || 0.4, 0.05, 24);
  const cx = W / 2;
  let seed = 7;
  for (const ch of `${el.id}:${b.kind}`) seed = (Math.imul(seed, 31) + ch.charCodeAt(0)) >>> 0;
  const R = rnd(seed);

  // ---- palette (respect element colours, sensible defaults) ----
  const cHex = b.col || '#E7DFD0';
  const c2Hex = b.col2 || shade(cHex, 0.78);
  const aHex = b.accent || '#C08A3E';
  /** Feet per texture tile (same table as designSurfaces, matched to
   *  old-3D feature sizes). Repeat = surface-feet / tile-feet so texture
   *  scale is identical on front/side/rear and at any element size —
   *  extras previously requested repeat 1, stretching one chunky tile
   *  over the whole element. */
  const TILE_FT = { stucco: 6, concrete: 12, wood: 5.5, stone: 6, brick: 4.25, paving: 8, metal: 4, glass: 8 } as const; // = engine SURFACE_TILE_FT
  type TexKind = keyof typeof TILE_FT;
  const matT = (kind: TexKind, hex: string, wFt = W, hFt = H,
    o?: { roughness?: number; metalness?: number }) =>
    k.mat(kind, hex, {
      repeatX: clamp(wFt / TILE_FT[kind], 0.12, 32),
      repeatY: clamp(hFt / TILE_FT[kind], 0.12, 32),
      roughness: o?.roughness, metalness: o?.metalness,
    });
  const M = {
    main: matT('stucco', cHex),
    mainDark: matT('stucco', shade(cHex, 0.82)),
    col2: matT('stucco', c2Hex),
    accent: matT('metal', aHex, W, H, { metalness: 0.55, roughness: 0.4 }),
    accentSoft: matT('stucco', aHex),
    dark: matT('metal', '#26292D', 2, 2, { metalness: 0.6, roughness: 0.45 }),
    steel: matT('metal', '#9BA4AC', 2, 2, { metalness: 0.85, roughness: 0.32 }),
    chrome: matT('metal', '#C9D2D9', 1, 1, { metalness: 0.95, roughness: 0.18 }),
    glass: k.mat('glass', b.col2 || '#82B4C9', { roughness: 0.12, metalness: 0.1 }),
    glassDark: k.mat('glass', '#33505F', { roughness: 0.1, metalness: 0.15 }),
    wood: matT('wood', b.col || '#8A5A38', W, Math.min(H, 1.4), { roughness: 0.75 }), // capped h: <=2 plank bands on slats/doors
    woodDark: matT('wood', '#5E3D26', W, Math.min(H, 1.4), { roughness: 0.8 }),
    stone: matT('stone', b.col || '#B7AC9C', Math.min(W, 9), Math.min(H, 9), { roughness: 0.9 }), // trim/columns: no mini ashlar
    concrete: matT('concrete', '#B9B4AA', W, H, { roughness: 0.95 }),
    concreteDark: matT('concrete', '#8E897F', W, H, { roughness: 0.95 }),
    paving: matT('paving', b.col || '#A79C8D', W, Math.max(H, D), { roughness: 0.95 }),
    soil: matT('stucco', '#463322', 2, 1, { roughness: 1 }),
    white: matT('stucco', '#F4F0E8', 2, 2),
    tyre: matT('stucco', '#1B1D1F', 1, 1, { roughness: 0.95 }),
    brick: matT('stucco', b.col || '#9C5A44', W, H, { roughness: 0.92 }), // geometry blocks are the bricks
    shadow: matT('stucco', '#3A3F3B', 2, 2, { roughness: 1 }),
    led: k.led(),
  };

  // ---- relative-coordinate helpers (x,y from min corner; z from wall) ----
  const box = (m: THREE.Material, x: number, y: number, z: number, w: number, h: number, d: number, sharp = false) =>
    k.box(g, m, b.x0 + x, b.y0 + y, b.baseZ + z, Math.max(0.02, w), Math.max(0.02, h), Math.max(0.02, d), sharp);
  const cyl = (m: THREE.Material, x: number, yBot: number, z: number, r: number, h: number) =>
    k.cyl(g, m, b.x0 + x, b.y0 + yBot, b.baseZ + z, Math.max(0.02, r), Math.max(0.02, h));
  const sph = (m: THREE.Material, x: number, y: number, z: number, r: number) =>
    k.sphere(g, m, b.x0 + x, b.y0 + y, b.baseZ + z, Math.max(0.02, r));
  const bar = (m: THREE.Material, x1: number, y1: number, x2: number, y2: number, z: number, t = 0.09, d = 0.09) =>
    k.bar(g, m, b.x0 + x1, b.y0 + y1, b.x0 + x2, b.y0 + y2, b.baseZ + z, t, d);
  const extr = (m: THREE.Material, s: THREE.Shape, x: number, y: number, z: number, depth: number) =>
    k.extrude(g, m, s, b.x0 + x, b.y0 + y, b.baseZ + z, Math.max(0.02, depth));
  const PLANT_KINDS = /tree|plant|shrub|lawn|bougainvillea|planter|branch-frame/;
  const sat = (() => { const v = parseInt(cHex.replace('#', ''), 16);
    return Number.isNaN(v) ? 0 : Math.max(v >> 16, (v >> 8) & 255, v & 255) - Math.min(v >> 16, (v >> 8) & 255, v & 255); })();
  /** Foliage base: the element's own colour when it is a real (saturated)
   * plant colour, else natural greens (cream default stays green). */
  const leafHex = PLANT_KINDS.test(b.kind) && sat > 42 ? cHex : '#3E7C3A';
  const leafMats = [0.62, 0.82, 1, 1.22, 1.45].map((f) =>
    k.mat('stucco', shade(leafHex, f), { roughness: 0.95 }));
  /** Flattened ellipsoid leaf mass (shared unit sphere, non-uniform scale):
   *  layered foliage reads as foliage, not a pile of green balls. */
  const ellip = (m: THREE.Material, x: number, y: number, z: number,
    sx: number, sy: number, sz: number, rx = 0, ry = 0, rz = 0) => {
    const o = new THREE.Mesh(UNIT_SPHERE, m);
    o.position.set(b.x0 + x, b.y0 + y, b.baseZ + z);
    o.scale.set(Math.max(0.03, sx), Math.max(0.03, sy), Math.max(0.03, sz));
    o.rotation.set(rx, ry, rz);
    o.castShadow = true; o.receiveShadow = true; g.add(o);
  };
  /** Foliage: fine grass blades (v17.64) — no ellipsoid balls. x/y/z
   *  relative to element min corner / wall, cy = centre height. */
  const grn = (x: number, y: number, z: number, rx: number, ry: number, flowers = false, sOff = 0) => {
    grassTuft(k, g, b.x0 + x, b.y0 + Math.max(0, y - ry * 0.75), b.baseZ + z, rx, ry * 1.9, seed + sOff, flowers, leafHex);
  };
  /** Trailing strand: descending thin leaf pads + blades, never spheres. */
  const strand = (x: number, yTop: number, z: number, len: number, sOff = 0) => {
    const r = rnd(seed + 500 + sOff);
    const n = 5 + Math.floor(r() * 3);
    for (let i = 0; i < n; i++) {
      const t = n === 1 ? 0 : i / (n - 1), pw = 0.2 - t * 0.06;
      ellip(leafMats[2 + (i % 3)], x + (r() - 0.5) * 0.16, yTop - len * t, z + t * 0.06,
        pw, pw * 0.22, pw * 0.55, -0.4 - r() * 0.6, (r() - 0.5), (r() - 0.5) * 1.2);
    }
  };
  const lat = (m: THREE.Material, x: number, y: number, w: number, h: number, z: number, d: number,
    pattern: 'diamond' | 'grid' | 'vbars' | 'hbars' | 'diag') =>
    lattice(k, g, { ...b, x0: b.x0 + x, y0: b.y0 + y, w, h }, m, b.baseZ + z, d, pattern);

  /** Manual mesh on a shared unit geometry (wheels, discs, rotated fins). */
  const mesh = (geo: THREE.BufferGeometry, m: THREE.Material, x: number, y: number, z: number,
    sx: number, sy: number, sz: number, rx = 0, ry = 0, rz = 0) => {
    const o = new THREE.Mesh(geo, m);
    o.position.set(b.x0 + x, b.y0 + y, b.baseZ + z);
    o.scale.set(sx, sy, sz); o.rotation.set(rx, ry, rz);
    o.castShadow = true; o.receiveShadow = true; g.add(o); return o;
  };
  /** Lattice on a SIDE plane (x = outer face, runs back-to-front along z),
   * see-through, for mashrabiya / safety-grill / ac-grill / jharokha sides. */
  const sideLat = (m: THREE.Material, outerX: number, y: number, zBack: number,
    len: number, h: number, thick: number,
    pattern: 'diamond' | 'grid' | 'vbars' | 'hbars' | 'diag') => {
    const sub = new THREE.Group();
    sub.position.set(b.x0 + outerX, b.y0 + y, b.baseZ + zBack);
    sub.rotation.y = -Math.PI / 2; // local +x -> world +z, local +z -> world -x
    g.add(sub);
    lattice(k, sub, { ...b, x0: 0, y0: 0, w: Math.max(0.1, len), h: Math.max(0.1, h) }, m, 0, thick, pattern);
  };
  /** Rod between two 3D points (rails, chains, braces — truly connected). */
  const rod3 = (m: THREE.Material, x1: number, y1: number, z1: number,
    x2: number, y2: number, z2: number, r: number) => {
    const a = new THREE.Vector3(b.x0 + x1, b.y0 + y1, b.baseZ + z1);
    const c = new THREE.Vector3(b.x0 + x2, b.y0 + y2, b.baseZ + z2);
    const dir = c.clone().sub(a), len = Math.max(0.02, dir.length());
    const o = new THREE.Mesh(UNIT_CYLINDER, m);
    o.position.copy(a).add(c).multiplyScalar(0.5);
    o.scale.set(r, len, r);
    o.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir.normalize());
    o.castShadow = true; o.receiveShadow = true; g.add(o); return o;
  };
  /** Disc/wheel facing the viewer (axis along z). */
  const disc = (m: THREE.Material, x: number, y: number, z: number, r: number, thick: number) =>
    mesh(UNIT_CYLINDER, m, x, y, z, r, thick, r, Math.PI / 2);
  /** Horizontal rod along x. */
  const rodX = (m: THREE.Material, x: number, y: number, z: number, r: number, len: number) =>
    mesh(UNIT_CYLINDER, m, x, y, z, r, len, r, 0, 0, Math.PI / 2);
  /** Horizontal rod along z. */
  const rodZ = (m: THREE.Material, x: number, y: number, z: number, r: number, len: number) =>
    mesh(UNIT_CYLINDER, m, x, y, z, r, len, r, Math.PI / 2);
  /** Tapered stack (trunks, domes, cones) from shared cylinders. */
  const taper = (m: THREE.Material, x: number, yBot: number, z: number, rBot: number, rTop: number, h: number, steps = 4) => {
    for (let i = 0; i < steps; i++) {
      const r = rBot + (rTop - rBot) * ((i + 0.5) / steps);
      cyl(m, x, yBot + (h * i) / steps, z, r, h / steps + 0.01);
    }
  };
  /** Hemisphere dome seated on yBase; top is exactly yBase + ry. */
  const dome = (m: THREE.Material, x: number, yBase: number, z: number, r: number, ry: number) =>
    mesh(HEMI, m, x, yBase, z, r, ry, r);
  /** Finial seated INTO the dome top (stem overlaps, ball caps the stem). */
  const finial = (x: number, domeTop: number, z: number, topY: number) => {
    const stemH = Math.max(0.08, topY - domeTop);
    taper(M.accent, x, domeTop - 0.06, z, 0.09, 0.025, stemH, 2);
    sph(M.accent, x, domeTop - 0.06 + stemH, z, Math.min(0.1, stemH * 0.42));
  };
  /** 8-sided prism, flat face to the front. */
  const oct = (m: THREE.Material, x: number, yBot: number, z: number, r: number, h: number, cap = false) =>
    mesh(cap ? OCT_CAP : OCT, m, x, yBot + h / 2, z, r, h, r, 0, Math.PI / 8);
  /** v17.83 real wall wash: soft additive cone hugging the wall + warm
   * pool where the beam lands. Additive/depthWrite-off reads as light
   * in daylight, never a solid wedge; named __wash, stripped on export;
   * skipped in clay. */
  const cone = (x: number, y: number, z: number, dir: 1 | -1, len: number, rMax: number) => {
    cyl(M.led, x, y - 0.02, z, clamp(rMax * 0.32, 0.07, 0.2), 0.045);
    if (k.clay) return;
    const L = clamp(len, 0.12, 3.4), rEnd = clamp(rMax, 0.18, 1.1); // v17.91 wash stays in box
    const washMat = new THREE.MeshBasicMaterial({
      color: new THREE.Color('#FFD98A'), transparent: true, opacity: 0.09,
      blending: THREE.AdditiveBlending, depthWrite: false,
      side: THREE.DoubleSide, fog: false,
    });
    const m = new THREE.Mesh(new THREE.CylinderGeometry(0.09, rEnd, L, 20, 1, true), washMat);
    m.name = '__wash';
    m.position.set(b.x0 + x, b.y0 + y + (dir * L) / 2, b.baseZ + Math.max(0.1, z - 0.16));
    m.scale.z = 0.4;
    if (dir < 0) m.rotation.z = Math.PI;
    m.castShadow = false; m.receiveShadow = false; m.renderOrder = 6;
    g.add(m);
    const poolMat = washMat.clone(); poolMat.opacity = 0.12;
    const pool = new THREE.Mesh(new THREE.CircleGeometry(Math.min(rEnd * 0.95, L * 0.85), 20), poolMat);
    pool.name = '__wash';
    pool.position.set(b.x0 + x, b.y0 + y + dir * L * 0.9, b.baseZ + 0.03);
    pool.scale.set(1.1, 0.85, 1); pool.renderOrder = 6;
    g.add(pool);
  };
  const flowers = (x: number, y: number, z: number, spread: number, n: number, hex = '#C94F7C') => {
    if (k.clay) return;
    const fm = k.mat('stucco', hex, { roughness: 0.8 });
    for (let i = 0; i < Math.min(14, n); i++)
      sph(fm, x + (R() - 0.5) * spread, y + (R() - 0.5) * spread * 0.35, z + R() * 0.12, 0.06 + R() * 0.05);
  };
  /** Trough planter: rim, body, soil, greenery. Returns top y. */
  const trough = (x: number, y: number, w: number, h: number, z: number, d: number,
    body: THREE.Material, bloom = false) => {
    box(body, x, y, z, w, h, d);
    box(M.mainDark, x, y + h - 0.09, z - 0.02, w, 0.1, d + 0.04); // rim lip, inside footprint
    for (let i = 1; i < Math.max(2, Math.round(w / 1.6)); i++) // front panel grooves
      box(M.mainDark, x + (w * i) / Math.max(2, Math.round(w / 1.6)) - 0.02, y + 0.07, z + d - 0.01, 0.04, Math.max(0.1, h - 0.18), 0.03, true);
    box(M.soil, x + 0.06, y + h - 0.03, z + 0.05, w - 0.12, 0.05, d - 0.1, true);
    const tufts = clamp(Math.round(w / 0.9), 1, 6);
    for (let i = 0; i < tufts; i++)
      grn(x + ((i + 0.5) * w) / tufts, y + h + 0.16, z + d / 2, Math.min(0.55, w / tufts / 1.6), 0.3, bloom, i * 13);
    return y + h;
  };
  /** Abstract engraved lettering: short bars in rows (no fake text). */
  const lettering = (x: number, y: number, w: number, rows: number, z: number, m: THREE.Material) => {
    for (let rI = 0; rI < rows; rI++) {
      let lx = x; const ly = y - rI * 0.24;
      while (lx < x + w - 0.14) {
        const seg = 0.1 + R() * 0.22;
        box(m, lx, ly, z, seg, 0.07, 0.03, true);
        lx += seg + 0.09 + (R() > 0.72 ? 0.14 : 0);
      }
    }
  };
  /** Ground paving slab with joint grid + border. */
  const pavingSlab = (slabH: number, depth: number, jointEvery = 2) => {
    box(M.paving, 0, 0, 0, W, slabH, depth);
    box(M.concreteDark, 0, slabH, 0, W, 0.03, 0.12, true);
    box(M.concreteDark, 0, slabH, depth - 0.12, W, 0.03, 0.12, true);
    const nx = clamp(Math.floor(W / jointEvery), 1, 14);
    for (let i = 1; i <= nx; i++) box(M.concreteDark, (i * W) / (nx + 1) - 0.03, slabH, 0.1, 0.06, 0.03, depth - 0.2, true);
    const nz = clamp(Math.floor(depth / jointEvery), 1, 8);
    for (let i = 1; i <= nz; i++) box(M.concreteDark, 0.1, slabH, (i * depth) / (nz + 1) - 0.03, W - 0.2, 0.03, 0.06, true);
  };
  /** Arch-topped frame shape (outer arch with arched opening hole). */
  const archFrame = (m: THREE.Material, x: number, y: number, w: number, h: number, z: number, d: number, inset: number) => {
    // Elliptical arch: rx = w/2, ry capped by height so the crown lands
    // exactly on h (circular arc overshot wide/short arches past the box).
    const ins = clamp(inset, 0.05, Math.max(0.06, Math.min(w, h) * 0.42));
    const ry = Math.min(w / 2, h * 0.62), spring = h - ry;
    const s = new THREE.Shape();
    s.moveTo(0, 0); s.lineTo(0, spring);
    s.absellipse(w / 2, spring, w / 2, ry, Math.PI, 0, true);
    s.lineTo(w, 0); s.lineTo(0, 0);
    const iw = w - ins * 2, ih = h - ins;
    const iry = Math.min(iw / 2, ih * 0.62, Math.max(0.05, ry - ins * 0.6));
    const hole = new THREE.Path();
    hole.moveTo(ins, 0); hole.lineTo(ins, ih - iry);
    hole.absellipse(w / 2, ih - iry, iw / 2, iry, Math.PI, 0, true);
    hole.lineTo(w - ins, 0); hole.lineTo(ins, 0);
    s.holes.push(hole);
    extr(m, s, x, y, z, d);
  };
  const column = (m: THREE.Material, x: number, yBot: number, z: number, r: number, h: number) => {
    box(M.stone, x - r * 1.5, yBot, z - r * 1.5, r * 3, 0.14, r * 3);
    cyl(m, x, yBot + 0.14, z, r, h - 0.42);
    cyl(m, x, yBot + h - 0.3, z, r * 1.45, 0.16); // capital flare
    box(M.stone, x - r * 1.5, yBot + h - 0.14, z - r * 1.5, r * 3, 0.14, r * 3);
  };

  const car = (x: number, y: number, w: number, h: number, z: number, d: number) => {
    const bodyH = h * 0.52, wheelR = Math.min(h * 0.24, w * 0.11);
    const s = new THREE.Shape(); // sleek side profile, extruded across depth
    s.moveTo(0, wheelR * 0.7);
    s.quadraticCurveTo(0, bodyH, w * 0.1, bodyH);
    s.lineTo(w * 0.3, bodyH); s.quadraticCurveTo(w * 0.42, h * 0.98, w * 0.58, h * 0.98);
    s.quadraticCurveTo(w * 0.78, h * 0.96, w * 0.88, bodyH + h * 0.06);
    s.quadraticCurveTo(w, bodyH, w, wheelR * 0.8);
    s.lineTo(w, wheelR * 0.55); s.lineTo(0, wheelR * 0.55); s.lineTo(0, wheelR * 0.7);
    extr(k.mat('metal', cHex, { metalness: 0.7, roughness: 0.3 }), s, x, y, z, d);
    // glasshouse band + pillars
    const gs = new THREE.Shape();
    gs.moveTo(w * 0.34, bodyH + 0.04);
    gs.quadraticCurveTo(w * 0.44, h * 0.9, w * 0.57, h * 0.9);
    gs.quadraticCurveTo(w * 0.74, h * 0.88, w * 0.83, bodyH + 0.04);
    gs.lineTo(w * 0.34, bodyH + 0.04);
    extr(M.glassDark, gs, x, y, z + d - 0.04, 0.06);
    box(M.dark, x + w * 0.57, y + bodyH, z + d - 0.02, 0.09, h * 0.4, 0.05, true); // B-pillar
    box(M.chrome, x + w * 0.06, y + bodyH - 0.1, z + d, w * 0.86, 0.06, 0.04, true); // waist trim
    for (const wx of [x + w * 0.18, x + w * 0.82]) {
      disc(M.tyre, wx, y + wheelR, z + d - 0.1, wheelR, 0.24);
      disc(M.chrome, wx, y + wheelR, z + d + 0.03, wheelR * 0.52, 0.06);
      disc(M.dark, wx, y + wheelR, z + d + 0.07, wheelR * 0.18, 0.04);
    }
    box(M.led, x + w - 0.34, y + bodyH - 0.22, z + d, 0.3, 0.13, 0.05, true); // headlamp
    box(k.mat('stucco', '#A62B25'), x + 0.04, y + bodyH - 0.2, z + d, 0.2, 0.12, 0.05, true);
    box(M.dark, x + w * 0.44, y + bodyH - 0.3, z + d, 0.42, 0.07, 0.04, true); // door handle
  };
  const figure = (x: number, y: number, h: number, z: number) => {
    const skin = k.mat('stucco', '#B98A63', { roughness: 0.8 });
    const shirt = k.mat('stucco', b.col || '#41618C');
    const pants = k.mat('stucco', b.col2 || '#3C4046');
    sph(skin, x, y + h * 0.93, z, h * 0.07);
    cyl(skin, x, y + h * 0.82, z, h * 0.028, h * 0.06); // neck
    taper(shirt, x, y + h * 0.52, z, h * 0.085, h * 0.105, h * 0.32, 3); // torso
    bar(shirt, x - h * 0.1, y + h * 0.8, x - h * 0.16, y + h * 0.52, z, h * 0.045, h * 0.045);
    bar(shirt, x + h * 0.1, y + h * 0.8, x + h * 0.15, y + h * 0.54, z, h * 0.045, h * 0.045);
    sph(skin, x - h * 0.16, y + h * 0.5, z, h * 0.032);
    sph(skin, x + h * 0.15, y + h * 0.52, z, h * 0.032);
    bar(pants, x - h * 0.045, y + h * 0.53, x - h * 0.07, y + h * 0.04, z, h * 0.06, h * 0.06);
    bar(pants, x + h * 0.045, y + h * 0.53, x + h * 0.09, y + h * 0.04, z, h * 0.06, h * 0.06);
    box(M.dark, x - h * 0.12, y, z - h * 0.03, h * 0.11, h * 0.035, h * 0.16, true);
    box(M.dark, x + h * 0.045, y, z - h * 0.03, h * 0.11, h * 0.035, h * 0.16, true);
  };
  const tree = (kind: 'neem' | 'palm' | 'bougainvillea' | 'landscape') => {
    const z = clamp(D * 0.6, 0.3, Math.max(2.2, D));
    if (kind === 'palm') {
      const trunkH = H * 0.72, lean = W * 0.03;
      for (let i = 0; i < 6; i++) { // ringed, gently leaning trunk
        const t = i / 6;
        cyl(M.woodDark, cx - lean + lean * t * 2, (trunkH * i) / 6, z, 0.17 - t * 0.06, trunkH / 6 + 0.02);
        cyl(M.soil, cx - lean + lean * t * 2, (trunkH * (i + 1)) / 6 - 0.05, z, 0.185 - t * 0.06, 0.05);
      }
      const topX = cx + lean, topY = trunkH + H * 0.04;
      sph(M.soil, topX, topY, z, 0.24); // crownshaft bulb + coconuts
      sph(k.mat('stucco', '#7A8B3D'), topX - 0.2, topY - 0.22, z + 0.1, 0.14);
      sph(k.mat('stucco', '#7A8B3D'), topX + 0.18, topY - 0.26, z + 0.12, 0.13);
      const frond = leafMats[2], frond2 = leafMats[3];
      for (let i = 0; i < 11; i++) { // drooping two-segment fronds
        const a = (i / 11) * Math.PI * 2, reach = Math.cos(a) * W * 0.42;
        const lift = H * (0.1 + Math.abs(Math.sin(a)) * 0.1);
        const mz = z + Math.sin(a) * 0.55;
        bar(i % 2 ? frond : frond2, topX, topY + 0.1, topX + reach * 0.55, topY + lift, mz, 0.09, 0.05);
        bar(i % 2 ? frond2 : frond, topX + reach * 0.55, topY + lift, topX + reach, topY + lift - H * 0.16, mz, 0.06, 0.04);
      }
      return;
    }
    const trunkH = H * (kind === 'neem' ? 0.42 : 0.5);
    taper(M.woodDark, cx, 0, z, Math.min(0.34, W * 0.07), 0.15, trunkH, 4);
    cyl(M.soil, cx, 0, z, Math.min(0.55, W * 0.12), 0.14); // root flare / mulch ring
    const branch = matT('wood', '#4E3520', 0.5, 2, { roughness: 0.9 });
    const spread = kind === 'neem' ? 0.42 : 0.34;
    for (let i = 0; i < 5; i++) {
      const dir = i % 2 ? 1 : -1, reach = W * spread * (0.5 + R() * 0.5);
      bar(branch, cx, trunkH * (0.75 + R() * 0.25), cx + dir * reach, trunkH + H * (0.14 + R() * 0.14), z + (R() - 0.5) * 0.5, 0.13, 0.13);
    }
    const cy = H * 0.78, rx = W * (kind === 'neem' ? 0.47 : 0.46);
    grn(cx, cy, z, rx, Math.min(H * 0.18, 2.3), kind === 'bougainvillea', 3);
    grn(cx - rx * 0.45, cy - H * 0.1, z + 0.15, rx * 0.45, Math.min(H * 0.13, 1.7), kind === 'bougainvillea', 17);
    grn(cx + rx * 0.45, cy - H * 0.07, z + 0.1, rx * 0.45, Math.min(H * 0.13, 1.7), kind === 'bougainvillea', 29);
    if (kind === 'bougainvillea') { // magenta bracts cascading over canopy edge
      flowers(cx, cy + H * 0.02, z + rx * 0.4, W * 0.8, 14, '#C2187A');
      flowers(cx - rx * 0.6, cy - H * 0.16, z + rx * 0.35, W * 0.4, 8, '#D94F9E');
      flowers(cx + rx * 0.6, cy - H * 0.13, z + rx * 0.35, W * 0.4, 8, '#B01368');
    }
  };

  switch (b.kind) {
    // ================= EXTRAS: lighting =================
    case 'wall-light': {
      const d = clamp(D, Math.min(0.35, 0.12), Math.max(1.1, D)), bw = Math.min(W, 1.1), x = cx - bw / 2;
      // Primary colour routes to the fixture metal; dark only when unset.
      const fix = k.mat('metal', b.col || '#26292D', { metalness: 0.6, roughness: 0.45 });
      box(fix, x + bw * 0.3, H * 0.12, 0, bw * 0.4, H * 0.76, 0.09); // back plate
      rodZ(fix, cx, H * 0.86, d * 0.45, 0.045, d * 0.9); // arm
      taper(fix, cx, H * 0.62, d, bw * 0.42, bw * 0.16, H * 0.24, 3); // lantern cap
      cyl(M.led, cx, H * 0.2, d, bw * 0.3, H * 0.42); // glowing diffuser
      for (let i = 0; i < 4; i++) { // cage ribs
        const a = (i / 4) * Math.PI * 2 + 0.4;
        box(fix, cx + Math.cos(a) * bw * 0.34 - 0.03, H * 0.18, d + Math.sin(a) * bw * 0.34, 0.06, H * 0.46, 0.06, true);
      }
      cyl(fix, cx, H * 0.13, d, bw * 0.36, 0.08);
      sph(M.accent, cx, H * 0.08, d, 0.07); // finial drop
      cone(cx, H * 0.12, d, -1, H * 0.12, bw * 0.5);
      break;
    }
    case 'up-down-light': {
      const d = clamp(D, Math.min(0.3, 0.12), Math.max(0.9, D)), bw = Math.min(W, 0.85);
      box(M.dark, cx - bw * 0.32, H * 0.3, 0, bw * 0.64, H * 0.4, 0.08);
      cyl(k.mat('metal', cHex, { metalness: 0.7, roughness: 0.35 }), cx, H * 0.32, d, bw * 0.42, H * 0.36);
      cyl(M.accent, cx, H * 0.48, d, bw * 0.46, 0.07); // centre band
      cyl(M.led, cx, H * 0.665, d, bw * 0.34, 0.05);
      cyl(M.led, cx, H * 0.285, d, bw * 0.34, 0.05);
      cone(cx, H * 0.7, d, 1, H * 0.28, bw * 0.52);
      cone(cx, H * 0.28, d, -1, H * 0.26, bw * 0.52);
      break;
    }
    case 'concealed-light': {
      // Cove: pelmet lip hiding an LED strip, glow washing the wall below.
      const d = clamp(D, Math.min(0.4, 0.12), Math.max(1.4, D));
      box(M.main, 0, H * 0.62, 0, W, H * 0.38, d); // bulkhead
      box(M.mainDark, 0, H * 0.55, d - 0.16, W, H * 0.14, 0.16); // pelmet lip
      box(M.led, 0.08, H * 0.6, d - 0.34, W - 0.16, 0.07, 0.1, true); // hidden strip
      box(M.led, 0.15, H * 0.52, 0.03, W - 0.3, 0.045, 0.03, true); // faint wash line only
      box(M.accent, 0, H * 0.96, d - 0.05, W, 0.06, 0.05, true);
      break;
    }
    case 'balcony-ceiling-light': {
      const d = clamp(D, Math.min(0.5, 0.12), Math.max(2.2, D)), r = Math.min(W, H) * 0.32;
      box(M.main, 0, H * 0.86, 0, W, H * 0.14, d); // soffit slab
      cyl(M.dark, cx, H * 0.78, d * 0.55, r * 1.12, H * 0.09); // trim ring
      taper(M.led, cx, H * 0.6, d * 0.55, r * 0.55, r, H * 0.18, 3); // opal dome
      cone(cx, H * 0.58, d * 0.55, -1, H * 0.52, r * 1.7);
      break;
    }
    case 'bollard-light': {
      const r = Math.min(W * 0.32, 0.42), z = clamp(D, Math.min(0.4, 0.12), Math.max(1.6, D));
      cyl(M.concreteDark, cx, 0, z, r * 1.5, 0.14);
      cyl(k.mat('metal', cHex, { metalness: 0.65, roughness: 0.4 }), cx, 0.14, z, r, H * 0.72);
      cyl(M.led, cx, H * 0.72, z, r * 0.96, H * 0.16); // luminous band
      for (let i = 0; i < 3; i++) box(M.dark, cx - r, H * (0.75 + i * 0.05), z + r * 0.82, r * 2, 0.035, 0.05, true); // louvre slots
      taper(M.dark, cx, H * 0.88, z, r * 1.08, r * 0.7, H * 0.12, 2); // cap
      cone(cx, H * 0.7, z, -1, H * 0.55, r * 1.9);
      break;
    }
    // ================= EXTRAS: plaques & boxes =================
    case 'nameplate-plaque':
    case 'house-number-plaque': {
      const d = clamp(D, Math.min(0.12, 0.12), Math.max(0.4, D)), number = b.kind === 'house-number-plaque';
      box(M.woodDark, 0, 0, 0, W, H, d * 0.6); // shadow mount, inside the box
      // House-number plate takes the PRIMARY colour (accent only as the
      // unset default); nameplate already routed primary via cHex.
      const plate = number
        ? matT('stucco', b.col || aHex, W, H, { roughness: 0.55 })
        : matT('stucco', cHex, W, H, { roughness: 0.55 });
      box(plate, 0.04, 0.04, d * 0.4, W - 0.08, H - 0.08, d * 0.6);
      box(M.accent, 0.09, 0.09, d, W - 0.18, 0.05, 0.04, true);
      box(M.accent, 0.09, H - 0.14, d, W - 0.18, 0.05, 0.04, true);
      box(M.accent, 0.09, 0.09, d, 0.05, H - 0.18, 0.04, true);
      box(M.accent, W - 0.14, 0.09, d, 0.05, H - 0.18, 0.04, true);
      if (number) { // bold abstract numerals: chunky digit blocks
        const n = clamp(Math.round(W / 0.55), 1, 4), dw = Math.min(0.4, (W - 0.5) / n);
        for (let i = 0; i < n; i++) {
          const x = cx - (n * dw) / 2 + i * dw;
          box(M.white, x + 0.04, H * 0.28, d + 0.02, dw - 0.1, H * 0.44, 0.05, true);
          box(plate, x + dw * 0.32, H * 0.42, d + 0.06, dw * 0.3, H * 0.16, 0.03, true);
        }
      } else {
        sph(M.accent, cx, H * 0.74, d + 0.05, Math.min(0.17, H * 0.14)); // monogram medallion
        lettering(W * 0.18, H * 0.48, W * 0.64, H > 1.1 ? 2 : 1, d + 0.03, M.dark);
        box(M.led, W * 0.2, H * 0.12, d + 0.02, W * 0.6, 0.045, 0.03, true); // backlit strip
      }
      for (const [sx, sy] of [[0.16, 0.16], [W - 0.16, 0.16], [0.16, H - 0.16], [W - 0.16, H - 0.16]])
        sph(M.chrome, sx, sy, d + 0.03, 0.045);
      break;
    }
    case 'letter-box': {
      const d = clamp(D, Math.min(0.45, 0.12), Math.max(1.1, D)), post = H > 2.6;
      const by = post ? H * 0.52 : 0, bh = H - by;
      if (post) { box(M.dark, cx - 0.07, 0, d / 2, 0.14, by, 0.14); cyl(M.concreteDark, cx, 0, d / 2 + 0.07, 0.34, 0.16); }
      box(k.mat('metal', cHex, { metalness: 0.55, roughness: 0.42 }), 0, by, 0, W, bh, d);
      taper(M.dark, cx, by + bh - 0.02, d / 2, Math.min(W, d) * 0.62, Math.min(W, d) * 0.3, 0.22, 2); // rain cap
      box(M.dark, W * 0.14, by + bh * 0.68, d, W * 0.72, 0.09, 0.05, true); // slot
      box(M.accent, W * 0.14, by + bh * 0.78, d + 0.02, W * 0.72, 0.16, 0.04, true); // flap
      box(M.white, W * 0.3, by + bh * 0.4, d + 0.02, W * 0.4, bh * 0.18, 0.03, true); // name window
      lettering(W * 0.34, by + bh * 0.5, W * 0.32, 1, d + 0.05, M.dark);
      disc(M.chrome, cx, by + bh * 0.2, d + 0.04, 0.09, 0.06); // lock
      box(M.dark, 0.06, by + 0.06, d, W - 0.12, 0.05, 0.03, true); // door seam
      break;
    }
    case 'electrical-meter-box': {
      const d = clamp(D, Math.min(0.4, 0.12), Math.max(0.9, D));
      box(k.mat('metal', cHex, { metalness: 0.4, roughness: 0.5 }), 0, 0, 0, W, H - 0.1, d);
      box(M.mainDark, 0, H - 0.1, -0.03, W, 0.1, d + 0.06); // drip hood, inside the box
      box(M.glassDark, W * 0.16, H * 0.52, d, W * 0.68, H * 0.36, 0.05, true); // meter window
      disc(M.white, cx, H * 0.7, d + 0.06, Math.min(W, H) * 0.15, 0.04); // dial
      bar(M.dark, cx, H * 0.7, cx + W * 0.08, H * 0.78, d + 0.09, 0.035, 0.03); // needle
      for (let i = 0; i < 3; i++) box(M.led, W * (0.3 + i * 0.18), H * 0.56, d + 0.05, 0.09, 0.09, 0.04, true);
      box(M.white, W * 0.2, H * 0.3, d + 0.02, W * 0.6, H * 0.13, 0.03, true); // ID label
      lettering(W * 0.26, H * 0.37, W * 0.48, 1, d + 0.05, M.dark);
      disc(M.chrome, W * 0.86, H * 0.16, d + 0.04, 0.08, 0.06);
      // Conduit stubs enter the base INSIDE the element box (the old drop
      // hung 0.8 ft below the box, breaking the 2D = 3D bounds).
      cyl(M.dark, W * 0.24, 0, d + 0.02, 0.07, Math.min(0.55, H * 0.2));
      cyl(M.dark, W * 0.72, 0, d + 0.02, 0.07, Math.min(0.55, H * 0.2));
      box(M.dark, W * 0.24 - 0.11, 0, d - 0.02, 0.22, 0.09, 0.14, true); // gland plates
      box(M.dark, W * 0.72 - 0.11, 0, d - 0.02, 0.22, 0.09, 0.14, true);
      break;
    }
    case 'exhaust-fan': {
      const d = clamp(D, Math.min(0.25, 0.12), Math.max(0.7, D)), r = Math.min(W, H) * 0.44;
      box(M.main, cx - r * 1.14, H / 2 - r * 1.14, 0, r * 2.28, r * 2.28, d * 0.55); // square frame (primary)
      disc(M.dark, cx, H / 2, d * 0.6, r, d * 0.5); // dark cavity
      const blade = k.mat('metal', cHex, { metalness: 0.5, roughness: 0.4 });
      for (let i = 0; i < 5; i++) { // swept blades
        const a = (i / 5) * Math.PI * 2;
        bar(blade, cx + Math.cos(a) * r * 0.22, H / 2 + Math.sin(a) * r * 0.22,
          cx + Math.cos(a + 0.7) * r * 0.88, H / 2 + Math.sin(a + 0.7) * r * 0.88, d * 0.85, r * 0.34, 0.05);
      }
      disc(M.steel, cx, H / 2, d * 0.95, r * 0.24, 0.12); // hub
      for (let i = 0; i < 4; i++) { // guard rings approximated by arc bars
        const rr = r * (0.45 + i * 0.18);
        for (let j = 0; j < 8; j++) {
          const a1 = (j / 8) * Math.PI * 2, a2 = ((j + 1) / 8) * Math.PI * 2;
          bar(M.steel, cx + Math.cos(a1) * rr, H / 2 + Math.sin(a1) * rr,
            cx + Math.cos(a2) * rr, H / 2 + Math.sin(a2) * rr, d + 0.06, 0.028, 0.028);
        }
      }
      break;
    }
    case 'ac-outdoor-unit': {
      const d = clamp(D, Math.min(0.8, 0.12), Math.max(1.6, D));
      box(k.mat('metal', cHex, { metalness: 0.35, roughness: 0.5 }), 0, H * 0.1, 0, W, H * 0.86, d);
      box(M.mainDark, 0, H * 0.94, 0, W, H * 0.06, d); // top lid seam
      const fr = Math.min(W, H) * 0.34, fx = W * 0.36, fy = H * 0.52;
      disc(M.shadow, fx, fy, d, fr, 0.08); // fan cavity
      for (let i = 0; i < 3; i++) {
        const a = (i / 3) * Math.PI * 2 + 0.5;
        bar(M.steel, fx, fy, fx + Math.cos(a) * fr * 0.9, fy + Math.sin(a) * fr * 0.9, d + 0.06, fr * 0.42, 0.04);
      }
      disc(M.dark, fx, fy, d + 0.09, fr * 0.2, 0.08);
      for (let i = 0; i < 5; i++) { // concentric grille rings
        const rr = fr * (0.35 + i * 0.16);
        for (let j = 0; j < 10; j++) {
          const a1 = (j / 10) * Math.PI * 2, a2 = ((j + 1) / 10) * Math.PI * 2;
          bar(M.dark, fx + Math.cos(a1) * rr, fy + Math.sin(a1) * rr,
            fx + Math.cos(a2) * rr, fy + Math.sin(a2) * rr, d + 0.12, 0.025, 0.025);
        }
      }
      const slats = clamp(Math.round(H / 0.28), 4, 12); // side coil fins
      for (let i = 0; i < slats; i++)
        box(M.steel, W * 0.72, H * 0.2 + (i * H * 0.62) / slats, d, W * 0.22, 0.045, 0.05, true);
      box(M.accent, W * 0.74, H * 0.86, d + 0.02, W * 0.2, 0.12, 0.04, true); // brand badge
      for (const fx2 of [W * 0.12, W * 0.82]) { // rubber feet + brackets
        box(M.dark, fx2, 0, d * 0.15, 0.16, H * 0.1, d * 0.7);
        box(M.steel, fx2 - 0.04, H * 0.08, -0.05, 0.24, 0.07, d * 0.8, true);
      }
      cyl(M.steel, W * 0.9, H * 0.1, d * 0.3, 0.06, H * 0.3); // refrigerant pipes
      cyl(M.accent, W * 0.9, H * 0.1, d * 0.55, 0.045, H * 0.3);
      break;
    }
    case 'cctv-camera': {
      const d = clamp(D, Math.min(0.7, 0.12), Math.max(1.6, D));
      box(M.dark, cx - 0.22, H * 0.72, 0, 0.44, H * 0.26, 0.1); // wall plate
      bar(M.dark, cx, H * 0.88, cx, H * 0.66, d * 0.55, 0.09, 0.09); // drop arm (in plane)
      rodZ(M.dark, cx, H * 0.8, d * 0.3, 0.05, d * 0.6);
      sph(M.dark, cx, H * 0.64, d * 0.62, 0.13); // knuckle joint
      const bw = Math.min(W * 0.8, 1.15), bh = Math.min(H * 0.34, 0.5);
      box(M.main, cx - bw / 2, H * 0.64 - bh, d * 0.55, bw, bh, d * 0.5); // bullet body (primary)
      box(M.dark, cx - bw / 2 - 0.05, H * 0.64 - bh * 0.15, d * 0.5, bw + 0.1, 0.09, d * 0.62); // sunshield
      disc(M.dark, cx + bw * 0.28, H * 0.64 - bh / 2, d * 1.06, bh * 0.42, 0.1); // lens barrel
      disc(M.glassDark, cx + bw * 0.28, H * 0.64 - bh / 2, d * 1.12, bh * 0.3, 0.05);
      sph(M.led, cx + bw * 0.28, H * 0.64 - bh / 2, d * 1.16, 0.045); // IR glint
      for (let i = 0; i < 4; i++) sph(M.dark, cx - bw * 0.32 + i * bw * 0.14, H * 0.64 - bh * 0.82, d * 1.06, 0.04);
      bar(M.dark, cx - bw * 0.4, H * 0.64 - bh, cx - bw * 0.48, H * 0.2, d * 0.6, 0.04, 0.04); // cable
      break;
    }
    case 'rainwater-pipe': {
      const d = clamp(D, Math.min(0.3, 0.12), Math.max(0.8, D)), r = clamp(W * 0.3, 0.11, 0.24);
      const pipe = k.mat('metal', cHex, { metalness: 0.5, roughness: 0.45 });
      box(pipe, cx - r * 1.7, H - Math.min(0.7, H * 0.14), 0, r * 3.4, Math.min(0.7, H * 0.14), d); // hopper head
      box(M.dark, cx - r * 1.45, H - 0.09, d * 0.15, r * 2.9, 0.07, d * 0.7, true);
      taper(pipe, cx, H - Math.min(1.05, H * 0.2), d / 2, r, r * 1.7, Math.min(0.4, H * 0.08), 2);
      cyl(pipe, cx, Math.min(0.65, H * 0.12), d / 2, r, H - Math.min(1.3, H * 0.24));
      const clamps = clamp(Math.round(H / 3.2), 2, 7);
      for (let i = 0; i < clamps; i++) {
        const y = H * 0.14 + (i * H * 0.72) / Math.max(1, clamps - 1);
        cyl(M.dark, cx, y, d / 2, r * 1.22, 0.11); // clamp band
        box(M.dark, cx - 0.05, y + 0.02, 0, 0.1, 0.07, d / 2, true); // wall strap
      }
      bar(pipe, cx, Math.min(0.7, H * 0.13), cx + r * 1.6, 0.08, d / 2, r * 1.7, r * 1.7); // shoe kick
      cyl(M.concreteDark, cx + r * 1.9, 0, d / 2, r * 2.1, 0.1); // splash pad
      break;
    }
    // ================= EXTRAS: structures =================
    case 'guard-room': {
      const d = clamp(D, Math.min(2.5, 0.12), Math.max(7, D));
      box(M.concrete, -0.15, 0, -0.1, W + 0.3, 0.22, d + 0.3); // plinth
      box(M.main, 0, 0.22, 0, W, H - 0.55, d);
      box(M.mainDark, 0, 0.22, d - 0.06, W, H * 0.18, 0.08, true); // skirting band
      box(M.concrete, -0.35, H - 0.33, -0.3, W + 0.7, 0.24, d + 0.65); // roof slab
      box(M.accentSoft, -0.35, H - 0.09, d + 0.28, W + 0.7, 0.09, 0.07, true); // fascia stripe
      const winW = W * 0.52;
      box(M.dark, W * 0.08, H * 0.42, d, winW, H * 0.36, 0.09); // window frame
      box(M.glass, W * 0.08 + 0.08, H * 0.42 + 0.08, d + 0.05, winW - 0.16, H * 0.36 - 0.16, 0.05, true);
      box(M.dark, W * 0.08 + winW / 2 - 0.04, H * 0.42, d + 0.08, 0.08, H * 0.36, 0.05, true);
      box(M.stone, W * 0.05, H * 0.38, d, winW + 0.16, 0.09, 0.3); // sill / counter ledge
      const doorX = W * 0.7;
      box(M.wood, doorX, 0.22, d, W * 0.24, H * 0.62, 0.1);
      box(M.glassDark, doorX + W * 0.04, H * 0.52, d + 0.06, W * 0.16, H * 0.24, 0.04, true);
      sph(M.chrome, doorX + W * 0.19, H * 0.42, d + 0.14, 0.06);
      box(M.led, W * 0.14, H * 0.86, d + 0.3, W * 0.4, 0.07, 0.06, true); // porch light strip
      box(M.accentSoft, doorX - 0.05, H * 0.8, d + 0.04, W * 0.34, H * 0.09, 0.05, true); // sign
      lettering(doorX + 0.05, H * 0.845, W * 0.24, 1, d + 0.09, M.white);
      trough(W * 0.06, 0.22, Math.min(2.2, W * 0.4), 0.42, d + 0.15, 0.55, M.stone, true);
      break;
    }
    case 'car-porch':
    case 'parking-shed': {
      const shed = b.kind === 'parking-shed';
      const d = clamp(D, Math.min(3, 0.12), Math.max(11, D)), postH = H - 1.05, pw = 0.34;
      for (const px of [pw, W - pw]) for (const pz of [0.35, d - 0.35]) {
        box(shed ? M.steel : M.stone, px - pw / 2, 0, pz - pw / 2, pw, postH, pw);
        box(M.concreteDark, px - pw * 0.8, 0, pz - pw * 0.8, pw * 1.6, 0.18, pw * 1.6);
        if (!shed) box(M.accentSoft, px - pw * 0.62, postH - 0.34, pz - pw * 0.62, pw * 1.24, 0.16, pw * 1.24);
      }
      if (shed) { // sloped corrugated sheet on purlins
        const slope = Math.min(0.9, H * 0.12);
        for (let i = 0; i < 4; i++) rodX(M.steel, cx, postH + 0.1 + slope * (1 - i / 3), 0.3 + ((d - 0.6) * i) / 3, 0.06, W);
        const ribs = clamp(Math.round(W / 0.55), 4, 24);
        for (let i = 0; i < ribs; i++) {
          const x = ((i + 0.5) * W) / ribs;
          // rotation.x > 0 drops the FRONT edge: slope runs front-to-back
          mesh(UNIT_SHARP_BOX, k.mat('metal', cHex, { metalness: 0.6, roughness: 0.45 }),
            x, postH + 0.2 + slope / 2, d / 2, W / ribs - 0.05, 0.07, d + 0.4, Math.atan2(slope, d));
        }
        lat(M.steel, 0.1, 0.2, W - 0.2, postH * 0.42, 0.12, 0.08, 'vbars'); // rear mesh screen
      } else { // flat RCC slab, beams, fascia, cove light
        box(M.main, -0.3, postH, -0.25, W + 0.6, 0.34, d + 0.55);
        box(M.accentSoft, -0.3, postH + 0.34, d + 0.22, W + 0.6, 0.2, 0.08, true);
        box(M.mainDark, 0.2, postH - 0.3, d - 0.55, W - 0.4, 0.3, 0.34); // front beam
        box(M.led, W * 0.2, postH - 0.36, d - 0.42, W * 0.6, 0.06, 0.08, true);
        for (let i = 0; i < 3; i++) cyl(M.led, W * (0.28 + i * 0.22), postH - 0.1, d * 0.5, 0.17, 0.07);
        trough(W - 2.3, 0, 2.0, 0.5, d - 0.75, 0.6, M.stone, false);
      }
      pavingSlab(0.12, d, 3);
      break;
    }
    case 'ac-grill-enclosure': {
      const d = clamp(D, Math.min(0.9, 0.12), Math.max(2.2, D));
      box(M.concrete, -0.08, 0, -0.05, W + 0.16, 0.14, d + 0.12);
      const cage = k.mat('metal', cHex, { metalness: 0.55, roughness: 0.45 });
      lat(cage, 0, 0.14, W, H - 0.3, d - 0.1, 0.1, 'vbars'); // front cage
      sideLat(cage, 0.08, 0.14, 0.05, d - 0.15, H - 0.3, 0.08, 'vbars'); // left side plane
      sideLat(cage, W, 0.14, 0.05, d - 0.15, H - 0.3, 0.08, 'vbars'); // right side plane
      for (const px of [0, W - 0.14]) for (const pz of [0.05, d - 0.18])
        box(M.dark, px, 0, pz, 0.14, H - 0.12, 0.14);
      box(M.dark, -0.06, H - 0.16, -0.04, W + 0.12, 0.14, d + 0.1); // top frame
      for (let i = 0; i < clamp(Math.round(W / 0.7), 2, 10); i++)
        box(M.dark, ((i + 0.5) * W) / clamp(Math.round(W / 0.7), 2, 10) - 0.04, H - 0.05, 0.05, 0.08, 0.06, d - 0.1, true);
      box(M.mainDark, W * 0.14, H * 0.18, d * 0.22, W * 0.72, H * 0.6, d * 0.45); // unit inside, behind grill
      disc(M.dark, cx, H * 0.48, d * 0.68, Math.min(W, H) * 0.2, 0.06);
      box(M.accent, W * 0.82, H * 0.5, d + 0.03, 0.1, 0.34, 0.06, true); // latch
      break;
    }
    case 'bicycle-stand': {
      const d = clamp(D, Math.min(0.8, 0.12), Math.max(2.4, D)), hoops = clamp(Math.round(W / 1.5), 2, 7);
      pavingSlab(0.1, d, 2.5);
      for (let i = 0; i < hoops; i++) {
        const x = ((i + 0.5) * W) / hoops, hh = H * 0.82;
        cyl(M.steel, x - W / hoops * 0.3, 0.1, d / 2, 0.055, hh);
        cyl(M.steel, x + W / hoops * 0.3, 0.1, d / 2, 0.055, hh);
        rodX(M.steel, x, 0.1 + hh, d / 2, 0.055, W / hoops * 0.6);
        sph(M.steel, x - W / hoops * 0.3, 0.1 + hh, d / 2, 0.07);
        sph(M.steel, x + W / hoops * 0.3, 0.1 + hh, d / 2, 0.07);
        cyl(M.dark, x - W / hoops * 0.3, 0.1, d / 2, 0.13, 0.06);
        cyl(M.dark, x + W / hoops * 0.3, 0.1, d / 2, 0.13, 0.06);
      }
      box(M.accentSoft, cx - 0.55, H * 0.9, d / 2 - 0.04, 1.1, Math.min(0.34, H * 0.12), 0.07, true); // sign
      lettering(cx - 0.42, H * 0.9 + Math.min(0.34, H * 0.12) * 0.55, 0.84, 1, d / 2 + 0.04, M.white);
      break;
    }
    case 'outdoor-bench': {
      const d = clamp(D, Math.min(1.1, 0.12), Math.max(2.2, D)), seatY = H * 0.46;
      for (const lx of [W * 0.08, W * 0.88]) { // cast-iron ends
        box(M.dark, lx, 0, 0.12, 0.14, seatY, d - 0.24);
        box(M.dark, lx, seatY, 0.05, 0.14, H - seatY, 0.16);
        box(M.wood, lx - 0.05, H * 0.68, 0.1, 0.24, 0.09, d - 0.35); // armrest
        bar(M.dark, lx + 0.07, seatY, lx + 0.07, H * 0.68, d - 0.4, 0.09, 0.09);
      }
      for (let i = 0; i < 4; i++) // seat slats
        box(M.wood, W * 0.04, seatY, 0.16 + (i * (d - 0.4)) / 3, W * 0.92, 0.09, (d - 0.4) / 4.2);
      for (let i = 0; i < 3; i++) // back slats, slight recline via z shift
        box(M.wood, W * 0.04, seatY + H * (0.14 + i * 0.15), 0.1 - i * 0.03, W * 0.92, H * 0.1, 0.08);
      box(M.accent, cx - 0.4, H - 0.16, 0.02, 0.8, 0.12, 0.05, true); // donor plaque
      break;
    }
    case 'dustbin-enclosure': {
      const d = clamp(D, Math.min(1.2, 0.12), Math.max(3, D));
      box(M.concrete, -0.1, 0, -0.05, W + 0.2, 0.14, d + 0.15);
      const slats = clamp(Math.round(W / 0.42), 4, 20);
      for (let i = 0; i < slats; i++) // vertical timber screen
        box(i % 2 ? M.wood : M.woodDark, ((i + 0.5) * W) / slats - 0.13, 0.14, d - 0.14, 0.26, H - 0.42, 0.1);
      box(M.dark, -0.08, H - 0.28, -0.06, W + 0.16, 0.16, d + 0.14); // lid frame
      box(M.steel, 0.1, H - 0.12, 0.12, W - 0.2, 0.07, d - 0.24);
      rodX(M.dark, cx, H - 0.02, d - 0.3, 0.045, W * 0.4); // lid handle
      box(M.dark, W * 0.18, H * 0.62, d - 0.02, W * 0.64, 0.16, 0.06, true); // drop slot
      const bins = clamp(Math.round(W / 1.6), 1, 4);
      for (let i = 0; i < bins; i++) // bin lids peeking at base gap
        box(i % 2 ? k.mat('stucco', '#3E7C3A') : k.mat('stucco', '#41618C'),
          ((i + 0.5) * W) / bins - 0.42, 0.14, d - 0.55, 0.84, 0.3, 0.4);
      box(M.white, cx - 0.5, H * 0.82, d + 0.01, 1.0, 0.3, 0.04, true);
      lettering(cx - 0.38, H * 0.9, 0.76, 1, d + 0.05, M.dark);
      break;
    }
    case 'clothes-drying-stand': {
      const d = clamp(D, Math.min(0.8, 0.12), Math.max(2.4, D));
      for (const px of [W * 0.06, W * 0.94]) { // A-frame ends
        bar(M.steel, px, 0, px + (px < cx ? W * 0.05 : -W * 0.05), H * 0.92, d / 2, 0.07, 0.07);
        bar(M.steel, px, H * 0.92, px + (px < cx ? W * 0.1 : -W * 0.1), 0, d / 2, 0.07, 0.07);
        rodZ(M.steel, px + (px < cx ? W * 0.05 : -W * 0.05), 0.05, d / 2, 0.05, d * 0.8);
      }
      const lines = 3;
      for (let i = 0; i < lines; i++)
        rodX(M.dark, cx, H * (0.92 - i * 0.13), d * (0.25 + i * 0.25), 0.025, W * 0.86);
      const clothCols = [cHex, c2Hex, aHex, '#7FA8C9', '#E8E2D4'];
      const items = clamp(Math.round(W / 1.1), 2, 7);
      for (let i = 0; i < items; i++) { // hanging laundry with fold shading
        const x = W * 0.12 + (i * W * 0.72) / Math.max(1, items - 1);
        const cw = Math.min(0.95, W / items * 0.8), ch = H * (0.34 + R() * 0.22);
        const cm = k.mat('stucco', clothCols[i % clothCols.length], { roughness: 0.95 });
        box(cm, x - cw / 2, H * 0.92 - ch, d * 0.25, cw, ch, 0.05);
        box(k.mat('stucco', shade(clothCols[i % clothCols.length], 0.85)),
          x - cw * 0.12, H * 0.92 - ch, d * 0.25 + 0.05, cw * 0.24, ch, 0.03, true);
        box(M.accentSoft, x - cw * 0.36, H * 0.92 - 0.05, d * 0.25, 0.09, 0.14, 0.09, true); // pegs
        box(M.accentSoft, x + cw * 0.28, H * 0.92 - 0.05, d * 0.25, 0.09, 0.14, 0.09, true);
      }
      break;
    }
    case 'entrance-steps': {
      const d = clamp(D, Math.min(1.6, 0.12), Math.max(6, D)), steps = clamp(Math.round(H / 0.55), 2, 7);
      for (let i = 0; i < steps; i++) {
        const y = (H * i) / steps, zFront = d - (d * i) / steps;
        box(i % 2 ? M.stone : M.concrete, 0, y, 0, W, H / steps, zFront);
        box(M.accentSoft, 0, y + H / steps - 0.05, zFront - 0.14, W, 0.05, 0.14, true); // nosing strip
        box(M.led, W * 0.06, y + H / steps * 0.45, zFront, W * 0.88, 0.045, 0.04, true); // riser light
      }
      for (const sx of [0.12, W - 0.12]) { // handrail following the stair slope
        const railH = Math.min(0.85, Math.max(0.5, H * 0.3));
        rod3(M.steel, sx, H / steps + railH, d - 0.1, sx, H + railH, 0.15, 0.045);
        for (let i = 0; i < steps; i++) { // post seated on each tread, meeting the rail
          const treadY = (H * (i + 1)) / steps, pz = d - (d * i) / steps - 0.18;
          const t = clamp((d - 0.1 - pz) / Math.max(0.1, d - 0.25), 0, 1);
          const railY = H / steps + railH + t * (H - H / steps);
          cyl(M.steel, sx, treadY, pz, 0.04, Math.max(0.05, railY - treadY));
        }
        sph(M.accent, sx, H / steps + railH, d - 0.1, 0.07); // newel ball
      }
      // flanking planters with fine grass (2D entrance planters)
      if (W >= 3.4) for (const px of [0.06, W - 1.06]) trough(px, 0, 1.0, Math.min(0.85, H * 0.55), d - 0.95, 0.85, M.stone, true);
      break;
    }
    // ================= EXTRAS: planters & landscape =================
    case 'planter-box':
      trough(0, 0, W, Math.min(H * 0.55, 1.6), 0, clamp(D, Math.min(0.7, 0.12), Math.max(2, D)), M.stone, true);
      break;
    case 'wall-mounted-planter': {
      const d = clamp(D, Math.min(0.6, 0.12), Math.max(1.3, D)), bh = Math.min(H * 0.42, 1.1);
      trough(0, H * 0.3, W, bh, 0.12, d, k.mat('metal', cHex, { metalness: 0.5, roughness: 0.45 }), true);
      for (const bx of [W * 0.14, W * 0.86]) { // scroll brackets
        box(M.dark, bx - 0.05, H * 0.06, 0, 0.1, H * 0.28, 0.09);
        rod3(M.dark, bx, H * 0.08, 0.05, bx, H * 0.3, d * 0.8, 0.035);
      }
      for (let i = 0; i < clamp(Math.round(W), 2, 8); i++) // trailing strands
        strand(((i + 0.5) * W) / clamp(Math.round(W), 2, 8), H * 0.3, d + 0.14, H * 0.2, i * 7);
      break;
    }
    case 'hanging-planter': {
      const d = clamp(D, Math.min(0.5, 0.12), Math.max(1.4, D)), r = Math.min(W * 0.46, 1.2);
      box(M.dark, cx - 0.3, H - 0.32, 0, 0.6, 0.32, 0.1); // wall plate
      rodZ(M.dark, cx, H - 0.14, d * 0.5, 0.045, d);
      rod3(M.dark, cx, H - 0.55, 0.05, cx, H - 0.16, d * 0.85, 0.03); // brace
      const bowlY = H * 0.34;
      for (let i = 0; i < 3; i++) { // chains: arm tip -> bowl rim, bowl truly hangs
        const a = (i / 3) * Math.PI * 2 + 0.5;
        rod3(M.dark, cx, H - 0.16, d, cx + Math.cos(a) * r * 0.92, bowlY + r * 0.55, d + Math.sin(a) * r * 0.92, 0.018);
      }
      taper(k.mat('stucco', cHex, { roughness: 0.85 }), cx, bowlY, d, r * 0.35, r, r * 0.62, 3); // bowl
      cyl(M.soil, cx, bowlY + r * 0.55, d, r * 0.92, 0.08);
      grn(cx, bowlY + r * 0.95, d, r * 0.95, r * 0.5, true, 5);
      for (let i = 0; i < 5; i++) // trailing ivy
        strand(cx + (R() - 0.5) * r * 1.6, bowlY + r * 0.5, d + r * 0.6, r * (0.7 + R() * 0.5), i * 11);
      break;
    }
    case 'planter-bed': {
      const d = clamp(D, Math.min(1.2, 0.12), Math.max(4, D)), bh = Math.min(H * 0.4, 1.3);
      box(M.stone, 0, 0, 0, W, bh, d);
      box(M.mainDark, 0, bh - 0.1, -0.06, W, 0.12, d + 0.12); // coping, inside footprint
      box(M.soil, 0.14, bh - 0.04, 0.14, W - 0.28, 0.08, d - 0.28, true);
      const tufts = clamp(Math.round(W / 1.1), 2, 8);
      for (let i = 0; i < tufts; i++)
        grn(((i + 0.5) * W) / tufts, bh + Math.min(0.55, H * 0.22), d / 2,
          Math.min(0.75, W / tufts / 1.5), Math.min(0.6, H * 0.28), i % 2 === 0, i * 7);
      for (let i = 0; i < clamp(Math.round(W / 0.8), 3, 12); i++) // edging stones
        ellip(M.concreteDark, ((i + 0.5) * W) / clamp(Math.round(W / 0.8), 3, 12), 0.11, d + 0.22, 0.17, 0.11, 0.14);
      break;
    }
    case 'cascading-balcony-planter': {
      const d = clamp(D, Math.min(0.7, 0.12), Math.max(1.6, D)), tiers = 3;
      for (let t = 0; t < tiers; t++) {
        const y = H * (0.62 - t * 0.27), w = W * (1 - t * 0.07);
        trough((W - w) / 2, y, w, Math.min(0.7, H * 0.2), 0.05 + t * 0.1, d, M.main, true);
        const strands = clamp(Math.round(w / 0.8), 3, 10);
        for (let i = 0; i < strands; i++) // foliage spilling to next tier
          strand((W - w) / 2 + ((i + 0.5) * w) / strands, y + Math.min(0.7, H * 0.2) * 0.8,
            d + 0.14 + t * 0.1, H * 0.2, t * 31 + i * 5);
      }
      for (const bx of [W * 0.1, W * 0.9]) box(M.dark, bx, 0, 0, 0.09, H * 0.78, 0.09); // hangers
      break;
    }
    case 'tropical-plant': {
      const d = clamp(D, Math.min(0.7, 0.12), Math.max(1.8, D)), potH = H * 0.3, r = Math.min(W * 0.3, 0.8);
      taper(k.mat('stucco', cHex, { roughness: 0.85 }), cx, 0, d, r * 0.72, r, potH, 3);
      cyl(M.accentSoft, cx, potH - 0.12, d, r * 1.06, 0.13);
      cyl(M.soil, cx, potH - 0.03, d, r * 0.9, 0.06);
      const leaf = leafMats[1], leaf2 = leafMats[3];
      for (let i = 0; i < 9; i++) { // broad arching leaves (two-segment blades)
        const a = (i / 9) * Math.PI * 2, reach = Math.cos(a) * W * 0.46;
        const mz = d + Math.sin(a) * 0.4, tipY = potH + H * (0.42 + Math.abs(Math.sin(a)) * 0.22);
        bar(i % 2 ? leaf : leaf2, cx, potH, cx + reach * 0.5, tipY, mz, 0.17, 0.05);
        bar(i % 2 ? leaf2 : leaf, cx + reach * 0.5, tipY, cx + reach, tipY - H * 0.14, mz, 0.12, 0.04);
      }
      grn(cx, potH + H * 0.24, d, Math.min(0.6, W * 0.26), H * 0.18, false, 11);
      break;
    }
    case 'shrub-plant': {
      const d = clamp(D, Math.min(0.6, 0.12), Math.max(1.8, D));
      if (H > 2.2) { // potted shrub
        taper(M.stone, cx, 0, d, Math.min(W * 0.26, 0.62), Math.min(W * 0.34, 0.8), H * 0.34, 3);
        cyl(M.woodDark, cx, H * 0.3, d, 0.07, H * 0.2);
        grn(cx, H * 0.7, d, W * 0.46, H * 0.22, true, 4);
      } else {
        cyl(M.soil, cx, 0, d, Math.min(W * 0.42, 1), 0.12);
        grn(cx, H * 0.5, d, W * 0.47, H * 0.4, true, 4);
        grn(cx - W * 0.24, H * 0.32, d + 0.15, W * 0.22, H * 0.24, false, 9);
        grn(cx + W * 0.24, H * 0.36, d + 0.1, W * 0.22, H * 0.26, true, 14);
      }
      break;
    }
    case 'lawn-strip': {
      const d = clamp(D, Math.min(1, 0.12), Math.max(5, D)), slabH = Math.min(0.32, H * 0.3);
      const stripes = clamp(Math.round(W / 1.4), 2, 14);
      for (let i = 0; i < stripes; i++) // mowing stripes
        box(i % 2 ? leafMats[2] : leafMats[3],
          (i * W) / stripes, 0, 0, W / stripes, slabH, d);
      box(M.stone, 0, 0, d - 0.14, W, slabH + 0.1, 0.14); // stone edging
      const tufts = clamp(Math.round(W / 1.6), 2, 9);
      for (let i = 0; i < tufts; i++)
        grn(((i + 0.5) * W) / tufts, slabH + Math.min(0.3, H * 0.24), d * (0.35 + R() * 0.4),
          Math.min(0.5, W / tufts / 1.8), 0.22, i % 3 === 0, i * 19);
      for (let i = 0; i < clamp(Math.round(W / 2.2), 1, 6); i++) // stepping pads
        cyl(M.paving, ((i + 0.5) * W) / clamp(Math.round(W / 2.2), 1, 6), slabH, d * 0.55, 0.42, 0.07);
      break;
    }
    case 'road-curb': {
      const d = clamp(D, Math.min(0.5, 0.12), Math.max(1.4, D)), blocks = clamp(Math.round(W / 1.5), 2, 16);
      box(M.shadow, 0, 0, d, W, Math.min(0.3, H * 0.3), Math.min(1.6, d)); // asphalt shoulder
      // Painted kerb blocks take the PRIMARY colour alternating with white;
      // classic black/white only when primary is unset.
      const paint = k.mat('stucco', b.col || '#2E2E2E', { roughness: 0.85 });
      for (let i = 0; i < blocks; i++) {
        const bw = W / blocks;
        box(i % 2 ? M.white : paint,
          i * bw + 0.03, 0, 0, bw - 0.06, H * 0.82, d * 0.62);
        box(M.concreteDark, i * bw + 0.03, H * 0.82, 0, bw - 0.06, H * 0.18, d * 0.5); // chamfer cap
      }
      box(M.led, 0, H * 0.42, d * 0.63, W, 0.05, 0.03, true); // reflector line
      break;
    }
    case 'landscape-tree': tree('landscape'); break;
    case 'neem-tree': tree('neem'); break;
    case 'palm-tree': tree('palm'); break;
    case 'bougainvillea': tree('bougainvillea'); break;
    case 'car-silhouette': {
      const d = clamp(D, Math.min(1.2, 0.12), Math.max(3.2, D));
      car(0, Math.min(0.18, H * 0.06), W, H * 0.92, 0.15, d);
      box(M.concreteDark, -0.1, 0, 0, W + 0.2, Math.min(0.16, H * 0.05), d + 0.5); // ground shadow pad
      break;
    }
    case 'scale-figure': {
      const n = W > H * 0.85 ? 2 : 1;
      if (n === 1) figure(cx, 0, H, clamp(D, Math.min(0.3, 0.12), Math.max(1.2, D)));
      else { figure(W * 0.3, 0, H, clamp(D, Math.min(0.3, 0.12), Math.max(1.2, D))); figure(W * 0.72, 0, H * 0.92, clamp(D, Math.min(0.3, 0.12), Math.max(1.2, D)) + 0.25); }
      cyl(M.concreteDark, cx, 0, clamp(D, Math.min(0.3, 0.12), Math.max(1.2, D)), Math.min(W * 0.4, 0.8), 0.05);
      break;
    }
    case 'perspective-driveway-apron': {
      const d = clamp(D, Math.min(3, 0.12), Math.max(10, D));
      pavingSlab(Math.min(0.3, H * 0.16), d, 2.4);
      // perspective guide lines converging to the gate + centre medallion
      for (const sgn of [-1, 1]) { // inlay strips lying ON the slab, converging to gate
        const x1 = cx + sgn * W * 0.46, x2 = cx + sgn * W * 0.2;
        const len = Math.hypot(x2 - x1, d * 0.86);
        mesh(UNIT_SHARP_BOX, M.accentSoft, (x1 + x2) / 2, Math.min(0.34, H * 0.18) + 0.02, d * 0.5,
          len, 0.04, 0.13, 0, -Math.atan2(d * 0.86, x2 - x1) + (sgn < 0 ? Math.PI : 0));
      }
      cyl(M.accentSoft, cx, Math.min(0.3, H * 0.16), d * 0.52, Math.min(1.1, W * 0.14), 0.05);
      cyl(M.paving, cx, Math.min(0.3, H * 0.16) + 0.04, d * 0.52, Math.min(0.85, W * 0.11), 0.04);
      box(M.dark, 0, Math.min(0.3, H * 0.16), d - 0.32, W, 0.05, 0.2, true); // drain channel
      for (let i = 0; i < clamp(Math.round(W / 0.7), 3, 16); i++)
        box(M.steel, ((i + 0.5) * W) / clamp(Math.round(W / 0.7), 3, 16) - 0.16,
          Math.min(0.3, H * 0.16) + 0.04, d - 0.3, 0.32, 0.03, 0.16, true);
      if (H > 3.2) car(W * 0.1, Math.min(0.3, H * 0.16), W * 0.8, Math.min(H * 0.74, 5.8), d * 0.3, Math.min(2.6, d * 0.42));
      break;
    }
    case 'curtain-interior': {
      const d = clamp(D, Math.min(0.25, 0.12), Math.max(0.8, D));
      const sheer = k.mat('stucco', '#EFE9DC', { roughness: 0.95 });
      box(sheer, W * 0.2, H * 0.04, d * 0.45, W * 0.6, H * 0.88, 0.04); // sheer centre
      for (let i = 0; i < 7; i++) // sheer fold shading
        box(k.mat('stucco', '#DDD3BE'), W * (0.24 + i * 0.085), H * 0.04, d * 0.45 + 0.04, 0.07, H * 0.88, 0.03, true);
      const drape = k.mat('stucco', cHex, { roughness: 0.95 }); // primary, as in 2D
      const drapeDark = k.mat('stucco', shade(cHex, 0.72), { roughness: 0.95 });
      for (const side of [0, 1]) { // gathered side drapes: alternating fold strips
        const folds = 6, dw = W * 0.24;
        for (let i = 0; i < folds; i++) {
          const fx = side ? W - dw + (i * dw) / folds : (i * dw) / folds;
          const fz = d * (0.55 + (i % 2) * 0.4);
          box(i % 2 ? drapeDark : drape, fx, 0, fz, dw / folds + 0.02, H * 0.94, 0.09);
        }
        box(M.accent, side ? W - dw - 0.03 : dw - 0.09, H * 0.42, d * 0.95, 0.12, H * 0.07, 0.08, true); // tieback
        sph(M.accent, side ? W - dw - 0.02 : dw - 0.02, H * 0.4, d * 1.05, 0.08);
      }
      box(drape, 0, H * 0.9, d * 0.6, W, H * 0.1, 0.14); // pelmet valance
      for (let i = 0; i < clamp(Math.round(W / 0.5), 3, 16); i++)
        sph(drapeDark, ((i + 0.5) * W) / clamp(Math.round(W / 0.5), 3, 16), H * 0.9, d * 0.68, 0.13);
      rodX(M.accent, cx, H * 0.985, d * 0.75, 0.045, W); // curtain rod, within width
      sph(M.accent, 0.02, H * 0.985, d * 0.75, 0.09);
      sph(M.accent, W - 0.02, H * 0.985, d * 0.75, 0.09);
      break;
    }
    case 'architectural-sheet-frame': {
      // Flat drawing sheet pinned on the wall: border, title block, north
      // arrow, scale bar and faint elevation linework. Never a floating box.
      const d = clamp(D, 0.04, 0.3);
      box(M.white, 0, 0, 0, W, H, d); // sheet at the wall plane (baseZ)
      const fw = clamp(Math.min(W, H) * 0.022, 0.09, 0.3); // frame border, proud of sheet
      box(M.main, 0, H - fw, 0, W, fw, d + 0.07);
      box(M.main, 0, 0, 0, W, fw, d + 0.07);
      box(M.main, 0, 0, 0, fw, H, d + 0.07);
      box(M.main, W - fw, 0, 0, fw, H, d + 0.07);
      const ink = M.dark;
      box(ink, W * 0.04, H * 0.05, d, W * 0.92, 0.045, 0.02, true);
      box(ink, W * 0.04, H * 0.95, d, W * 0.92, 0.045, 0.02, true);
      box(ink, W * 0.04, H * 0.05, d, 0.045, H * 0.9, 0.02, true);
      box(ink, W * 0.96 - 0.045, H * 0.05, d, 0.045, H * 0.9, 0.02, true);
      // faint elevation linework inside
      const lx = W * 0.14, lw = W * 0.5, ly = H * 0.24, lh = H * 0.56;
      box(ink, lx, ly, d, lw, 0.04, 0.02, true);
      box(ink, lx, ly + lh, d, lw, 0.04, 0.02, true);
      box(ink, lx, ly, d, 0.04, lh, 0.02, true);
      box(ink, lx + lw, ly, d, 0.04, lh, 0.02, true);
      for (let i = 1; i < 4; i++) box(ink, lx, ly + (lh * i) / 4, d, lw, 0.03, 0.02, true);
      for (let i = 0; i < 3; i++) for (let j = 0; j < 3; j++)
        box(M.glass, lx + lw * (0.12 + i * 0.3), ly + lh * (0.12 + j * 0.3), d, lw * 0.16, lh * 0.14, 0.02, true);
      bar(ink, lx, ly + lh, lx + lw / 2, ly + lh + H * 0.09, d, 0.04, 0.02); // roof pitch
      bar(ink, lx + lw / 2, ly + lh + H * 0.09, lx + lw, ly + lh, d, 0.04, 0.02);
      // title block bottom-right
      const tx = W * 0.68, tw = W * 0.26, ty = H * 0.08, th = H * 0.3;
      box(ink, tx, ty, d, tw, 0.04, 0.02, true);
      box(ink, tx, ty + th, d, tw, 0.04, 0.02, true);
      box(ink, tx, ty, d, 0.04, th, 0.02, true);
      box(ink, tx + tw - 0.04, ty, d, 0.04, th, 0.02, true);
      for (let i = 1; i < 4; i++) box(ink, tx, ty + (th * i) / 4, d, tw, 0.03, 0.02, true);
      lettering(tx + tw * 0.08, ty + th * 0.82, tw * 0.8, 3, d + 0.02, ink);
      // north arrow + scale bar
      disc(ink, W * 0.82, H * 0.82, d + 0.02, Math.min(W, H) * 0.07, 0.03);
      disc(M.white, W * 0.82, H * 0.82, d + 0.04, Math.min(W, H) * 0.055, 0.03);
      bar(M.accentSoft, W * 0.82, H * 0.82, W * 0.82, H * 0.82 + Math.min(W, H) * 0.05, d + 0.05, 0.05, 0.02);
      for (let i = 0; i < 5; i++)
        box(i % 2 ? M.white : ink, W * 0.12 + i * W * 0.07, H * 0.1, d, W * 0.07, H * 0.03, 0.02, true);
      break;
    }
    // ================= DEPTH-3D-LOOK: hero projections =================
    case 'jharokha-balcony': {
      const d = clamp(D, Math.min(1.6, 0.12), Math.max(4.5, D)), baseY = H * 0.16, topY = H * 0.78;
      for (const bx of [W * 0.14, cx, W * 0.86]) // stepped corbel brackets
        for (let i = 0; i < 3; i++)
          box(M.stone, bx - 0.14 - i * 0.05, baseY - 0.55 + i * 0.19, 0.1 + i * (d * 0.24),
            0.28 + i * 0.1, 0.2, d * (0.35 + i * 0.26));
      box(M.stone, -0.12, baseY, -0.05, W + 0.24, 0.22, d + 0.15); // balcony floor slab
      box(M.accentSoft, -0.12, baseY + 0.22, d + 0.02, W + 0.24, 0.09, 0.08, true);
      box(M.mainDark, 0.1, baseY + 0.22, 0.05, W - 0.2, topY - baseY - 0.22, 0.14); // shadowed interior
      for (const px of [0.12, W * 0.36, W * 0.64, W - 0.12]) // carved front columns
        column(M.stone, px, baseY + 0.22, d - 0.18, 0.13, topY - baseY - 0.22);
      const bays = 3;
      for (let i = 0; i < bays; i++) { // cusped arches between columns
        const bx = (i * W) / bays, bw = W / bays;
        archFrame(M.stone, bx + 0.1, topY - H * 0.3, bw - 0.2, H * 0.3, d - 0.3, 0.16, 0.13);
        lat(M.accentSoft, bx + 0.16, baseY + 0.3, bw - 0.32, H * 0.2, d - 0.22, 0.08, 'diamond');
      }
      sideLat(M.stone, 0.09, baseY + 0.3, 0.1, d - 0.28, topY - baseY - 0.55, 0.09, 'diamond'); // left side
      sideLat(M.stone, W, baseY + 0.3, 0.1, d - 0.28, topY - baseY - 0.55, 0.09, 'diamond'); // right side
      box(M.stone, -0.18, topY, -0.08, W + 0.36, 0.2, d + 0.22); // entablature
      // chhatri dome crowning the jharokha
      cyl(M.stone, cx, topY + 0.2, d / 2, Math.min(W, d) * 0.4, 0.18); // drum
      const domeRy = clamp(Math.min(Math.min(W, d) * 0.42, H - topY - 0.62), 0.2, Math.max(0.21, H - topY - 0.4));
      dome(matT('stucco', aHex, W, H, { roughness: 0.7 }), cx, topY + 0.34, d / 2, Math.min(W, d) * 0.38, domeRy);
      finial(cx, topY + 0.34 + domeRy, d / 2, H - 0.04);
      trough(W * 0.18, baseY + 0.22, W * 0.64, 0.34, d - 0.62, 0.42, M.accentSoft, true);
      break;
    }
    case 'deep-verandah-colonnade': {
      const d = clamp(D, Math.min(3, 0.12), Math.max(8, D)), floorH = Math.min(0.5, H * 0.08), beamY = H * 0.82;
      box(M.paving, -0.15, 0, -0.05, W + 0.3, floorH, d + 0.2); // verandah floor
      box(M.mainDark, 0, floorH, 0, W, beamY - floorH, 0.16); // shaded back wall
      box(M.glassDark, W * 0.12, floorH + H * 0.12, 0.16, W * 0.3, H * 0.5, 0.06, true); // door/window hints
      box(M.glassDark, W * 0.58, floorH + H * 0.12, 0.16, W * 0.3, H * 0.5, 0.06, true);
      const cols = clamp(Math.round(W / 3.4) + 1, 2, 7);
      for (let i = 0; i < cols; i++) {
        const x = W * 0.06 + (i * W * 0.88) / Math.max(1, cols - 1);
        column(M.stone, x, floorH, d - 0.45, clamp(W / cols * 0.09, 0.16, 0.3), beamY - floorH);
        if (i < cols - 1) { // architrave arch between columns
          const nx = W * 0.06 + ((i + 1) * W * 0.88) / Math.max(1, cols - 1);
          archFrame(M.main, x + 0.1, beamY - H * 0.17, nx - x - 0.2, H * 0.17, d - 0.62, 0.3, 0.16);
        }
      }
      box(M.main, -0.25, beamY, -0.15, W + 0.5, H * 0.09, d + 0.35); // entablature
      box(M.accentSoft, -0.25, beamY + H * 0.09, d + 0.12, W + 0.5, 0.1, 0.08, true);
      box(M.stone, -0.35, H - Math.min(0.34, H * 0.06), -0.25, W + 0.7, Math.min(0.34, H * 0.06), d + 0.55); // roof slab
      const lamps = clamp(cols - 1, 1, 6);
      for (let i = 0; i < lamps; i++) { // hanging lanterns in the shade
        const x = ((i + 0.5) * W) / lamps;
        cyl(M.dark, x, beamY - H * 0.12, d * 0.55, 0.03, H * 0.12);
        taper(M.dark, x, beamY - H * 0.17, d * 0.55, 0.2, 0.08, 0.14, 2);
        cyl(M.led, x, beamY - H * 0.24, d * 0.55, 0.13, H * 0.07);
      }
      trough(W * 0.04, floorH, Math.min(2.4, W * 0.3), 0.5, d - 0.15, 0.6, M.stone, true);
      trough(W - Math.min(2.4, W * 0.3) - W * 0.04, floorH, Math.min(2.4, W * 0.3), 0.5, d - 0.15, 0.6, M.stone, true);
      break;
    }
    case 'eggcrate-brise-soleil': {
      const d = clamp(D, Math.min(0.9, 0.12), Math.max(2.6, D));
      // no backing: eggcrate is see-through to the wall/opening behind
      const frame = matT('concrete', cHex, 1, 1, { roughness: 0.9 }); // cropped: no formwork cross on fins
      box(frame, 0, H - 0.24, 0, W, 0.24, d);
      box(frame, 0, 0, 0, W, 0.24, d);
      box(frame, 0, 0, 0, 0.24, H, d);
      box(frame, W - 0.24, 0, 0, 0.24, H, d);
      const vFins = clamp(Math.round(W / 1.5), 2, 14);
      for (let i = 1; i < vFins; i++) // deep vertical fins
        box(frame, (i * W) / vFins - 0.09, 0.2, 0.05, 0.18, H - 0.4, d - 0.05);
      const hFins = clamp(Math.round(H / 1.5), 2, 14);
      for (let i = 1; i < hFins; i++) // deep horizontal fins
        box(frame, 0.2, (i * H) / hFins - 0.09, 0.05, W - 0.4, 0.18, d - 0.05);
      box(M.accentSoft, 0, H - 0.1, d, W, 0.1, 0.06, true); // sunlit top edge
      break;
    }
    case 'angled-fin-array': {
      const d = clamp(D, Math.min(0.8, 0.12), Math.max(2.4, D));
      // no backing: see-through between blades
      box(M.dark, 0, H - 0.2, 0, W, 0.2, d * 0.7);
      box(M.dark, 0, 0, 0, W, 0.2, d * 0.7);
      const fins = clamp(Math.round(W / 0.95), 3, 20);
      const finMat = k.mat('metal', cHex, { metalness: 0.65, roughness: 0.38 });
      for (let i = 0; i < fins; i++) { // vertical blades rotated in plan
        const x = ((i + 0.5) * W) / fins;
        mesh(UNIT_SHARP_BOX, i % 3 === 2 ? M.accent : finMat,
          x, H / 2, d * 0.52, 0.09, H - 0.36, d * 0.95, 0, 0.62);
      }
      rodX(M.steel, cx, H * 0.5, d * 0.52, 0.04, W); // tie rod through blades
      break;
    }
    case 'void-cube-frame': {
      const d = clamp(D, Math.min(1.6, 0.12), Math.max(5, D)), t = clamp(Math.min(W, H) * 0.07, 0.22, 0.55);
      const frame = matT('concrete', cHex, 1, 1, { roughness: 0.85 }); // cropped: no formwork cross on fins
      for (const z of [0, d - t]) { // front + back square frames, hollow core
        box(frame, 0, H - t, z, W, t, t);
        box(frame, 0, 0, z, W, t, t);
        box(frame, 0, 0, z, t, H, t);
        box(frame, W - t, 0, z, t, H, t);
      }
      for (const [px, py] of [[0, 0], [W - t, 0], [0, H - t], [W - t, H - t]])
        box(frame, px, py, 0, t, t, d); // corner connectors
      box(M.accentSoft, 0, H - 0.07, d, W, 0.07, 0.05, true);
      box(M.mainDark, W * 0.3, H * 0.3, d * 0.42, W * 0.4, H * 0.4, 0.12); // floating inner panel
      box(M.led, W * 0.3, H * 0.3 - 0.09, d * 0.42, W * 0.4, 0.06, 0.1, true);
      grn(cx, t + 0.25, d * 0.5, Math.min(0.8, W * 0.2), 0.3, true, 6); // planting in the void
      break;
    }
    case 'offset-stacked-box': {
      const d = clamp(D, Math.min(1.8, 0.12), Math.max(5, D)), tiers = 3;
      for (let i = 0; i < tiers; i++) {
        const th = H / tiers, off = (i % 2 ? 1 : -1) * W * 0.04, tw = W * 0.84;
        const x = (W - tw) / 2 + off, z = i * d * 0.16;
        box(i === 1 ? M.col2 : M.main, x, i * th, z, tw, th - 0.16, d - i * d * 0.14);
        box(M.glassDark, x + tw * 0.1, i * th + th * 0.28, z + d - i * d * 0.14, tw * 0.8, th * 0.44, 0.07, true);
        for (let mI = 1; mI < 4; mI++)
          box(M.dark, x + (tw * mI) / 4, i * th + th * 0.28, z + d - i * d * 0.14 + 0.05, 0.07, th * 0.44, 0.04, true);
        box(M.stone, clamp(x - 0.14, 0, W - tw - 0.14), (i + 1) * th - 0.16, z - 0.1, tw + 0.14, 0.16, d - i * d * 0.14 + 0.22); // slab lip, clamped in width
        box(M.led, x + tw * 0.1, i * th + th * 0.2, z + d - i * d * 0.14 + 0.03, tw * 0.8, 0.05, 0.04, true);
      }
      trough(W * 0.16, H - H / tiers + 0.02, W * 0.5, 0.4, d * 0.62, 0.55, M.dark, true);
      break;
    }
    case 'glass-penthouse-box': {
      const d = clamp(D, Math.min(2.4, 0.12), Math.max(7, D)), slabH = Math.min(0.4, H * 0.09);
      box(M.stone, -0.2, 0, -0.1, W + 0.4, slabH, d + 0.25); // terrace deck
      const gx = W * 0.1, gw = W * 0.8, gz = d * 0.22, gd = d * 0.66, gh = H - slabH * 2.4;
      box(M.glass, gx, slabH, gz, gw, gh, gd);
      box(M.mainDark, gx + gw * 0.08, slabH + gh * 0.1, gz + gd * 0.3, gw * 0.84, gh * 0.8, 0.14); // interior core
      box(M.led, gx + gw * 0.2, slabH + gh * 0.72, gz + gd * 0.36, gw * 0.6, 0.07, 0.06, true);
      const mull = clamp(Math.round(gw / 1.7), 2, 10);
      for (let i = 0; i <= mull; i++)
        box(M.dark, gx + (i * gw) / mull - 0.05, slabH, gz + gd, 0.1, gh, 0.1, true);
      box(M.dark, gx, slabH + gh * 0.55, gz + gd, gw, 0.09, 0.09, true);
      box(M.stone, gx - 0.45, slabH + gh, gz - 0.4, gw + 0.9, slabH, gd + 0.85); // floating roof
      box(M.accentSoft, gx - 0.45, slabH + gh + slabH - 0.08, gz + gd + 0.4, gw + 0.9, 0.08, 0.06, true);
      lat(M.dark, 0.05, slabH, W - 0.1, Math.min(1.15, H * 0.24), d - 0.12, 0.07, 'vbars'); // terrace railing
      trough(W * 0.06, slabH, Math.min(2.6, W * 0.34), 0.5, d - 0.72, 0.58, M.dark, true);
      break;
    }
    case 'chhatri-pavilion': {
      const d = clamp(D, Math.min(2, 0.12), Math.max(5.5, D)), platH = Math.min(0.55, H * 0.1), domeBase = H * 0.68;
      box(M.stone, -0.15, 0, -0.1, W + 0.3, platH, d + 0.25);
      box(M.accentSoft, -0.15, platH, d + 0.08, W + 0.3, 0.09, 0.07, true);
      const inset = W * 0.13;
      for (const px of [inset, W - inset]) for (const pz of [d * 0.2, d - 0.42])
        column(M.stone, px, platH, pz, clamp(W * 0.035, 0.15, 0.28), domeBase - platH);
      archFrame(M.stone, inset - 0.1, domeBase - H * 0.2, W - inset * 2 + 0.2, H * 0.2, d - 0.58, 0.24, 0.2);
      lat(M.accentSoft, inset, platH + 0.08, W - inset * 2, Math.min(0.85, H * 0.18), d - 0.34, 0.08, 'diamond');
      box(M.stone, inset - 0.42, domeBase, d * 0.08, W - inset * 2 + 0.84, 0.22, d * 0.92); // entablature
      const dr = Math.min(W - inset * 2, d) * 0.46;
      cyl(M.stone, cx, domeBase + 0.22, d * 0.52, dr * 1.04, 0.2); // drum
      const domeRy = clamp(Math.min(dr * 1.1, H - domeBase - 0.78), 0.25, Math.max(0.26, H - domeBase - 0.5)); // crown + finial inside H
      dome(matT('stucco', aHex, W, H, { roughness: 0.65 }), cx, domeBase + 0.38, d * 0.52, dr, domeRy);
      for (let i = 0; i < 8; i++) { // ribs hugging the dome surface
        const a = (i / 8) * Math.PI * 2;
        rod3(M.mainDark, cx + Math.cos(a) * dr * 0.98, domeBase + 0.42, d * 0.52 + Math.sin(a) * dr * 0.98,
          cx + Math.cos(a) * dr * 0.22, domeBase + 0.38 + domeRy * 0.94, d * 0.52 + Math.sin(a) * dr * 0.22, 0.028);
      }
      finial(cx, domeBase + 0.38 + domeRy, d * 0.52, H - 0.04);
      cyl(M.led, cx, domeBase - 0.16, d * 0.52, 0.16, 0.1); // pendant glow
      break;
    }
    case 'barrel-vault-roof': {
      const d = clamp(D, Math.min(2, 0.12), Math.max(7, D)), springY = H * 0.34, r = W / 2;
      box(M.main, 0, 0, 0, 0.3, springY, d);
      box(M.main, W - 0.3, 0, 0, 0.3, springY, d);
      box(M.glassDark, 0.3, 0, d - 0.14, W - 0.6, springY, 0.1, true); // glazed end wall
      const ry = H - springY; // elliptical vault: crown lands exactly on H
      const shell = new THREE.Shape(); // half-annulus elliptical shell, extruded deep
      shell.absellipse(cx, 0, r, ry, Math.PI, 0, true);
      shell.lineTo(cx + r - 0.22, 0);
      shell.absellipse(cx, 0, r - 0.22, Math.max(0.1, ry - 0.22), 0, Math.PI, false);
      shell.lineTo(cx - r, 0);
      extr(k.mat('metal', cHex, { metalness: 0.55, roughness: 0.42 }), shell, 0, springY, 0, d);
      for (let i = 0; i < 5; i++) { // standing seams over the vault
        const a = (i / 4) * Math.PI;
        rodZ(M.mainDark, cx + Math.cos(a) * r, springY + Math.sin(a) * ry, d / 2, 0.04, d);
      }
      const rib = new THREE.Shape(); // accent arch rib at the open face, in bounds
      rib.absellipse(cx, 0, r, ry, Math.PI, 0, true);
      rib.lineTo(cx + r - 0.17, 0);
      rib.absellipse(cx, 0, r - 0.17, Math.max(0.08, ry - 0.17), 0, Math.PI, false);
      rib.lineTo(cx - r, 0);
      extr(M.accentSoft, rib, 0, springY, d - 0.14, 0.14);
      box(M.stone, -0.14, springY - 0.18, -0.08, W + 0.28, 0.18, d + 0.16); // springing cornice
      break;
    }
    case 'dormer-window': {
      const d = clamp(D, Math.min(1.4, 0.12), Math.max(4, D)), wallH = H * 0.68;
      box(M.main, W * 0.12, 0, 0, W * 0.76, wallH, d); // dormer cheeks/body
      box(M.dark, W * 0.24, H * 0.14, d, W * 0.52, wallH - H * 0.26, 0.1);
      box(M.glass, W * 0.24 + 0.08, H * 0.14 + 0.08, d + 0.05, W * 0.52 - 0.16, wallH - H * 0.26 - 0.16, 0.05, true);
      box(M.dark, cx - 0.04, H * 0.14, d + 0.08, 0.08, wallH - H * 0.26, 0.05, true);
      box(M.dark, W * 0.24, H * 0.42, d + 0.08, W * 0.52, 0.07, 0.05, true);
      box(M.stone, W * 0.18, H * 0.1, d - 0.04, W * 0.64, 0.1, 0.34); // sill
      const roof = matT('concrete', c2Hex, W, H, { roughness: 0.85 });
      bar(roof, W * 0.02, wallH, cx, H - 0.12, -0.04, 0.2, d + 0.08); // pitched slopes, no jut
      bar(roof, W * 0.98, wallH, cx, H - 0.12, -0.04, 0.2, d + 0.08);
      rodZ(M.accent, cx, H - 0.1, d / 2, 0.09, d + 0.08); // ridge roll
      const gable = new THREE.Shape();
      gable.moveTo(W * 0.12, 0); gable.lineTo(cx, H - wallH - 0.14); gable.lineTo(W * 0.88, 0); gable.lineTo(W * 0.12, 0);
      extr(M.main, gable, 0, wallH, d - 0.12, 0.14);
      disc(M.glassDark, cx, wallH + (H - wallH) * 0.34, d + 0.04, Math.min(0.24, W * 0.09), 0.06); // attic oculus
      trough(W * 0.26, H * 0.02, W * 0.48, 0.3, d + 0.1, 0.4, M.accentSoft, true);
      break;
    }
    case 'octagonal-turret': {
      const d = clamp(D, Math.min(1.8, 0.12), Math.max(5, D)), r = Math.min(W, d) * 0.46, bodyH = H * 0.72;
      for (let i = 0; i < 3; i++) // corbelled octagonal base steps
        oct(M.stone, cx, (H * 0.14 * i) / 3, d / 2, r * (0.58 + i * 0.19), H * 0.14 / 3 + 0.01);
      oct(matT('stone', cHex, W, H, { roughness: 0.85 }), cx, H * 0.14, d / 2, r, bodyH - H * 0.14); // 8-sided body
      const ap = r * Math.cos(Math.PI / 8); // flat-face distance from centre
      for (const wy of [H * 0.34, H * 0.56]) { // slit windows on the front facet
        box(M.dark, cx - 0.17, wy, d / 2 + ap - 0.04, 0.34, H * 0.13, 0.09, true);
        box(M.glass, cx - 0.1, wy + 0.06, d / 2 + ap + 0.03, 0.2, H * 0.13 - 0.12, 0.04, true);
        // corner wrap: matching slit on the right facet
        mesh(UNIT_SHARP_BOX, M.dark, cx + ap - 0.01, wy + H * 0.065, d / 2, 0.09, H * 0.13, 0.34);
        mesh(UNIT_SHARP_BOX, M.glass, cx + ap + 0.05, wy + H * 0.065, d / 2, 0.04, H * 0.13 - 0.12, 0.2);
      }
      oct(M.stone, cx, bodyH, d / 2, r * 1.14, 0.2); // octagonal cornice
      oct(matT('stucco', aHex, W, H, { roughness: 0.7 }), cx, bodyH + 0.2, d / 2, r * 1.12, H - bodyH - 0.48, true); // 8-sided cap
      finial(cx, H - 0.28, d / 2, H - 0.04);
      break;
    }
    case 'double-skin-brick-screen': {
      const d = clamp(D, Math.min(0.8, 0.12), Math.max(2.2, D));
      // no inner skin: perforated brick screen is see-through
      box(M.dark, 0, H - 0.22, 0, W, 0.22, d);
      box(M.dark, 0, 0, 0, W, 0.22, d);
      box(M.dark, 0, 0, 0, 0.18, H, d); box(M.dark, W - 0.18, 0, 0, 0.18, H, d); // side posts
      const cols = clamp(Math.round(W / 1.15), 2, 14), rows = clamp(Math.round(H / 1.15), 2, 14);
      // Blocks ARE the bricks: fine stucco grain per block (brick texture
      // squeezed into one block read as mini courses).
      const brickBlock = matT('stucco', b.col || '#9C5A44', (W / cols) * 0.72, (H / rows) * 0.72, { roughness: 0.92 });
      for (let i = 0; i < cols; i++) for (let j = 0; j < rows; j++) {
        if ((i + j) % 3 === 2) continue; // perforated voids in the brick skin
        box(brickBlock, ((i + 0.5) * W) / cols - W / cols * 0.36, ((j + 0.5) * H) / rows - H / rows * 0.36,
          d - 0.34, (W / cols) * 0.72, (H / rows) * 0.72, 0.3);
      }
      for (let i = 0; i < clamp(cols, 2, 8); i++) // spacer ties between skins
        rodZ(M.steel, ((i + 0.5) * W) / clamp(cols, 2, 8), H * 0.5, d / 2, 0.04, d - 0.3);
      grn(W * 0.16, 0.35, d + 0.25, Math.min(0.7, W * 0.16), 0.4, true, 8); // planting at base
      grn(W * 0.84, 0.35, d + 0.25, Math.min(0.7, W * 0.16), 0.4, false, 21);
      break;
    }
    case 'mashrabiya-screen-box': {
      const d = clamp(D, Math.min(1.4, 0.12), Math.max(3.6, D));
      // no backing panel: mashrabiya lattice is see-through. Corbel zone is
      // reserved INSIDE the box (brackets used to hang 0.5 ft below it).
      const corbelH = clamp(H * 0.09, 0.3, 0.55), baseY = corbelH;
      box(M.woodDark, 0, H - 0.24, -0.06, W, 0.24, d + 0.14); // top slab
      box(M.woodDark, 0, baseY, -0.06, W, 0.24, d + 0.14); // base slab
      lat(M.wood, 0.08, baseY + 0.24, W - 0.16, H - baseY - 0.48, d - 0.16, 0.14, 'diamond'); // front lattice
      sideLat(M.wood, 0.1, baseY + 0.24, 0.08, d - 0.24, H - baseY - 0.48, 0.1, 'grid'); // left side plane
      sideLat(M.wood, W, baseY + 0.24, 0.08, d - 0.24, H - baseY - 0.48, 0.1, 'grid'); // right side plane
      for (const bx of [W * 0.16, W * 0.84]) // stepped corbels under base slab
        for (let i = 0; i < 3; i++)
          box(M.woodDark, bx - 0.13, (corbelH * i) / 3, 0.08 + i * d * 0.22, 0.26, corbelH / 3 + 0.02, d * (0.3 + i * 0.24));
      box(M.led, W * 0.2, H - 0.42, 0.16, W * 0.6, 0.06, 0.06, true); // glow behind lattice
      trough(W * 0.22, baseY + 0.24, W * 0.56, 0.32, d - 0.58, 0.4, M.accentSoft, true);
      break;
    }
    case 'pooja-niche': {
      const d = clamp(D, Math.min(0.7, 0.12), Math.max(1.8, D));
      archFrame(M.stone, 0, 0, W, H, 0, d, clamp(W * 0.14, 0.18, 0.42));
      box(M.accentSoft, W * 0.16, H * 0.06, 0.06, W * 0.68, H * 0.8, 0.08); // warm back panel
      box(M.stone, W * 0.08, H * 0.2, 0.1, W * 0.84, 0.12, d - 0.1); // shelf
      // small shrine silhouette: pedestal, figure, halo disc
      box(M.woodDark, cx - W * 0.14, H * 0.2 + 0.12, d * 0.4, W * 0.28, H * 0.08, 0.3);
      taper(M.accent, cx, H * 0.2 + 0.12 + H * 0.08, d * 0.55, W * 0.11, W * 0.05, H * 0.3, 3);
      sph(M.accent, cx, H * 0.68, d * 0.55, W * 0.07);
      disc(M.led, cx, H * 0.68, d * 0.34, W * 0.16, 0.05); // halo glow
      for (const dx of [W * 0.26, W * 0.74]) { // diyas
        taper(k.mat('stucco', '#9C5A44'), dx, H * 0.2 + 0.12, d * 0.72, 0.16, 0.22, 0.13, 2);
        sph(M.led, dx, H * 0.2 + 0.34, d * 0.72, 0.075);
      }
      flowers(cx, H * 0.3, d * 0.8, W * 0.6, 8, '#E8A33D'); // marigold offering
      const bells = clamp(Math.round(W / 0.55), 3, 9);
      for (let i = 0; i < bells; i++) // hanging bells under the arch
        sph(M.accent, ((i + 0.5) * W) / bells, H * 0.86 - Math.abs(i - (bells - 1) / 2) * 0.05, d + 0.05, 0.07);
      break;
    }
    case 'tulsi-vrindavan': {
      const d = clamp(D, Math.min(0.9, 0.12), Math.max(2.2, D)), pedH = H * 0.52;
      box(M.stone, W * 0.14, 0, 0.1, W * 0.72, 0.18, d - 0.1); // plinth
      taper(M.stone, cx, 0.18, d / 2, Math.min(W, d) * 0.34, Math.min(W, d) * 0.42, pedH - 0.18, 4);
      box(M.accentSoft, cx - W * 0.3, pedH * 0.55, d / 2 + Math.min(W, d) * 0.3, W * 0.6, 0.14, 0.08, true); // tile band
      archFrame(M.mainDark, cx - W * 0.17, pedH * 0.16, W * 0.34, pedH * 0.34, d / 2 + Math.min(W, d) * 0.3, 0.12, 0.09);
      sph(M.led, cx, pedH * 0.3, d / 2 + Math.min(W, d) * 0.36, 0.07); // diya in niche
      taper(k.mat('stucco', '#9C5A44'), cx, pedH, d / 2, Math.min(W, d) * 0.36, Math.min(W, d) * 0.46, H * 0.14, 3); // planter bowl
      cyl(M.soil, cx, pedH + H * 0.12, d / 2, Math.min(W, d) * 0.42, 0.07);
      cyl(M.woodDark, cx, pedH + H * 0.12, d / 2, 0.05, H * 0.16); // tulsi stem
      grn(cx, pedH + H * 0.3, d / 2, W * 0.42, H * 0.13, false, 12);
      flowers(cx, pedH + H * 0.34, d / 2 + W * 0.2, W * 0.6, 6, '#8E6FB8'); // tulsi manjari
      break;
    }
    case 'otta-sitout-platform': {
      const d = clamp(D, Math.min(2, 0.12), Math.max(5.5, D)), platH = Math.min(2.4, H * 0.42);
      box(M.stone, 0, 0, 0, W, platH, d);
      box(M.paving, -0.08, platH, -0.06, W + 0.16, 0.14, d + 0.14); // seat slab
      box(M.accentSoft, -0.08, platH + 0.14, d + 0.02, W + 0.16, 0.08, 0.06, true);
      const steps = 2;
      for (let i = 0; i < steps; i++)
        box(M.concrete, W * 0.36, (platH * i) / steps, d + 0.1 + (steps - 1 - i) * 0.55,
          W * 0.28, platH / steps, 0.6);
      box(M.main, 0, platH + 0.14, 0.05, W, Math.min(2.2, H * 0.38), 0.28); // backrest wall
      box(M.stone, -0.06, platH + 0.14 + Math.min(2.2, H * 0.38), 0, W + 0.12, 0.12, 0.4);
      for (let i = 0; i < clamp(Math.round(W / 1.7), 2, 7); i++) // seat cushions
        box(i % 2 ? M.col2 : M.accentSoft,
          ((i + 0.5) * W) / clamp(Math.round(W / 1.7), 2, 7) - 0.62, platH + 0.14, 0.5, 1.24, 0.2, Math.min(1.5, d - 0.8));
      trough(0.08, platH + 0.14, Math.min(1.7, W * 0.26), 0.42, d - 0.66, 0.55, M.dark, true);
      trough(W - Math.min(1.7, W * 0.26) - 0.08, platH + 0.14, Math.min(1.7, W * 0.26), 0.42, d - 0.66, 0.55, M.dark, true);
      cyl(M.led, W * 0.2, platH * 0.45, d + 0.03, 0.09, 0.07);
      cyl(M.led, W * 0.8, platH * 0.45, d + 0.03, 0.09, 0.07);
      break;
    }
    case 'torana-gateway-arch': {
      const d = clamp(D, Math.min(0.7, 0.12), Math.max(1.8, D)), postW = clamp(W * 0.09, 0.3, 0.7);
      for (const px of [0, W - postW]) {
        box(M.stone, px - 0.12, 0, -0.08, postW + 0.24, 0.3, d + 0.2); // post base
        box(M.stone, px, 0.3, 0, postW, H * 0.74, d);
        box(M.accentSoft, px - 0.07, H * 0.62, -0.05, postW + 0.14, 0.16, d + 0.12); // carved band
        cyl(M.led, px + postW / 2, H * 0.44, d + 0.04, 0.09, 0.08);
      }
      archFrame(M.stone, postW * 0.4, H * 0.52, W - postW * 0.8, H * 0.48, 0, d, clamp(W * 0.07, 0.24, 0.55));
      box(M.stone, -0.18, H - 0.2, -0.1, W + 0.36, 0.2, d + 0.24); // cap beam
      finial(cx, H - 0.2, d / 2, H - 0.04); // kalasha finial, seated on cap beam
      const garland = clamp(Math.round(W / 0.5), 5, 18);
      for (let i = 0; i < garland; i++) { // marigold toran swag
        const t = i / (garland - 1), sag = Math.sin(t * Math.PI) * H * 0.09;
        sph(k.clay ? M.accentSoft : k.mat('stucco', i % 2 ? '#E8A33D' : '#D96C27'),
          postW + t * (W - postW * 2), H * 0.8 - sag, d + 0.1, 0.11);
        if (i % 3 === 1) sph(k.mat('stucco', '#3E7C3A'), postW + t * (W - postW * 2), H * 0.8 - sag - 0.17, d + 0.1, 0.09);
      }
      break;
    }
    case 'paving-apron': {
      const d = clamp(D, Math.min(2, 0.12), Math.max(8, D));
      pavingSlab(Math.min(0.5, H * 0.24), d, 1.9);
      box(M.accentSoft, 0, Math.min(0.34, H * 0.2), d * 0.46, W, 0.04, 0.16, true); // inlay band
      cyl(M.accentSoft, cx, Math.min(0.34, H * 0.2), d * 0.7, Math.min(0.9, W * 0.12), 0.045);
      for (const px of [W * 0.08, W * 0.92]) { // corner bollard hints
        cyl(M.dark, px, Math.min(0.5, H * 0.24), d - 0.4, 0.16, Math.min(2.6, H * 0.68));
        cyl(M.led, px, Math.min(0.5, H * 0.24) + Math.min(2.6, H * 0.68) - 0.18, d - 0.4, 0.165, 0.14);
      }
      break;
    }
    case 'rangoli-threshold': {
      // Flat medallion lying horizontally on the threshold slab.
      const d = clamp(D, Math.min(0.4, 0.12), Math.max(2.4, D));
      const slabH = Math.min(0.3, H * 0.14), r = Math.min(W * 0.42, d * 0.42), zc = d / 2;
      box(M.stone, 0, 0, 0, W, slabH, d); // threshold step it sits on
      const cols = [sat > 42 ? cHex : '#C2187A', '#E8A33D', '#3E7C3A', '#41618C', '#EFE9DC'];
      for (let i = 0; i < 5; i++) // concentric flat discs (horizontal)
        cyl(k.clay ? M.white : k.mat('stucco', cols[i]), cx, slabH + i * 0.012, zc, r * (1 - i * 0.17), 0.03);
      const petals = 12;
      for (let i = 0; i < petals; i++) {
        const a = (i / petals) * Math.PI * 2;
        cyl(k.clay ? M.white : k.mat('stucco', cols[i % cols.length]),
          cx + Math.cos(a) * r * 1.1, slabH, zc + Math.sin(a) * r * 1.1, r * 0.13, 0.035);
        sph(M.led, cx + Math.cos(a + 0.26) * r * 0.62, slabH + 0.07, zc + Math.sin(a + 0.26) * r * 0.62, 0.045);
      }
      cyl(M.accent, cx, slabH + 0.05, zc, r * 0.15, 0.04);
      for (const dx of [Math.max(0.3, cx - r * 1.45), Math.min(W - 0.3, cx + r * 1.45)]) { // diyas on stands
        const standH = Math.min(1.1, H * 0.42);
        cyl(M.stone, dx, slabH, zc, 0.07, standH);
        taper(k.mat('stucco', '#9C5A44'), dx, slabH + standH, zc, 0.15, 0.21, 0.12, 2);
        sph(M.led, dx, slabH + standH + 0.2, zc, 0.065);
      }
      break;
    }
    case 'overhanging-branch-frame': {
      const d = clamp(D, Math.min(0.8, 0.12), Math.max(2.6, D));
      const bark = matT('wood', '#4E3520', 1, H, { roughness: 0.95 });
      bar(bark, 0.05, H * 0.66, W * 0.42, H * 0.86, d * 0.5, 0.34, 0.34); // main limb
      bar(bark, W * 0.3, H * 0.82, W * 0.78, H * 0.9, d * 0.62, 0.22, 0.22);
      bar(bark, W * 0.55, H * 0.88, W - 0.08, H * 0.78, d * 0.55, 0.15, 0.15);
      bar(bark, W * 0.18, H * 0.84, W * 0.3, H * 0.62, d * 0.7, 0.13, 0.13); // drooping twig
      bar(bark, W * 0.72, H * 0.88, W * 0.86, H * 0.68, d * 0.75, 0.11, 0.11);
      const clusters: Array<[number, number, number]> = [
        [W * 0.14, H * 0.74, 0.3], [W * 0.42, H * 0.82, 0.36], [W * 0.72, H * 0.8, 0.32],
        [W * 0.9, H * 0.78, 0.26], [W * 0.3, H * 0.6, 0.2], [W * 0.84, H * 0.7, 0.2],
      ];
      clusters.forEach(([px, py, s], i) =>
        grn(px, py, d * (0.55 + (i % 3) * 0.14), W * s * 0.42, H * 0.11, i === 2, i * 23));
      for (let i = 0; i < 6; i++) // hanging seed pods / blossom
        sph(k.clay ? M.col2 : k.mat('stucco', '#E8B4C8'), W * (0.15 + R() * 0.75), H * (0.7 + R() * 0.18), d * 0.85, 0.09);
      break;
    }
    case 'neighbour-silhouettes': {
      // Flat backdrop skyline against the wall plane, muted + tiny lit windows.
      const sil = k.mat('stucco', shade(cHex, 0.62), { roughness: 1 });
      const sil2 = k.mat('stucco', shade(cHex, 0.48), { roughness: 1 });
      const s = new THREE.Shape();
      let x = 0; s.moveTo(0, 0);
      const roofs: Array<[number, number]> = [];
      while (x < W - 0.4) {
        const bw = Math.min(W - x, W * (0.14 + R() * 0.16)), bh = H * (0.42 + R() * 0.52);
        s.lineTo(x, bh); s.lineTo(x + bw * 0.5, bh + (R() > 0.55 ? H * 0.09 : 0)); s.lineTo(x + bw, bh);
        roofs.push([x + bw / 2, bh]);
        x += bw;
      }
      s.lineTo(W, 0); s.lineTo(0, 0);
      extr(sil, s, 0, 0, 0.03, 0.06);
      extr(sil2, s, 0, 0, 0.12, 0.05); // nearer, darker echo layer (in-box)
      for (const [rx, ry] of roofs) { // water tanks + antennae on rooftops
        if (R() > 0.45) cyl(M.dark, rx, ry, 0.16, 0.17, Math.max(0.05, Math.min(0.34, H - ry - 0.02)));
        if (R() > 0.6 && ry < H * 0.9) { const ah = Math.min(H * 0.16, H - ry - 0.02); cyl(M.dark, rx + 0.3, ry, 0.16, 0.025, ah); bar(M.dark, rx + 0.12, ry + ah * 0.8, rx + 0.48, ry + ah * 0.8, 0.16, 0.03, 0.03); }
      }
      const wins = clamp(Math.round(W * H / 7), 6, 42);
      for (let i = 0; i < wins; i++)
        box(R() > 0.45 ? M.led : M.shadow, R() * (W - 0.4) + 0.15, R() * H * 0.62 + 0.25, 0.19, 0.2, 0.28, 0.03, true);
      break;
    }
    case 'dappled-tree-shadow': {
      // Flat soft shadow patches on the wall plane — no geometry volume.
      const patch = k.mat('stucco', shade(cHex, 0.66), { roughness: 1 });
      const patch2 = k.mat('stucco', shade(cHex, 0.78), { roughness: 1 });
      const n = clamp(Math.round(W * H / 5), 8, 34);
      for (let i = 0; i < n; i++) {
        const pr = 0.28 + R() * Math.min(1.1, W * 0.14), px = pr + R() * Math.max(0.1, W - pr * 2), py = pr * 0.6 + R() * Math.max(0.1, H - pr * 1.2);
        const s = new THREE.Shape();
        s.absellipse(0, 0, pr, pr * (0.55 + R() * 0.4), 0, Math.PI * 2, false, R() * Math.PI);
        extr(i % 2 ? patch : patch2, s, px, py, 0.025 + (i % 3) * 0.008, 0.02);
      }
      bar(patch, 0.05, H * 0.95, W * 0.55, H * 0.72, 0.03, 0.3, 0.02); // branch shadow streaks
      bar(patch2, W * 0.4, H * 0.96, W * 0.95, H * 0.8, 0.03, 0.2, 0.02);
      break;
    }
    case 'scooter-silhouette': {
      const d = clamp(D, Math.min(0.7, 0.12), Math.max(1.6, D)), wr = Math.min(H * 0.2, W * 0.13);
      const body = k.mat('metal', cHex, { metalness: 0.65, roughness: 0.32 });
      for (const wx of [W * 0.16, W * 0.84]) {
        disc(M.tyre, wx, wr, d * 0.5, wr, 0.2);
        disc(M.chrome, wx, wr, d * 0.5 + 0.11, wr * 0.45, 0.05);
      }
      const s = new THREE.Shape(); // classic step-through profile
      s.moveTo(W * 0.08, wr * 0.9);
      s.quadraticCurveTo(W * 0.1, H * 0.52, W * 0.3, H * 0.56); // rear body
      s.lineTo(W * 0.52, H * 0.5);
      s.quadraticCurveTo(W * 0.62, H * 0.34, W * 0.72, H * 0.34); // floorboard dip
      s.quadraticCurveTo(W * 0.84, H * 0.4, W * 0.86, H * 0.86); // leg shield
      s.lineTo(W * 0.94, H * 0.84);
      s.quadraticCurveTo(W * 0.97, H * 0.42, W * 0.9, wr * 1.15);
      s.lineTo(W * 0.6, wr * 0.85); s.lineTo(W * 0.14, wr * 0.8); s.lineTo(W * 0.08, wr * 0.9);
      extr(body, s, 0, 0, d * 0.28, d * 0.44);
      box(M.dark, W * 0.2, H * 0.58, d * 0.3, W * 0.34, H * 0.1, d * 0.42); // seat
      box(M.chrome, W * 0.12, H * 0.52, d * 0.3, W * 0.1, 0.07, d * 0.42, true); // rear rack
      bar(M.chrome, W * 0.88, H * 0.84, W * 0.8, H * 0.97, d * 0.5, 0.07, 0.07); // steering column
      rodZ(M.dark, W * 0.79, H * 0.98, d * 0.5, 0.045, d * 0.85); // handlebar
      sph(M.chrome, W * 0.79, H * 0.98, d * 0.08, 0.09);
      sph(M.chrome, W * 0.79, H * 0.98, d * 0.92, 0.09);
      disc(M.led, W * 0.9, H * 0.88, d * 0.74, 0.14, 0.09); // headlamp
      bar(M.chrome, W * 0.8, H * 0.94, W * 0.72, H * 0.97, d * 0.86, 0.035, 0.035); // mirror stalk
      disc(M.chrome, W * 0.71, H * 0.97, d * 0.86, 0.1, 0.04);
      box(k.mat('stucco', '#A62B25'), W * 0.07, H * 0.44, d * 0.42, 0.08, 0.16, d * 0.2, true); // tail lamp
      bar(M.dark, W * 0.42, wr * 0.8, W * 0.36, 0.02, d * 0.55, 0.06, 0.06); // side stand
      break;
    }
    case 'open-casement-shutter': {
      const d = clamp(D, Math.min(0.5, 0.12), Math.max(1.6, D));
      box(M.dark, 0, 0, 0, W, H, 0.16); // outer frame
      // no opaque interior panel: see-through past the open sash
      box(M.glass, W * 0.52, 0.2, 0.16, W * 0.42, H - 0.4, 0.05, true); // fixed pane
      box(M.dark, W * 0.5, 0.1, 0.18, 0.1, H - 0.2, 0.1, true);
      // Open sash swung outward on its left hinge (subgroup rotated in plan).
      const sash = new THREE.Group();
      sash.position.set(b.x0 + 0.16, b.y0, b.baseZ + 0.18);
      sash.rotation.y = -0.85;
      g.add(sash);
      const sw = W * 0.34;
      k.box(sash, M.dark, 0, 0.16, 0, sw, 0.12, 0.09);
      k.box(sash, M.dark, 0, H - 0.28, 0, sw, 0.12, 0.09);
      k.box(sash, M.dark, 0, 0.16, 0, 0.12, H - 0.44, 0.09);
      k.box(sash, M.dark, sw - 0.12, 0.16, 0, 0.12, H - 0.44, 0.09);
      k.box(sash, M.glass, 0.12, 0.28, 0.02, sw - 0.24, H - 0.68, 0.04, true);
      k.box(sash, M.dark, 0.1, H * 0.5, 0.05, sw - 0.2, 0.08, 0.05, true);
      k.sphere(sash, M.chrome, sw - 0.06, H * 0.48, 0.14, 0.06); // handle
      box(M.stone, -0.1, -0.12, 0, W + 0.2, 0.14, d * 0.7); // sill
      trough(W * 0.55, -0.12, W * 0.4, 0.3, d * 0.55, 0.42, M.accentSoft, true);
      break;
    }
    case 'safety-grill-box': {
      const d = clamp(D, Math.min(0.9, 0.12), Math.max(2.4, D));
      box(M.dark, 0.05, 0.05, 0, W - 0.1, 0.12, 0.08, true); // window frame behind cage (see-through)
      box(M.dark, 0.05, H - 0.17, 0, W - 0.1, 0.12, 0.08, true);
      box(M.dark, 0.05, 0.05, 0, 0.12, H - 0.1, 0.08, true);
      box(M.dark, W - 0.17, 0.05, 0, 0.12, H - 0.1, 0.08, true);
      box(M.dark, -0.06, H - 0.16, -0.04, W + 0.12, 0.16, d + 0.1);
      box(M.dark, -0.06, 0, -0.04, W + 0.12, 0.16, d + 0.1);
      const grill = k.mat('metal', cHex, { metalness: 0.6, roughness: 0.4 });
      lat(grill, 0.05, 0.16, W - 0.1, H - 0.32, d - 0.12, 0.09, 'grid'); // front grill
      sideLat(grill, 0.07, 0.16, 0.06, d - 0.18, H - 0.32, 0.07, 'vbars'); // left side plane
      sideLat(grill, W, 0.16, 0.06, d - 0.18, H - 0.32, 0.07, 'vbars'); // right side plane
      for (const px of [0, W - 0.13]) box(M.dark, px, 0, d - 0.16, 0.13, H, 0.13);
      box(M.accent, W * 0.86, H * 0.48, d + 0.02, 0.09, 0.3, 0.06, true); // latch
      trough(W * 0.2, 0.16, W * 0.6, 0.3, d - 0.55, 0.4, M.dark, true); // planter on cage floor
      break;
    }
    case 'retractable-fabric-awning': {
      const d = clamp(D, Math.min(1.6, 0.12), Math.max(4.5, D)), drop = Math.min(H * 0.42, d * 0.42), topY = H * 0.92;
      rodX(M.dark, cx, topY, 0.18, 0.14, W); // roller tube
      box(M.mainDark, 0, topY - 0.05, 0, W, H - topY + 0.05, 0.14); // cassette housing
      const stripes = clamp(Math.round(W / 0.85), 3, 16);
      const slopeLen = Math.hypot(d, drop), ang = Math.atan2(drop, d);
      for (let i = 0; i < stripes; i++) // striped sloped fabric
        mesh(UNIT_SHARP_BOX, k.mat('stucco', i % 2 ? c2Hex : cHex, { roughness: 0.95 }),
          ((i + 0.5) * W) / stripes, topY - drop / 2, d / 2 + 0.15,
          W / stripes - 0.02, 0.05, slopeLen, ang);
      box(k.mat('stucco', c2Hex), 0, topY - drop - Math.min(0.55, H * 0.16), d + 0.08,
        W, Math.min(0.55, H * 0.16), 0.06); // valance
      for (let i = 0; i < stripes; i++)
        sph(k.mat('stucco', i % 2 ? cHex : c2Hex), ((i + 0.5) * W) / stripes,
          topY - drop - Math.min(0.55, H * 0.16), d + 0.11, W / stripes * 0.32);
      rodX(M.steel, cx, topY - drop, d + 0.1, 0.055, W); // front bar
      for (const ax of [W * 0.07, W * 0.93]) { // folding arms
        bar(M.steel, ax, topY - H * 0.34, ax, topY - drop * 0.55, d * 0.55, 0.06, 0.06);
        bar(M.steel, ax, topY - drop * 0.55, ax, topY - drop, d + 0.05, 0.06, 0.06);
        sph(M.dark, ax, topY - drop * 0.55, d * 0.55, 0.08);
      }
      box(M.glassDark, W * 0.12, 0, 0.02, W * 0.76, topY - drop - Math.min(0.55, H * 0.16), 0.07, true); // shaded opening
      break;
    }
    case 'shopfront-signboard': {
      const d = clamp(D, Math.min(0.8, 0.12), Math.max(2.6, D)), signH = Math.min(H * 0.24, 2.2);
      box(M.main, 0, H - signH, 0, W, signH, d * 0.55); // sign band (primary)
      box(M.led, 0, H - signH - 0.09, d * 0.3, W, 0.07, 0.08, true); // under-sign light
      lettering(W * 0.1, H - signH * 0.42, W * 0.62, 1, d * 0.56, M.accentSoft);
      disc(M.white, W * 0.86, H - signH / 2, d * 0.58, signH * 0.32, 0.07); // logo disc
      disc(M.accentSoft, W * 0.86, H - signH / 2, d * 0.63, signH * 0.2, 0.05);
      const shopH = H - signH - 0.1;
      box(M.glass, W * 0.04, 0.3, 0.14, W * 0.92, shopH - 0.3, 0.1); // storefront glazing
      box(M.mainDark, W * 0.1, 0.5, 0.02, W * 0.5, shopH * 0.55, 0.08); // display BEHIND glass
      box(M.led, W * 0.14, shopH * 0.82, 0.06, W * 0.42, 0.07, 0.05, true);
      const mull = clamp(Math.round(W / 2.2), 2, 10);
      for (let i = 0; i <= mull; i++)
        box(M.dark, W * 0.04 + (i * W * 0.92) / mull - 0.06, 0.3, 0.22, 0.12, shopH - 0.3, 0.12, true);
      box(M.dark, W * 0.04, shopH - 0.12, 0.2, W * 0.92, 0.14, 0.14, true);
      box(M.dark, W * 0.04, 0.16, 0.2, W * 0.92, 0.16, 0.14, true);
      box(M.glassDark, W * 0.68, 0.3, 0.15, W * 0.2, shopH - 0.42, 0.07, true); // entry door in glazing plane
      rodZ(M.chrome, W * 0.72, shopH * 0.48, 0.3, 0.04, 0.24);
      box(M.stone, -0.15, 0, 0, W + 0.3, 0.18, d); // threshold step
      trough(W * 0.05, 0.18, Math.min(2, W * 0.26), 0.44, d - 0.6, 0.52, M.dark, true);
      break;
    }
    case 'utility-louver-tower': {
      const d = clamp(D, Math.min(1.2, 0.12), Math.max(3.4, D));
      box(k.mat('metal', cHex, { metalness: 0.45, roughness: 0.5 }), 0, 0.16, 0, W, H - 0.42, d);
      box(M.concrete, -0.12, 0, -0.08, W + 0.24, 0.18, d + 0.18);
      box(M.dark, -0.14, H - 0.28, -0.1, W + 0.28, 0.22, d + 0.24); // cap
      taper(M.dark, cx, H - 0.06, d / 2, Math.min(W, d) * 0.3, 0.05, 0.3, 2); // vent cowl
      const rows = clamp(Math.round(H / 0.42), 5, 26);
      for (let i = 0; i < rows; i++) // angled louver slats on the face
        mesh(UNIT_SHARP_BOX, M.steel, cx, H * 0.14 + (i * H * 0.68) / rows, d + 0.05,
          W * 0.8, 0.05, 0.3, 0.7);
      box(M.dark, W * 0.06, H * 0.1, d, 0.09, H * 0.76, 0.07, true); // door seam
      box(M.dark, W * 0.94 - 0.09, H * 0.1, d, 0.09, H * 0.76, 0.07, true);
      disc(M.chrome, W * 0.86, H * 0.46, d + 0.08, 0.09, 0.07);
      box(M.accentSoft, W * 0.28, H * 0.88, d + 0.02, W * 0.44, Math.min(0.4, H * 0.06), 0.05, true); // ID plate
      lettering(W * 0.34, H * 0.88 + Math.min(0.4, H * 0.06) * 0.55, W * 0.32, 1, d + 0.06, M.white);
      cyl(M.steel, W * 0.9, H * 0.2, d * 0.4, 0.07, H * 0.55); // conduit
      break;
    }
    case 'glass-lift-tower': {
      const d = clamp(D, Math.min(1.8, 0.12), Math.max(4.5, D));
      // Primary colour routes to the tower frame (posts, bands, motor cap);
      // near-black only when unset. Glass keeps secondary/default tint.
      const frame = k.mat('metal', b.col || '#26292D', { metalness: 0.6, roughness: 0.45 });
      box(M.concrete, 0, 0, -0.08, W, 0.24, d + 0.18);
      box(M.glass, 0.16, 0.24, 0.16, W - 0.32, H - 0.85, d - 0.32); // glazed shaft
      for (const px of [0.05, W - 0.19]) for (const pz of [0.05, d - 0.19])
        box(frame, px, 0.2, pz, 0.14, H - 0.75, 0.14); // corner posts
      const bands = clamp(Math.round(H / 3.4), 2, 8);
      for (let i = 0; i <= bands; i++) // floor bands around shaft
        box(frame, 0.02, 0.24 + (i * (H - 0.95)) / bands, d - 0.1, W - 0.04, 0.13, 0.1, true);
      const cabY = H * 0.42, cabH = Math.min(3.4, H * 0.3);
      box(M.steel, W * 0.18, cabY, d * 0.2, W * 0.64, cabH, d * 0.6); // cabin
      box(M.glassDark, W * 0.24, cabY + cabH * 0.3, d * 0.8, W * 0.52, cabH * 0.55, 0.06, true);
      box(frame, cx - 0.04, cabY + cabH * 0.12, d * 0.82, 0.08, cabH * 0.76, 0.05, true); // door split
      box(M.led, W * 0.3, cabY + cabH - 0.14, d * 0.82, W * 0.4, 0.07, 0.05, true);
      cyl(M.dark, cx, cabY + cabH, d / 2, 0.045, H - cabY - cabH - 0.7); // hoist cable
      box(frame, 0, H - 0.62, -0.12, W, 0.5, d + 0.26); // motor room cap, inside width
      box(M.accentSoft, 0, H - 0.2, d + 0.1, W, 0.09, 0.06, true);
      box(M.led, cx - 0.3, H - 0.95, d + 0.02, 0.6, 0.16, 0.05, true); // floor indicator
      break;
    }
    case 'window-seat-box': {
      const d = clamp(D, Math.min(1.4, 0.12), Math.max(3.4, D));
      // Bracket zone + roof planter zone reserved INSIDE the box: brackets
      // used to hang below it and roof greenery grew ~0.47 ft above it.
      const baseY = clamp(H * 0.14, 0.34, 0.6), topY = H - clamp(H * 0.16, 0.55, 0.95);
      for (const bx of [W * 0.16, W * 0.84]) // stepped brackets under the box
        for (let i = 0; i < 3; i++)
          box(M.stone, bx - 0.13, (baseY * i) / 3, 0.08 + i * d * 0.2, 0.26, baseY / 3 + 0.02, d * (0.32 + i * 0.24));
      box(M.main, 0, baseY, -0.04, W, 0.2, d + 0.12); // seat deck slab
      box(M.col2, W * 0.1, baseY + 0.2, 0.24, W * 0.8, Math.min(0.42, H * 0.12), d - 0.55); // seat cushion
      for (let i = 0; i < 3; i++) // throw pillows
        box(i % 2 ? M.accentSoft : M.mainDark, W * (0.16 + i * 0.26),
          baseY + 0.55, 0.3, W * 0.2, Math.min(0.85, H * 0.22, Math.max(0.3, topY - baseY - 0.75)), 0.24);
      box(M.glass, 0.12, baseY + 0.2, d - 0.24, W - 0.24, topY - baseY - 0.2, 0.09); // front glass
      box(M.glass, 0.04, baseY + 0.2, 0.14, 0.08, topY - baseY - 0.2, d - 0.3, true); // side glass
      box(M.glass, W - 0.12, baseY + 0.2, 0.14, 0.08, topY - baseY - 0.2, d - 0.3, true);
      const mull = clamp(Math.round(W / 1.6), 2, 9);
      for (let i = 0; i <= mull; i++)
        box(M.dark, 0.12 + (i * (W - 0.24)) / mull - 0.05, baseY + 0.2, d - 0.18, 0.1, topY - baseY - 0.2, 0.1, true);
      box(M.dark, 0.1, topY - 0.42, d - 0.18, W - 0.2, 0.09, 0.09, true);
      const roofH = Math.min(0.3, H * 0.08);
      box(M.stone, 0, topY, -0.1, W, roofH, d + 0.24); // roof slab, inside width
      box(M.led, W * 0.18, topY - 0.12, d - 0.4, W * 0.64, 0.06, 0.07, true); // pelmet glow
      box(M.wood, W * 0.62, baseY + 0.62, d - 0.72, 0.55, 0.09, 0.4, true); // book on the seat
      box(M.accentSoft, W * 0.65, baseY + 0.71, d - 0.68, 0.46, 0.07, 0.34, true);
      // Roof trough sized so its foliage tops out at the element top;
      // skipped entirely when the reserved zone is too shallow for it.
      if (H - topY - roofH > 0.62)
        trough(W * 0.08, topY + roofH, W * 0.5, H - topY - roofH - 0.5, d - 0.7, 0.55, M.dark, true);
      break;
    }
    default: {
      // Unknown kind inside a handled category: honest framed panel with
      // accent band + led strip rather than a bare floating box.
      const d = clamp(D, Math.min(0.3, 0.12), Math.max(1.6, D));
      box(M.main, 0, 0, 0, W, H, d);
      box(M.col2, W * 0.08, H * 0.12, d, W * 0.84, H * 0.66, 0.06, true);
      box(M.accentSoft, 0, H * 0.86, d - 0.04, W, H * 0.08, 0.08, true);
      box(M.led, W * 0.2, H * 0.2, d + 0.05, W * 0.6, 0.06, 0.04, true);
      break;
    }
  }
  return true;
}
