/**
 * Stage 10 — Parametric plants (own implementation).
 *
 * Species: neem (recursive tapered branching + instanced leaflet-spray
 * cards), palm (curved ringed trunk + instanced feather fronds + nuts),
 * bougainvillea (climbing/trailing stems + instanced leaf cards + magenta
 * bract clusters), shrub (instanced leaf cards on an ellipsoid shell over
 * a dark core), tropical frond plant. Patterns follow the general
 * recursive-branching / instanced-leaf approach popularised by ez-tree
 * (MIT); all code and canvas textures here are original, written for
 * Facade Studio — no ez-tree source or assets were copied.
 *
 * Every species is a handful of draw calls: merged branch geometry +
 * one InstancedMesh per leaf/frond/bract type, deterministic per seed.
 * 2D counterparts live in archPlantsSvg.tsx (same silhouette/palette).
 */
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

export type PlantSpecies = 'neem' | 'palm' | 'bougainvillea' | 'shrub' | 'tropical';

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
// Procedural alpha textures (canvas, cached, no asset files)
// ---------------------------------------------------------------------------

const texCache = new Map<string, THREE.CanvasTexture>();

function canvasTex(key: string, size: number, draw: (x: CanvasRenderingContext2D, s: number) => void): THREE.CanvasTexture {
  const hit = texCache.get(key);
  if (hit) return hit;
  const c = document.createElement('canvas');
  c.width = size; c.height = size;
  const x = c.getContext('2d')!;
  draw(x, size);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  texCache.set(key, t);
  return t;
}

/** Neem spray: central rachis with paired serrated leaflets. */
function neemSprayTex(): THREE.CanvasTexture {
  return canvasTex('neem-spray', 256, (x, s) => {
    const rnd = mulberry(4102);
    x.clearRect(0, 0, s, s);
    x.strokeStyle = '#4A5A33'; x.lineWidth = 3; x.lineCap = 'round';
    x.beginPath(); x.moveTo(s * 0.5, s * 0.98); x.quadraticCurveTo(s * 0.48, s * 0.5, s * 0.52, s * 0.04); x.stroke();
    const greens = ['#3E6B2F', '#4E7D3A', '#5C8F46', '#6FA055', '#87B06A'];
    for (let i = 0; i < 13; i++) {
      const t = i / 12;
      const cy = s * (0.92 - t * 0.82);
      const len = s * (0.34 - Math.abs(t - 0.45) * 0.28);
      for (const dir of [-1, 1]) {
        const ang = dir * (0.85 - t * 0.25);
        const tipX = s * 0.5 + Math.sin(ang) * len;
        const tipY = cy - Math.cos(ang) * len * 0.55;
        x.fillStyle = greens[Math.floor(rnd() * greens.length)];
        x.beginPath();
        x.moveTo(s * 0.5, cy);
        x.quadraticCurveTo(s * 0.5 + Math.sin(ang) * len * 0.55, cy - len * 0.30, tipX, tipY);
        x.quadraticCurveTo(s * 0.5 + Math.sin(ang) * len * 0.5, cy - len * 0.02, s * 0.5, cy + 4);
        x.fill();
      }
    }
  });
}

/** Dense small-leaf cluster card (shrub / bougainvillea foliage). */
function leafClusterTex(): THREE.CanvasTexture {
  return canvasTex('leaf-cluster', 256, (x, s) => {
    const rnd = mulberry(777);
    x.clearRect(0, 0, s, s);
    const greens = ['#2F5D2E', '#3E7C3A', '#4E8F43', '#65A34E', '#7FB45F'];
    for (let i = 0; i < 150; i++) {
      const a = rnd() * Math.PI * 2;
      const d = Math.sqrt(rnd()) * s * 0.44;
      const cx = s / 2 + Math.cos(a) * d;
      const cy = s / 2 + Math.sin(a) * d * 0.92;
      const r = s * (0.035 + rnd() * 0.045);
      x.fillStyle = greens[Math.floor(rnd() * greens.length)];
      x.save(); x.translate(cx, cy); x.rotate(rnd() * Math.PI);
      x.beginPath(); x.ellipse(0, 0, r * 1.7, r, 0, 0, Math.PI * 2); x.fill();
      x.restore();
    }
  });
}

/** Palm feather frond: rachis + many thin leaflets, tip drooping. */
function palmFrondTex(): THREE.CanvasTexture {
  return canvasTex('palm-frond', 256, (x, s) => {
    const rnd = mulberry(90210);
    x.clearRect(0, 0, s, s);
    const greens = ['#3E7C3A', '#4E8F43', '#5FA34E', '#74AC58'];
    x.lineCap = 'round';
    for (let i = 0; i < 46; i++) {
      const t = i / 45;
      const bx = s * (0.06 + t * 0.88);
      const by = s * (0.72 - Math.sin(t * Math.PI * 0.62) * 0.42 + t * t * 0.30);
      const len = s * (0.30 * Math.sin(Math.min(1, t * 1.25) * Math.PI * 0.72) + 0.03);
      for (const dir of [-1, 1]) {
        x.strokeStyle = greens[Math.floor(rnd() * greens.length)];
        x.lineWidth = 2.6 - t * 1.1;
        x.beginPath();
        x.moveTo(bx, by);
        x.quadraticCurveTo(bx + len * 0.32, by + dir * len * 0.62, bx + len * 0.52, by + dir * len);
        x.stroke();
      }
    }
    x.strokeStyle = '#5A6B35'; x.lineWidth = 4;
    x.beginPath(); x.moveTo(s * 0.03, s * 0.76);
    x.quadraticCurveTo(s * 0.5, s * 0.30, s * 0.97, s * 0.62); x.stroke();
  });
}

/** Bougainvillea bract cluster: magenta/pink papery bracts + leaves. */
function bractTex(): THREE.CanvasTexture {
  return canvasTex('bougainvillea-bract', 256, (x, s) => {
    const rnd = mulberry(31337);
    x.clearRect(0, 0, s, s);
    const greens = ['#35663A', '#47804A', '#5C9455'];
    for (let i = 0; i < 60; i++) {
      const a = rnd() * Math.PI * 2;
      const d = Math.sqrt(rnd()) * s * 0.42;
      x.fillStyle = greens[Math.floor(rnd() * greens.length)];
      x.save();
      x.translate(s / 2 + Math.cos(a) * d, s / 2 + Math.sin(a) * d);
      x.rotate(rnd() * Math.PI);
      x.beginPath(); x.ellipse(0, 0, s * 0.055, s * 0.034, 0, 0, Math.PI * 2); x.fill();
      x.restore();
    }
    const pinks = ['#C2185B', '#D81B74', '#E0408A', '#AD1457', '#F06292'];
    for (let i = 0; i < 85; i++) {
      const a = rnd() * Math.PI * 2;
      const d = Math.sqrt(rnd()) * s * 0.45;
      const cx = s / 2 + Math.cos(a) * d;
      const cy = s / 2 + Math.sin(a) * d * 0.94;
      const r = s * (0.026 + rnd() * 0.03);
      x.fillStyle = pinks[Math.floor(rnd() * pinks.length)];
      for (let p = 0; p < 3; p++) {
        const pa = (p / 3) * Math.PI * 2 + rnd();
        x.beginPath();
        x.ellipse(cx + Math.cos(pa) * r * 0.7, cy + Math.sin(pa) * r * 0.7, r, r * 0.72, pa, 0, Math.PI * 2);
        x.fill();
      }
      x.fillStyle = '#FFF3E0';
      x.beginPath(); x.arc(cx, cy, r * 0.22, 0, Math.PI * 2); x.fill();
    }
  });
}

const matCache = new Map<string, THREE.MeshStandardMaterial>();
function leafCardMat(key: string, tex: THREE.CanvasTexture): THREE.MeshStandardMaterial {
  const hit = matCache.get(key);
  if (hit) return hit;
  const m = new THREE.MeshStandardMaterial({
    map: tex,
    alphaTest: 0.28,
    side: THREE.DoubleSide,
    roughness: 0.95,
    metalness: 0,
    envMapIntensity: 0.35,
  });
  m.userData.__leafCard = true;
  m.userData.__exactHex = key === 'bract' ? '#C2185B' : '#4E7D3A';
  matCache.set(key, m);
  return m;
}

function barkMat(color = '#5A4230'): THREE.MeshStandardMaterial {
  const key = `bark|${color}`;
  const hit = matCache.get(key);
  if (hit) return hit;
  const barkTex = canvasTex('bark-streaks', 256, (x, sz) => {
    const r = mulberry(5150); x.fillStyle = '#8A7460'; x.fillRect(0, 0, sz, sz);
    for (let i = 0; i < 220; i++) { const bx = r() * sz; x.strokeStyle = `rgba(${40 + r() * 50 | 0},${30 + r() * 38 | 0},${20 + r() * 26 | 0},${0.35 + r() * 0.4})`; x.lineWidth = 1 + r() * 3; x.beginPath(); x.moveTo(bx, 0); x.quadraticCurveTo(bx + (r() - 0.5) * 14, sz / 2, bx + (r() - 0.5) * 10, sz); x.stroke(); }
  });
  barkTex.wrapS = barkTex.wrapT = THREE.RepeatWrapping;
  const m = new THREE.MeshStandardMaterial({ color, map: barkTex, bumpMap: barkTex, bumpScale: 0.6, roughness: 0.98, envMapIntensity: 0.3 });
  matCache.set(key, m);
  return m;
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
  aspect = 1
): THREE.InstancedMesh {
  const geo = new THREE.PlaneGeometry(aspect, 1);
  geo.translate(0, 0.5, 0); // pivot at card base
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

function tint(rnd: () => number, warm = 0): THREE.Color {
  const v = 0.60 + rnd() * 0.34;
  return new THREE.Color(v * (1 + warm * 0.06), v, v * (1 - warm * 0.08));
}

/** Tapered branch segment geometry between two points. */
function branchGeo(a: THREE.Vector3, b: THREE.Vector3, r0: number, r1: number): THREE.BufferGeometry {
  const dir = new THREE.Vector3().subVectors(b, a);
  const len = Math.max(0.01, dir.length());
  const geo = new THREE.CylinderGeometry(r1, r0, len, 7, 1);
  geo.translate(0, len / 2, 0);
  const quat = new THREE.Quaternion().setFromUnitVectors(
    new THREE.Vector3(0, 1, 0),
    dir.clone().normalize()
  );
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
  const stats: PlantStats = { species, leafInstances: leaves, drawCalls: draws };
  group.userData.plantStats = stats;
  group.name = `Plant_${species}`;
  return group;
}

// ---------------------------------------------------------------------------
// Neem: recursive branching, drooping leaflet sprays at branch tips
// ---------------------------------------------------------------------------

export function buildNeemTree(heightFt: number, widthFt: number, seed = 1): THREE.Group {
  const rnd = mulberry(seed * 7919 + 13);
  const group = new THREE.Group();
  const branches: THREE.BufferGeometry[] = [];
  const cards: CardInstance[] = [];
  const trunkH = heightFt * 0.42;
  const canopyR = Math.max(1.2, widthFt * 0.52);

  const grow = (base: THREE.Vector3, dir: THREE.Vector3, len: number, r: number, depth: number) => {
    const end = base.clone().addScaledVector(dir, len);
    branches.push(branchGeo(base, end, r, r * 0.68));
    if (depth <= 0 || r < 0.035) {
      // Spray cluster at the tip: cards fanning out + drooping
      const n = 14; // v17.21 denser smaller cards
      for (let i = 0; i < n; i++) {
        const a = rnd() * Math.PI * 2;
        const tilt = 0.5 + rnd() * 0.9;
        cards.push({
          pos: end.clone().add(new THREE.Vector3((rnd() - 0.5) * 0.5, (rnd() - 0.5) * 0.4, (rnd() - 0.5) * 0.5)),
          euler: new THREE.Euler(tilt, a, (rnd() - 0.5) * 0.7, 'YXZ'),
          scale: canopyR * (0.26 + rnd() * 0.2),
          tint: tint(rnd),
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
      // Keep canopy inside the element width
      const reach = Math.hypot(end.x, end.z);
      if (reach > canopyR * 0.8) { nd.x -= end.x * 0.12; nd.z -= end.z * 0.12; nd.normalize(); }
      grow(end, nd, len * (0.68 + rnd() * 0.14), r * 0.66, depth - 1);
    }
  };

  // Slightly leaning trunk in two segments, then 4-5 main limbs
  const lean = (rnd() - 0.5) * 0.14;
  const mid = new THREE.Vector3(lean * trunkH * 0.5, trunkH * 0.55, (rnd() - 0.5) * 0.2);
  const top = new THREE.Vector3(lean * trunkH, trunkH, mid.z);
  branches.push(branchGeo(new THREE.Vector3(0, -0.1, 0), mid, Math.max(0.16, heightFt * 0.022), Math.max(0.12, heightFt * 0.017)));
  branches.push(branchGeo(mid, top, Math.max(0.12, heightFt * 0.017), Math.max(0.09, heightFt * 0.013)));
  const limbs = 5;
  for (let i = 0; i < limbs; i++) {
    const a = (i / limbs) * Math.PI * 2 + rnd() * 0.8;
    const dir = new THREE.Vector3(Math.cos(a) * (0.55 + rnd() * 0.3), 0.85 + rnd() * 0.4, Math.sin(a) * (0.55 + rnd() * 0.3)).normalize();
    grow(top, dir, heightFt * 0.20, Math.max(0.07, heightFt * 0.011), 3);
  }
  // Inner canopy fill so the crown reads dense from the front
  const fill = Math.round(70 + canopyR * 16);
  for (let i = 0; i < fill; i++) {
    const a = rnd() * Math.PI * 2;
    const d = Math.sqrt(rnd()) * canopyR * 0.78;
    cards.push({
      pos: new THREE.Vector3(
        top.x + Math.cos(a) * d,
        trunkH + heightFt * (0.16 + rnd() * 0.34),
        Math.sin(a) * d * 0.85
      ),
      euler: new THREE.Euler(0.4 + rnd() * 1.1, rnd() * Math.PI * 2, (rnd() - 0.5) * 0.8, 'YXZ'),
      scale: canopyR * (0.3 + rnd() * 0.22),
      tint: tint(rnd),
    });
  }
  group.add(mergedMesh('NeemTreeBranches', branches, barkMat('#5A4230')));
  group.add(instancedCards('NeemLeafSprays', leafCardMat('neem', neemSprayTex()), cards));
  return finish(group, 'neem');
}

// ---------------------------------------------------------------------------
// Palm: curved ringed trunk, feather fronds, coconut cluster
// ---------------------------------------------------------------------------

export function buildPalmTree(heightFt: number, widthFt: number, seed = 1): THREE.Group {
  const rnd = mulberry(seed * 104729 + 7);
  const group = new THREE.Group();
  const leanDir = rnd() * Math.PI * 2;
  const leanAmt = 0.10 + rnd() * 0.10;
  const trunkGeos: THREE.BufferGeometry[] = [];
  const segs = 9;
  let prev = new THREE.Vector3(0, -0.1, 0);
  const rBase = Math.max(0.14, heightFt * 0.016);
  for (let i = 1; i <= segs; i++) {
    const t = i / segs;
    const bend = leanAmt * heightFt * t * t;
    const p = new THREE.Vector3(Math.cos(leanDir) * bend, heightFt * 0.82 * t, Math.sin(leanDir) * bend);
    trunkGeos.push(branchGeo(prev, p, rBase * (1 - t * 0.45) * (i % 2 ? 1.06 : 0.96), rBase * (1 - (t + 0.1) * 0.45)));
    prev = p;
  }
  const crown = prev.clone();
  group.add(mergedMesh('PalmTreeTrunk', trunkGeos, barkMat('#7A6248')));

  // Coconuts
  const nutGeos: THREE.BufferGeometry[] = [];
  for (let i = 0; i < 7; i++) {
    const a = rnd() * Math.PI * 2;
    const g = new THREE.IcosahedronGeometry(0.17 + rnd() * 0.06, 1);
    g.translate(crown.x + Math.cos(a) * 0.34, crown.y - 0.22 - rnd() * 0.2, crown.z + Math.sin(a) * 0.34);
    nutGeos.push(g);
  }
  group.add(mergedMesh('PalmCoconuts', nutGeos, barkMat('#6B7A3A')));

  const frondLen = Math.max(2.2, Math.min(widthFt * 0.62, heightFt * 0.34));
  const cards: CardInstance[] = [];
  const fronds = 26;
  for (let i = 0; i < fronds; i++) {
    const a = (i / fronds) * Math.PI * 2 + rnd() * 0.35;
    const layer = i % 3;
    const pitch = 0.52 - layer * 0.36 + rnd() * 0.16; // upper fronds lift, lower droop
    cards.push({
      pos: crown.clone(),
      euler: new THREE.Euler(0, -a, pitch, 'YZX'),
      scale: frondLen * (0.88 + rnd() * 0.26),
      tint: tint(rnd, 0.4),
    });
  }
  // Spear leaf upright in the centre
  cards.push({
    pos: crown.clone(),
    euler: new THREE.Euler(0, rnd() * Math.PI, 1.15, 'YZX'),
    scale: frondLen * 0.72,
    tint: tint(rnd, 0.4),
  });
  const frondMesh = instancedCards('PalmLeafFronds', leafCardMat('palm', palmFrondTex()), cards, 1);
  // Frond card pivot: base at left edge, extends +x
  frondMesh.geometry.translate(0.5, -0.5, 0);
  group.add(frondMesh);
  return finish(group, 'palm');
}

// ---------------------------------------------------------------------------
// Bougainvillea: climbing stems over a support / trailing from a trough
// ---------------------------------------------------------------------------

export function buildBougainvillea(
  widthFt: number,
  heightFt: number,
  seed = 1,
  trailing = false
): THREE.Group {
  const rnd = mulberry(seed * 31337 + 3);
  const group = new THREE.Group();
  const stems: THREE.BufferGeometry[] = [];
  const leafCards: CardInstance[] = [];
  const bractCards: CardInstance[] = [];
  const strands = Math.max(4, Math.round(widthFt / 0.55));
  for (let i = 0; i < strands; i++) {
    const sx = (i / Math.max(1, strands - 1) - 0.5) * widthFt * 0.9;
    const sway = (rnd() - 0.5) * 0.7;
    const len = heightFt * (0.72 + rnd() * 0.3);
    let prev = new THREE.Vector3(sx, trailing ? 0 : -heightFt / 2, (rnd() - 0.5) * 0.3);
    const steps = 5;
    for (let sIdx = 1; sIdx <= steps; sIdx++) {
      const t = sIdx / steps;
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
          tint: tint(rnd),
        });
      }
      if (rnd() < density) {
        bractCards.push({
          pos: p.clone().add(new THREE.Vector3((rnd() - 0.5) * 0.4, (rnd() - 0.5) * 0.3, 0.18 + rnd() * 0.2)),
          euler: new THREE.Euler((rnd() - 0.5) * 1.1, rnd() * Math.PI * 2, (rnd() - 0.5) * 1.0, 'YXZ'),
          scale: 0.8 + rnd() * 0.75,
          tint: tint(rnd, 0.5),
        });
      }
    }
  }
  group.add(mergedMesh('BougainvilleaVineStems', stems, barkMat('#4E5A35')));
  group.add(instancedCards('BougainvilleaLeafCards', leafCardMat('cluster', leafClusterTex()), leafCards));
  group.add(instancedCards('BougainvilleaBractCards', leafCardMat('bract', bractTex()), bractCards));
  return finish(group, 'bougainvillea');
}

// ---------------------------------------------------------------------------
// Shrub: leaf cards on an ellipsoid shell + dark inner core
// ---------------------------------------------------------------------------

export function buildShrubPlant(radiusFt: number, seed = 1): THREE.Group {
  const rnd = mulberry(seed * 15485863 + 5);
  const group = new THREE.Group();
  const core = new THREE.Mesh(
    new THREE.IcosahedronGeometry(radiusFt * 0.82, 1),
    new THREE.MeshStandardMaterial({ color: '#2C4A2A', roughness: 1 })
  );
  core.name = 'ShrubCore';
  core.scale.set(1.15, 0.82, 1.05);
  core.castShadow = true;
  core.receiveShadow = true;
  group.add(core);
  const cards: CardInstance[] = [];
  const n = Math.round(46 + radiusFt * 42);
  for (let i = 0; i < n; i++) {
    // Fibonacci-ish shell points with jitter, biased to the sunlit top
    const a = i * 2.39996 + rnd() * 0.5;
    const y = 1 - (i / Math.max(1, n - 1)) * 1.55 + (rnd() - 0.5) * 0.25;
    const ring = Math.sqrt(Math.max(0, 1 - y * y));
    const d = radiusFt * (0.78 + rnd() * 0.3);
    cards.push({
      pos: new THREE.Vector3(Math.cos(a) * ring * d * 1.12, y * d * 0.8, Math.sin(a) * ring * d),
      euler: new THREE.Euler((rnd() - 0.5) * 1.5, a + Math.PI / 2 + (rnd() - 0.5) * 0.8, (rnd() - 0.5) * 1.2, 'YXZ'),
      scale: radiusFt * (0.62 + rnd() * 0.42),
      tint: tint(rnd, y > 0.3 ? 0.7 : 0),
    });
  }
  group.add(instancedCards('ShrubLeafCards', leafCardMat('cluster', leafClusterTex()), cards));
  return finish(group, 'shrub');
}

// ---------------------------------------------------------------------------
// Tropical frond plant (planter beds / potted): arching frond cards
// ---------------------------------------------------------------------------

export function buildTropicalPlant(scaleFt: number, seed = 1): THREE.Group {
  const rnd = mulberry(seed * 271828 + 11);
  const group = new THREE.Group();
  const stems: THREE.BufferGeometry[] = [];
  const cards: CardInstance[] = [];
  const n = 11;
  for (let i = 0; i < n; i++) {
    const a = (i / n) * Math.PI * 2 + rnd() * 0.5;
    const len = scaleFt * (1.7 + rnd() * 0.9);
    const base = new THREE.Vector3(0, 0, 0);
    const midP = new THREE.Vector3(Math.cos(a) * len * 0.22, len * 0.42, Math.sin(a) * len * 0.22);
    stems.push(branchGeo(base, midP, 0.05 * scaleFt, 0.035 * scaleFt));
    cards.push({
      pos: midP,
      euler: new THREE.Euler(0, -a, 0.25 - rnd() * 0.55, 'YZX'),
      scale: len * 0.95,
      tint: tint(rnd, 0.3),
    });
  }
  group.add(mergedMesh('TropicalPlantStems', stems, barkMat('#4A6B35')));
  const fronds = instancedCards('TropicalLeafFronds', leafCardMat('palm', palmFrondTex()), cards, 1);
  fronds.geometry.translate(0.5, -0.5, 0);
  group.add(fronds);
  return finish(group, 'tropical');
}
