/**
 * IFC4 export (v17.12) — Revit: Insert > Link IFC / File > Open > IFC.
 * Native .rvt is proprietary; IFC is the clean interchange route.
 * One schema drives it: elevation model (per-floor signed edges, slabs,
 * penthouse) + elements on all four sides -> IfcBuildingStorey per floor,
 * IfcWall front wall, IfcSlab per slab, IfcWindow/IfcDoor for openings,
 * IfcBuildingElementProxy (ObjectType = element kind) for everything else.
 * Units: metres (SI). Coordinates: x = front left->right, y = rear->front
 * (depth), z = up. Element depth = recess/projection where known.
 */
import type { ElevationModel } from './elevation';
import { ELEMENT_CATEGORY_BY_KIND, type FacadeElement, type FacadeSide } from './elements';

const IN = 0.0254; // inch -> metre
const GUID_CHARS = '0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz_$';
function ifcGuid(seed: number): string {
  // Deterministic 22-char IFC compressed GUID from a counter seed.
  let n = BigInt(seed + 1) * 2654435761n + 97n;
  let out = '';
  for (let i = 0; i < 22; i++) { out += GUID_CHARS[Number(n % 64n)]; n = n / 64n + BigInt(i + 7); }
  return out;
}
const esc = (s: string) => s.replace(/'/g, "''").replace(/[^\x20-\x7E]/g, '?');
const num = (v: number) => {
  const r = Math.round(v * 10000) / 10000;
  return Number.isInteger(r) ? `${r}.` : String(r);
};

export interface IfcExportInput {
  projectName: string;
  model: ElevationModel;
  depthFeet: number;
  elements: readonly FacadeElement[];
  floorColors: Record<number, string>;
}

export function buildIfcFile(input: IfcExportInput): string {
  const { model, elements } = input;
  const depthM = Math.max(1, input.depthFeet) * 12 * IN;
  const widthM = model.plotWidthInches * IN;
  const lines: string[] = [];
  let id = 0;
  const add = (body: string): number => { lines.push(`#${++id}=${body};`); return id; };
  let guidSeed = 0;
  const guid = () => `'${ifcGuid(guidSeed++)}'`;

  const person = add(`IFCPERSON($,'Zeeshan','Ahmed',$,$,$,$,$)`);
  const org = add(`IFCORGANIZATION($,'Facade Studio Pro by Zeeshan Ahmed',$,$,$)`);
  const personOrg = add(`IFCPERSONANDORGANIZATION(#${person},#${org},$)`);
  const app = add(`IFCAPPLICATION(#${org},'17.12','Facade Studio Pro','FacadeStudioPro')`);
  const owner = add(`IFCOWNERHISTORY(#${personOrg},#${app},$,.ADDED.,$,$,$,0)`);
  const lenUnit = add(`IFCSIUNIT(*,.LENGTHUNIT.,$,.METRE.)`);
  const areaUnit = add(`IFCSIUNIT(*,.AREAUNIT.,$,.SQUARE_METRE.)`);
  const volUnit = add(`IFCSIUNIT(*,.VOLUMEUNIT.,$,.CUBIC_METRE.)`);
  const angleUnit = add(`IFCSIUNIT(*,.PLANEANGLEUNIT.,$,.RADIAN.)`);
  const units = add(`IFCUNITASSIGNMENT((#${lenUnit},#${areaUnit},#${volUnit},#${angleUnit}))`);
  const origin = add(`IFCCARTESIANPOINT((0.,0.,0.))`);
  const zDir = add(`IFCDIRECTION((0.,0.,1.))`);
  const xDir = add(`IFCDIRECTION((1.,0.,0.))`);
  const worldAxis = add(`IFCAXIS2PLACEMENT3D(#${origin},#${zDir},#${xDir})`);
  const context = add(`IFCGEOMETRICREPRESENTATIONCONTEXT($,'Model',3,1.0E-5,#${worldAxis},$)`);
  const project = add(`IFCPROJECT(${guid()},#${owner},'${esc(input.projectName || 'Facade Studio Elevation')}',$,$,$,$,(#${context}),#${units})`);

  const placement = (parent: number | null, x: number, y: number, z: number, rotZ = 0): number => {
    const pt = add(`IFCCARTESIANPOINT((${num(x)},${num(y)},${num(z)}))`);
    const xd = rotZ === 0 ? xDir : add(`IFCDIRECTION((${num(Math.cos(rotZ))},${num(Math.sin(rotZ))},0.))`);
    const axis = add(`IFCAXIS2PLACEMENT3D(#${pt},#${zDir},#${xd})`);
    return add(`IFCLOCALPLACEMENT(${parent ? `#${parent}` : '$'},#${axis})`);
  };
  /** Extruded rectangle solid: w (local x) x d (local y), extruded up h. */
  const boxShape = (w: number, d: number, h: number): number => {
    const pt = add(`IFCCARTESIANPOINT((${num(w / 2)},${num(d / 2)}))`);
    const axis2 = add(`IFCAXIS2PLACEMENT2D(#${pt},$)`);
    const profile = add(`IFCRECTANGLEPROFILEDEF(.AREA.,$,#${axis2},${num(Math.max(0.01, w))},${num(Math.max(0.01, d))})`);
    const solid = add(`IFCEXTRUDEDAREASOLID(#${profile},#${worldAxis},#${zDir},${num(Math.max(0.01, h))})`);
    const rep = add(`IFCSHAPEREPRESENTATION(#${context},'Body','SweptSolid',(#${solid}))`);
    return add(`IFCPRODUCTDEFINITIONSHAPE($,$,(#${rep}))`);
  };

  const sitePlace = placement(null, 0, 0, 0);
  const site = add(`IFCSITE(${guid()},#${owner},'Site',$,$,#${sitePlace},$,$,.ELEMENT.,$,$,$,$,$)`);
  const bldgPlace = placement(sitePlace, 0, 0, 0);
  const building = add(`IFCBUILDING(${guid()},#${owner},'${esc(input.projectName || 'Building')}',$,$,#${bldgPlace},$,$,.ELEMENT.,$,$,$)`);
  add(`IFCRELAGGREGATES(${guid()},#${owner},$,$,#${project},(#${site}))`);
  add(`IFCRELAGGREGATES(${guid()},#${owner},$,$,#${site},(#${building}))`);

  const storeys: number[] = [];
  const storeyPlace: number[] = [];
  for (const floor of model.floors) {
    const z = floor.floorLevelInches * IN;
    const sp = placement(bldgPlace, 0, 0, z);
    storeyPlace.push(sp);
    const storey = add(`IFCBUILDINGSTOREY(${guid()},#${owner},'${floor.code} ${esc(floor.name)}',$,$,#${sp},$,$,.ELEMENT.,${num(z)})`);
    storeys.push(storey);
  }
  add(`IFCRELAGGREGATES(${guid()},#${owner},$,$,#${building},(${storeys.map((s) => `#${s}`).join(',')}))`);
  const contained: number[][] = model.floors.map(() => []);

  for (const floor of model.floors) {
    const i = floor.index;
    const fx0 = floor.leftInches * IN, fx1 = floor.rightInches * IN;
    const frontY = depthM - floor.frontSetbackInches * IN;
    // Front wall of this floor (envelope width, at recessed front plane)
    const wallPlace = placement(storeyPlace[i], fx0, frontY - 0.23, 0);
    const wall = add(`IFCWALL(${guid()},#${owner},'${floor.code} Front Wall',$,$,#${wallPlace},#${boxShape(fx1 - fx0, 0.23, floor.clearHeightInches * IN)},$,.STANDARD.)`);
    contained[i].push(wall);
    // Slab above this floor (union width + overhang, front projection)
    const sx0 = floor.slabLeftInches * IN, sx1 = floor.slabRightInches * IN;
    const slabDepth = frontY + floor.slabFrontProjectionInches * IN;
    const slabPlace = placement(storeyPlace[i], sx0, 0, floor.clearHeightInches * IN);
    const slab = add(`IFCSLAB(${guid()},#${owner},'${floor.code} Slab${floor.isTopFloor ? ' (Penthouse/Terrace)' : ''}',$,$,#${slabPlace},#${boxShape(sx1 - sx0, slabDepth, floor.slabThicknessInches * IN)},$,${floor.isTopFloor ? '.ROOF.' : '.FLOOR.'})`);
    contained[i].push(slab);
  }

  const floorIndexAt = (yIn: number): number => {
    let idx = 0;
    for (const f of model.floors) if (yIn >= f.floorLevelInches - 1) idx = f.index;
    return idx;
  };

  for (const el of elements) {
    const side: FacadeSide = el.side ?? 'front';
    const fi = floorIndexAt(el.yInches);
    const floor = model.floors[fi];
    const w = Math.max(2, el.widthInches) * IN;
    const h = Math.max(2, el.heightInches) * IN;
    const zLocal = (el.yInches - floor.floorLevelInches) * IN;
    const depthIn = el.recessDepthInches ?? el.projectionInches ?? 6;
    const d = Math.min(1.5, Math.max(0.08, depthIn * IN));
    const frontY = depthM - floor.frontSetbackInches * IN;
    let place: number;
    if (side === 'front') place = placement(storeyPlace[fi], el.xInches * IN, frontY - d, zLocal);
    else if (side === 'rear') place = placement(storeyPlace[fi], widthM - (el.xInches + el.widthInches) * IN, 0, zLocal);
    else if (side === 'right') place = placement(storeyPlace[fi], floor.rightInches * IN - d, depthM - (el.xInches + el.widthInches) * IN, zLocal, Math.PI / 2);
    else place = placement(storeyPlace[fi], floor.leftInches * IN, el.xInches * IN, zLocal, Math.PI / 2);
    const cat = ELEMENT_CATEGORY_BY_KIND[el.kind];
    const name = esc(`${el.label} (${el.kind})`);
    let ent: number;
    if (cat === 'windows') {
      ent = add(`IFCWINDOW(${guid()},#${owner},'${name}',$,$,#${place},#${boxShape(w, d, h)},$,${num(h)},${num(w)},.WINDOW.,.NOTDEFINED.,$)`);
    } else if (cat === 'doors') {
      ent = add(`IFCDOOR(${guid()},#${owner},'${name}',$,$,#${place},#${boxShape(w, d, h)},$,${num(h)},${num(w)},.DOOR.,.NOTDEFINED.,$)`);
    } else if (cat === 'railings-parapet' || /railing/.test(el.kind)) {
      ent = add(`IFCRAILING(${guid()},#${owner},'${name}',$,$,#${place},#${boxShape(w, Math.min(d, 0.12), h)},$,.NOTDEFINED.)`);
    } else {
      ent = add(`IFCBUILDINGELEMENTPROXY(${guid()},#${owner},'${name}',$,'${esc(el.kind)}',#${place},#${boxShape(w, d, h)},$,.ELEMENT.)`);
    }
    contained[fi].push(ent);
  }

  model.floors.forEach((floor, i) => {
    if (contained[i].length) {
      add(`IFCRELCONTAINEDINSPATIALSTRUCTURE(${guid()},#${owner},$,$,(${contained[i].map((e) => `#${e}`).join(',')}),#${storeys[i]})`);
    }
  });

  const stamp = new Date().toISOString().slice(0, 19);
  return [
    'ISO-10303-21;',
    'HEADER;',
    `FILE_DESCRIPTION(('ViewDefinition [ReferenceView]'),'2;1');`,
    `FILE_NAME('${esc(input.projectName || 'facade-studio')}.ifc','${stamp}',('Zeeshan Ahmed'),('Facade Studio Pro'),'Facade Studio Pro 17.12','Facade Studio Pro','');`,
    `FILE_SCHEMA(('IFC4'));`,
    'ENDSEC;',
    'DATA;',
    ...lines,
    'ENDSEC;',
    'END-ISO-10303-21;',
    '',
  ].join('\n');
}

export function downloadIfcFile(input: IfcExportInput, filename: string): void {
  const blob = new Blob([buildIfcFile(input)], { type: 'application/octet-stream' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url; a.download = filename;
  document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 4000);
}
