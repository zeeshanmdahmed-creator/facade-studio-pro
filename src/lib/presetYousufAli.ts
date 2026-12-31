// v17.94 — Yousuf Ali Corner Slant G+1 (Z, 31 Dec 2026). Slab-cut fix:
// SW void truly empty 2D+3D, slab/parapet follow the footprint polygon.
// From sketch plans: corner plot 33' x 30', west 30' road (2 shops, R/S
// rolling shutters), south 40' SLANT road cutting SW corner, parking+gate
// south, stair+lift SE. First floor L-notch SW: west balcony in front of
// living (window in back wall, door at end), small BAL, south balcony in
// front of kitchen. Front = South (33'), Left = West (30').
import { computeElevationModel, getDefaultBuildingGeometry } from './elevation';
import {
  clampElementPosition, createElementId, getElementDefinition,
  type ElementKind, type FacadeElement, type FacadeSide,
} from './elements';
import type { BuiltPresetElevation } from './presets';

const IVORY = '#F6F1E7', WHITE = '#FFFFFF', INK = '#23272E', WOOD = '#8A5A38', BRONZE = '#B5895E', STONE = '#C5B8A2';
const FY1 = 144; // first floor level (plinth 18 + 126)

export function buildYousufAliPreset(): BuiltPresetElevation {
  const els: FacadeElement[] = [];
  const mk = (side: FacadeSide, sideFt: number, kind: ElementKind, x: number, y: number, w: number, h: number, extra: Partial<FacadeElement> = {}) => {
    const model = computeElevationModel(sideFt, 1);
    const def = getElementDefinition(kind);
    const ww = Math.max(def.minWidthInches, Math.round(w));
    const hh = Math.max(def.minHeightInches, Math.round(h));
    const c = clampElementPosition(Math.round(x), Math.round(y), ww, hh, model, kind);
    els.push({
      ...extra, id: createElementId(), kind, side, label: def.name,
      isCustomLabel: false, color: extra.color ?? WHITE,
      xInches: c.xInches, yInches: c.yInches, widthInches: ww, heightInches: hh,
    });
  };
  const band = (side: FacadeSide, ft: number, y: number, color: string) =>
    mk(side, ft, 'horizontal-band', 0, y, ft * 12, 9, { color, depthShadow: 70 });

  // ---- FRONT = SOUTH 33' (40' slant road) ----
  // SW void (slant cut 13'-0" x 11'-0") stays EMPTY: gate/parking east of it.
  mk('front', 33, 'horizontal-band', 174, FY1 - 9, 222, 9, { color: WHITE, depthShadow: 70 });
  mk('front', 33, 'open-parking-bay', 168, 18, 150, 108, { color: INK, secondaryColor: '#C8CDD4', accentColor: BRONZE });
  mk('front', 33, 'checkered-ramp-steps', 168, 0, 150, 18, { color: WHITE, secondaryColor: INK, accentColor: BRONZE });
  mk('front', 33, 'staircase-glazing', 318, 18, 66, 108, { color: INK, divisions: 2 });
  mk('front', 33, 'x-beam-wall-washer', 306, 72, 24, 44, { color: INK, secondaryColor: '#FFD98A' });
  // first: south balcony, kitchen back window wall behind railing
  // First-floor L-notch 14'-6" x 10'-0": south balcony east of the void.
  mk('front', 33, 'balcony-back-window-wall', 186, FY1, 132, 120, { color: IVORY, secondaryColor: WOOD, accentColor: BRONZE, recessDepthInches: 48 });
  mk('front', 33, 'tpl-balcony-glass-rail', 174, FY1, 210, 120, { color: WHITE, secondaryColor: IVORY, accentColor: BRONZE, divisions: 3, railingStyle: 'glass', recessDepthInches: 48 });
  mk('front', 33, 'cladding-panel', 330, FY1, 54, 120, { color: WOOD });
  mk('front', 33, 'planter-box', 190, FY1 + 2, 110, 26, { color: BRONZE });

  // ---- LEFT = WEST 30' (30' road, shops) ----
  // Left x runs rear(north)->front(south): shops occupy north 19'-0",
  // SW void is the last 11'-0" (GF) / 10'-0" (FF) — nothing placed there.
  mk('left', 30, 'horizontal-band', 0, FY1 - 9, 228, 9, { color: WHITE, depthShadow: 70 });
  mk('left', 30, 'rolling-shutter', 12, 18, 108, 102, { color: '#8E9299', divisions: 1 });
  mk('left', 30, 'rolling-shutter', 132, 18, 90, 102, { color: '#8E9299', divisions: 1 });
  mk('left', 30, 'shopfront-signboard', 12, 120, 108, 24, { color: INK });
  mk('left', 30, 'shopfront-signboard', 132, 120, 90, 24, { color: '#5E1F2E' });
  // first: small BAL (north) + west balcony + living back window wall
  mk('left', 30, 'recessed-balcony', 12, FY1, 72, 120, { color: IVORY, secondaryColor: WHITE, accentColor: BRONZE, divisions: 1, railingStyle: 'glass', recessDepthInches: 36 });
  mk('left', 30, 'balcony-back-window-wall', 108, FY1, 120, 120, { color: IVORY, secondaryColor: WOOD, accentColor: BRONZE, recessDepthInches: 48 });
  mk('left', 30, 'tpl-balcony-glass-rail', 96, FY1, 144, 120, { color: WHITE, secondaryColor: IVORY, accentColor: BRONZE, divisions: 3, railingStyle: 'glass', recessDepthInches: 48 });
  mk('left', 30, 'toilet-vent', 24, FY1 + 66, 24, 24, { color: WHITE });

  // ---- REAR = NORTH 33' (bedrooms) ----
  mk('rear', 33, 'window', 48, FY1 + 36, 72, 54, { color: WHITE, divisions: 2, borderStyle: 'projecting' });
  mk('rear', 33, 'window', 216, FY1 + 36, 72, 54, { color: WHITE, divisions: 2, borderStyle: 'projecting' });
  mk('rear', 33, 'window', 48, 54, 72, 54, { color: WHITE, divisions: 2 });
  mk('rear', 33, 'flush-grooved-door', 216, 18, 42, 92, { color: WOOD, recessDepthInches: 12 });

  // ---- RIGHT = EAST 30' (stair / toilet / duct) ----
  mk('right', 30, 'staircase-glazing', 36, 18, 72, 228, { color: INK, divisions: 2 });
  mk('right', 30, 'toilet-vent', 180, FY1 + 66, 24, 24, { color: WHITE });
  mk('right', 30, 'window', 240, FY1 + 36, 60, 54, { color: WHITE, divisions: 2, borderStyle: 'projecting' });
  mk('right', 30, 'window', 240, 54, 60, 54, { color: WHITE, divisions: 2 });

  const geometry = getDefaultBuildingGeometry();
  // Plan-exact cuts: GF shops end 11'-0" from south, parking wall starts
  // 13'-0" from west; FF living south wall 10'-0" from south, kitchen/
  // balcony block starts 14'-6" from west. Slab follows footprint.
  geometry.floorOverrides[0] = {
    role: 'commercial', footprintShape: 'slant-cut', notchCorner: 'front-left',
    notchWidthInches: 156, notchDepthInches: 132, slantAngleDeg: 40, slantOffsetInches: 156,
    slabFollowsFootprint: true, slabCutInsetInches: 0, showCutLabel: false,
  };
  geometry.floorOverrides[1] = {
    role: 'standard', footprintShape: 'l-notch', notchCorner: 'front-left',
    notchWidthInches: 174, notchDepthInches: 120, slantAngleDeg: 40, slantOffsetInches: 174,
    slabFollowsFootprint: true, slabCutInsetInches: 0, showCutLabel: false,
  };

  return {
    sideWidthsFeet: { front: 33, left: 30, right: 30, rear: 33 },
    activeSide: 'front',
    cornerSide: 'left',
    upperFloors: 1,
    parapetStyle: 'layered-cornice',
    floorColors: { 0: '#EFE6D4', 1: IVORY },
    floorFinishes: { 0: 'smooth', 1: 'smooth' },
    buildingGeometry: geometry,
    elements: els,
  };
}
