/**
 * Stage 10 — Parametric plants (own implementation).
 * Wave 4 Upgrade: Replaced all primitive spheres and alpha-canvas cards with
 * real sculpted low-poly architectural botanical geometry (BufferGeometry).
 * Uses a desaturated natural palette, merged geometries, and InstancedMesh
 * for 60fps performance and perfect GLB/SKP/OBJ exports.
 */
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

export type PlantSpecies = 'neem' | 'palm' | 'bougainvillea' | 'shrub' | 'tropical' | 'agave' | 'grass' | 'vine';

export interface PlantStats {
  species: PlantSpecies;
  leafInstances: number;
  drawCalls: number;
}

function mulberry(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a |= 0; a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// ---------------------------------------------------------------------------
// Architectural Botanical Materials (Desaturated Palette, Zero Neon)
// ---------------------------------------------------------------------------

const matCache = new Map<string, THREE.MeshStandardMaterial>();

function getFoliageMat(color: string): THREE.MeshStandardMaterial {
  if (matCache.has(color)) return matCache.get(color)!;
  const m = new THREE.MeshStandardMaterial({
    color: new THREE.Color('#FFFFFF'), // instance tint carries absolute colour
    roughness: 0.88,
    metalness: 0.0,
    side: THREE.DoubleSide,
    envMapIntensity: 0.35,
  });
  m.userData.__exactHex = color;
  matCache.set(color, m);
  return m;
}

function barkMat(color = '#5C4E40'): THREE.MeshStandardMaterial {
  const key = `bark|${color}`;
  if (matCache.has(key)) return matCache.get(key)!;
  // Trunks/branches are merged (non-instanced) meshes with NO instance
  // tint, so the material colour itself must carry the bark brown —
  // a white base rendered white trunks in 3D and in GLB exports.
  const m = new THREE.MeshStandardMaterial({
    color: new THREE.Color(color),
    roughness: 0.98,
    envMapIntensity: 0.3
  });
  m.userData.__exactHex = color;
  matCache.set(key, m);
  return m;
}

/** Dispose every cached plant material and clear the cache. Safe only
 *  when no live scene is using them (preview unmount); a still-mounted
 *  preview keeps its material objects and three re-uploads on demand,
 *  and the next plant build recreates fresh cache entries. */
export function disposeArchPlantMaterials(): void {
  for (const m of matCache.values()) m.dispose();
  matCache.clear();
}

/** Merge cloned source geometries, then dispose every source that is
 *  not the returned geometry (mergeGeometries copies attribute data,
 *  so the clones are dead weight — hundreds per tree otherwise). */
function mergeAndDispose(geos: THREE.BufferGeometry[], fallback: THREE.BufferGeometry): THREE.BufferGeometry {
  const merged = mergeGeometries(geos) ?? fallback;
  for (const g of geos) if (g !== merged) g.dispose();
  if (fallback !== merged && !geos.includes(fallback)) fallback.dispose();
  return merged;
}

// ---------------------------------------------------------------------------
// Low-Poly Sculpted Botanical Primitives (Pure BufferGeometry)
// ---------------------------------------------------------------------------

/** 5-vertex folded diamond leaf (V-channel) */
function buildLeafGeo(w: number, l: number, fold: number): THREE.BufferGeometry {
  const pos = new Float32Array([
    0, 0, 0,
    -w / 2, l * 0.4, fold,
    0, l * 0.5, -fold * 0.2,
    w / 2, l * 0.4, fold,
    0, l, fold * 1.5
  ]);
  const idx = [0, 1, 2, 0, 2, 3, 1, 4, 2, 2, 4, 3];
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  geo.setAttribute('uv', new THREE.BufferAttribute(new Float32Array([0.5,0, 0,0.4, 0.5,0.5, 1,0.4, 0.5,1]), 2));
  geo.setIndex(idx);
  geo.computeVertexNormals();
  return geo;
}

/** 4-vertex curved ribbon blade for grass/agave */
function buildBladeGeo(w: number, l: number, droop: number): THREE.BufferGeometry {
  const pos = new Float32Array([
    0, 0, 0,
    -w / 2, l * 0.5, droop * 0.5,
    w / 2, l * 0.5, droop * 0.5,
    0, l, droop
  ]);
  const idx = [0, 1, 2, 1, 3, 2];
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  geo.setAttribute('uv', new THREE.BufferAttribute(new Float32Array([0.5,0, 0,0.5, 1,0.5, 0.5,1]), 2));
  geo.setIndex(idx);
  geo.computeVertexNormals();
  return geo;
}

/** Merged multi-leaf spray for trees (reduces instance count) */
function buildSprayGeo(size: number): THREE.BufferGeometry {
  const geos: THREE.BufferGeometry[] = [];
  const leaf = buildLeafGeo(size * 0.3, size, size * 0.1);
  const m4 = new THREE.Matrix4();
  const q = new THREE.Quaternion();
  const p = new THREE.Vector3();
  const s = new THREE.Vector3(1, 1, 1);
  for (let i = 0; i < 7; i++) {
    p.set(0, i * size * 0.15, 0);
    q.setFromEuler(new THREE.Euler(1.0, i * Math.PI / 3, 0, 'YXZ'));
    m4.compose(p, q, s);
    const l = leaf.clone();
    l.applyMatrix4(m4);
    geos.push(l);
  }
  return mergeAndDispose(geos, leaf);
}

/** Merged palm frond: central stem + angled V-folded leaflets */
function buildFrondGeo(len: number): THREE.BufferGeometry {
  const geos: THREE.BufferGeometry[] = [];
  const stem = new THREE.CylinderGeometry(0.015, 0.03, len, 5);
  stem.translate(0, len / 2, 0);
  stem.rotateX(Math.PI / 2);
  geos.push(stem);
  
  const leafGeo = buildLeafGeo(0.08, len * 0.25, 0.04);
  leafGeo.rotateX(Math.PI / 2);
  const count = 22;
  const m4 = new THREE.Matrix4();
  const q = new THREE.Quaternion();
  const p = new THREE.Vector3();
  const s = new THREE.Vector3(1, 1, 1);
  
  for (let i = 1; i < count; i++) {
    const t = i / count;
    p.set(0, 0, t * len);
    // Left leaflet
    q.setFromEuler(new THREE.Euler(0, -Math.PI / 3, Math.PI / 6));
    m4.compose(p, q, s);
    const left = leafGeo.clone();
    left.applyMatrix4(m4);
    geos.push(left);
    // Right leaflet
    q.setFromEuler(new THREE.Euler(0, Math.PI / 3, -Math.PI / 6));
    m4.compose(p, q, s);
    const right = leafGeo.clone();
    right.applyMatrix4(m4);
    geos.push(right);
  }
  const frond = mergeAndDispose(geos, stem);
  if (leafGeo !== frond) leafGeo.dispose();
  return frond;
}

/** 3-bract magenta flower cluster for Bougainvillea */
function buildBractGeo(size: number): THREE.BufferGeometry {
  const geos: THREE.BufferGeometry[] = [];
  const bract = buildLeafGeo(size * 0.8, size, size * 0.2);
  const m4 = new THREE.Matrix4();
  const q = new THREE.Quaternion();
  const p = new THREE.Vector3();
  const s = new THREE.Vector3(1, 1, 1);
  for (let i = 0; i < 3; i++) {
    q.setFromEuler(new THREE.Euler(0.5, i * (Math.PI * 2 / 3), 0, 'YXZ'));
    m4.compose(p, q, s);
    const b = bract.clone();
    b.applyMatrix4(m4);
    geos.push(b);
  }
  return mergeAndDispose(geos, bract);
}

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

interface CardInstance {
  pos: THREE.Vector3;
  euler: THREE.Euler;
  scale: number;
  tint: THREE.Color;
}

function instancedCards(
  name: string,
  mat: THREE.Material,
  cards: CardInstance[],
  geo: THREE.BufferGeometry
): THREE.InstancedMesh {
  const mesh = new THREE.InstancedMesh(geo, mat, Math.max(1, cards.length));
  const m4 = new THREE.Matrix4();
  const q = new THREE.Quaternion();
  const sc = new THREE.Vector3();
  cards.forEach((c, i) => {
    q.setFromEuler(c.euler);
    sc.setScalar(c.scale);
    m4.compose(c.pos, q, sc);
    mesh.setMatrixAt(i, m4);
    mesh.setColorAt(i, c.tint);
  });
  mesh.count = cards.length;
  mesh.name = name;
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
  return mesh;
}

function branchGeo(a: THREE.Vector3, b: THREE.Vector3, r0: number, r1: number): THREE.BufferGeometry {
  const dir = new THREE.Vector3().subVectors(b, a);
  const len = Math.max(0.01, dir.length());
  const geo = new THREE.CylinderGeometry(r1, r0, len, 5, 1);
  geo.translate(0, len / 2, 0);
  const quat = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir.clone().normalize());
  geo.applyQuaternion(quat);
  geo.translate(a.x, a.y, a.z);
  return geo;
}

function mergedMesh(name: string, geos: THREE.BufferGeometry[], mat: THREE.Material): THREE.Mesh {
  const merged = mergeGeometries(geos, false) ?? geos[0];
  geos.forEach((g) => { if (g !== merged) g.dispose(); });
  const mesh = new THREE.Mesh(merged, mat);
  mesh.name = name;
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  return mesh;
}

function finish(group: THREE.Group, species: PlantSpecies): THREE.Group {
  let leaves = 0;
  let draws = 0;
  group.traverse((o) => {
    const im = o as THREE.InstancedMesh;
    if (im.isInstancedMesh) { leaves += im.count; draws += 1; }
    else if ((o as THREE.Mesh).isMesh) draws += 1;
  });
  group.userData.plantStats = { species, leafInstances: leaves, drawCalls: draws };
  group.name = `Plant_${species}`;
  return group;
}

// ---------------------------------------------------------------------------
// Plant Builders
// ---------------------------------------------------------------------------

export function buildNeemTree(heightFt: number, widthFt: number, seed = 1): THREE.Group {
  const rnd = mulberry(seed * 7919 + 13);
  const group = new THREE.Group();
  const branches: THREE.BufferGeometry[] = [];
  const cards: CardInstance[] = [];
  const trunkH = heightFt * 0.42;
  const canopyR = Math.max(1.2, widthFt * 0.52);
  const sprayGeo = buildSprayGeo(canopyR * 0.4);

  const grow = (base: THREE.Vector3, dir: THREE.Vector3, len: number, r: number, depth: number) => {
    const end = base.clone().addScaledVector(dir, len);
    branches.push(branchGeo(base, end, r, r * 0.68));
    if (depth <= 0 || r < 0.035) {
      for (let i = 0; i < 10; i++) { // v17.90 fuller canopy (was sparse cartoon)
        cards.push({
          pos: end.clone().add(new THREE.Vector3((rnd() - 0.5) * 0.5, (rnd() - 0.5) * 0.4, (rnd() - 0.5) * 0.5)),
          euler: new THREE.Euler(0.5 + rnd() * 0.9, rnd() * Math.PI * 2, (rnd() - 0.5) * 0.7, 'YXZ'),
          scale: 0.85 + rnd() * 0.5,
          tint: new THREE.Color(rnd() > 0.5 ? '#576B4B' : '#788C68'),
        });
      }
      return;
    }
    const kids = depth >= 3 ? 3 : 2 + (rnd() > 0.45 ? 1 : 0);
    for (let i = 0; i < kids; i++) {
      const nd = dir.clone();
      nd.x += (rnd() - 0.5) * 1.15;
      nd.z += (rnd() - 0.5) * 1.15;
      nd.y += 0.25 + rnd() * 0.45;
      nd.normalize();
      grow(end, nd, len * (0.68 + rnd() * 0.14), r * 0.66, depth - 1);
    }
  };

  const mid = new THREE.Vector3((rnd() - 0.5) * 0.14 * trunkH, trunkH * 0.55, (rnd() - 0.5) * 0.2);
  const top = new THREE.Vector3((rnd() - 0.5) * 0.14 * trunkH, trunkH, mid.z);
  branches.push(branchGeo(new THREE.Vector3(0, -0.1, 0), mid, Math.max(0.16, heightFt * 0.022), Math.max(0.12, heightFt * 0.017)));
  branches.push(branchGeo(mid, top, Math.max(0.12, heightFt * 0.017), Math.max(0.09, heightFt * 0.013)));
  
  for (let i = 0; i < 5; i++) {
    const a = (i / 5) * Math.PI * 2 + rnd() * 0.8;
    const dir = new THREE.Vector3(Math.cos(a) * (0.55 + rnd() * 0.3), 0.85 + rnd() * 0.4, Math.sin(a) * (0.55 + rnd() * 0.3)).normalize();
    grow(top, dir, heightFt * 0.20, Math.max(0.07, heightFt * 0.011), 3);
  }

  group.add(mergedMesh('NeemBranches', branches, barkMat('#5C4E40')));
  group.add(instancedCards('NeemLeaves', getFoliageMat('#576B4B'), cards, sprayGeo));
  return finish(group, 'neem');
}

export function buildPalmTree(heightFt: number, widthFt: number, seed = 1): THREE.Group {
  const rnd = mulberry(seed * 104729 + 7);
  const group = new THREE.Group();
  const trunkGeos: THREE.BufferGeometry[] = [];
  const leanDir = rnd() * Math.PI * 2;
  const leanAmt = 0.10 + rnd() * 0.10;
  let prev = new THREE.Vector3(0, -0.1, 0);
  const rBase = Math.max(0.14, heightFt * 0.016);
  
  for (let i = 1; i <= 9; i++) {
    const t = i / 9;
    const bend = leanAmt * heightFt * t * t;
    const p = new THREE.Vector3(Math.cos(leanDir) * bend, heightFt * 0.82 * t, Math.sin(leanDir) * bend);
    trunkGeos.push(branchGeo(prev, p, rBase * (1 - t * 0.45) * (i % 2 ? 1.06 : 0.96), rBase * (1 - (t + 0.1) * 0.45)));
    prev = p;
  }
  group.add(mergedMesh('PalmTrunk', trunkGeos, barkMat('#6A5A4A')));

  const frondLen = Math.max(2.2, Math.min(widthFt * 0.62, heightFt * 0.34));
  const frondGeo = buildFrondGeo(frondLen);
  const cards: CardInstance[] = [];
  
  for (let i = 0; i < 30; i++) { // v17.90 fuller palm crown
    const a = (i / 30) * Math.PI * 2 + rnd() * 0.35;
    const pitch = 0.52 - (i % 3) * 0.36 + rnd() * 0.16;
    cards.push({
      pos: prev.clone(),
      euler: new THREE.Euler(0, -a, pitch, 'YZX'),
      scale: 0.88 + rnd() * 0.26,
      tint: new THREE.Color(rnd() > 0.5 ? '#576B4B' : '#788C68'),
    });
  }
  cards.push({ pos: prev.clone(), euler: new THREE.Euler(0, rnd() * Math.PI, 1.15, 'YZX'), scale: 0.72, tint: new THREE.Color('#9BAE86') });
  
  group.add(instancedCards('PalmFronds', getFoliageMat('#576B4B'), cards, frondGeo));
  return finish(group, 'palm');
}

export function buildBougainvillea(widthFt: number, heightFt: number, seed = 1, trailing = false): THREE.Group {
  const rnd = mulberry(seed * 31337 + 3);
  const group = new THREE.Group();
  const stems: THREE.BufferGeometry[] = [];
  const leafCards: CardInstance[] = [];
  const bractCards: CardInstance[] = [];
  const leafGeo = buildLeafGeo(0.15, 0.3, 0.05);
  const bractGeo = buildBractGeo(0.25);
  
  const strands = Math.max(4, Math.round(widthFt / 0.55));
  for (let i = 0; i < strands; i++) {
    const sx = (i / Math.max(1, strands - 1) - 0.5) * widthFt * 0.9;
    const sway = (rnd() - 0.5) * 0.7;
    const len = heightFt * (0.72 + rnd() * 0.3);
    let prev = new THREE.Vector3(sx, trailing ? 0 : -heightFt / 2, (rnd() - 0.5) * 0.3);
    
    for (let sIdx = 1; sIdx <= 5; sIdx++) {
      const t = sIdx / 5;
      const p = new THREE.Vector3(
        sx + Math.sin(t * 4 + i) * 0.22 + sway * t,
        trailing ? -len * t : -heightFt / 2 + len * t,
        (rnd() - 0.5) * 0.35 + t * 0.25
      );
      stems.push(branchGeo(prev, p, 0.045, 0.03));
      prev = p;
      
      const density = trailing ? 1 - t * 0.35 : 0.45 + t * 0.55;
      if (rnd() < density + 0.25) {
        leafCards.push({
          pos: p.clone(),
          euler: new THREE.Euler((rnd() - 0.5) * 1.4, rnd() * Math.PI * 2, (rnd() - 0.5) * 1.2, 'YXZ'),
          scale: 0.85 + rnd() * 0.7,
          tint: new THREE.Color(rnd() > 0.5 ? '#3D4E35' : '#576B4B'),
        });
      }
      if (rnd() < density) {
        bractCards.push({
          pos: p.clone().add(new THREE.Vector3((rnd() - 0.5) * 0.4, (rnd() - 0.5) * 0.3, 0.18 + rnd() * 0.2)),
          euler: new THREE.Euler((rnd() - 0.5) * 1.1, rnd() * Math.PI * 2, (rnd() - 0.5) * 1.0, 'YXZ'),
          scale: 0.8 + rnd() * 0.75,
          tint: new THREE.Color(rnd() > 0.6 ? '#B8295C' : '#CF4574'),
        });
      }
    }
  }
  group.add(mergedMesh('BougainvilleaStems', stems, barkMat('#5C4E40')));
  group.add(instancedCards('BougainvilleaLeaves', getFoliageMat('#3D4E35'), leafCards, leafGeo));
  group.add(instancedCards('BougainvilleaBracts', getFoliageMat('#B8295C'), bractCards, bractGeo));
  return finish(group, 'bougainvillea');
}

export function buildShrubPlant(radiusFt: number, seed = 1): THREE.Group {
  const rnd = mulberry(seed * 15485863 + 5);
  const group = new THREE.Group();
  const twigs: THREE.BufferGeometry[] = [];
  const cards: CardInstance[] = [];
  const leafGeo = buildLeafGeo(radiusFt * 0.25, radiusFt * 0.5, radiusFt * 0.08);

  const n = Math.round(60 + radiusFt * 50);
  for (let i = 0; i < n; i++) {
    const a = i * 2.39996 + rnd() * 0.5;
    const y = 1 - (i / Math.max(1, n - 1)) * 1.55 + (rnd() - 0.5) * 0.25;
    const ring = Math.sqrt(Math.max(0, 1 - y * y));
    const d = radiusFt * (0.7 + rnd() * 0.3);
    const pos = new THREE.Vector3(Math.cos(a) * ring * d, y * d, Math.sin(a) * ring * d);

    if (i % 5 === 0) twigs.push(branchGeo(new THREE.Vector3(0, 0, 0), pos, 0.02, 0.01));

    const isSunlit = y > 0.3;
    const color = isSunlit ? (rnd() > 0.5 ? '#788C68' : '#9BAE86') : (rnd() > 0.5 ? '#576B4B' : '#3D4E35');
    cards.push({
      pos,
      euler: new THREE.Euler((rnd() - 0.5) * 1.5, a + Math.PI / 2 + (rnd() - 0.5) * 0.8, (rnd() - 0.5) * 1.2, 'YXZ'),
      scale: 0.7 + rnd() * 0.4,
      tint: new THREE.Color(color),
    });
  }
  if (twigs.length > 0) group.add(mergedMesh('ShrubTwigs', twigs, barkMat('#3E352B')));
  group.add(instancedCards('ShrubLeaves', getFoliageMat('#576B4B'), cards, leafGeo));
  return finish(group, 'shrub');
}

export function buildTropicalPlant(scaleFt: number, seed = 1): THREE.Group {
  const rnd = mulberry(seed * 271828 + 11);
  const group = new THREE.Group();
  const stems: THREE.BufferGeometry[] = [];
  const cards: CardInstance[] = [];
  const leafGeo = buildLeafGeo(scaleFt * 0.6, scaleFt * 1.2, scaleFt * 0.15);
  
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * Math.PI * 2 + rnd() * 0.5;
    const len = scaleFt * (1.2 + rnd() * 0.8);
    const midP = new THREE.Vector3(Math.cos(a) * len * 0.4, len * 0.7, Math.sin(a) * len * 0.4);
    stems.push(branchGeo(new THREE.Vector3(0, 0, 0), midP, 0.04 * scaleFt, 0.02 * scaleFt));
    cards.push({
      pos: midP,
      euler: new THREE.Euler(0.4 + rnd() * 0.3, -a + Math.PI / 2, 0, 'YZX'),
      scale: 1,
      tint: new THREE.Color(rnd() > 0.5 ? '#576B4B' : '#788C68'),
    });
  }
  group.add(mergedMesh('TropicalStems', stems, barkMat('#576B4B')));
  group.add(instancedCards('TropicalLeaves', getFoliageMat('#576B4B'), cards, leafGeo));
  return finish(group, 'tropical');
}

export function buildAgavePlant(radiusFt: number, seed = 1): THREE.Group {
  const rnd = mulberry(seed);
  const group = new THREE.Group();
  const leafGeo = buildLeafGeo(radiusFt * 0.2, radiusFt, radiusFt * 0.1);
  const cards: CardInstance[] = [];
  
  for (let i = 0; i < 18; i++) {
    const tier = i < 6 ? 0 : (i < 13 ? 1 : 2);
    const a = (i / 18) * Math.PI * 2 + rnd() * 0.1;
    const pitch = 1.2 - tier * 0.3 + rnd() * 0.2;
    cards.push({
      pos: new THREE.Vector3(0, 0, 0),
      euler: new THREE.Euler(pitch, a, 0, 'YXZ'),
      scale: 1 - tier * 0.2,
      tint: new THREE.Color(tier === 0 ? '#3D4E35' : (tier === 1 ? '#576B4B' : '#788C68'))
    });
  }
  group.add(instancedCards('AgaveLeaves', getFoliageMat('#576B4B'), cards, leafGeo));
  return finish(group, 'agave');
}

export function buildFountainGrass(scaleFt: number, seed = 1): THREE.Group {
  const rnd = mulberry(seed * 42 + 1);
  const group = new THREE.Group();
  const bladeGeo = buildBladeGeo(scaleFt * 0.08, scaleFt, scaleFt * 0.4);
  const cards: CardInstance[] = [];
  
  for (let i = 0; i < 24; i++) {
    const a = (i / 24) * Math.PI * 2 + rnd() * 0.2;
    const pitch = 0.3 + rnd() * 0.4;
    cards.push({
      pos: new THREE.Vector3(0, 0, 0),
      euler: new THREE.Euler(pitch, a, 0, 'YXZ'),
      scale: 0.7 + rnd() * 0.4,
      tint: new THREE.Color(rnd() > 0.5 ? '#788C68' : '#9BAE86')
    });
  }
  group.add(instancedCards('GrassBlades', getFoliageMat('#788C68'), cards, bladeGeo));
  return finish(group, 'grass');
}

export function buildCascadingVines(widthFt: number, heightFt: number, seed = 1): THREE.Group {
  return buildBougainvillea(widthFt, heightFt, seed, true);
}
