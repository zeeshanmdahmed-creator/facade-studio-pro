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
export type FootprintShape='rectangle'|'l-notch'|'slant-cut';
export const FOOTPRINT_SHAPES: readonly {id:FootprintShape;name:string}[]=[
  {id:'rectangle',name:'Rectangle'},{id:'l-notch',name:'L-Notch (corner cut out)'},{id:'slant-cut',name:'Slant-Cut (diagonal road)'},
] as const;
export function isValidFootprintShape(v:unknown): v is FootprintShape { return v==='rectangle'||v==='l-notch'||v==='slant-cut'; }
export type NotchCorner='front-left'|'front-right'|'rear-left'|'rear-right';
export const NOTCH_CORNERS: readonly {id:NotchCorner;name:string}[]=[
  {id:'front-left',name:'Front-Left'},{id:'front-right',name:'Front-Right'},{id:'rear-left',name:'Rear-Left'},{id:'rear-right',name:'Rear-Right'},
] as const;
export function isValidNotchCorner(v:unknown): v is NotchCorner { return v==='front-left'||v==='front-right'||v==='rear-left'||v==='rear-right'; }
export interface FloorGeometryOverride { clearHeightInches?:number; slabThicknessInches?:number; role?:FloorRole; leftSetbackInches?:number; rightSetbackInches?:number; frontSetbackInches?:number; slabFrontProjectionInches?:number; slabSideOverhangInches?:number; slabSoffit?:SlabSoffitStyle; footprintShape?:FootprintShape; notchCorner?:NotchCorner; notchWidthInches?:number; notchDepthInches?:number; slantAngleDeg?:number; slantOffsetInches?:number; }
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
    });
    cursor = slabTopInches;
  }
  // Slab above floor i must cover BOTH floor i and the floor it carries
  // (i+1): an upper floor wider than ground cantilevers on this slab, a
  // set-back penthouse still sits on a full-width terrace slab. The slab
  // is never cut down to the narrower floor (v17.4 defect).
  for (let i = 0; i < floors.length; i++) {
    const f = floors[i]; const above = floors[i + 1];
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
