/**
 * Studio 3D Pro audit matrix: every library kind x Premium On/Off x
 * Depth On/Off. Counts base builder primitives, premium trim primitives,
 * direct meshes, material variety and trim Z extent. Fails on unrouted /
 * zero-geometry kinds, premium producing nothing, or Depth Off failing to
 * compress premium projection.
 * Usage: npx tsx scripts/audit-studio3dpro.ts [outDir]
 */
import * as THREE from 'three';
import { mkdirSync, writeFileSync } from 'node:fs';
import { ELEMENT_CATEGORY_BY_KIND, ELEMENT_LIBRARY, type FacadeElement } from '../src/lib/elements';
import { elementDepthFt } from '../src/lib/elementSchema';
import { withPremiumRenderOverride } from '../src/lib/premiumLook';
import { OPENING_KINDS_HANDLED, buildOpeningDesign } from '../src/engine3d/designOpenings';
import { SURFACE_KINDS_HANDLED, buildSurfaceDesign } from '../src/engine3d/designSurfaces';
import { EXTRA_KINDS_HANDLED, buildExtraDesign } from '../src/engine3d/designExtras';
import { buildPremiumTrim, premiumSubtypeOf } from '../src/engine3d/designPremium';
import { buildParapetBayRun, elBox, flushDesignBatch, resolveBalconyChassis, type DesignKit } from '../src/engine3d/designKit';
import { expandInstancedMeshes } from '../src/lib/archInstancing';

const outDir = process.argv[2] || '../qa-studio3dpro-v1779';
mkdirSync(outDir, { recursive: true });
const handled = new Set([...OPENING_KINDS_HANDLED, ...SURFACE_KINDS_HANDLED, ...EXTRA_KINDS_HANDLED]);

interface StateResult {
  premium: boolean; depth: boolean; routed: boolean;
  basePrimitives: number; premiumPrimitives: number; directMeshes: number;
  materials: number; trimZExtentFt: number; signature: string;
  trimMaxYFt: number; trimMaxZFt: number; bottomTrack: boolean;
  // v17.90 bounds assertion: kit-primitive bbox vs element box.
  bounds: { minX: number; maxX: number; minY: number; maxY: number; minZ: number; maxZ: number };
}
interface KindResult {
  kind: string; name: string; category: string; subtype: string;
  widthInches: number; heightInches: number; states: StateResult[]; defects: string[];
}

function runState(el: FacadeElement, premium: boolean, depth: boolean): StateResult {
  const cat = ELEMENT_CATEGORY_BY_KIND[el.kind];
  const mats = new Map<string, THREE.MeshStandardMaterial>();
  let base = 0;
  const bb = { minX: Infinity, maxX: -Infinity, minY: Infinity, maxY: -Infinity, minZ: Infinity, maxZ: -Infinity };
  // Parent-aware: subgroup-local primitives (railRun side returns,
  // bi-fold leaves) transform through their parent chain.
  const grow = (parent: THREE.Object3D, x: number, y: number, z: number, w: number, h: number, d: number) => {
    parent.updateWorldMatrix(true, false);
    for (const cx of [x, x + w]) for (const cy of [y, y + h]) for (const cz of [z, z + d]) {
      const v = new THREE.Vector3(cx, cy, cz).applyMatrix4(parent.matrixWorld);
      bb.minX = Math.min(bb.minX, v.x); bb.maxX = Math.max(bb.maxX, v.x);
      bb.minY = Math.min(bb.minY, v.y); bb.maxY = Math.max(bb.maxY, v.y);
      bb.minZ = Math.min(bb.minZ, v.z); bb.maxZ = Math.max(bb.maxZ, v.z); } };
  const matFor = (key: string) => {
    if (!mats.has(key)) mats.set(key, new THREE.MeshStandardMaterial());
    return mats.get(key)!;
  };
  const kit: DesignKit = {
    clay: false,
    box: (p, _m, x, y, z, w, h, d) => { base++; grow(p, x, y, z, w, h, d); },
    cyl: (p, _m, cx, yb, cz, r, hh) => { base++; grow(p, cx - r, yb, cz - r, r * 2, hh, r * 2); },
    sphere: (p, _m, cx, cy, cz, r) => { base++; grow(p, cx - r, cy - r, cz - r, r * 2, r * 2, r * 2); },
    extrude: (p, _m, sh, x, y, z, d) => { base++;
      const pts = sh.getPoints(24);
      const xs = pts.map(q => q.x), ys = pts.map(q => q.y);
      grow(p, x + Math.min(...xs), y + Math.min(...ys), z,
        Math.max(...xs) - Math.min(...xs), Math.max(...ys) - Math.min(...ys), d); },
    bar: (p, _m, x1, y1, x2, y2, z, t = 0.08, d = 0.12) => { base++; grow(p, Math.min(x1, x2), Math.min(y1, y2), z, Math.abs(x2 - x1), Math.abs(y2 - y1) + t, d); },
    mat: (kind, hex, opts) => matFor(`${kind}|${hex}|${opts?.roughness ?? ''}|${opts?.metalness ?? ''}|${opts?.opacity ?? ''}`),
    led: (hex) => matFor(`led|${hex ?? ''}`),
  };
  const b = elBox(el, 26, elementDepthFt(el), '#F3EFE6');
  const g = new THREE.Group();
  const routed = withPremiumRenderOverride(premium, () =>
    buildOpeningDesign(kit, g, el, b, cat) || buildSurfaceDesign(kit, g, el, b, cat) || buildExtraDesign(kit, g, el, b, cat),
  depth);
  const basePrimitives = base;
  let premiumPrimitives = 0;
  let trimZExtentFt = 0;
  let trimMaxYFt = 0;
  let trimMaxZFt = 0;
  let bottomTrack = false;
  if (premium && el.kind !== 'window') {
    // Measure trim alone in a probe group with a recording kit.
    const boxes: { x: number; y: number; z: number; w: number; h: number; d: number }[] = [];
    const probe: DesignKit = {
      ...kit,
      box: (_p, _m, x, y, z, w, h, d) => { boxes.push({ x, y, z, w, h, d }); },
      cyl: (_p, _m, cx, yb, cz, r, hh) => { boxes.push({ x: cx - r, y: yb, z: cz - r, w: r * 2, h: hh, d: r * 2 }); },
      sphere: (_p, _m, cx, cy, cz, r) => { boxes.push({ x: cx - r, y: cy - r, z: cz - r, w: r * 2, h: r * 2, d: r * 2 }); },
      extrude: (_p, _m, _s, x, y, z, d) => { boxes.push({ x, y, z, w: 0, h: 0, d }); },
      bar: (_p, _m, x1, y1, x2, y2, z, t = 0.08, d = 0.12) => { boxes.push({ x: Math.min(x1, x2), y: Math.min(y1, y2), z, w: Math.abs(x2 - x1), h: Math.abs(y2 - y1) + t, d }); },
    };
    premiumPrimitives = buildPremiumTrim(probe, new THREE.Group(), el, b, cat, { depthOn: depth });
    if (boxes.length) {
      trimZExtentFt = Math.max(...boxes.map((x) => x.z + x.d)) - Math.min(...boxes.map((x) => x.z));
      trimMaxYFt = Math.max(...boxes.map((x) => x.y + x.h));
      trimMaxZFt = Math.max(...boxes.map((x) => x.z + x.d));
      bottomTrack = boxes.some((x) => x.y < b.y0 + 0.15 && x.w > b.w * 0.8 && x.h < 0.1);
    }
  } else if (premium && el.kind === 'window') {
    premiumPrimitives = Math.max(0, basePrimitives); // surround counted inside builder; verified by state delta below
  }
  let directMeshes = 0;
  g.traverse((o) => { if ((o as THREE.Mesh).isMesh) directMeshes++; });
  const signature = [routed, basePrimitives, premiumPrimitives, directMeshes, trimZExtentFt.toFixed(3), depth ? 'ao' : 'flat'].join('|');
  return {
    premium, depth, routed, basePrimitives, premiumPrimitives, directMeshes,
    materials: mats.size, trimZExtentFt: Number(trimZExtentFt.toFixed(3)), signature,
    trimMaxYFt: Number(trimMaxYFt.toFixed(3)), trimMaxZFt: Number(trimMaxZFt.toFixed(3)), bottomTrack,
    bounds: { minX: +bb.minX.toFixed(2), maxX: +bb.maxX.toFixed(2), minY: +bb.minY.toFixed(2),
      maxY: +bb.maxY.toFixed(2), minZ: +bb.minZ.toFixed(2), maxZ: +bb.maxZ.toFixed(2) },
  };
}

const results: KindResult[] = [];
for (const def of ELEMENT_LIBRARY) {
  const widthInches = def.defaultWidthInches === 'full' ? 144 : def.defaultWidthInches;
  const heightInches = def.defaultHeightInches;
  const el = {
    id: 'audit', kind: def.kind, label: def.name, isCustomLabel: false,
    xInches: 24, yInches: 36, widthInches, heightInches,
    color: '#B5793B', secondaryColor: '#334155', accentColor: '#C9A24B', divisions: 2,
  } as FacadeElement;
  const states = [
    runState(el, true, true), runState(el, true, false),
    runState(el, false, true), runState(el, false, false),
  ];
  const defects: string[] = [];
  if (!handled.has(def.kind)) defects.push('not in explicit handled list');
  if (states.some((s) => !s.routed)) defects.push('unrouted in a state');
  const zeroExempt = def.kind === 'architectural-sheet-frame';
  if (!zeroExempt && states.some((s) => s.basePrimitives + s.directMeshes === 0)) defects.push('zero base geometry');
  if (def.kind !== 'window' && states[0].premiumPrimitives === 0) defects.push('premium adds nothing');
  if (def.kind !== 'window' && states[1].trimZExtentFt >= states[0].trimZExtentFt - 0.01) defects.push('depth off does not compress premium projection');
  if (def.kind === 'window' && states[0].basePrimitives <= states[2].basePrimitives) defects.push('window premium surround missing');
  if (states[0].signature === states[1].signature) defects.push('premium depth on/off identical');
  if (states[0].signature === states[2].signature) defects.push('premium on/off identical at depth on');
  if (states[1].signature === states[3].signature) defects.push('premium on/off identical at depth off');
  if (states[0].basePrimitives + states[0].directMeshes > 900) defects.push(`heavy geometry ${states[0].basePrimitives + states[0].directMeshes} primitives`);
  // v17.86 trim bbox assertions
  const yTopFt = (36 + heightInches) / 12;
  if (/frameless|wire-rope|bamboo|chain-link/.test(def.kind) && states[0].trimMaxYFt > yTopFt + 0.02)
    defects.push(`no-cap railing has premium cap above rail (${states[0].trimMaxYFt} > ${yTopFt})`);
  if (/swing/.test(def.kind) && ELEMENT_CATEGORY_BY_KIND[def.kind] === 'gates-compound' && states[0].bottomTrack)
    defects.push('swing gate has premium bottom track');
  if (['balconies', 'balcony-templates'].includes(ELEMENT_CATEGORY_BY_KIND[def.kind])) {
    const b = elBox(el, 26, elementDepthFt(el), '#F3EFE6');
    const ch = resolveBalconyChassis(def.kind, b, {});
    if (states[0].trimMaxZFt > ch.frontZ + 0.4)
      defects.push(`balcony trim floats past chassis front (${states[0].trimMaxZFt} > ${ch.frontZ.toFixed(2)})`);
  }
  // v17.90 bounds: kit primitives must stay near the element box.
  // Gates anchor the compound line (baseZ+12.6 audit default); recessed
  // balconies may pod 6ft behind; everything else <=.78ft default pod
  // is asserted via minZ >= baseZ-6.2 hard cap + reported extremes.
  {
    const b0 = states[2].bounds, x0 = 2, x1 = 2 + widthInches / 12, y0 = 3, y1 = 3 + heightInches / 12;
    const vals = Object.values(b0);
    if (!vals.every(Number.isFinite)) defects.push('non-finite bounds');
    if (b0.minX < x0 - 2.2 || b0.maxX > x1 + 2.2)
      defects.push(`x overflow ${b0.minX}..${b0.maxX} vs ${x0}..${x1.toFixed(2)}`);
    if (b0.minY < y0 - 1.6 || b0.maxY > y1 + 1.8)
      defects.push(`y overflow ${b0.minY}..${b0.maxY} vs ${y0}..${y1.toFixed(2)}`);
    const cat0 = ELEMENT_CATEGORY_BY_KIND[def.kind];
    if (cat0 === 'roof-terrace') { if (b0.minZ < 0.3) defects.push(`roof body past rear parapet z=${b0.minZ}`); }
    else if (b0.minZ < 26 - 6.2) defects.push(`behind-wall pod to z=${b0.minZ}`);
    const zCap = ELEMENT_CATEGORY_BY_KIND[def.kind] === 'gates-compound' ? 26 + 14.5 : 26 + 8.5;
    if (b0.maxZ > zCap) defects.push(`front overflow z=${b0.maxZ} > ${zCap}`);
  }
  results.push({
    kind: def.kind, name: def.name, category: ELEMENT_CATEGORY_BY_KIND[def.kind],
    subtype: premiumSubtypeOf(def.kind, ELEMENT_CATEGORY_BY_KIND[def.kind]),
    widthInches, heightInches, states, defects,
  });
}

// v17.86 synthetic checks: parapet bay segmentation + zone batching.
const synthDefects: string[] = [];
{
  const g = new THREE.Group();
  const mat = new THREE.MeshStandardMaterial();
  let boxes = 0;
  const kit = { clay: false, box: () => { boxes++; }, cyl: () => {}, sphere: () => {},
    extrude: () => {}, bar: () => {}, mat: () => mat, led: () => mat } as unknown as DesignKit;
  buildParapetBayRun(kit, g, { x: 0, y: 0, z: 0, w: 12, h: 3, wall: mat, coping: mat, dark: mat });
  let copingSegs = 0; g.traverse((o) => { if ((o as THREE.Mesh).isMesh) copingSegs++; });
  if (copingSegs !== 1) synthDefects.push(`parapet continuous coping segments ${copingSegs} !== 1`); // v17.90 clean coping
  if (boxes < 6) synthDefects.push(`parapet bay boxes ${boxes} < 6`);
}
{
  // Zone batching: 2 elements x 6 same-material boxes + LED + tint,
  // mirrored element must stay unbatched, sources must regroup on expand.
  const { UNIT_SHARP_BOX } = await import('../src/engine3d/ArchPbrFactory');
  const zone = new THREE.Group(); zone.name = 'Zone_front'; zone.userData.__batchZone = 'front';
  const scene = new THREE.Group(); scene.add(zone);
  const mkMat = (led = false) => { const m = new THREE.MeshStandardMaterial({ color: '#B5793B' });
    m.userData.__archPbr = true; if (led) { m.userData.__archLed = true; m.emissive = new THREE.Color('#FFBE6B'); } return m; };
  const matA = mkMat(), matLed = mkMat(true);
  for (const name of ['El_window', 'El_door']) {
    const el = new THREE.Group(); el.name = name; zone.add(el);
    for (let i = 0; i < 6; i++) { const m = new THREE.Mesh(UNIT_SHARP_BOX, matA);
      m.scale.set(0.2, 2, 0.2); m.position.set(i, 1, 26); el.add(m); }
    const led = new THREE.Mesh(UNIT_SHARP_BOX, matLed);
    led.scale.set(2, 0.05, 0.05); led.position.set(2, 3, 26); el.add(led);
    const tint = new THREE.Mesh(UNIT_SHARP_BOX, matA);
    tint.scale.set(1, 0.4, 0.2); tint.position.set(2, 0.2, 26);
    tint.userData.__instanceTint = 0.8; el.add(tint);
  }
  const mirrored = new THREE.Group(); mirrored.name = 'El_mirrored';
  mirrored.scale.x = -1; mirrored.position.x = 20; zone.add(mirrored);
  for (let i = 0; i < 4; i++) { const m = new THREE.Mesh(UNIT_SHARP_BOX, matA);
    m.scale.set(0.2, 2, 0.2); m.position.set(i, 1, 26); mirrored.add(m); }
  const stats = flushDesignBatch();
  let draws = 0; scene.traverse((o) => { if ((o as THREE.Mesh).isMesh) draws++; });
  // 12 boxes -> 1 instanced, 2 LED -> 1, 2 tint -> 1, 4 mirrored plain = 7
  if (draws !== 7) synthDefects.push(`zone batch draws ${draws} != 7 (stats ${JSON.stringify(stats)})`);
  const clone = scene.clone(true);
  flushDesignBatch(); // export path flushes queued clones first (engine parity)
  expandInstancedMeshes(clone);
  let expanded = 0; const groupNames = new Set<string>();
  clone.traverse((o) => { if ((o as THREE.Mesh).isMesh) expanded++; if (o.name.startsWith('El_')) groupNames.add(o.name); });
  if (expanded !== 20) synthDefects.push(`expand count ${expanded} != 20`);
  if (!groupNames.has('El_window') || !groupNames.has('El_door'))
    synthDefects.push(`expand regroup missing sources ${[...groupNames].join(',')}`);
}
for (const d of synthDefects) console.log('SYNTH DEFECT', d);

const byCat = new Map<string, KindResult[]>();
for (const r of results) byCat.set(r.category, [...(byCat.get(r.category) ?? []), r]);
const defectKinds = results.filter((r) => r.defects.length);
const totals = {
  kinds: results.length,
  states: results.length * 4,
  defectKinds: defectKinds.length,
  premiumPrimitivesDepthOn: results.reduce((a, r) => a + r.states[0].premiumPrimitives, 0),
  basePrimitives: results.reduce((a, r) => a + r.states[2].basePrimitives + r.states[2].directMeshes, 0),
};
writeFileSync(`${outDir}/audit-matrix.json`, JSON.stringify({ totals, results }, null, 2));
const md = [
  '# Studio 3D Pro audit matrix — all kinds x Premium x Depth',
  '',
  `- Kinds: **${totals.kinds}**, states audited: **${totals.states}**`,
  `- Defect kinds: **${totals.defectKinds}**`,
  `- Base primitives (sum over kinds, one instance each): ${totals.basePrimitives}`,
  `- Premium trim primitives at Depth On (sum): ${totals.premiumPrimitivesDepthOn}`,
  '',
  '| Category | Kinds | Avg base prims | Avg premium prims | Subtypes | Defects |',
  '|---|---:|---:|---:|---|---|',
  ...[...byCat.entries()].map(([cat, rows]) => {
    const avg = (f: (r: KindResult) => number) => (rows.reduce((a, r) => a + f(r), 0) / rows.length).toFixed(1);
    const subs = [...new Set(rows.map((r) => r.subtype))].join(', ');
    const defs = rows.flatMap((r) => r.defects.map((d) => `${r.kind}: ${d}`)).join('; ') || 'none';
    return `| ${cat} | ${rows.length} | ${avg((r) => r.states[2].basePrimitives + r.states[2].directMeshes)} | ${avg((r) => r.states[0].premiumPrimitives)} | ${subs} | ${defs} |`;
  }),
  '',
  '## Defects',
  ...(defectKinds.length ? defectKinds.map((r) => `- **${r.kind}** (${r.category}/${r.subtype}): ${r.defects.join('; ')}`) : ['- none']),
  '',
  'Note: Premium Off + Depth On vs Off share base geometry by design; Depth changes AO/contact shadow and premium projection, recorded in each state signature.',
].join('\n');
writeFileSync(`${outDir}/audit-matrix.md`, md);
console.log(JSON.stringify(totals));
for (const r of defectKinds) console.log('DEFECT', r.kind, r.defects.join('; '));
process.exit(defectKinds.length || synthDefects.length ? 1 : 0);
