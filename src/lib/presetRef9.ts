/**
 * Ref-9 presets (2026-12-23): one preset per reference image Zeeshan
 * uploaded, built from library elements (new Ref-9 elements first).
 * These replace the old generic Preset G+1 A … G+5 B ten.
 * Datums: GF FFL 18, F1 144, F2 270, F3 396 (inches above GL).
 */
import type { MaterialSwatchId } from './colors';
import { BuildingGeometryConfig, computeElevationModel, ElevationModel, FloorGeometryOverride } from './elevation';
import {
  CurtainStyle, ElementKind, ElementStyle, FacadeElement, WindowBorderStyle,
  clampElementPosition, createElementId, getElementDefinition, getMaxElevationTopInches,
} from './elements';
import type { BuiltPresetElevation } from './presets';

interface S {
  kind: ElementKind; style?: ElementStyle; borderStyle?: WindowBorderStyle;
  divisions?: number; curtainStyle?: CurtainStyle; color: string;
  materialFinish?: MaterialSwatchId; depthShadow?: number; recessDepthInches?: number;
  x: number; y: number; w: number; h: number;
}

function mat(specs: S[], model: ElevationModel, span: number): FacadeElement[] {
  const W = model.plotWidthInches;
  return specs.map((s) => {
    const d = getElementDefinition(s.kind);
    const sx = Math.round((s.x / span) * W);
    const sw = Math.max(Math.min(d.minWidthInches, W), Math.round((s.w / span) * W));
    const h = Math.min(getMaxElevationTopInches(model, s.kind), s.h);
    const c = clampElementPosition(sx, s.y, sw, h, model, s.kind);
    return {
      id: createElementId(), side: 'front' as const, kind: s.kind,
      ...(s.style ? { style: s.style } : {}),
      ...(s.borderStyle ? { borderStyle: s.borderStyle } : {}),
      ...(s.divisions !== undefined ? { divisions: s.divisions } : {}),
      ...(s.curtainStyle ? { curtainStyle: s.curtainStyle } : {}),
      ...(s.materialFinish ? { materialFinish: s.materialFinish } : {}),
      depthShadow: s.depthShadow ?? 62,
      ...(s.recessDepthInches !== undefined ? { recessDepthInches: s.recessDepthInches } : {}),
      label: d.name, isCustomLabel: false, color: s.color,
      xInches: c.xInches, yInches: c.yInches,
      widthInches: Math.min(W - c.xInches, sw), heightInches: h,
    };
  });
}

const WHT = '#F7F3EA', CRM = '#EFE6D4', CHR = '#33383F', TEAK = '#A9713F',
  DOOR = '#6E4527', STONE = '#B9A888', GRY = '#9AA0A6', DGRY = '#5E646C';

type Geom = { parapet?: number; floors: Record<number, FloorGeometryOverride> };
function base(frontFt: number, upper: number, colors: string[], front: S[], geom?: Geom): BuiltPresetElevation {
  const buildingGeometry: BuildingGeometryConfig | undefined = geom
    ? { parapetHeightInches: geom.parapet ?? 39, floorOverrides: geom.floors }
    : undefined;
  const model = computeElevationModel(frontFt, upper, 18, buildingGeometry);
  const floorColors: Record<number, string> = {};
  const floorFinishes: BuiltPresetElevation['floorFinishes'] = {};
  colors.forEach((c, i) => { floorColors[i] = c; floorFinishes[i] = 'smooth'; });
  return {
    sideWidthsFeet: { front: frontFt, rear: frontFt, left: 30, right: 30 },
    activeSide: 'front', cornerSide: 'right', upperFloors: upper,
    parapetStyle: 'simple', floorColors, floorFinishes, buildingGeometry,
    elements: mat(front, model, frontFt * 12),
  };
}

/** 1 — House_Elevation guide image: soffit clarity, wood + stone tile, garage wing. */
export function buildRef9SoffitClarity(): BuiltPresetElevation {
  return base(36, 1, [CRM, WHT], [
    { kind: 'travertine-stone-panel', color: STONE, materialFinish: 'travertine', x: 36, y: 18, w: 216, h: 112, depthShadow: 44 },
    { kind: 'fixed-picture-window', color: CHR, divisions: 2, x: 66, y: 30, w: 78, h: 96, depthShadow: 70, recessDepthInches: 18 },
    { kind: 'hpl-wood-plank-wall', color: TEAK, materialFinish: 'wood-teak', x: 252, y: 18, w: 66, h: 112, depthShadow: 52 },
    { kind: 'flush-grooved-door', color: DOOR, materialFinish: 'wood-walnut', x: 264, y: 18, w: 42, h: 90, depthShadow: 66, recessDepthInches: 36 },
    { kind: 'cladding-panel', color: CRM, x: 318, y: 18, w: 114, h: 96, depthShadow: 40 },
    { kind: 'sectional-garage-door', color: '#4A4038', x: 330, y: 18, w: 90, h: 84, depthShadow: 58 },
    { kind: 'planter-bed', color: STONE, x: 30, y: 0, w: 230, h: 20, depthShadow: 36 },
    { kind: 'shrub-plant', color: '#527A3E', x: 48, y: 8, w: 44, h: 30 },
    { kind: 'shrub-plant', color: '#527A3E', x: 150, y: 8, w: 44, h: 30 },
    { kind: 'fixed-picture-window', color: CHR, divisions: 2, x: 66, y: 152, w: 84, h: 102, depthShadow: 72, recessDepthInches: 18 },
    { kind: 'hpl-wood-plank-wall', color: TEAK, materialFinish: 'wood-teak', x: 156, y: 146, w: 78, h: 112, depthShadow: 54 },
    { kind: 'cladding-panel', color: WHT, x: 240, y: 146, w: 96, h: 112, depthShadow: 42 },
    { kind: 'balcony-glass-slider', color: CHR, divisions: 2, x: 252, y: 152, w: 72, h: 92, depthShadow: 62, recessDepthInches: 60 },
    { kind: 'frameless-glass-railing', color: CHR, x: 240, y: 146, w: 110, h: 40, depthShadow: 30 },
    { kind: 'side-return-wall', color: '#D9CFBB', x: 336, y: 146, w: 34, h: 112, depthShadow: 70 },
  ], { parapet: 12, floors: { 0: { leftSetbackInches: 24, rightSetbackInches: 0, slabThicknessInches: 12, slabFrontProjectionInches: 36, slabSideOverhangInches: 12, slabSoffit: 'wood' }, 1: { role: 'penthouse', leftSetbackInches: -18, rightSetbackInches: 36, slabThicknessInches: 12, slabFrontProjectionInches: 48, slabSideOverhangInches: 18, slabSoffit: 'wood' } } });
}

/** 2 — Khalid Design 360in: perforated screen, frame-box glass, slatted gate, car. */
export function buildRef9PerforatedKhalid(): BuiltPresetElevation {
  return base(30, 2, [WHT, '#E8E8E6', '#E8E8E6'], [
    { kind: 'vertical-bar-compound-gate', color: CHR, x: 12, y: 0, w: 168, h: 96, depthShadow: 56 },
    { kind: 'stone-gate-pillar-planter', color: STONE, x: 186, y: 0, w: 30, h: 108, depthShadow: 62 },
    { kind: 'house-number-plaque', color: CHR, x: 192, y: 66, w: 18, h: 18 },
    { kind: 'entrance-steps', color: GRY, x: 180, y: 0, w: 72, h: 18, depthShadow: 44 },
    { kind: 'flush-grooved-door', color: DOOR, x: 222, y: 18, w: 40, h: 90, depthShadow: 60 , recessDepthInches: 30 },
    { kind: 'travertine-stone-panel', color: '#D8D2C4', x: 262, y: 18, w: 92, h: 112, depthShadow: 42 },
    { kind: 'car-silhouette', color: WHT, x: 252, y: 0, w: 102, h: 66, depthShadow: 24 },
    { kind: 'perforated-metal-screen', color: DGRY, x: 36, y: 150, w: 120, h: 228, depthShadow: 66 },
    { kind: 'vertical-ms-louver-fins', color: CHR, x: 162, y: 150, w: 30, h: 228, depthShadow: 52 },
    { kind: 'frame-box-balcony', color: DGRY, x: 198, y: 150, w: 152, h: 150, depthShadow: 86 , recessDepthInches: 48 },
    { kind: 'balcony-glass-slider', color: CHR, divisions: 3, x: 216, y: 168, w: 116, h: 104, depthShadow: 64 , recessDepthInches: 48 },
    { kind: 'curtain-interior', curtainStyle: 'sheer-drapes', color: '#C8B090', x: 220, y: 172, w: 108, h: 96, depthShadow: 36 },
    { kind: 'frameless-glass-railing', color: CHR, x: 204, y: 156, w: 140, h: 42, depthShadow: 28 },
    { kind: 'cladding-panel', color: '#D8D8D6', x: 198, y: 306, w: 152, h: 72, depthShadow: 44 },
    { kind: 'window', style: 'sliding-2', borderStyle: 'minimal', color: CHR, x: 222, y: 318, w: 44, h: 52, depthShadow: 56 , recessDepthInches: 18 },
    { kind: 'window', style: 'sliding-2', borderStyle: 'minimal', color: CHR, x: 292, y: 318, w: 44, h: 52, depthShadow: 56 , recessDepthInches: 18 },
    { kind: 'frameless-glass-railing', color: CHR, x: 192, y: 300, w: 158, h: 34, depthShadow: 28 },
  ], { parapet: 18, floors: { 0: { leftSetbackInches: 0, rightSetbackInches: 0, slabThicknessInches: 9, slabFrontProjectionInches: 18, slabSideOverhangInches: 6, slabSoffit: 'flat' }, 1: { leftSetbackInches: 0, rightSetbackInches: -6, slabThicknessInches: 9, slabFrontProjectionInches: 12, slabSideOverhangInches: 6, slabSoffit: 'flat' }, 2: { role: 'penthouse', leftSetbackInches: 120, rightSetbackInches: 0, frontSetbackInches: 24, slabThicknessInches: 9, slabFrontProjectionInches: 24, slabSideOverhangInches: 9, slabSoffit: 'flat' } } });
}

/** 3 — Modern 30 ft: wood tower, hanging planters, double-height stair glass, cars. */
export function buildRef9Modern30(): BuiltPresetElevation {
  return base(30, 2, [WHT, WHT, WHT], [
    { kind: 'hpl-wood-plank-wall', color: TEAK, materialFinish: 'wood-teak', x: 42, y: 18, w: 54, h: 360, depthShadow: 54 },
    { kind: 'window', style: 'standard', borderStyle: 'minimal', color: CHR, x: 108, y: 48, w: 30, h: 54, depthShadow: 58 , recessDepthInches: 18 },
    { kind: 'flush-grooved-door', color: DOOR, x: 156, y: 18, w: 42, h: 96, depthShadow: 62 , recessDepthInches: 30 },
    { kind: 'staircase-glazing', color: CHR, divisions: 3, x: 210, y: 18, w: 108, h: 234, depthShadow: 68 , recessDepthInches: 18 },
    { kind: 'scale-figure', color: CHR, x: 246, y: 18, w: 18, h: 68, depthShadow: 20 },
    { kind: 'car-silhouette', color: WHT, x: 18, y: 0, w: 96, h: 62, depthShadow: 24 },
    { kind: 'car-silhouette', color: WHT, x: 108, y: 0, w: 84, h: 54, depthShadow: 24 },
    { kind: 'vertical-bar-compound-gate', color: CHR, x: 150, y: 0, w: 54, h: 62, depthShadow: 50 },
    { kind: 'planter-bed', color: STONE, x: 210, y: 0, w: 140, h: 26, depthShadow: 38 },
    { kind: 'tropical-plant', color: '#527A3E', x: 282, y: 14, w: 54, h: 66 },
    { kind: 'hanging-planter-balcony', color: TEAK, x: 30, y: 138, w: 132, h: 44, depthShadow: 66 },
    { kind: 'bougainvillea', color: '#6E9A52', x: 42, y: 120, w: 110, h: 62 },
    { kind: 'frame-box-balcony', color: CHR, x: 196, y: 140, w: 146, h: 126, depthShadow: 88 , recessDepthInches: 48 },
    { kind: 'balcony-glass-slider', color: CHR, divisions: 3, x: 212, y: 158, w: 114, h: 92, depthShadow: 62 , recessDepthInches: 48 },
    { kind: 'terrace-glass-planter-railing', color: CHR, x: 202, y: 146, w: 134, h: 42, depthShadow: 32 },
    { kind: 'hanging-planter-balcony', color: TEAK, x: 30, y: 264, w: 132, h: 44, depthShadow: 66 },
    { kind: 'bougainvillea', color: '#6E9A52', x: 42, y: 246, w: 110, h: 62 },
    { kind: 'window', style: 'sliding-2', borderStyle: 'minimal', color: CHR, x: 108, y: 300, w: 54, h: 66, depthShadow: 58 , recessDepthInches: 18 },
    { kind: 'frame-box-balcony', color: CHR, x: 196, y: 270, w: 146, h: 122, depthShadow: 88 , recessDepthInches: 48 },
    { kind: 'balcony-glass-slider', color: CHR, divisions: 3, x: 212, y: 288, w: 114, h: 88, depthShadow: 62 , recessDepthInches: 48 },
    { kind: 'terrace-glass-planter-railing', color: CHR, x: 202, y: 276, w: 134, h: 42, depthShadow: 32 },
  ], { parapet: 18, floors: { 0: { leftSetbackInches: 24, rightSetbackInches: 12, slabThicknessInches: 12, slabFrontProjectionInches: 30, slabSideOverhangInches: 9, slabSoffit: 'wood' }, 1: { leftSetbackInches: 12, rightSetbackInches: -12, slabThicknessInches: 12, slabFrontProjectionInches: 24, slabSideOverhangInches: 9, slabSoffit: 'wood' }, 2: { role: 'penthouse', leftSetbackInches: 12, rightSetbackInches: -12, frontSetbackInches: 12, slabThicknessInches: 12, slabFrontProjectionInches: 36, slabSideOverhangInches: 12, slabSoffit: 'wood' } } });
}

/** 4 — No.123 curved brick: rounded frames, timber shutters, round window, sliding gate. */
export function buildRef9CurvedBrick(): BuiltPresetElevation {
  return base(30, 2, [CRM, '#E4D8C2', '#E4D8C2'], [
    { kind: 'exposed-brick-panel', color: '#B06A4A', materialFinish: 'exposed-brick', x: 18, y: 18, w: 54, h: 96, depthShadow: 50 },
    { kind: 'house-number-plaque', color: CHR, x: 30, y: 72, w: 30, h: 20 },
    { kind: 'sliding-gate', color: '#D8D2C4', x: 78, y: 0, w: 150, h: 84, depthShadow: 54 },
    { kind: 'exposed-brick-panel', color: '#B06A4A', materialFinish: 'exposed-brick', x: 234, y: 18, w: 108, h: 60, depthShadow: 48 },
    { kind: 'window', style: 'standard', borderStyle: 'minimal', color: CHR, x: 270, y: 36, w: 54, h: 36, depthShadow: 54 , recessDepthInches: 18 },
    { kind: 'rounded-frame-balcony', color: WHT, x: 36, y: 140, w: 210, h: 128, depthShadow: 88 , recessDepthInches: 48 },
    { kind: 'hpl-wood-plank-wall', color: TEAK, materialFinish: 'wood-teak', x: 252, y: 140, w: 96, h: 128, depthShadow: 54 },
    { kind: 'round-window', color: CHR, x: 276, y: 176, w: 52, h: 52, depthShadow: 62 , recessDepthInches: 18 },
    { kind: 'exposed-brick-panel', color: '#B06A4A', materialFinish: 'exposed-brick', x: 42, y: 272, w: 132, h: 120, depthShadow: 52 },
    { kind: 'wall-light', color: CHR, x: 102, y: 330, w: 12, h: 18 },
    { kind: 'timber-louver-shutters', color: TEAK, x: 186, y: 288, w: 132, h: 96, depthShadow: 68 , recessDepthInches: 36 },
    { kind: 'window', style: 'sliding-2', borderStyle: 'minimal', color: CHR, x: 210, y: 300, w: 54, h: 66, depthShadow: 56 , recessDepthInches: 18 },
    { kind: 'pergola', color: TEAK, x: 96, y: 398, w: 150, h: 28, depthShadow: 66 },
    { kind: 'planter-box', color: STONE, x: 42, y: 258, w: 180, h: 22, depthShadow: 40 },
    { kind: 'bougainvillea', color: '#6E9A52', x: 54, y: 252, w: 150, h: 44 },
  ], { parapet: 24, floors: { 0: { leftSetbackInches: 18, rightSetbackInches: 18, slabThicknessInches: 9, slabFrontProjectionInches: 18, slabSideOverhangInches: 6, slabSoffit: 'curved' }, 1: { leftSetbackInches: 6, rightSetbackInches: 6, slabThicknessInches: 9, slabFrontProjectionInches: 24, slabSideOverhangInches: 9, slabSoffit: 'curved' }, 2: { role: 'penthouse', leftSetbackInches: 36, rightSetbackInches: 24, frontSetbackInches: 24, slabThicknessInches: 9, slabFrontProjectionInches: 36, slabSideOverhangInches: 12, slabSoffit: 'curved' } } });
}

/** 5 — Watercolor arch: stone arched window, arched soffit balcony, terrace tree, arch gate. */
export function buildRef9WatercolorArch(): BuiltPresetElevation {
  return base(28, 2, [WHT, WHT, WHT], [
    { kind: 'compound-wall-panel', color: WHT, x: 12, y: 0, w: 96, h: 96, depthShadow: 44 },
    { kind: 'tile-cladding-panel', color: '#D9B98A', x: 30, y: 18, w: 60, h: 60, depthShadow: 40 },
    { kind: 'arched-top-gate', color: CHR, x: 126, y: 0, w: 168, h: 126, depthShadow: 64 },
    { kind: 'window', style: 'sliding-2', borderStyle: 'minimal', color: CHR, x: 96, y: 48, w: 54, h: 42, depthShadow: 54 , recessDepthInches: 18 },
    { kind: 'random-rubble-stone-panel', color: STONE, materialFinish: 'stone-cladding-beige', x: 54, y: 140, w: 66, h: 126, depthShadow: 54 },
    { kind: 'arched-window', color: CHR, x: 72, y: 168, w: 34, h: 78, depthShadow: 64 , recessDepthInches: 24 },
    { kind: 'arched-soffit-balcony', color: WHT, x: 126, y: 140, w: 192, h: 128, depthShadow: 90 , recessDepthInches: 54 },
    { kind: 'balcony-glass-slider', color: CHR, divisions: 2, x: 120, y: 282, w: 84, h: 84, depthShadow: 60 , recessDepthInches: 48 },
    { kind: 'landscape-tree', color: '#6E9A52', x: 216, y: 270, w: 84, h: 126, depthShadow: 30 },
    { kind: 'shrub-plant', color: '#527A3E', x: 204, y: 270, w: 96, h: 44 },
    { kind: 'side-return-wall', color: '#E8E2D4', x: 312, y: 140, w: 24, h: 252, depthShadow: 64 },
  ], { parapet: 18, floors: { 0: { leftSetbackInches: 12, rightSetbackInches: 12, slabThicknessInches: 9, slabFrontProjectionInches: 18, slabSideOverhangInches: 6, slabSoffit: 'wood' }, 1: { leftSetbackInches: 24, rightSetbackInches: 6, slabThicknessInches: 12, slabFrontProjectionInches: 30, slabSideOverhangInches: 9, slabSoffit: 'wood' }, 2: { role: 'penthouse', leftSetbackInches: 48, rightSetbackInches: 36, frontSetbackInches: 36, slabThicknessInches: 12, slabFrontProjectionInches: 42, slabSideOverhangInches: 12, slabSoffit: 'wood' } } });
}

/** 6 — Curved white + wood roof: rounded balcony, floating wood canopy, garage. */
export function buildRef9CurvedWhite(): BuiltPresetElevation {
  return base(28, 2, [WHT, WHT, WHT], [
    { kind: 'vertical-bar-compound-gate', color: CHR, x: 42, y: 0, w: 66, h: 96, depthShadow: 54 },
    { kind: 'sectional-garage-door', color: '#CFCFCB', x: 126, y: 0, w: 120, h: 102, depthShadow: 54 },
    { kind: 'compound-wall-panel', color: WHT, x: 252, y: 0, w: 66, h: 96, depthShadow: 44 },
    { kind: 'rounded-frame-balcony', color: '#E3DED2', x: 66, y: 142, w: 204, h: 124, depthShadow: 88 , recessDepthInches: 48 },
    { kind: 'vertical-ms-louver-fins', color: CHR, x: 270, y: 150, w: 42, h: 108, depthShadow: 54 },
    { kind: 'landscape-tree', color: '#6E9A52', x: 36, y: 140, w: 54, h: 110, depthShadow: 28 },
    { kind: 'cladding-panel', color: WHT, x: 60, y: 270, w: 216, h: 66, depthShadow: 46 },
    { kind: 'terrace-glass-planter-railing', color: CHR, x: 66, y: 318, w: 204, h: 40, depthShadow: 32 },
    { kind: 'landscape-tree', color: '#6E9A52', x: 228, y: 300, w: 66, h: 104, depthShadow: 28 },
    { kind: 'square-column', color: WHT, x: 196, y: 330, w: 16, h: 72, depthShadow: 56 },
  ], { parapet: 12, floors: { 0: { leftSetbackInches: 24, rightSetbackInches: 24, slabThicknessInches: 15, slabFrontProjectionInches: 36, slabSideOverhangInches: 12, slabSoffit: 'flat' }, 1: { leftSetbackInches: 12, rightSetbackInches: 36, slabThicknessInches: 12, slabFrontProjectionInches: 24, slabSideOverhangInches: 9, slabSoffit: 'flat' }, 2: { role: 'penthouse', leftSetbackInches: 48, rightSetbackInches: 48, frontSetbackInches: 48, slabThicknessInches: 15, slabFrontProjectionInches: 54, slabSideOverhangInches: 18, slabSoffit: 'wood' } } });
}

/** 7 — Terracotta jaali + geometric screen, entrance stair, palm planter, car porch. */
export function buildRef9TerracottaGeo(): BuiltPresetElevation {
  return base(30, 1, ['#E8E2D6', '#E8E2D6'], [
    { kind: 'palm-tree', color: '#527A3E', x: 12, y: 30, w: 72, h: 120, depthShadow: 28 },
    { kind: 'planter-bed', color: '#B06A4A', x: 12, y: 0, w: 120, h: 34, depthShadow: 44 },
    { kind: 'tropical-plant', color: '#527A3E', x: 96, y: 0, w: 84, h: 72, depthShadow: 26 },
    { kind: 'geometric-laser-screen', color: CHR, x: 96, y: 18, w: 72, h: 62, depthShadow: 52 },
    { kind: 'ms-wood-sliding-gate', color: TEAK, x: 174, y: 0, w: 108, h: 78, depthShadow: 56 },
    { kind: 'entrance-steps', color: GRY, x: 108, y: 18, w: 66, h: 54, depthShadow: 52 },
    { kind: 'royal-teak-door', color: DOOR, materialFinish: 'wood-teak', x: 126, y: 66, w: 48, h: 78, depthShadow: 64 , recessDepthInches: 36 },
    { kind: 'geometric-laser-screen', color: CHR, x: 186, y: 84, w: 132, h: 96, depthShadow: 60 },
    { kind: 'pergola', color: CHR, x: 186, y: 78, w: 162, h: 22, depthShadow: 66 },
    { kind: 'window', style: 'standard', borderStyle: 'minimal', color: CHR, x: 210, y: 18, w: 42, h: 54, depthShadow: 54 , recessDepthInches: 18 },
    { kind: 'window', style: 'standard', borderStyle: 'minimal', color: CHR, x: 264, y: 18, w: 42, h: 54, depthShadow: 54 , recessDepthInches: 18 },
    { kind: 'brick-jaali-panel', color: '#B45A38', materialFinish: 'terracotta', x: 84, y: 156, w: 108, h: 96, depthShadow: 62 },
    { kind: 'cladding-panel', color: '#CFCFCB', materialFinish: 'cement-grey', x: 198, y: 156, w: 102, h: 96, depthShadow: 46 },
    { kind: 'hpl-wood-plank-wall', color: TEAK, x: 300, y: 146, w: 36, h: 116, depthShadow: 50 },
    { kind: 'wall-light', color: CHR, x: 312, y: 196, w: 12, h: 18 },
  ], { parapet: 18, floors: { 0: { leftSetbackInches: 36, rightSetbackInches: 12, slabThicknessInches: 12, slabFrontProjectionInches: 24, slabSideOverhangInches: 9, slabSoffit: 'wood' }, 1: { role: 'penthouse', leftSetbackInches: 12, rightSetbackInches: 6, slabThicknessInches: 12, slabFrontProjectionInches: 42, slabSideOverhangInches: 12, slabSoffit: 'wood' } } });
}

/** 8 — Vector glass villa: flat white masses, full glass balcony, black garage. */
export function buildRef9VectorGlass(): BuiltPresetElevation {
  return base(36, 1, ['#E9EDF0', '#F4F6F7'], [
    { kind: 'cladding-panel', color: '#C9D4DA', x: 36, y: 0, w: 132, h: 42, depthShadow: 36 },
    { kind: 'fixed-picture-window', color: CHR, divisions: 2, x: 72, y: 42, w: 108, h: 90, depthShadow: 62 , recessDepthInches: 18 },
    { kind: 'curtain-interior', curtainStyle: 'open-drapes', color: '#D8B98A', x: 76, y: 46, w: 100, h: 82, depthShadow: 34 },
    { kind: 'flush-grooved-door', color: DOOR, x: 198, y: 18, w: 42, h: 96, depthShadow: 60 , recessDepthInches: 30 },
    { kind: 'sectional-garage-door', color: '#24272B', x: 258, y: 18, w: 108, h: 96, depthShadow: 58 },
    { kind: 'picket-gate', color: CHR, x: 168, y: 0, w: 66, h: 48, depthShadow: 46 },
    { kind: 'picket-gate', color: CHR, x: 240, y: 0, w: 162, h: 48, depthShadow: 46 },
    { kind: 'fixed-picture-window', color: CHR, divisions: 2, x: 84, y: 160, w: 108, h: 84, depthShadow: 64 , recessDepthInches: 18 },
    { kind: 'curtain-interior', curtainStyle: 'sheer-drapes', color: '#E4D2B2', x: 88, y: 164, w: 100, h: 76, depthShadow: 34 },
    { kind: 'fixed-picture-window', color: CHR, divisions: 2, x: 240, y: 160, w: 108, h: 84, depthShadow: 64 , recessDepthInches: 18 },
    { kind: 'frameless-glass-railing', color: CHR, x: 66, y: 148, w: 318, h: 44, depthShadow: 28 },
    { kind: 'wall-light', color: CHR, x: 192, y: 84, w: 12, h: 18 },
    { kind: 'wall-light', color: CHR, x: 372, y: 84, w: 12, h: 18 },
  ], { parapet: 12, floors: { 0: { leftSetbackInches: 36, rightSetbackInches: 12, slabThicknessInches: 12, slabFrontProjectionInches: 30, slabSideOverhangInches: 12, slabSoffit: 'flat' }, 1: { role: 'penthouse', leftSetbackInches: 12, rightSetbackInches: 24, frontSetbackInches: 12, slabThicknessInches: 12, slabFrontProjectionInches: 36, slabSideOverhangInches: 12, slabSoffit: 'flat' } } });
}

/** 9 — M.ACET grey tower: tall stair glazing tower, wood slats, glass balcony. */
export function buildRef9GreyTower(): BuiltPresetElevation {
  return base(40, 1, [WHT, '#ECEEF0'], [
    { kind: 'cladding-panel', color: WHT, x: 36, y: 18, w: 96, h: 96, depthShadow: 40 },
    { kind: 'fixed-picture-window', color: CHR, divisions: 2, x: 54, y: 42, w: 66, h: 60, depthShadow: 58 , recessDepthInches: 18 },
    { kind: 'entrance-steps', color: GRY, x: 48, y: 0, w: 84, h: 18, depthShadow: 42 },
    { kind: 'charcoal-grid-panel', color: DGRY, materialFinish: 'graphite', x: 168, y: 18, w: 72, h: 252, depthShadow: 66 },
    { kind: 'staircase-glazing', color: CHR, divisions: 2, x: 180, y: 96, w: 48, h: 162, depthShadow: 70 , recessDepthInches: 18 },
    { kind: 'flush-grooved-door', color: DOOR, x: 186, y: 18, w: 36, h: 78, depthShadow: 60 , recessDepthInches: 30 },
    { kind: 'fixed-picture-window', color: CHR, divisions: 3, x: 270, y: 30, w: 132, h: 84, depthShadow: 60 , recessDepthInches: 18 },
    { kind: 'hpl-wood-plank-wall', color: TEAK, x: 408, y: 18, w: 54, h: 96, depthShadow: 50 },
    { kind: 'fixed-picture-window', color: CHR, divisions: 2, x: 54, y: 156, w: 84, h: 84, depthShadow: 60 , recessDepthInches: 18 },
    { kind: 'hpl-wood-plank-wall', color: TEAK, x: 144, y: 146, w: 24, h: 112, depthShadow: 48 },
    { kind: 'frameless-glass-railing', color: CHR, x: 36, y: 148, w: 132, h: 40, depthShadow: 28 },
    { kind: 'cladding-panel', color: '#D8DCE0', x: 246, y: 146, w: 222, h: 112, depthShadow: 44 },
    { kind: 'hpl-wood-plank-wall', color: TEAK, x: 282, y: 162, w: 36, h: 84, depthShadow: 50 },
    { kind: 'balcony-glass-slider', color: CHR, divisions: 2, x: 324, y: 162, w: 72, h: 84, depthShadow: 60 , recessDepthInches: 48 },
    { kind: 'hpl-wood-plank-wall', color: TEAK, x: 402, y: 162, w: 36, h: 84, depthShadow: 50 },
    { kind: 'frameless-glass-railing', color: CHR, x: 276, y: 148, w: 180, h: 42, depthShadow: 28 },
  ], { parapet: 18, floors: { 0: { leftSetbackInches: 24, rightSetbackInches: 12, slabThicknessInches: 12, slabFrontProjectionInches: 24, slabSideOverhangInches: 9, slabSoffit: 'flat' }, 1: { role: 'penthouse', leftSetbackInches: 12, rightSetbackInches: 12, slabThicknessInches: 12, slabFrontProjectionInches: 36, slabSideOverhangInches: 12, slabSoffit: 'flat' } } });
}
