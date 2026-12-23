/**
 * Complete 4-Side Contemporary Villa G+1 Preset
 * Populates Front, Rear, Right Side, and Left Side elevations at matching
 * floor/slab/roof datums so the 4-Side Presentation Sheet renders a cohesive
 * architectural project immediately across all 5 live 2D studio modes.
 */

import type { MaterialSwatchId } from './colors';
import {
  ElevationModel,
  computeElevationModel,
} from './elevation';
import {
  ElementKind,
  ElementStyle,
  FacadeElement,
  FacadeSide,
  WindowBorderStyle,
  clampElementPosition,
  createElementId,
  getElementDefinition,
  getMaxElevationTopInches,
} from './elements';
import type { BuiltPresetElevation } from './presets';

interface SideSpec {
  side: FacadeSide;
  kind: ElementKind;
  style?: ElementStyle;
  borderStyle?: WindowBorderStyle;
  divisions?: number;
  color: string;
  materialFinish?: MaterialSwatchId;
  depthShadow?: number;
  /** X position on normalized horizontal grid (0..span) */
  x: number;
  /** Bottom elevation above +0'-0" GL in inches */
  yInches: number;
  /** Width on normalized horizontal grid (0..span) */
  w: number;
  /** Exact height in inches */
  heightInches: number;
}

function materializeSideSpecs(
  specs: SideSpec[],
  model: ElevationModel,
  span: number
): FacadeElement[] {
  const W = model.plotWidthInches;
  return specs.map((s) => {
    const def = getElementDefinition(s.kind);
    const maxTop = getMaxElevationTopInches(model, s.kind);
    const scaledX = Math.round((s.x / span) * W);
    const scaledW = Math.max(
      Math.min(def.minWidthInches, W),
      Math.round((s.w / span) * W)
    );
    const heightInches = Math.min(maxTop, s.heightInches);
    const clamped = clampElementPosition(
      scaledX,
      s.yInches,
      scaledW,
      heightInches,
      model,
      s.kind
    );

    return {
      id: createElementId(),
      side: s.side,
      kind: s.kind,
      ...(s.style ? { style: s.style } : {}),
      ...(s.borderStyle ? { borderStyle: s.borderStyle } : {}),
      ...(s.divisions !== undefined ? { divisions: s.divisions } : {}),
      ...(s.materialFinish ? { materialFinish: s.materialFinish } : {}),
      ...(s.depthShadow !== undefined ? { depthShadow: s.depthShadow } : {}),
      label: def.name,
      isCustomLabel: false,
      color: s.color,
      xInches: clamped.xInches,
      yInches: clamped.yInches,
      widthInches: Math.min(W - clamped.xInches, scaledW),
      heightInches,
    };
  });
}

export function buildModernFourSideVillaPreset(
  plotWidthFeet: number
): BuiltPresetElevation {
  const frontWidthFt = Math.max(plotWidthFeet, 30);
  const depthWidthFt = 34;

  const frontModel = computeElevationModel(frontWidthFt, 1);
  const sideModel = computeElevationModel(depthWidthFt, 1);

  const gf = frontModel.floors[0].floorLevelInches; // 18"
  const f1 = frontModel.floors[1].floorLevelInches; // 144"
  const f1SlabTop = frontModel.floors[1].slabTopInches; // 270"
  const parapetTop = frontModel.parapetTopInches; // 309"

  const white = '#F6F4EE';
  const warmGrey = '#D7D5CE';
  const slate = '#5E6268';
  const charcoal = '#42474E';
  const teak = '#A37249';
  const doorWood = '#7B4F30';
  const concrete = '#DCD8CF';

  const FRONT_SPAN = 360; // 30'-0"
  const SIDE_SPAN = 408; // 34'-0"

  // -------------------------------------------------------------------------
  // 1. FRONT ELEVATION (Slate base left, teak entry right, white C-frame + solar)
  // -------------------------------------------------------------------------
  const frontSpecs: SideSpec[] = [
    // Ground floor left: dark slate stone feature wall + vertical slit window + low planter
    { side: 'front', kind: 'stacked-stone-panel', color: slate, materialFinish: 'slate-grey', x: 0, yInches: 0, w: 128, heightInches: f1 - 14, depthShadow: 58 },
    { side: 'front', kind: 'slit-window', color: charcoal, x: 76, yInches: gf + 16, w: 22, heightInches: 78, depthShadow: 54 },
    { side: 'front', kind: 'planter-box', color: slate, materialFinish: 'slate-grey', x: 0, yInches: 0, w: 124, heightInches: 32, depthShadow: 44 },

    // Ground floor right: recessed teak entry vestibule, steps, wide sliding glass + low glass guard
    { side: 'front', kind: 'entrance-wood-sconce-panel', color: teak, materialFinish: 'wood-teak', x: 132, yInches: gf, w: 112, heightInches: 108, depthShadow: 38 },
    { side: 'front', kind: 'flush-grooved-door', color: doorWood, materialFinish: 'wood-teak', x: 158, yInches: gf, w: 46, heightInches: 88, depthShadow: 52 },
    { side: 'front', kind: 'wall-light', color: charcoal, x: 136, yInches: gf + 60, w: 12, heightInches: 12, depthShadow: 20 },
    { side: 'front', kind: 'entrance-steps', color: concrete, materialFinish: 'cement-grey', x: 128, yInches: 0, w: 104, heightInches: 20, depthShadow: 48 },
    { side: 'front', kind: 'balcony-glass-slider', color: charcoal, divisions: 2, x: 244, yInches: gf, w: 92, heightInches: 96, depthShadow: 56 },
    { side: 'front', kind: 'wall-light', color: charcoal, x: 340, yInches: gf + 60, w: 12, heightInches: 12, depthShadow: 20 },
    { side: 'front', kind: 'frameless-glass-railing', color: charcoal, x: 238, yInches: gf, w: 114, heightInches: 34, depthShadow: 28 },

    // Mid dark cantilevered slab separating GF & 1F
    { side: 'front', kind: 'cantilever-slab-leds', color: charcoal, materialFinish: 'charcoal', x: 0, yInches: f1 - 16, w: 360, heightInches: 18, depthShadow: 86 },

    // First floor left: crisp white surround framing warm teak vertical accent + dark slate + slit window
    { side: 'front', kind: 'cladding-panel', color: white, x: 0, yInches: f1, w: 128, heightInches: 126, depthShadow: 66 },
    { side: 'front', kind: 'stacked-stone-panel', color: slate, materialFinish: 'slate-grey', x: 14, yInches: f1 + 8, w: 104, heightInches: 104, depthShadow: 42 },
    { side: 'front', kind: 'hpl-wood-plank-wall', color: teak, materialFinish: 'wood-teak', x: 16, yInches: f1 + 10, w: 40, heightInches: 98, depthShadow: 44 },
    { side: 'front', kind: 'slit-window', color: charcoal, x: 80, yInches: f1 + 22, w: 20, heightInches: 74, depthShadow: 56 },

    // First floor right: projecting white balcony C-frame, wide 2-panel slider & glass balustrade with plants
    { side: 'front', kind: 'frame-box-balcony', color: white, x: 126, yInches: f1 - 2, w: 234, heightInches: 128, depthShadow: 84 },
    { side: 'front', kind: 'balcony-glass-slider', color: charcoal, divisions: 2, x: 168, yInches: f1 + 10, w: 132, heightInches: 96, depthShadow: 60 },
    { side: 'front', kind: 'terrace-glass-planter-railing', color: charcoal, x: 134, yInches: f1 + 4, w: 222, heightInches: 40, depthShadow: 32 },

    // Crowning dark roof canopy slab & terrace parapet elements + rooftop solar water heater
    { side: 'front', kind: 'cantilever-slab-leds', color: charcoal, materialFinish: 'charcoal', x: 4, yInches: f1SlabTop - 6, w: 352, heightInches: 22, depthShadow: 90 },
    { side: 'front', kind: 'cladding-panel', color: slate, materialFinish: 'slate-grey', x: 6, yInches: f1SlabTop + 14, w: 112, heightInches: 30, depthShadow: 48 },
    { side: 'front', kind: 'ms-horizontal-railing', color: charcoal, x: 120, yInches: f1SlabTop + 14, w: 226, heightInches: 24, depthShadow: 22 },
    { side: 'front', kind: 'solar-water-heater', color: white, x: 186, yInches: parapetTop, w: 94, heightInches: 48, depthShadow: 36 },
  ];

  // -------------------------------------------------------------------------
  // 2. REAR ELEVATION (Two-tone grey/white, crisp projecting white window portals, stair bay)
  // -------------------------------------------------------------------------
  const rearSpecs: SideSpec[] = [
    // Lower light-grey ground volume + right recessed stair bay
    { side: 'rear', kind: 'wall-base-mass', color: warmGrey, x: 0, yInches: 0, w: 248, heightInches: f1, depthShadow: 36 },
    { side: 'rear', kind: 'slit-window', color: charcoal, x: 34, yInches: gf + 34, w: 24, heightInches: 54, depthShadow: 52 },
    { side: 'rear', kind: 'window', style: 'sliding-2', borderStyle: 'projecting', color: charcoal, x: 86, yInches: gf + 28, w: 94, heightInches: 58, depthShadow: 60 },
    { side: 'rear', kind: 'door', style: 'standard', color: white, x: 200, yInches: gf, w: 36, heightInches: 86, depthShadow: 48 },
    // Right rear exterior stair access & potted plant
    { side: 'rear', kind: 'entrance-steps', color: concrete, materialFinish: 'cement-grey', x: 256, yInches: 0, w: 96, heightInches: 56, depthShadow: 50 },
    { side: 'rear', kind: 'tropical-plant', color: '#6E7A64', x: 268, yInches: 0, w: 26, heightInches: 36, depthShadow: 28 },

    // Upper floor crisp white projecting mass + dark eyebrow canopy
    { side: 'rear', kind: 'cladding-panel', color: white, x: 0, yInches: f1, w: 248, heightInches: 126, depthShadow: 62 },
    { side: 'rear', kind: 'slit-window', color: charcoal, x: 34, yInches: f1 + 36, w: 24, heightInches: 54, depthShadow: 52 },
    { side: 'rear', kind: 'window', style: 'sliding-2', borderStyle: 'projecting', color: charcoal, x: 86, yInches: f1 + 32, w: 94, heightInches: 58, depthShadow: 62 },

    // Right rear 1F recessed utility balcony
    { side: 'rear', kind: 'frame-box-balcony', color: warmGrey, x: 248, yInches: f1, w: 112, heightInches: 122, depthShadow: 72 },
    { side: 'rear', kind: 'door', style: 'standard', color: doorWood, x: 264, yInches: f1 + 10, w: 34, heightInches: 84, depthShadow: 48 },
    { side: 'rear', kind: 'window', style: 'standard', borderStyle: 'minimal', color: charcoal, x: 306, yInches: f1 + 44, w: 34, heightInches: 34, depthShadow: 48 },
    { side: 'rear', kind: 'frameless-glass-railing', color: charcoal, x: 252, yInches: f1 + 4, w: 104, heightInches: 38, depthShadow: 28 },

    // Roof accent eyebrow + rooftop solar water heater
    { side: 'rear', kind: 'cantilever-slab-projection', color: charcoal, materialFinish: 'charcoal', x: 64, yInches: f1SlabTop - 4, w: 296, heightInches: 16, depthShadow: 80 },
    { side: 'rear', kind: 'solar-water-heater', color: white, x: 222, yInches: parapetTop, w: 94, heightInches: 48, depthShadow: 36 },
  ];

  // -------------------------------------------------------------------------
  // 3. RIGHT SIDE ELEVATION (Left entry/balcony + central stone tower + right teak/white wing)
  // -------------------------------------------------------------------------
  const rightSpecs: SideSpec[] = [
    // Central full-height stacked stone tower anchoring both floors
    { side: 'right', kind: 'stacked-stone-panel', color: slate, materialFinish: 'stone-cladding-grey', x: 186, yInches: 0, w: 56, heightInches: parapetTop - 16, depthShadow: 68 },

    // Left ground entry bay: recessed teak door, flanking narrow windows, wide steps & planter
    { side: 'right', kind: 'entrance-wood-sconce-panel', color: warmGrey, x: 12, yInches: gf, w: 174, heightInches: 112, depthShadow: 36 },
    { side: 'right', kind: 'flush-grooved-door', color: doorWood, materialFinish: 'wood-teak', x: 76, yInches: gf, w: 46, heightInches: 88, depthShadow: 54 },
    { side: 'right', kind: 'slit-window', color: charcoal, x: 136, yInches: gf + 22, w: 22, heightInches: 64, depthShadow: 52 },
    { side: 'right', kind: 'entrance-steps', color: concrete, materialFinish: 'cement-grey', x: 24, yInches: 0, w: 136, heightInches: 20, depthShadow: 48 },
    { side: 'right', kind: 'planter-box', color: slate, materialFinish: 'slate-grey', x: 166, yInches: 0, w: 74, heightInches: 30, depthShadow: 44 },

    // Left 1F balcony: cantilevered white C-frame, 2-panel slider & glass railing with plants
    { side: 'right', kind: 'cantilever-slab-leds', color: charcoal, materialFinish: 'charcoal', x: 4, yInches: f1 - 14, w: 196, heightInches: 16, depthShadow: 84 },
    { side: 'right', kind: 'frame-box-balcony', color: white, x: 8, yInches: f1, w: 184, heightInches: 124, depthShadow: 80 },
    { side: 'right', kind: 'balcony-glass-slider', color: charcoal, divisions: 2, x: 48, yInches: f1 + 10, w: 112, heightInches: 92, depthShadow: 58 },
    { side: 'right', kind: 'terrace-glass-planter-railing', color: charcoal, x: 14, yInches: f1 + 4, w: 172, heightInches: 38, depthShadow: 32 },

    // Right ground bay: warm grey base + wide projecting white-framed window + low planter
    { side: 'right', kind: 'wall-base-mass', color: warmGrey, x: 242, yInches: 0, w: 166, heightInches: f1, depthShadow: 38 },
    { side: 'right', kind: 'window', style: 'sliding-2', borderStyle: 'projecting', color: charcoal, x: 274, yInches: gf + 26, w: 102, heightInches: 62, depthShadow: 62 },
    { side: 'right', kind: 'planter-box', color: concrete, materialFinish: 'cement-grey', x: 256, yInches: 0, w: 136, heightInches: 24, depthShadow: 40 },

    // Right 1F bay: crisp white upper volume + warm teak accent panel + projecting window
    { side: 'right', kind: 'cladding-panel', color: white, x: 242, yInches: f1, w: 166, heightInches: 126, depthShadow: 64 },
    { side: 'right', kind: 'hpl-wood-plank-wall', color: teak, materialFinish: 'wood-teak', x: 258, yInches: f1 + 26, w: 46, heightInches: 74, depthShadow: 46 },
    { side: 'right', kind: 'window', style: 'sliding-2', borderStyle: 'projecting', color: charcoal, x: 304, yInches: f1 + 26, w: 72, heightInches: 62, depthShadow: 62 },

    // Roof capping & rooftop solar water heater
    { side: 'right', kind: 'cantilever-slab-projection', color: charcoal, materialFinish: 'charcoal', x: 6, yInches: f1SlabTop - 2, w: 196, heightInches: 14, depthShadow: 78 },
    { side: 'right', kind: 'solar-water-heater', color: white, x: 280, yInches: parapetTop, w: 96, heightInches: 48, depthShadow: 36 },
  ];

  // -------------------------------------------------------------------------
  // 4. LEFT SIDE ELEVATION (Clean white upper cantilever, slate ground panel, window row)
  // -------------------------------------------------------------------------
  const leftSpecs: SideSpec[] = [
    // Left ground slate stone feature bay + slit window + potted accents
    { side: 'left', kind: 'stacked-stone-panel', color: slate, materialFinish: 'slate-grey', x: 20, yInches: 0, w: 136, heightInches: 106, depthShadow: 54 },
    { side: 'left', kind: 'slit-window', color: charcoal, x: 124, yInches: gf + 16, w: 22, heightInches: 66, depthShadow: 52 },
    { side: 'left', kind: 'planter-box', color: concrete, materialFinish: 'cement-grey', x: 22, yInches: 0, w: 94, heightInches: 24, depthShadow: 38 },

    // Right ground side-entry steps & porch recess
    { side: 'left', kind: 'door', style: 'standard', color: doorWood, x: 318, yInches: gf, w: 38, heightInches: 88, depthShadow: 52 },
    { side: 'left', kind: 'entrance-steps', color: concrete, materialFinish: 'cement-grey', x: 304, yInches: 0, w: 76, heightInches: 26, depthShadow: 46 },

    // Upper floor: crisp white cantilevered volume with recessed grey window band
    { side: 'left', kind: 'cladding-panel', color: white, x: 8, yInches: f1, w: 288, heightInches: 126, depthShadow: 66 },
    { side: 'left', kind: 'cladding-panel', color: warmGrey, x: 112, yInches: f1 + 36, w: 176, heightInches: 62, depthShadow: 36 },
    { side: 'left', kind: 'window', style: 'standard', borderStyle: 'minimal', color: charcoal, x: 126, yInches: f1 + 48, w: 28, heightInches: 32, depthShadow: 48 },
    { side: 'left', kind: 'window', style: 'standard', borderStyle: 'minimal', color: charcoal, x: 172, yInches: f1 + 48, w: 28, heightInches: 32, depthShadow: 48 },
    { side: 'left', kind: 'window', style: 'sliding-2', borderStyle: 'minimal', color: charcoal, x: 220, yInches: f1 + 46, w: 44, heightInches: 36, depthShadow: 50 },

    // Right 1F corner return balcony
    { side: 'left', kind: 'frame-box-balcony', color: white, x: 296, yInches: f1, w: 104, heightInches: 122, depthShadow: 76 },
    { side: 'left', kind: 'balcony-glass-slider', color: charcoal, divisions: 1, x: 318, yInches: f1 + 10, w: 54, heightInches: 88, depthShadow: 56 },
    { side: 'left', kind: 'terrace-glass-planter-railing', color: charcoal, x: 302, yInches: f1 + 4, w: 92, heightInches: 38, depthShadow: 30 },

    // Roof trim, terrace guard rail & rooftop solar water heater
    { side: 'left', kind: 'cantilever-slab-projection', color: charcoal, materialFinish: 'charcoal', x: 4, yInches: f1SlabTop - 2, w: 176, heightInches: 14, depthShadow: 76 },
    { side: 'left', kind: 'ms-horizontal-railing', color: charcoal, x: 184, yInches: f1SlabTop + 12, w: 176, heightInches: 24, depthShadow: 20 },
    { side: 'left', kind: 'solar-water-heater', color: white, x: 46, yInches: parapetTop, w: 96, heightInches: 48, depthShadow: 36 },
  ];

  return {
    sideWidthsFeet: {
      front: frontWidthFt,
      rear: frontWidthFt,
      left: depthWidthFt,
      right: depthWidthFt,
    },
    activeSide: 'front',
    cornerSide: 'right',
    upperFloors: 1,
    parapetStyle: 'simple',
    floorColors: { 0: white, 1: white },
    floorFinishes: { 0: 'smooth', 1: 'smooth' },
    elements: [
      ...materializeSideSpecs(frontSpecs, frontModel, FRONT_SPAN),
      ...materializeSideSpecs(rearSpecs, frontModel, FRONT_SPAN),
      ...materializeSideSpecs(rightSpecs, sideModel, SIDE_SPAN),
      ...materializeSideSpecs(leftSpecs, sideModel, SIDE_SPAN),
    ],
  };
}
