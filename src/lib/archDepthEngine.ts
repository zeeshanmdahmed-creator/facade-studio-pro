/**
 * Centralized 2.5D Architectural Depth, Material & Finish Engine
 * Applies automatically across all 240 facade element kinds without hand-editing
 * individual element geometries.
 *
 * Pure deterministic vector math (no DOM / no SVG <filter> dependencies) so
 * live canvas, PNG export, SVG export, and A3 print sheets render identically.
 */

export type RenderFinish2D =
  | 'hand-rendered'
  | 'sketchup-clay'
  | 'architectural-ink';

export type ArchDepthRole =
  | 'deep-cantilever'
  | 'projecting-mass'
  | 'recessed-opening'
  | 'open-screen'
  | 'botanical'
  | 'step-apron'
  | 'flush-accent';

export type ArchMaterialPatternId =
  | 'none'
  | 'stone-veneer'
  | 'teak-cladding'
  | 'acp-charcoal'
  | 'concrete'
  | 'glass-curtain';

export interface ArchElementProfile {
  role: ArchDepthRole;
  /** Default physical projection (+) or recess (-) depth in inches */
  defaultDepthInches: number;
  /** Whether element casts a directional diagonal sun shadow */
  castsShadow: boolean;
  /** Whether a shaded right-side extrusion return is drawn */
  hasSideReturn: boolean;
  /** Whether a dark underside soffit return is drawn */
  hasSoffit: boolean;
  /** Whether warm recessed soffit downlight pools are appropriate */
  hasSoffitLights: boolean;
  /** Whether openings/perforations must remain 100% see-through */
  preserveHoles: boolean;
  /** Ambient occlusion contact intensity (0..1) */
  aoStrength: number;
  /** Soft cast shadow reach multiplier relative to extrusion depth */
  shadowMultiplier: number;
  /** Suggested architectural material pattern when texture is active */
  autoMaterial: ArchMaterialPatternId;
}

export interface ArchFinishTokens {
  mode: RenderFinish2D;
  label: string;
  /** Canvas sheet backdrop fill */
  paperBg: string;
  /** Outer drafting margin / paper frame tint */
  paperBorder: string;
  /** Default sunlit plaster / alabaster wall base */
  wallSunlit: string;
  /** Shaded recessed wall / cavity tone */
  wallRecessed: string;
  /** Primary warm-black architectural profile stroke */
  inkProfile: string;
  /** Secondary interior detail stroke */
  inkDetail: string;
  /** Hairline material joint / hatch stroke */
  inkHairline: string;
  /** Cast shadow umbra fill */
  shadowUmbra: string;
  /** Cast shadow umbra opacity (0..1) */
  shadowUmbraOpacity: number;
  /** Cast shadow penumbra opacity (0..1) */
  shadowPenumbraOpacity: number;
  /** Side-return shade opacity */
  sideReturnShadeOpacity: number;
  /** Underside soffit shade opacity */
  soffitShadeOpacity: number;
  /** Ambient occlusion seam opacity */
  aoOpacity: number;
  /** Whether to overlay subtle 45° hand-drawn graphite pencil hatching in shadows */
  usePencilHatch: boolean;
  /** Whether to suppress colored materials into pure monochrome clay */
  monochromeClay: boolean;
  /** Sun azimuth angle in degrees from top-left (dx = cos, dy = sin) */
  sunAngleDeg: number;
  /** Profile outline stroke width at standard zoom */
  swProfile: number;
  /** Secondary detail stroke width */
  swDetail: number;
  /** Hairline stroke width */
  swHairline: number;
}

export const FINISH_TOKENS: Record<RenderFinish2D, ArchFinishTokens> = {
  'hand-rendered': {
    mode: 'hand-rendered',
    label: 'Hand-Rendered',
    paperBg: '#F6F2E8',
    paperBorder: '#DFD8C8',
    wallSunlit: '#F3EFE6',
    wallRecessed: '#DDD7CB',
    inkProfile: '#2B2722',
    inkDetail: '#474139',
    inkHairline: '#6E675C',
    shadowUmbra: '#26211B',
    shadowUmbraOpacity: 0.28,
    shadowPenumbraOpacity: 0.11,
    sideReturnShadeOpacity: 0.24,
    soffitShadeOpacity: 0.42,
    aoOpacity: 0.34,
    usePencilHatch: true,
    monochromeClay: false,
    sunAngleDeg: 47,
    swProfile: 1.25,
    swDetail: 0.85,
    swHairline: 0.55,
  },
  'sketchup-clay': {
    mode: 'sketchup-clay',
    label: 'SketchUp Clay',
    paperBg: '#FFFFFF',
    paperBorder: '#E5E7EB',
    wallSunlit: '#FFFFFF',
    wallRecessed: '#D8DCE2',
    inkProfile: '#2C2F34',
    inkDetail: '#4B5058',
    inkHairline: '#7E848E',
    shadowUmbra: '#6F757E',
    shadowUmbraOpacity: 0.56,
    shadowPenumbraOpacity: 0.0,
    sideReturnShadeOpacity: 0.22,
    soffitShadeOpacity: 0.44,
    aoOpacity: 0.34,
    usePencilHatch: false,
    monochromeClay: true,
    sunAngleDeg: 50,
    swProfile: 1.05,
    swDetail: 0.72,
    swHairline: 0.45,
  },
  'architectural-ink': {
    mode: 'architectural-ink',
    label: 'Architectural Ink',
    paperBg: '#FAF8F3',
    paperBorder: '#E6DFD2',
    wallSunlit: '#F4EFE4',
    wallRecessed: '#DED7C8',
    inkProfile: '#231F1B',
    inkDetail: '#3E3831',
    inkHairline: '#6C6459',
    shadowUmbra: '#211C17',
    shadowUmbraOpacity: 0.30,
    shadowPenumbraOpacity: 0.09,
    sideReturnShadeOpacity: 0.24,
    soffitShadeOpacity: 0.38,
    aoOpacity: 0.30,
    usePencilHatch: false,
    monochromeClay: false,
    sunAngleDeg: 46,
    swProfile: 1.3,
    swDetail: 0.85,
    swHairline: 0.55,
  },
};

export function getFinishTokens(mode: RenderFinish2D): ArchFinishTokens {
  return FINISH_TOKENS[mode] ?? FINISH_TOKENS['hand-rendered'];
}

/**
 * Classifies any of the 240 element kinds into a physically grounded 2.5D
 * architectural depth profile and automatic material binding.
 */
export function getElementArchProfile(
  kind: string,
  style?: string
): ArchElementProfile {
  const k = `${kind} ${style ?? ''}`.toLowerCase();

  // 1. Botanical / landscaping elements — soft base shadow only, never boxed
  if (
    /\b(plant|tree|shrub|bush|hedge|fern|palm|agave|grass|lawn|ivy|vine|flower|pot|bougainvillea|bamboo)\b/.test(
      k
    ) &&
    !/planter-box|planter-trough|planter-wall|concrete-planter/.test(k)
  ) {
    return {
      role: 'botanical',
      defaultDepthInches: 6,
      castsShadow: true,
      hasSideReturn: false,
      hasSoffit: false,
      hasSoffitLights: false,
      preserveHoles: true,
      aoStrength: 0.45,
      shadowMultiplier: 0.55,
      autoMaterial: 'none',
    };
  }

  // 2. Open see-through screens, louvers, railings, gates, pergolas, jaalis
  if (
    /jaali|louver|slat-slit|wood-slat|slat-screen|railing|gate|grille|mesh|pergola|baluster|picket|chain-link|wire-rope|rafters|fins|trellis|screen/.test(
      k
    )
  ) {
    const isPergolaOrScreen = /pergola|rafters|slat|louver|screen|fins|jaali/.test(k);
    return {
      role: 'open-screen',
      defaultDepthInches: isPergolaOrScreen ? 14 : 5,
      castsShadow: true,
      hasSideReturn: false,
      hasSoffit: false,
      hasSoffitLights: false,
      preserveHoles: true,
      aoStrength: 0.25,
      shadowMultiplier: isPergolaOrScreen ? 1.55 : 0.75,
      autoMaterial: /wood|teak|timber|hpl/.test(k) ? 'teak-cladding' : 'none',
    };
  }

  // 3. Flush / micro-relief accents (lights, grooves, trims, vents, signage)
  if (
    /groove|reveal-line|strip-light|sconce|wall-light|lamp|bulb|downlight|house-number|nameplate|bell|intercom|cctv|exhaust-fan|ac-unit|meter-box/.test(
      k
    )
  ) {
    return {
      role: 'flush-accent',
      defaultDepthInches: 2.5,
      castsShadow: true,
      hasSideReturn: false,
      hasSoffit: false,
      hasSoffitLights: false,
      preserveHoles: false,
      aoStrength: 0.22,
      shadowMultiplier: 0.65,
      autoMaterial: 'none',
    };
  }

  // 4. Steps, entrance aprons, ramps & podiums
  if (/\b(step|steps|stair|porch-step|entrance-step|ramp|paving|apron)\b/.test(k)) {
    return {
      role: 'step-apron',
      defaultDepthInches: 12,
      castsShadow: true,
      hasSideReturn: true,
      hasSoffit: false,
      hasSoffitLights: false,
      preserveHoles: false,
      aoStrength: 0.65,
      shadowMultiplier: 0.9,
      autoMaterial: 'concrete',
    };
  }

  // 5. Deep recessed openings (windows, glass sliders, curtain grids, doors, garage, recessed balconies)
  if (
    /window|glass-slider|glazing|curtain-wall|door|arch|car-porch|garage|recessed-balcony|balcony|niche|skylight|ventilator|shutter/.test(
      k
    ) &&
    !/frame-box|c-frame|l-frame|cantilever|chajja|canopy|slab|fascia|overhang/.test(k)
  ) {
    const isDeepBay = /garage|car-porch|recessed-balcony|balcony|porch|loggia/.test(k);
    const isGlazed = /window|glass|glazing|curtain|slider|skylight/.test(k);
    return {
      role: 'recessed-opening',
      defaultDepthInches: isDeepBay ? 34 : 11,
      castsShadow: false,
      hasSideReturn: false,
      hasSoffit: false,
      hasSoffitLights: isDeepBay,
      preserveHoles: true,
      aoStrength: isDeepBay ? 0.85 : 0.62,
      shadowMultiplier: isDeepBay ? 1.75 : 1.25,
      autoMaterial: isGlazed ? 'glass-curtain' : 'none',
    };
  }

  // 6. Deep cantilevers, architectural C/L frames, overhanging slabs, chajjas, canopies, box frames
  if (
    /cantilever|c-frame|l-frame|frame-box|box-frame|chajja|canopy|overhang|slab|fascia|cornice|band-project|pergola-beam|roof-cap|porch-roof|hood/.test(
      k
    )
  ) {
    const isDarkAcp = /acp|charcoal|dark|metal|fascia|canopy/.test(k);
    return {
      role: 'deep-cantilever',
      defaultDepthInches: 28,
      castsShadow: true,
      hasSideReturn: true,
      hasSoffit: true,
      hasSoffitLights: /canopy|overhang|fascia|c-frame|slab|box-frame|cantilever|hood/.test(k),
      preserveHoles: false,
      aoStrength: 0.78,
      shadowMultiplier: 1.85,
      autoMaterial: isDarkAcp ? 'acp-charcoal' : 'none',
    };
  }

  // 7. Projecting architectural masses (stone towers, wood cladding, ACP columns, planters, compound walls)
  let autoMaterial: ArchMaterialPatternId = 'none';
  if (/stone|veneer|ashlar|slate|cobble|rubble|brick|masonry/.test(k)) {
    autoMaterial = 'stone-veneer';
  } else if (/wood|teak|timber|hpl|plank|cedar|walnut/.test(k)) {
    autoMaterial = 'teak-cladding';
  } else if (/acp|charcoal|zinc|metal-panel|cladding-dark/.test(k)) {
    autoMaterial = 'acp-charcoal';
  } else if (/planter|concrete|cement|plinth|curb|compound|pier|pillar|column/.test(k)) {
    autoMaterial = 'concrete';
  }

  return {
    role: 'projecting-mass',
    defaultDepthInches: /planter|tower|column|pillar|pier|compound/.test(k) ? 14 : 9,
    castsShadow: true,
    hasSideReturn: true,
    hasSoffit: true,
    hasSoffitLights: false,
    preserveHoles: false,
    aoStrength: 0.52,
    shadowMultiplier: 1.35,
    autoMaterial,
  };
}

/**
 * Resolves the best procedural SVG material pattern for any element based on its
 * kind, color swatch, explicit wall finish, and active 2D studio mode.
 */
export function resolveArchMaterialPattern(
  kind: string,
  colorHex: string,
  explicitFinish: string | undefined,
  mode: RenderFinish2D
): ArchMaterialPatternId {
  if (mode === 'sketchup-clay') return 'none';

  const fin = (explicitFinish ?? '').toLowerCase();
  if (fin === 'stone' || fin === 'slate' || fin === 'sandstone' || fin === 'travertine') {
    return 'stone-veneer';
  }
  if (fin === 'wooden-look' || fin === 'hpl-wood') {
    return 'teak-cladding';
  }
  if (fin === 'cement' || fin === 'kota-stone') {
    return 'concrete';
  }
  if (fin === 'glass') {
    return 'glass-curtain';
  }

  const profile = getElementArchProfile(kind);
  if (profile.autoMaterial !== 'none') return profile.autoMaterial;

  // Color-aware fallback for dark charcoal cladding/frames
  const hex = colorHex.replace('#', '').trim();
  if (hex.length === 6) {
    const r = parseInt(hex.slice(0, 2), 16);
    const g = parseInt(hex.slice(2, 4), 16);
    const b = parseInt(hex.slice(4, 6), 16);
    const lum = 0.299 * r + 0.587 * g + 0.114 * b;
    const isNeutral = Math.max(r, g, b) - Math.min(r, g, b) < 22;
    if (lum < 92 && isNeutral && /cladding|panel|frame|band|fascia|column|pier/.test(kind.toLowerCase())) {
      return 'acp-charcoal';
    }
  }

  return 'none';
}

export interface ComputedDepthGeometry {
  profile: ArchElementProfile;
  /** Normalized depth factor 0..1 */
  t: number;
  /** Horizontal extrusion return in px (right side) */
  returnDx: number;
  /** Vertical soffit thickness in px (bottom side) */
  soffitDy: number;
  /** Cast shadow horizontal reach in px */
  shadowDx: number;
  /** Cast shadow vertical reach in px */
  shadowDy: number;
  /** Recessed opening reveal thickness in px */
  revealPx: number;
  /** Recessed opening interior 45° shadow depth in px */
  interiorCastPx: number;
  /** Ambient occlusion contact strip thickness in px */
  aoPx: number;
}

/**
 * Computes physically scaled 2.5D polygon distances in SVG pixels for an element
 * given a shared top-left sun angle and canvas scale.
 */
export function computeArchDepthGeometry(
  kind: string,
  style: string | undefined,
  widthPx: number,
  heightPx: number,
  pxPerInch: number,
  depthShadow: number | undefined,
  mode: RenderFinish2D
): ComputedDepthGeometry {
  const profile = getElementArchProfile(kind, style);
  const tokens = getFinishTokens(mode);

  const clampedInput =
    typeof depthShadow === 'number' && Number.isFinite(depthShadow)
      ? Math.max(0, Math.min(100, depthShadow))
      : Math.min(100, Math.round(profile.defaultDepthInches * 2.6));

  // Ensure every structural element maintains readable architectural relief even
  // if an old saved file stored a low default depthShadow value.
  const effectiveDepth =
    clampedInput === 0
      ? 0
      : Math.max(
          clampedInput,
          profile.role === 'deep-cantilever'
            ? 58
            : profile.role === 'recessed-opening'
              ? 46
              : profile.role === 'projecting-mass'
                ? 36
                : 26
        );

  const t = effectiveDepth / 100;
  const rad = (tokens.sunAngleDeg * Math.PI) / 180;
  const cosA = Math.cos(rad);
  const sinA = Math.sin(rad);

  const minDim = Math.min(widthPx, heightPx);
  const baseInches =
    profile.defaultDepthInches * (0.45 + 0.85 * t);

  const rawExtrudePx = baseInches * pxPerInch * 0.42;
  const maxReturnPx =
    profile.role === 'deep-cantilever'
      ? Math.min(minDim * 0.42, 16)
      : Math.min(minDim * 0.28, 10.5);

  const returnDx = profile.hasSideReturn
    ? Math.max(1.5, Math.min(maxReturnPx, rawExtrudePx * 0.85))
    : 0;
  const soffitDy = profile.hasSoffit
    ? Math.max(
        1.8,
        Math.min(
          profile.role === 'deep-cantilever' ? Math.min(heightPx * 0.55, 18) : maxReturnPx,
          rawExtrudePx * (profile.role === 'deep-cantilever' ? 1.15 : 0.9)
        )
      )
    : 0;

  const rawShadowLen = Math.max(
    2.2,
    Math.min(
      profile.role === 'deep-cantilever' ? 32 : 20,
      baseInches * pxPerInch * 0.55 * profile.shadowMultiplier
    )
  );
  const clayBoost = mode === 'sketchup-clay' ? 1.25 : 1.0;

  const shadowDx = profile.castsShadow ? rawShadowLen * cosA * clayBoost : 0;
  const shadowDy = profile.castsShadow ? rawShadowLen * sinA * clayBoost : 0;

  const revealPx =
    profile.role === 'recessed-opening'
      ? Math.max(
          3.2,
          Math.min(
            widthPx * 0.17,
            heightPx * 0.15,
            baseInches * pxPerInch * 0.46
          )
        )
      : 0;

  const interiorCastPx =
    profile.role === 'recessed-opening'
      ? Math.max(
          6,
          Math.min(
            widthPx * 0.48,
            heightPx * 0.42,
            baseInches * pxPerInch * 0.95 * clayBoost
          )
        )
      : 0;

  const aoPx = Math.max(2.0, Math.min(11, 5.5 * pxPerInch * (0.5 + 0.5 * t)));

  return {
    profile,
    t,
    returnDx,
    soffitDy,
    shadowDx,
    shadowDy,
    revealPx,
    interiorCastPx,
    aoPx,
  };
}

/**
 * Generates an SVG polygon string for a 4-point quad from coordinates.
 */
export function quadPoints(
  x1: number,
  y1: number,
  x2: number,
  y2: number,
  x3: number,
  y3: number,
  x4: number,
  y4: number
): string {
  return `${x1.toFixed(2)},${y1.toFixed(2)} ${x2.toFixed(2)},${y2.toFixed(2)} ${x3.toFixed(2)},${y3.toFixed(2)} ${x4.toFixed(2)},${y4.toFixed(2)}`;
}