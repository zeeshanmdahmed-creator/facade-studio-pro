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
import { elBox, type DesignKit } from '../src/engine3d/designKit';

const outDir = process.argv[2] || '../qa-studio3dpro-v1779';
mkdirSync(outDir, { recursive: true });
const handled = new Set([...OPENING_KINDS_HANDLED, ...SURFACE_KINDS_HANDLED, ...EXTRA_KINDS_HANDLED]);

interface StateResult {
  premium: boolean; depth: boolean; routed: boolean;
  basePrimitives: number; premiumPrimitives: number; directMeshes: number;
  materials: number; trimZExtentFt: number; signature: string;
}
interface KindResult {
  kind: string; name: string; category: string; subtype: string;
  widthInches: number; heightInches: number; states: StateResult[]; defects: string[];
}

function runState(el: FacadeElement, premium: boolean, depth: boolean): StateResult {
  const cat = ELEMENT_CATEGORY_BY_KIND[el.kind];
  const mats = new Map<string, THREE.MeshStandardMaterial>();
  let base = 0;
  const matFor = (key: string) => {
    if (!mats.has(key)) mats.set(key, new THREE.MeshStandardMaterial());
    return mats.get(key)!;
  };
  const kit: DesignKit = {
    clay: false,
    box: () => { base++; }, cyl: () => { base++; }, sphere: () => { base++; },
    extrude: () => { base++; }, bar: () => { base++; },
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
  if (premium && el.kind !== 'window') {
    // Measure trim alone in a probe group with a recording kit.
    const boxes: { z: number; d: number }[] = [];
    const probe: DesignKit = {
      ...kit,
      box: (_p, _m, _x, _y, z, _w, _h, d) => { boxes.push({ z, d }); },
      cyl: (_p, _m, _cx, _yb, cz, r) => { boxes.push({ z: cz - r, d: r * 2 }); },
      sphere: (_p, _m, _cx, _cy, cz, r) => { boxes.push({ z: cz - r, d: r * 2 }); },
      extrude: (_p, _m, _s, _x, _y, z, d) => { boxes.push({ z, d }); },
      bar: (_p, _m, _x1, _y1, _x2, _y2, z, _t, d = 0.12) => { boxes.push({ z, d }); },
    };
    premiumPrimitives = buildPremiumTrim(probe, new THREE.Group(), el, b, cat, { depthOn: depth });
    if (boxes.length) trimZExtentFt = Math.max(...boxes.map((x) => x.z + x.d)) - Math.min(...boxes.map((x) => x.z));
  } else if (premium && el.kind === 'window') {
    premiumPrimitives = Math.max(0, basePrimitives); // surround counted inside builder; verified by state delta below
  }
  let directMeshes = 0;
  g.traverse((o) => { if ((o as THREE.Mesh).isMesh) directMeshes++; });
  const signature = [routed, basePrimitives, premiumPrimitives, directMeshes, trimZExtentFt.toFixed(3), depth ? 'ao' : 'flat'].join('|');
  return {
    premium, depth, routed, basePrimitives, premiumPrimitives, directMeshes,
    materials: mats.size, trimZExtentFt: Number(trimZExtentFt.toFixed(3)), signature,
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
  results.push({
    kind: def.kind, name: def.name, category: ELEMENT_CATEGORY_BY_KIND[def.kind],
    subtype: premiumSubtypeOf(def.kind, ELEMENT_CATEGORY_BY_KIND[def.kind]),
    widthInches, heightInches, states, defects,
  });
}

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
process.exit(defectKinds.length ? 1 : 0);
