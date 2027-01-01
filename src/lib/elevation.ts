/**
 * Architectural elevation geometry and Indian residential standard dimensions.
 * All vertical measurements are stored in exact inches to prevent floating-point drift.
 */

export const PLINTH_INCHES = 18; // 1'-6" default plinth height above ground level
export const DEFAULT_SILL_INCHES = 36; // 3'-0" default standard sill height above FFL
export const DEFAULT_LINTEL_INCHES = 84; // 7'-0" default standard lintel height above FFL

export const MIN_PLINTH_INCHES = 0; // 0'-0"
export const MAX_PLINTH_INCHES = 72; // 6'-0"
export const MIN_SILL_INCHES = 0; // 0'-0"
export const MAX_SILL_INCHES = 96; // 8'-0"
export const MIN_LINTEL_INCHES = 24; // 2'-0"
export const MAX_LINTEL_INCHES = 120; // 10'-0"

export const FLOOR_CLEAR_INCHES = 120; // 10'-0" floor-to-ceiling per floor
export const SLAB_INCHES = 6; // 0'-6" RCC slab band between floors and at terrace
export const FLOOR_TO_FLOOR_INCHES = FLOOR_CLEAR_INCHES + SLAB_INCHES; // 10'-6" (126")
export const PARAPET_INCHES = 39; // 3'-3" parapet above top slab

export const MIN_UPPER_FLOORS = 0; // G+0 single-storey (Phase 3)
export const MAX_UPPER_FLOORS = 5; // G+5
export const DEFAULT_UPPER_FLOORS = 1; // G+1

export const MIN_FLOOR_CLEAR_INCHES = 72;
export const MAX_FLOOR_CLEAR_INCHES = 216;
export const MIN_SLAB_INCHES = 4;
export const MAX_SLAB_INCHES = 18;
export const MIN_PARAPET_INCHES = 0;
export const MAX_PARAPET_INCHES = 96;
export const MIN_FLOOR_WIDTH_INCHES = 72;
export type FloorRole = 'standard' | 'stilt' | 'commercial' | 'penthouse';
export const FLOOR_ROLES: readonly {id:FloorRole;name:string;shortCode:string;suggestedClearInches:number}[] = [
  { id:'standard', name:'Residential', shortCode:'', suggestedClearInches:120 },
  { id:'stilt', name:'Stilt Parking', shortCode:'ST', suggestedClearInches:102 },
  { id:'commercial', name:'Commercial / Shop', shortCode:'CF', suggestedClearInches:144 },
  { id:'penthouse', name:'Penthouse / Setback', shortCode:'PH', suggestedClearInches:114 },
] as const;
export function isValidFloorRole(v:unknown): v is FloorRole { return typeof v==='string' && FLOOR_ROLES.some(r=>r.id===v); }
export type SlabSoffitStyle='flat'|'wood'|'curved';
export const SLAB_SOFFITS: readonly {id:SlabSoffitStyle;name:string}[]=[
  {id:'flat',name:'Flat soffit'},{id:'wood',name:'Wood soffit'},{id:'curved',name:'Curved soffit'},
] as const;
export function isValidSlabSoffit(v:unknown): v is SlabSoffitStyle { return v==='flat'||v==='wood'||v==='curved'; }
/**
 * Per-floor geometry. left/rightSetbackInches: positive = wall set in from
 * plot edge, NEGATIVE = cantilever wider than plot (upper floor wider than
 * ground). frontSetbackInches recesses this floor's front wall plane.
 * slab* fields describe the slab ABOVE this floor (top floor = penthouse /
 * terrace slab): front projection beyond the wall, side overhang beyond the
 * widest of this/above floor, thickness and soffit shape.
 */
export type FootprintShape='rectangle'|'l-notch'|'slant-cut'|'custom';
export interface PlotPoint { x:number; z:number }
export const FOOTPRINT_SHAPES: readonly {id:FootprintShape;name:string}[]=[
  {id:'rectangle',name:'Rectangle'},{id:'l-notch',name:'L-Notch (corner cut out)'},{id:'slant-cut',name:'Slant-Cut (diagonal road)'},{id:'custom',name:'Draw Plot (custom outline)'},
] as const;
export function isValidFootprintShape(v:unknown): v is FootprintShape { return v==='rectangle'||v==='l-notch'||v==='slant-cut'||v==='custom'; }
export type NotchCorner='front-left'|'front-right'|'rear-left'|'rear-right';
export const NOTCH_CORNERS: readonly {id:NotchCorner;name:string}[]=[
  {id:'front-left',name:'Front-Left'},{id:'front-right',name:'Front-Right'},{id:'rear-left',name:'Rear-Left'},{id:'rear-right',name:'Rear-Right'},
] as const;
export function isValidNotchCorner(v:unknown): v is NotchCorner { return v==='front-left'||v==='front-right'||v==='rear-left'||v==='rear-right'; }
export interface FloorGeometryOverride { clearHeightInches?:number; slabThicknessInches?:number; role?:FloorRole; leftSetbackInches?:number; rightSetbackInches?:number; frontSetbackInches?:number; slabFrontProjectionInches?:number; slabSideOverhangInches?:number; slabSoffit?:SlabSoffitStyle; footprintShape?:FootprintShape; notchCorner?:NotchCorner; notchWidthInches?:number; notchDepthInches?:number; slantAngleDeg?:number; slantOffsetInches?:number; slabFollowsFootprint?:boolean; slabCutInsetInches?:number; showCutLabel?:boolean; plotPoints?:PlotPoint[]; }
export interface BuildingGeometryConfig { parapetHeightInches:number; floorOverrides:Record<number,FloorGeometryOverride>; }
export function getDefaultBuildingGeometry():BuildingGeometryConfig { return { parapetHeightInches:PARAPET_INCHES, floorOverrides:{} }; }
export const clampFloorClearInches=(v:number)=>Number.isFinite(v)?Math.min(MAX_FLOOR_CLEAR_INCHES,Math.max(MIN_FLOOR_CLEAR_INCHES,Math.round(v))):FLOOR_CLEAR_INCHES;
export const clampSlabInches=(v:number)=>Number.isFinite(v)?Math.min(MAX_SLAB_INCHES,Math.max(MIN_SLAB_INCHES,Math.round(v))):SLAB_INCHES;
export const clampParapetInches=(v:number)=>Number.isFinite(v)?Math.min(MAX_PARAPET_INCHES,Math.max(MIN_PARAPET_INCHES,Math.round(v))):PARAPET_INCHES;
const clampSetback=(v:number)=>Number.isFinite(v)?Math.min(240,Math.max(-72,Math.round(v))):0; // negative = cantilever
const clampFrontSetback=(v:number)=>Number.isFinite(v)?Math.min(120,Math.max(0,Math.round(v))):0;
const clampSlabProjection=(v:number)=>Number.isFinite(v)?Math.min(72,Math.max(0,Math.round(v))):3;
export const DEFAULT_SLAB_FRONT_PROJECTION_INCHES=3;
export const DEFAULT_SLAB_SIDE_OVERHANG_INCHES=2;
export function sanitizeBuildingGeometry(raw:unknown):BuildingGeometryConfig {
  const d=getDefaultBuildingGeometry(); if(!raw||typeof raw!=='object') return d;
  const o=raw as Record<string,unknown>; const out:BuildingGeometryConfig={parapetHeightInches:clampParapetInches(Number(o.parapetHeightInches)),floorOverrides:{}};
  if(o.floorOverrides&&typeof o.floorOverrides==='object'){
    for(const [k,val] of Object.entries(o.floorOverrides as Record<string,unknown>)){
      const idx=Number.parseInt(k,10); if(!Number.isInteger(idx)||idx<0||idx>MAX_UPPER_FLOORS||!val||typeof val!=='object') continue;
      const f=val as Record<string,unknown>; const ov:FloorGeometryOverride={};
      if(f.clearHeightInches!==undefined) ov.clearHeightInches=clampFloorClearInches(Number(f.clearHeightInches));
      if(f.slabThicknessInches!==undefined) ov.slabThicknessInches=clampSlabInches(Number(f.slabThicknessInches));
      if(isValidFloorRole(f.role)) ov.role=f.role;
      if(f.leftSetbackInches!==undefined) ov.leftSetbackInches=clampSetback(Number(f.leftSetbackInches));
      if(f.rightSetbackInches!==undefined) ov.rightSetbackInches=clampSetback(Number(f.rightSetbackInches));
      if(f.frontSetbackInches!==undefined) ov.frontSetbackInches=clampFrontSetback(Number(f.frontSetbackInches));
      if(f.slabFrontProjectionInches!==undefined) ov.slabFrontProjectionInches=clampSlabProjection(Number(f.slabFrontProjectionInches));
      if(f.slabSideOverhangInches!==undefined) ov.slabSideOverhangInches=clampSlabProjection(Number(f.slabSideOverhangInches));
      if(isValidSlabSoffit(f.slabSoffit)) ov.slabSoffit=f.slabSoffit;
      if(isValidFootprintShape(f.footprintShape)) ov.footprintShape=f.footprintShape;
      if(isValidNotchCorner(f.notchCorner)) ov.notchCorner=f.notchCorner;
      if(f.notchWidthInches!==undefined) ov.notchWidthInches=Math.min(360,Math.max(0,Math.round(Number(f.notchWidthInches)||0)));
      if(f.notchDepthInches!==undefined) ov.notchDepthInches=Math.min(360,Math.max(0,Math.round(Number(f.notchDepthInches)||0)));
      if(f.slantAngleDeg!==undefined) ov.slantAngleDeg=Math.min(80,Math.max(0,Math.round(Number(f.slantAngleDeg)||0)));
      if(f.slantOffsetInches!==undefined) ov.slantOffsetInches=Math.min(360,Math.max(0,Math.round(Number(f.slantOffsetInches)||0)));
      if(typeof f.slabFollowsFootprint==='boolean') ov.slabFollowsFootprint=f.slabFollowsFootprint;
      if(f.slabCutInsetInches!==undefined) ov.slabCutInsetInches=Math.min(72,Math.max(-72,Math.round(Number(f.slabCutInsetInches)||0)));
      if(typeof f.showCutLabel==='boolean') ov.showCutLabel=f.showCutLabel;
      if(Array.isArray(f.plotPoints)){ const pts=f.plotPoints.slice(0,24).map((q:any)=>({x:Math.min(1200,Math.max(-240,Math.round(Number(q?.x)||0))),z:Math.min(1200,Math.max(-240,Math.round(Number(q?.z)||0)))})); if(pts.length>=3) ov.plotPoints=pts; }
      out.floorOverrides[idx]=ov;
    }
  }
  return out;
}
export function areBuildingGeometriesEqual(a?:BuildingGeometryConfig,b?:BuildingGeometryConfig):boolean{
  return JSON.stringify(sanitizeBuildingGeometry(a))===JSON.stringify(sanitizeBuildingGeometry(b));
}
export type BuildingGeometryTemplateId='stilt-residence'|'grand-gf'|'commercial-residence'|'stepped-penthouse'|'cantilever-upper';
export const BUILDING_GEOMETRY_TEMPLATES: readonly {id:BuildingGeometryTemplateId;name:string;description:string}[]=[
  {id:'stilt-residence',name:"Stilt 8'-6\" + Residence",description:'Stilt parking ground, 10ft upper floors'},
  {id:'grand-gf',name:"Grand GF 11'-0\"",description:'Tall ground floor, 10ft upper floors'},
  {id:'commercial-residence',name:"Shop 12'-0\" + Residence",description:'Commercial ground, residential above'},
  {id:'stepped-penthouse',name:'Stepped Penthouse',description:'Top floor set back both sides'},
  {id:'cantilever-upper',name:'Cantilever Upper',description:'Ground narrower, upper wider, penthouse set back, wood soffits'},
] as const;
export function applyBuildingGeometryTemplate(id:BuildingGeometryTemplateId,upperFloors:number):BuildingGeometryConfig{
  const g=getDefaultBuildingGeometry(); const top=Math.max(0,upperFloors);
  if(id==='stilt-residence') g.floorOverrides[0]={role:'stilt',clearHeightInches:102};
  if(id==='grand-gf') g.floorOverrides[0]={role:'standard',clearHeightInches:132};
  if(id==='commercial-residence') g.floorOverrides[0]={role:'commercial',clearHeightInches:144};
  if(id==='stepped-penthouse'&&top>0) g.floorOverrides[top]={role:'penthouse',clearHeightInches:114,leftSetbackInches:48,rightSetbackInches:48,slabFrontProjectionInches:18,slabSideOverhangInches:6,slabSoffit:'wood'};
  if(id==='cantilever-upper'){
    g.floorOverrides[0]={role:'standard',leftSetbackInches:24,rightSetbackInches:24,slabThicknessInches:9,slabFrontProjectionInches:24,slabSideOverhangInches:6,slabSoffit:'wood'};
    if(top>=1) g.floorOverrides[1]={role:'standard',leftSetbackInches:-12,rightSetbackInches:-12,slabThicknessInches:9,slabFrontProjectionInches:18,slabSideOverhangInches:6,slabSoffit:'wood'};
    if(top>=2) g.floorOverrides[top]={role:'penthouse',clearHeightInches:114,leftSetbackInches:36,rightSetbackInches:36,frontSetbackInches:24,slabThicknessInches:9,slabFrontProjectionInches:30,slabSideOverhangInches:9,slabSoffit:'curved'};
  }
  return g;
}

export interface DatumSettings {
  /** Height of plinth above Ground Level (+0'-0" GL) in inches */
  plinthHeightInches: number;
  /** Standard window sill height above each floor's FFL in inches */
  sillHeightInches: number;
  /** Standard lintel height above each floor's FFL in inches */
  lintelHeightInches: number;
  /** Show horizontal guide line at plinth level on canvas */
  showPlinthGuide: boolean;
  /** Show horizontal guide lines at sill level on every floor on canvas */
  showSillGuide: boolean;
  /** Show horizontal guide lines at lintel level on every floor on canvas */
  showLintelGuide: boolean;
}

export function getDefaultDatumSettings(): DatumSettings {
  return {
    plinthHeightInches: PLINTH_INCHES,
    sillHeightInches: DEFAULT_SILL_INCHES,
    lintelHeightInches: DEFAULT_LINTEL_INCHES,
    showPlinthGuide: false,
    showSillGuide: false,
    showLintelGuide: false,
  };
}

export function clampPlinthInches(value: number): number {
  if (!Number.isFinite(value)) return PLINTH_INCHES;
  return Math.min(MAX_PLINTH_INCHES, Math.max(MIN_PLINTH_INCHES, Math.round(value)));
}

export function clampSillInches(value: number): number {
  if (!Number.isFinite(value)) return DEFAULT_SILL_INCHES;
  return Math.min(MAX_SILL_INCHES, Math.max(MIN_SILL_INCHES, Math.round(value)));
}

export function clampLintelInches(value: number): number {
  if (!Number.isFinite(value)) return DEFAULT_LINTEL_INCHES;
  return Math.min(MAX_LINTEL_INCHES, Math.max(MIN_LINTEL_INCHES, Math.round(value)));
}

export function sanitizeDatumSettings(raw: unknown): DatumSettings {
  const defaults = getDefaultDatumSettings();
  if (!raw || typeof raw !== 'object') return defaults;
  const obj = raw as Record<string, unknown>;

  const plinthNum =
    obj.plinthHeightInches !== undefined ? Number(obj.plinthHeightInches) : Number.NaN;
  const sillNum =
    obj.sillHeightInches !== undefined ? Number(obj.sillHeightInches) : Number.NaN;
  const lintelNum =
    obj.lintelHeightInches !== undefined ? Number(obj.lintelHeightInches) : Number.NaN;

  return {
    plinthHeightInches: Number.isFinite(plinthNum)
      ? clampPlinthInches(plinthNum)
      : defaults.plinthHeightInches,
    sillHeightInches: Number.isFinite(sillNum)
      ? clampSillInches(sillNum)
      : defaults.sillHeightInches,
    lintelHeightInches: Number.isFinite(lintelNum)
      ? clampLintelInches(lintelNum)
      : defaults.lintelHeightInches,
    showPlinthGuide:
      typeof obj.showPlinthGuide === 'boolean'
        ? obj.showPlinthGuide
        : defaults.showPlinthGuide,
    showSillGuide:
      typeof obj.showSillGuide === 'boolean'
        ? obj.showSillGuide
        : defaults.showSillGuide,
    showLintelGuide:
      typeof obj.showLintelGuide === 'boolean'
        ? obj.showLintelGuide
        : defaults.showLintelGuide,
  };
}

export const DEFAULT_PLOT_WIDTH_FT = 23;
export const MIN_PLOT_WIDTH_FT = 1;
export const MAX_PLOT_WIDTH_FT = 500;

export const COMMON_PLOT_WIDTHS_FT = [20, 23, 30, 40] as const;

export type ParapetStyle =
  | 'simple'
  | 'layered-cornice'
  | 'decorative'
  | 'horizontal-bands'
  | 'three-block'
  | 'cutout'
  | 'ms-louvered-parapet'
  | 'terrace-parapet-coping'
  | 'parapet-with-cutout'
  | 'roof-railing-parapet'
  | 'parapet-design-01' | 'parapet-design-02' | 'parapet-design-03'
  | 'parapet-design-04' | 'parapet-design-05' | 'parapet-design-06'
  | 'parapet-design-07';

export const DEFAULT_PARAPET_STYLE: ParapetStyle = 'simple';

export const PARAPET_STYLES: readonly {
  id: ParapetStyle;
  name: string;
}[] = [
  { id: 'simple', name: 'Simple parapet' },
  { id: 'layered-cornice', name: 'Layered cornice' },
  { id: 'decorative', name: 'Decorative parapet' },
  { id: 'horizontal-bands', name: 'Horizontal roofline bands' },
  { id: 'three-block', name: '3-block' },
  { id: 'cutout', name: 'Cutout' },
  { id: 'ms-louvered-parapet', name: 'MS Louvered Parapet' },
  { id: 'terrace-parapet-coping', name: 'Terrace Parapet with Coping' },
  { id: 'parapet-with-cutout', name: 'Parapet with Cutout' },
  { id: 'roof-railing-parapet', name: 'Roof Railing Parapet' },
  { id: 'parapet-design-01', name: 'Design 01 · Wood Centre' },
  { id: 'parapet-design-02', name: 'Design 02 · Slat Wings' },
  { id: 'parapet-design-03', name: 'Design 03 · Arch Diamond' },
  { id: 'parapet-design-04', name: 'Design 04 · Gold Tree' },
  { id: 'parapet-design-05', name: 'Design 05 · Stone Centre' },
  { id: 'parapet-design-06', name: 'Design 06 · Wood Slat Centre' },
  { id: 'parapet-design-07', name: 'Design 07 · Gold Bars' },
] as const;

export function isValidParapetStyle(value: unknown): value is ParapetStyle {
  return (
    typeof value === 'string' &&
    PARAPET_STYLES.some((s) => s.id === value)
  );
}

export type WallFinish =
  | 'smooth'
  | 'stone'
  | 'wooden-look'
  | 'textured-paint'
  | 'fluted'
  | 'brick'
  | 'exposed-brick'
  | 'travertine'
  | 'marble'
  | 'granite'
  | 'hpl-wood'
  | 'slate'
  | 'sandstone'
  | 'kota-stone'
  | 'cement'
  | 'glass';

export const DEFAULT_WALL_FINISH: WallFinish = 'smooth';

export const WALL_FINISHES: readonly {
  id: WallFinish;
  name: string;
}[] = [
  { id: 'smooth', name: 'Smooth / Emulsion' },
  { id: 'stone', name: 'Stone cladding' },
  { id: 'wooden-look', name: 'Wooden-look' },
  { id: 'textured-paint', name: 'Textured paint' },
  { id: 'fluted', name: 'Fluted' },
  { id: 'brick', name: 'Brick' },
  { id: 'exposed-brick', name: 'Exposed brick' },
  { id: 'travertine', name: 'Travertine' },
  { id: 'marble', name: 'Marble veined' },
  { id: 'granite', name: 'Granite speckled' },
  { id: 'hpl-wood', name: 'HPL wood panels' },
  { id: 'slate', name: 'Stacked slate' },
  { id: 'sandstone', name: 'Sandstone' },
  { id: 'kota-stone', name: 'Kota stone' },
  { id: 'cement', name: 'Exposed cement' },
  { id: 'glass', name: 'Reflective glass' },
] as const;

export function isValidWallFinish(value: unknown): value is WallFinish {
  return (
    typeof value === 'string' &&
    WALL_FINISHES.some((f) => f.id === value)
  );
}

const FLOOR_NAMES = [
  'Ground Floor',
  'First Floor',
  'Second Floor',
  'Third Floor',
  'Fourth Floor',
  'Fifth Floor',
] as const;

const FLOOR_CODES = ['GF', '1F', '2F', '3F', '4F', '5F'] as const;

export interface FloorBand {
  index: number; // 0 = Ground Floor, 1 = First Floor, etc.
  name: string;
  code: string;
  floorLevelInches: number; // Finished Floor Level (FFL) above GL
  ceilingLevelInches: number; // Underside of slab above GL
  slabTopInches: number; // Top of slab above GL
  clearHeightInches: number; // 120" (10'-0")
  slabThicknessInches: number; // 6" (0'-6")
  isTopFloor: boolean;
  role: FloorRole;
  leftInches: number; // wall left edge from plot left (negative = cantilever beyond plot)
  rightInches: number;
  widthInches: number;
  frontSetbackInches: number; // front wall plane recessed from facade plane
  slabLeftInches: number; // slab above this floor: union of this+above floor + overhang
  slabRightInches: number;
  slabWidthInches: number;
  slabFrontProjectionInches: number;
  slabSideOverhangInches: number;
  slabSoffit: SlabSoffitStyle;
  floorToFloorInches: number;
  footprintShape: FootprintShape;
  notchCorner: NotchCorner;
  notchWidthInches: number;
  notchDepthInches: number;
  slantAngleDeg: number;
  slantOffsetInches: number;
  /** Slab above this floor is cut to the footprint polygon (default ON
   *  whenever this or the floor above is non-rectangle) — it never spans
   *  the notch/slant void like a terrace (v17.94, Z). */
  slabFollowsFootprint: boolean;
  /** Extra slab pull-back from the cut edge, inches (+ = bigger cut /
   *  smaller slab, − = slab lip into the void). */
  slabCutInsetInches: number;
  showCutLabel: boolean;
  plotPoints?: PlotPoint[];
}

export interface ElevationModel {
  plotWidthFeet: number;
  plotWidthInches: number;
  upperFloors: number;
  totalStoreys: number; // Ground + upperFloors
  buildingCode: string; // e.g. "G+1"
  plinthBottomInches: number; // 0
  plinthTopInches: number; // 18"
  floors: FloorBand[];
  terraceLevelInches: number; // Top of top slab
  parapetTopInches: number; // Total building height (GL to parapet top)
  totalHeightInches: number;
  parapetHeightInches: number;
  topFloorLeftInches: number;
  topFloorRightInches: number;
  topFloorWidthInches: number;
  minLeftInches: number; // widest extent incl. cantilevers/slabs (canvas fit)
  maxRightInches: number;
  buildingGeometry: BuildingGeometryConfig;
}

/**
 * Formats an exact inch value into architectural feet-and-inches notation, e.g. 25'-9" or 1'-6".
 */
export function formatInches(totalInches: number): string {
  const rounded = Math.round(totalInches);
  const sign = rounded < 0 ? '-' : '';
  const abs = Math.abs(rounded);
  const feet = Math.floor(abs / 12);
  const inches = abs % 12;
  return `${sign}${feet}'-${inches}"`;
}

/**
 * Splits an inch value into whole feet and remaining inches (0–11).
 */
export function splitFeetInches(totalInches: number): {
  sign: 1 | -1;
  feet: number;
  inches: number;
} {
  const rounded = Math.round(totalInches);
  const sign: 1 | -1 = rounded < 0 ? -1 : 1;
  const abs = Math.abs(rounded);
  return {
    sign,
    feet: Math.floor(abs / 12),
    inches: abs % 12,
  };
}

/**
 * Formats an elevation datum level above Ground Level, e.g. +0'-0", +1'-6", +25'-9".
 */
export function formatDatumLevel(inchesAboveGround: number): string {
  return `+${formatInches(inchesAboveGround)}`;
}

/**
 * Formats a plot width in decimal feet into architectural feet-and-inches notation.
 * E.g. 23 -> 23'-0", 23.5 -> 23'-6", 23.25 -> 23'-3".
 */
export function formatFeetToFeetInches(feet: number): string {
  return formatInches(feet * 12);
}

/**
 * Computes the complete front-elevation vertical stack and total height.
 */
export function computeElevationModel(
  plotWidthFeet: number,
  upperFloors: number,
  plinthHeightInches: number = PLINTH_INCHES,
  buildingGeometry?: BuildingGeometryConfig
): ElevationModel {
  const clampedUpper = Math.min(
    MAX_UPPER_FLOORS,
    Math.max(MIN_UPPER_FLOORS, Math.round(upperFloors))
  );
  const safeWidth =
    Number.isFinite(plotWidthFeet) && plotWidthFeet > 0
      ? Math.min(MAX_PLOT_WIDTH_FT, Math.max(MIN_PLOT_WIDTH_FT, plotWidthFeet))
      : DEFAULT_PLOT_WIDTH_FT;
  const safePlinth = clampPlinthInches(plinthHeightInches);

  const geometry = sanitizeBuildingGeometry(buildingGeometry);
  const totalStoreys = 1 + clampedUpper;
  const floors: FloorBand[] = [];
  let cursor = safePlinth;
  for (let i = 0; i < totalStoreys; i++) {
    const ov = geometry.floorOverrides[i] ?? {};
    const clear = clampFloorClearInches(ov.clearHeightInches ?? FLOOR_CLEAR_INCHES);
    const slab = clampSlabInches(ov.slabThicknessInches ?? SLAB_INCHES);
    const maxSetback = Math.max(0, (safeWidth * 12 - MIN_FLOOR_WIDTH_INCHES) / 2);
    const left = Math.min(maxSetback, Math.max(-72, ov.leftSetbackInches ?? 0));
    const right = Math.min(maxSetback, Math.max(-72, ov.rightSetbackInches ?? 0));
    const floorLevelInches = cursor;
    const ceilingLevelInches = floorLevelInches + clear;
    const slabTopInches = ceilingLevelInches + slab;
    floors.push({
      index: i,
      name: FLOOR_NAMES[i] ?? `Floor ${i}`,
      code: FLOOR_CODES[i] ?? `${i}F`,
      floorLevelInches, ceilingLevelInches, slabTopInches,
      clearHeightInches: clear, slabThicknessInches: slab,
      isTopFloor: i === totalStoreys - 1,
      role: ov.role ?? 'standard',
      leftInches: left, rightInches: safeWidth * 12 - right,
      widthInches: safeWidth * 12 - left - right,
      frontSetbackInches: clampFrontSetback(ov.frontSetbackInches ?? 0),
      slabLeftInches: left, slabRightInches: safeWidth * 12 - right,
      slabWidthInches: safeWidth * 12 - left - right,
      slabFrontProjectionInches: clampSlabProjection(ov.slabFrontProjectionInches ?? DEFAULT_SLAB_FRONT_PROJECTION_INCHES),
      slabSideOverhangInches: clampSlabProjection(ov.slabSideOverhangInches ?? DEFAULT_SLAB_SIDE_OVERHANG_INCHES),
      slabSoffit: isValidSlabSoffit(ov.slabSoffit) ? ov.slabSoffit : 'flat',
      floorToFloorInches: clear + slab,
      footprintShape: isValidFootprintShape(ov.footprintShape) ? ov.footprintShape : 'rectangle',
      notchCorner: isValidNotchCorner(ov.notchCorner) ? ov.notchCorner : 'front-left',
      notchWidthInches: Math.min(360, Math.max(0, Math.round(ov.notchWidthInches ?? 0))),
      notchDepthInches: Math.min(360, Math.max(0, Math.round(ov.notchDepthInches ?? 0))),
      slantAngleDeg: Math.min(80, Math.max(0, Math.round(ov.slantAngleDeg ?? 0))),
      slantOffsetInches: Math.min(360, Math.max(0, Math.round(ov.slantOffsetInches ?? 0))),
      slabFollowsFootprint: ov.slabFollowsFootprint ?? ((ov.footprintShape ?? 'rectangle') !== 'rectangle'),
      slabCutInsetInches: Math.min(72, Math.max(-72, Math.round(ov.slabCutInsetInches ?? 0))),
      showCutLabel: ov.showCutLabel ?? true,
      plotPoints: ov.plotPoints ? ov.plotPoints.map(q=>({...q})) : undefined,
    });
    cursor = slabTopInches;
  }
  // Slab above floor i must cover BOTH floor i and the floor it carries
  // (i+1): an upper floor wider than ground cantilevers on this slab, a
  // set-back penthouse still sits on a full-width terrace slab. The slab
  // is never cut down to the narrower floor (v17.4 defect).
  for (let i = 0; i < floors.length; i++) {
    const f = floors[i]; const above = floors[i + 1];
    // v17.94: slab follows footprint by default if EITHER floor it joins
    // is cut (explicit user toggle in the override always wins).
    const ovF = geometry.floorOverrides[i] ?? {};
    if (ovF.slabFollowsFootprint === undefined && above && above.footprintShape !== 'rectangle') f.slabFollowsFootprint = true;
    const l = Math.min(f.leftInches, above ? above.leftInches : f.leftInches) - f.slabSideOverhangInches;
    const r = Math.max(f.rightInches, above ? above.rightInches : f.rightInches) + f.slabSideOverhangInches;
    f.slabLeftInches = l; f.slabRightInches = r; f.slabWidthInches = r - l;
  }
  const terraceLevelInches = cursor;
  const parapetTopInches = terraceLevelInches + geometry.parapetHeightInches;
  const topFloor = floors[floors.length - 1];

  return {
    plotWidthFeet: safeWidth,
    plotWidthInches: safeWidth * 12,
    upperFloors: clampedUpper,
    totalStoreys,
    buildingCode: `G+${clampedUpper}`,
    plinthBottomInches: 0,
    plinthTopInches: safePlinth,
    floors,
    terraceLevelInches,
    parapetTopInches,
    totalHeightInches: parapetTopInches,
    parapetHeightInches: geometry.parapetHeightInches,
    topFloorLeftInches: topFloor.leftInches,
    topFloorRightInches: topFloor.rightInches,
    topFloorWidthInches: topFloor.widthInches,
    minLeftInches: Math.min(0, ...floors.map(f => Math.min(f.leftInches, f.slabLeftInches))),
    maxRightInches: Math.max(safeWidth * 12, ...floors.map(f => Math.max(f.rightInches, f.slabRightInches))),
    buildingGeometry: geometry,
  };
}

/**
 * Finds the floor band that an elevation Y coordinate (or element) belongs to.
 */
export function findFloorAtY(
  model: ElevationModel,
  yInches: number
): FloorBand {
  for (let i = model.floors.length - 1; i >= 0; i--) {
    const floor = model.floors[i];
    if (yInches >= floor.floorLevelInches - 0.001) {
      return floor;
    }
  }
  return model.floors[0];
}

/**
 * Finds the governing floor band for an element based on its bottom/vertical span.
 */
export function findElementFloor(
  model: ElevationModel,
  yInches: number,
  heightInches: number
): FloorBand {
  // Check bottom edge first (most architectural elements sit on or above their floor).
  // If bottom sits inside a slab directly below a floor, check slightly above bottom or center.
  const refY = yInches + Math.min(heightInches * 0.25, 12);
  for (let i = model.floors.length - 1; i >= 0; i--) {
    const floor = model.floors[i];
    if (refY >= floor.floorLevelInches) {
      return floor;
    }
  }
  return model.floors[0];
}

export function getFloorBoundsAtY(model:ElevationModel,yInches:number):{leftInches:number;rightInches:number;widthInches:number}{
  if(yInches>=model.terraceLevelInches-0.001) return {leftInches:model.topFloorLeftInches,rightInches:model.topFloorRightInches,widthInches:model.topFloorWidthInches};
  const f=findFloorAtY(model,yInches); return {leftInches:f.leftInches,rightInches:f.rightInches,widthInches:f.widthInches};
}

/* ------------------------------------------------------------------ */
/* v17.94 slab-cut footprint polygons.                                 */
/* Plan coords (inches): x = west(left) -> east(right) across the     */
/* FRONT (south) face, z = rear(north)=0 -> front(south)=depth.       */
/* front-left = SW corner. One polygon drives 2D clips, both 3D       */
/* engines, parapet runs and GLB exports, so the cut is identical     */
/* everywhere and the void stays truly empty.                         */
/* ------------------------------------------------------------------ */
export interface PlanPoint { x: number; z: number }
export type ElevationSide = 'front' | 'left' | 'right' | 'rear';

interface CutSpec { shape: FootprintShape; corner: NotchCorner; nw: number; nd: number }

/** Polygon for bounds [x0,x1] x [z0,z1] with an optional corner cut.
 *  nw = cut width along front/rear, nd = cut depth along the side. */
function cutPolygon(x0: number, x1: number, z0: number, z1: number, cut: CutSpec | null): PlanPoint[] {
  const rect: PlanPoint[] = [{x:x0,z:z0},{x:x1,z:z0},{x:x1,z:z1},{x:x0,z:z1}];
  if (!cut || cut.shape === 'rectangle') return rect;
  const nw = Math.min(Math.max(0, cut.nw), Math.max(0, (x1 - x0) - 12));
  const nd = Math.min(Math.max(0, cut.nd), Math.max(0, (z1 - z0) - 12));
  if (nw <= 0 || nd <= 0) return rect;
  const left = cut.corner.endsWith('left');
  const front = cut.corner.startsWith('front');
  // Inner corner of the void + the two points where the cut meets the
  // outer boundary, walked in polygon order (rear-left, rear-right,
  // front-right, front-left).
  const ix = left ? x0 + nw : x1 - nw;          // inner x
  const iz = front ? z1 - nd : z0 + nd;         // inner z
  const onFace = { x: ix, z: front ? z1 : z0 }; // on front/rear edge
  const onSide = { x: left ? x0 : x1, z: iz };  // on left/right edge
  const inner = { x: ix, z: iz };
  const cutPts = cut.shape === 'slant-cut'
    ? [onFace, onSide]
    : (left === front ? [onFace, inner, onSide] : [onSide, inner, onFace]);
  // Walk the rectangle, replacing the cut corner with cutPts in order.
  const corners: { p: PlanPoint; id: NotchCorner }[] = [
    { p: {x:x0,z:z0}, id: 'rear-left' }, { p: {x:x1,z:z0}, id: 'rear-right' },
    { p: {x:x1,z:z1}, id: 'front-right' }, { p: {x:x0,z:z1}, id: 'front-left' },
  ];
  const out: PlanPoint[] = [];
  for (const c of corners) {
    if (c.id !== cut.corner) { out.push(c.p); continue; }
    // Order cut points so the walk stays continuous around the boundary.
    const ordered = (cut.shape === 'slant-cut' && left !== front)
      ? [...cutPts].reverse() : cutPts;
    out.push(...ordered);
  }
  return out;
}

function floorCut(floor: FloorBand): CutSpec | null {
  if (floor.footprintShape === 'rectangle') return null;
  return { shape: floor.footprintShape, corner: floor.notchCorner, nw: floor.notchWidthInches, nd: floor.notchDepthInches };
}

/** True floor-plate polygon (inches). depthInches = building depth
 *  (left/right side width). Front wall plane honours front setback. */
export function footprintPolygon(floor: FloorBand, depthInches: number): PlanPoint[] {
  if (floor.footprintShape==='custom' && floor.plotPoints && floor.plotPoints.length>=3)
    return floor.plotPoints.map(q=>({x:q.x,z:q.z}));
  const z1 = Math.max(12, depthInches - floor.frontSetbackInches);
  return cutPolygon(floor.leftInches, floor.rightInches, 0, z1, floorCut(floor));
}
export function polygonAreaSqFt(poly: readonly PlanPoint[]): number {
  let a=0; for(let i=0;i<poly.length;i++){const p=poly[i],q=poly[(i+1)%poly.length];a+=p.x*q.z-q.x*p.z;} return Math.abs(a/2)/144;
}
export function pointInPolygon(pt: PlanPoint, poly: readonly PlanPoint[]): boolean {
  let inside=false; for(let i=0,j=poly.length-1;i<poly.length;j=i++){const a=poly[i],b=poly[j];
    if(((a.z>pt.z)!==(b.z>pt.z)) && pt.x < (b.x-a.x)*(pt.z-a.z)/(b.z-a.z)+a.x) inside=!inside;} return inside;
}

/** Floor governing the slab ABOVE `floor`: the floor it carries, else
 *  itself (roof slab). Null when the slab is a plain rectangle. */
export function slabGoverningFloor(floor: FloorBand, above: FloorBand | null | undefined): FloorBand | null {
  if (!floor.slabFollowsFootprint) return null;
  const gov = above ?? floor;
  return gov.footprintShape === 'rectangle' ? null : gov;
}

/** Slab polygon (inches): governing footprint expanded by the slab's
 *  side overhang / front projection, cut pulled back by
 *  slabCutInsetInches (+ = smaller slab). Rectangle when not following. */
export function slabPolygon(floor: FloorBand, above: FloorBand | null | undefined, depthInches: number): PlanPoint[] {
  const zFront = Math.max(12, depthInches - floor.frontSetbackInches) + floor.slabFrontProjectionInches;
  const gov = slabGoverningFloor(floor, above);
  if (gov && gov.footprintShape==='custom' && gov.plotPoints && gov.plotPoints.length>=3) {
    const poly=footprintPolygon(gov, depthInches);
    const xs=poly.map(q=>q.x), zs=poly.map(q=>q.z);
    const minX=Math.min(...xs),maxX=Math.max(...xs),minZ=Math.min(...zs),maxZ=Math.max(...zs);
    const inset=floor.slabCutInsetInches, oh=floor.slabSideOverhangInches, fp=floor.slabFrontProjectionInches;
    return poly.map(q=>({ x: q.x + (Math.abs(q.x-minX)<1?-oh:Math.abs(q.x-maxX)<1?oh:(q.x<(minX+maxX)/2?inset:-inset)),
                           z: q.z + (Math.abs(q.z-minZ)<1?-oh:Math.abs(q.z-maxZ)<1?fp:(q.z<(minZ+maxZ)/2?inset:-inset)) }));
  }
  if (!gov) return cutPolygon(floor.slabLeftInches, floor.slabRightInches, -floor.slabSideOverhangInches, zFront, null);
  const inset = floor.slabCutInsetInches;
  return cutPolygon(floor.slabLeftInches, floor.slabRightInches, -floor.slabSideOverhangInches, zFront, {
    shape: gov.footprintShape, corner: gov.notchCorner,
    nw: gov.notchWidthInches + inset,
    nd: gov.notchDepthInches + inset,
  });
}

/** Parapet polygon = top-floor footprint (parapet follows its perimeter
 *  and stops at the cut; inner return runs close the L/diagonal). */
export function parapetPolygon(topFloor: FloorBand, depthInches: number): PlanPoint[] {
  return footprintPolygon(topFloor, depthInches);
}

/**
 * Cut interval on one elevation's x-axis (inches, that side's own
 * coordinates: front west->east, rear east->west as drawn, left
 * rear->front, right front->rear). Null = wall runs full width here.
 * `extraInches` widens the void (slab inset) / narrows it (overhang).
 */
export function cutIntervalOnSide(
  floor: FloorBand, side: ElevationSide, frontWidthInches: number, depthInches: number, extraInches = 0,
): { start: number; end: number } | null {
  if (floor.footprintShape === 'rectangle') return null;
  if (floor.footprintShape === 'custom' && floor.plotPoints && floor.plotPoints.length>=3) {
    const poly=floor.plotPoints;
    const xs=poly.map(q=>q.x), zs=poly.map(q=>q.z);
    const minX=Math.min(...xs),maxX=Math.max(...xs),minZ=Math.min(...zs),maxZ=Math.max(...zs);
    // Covered intervals where a polygon edge lies on that side boundary.
    const covered:[number,number][]=[];
    for(let i=0;i<poly.length;i++){const a=poly[i],b=poly[(i+1)%poly.length];
      if(side==='front'&&Math.abs(a.z-maxZ)<1&&Math.abs(b.z-maxZ)<1)covered.push([Math.min(a.x,b.x),Math.max(a.x,b.x)]);
      if(side==='rear'&&Math.abs(a.z-minZ)<1&&Math.abs(b.z-minZ)<1)covered.push([Math.min(a.x,b.x),Math.max(a.x,b.x)]);
      if(side==='left'&&Math.abs(a.x-minX)<1&&Math.abs(b.x-minX)<1)covered.push([Math.min(a.z,b.z),Math.max(a.z,b.z)]);
      if(side==='right'&&Math.abs(a.x-maxX)<1&&Math.abs(b.x-maxX)<1)covered.push([Math.min(a.z,b.z),Math.max(a.z,b.z)]);}
    const lo=(side==='front'||side==='rear')?minX:minZ, hi=(side==='front'||side==='rear')?maxX:maxZ;
    if(!covered.length) return {start:lo-extraInches,end:hi+extraInches};
    covered.sort((a,b)=>a[0]-b[0]);
    const voids:[number,number][]=[]; let cur=lo;
    for(const [a,b] of covered){ if(a>cur+1)voids.push([cur,a]); cur=Math.max(cur,b); }
    if(cur<hi-1)voids.push([cur,hi]);
    if(!voids.length) return null;
    voids.sort((a,b)=>(b[1]-b[0])-(a[1]-a[0]));
    let [vs,ve]=voids[0]; vs-=extraInches; ve+=extraInches;
    // Map to side drawing coordinates: rear drawn east->west, right front->rear.
    if(side==='rear') return {start:frontWidthInches-ve,end:frontWidthInches-vs};
    if(side==='right') return {start:depthInches-ve,end:depthInches-vs};
    return {start:vs,end:ve};
  }
  const left = floor.notchCorner.endsWith('left');
  const front = floor.notchCorner.startsWith('front');
  if (side === 'front' || side === 'rear') {
    if ((side === 'front') !== front) return null;
    const nw = Math.min(frontWidthInches - 12, Math.max(0, floor.notchWidthInches + extraInches));
    if (nw <= 0) return null;
    // Front: SW/NW void at x start. Rear drawn from behind: west is at
    // the right end, so a left (west) corner void sits at the x end.
    const atStart = side === 'front' ? left : !left;
    return atStart ? { start: floor.leftInches, end: floor.leftInches + nw }
                   : { start: floor.rightInches - nw, end: floor.rightInches };
  }
  if ((side === 'left') !== left) return null;
  const nd = Math.min(depthInches - 12, Math.max(0, floor.notchDepthInches + extraInches));
  if (nd <= 0) return null;
  // Left x rear->front: front void at x end. Right x front->rear:
  // front void at x start.
  const atStart = side === 'right' ? front : !front;
  return atStart ? { start: 0, end: nd } : { start: depthInches - nd, end: depthInches };
}

/** Slab cut interval on one elevation (governing floor + inset −
 *  overhang). Null = slab band runs full width on this side. */
export function slabCutIntervalOnSide(
  floor: FloorBand, above: FloorBand | null | undefined, side: ElevationSide,
  frontWidthInches: number, depthInches: number,
): { start: number; end: number } | null {
  const gov = slabGoverningFloor(floor, above);
  if (!gov) return null;
  const overhang = (side === 'front' || side === 'rear') ? floor.slabSideOverhangInches : floor.slabFrontProjectionInches;
  return cutIntervalOnSide(gov, side, frontWidthInches, depthInches, floor.slabCutInsetInches - overhang);
}

/** True when an element box sits (partly) in a floor's cut void on this
 *  side — used to clip + warn in 2D and skip in 3D. Compound/gate
 *  elements are exempted by the caller (they live in the open gap). */
export function elementInCutZone(
  el: { xInches: number; yInches: number; widthInches: number; heightInches: number },
  floors: readonly FloorBand[], side: ElevationSide,
  frontWidthInches: number, depthInches: number,
): FloorBand | null {
  for (const floor of floors) {
    const iv = cutIntervalOnSide(floor, side, frontWidthInches, depthInches);
    if (!iv) continue;
    const yOverlap = el.yInches < floor.ceilingLevelInches - 1 && el.yInches + el.heightInches > floor.floorLevelInches + 1;
    const xOverlap = el.xInches < iv.end - 1 && el.xInches + el.widthInches > iv.start + 1;
    if (xOverlap && yOverlap) return floor;
  }
  return null;
}

/** Inner (non-boundary) polygon edges = L return/back walls or the
 *  slant diagonal. Outer edges are built by the normal wall skins. */
export function innerPolygonEdges(
  poly: readonly PlanPoint[], x0: number, x1: number, z0: number, z1: number,
): { a: PlanPoint; b: PlanPoint }[] {
  const eps = 0.6; const edges: { a: PlanPoint; b: PlanPoint }[] = [];
  for (let i = 0; i < poly.length; i++) {
    const a = poly[i], b = poly[(i + 1) % poly.length];
    const onBoundary =
      (Math.abs(a.x - x0) < eps && Math.abs(b.x - x0) < eps) ||
      (Math.abs(a.x - x1) < eps && Math.abs(b.x - x1) < eps) ||
      (Math.abs(a.z - z0) < eps && Math.abs(b.z - z0) < eps) ||
      (Math.abs(a.z - z1) < eps && Math.abs(b.z - z1) < eps);
    if (!onBoundary) edges.push({ a, b });
  }
  return edges;
}
