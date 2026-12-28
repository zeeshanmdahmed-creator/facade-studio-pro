import * as THREE from 'three';
import type { FacadeElement } from '../lib/elements';
import type { DesignKit, ElBox } from './designKit';

/**
 * Studio 3D boss-grammar elements (v17.75): X-beam washer, Voronoi CNC
 * jali, circle-cutout pilaster, slotted ladder pier, 4-square niche +
 * 3-bar parapet, T-post dark-glass rail, scalloped twin-arch fascia,
 * checkered ramp + steps. Real extruded holes (see-through, no backing),
 * counts driven by the same dynamic density as 2D. Feet; b.baseZ is the
 * front wall face, +z outward. Original parametric geometry.
 */
export const BOSS_KINDS = [
  'x-beam-wall-washer', 'voronoi-cnc-jali', 'circle-cutout-pilaster',
  'slotted-ladder-pier', 'niche-bar-parapet', 't-post-glass-rail',
  'scalloped-twin-arch-fascia', 'checkered-ramp-steps',
] as const;

const DEFAULTS: Record<string, number> = {
  'x-beam-wall-washer': 8, 'voronoi-cnc-jali': 5, 'circle-cutout-pilaster': 5,
  'slotted-ladder-pier': 8, 'niche-bar-parapet': 4, 't-post-glass-rail': 8,
  'scalloped-twin-arch-fascia': 2, 'checkered-ramp-steps': 6,
};

export function buildBossDesign(
  k: DesignKit, g: THREE.Group, el: FacadeElement, b: ElBox,
): boolean {
  const kind = String(el.kind);
  if (!(BOSS_KINDS as readonly string[]).includes(kind)) return false;
  const { x0, y0, w, h } = b;
  // v17.91 projection parity: boss kinds never read b.depth, so push-pull
  // did nothing. Explicit projection moves the whole piece off the wall.
  const D = b.baseZ + (el.projectionInches !== undefined
    ? Math.max(0, Math.min(8, el.projectionInches / 12)) : 0);
  const density = Math.max(1, Math.round(el.dynamicParams?.density ?? DEFAULTS[kind] ?? 8));
  const bodyHex = b.col || '#F4EFE4';
  const secHex = b.col2 || '#2B2620';
  const accHex = b.accent || '#B5895E';
  const body = k.mat('stucco', bodyHex, { roughness: 0.85 });
  const trim = k.mat('metal', accHex, { roughness: 0.55, metalness: 0.35 });
  const rnd = (i: number) => { const v = Math.sin(i * 127.1 + 311.7) * 43758.5453; return v - Math.floor(v); };

  if (kind === 'x-beam-wall-washer') {
    const fixture = k.mat('metal', bodyHex, { roughness: 0.45, metalness: 0.55 });
    const beam = k.mat('glass', secHex, { opacity: 0.32, roughness: 1 });
    const cx = x0 + w / 2, cy = y0 + h / 2;
    const reach = Math.min(1, density / 10);
    for (const [sx, sy] of [[-1, -1], [1, -1], [-1, 1], [1, 1]] as const) {
      const ex = cx + sx * (w / 2) * reach, ey = cy + sy * (h / 2) * reach;
      const spread = Math.min(w, h) * 0.15;
      const shape = new THREE.Shape();
      shape.moveTo(cx - x0, cy - y0);
      shape.lineTo(ex - x0 - sy * spread, ey - y0 + sx * spread * 0.4);
      shape.lineTo(ex - x0 + sy * spread, ey - y0 - sx * spread * 0.4);
      shape.closePath();
      k.extrude(g, beam, shape, x0, y0, D + 0.04, 0.03);
    }
    k.box(g, fixture, cx - 0.14, cy - 0.42, D + 0.05, 0.28, 0.84, 0.34);
    k.box(g, k.led(secHex), cx - 0.08, cy - 0.3, D + 0.39, 0.16, 0.6, 0.05, true);
    return true;
  }

  if (kind === 'voronoi-cnc-jali') {
    // v17.83 true plate web: ONE extruded sheet, irregular voronoi holes
    // punched through (see-through, inner reveals) instead of separate
    // rings floating over gaps. Fewer meshes, reads as CNC-cut plate.
    const cols = Math.max(2, Math.min(10, density));
    const rows = Math.max(2, Math.min(14, Math.round((cols * h) / Math.max(0.1, w))));
    const shape = new THREE.Shape();
    shape.moveTo(0, 0); shape.lineTo(w, 0); shape.lineTo(w, h); shape.lineTo(0, h); shape.closePath();
    for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) {
      const i = r * cols + c;
      const cx = ((c + 0.5) * w) / cols, cy = ((r + 0.5) * h) / rows;
      const rx = (w / cols) * (0.34 + rnd(i + 3) * 0.1);
      const ry = (h / rows) * (0.34 + rnd(i + 7) * 0.1);
      const pts: [number, number][] = [];
      for (let j = 0; j < 7; j++) {
        const a = (j / 7) * Math.PI * 2 + rnd(i * 9 + j) * 0.45;
        const rr = 0.82 + rnd(i * 13 + j + 40) * 0.3;
        pts.push([cx + Math.cos(a) * rx * rr, cy + Math.sin(a) * ry * rr]);
      }
      shape.holes.push(new THREE.Path(pts.map(([px, py]) => new THREE.Vector2(px, py)).reverse()));
    }
    k.extrude(g, body, shape, x0, y0, D + 0.08, 0.26);
    k.box(g, trim, x0 - 0.06, y0 + h - 0.14, D + 0.02, w + 0.12, 0.16, 0.4);
    k.box(g, trim, x0 - 0.06, y0 - 0.02, D + 0.02, w + 0.12, 0.16, 0.4);
    k.box(g, trim, x0 - 0.06, y0, D + 0.02, 0.16, h, 0.4);
    k.box(g, trim, x0 + w - 0.1, y0, D + 0.02, 0.16, h, 0.4);
    return true;
  }

  if (kind === 'circle-cutout-pilaster' || kind === 'slotted-ladder-pier' || kind === 'niche-bar-parapet') {
    const shape = new THREE.Shape();
    shape.moveTo(0, 0); shape.lineTo(w, 0); shape.lineTo(w, h); shape.lineTo(0, h); shape.closePath();
    const count = Math.max(1, Math.min(16, density));
    if (kind === 'niche-bar-parapet') {
      const copeH = Math.min(0.34, h * 0.12), barZone = h * 0.34;
      const nicheH = h - copeH - barZone;
      for (let i = 0; i < count; i++) {
        const seg = w / count, s = Math.min(seg * 0.52, nicheH * 0.62);
        const sx = seg * i + (seg - s) / 2, sy = (nicheH - s) / 2;
        const hole = new THREE.Path();
        hole.moveTo(sx, sy); hole.lineTo(sx + s, sy); hole.lineTo(sx + s, sy + s); hole.lineTo(sx, sy + s); hole.closePath();
        shape.holes.push(hole);
      }
      k.extrude(g, body, shape, x0, y0, D + 0.04, 0.62);
      const barMat = k.mat('metal', secHex, { roughness: 0.4, metalness: 0.65 });
      for (const f of [0.22, 0.5, 0.78]) {
        k.bar(g, barMat, x0 + 0.08, y0 + nicheH + barZone * f, x0 + w - 0.08, y0 + nicheH + barZone * f, D + 0.3, 0.09, 0.09);
      }
      k.box(g, trim, x0 - 0.08, y0 + h - copeH, D, w + 0.16, copeH, 0.78);
      return true;
    }
    const capH = Math.min(0.42, h * 0.05);
    const innerH = h - capH * 2;
    for (let i = 0; i < count; i++) {
      const cy = capH + ((i + 0.5) * innerH) / count;
      if (kind === 'circle-cutout-pilaster') {
        const r = Math.min(w * 0.3, (innerH / count) * 0.36);
        const hole = new THREE.Path();
        hole.absarc(w / 2, cy, r, 0, Math.PI * 2, true);
        shape.holes.push(hole);
      } else {
        const swd = w * 0.58, sh = Math.min((innerH / count) * 0.42, 0.42);
        const sx = (w - swd) / 2, sy = cy - sh / 2;
        const hole = new THREE.Path();
        hole.moveTo(sx, sy); hole.lineTo(sx + swd, sy); hole.lineTo(sx + swd, sy + sh); hole.lineTo(sx, sy + sh); hole.closePath();
        shape.holes.push(hole);
      }
    }
    k.extrude(g, body, shape, x0, y0, D + 0.04, 0.66);
    k.box(g, trim, x0 - 0.07, y0 + h - capH, D, w + 0.14, capH, 0.8);
    k.box(g, trim, x0 - 0.07, y0, D, w + 0.14, capH, 0.8);
    return true;
  }

  if (kind === 't-post-glass-rail') {
    const glass = k.mat('glass', secHex, { opacity: 0.8, roughness: 0.08, metalness: 0.05 });
    const railH = Math.min(0.3, h * 0.1), upH = h * 0.16;
    k.box(g, glass, x0 + 0.05, y0 + upH, D + 0.18, w - 0.1, h - railH - upH, 0.07, true);
    const postW = Math.min(w * 0.3, Math.max(0.3, density * 0.075));
    k.box(g, body, x0 + (w - postW) / 2, y0 + upH, D + 0.08, postW, h - upH, 0.5);
    k.box(g, body, x0 + (w - postW * 2.1) / 2, y0 + h - railH * 1.15, D + 0.04, postW * 2.1, railH * 1.15, 0.58);
    k.box(g, k.mat('metal', accHex, { roughness: 0.4, metalness: 0.65 }), x0, y0 + h - railH, D + 0.1, w, railH, 0.24);
    k.box(g, body, x0, y0, D + 0.04, w, upH, 0.52);
    return true;
  }

  if (kind === 'scalloped-twin-arch-fascia') {
    const count = Math.max(1, Math.min(6, density));
    const seg = w / count, r = Math.min(seg / 2, h * 0.72);
    const shape = new THREE.Shape();
    shape.moveTo(0, h); shape.lineTo(w, h); shape.lineTo(w, 0);
    for (let i = count - 1; i >= 0; i--) {
      const cx = seg * (i + 0.5);
      shape.lineTo(cx + r, 0);
      shape.absarc(cx, 0, r, 0, Math.PI, false);
      shape.lineTo(seg * i, 0);
    }
    shape.closePath();
    k.extrude(g, k.mat('wood', secHex, { roughness: 0.8 }), shape, x0, y0 - 0.07, D - 0.34, 0.3);
    k.extrude(g, body, shape, x0, y0, D + 0.02, 0.72);
    for (let i = 0; i < count; i++) {
      const cx = x0 + seg * (i + 0.5);
      k.cyl(g, k.mat('metal', '#2B2620', { roughness: 0.5, metalness: 0.5 }), cx, y0 + r * 0.45, D + 0.42, 0.025, r * 0.85);
      k.sphere(g, k.led(accHex), cx, y0 + r * 0.42, D + 0.42, 0.13);
    }
    return true;
  }

  // checkered-ramp-steps
  const rampW = w * 0.72, depth = 5.5;
  const cols = Math.max(2, Math.min(16, density)), rows = 4;
  const angle = Math.atan2(h, depth);
  const slopeLen = Math.hypot(h, depth);
  const light = k.mat('paving', bodyHex, { roughness: 0.75 });
  const darkM = k.mat('paving', secHex, { roughness: 0.75 });
  const tile = (m: THREE.Material, cx: number, cy: number, cz: number, tw: number, tl: number) => {
    const mesh = new THREE.Mesh(new THREE.BoxGeometry(tw, 0.12, tl), m);
    mesh.position.set(cx, cy, cz);
    mesh.rotation.x = angle;
    mesh.castShadow = false; mesh.receiveShadow = true;
    g.add(mesh);
  };
  for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) {
    const t = (r + 0.5) / rows;
    tile((r + c) % 2 ? darkM : light,
      x0 + ((c + 0.5) * rampW) / cols, y0 + h * (1 - t), D + depth * t,
      rampW / cols - 0.02, slopeLen / rows - 0.02);
  }
  for (const sx of [x0, x0 + rampW]) {
    const kerb = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.3, slopeLen), trim);
    kerb.position.set(sx, y0 + h / 2, D + depth / 2);
    kerb.rotation.x = angle;
    kerb.castShadow = true; kerb.receiveShadow = true;
    g.add(kerb);
  }
  for (let i = 0; i < 3; i++) {
    const sh = (h / 3) * (i + 1);
    k.box(g, i % 2 ? darkM : light, x0 + rampW + 0.06, y0,
      D + depth - (i + 1) * (depth / 3), w * 0.28 - 0.12, Math.max(0.18, sh), depth / 3);
  }
  return true;
}
