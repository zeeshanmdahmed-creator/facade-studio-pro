import * as THREE from 'three';
import type { FacadeElement } from '../lib/elements';
import type { ArchSurfaceKind } from './ArchPbrFactory';

/** Shared kit passed from ArchStudioEngine (current Studio 3D) to the
 * per-category element design builders. Coordinates are feet; box() takes
 * min-corner x/y/z + w/h/d. baseZ = front wall face plane for this element. */
export interface OpeningRect { x0: number; y0: number; x1: number; y1: number }
export interface DesignKit {
  clay: boolean;
  /** Front window/door openings (feet, absolute) overlapping this element,
   * so cladding slabs/slats can cut around them instead of covering glass. */
  openings?: OpeningRect[];
  box: (parent: THREE.Object3D, mat: THREE.Material, x: number, y: number, z: number, w: number, h: number, d: number, sharp?: boolean) => void;
  cyl: (parent: THREE.Object3D, mat: THREE.Material, cx: number, yBot: number, cz: number, r: number, h: number) => void;
  sphere: (parent: THREE.Object3D, mat: THREE.Material, cx: number, cy: number, cz: number, r: number) => void;
  mat: (kind: ArchSurfaceKind, hex: string, opts?: { repeatX?: number; repeatY?: number; roughness?: number; metalness?: number }) => THREE.Material;
  /** LED material; optional hex honours e.g. parapet light colour. */
  led: (hex?: string) => THREE.Material;
  /** extruded shape in XY plane, depth along +z from z0 */
  extrude: (parent: THREE.Object3D, mat: THREE.Material, shape: THREE.Shape, x: number, y: number, z: number, depth: number) => void;
  /** bar between two XY points at depth z (thickness t, depth d), rotated in plane */
  bar: (parent: THREE.Object3D, mat: THREE.Material, x1: number, y1: number, x2: number, y2: number, z: number, t?: number, d?: number) => void;
}

export interface ElBox { x0: number; y0: number; w: number; h: number; baseZ: number; depth: number; kind: string; col: string; col2: string; accent: string;
  /** Wall colour behind this element (floor colour at element mid height),
   * so spandrels/reveals can match the wall instead of fixed cream. */
  wallHex?: string; }

export function elBox(el: FacadeElement, baseZ: number, depth: number, wallHex = ''): ElBox {
  const IN = 1 / 12;
  // Only empty/null/whitespace counts as unset — pure white #FFFFFF is a
  // real user colour and must be honoured, not swapped for a default.
  const clean = (c?: string | null) => (c && c.trim() ? c.trim() : '');
  return {
    x0: el.xInches * IN, y0: el.yInches * IN,
    w: Math.max(0.2, el.widthInches * IN), h: Math.max(0.2, el.heightInches * IN),
    baseZ, depth, kind: String(el.kind),
    col: clean(el.color), col2: clean(el.secondaryColor), accent: clean(el.accentColor),
    wallHex: clean(wallHex),
  };
}

/** Deterministic pseudo-random 0..1 from seed (stable greenery/stone layout). */
export function rnd(seed: number) {
  let a = seed >>> 0;
  return () => { a |= 0; a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}

export function shade(hex: string, f: number): string {
  const n = parseInt(hex.replace('#', ''), 16);
  if (Number.isNaN(n)) return hex;
  const c = (v: number) => Math.max(0, Math.min(255, Math.round(v * f)));
  return '#' + [c(n >> 16), c((n >> 8) & 255), c(n & 255)].map((v) => v.toString(16).padStart(2, '0')).join('');
}

/** Lush layered greenery: dark core + varied leaf clusters + highlights. */
export function greenery(k: DesignKit, g: THREE.Object3D, cx: number, cy: number, cz: number, rx: number, ry: number, seed: number, flowers = false) {
  const r = rnd(seed);
  const greens = ['#2E5B34', '#3E7C3A', '#558F43', '#74A855', '#8FBC6B'];
  const mats = greens.map((c) => k.mat('stucco', c, { roughness: 0.95 }));
  const n = Math.max(5, Math.min(16, Math.round(rx * 3)));
  for (let i = 0; i < n; i++) {
    const a = r() * Math.PI * 2, d = Math.sqrt(r());
    const px = cx + Math.cos(a) * d * rx, py = cy + (r() - 0.35) * ry, pz = cz + Math.sin(a) * d * rx * 0.55;
    k.sphere(g, mats[i % mats.length], px, py, pz, Math.max(0.16, rx * (0.32 + r() * 0.3)));
  }
  if (flowers && !k.clay) {
    const fm = k.mat('stucco', '#C94F7C', { roughness: 0.8 });
    for (let i = 0; i < Math.min(10, n); i++) k.sphere(g, fm, cx + (r() - 0.5) * rx * 1.7, cy + r() * ry * 0.7, cz + rx * 0.45, 0.09 + r() * 0.06);
  }
}

/** See-through perforated screen: frame + real lattice bars with air gaps. */
export function lattice(k: DesignKit, g: THREE.Object3D, b: ElBox, mat: THREE.Material, z: number, depth: number, pattern: 'diamond' | 'grid' | 'vbars' | 'hbars' | 'diag') {
  const { x0, y0, w, h } = b; const ft = Math.max(0.1, Math.min(0.26, Math.min(w, h) * 0.05));
  k.box(g, mat, x0, y0 + h - ft, z, w, ft, depth); k.box(g, mat, x0, y0, z, w, ft, depth);
  k.box(g, mat, x0, y0, z, ft, h, depth); k.box(g, mat, x0 + w - ft, y0, z, ft, h, depth);
  const ix = x0 + ft, iy = y0 + ft, iw = w - ft * 2, ih = h - ft * 2;
  if (pattern === 'vbars' || pattern === 'grid') {
    const n = Math.max(3, Math.min(40, Math.round(iw / 0.45)));
    for (let i = 0; i < n; i++) k.box(g, mat, ix + ((i + 0.5) * iw) / n - 0.04, iy, z + depth * 0.25, 0.08, ih, depth * 0.55, true);
  }
  if (pattern === 'hbars' || pattern === 'grid') {
    const n = Math.max(3, Math.min(40, Math.round(ih / 0.45)));
    for (let i = 0; i < n; i++) k.box(g, mat, ix, iy + ((i + 0.5) * ih) / n - 0.04, z + depth * 0.25, iw, 0.08, depth * 0.55, true);
  }
  if (pattern === 'diamond' || pattern === 'diag') {
    const cell = 0.85, cols = Math.max(1, Math.min(12, Math.round(iw / cell))), rows = Math.max(1, Math.min(16, Math.round(ih / cell)));
    const cw = iw / cols, ch = ih / rows;
    for (let rI = 0; rI < rows; rI++) for (let cI = 0; cI < cols; cI++) {
      const cx = ix + cI * cw, cy = iy + rI * ch;
      k.bar(g, mat, cx, cy + ch / 2, cx + cw / 2, cy + ch, z + depth * 0.3, 0.07, depth * 0.5);
      k.bar(g, mat, cx + cw / 2, cy + ch, cx + cw, cy + ch / 2, z + depth * 0.3, 0.07, depth * 0.5);
      k.bar(g, mat, cx + cw, cy + ch / 2, cx + cw / 2, cy, z + depth * 0.3, 0.07, depth * 0.5);
      k.bar(g, mat, cx + cw / 2, cy, cx, cy + ch / 2, z + depth * 0.3, 0.07, depth * 0.5);
    }
  }
}
