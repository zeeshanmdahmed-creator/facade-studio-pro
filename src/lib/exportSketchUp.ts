import * as THREE from 'three';
import type { VffBuilder, VffGroupBuilder } from 'openskp';
import { meshWorldMatrices } from './archInstancing';

/**
 * SketchUp Free (.skp) export.
 *
 * SketchUp Free (web) imports only .skp/.jpg/.png — .dae needs a paid
 * subscription — so this writes a real modern SketchUp 2021+ VFF .skp
 * with the open-source `openskp` writer (MIT, lazy-loaded on click so
 * the editor bundle stays lean). No proprietary SDK, no renamed file.
 *
 * Scene units are feet, Y-up (Three.js). SketchUp stores inches, Z-up:
 *   (x, y, z) ft  ->  (x, -z, y) * 12 in
 * which is a proper rotation (winding preserved) and puts the facade
 * front facing -Y, SketchUp's usual front view. The giant 320 ft site
 * ground plane is excluded (the lawn/plot stay) so the model opens at
 * building scale; every named element group is preserved as a SketchUp
 * group so Zeeshan can keep modelling element by element.
 */

export interface SketchUpExportStats {
  bytes: number;
  meshCount: number;
  faceCount: number;
  groupCount: number;
  materialCount: number;
  textureCount: number;
  /** Model bounds in feet (width x depth x height), site ground excluded. */
  boundsFt: [number, number, number];
}

type Pt = [number, number, number];
type Uv = [number, number];

interface Tri {
  pts: [Pt, Pt, Pt];
  uvs: [Uv, Uv, Uv] | null;
  material: number;
  textured: boolean;
  used: boolean;
}

const FT_TO_IN = 12;

function toSketchUp(v: THREE.Vector3): Pt {
  return [v.x * FT_TO_IN, -v.z * FT_TO_IN, v.y * FT_TO_IN];
}

function materialOf(mesh: THREE.Mesh): THREE.Material | THREE.Material[] {
  // Exact Colour ortho swaps in flat basic materials; export the real
  // PBR originals (with textures) instead.
  const original = (mesh.userData.__suOriginal ??
    mesh.userData.__exactOriginal) as
    | THREE.Material
    | THREE.Material[]
    | undefined;
  return original ?? mesh.material;
}

function srgbHex(m: THREE.Material): string {
  const c = (m as THREE.MeshStandardMaterial).color;
  if (!c) return 'cccccc';
  return c.getHexString(THREE.SRGBColorSpace);
}

async function texturePngBytes(
  map: THREE.Texture,
  tintHex: string
): Promise<Uint8Array | null> {
  const img = map.image as
    | HTMLCanvasElement
    | HTMLImageElement
    | ImageBitmap
    | undefined;
  if (!img) return null;
  const w0 = (img as HTMLCanvasElement).width || 0;
  const h0 = (img as HTMLCanvasElement).height || 0;
  if (!w0 || !h0) return null;
  const max = 512;
  const scale = Math.min(1, max / Math.max(w0, h0));
  const canvas = document.createElement('canvas');
  canvas.width = Math.max(2, Math.round(w0 * scale));
  canvas.height = Math.max(2, Math.round(h0 * scale));
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;
  ctx.drawImage(img as CanvasImageSource, 0, 0, canvas.width, canvas.height);
  // Procedural maps are near-white and tinted by material colour in
  // Three.js; bake that tint in so SketchUp shows the same colour.
  if (tintHex.toLowerCase() !== 'ffffff') {
    ctx.globalCompositeOperation = 'multiply';
    ctx.fillStyle = `#${tintHex}`;
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.globalCompositeOperation = 'source-over';
  }
  const blob = await new Promise<Blob | null>((resolve) =>
    canvas.toBlob(resolve, 'image/png')
  );
  if (!blob) return null;
  return new Uint8Array(await blob.arrayBuffer());
}

interface MaterialRegistry {
  byMaterial: Map<THREE.Material, number>;
  textured: Set<number>;
  textureCount: number;
}

async function registerMaterials(
  builder: VffBuilder,
  root: THREE.Object3D,
  onProgress?: (phase: string) => void
): Promise<MaterialRegistry> {
  const found = new Set<THREE.Material>();
  root.traverse((obj) => {
    const mesh = obj as THREE.Mesh;
    if (!mesh.isMesh || mesh.name === 'SiteGround' || mesh.name === '__suBackface') return;
    const mats = materialOf(mesh);
    for (const m of Array.isArray(mats) ? mats : [mats]) {
      if (m) found.add(m);
    }
  });

  const byMaterial = new Map<THREE.Material, number>();
  const textured = new Set<number>();
  const bySpec = new Map<string, number>();
  const pngCache = new Map<string, Uint8Array | null>();
  const imageIds = new WeakMap<object, number>();
  let imageSeq = 0;
  const imageId = (map: THREE.Texture | null): string => {
    const img = map?.image as object | undefined;
    if (!img) return '';
    let id = imageIds.get(img);
    if (id === undefined) { id = ++imageSeq; imageIds.set(img, id); }
    return String(id);
  };
  let textureCount = 0;
  let seq = 0;

  let matIndex = 0;
  for (const m of found) {
    matIndex += 1;
    if (matIndex % 10 === 0) onProgress?.(`materials ${matIndex}/${found.size}`);
    const std = m as THREE.MeshStandardMaterial;
    // v17.62: export sanitiser bakes tint into map pixels and whites the
    // colour; __bakedHex keeps the real colour for name/average without
    // multiplying the texture a second time.
    const bakedHex = typeof m.userData?.__bakedHex === 'string' ? m.userData.__bakedHex : null;
    const hex = bakedHex ?? srgbHex(m);
    const opacity = m.transparent ? THREE.MathUtils.clamp(m.opacity, 0.05, 1) : 1;
    const map = std.map ?? null;
    const spec = `${hex}|${opacity.toFixed(3)}|${imageId(map)}`;
    const existing = bySpec.get(spec);
    if (existing !== undefined) {
      byMaterial.set(m, existing);
      continue;
    }
    seq += 1;
    const glassy = opacity < 0.99;
    const name = `${map ? 'Textured' : glassy ? 'Glass' : 'Facade'} #${hex.toUpperCase()} ${seq}`;
    let handle: number | null = null;
    if (map) {
      const cacheKey = `${imageId(map)}|${hex}`;
      let png = pngCache.get(cacheKey);
      if (png === undefined) {
        png = await texturePngBytes(map, bakedHex ? 'ffffff' : hex);
        pngCache.set(cacheKey, png);
      }
      if (png) {
        const tn = parseInt(hex, 16);
        handle = builder.addTextureMaterialBytes(name, png, {
          appliedWidth: 72,
          appliedHeight: 72,
          opacity,
          // Supplying the average colour skips the writer's PNG decode
          // pass (seconds per texture in-browser); tint is baked in.
          averageColor: [(tn >> 16) & 255, (tn >> 8) & 255, tn & 255],
        });
        textured.add(handle);
        textureCount += 1;
      }
    }
    if (handle === null) {
      const n = parseInt(hex, 16);
      handle = builder.addMaterial(
        name,
        [(n >> 16) & 255, (n >> 8) & 255, n & 255],
        opacity
      );
    }
    bySpec.set(spec, handle);
    byMaterial.set(m, handle);
  }
  return { byMaterial, textured, textureCount };
}

function meshTriangles(
  mesh: THREE.Mesh,
  registry: MaterialRegistry
): Tri[] {
  const geo = mesh.geometry as THREE.BufferGeometry;
  const pos = geo.getAttribute('position');
  if (!pos) return [];
  const uvAttr = geo.getAttribute('uv');
  const index = geo.getIndex();
  const mats = materialOf(mesh);
  const matArray = Array.isArray(mats) ? mats : [mats];
  const groups =
    geo.groups.length > 0
      ? geo.groups
      : [{ start: 0, count: index ? index.count : pos.count, materialIndex: 0 }];

  // Stage 3: an InstancedMesh contributes one copy of its triangles per
  // instance matrix, so the .skp keeps every railing/slat/jaali part.
  const worldMatrices = meshWorldMatrices(mesh);
  const v = new THREE.Vector3();
  const tris: Tri[] = [];

  for (const worldMatrix of worldMatrices) {
  for (const group of groups) {
    const mat = matArray[group.materialIndex ?? 0] ?? matArray[0];
    if (!mat) continue;
    const handle = registry.byMaterial.get(mat);
    if (handle === undefined) continue;
    const std = mat as THREE.MeshStandardMaterial;
    const map = std.map ?? null;
    if (map) map.updateMatrix();
    const end = group.start + group.count;
    for (let i = group.start; i + 2 < end; i += 3) {
      const idx = [0, 1, 2].map((k) => (index ? index.getX(i + k) : i + k));
      const pts = idx.map((j) => {
        v.fromBufferAttribute(pos, j).applyMatrix4(worldMatrix);
        return toSketchUp(v);
      }) as [Pt, Pt, Pt];
      // Skip degenerate triangles (zero area) — SketchUp rejects them.
      const [a, b, c] = pts;
      const ux = b[0] - a[0], uy = b[1] - a[1], uz = b[2] - a[2];
      const wx = c[0] - a[0], wy = c[1] - a[1], wz = c[2] - a[2];
      const cx = uy * wz - uz * wy;
      const cy = uz * wx - ux * wz;
      const cz = ux * wy - uy * wx;
      if (cx * cx + cy * cy + cz * cz < 1e-10) continue;
      let uvs: [Uv, Uv, Uv] | null = null;
      if (map && uvAttr && registry.textured.has(handle)) {
        uvs = idx.map((j) => {
          const uv = new THREE.Vector2(
            uvAttr.getX(j),
            uvAttr.getY(j)
          ).applyMatrix3(map.matrix);
          return [uv.x, uv.y] as Uv;
        }) as [Uv, Uv, Uv];
      }
      tris.push({ pts, uvs, material: handle, textured: !!uvs, used: false });
    }
  }
  }
  return tris;
}

const keyOf = (p: Pt) =>
  `${Math.round(p[0] * 1000)},${Math.round(p[1] * 1000)},${Math.round(p[2] * 1000)}`;

function triNormal(t: Tri): Pt {
  const [a, b, c] = t.pts;
  const u: Pt = [b[0] - a[0], b[1] - a[1], b[2] - a[2]];
  const w: Pt = [c[0] - a[0], c[1] - a[1], c[2] - a[2]];
  const n: Pt = [
    u[1] * w[2] - u[2] * w[1],
    u[2] * w[0] - u[0] * w[2],
    u[0] * w[1] - u[1] * w[0],
  ];
  const len = Math.hypot(n[0], n[1], n[2]) || 1;
  return [n[0] / len, n[1] / len, n[2] / len];
}

/**
 * Merge coplanar triangle pairs sharing an edge into quads (boxes become
 * 6 clean faces instead of 12 triangles with diagonal edges). Returns
 * polygon list; unpaired triangles pass through.
 */
function mergeQuads(tris: Tri[]): { pts: Pt[]; uvs: Uv[] | null; material: number; textured: boolean }[] {
  const edgeMap = new Map<string, number[]>();
  tris.forEach((t, ti) => {
    for (let e = 0; e < 3; e++) {
      const a = keyOf(t.pts[e]);
      const b = keyOf(t.pts[(e + 1) % 3]);
      const k = a < b ? `${a}|${b}` : `${b}|${a}`;
      const list = edgeMap.get(k);
      if (list) list.push(ti);
      else edgeMap.set(k, [ti]);
    }
  });

  const out: { pts: Pt[]; uvs: Uv[] | null; material: number; textured: boolean }[] = [];

  for (let ti = 0; ti < tris.length; ti++) {
    const t = tris[ti];
    if (t.used) continue;
    let merged = false;
    const n1 = triNormal(t);
    for (let e = 0; e < 3 && !merged; e++) {
      const a = t.pts[e];
      const b = t.pts[(e + 1) % 3];
      const ka = keyOf(a);
      const kb = keyOf(b);
      const k = ka < kb ? `${ka}|${kb}` : `${kb}|${ka}`;
      for (const oi of (edgeMap.get(k) ?? []).slice(0, 12)) {
        if (oi === ti) continue;
        const o = tris[oi];
        if (o.used || o.material !== t.material || o.textured !== t.textured) continue;
        const n2 = triNormal(o);
        if (n1[0] * n2[0] + n1[1] * n2[1] + n1[2] * n2[2] < 0.9995) continue;
        // Opposite vertices of the shared edge.
        const cIdx = [0, 1, 2].find(
          (j) => keyOf(t.pts[j]) !== ka && keyOf(t.pts[j]) !== kb
        );
        const dIdx = [0, 1, 2].find(
          (j) => keyOf(o.pts[j]) !== ka && keyOf(o.pts[j]) !== kb
        );
        if (cIdx === undefined || dIdx === undefined) continue;
        // Quad order c -> a -> d -> b keeps t's winding when a->b is
        // t's edge direction.
        const quad: Pt[] = [t.pts[cIdx], a, o.pts[dIdx], b];
        // Convexity: all turn cross products must agree with the normal.
        let convex = true;
        for (let q = 0; q < 4; q++) {
          const p0 = quad[q];
          const p1 = quad[(q + 1) % 4];
          const p2 = quad[(q + 2) % 4];
          const u: Pt = [p1[0] - p0[0], p1[1] - p0[1], p1[2] - p0[2]];
          const w: Pt = [p2[0] - p1[0], p2[1] - p1[1], p2[2] - p1[2]];
          const cr: Pt = [
            u[1] * w[2] - u[2] * w[1],
            u[2] * w[0] - u[0] * w[2],
            u[0] * w[1] - u[1] * w[0],
          ];
          if (cr[0] * n1[0] + cr[1] * n1[1] + cr[2] * n1[2] < -1e-9) {
            convex = false;
            break;
          }
        }
        if (!convex) continue;
        let uvs: Uv[] | null = null;
        if (t.uvs && o.uvs) {
          const aUv = t.uvs[e];
          const bUv = t.uvs[(e + 1) % 3];
          uvs = [t.uvs[cIdx], aUv, o.uvs[dIdx], bUv];
        }
        t.used = true;
        o.used = true;
        out.push({ pts: quad, uvs, material: t.material, textured: t.textured });
        merged = true;
        break;
      }
    }
    if (!merged) {
      t.used = true;
      out.push({
        pts: [...t.pts],
        uvs: t.uvs ? [...t.uvs] : null,
        material: t.material,
        textured: t.textured,
      });
    }
  }
  return out;
}

export async function exportGroupToSketchUp(
  group: THREE.Group,
  title: string,
  onProgress?: (phase: string) => void
): Promise<{ blob: Blob; stats: SketchUpExportStats }> {
  const t0 = performance.now();
  const phase = (name: string) =>
    onProgress?.(`${name}:${Math.round(performance.now() - t0)}ms`);
  const { createVff, checkIntegrity } = await import('openskp');
  const builder = createVff();
  phase('materials-start');
  const registry = await registerMaterials(builder, group, phase);
  phase('materials-done');

  let meshCount = 0;
  let faceCount = 0;
  let groupCount = 0;
  const min: Pt = [Infinity, Infinity, Infinity];
  const max: Pt = [-Infinity, -Infinity, -Infinity];

  const addMesh = (target: VffBuilder | VffGroupBuilder, mesh: THREE.Mesh) => {
    if (mesh.name === 'SiteGround') return;
    const tris = meshTriangles(mesh, registry);
    if (tris.length === 0) return;
    meshCount += 1;
    for (const poly of mergeQuads(tris)) {
      for (const p of poly.pts) {
        for (let i = 0; i < 3; i++) {
          if (p[i] < min[i]) min[i] = p[i];
          if (p[i] > max[i]) max[i] = p[i];
        }
      }
      const options: {
        material: number;
        backMaterial: number;
        frontUv?: [Pt, Uv][];
        backUv?: [Pt, Uv][];
      } = { material: poly.material, backMaterial: poly.material };
      if (poly.textured && poly.uvs && poly.pts.length >= 3) {
        const pins: [Pt, Uv][] = [0, 1, 2].map((i) => [
          poly.pts[i],
          poly.uvs![i],
        ]);
        options.frontUv = pins;
        options.backUv = pins;
      }
      try {
        target.addFace(poly.pts, options);
        faceCount += 1;
      } catch {
        // A single rejected face must not lose the whole model.
      }
    }
  };

  const walk = (
    target: VffBuilder | VffGroupBuilder,
    obj: THREE.Object3D
  ) => {
    for (const child of obj.children) {
      const mesh = child as THREE.Mesh;
      if (mesh.isMesh) {
        addMesh(target, mesh);
      } else if (child.children.length > 0) {
        // Skip groups with no exportable mesh (site ground plane,
        // plot-outline line) so SketchUp gets no empty groups.
        let hasMesh = false;
        child.traverse((o) => {
          const m = o as THREE.Mesh;
          if (m.isMesh && m.name !== 'SiteGround') hasMesh = true;
        });
        if (!hasMesh) continue;
        const name = child.name?.trim() || 'Group';
        groupCount += 1;
        target.addGroup(name, (grp) => walk(grp, child));
      }
    }
  };

  groupCount += 1;
  builder.addGroup(title || 'Facade Studio Pro', (root) => walk(root, group));
  phase('geometry-done');

  // Start camera in front of the facade (front faces -Y in SketchUp).
  if (Number.isFinite(min[0])) {
    const cx = (min[0] + max[0]) / 2;
    const cz = (min[2] + max[2]) / 2;
    const span = Math.max(max[0] - min[0], max[2] - min[2], 120);
    builder.setCamera(
      [cx + span * 0.55, min[1] - span * 1.15, cz + span * 0.35],
      [cx, (min[1] + max[1]) / 2, cz],
      { perspective: true, fov: 35 }
    );
  }

  const bytes = builder.toBytes();
  phase('write-done');
  if (!checkIntegrity(bytes)) {
    throw new Error('SketchUp file failed its integrity check');
  }
  return {
    blob: new Blob([bytes as BlobPart], {
      type: 'application/vnd.sketchup.skp',
    }),
    stats: {
      bytes: bytes.length,
      meshCount,
      faceCount,
      groupCount,
      materialCount: registry.byMaterial.size,
      textureCount: registry.textureCount,
      boundsFt: [
        (max[0] - min[0]) / FT_TO_IN,
        (max[1] - min[1]) / FT_TO_IN,
        (max[2] - min[2]) / FT_TO_IN,
      ],
    },
  };
}
