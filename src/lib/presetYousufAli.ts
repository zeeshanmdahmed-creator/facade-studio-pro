// v17.93 — Yousuf Ali Corner Slant G+1 (Z, 31 Dec 2026).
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
  band('front', 33, FY1 - 9, WHITE);
  mk('front', 33, 'compound-wall-panel', 6, 0, 120, 66, { color: STONE });
  mk('front', 33, 'open-parking-bay', 138, 18, 168, 108, { color: INK, secondaryColor: '#C8CDD4', accentColor: BRONZE });
  mk('front', 33, 'checkered-ramp-steps', 138, 0, 168, 18, { color: WHITE, secondaryColor: INK, accentColor: BRONZE });
  mk('front', 33, 'staircase-glazing', 318, 18, 66, 108, { color: INK, divisions: 2 });
  mk('front', 33, 'x-beam-wall-washer', 306, 72, 24, 44, { color: INK, secondaryColor: '#FFD98A' });
  // first: south balcony, kitchen back window wall behind railing
  mk('front', 33, 'balcony-back-window-wall', 150, FY1, 150, 120, { color: IVORY, secondaryColor: WOOD, accentColor: BRONZE, recessDepthInches: 48 });
  mk('front', 33, 'tpl-balcony-glass-rail', 126, FY1, 258, 120, { color: WHITE, secondaryColor: IVORY, accentColor: BRONZE, divisions: 3, railingStyle: 'glass', recessDepthInches: 48 });
  mk('front', 33, 'cladding-panel', 330, FY1, 54, 120, { color: WOOD });
  mk('front', 33, 'planter-box', 140, FY1 + 2, 120, 26, { color: BRONZE });

  // ---- LEFT = WEST 30' (30' road, shops) ----
  band('left', 30, FY1 - 9, WHITE);
  mk('left', 30, 'rolling-shutter', 18, 18, 150, 102, { color: '#8E9299', divisions: 1 });
  mk('left', 30, 'rolling-shutter', 192, 18, 150, 102, { color: '#8E9299', divisions: 1 });
  mk('left', 30, 'shopfront-signboard', 18, 120, 150, 24, { color: INK });
  mk('left', 30, 'shopfront-signboard', 192, 120, 150, 24, { color: '#5E1F2E' });
  // first: west balcony + living back window wall, small BAL at far end
  mk('left', 30, 'balcony-back-window-wall', 36, FY1, 168, 120, { color: IVORY, secondaryColor: WOOD, accentColor: BRONZE, recessDepthInches: 48 });
  mk('left', 30, 'tpl-balcony-glass-rail', 18, FY1, 216, 120, { color: WHITE, secondaryColor: IVORY, accentColor: BRONZE, divisions: 3, railingStyle: 'glass', recessDepthInches: 48 });
  mk('left', 30, 'recessed-balcony', 252, FY1, 96, 120, { color: IVORY, secondaryColor: WHITE, accentColor: BRONZE, divisions: 1, railingStyle: 'glass', recessDepthInches: 36 });
  mk('left', 30, 'toilet-vent', 318, FY1 + 66, 24, 24, { color: WHITE });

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
  geometry.floorOverrides[0] = {
    role: 'commercial', footprintShape: 'slant-cut', notchCorner: 'front-left',
    notchWidthInches: 132, notchDepthInches: 96, slantAngleDeg: 18, slantOffsetInches: 60,
  };
  geometry.floorOverrides[1] = {
    role: 'standard', footprintShape: 'l-notch', notchCorner: 'front-left',
    notchWidthInches: 144, notchDepthInches: 108, slantAngleDeg: 18, slantOffsetInches: 60,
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
