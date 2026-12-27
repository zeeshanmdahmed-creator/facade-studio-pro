import * as THREE from 'three';
import type { FacadeElement } from '../lib/elements';
import {
  UNIT_BEVEL_BOX, UNIT_CYLINDER, UNIT_SHARP_BOX, UNIT_SPHERE,
  type ArchSurfaceKind,
} from './ArchPbrFactory';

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
  mat: (kind: ArchSurfaceKind, hex: string, opts?: { repeatX?: number; repeatY?: number; roughness?: number; metalness?: number; libraryId?: string; opacity?: number }) => THREE.Material;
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

/** Fine grass/leaf blades (v17.64): thin tapered-look leaning blades +
 *  flat leaf pads, NO spheres — planter/terrace greenery reads as the
 *  fine grass in the 2D elevation, not cartoon green balls. Blades are
 *  opaque PBR sharp boxes, so designKit auto-batching instances them
 *  and GLB export carries them as ordinary coloured geometry. */
export function grassTuft(k: DesignKit, g: THREE.Object3D, cx: number, baseY: number, cz: number,
  rx: number, height: number, seed: number, flowers = false, baseHex = '#3E7C3A') {
  const r = rnd(seed);
  const greens = [shade(baseHex, 0.5), shade(baseHex, 0.75), baseHex, shade(baseHex, 1.12), shade(baseHex, 1.28)];
  const mats = greens.map((c) => k.mat('stucco', c, { roughness: 0.95 }));
  // dark soil/shadow core: very flat, never a ball
  const core = new THREE.Mesh(UNIT_SPHERE, mats[0]);
  core.scale.set(Math.max(0.1, rx * 0.92), Math.max(0.04, height * 0.1), Math.max(0.08, rx * 0.5));
  core.position.set(cx, baseY + height * 0.05, cz);
  core.castShadow = false; core.receiveShadow = true; g.add(core);
  const n = Math.max(14, Math.min(46, Math.round(rx * 34))); // v17.79 iPad density: lush, ~35% fewer blades
  for (let i = 0; i < n; i++) {
    const a = r() * Math.PI * 2, d = Math.sqrt(r());
    const bx = cx + Math.cos(a) * d * rx * 0.92;
    const bz = cz + Math.sin(a) * d * rx * 0.48;
    const bh = height * (0.55 + r() * 0.75) * (1 - d * 0.25);
    const blade = new THREE.Mesh(UNIT_SHARP_BOX, mats[1 + (i % 4)]);
    blade.scale.set(0.028 + r() * 0.02, bh, 0.014);
    blade.position.set(bx, baseY + bh / 2, bz);
    blade.rotation.set((r() - 0.5) * 0.55, r() * Math.PI, (r() - 0.5) * 0.7);
    blade.castShadow = false; blade.receiveShadow = true; g.add(blade);
  }
  // a few broader flat leaf pads among the blades for body
  const pads = Math.max(3, Math.min(10, Math.round(rx * 5)));
  for (let i = 0; i < pads; i++) {
    const pw = Math.max(0.12, rx * (0.24 + r() * 0.2));
    const pad = new THREE.Mesh(UNIT_SPHERE, mats[2 + (i % 3)]);
    pad.scale.set(pw, pw * 0.16, pw * 0.5);
    pad.position.set(cx + (r() - 0.5) * rx * 1.5, baseY + height * (0.3 + r() * 0.45), cz + (r() - 0.5) * rx * 0.6);
    pad.rotation.set(-0.4 - r() * 0.6, r() * Math.PI, (r() - 0.5) * 1.0);
    pad.castShadow = false; pad.receiveShadow = true; g.add(pad);
  }
  if (flowers && !k.clay) {
    const fm = k.mat('stucco', '#C94F7C', { roughness: 0.8 });
    for (let i = 0; i < Math.min(8, n / 4); i++)
      k.sphere(g, fm, cx + (r() - 0.5) * rx * 1.6, baseY + height * (0.55 + r() * 0.4), cz + rx * 0.42, 0.045 + r() * 0.03);
  }
}

/** Lush layered greenery — fine blades (see grassTuft), cy = centre. */
export function greenery(k: DesignKit, g: THREE.Object3D, cx: number, cy: number, cz: number, rx: number, ry: number, seed: number, flowers = false) {
  grassTuft(k, g, cx, cy - ry * 0.75, cz, rx, ry * 1.9, seed, flowers);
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

/* ------------------------------------------------------------------ *
 * Auto-batching (audit C12: no instancing/merging in Studio 3D, up to
 * ~2,504 element meshes + ~1,890 shadow casters in 4-side presets).
 *
 * Why interception: the DesignKit implementation lives in
 * ArchStudioEngine.kit(), builders also add direct meshes, and there is
 * no group-finalize hook — so the only transparent batching point that
 * needs no builder/engine changes is Object3D.add itself. The patch is
 * narrowly scoped so nothing outside Studio 3D can be affected: a mesh
 * is queued only if it uses one of the four shared UNIT geometries
 * (imported solely by engine3d) AND an opaque ArchPbrFactory material.
 * Everything else — fenestra shader panes, glass/transparent, LED
 * strips (animated intensity), extrudes, torus/poly/HEMI/OCT geometry,
 * named/userData/child-bearing/invisible meshes, all of old 3D — goes
 * through the original add() untouched.
 *
 * Queued meshes flush on a microtask (after the synchronous scene
 * build, before the next RAF render): per parent + geometry + material
 * + shadow flags, buckets of >=2 become one InstancedMesh carrying each
 * mesh's exact local matrix; singletons are added back as the original
 * mesh. Transforms are read at flush time, so post-add mutation during
 * the build is honoured, and eligibility is re-checked then too.
 * Instancing (not merged geometry) keeps the shared unit geometry
 * resident once instead of duplicating e.g. the 900-vertex bevel box
 * per copy; three r187's defaultnormal_vertex divides by the squared
 * instance column lengths, so non-uniform instance scale shades with
 * exact inverse-transpose normals, identical to the plain meshes.
 * Opaque-only batching means draw order cannot change the image.
 *
 * Dispose: clearGroup() traverses (disposing InstancedMesh buffers,
 * skipping shared geometries) then calls clear(); the patched clear()
 * also cancels still-queued meshes in the cleared subtree so a rebuild
 * in the same tick can never flush stale geometry into the reused
 * building/context groups. remove() cancels a directly-removed queued
 * mesh and frees batch buffers in the removed subtree (re-adding later
 * simply re-uploads). flushDesignBatch() is exported so the engine can
 * force a flush before a synchronous render/snapshot if it ever needs
 * one; normally the microtask runs first.
 * ------------------------------------------------------------------ */

export interface DesignBatchStats {
  /** Meshes taken off the queue by this flush (or cumulatively). */
  queued: number;
  /** Draws those meshes would have cost unbatched. */
  meshesBefore: number;
  /** Draws after batching (instanced groups + restored originals). */
  meshesAfter: number;
  instancedGroups: number;
  /** Original meshes absorbed into InstancedMeshes. */
  instancedMeshes: number;
  /** Meshes added back unchanged (singleton buckets / re-check fails). */
  restored: number;
  /** Queued meshes dropped by clear()/remove() before flushing. */
  cancelled: number;
}

const BATCH_MIN = 2;
const BATCH_GEOS = new Set<THREE.BufferGeometry>([
  UNIT_BEVEL_BOX, UNIT_SHARP_BOX, UNIT_CYLINDER, UNIT_SPHERE,
]);

interface BatchEntry { parent: THREE.Object3D; mesh: THREE.Mesh }

let batchQueue: BatchEntry[] = [];
const batchQueued = new Set<THREE.Mesh>();
let batchScheduled = false;
let batchFlushing = false;
let batchWarned = false;
const batchTotals: DesignBatchStats = {
  queued: 0, meshesBefore: 0, meshesAfter: 0,
  instancedGroups: 0, instancedMeshes: 0, restored: 0, cancelled: 0,
};

function batchWarn(err: unknown) {
  if (batchWarned) return;
  batchWarned = true;
  console.warn('[designKit] auto-batch fell back to plain meshes:', err);
}

function isBatchable(obj: THREE.Object3D): obj is THREE.Mesh {
  const mesh = obj as THREE.Mesh;
  if (!mesh.isMesh || (mesh as THREE.InstancedMesh).isInstancedMesh) return false;
  if (!BATCH_GEOS.has(mesh.geometry)) return false;
  const mat = mesh.material as THREE.Material;
  if (!mat || Array.isArray(mat)) return false;
  // Studio factory materials only; LED strips stay individual (live
  // emissiveIntensity), glass/transparent keep per-object sorting.
  if (mat.userData?.__archPbr !== true || mat.userData?.__archLed) return false;
  if (mat.transparent || mat.alphaTest > 0 || mat.vertexColors
    || !mat.depthWrite || mat.blending !== THREE.NormalBlending) return false;
  const emissive = (mat as THREE.MeshStandardMaterial).emissive;
  if (emissive && emissive.getHex() !== 0) return false;
  if (!mesh.visible || mesh.children.length > 0 || mesh.name
    || Object.keys(mesh.userData).length > 0) return false;
  if (mesh.renderOrder !== 0 || mesh.layers.mask !== 1
    || !mesh.frustumCulled || !mesh.matrixAutoUpdate) return false;
  const { position: p, scale: s, quaternion: q } = mesh;
  // Positive finite scale only (also rejects NaN): mirrored/degenerate
  // meshes keep their exact original winding and shading path.
  if (!(s.x > 0 && s.y > 0 && s.z > 0)) return false;
  return Number.isFinite(p.x + p.y + p.z + s.x + s.y + s.z
    + q.x + q.y + q.z + q.w);
}

const batchProto = THREE.Object3D.prototype;
const batchOriginalAdd = batchProto.add;
const batchOriginalRemove = batchProto.remove;
const batchOriginalClear = batchProto.clear;

function cancelQueued(pred: (e: BatchEntry) => boolean) {
  let n = 0;
  batchQueue = batchQueue.filter((e) => {
    if (!pred(e)) return true;
    batchQueued.delete(e.mesh);
    n += 1;
    return false;
  });
  batchTotals.cancelled += n;
}

function isSelfOrDescendant(obj: THREE.Object3D, ancestor: THREE.Object3D): boolean {
  for (let o: THREE.Object3D | null = obj; o; o = o.parent) {
    if (o === ancestor) return true;
  }
  return false;
}

function disposeBatchIn(root: THREE.Object3D) {
  root.traverse((o) => {
    const im = o as THREE.InstancedMesh;
    if (im.isInstancedMesh && im.userData?.__designBatch) im.dispose();
  });
}

function scheduleBatchFlush() {
  if (batchScheduled || batchFlushing) return;
  batchScheduled = true;
  queueMicrotask(() => {
    batchScheduled = false;
    try { flushDesignBatch(); } catch (err) { batchWarn(err); }
  });
}

/** Flush queued meshes into their parents now (see header comment). */
export function flushDesignBatch(): DesignBatchStats {
  const stats: DesignBatchStats = {
    queued: 0, meshesBefore: 0, meshesAfter: 0,
    instancedGroups: 0, instancedMeshes: 0, restored: 0, cancelled: 0,
  };
  if (batchFlushing || batchQueue.length === 0) return stats;
  batchFlushing = true;
  try {
    const entries = batchQueue;
    batchQueue = [];
    batchQueued.clear();
    stats.queued = entries.length;
    const byParent = new Map<THREE.Object3D, THREE.Mesh[]>();
    for (const e of entries) {
      const list = byParent.get(e.parent);
      if (list) list.push(e.mesh);
      else byParent.set(e.parent, [e.mesh]);
    }
    for (const [parent, meshes] of byParent) {
      stats.meshesBefore += meshes.length;
      // Buckets and restored singletons in first-seen order.
      const actions: Array<THREE.Mesh | THREE.Mesh[]> = [];
      const buckets = new Map<string, THREE.Mesh[]>();
      for (const mesh of meshes) {
        if (!isBatchable(mesh)) { actions.push(mesh); continue; }
        const mat = mesh.material as THREE.Material;
        const key = `${mesh.geometry.uuid}|${mat.uuid}`
          + `|${mesh.castShadow ? 1 : 0}${mesh.receiveShadow ? 1 : 0}`;
        let bucket = buckets.get(key);
        if (!bucket) {
          bucket = [];
          buckets.set(key, bucket);
          actions.push(bucket);
        }
        bucket.push(mesh);
      }
      for (const action of actions) {
        if (Array.isArray(action) && action.length >= BATCH_MIN) {
          try {
            const first = action[0];
            const inst = new THREE.InstancedMesh(
              first.geometry, first.material as THREE.Material, action.length,
            );
            inst.castShadow = first.castShadow;
            inst.receiveShadow = first.receiveShadow;
            inst.userData.__designBatch = action.length;
            action.forEach((mesh, i) => {
              mesh.updateMatrix();
              inst.setMatrixAt(i, mesh.matrix);
            });
            inst.instanceMatrix.needsUpdate = true;
            // Bounds must cover every instance or frustum/shadow culling
            // would use the unit geometry at the parent origin.
            inst.computeBoundingBox();
            inst.computeBoundingSphere();
            batchOriginalAdd.call(parent, inst);
            stats.instancedGroups += 1;
            stats.instancedMeshes += action.length;
            stats.meshesAfter += 1;
            continue;
          } catch (err) {
            batchWarn(err); // fall through: restore originals below
          }
        }
        for (const mesh of Array.isArray(action) ? action : [action]) {
          batchOriginalAdd.call(parent, mesh);
          stats.restored += 1;
          stats.meshesAfter += 1;
        }
      }
    }
  } finally {
    batchFlushing = false;
  }
  batchTotals.queued += stats.queued;
  batchTotals.meshesBefore += stats.meshesBefore;
  batchTotals.meshesAfter += stats.meshesAfter;
  batchTotals.instancedGroups += stats.instancedGroups;
  batchTotals.instancedMeshes += stats.instancedMeshes;
  batchTotals.restored += stats.restored;
  return stats;
}

/** Cumulative batching stats since module load, plus pending count. */
export function getDesignBatchStats(): DesignBatchStats & { pending: number } {
  return { ...batchTotals, pending: batchQueue.length };
}

function patchedAdd(
  this: THREE.Object3D, ...objects: THREE.Object3D[]
): THREE.Object3D {
  for (const obj of objects) {
    try {
      // Re-adding a queued mesh elsewhere is a move: drop its queue
      // entry and evaluate it fresh for the new parent.
      if (batchQueued.has(obj as THREE.Mesh)) {
        cancelQueued((e) => e.mesh === obj);
      }
      if (!batchFlushing && obj.parent === null && isBatchable(obj)) {
        batchQueue.push({ parent: this, mesh: obj });
        batchQueued.add(obj);
        scheduleBatchFlush();
        continue;
      }
    } catch (err) {
      batchWarn(err);
    }
    batchOriginalAdd.call(this, obj);
  }
  return this;
}

function patchedRemove(
  this: THREE.Object3D, ...objects: THREE.Object3D[]
): THREE.Object3D {
  try {
    for (const obj of objects) {
      // A queued mesh is not a child yet; removing it cancels the queue
      // entry. Descendant queues are left alone: if the subtree is
      // re-added elsewhere they still flush into it correctly.
      if (batchQueued.has(obj as THREE.Mesh)) {
        cancelQueued((e) => e.mesh === obj);
      }
      disposeBatchIn(obj);
    }
  } catch (err) {
    batchWarn(err);
  }
  return batchOriginalRemove.apply(this, objects);
}

function patchedClear(this: THREE.Object3D): THREE.Object3D {
  try {
    // The cleared group may be reused immediately (building/context
    // groups on rebuild): queued meshes for it or its descendants must
    // never flush afterwards as stale geometry.
    cancelQueued((e) => isSelfOrDescendant(e.parent, this));
    disposeBatchIn(this);
  } catch (err) {
    batchWarn(err);
  }
  return batchOriginalClear.call(this);
}

const BATCH_PATCH_FLAG = '__designBatchPatched';
if (!(batchProto as unknown as Record<string, unknown>)[BATCH_PATCH_FLAG]) {
  Object.defineProperty(batchProto, BATCH_PATCH_FLAG, { value: true });
  batchProto.add = patchedAdd;
  batchProto.remove = patchedRemove;
  batchProto.clear = patchedClear;
}
