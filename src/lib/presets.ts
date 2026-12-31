import { MaterialSwatchId } from './colors';
import { buildModernFourSideVillaPreset } from './presetFourSideVilla';
import { buildBoss10Preset, BOSS10_IDS, type Boss10Id } from './presetBoss10';
import { buildYousufAliPreset } from './presetYousufAli';
import { buildRef9SoffitClarity, buildRef9PerforatedKhalid, buildRef9Modern30, buildRef9CurvedBrick, buildRef9WatercolorArch, buildRef9CurvedWhite, buildRef9TerracottaGeo, buildRef9VectorGlass, buildRef9GreyTower } from './presetRef9';
import { buildRefFourSideStoneWood, buildRefWhiteGreySlab, buildRefClayCompound, buildRefWatercolorBrick, buildRefOptB23 } from './presetReferenceFour';
import {
  BuildingGeometryConfig,
  ElevationModel,
  ParapetStyle,
  WallFinish,
  computeElevationModel,
} from './elevation';
import {
  BalconyFrameStyle,
  BalconyRailingStyle,
  ElementKind,
  ElementStyle,
  FacadeElement,
  FacadeSide,
  WindowBorderStyle,
  clampElementPosition,
  createElementId,
  getElementDefinition,
} from './elements';

export type PresetId =
  | 'modern-30ft-duplex'
  | 'curved-oculus-villa'
  | 'arched-portal-residence'
  | 'contemporary-metal-screen-home'
  | 'modern-g2'
  | 'classic-g1'
  | 'contemporary-g2'
  | 'minimal-g1'
  | 'maroon-accent-g2'
  | 'glass-balcony-g2'
  | 'jaali-screen-g1'
  | 'stone-wood-luxury-g2'
  | 'warm-evening-g1'
  | 'slab-band-luxury-g3'
  | 'glass-tower-g4'
  | 'skyline-g5'
  | 'corner-villa-g1'
  | 'reel-g2-wood-slat'
  | 'contemporary-3d-villa'
  | 'sketchup-clay-modern-g2'
  | 'modern-4side-villa-g1'
  | 'ref-4side-stone-wood-g1'
  | 'ref-white-grey-slab-g1'
  | 'ref-clay-compound-g1'
  | 'ref-watercolor-brick-g1'
  | 'ref9-soffit-clarity-g1'
  | 'ref9-perforated-khalid-g2'
  | 'ref9-modern-30ft-g2'
  | 'ref9-curved-brick-g2'
  | 'ref9-watercolor-arch-g2'
  | 'ref9-curved-white-g2'
  | 'ref9-terracotta-geo-g1'
  | 'ref9-vector-glass-g1'
  | 'ref9-grey-tower-g1'
  | 'ref-opt-b-23ft-g1'
  | 'balcony-templates-g2'
  | 'yellow-frame-box-g3'
  | Boss10Id
  | 'yousuf-ali-corner-slant-g1';

export interface ElevationPresetMeta {
  id: PresetId;
  name: string;
  subtitle: string;
  upperFloors: number;
  parapetStyle: ParapetStyle;
  swatches: readonly [string, string];
  category?: 'Hero Presets' | 'Built-in presets';
}

export interface BuiltPresetElevation {
  sideWidthsFeet?: Record<FacadeSide, number>;
  activeSide?: FacadeSide;
  cornerSide?: 'left' | 'right';
  upperFloors: number;
  parapetStyle: ParapetStyle;
  floorColors: Record<number, string>;
  floorFinishes: Record<number, WallFinish>;
  /** Slab/recess engine geometry (v17.9): per-floor signed edges, penthouse slab. */
  buildingGeometry?: BuildingGeometryConfig;
  elements: FacadeElement[];
}

export const STARTER_PRESETS: readonly ElevationPresetMeta[] = [
  { id: 'modern-30ft-duplex', name: 'Modern 30ft Duplex', subtitle: 'Staircase glazing, L-frame & cascading planters', upperFloors: 2, parapetStyle: 'simple', swatches: ['#F3EFE6', '#3C424A'], category: 'Hero Presets' },
  { id: 'curved-oculus-villa', name: 'Curved RCC & Oculus Villa', subtitle: 'Curved C-frame, timber oculus & bi-fold shutters', upperFloors: 2, parapetStyle: 'simple', swatches: ['#EAE4D8', '#A8543C'], category: 'Hero Presets' },
  { id: 'arched-portal-residence', name: 'Arched Portal Residence', subtitle: 'Arched gate portal, stone pill-arch & wood soffits', upperFloors: 2, parapetStyle: 'simple', swatches: ['#F5F2EB', '#C5B8A2'], category: 'Hero Presets' },
  { id: 'contemporary-metal-screen-home', name: '30ft Box & Metal Screen', subtitle: 'Perforated screen, floating frame & driveway', upperFloors: 2, parapetStyle: 'horizontal-bands', swatches: ['#ECEAE4', '#3C424A'], category: 'Hero Presets' },
  {
    id: 'modern-g2',
    name: 'Modern G+2',
    subtitle: 'White & terracotta · fins · glass',
    upperFloors: 2,
    parapetStyle: 'layered-cornice',
    swatches: ['#F5EFE2', '#A84E38'],
  },
  {
    id: 'classic-g1',
    name: 'Classic G+1',
    subtitle: 'Cream · stone · MS steel',
    upperFloors: 1,
    parapetStyle: 'simple',
    swatches: ['#F1E7D2', '#6B4226'],
  },
  {
    id: 'contemporary-g2',
    name: 'Contemporary G+2',
    subtitle: 'Charcoal & wood · fluted · SS',
    upperFloors: 2,
    parapetStyle: 'horizontal-bands',
    swatches: ['#2E333B', '#6B4226'],
  },
  {
    id: 'minimal-g1',
    name: 'Minimal G+1',
    subtitle: 'Warm ivory · stone · glass',
    upperFloors: 1,
    parapetStyle: 'simple',
    swatches: ['#F5EFE2', '#C9BBA0'],
  },
  {
    id: 'maroon-accent-g2',
    name: 'Maroon Accent G+2',
    subtitle: 'White · maroon strip · 3-block',
    upperFloors: 2,
    parapetStyle: 'three-block',
    swatches: ['#F5EFE2', '#7A1F2B'],
  },
  {
    id: 'glass-balcony-g2',
    name: 'Glass Balcony G+2',
    subtitle: 'Glass balconies · stone · lights',
    upperFloors: 2,
    parapetStyle: 'horizontal-bands',
    swatches: ['#F5EFE2', '#C9BBA0'],
  },
  {
    id: 'jaali-screen-g1',
    name: 'Jaali Screen G+1',
    subtitle: 'White · wood cladding · jaali',
    upperFloors: 1,
    parapetStyle: 'simple',
    swatches: ['#F5EFE2', '#6B4226'],
  },
  {
    id: 'stone-wood-luxury-g2',
    name: 'Stone & Wood Luxury G+2',
    subtitle: 'Stone & wood · cove · cornice',
    upperFloors: 2,
    parapetStyle: 'layered-cornice',
    swatches: ['#C9BBA0', '#6B4226'],
  },
  {
    id: 'warm-evening-g1',
    name: 'Warm Evening G+1',
    subtitle: 'Greige · terracotta · planters',
    upperFloors: 1,
    parapetStyle: 'horizontal-bands',
    swatches: ['#CBBFA6', '#A84E38'],
  },
  {
    id: 'slab-band-luxury-g3',
    name: 'Slab Band Luxury G+3',
    subtitle: 'Slab bands · stone · wood · 3-block',
    upperFloors: 3,
    parapetStyle: 'three-block',
    swatches: ['#F5EFE2', '#6B4226'],
  },
  {
    id: 'glass-tower-g4',
    name: 'Glass Tower G+4',
    subtitle: 'Glass balconies · slots · drop wall',
    upperFloors: 4,
    parapetStyle: 'horizontal-bands',
    swatches: ['#F5EFE2', '#6B4226'],
  },
  {
    id: 'skyline-g5',
    name: 'Skyline G+5',
    subtitle: 'Staggered · stone & wood · cutout',
    upperFloors: 5,
    parapetStyle: 'cutout',
    swatches: ['#C9BBA0', '#6B4226'],
  },
  {
    id: 'corner-villa-g1',
    name: 'Corner Villa G+1',
    subtitle: 'Sloped canopy · wrap balcony · landscape',
    upperFloors: 1,
    parapetStyle: 'simple',
    swatches: ['#F5EFE2', '#C9973F'],
  },
  {
    id: 'sketchup-clay-modern-g2',
    name: 'SketchUp Clay Modern G+2 (Ref 1)',
    subtitle: 'Grey-white clay · tall vertical window grid · slat screen · layered slabs · compound wall & gate',
    upperFloors: 2,
    parapetStyle: 'simple',
    swatches: ['#FFFFFF', '#7E848E'],
  },
  {
    id: 'modern-4side-villa-g1',
    name: 'Modern 4-Side Villa G+1 (4-Side Sheet)',
    subtitle: 'Front \u00b7 Rear \u00b7 Right \u00b7 Left \u00b7 slate stone \u00b7 warm teak \u00b7 white C-frames \u00b7 solar',
    upperFloors: 1,
    parapetStyle: 'simple',
    swatches: ['#F6F4EE', '#5E6268'],
  },
  {
    id: 'contemporary-3d-villa',
    name: 'Contemporary Hand-Rendered Villa G+2 (Ref 2)',
    subtitle: 'ACP L-frame · irregular stone tower · warm teak · interlocking C-frames · recessed garage & planters',
    upperFloors: 2,
    parapetStyle: 'simple',
    swatches: ['#F2EFE9', '#4A4D52'],
  },
  {
    id: 'reel-g2-wood-slat',
    name: 'Modern G+1 Wood Slat Residence (Ref 3)',
    subtitle: '25 ft narrow · cantilevered C-frame · walnut louvers · charcoal tower · roof pergola',
    upperFloors: 1,
    parapetStyle: 'simple',
    swatches: ['#E8DFD1', '#9A6A42'],
  },
  { id:'ref-4side-stone-wood-g1', name:'Stone Wood Glass 4-Side G+1 (Ref)', subtitle:'Front Rear Right Left · stone · teak · glass balcony · external stair · solar', upperFloors:1, parapetStyle:'simple', swatches:['#F7F5F0','#A37249'] },
  { id:'ref-white-grey-slab-g1', name:'White Grey Slab Villa G+1 (Ref)', subtitle:'Layered white slabs · grey groove tower · dark windows · steps', upperFloors:1, parapetStyle:'simple', swatches:['#FFFFFF','#8E9299'] },
  { id:'ref-clay-compound-g1', name:'Clay Compound Gate G+1 (Ref)', subtitle:'SketchUp clay · recessed balconies · pergola fins · compound wall & gate', upperFloors:1, parapetStyle:'simple', swatches:['#FFFFFF','#A8AEB7'] },
  { id:'ref-watercolor-brick-g1', name:'Watercolor Brick Slat G+1 (Ref)', subtitle:'Dark brick · wood slats · jaali · black garage · trees', upperFloors:1, parapetStyle:'simple', swatches:['#D8D5CE','#24272B'] },
  { id:'ref9-soffit-clarity-g1', name:'Soffit Clarity Villa G+1 (Ref 1)', subtitle:'Visible soffit slabs · wood · stone tile · garage wing', upperFloors:1, parapetStyle:'simple', swatches:['#EFE6D4','#A9713F'] },
  { id:'ref9-perforated-khalid-g2', name:'Perforated Screen House G+2 (Ref 2)', subtitle:'Perforated metal screen · frame-box glass · slatted gate · car', upperFloors:2, parapetStyle:'simple', swatches:['#E8E8E6','#33383F'] },
  { id:'ref9-modern-30ft-g2', name:'Modern 30 Ft Planter G+2 (Ref 3)', subtitle:'Wood tower · hanging planters · double-height stair glass', upperFloors:2, parapetStyle:'simple', swatches:['#F7F3EA','#A9713F'] },
  { id:'ref9-curved-brick-g2', name:'Curved Brick Residence G+2 (Ref 4)', subtitle:'Rounded frames · exposed brick · timber shutters · round window', upperFloors:2, parapetStyle:'simple', swatches:['#E4D8C2','#B06A4A'] },
  { id:'ref9-watercolor-arch-g2', name:'Watercolor Arch Villa G+2 (Ref 5)', subtitle:'Arched soffit balcony · stone arch window · terrace tree', upperFloors:2, parapetStyle:'simple', swatches:['#F7F3EA','#B9A888'] },
  { id:'ref9-curved-white-g2', name:'Curved White Wood-Roof G+2 (Ref 6)', subtitle:'Rounded balcony · floating wood canopy · garage', upperFloors:2, parapetStyle:'simple', swatches:['#F7F3EA','#A9713F'] },
  { id:'ref9-terracotta-geo-g1', name:'Terracotta Geometric G+1 (Ref 7)', subtitle:'Terracotta jaali · geometric screen · palm planter', upperFloors:1, parapetStyle:'simple', swatches:['#E8E2D6','#B45A38'] },
  { id:'ref9-vector-glass-g1', name:'Vector Glass Villa G+1 (Ref 8)', subtitle:'Flat white masses · full glass balcony · black garage', upperFloors:1, parapetStyle:'simple', swatches:['#E9EDF0','#33383F'] },
  { id:'ref9-grey-tower-g1', name:'Grey Tower Slat Villa G+1 (Ref 9)', subtitle:'Tall stair-glazing tower · wood slats · glass balcony', upperFloors:1, parapetStyle:'simple', swatches:['#ECEEF0','#5E646C'] },
  { id:'balcony-templates-g2', name:'Balcony Templates G+2', subtitle:'Planter + pergola template balconies · glass · wood', upperFloors:2, parapetStyle:'simple', swatches:['#F4F1EA','#B5895E'], category:'Hero Presets' },
  { id:'yellow-frame-box-g3', name:'Yellow Frame-Box G+3 (Ref)', subtitle:'Cream · yellow frame balconies · blue glass · red louver · orange door', upperFloors:3, parapetStyle:'simple', swatches:['#F6E8D8','#F2B705'], category:'Hero Presets' },
  { id:'ref-opt-b-23ft-g1', name:'Opt B 23ft G+1 (Ref)', subtitle:'Stone GF · glass balcony · arched window · picket gate', upperFloors:1, parapetStyle:'simple', swatches:['#EFE9DA','#7A7D80'] },
  // v17.81 — 10 brand-new boss-grammar presets (Presets > New presets)
  { id:'boss-navy-groove-frame-g2', name:'Navy Groove Picture-Frame G+2', subtitle:'Navy groove balconies · X washers · checkered ramp', upperFloors:2, parapetStyle:'horizontal-bands', swatches:['#F6F1E7','#16233F'] },
  { id:'boss-ochre-voronoi-g1', name:'Ochre Voronoi Courtyard G+1', subtitle:'Ochre voronoi jali · twin-arch fascia · arched gate', upperFloors:1, parapetStyle:'decorative', swatches:['#F7F0DF','#C9973F'] },
  { id:'boss-twin-arch-ivory-g2', name:'Twin-Arch Ivory Villa G+2', subtitle:'Staggered twin-arch frames · circle pilasters · X washers', upperFloors:2, parapetStyle:'layered-cornice', swatches:['#F6F1E7','#8A5A38'] },
  { id:'boss-niche-rental-g3', name:'Niche-Bar Rental Repeat G+3', subtitle:'Shop GF · niche balconies · maroon groove tie', upperFloors:3, parapetStyle:'three-block', swatches:['#F3EDE0','#5E1F2E'] },
  { id:'boss-tpost-charcoal-g2', name:'T-Post Charcoal Glass G+2', subtitle:'T-post dark glass · charcoal groove · slit windows', upperFloors:2, parapetStyle:'horizontal-bands', swatches:['#E9E7E1','#33383F'] },
  { id:'boss-slotted-sage-g3', name:'Slotted Pier Sage Tower G+3', subtitle:'Slotted piers · sage groove · stair glazing tower', upperFloors:3, parapetStyle:'simple', swatches:['#F2F0E6','#7E8C6A'] },
  { id:'boss-crimson-framebox-g1', name:'Crimson Frame-Box G+1', subtitle:'Crimson frame balcony · jaali gate · circle pilaster', upperFloors:1, parapetStyle:'cutout', swatches:['#F6F1E7','#9E2B35'] },
  { id:'boss-mustard-jaali-g2', name:'Mustard Jaali Duplex G+2', subtitle:'Mustard voronoi · planter balcony · roof pergola', upperFloors:2, parapetStyle:'simple', swatches:['#F7F1E2','#C9973F'] },
  { id:'boss-terracotta-stepbox-g4', name:'Terracotta Step-Box G+4', subtitle:'Retail GF · alternating niche/T-post · terracotta groove', upperFloors:4, parapetStyle:'three-block', swatches:['#F4EEE2','#B55D45'] },
  { id:'boss-mono-circle-slot-g1', name:'Monochrome Circle & Slot G+1', subtitle:'Black-white · circle + slotted piers · sectional garage', upperFloors:1, parapetStyle:'horizontal-bands', swatches:['#FFFFFF','#23272E'] },
  { id:'yousuf-ali-corner-slant-g1', name:'Yousuf Ali Corner Slant G+1', subtitle:'33x30 corner · slant road SW · 2 shops R/S west · parking gate south · wrap balconies', upperFloors:1, parapetStyle:'layered-cornice', swatches:['#F6F1E7','#8A5A38'] },
] as const;

const REF_WIDTH_INCHES = 276; // 23'-0" architectural reference frontage

function snap6(value: number): number {
  return Math.round(value / 6) * 6;
}

interface PresetElementSpec {
  side?: FacadeSide;
  sharedCornerId?: string;
  kind: ElementKind;
  style?: ElementStyle;
  borderStyle?: WindowBorderStyle;
  railingStyle?: BalconyRailingStyle;
  frameStyle?: BalconyFrameStyle;
  divisions?: number;
  color: string;
  materialFinish?: MaterialSwatchId;
  depthShadow?: number;
  /** Design X (from left) at 23'-0" reference width, or 'full' for full-width strips */
  refX: number | 'full';
  /** Exact Y (bottom edge above GL) in inches */
  yInches: number;
  /** Design width at 23'-0" reference width, or 'full' for full-width strips */
  refWidth: number | 'full';
  heightInches: number;
}

/**
 * Converts a 23'-0" reference-width element spec into exact placed coordinates
 * for any active plot width without stretching doors/windows unnaturally on wide plots.
 */
function materializeSpec(
  spec: PresetElementSpec,
  model: ElevationModel
): FacadeElement {
  const def = getElementDefinition(spec.kind);
  const W = model.plotWidthInches;
  const widthScale = Math.min(1, W / REF_WIDTH_INCHES);

  let widthInches: number;
  let xInches: number;

  if (spec.refWidth === 'full' || spec.refX === 'full') {
    widthInches = Math.round(W);
    xInches = 0;
  } else {
    const rawW =
      widthScale < 1
        ? Math.max(def.minWidthInches, snap6(spec.refWidth * widthScale))
        : spec.refWidth;
    widthInches = Math.min(Math.round(W), Math.round(rawW));

    const refCenterX = spec.refX + spec.refWidth / 2;
    const scaledCenterX = (refCenterX / REF_WIDTH_INCHES) * W;
    xInches = snap6(scaledCenterX - widthInches / 2);
  }

  const heightInches = Math.min(
    spec.kind === 'roof-pergola-canopy' ||
      spec.kind === 'staircase-mumty-room' ||
      spec.kind === 'skylight' ||
      spec.kind === 'sloped-canopy-roof'
      ? model.parapetTopInches + 156
      : model.totalHeightInches,
    spec.heightInches
  );
  const clamped = clampElementPosition(
    xInches,
    spec.yInches,
    widthInches,
    heightInches,
    model,
    spec.kind
  );

  return {
    id: createElementId(),
    side: spec.side ?? 'front',
    ...(spec.sharedCornerId ? { sharedCornerId: spec.sharedCornerId } : {}),
    kind: spec.kind,
    ...(spec.style ? { style: spec.style } : {}),
    ...(spec.borderStyle ? { borderStyle: spec.borderStyle } : {}),
    ...(spec.railingStyle ? { railingStyle: spec.railingStyle } : {}),
    ...(spec.frameStyle ? { frameStyle: spec.frameStyle } : {}),
    ...(spec.divisions !== undefined ? { divisions: spec.divisions } : {}),
    ...(spec.materialFinish ? { materialFinish: spec.materialFinish } : {}),
    ...(spec.depthShadow !== undefined ? { depthShadow: spec.depthShadow } : {}),
    label: def.name,
    isCustomLabel: false,
    color: spec.color,
    xInches: clamped.xInches,
    yInches: clamped.yInches,
    widthInches,
    heightInches,
  };
}

/**
 * Scales a normalized design coordinate system (0..designSpan) proportionally
 * across any plot width so architectural composition & massing proportions
 * remain faithful at 23 ft, 30 ft, 36 ft, or 40 ft.
 */
function materializeProportional(
  specs: PresetElementSpec[],
  model: ElevationModel,
  designSpan: number
): FacadeElement[] {
  const W = model.plotWidthInches;
  return specs.map((s) => {
    const el = materializeSpec(s, model);
    if (s.refX === 'full' || s.refWidth === 'full') return el;
    const scaledX = Math.round((s.refX / designSpan) * W);
    const scaledW = Math.max(6, Math.round((s.refWidth / designSpan) * W));
    const clamped = clampElementPosition(
      scaledX,
      s.yInches,
      scaledW,
      el.heightInches,
      model,
      s.kind
    );
    return {
      ...el,
      xInches: clamped.xInches,
      yInches: clamped.yInches,
      widthInches: Math.min(W - clamped.xInches, scaledW),
    };
  });
}

interface PatternPresetConfig {
  upperFloors: number;
  parapetStyle: ParapetStyle;
  floorColors: string[];
  floorFinishes: WallFinish[];
  accent: string;
  slabBands: boolean;
  coveLights: boolean;
  groundCladding: string | null;
  upperCladding: string | null;
  alternate: boolean;
}

function buildPatternPreset(
  plotWidthFeet: number,
  config: PatternPresetConfig
): BuiltPresetElevation {
  const model = computeElevationModel(plotWidthFeet, config.upperFloors);
  const floors = model.floors;
  const specs: PresetElementSpec[] = [];
  const white = '#F5EFE2';

  if (config.slabBands) {
    for (const floor of floors) {
      specs.push({
        kind: 'horizontal-band',
        color: white,
        refX: 'full',
        yInches: floor.slabTopInches - 12,
        refWidth: 'full',
        heightInches: 12,
      });
    }
  }

  if (config.coveLights) {
    for (const floor of floors.slice(1)) {
      specs.push({
        kind: 'concealed-light',
        color: white,
        refX: 'full',
        yInches: floor.slabTopInches - 15,
        refWidth: 'full',
        heightInches: 3,
      });
    }
  }

  if (config.groundCladding) {
    specs.push({
      kind: 'cladding-panel',
      color: config.groundCladding,
      refX: 18,
      yInches: floors[0].floorLevelInches,
      refWidth: 84,
      heightInches: 114,
    });
  }

  const gf = floors[0].floorLevelInches;
  specs.push(
    {
      kind: 'plinth-steps',
      color: '#E5E0D5',
      refX: 24,
      yInches: 0,
      refWidth: 60,
      heightInches: 18,
    },
    {
      kind: 'door',
      style: 'pivot',
      color: config.accent,
      refX: 30,
      yInches: gf,
      refWidth: 54,
      heightInches: 96,
    },
    {
      kind: 'wall-light',
      color: '#3B3F44',
      refX: 96,
      yInches: gf + 66,
      refWidth: 12,
      heightInches: 12,
    },
    {
      kind: 'window',
      style: 'sliding-3',
      borderStyle: 'projecting',
      color: '#3B3F44',
      refX: 150,
      yInches: gf + 36,
      refWidth: 96,
      heightInches: 54,
    },
    {
      kind: 'planter-box',
      color: config.accent,
      refX: 156,
      yInches: gf,
      refWidth: 84,
      heightInches: 30,
    }
  );

  for (let i = 1; i <= config.upperFloors; i++) {
    const fy = floors[i].floorLevelInches;
    const leftSide = !config.alternate || i % 2 === 1;
    const balconyX = leftSide ? 18 : 138;
    const windowX = leftSide ? 180 : 24;
    const finX = leftSide ? 132 : 120;

    if (config.upperCladding) {
      specs.push({
        kind: 'cladding-panel',
        color: config.upperCladding,
        refX: windowX - 12,
        yInches: fy,
        refWidth: 84,
        heightInches: 114,
      });
    }

    specs.push(
      {
        kind: 'balcony',
        railingStyle: 'glass',
        frameStyle: 'recessed',
        color: white,
        refX: balconyX,
        yInches: fy,
        refWidth: 108,
        heightInches: 114,
      },
      {
        kind: 'door',
        style: 'glass-slider',
        color: '#3B3F44',
        refX: balconyX + 18,
        yInches: fy,
        refWidth: 72,
        heightInches: 90,
      },
      {
        kind: 'balcony-ceiling-light',
        color: white,
        refX: balconyX + 48,
        yInches: fy + 102,
        refWidth: 12,
        heightInches: 6,
      },
      {
        kind: 'vertical-fin',
        color: config.accent,
        refX: finX,
        yInches: fy,
        refWidth: 12,
        heightInches: 114,
      },
      {
        kind: 'window',
        style: 'sliding-2',
        borderStyle: 'minimal',
        color: '#3B3F44',
        refX: windowX,
        yInches: fy + 36,
        refWidth: 60,
        heightInches: 54,
      }
    );
  }

  const floorColors: Record<number, string> = {};
  config.floorColors.forEach((c, i) => {
    floorColors[i] = c;
  });
  const floorFinishes: Record<number, WallFinish> = {};
  config.floorFinishes.forEach((f, i) => {
    floorFinishes[i] = f;
  });

  return {
    upperFloors: config.upperFloors,
    parapetStyle: config.parapetStyle,
    floorColors,
    floorFinishes,
    elements: specs.map((s) => materializeSpec(s, model)),
  };
}

/**
 * Builds a complete starter elevation (floors, wall colours, finishes, parapet style,
 * and placed architectural elements) adapted cleanly to the current plot width.
 */
export function buildStarterPreset(
  presetId: PresetId,
  plotWidthFeet: number
): BuiltPresetElevation {
  // Phase 5 flagship presets: hero elements, X scaled to current front width.
  const heroModel = computeElevationModel(plotWidthFeet, 2);
  const baseW = Math.max(18, plotWidthFeet) * 12;
  const fx = (frac: number) => Math.round(baseW * frac);
  const fw = (frac: number) => Math.max(12, Math.round(baseW * frac));
  const mk = (
    kind: ElementKind,
    xInches: number,
    yInches: number,
    widthInches: number,
    heightInches: number,
    extra: Partial<FacadeElement> = {}
  ): FacadeElement => {
    const def = getElementDefinition(kind);
    const w = Math.max(def.minWidthInches, Math.round(widthInches));
    const h = Math.max(def.minHeightInches, Math.round(heightInches));
    const clamped = clampElementPosition(Math.round(xInches), Math.round(yInches), w, h, heroModel, kind);
    return {
      ...extra,
      id: createElementId(),
      kind,
      side: 'front',
      label: def.name,
      isCustomLabel: false,
      color: extra.color ?? '#FFFFFF',
      xInches: clamped.xInches,
      yInches: clamped.yInches,
      widthInches: w,
      heightInches: h,
    };
  };

  if (presetId === 'modern-30ft-duplex') {
    return {
      upperFloors: 2,
      parapetStyle: 'simple',
      floorColors: { 0: '#F4F1EA', 1: '#F4F1EA', 2: '#EFECE4' },
      floorFinishes: { 0: 'smooth', 1: 'smooth', 2: 'cement' },
      elements: [
        mk('hpl-wood-plank-wall', fx(0.36), 18, fw(0.18), 120, { color: '#A67B52' }),
        mk('flush-grooved-door', fx(0.45), 18, fw(0.11), 88, { color: '#855231', recessDepthInches: 12 }),
        mk('vertical-bar-compound-gate', fx(0.44), 0, fw(0.12), 78, { color: '#2F343B', divisions: 1 }),
        mk('perspective-driveway-apron', fx(0.02), 0, fw(0.40), 74, { color: '#E8E5DE' }),
        mk('compound-wall-panel', fx(0.58), 0, fw(0.40), 66, { color: '#454B54' }),
        mk('wood-slat-slit-screen', fx(0.06), 144, fw(0.18), 246, { color: '#9C724A' }),
        mk('cascading-balcony-planter', fx(0.02), 144, fw(0.38), 38, { color: '#B5895E' }),
        mk('cascading-balcony-planter', fx(0.02), 270, fw(0.38), 38, { color: '#B5895E' }),
        mk('staircase-interior-glazing', fx(0.58), 18, fw(0.34), 240, { color: '#2E343B', divisions: 3, recessDepthInches: 12 }),
        mk('balcony-glass-slider', fx(0.48), 276, fw(0.44), 96, { color: '#2E343B', divisions: 3, recessDepthInches: 24 }),
        mk('cascading-balcony-planter', fx(0.60), 272, fw(0.32), 34, { color: '#C5BBA9' }),
        mk('interlocking-l-frame-band', fx(0.40), 140, fw(0.56), 252, { color: '#3B414A', depthShadow: 80 }),
      ],
    };
  }
  if (presetId === 'curved-oculus-villa') {
    return {
      upperFloors: 2,
      parapetStyle: 'simple',
      floorColors: { 0: '#F2EDE2', 1: '#F2EDE2', 2: '#EFEAE0' },
      floorFinishes: { 0: 'cement', 1: 'smooth', 2: 'smooth' },
      elements: [
        mk('exposed-brick-panel', fx(0.02), 0, fw(0.15), 110, { color: '#A8543C' }),
        mk('house-number-plaque', fx(0.04), 56, fw(0.11), 22, { color: '#2B2620' }),
        mk('ms-wood-sliding-gate', fx(0.18), 0, fw(0.48), 78, { color: '#3B3F44' }),
        mk('compound-wall-panel', fx(0.68), 0, fw(0.30), 72, { color: '#E8E1D4' }),
        mk('balcony-glass-slider', fx(0.14), 156, fw(0.38), 96, { color: '#2F343A', divisions: 3, recessDepthInches: 18 }),
        mk('timber-oculus-slat-screen', fx(0.54), 152, fw(0.34), 102, { color: '#A56C3B' }),
        mk('cascading-balcony-planter', fx(0.14), 146, fw(0.36), 30, { color: '#CBBFA9' }),
        mk('curved-rcc-c-frame', fx(0.06), 138, fw(0.86), 126, { color: '#EAE4D8', depthShadow: 85 }),
        mk('exposed-brick-panel', fx(0.06), 270, fw(0.38), 114, { color: '#A8543C' }),
        mk('angled-bifold-shutters', fx(0.46), 278, fw(0.42), 96, { color: '#8B5A33', divisions: 4 }),
        mk('curved-rcc-c-frame', fx(0.42), 266, fw(0.50), 128, { color: '#EAE4D8', depthShadow: 80 }),
        mk('roof-pergola-canopy', fx(0.08), 396, fw(0.38), 42, { color: '#3B3F44' }),
      ],
    };
  }
  if (presetId === 'arched-portal-residence') {
    return {
      upperFloors: 2,
      parapetStyle: 'simple',
      floorColors: { 0: '#F6F3EC', 1: '#F6F3EC', 2: '#F6F3EC' },
      floorFinishes: { 0: 'smooth', 1: 'smooth', 2: 'smooth' },
      elements: [
        mk('compound-wall-panel', fx(0.02), 0, fw(0.34), 86, { color: '#F5F2EB' }),
        mk('terracotta-panel', fx(0.08), 14, fw(0.22), 54, { color: '#C99B72' }),
        mk('arched-portal-compound-gate', fx(0.38), 0, fw(0.60), 96, { color: '#F5F2EB' }),
        mk('pill-arch-stone-window', fx(0.08), 148, fw(0.22), 116, { color: '#C5B8A2' }),
        mk('balcony-glass-slider', fx(0.38), 160, fw(0.48), 88, { color: '#2F343B', divisions: 4, recessDepthInches: 24 }),
        mk('cascading-balcony-planter', fx(0.36), 150, fw(0.52), 34, { color: '#C29A6D' }),
        mk('arched-soffit-balcony', fx(0.32), 142, fw(0.60), 120, { color: '#F5F2EB', depthShadow: 75 }),
        mk('balcony-glass-slider', fx(0.22), 278, fw(0.42), 84, { color: '#2F343B', divisions: 2, recessDepthInches: 24 }),
        mk('curved-rcc-c-frame', fx(0.16), 270, fw(0.72), 116, { color: '#F5F2EB', depthShadow: 70 }),
        mk('neem-tree', fx(0.58), 286, fw(0.28), 108, { color: '#6E8E64' }),
      ],
    };
  }
  if (presetId === 'contemporary-metal-screen-home') {
    return {
      upperFloors: 2,
      parapetStyle: 'horizontal-bands',
      floorColors: { 0: '#ECEAE4', 1: '#E8E5DD', 2: '#DFDCD3' },
      floorFinishes: { 0: 'cement', 1: 'cement', 2: 'cement' },
      elements: [
        mk('vertical-bar-compound-gate', fx(0.08), 0, fw(0.38), 82, { color: '#2F343B', divisions: 2 }),
        mk('vertical-bar-compound-gate', fx(0.47), 0, fw(0.10), 82, { color: '#2F343B', divisions: 1 }),
        mk('house-number-plaque', fx(0.59), 54, fw(0.08), 20, { color: '#1F242B' }),
        mk('perspective-driveway-apron', fx(0.62), 0, fw(0.36), 72, { color: '#E8E5DE' }),
        mk('perforated-metal-screen', fx(0.10), 146, fw(0.34), 146, { color: '#3C424A', depthShadow: 60 }),
        mk('balcony-glass-slider', fx(0.56), 160, fw(0.32), 96, { color: '#2E343B', divisions: 3, recessDepthInches: 30 }),
        mk('frameless-glass-railing', fx(0.52), 154, fw(0.38), 40, { color: '#383C42' }),
        mk('interlocking-l-frame-band', fx(0.46), 142, fw(0.48), 150, { color: '#454C55', depthShadow: 85 }),
        mk('balcony-glass-slider', fx(0.52), 296, fw(0.34), 84, { color: '#3C424A', divisions: 2, recessDepthInches: 12 }),
        mk('frameless-glass-railing', fx(0.48), 294, fw(0.42), 36, { color: '#383C42' }),
      ],
    };
  }

  if ((BOSS10_IDS as readonly string[]).includes(presetId)) {
    return buildBoss10Preset(presetId as Boss10Id, plotWidthFeet);
  }
  if (presetId === 'yousuf-ali-corner-slant-g1') {
    return buildYousufAliPreset();
  }
  if (presetId === 'yellow-frame-box-g3') {
    const model3 = computeElevationModel(plotWidthFeet, 3);
    const mk3 = (kind: ElementKind, x: number, y: number, w: number, h: number, extra: Partial<FacadeElement> = {}): FacadeElement => {
      const def = getElementDefinition(kind);
      const ww = Math.max(def.minWidthInches, Math.round(w));
      const hh = Math.max(def.minHeightInches, Math.round(h));
      const c = clampElementPosition(Math.round(x), Math.round(y), ww, hh, model3, kind);
      return { ...extra, id: createElementId(), kind, side: 'front', label: def.name, isCustomLabel: false, color: extra.color ?? '#FFFFFF', xInches: c.xInches, yInches: c.yInches, widthInches: ww, heightInches: hh };
    };
    const cream = '#F6E8D8', yellow = '#F2B705', blue = '#B9D6E8', wood = '#A85B24', black = '#15181C';
    const els: FacadeElement[] = [];
    // GF orange double door, steps, planters, paving
    els.push(mk3('paving-apron', fx(0.02), 0, fw(0.96), 18, { color: '#D8DDE2' }));
    els.push(mk3('plinth-steps', fx(0.17), 0, fw(0.24), 18, { color: '#2B2F36' }));
    els.push(mk3('door', fx(0.16), 18, fw(0.26), 96, { color: '#D96C1E', style: 'double', divisions: 2 }));
    els.push(mk3('planter-box', fx(0.03), 0, fw(0.13), 30, { color: '#EDEFF1' }));
    els.push(mk3('planter-box', fx(0.84), 0, fw(0.13), 30, { color: '#EDEFF1' }));
    const floorsY = [144, 270, 396];
    floorsY.forEach((fy, i) => {
      // white slab band
      els.push(mk3('horizontal-band', 0, fy - 6, baseW, 6, { color: '#FFFFFF' }));
      if (i === 1) {
        // 2F red louver + recessed balcony, no yellow frame
        els.push(mk3('horizontal-slat-panel', fx(0.02), fy + 30, fw(0.16), 72, { color: '#B5122E' }));
        els.push(mk3('tpl-balcony-recessed-niche', fx(0.19), fy, fw(0.38), 120, { color: cream, divisions: 2, railingStyle: 'glass', recessDepthInches: 48 }));
      } else {
        // 1F + 3F blue cladding strip + yellow frame-box
        els.push(mk3('cladding-panel', fx(0.06), fy, fw(0.13), 120, { color: blue }));
        els.push(mk3('tpl-balcony-recessed-niche', fx(0.19), fy, fw(0.38), 120, { color: cream, divisions: 2, railingStyle: 'glass', recessDepthInches: 48 }));
        els.push(mk3('horizontal-band', fx(0.19), fy + 108, fw(0.38), 12, { color: yellow }));
        els.push(mk3('horizontal-band', fx(0.19), fy, fw(0.38), 12, { color: yellow }));
        els.push(mk3('vertical-fin', fx(0.19), fy, 12, 120, { color: yellow }));
        els.push(mk3('vertical-fin', fx(0.57) - 12, fy, 12, 120, { color: yellow }));
      }
      // plain back wall + wood door, blue glass rail in front
      els.push(mk3('cladding-panel', fx(0.23), fy + 42, fw(0.30), 66, { color: '#EFE9E2' }));
      els.push(mk3('door', fx(0.38), fy + 42, fw(0.13), 60, { color: wood, style: 'standard' }));
      els.push(mk3('frameless-glass-railing', fx(0.21), fy + 6, fw(0.34), 36, { color: blue }));
      // black window, blue curtains
      els.push(mk3('window', fx(0.68), fy + 42, fw(0.18), 54, { color: black, divisions: 2, borderStyle: 'contrasting' }));
    });
    // parapet grey band, white lines, vertical stripes, yellow block
    els.push(mk3('horizontal-band', 0, 516, baseW, 6, { color: '#FFFFFF' }));
    els.push(mk3('cladding-panel', fx(0.06), 522, fw(0.88), 39, { color: '#7C8794' }));
    els.push(mk3('horizontal-band', fx(0.10), 550, fw(0.28), 3, { color: '#FFFFFF' }));
    els.push(mk3('horizontal-band', fx(0.10), 541, fw(0.28), 3, { color: '#FFFFFF' }));
    els.push(mk3('horizontal-band', fx(0.10), 532, fw(0.28), 3, { color: '#FFFFFF' }));
    els.push(mk3('parallel-strips', fx(0.68), 522, fw(0.07), 39, { color: '#3B414A' }));
    els.push(mk3('cladding-panel', fx(0.76), 522, fw(0.18), 39, { color: yellow }));
    return {
      upperFloors: 3,
      parapetStyle: 'simple',
      floorColors: { 0: cream, 1: cream, 2: cream, 3: cream },
      floorFinishes: { 0: 'smooth', 1: 'smooth', 2: 'smooth', 3: 'smooth' },
      elements: els,
    };
  }

  if (presetId === 'balcony-templates-g2') {
    return {
      upperFloors: 2,
      parapetStyle: 'simple',
      floorColors: { 0: '#F4F1EA', 1: '#F4F1EA', 2: '#EFECE4' },
      floorFinishes: { 0: 'smooth', 1: 'smooth', 2: 'cement' },
      elements: [
        mk('ms-wood-sliding-gate', fx(0.06), 0, fw(0.42), 78, { color: '#3B3F44' }),
        mk('compound-wall-panel', fx(0.52), 0, fw(0.44), 66, { color: '#E8E1D4' }),
        mk('flush-grooved-door', fx(0.62), 18, fw(0.14), 88, { color: '#855231', recessDepthInches: 12 }),
        mk('window', fx(0.08), 54, fw(0.2), 60, { color: '#F5EFE2', divisions: 2 }),
        mk('tpl-balcony-planter', fx(0.04), 138, fw(0.52), 120, { color: '#F4F1EA', divisions: 3, railingStyle: 'glass', recessDepthInches: 48 }),
        mk('tpl-balcony-pergola', fx(0.58), 138, fw(0.4), 126, { color: '#F4F1EA', divisions: 3, railingStyle: 'glass', recessDepthInches: 48 }),
        mk('tpl-balcony-glass-rail', fx(0.16), 266, fw(0.56), 120, { color: '#F4F1EA', divisions: 4, railingStyle: 'glass', recessDepthInches: 48 }),
        mk('cascading-balcony-planter', fx(0.76), 272, fw(0.2), 34, { color: '#B5895E' }),
      ],
    };
  }

  switch (presetId) {
    case 'modern-g2': {
      const model = computeElevationModel(plotWidthFeet, 2);
      const gf = model.floors[0].floorLevelInches;
      const f1 = model.floors[1].floorLevelInches;
      const f2 = model.floors[2].floorLevelInches;

      const specs: PresetElementSpec[] = [
        { kind: 'plinth-steps', color: '#F5EFE2', refX: 24, yInches: 0, refWidth: 60, heightInches: 18 },
        { kind: 'door', style: 'pivot', color: '#3B3F44', refX: 24, yInches: gf, refWidth: 60, heightInches: 102 },
        { kind: 'window', style: 'sliding-2', borderStyle: 'projecting', color: '#F5EFE2', refX: 114, yInches: gf + 36, refWidth: 60, heightInches: 54 },
        { kind: 'window', style: 'sliding-2', borderStyle: 'projecting', color: '#F5EFE2', refX: 192, yInches: gf + 36, refWidth: 60, heightInches: 54 },
        { kind: 'balcony', railingStyle: 'glass', frameStyle: 'thick', color: '#F5EFE2', refX: 18, yInches: f1, refWidth: 84, heightInches: 120 },
        { kind: 'vertical-fin', color: '#B55D45', refX: 120, yInches: f1, refWidth: 12, heightInches: 120 },
        { kind: 'vertical-fin', color: '#B55D45', refX: 138, yInches: f1, refWidth: 12, heightInches: 120 },
        { kind: 'window', style: 'sliding-2', borderStyle: 'projecting', color: '#3B3F44', refX: 180, yInches: f1 + 36, refWidth: 72, heightInches: 54 },
        { kind: 'balcony', railingStyle: 'glass', frameStyle: 'thick', color: '#F5EFE2', refX: 18, yInches: f2, refWidth: 84, heightInches: 120 },
        { kind: 'vertical-fin', color: '#B55D45', refX: 120, yInches: f2, refWidth: 12, heightInches: 120 },
        { kind: 'vertical-fin', color: '#B55D45', refX: 138, yInches: f2, refWidth: 12, heightInches: 120 },
        { kind: 'window', style: 'sliding-2', borderStyle: 'projecting', color: '#3B3F44', refX: 180, yInches: f2 + 36, refWidth: 72, heightInches: 54 },
      ];

      return {
        upperFloors: 2,
        parapetStyle: 'layered-cornice',
        floorColors: { 0: '#A84E38', 1: '#F5EFE2', 2: '#F5EFE2' },
        floorFinishes: { 0: 'smooth', 1: 'smooth', 2: 'smooth' },
        elements: specs.map((s) => materializeSpec(s, model)),
      };
    }

    case 'classic-g1': {
      const model = computeElevationModel(plotWidthFeet, 1);
      const gf = model.floors[0].floorLevelInches;
      const f1 = model.floors[1].floorLevelInches;

      const specs: PresetElementSpec[] = [
        { kind: 'plinth-steps', color: '#F4EFE4', refX: 102, yInches: 0, refWidth: 72, heightInches: 18 },
        { kind: 'door', style: 'double', color: '#7A5135', refX: 108, yInches: gf, refWidth: 60, heightInches: 96 },
        { kind: 'window', style: 'french-casement', borderStyle: 'thick', color: '#F5EFE2', refX: 24, yInches: gf + 30, refWidth: 54, heightInches: 60 },
        { kind: 'window', style: 'french-casement', borderStyle: 'thick', color: '#F5EFE2', refX: 198, yInches: gf + 30, refWidth: 54, heightInches: 60 },
        { kind: 'balcony', railingStyle: 'ms-steel', frameStyle: 'double-layer', color: '#F5EFE2', refX: 96, yInches: f1, refWidth: 84, heightInches: 120 },
        { kind: 'window', style: 'arch', borderStyle: 'thick', color: '#F5EFE2', refX: 24, yInches: f1 + 30, refWidth: 54, heightInches: 66 },
        { kind: 'window', style: 'arch', borderStyle: 'thick', color: '#F5EFE2', refX: 198, yInches: f1 + 30, refWidth: 54, heightInches: 66 },
      ];

      return {
        upperFloors: 1,
        parapetStyle: 'simple',
        floorColors: { 0: '#F1E7D2', 1: '#F1E7D2' },
        floorFinishes: { 0: 'stone', 1: 'smooth' },
        elements: specs.map((s) => materializeSpec(s, model)),
      };
    }

    case 'contemporary-g2': {
      const model = computeElevationModel(plotWidthFeet, 2);
      const gf = model.floors[0].floorLevelInches;
      const f1 = model.floors[1].floorLevelInches;
      const f2 = model.floors[2].floorLevelInches;

      const specs: PresetElementSpec[] = [
        { kind: 'horizontal-band', color: '#F5EFE2', refX: 'full', yInches: model.floors[0].slabTopInches - 12, refWidth: 'full', heightInches: 12 },
        { kind: 'horizontal-band', color: '#F5EFE2', refX: 'full', yInches: model.floors[1].slabTopInches - 12, refWidth: 'full', heightInches: 12 },
        { kind: 'horizontal-band', color: '#F5EFE2', refX: 'full', yInches: model.floors[2].slabTopInches - 12, refWidth: 'full', heightInches: 12 },
        { kind: 'door', style: 'pivot', color: '#7A5135', refX: 24, yInches: gf, refWidth: 54, heightInches: 96 },
        { kind: 'window', style: 'standard', borderStyle: 'contrasting', color: '#F5EFE2', refX: 102, yInches: gf + 36, refWidth: 48, heightInches: 54 },
        { kind: 'window', style: 'sliding-3', borderStyle: 'contrasting', color: '#F5EFE2', refX: 168, yInches: gf + 36, refWidth: 84, heightInches: 54 },
        { kind: 'window', style: 'sliding-2', borderStyle: 'contrasting', color: '#3B3F44', refX: 24, yInches: f1 + 36, refWidth: 66, heightInches: 54 },
        { kind: 'balcony', railingStyle: 'ss', frameStyle: 'recessed', color: '#3B3F44', refX: 156, yInches: f1, refWidth: 96, heightInches: 114 },
        { kind: 'balcony', railingStyle: 'ss', frameStyle: 'recessed', color: '#7A5135', refX: 24, yInches: f2, refWidth: 96, heightInches: 114 },
        { kind: 'window', style: 'sliding-3', borderStyle: 'contrasting', color: '#F5EFE2', refX: 168, yInches: f2 + 36, refWidth: 84, heightInches: 54 },
      ];

      return {
        upperFloors: 2,
        parapetStyle: 'horizontal-bands',
        floorColors: { 0: '#2E333B', 1: '#6B4226', 2: '#2E333B' },
        floorFinishes: { 0: 'fluted', 1: 'fluted', 2: 'smooth' },
        elements: specs.map((s) => materializeSpec(s, model)),
      };
    }

    case 'minimal-g1': {
      const model = computeElevationModel(plotWidthFeet, 1);
      const gf = model.floors[0].floorLevelInches;
      const f1 = model.floors[1].floorLevelInches;

      const specs: PresetElementSpec[] = [
        { kind: 'door', style: 'standard', color: '#F5EFE2', refX: 30, yInches: gf, refWidth: 36, heightInches: 84 },
        { kind: 'window', style: 'sliding-2', borderStyle: 'minimal', color: '#F5EFE2', refX: 96, yInches: gf + 36, refWidth: 60, heightInches: 54 },
        { kind: 'window', style: 'sliding-2', borderStyle: 'minimal', color: '#F5EFE2', refX: 186, yInches: gf + 36, refWidth: 60, heightInches: 54 },
        { kind: 'window', style: 'sliding-2', borderStyle: 'minimal', color: '#F5EFE2', refX: 30, yInches: f1 + 36, refWidth: 60, heightInches: 54 },
        { kind: 'balcony', railingStyle: 'glass', frameStyle: 'thin', color: '#F5EFE2', refX: 126, yInches: f1, refWidth: 120, heightInches: 120 },
      ];

      return {
        upperFloors: 1,
        parapetStyle: 'simple',
        floorColors: { 0: '#F5EFE2', 1: '#F5EFE2' },
        floorFinishes: { 0: 'smooth', 1: 'smooth' },
        elements: specs.map((s) => materializeSpec(s, model)),
      };
    }

    case 'maroon-accent-g2': {
      const model = computeElevationModel(plotWidthFeet, 2);
      const gf = model.floors[0].floorLevelInches;
      const f1 = model.floors[1].floorLevelInches;
      const f2 = model.floors[2].floorLevelInches;
      const upperSpanHeight = model.floors[2].ceilingLevelInches - f1;

      const specs: PresetElementSpec[] = [
        { kind: 'plinth-steps', color: '#E9E0CF', refX: 36, yInches: 0, refWidth: 66, heightInches: 18 },
        { kind: 'door', style: 'pivot', color: '#3B3F44', refX: 42, yInches: gf, refWidth: 54, heightInches: 96 },
        { kind: 'wall-light', color: '#3B3F44', refX: 108, yInches: gf + 66, refWidth: 12, heightInches: 12 },
        { kind: 'window', style: 'sliding-3', borderStyle: 'projecting', color: '#3B3F44', refX: 162, yInches: gf + 36, refWidth: 84, heightInches: 54 },
        { kind: 'balcony', railingStyle: 'glass', frameStyle: 'recessed', color: '#F5EFE2', refX: 18, yInches: f1, refWidth: 102, heightInches: 120 },
        { kind: 'door', style: 'glass-slider', color: '#3B3F44', refX: 33, yInches: f1, refWidth: 72, heightInches: 90 },
        { kind: 'window', style: 'sliding-3', borderStyle: 'projecting', color: '#3B3F44', refX: 162, yInches: f1 + 36, refWidth: 84, heightInches: 54 },
        { kind: 'balcony', railingStyle: 'glass', frameStyle: 'recessed', color: '#F5EFE2', refX: 18, yInches: f2, refWidth: 102, heightInches: 120 },
        { kind: 'door', style: 'glass-slider', color: '#3B3F44', refX: 33, yInches: f2, refWidth: 72, heightInches: 90 },
        { kind: 'window', style: 'sliding-3', borderStyle: 'projecting', color: '#3B3F44', refX: 162, yInches: f2 + 36, refWidth: 84, heightInches: 54 },
        { kind: 'slotted-accent-strip', color: '#7A1F2B', refX: 126, yInches: f1, refWidth: 18, heightInches: upperSpanHeight },
      ];

      return {
        upperFloors: 2,
        parapetStyle: 'three-block',
        floorColors: { 0: '#F5EFE2', 1: '#F5EFE2', 2: '#F5EFE2' },
        floorFinishes: { 0: 'smooth', 1: 'smooth', 2: 'smooth' },
        elements: specs.map((s) => materializeSpec(s, model)),
      };
    }

    case 'glass-balcony-g2': {
      const model = computeElevationModel(plotWidthFeet, 2);
      const gf = model.floors[0].floorLevelInches;
      const f1 = model.floors[1].floorLevelInches;
      const f2 = model.floors[2].floorLevelInches;
      const upperSpanHeight = model.floors[2].ceilingLevelInches - f1;

      const specs: PresetElementSpec[] = [
        { kind: 'cladding-panel', color: '#CFC8BC', refX: 192, yInches: f1, refWidth: 72, heightInches: upperSpanHeight },
        { kind: 'plinth-steps', color: '#E5E0D5', refX: 30, yInches: 0, refWidth: 66, heightInches: 18 },
        { kind: 'door', style: 'pivot', color: '#5C4332', refX: 36, yInches: gf, refWidth: 54, heightInches: 96 },
        { kind: 'wall-light', color: '#3B3F44', refX: 18, yInches: gf + 66, refWidth: 12, heightInches: 12 },
        { kind: 'wall-light', color: '#3B3F44', refX: 96, yInches: gf + 66, refWidth: 12, heightInches: 12 },
        { kind: 'window', style: 'sliding-3', borderStyle: 'minimal', color: '#3B3F44', refX: 150, yInches: gf + 36, refWidth: 96, heightInches: 54 },
        { kind: 'balcony', railingStyle: 'glass', frameStyle: 'recessed', color: '#F5EFE2', refX: 18, yInches: f1, refWidth: 138, heightInches: 120 },
        { kind: 'door', style: 'glass-slider', color: '#3B3F44', refX: 45, yInches: f1, refWidth: 84, heightInches: 90 },
        { kind: 'up-down-light', color: '#3B3F44', refX: 168, yInches: f1 + 54, refWidth: 12, heightInches: 18 },
        { kind: 'window', style: 'sliding-2', borderStyle: 'minimal', color: '#3B3F44', refX: 204, yInches: f1 + 36, refWidth: 48, heightInches: 54 },
        { kind: 'balcony', railingStyle: 'glass', frameStyle: 'recessed', color: '#F5EFE2', refX: 18, yInches: f2, refWidth: 138, heightInches: 120 },
        { kind: 'door', style: 'glass-slider', color: '#3B3F44', refX: 45, yInches: f2, refWidth: 84, heightInches: 90 },
        { kind: 'up-down-light', color: '#3B3F44', refX: 168, yInches: f2 + 54, refWidth: 12, heightInches: 18 },
        { kind: 'window', style: 'sliding-2', borderStyle: 'minimal', color: '#3B3F44', refX: 204, yInches: f2 + 36, refWidth: 48, heightInches: 54 },
      ];

      return {
        upperFloors: 2,
        parapetStyle: 'horizontal-bands',
        floorColors: { 0: '#CFC2AA', 1: '#F5EFE2', 2: '#F5EFE2' },
        floorFinishes: { 0: 'stone', 1: 'smooth', 2: 'smooth' },
        elements: specs.map((s) => materializeSpec(s, model)),
      };
    }

    case 'jaali-screen-g1': {
      const model = computeElevationModel(plotWidthFeet, 1);
      const gf = model.floors[0].floorLevelInches;
      const f1 = model.floors[1].floorLevelInches;

      const specs: PresetElementSpec[] = [
        { kind: 'cladding-panel', color: '#8B5A3C', refX: 18, yInches: gf, refWidth: 84, heightInches: 120 },
        { kind: 'cladding-panel', color: '#8B5A3C', refX: 186, yInches: f1, refWidth: 72, heightInches: 120 },
        { kind: 'plinth-steps', color: '#E9E0CF', refX: 30, yInches: 0, refWidth: 60, heightInches: 18 },
        { kind: 'door', style: 'pivot', color: '#5C3D28', refX: 36, yInches: gf, refWidth: 48, heightInches: 96 },
        { kind: 'wall-light', color: '#3B3F44', refX: 114, yInches: gf + 66, refWidth: 12, heightInches: 12 },
        { kind: 'window', style: 'sliding-3', borderStyle: 'projecting', color: '#3B3F44', refX: 132, yInches: gf + 36, refWidth: 84, heightInches: 54 },
        { kind: 'parallel-strips', color: '#8B5A3C', refX: 228, yInches: gf, refWidth: 30, heightInches: 120 },
        { kind: 'balcony', railingStyle: 'glass', frameStyle: 'recessed', color: '#F5EFE2', refX: 18, yInches: f1, refWidth: 108, heightInches: 120 },
        { kind: 'door', style: 'glass-slider', color: '#3B3F44', refX: 36, yInches: f1, refWidth: 72, heightInches: 90 },
        { kind: 'jaali-screen', color: '#7A5135', refX: 132, yInches: f1, refWidth: 36, heightInches: 120 },
        { kind: 'window', style: 'sliding-2', borderStyle: 'minimal', color: '#F5EFE2', refX: 198, yInches: f1 + 36, refWidth: 48, heightInches: 54 },
      ];

      return {
        upperFloors: 1,
        parapetStyle: 'simple',
        floorColors: { 0: '#F5EFE2', 1: '#F5EFE2' },
        floorFinishes: { 0: 'smooth', 1: 'smooth' },
        elements: specs.map((s) => materializeSpec(s, model)),
      };
    }

    case 'stone-wood-luxury-g2': {
      const model = computeElevationModel(plotWidthFeet, 2);
      const gf = model.floors[0].floorLevelInches;
      const f1 = model.floors[1].floorLevelInches;
      const f2 = model.floors[2].floorLevelInches;

      const specs: PresetElementSpec[] = [
        { kind: 'cladding-panel', color: '#7A5135', refX: 18, yInches: gf, refWidth: 96, heightInches: 114 },
        { kind: 'cladding-panel', color: '#D6CFC2', refX: 162, yInches: f1, refWidth: 96, heightInches: 114 },
        { kind: 'cladding-panel', color: '#7A5135', refX: 18, yInches: f2, refWidth: 96, heightInches: 114 },
        { kind: 'concealed-light', color: '#F5EFE2', refX: 'full', yInches: model.floors[0].ceilingLevelInches - 3, refWidth: 'full', heightInches: 3 },
        { kind: 'concealed-light', color: '#F5EFE2', refX: 'full', yInches: model.floors[1].ceilingLevelInches - 3, refWidth: 'full', heightInches: 3 },
        { kind: 'concealed-light', color: '#F5EFE2', refX: 'full', yInches: model.floors[2].ceilingLevelInches - 3, refWidth: 'full', heightInches: 3 },
        { kind: 'plinth-steps', color: '#E6E0D5', refX: 30, yInches: 0, refWidth: 72, heightInches: 18 },
        { kind: 'door', style: 'double', color: '#4A3324', refX: 36, yInches: gf, refWidth: 60, heightInches: 96 },
        { kind: 'window', style: 'sliding-3', borderStyle: 'projecting', color: '#3B3F44', refX: 144, yInches: gf + 36, refWidth: 108, heightInches: 54 },
        { kind: 'balcony', railingStyle: 'glass', frameStyle: 'recessed', color: '#E6E0D5', refX: 18, yInches: f1, refWidth: 120, heightInches: 114 },
        { kind: 'door', style: 'glass-slider', color: '#3B3F44', refX: 36, yInches: f1, refWidth: 84, heightInches: 90 },
        { kind: 'window', style: 'sliding-2', borderStyle: 'projecting', color: '#3B3F44', refX: 180, yInches: f1 + 36, refWidth: 60, heightInches: 54 },
        { kind: 'window', style: 'sliding-2', borderStyle: 'projecting', color: '#3B3F44', refX: 36, yInches: f2 + 36, refWidth: 60, heightInches: 54 },
        { kind: 'balcony', railingStyle: 'glass', frameStyle: 'recessed', color: '#F5EFE2', refX: 138, yInches: f2, refWidth: 120, heightInches: 114 },
        { kind: 'door', style: 'glass-slider', color: '#3B3F44', refX: 156, yInches: f2, refWidth: 84, heightInches: 90 },
      ];

      return {
        upperFloors: 2,
        parapetStyle: 'layered-cornice',
        floorColors: { 0: '#C9BBA0', 1: '#6B4226', 2: '#E9DFC9' },
        floorFinishes: { 0: 'stone', 1: 'wooden-look', 2: 'stone' },
        elements: specs.map((s) => materializeSpec(s, model)),
      };
    }

    case 'warm-evening-g1': {
      const model = computeElevationModel(plotWidthFeet, 1);
      const gf = model.floors[0].floorLevelInches;
      const f1 = model.floors[1].floorLevelInches;

      const specs: PresetElementSpec[] = [
        { kind: 'cladding-panel', color: '#B55D45', refX: 18, yInches: f1, refWidth: 78, heightInches: 114 },
        { kind: 'concealed-light', color: '#F5EFE2', refX: 'full', yInches: model.floors[0].ceilingLevelInches - 3, refWidth: 'full', heightInches: 3 },
        { kind: 'concealed-light', color: '#F5EFE2', refX: 'full', yInches: model.floors[1].ceilingLevelInches - 3, refWidth: 'full', heightInches: 3 },
        { kind: 'plinth-steps', color: '#E6E0D6', refX: 24, yInches: 0, refWidth: 60, heightInches: 18 },
        { kind: 'door', style: 'pivot', color: '#6E4730', refX: 30, yInches: gf, refWidth: 48, heightInches: 96 },
        { kind: 'nameplate-plaque', color: '#1E293B', refX: 90, yInches: gf + 60, refWidth: 24, heightInches: 12 },
        { kind: 'up-down-light', color: '#3B3F44', refX: 96, yInches: gf + 84, refWidth: 12, heightInches: 18 },
        { kind: 'window', style: 'sliding-3', borderStyle: 'projecting', color: '#B55D45', refX: 150, yInches: gf + 36, refWidth: 96, heightInches: 54 },
        { kind: 'planter-box', color: '#B55D45', refX: 156, yInches: gf, refWidth: 84, heightInches: 30 },
        { kind: 'window', style: 'sliding-2', borderStyle: 'minimal', color: '#F5EFE2', refX: 30, yInches: f1 + 36, refWidth: 54, heightInches: 54 },
        { kind: 'vertical-fin', color: '#B55D45', refX: 108, yInches: f1, refWidth: 12, heightInches: 114 },
        { kind: 'balcony', railingStyle: 'glass', frameStyle: 'recessed', color: '#E8E2D8', refX: 132, yInches: f1, refWidth: 120, heightInches: 114 },
        { kind: 'door', style: 'glass-slider', color: '#3B3F44', refX: 156, yInches: f1, refWidth: 72, heightInches: 84 },
        { kind: 'planter-box', color: '#B55D45', refX: 162, yInches: f1, refWidth: 60, heightInches: 24 },
        { kind: 'balcony-ceiling-light', color: '#F5EFE2', refX: 186, yInches: f1 + 102, refWidth: 12, heightInches: 6 },
      ];

      return {
        upperFloors: 1,
        parapetStyle: 'horizontal-bands',
        floorColors: { 0: '#CBBFA6', 1: '#CBBFA6' },
        floorFinishes: { 0: 'textured-paint', 1: 'textured-paint' },
        elements: specs.map((s) => materializeSpec(s, model)),
      };
    }

    case 'slab-band-luxury-g3': {
      const model = computeElevationModel(plotWidthFeet, 3);
      const gf = model.floors[0].floorLevelInches;
      const f1 = model.floors[1].floorLevelInches;
      const f2 = model.floors[2].floorLevelInches;
      const f3 = model.floors[3].floorLevelInches;
      const upperWoodSpanH = model.floors[3].ceilingLevelInches - f1;

      const specs: PresetElementSpec[] = [
        { kind: 'cladding-panel', color: '#7A5135', refX: 192, yInches: f1, refWidth: 72, heightInches: upperWoodSpanH },
        ...model.floors.map(
          (floor): PresetElementSpec => ({
            kind: 'horizontal-band',
            color: '#F5EFE2',
            refX: 'full',
            yInches: floor.slabTopInches - 12,
            refWidth: 'full',
            heightInches: 12,
          })
        ),
        ...model.floors.slice(1).map(
          (floor): PresetElementSpec => ({
            kind: 'concealed-light',
            color: '#F5EFE2',
            refX: 'full',
            yInches: floor.slabTopInches - 15,
            refWidth: 'full',
            heightInches: 3,
          })
        ),
        { kind: 'plinth-steps', color: '#E5E0D5', refX: 24, yInches: 0, refWidth: 66, heightInches: 18 },
        { kind: 'door', style: 'pivot', color: '#7A5135', refX: 30, yInches: gf, refWidth: 54, heightInches: 96 },
        { kind: 'nameplate-plaque', color: '#1E293B', refX: 96, yInches: gf + 60, refWidth: 24, heightInches: 12 },
        { kind: 'up-down-light', color: '#3B3F44', refX: 102, yInches: gf + 78, refWidth: 12, heightInches: 18 },
        { kind: 'window', style: 'sliding-3', borderStyle: 'projecting', color: '#F5EFE2', refX: 144, yInches: gf + 36, refWidth: 108, heightInches: 54 },
        ...[f1, f2, f3].flatMap(
          (floorY): PresetElementSpec[] => [
            { kind: 'balcony', railingStyle: 'glass', frameStyle: 'recessed', color: '#F5EFE2', refX: 18, yInches: floorY, refWidth: 120, heightInches: 114 },
            { kind: 'door', style: 'glass-slider', color: '#3B3F44', refX: 36, yInches: floorY, refWidth: 84, heightInches: 90 },
            { kind: 'balcony-ceiling-light', color: '#F5EFE2', refX: 72, yInches: floorY + 102, refWidth: 12, heightInches: 6 },
            { kind: 'window', style: 'sliding-2', borderStyle: 'minimal', color: '#3B3F44', refX: 204, yInches: floorY + 36, refWidth: 48, heightInches: 54 },
          ]
        ),
        { kind: 'up-down-light', color: '#3B3F44', refX: 162, yInches: f1 + 54, refWidth: 12, heightInches: 18 },
        { kind: 'up-down-light', color: '#3B3F44', refX: 162, yInches: f2 + 54, refWidth: 12, heightInches: 18 },
        { kind: 'jaali-screen', color: '#7A5135', refX: 144, yInches: f3, refWidth: 42, heightInches: 114 },
      ];

      return {
        upperFloors: 3,
        parapetStyle: 'three-block',
        floorColors: { 0: '#C9BBA0', 1: '#F5EFE2', 2: '#F5EFE2', 3: '#F5EFE2' },
        floorFinishes: { 0: 'stone', 1: 'smooth', 2: 'smooth', 3: 'smooth' },
        elements: specs.map((s) => materializeSpec(s, model)),
      };
    }

    case 'glass-tower-g4': {
      const model = computeElevationModel(plotWidthFeet, 4);
      const gf = model.floors[0].floorLevelInches;
      const f1 = model.floors[1].floorLevelInches;
      const f2 = model.floors[2].floorLevelInches;
      const f3 = model.floors[3].floorLevelInches;
      const f4 = model.floors[4].floorLevelInches;
      const dropWallY = f4 + 96;
      const verticalTowerSpanH = dropWallY - f1;

      const specs: PresetElementSpec[] = [
        { kind: 'cladding-panel', color: '#D6CFC4', refX: 204, yInches: f1, refWidth: 60, heightInches: verticalTowerSpanH },
        { kind: 'cladding-panel', color: '#8B5A3C', refX: 132, yInches: gf, refWidth: 42, heightInches: 114 },
        ...model.floors.map(
          (floor): PresetElementSpec => ({
            kind: 'horizontal-band',
            color: '#F5EFE2',
            refX: 'full',
            yInches: floor.slabTopInches - 12,
            refWidth: 'full',
            heightInches: 12,
          })
        ),
        { kind: 'slotted-accent-strip', color: '#8B5A3C', refX: 132, yInches: f1, refWidth: 12, heightInches: verticalTowerSpanH },
        { kind: 'slotted-accent-strip', color: '#3B3F44', refX: 150, yInches: f1, refWidth: 12, heightInches: verticalTowerSpanH },
        { kind: 'plinth-steps', color: '#E5E0D6', refX: 30, yInches: 0, refWidth: 66, heightInches: 18 },
        { kind: 'door', style: 'pivot', color: '#8B5A3C', refX: 36, yInches: gf, refWidth: 54, heightInches: 96 },
        { kind: 'up-down-light', color: '#3B3F44', refX: 102, yInches: gf + 66, refWidth: 12, heightInches: 18 },
        { kind: 'window', style: 'sliding-2', borderStyle: 'projecting', color: '#F5EFE2', refX: 192, yInches: gf + 30, refWidth: 66, heightInches: 54 },
        ...[f1, f2, f3].flatMap(
          (floorY): PresetElementSpec[] => [
            { kind: 'balcony', railingStyle: 'glass', frameStyle: 'recessed', color: '#F5EFE2', refX: 18, yInches: floorY, refWidth: 108, heightInches: 114 },
            { kind: 'door', style: 'glass-slider', color: '#3B3F44', refX: 36, yInches: floorY, refWidth: 72, heightInches: 84 },
            { kind: 'balcony-ceiling-light', color: '#F5EFE2', refX: 66, yInches: floorY + 102, refWidth: 12, heightInches: 6 },
            { kind: 'decorative-panel', color: '#8B5A3C', refX: 168, yInches: floorY, refWidth: 30, heightInches: 114 },
            { kind: 'window', style: 'sliding-2', borderStyle: 'minimal', color: '#3B3F44', refX: 210, yInches: floorY + 24, refWidth: 48, heightInches: 54 },
            { kind: 'exhaust-fan', color: '#3B3F44', refX: 228, yInches: floorY + 90, refWidth: 12, heightInches: 12 },
          ]
        ),
        { kind: 'balcony', railingStyle: 'glass', frameStyle: 'recessed', color: '#F5EFE2', refX: 18, yInches: f4, refWidth: 108, heightInches: 96 },
        { kind: 'door', style: 'glass-slider', color: '#3B3F44', refX: 36, yInches: f4, refWidth: 72, heightInches: 84 },
        { kind: 'decorative-panel', color: '#8B5A3C', refX: 168, yInches: f4, refWidth: 30, heightInches: 96 },
        { kind: 'window', style: 'sliding-2', borderStyle: 'minimal', color: '#3B3F44', refX: 210, yInches: f4 + 24, refWidth: 48, heightInches: 48 },
        { kind: 'exhaust-fan', color: '#3B3F44', refX: 228, yInches: f4 + 78, refWidth: 12, heightInches: 12 },
        { kind: 'planter-box', color: '#8B5A3C', refX: 48, yInches: f1, refWidth: 48, heightInches: 24 },
        { kind: 'planter-box', color: '#8B5A3C', refX: 48, yInches: f3, refWidth: 48, heightInches: 24 },
        { kind: 'drop-wall', color: '#F5EFE2', refX: 18, yInches: dropWallY, refWidth: 246, heightInches: 18 },
      ];

      return {
        upperFloors: 4,
        parapetStyle: 'horizontal-bands',
        floorColors: { 0: '#CBBFA6', 1: '#F5EFE2', 2: '#F5EFE2', 3: '#F5EFE2', 4: '#F5EFE2' },
        floorFinishes: { 0: 'stone', 1: 'smooth', 2: 'smooth', 3: 'smooth', 4: 'smooth' },
        elements: specs.map((s) => materializeSpec(s, model)),
      };
    }

    case 'skyline-g5': {
      const model = computeElevationModel(plotWidthFeet, 5);
      const gf = model.floors[0].floorLevelInches;
      const f1 = model.floors[1].floorLevelInches;
      const f2 = model.floors[2].floorLevelInches;
      const f3 = model.floors[3].floorLevelInches;
      const f4 = model.floors[4].floorLevelInches;
      const f5 = model.floors[5].floorLevelInches;

      const specs: PresetElementSpec[] = [
        { kind: 'cladding-panel', color: '#7A5135', refX: 174, yInches: f1, refWidth: 84, heightInches: 114 },
        { kind: 'cladding-panel', color: '#D6CFC2', refX: 18, yInches: f2, refWidth: 84, heightInches: 114 },
        { kind: 'cladding-panel', color: '#7A5135', refX: 174, yInches: f3, refWidth: 84, heightInches: 114 },
        { kind: 'cladding-panel', color: '#D6CFC2', refX: 18, yInches: f4, refWidth: 84, heightInches: 114 },
        { kind: 'cladding-panel', color: '#7A5135', refX: 174, yInches: f5, refWidth: 84, heightInches: 114 },
        ...model.floors.map(
          (floor): PresetElementSpec => ({
            kind: 'horizontal-band',
            color: '#F5EFE2',
            refX: 'full',
            yInches: floor.slabTopInches - 12,
            refWidth: 'full',
            heightInches: 12,
          })
        ),
        ...model.floors.slice(1).map(
          (floor): PresetElementSpec => ({
            kind: 'concealed-light',
            color: '#F5EFE2',
            refX: 'full',
            yInches: floor.slabTopInches - 15,
            refWidth: 'full',
            heightInches: 3,
          })
        ),
        { kind: 'main-gate', color: '#3B3F44', refX: 18, yInches: 0, refWidth: 108, heightInches: 90 },
        { kind: 'gate-transom-grille', color: '#3B3F44', refX: 18, yInches: 90, refWidth: 108, heightInches: 42 },
        { kind: 'up-down-light', color: '#3B3F44', refX: 138, yInches: gf + 66, refWidth: 12, heightInches: 18 },
        { kind: 'window', style: 'sliding-3', borderStyle: 'projecting', color: '#F5EFE2', refX: 162, yInches: gf + 36, refWidth: 96, heightInches: 54 },
        { kind: 'planter-box', color: '#7A5135', refX: 168, yInches: gf, refWidth: 84, heightInches: 30 },
        ...[f1, f3, f5].flatMap(
          (floorY): PresetElementSpec[] => [
            { kind: 'balcony', railingStyle: 'glass', frameStyle: 'recessed', color: '#F5EFE2', refX: 18, yInches: floorY, refWidth: 114, heightInches: 114 },
            { kind: 'door', style: 'glass-slider', color: '#3B3F44', refX: 36, yInches: floorY, refWidth: 78, heightInches: 84 },
            { kind: 'planter-box', color: '#7A5135', refX: 48, yInches: floorY, refWidth: 54, heightInches: 24 },
            { kind: 'balcony-ceiling-light', color: '#F5EFE2', refX: 72, yInches: floorY + 102, refWidth: 12, heightInches: 6 },
            { kind: 'leaf-jaali-screen', color: '#7A5135', refX: 138, yInches: floorY, refWidth: 30, heightInches: 114 },
            { kind: 'window', style: 'sliding-2', borderStyle: 'minimal', color: '#F5EFE2', refX: 186, yInches: floorY + 36, refWidth: 60, heightInches: 54 },
          ]
        ),
        ...[f2, f4].flatMap(
          (floorY): PresetElementSpec[] => [
            { kind: 'window', style: 'sliding-2', borderStyle: 'projecting', color: '#3B3F44', refX: 30, yInches: floorY + 36, refWidth: 60, heightInches: 54 },
            { kind: 'up-down-light', color: '#3B3F44', refX: 120, yInches: floorY + 54, refWidth: 12, heightInches: 18 },
            { kind: 'balcony', railingStyle: 'glass', frameStyle: 'recessed', color: '#F5EFE2', refX: 144, yInches: floorY, refWidth: 114, heightInches: 114 },
            { kind: 'door', style: 'glass-slider', color: '#3B3F44', refX: 162, yInches: floorY, refWidth: 78, heightInches: 84 },
            { kind: 'balcony-ceiling-light', color: '#F5EFE2', refX: 198, yInches: floorY + 102, refWidth: 12, heightInches: 6 },
          ]
        ),
      ];

      return {
        upperFloors: 5,
        parapetStyle: 'cutout',
        floorColors: { 0: '#C9BBA0', 1: '#F5EFE2', 2: '#F5EFE2', 3: '#F5EFE2', 4: '#F5EFE2', 5: '#F5EFE2' },
        floorFinishes: { 0: 'stone', 1: 'smooth', 2: 'smooth', 3: 'smooth', 4: 'smooth', 5: 'smooth' },
        elements: specs.map((s) => materializeSpec(s, model)),
      };
    }

    case 'corner-villa-g1': {
      const model = computeElevationModel(plotWidthFeet, 1);
      const gf = model.floors[0].floorLevelInches;
      const f1 = model.floors[1].floorLevelInches;
      const white = '#F5EFE2';
      const brown = '#6B4226';
      const specs: PresetElementSpec[] = [
        { kind: 'road-curb', color: '#4B5563', refX: 'full', yInches: 0, refWidth: 'full', heightInches: 12 },
        { kind: 'lawn-strip', color: '#7CB342', refX: 'full', yInches: 10, refWidth: 'full', heightInches: 16 },
        { kind: 'horizontal-groove', color: '#6B7280', refX: 'full', yInches: gf + 54, refWidth: 'full', heightInches: 3 },
        { kind: 'horizontal-groove', color: '#6B7280', refX: 'full', yInches: gf + 90, refWidth: 'full', heightInches: 3 },
        { kind: 'horizontal-groove', color: '#6B7280', refX: 'full', yInches: f1 + 42, refWidth: 'full', heightInches: 3 },
        { kind: 'horizontal-groove', color: '#6B7280', refX: 'full', yInches: f1 + 78, refWidth: 'full', heightInches: 3 },
        { kind: 'horizontal-band', color: brown, refX: 'full', yInches: f1 + 102, refWidth: 'full', heightInches: 6 },
        { kind: 'vertical-fin', color: brown, refX: 120, yInches: gf, refWidth: 12, heightInches: 246 },
        { kind: 'window', style: 'sliding-2', borderStyle: 'minimal', color: '#2B2F34', refX: 36, yInches: gf + 36, refWidth: 60, heightInches: 60 },
        { kind: 'slit-window', color: '#2B2F34', refX: 138, yInches: gf + 30, refWidth: 18, heightInches: 72 },
        { kind: 'royal-teak-door', color: '#5E3E29', refX: 174, yInches: gf, refWidth: 42, heightInches: 90 },
        { kind: 'window', style: 'sliding-2', borderStyle: 'minimal', color: '#2B2F34', refX: 228, yInches: gf + 36, refWidth: 36, heightInches: 54 },
        { kind: 'wall-light', color: '#2B2F34', refX: 222, yInches: gf + 72, refWidth: 12, heightInches: 18 },
        { kind: 'balcony-glass-slider', color: '#2B2F34', refX: 30, yInches: f1, refWidth: 78, heightInches: 90 },
        { kind: 'royal-teak-door', color: '#5E3E29', refX: 138, yInches: f1, refWidth: 42, heightInches: 90 },
        { kind: 'window', style: 'sliding-2', borderStyle: 'minimal', color: '#2B2F34', refX: 198, yInches: f1 + 36, refWidth: 54, heightInches: 60 },
        { kind: 'slit-window', color: '#2B2F34', refX: 12, yInches: f1 + 30, refWidth: 18, heightInches: 72 },
        { kind: 'stone-pillar-band', color: '#6E5F4C', refX: 0, yInches: gf, refWidth: 18, heightInches: 108 },
        { kind: 'stone-pillar-band', color: '#6E5F4C', refX: 258, yInches: gf, refWidth: 18, heightInches: 108 },
        { kind: 'stone-pillar-band', color: '#6E5F4C', refX: 186, yInches: f1, refWidth: 18, heightInches: 114 },
        { kind: 'corbel-row', color: '#EDE6D6', refX: 'full', yInches: 105, refWidth: 'full', heightInches: 15 },
        { kind: 'corbel', color: '#EDE6D6', refX: 162, yInches: 90, refWidth: 12, heightInches: 15 },
        { kind: 'corbel', color: '#EDE6D6', refX: 216, yInches: 90, refWidth: 12, heightInches: 15 },
        { kind: 'dentil-cornice', color: '#F4EFE4', refX: 'full', yInches: 243, refWidth: 'full', heightInches: 12 },
        { kind: 'cove-cornice', color: '#F4EFE4', refX: 'full', yInches: 234, refWidth: 'full', heightInches: 9 },
        { kind: 'corner-wrap-balcony', sharedCornerId: 'corner-wrap-balcony', color: '#C9973F', refX: 'full', yInches: 120, refWidth: 'full', heightInches: 144 },
        { kind: 'hanging-planter', color: '#3E7C3A', refX: 42, yInches: 84, refWidth: 36, heightInches: 36 },
        { kind: 'hanging-planter', color: '#3E7C3A', refX: 216, yInches: 84, refWidth: 36, heightInches: 36 },
        { kind: 'sloped-canopy-roof', sharedCornerId: 'corner-canopy', color: '#F2EFE9', refX: 'full', yInches: 258, refWidth: 'full', heightInches: 51 },
        { kind: 'planter-bed', color: '#D8D5CE', refX: 'full', yInches: 22, refWidth: 'full', heightInches: 42 },
        { kind: 'tropical-plant', color: '#3E7C3A', refX: 96, yInches: 22, refWidth: 36, heightInches: 54 },
        { kind: 'entrance-steps', color: '#F3F4F6', refX: 168, yInches: 0, refWidth: 54, heightInches: 18 },
        { kind: 'bollard-light', color: '#1F2937', refX: 156, yInches: 0, refWidth: 12, heightInches: 36 },
        { kind: 'bollard-light', color: '#1F2937', refX: 228, yInches: 0, refWidth: 12, heightInches: 36 },
        { kind: 'landscape-tree', color: '#4E7D3E', refX: 0, yInches: 0, refWidth: 54, heightInches: 144 },
        { kind: 'landscape-tree', color: '#4E7D3E', refX: 222, yInches: 0, refWidth: 54, heightInches: 138 },
      ];
      const sideModel = computeElevationModel(34, 1);
      const sideSpecs: PresetElementSpec[] = [
        { side: 'left', kind: 'road-curb', color: '#4B5563', refX: 'full', yInches: 0, refWidth: 'full', heightInches: 12 },
        { side: 'left', kind: 'lawn-strip', color: '#7CB342', refX: 'full', yInches: 10, refWidth: 'full', heightInches: 16 },
        { side: 'left', kind: 'horizontal-groove', color: '#6B7280', refX: 'full', yInches: gf + 54, refWidth: 'full', heightInches: 3 },
        { side: 'left', kind: 'horizontal-groove', color: '#6B7280', refX: 'full', yInches: gf + 90, refWidth: 'full', heightInches: 3 },
        { side: 'left', kind: 'horizontal-groove', color: '#6B7280', refX: 'full', yInches: f1 + 42, refWidth: 'full', heightInches: 3 },
        { side: 'left', kind: 'horizontal-groove', color: '#6B7280', refX: 'full', yInches: f1 + 78, refWidth: 'full', heightInches: 3 },
        { side: 'left', kind: 'horizontal-band', color: brown, refX: 'full', yInches: f1 + 102, refWidth: 'full', heightInches: 6 },
        { side: 'left', kind: 'window', style: 'sliding-2', borderStyle: 'minimal', color: '#2B2F34', refX: 108, yInches: gf + 36, refWidth: 54, heightInches: 60 },
        { side: 'left', kind: 'window', style: 'sliding-2', borderStyle: 'minimal', color: '#2B2F34', refX: 192, yInches: gf + 36, refWidth: 48, heightInches: 60 },
        { side: 'left', kind: 'slit-window', color: '#2B2F34', refX: 252, yInches: gf + 30, refWidth: 18, heightInches: 72 },
        { side: 'left', kind: 'stone-pillar-band', color: '#6E5F4C', refX: 84, yInches: gf, refWidth: 18, heightInches: 108 },
        { side: 'left', kind: 'stone-pillar-band', color: '#6E5F4C', refX: 168, yInches: gf, refWidth: 18, heightInches: 108 },
        { side: 'left', kind: 'wall-light', color: '#2B2F34', refX: 240, yInches: gf + 72, refWidth: 12, heightInches: 18 },
        { side: 'left', kind: 'balcony-glass-slider', color: '#2B2F34', refX: 18, yInches: f1, refWidth: 66, heightInches: 90 },
        { side: 'left', kind: 'window', style: 'sliding-2', borderStyle: 'minimal', color: '#2B2F34', refX: 126, yInches: f1 + 36, refWidth: 54, heightInches: 60 },
        { side: 'left', kind: 'window', style: 'sliding-2', borderStyle: 'minimal', color: '#2B2F34', refX: 210, yInches: f1 + 36, refWidth: 42, heightInches: 60 },
        { side: 'left', kind: 'stone-pillar-band', color: '#6E5F4C', refX: 96, yInches: f1, refWidth: 18, heightInches: 114 },
        { side: 'left', kind: 'stone-pillar-band', color: '#6E5F4C', refX: 186, yInches: f1, refWidth: 18, heightInches: 114 },
        { side: 'left', kind: 'horizontal-band', sharedCornerId: 'corner-wrap-balcony', color: '#C9973F', refX: 0, yInches: 120, refWidth: 108, heightInches: 24 },
        { side: 'left', kind: 'ms-horizontal-railing', color: '#14181F', refX: 0, yInches: 144, refWidth: 108, heightInches: 42 },
        { side: 'left', kind: 'hanging-planter', color: '#3E7C3A', refX: 24, yInches: 84, refWidth: 36, heightInches: 36 },
        { side: 'left', kind: 'corbel-row', color: '#EDE6D6', refX: 'full', yInches: 105, refWidth: 'full', heightInches: 15 },
        { side: 'left', kind: 'dentil-cornice', color: '#F4EFE4', refX: 'full', yInches: 243, refWidth: 'full', heightInches: 12 },
        { side: 'left', kind: 'cove-cornice', color: '#F4EFE4', refX: 'full', yInches: 234, refWidth: 'full', heightInches: 9 },
        { side: 'left', kind: 'planter-bed', color: '#D8D5CE', refX: 'full', yInches: 22, refWidth: 'full', heightInches: 42 },
        { side: 'left', kind: 'tropical-plant', color: '#3E7C3A', refX: 120, yInches: 22, refWidth: 36, heightInches: 54 },
        { side: 'left', kind: 'tropical-plant', color: '#3E7C3A', refX: 216, yInches: 22, refWidth: 36, heightInches: 54 },
        { side: 'left', kind: 'landscape-tree', color: '#4E7D3E', refX: 228, yInches: 0, refWidth: 48, heightInches: 138 },
      ];
      return {
        sideWidthsFeet: { front: plotWidthFeet, left: 34, right: 34, rear: plotWidthFeet },
        activeSide: 'front',
        cornerSide: 'left',
        upperFloors: 1,
        parapetStyle: 'simple',
        floorColors: { 0: white, 1: white },
        floorFinishes: { 0: 'smooth', 1: 'smooth' },
        elements: [
          ...specs.map((s) => materializeSpec(s, model)),
          ...sideSpecs.map((s) => {
            const el = materializeSpec(s, sideModel);
            return {
              ...el,
              xInches: 34 * 12 - el.xInches - el.widthInches,
              mirrored: true,
            };
          }),
        ],
      };
    }

    case 'modern-4side-villa-g1': { return buildModernFourSideVillaPreset(plotWidthFeet); }
    case 'ref-4side-stone-wood-g1': { return buildRefFourSideStoneWood(plotWidthFeet); }
    case 'ref-white-grey-slab-g1': { return buildRefWhiteGreySlab(plotWidthFeet); }
    case 'ref-clay-compound-g1': { return buildRefClayCompound(plotWidthFeet); }
    case 'ref-watercolor-brick-g1': { return buildRefWatercolorBrick(plotWidthFeet); }
    case 'ref9-soffit-clarity-g1': { return buildRef9SoffitClarity(); }
    case 'ref9-perforated-khalid-g2': { return buildRef9PerforatedKhalid(); }
    case 'ref9-modern-30ft-g2': { return buildRef9Modern30(); }
    case 'ref9-curved-brick-g2': { return buildRef9CurvedBrick(); }
    case 'ref9-watercolor-arch-g2': { return buildRef9WatercolorArch(); }
    case 'ref9-curved-white-g2': { return buildRef9CurvedWhite(); }
    case 'ref9-terracotta-geo-g1': { return buildRef9TerracottaGeo(); }
    case 'ref9-vector-glass-g1': { return buildRef9VectorGlass(); }
    case 'ref9-grey-tower-g1': { return buildRef9GreyTower(); }
    case 'ref-opt-b-23ft-g1': { return buildRefOptB23(plotWidthFeet); }

    case 'sketchup-clay-modern-g2': {
      // Exact Reference 1 Architectural Massing (Wide G+2 SketchUp Clay Modern Residence):
      // - Clean white/grey volumetric layering with strong top-left cast shadows
      // - Deeply recessed ground floor with circular feature wall, twin ground windows & right porch
      // - Bold overhanging 1F cantilevered slab deck + glass balcony railing + recessed 3-panel glazing +
      //   left louver panel + prominent vertical slat screen on right half of balcony
      // - Tall double-height cantilevered right mass housing a 2-col × 5-row vertical window grid
      //   inside a deep white surround, flanked by twin vertical drop fins on left and twin slit vents on right
      // - Stepped 2F/terrace horizontal metal railing, recessed stair louvers, and top overhanging canopy slab
      // - Sculpted front compound wall (left niche, stepped pier, horizontal louver slots, rectangular cutout
      //   centerpiece) + wide right horizontal-slat sliding driveway gate
      const effectiveWidth = Math.max(plotWidthFeet, 36);
      const model = computeElevationModel(effectiveWidth, 2);
      const gf = model.floors[0].floorLevelInches; // 18"
      const f1 = model.floors[1].floorLevelInches; // 144"
      const f2 = model.floors[2].floorLevelInches; // 270"
      const roofTop = model.floors[2].slabTopInches; // 396"
      const parapetTop = model.parapetTopInches; // 435"

      const white = '#FFFFFF';
      const clayLight = '#F4F5F7';
      const clayMid = '#D8DCE2';
      const clayRecess = '#A8AEB7';
      const darkLine = '#4B5058';

      // Designed on a 420-unit (35'-0" proportional grid) so wide architectural proportions hold cleanly
      const SPAN = 420;
      const specs: PresetElementSpec[] = [
        // 1. DEEPLY RECESSED GROUND FLOOR MASSING (circular feature wall + twin windows + right driveway bay)
        { kind: 'wall-base-mass', color: clayRecess, refX: 64, yInches: gf, refWidth: 274, heightInches: 120, depthShadow: 25 },
        { kind: 'round-window', color: clayLight, refX: 180, yInches: gf + 78, refWidth: 28, heightInches: 28, depthShadow: 62 },
        { kind: 'window', style: 'sliding-2', borderStyle: 'minimal', color: darkLine, refX: 132, yInches: gf + 44, refWidth: 44, heightInches: 36, depthShadow: 55 },
        { kind: 'window', style: 'sliding-2', borderStyle: 'minimal', color: darkLine, refX: 212, yInches: gf + 44, refWidth: 52, heightInches: 36, depthShadow: 55 },
        { kind: 'car-porch', color: clayMid, refX: 284, yInches: 0, refWidth: 112, heightInches: 126, depthShadow: 75 },

        // 2. FIRST FLOOR CANTILEVERED BALCONY DECK, RECESSED LIVING GLAZING & VERTICAL SLAT SCREEN
        { kind: 'cantilever-slab-projection', color: white, refX: 74, yInches: f1 - 14, refWidth: 214, heightInches: 16, depthShadow: 88 },
        { kind: 'wall-base-mass', color: clayMid, refX: 90, yInches: f1 + 2, refWidth: 196, heightInches: 114, depthShadow: 30 },
        { kind: 'horizontal-slat-panel', color: clayLight, refX: 152, yInches: f1 + 42, refWidth: 24, heightInches: 56, depthShadow: 42 },
        { kind: 'window', style: 'sliding-3', borderStyle: 'minimal', color: darkLine, divisions: 3, refX: 190, yInches: f1 + 12, refWidth: 68, heightInches: 74, depthShadow: 60 },
        // Prominent see-through vertical slat screen on right half of 1F cantilevered loggia
        { kind: 'vertical-ms-louver-fins', color: white, refX: 230, yInches: f1 + 2, refWidth: 46, heightInches: 112, depthShadow: 64 },
        // Clean glass balcony railing across 1F deck
        { kind: 'frameless-glass-railing', color: darkLine, refX: 82, yInches: f1 + 2, refWidth: 198, heightInches: 38, depthShadow: 30 },
        // Bold overhanging L-frame slab capping the 1F balcony
        { kind: 'cantilever-slab-projection', color: white, refX: 82, yInches: f2 - 14, refWidth: 210, heightInches: 22, depthShadow: 92 },

        // 3. RIGHT DOUBLE-HEIGHT CANTILEVERED MASS WITH TALL VERTICAL WINDOW GRID & TWIN DROP FINS
        { kind: 'wall-base-mass', color: white, refX: 280, yInches: f1 - 18, refWidth: 114, heightInches: parapetTop - (f1 - 18), depthShadow: 82 },
        // Deep white recessed portal around tall vertical stair window grid
        { kind: 'cladding-panel', color: clayLight, refX: 316, yInches: f1 + 2, refWidth: 64, heightInches: roofTop - f1 + 16, depthShadow: 55 },
        // Tall double-height vertical window grid (2-col × multi-row architectural curtain)
        { kind: 'staircase-glazing', color: darkLine, divisions: 2, refX: 326, yInches: f1 + 12, refWidth: 40, heightInches: roofTop - f1 - 2, depthShadow: 72 },
        // Twin sculptural vertical drop fins overlapping the upper C-frame corner
        { kind: 'vertical-fin', color: white, refX: 292, yInches: f2 + 12, refWidth: 8, heightInches: parapetTop - (f2 + 12) - 10, depthShadow: 74 },
        { kind: 'vertical-fin', color: white, refX: 304, yInches: f2 + 12, refWidth: 8, heightInches: parapetTop - (f2 + 12) - 10, depthShadow: 74 },
        // Narrow vertical slit windows on the far-right return flank
        { kind: 'slit-window', color: darkLine, refX: 382, yInches: f1 + 24, refWidth: 6, heightInches: 84, depthShadow: 58 },
        { kind: 'slit-window', color: darkLine, refX: 382, yInches: f2 + 28, refWidth: 6, heightInches: 102, depthShadow: 58 },

        // 4. SECOND FLOOR / ROOFTOP STEPPED TERRACE, PERGOLA LEFT, RAILING & OVERHANGING TOP SLAB
        // Pergola posts land ON the 2F terrace slab (cantilever slab top = f2 + 8) and its
        // left post aligns inside the slab edge (refX 82) — never floating left of the mass.
        { kind: 'roof-pergola-canopy', color: white, refX: 88, yInches: f2 + 8, refWidth: 56, heightInches: 72, depthShadow: 66 },
        // Terrace railing likewise sits on the slab top, in front of the pergola posts.
        { kind: 'ms-vertical-railing', color: darkLine, refX: 86, yInches: f2 + 8, refWidth: 196, heightInches: 36, depthShadow: 30 },
        { kind: 'horizontal-slat-panel', color: clayLight, refX: 152, yInches: f2 + 48, refWidth: 26, heightInches: 68, depthShadow: 52 },
        // Deep top cantilevered roof canopy slab with recessed skylight void
        { kind: 'cantilever-slab-projection', color: white, refX: 174, yInches: parapetTop - 22, refWidth: 220, heightInches: 22, depthShadow: 94 },
        { kind: 'skylight', color: clayMid, refX: 212, yInches: parapetTop - 42, refWidth: 74, heightInches: 20, depthShadow: 62 },

        // 5. FOREGROUND SCULPTED COMPOUND WALL & WIDE HORIZONTAL-SLAT DRIVEWAY GATE
        { kind: 'compound-wall-panel', color: white, refX: 6, yInches: 0, refWidth: 66, heightInches: 86, depthShadow: 52 },
        { kind: 'compound-wall-panel', color: white, refX: 72, yInches: 0, refWidth: 50, heightInches: 98, depthShadow: 66 },
        { kind: 'compound-wall-panel', color: white, refX: 122, yInches: 0, refWidth: 176, heightInches: 82, depthShadow: 58 },
        // Decorative horizontal louver bars & vertical slit cutouts in the compound wall
        { kind: 'horizontal-slat-panel', color: clayLight, refX: 126, yInches: 28, refWidth: 38, heightInches: 34, depthShadow: 44 },
        { kind: 'slit-window', color: darkLine, refX: 172, yInches: 24, refWidth: 8, heightInches: 42, depthShadow: 52 },
        { kind: 'compound-wall-panel', color: white, refX: 188, yInches: 0, refWidth: 56, heightInches: 68, depthShadow: 68 },
        { kind: 'slit-window', color: darkLine, refX: 252, yInches: 24, refWidth: 8, heightInches: 42, depthShadow: 52 },
        // Wide right horizontal-slat sliding driveway gate + far-right gate pillar
        { kind: 'sliding-gate', color: clayLight, refX: 300, yInches: 0, refWidth: 96, heightInches: 74, depthShadow: 40 },
        { kind: 'gate-pillar', color: white, refX: 396, yInches: 0, refWidth: 18, heightInches: 90, depthShadow: 62 },
      ];

      return {
        sideWidthsFeet: {
          front: effectiveWidth,
          left: 34,
          right: 34,
          rear: effectiveWidth,
        },
        upperFloors: 2,
        parapetStyle: 'simple',
        floorColors: { 0: clayLight, 1: white, 2: white },
        floorFinishes: { 0: 'smooth', 1: 'smooth', 2: 'smooth' },
        elements: materializeProportional(specs, model, SPAN),
      };
    }

    case 'contemporary-3d-villa': {
      // Exact Reference 2 Hand-Rendered Contemporary Facade (Wide G+2 Villa):
      // - Outer dark gray ACP inverted L-frame (left pier + upper roof fascia)
      // - Overhanging dark-gray right roof canopy slab with 4 glowing recessed LED downlights
      // - Inner crisp white architectural L-frame wrapping the left vertical glazing + warm teak cladding bay
      // - Full-height irregular hand-selected stone veneer tower rising cleanly from ground to upper fascia
      // - Interlocking white cantilevered C-frame balconies on 1F & 2F with warm teak side accents,
      //   sleek frameless glass railings, and desaturated architectural terrace greenery
      // - Bold dark-gray cantilevered slab band separating ground floor from 1F
      // - Ground floor: recessed warm teak main entrance + wide floating concrete entrance steps +
      //   deep recessed 3D garage bay on the right + tiered concrete planters with spiky agave clusters
      const effectiveWidth = Math.max(plotWidthFeet, 34);
      const model = computeElevationModel(effectiveWidth, 2);
      const gf = model.floors[0].floorLevelInches; // 18"
      const f1 = model.floors[1].floorLevelInches; // 144"
      const f2 = model.floors[2].floorLevelInches; // 270"
      const roofTop = model.floors[2].slabTopInches; // 396"
      const parapetTop = model.parapetTopInches; // 435"

      const white = '#F3EFE6';
      const acpDark = '#4A4D52';
      const acpDeep = '#393C41';
      const teak = '#9F7048';
      const stone = '#C8C2B7';
      const concrete = '#E3DED4';

      const SPAN = 360;
      const specs: PresetElementSpec[] = [
        // 1. OUTER DARK GRAY ACP INVERTED L-FRAME (LEFT VERTICAL PIER + UPPER ROOF FASCIA)
        { kind: 'charcoal-grid-panel', color: acpDark, materialFinish: 'charcoal', refX: 18, yInches: 0, refWidth: 28, heightInches: parapetTop, depthShadow: 76 },
        { kind: 'cantilever-slab-leds', color: acpDark, materialFinish: 'charcoal', refX: 18, yInches: parapetTop - 28, refWidth: 168, heightInches: 28, depthShadow: 88 },
        // Stepped right overhanging dark-gray roof slab with dark soffit & 4 recessed LED downlights
        { kind: 'cantilever-slab-leds', color: acpDark, materialFinish: 'charcoal', refX: 182, yInches: roofTop - 4, refWidth: 158, heightInches: 28, depthShadow: 92 },

        // 2. INNER WHITE L-FRAME & FULL-HEIGHT HAND-SELECTED IRREGULAR STONE VENEER TOWER
        { kind: 'cladding-panel', color: white, refX: 46, yInches: 0, refWidth: 16, heightInches: parapetTop - 46, depthShadow: 64 },
        { kind: 'cantilever-slab-projection', color: white, refX: 46, yInches: f2 + 86, refWidth: 138, heightInches: 18, depthShadow: 84 },
        { kind: 'stacked-stone-panel', color: stone, materialFinish: 'stone-cladding-grey', refX: 102, yInches: 0, refWidth: 48, heightInches: parapetTop - 28, depthShadow: 66 },

        // 3. LEFT BAY: FLOOR-TO-CEILING GLAZING + WARM TEAK HORIZONTAL CLADDING PANEL
        { kind: 'fixed-picture-window', color: acpDeep, refX: 62, yInches: gf + 10, refWidth: 40, heightInches: 108, depthShadow: 58 },
        { kind: 'hpl-wood-plank-wall', color: teak, materialFinish: 'wood-teak', refX: 62, yInches: f1 + 4, refWidth: 40, heightInches: 86, depthShadow: 48 },
        { kind: 'fixed-picture-window', color: acpDeep, refX: 62, yInches: f2 - 22, refWidth: 40, heightInches: 106, depthShadow: 58 },

        // 4. GROUND FLOOR: RECESSED TEAK MAIN ENTRANCE + WIDE FLOATING STEPS + DEEP RECESSED GARAGE
        { kind: 'entrance-wood-sconce-panel', color: teak, materialFinish: 'wood-teak', refX: 132, yInches: 0, refWidth: 74, heightInches: 122, depthShadow: 42 },
        { kind: 'flush-grooved-door', color: '#8C603D', materialFinish: 'wood-teak', refX: 152, yInches: 22, refWidth: 34, heightInches: 90, depthShadow: 54 },
        { kind: 'entrance-steps', color: '#E0DBD1', materialFinish: 'cement-grey', refX: 112, yInches: 0, refWidth: 88, heightInches: 24, depthShadow: 55 },
        { kind: 'car-porch', color: acpDeep, refX: 204, yInches: 0, refWidth: 128, heightInches: 118, depthShadow: 82 },
        // Bold dark-gray cantilevered slab band separating GF from 1F
        { kind: 'cantilever-slab-leds', color: acpDark, materialFinish: 'charcoal', refX: 106, yInches: f1 - 24, refWidth: 238, heightInches: 22, depthShadow: 90 },

        // 5. FIRST FLOOR: INTERLOCKING WHITE CANTILEVERED C-FRAME + WARM TEAK RETURNS + GLASS BALCONY
        { kind: 'frame-box-balcony', color: white, refX: 132, yInches: f1 - 2, refWidth: 208, heightInches: 128, depthShadow: 86 },
        { kind: 'hpl-wood-plank-wall', color: teak, materialFinish: 'wood-teak', refX: 148, yInches: f1 + 8, refWidth: 48, heightInches: 96, depthShadow: 38 },
        { kind: 'window', style: 'french-casement', borderStyle: 'minimal', color: acpDeep, refX: 154, yInches: f1 + 14, refWidth: 28, heightInches: 84, depthShadow: 56 },
        { kind: 'balcony-glass-slider', color: acpDeep, divisions: 2, refX: 202, yInches: f1 + 8, refWidth: 92, heightInches: 96, depthShadow: 62 },
        { kind: 'hpl-wood-plank-wall', color: teak, materialFinish: 'wood-teak', refX: 294, yInches: f1 + 8, refWidth: 24, heightInches: 96, depthShadow: 38 },
        { kind: 'terrace-glass-planter-railing', color: acpDeep, refX: 118, yInches: f1 + 2, refWidth: 210, heightInches: 38, depthShadow: 34 },

        // 6. SECOND FLOOR: STEPPED WHITE C-FRAME + WIDE 2-PANEL SLIDER + TERRACE GLASS PLANTER RAILING
        { kind: 'frame-box-balcony', color: white, refX: 132, yInches: f2 - 2, refWidth: 196, heightInches: 122, depthShadow: 84 },
        { kind: 'hpl-wood-plank-wall', color: teak, materialFinish: 'wood-teak', refX: 184, yInches: f2 + 12, refWidth: 18, heightInches: 86, depthShadow: 36 },
        { kind: 'balcony-glass-slider', color: acpDeep, divisions: 2, refX: 202, yInches: f2 + 12, refWidth: 98, heightInches: 86, depthShadow: 62 },
        { kind: 'terrace-glass-planter-railing', color: acpDeep, refX: 138, yInches: f2 + 4, refWidth: 188, heightInches: 36, depthShadow: 34 },

        // 7. TIERED ARCHITECTURAL CONCRETE PLANTERS & DESATURATED AGAVE CLUSTERS (FORE-LEFT & STEPS)
        { kind: 'planter-box', color: concrete, materialFinish: 'cement-grey', refX: 0, yInches: 0, refWidth: 108, heightInches: 46, depthShadow: 58 },
        { kind: 'tropical-plant', color: '#6E7A64', refX: 102, yInches: 16, refWidth: 28, heightInches: 42, depthShadow: 34 },
        { kind: 'planter-box', color: concrete, materialFinish: 'cement-grey', refX: 198, yInches: 0, refWidth: 50, heightInches: 46, depthShadow: 60 },
        { kind: 'planter-box', color: concrete, materialFinish: 'cement-grey', refX: 326, yInches: 0, refWidth: 34, heightInches: 48, depthShadow: 50 },
      ];

      return {
        sideWidthsFeet: {
          front: effectiveWidth,
          left: 34,
          right: 34,
          rear: effectiveWidth,
        },
        upperFloors: 2,
        parapetStyle: 'simple',
        floorColors: { 0: white, 1: white, 2: white },
        floorFinishes: { 0: 'smooth', 1: 'smooth', 2: 'smooth' },
        elements: materializeProportional(specs, model, SPAN),
      };
    }

    case 'reel-g2-wood-slat': {
      const model = computeElevationModel(plotWidthFeet, 1);
      const gf = model.floors[0].floorLevelInches;
      const f1 = model.floors[1].floorLevelInches;
      const f1SlabTop = model.floors[1].slabTopInches;
      const parapetTop = model.parapetTopInches;

      const ivory = '#E8DFD1';
      const ivoryLight = '#EFE8DB';
      const wood = '#9A6A42';
      const woodDark = '#845634';
      const charcoal = '#484A4E';
      const charcoalDark = '#3B3E42';
      const stone = '#D4C8B4';

      const specs: PresetElementSpec[] = [
        { kind: 'charcoal-grid-panel', color: charcoal, materialFinish: 'charcoal', refX: 192, yInches: gf + 100, refWidth: 66, heightInches: parapetTop - (gf + 100), depthShadow: 52 },
        { kind: 'hpl-wood-plank-wall', color: wood, materialFinish: 'wood-teak', refX: 192, yInches: f1 + 48, refWidth: 66, heightInches: 46, depthShadow: 58 },
        { kind: 'cladding-panel', color: ivoryLight, refX: 258, yInches: 0, refWidth: 18, heightInches: parapetTop, depthShadow: 60 },
        { kind: 'fixed-picture-window', color: '#FFFFFF', refX: 18, yInches: gf + 24, refWidth: 24, heightInches: 86, depthShadow: 54 },
        { kind: 'window', style: 'sliding-2', borderStyle: 'minimal', color: charcoalDark, refX: 76, yInches: gf + 16, refWidth: 42, heightInches: 74, depthShadow: 54 },
        { kind: 'window', style: 'french-casement', borderStyle: 'minimal', color: charcoalDark, refX: 148, yInches: gf + 44, refWidth: 22, heightInches: 46, depthShadow: 52 },
        { kind: 'travertine-stone-panel', color: stone, materialFinish: 'travertine', refX: 140, yInches: 0, refWidth: 34, heightInches: 70, depthShadow: 48 },
        { kind: 'entrance-wood-sconce-panel', color: woodDark, materialFinish: 'wood-teak', refX: 186, yInches: 0, refWidth: 72, heightInches: 112, depthShadow: 46 },
        { kind: 'flush-grooved-door', color: charcoalDark, refX: 192, yInches: 14, refWidth: 36, heightInches: 92, depthShadow: 52 },
        { kind: 'sunshade-chajja', color: charcoalDark, materialFinish: 'charcoal', refX: 180, yInches: 110, refWidth: 80, heightInches: 8, depthShadow: 76 },
        { kind: 'entrance-steps', color: '#5A5D62', refX: 188, yInches: 0, refWidth: 42, heightInches: 14, depthShadow: 44 },
        { kind: 'planter-box', color: ivoryLight, refX: 230, yInches: 0, refWidth: 28, heightInches: 24, depthShadow: 46 },
        { kind: 'frame-box-balcony', color: ivoryLight, refX: 0, yInches: f1 - 12, refWidth: 214, heightInches: 138, depthShadow: 86 },
        { kind: 'hpl-wood-plank-wall', color: wood, materialFinish: 'wood-teak', refX: 10, yInches: f1, refWidth: 30, heightInches: 106, depthShadow: 42 },
        { kind: 'balcony-glass-slider', color: charcoalDark, divisions: 2, refX: 42, yInches: f1, refWidth: 84, heightInches: 94, depthShadow: 58 },
        { kind: 'frameless-glass-railing', color: charcoalDark, refX: 10, yInches: f1, refWidth: 124, heightInches: 42, depthShadow: 30 },
        { kind: 'wood-slat-slit-screen', color: wood, materialFinish: 'wood-teak', refX: 136, yInches: f1, refWidth: 66, heightInches: 108, depthShadow: 62 },
        { kind: 'cladding-panel', color: ivoryLight, refX: 6, yInches: f1SlabTop, refWidth: 12, heightInches: 39, depthShadow: 44 },
        { kind: 'charcoal-grid-panel', color: charcoal, materialFinish: 'charcoal', refX: 18, yInches: f1SlabTop, refWidth: 20, heightInches: 36, depthShadow: 46 },
        { kind: 'terrace-glass-planter-railing', color: charcoalDark, refX: 38, yInches: f1SlabTop, refWidth: 98, heightInches: 39, depthShadow: 30 },
        { kind: 'cladding-panel', color: ivoryLight, refX: 136, yInches: f1SlabTop, refWidth: 56, heightInches: 39, depthShadow: 46 },
        { kind: 'staircase-mumty-room', color: ivoryLight, refX: 158, yInches: parapetTop, refWidth: 90, heightInches: 74, depthShadow: 68 },
        { kind: 'roof-pergola-canopy', color: charcoalDark, refX: 104, yInches: parapetTop + 34, refWidth: 76, heightInches: 40, depthShadow: 74 },
        { kind: 'vertical-bar-compound-gate', color: charcoalDark, divisions: 2, refX: 14, yInches: 0, refWidth: 84, heightInches: 66, depthShadow: 34 },
        { kind: 'vertical-bar-compound-gate', color: charcoalDark, divisions: 1, refX: 112, yInches: 0, refWidth: 28, heightInches: 66, depthShadow: 34 },
        { kind: 'stone-gate-pillar-planter', color: ivoryLight, refX: 0, yInches: 0, refWidth: 14, heightInches: 72, depthShadow: 54 },
        { kind: 'stone-gate-pillar-planter', color: ivoryLight, refX: 98, yInches: 0, refWidth: 14, heightInches: 72, depthShadow: 54 },
        { kind: 'gate-pillar-led-lamp', color: charcoalDark, refX: 2, yInches: 72, refWidth: 10, heightInches: 10, depthShadow: 28 },
        { kind: 'gate-pillar-led-lamp', color: charcoalDark, refX: 100, yInches: 72, refWidth: 10, heightInches: 10, depthShadow: 28 },
        { kind: 'planter-box', color: ivoryLight, refX: 146, yInches: 0, refWidth: 20, heightInches: 14, depthShadow: 36 },
        { kind: 'tropical-plant', color: '#6E7A64', refX: 166, yInches: 0, refWidth: 18, heightInches: 24, depthShadow: 28 },
      ];
      return {
        upperFloors: 1,
        parapetStyle: 'simple',
        floorColors: { 0: ivory, 1: ivory },
        floorFinishes: { 0: 'smooth', 1: 'smooth' },
        elements: materializeProportional(specs, model, REF_WIDTH_INCHES),
      };
    }










    default: {
      // Boss-10 ids return above; unreachable, keeps the switch exhaustive.
      return buildBoss10Preset('boss-navy-groove-frame-g2', plotWidthFeet);
    }
  }
}
