/**
 * Stage 3 — instancing optimisation for the real-3D scene.
 *
 * Own implementation on three.js (MIT) primitives only; no new dependency
 * (agargaro/instanced-mesh is MIT too, but its per-instance colour /
 * picking extras are not needed here and a post-build pass keeps every
 * builder untouched). AGPL / closed-source tools were not used; the
 * grouping idea is implemented from scratch below.
 *
 * What it does, after a scene build and before first render:
 *  1. Repeated meshes that share a parent group, material, name, shadow
 *     flags and identical geometry (railings, balusters, slats, jaali
 *     cells, posts, pickets, dentils…) become ONE InstancedMesh per group,
 *     with each original local matrix as an instance matrix — exact
 *     dimensions, holes stay see-through (nothing is filled or moved).
 *  2. Foliage blobs (shrubs / tree canopies / tropical leaves) whose radii
 *     differ per blob cannot share one geometry, so those are merged by
 *     material into one static geometry per parent+name+material, with
 *     normals baked by BufferGeometry.applyMatrix4 (exact shading).
 *
 * Safety rules (visual identity first, draw calls second):
 *  - Grouping never crosses a parent group, so every design element keeps
 *    its own named node: picking / selection / drag-move walk up to the
 *    element group exactly as before, and GLB/SKP group structure is kept.
 *  - Transparent materials are never instanced or merged (per-object
 *    sorting of glass panes / glow halos is preserved byte-for-byte).
 *  - Multi-material meshes, skinned/morph meshes, meshes with children or
 *    userData, lines/sprites and the site ground are left alone.
 *  - Names are part of the group key, so downstream name-based logic
 *    (Exact Colour, SketchUp Look, studio clay/hand-rendered, RenderMode
 *    glass split, SKP SiteGround skip) sees the same names as before.
 *  - Consumers that read raw geometry (studio ink edges, SketchUp-Look
 *    edges/backfaces, SKP export) expand instances via meshWorldMatrices;
 *    GLB export and the path tracer de-instance their clone via
 *    expandInstancedMeshes, so exported/rendered output is unchanged.
 */

import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

export interface InstancingStats {
  enabled: boolean;
  /** Meshes in the built scene before optimisation. */
  meshesBefore: number;
  /** Meshes (incl. InstancedMesh + merged) after optimisation. */
  meshesAfter: number;
  instancedGroups: number;
  instancedInstances: number;
  mergedGroups: number;
  mergedMeshes: number;
  /** Largest groups, for the QA report: "Name×count". */
  topGroups: string[];
}

const INSTANCE_MIN = 3;
const MERGE_MIN = 3;
const MERGE_MAX_VERTS = 90_000;

/** Geometry types whose `parameters` fully describe the vertex data. */
const PARAMETRIC_TYPES = new Set([
  'BoxGeometry',
  'CylinderGeometry',
  'ConeGeometry',
  'SphereGeometry',
  'IcosahedronGeometry',
  'TorusGeometry',
  'CircleGeometry',
  'PlaneGeometry',
  'RingGeometry',
]);

/** Foliage merged by material instead of instanced (per-blob radii). */
const FOLIAGE_MERGE_RE =
  /^(Shrub|ShrubLeafCluster|TreeCanopy|TreeCanopyCore|TreeCanopyTop|TropicalLeaf|PlanterShrub|VineLeaf)$/;

const NEVER_TOUCH = new Set(['SiteGround', '__suBackface', 'SheetBackdrop']);

function geometrySignature(
  geo: THREE.BufferGeometry,
  shared: ReadonlySet<THREE.BufferGeometry>
): string | null {
  if (shared.has(geo)) return `shared:${geo.uuid}`;
  if (!PARAMETRIC_TYPES.has(geo.type)) return null;
  const params = (geo as unknown as { parameters?: Record<string, unknown> })
    .parameters;
  if (!params) return null;
  const pos = geo.getAttribute('position');
  if (!pos) return null;
  return `${geo.type}:${JSON.stringify(params)}:${pos.count}:${
    geo.getIndex()?.count ?? 0
  }:${geo.groups.length}`;
}

/** FNV-1a hash of vertex data — identifies identical extruded shapes
 *  (jaali leaves, arch rings…) whose parameters hold Shape objects. */
function geometryDataHash(geo: THREE.BufferGeometry): string {
  let h = 0x811c9dc5;
  const mix = (n: number) => {
    h ^= n & 0xffff;
    h = Math.imul(h, 0x01000193);
    h ^= (n >> 16) & 0xffff;
    h = Math.imul(h, 0x01000193);
  };
  for (const name of ['position', 'normal', 'uv'] as const) {
    const attr = geo.getAttribute(name);
    if (!attr) continue;
    const arr = attr.array as ArrayLike<number>;
    for (let i = 0; i < arr.length; i++) mix(Math.round(arr[i] * 4096));
  }
  const index = geo.getIndex();
  if (index) {
    const arr = index.array as ArrayLike<number>;
    for (let i = 0; i < arr.length; i++) mix(arr[i] + 1);
  }
  return (h >>> 0).toString(36);
}

function isEligible(mesh: THREE.Mesh): boolean {
  if ((mesh as THREE.InstancedMesh).isInstancedMesh) return false;
  if (!mesh.visible || mesh.children.length > 0) return false;
  if (NEVER_TOUCH.has(mesh.name)) return false;
  if (Object.keys(mesh.userData).length > 0) return false;
  const material = mesh.material as THREE.Material | THREE.Material[];
  if (!material || Array.isArray(material)) return false;
  if (material.transparent) return false; // glass / glow sorting preserved
  const geo = mesh.geometry as THREE.BufferGeometry | undefined;
  if (!geo || !geo.getAttribute('position')) return false;
  // Note: Box/Cylinder geometries carry material groups, but with a
  // single (non-array) material three.js renders them in one call and
  // ignores the groups — instancing them is still one call per group.
  if (Object.keys(geo.morphAttributes).length > 0) return false;
  if ((mesh as THREE.SkinnedMesh).isSkinnedMesh) return false;
  return true;
}

interface Group {
  parent: THREE.Object3D;
  meshes: THREE.Mesh[];
  kind: 'instance' | 'merge';
}

/**
 * Optimise a freshly built scene in place. `sharedGeometries` are
 * geometries owned by the caller (the shared unit box) that must never
 * be disposed here.
 */
export function optimizeRepeatedGeometry(
  root: THREE.Object3D,
  sharedGeometries: ReadonlySet<THREE.BufferGeometry> = new Set()
): InstancingStats {
  let meshesBefore = 0;
  const eligible: THREE.Mesh[] = [];
  root.traverse((obj) => {
    const mesh = obj as THREE.Mesh;
    if (!mesh.isMesh) return;
    meshesBefore += 1;
    if (mesh.parent && isEligible(mesh)) eligible.push(mesh);
  });

  const parentIds = new Map<THREE.Object3D, number>();
  const parentId = (p: THREE.Object3D): number => {
    let id = parentIds.get(p);
    if (id === undefined) {
      id = parentIds.size;
      parentIds.set(p, id);
    }
    return id;
  };
  const baseKey = (mesh: THREE.Mesh): string =>
    [
      parentId(mesh.parent as THREE.Object3D),
      (mesh.material as THREE.Material).uuid,
      mesh.name,
      mesh.castShadow ? 1 : 0,
      mesh.receiveShadow ? 1 : 0,
      mesh.renderOrder,
      mesh.frustumCulled ? 1 : 0,
    ].join('|');

  // Pass 1: instancing groups (identical geometry).
  const instanceGroups = new Map<string, Group>();
  const hashCandidates = new Map<string, THREE.Mesh[]>();
  const rest: THREE.Mesh[] = [];
  for (const mesh of eligible) {
    // Only defer foliage to Pass 2 merge when blobs have unique per-radius
    // geometries. Shared unit spheres instance directly in Pass 1.
    if (FOLIAGE_MERGE_RE.test(mesh.name) && !sharedGeometries.has(mesh.geometry)) {
      rest.push(mesh); // per-blob radii: merged by material in pass 2
      continue;
    }
    const sig = geometrySignature(mesh.geometry, sharedGeometries);
    if (sig) {
      const key = `${baseKey(mesh)}|${sig}`;
      let g = instanceGroups.get(key);
      if (!g) {
        g = { parent: mesh.parent as THREE.Object3D, meshes: [], kind: 'instance' };
        instanceGroups.set(key, g);
      }
      g.meshes.push(mesh);
    } else {
      // Non-parametric geometry (extrudes): candidate for data-hash grouping.
      const pos = mesh.geometry.getAttribute('position');
      const key = `${baseKey(mesh)}|${mesh.geometry.type}|${pos.count}|${
        mesh.geometry.getIndex()?.count ?? 0
      }`;
      const list = hashCandidates.get(key);
      if (list) list.push(mesh);
      else hashCandidates.set(key, [mesh]);
    }
  }
  for (const list of hashCandidates.values()) {
    if (list.length < INSTANCE_MIN) {
      rest.push(...list);
      continue;
    }
    const byHash = new Map<string, THREE.Mesh[]>();
    for (const mesh of list) {
      const hash = geometryDataHash(mesh.geometry);
      const sub = byHash.get(hash);
      if (sub) sub.push(mesh);
      else byHash.set(hash, [mesh]);
    }
    for (const [hash, meshes] of byHash) {
      if (meshes.length >= INSTANCE_MIN) {
        instanceGroups.set(`hash|${hash}|${meshes[0].uuid}`, {
          parent: meshes[0].parent as THREE.Object3D,
          meshes,
          kind: 'instance',
        });
      } else {
        rest.push(...meshes);
      }
    }
  }

  const stats: InstancingStats = {
    enabled: true,
    meshesBefore,
    meshesAfter: meshesBefore,
    instancedGroups: 0,
    instancedInstances: 0,
    mergedGroups: 0,
    mergedMeshes: 0,
    topGroups: [],
  };
  const groupLabels: { label: string; count: number }[] = [];
  const consumed = new Set<THREE.Mesh>();

  const replaceInParent = (
    parent: THREE.Object3D,
    meshes: THREE.Mesh[],
    replacement: THREE.Mesh
  ): void => {
    const removeSet = new Set<THREE.Object3D>(meshes);
    let firstIdx = -1;
    const nextChildren: THREE.Object3D[] = [];
    for (let i = 0; i < parent.children.length; i++) {
      const child = parent.children[i];
      if (removeSet.has(child)) {
        if (firstIdx === -1) firstIdx = nextChildren.length;
        child.parent = null;
      } else {
        nextChildren.push(child);
      }
    }
    replacement.parent = parent;
    nextChildren.splice(
      firstIdx === -1 ? nextChildren.length : firstIdx,
      0,
      replacement
    );
    parent.children = nextChildren;
  };

  for (const group of instanceGroups.values()) {
    if (group.meshes.length < INSTANCE_MIN) continue;
    const [first, ...others] = group.meshes;
    const instanced = new THREE.InstancedMesh(
      first.geometry,
      first.material as THREE.Material,
      group.meshes.length
    );
    instanced.name = first.name;
    instanced.castShadow = first.castShadow;
    instanced.receiveShadow = first.receiveShadow;
    instanced.renderOrder = first.renderOrder;
    instanced.frustumCulled = first.frustumCulled;
    instanced.userData.__instancedFrom = group.meshes.length;
    group.meshes.forEach((mesh, i) => {
      mesh.updateMatrix();
      instanced.setMatrixAt(i, mesh.matrix);
      consumed.add(mesh);
    });
    instanced.instanceMatrix.needsUpdate = true;
    // Bounds must cover every instance or frustum culling / raycast /
    // Box3 selection would use the single-geometry bounds at the origin.
    instanced.computeBoundingBox();
    instanced.computeBoundingSphere();
    replaceInParent(group.parent, group.meshes, instanced);
    // Duplicate geometries of the replaced meshes are dead weight; the
    // first mesh's geometry now belongs to the InstancedMesh. Shared
    // caller-owned geometry (unit box) is never disposed.
    for (const mesh of others) {
      if (mesh.geometry !== first.geometry && !sharedGeometries.has(mesh.geometry)) {
        mesh.geometry.dispose();
      }
    }
    stats.instancedGroups += 1;
    stats.instancedInstances += group.meshes.length;
    groupLabels.push({
      label: `${first.name || '(unnamed)'}×${group.meshes.length}`,
      count: group.meshes.length,
    });
  }

  // Pass 2: merge foliage blobs by material (radii differ, so no single
  // shared geometry exists; baked matrices keep shading exact).
  const mergeGroups = new Map<string, Group>();
  for (const mesh of rest) {
    if (consumed.has(mesh) || !FOLIAGE_MERGE_RE.test(mesh.name)) continue;
    const key = `${baseKey(mesh)}|${mesh.geometry.type}`;
    let g = mergeGroups.get(key);
    if (!g) {
      g = { parent: mesh.parent as THREE.Object3D, meshes: [], kind: 'merge' };
      mergeGroups.set(key, g);
    }
    g.meshes.push(mesh);
  }
  for (const group of mergeGroups.values()) {
    if (group.meshes.length < MERGE_MIN) continue;
    const totalVerts = group.meshes.reduce(
      (sum, m) => sum + m.geometry.getAttribute('position').count,
      0
    );
    if (totalVerts > MERGE_MAX_VERTS) continue;
    const anyUv = group.meshes.some((m) => m.geometry.getAttribute('uv'));
    const allUv = group.meshes.every((m) => m.geometry.getAttribute('uv'));
    if (anyUv && !allUv) continue;
    if (!group.meshes.every((m) => m.geometry.getAttribute('normal'))) continue;
    const parts: THREE.BufferGeometry[] = [];
    let ok = true;
    for (const mesh of group.meshes) {
      try {
        let geo = mesh.geometry.clone();
        if (geo.getIndex()) {
          const nonIndexed = geo.toNonIndexed();
          geo.dispose();
          geo = nonIndexed;
        }
        for (const attr of Object.keys(geo.attributes)) {
          if (attr !== 'position' && attr !== 'normal' && attr !== 'uv') {
            geo.deleteAttribute(attr);
          }
        }
        mesh.updateMatrix();
        geo.applyMatrix4(mesh.matrix);
        parts.push(geo);
      } catch {
        ok = false;
        break;
      }
    }
    if (!ok || parts.length !== group.meshes.length) {
      parts.forEach((p) => p.dispose());
      continue;
    }
    const merged = mergeGeometries(parts, false);
    parts.forEach((p) => p.dispose());
    if (!merged) continue;
    const [first, ...others] = group.meshes;
    const mesh = new THREE.Mesh(merged, first.material as THREE.Material);
    mesh.name = first.name;
    mesh.castShadow = first.castShadow;
    mesh.receiveShadow = first.receiveShadow;
    mesh.renderOrder = first.renderOrder;
    mesh.frustumCulled = first.frustumCulled;
    mesh.userData.__mergedFrom = group.meshes.length;
    group.meshes.forEach((m) => consumed.add(m));
    replaceInParent(group.parent, group.meshes, mesh);
    for (const m of [first, ...others]) {
      if (!sharedGeometries.has(m.geometry)) m.geometry.dispose();
    }
    stats.mergedGroups += 1;
    stats.mergedMeshes += group.meshes.length;
    groupLabels.push({
      label: `${first.name} (merged)×${group.meshes.length}`,
      count: group.meshes.length,
    });
  }

  let meshesAfter = 0;
  root.traverse((obj) => {
    if ((obj as THREE.Mesh).isMesh) meshesAfter += 1;
  });
  stats.meshesAfter = meshesAfter;
  stats.topGroups = groupLabels
    .sort((a, b) => b.count - a.count)
    .slice(0, 14)
    .map((g) => g.label);
  return stats;
}

/**
 * World matrices for every solid copy of a mesh: one for a normal mesh,
 * one per instance for an InstancedMesh. For geometry-reading consumers
 * (ink edges, SKP export) that must see each repeated part.
 */
export function meshWorldMatrices(mesh: THREE.Mesh): THREE.Matrix4[] {
  mesh.updateWorldMatrix(true, false);
  const instanced = mesh as THREE.InstancedMesh;
  if (!instanced.isInstancedMesh) return [mesh.matrixWorld.clone()];
  const out: THREE.Matrix4[] = [];
  const m = new THREE.Matrix4();
  for (let i = 0; i < instanced.count; i++) {
    instanced.getMatrixAt(i, m);
    out.push(new THREE.Matrix4().multiplyMatrices(mesh.matrixWorld, m));
  }
  return out;
}

/**
 * Replace every InstancedMesh under `root` with plain meshes (one per
 * instance, same parent/name/material/shadow flags). Used on clones for
 * GLB export (Twinmotion) and the path tracer, which do not expand
 * instances themselves. The live scene is never passed here.
 */
export function expandInstancedMeshes(root: THREE.Object3D): number {
  const found: THREE.InstancedMesh[] = [];
  root.traverse((obj) => {
    if ((obj as THREE.InstancedMesh).isInstancedMesh) {
      found.push(obj as THREE.InstancedMesh);
    }
  });
  let expanded = 0;
  const m = new THREE.Matrix4();
  const pos = new THREE.Vector3();
  const quat = new THREE.Quaternion();
  const scale = new THREE.Vector3();
  const tint = new THREE.Color();
  for (const instanced of found) {
    const parent = instanced.parent;
    if (!parent) continue;
    const index = parent.children.indexOf(instanced);
    parent.remove(instanced);
    // v17.86 cross-parent batches carry their source element per
    // instance: regroup expanded meshes under a named group per source
    // so GLB/SKP/OBJ keep element structure. Instance tint (stone
    // shade) bakes into a cloned material colour.
    const sources = instanced.userData?.__designBatchSources as string[] | undefined;
    const groups = new Map<string, THREE.Group>();
    const plain: THREE.Mesh[] = [];
    const tintMats = new Map<string, THREE.Material>();
    const matFor = (i: number): THREE.Material | THREE.Material[] => {
      if (!instanced.instanceColor || Array.isArray(instanced.material)) return instanced.material;
      instanced.getColorAt(i, tint);
      if (Math.abs(tint.r - 1) < 0.001 && Math.abs(tint.g - 1) < 0.001 && Math.abs(tint.b - 1) < 0.001)
        return instanced.material;
      const key = tint.getHexString();
      let mat = tintMats.get(key);
      if (!mat) {
        mat = instanced.material.clone();
        const std = mat as THREE.MeshStandardMaterial;
        if (std.color) std.color.multiply(tint);
        mat.userData = { ...instanced.material.userData };
        tintMats.set(key, mat);
      }
      return mat;
    };
    for (let i = 0; i < instanced.count; i++) {
      instanced.getMatrixAt(i, m);
      m.decompose(pos, quat, scale);
      const mesh = new THREE.Mesh(instanced.geometry, matFor(i));
      mesh.name = sources?.[i] ?? instanced.name;
      mesh.castShadow = instanced.castShadow;
      mesh.receiveShadow = instanced.receiveShadow;
      mesh.renderOrder = instanced.renderOrder;
      mesh.position.copy(pos);
      mesh.quaternion.copy(quat);
      mesh.scale.copy(scale);
      const src = sources?.[i];
      if (src && src !== 'scene') {
        let grp = groups.get(src);
        if (!grp) { grp = new THREE.Group(); grp.name = src; groups.set(src, grp); }
        grp.add(mesh);
      } else plain.push(mesh);
      expanded += 1;
    }
    const nodes: THREE.Object3D[] = [...plain, ...groups.values()];
    parent.children.splice(Math.max(0, index), 0, ...nodes);
    for (const node of nodes) node.parent = parent;
  }
  return expanded;
}

// ---------------------------------------------------------------------------
// Stage 4 — merged de-instanced clone for the path tracer
// ---------------------------------------------------------------------------

export interface PathTracerMergeStats {
  /** Meshes in the clone before merging (after de-instancing). */
  meshesBefore: number;
  /** Meshes handed to the path tracer. */
  meshesAfter: number;
  /** Material groups collapsed into one mesh each. */
  mergedGroups: number;
  /** Source meshes absorbed into merged groups. */
  mergedMeshes: number;
  /** Triangles handed to the tracer (merged + untouched). */
  triangles: number;
}

/**
 * Collapse a de-instanced clone into one mesh per material for the path
 * tracer: world transforms are baked into cloned geometry (the live
 * scene's shared geometry is never mutated), then geometries sharing a
 * material instance are merged. Fewer, larger meshes = a faster BVH
 * build and fewer material slots in the tracer, with identical surfaces
 * (holes stay see-through; nothing is moved or filled).
 *
 * Left untouched (kept as individual meshes): multi-material meshes,
 * transparent / alpha-tested materials (glass sorting, foliage cards),
 * skinned/morph meshes, and meshes whose geometry cannot be normalised
 * to position+normal+uv. Merged meshes are added to `root`; the caller
 * owns disposing the merged geometries (returned via `ownedGeometries`).
 */
export function mergeMeshesByMaterial(
  root: THREE.Object3D,
  ownedGeometries: THREE.BufferGeometry[] = []
): PathTracerMergeStats {
  root.updateMatrixWorld(true);
  const meshes: THREE.Mesh[] = [];
  const collectVisible = (obj: THREE.Object3D): void => {
    if (!obj.visible) return;
    if ((obj as THREE.Mesh).isMesh) meshes.push(obj as THREE.Mesh);
    for (const child of obj.children) collectVisible(child);
  };
  collectVisible(root);
  const stats: PathTracerMergeStats = {
    meshesBefore: meshes.length,
    meshesAfter: meshes.length,
    mergedGroups: 0,
    mergedMeshes: 0,
    triangles: 0,
  };
  const groups = new Map<string, THREE.Mesh[]>();
  for (const mesh of meshes) {
    const material = mesh.material as THREE.Material;
    if (
      !material ||
      Array.isArray(mesh.material) ||
      material.transparent ||
      material.alphaTest > 0 ||
      material.vertexColors ||
      (mesh as THREE.SkinnedMesh).isSkinnedMesh ||
      mesh.morphTargetInfluences ||
      !mesh.geometry?.getAttribute('position')
    ) {
      continue;
    }
    const key = material.uuid;
    const list = groups.get(key);
    if (list) list.push(mesh);
    else groups.set(key, [mesh]);
  }

  const bake = (mesh: THREE.Mesh): THREE.BufferGeometry | null => {
    try {
      let geo = mesh.geometry.clone();
      // Normalise to the attributes the tracer shades with; anything
      // else (colour, uv1, tangents…) would block mergeGeometries.
      for (const name of Object.keys(geo.attributes)) {
        if (name !== 'position' && name !== 'normal' && name !== 'uv') {
          geo.deleteAttribute(name);
        }
      }
      const pos = geo.getAttribute('position');
      if (!geo.getAttribute('uv')) {
        geo.setAttribute(
          'uv',
          new THREE.BufferAttribute(new Float32Array(pos.count * 2), 2)
        );
      }
      if (!geo.getAttribute('normal')) geo.computeVertexNormals();
      geo.applyMatrix4(mesh.matrixWorld);
      // Mirrored elements bake a negative-determinant matrix: flip the
      // winding back so faces keep their outward side.
      if (mesh.matrixWorld.determinant() < 0) {
        const index = geo.getIndex();
        if (index) {
          const arr = index.array as Uint16Array | Uint32Array;
          for (let i = 0; i + 2 < arr.length; i += 3) {
            const t = arr[i + 1];
            arr[i + 1] = arr[i + 2];
            arr[i + 2] = t;
          }
          index.needsUpdate = true;
        } else {
          for (const name of ['position', 'normal', 'uv'] as const) {
            const attr = geo.getAttribute(name);
            const itemSize = attr.itemSize;
            const arr = attr.array as Float32Array;
            const tmp = new Float32Array(itemSize);
            for (let v = 0; v + 2 < attr.count; v += 3) {
              const a = (v + 1) * itemSize;
              const b = (v + 2) * itemSize;
              tmp.set(arr.subarray(a, a + itemSize));
              arr.copyWithin(a, b, b + itemSize);
              arr.set(tmp, b);
            }
            attr.needsUpdate = true;
          }
        }
      }
      return geo;
    } catch {
      return null;
    }
  };

  let removed = 0;
  for (const list of groups.values()) {
    if (list.length < 2) continue;
    const baked: THREE.BufferGeometry[] = [];
    let ok = true;
    for (const mesh of list) {
      const geo = bake(mesh);
      if (!geo) {
        ok = false;
        break;
      }
      baked.push(geo);
    }
    if (!ok) {
      for (const geo of baked) geo.dispose();
      continue;
    }
    // mergeGeometries needs a uniform index state across the group.
    const anyNonIndexed = baked.some((g) => !g.getIndex());
    const parts = anyNonIndexed
      ? baked.map((g) => {
          if (!g.getIndex()) return g;
          const flat = g.toNonIndexed();
          g.dispose();
          return flat;
        })
      : baked;
    const merged = mergeGeometries(parts, false);
    for (const part of parts) part.dispose();
    if (!merged) continue;
    const mesh = new THREE.Mesh(merged, list[0].material);
    mesh.name = `PathMerged_${list[0].name || 'mesh'}x${list.length}`;
    mesh.castShadow = list.some((m) => m.castShadow);
    mesh.receiveShadow = list.some((m) => m.receiveShadow);
    for (const source of list) source.parent?.remove(source);
    root.add(mesh);
    ownedGeometries.push(merged);
    stats.mergedGroups += 1;
    stats.mergedMeshes += list.length;
    removed += list.length - 1;
  }
  stats.meshesAfter = stats.meshesBefore - removed;
  root.traverse((obj) => {
    const mesh = obj as THREE.Mesh;
    if (!mesh.isMesh || !mesh.geometry) return;
    const index = mesh.geometry.getIndex();
    const pos = mesh.geometry.getAttribute('position');
    stats.triangles += Math.floor((index ? index.count : pos.count) / 3);
  });
  return stats;
}
