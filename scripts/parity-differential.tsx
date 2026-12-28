/**
 * v17.91 parity differential: for every library kind, render 2D (the real
 * canvas body renderer + DynamicOverlay, Premium OFF = base look) and
 * Studio 3D (real design builders + engine fallback, Premium OFF) under
 * two values of each user control and report which kinds do NOT respond.
 * Usage: npx tsx scripts/parity-differential.tsx [out.json]
 */
import * as THREE from 'three';
import { writeFileSync } from 'node:fs';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import {
  ELEMENT_CATEGORY_BY_KIND, ELEMENT_LIBRARY, supportsDivisionsKind,
  supportsRecessKind, type FacadeElement,
} from '../src/lib/elements';
import { elementDepthFt } from '../src/lib/elementSchema';
import { arrayCopies, getDynamicParams, getDynamicStates } from '../src/lib/dynamicProps';
import { buildParityOverlay } from '../src/engine3d/designParity';
import { renderUpgradedElementBody } from '../src/components/ElevationCanvas';
import { DynamicOverlay } from '../src/components/DynamicOverlay';
import { buildOpeningDesign, OPENING_KINDS_HANDLED } from '../src/engine3d/designOpenings';
import { buildSurfaceDesign, SURFACE_KINDS_HANDLED } from '../src/engine3d/designSurfaces';
import { buildExtraDesign, EXTRA_KINDS_HANDLED } from '../src/engine3d/designExtras';
import { elBox, type DesignKit } from '../src/engine3d/designKit';
import { withPremiumRenderOverride } from '../src/lib/premiumLook';

const BASE: FacadeElement = {
  id: 'parity', kind: 'window', label: 'x', isCustomLabel: false,
  xInches: 24, yInches: 36, widthInches: 96, heightInches: 96,
  color: '#B5793B', secondaryColor: '#334155', accentColor: '#C9A24B',
} as FacadeElement;

function sig2d(el: FacadeElement): string {
  const ew = el.widthInches * 2, eh = el.heightInches * 2;
  const body = renderUpgradedElementBody(
    el, 10, 10, ew, eh, 2, el.color, 'warm-marker' as never,
    true, undefined, true, undefined, undefined, undefined,
    el.recessDepthInches, false, false, 'parity', false,
  );
  const dyn = React.createElement(DynamicOverlay, { el, x: 10, y: 10, width: ew, height: eh });
  // Array copies are rendered by the canvas body path; DynamicOverlay no
  // longer draws dashed placeholders, so include the copy count marker the
  // canvas uses (data-array-copies) via the body signature itself.
  return renderToStaticMarkup(React.createElement('svg', null, body, dyn))
    .replace(/:r[0-9a-z]+:/g, ':R:').replace(/id="[^"]*"/g, 'id="I"')
    .replace(/url\(#[^)]*\)/g, 'url(#U)');
}

function sig3d(el: FacadeElement): { sig: string; prims: number; handled: boolean;
  bounds: { minX: number; maxX: number; minY: number; maxY: number; minZ: number; maxZ: number } } {
  const parts: string[] = [];
  let prims = 0;
  const bb = { minX: 1e9, maxX: -1e9, minY: 1e9, maxY: -1e9, minZ: 1e9, maxZ: -1e9 };
  const grow = (p: THREE.Object3D, x: number, y: number, z: number, w: number, h: number, d: number) => {
    p.updateWorldMatrix(true, false);
    for (const cx of [x, x + w]) for (const cy of [y, y + h]) for (const cz of [z, z + d]) {
      const v = new THREE.Vector3(cx, cy, cz).applyMatrix4(p.matrixWorld);
      bb.minX = Math.min(bb.minX, v.x); bb.maxX = Math.max(bb.maxX, v.x);
      bb.minY = Math.min(bb.minY, v.y); bb.maxY = Math.max(bb.maxY, v.y);
      bb.minZ = Math.min(bb.minZ, v.z); bb.maxZ = Math.max(bb.maxZ, v.z);
    }
  };
  const r2 = (n: number) => Math.round(n * 100) / 100;
  const matCache = new Map<string, THREE.MeshStandardMaterial>();
  const matFor = (key: string) => {
    if (!matCache.has(key)) { const m = new THREE.MeshStandardMaterial(); m.name = key; matCache.set(key, m); }
    return matCache.get(key)!;
  };
  const kit: DesignKit = {
    clay: false,
    box: (p, m, x, y, z, w, h, d) => { prims++; grow(p, x, y, z, w, h, d);
      parts.push(`B${m.name}|${r2(x)},${r2(y)},${r2(z)},${r2(w)},${r2(h)},${r2(d)}`); },
    cyl: (p, m, cx, yb, cz, r, hh) => { prims++; grow(p, cx - r, yb, cz - r, r * 2, hh, r * 2);
      parts.push(`C${m.name}|${r2(cx)},${r2(yb)},${r2(cz)},${r2(r)},${r2(hh)}`); },
    sphere: (p, m, cx, cy, cz, r) => { prims++; grow(p, cx - r, cy - r, cz - r, r * 2, r * 2, r * 2);
      parts.push(`S${m.name}|${r2(cx)},${r2(cy)},${r2(cz)},${r2(r)}`); },
    extrude: (p, m, sh, x, y, z, d) => { prims++;
      const pts = sh.getPoints(12);
      const xs = pts.map(q => q.x), ys = pts.map(q => q.y);
      grow(p, x + Math.min(...xs), y + Math.min(...ys), z,
        Math.max(...xs) - Math.min(...xs), Math.max(...ys) - Math.min(...ys), d);
      parts.push(`E${m.name}|${r2(x)},${r2(y)},${r2(z)},${r2(d)},${pts.map(q => `${r2(q.x)}:${r2(q.y)}`).join(';')}`); },
    bar: (p, m, x1, y1, x2, y2, z, t = 0.08, d = 0.12) => { prims++;
      grow(p, Math.min(x1, x2), Math.min(y1, y2), z, Math.abs(x2 - x1), Math.abs(y2 - y1) + t, d);
      parts.push(`R${m.name}|${r2(x1)},${r2(y1)},${r2(x2)},${r2(y2)},${r2(z)},${r2(t)},${r2(d)}`); },
    mat: (kind, hex, opts) => matFor(`${kind}|${String(hex).toUpperCase()}|${opts?.opacity ?? ''}|${opts?.libraryId ?? ''}`),
    led: (hex) => matFor(`led|${(hex ?? '').toUpperCase()}`),
  };
  const g = new THREE.Group();
  const cat = ELEMENT_CATEGORY_BY_KIND[el.kind];
  let handled = false;
  // Mirror ArchStudioEngine.buildElement/buildOne: array copies are real
  // shifted builds; parity overlay runs after the builder (Premium OFF).
  for (const copy of arrayCopies(el)) {
    const b = elBox(copy, 26, elementDepthFt(copy), '#F3EFE6');
    b.terraceY = 3; b.maxPlanDepth = 25; b.compoundZ = 38.6;
    b.bounds = { x0: 0, x1: 30, y0: 0, y1: 30 };
    const h1 = withPremiumRenderOverride(false, () =>
      buildOpeningDesign(kit, g, copy, b, cat) || buildSurfaceDesign(kit, g, copy, b, cat) ||
      buildExtraDesign(kit, g, copy, b, cat), true);
    if (!h1) kit.box(g, kit.mat('concrete', b.col || '#EAE4D8'), b.x0, b.y0, 26, b.w, b.h, Math.max(.18, b.depth));
    buildParityOverlay(kit, g, copy, b, cat);
    handled = handled || h1;
  }
  // Direct meshes (plants, profiles, fenestra): geometry type + transform + material colour
  g.traverse((o) => {
    const mesh = o as THREE.Mesh;
    if (!mesh.isMesh) return;
    prims++;
    o.updateWorldMatrix(true, false);
    const pos = new THREE.Vector3().setFromMatrixPosition(o.matrixWorld);
    const scl = new THREE.Vector3(); o.getWorldScale(scl);
    const mats = (Array.isArray(mesh.material) ? mesh.material : [mesh.material]) as THREE.MeshStandardMaterial[];
    const mname = mats.map(m => m.name || (m.color ? `#${m.color.getHexString()}` : '?')).join('+');
    parts.push(`M${mesh.geometry.type}|${mname}|${r2(pos.x)},${r2(pos.y)},${r2(pos.z)},${r2(scl.x)},${r2(scl.y)},${r2(scl.z)}`);
    try {
      const box3 = new THREE.Box3().setFromObject(o);
      if (Number.isFinite(box3.min.x)) {
        bb.minX = Math.min(bb.minX, box3.min.x); bb.maxX = Math.max(bb.maxX, box3.max.x);
        bb.minY = Math.min(bb.minY, box3.min.y); bb.maxY = Math.max(bb.maxY, box3.max.y);
        bb.minZ = Math.min(bb.minZ, box3.min.z); bb.maxZ = Math.max(bb.maxZ, box3.max.z);
      }
    } catch { /* ignore */ }
  });
  parts.sort();
  return { sig: parts.join('\n'), prims, handled, bounds: bb };
}

interface Control {
  id: string;
  offered: (el: FacadeElement) => boolean;
  a: Partial<FacadeElement>; b: Partial<FacadeElement>;
}
const CONTROLS: Control[] = [
  { id: 'recess', offered: el => supportsRecessKind(el.kind),
    a: { recessDepthInches: 0 }, b: { recessDepthInches: 48 } },
  { id: 'projection', offered: () => true,
    a: { projectionInches: 6 }, b: { projectionInches: 72 } },
  { id: 'primary', offered: () => true,
    a: { color: '#B5793B' }, b: { color: '#1D4ED8' } },
  { id: 'secondary', offered: () => true,
    a: { secondaryColor: '#334155' }, b: { secondaryColor: '#DC2626' } },
  { id: 'accent', offered: () => true,
    a: { accentColor: '#C9A24B' }, b: { accentColor: '#059669' } },
  { id: 'divisions', offered: el => supportsDivisionsKind(el.kind),
    a: { divisions: 1 }, b: { divisions: 5 } },
  { id: 'materialFinish', offered: () => true,
    a: { materialFinish: undefined }, b: { materialFinish: 'exposed-brick' as never } },
  { id: 'dynamicState', offered: () => true,
    a: {}, b: {} }, // filled per-kind below (first -> second state)
  { id: 'dynamicArray', offered: () => true,
    a: { dynamicArray: 1 }, b: { dynamicArray: 3 } },
  { id: 'dynamicParams', offered: () => true,
    a: {}, b: {} }, // per-kind: density/openness/lit/detail low -> high
];

const results: Record<string, { offered: number; dead2d: string[]; dead3d: string[];
  respond2dNotOffered: string[]; respond3dNotOffered: string[] }> = {};
const boundsReport: Record<string, unknown>[] = [];
const handledLists = [...OPENING_KINDS_HANDLED, ...SURFACE_KINDS_HANDLED, ...EXTRA_KINDS_HANDLED];
const dupHandled = handledLists.filter((k, i) => handledLists.indexOf(k) !== i);
const libKinds = ELEMENT_LIBRARY.map(d => d.kind);
const dupLib = libKinds.filter((k, i) => libKinds.indexOf(k) !== i);
const unhandled = libKinds.filter(k => !handledLists.includes(k));

for (const ctl of CONTROLS) {
  results[ctl.id] = { offered: 0, dead2d: [], dead3d: [], respond2dNotOffered: [], respond3dNotOffered: [] };
}

for (const def of ELEMENT_LIBRARY) {
  const widthInches = def.defaultWidthInches === 'full' ? 144 : Math.max(72, def.defaultWidthInches);
  const heightInches = Math.max(72, def.defaultHeightInches);
  const base: FacadeElement = { ...BASE, kind: def.kind, widthInches, heightInches };
  // bounds at default size (audit size, not inflated)
  const auditEl: FacadeElement = { ...BASE, kind: def.kind,
    widthInches: def.defaultWidthInches === 'full' ? 144 : def.defaultWidthInches,
    heightInches: def.defaultHeightInches, divisions: 2 };
  const ab = sig3d(auditEl);
  boundsReport.push({ kind: def.kind, category: ELEMENT_CATEGORY_BY_KIND[def.kind],
    wFt: auditEl.widthInches / 12, hFt: auditEl.heightInches / 12, prims: ab.prims,
    handled: ab.handled,
    overflow: {
      left: +(2 - ab.bounds.minX).toFixed(2), right: +(ab.bounds.maxX - (2 + auditEl.widthInches / 12)).toFixed(2),
      below: +(3 - ab.bounds.minY).toFixed(2), above: +(ab.bounds.maxY - (3 + auditEl.heightInches / 12)).toFixed(2),
      front: +(ab.bounds.maxZ - 26).toFixed(2), behind: +(26 - ab.bounds.minZ).toFixed(2),
      fillW: +(((ab.bounds.maxX - ab.bounds.minX) / (auditEl.widthInches / 12)) || 0).toFixed(2),
      fillH: +(((ab.bounds.maxY - ab.bounds.minY) / (auditEl.heightInches / 12)) || 0).toFixed(2),
    } });

  for (const ctl of CONTROLS) {
    let pa = ctl.a, pb = ctl.b;
    if (ctl.id === 'dynamicState') {
      const st = getDynamicStates(def.kind);
      pa = { dynamicState: st[0] }; pb = { dynamicState: st[1] };
    }
    if (ctl.id === 'dynamicParams') {
      const defs = getDynamicParams(def.kind).filter(d => !['divisions', 'recess', 'depth'].includes(d.id));
      pa = { dynamicParams: Object.fromEntries(defs.map(d => [d.id, d.min])) };
      pb = { dynamicParams: Object.fromEntries(defs.map(d => [d.id, d.max])) };
    }
    const elA = { ...base, ...pa } as FacadeElement;
    const elB = { ...base, ...pb } as FacadeElement;
    const offered = ctl.offered(base);
    if (offered) results[ctl.id].offered++;
    let r2d = false, r3d = false;
    try { r2d = sig2d(elA) !== sig2d(elB); } catch (e) { console.error('2D ERR', def.kind, ctl.id, String(e).slice(0, 200)); }
    try { r3d = sig3d(elA).sig !== sig3d(elB).sig; } catch (e) { console.error('3D ERR', def.kind, ctl.id, String(e).slice(0, 200)); }
    if (offered && !r2d) results[ctl.id].dead2d.push(def.kind);
    if (offered && !r3d) results[ctl.id].dead3d.push(def.kind);
    if (!offered && r2d) results[ctl.id].respond2dNotOffered.push(def.kind);
    if (!offered && r3d) results[ctl.id].respond3dNotOffered.push(def.kind);
  }
}

const summary = {
  kinds: ELEMENT_LIBRARY.length,
  dupHandled, dupLib, unhandled,
  controls: Object.fromEntries(Object.entries(results).map(([k, v]) => [k, {
    offered: v.offered, dead2d: v.dead2d.length, dead3d: v.dead3d.length,
    respond2dNotOffered: v.respond2dNotOffered.length,
    respond3dNotOffered: v.respond3dNotOffered.length,
  }])),
};
console.log(JSON.stringify(summary, null, 2));
for (const [k, v] of Object.entries(results)) {
  if (v.dead2d.length) console.log(`${k} DEAD2D (${v.dead2d.length}): ${v.dead2d.join(',')}`);
  if (v.dead3d.length) console.log(`${k} DEAD3D (${v.dead3d.length}): ${v.dead3d.join(',')}`);
  if (v.respond3dNotOffered.length) console.log(`${k} 3D-RESPONDS-NOT-OFFERED (${v.respond3dNotOffered.length}): ${v.respond3dNotOffered.join(',')}`);
  if (v.respond2dNotOffered.length) console.log(`${k} 2D-RESPONDS-NOT-OFFERED (${v.respond2dNotOffered.length}): ${v.respond2dNotOffered.join(',')}`);
}
const out = process.argv[2];
if (out) writeFileSync(out, JSON.stringify({ summary, results, boundsReport }, null, 2));
