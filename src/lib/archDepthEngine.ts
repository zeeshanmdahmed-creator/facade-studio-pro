/**
 * Centralized 2.5D Architectural Depth, Material, Lighting & Sun Sync Engine
 * Applies automatically across all 240 facade element kinds.
 *
 * Pure deterministic vector math (no SVG <filter> dependencies) so
 * live canvas, PNG export, SVG export, and A3 print sheets render identically.
 */
import {
  DEFAULT_SUN_CITY,
  isValidISODate,
  realSunShadow,
  todayISODateIST,
} from './archSunCalc';

export type RenderFinish2D =
  | 'hand-rendered'
  | 'photoreal-daylight'
  | 'sketchup-clay'
  | 'watercolor-sheet'
  | 'warm-marker'
  /** Legacy internal finish (pre-Phase-1 stored value); not in the 5-mode switcher. */
  | 'architectural-ink';

/** The 5 live 2D studio modes, in switcher order. Hand-Rendered is the default. */
export const RENDER_FINISH_2D_MODES: Array<{ id: RenderFinish2D; label: string; shortLabel: string }> = [
  { id: 'architectural-ink', label: 'Ink & Wash', shortLabel: 'Ink' },
  { id: 'hand-rendered', label: 'Hand-Rendered', shortLabel: 'Hand' },
  { id: 'photoreal-daylight', label: 'Photoreal Daylight', shortLabel: 'Photoreal' },
  { id: 'sketchup-clay', label: 'SketchUp Clay', shortLabel: 'Clay' },
  { id: 'watercolor-sheet', label: 'Watercolor Sheet', shortLabel: 'Watercolor' },
  { id: 'warm-marker', label: 'Warm Marker', shortLabel: 'Marker' },
];

/** Gemini Parts 1-4 name for the same 5 modes (photoreal-2d in Gemini code
 *  maps to the live 'photoreal-daylight' id; stored values stay compatible). */
export const RENDER_FINISH_2D_OPTIONS: readonly {
  id: RenderFinish2D; label: string; shortLabel: string; description: string;
}[ ] = [
  { id: 'architectural-ink', label: 'Architectural Ink & Wash', shortLabel: 'Ink', description: 'Drafting paper, 4-tier line weights, concrete/glass/wood hatches & sharp 45° shadows' },
  { id: 'hand-rendered', label: 'Hand-Rendered', shortLabel: 'Hand-Drawn', description: 'Archival paper, stone/teak/ACP, soft pencil hatching & agave planters' },
  { id: 'photoreal-daylight', label: 'Photoreal 2D', shortLabel: 'Photoreal', description: 'Blue cloud sky, borderless daylight shading, baked textures & palm trees' },
  { id: 'sketchup-clay', label: 'SketchUp Clay', shortLabel: 'Clay', description: 'Clean white-grey clay massing, sharp sun shadows & minimal linework' },
  { id: 'watercolor-sheet', label: 'Watercolor Sheet', shortLabel: 'Watercolor', description: 'Textured paper, watercolor sky wash, flanking trees, scale figure & bold base' },
  { id: 'warm-marker', label: 'Warm Marker', shortLabel: 'Marker', description: 'Warm cream sheet, hairline drafting tick extensions & deep wood soffits' },
] as const;

export function isRenderFinish2D(val: string | null | undefined): val is RenderFinish2D {
  return RENDER_FINISH_2D_MODES.some((m) => m.id === val);
}

export type LightingMode2D = 'day' | 'golden-hour' | 'dusk';

export interface ArchSunSettings {
  sunAngleDeg: number;
  shadowIntensity: number;
  lightingMode: LightingMode2D;
  /** Real-sun mode: azimuth/altitude from date, time, city lat/long + facing. */
  realSunEnabled: boolean;
  cityId: string;
  latitudeDeg: number;
  longitudeDeg: number;
  /** YYYY-MM-DD */
  dateISO: string;
  /** Minutes after midnight, local (IST). Presets: 600 / 780 / 960. */
  timeMinutes: number;
  /** Compass direction the front facade faces (S=180 default). */
  facingDeg: number;
}

export const DEFAULT_SUN_SETTINGS: ArchSunSettings = {
  sunAngleDeg: 47,
  shadowIntensity: 1.0,
  lightingMode: 'day',
  realSunEnabled: true,
  cityId: DEFAULT_SUN_CITY.id,
  latitudeDeg: DEFAULT_SUN_CITY.latitudeDeg,
  longitudeDeg: DEFAULT_SUN_CITY.longitudeDeg,
  dateISO: todayISODateIST(),
  timeMinutes: 10 * 60,
  facingDeg: 180,
};

export function clampLatitude(v: number): number {
  return Number.isFinite(v) ? Math.max(-66.5, Math.min(66.5, v)) : DEFAULT_SUN_SETTINGS.latitudeDeg;
}
export function clampLongitude(v: number): number {
  return Number.isFinite(v) ? Math.max(-180, Math.min(180, v)) : DEFAULT_SUN_SETTINGS.longitudeDeg;
}
export function clampTimeMinutes(v: number): number {
  return Number.isFinite(v) ? Math.max(0, Math.min(1439, Math.round(v))) : DEFAULT_SUN_SETTINGS.timeMinutes;
}
export function clampFacingDeg(v: number): number {
  return Number.isFinite(v) ? ((Math.round(v) % 360) + 360) % 360 : DEFAULT_SUN_SETTINGS.facingDeg;
}

export const ARCH_SUN_SYNC_KEY = 'facade-studio-arch-sun-v1';
export const ARCH_SUN_SYNC_EVENT = 'facade-studio-arch-sun-changed';

export function clampSunAngle(deg: number): number {
  if (!Number.isFinite(deg)) return DEFAULT_SUN_SETTINGS.sunAngleDeg;
  return Math.max(30, Math.min(65, Math.round(deg)));
}

export function clampShadowIntensity(val: number): number {
  if (!Number.isFinite(val)) return DEFAULT_SUN_SETTINGS.shadowIntensity;
  return Math.max(0.4, Math.min(1.6, Math.round(val * 100) / 100));
}

export function readStoredSunSettings(): ArchSunSettings {
  try {
    const raw = window.localStorage.getItem(ARCH_SUN_SYNC_KEY);
    if (!raw) return { ...DEFAULT_SUN_SETTINGS };
    const parsed = JSON.parse(raw) as Partial<ArchSunSettings>;
    return {
      sunAngleDeg: clampSunAngle(parsed.sunAngleDeg ?? DEFAULT_SUN_SETTINGS.sunAngleDeg),
      shadowIntensity: clampShadowIntensity(parsed.shadowIntensity ?? DEFAULT_SUN_SETTINGS.shadowIntensity),
      realSunEnabled: parsed.realSunEnabled ?? DEFAULT_SUN_SETTINGS.realSunEnabled,
      cityId: typeof parsed.cityId === 'string' ? parsed.cityId : DEFAULT_SUN_SETTINGS.cityId,
      latitudeDeg: clampLatitude(parsed.latitudeDeg ?? DEFAULT_SUN_SETTINGS.latitudeDeg),
      longitudeDeg: clampLongitude(parsed.longitudeDeg ?? DEFAULT_SUN_SETTINGS.longitudeDeg),
      dateISO: isValidISODate(parsed.dateISO) ? parsed.dateISO : DEFAULT_SUN_SETTINGS.dateISO,
      timeMinutes: clampTimeMinutes(parsed.timeMinutes ?? DEFAULT_SUN_SETTINGS.timeMinutes),
      facingDeg: clampFacingDeg(parsed.facingDeg ?? DEFAULT_SUN_SETTINGS.facingDeg),
      lightingMode: 'day',
    };
  } catch {
    return { ...DEFAULT_SUN_SETTINGS };
  }
}

export function saveStoredSunSettings(next: ArchSunSettings): void {
  try {
    window.localStorage.setItem(ARCH_SUN_SYNC_KEY, JSON.stringify(next));
    window.dispatchEvent(new CustomEvent(ARCH_SUN_SYNC_EVENT, { detail: next }));
  } catch {
    // ignore storage quota / private-mode restrictions
  }
}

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
  | 'slate-stone'
  | 'teak-cladding'
  | 'acp-charcoal'
  | 'concrete'
  | 'stucco'
  | 'glass-curtain'
  | 'teak-vertical-slats'
  | 'exposed-brick'
  | 'terracotta-breeze'
  | 'concrete-stipple';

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
  useArchitecturalHatches?: boolean;
  useHandOvershoot: boolean;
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
  /** Baked-canvas texture overlay strength 0..1 (0 = pure vector / clay) */
  textureStrength: number;
  /** Sheet backdrop treatment */
  backdrop: 'paper' | 'sky' | 'clay' | 'watercolor' | 'marker';
  /** Mode colour wash composited over element faces */
  washColor: string;
  washOpacity: number;
  /** Silhouette outline opacity (photoreal suppresses heavy borders) */
  outlineOpacity: number;
  /** Photoreal: depth from value/AO, not black massing outlines */
  hideMassingOutlines: boolean;
  /** Photoreal palms / watercolor flanking trees */
  showEnvironmentTrees: boolean;
  /** Warm Marker construction-line tick extensions */
  showDraftingTicks: boolean;
  /** Watercolor Fachada bold ground bar */
  boldGroundLine: boolean;
  /** Watercolor 5'-8" ghost scale figure */
  showScaleFigure: boolean;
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
    inkHairline: '#8A8172',
    shadowUmbra: '#26211B',
    shadowUmbraOpacity: 0.34,
    shadowPenumbraOpacity: 0.11,
    sideReturnShadeOpacity: 0.24,
    soffitShadeOpacity: 0.42,
    aoOpacity: 0.42,
    usePencilHatch: true,
    useHandOvershoot: true,
    monochromeClay: false,
    sunAngleDeg: 47,
    swProfile: 1.85,
    swDetail: 0.95,
    swHairline: 0.45,
    textureStrength: 0.55,
    backdrop: 'paper',
    washColor: '#F3E2C2',
    washOpacity: 0.05,
    outlineOpacity: 1,
    hideMassingOutlines: false,
    showEnvironmentTrees: false,
    showDraftingTicks: false,
    boldGroundLine: false,
    showScaleFigure: false,
  },
  'sketchup-clay': {
    mode: 'sketchup-clay',
    label: 'SketchUp Clay',
    paperBg: '#FFFFFF',
    paperBorder: '#E5E7EB',
    wallSunlit: '#FFFFFF',
    wallRecessed: '#878E99',
    inkProfile: '#24272C',
    inkDetail: '#4B5058',
    inkHairline: '#7E848E',
    shadowUmbra: '#6F757E',
    shadowUmbraOpacity: 0.74,
    shadowPenumbraOpacity: 0.0,
    sideReturnShadeOpacity: 0.40,
    soffitShadeOpacity: 0.64,
    aoOpacity: 0.52,
    usePencilHatch: false,
    useHandOvershoot: false,
    monochromeClay: true,
    sunAngleDeg: 50,
    swProfile: 1.05,
    swDetail: 0.72,
    swHairline: 0.45,
    textureStrength: 0,
    backdrop: 'clay',
    washColor: '#FFFFFF',
    washOpacity: 0,
    outlineOpacity: 1,
    hideMassingOutlines: false,
    showEnvironmentTrees: false,
    showDraftingTicks: false,
    boldGroundLine: false,
    showScaleFigure: false,
  },
  'architectural-ink': {
    mode: 'architectural-ink',
    label: 'Ink & Wash',
    paperBg: '#F7F5EF',
    paperBorder: '#DFDACD',
    wallSunlit: '#F5F2EB',
    wallRecessed: '#D8D3C8',
    inkProfile: '#181C22',
    inkDetail: '#353C45',
    inkHairline: '#6E7580',
    shadowUmbra: '#1E242D',
    shadowUmbraOpacity: 0.30,
    shadowPenumbraOpacity: 0.04,
    sideReturnShadeOpacity: 0.26,
    soffitShadeOpacity: 0.44,
    aoOpacity: 0.38,
    usePencilHatch: false,
    useHandOvershoot: false,
    monochromeClay: false,
    sunAngleDeg: 45,
    swProfile: 2.1,
    swDetail: 1.0,
    swHairline: 0.45,
    textureStrength: 0.22,
    backdrop: 'paper',
    washColor: '#F3EFE6',
    washOpacity: 0.04,
    outlineOpacity: 1,
    hideMassingOutlines: false,
    showEnvironmentTrees: true,
    showDraftingTicks: true,
    boldGroundLine: true,
    showScaleFigure: false,
    useArchitecturalHatches: true,
  },
  'photoreal-daylight': {
    mode: 'photoreal-daylight',
    label: 'Photoreal Daylight',
    paperBg: '#D6E8F8',
    paperBorder: '#B9D2E8',
    wallSunlit: '#F7F3EA',
    wallRecessed: '#C9C0AE',
    inkProfile: '#3A3F45',
    inkDetail: '#565D64',
    inkHairline: '#8A929A',
    shadowUmbra: '#2E3440',
    shadowUmbraOpacity: 0.40,
    shadowPenumbraOpacity: 0.18,
    sideReturnShadeOpacity: 0.34,
    soffitShadeOpacity: 0.58,
    aoOpacity: 0.50,
    usePencilHatch: false,
    useHandOvershoot: false,
    monochromeClay: false,
    sunAngleDeg: 47,
    swProfile: 0.55,
    swDetail: 0.4,
    swHairline: 0.3,
    textureStrength: 1,
    backdrop: 'sky',
    washColor: '#FFF4DE',
    washOpacity: 0.06,
    outlineOpacity: 0.35,
    hideMassingOutlines: true,
    showEnvironmentTrees: true,
    showDraftingTicks: false,
    boldGroundLine: false,
    showScaleFigure: false,
  },
  'watercolor-sheet': {
    mode: 'watercolor-sheet',
    label: 'Watercolor Sheet',
    paperBg: '#F5F2EA',
    paperBorder: '#E2DAC8',
    wallSunlit: '#F6F1E6',
    wallRecessed: '#E0D9C8',
    inkProfile: '#4A4238',
    inkDetail: '#655C4F',
    inkHairline: '#93897A',
    shadowUmbra: '#4E4A44',
    shadowUmbraOpacity: 0.36,
    shadowPenumbraOpacity: 0.16,
    sideReturnShadeOpacity: 0.26,
    soffitShadeOpacity: 0.44,
    aoOpacity: 0.42,
    usePencilHatch: false,
    useHandOvershoot: true,
    monochromeClay: false,
    sunAngleDeg: 47,
    swProfile: 1.35,
    swDetail: 0.72,
    swHairline: 0.4,
    textureStrength: 0.58,
    backdrop: 'watercolor',
    washColor: '#E8DFCE',
    washOpacity: 0.06,
    outlineOpacity: 0.72,
    hideMassingOutlines: false,
    showEnvironmentTrees: true,
    showDraftingTicks: false,
    boldGroundLine: true,
    showScaleFigure: true,
  },
  'warm-marker': {
    mode: 'warm-marker',
    label: 'Warm Marker',
    paperBg: '#FBF3E4',
    paperBorder: '#EAD9BC',
    wallSunlit: '#F8EEDC',
    wallRecessed: '#E4D3B4',
    inkProfile: '#33241A',
    inkDetail: '#4E3826',
    inkHairline: '#7A5C40',
    shadowUmbra: '#3A2A20',
    shadowUmbraOpacity: 0.36,
    shadowPenumbraOpacity: 0.1,
    sideReturnShadeOpacity: 0.28,
    soffitShadeOpacity: 0.44,
    aoOpacity: 0.42,
    usePencilHatch: false,
    useHandOvershoot: true,
    monochromeClay: false,
    sunAngleDeg: 47,
    swProfile: 1.9,
    swDetail: 1.0,
    swHairline: 0.5,
    textureStrength: 0.72,
    backdrop: 'marker',
    washColor: '#F2B879',
    washOpacity: 0.06,
    outlineOpacity: 1,
    hideMassingOutlines: false,
    showEnvironmentTrees: false,
    showDraftingTicks: true,
    boldGroundLine: false,
    showScaleFigure: false,
  },
};

export interface ArchLightingTokens {
  mode: LightingMode2D;
  label: string;
  ambientTint: string;
  ambientOpacity: number;
  shadowTint: string;
  shadowOpacityMul: number;
  sunRimColor: string;
  sunRimOpacity: number;
  interiorGlowOpacity: number;
  lampGlowStrength: number;
}

export const LIGHTING_TOKENS: Record<LightingMode2D, ArchLightingTokens> = {
  day: { mode:'day', label:'Day', ambientTint:'#FFFFFF', ambientOpacity:0, shadowTint:'#26211B', shadowOpacityMul:1.0, sunRimColor:'#FFFFFF', sunRimOpacity:0.44, interiorGlowOpacity:0.06, lampGlowStrength:0.22 },
  'golden-hour': { mode:'golden-hour', label:'Golden', ambientTint:'#E89B4C', ambientOpacity:0.11, shadowTint:'#2C2232', shadowOpacityMul:1.16, sunRimColor:'#FFE5B4', sunRimOpacity:0.68, interiorGlowOpacity:0.42, lampGlowStrength:0.68 },
  dusk: { mode:'dusk', label:'Dusk', ambientTint:'#162138', ambientOpacity:0.34, shadowTint:'#0E1526', shadowOpacityMul:1.28, sunRimColor:'#B8CBE8', sunRimOpacity:0.22, interiorGlowOpacity:0.84, lampGlowStrength:1.0 },
};

export function getLightingTokens(mode: LightingMode2D): ArchLightingTokens {
  return LIGHTING_TOKENS[mode] ?? LIGHTING_TOKENS.day;
}

export type DepthPlane2D = 'foreground' | 'primary' | 'recessed' | 'setback' | 'background';
export interface DepthPlaneStyle { strokeWidth: number; innerWidth: number; hatchWidth: number; opacity: number; inkColor: string; }
const DEPTH_PLANE_STYLES: Record<DepthPlane2D, DepthPlaneStyle> = {
  foreground: { strokeWidth: 2.35, innerWidth: 1.15, hatchWidth: 0.55, opacity: 1.0, inkColor: '#14181E' },
  primary: { strokeWidth: 1.5, innerWidth: 0.88, hatchWidth: 0.48, opacity: 1.0, inkColor: '#1E242B' },
  recessed: { strokeWidth: 1.0, innerWidth: 0.68, hatchWidth: 0.4, opacity: 0.94, inkColor: '#2E3640' },
  setback: { strokeWidth: 0.8, innerWidth: 0.6, hatchWidth: 0.35, opacity: 0.84, inkColor: '#48525E' },
  background: { strokeWidth: 0.6, innerWidth: 0.45, hatchWidth: 0.3, opacity: 0.45, inkColor: '#6B7480' },
};
export function getDepthPlaneStyle(plane: DepthPlane2D): DepthPlaneStyle { return DEPTH_PLANE_STYLES[plane]; }
export function classifyElementDepthPlane(kind: string, isOnSetbackFloor = false): DepthPlane2D {
  if (/neighbour-silhouettes|dappled-tree-shadow|landscape-tree|neem-tree|palm-tree/.test(kind)) return 'background';
  if (isForegroundLandscapeKind(kind) || /gate|compound-wall|frame-box|rounded-frame|arched-soffit|c-channel-box|cantilever-soffit|cantilever-slab|void-cube|offset-stacked|curved-rcc-c-frame|interlocking-l-frame-band|arched-portal-compound-gate|cascading-balcony-planter|perspective-driveway-apron/.test(kind)) return 'foreground';
  if (isOnSetbackFloor) return 'setback';
  if (getElementArchProfile(kind).role === 'recessed-opening') return 'recessed';
  return 'primary';
}
const FOREGROUND_KINDS = new Set(['planter-box','planter-bed','hanging-planter','wall-mounted-planter','tropical-plant','shrub-plant','bougainvillea','entrance-steps','external-staircase','plinth-steps','landscape-tree','neem-tree','palm-tree','bollard-light','lawn-strip','road-curb','paving-apron','rangoli-threshold','car-silhouette','scooter-silhouette','scale-figure','tulsi-vrindavan','torana-gateway-arch','stone-gate-pillar-planter','cascading-balcony-planter','perspective-driveway-apron']);
export function isForegroundLandscapeKind(kind: string): boolean { return FOREGROUND_KINDS.has(kind); }
const SLAT_SHADOW_KINDS = new Set(['vertical-ms-louver-fins','wood-slat-slit-screen','pergola','roof-pergola-canopy','terrace-pergola-roof','decorative-rafters','parallel-strips','horizontal-slat-panel','angled-fin-array','eggcrate-brise-soleil','timber-louver-shutters','perforated-metal-screen','geometric-laser-screen','double-skin-brick-screen','mashrabiya-screen-box','timber-oculus-slat-screen','angled-bifold-shutters']);
export function isSlatShadowKind(kind: string): boolean { return SLAT_SHADOW_KINDS.has(kind); }

export function isVanishingCavityKind(kind: string): boolean {
  return ['car-porch','parking-shed','recessed-balcony','recessed-balcony-wood-soffit'].includes(kind);
}

export type LampWashType = 'cone-down' | 'up-down' | 'linear-cove' | 'radial-orb';
export interface LampFixtureProfile { washType: LampWashType; spreadMul: number; throwInches: number; }

export function getLampFixtureProfile(kind: string): LampFixtureProfile | null {
  switch (kind) {
    case 'up-down-light':
    case 'entrance-wood-sconce-panel':
      return { washType: 'up-down', spreadMul: 1.45, throwInches: 34 };
    case 'wall-light':
      return { washType: 'cone-down', spreadMul: 1.6, throwInches: 30 };
    case 'balcony-ceiling-light':
      return { washType: 'cone-down', spreadMul: 2.2, throwInches: 46 };
    case 'concealed-light':
    case 'cantilever-slab-leds':
      return { washType: 'linear-cove', spreadMul: 1.0, throwInches: 24 };
    case 'gate-pillar-led-lamp':
    case 'bollard-light':
      return { washType: 'radial-orb', spreadMul: 2.4, throwInches: 28 };
    default:
      return null;
  }
}

export function isLightingFixtureKind(kind: string): boolean {
  return getLampFixtureProfile(kind) !== null;
}


export function getFinishTokens(mode: RenderFinish2D): ArchFinishTokens {
  return FINISH_TOKENS[mode] ?? FINISH_TOKENS['hand-rendered'];
}

/**
 * Classifies any of the 240 element kinds into a physically grounded 2.5D
 * architectural depth profile and automatic material binding.
 */
const PROFILE_CACHE = new Map<string, ArchElementProfile>();

export function getElementArchProfile(
  kind: string,
  style?: string
): ArchElementProfile {
  const cacheKey = `${kind}|${style ?? ''}`;
  const cached = PROFILE_CACHE.get(cacheKey);
  if (cached) return cached;
  const profile = computeElementArchProfile(kind, style);
  if (PROFILE_CACHE.size < 512) PROFILE_CACHE.set(cacheKey, profile);
  return profile;
}

function computeElementArchProfile(
  kind: string,
  style?: string
): ArchElementProfile {
  const k = `${kind} ${style ?? ''}`.toLowerCase();

  // 0a0. Boss-grammar elements carry their own true-depth artwork and
  // see-through holes; generic extrusion/backdrop would cover them.
  if (/x-beam-wall-washer|voronoi-cnc-jali|circle-cutout-pilaster|slotted-ladder-pier|niche-bar-parapet|t-post-glass-rail|scalloped-twin-arch-fascia|checkered-ramp-steps/.test(k)) {
    return { role: 'open-screen', defaultDepthInches: 4, castsShadow: false,
      hasSideReturn: false, hasSoffit: false, hasSoffitLights: false,
      preserveHoles: true, aoStrength: 0.25, shadowMultiplier: 0.6, autoMaterial: 'none' };
  }
  // 0a. Flat atmospheric / context / floor artwork — zero extrusion, zero cast shadow.
  if (/dappled-tree-shadow|neighbour-silhouettes|rangoli-threshold|architectural-sheet-frame/.test(k)) {
    return { role: 'botanical', defaultDepthInches: 0, castsShadow: false,
      hasSideReturn: false, hasSoffit: false, hasSoffitLights: false,
      preserveHoles: true, aoStrength: 0, shadowMultiplier: 0, autoMaterial: 'none' };
  }
  // 0b. Projecting Depth30 boxes (jharokha is a cantilever, not a recess).
  if (/jharokha-balcony|window-seat-box|offset-stacked-box|void-cube-frame|retractable-fabric-awning/.test(k)) {
    return { role: 'deep-cantilever', defaultDepthInches: 24, castsShadow: true,
      hasSideReturn: true, hasSoffit: true,
      hasSoffitLights: /void-cube-frame|offset-stacked-box/.test(k),
      preserveHoles: false, aoStrength: 0.76, shadowMultiplier: 1.65, autoMaterial: 'none' };
  }

  // 0. Stage 5 elements — explicit physical profiles.
  if (k.startsWith('curtain-interior')) {
    return {
      role: 'recessed-opening',
      defaultDepthInches: 6,
      castsShadow: false,
      hasSideReturn: false,
      hasSoffit: false,
      hasSoffitLights: false,
      preserveHoles: true,
      // Own artwork carries curtains/interior; no generic glass wash on top.
      aoStrength: 0.5,
      shadowMultiplier: 1.0,
      autoMaterial: 'none',
    };
  }
  if (k.startsWith('deep-reveal-window')) {
    return {
      role: 'recessed-opening',
      // Deeper than a standard window (11"): reveal shading reads at 16".
      defaultDepthInches: 16,
      castsShadow: false,
      hasSideReturn: false,
      hasSoffit: false,
      hasSoffitLights: false,
      preserveHoles: true,
      aoStrength: 0.78,
      shadowMultiplier: 1.45,
      autoMaterial: 'none',
    };
  }
  if (k.startsWith('ac-outdoor-unit')) {
    return {
      role: 'projecting-mass',
      // Condenser cabinet + brackets project ~15" off the wall.
      defaultDepthInches: 15,
      castsShadow: true,
      hasSideReturn: true,
      hasSoffit: true,
      hasSoffitLights: false,
      preserveHoles: false,
      aoStrength: 0.6,
      shadowMultiplier: 1.3,
      autoMaterial: 'none',
    };
  }

  // 1. Botanical / landscaping elements — soft base shadow only, never boxed
  if (
    /\b(plant|tree|shrub|bush|hedge|fern|palm|agave|grass|lawn|ivy|vine|flower|pot|bougainvillea|bamboo|branch)\b/.test(
      k
    ) &&
    !/planter-box|planter-trough|planter-wall|concrete-planter|planter-bed|stone-gate-pillar-planter/.test(k)
  ) {
    return {
      role: 'botanical',
      defaultDepthInches: /overhanging-branch-frame/.test(k) ? 0 : 6,
      castsShadow: !/overhanging-branch-frame/.test(k),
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
    /jaali|louver|slat-slit|wood-slat|slat-screen|railing|gate|grille|grill|mesh|pergola|baluster|picket|chain-link|wire-rope|rafters|fins|fin-array|trellis|screen|parallel-strips|brise-soleil|mashrabiya/.test(
      k
    )
  ) {
    const isPergolaOrScreen = /pergola|rafters|slat|louver|screen|fins|fin-array|jaali|parallel-strips|brise-soleil|mashrabiya/.test(k);
    return {
      role: 'open-screen',
      defaultDepthInches: isPergolaOrScreen ? 15 : 5,
      castsShadow: true,
      hasSideReturn: false,
      hasSoffit: false,
      hasSoffitLights: false,
      preserveHoles: true,
      aoStrength: 0.28,
      shadowMultiplier: isPergolaOrScreen ? 1.6 : 0.75,
      // Wave-1 pattern routing: open screens carry their material pattern so
      // the overlay/hero can texture the solid parts (holes stay see-through).
      autoMaterial: /brick-jaali|terracotta|breeze/.test(k)
        ? 'terracotta-breeze'
        : /brick/.test(k)
          ? 'exposed-brick'
          : /slat|louver|shutter|fluted|parallel-strips/.test(k)
            ? 'teak-vertical-slats'
            : /jaali|perforated|geometric-laser|mashrabiya|screen/.test(k)
              ? 'concrete-stipple'
              : /wood|teak|timber|hpl/.test(k)
                ? 'teak-cladding'
                : 'none',
    };
  }

  // 3. Flush / micro-relief accents (lights, grooves, trims, vents, signage)
  if (
    /groove|reveal-line|strip-light|sconce|wall-light|lamp|bulb|downlight|house-number|nameplate|bell|intercom|cctv|exhaust-fan|ac-unit|meter-box|concealed-light|up-down-light/.test(
      k
    ) &&
    !/entrance-wood-sconce-panel/.test(k)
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
  if (/\b(step|steps|stair|porch-step|entrance-step|plinth-steps|ramp|paving|apron|otta)\b/.test(k)) {
    return {
      role: 'step-apron',
      defaultDepthInches: 14,
      castsShadow: true,
      hasSideReturn: true,
      hasSoffit: false,
      hasSoffitLights: false,
      preserveHoles: false,
      aoStrength: 0.68,
      shadowMultiplier: 0.9,
      autoMaterial: 'concrete',
    };
  }

  // 5. Deep recessed openings (windows, glass sliders, curtain grids, doors, garage, recessed balconies)
  if (
    /(window|glass-slider|glazing|curtain-wall|door|\barch\b|arched-|arch-window|arch-door|car-porch|parking-shed|garage|recessed-balcony|balcony|niche|skylight|ventilator|shutter)/.test(
      k
    ) &&
    !/frame-box|cantilever|chajja|canopy|slab|fascia|overhang|jharokha|window-seat/.test(k)
  ) {
    const isDeepBay = /garage|car-porch|parking-shed|recessed-balcony|balcony|porch|loggia/.test(k);
    const isGlazed = /window|glass|glazing|curtain|slider|skylight/.test(k);
    return {
      role: 'recessed-opening',
      defaultDepthInches: isDeepBay ? 36 : 11,
      castsShadow: false,
      hasSideReturn: false,
      hasSoffit: false,
      hasSoffitLights: isDeepBay,
      preserveHoles: true,
      aoStrength: isDeepBay ? 0.88 : 0.62,
      shadowMultiplier: isDeepBay ? 1.8 : 1.28,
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
      aoStrength: 0.8,
      shadowMultiplier: 1.9,
      autoMaterial: isDarkAcp ? 'acp-charcoal' : 'none',
    };
  }

  // 7. Projecting architectural masses (stone towers, wood cladding, ACP columns, planters, compound walls)
  let autoMaterial: ArchMaterialPatternId = 'none';
  if (/stone|veneer|ashlar|slate|cobble|rubble|masonry|travertine/.test(k)) {
    autoMaterial = 'stone-veneer';
  } else if (/brick/.test(k)) {
    autoMaterial = 'exposed-brick';
  } else if (/slat|fluted|louver/.test(k)) {
    autoMaterial = 'teak-vertical-slats';
  } else if (/wood|teak|timber|hpl|plank|cedar|walnut/.test(k)) {
    autoMaterial = 'teak-cladding';
  } else if (/acp|charcoal|zinc|metal-panel|cladding-dark/.test(k)) {
    autoMaterial = 'acp-charcoal';
  } else if (/terracotta|breeze|jaali-block/.test(k)) {
    autoMaterial = 'terracotta-breeze';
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
    aoStrength: 0.54,
    shadowMultiplier: 1.38,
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
  if (mode === 'sketchup-clay') {
    // Clay suppresses colour materials, but glazed openings must still resolve
    // to glass-curtain so the overlay can wash warm cream glass to pure grey.
    const clayProfile = getElementArchProfile(kind);
    return clayProfile.autoMaterial === 'glass-curtain' ? 'glass-curtain' : 'none';
  }

  const fin = (explicitFinish ?? '').toLowerCase();
  const k = kind.toLowerCase();
  // 'smooth' is the no-explicit-finish default from ElevationCanvas: it must
  // never suppress kind-based routing below (slat/brick/jaali/stipple kinds).
  if (fin === 'slate' || fin === 'slate-grey') {
    return 'slate-stone';
  }
  if (fin === 'stone' || fin === 'sandstone' || fin === 'travertine') {
    return 'stone-veneer';
  }
  if (fin === 'wooden-look' || fin === 'hpl-wood' || fin === 'wood-teak' || fin === 'wood-walnut') {
    return /slat|louver|shutter/.test(k) ? 'teak-vertical-slats' : 'teak-cladding';
  }
  if (fin === 'fluted' || fin === 'fluted-wood' || /slat|fluted|louver|shutter|parallel-strips/.test(k)) {
    return 'teak-vertical-slats';
  }
  if (/brick-jaali|terracotta|breeze|jaali-block/.test(k) || fin === 'terracotta') {
    return 'terracotta-breeze';
  }
  if (fin === 'brick' || fin === 'exposed-brick' || /brick/.test(k)) {
    return 'exposed-brick';
  }
  if (/jaali|perforated-metal|geometric-laser|mashrabiya/.test(k)) {
    return 'concrete-stipple';
  }
  if (fin === 'cement' || fin === 'cement-grey' || fin === 'kota-stone') {
    return mode === 'architectural-ink' ? 'concrete-stipple' : 'concrete';
  }
  if (fin === 'stucco' || fin === 'plaster' || fin === 'textured-paint' || fin === 'texture-paint') {
    return mode === 'architectural-ink' ? 'concrete-stipple' : 'stucco';
  }
  // Stipple routing by kind: plain plaster/concrete masses get the stipple
  // texture in Ink (hand-drafted) instead of falling through to 'none'.
  if (
    mode === 'architectural-ink' &&
    /cladding-panel|wall-base-mass|compound-wall|gate-pillar|square-column|horizontal-groove|concrete|plaster/.test(k)
  ) {
    return 'concrete-stipple';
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
    if (lum < 92 && isNeutral && /cladding|panel|frame|band|fascia|column|pier/.test(k)) {
      return 'acp-charcoal';
    }
  }

  return 'none';
}

/** Wave-1 pattern ids that must reach actual element rendering. */
export const ARCH_WAVE1_PATTERNS: ReadonlySet<ArchMaterialPatternId> = new Set([
  'teak-vertical-slats',
  'exposed-brick',
  'terracotta-breeze',
  'concrete-stipple',
]);

/**
 * True when an element kind routes to a Wave-1 pattern and therefore needs
 * the depth-overlay texture pass even if a hero renderer draws its body
 * (Ref9 screens/shutters have no pattern fill of their own).
 */
export function isWave1PatternKind(
  kind: string,
  colorHex: string,
  explicitFinish: string | undefined,
  mode: RenderFinish2D
): boolean {
  return ARCH_WAVE1_PATTERNS.has(
    resolveArchMaterialPattern(kind, colorHex, explicitFinish, mode)
  );
}

export interface ComputedDepthGeometry {
  profile: ArchElementProfile;
  /** Normalized depth factor 0..1 */
  t: number;
  /** True when sun is top-left (shadows cast right); false top-right (cast left). */
  sunFromLeft: boolean;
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

const REAL_SUN_CACHE = new Map<string, ReturnType<typeof realSunShadow>>();

function getCachedRealSun(sunSettings?: Partial<ArchSunSettings>) {
  const latitudeDeg = sunSettings?.latitudeDeg ?? DEFAULT_SUN_SETTINGS.latitudeDeg;
  const longitudeDeg = sunSettings?.longitudeDeg ?? DEFAULT_SUN_SETTINGS.longitudeDeg;
  const dateISO = isValidISODate(sunSettings?.dateISO)
    ? sunSettings.dateISO
    : DEFAULT_SUN_SETTINGS.dateISO;
  const timeMinutes = sunSettings?.timeMinutes ?? DEFAULT_SUN_SETTINGS.timeMinutes;
  const facingDeg = sunSettings?.facingDeg ?? DEFAULT_SUN_SETTINGS.facingDeg;
  const key = `${latitudeDeg}|${longitudeDeg}|${dateISO}|${timeMinutes}|${facingDeg}`;
  const hit = REAL_SUN_CACHE.get(key);
  if (hit) return hit;
  const computed = realSunShadow({ latitudeDeg, longitudeDeg, dateISO, timeMinutes, facingDeg });
  if (REAL_SUN_CACHE.size > 64) REAL_SUN_CACHE.clear();
  REAL_SUN_CACHE.set(key, computed);
  return computed;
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
  mode: RenderFinish2D,
  sunSettings?: Partial<ArchSunSettings>
): ComputedDepthGeometry {
  const profile = getElementArchProfile(kind, style);
  const tokens = getFinishTokens(mode);
  // NaN/Infinity guards: a corrupt saved size or scale must degrade to a
  // flat (t=0) profile instead of poisoning every SVG coordinate downstream.
  if (
    !Number.isFinite(widthPx) ||
    !Number.isFinite(heightPx) ||
    !Number.isFinite(pxPerInch) ||
    widthPx <= 0 ||
    heightPx <= 0 ||
    pxPerInch <= 0
  ) {
    return { profile, t: 0, sunFromLeft: true, returnDx: 0, soffitDy: 0,
      shadowDx: 0, shadowDy: 0, revealPx: 0, interiorCastPx: 0, aoPx: 0 };
  }
  // Flat atmospheric elements bail out early (no extrusion/shadow math).
  if (profile.defaultDepthInches <= 0 && !profile.castsShadow) {
    return { profile, t: 0, sunFromLeft: true, returnDx: 0, soffitDy: 0,
      shadowDx: 0, shadowDy: 0, revealPx: 0, interiorCastPx: 0, aoPx: 0 };
  }

  const clampedInput =
    typeof depthShadow === 'number' && Number.isFinite(depthShadow)
      ? Math.max(0, Math.min(100, depthShadow))
      : Math.min(100, Math.round(profile.defaultDepthInches * 2.6));

  if (clampedInput === 0) {
    return { profile, t: 0, sunFromLeft: true, returnDx: 0, soffitDy: 0, shadowDx: 0, shadowDy: 0, revealPx: 0, interiorCastPx: 0, aoPx: 0 };
  }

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
  const sunAngleDeg = clampSunAngle(sunSettings?.sunAngleDeg ?? tokens.sunAngleDeg);
  const shadowIntensity = clampShadowIntensity(sunSettings?.shadowIntensity ?? 1.0);
  const rad = (sunAngleDeg * Math.PI) / 180;
  const cosA = Math.cos(rad);
  const sinA = Math.sin(rad);

  const minDim = Math.min(widthPx, heightPx);
  const baseInches =
    profile.defaultDepthInches * (0.45 + 0.85 * t);

  const rawExtrudePx = baseInches * pxPerInch * 0.42;
  const maxReturnPx =
    profile.role === 'deep-cantilever'
      ? Math.min(minDim * 0.44, Math.max(18, 9 * pxPerInch))
      : Math.min(minDim * 0.28, Math.max(10.5, 4 * pxPerInch));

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
      profile.role === 'deep-cantilever' ? Math.max(28, Math.min(84, 34 * pxPerInch)) : Math.max(17, Math.min(48, 18 * pxPerInch)),
      baseInches * pxPerInch * 0.56 * profile.shadowMultiplier * shadowIntensity
    )
  );
  const clayBoost = mode === 'sketchup-clay' ? 1.02 : 1.0;

  // Real sun (default): shadow direction/length from true azimuth+altitude
  // for the city/date/time/facing — same vector that positions the Three.js
  // sun, so 2D and 3D shadows agree. Legacy fixed angle when switched off.
  const realSun =
    (sunSettings?.realSunEnabled ?? DEFAULT_SUN_SETTINGS.realSunEnabled)
      ? getCachedRealSun(sunSettings)
      : null;
  const sunFromLeft = realSun ? realSun.dxFactor >= 0 : cosA >= 0;
  const capPx = profile.role === 'deep-cantilever' ? Math.max(30, 15 * pxPerInch) : Math.max(22, 10 * pxPerInch);
  const shadowDx = !profile.castsShadow
    ? 0
    : realSun
      ? Math.max(-capPx, Math.min(capPx, rawShadowLen * realSun.dxFactor * clayBoost))
      : rawShadowLen * cosA * clayBoost;
  const shadowDy = !profile.castsShadow
    ? 0
    : realSun
      ? Math.max(1.2, Math.min(capPx, rawShadowLen * realSun.dyFactor * clayBoost))
      : rawShadowLen * sinA * clayBoost;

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
            baseInches * pxPerInch * 1.35 * (mode==='sketchup-clay'?1.35:1) * shadowIntensity *
            (realSun ? Math.max(0.35, Math.min(1.5, realSun.dyFactor)) : 1)
          )
        )
      : 0;

  const aoPx = Math.max(2.0, Math.min(12, 5.5 * pxPerInch * (0.5 + 0.5 * t) * Math.min(1.3, shadowIntensity)));

  return {
    profile,
    t,
    sunFromLeft,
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
  const f = (v: number) => (Number.isFinite(v) ? v : 0).toFixed(2);
  return `${f(x1)},${f(y1)} ${f(x2)},${f(y2)} ${f(x3)},${f(y3)} ${f(x4)},${f(y4)}`;
}
